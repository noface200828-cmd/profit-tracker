import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { LineProfit, OrderProfit } from "@/lib/calc";
import { todayMadrid } from "@/lib/range";
import { getOrderProfits, getStores } from "./data";

/**
 * Productos y su estado de testeo.
 *
 * Estado efectivo: `track_status` si alguien lo ha marcado (desde la app o por código);
 * si no, se deduce de Shopify: ACTIVE -> "active" (corriendo), cualquier otro -> "killed" (muerto).
 *
 * Para cambiarlo por código (p. ej. Claude tras testear o matar un producto):
 *   await setProductStatus("gid://shopify/Product/123", "killed");
 *   await setProductStatus(["gid://…/1", "gid://…/2"], "active", { testedFrom: "2026-12-01" });
 *   await setProductStatus(id, null); // vuelve a seguir el estado de Shopify
 */

export type TrackStatus = "active" | "killed";
export const TRACK_STATUSES: readonly TrackStatus[] = ["active", "killed"];
export const isTrackStatus = (v: unknown): v is TrackStatus => v === "active" || v === "killed";

type ProductRow = typeof schema.products.$inferSelect;

export function effectiveStatus(p: Pick<ProductRow, "trackStatus" | "status">): TrackStatus {
  if (isTrackStatus(p.trackStatus)) return p.trackStatus;
  return p.status === "ACTIVE" ? "active" : "killed";
}

/** Totales de un producto (o variante) en un rango, sumando sus líneas de pedido. */
export interface ProductStats {
  orders: number;
  units: number;
  /** Lo que pagaron los clientes por estas líneas (incl. su parte de envío), menos reembolsos. */
  netCollected: number;
  vat: number;
  fees: number;
  cogs: number;
  profitAfterVat: number;
  profitBeforeVat: number;
  /** Beneficio IVA descontado / ingresos sin IVA. null si no hay ingresos. */
  marginAfterVat: number | null;
  /** Beneficio sin restar IVA / ventas cobradas. */
  marginBeforeVat: number | null;
  /** Alguna línea no tiene coste: el beneficio es una estimación por arriba. */
  missingCost: boolean;
}

function emptyAcc() {
  return { orderIds: new Set<string>(), units: 0, netCollected: 0, vat: 0, fees: 0, cogs: 0, profitAfterVat: 0, profitBeforeVat: 0, missingCost: false };
}
type Acc = ReturnType<typeof emptyAcc>;

function addLine(acc: Acc, orderId: string, l: LineProfit) {
  acc.orderIds.add(orderId);
  acc.units += l.quantity;
  acc.netCollected += l.netCollected;
  acc.vat += l.vat;
  acc.fees += l.fees;
  acc.cogs += l.cogs;
  acc.profitAfterVat += l.profitAfterVat;
  acc.profitBeforeVat += l.profitBeforeVat;
  if (l.missingCost) acc.missingCost = true;
}

function finish(acc: Acc): ProductStats {
  const revenue = acc.netCollected - acc.vat;
  return {
    orders: acc.orderIds.size,
    units: acc.units,
    netCollected: acc.netCollected,
    vat: acc.vat,
    fees: acc.fees,
    cogs: acc.cogs,
    profitAfterVat: acc.profitAfterVat,
    profitBeforeVat: acc.profitBeforeVat,
    marginAfterVat: Math.abs(revenue) > 1e-9 ? acc.profitAfterVat / revenue : null,
    marginBeforeVat: Math.abs(acc.netCollected) > 1e-9 ? acc.profitBeforeVat / acc.netCollected : null,
    missingCost: acc.missingCost,
  };
}

/** Agrupa las líneas de los pedidos por producto. */
export function statsByProduct(orders: OrderProfit[]): Map<string, ProductStats> {
  const accs = new Map<string, Acc>();
  for (const o of orders) {
    for (const l of o.lines) {
      if (!l.productKey) continue;
      let a = accs.get(l.productKey);
      if (!a) accs.set(l.productKey, (a = emptyAcc()));
      addLine(a, o.orderId, l);
    }
  }
  return new Map([...accs].map(([k, a]) => [k, finish(a)]));
}

export interface ProductListItem {
  id: string;
  title: string;
  imageUrl: string | null;
  storeId: string;
  storeName: string;
  shopifyStatus: string;
  trackStatus: TrackStatus | null;
  status: TrackStatus;
  testedFrom: string | null;
  killedAt: string | null;
  variantCount: number;
  /** null = sin ventas en el rango. */
  stats: ProductStats | null;
}

