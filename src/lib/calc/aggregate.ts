import { addDays, diffDays, eachDay } from "./dates";
import { fixedCostsByDay } from "./expenses";
import type { ExpenseInput, OrderProfit } from "./types";

export interface Totals {
  orders: number;
  units: number;
  grossSales: number;
  discounts: number;
  collected: number;
  refunds: number;
  netCollected: number;
  vat: number;
  netRevenue: number;
  gatewayFees: number;
  shopifyFees: number;
  cogsProduct: number;
  cogsShipping: number;
  cogs: number;
  fixedCosts: number;
  /** Beneficio con IVA descontado, después de gastos fijos. */
  profitAfterVat: number;
  /** Beneficio sin restar IVA, después de gastos fijos. */
  profitBeforeVat: number;
  /** Beneficio de contribución (antes de gastos fijos), con IVA descontado. */
  contributionAfterVat: number;
  contributionBeforeVat: number;
  marginAfterVat: number | null;
  marginBeforeVat: number | null;
  aov: number | null;
  profitPerOrderAfterVat: number | null;
  profitPerOrderBeforeVat: number | null;
  /** Ventas diarias (lo que paga el cliente) necesarias para cubrir los gastos fijos. */
  breakevenDailySales: number | null;
  /** Pedidos diarios necesarios para cubrir los gastos fijos. */
  breakevenDailyOrders: number | null;
  fixedCostsPerDay: number;
  incompleteOrders: number;
  negativeOrders: number;
  totalCosts: number;
}

export interface DailyPoint {
  day: string;
  revenue: number; // cobrado neto
  costs: number; // IVA + comisiones + COGS + fijos (según vista)
  profitAfterVat: number;
  profitBeforeVat: number;
  vat: number;
  orders: number;
}

export interface GroupRow {
  key: string;
  label: string;
  orders: number;
  units: number;
  netCollected: number;
  netRevenue: number;
  vat: number;
  fees: number;
  cogs: number;
  profitAfterVat: number;
  profitBeforeVat: number;
  marginAfterVat: number | null;
  marginBeforeVat: number | null;
  missingCost: boolean;
}

export interface WaterfallStep {
  key: string;
  label: string;
  value: number; // positivo = suma, negativo = resta
  kind: "start" | "minus" | "end";
}

