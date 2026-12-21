import { and, gte, lte, inArray, desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  addDays,
  buildCostIndex,
  computeOrderProfit,
  expensesFrom,
  previousRange,
  summarize,
  type ExpenseInput,
  type OrderInput,
  type OrderProfit,
  type Summary,
  type VariantCost,
} from "@/lib/calc";
import { getCalcSettings } from "./settings";

export async function getStores() {
  const db = await getDb();
  return db.select().from(schema.stores).orderBy(schema.stores.name);
}

export async function getCostIndex() {
  const db = await getDb();
  const rows = await db.select().from(schema.variantCosts);
  const costs: VariantCost[] = rows.map((r) => ({
    variantKey: r.variantId,
    effectiveFrom: String(r.effectiveFrom),
    productCost: r.productCost,
    handlingCost: r.handlingCost,
    shipping: r.shipping,
  }));
  return buildCostIndex(costs);
}

export async function getExpenseInputs(): Promise<ExpenseInput[]> {
  const db = await getDb();
  const { countFrom } = await getCalcSettings();
  const rows = await db.select().from(schema.expenses);
  return expensesFrom(
    rows.map((e) => ({
      id: String(e.id),
      name: e.name,
      amount: e.amount * (e.fxRateToEur || 1),
      period: e.period,
      startDate: String(e.startDate),
      endDate: e.endDate ? String(e.endDate) : null,
      storeId: e.storeId,
      missingAmount: e.missingAmount,
    })),
    countFrom,
  );
}

type OrderRow = typeof schema.orders.$inferSelect;

export function rowToOrderInput(o: OrderRow, supplier?: SupplierTotal | null): OrderInput {
  return {
    id: o.id,
    storeId: o.storeId,
    name: o.name,
    processedAt: o.processedAt.toISOString(),
    currency: o.currency,
    fxRateToEur: o.fxRateToEur,
    countryCode: o.countryCode,
    taxesIncluded: o.taxesIncluded,
    lines: o.lines,
    shippingCharged: o.shippingCharged,
    shippingDiscount: o.shippingDiscount,
    totalTax: o.totalTax,
    refunds: o.refunds,
    transactions: o.transactions,
    cancelled: o.cancelled,
    test: o.test,
    supplierCost: supplier ? { ...supplier, source: "supplier" } : null,
  };
}

const PAID = new Set(["SALE", "CAPTURE"]);
/** Pedido cancelado antes de cobrarse: no hubo venta, así que no puede sumar ingresos. */
export const neverPaid = (o: Pick<OrderRow, "cancelled" | "transactions">) =>
  o.cancelled && !o.transactions.some((t) => PAID.has(String(t.kind).toUpperCase()) && String(t.status).toUpperCase() === "SUCCESS");

/**
 * Carga y calcula todos los pedidos de un rango de días (con margen por zona horaria).
 * `includeOld`: ignora «Contar desde» (p. ej. el umbral OSS cuenta todo el año, por ley).
 */
export async function getOrderProfits(
  fromReq: string,
  to: string,
  storeIds?: string[],
  opts: { includeOld?: boolean } = {},
): Promise<OrderProfit[]> {
  const db = await getDb();
  const settings = await getCalcSettings();
  // "Contar desde": lo anterior se ignora (sigue guardado).
  const from = !opts.includeOld && settings.countFrom && settings.countFrom > fromReq ? settings.countFrom : fromReq;
  if (from > to) return [];
  const conds = [
    gte(schema.orders.processedAt, new Date(addDays(from, -1) + "T00:00:00Z")),
    lte(schema.orders.processedAt, new Date(addDays(to, 1) + "T23:59:59Z")),
  ];
  if (storeIds?.length) conds.push(inArray(schema.orders.storeId, storeIds));
  const rows = await db.select().from(schema.orders).where(and(...conds)).orderBy(desc(schema.orders.processedAt));
  const live = rows.filter((r) => !r.test && !neverPaid(r));
  const supplierCosts = await getSupplierTotals(live.map((r) => r.id));
  const idx = await getCostIndex();
  return live
    .map((r) => computeOrderProfit(rowToOrderInput(r, supplierCosts.get(r.id)), idx, settings))
    .filter((p) => p.day >= from && p.day <= to);
}

/** Hora de entrada de cada pedido (el motor de cálculo solo devuelve el día). */
export async function getOrderTimes(orderIds: string[]): Promise<Map<string, Date>> {
  if (orderIds.length === 0) return new Map();
  const db = await getDb();
  const rows = await db.select({ id: schema.orders.id, at: schema.orders.processedAt }).from(schema.orders).where(inArray(schema.orders.id, orderIds));
  return new Map(rows.map((r) => [r.id, r.at]));
}

export type SupplierTotal = { total: number; shipping: number; skus: string[] | null };

export async function getSupplierTotals(orderIds: string[]): Promise<Map<string, SupplierTotal>> {
  const m = new Map<string, SupplierTotal>();
  if (orderIds.length === 0) return m;
  const db = await getDb();
  // Trocear para no pasar miles de parámetros de golpe.
  for (let i = 0; i < orderIds.length; i += 1000) {
    const chunk = orderIds.slice(i, i + 1000);
    const rows = await db
      .select()
      .from(schema.supplierOrderCosts)
      .where(inArray(schema.supplierOrderCosts.orderId, chunk));
    for (const r of rows) {
      const prev = m.get(r.orderId) ?? { total: 0, shipping: 0, skus: null };
      const skus = r.skus?.length ? [...(prev.skus ?? []), ...r.skus] : prev.skus;
      m.set(r.orderId, { total: prev.total + r.totalEur, shipping: prev.shipping + r.shippingCost, skus });
    }
  }
  return m;
}

export interface DashboardData {
  /** Primer día que cuenta de verdad (el del filtro o «Contar desde», el más tardío). */
  from: string;
  to: string;
  /** «Contar desde», si recorta el rango elegido. */
  clippedBy: string | null;
  current: Summary;
  /** null si el periodo anterior no está completo: comparar daría una subida falsa. */
  previous: Summary | null;
  orders: OrderProfit[];
  expenses: ExpenseInput[];
  allStores: string[];
}

export async function getDashboard(fromReq: string, to: string, selected: string[]): Promise<DashboardData> {
  const [stores, { countFrom }] = await Promise.all([getStores(), getCalcSettings()]);
  const allStores = stores.filter((s) => s.active).map((s) => s.id);
  const storeNames = Object.fromEntries(stores.map((s) => [s.id, s.name]));
  // Si todo el rango es anterior a «Contar desde», no hay nada que contar: se deja tal cual (vacío).
  const clipped = !!countFrom && countFrom > fromReq && countFrom <= to;
  const from = clipped ? countFrom : fromReq;
  const prev = previousRange(from, to);
  const comparable = !countFrom || prev.from >= countFrom;
  const [orders, prevOrders, expenses] = await Promise.all([
    getOrderProfits(from, to, selected),
    comparable ? getOrderProfits(prev.from, prev.to, selected) : [],
    getExpenseInputs(),
  ]);
  const base = { expenses, selectedStores: selected, allStores, storeNames };
  return {
    from,
    to,
    clippedBy: clipped ? countFrom : null,
    current: summarize({ ...base, orders, from, to }),
    previous: comparable && prevOrders.length ? summarize({ ...base, orders: prevOrders, from: prev.from, to: prev.to }) : null,
    orders,
    expenses,
    allStores,
  };
}