const dateStr = (d: unknown) => (d == null ? null : String(d));

function toItem(p: ProductRow, storeName: string, variantCount: number, stats: ProductStats | null): ProductListItem {
  return {
    id: p.id,
    title: p.title,
    imageUrl: p.imageUrl,
    storeId: p.storeId,
    storeName,
    shopifyStatus: p.status,
    trackStatus: isTrackStatus(p.trackStatus) ? p.trackStatus : null,
    status: effectiveStatus(p),
    testedFrom: dateStr(p.testedFrom),
    killedAt: dateStr(p.killedAt),
    variantCount,
    stats,
  };
}

async function variantCounts(productIds: string[]): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  if (productIds.length === 0) return m;
  const db = await getDb();
  for (let i = 0; i < productIds.length; i += 1000) {
    const rows = await db
      .select({ productId: schema.variants.productId })
      .from(schema.variants)
      .where(and(inArray(schema.variants.productId, productIds.slice(i, i + 1000)), eq(schema.variants.deleted, false)));
    for (const r of rows) m.set(r.productId, (m.get(r.productId) ?? 0) + 1);
  }
  return m;
}

/**
 * Productos (de las tiendas indicadas) con su estado y, para el rango, unidades,
 * pedidos, ventas y beneficio calculados a partir de las líneas de pedido reales.
 * Orden: más ventas primero; luego por nombre.
 */
export async function listProducts(opts: { from: string; to: string; storeIds?: string[]; status?: TrackStatus }): Promise<ProductListItem[]> {
  const db = await getDb();
  const stores = await getStores();
  const storeNames = new Map(stores.map((s) => [s.id, s.name]));
  const rows = opts.storeIds?.length
    ? await db.select().from(schema.products).where(inArray(schema.products.storeId, opts.storeIds))
    : await db.select().from(schema.products);
  const visible = rows.filter(isListed);
  const filtered = opts.status ? visible.filter((p) => effectiveStatus(p) === opts.status) : visible;
  const [orders, counts] = await Promise.all([
    getOrderProfits(opts.from, opts.to, opts.storeIds),
    variantCounts(filtered.map((p) => p.id)),
  ]);
  const stats = statsByProduct(orders);
  return filtered
    .map((p) => toItem(p, storeNames.get(p.storeId) ?? p.storeId, counts.get(p.id) ?? 0, stats.get(p.id) ?? null))
    .sort((a, b) => (b.stats?.netCollected ?? 0) - (a.stats?.netCollected ?? 0) || a.title.localeCompare(b.title, "es"));
}

/** Se muestra en Productos: ni oculto por el dueño ni borrado en Shopify sin marca propia. */
function isListed(p: { status: string; trackStatus: string | null }) {
  if (p.trackStatus === "hidden") return false;
  return p.status !== "DELETED" || p.trackStatus != null;
}

/**
 * Oculta (o vuelve a mostrar) productos en la sección Productos. No borra nada:
 * sus pedidos siguen en la base de datos y en el beneficio.
 */
export async function setProductsHidden(ids: string[], hidden = true): Promise<number> {
  if (!ids.length) return 0;
  const db = await getDb();
  const res = await db
    .update(schema.products)
    .set({ trackStatus: hidden ? "hidden" : null })
    .where(inArray(schema.products.id, ids))
    .returning({ id: schema.products.id });
  return res.length;
}

/** Cuántos productos hay en cada pestaña (sin calcular pedidos). */
export async function countProductsByStatus(storeIds?: string[]): Promise<Record<TrackStatus, number>> {
  const db = await getDb();
  const rows = await db
    .select({ status: schema.products.status, trackStatus: schema.products.trackStatus, storeId: schema.products.storeId })
    .from(schema.products);
  const out: Record<TrackStatus, number> = { active: 0, killed: 0 };
  for (const r of rows) {
    if (storeIds?.length && !storeIds.includes(r.storeId)) continue;
    if (!isListed(r)) continue;
    out[effectiveStatus(r)]++;
  }
  return out;
}

export interface VariantRow {
  key: string;
  title: string;
  sku: string | null;
  price: number | null;
  deleted: boolean;
  stats: ProductStats | null;
}

export interface ProductOrderRow {
  orderId: string;
  name: string;
  day: string;
  country: string | null;
  units: number;
  netCollected: number;
  profitAfterVat: number;
  profitBeforeVat: number;
  missingCost: boolean;
}