export interface Summary {
  from: string;
  to: string;
  totals: Totals;
  daily: DailyPoint[];
  byCountry: GroupRow[];
  byProduct: GroupRow[];
  byVariant: GroupRow[];
  /** Por tienda, ya con sus gastos fijos restados: la suma cuadra con el beneficio total. */
  byStore: (GroupRow & { fixedCosts: number })[];
  waterfall: { afterVat: WaterfallStep[]; beforeVat: WaterfallStep[] };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const ratio = (a: number, b: number) => (Math.abs(b) > 1e-9 ? a / b : null);

export function computeTotals(orders: OrderProfit[], fixedCosts: number, days: number): Totals {
  const o = orders;
  const t = {
    orders: o.length,
    units: sum(o.map((x) => x.units)),
    grossSales: sum(o.map((x) => x.grossSales)),
    discounts: sum(o.map((x) => x.discounts)),
    collected: sum(o.map((x) => x.collected)),
    refunds: sum(o.map((x) => x.refunds)),
    netCollected: sum(o.map((x) => x.netCollected)),
    vat: sum(o.map((x) => x.vat)),
    netRevenue: sum(o.map((x) => x.netRevenue)),
    gatewayFees: sum(o.map((x) => x.gatewayFees)),
    shopifyFees: sum(o.map((x) => x.shopifyFees)),
    cogsProduct: sum(o.map((x) => x.cogsProduct)),
    cogsShipping: sum(o.map((x) => x.cogsShipping)),
    cogs: sum(o.map((x) => x.cogs)),
    contributionAfterVat: sum(o.map((x) => x.profitAfterVat)),
    contributionBeforeVat: sum(o.map((x) => x.profitBeforeVat)),
    incompleteOrders: o.filter((x) => x.incomplete).length,
    negativeOrders: o.filter((x) => x.profitAfterVat < 0).length,
  };
  const profitAfterVat = t.contributionAfterVat - fixedCosts;
  const profitBeforeVat = t.contributionBeforeVat - fixedCosts;
  const fixedPerDay = days > 0 ? fixedCosts / days : 0;
  // Punto de equilibrio: cuánto hay que vender al día para que la contribución cubra los fijos.
  const contribRatio = ratio(t.contributionAfterVat, t.netCollected);
  const contribPerOrder = ratio(t.contributionAfterVat, t.orders);
  return {
    ...t,
    fixedCosts,
    profitAfterVat,
    profitBeforeVat,
    marginAfterVat: ratio(profitAfterVat, t.netRevenue),
    marginBeforeVat: ratio(profitBeforeVat, t.netCollected),
    aov: ratio(t.collected, t.orders),
    profitPerOrderAfterVat: ratio(profitAfterVat, t.orders),
    profitPerOrderBeforeVat: ratio(profitBeforeVat, t.orders),
    breakevenDailySales: contribRatio && contribRatio > 0 ? fixedPerDay / contribRatio : null,
    breakevenDailyOrders: contribPerOrder && contribPerOrder > 0 ? fixedPerDay / contribPerOrder : null,
    fixedCostsPerDay: fixedPerDay,
    totalCosts: t.vat + t.gatewayFees + t.shopifyFees + t.cogs + fixedCosts,
  };
}

function group(
  orders: OrderProfit[],
  keyOf: (o: OrderProfit) => { key: string; label: string },
): GroupRow[] {
  const m = new Map<string, GroupRow>();
  for (const o of orders) {
    const { key, label } = keyOf(o);
    const g = m.get(key) ?? emptyRow(key, label);
    g.orders += 1;
    g.units += o.units;
    g.netCollected += o.netCollected;
    g.netRevenue += o.netRevenue;
    g.vat += o.vat;
    g.fees += o.gatewayFees + o.shopifyFees;
    g.cogs += o.cogs;
    g.profitAfterVat += o.profitAfterVat;
    g.profitBeforeVat += o.profitBeforeVat;
    g.missingCost ||= o.incomplete;
    m.set(key, g);
  }
  return finish([...m.values()]);
}

function emptyRow(key: string, label: string): GroupRow {
  return {
    key, label, orders: 0, units: 0, netCollected: 0, netRevenue: 0, vat: 0, fees: 0, cogs: 0,
    profitAfterVat: 0, profitBeforeVat: 0, marginAfterVat: null, marginBeforeVat: null, missingCost: false,
  };
}

function finish(rows: GroupRow[]): GroupRow[] {
  for (const r of rows) {
    r.marginAfterVat = ratio(r.profitAfterVat, r.netRevenue);
    r.marginBeforeVat = ratio(r.profitBeforeVat, r.netCollected);
  }
  return rows.sort((a, b) => b.profitAfterVat - a.profitAfterVat);
}

function groupLines(
  orders: OrderProfit[],
  keyOf: (l: OrderProfit["lines"][number]) => { key: string; label: string },
): GroupRow[] {
  const m = new Map<string, GroupRow>();
  for (const o of orders) {
    const seen = new Set<string>();
    for (const l of o.lines) {
      const { key, label } = keyOf(l);
      const g = m.get(key) ?? emptyRow(key, label);
      if (!seen.has(key)) g.orders += 1;
      seen.add(key);
      g.units += l.quantity;
      g.netCollected += l.netCollected;
      g.vat += l.vat;
      g.netRevenue += l.netCollected - l.vat;
      g.fees += l.fees;
      g.cogs += l.cogs;
      g.profitAfterVat += l.profitAfterVat;
      g.profitBeforeVat += l.profitBeforeVat;
      g.missingCost ||= l.missingCost;
      m.set(key, g);
    }
  }
  return finish([...m.values()]);
}

export function summarize(params: {
  orders: OrderProfit[];
  expenses: ExpenseInput[];
  from: string;
  to: string;
  selectedStores: string[];
  allStores: string[];
  storeNames?: Record<string, string>;
}): Summary {
  const { from, to } = params;
  const orders = params.orders.filter(
    (o) => o.day >= from && o.day <= to && params.selectedStores.includes(o.storeId),
  );
  const fixed = fixedCostsByDay(params.expenses, from, to, params.selectedStores, params.allStores);
  const fixedTotal = sum(fixed.map((f) => f.total));
  const days = diffDays(from, to) + 1;
  const totals = computeTotals(orders, fixedTotal, days);

  const byDay = new Map<string, OrderProfit[]>();
  for (const o of orders) byDay.set(o.day, [...(byDay.get(o.day) ?? []), o]);
  const fixedByDay = new Map(fixed.map((f) => [f.day, f.total]));
  const daily: DailyPoint[] = eachDay(from, to).map((day) => {
    const os = byDay.get(day) ?? [];
    const f = fixedByDay.get(day) ?? 0;
    const netCollected = sum(os.map((o) => o.netCollected));
    const vat = sum(os.map((o) => o.vat));
    const before = sum(os.map((o) => o.profitBeforeVat)) - f;
    return {
      day,
      revenue: netCollected,
      costs: netCollected - before, // todo lo que no es beneficio s/IVA (comisiones, COGS, fijos)
      profitBeforeVat: before,
      profitAfterVat: before - vat,
      vat,
      orders: os.length,
    };
  });

  const sold = group(orders, (o) => ({ key: o.storeId, label: params.storeNames?.[o.storeId] ?? o.storeId }));
  const byStore = params.selectedStores
    .map((id) => {
      const g = sold.find((x) => x.key === id) ?? emptyRow(id, params.storeNames?.[id] ?? id);
      const f = sum(fixedCostsByDay(params.expenses, from, to, [id], params.allStores).map((x) => x.total));
      const profitAfterVat = g.profitAfterVat - f;
      const profitBeforeVat = g.profitBeforeVat - f;
      return {
        ...g,
        fixedCosts: f,
        profitAfterVat,
        profitBeforeVat,
        marginAfterVat: ratio(profitAfterVat, g.netRevenue),
        marginBeforeVat: ratio(profitBeforeVat, g.netCollected),
      };
    })
    .filter((g) => g.orders > 0 || g.fixedCosts > 0)
    .sort((a, b) => b.profitAfterVat - a.profitAfterVat);

  const t = totals;
  const common: WaterfallStep[] = [
    { key: "gross", label: "Ventas brutas", value: t.grossSales, kind: "start" },
    { key: "discounts", label: "Descuentos", value: -t.discounts, kind: "minus" },
    { key: "refunds", label: "Reembolsos", value: -t.refunds, kind: "minus" },
  ];
  const tail: WaterfallStep[] = [
    { key: "fees", label: "Comisiones", value: -(t.gatewayFees + t.shopifyFees), kind: "minus" },
    { key: "cogsProduct", label: "Coste producto", value: -t.cogsProduct, kind: "minus" },
    { key: "cogsShipping", label: "Envío proveedor", value: -t.cogsShipping, kind: "minus" },
    { key: "fixed", label: "Gastos fijos", value: -t.fixedCosts, kind: "minus" },
  ];

  return {
    from,
    to,
    totals,
    daily,
    byCountry: group(orders, (o) => ({ key: o.country ?? "??", label: o.country ?? "Desconocido" })),
    byStore,
    byProduct: groupLines(orders, (l) => ({ key: l.productKey ?? l.title, label: l.title })),
    byVariant: groupLines(orders, (l) => ({
      key: l.variantKey ?? `${l.title}|${l.variantTitle ?? ""}`,
      label: l.variantTitle ? `${l.title} — ${l.variantTitle}` : l.title,
    })),
    waterfall: {
      afterVat: [
        ...common,
        { key: "vat", label: "IVA", value: -t.vat, kind: "minus" },
        ...tail,
        { key: "net", label: "Beneficio neto", value: t.profitAfterVat, kind: "end" },
      ],
      beforeVat: [
        ...common,
        ...tail,
        { key: "net", label: "Beneficio sin restar IVA", value: t.profitBeforeVat, kind: "end" },
      ],
    },
  };
}

/** Rango anterior de igual duración, para comparar. */
export function previousRange(from: string, to: string): { from: string; to: string } {
  const len = diffDays(from, to) + 1;
  return { from: addDays(from, -len), to: addDays(from, -1) };
}
