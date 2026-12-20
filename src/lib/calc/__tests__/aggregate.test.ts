import { describe, expect, it } from "vitest";
import {
  buildCostIndex,
  computeOrderProfit,
  DEFAULT_SETTINGS,
  expenseForDay,
  expenseShare,
  previousRange,
  summarize,
  type ExpenseInput,
  type OrderInput,
} from "..";

const claude: ExpenseInput = {
  id: "claude", name: "Claude", amount: 90, period: "monthly", startDate: "2026-01-01", endDate: null, storeId: null,
};

describe("gastos fijos", () => {
  it("mensual se prorratea por los días del mes", () => {
    expect(expenseForDay(claude, "2026-11-10")).toBeCloseTo(3, 6); // 90/30
    expect(expenseForDay(claude, "2026-12-10")).toBeCloseTo(90 / 31, 6);
    expect(expenseForDay(claude, "2025-12-31")).toBe(0); // antes de empezar
  });
  it("anual y puntual", () => {
    expect(expenseForDay({ ...claude, period: "yearly", amount: 365 }, "2026-06-01")).toBeCloseTo(1, 6);
    const once = { ...claude, period: "once" as const, amount: 50, startDate: "2026-11-05" };
    expect(expenseForDay(once, "2026-11-05")).toBe(50);
    expect(expenseForDay(once, "2026-11-06")).toBe(0);
  });
  it("respeta la fecha de fin", () => {
    expect(expenseForDay({ ...claude, endDate: "2026-11-09" }, "2026-11-10")).toBe(0);
  });
  it("compartido se reparte entre tiendas; asignado solo cuenta en su tienda", () => {
    const all = ["mondnah", "spothog"];
    expect(expenseShare(claude, ["mondnah"], all)).toBe(0.5);
    expect(expenseShare(claude, all, all)).toBe(1);
    expect(expenseShare({ ...claude, storeId: "spothog" }, ["mondnah"], all)).toBe(0);
  });
});

describe("summarize", () => {
  const idx = buildCostIndex([
    {
      variantKey: "v1", effectiveFrom: "2026-01-01", productCost: 6, handlingCost: 0,
      shipping: { REST: { first: 4, additional: 2 } },
    },
  ]);
  const mk = (id: string, store: string, day: string, price: number): OrderInput => ({
    id, storeId: store, name: id, processedAt: `${day}T10:00:00Z`, currency: "EUR", fxRateToEur: 1,
    countryCode: "DE", taxesIncluded: true,
    lines: [{ variantKey: "v1", productKey: "p1", title: "Taza", quantity: 1, unitPrice: price, discount: 0 }],
    shippingCharged: 0, shippingDiscount: 0, totalTax: null, refunds: [],
    transactions: [{ kind: "SALE", status: "SUCCESS", gateway: "shopify_payments", amount: price, fee: 0.5 }],
    cancelled: false,
  });
  const orders = [
    mk("a", "mondnah", "2026-11-01", 23.8),
    mk("b", "mondnah", "2026-11-02", 23.8),
    mk("c", "spothog", "2026-11-02", 23.8),
    mk("d", "spothog", "2026-10-20", 23.8), // fuera de rango
  ].map((o) => computeOrderProfit(o, idx, { ...DEFAULT_SETTINGS, vatRegime: "oss" }));

  const s = summarize({
    orders, expenses: [claude], from: "2026-11-01", to: "2026-11-10",
    selectedStores: ["mondnah", "spothog"], allStores: ["mondnah", "spothog"],
  });

  it("totales, IVA acumulado y gastos fijos del periodo", () => {
    const t = s.totals;
    expect(t.orders).toBe(3);
    expect(t.netCollected).toBeCloseTo(71.4, 6);
    expect(t.vat).toBeCloseTo(3 * 3.8, 6); // 23,80 con 19 % incluido = 3,80 de IVA
    expect(t.fixedCosts).toBeCloseTo(30, 6); // 10 días × 3 €/día
    // contribución por pedido: 23,8 − 0,5 − 10 − 3,8 = 9,5
    expect(t.contributionAfterVat).toBeCloseTo(28.5, 6);
    expect(t.profitAfterVat).toBeCloseTo(-1.5, 6);
    expect(t.profitBeforeVat).toBeCloseTo(28.5 + 11.4 - 30, 6);
    expect(t.aov).toBeCloseTo(23.8, 6);
    // punto de equilibrio: 3 €/día de fijos / 9,5 € por pedido
    expect(t.breakevenDailyOrders).toBeCloseTo(3 / 9.5, 6);
    expect(t.breakevenDailySales).toBeCloseTo(3 / (28.5 / 71.4), 6);
  });

  it("la serie diaria cuadra con los totales", () => {
    expect(s.daily).toHaveLength(10);
    const sumAfter = s.daily.reduce((a, d) => a + d.profitAfterVat, 0);
    expect(sumAfter).toBeCloseTo(s.totals.profitAfterVat, 6);
  });

  it("la cascada termina en el beneficio neto", () => {
    const w = s.waterfall.afterVat;
    const total = w.filter((x) => x.kind !== "end").reduce((a, x) => a + x.value, 0);
    expect(total).toBeCloseTo(w[w.length - 1].value, 6);
    const wb = s.waterfall.beforeVat;
    expect(wb.filter((x) => x.kind !== "end").reduce((a, x) => a + x.value, 0)).toBeCloseTo(wb[wb.length - 1].value, 6);
  });

  it("filtrar una tienda reparte los gastos compartidos a la mitad", () => {
    const one = summarize({
      orders, expenses: [claude], from: "2026-11-01", to: "2026-11-10",
      selectedStores: ["mondnah"], allStores: ["mondnah", "spothog"],
    });
    expect(one.totals.orders).toBe(2);
    expect(one.totals.fixedCosts).toBeCloseTo(15, 6);
  });

  it("periodo anterior de igual duración", () => {
    expect(previousRange("2026-11-01", "2026-11-10")).toEqual({ from: "2026-10-22", to: "2026-10-31" });
  });
});

describe("umbral de ventas a distancia UE", () => {
  it("solo cuenta ventas a otros países UE, sin IVA", async () => {
    const { euDistanceSales } = await import("..");
    expect(
      euDistanceSales([
        { country: "DE", netRevenue: 100 },
        { country: "IT", netRevenue: 50 },
        { country: "ES", netRevenue: 999 },
        { country: "CH", netRevenue: 999 },
        { country: null, netRevenue: 999 },
      ]),
    ).toBe(150);
  });
});
