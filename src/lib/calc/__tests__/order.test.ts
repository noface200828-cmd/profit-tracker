import { describe, expect, it } from "vitest";
import {
  buildCostIndex,
  computeOrderProfit,
  DEFAULT_SETTINGS,
  type CalcSettings,
  type OrderInput,
  type VariantCost,
} from "..";

// Los tests de IVA por país usan el régimen OSS; hay un test aparte para el IVA español (sin OSS).
const S: CalcSettings = { ...DEFAULT_SETTINGS, vatRegime: "oss" };

const mugCost: VariantCost = {
  variantKey: "mug-white-11oz",
  effectiveFrom: "2026-01-01",
  productCost: 6.5,
  handlingCost: 0,
  shipping: {
    DE: { first: 4.2, additional: 2.5 },
    IT: { first: 5.1, additional: 3.0 },
    REST: { first: 6.0, additional: 3.5 },
  },
};
const idx = buildCostIndex([mugCost]);

function order(over: Partial<OrderInput> = {}): OrderInput {
  return {
    id: "o1",
    storeId: "mondnah",
    name: "#1001",
    processedAt: "2026-11-10T10:00:00Z",
    currency: "EUR",
    fxRateToEur: 1,
    countryCode: "DE",
    taxesIncluded: true,
    lines: [
      { variantKey: "mug-white-11oz", productKey: "mug", title: "Taza", quantity: 1, unitPrice: 24.99, discount: 0 },
    ],
    shippingCharged: 4.99,
    shippingDiscount: 0,
    totalTax: null,
    refunds: [],
    transactions: [{ kind: "SALE", status: "SUCCESS", gateway: "shopify_payments", amount: 29.98, fee: 0.82 }],
    cancelled: false,
    ...over,
  };
}

