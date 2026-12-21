import { computeTotals, type DailyPoint, type Totals } from "./aggregate";
import { addDays, daysInMonth, eachDay } from "./dates";
import { fixedCostsByDay } from "./expenses";
import type { ExpenseInput, OrderProfit } from "./types";

export type PeriodUnit = "day" | "week" | "month";

export interface Period {
  /** Primer y último día del periodo dentro del rango (ambos incluidos). */
  from: string;
  to: string;
}

/** Trozos por defecto para que quepan en pantalla. */
export function defaultUnit(days: number): PeriodUnit {
  return days <= 14 ? "day" : days <= 92 ? "week" : "month";
}

function endOf(day: string, unit: PeriodUnit): string {
  if (unit === "day") return day;
  if (unit === "month") return `${day.slice(0, 8)}${String(daysInMonth(day)).padStart(2, "0")}`;
  const dow = (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7; // lunes = 0
  return addDays(day, 6 - dow);
}

/** Parte un rango en días, semanas (lunes a domingo) o meses naturales. */
export function splitRange(from: string, to: string, unit: PeriodUnit): Period[] {
  const out: Period[] = [];
  for (let d = from; d <= to; ) {
    const end = endOf(d, unit);
    out.push({ from: d, to: end < to ? end : to });
    d = addDays(end, 1);
  }
  return out;
}

export interface ProfitAndLoss {
  periods: (Period & { totals: Totals })[];
  total: Totals;
}

/** Cuenta de resultados: los mismos totales del resumen, uno por periodo y uno global. */
export function profitAndLoss(p: {
  orders: OrderProfit[];
  expenses: ExpenseInput[];
  from: string;
  to: string;
  unit: PeriodUnit;
  selectedStores: string[];
  allStores: string[];
}): ProfitAndLoss {
  const orders = p.orders.filter((o) => o.day >= p.from && o.day <= p.to && p.selectedStores.includes(o.storeId));
  const fixed = fixedCostsByDay(p.expenses, p.from, p.to, p.selectedStores, p.allStores);
  const totalsFor = ({ from, to }: Period) =>
    computeTotals(
      orders.filter((o) => o.day >= from && o.day <= to),
      fixed.reduce((a, f) => (f.day >= from && f.day <= to ? a + f.total : a), 0),
      eachDay(from, to).length,
    );
  return {
    periods: splitRange(p.from, p.to, p.unit).map((x) => ({ ...x, totals: totalsFor(x) })),
    total: totalsFor({ from: p.from, to: p.to }),
  };
}

/** Agrupa la serie diaria en periodos para que un rango largo se pueda leer. */
export function groupDaily(daily: DailyPoint[], unit: PeriodUnit): (DailyPoint & { to: string })[] {
  if (daily.length === 0) return [];
  return splitRange(daily[0].day, daily[daily.length - 1].day, unit).map(({ from, to }) => {
    const acc = { day: from, to, revenue: 0, costs: 0, profitAfterVat: 0, profitBeforeVat: 0, vat: 0, orders: 0 };
    for (const d of daily) {
      if (d.day < from || d.day > to) continue;
      acc.revenue += d.revenue;
      acc.costs += d.costs;
      acc.profitAfterVat += d.profitAfterVat;
      acc.profitBeforeVat += d.profitBeforeVat;
      acc.vat += d.vat;
      acc.orders += d.orders;
    }
    return acc;
  });
}
