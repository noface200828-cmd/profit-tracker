import { describe, expect, it } from "vitest";
import { customKeys, fxNeeds, mapOrder, type GqlOrder } from "./map";

const m = (shop: number, shopCur: string, pres: number, presCur: string) => ({
  shopMoney: { amount: String(shop), currencyCode: shopCur },
  presentmentMoney: { amount: String(pres), currencyCode: presCur },
});

function order(over: Partial<GqlOrder> = {}): GqlOrder {
  return {
    id: "gid://shopify/Order/1",
    legacyResourceId: "1",
    name: "#1001",
    processedAt: "2026-12-10T10:00:00Z",
    updatedAt: "2026-12-10T10:00:00Z",
    cancelledAt: null,
    test: false,
    taxesIncluded: true,
    currencyCode: "USD",
    presentmentCurrencyCode: "EUR",
    displayFinancialStatus: "PAID",
    displayFulfillmentStatus: "FULFILLED",
    totalTaxSet: m(5.5, "USD", 5, "EUR"),
    shippingAddress: { countryCodeV2: "DE" },
    billingAddress: null,
    shippingLines: { nodes: [{ originalPriceSet: m(5.5, "USD", 5, "EUR"), discountedPriceSet: m(5.5, "USD", 5, "EUR") }] },
    lineItems: {
      nodes: [
        {
          id: "li1",
          title: "Taza",
          variantTitle: "Alemán",
          quantity: 2,
          originalUnitPriceSet: m(22, "USD", 20, "EUR"),
          totalDiscountSet: m(0, "USD", 0, "EUR"),
          discountAllocations: [{ allocatedAmountSet: m(4.4, "USD", 4, "EUR") }],
          variant: { id: "v1" },
          product: { id: "p1" },
        },
        {
          id: "li2",
          title: "Heated Gamer Robe",
          variantTitle: "XL",
          quantity: 1,
          originalUnitPriceSet: m(33, "USD", 30, "EUR"),
          totalDiscountSet: m(0, "USD", 0, "EUR"),
          discountAllocations: [],
          variant: null,
          product: null,
        },
      ],
    },
    refunds: [],
    transactions: [
      {
        kind: "SALE",
        status: "SUCCESS",
        gateway: "shopify_payments",
        amountSet: m(77, "USD", 71, "EUR"),
        fees: [{ amount: { amount: "1.00", currencyCode: "GBP" } }],
      },
    ],
    ...over,
  };
}

describe("mapOrder moneda", () => {
  it("usa lo que pagó el cliente en EUR aunque la tienda esté en USD", () => {
    const rate = (c: string) => (c === "GBP" ? 1.2 : 1);
    const r = mapOrder(order(), "s1", rate);
    expect(r.currency).toBe("EUR");
    expect(r.fxRateToEur).toBe(1);
    expect(r.lines[0].unitPrice).toBe(20);
    expect(r.lines[0].discount).toBe(4); // discountAllocations, no totalDiscountSet
    expect(r.shippingCharged).toBe(5);
    expect(r.transactions[0].amount).toBe(71);
    expect(r.transactions[0].fee).toBeCloseTo(1.2); // comisión GBP convertida
  });

  it("convierte con el cambio del día si nadie pagó en EUR", () => {
    const o = order({ presentmentCurrencyCode: "USD" });
    const r = mapOrder(o, "s1", (c) => (c === "USD" ? 0.9 : c === "GBP" ? 1.2 : 1));
    expect(r.lines[0].unitPrice).toBeCloseTo(19.8);
    expect(fxNeeds(o).map((n) => n.currency).sort()).toEqual(["GBP", "USD"]);
  });

  it("líneas sin variante reciben una clave estable para poder ponerles coste", () => {
    const r = mapOrder(order(), "s1");
    expect(r.lines[1].variantKey).toBe(customKeys("s1", "Heated Gamer Robe", "XL").variantKey);
    expect(r.lines[1].productKey).toBe("custom:s1:heated gamer robe");
  });
});
