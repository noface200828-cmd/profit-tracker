import { dayInTz } from "./dates";
import type {
  CalcSettings,
  CogsSource,
  LineProfit,
  OrderInput,
  OrderProfit,
  VariantCost,
} from "./types";
import { vatIncluded, vatRateFor } from "./vat";

/** Índice de costes por variante, ordenados por fecha de vigencia ascendente. */
export type CostIndex = Map<string, VariantCost[]>;

export function buildCostIndex(costs: VariantCost[]): CostIndex {
  const idx: CostIndex = new Map();
  for (const c of costs) {
    const list = idx.get(c.variantKey) ?? [];
    list.push(c);
    idx.set(c.variantKey, list);
  }
  for (const list of idx.values()) list.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  return idx;
}

/**
 * Coste vigente de una variante en un día: el último registro con
 * effectiveFrom <= día. Si todos son posteriores (metiste el coste hoy y el
 * pedido es antiguo) usamos el más antiguo: es la mejor estimación posible.
 */
export function costAt(idx: CostIndex, variantKey: string | null, day: string): VariantCost | null {
  if (!variantKey) return null;
  const list = idx.get(variantKey);
  if (!list || list.length === 0) return null;
  let found: VariantCost | null = null;
  for (const c of list) {
    if (c.effectiveFrom <= day) found = c;
    else break;
  }
  return found ?? list[0];
}

function shippingFor(cost: VariantCost, country: string | null) {
  const c = (country ?? "").toUpperCase();
  return cost.shipping[c] ?? cost.shipping.REST ?? { first: 0, additional: 0 };
}

const PAID_KINDS = new Set(["SALE", "CAPTURE"]);

/**
 * Calcula el beneficio de un pedido. Devuelve todos los importes en EUR.
 *
 * Fórmula:
 *   cobrado        = subtotal + envío − descuentos (+ IVA si se añade aparte)
 *   cobrado neto   = cobrado − reembolsos
 *   IVA            = IVA contenido en el cobrado neto (tipo del país del cliente)
 *   beneficio s/IVA = cobrado neto − comisiones − COGS
 *   beneficio c/IVA = beneficio s/IVA − IVA
 * Los gastos fijos NO van aquí: se prorratean por día en el agregado.
 */
