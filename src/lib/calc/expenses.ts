import { daysInMonth, daysInYear, eachDay } from "./dates";
import type { ExpenseInput } from "./types";

/**
 * Importe de un gasto imputable a un día concreto (prorrateo diario).
 * - mensual: importe / días de ese mes
 * - anual:   importe / días de ese año
 * - puntual: todo el importe el día de inicio
 */
export function expenseForDay(e: ExpenseInput, day: string): number {
  if (day < e.startDate) return 0;
  if (e.endDate && day > e.endDate) return 0;
  switch (e.period) {
    case "once":
      return day === e.startDate ? e.amount : 0;
    case "monthly":
      return e.amount / daysInMonth(day);
    case "yearly":
      return e.amount / daysInYear(day);
  }
}

/**
 * Parte del gasto que corresponde a la selección de tiendas.
 * Un gasto asignado a una tienda solo cuenta si esa tienda está seleccionada.
 * Un gasto compartido (storeId null) se reparte a partes iguales entre todas las tiendas.
 */
export function expenseShare(e: ExpenseInput, selectedStores: string[], allStores: string[]): number {
  if (e.storeId) return selectedStores.includes(e.storeId) ? 1 : 0;
  if (allStores.length === 0) return 1;
  const sel = selectedStores.filter((s) => allStores.includes(s)).length;
  return sel / allStores.length;
}

/**
 * Aplica «Contar desde»: los gastos periódicos empiezan, como pronto, ese día; los puntuales
 * pagados antes no cuentan (moverlos a esa fecha los sumaría enteros por error).
 */
export function expensesFrom(expenses: ExpenseInput[], countFrom: string | null | undefined): ExpenseInput[] {
  if (!countFrom) return expenses;
  return expenses
    .filter((e) => (!e.endDate || e.endDate >= countFrom) && (e.period !== "once" || e.startDate >= countFrom))
    .map((e) => (e.startDate < countFrom ? { ...e, startDate: countFrom } : e));
}

export interface FixedCostDay {
  day: string;
  total: number;
  byExpense: Record<string, number>;
}

export function fixedCostsByDay(
  expenses: ExpenseInput[],
  from: string,
  to: string,
  selectedStores: string[],
  allStores: string[],
): FixedCostDay[] {
  return eachDay(from, to).map((day) => {
    const byExpense: Record<string, number> = {};
    let total = 0;
    for (const e of expenses) {
      const v = expenseForDay(e, day) * expenseShare(e, selectedStores, allStores);
      if (v !== 0) {
        byExpense[e.id] = v;
        total += v;
      }
    }
    return { day, total, byExpense };
  });
}
