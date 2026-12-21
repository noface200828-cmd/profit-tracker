import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDays, type ShippingCost } from "@/lib/calc";
import { todayMadrid } from "@/lib/range";
import { getOrderProfits } from "./data";

export const SHIP_KEYS = ["DE", "IT", "REST"] as const;

export interface CostRow {
  variantId: string;
  storeId: string;
  storeName: string;
  productTitle: string;
  productStatus: string;
  variantTitle: string;
  sku: string | null;
  price: number | null;
  supplierId: string | null;
  /** El proveedor ya manda el coste real de sus pedidos (Printify): no hace falta rellenarlo. */
  auto: boolean;
  /** Producto oculto en Productos. */
  hidden: boolean;
  /** Unidades vendidas en los últimos 90 días (o desde «Contar desde») a las que aún les falta el coste. */
  unitsMissing: number;
  current: {
    effectiveFrom: string;
    productCost: number;
    handlingCost: number;
    shipping: Record<string, ShippingCost>;
  } | null;
  history: { effectiveFrom: string; productCost: number; handlingCost: number; shipping: Record<string, ShippingCost> }[];
}

export async function getCostRows(): Promise<CostRow[]> {
  const db = await getDb();
  const rows = await db
    .select({ v: schema.variants, p: schema.products, s: schema.stores })
    .from(schema.variants)
    .innerJoin(schema.products, eq(schema.products.id, schema.variants.productId))
    .innerJoin(schema.stores, eq(schema.stores.id, schema.variants.storeId));
  const today = todayMadrid();
  const [costs, supplied, orders] = await Promise.all([
    db.select().from(schema.variantCosts),
    db.select({ skus: schema.supplierOrderCosts.skus }).from(schema.supplierOrderCosts),
    getOrderProfits(addDays(today, -89), today),
  ]);
  const autoSkus = new Set(supplied.flatMap((x) => x.skus ?? []));
  const unitsMissing = new Map<string, number>();
  for (const o of orders)
    for (const l of o.lines)
      if (l.missingCost && l.variantKey) unitsMissing.set(l.variantKey, (unitsMissing.get(l.variantKey) ?? 0) + l.quantity);
  const byVariant = new Map<string, typeof costs>();
  for (const c of costs) byVariant.set(c.variantId, [...(byVariant.get(c.variantId) ?? []), c]);
  return rows
    // Lo borrado en Shopify solo interesa si se vendió y aún le falta el coste.
    .filter(({ v, p }) => (!v.deleted && p.status !== "DELETED") || unitsMissing.has(v.id))
    .map(({ v, p, s }) => {
      const hist = (byVariant.get(v.id) ?? [])
        .map((c) => ({ effectiveFrom: String(c.effectiveFrom), productCost: c.productCost, handlingCost: c.handlingCost, shipping: c.shipping }))
        .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
      const current = [...hist].reverse().find((h) => h.effectiveFrom <= today) ?? hist[0] ?? null;
      return {
        variantId: v.id, storeId: s.id, storeName: s.name, productTitle: p.title, productStatus: p.status,
        variantTitle: v.title, sku: v.sku, price: v.price, supplierId: v.supplierId, current, history: hist,
        auto: !!v.sku && autoSkus.has(v.sku), hidden: p.trackStatus === "hidden", unitsMissing: unitsMissing.get(v.id) ?? 0,
      };
    })
    .sort((a, b) => a.storeName.localeCompare(b.storeName) || a.productTitle.localeCompare(b.productTitle) || a.variantTitle.localeCompare(b.variantTitle));
}

export interface CostInput {
  variantId: string;
  effectiveFrom: string;
  productCost: number;
  handlingCost: number;
  shipping: Record<string, ShippingCost>;
  supplierId?: string | null;
}

export async function upsertCost(c: CostInput) {
  const db = await getDb();
  const values = {
    variantId: c.variantId, effectiveFrom: c.effectiveFrom, productCost: c.productCost,
    handlingCost: c.handlingCost, shipping: c.shipping,
  };
  await db
    .insert(schema.variantCosts)
    .values(values)
    .onConflictDoUpdate({ target: [schema.variantCosts.variantId, schema.variantCosts.effectiveFrom], set: values });
  if (c.supplierId !== undefined)
    await db.update(schema.variants).set({ supplierId: c.supplierId || null }).where(eq(schema.variants.id, c.variantId));
}

export const CSV_HEADERS = [
  "tienda", "producto", "variante", "sku", "variant_id", "proveedor", "vigente_desde",
  "coste_producto", "coste_manipulacion",
  "envio_DE_primera", "envio_DE_adicional", "envio_IT_primera", "envio_IT_adicional", "envio_REST_primera", "envio_REST_adicional",
];
