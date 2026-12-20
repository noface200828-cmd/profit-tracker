import type { OrderLine, Refund, Transaction } from "@/lib/calc";

/**
 * Convierte un pedido de la GraphQL Admin API a nuestra fila de BD.
 * Usamos SIEMPRE shopMoney (moneda de la tienda, EUR): las comisiones y los
 * payouts van en esa moneda, así que fxRateToEur = 1 salvo tiendas en otra moneda.
 */
type Money = { shopMoney: { amount: string; currencyCode: string } };
const amt = (m: Money | null | undefined) => (m ? Number(m.shopMoney.amount) : 0);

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
      quantity: number;
      originalUnitPriceSet: Money;
      totalDiscountSet: Money;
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

export function mapOrder(o: GqlOrder, storeId: string, fxRateToEur = 1) {
  const lines: OrderLine[] = o.lineItems.nodes.map((l) => ({
    variantKey: l.variant?.id ?? null,
    productKey: l.product?.id ?? null,
    title: l.title,
    variantTitle: l.variantTitle,
    quantity: l.quantity,
    unitPrice: amt(l.originalUnitPriceSet),
    discount: amt(l.totalDiscountSet),
  }));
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
    fee: t.fees.length ? t.fees.reduce((a, f) => a + Number(f.amount.amount), 0) : null,
  }));
  return {
    id: o.id,
    storeId,
    legacyId: String(o.legacyResourceId),
    name: o.name,
    processedAt: new Date(o.processedAt),
    updatedAt: new Date(o.updatedAt),
    currency: o.currencyCode,
    fxRateToEur,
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