export interface ProductDetail {
  product: ProductListItem;
  variants: VariantRow[];
  orders: ProductOrderRow[];
}

/** Ficha de un producto: totales, variantes y pedidos que lo contienen dentro del rango. */
export async function getProductDetail(id: string, from: string, to: string): Promise<ProductDetail | null> {
  const db = await getDb();
  const p = await db.query.products.findFirst({ where: eq(schema.products.id, id) });
  if (!p) return null;
  const [store, variantRows, orders] = await Promise.all([
    db.query.stores.findFirst({ where: eq(schema.stores.id, p.storeId) }),
    db.select().from(schema.variants).where(eq(schema.variants.productId, id)),
    getOrderProfits(from, to, [p.storeId]),
  ]);

  const total = emptyAcc();
  const byVariant = new Map<string, { title: string; acc: Acc }>();
  const orderRows: ProductOrderRow[] = [];
  for (const o of orders) {
    const lines = o.lines.filter((l) => l.productKey === id);
    if (lines.length === 0) continue;
    const row = emptyAcc();
    for (const l of lines) {
      addLine(total, o.orderId, l);
      addLine(row, o.orderId, l);
      const key = l.variantKey ?? `sin-variante:${l.variantTitle ?? ""}`;
      let v = byVariant.get(key);
      if (!v) byVariant.set(key, (v = { title: l.variantTitle || "Sin variante", acc: emptyAcc() }));
      addLine(v.acc, o.orderId, l);
    }
    orderRows.push({
      orderId: o.orderId,
      name: o.name,
      day: o.day,
      country: o.country,
      units: row.units,
      netCollected: row.netCollected,
      profitAfterVat: row.profitAfterVat,
      profitBeforeVat: row.profitBeforeVat,
      missingCost: row.missingCost,
    });
  }

  const variants: VariantRow[] = [];
  const seen = new Set<string>();
  for (const v of variantRows) {
    const sold = byVariant.get(v.id);
    seen.add(v.id);
    if (v.deleted && !sold) continue;
    variants.push({ key: v.id, title: v.title, sku: v.sku, price: v.price, deleted: v.deleted, stats: sold ? finish(sold.acc) : null });
  }
  // Líneas cuya variante ya no está en la tabla (borrada en Shopify antes de sincronizar).
  for (const [key, v] of byVariant) {
    if (seen.has(key)) continue;
    variants.push({ key, title: v.title, sku: null, price: null, deleted: true, stats: finish(v.acc) });
  }
  variants.sort((a, b) => (b.stats?.units ?? 0) - (a.stats?.units ?? 0) || a.title.localeCompare(b.title, "es"));
  orderRows.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));

  const liveVariants = variantRows.filter((v) => !v.deleted).length;
  return {
    product: toItem(p, store?.name ?? p.storeId, liveVariants, total.orderIds.size ? finish(total) : null),
    variants,
    orders: orderRows,
  };
}

/**
 * Marca uno o varios productos como corriendo ("active") o muerto ("killed").
 * `null` borra la marca y vuelve a seguir el estado de Shopify.
 * Al matar se guarda `killed_at` (hoy, Madrid, salvo que se indique); al reactivar se borra.
 * Devuelve cuántos productos se han actualizado.
 */
export async function setProductStatus(
  ids: string | string[],
  status: TrackStatus | null,
  opts: { testedFrom?: string | null; killedAt?: string | null } = {},
): Promise<number> {
  const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
  if (list.length === 0) return 0;
  if (status !== null && !isTrackStatus(status)) throw new Error(`Estado no válido: ${String(status)}`);
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (opts.testedFrom && !day.test(opts.testedFrom)) throw new Error("testedFrom debe ser yyyy-mm-dd");
  if (opts.killedAt && !day.test(opts.killedAt)) throw new Error("killedAt debe ser yyyy-mm-dd");

  const set: Partial<typeof schema.products.$inferInsert> = { trackStatus: status };
  if (status === "killed") set.killedAt = opts.killedAt ?? todayMadrid();
  else set.killedAt = null;
  if (opts.testedFrom !== undefined) set.testedFrom = opts.testedFrom;

  const db = await getDb();
  const res = await db.update(schema.products).set(set).where(inArray(schema.products.id, list)).returning({ id: schema.products.id });
  return res.length;
}
