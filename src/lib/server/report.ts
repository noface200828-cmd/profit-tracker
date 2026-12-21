import { defaultUnit, diffDays, profitAndLoss, type PeriodUnit, type ProfitAndLoss, type Totals } from "@/lib/calc";
import { readFilters, sp, type SearchParams } from "@/lib/range";
import { getDashboard, getStores } from "./data";

export const UNITS: { id: string; unit: PeriodUnit; label: string }[] = [
  { id: "dia", unit: "day", label: "Días" },
  { id: "semana", unit: "week", label: "Semanas" },
  { id: "mes", unit: "month", label: "Meses" },
];

export interface ReportRow {
  label: string;
  value: (t: Totals) => number | null;
  /** head = subtotal destacado, end = beneficio final, pct/count = no son euros. */
  kind?: "head" | "end" | "pct" | "count";
}

/** Filas de la cuenta de resultados. Las restas salen en negativo para que la columna se pueda sumar. */
export const ROWS: ReportRow[] = [
  { label: "Pedidos", value: (t) => t.orders, kind: "count" },
  { label: "Ventas brutas", value: (t) => t.grossSales },
  { label: "Descuentos", value: (t) => -t.discounts },
  { label: "Reembolsos", value: (t) => -t.refunds },
  { label: "Ventas cobradas", value: (t) => t.netCollected, kind: "head" },
  { label: "Coste de producto", value: (t) => -t.cogsProduct },
  { label: "Envío del proveedor", value: (t) => -t.cogsShipping },
  { label: "Comisiones de pago", value: (t) => -(t.gatewayFees + t.shopifyFees) },
  { label: "Gastos fijos", value: (t) => -t.fixedCosts },
  { label: "Beneficio sin restar IVA", value: (t) => t.profitBeforeVat, kind: "head" },
  { label: "IVA a liquidar", value: (t) => -t.vat },
  { label: "Beneficio con IVA descontado", value: (t) => t.profitAfterVat, kind: "end" },
  { label: "Margen (IVA descontado)", value: (t) => t.marginAfterVat, kind: "pct" },
];

export async function getReport(searchParams: SearchParams) {
  const q = await searchParams;
  const stores = await getStores();
  const filters = await readFilters(Promise.resolve(q), stores.map((s) => s.id));
  const d = await getDashboard(filters.from, filters.to, filters.selected);
  const unit = UNITS.find((u) => u.id === sp(q.por))?.unit ?? defaultUnit(diffDays(d.from, d.to) + 1);
  const report: ProfitAndLoss = profitAndLoss({
    orders: d.orders, expenses: d.expenses, from: d.from, to: d.to, unit,
    selectedStores: filters.selected, allStores: d.allStores,
  });
  return { stores, filters, unit, from: d.from, to: d.to, clippedBy: d.clippedBy, orders: d.orders, ...report };
}