describe("computeOrderProfit", () => {
  it("pedido normal a Alemania (IVA 19 % incluido, comisión real)", () => {
    const r = computeOrderProfit(order(), idx, S);
    expect(r.collected).toBeCloseTo(29.98, 6);
    expect(r.vat).toBeCloseTo(29.98 - 29.98 / 1.19, 6); // 4,7868
    expect(r.gatewayFees).toBeCloseTo(0.82, 6);
    expect(r.shopifyFees).toBe(0);
    expect(r.cogs).toBeCloseTo(6.5 + 4.2, 6);
    expect(r.profitBeforeVat).toBeCloseTo(29.98 - 0.82 - 10.7, 6); // 18,46
    expect(r.profitAfterVat).toBeCloseTo(18.46 - 4.786723, 5);
    expect(r.netRevenue).toBeCloseTo(29.98 / 1.19, 6);
    expect(r.incomplete).toBe(false);
    expect(r.usedFeeFallback).toBe(false);
    expect(r.cogsSource).toBe("manual");
  });

  it("mismo pedido a Italia usa IVA 22 % y envío de Italia", () => {
    const r = computeOrderProfit(order({ countryCode: "IT" }), idx, S);
    expect(r.vatRate).toBe(0.22);
    expect(r.vat).toBeCloseTo(29.98 - 29.98 / 1.22, 6);
    expect(r.cogs).toBeCloseTo(6.5 + 5.1, 6);
    expect(r.profitAfterVat).toBeCloseTo(29.98 - 0.82 - 11.6 - (29.98 - 29.98 / 1.22), 6);
  });

  it("sin OSS (régimen de origen): IVA español 21 % también para Alemania e Italia", () => {
    const S2 = { ...S, vatRegime: "origin" as const };
    const de = computeOrderProfit(order(), idx, S2);
    const it_ = computeOrderProfit(order({ countryCode: "IT" }), idx, S2);
    expect(de.vatRate).toBe(0.21);
    expect(it_.vatRate).toBe(0.21);
    expect(de.vat).toBeCloseTo(29.98 - 29.98 / 1.21, 6);
    expect(computeOrderProfit(order({ countryCode: "CH" }), idx, S2).vat).toBe(0);
  });

  it("país sin tarifa de envío propia usa REST; fuera de la UE no hay IVA", () => {
    const r = computeOrderProfit(order({ countryCode: "CH" }), idx, S);
    expect(r.vat).toBe(0);
    expect(r.cogs).toBeCloseTo(6.5 + 6.0, 6);
  });

  it("descuento: se resta antes de calcular el IVA", () => {
    const r = computeOrderProfit(
      order({
        lines: [{ variantKey: "mug-white-11oz", productKey: "mug", title: "Taza", quantity: 2, unitPrice: 24.99, discount: 5 }],
        transactions: [{ kind: "SALE", status: "SUCCESS", gateway: "shopify_payments", amount: 49.97, fee: 1.2 }],
      }),
      idx,
      S,
    );
    expect(r.grossSales).toBeCloseTo(49.98 + 4.99, 6);
    expect(r.discounts).toBeCloseTo(5, 6);
    expect(r.collected).toBeCloseTo(49.97, 6);
    expect(r.vat).toBeCloseTo(49.97 - 49.97 / 1.19, 6);
    // 2 tazas: primera 4,20 + adicional 2,50
    expect(r.cogs).toBeCloseTo(13 + 4.2 + 2.5, 6);
    expect(r.units).toBe(2);
  });

  it("reembolso parcial: baja ingresos e IVA, la comisión NO se devuelve y el COGS se mantiene (ya enviado)", () => {
    const r = computeOrderProfit(
      order({
        refunds: [{ createdAt: "2026-11-15T10:00:00Z", amount: 10, lines: [] }],
      }),
      idx,
      S,
    );
    expect(r.refunds).toBe(10);
    expect(r.netCollected).toBeCloseTo(19.98, 6);
    expect(r.vat).toBeCloseTo(19.98 - 19.98 / 1.19, 6);
    expect(r.gatewayFees).toBeCloseTo(0.82, 6);
    expect(r.cogs).toBeCloseTo(10.7, 6);
    expect(r.profitBeforeVat).toBeCloseTo(19.98 - 0.82 - 10.7, 6);
  });

  it("reembolso total de un pedido cancelado antes de enviar: sin COGS, solo pierdes la comisión", () => {
    const r = computeOrderProfit(
      order({
        cancelled: true,
        refunds: [
          {
            createdAt: "2026-11-10T12:00:00Z",
            amount: 29.98,
            lines: [{ variantKey: "mug-white-11oz", quantity: 1, subtotal: 24.99, restock: true }],
          },
        ],
      }),
      idx,
      S,
    );
    expect(r.netCollected).toBeCloseTo(0, 6);
    expect(r.vat).toBeCloseTo(0, 6);
    expect(r.cogs).toBe(0);
    expect(r.profitAfterVat).toBeCloseTo(-0.82, 6);
  });

  it("producto sin coste: no rompe el cálculo y marca el pedido como incompleto", () => {
    const r = computeOrderProfit(
      order({
        lines: [
          { variantKey: "mug-white-11oz", productKey: "mug", title: "Taza", quantity: 1, unitPrice: 24.99, discount: 0 },
          { variantKey: "mug-black-new", productKey: "mug2", title: "Taza negra", quantity: 1, unitPrice: 26.99, discount: 0 },
        ],
      }),
      idx,
      S,
    );
    expect(r.incomplete).toBe(true);
    expect(r.missingCostVariants).toEqual(["mug-black-new"]);
    expect(r.cogsSource).toBe("partial");
    expect(r.cogs).toBeCloseTo(10.7, 6); // solo la taza con coste
    expect(r.lines[1].missingCost).toBe(true);
    expect(Number.isFinite(r.profitAfterVat)).toBe(true);
  });

  it("historial de costes: un pedido antiguo usa el coste antiguo", () => {
    const idx2 = buildCostIndex([
      mugCost,
      { ...mugCost, effectiveFrom: "2026-11-01", productCost: 8.0 },
    ]);
    const old = computeOrderProfit(order({ processedAt: "2026-10-31T21:00:00Z" }), idx2, S); // 22:00 Madrid, 31-oct
    const neu = computeOrderProfit(order({ processedAt: "2026-10-31T23:30:00Z" }), idx2, S); // 00:30 Madrid, 1-nov
    expect(old.day).toBe("2026-10-31");
    expect(neu.day).toBe("2026-11-01");
    expect(old.cogsProduct).toBeCloseTo(6.5, 6);
    expect(neu.cogsProduct).toBeCloseTo(8.0, 6);
  });

  it("moneda distinta: todo se convierte a EUR con el tipo de cambio", () => {
    const r = computeOrderProfit(
      order({
        currency: "CHF",
        fxRateToEur: 0.95,
        countryCode: "CH",
        lines: [{ variantKey: "mug-white-11oz", productKey: "mug", title: "Taza", quantity: 1, unitPrice: 30, discount: 0 }],
        shippingCharged: 5,
        transactions: [{ kind: "SALE", status: "SUCCESS", gateway: "shopify_payments", amount: 35, fee: 1 }],
      }),
      // costes en CHF para este test: 6,5 + 6 (REST) = 12,5 CHF
      idx,
      S,
    );
    expect(r.collected).toBeCloseTo(35 * 0.95, 6);
    expect(r.gatewayFees).toBeCloseTo(0.95, 6);
    expect(r.profitBeforeVat).toBeCloseTo((35 - 1 - 12.5) * 0.95, 6);
  });

  it("el coste real del proveedor (Printify) manda sobre el manual", () => {
    const r = computeOrderProfit(order({ supplierCost: { total: 12.34, source: "printify" } }), idx, S);
    expect(r.cogs).toBeCloseTo(12.34, 6);
    expect(r.cogsSource).toBe("supplier");
    expect(r.lines[0].cogs).toBeCloseTo(12.34, 6);
  });

  it("con SKUs, Printify solo cubre sus líneas: el resto usa coste manual o queda sin coste", () => {
    const lines = [
      { variantKey: "mug-white-11oz", productKey: "mug", title: "Taza", sku: "PFY-1", quantity: 1, unitPrice: 24.99, discount: 0 },
      { variantKey: "steher", productKey: "steher", title: "Der Steher", sku: "STEH-1", quantity: 1, unitPrice: 15, discount: 0 },
    ];
    const r = computeOrderProfit(order({ lines, supplierCost: { total: 10, source: "printify", skus: ["PFY-1"] } }), idx, S);
    expect(r.cogs).toBeCloseTo(10, 6); // Der Steher no tiene coste manual
    expect(r.cogsSource).toBe("partial");
    expect(r.lines[0].cogs).toBeCloseTo(10, 6);
    expect(r.lines[1].missingCost).toBe(true);
    expect(r.lines[0].missingCost).toBe(false);

    const withCost = buildCostIndex([
      mugCost,
      { variantKey: "steher", effectiveFrom: "2026-01-01", productCost: 3, handlingCost: 0, shipping: { REST: { first: 1, additional: 1 } } },
    ]);
    const r2 = computeOrderProfit(order({ lines, supplierCost: { total: 10, source: "printify", skus: ["PFY-1"] } }), withCost, S);
    expect(r2.cogs).toBeCloseTo(14, 6); // 10 Printify + 3 producto + 1 envío
    expect(r2.cogsSource).toBe("supplier");
  });

  it("si los SKUs del proveedor no casan con ninguna línea, su coste cubre todo el pedido", () => {
    const r = computeOrderProfit(order({ supplierCost: { total: 9, source: "printify", skus: ["OTRO"] } }), idx, S);
    expect(r.cogs).toBeCloseTo(9, 6);
    expect(r.cogsSource).toBe("supplier");
  });

  it("sin comisión real usa la regla % + fijo y lo marca", () => {
    const r = computeOrderProfit(
      order({ transactions: [{ kind: "SALE", status: "SUCCESS", gateway: "shopify_payments", amount: 29.98, fee: null }] }),
      idx,
      S,
    );
    expect(r.usedFeeFallback).toBe(true);
    expect(r.gatewayFees).toBeCloseTo(29.98 * 0.019 + 0.25, 6);
  });

  it("pasarela externa (PayPal) paga además la comisión de transacción de Shopify", () => {
    const r = computeOrderProfit(
      order({ transactions: [{ kind: "SALE", status: "SUCCESS", gateway: "paypal", amount: 29.98, fee: null }] }),
      idx,
      S,
    );
    expect(r.gatewayFees).toBeCloseTo(29.98 * 0.0349 + 0.35, 6);
    expect(r.shopifyFees).toBeCloseTo(29.98 * 0.02, 6);
  });

  it("precios SIN IVA: el IVA se añade encima y el beneficio s/IVA es mayor", () => {
    const r = computeOrderProfit(order({ taxesIncluded: false }), idx, S);
    expect(r.collected).toBeCloseTo(29.98 * 1.19, 6);
    expect(r.vat).toBeCloseTo(29.98 * 0.19, 6);
    expect(r.netRevenue).toBeCloseTo(29.98, 6);
  });

  it("las líneas suman lo mismo que el pedido", () => {
    const r = computeOrderProfit(
      order({
        lines: [
          { variantKey: "mug-white-11oz", productKey: "mug", title: "Taza", quantity: 2, unitPrice: 24.99, discount: 2 },
          { variantKey: "mug-white-11oz-b", productKey: "mug", title: "Taza B", quantity: 1, unitPrice: 19.99, discount: 0 },
        ],
        refunds: [{ createdAt: "2026-11-12T10:00:00Z", amount: 7, lines: [] }],
      }),
      buildCostIndex([mugCost, { ...mugCost, variantKey: "mug-white-11oz-b" }]),
      S,
    );
    const sum = (k: "netCollected" | "vat" | "fees" | "cogs" | "profitAfterVat" | "profitBeforeVat") =>
      r.lines.reduce((a, l) => a + l[k], 0);
    expect(sum("netCollected")).toBeCloseTo(r.netCollected, 6);
    expect(sum("vat")).toBeCloseTo(r.vat, 6);
    expect(sum("cogs")).toBeCloseTo(r.cogs, 6);
    expect(sum("profitAfterVat")).toBeCloseTo(r.profitAfterVat, 6);
    expect(sum("profitBeforeVat")).toBeCloseTo(r.profitBeforeVat, 6);
  });
});