export function computeOrderProfit(order: OrderInput, idx: CostIndex, s: CalcSettings): OrderProfit {
  const fx = order.fxRateToEur || 1;
  const day = dayInTz(order.processedAt, s.timezone);
  const taxesIncluded = order.taxesIncluded ?? s.pricesIncludeVat;
  const rate = vatRateFor(order.countryCode, s);

  // ---- Ingresos ----
  const lineValues = order.lines.map((l) => l.unitPrice * l.quantity - l.discount);
  const linesGross = order.lines.reduce((a, l) => a + l.unitPrice * l.quantity, 0);
  const lineDiscounts = order.lines.reduce((a, l) => a + l.discount, 0);
  const merch = linesGross - lineDiscounts + order.shippingCharged - order.shippingDiscount;

  let addedTax = 0;
  if (!taxesIncluded) {
    addedTax =
      s.vatMode === "shopify" && order.totalTax != null ? order.totalTax : merch * rate;
  }
  const grossSales = linesGross + order.shippingCharged + addedTax;
  const discounts = lineDiscounts + order.shippingDiscount;
  const collected = grossSales - discounts;

  const refunds = order.refunds.reduce((a, r) => a + r.amount, 0);
  const netCollected = collected - refunds;

  // ---- IVA ----
  let vat: number;
  if (s.vatMode === "shopify" && order.totalTax != null) {
    // Shopify informa el IVA del pedido; los reembolsos devuelven IVA en proporción.
    const refundShare = collected > 0 ? refunds / collected : 0;
    vat = order.totalTax * (1 - refundShare);
  } else {
    vat = vatIncluded(netCollected, rate);
  }
  const netRevenue = netCollected - vat;

  // ---- Comisiones ----
  let gatewayFees = 0;
  let shopifyFees = 0;
  let usedFeeFallback = false;
  const paid = order.transactions.filter(
    (t) => PAID_KINDS.has(String(t.kind).toUpperCase()) && String(t.status).toUpperCase() === "SUCCESS",
  );
  for (const t of paid) {
    if (t.fee != null) {
      gatewayFees += t.fee;
    } else {
      const rule = s.gatewayFeeRules[t.gateway] ?? s.gatewayFeeRules.default;
      if (rule) gatewayFees += t.amount * rule.pct + rule.fixed;
      usedFeeFallback = true;
    }
    if (!s.shopifyNativeGateways.includes(t.gateway) && t.gateway !== "manual") {
      shopifyFees += t.amount * s.shopifyTransactionFeePct;
    }
  }
  if (paid.length === 0 && collected > 0 && !order.cancelled) {
    // Sin transacciones conocidas (p. ej. datos incompletos): estimamos con la regla por defecto.
    const rule = s.gatewayFeeRules.default;
    if (rule) gatewayFees += collected * rule.pct + rule.fixed;
    usedFeeFallback = true;
  }

  // ---- COGS ----
  // Unidades no enviadas (reembolsadas con restock) no generan coste.
  const restocked = new Map<string, number>();
  for (const r of order.refunds)
    for (const rl of r.lines)
      if (rl.restock && rl.variantKey)
        restocked.set(rl.variantKey, (restocked.get(rl.variantKey) ?? 0) + rl.quantity);

  const missing: string[] = [];
  const lineCogs: number[] = order.lines.map(() => 0);
  let cogsProduct = 0;
  let cogsShipping = 0;
  let unitsShipped = 0;
  let bestFirstPremium = 0;
  let bestFirstLine = -1;
  const remainingRestock = new Map(restocked);

  // ¿Qué líneas cubre el coste real del proveedor? Con SKUs, solo las suyas; sin SKUs
  // (o si ninguno casa), todo el pedido, como antes.
  const supplier = order.supplierCost;
  const supplierSkus = new Set(supplier?.skus ?? []);
  const skuMatch = supplierSkus.size > 0 && order.lines.some((l) => l.sku && supplierSkus.has(l.sku));
  const covered = (i: number) => !!supplier && (!skuMatch || (!!order.lines[i].sku && supplierSkus.has(order.lines[i].sku!)));

  order.lines.forEach((l, i) => {
    if (covered(i)) return;
    let units = l.quantity;
    if (l.variantKey && remainingRestock.has(l.variantKey)) {
      const r = Math.min(units, remainingRestock.get(l.variantKey)!);
      units -= r;
      remainingRestock.set(l.variantKey, remainingRestock.get(l.variantKey)! - r);
    }
    if (order.cancelled && order.refunds.length === 0) units = 0;
    if (units <= 0) return;
    const cost = costAt(idx, l.variantKey, day);
    if (!cost) {
      missing.push(l.variantKey ?? l.title);
      return;
    }
    const ship = shippingFor(cost, order.countryCode);
    const product = (cost.productCost + cost.handlingCost) * units;
    const shipping = ship.additional * units;
    cogsProduct += product;
    cogsShipping += shipping;
    lineCogs[i] += product + shipping;
    unitsShipped += units;
    const premium = ship.first - ship.additional;
    if (premium > bestFirstPremium || bestFirstLine === -1) {
      bestFirstPremium = premium;
      bestFirstLine = i;
    }
  });
  // La primera unidad del pedido paga la tarifa "first" en vez de "additional".
  if (unitsShipped > 0 && bestFirstLine >= 0) {
    cogsShipping += bestFirstPremium;
    lineCogs[bestFirstLine] += bestFirstPremium;
  }

  if (supplier) {
    // El coste real del proveedor se reparte entre SUS líneas en proporción a su valor.
    const supplierInOrderCcy = supplier.total / fx; // se convierte a EUR al final con el resto
    const idxs = order.lines.map((_, i) => i).filter(covered);
    const base = idxs.map((i) => Math.max(lineValues[i], 0));
    const baseSum = base.reduce((a, b) => a + b, 0);
    idxs.forEach((i, k) => {
      lineCogs[i] += baseSum > 0 ? (supplierInOrderCcy * base[k]) / baseSum : supplierInOrderCcy / idxs.length;
    });
    const supplierShipping = (supplier.shipping ?? 0) / fx;
    cogsShipping += supplierShipping;
    cogsProduct += supplierInOrderCcy - supplierShipping;
  }

  const cogs = cogsProduct + cogsShipping;
  const cogsSource: CogsSource = supplier
    ? missing.length === 0 ? "supplier" : "partial"
    : missing.length === 0 ? "manual" : unitsShipped > 0 ? "partial" : "missing";

  const fees = gatewayFees + shopifyFees;
  const profitBeforeVat = netCollected - fees - cogs;
  const profitAfterVat = profitBeforeVat - vat;

  // ---- Reparto por línea (para la tabla de productos) ----
  const valueSum = lineValues.reduce((a, b) => a + Math.max(b, 0), 0);
  const share = (i: number) =>
    valueSum > 0 ? Math.max(lineValues[i], 0) / valueSum : 1 / Math.max(order.lines.length, 1);
  // Reembolsos con línea concreta se asignan a esa variante; el resto, en proporción.
  const lineRefund = order.lines.map(() => 0);
  let assignedRefund = 0;
  for (const r of order.refunds)
    for (const rl of r.lines) {
      const i = order.lines.findIndex((l) => l.variantKey === rl.variantKey);
      if (i >= 0) {
        lineRefund[i] += rl.subtotal;
        assignedRefund += rl.subtotal;
      }
    }
  const unassigned = refunds - assignedRefund;

  const lines: LineProfit[] = order.lines.map((l, i) => {
    const lc = collected * share(i) - lineRefund[i] - unassigned * share(i);
    const lv = netCollected !== 0 ? (vat * lc) / netCollected : 0;
    const lf = fees * share(i);
    const lcogs = lineCogs[i];
    const before = lc - lf - lcogs;
    return {
      variantKey: l.variantKey,
      productKey: l.productKey,
      title: l.title,
      variantTitle: l.variantTitle,
      quantity: l.quantity,
      netCollected: lc * fx,
      vat: lv * fx,
      fees: lf * fx,
      cogs: lcogs * fx,
      profitBeforeVat: before * fx,
      profitAfterVat: (before - lv) * fx,
      missingCost: missing.includes(l.variantKey ?? l.title),
    };
  });

  const eur = (n: number) => n * fx;
  const netRevenueEur = eur(netRevenue);
  const netCollectedEur = eur(netCollected);
  return {
    orderId: order.id,
    storeId: order.storeId,
    name: order.name,
    day,
    country: order.countryCode,
    vatRate: rate,
    taxesIncluded,
    units: order.lines.reduce((a, l) => a + l.quantity, 0),
    grossSales: eur(grossSales),
    discounts: eur(discounts),
    collected: eur(collected),
    refunds: eur(refunds),
    netCollected: netCollectedEur,
    vat: eur(vat),
    netRevenue: netRevenueEur,
    gatewayFees: eur(gatewayFees),
    shopifyFees: eur(shopifyFees),
    cogsProduct: eur(cogsProduct),
    cogsShipping: eur(cogsShipping),
    cogs: eur(cogs),
    cogsSource,
    profitBeforeVat: eur(profitBeforeVat),
    profitAfterVat: eur(profitAfterVat),
    marginAfterVat: Math.abs(netRevenueEur) > 1e-9 ? eur(profitAfterVat) / netRevenueEur : null,
    marginBeforeVat: Math.abs(netCollectedEur) > 1e-9 ? eur(profitBeforeVat) / netCollectedEur : null,
    incomplete: missing.length > 0,
    missingCostVariants: [...new Set(missing)],
    usedFeeFallback,
    lines,
  };
}
