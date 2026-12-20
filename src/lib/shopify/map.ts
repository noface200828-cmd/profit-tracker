import type { OrderLine, Refund, Transaction } from "@/lib/calc";

import type { RateFor } from "./fx";

/**
 * Convierte un pedido de la GraphQL Admin API a nuestra fila de BD, con TODOS
 * los importes ya en EUR (fxRateToEur = 1). Cómo elegimos el importe:
 *  1. Si la tienda trabaja en EUR -> shopMoney.
 *  2. Si no, pero el cliente pagó en EUR -> presentmentMoney (lo que pagó de verdad).
 *  3. Si ninguno es EUR -> shopMoney × cambio BCE del día del pedido.
 * Las comisiones traen su propia moneda: se convierten aparte si no son EUR.
 */
type MoneyBag = { amount: string; currencyCode: string };
type Money = { shopMoney: MoneyBag; presentmentMoney?: MoneyBag | null };

export function orderDay(o: { processedAt: string }) {
  return o.processedAt.slice(0, 10);
}

/** Monedas (y día) que hacen falta para convertir este pedido a EUR. */
export function fxNeeds(o: GqlOrder): { currency: string; day: string }[] {
  const day = orderDay(o);
  const out: { currency: string; day: string }[] = [];
  if (moneyMode(o) === "convert") out.push({ currency: o.currencyCode, day });
  for (const t of o.transactions)
    for (const f of t.fees)
      if (f.amount.currencyCode !== "EUR") out.push({ currency: f.amount.currencyCode, day });
  return out;
}

function moneyMode(o: GqlOrder): "shop" | "presentment" | "convert" {
  if (o.currencyCode === "EUR") return "shop";
  if (o.presentmentCurrencyCode === "EUR") return "presentment";
  return "convert";
}

export interface GqlOrder {
  id: string;
  legacyResourceId: string;
  name: string;
  processedAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  test: boolean;
  taxesIncluded: boolean;
  currencyCode: string;
  presentmentCurrencyCode?: string | null;
  displayFinancialStatus: string | null;
  displayFulfillmentStatus: string;
  totalTaxSet: Money | null;
  shippingAddress: { countryCodeV2: string | null } | null;
  billingAddress: { countryCodeV2: string | null } | null;
  shippingLines: { nodes: { originalPriceSet: Money; discountedPriceSet: Money }[] };
  lineItems: {
    nodes: {
      id: string;
      title: string;
      variantTitle: string | null;
      sku?: string | null;
      quantity: number;
      originalUnitPriceSet: Money;
      totalDiscountSet: Money;
      discountAllocations?: { allocatedAmountSet: Money }[];
      variant: { id: string } | null;
      product: { id: string } | null;
    }[];
  };
  refunds: {
    id: string;
    createdAt: string | null;
    totalRefundedSet: Money;
    refundLineItems: {
      nodes: {
        quantity: number;
        restockType: string;
        subtotalSet: Money;
        totalTaxSet: Money;
        lineItem: { variant: { id: string } | null };
      }[];
    };
  }[];
  transactions: {
    kind: string;
    status: string;
    gateway: string | null;
    amountSet: Money;
    fees: { amount: { amount: string; currencyCode: string } }[];
  }[];
}

/** Clave estable para líneas sin variante en Shopify (producto borrado o personalizado). */
export function customKeys(storeId: string, title: string, variantTitle: string | null) {
  const slug = (x: string) => x.trim().toLowerCase().replace(/\s+/g, " ");
  const product = `custom:${storeId}:${slug(title)}`;
  return { productKey: product, variantKey: `${product}|${slug(variantTitle ?? "")}` };
}

export function mapOrder(o: GqlOrder, storeId: string, rateFor: RateFor = () => 1) {
  const mode = moneyMode(o);
  const day = orderDay(o);
  const amt = (m: Money | null | undefined): number => {
    if (!m) return 0;
    if (mode === "shop") return Number(m.shopMoney.amount);
    if (mode === "presentment" && m.presentmentMoney?.currencyCode === "EUR") return Number(m.presentmentMoney.amount);
    return Number(m.shopMoney.amount) * rateFor(m.shopMoney.currencyCode, day);
  };
  const lines: OrderLine[] = o.lineItems.nodes.map((l) => {
    const keys = l.variant?.id
      ? { variantKey: l.variant.id, productKey: l.product?.id ?? null }
      : customKeys(storeId, l.title, l.variantTitle);
    // discountAllocations recoge TODOS los descuentos aplicados a la línea (también los
    // de pedido repartidos); totalDiscountSet se queda corto con algunos códigos.
    const discount = l.discountAllocations
      ? l.discountAllocations.reduce((a, d) => a + amt(d.allocatedAmountSet), 0)
      : amt(l.totalDiscountSet);
    return {
      ...keys,
      title: l.title,
      variantTitle: l.variantTitle,
      sku: l.sku ?? null,
      quantity: l.quantity,
      unitPrice: amt(l.originalUnitPriceSet),
      discount,
    };
  });
  const shippingCharged = o.shippingLines.nodes.reduce((a, s) => a + amt(s.originalPriceSet), 0);
  const shippingDiscounted = o.shippingLines.nodes.reduce((a, s) => a + amt(s.discountedPriceSet), 0);
  const refunds: Refund[] = o.refunds.map((r) => ({
    createdAt: r.createdAt ?? o.updatedAt,
    amount: amt(r.totalRefundedSet),
    lines: r.refundLineItems.nodes.map((rl) => ({
      variantKey: rl.lineItem.variant?.id ?? null,
      quantity: rl.quantity,
      // subtotalSet no incluye impuestos; si la tienda incluye IVA en precios, el reembolso sí lo lleva.
      subtotal: amt(rl.subtotalSet) + (o.taxesIncluded ? 0 : amt(rl.totalTaxSet)),
      // CANCEL = la unidad no llegó a enviarse -> no hay coste de proveedor.
      restock: rl.restockType === "CANCEL",
    })),
  }));
  const transactions: Transaction[] = o.transactions.map((t) => ({
    kind: t.kind,
    status: t.status,
    gateway: t.gateway ?? "unknown",
    amount: amt(t.amountSet),
    fee: t.fees.length
      ? t.fees.reduce((a, f) => a + Number(f.amount.amount) * rateFor(f.amount.currencyCode, day), 0)
      : null,
  }));
  return {
    id: o.id,
    storeId,
    legacyId: String(o.legacyResourceId),
    name: o.name,
    processedAt: new Date(o.processedAt),
    updatedAt: new Date(o.updatedAt),
    currency: "EUR", // importes ya convertidos a EUR arriba
    fxRateToEur: 1,
    countryCode: o.shippingAddress?.countryCodeV2 ?? o.billingAddress?.countryCodeV2 ?? null,
    taxesIncluded: o.taxesIncluded,
    shippingCharged,
    shippingDiscount: Math.max(shippingCharged - shippingDiscounted, 0),
    totalTax: o.totalTaxSet ? amt(o.totalTaxSet) : null,
    financialStatus: o.displayFinancialStatus,
    fulfillmentStatus: o.displayFulfillmentStatus,
    cancelled: !!o.cancelledAt,
    test: o.test,
    lines,
    refunds,
    transactions,
    syncedAt: new Date(),
  };
}

export interface GqlProduct {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  featuredMedia: { preview: { image: { url: string } | null } | null } | null;
  variants: { nodes: { id: string; title: string; sku: string | null; price: string }[] };
}
