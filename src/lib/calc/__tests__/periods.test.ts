import { describe, expect, it } from "vitest";
import { buildCostIndex, computeOrderProfit, DEFAULT_SETTINGS, expensesFrom, groupDaily, profitAndLoss, splitRange, summarize, type ExpenseInput, type OrderInput } from "..";

const order = (id: string, storeId: string, day: string, price = 24.2): OrderInput => ({
  id, storeId, name: id, processedAt: `${day}T12:00:00Z`, currency: "EUR", fxRateToEur: 1, countryCode: "DE", taxesIncluded: true,
  lines: [{ variantKey: "v", productKey: "p", title: "Taza", quantity: 1, unitPrice: price, discount: 0 }],
  shippingCharged: 0, shippingDiscount: 0, totalTax: null, cancelled: false, refunds: [],
  transactions: [{ kind: "SALE", status: "SUCCESS", gateway: "shopify_payments", amount: price, fee: 0.6 }],
  supplierCost: { total: 10, shipping: 4, source: "supplier" },
});
const profit = (o: OrderInput) => computeOrderProfit(o, buildCostIndex([]), DEFAULT_SETTINGS);
const shared: ExpenseInput = { id: "1", name: "Claude", amount: 31, period: "monthly", startDate: "2026-12-01", endDate: null, storeId: null };
const own: ExpenseInput = { ...shared, id: "2", name: "Shopify A", storeId: "a" };

describe("periodos", () => {
  it("parte en semanas de lunes a domingo y en meses, recortando los extremos", () => {
    // 16/12/2026 es miércoles.
    expect(splitRange("2026-12-16", "2026-12-29", "week")).toEqual([
      { from: "2026-12-16", to: "2026-12-20" },
      { from: "2026-12-21", to: "2026-12-27" },
      { from: "2026-12-28", to: "2026-12-29" },
    ]);
    expect(splitRange("2026-11-20", "2027-01-05", "month").map((p) => p.to)).toEqual(["2026-11-30", "2026-12-31", "2027-01-05"]);
  });

  const base = { from: "2026-12-16", to: "2026-12-22", selectedStores: ["a", "b"], allStores: ["a", "b"], expenses: [shared, own] };
  const orders = [order("1", "a", "2026-12-16"), order("2", "b", "2026-12-20"), order("3", "a", "2026-12-22")].map(profit);

  it("la suma de los periodos cuadra con el total y con el resumen", () => {
    const pl = profitAndLoss({ ...base, orders, unit: "week" });
    const s = summarize({ ...base, orders });
    const add = (k: "profitAfterVat" | "fixedCosts" | "netCollected") => pl.periods.reduce((a, p) => a + p.totals[k], 0);
    expect(pl.periods.map((p) => p.totals.orders)).toEqual([2, 1]);
    for (const k of ["profitAfterVat", "fixedCosts", "netCollected"] as const) {
      expect(add(k)).toBeCloseTo(pl.total[k], 6);
      expect(pl.total[k]).toBeCloseTo(s.totals[k], 6);
    }
    const g = groupDaily(s.daily, "week");
    expect(g.reduce((a, d) => a + d.profitAfterVat, 0)).toBeCloseTo(s.totals.profitAfterVat, 6);
  });

  it("el beneficio por tienda lleva sus gastos fijos y suma el total", () => {
    const s = summarize({ ...base, orders });
    expect(s.byStore.find((x) => x.key === "a")!.fixedCosts).toBeCloseTo(7 + 3.5, 6);
    expect(s.byStore.find((x) => x.key === "b")!.fixedCosts).toBeCloseTo(3.5, 6);
    expect(s.byStore.reduce((a, x) => a + x.profitAfterVat, 0)).toBeCloseTo(s.totals.profitAfterVat, 6);
  });
});

describe("coste real del proveedor", () => {
  it("separa producto y envío sin cambiar el total", () => {
    const o = profit(order("1", "a", "2026-12-16"));
    expect([o.cogsProduct, o.cogsShipping, o.cogs]).toEqual([6, 4, 10]);
  });
});

describe("contar desde", () => {
  it("recorta los gastos periódicos y descarta los puntuales y los acabados antes", () => {
    const once: ExpenseInput = { ...shared, id: "3", period: "once", amount: 50, startDate: "2026-12-05" };
    const ended: ExpenseInput = { ...shared, id: "4", endDate: "2026-12-10" };
    const later: ExpenseInput = { ...once, id: "5", startDate: "2026-12-18" };
    expect(expensesFrom([shared, once, ended, later], "2026-12-16").map((e) => [e.id, e.startDate])).toEqual([
      ["1", "2026-12-16"],
      ["5", "2026-12-18"],
    ]);
  });
});
