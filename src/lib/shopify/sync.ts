import { and, eq, inArray, notInArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { credsFor, shopifyGraphql, type ShopCreds } from "./client";
import { preloadRates } from "./fx";
import { fxNeeds, mapOrder, type GqlOrder, type GqlProduct } from "./map";
import { ORDERS_QUERY, ORDER_QUERY, PRODUCTS_QUERY, PRODUCT_QUERY } from "./queries";

type Store = typeof schema.stores.$inferSelect;

export async function storeCreds(store: Store): Promise<ShopCreds> {
  const c = credsFor(store.envKey);
  if (!c) throw new Error(`Faltan las variables SHOPIFY_${store.envKey}_* para ${store.name}`);
  return c;
}

async function run<T>(storeId: string, kind: string, fn: () => Promise<{ count: number; detail?: string; value?: T }>) {
  const db = await getDb();
  const [r] = await db.insert(schema.syncRuns).values({ storeId, kind, status: "running" }).returning();
  try {
    const out = await fn();
    await db
      .update(schema.syncRuns)
      .set({ status: "ok", count: out.count, detail: out.detail, finishedAt: new Date() })
      .where(eq(schema.syncRuns.id, r.id));
    return out;
  } catch (e) {
    await db
      .update(schema.syncRuns)
      .set({ status: "error", detail: String(e instanceof Error ? e.message : e), finishedAt: new Date() })
      .where(eq(schema.syncRuns.id, r.id));
    throw e;
  }
}

// ---------- Productos ----------

export async function upsertProduct(storeId: string, p: GqlProduct) {
  const db = await getDb();
  const values = {
    id: p.id,
    storeId,
    title: p.title,
    status: p.status,
    imageUrl: p.featuredMedia?.preview?.image?.url ?? null,
    createdAt: new Date(p.createdAt),
    updatedAt: new Date(p.updatedAt),
  };
  await db.insert(schema.products).values(values).onConflictDoUpdate({ target: schema.products.id, set: values });
  const ids = p.variants.nodes.map((v) => v.id);
  for (const v of p.variants.nodes) {
    const vv = { title: v.title, sku: v.sku, price: Number(v.price), deleted: false };
    await db
      .insert(schema.variants)
      .values({ id: v.id, productId: p.id, storeId, ...vv })
      .onConflictDoUpdate({ target: schema.variants.id, set: vv });
  }
  // Variantes que ya no existen en Shopify: se marcan como borradas (el histórico se conserva).
  const conds = [eq(schema.variants.productId, p.id)];
  if (ids.length) conds.push(notInArray(schema.variants.id, ids));
  await db.update(schema.variants).set({ deleted: true }).where(and(...conds));
}

export async function markProductDeleted(productGid: string) {
  const db = await getDb();
  await db.update(schema.products).set({ status: "DELETED", updatedAt: new Date() }).where(eq(schema.products.id, productGid));
  await db.update(schema.variants).set({ deleted: true }).where(eq(schema.variants.productId, productGid));
}

export async function syncProducts(store: Store, sinceIso?: string, kind = "products") {
  return run(store.id, kind, async () => {
    const startedAt = new Date(); // lo que cambie mientras importamos entra en la siguiente
    const c = await storeCreds(store);
    let cursor: string | null = null;
    let count = 0;
    const query = sinceIso ? `updated_at:>='${sinceIso}'` : null;
    do {
      const data: { products: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: GqlProduct[] } } =
        await shopifyGraphql(c, PRODUCTS_QUERY, { cursor, query });
      for (const p of data.products.nodes) await upsertProduct(store.id, p);
      count += data.products.nodes.length;
      cursor = data.products.pageInfo.hasNextPage ? data.products.pageInfo.endCursor : null;
    } while (cursor);
    const db = await getDb();
    await db.update(schema.stores).set({ lastProductSyncAt: startedAt }).where(eq(schema.stores.id, store.id));
    return { count };
  });
}

export async function syncProductById(store: Store, gid: string) {
  const c = await storeCreds(store);
  const data = await shopifyGraphql<{ product: GqlProduct | null }>(c, PRODUCT_QUERY, { id: gid });
  if (data.product) await upsertProduct(store.id, data.product);
  else await markProductDeleted(gid);
}

// ---------- Pedidos ----------

export async function upsertOrder(storeId: string, o: GqlOrder) {
  const db = await getDb();
  const row = mapOrder(o, storeId, await preloadRates(fxNeeds(o)));
  await db.insert(schema.orders).values(row).onConflictDoUpdate({ target: schema.orders.id, set: row });
  // Variantes que aparecen en pedidos pero no conocemos (producto ya borrado): las creamos para poder asignarles coste.
  const missing = row.lines.filter((l) => l.variantKey && l.productKey);
  if (missing.length) {
    const known = await db
      .select({ id: schema.variants.id })
      .from(schema.variants)
      .where(inArray(schema.variants.id, missing.map((l) => l.variantKey!)));
    const knownIds = new Set(known.map((k) => k.id));
    for (const l of missing) {
      if (knownIds.has(l.variantKey!)) continue;
      await db
        .insert(schema.products)
        .values({ id: l.productKey!, storeId, title: l.title, status: "UNKNOWN" })
        .onConflictDoNothing();
      await db
        .insert(schema.variants)
        .values({ id: l.variantKey!, productId: l.productKey!, storeId, title: l.variantTitle ?? "Default" })
        .onConflictDoNothing();
    }
  }
}

/**
 * Importa pedidos. Sin `sinceIso` importa todo el histórico.
 * Nota: sin el scope read_all_orders Shopify solo devuelve los últimos 60 días.
 */
export async function syncOrders(store: Store, sinceIso?: string, kind = "orders") {
  return run(store.id, kind, async () => {
    const startedAt = new Date(); // lo que cambie mientras importamos entra en la siguiente
    const c = await storeCreds(store);
    let cursor: string | null = null;
    let count = 0;
    const query = sinceIso ? `updated_at:>='${sinceIso}'` : null;
    do {
      const data: { orders: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: GqlOrder[] } } =
        await shopifyGraphql(c, ORDERS_QUERY, { cursor, query });
      for (const o of data.orders.nodes) await upsertOrder(store.id, o);
      count += data.orders.nodes.length;
      cursor = data.orders.pageInfo.hasNextPage ? data.orders.pageInfo.endCursor : null;
    } while (cursor);
    const db = await getDb();
    await db.update(schema.stores).set({ lastOrderSyncAt: startedAt }).where(eq(schema.stores.id, store.id));
    return { count };
  });
}

export async function syncOrderById(store: Store, gid: string) {
  const c = await storeCreds(store);
  const data = await shopifyGraphql<{ order: GqlOrder | null }>(c, ORDER_QUERY, { id: gid });
  if (data.order) await upsertOrder(store.id, data.order);
}

/**
 * Reconciliación periódica: vuelve a leer todo lo actualizado en los últimos N días,
 * por si se perdió algún webhook. Es idempotente (upsert).
 */
export async function reconcileStore(store: Store, days = 3) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const p = await syncProducts(store, since);
  const o = await syncOrders(store, since, "reconcile");
  return { products: p.count, orders: o.count };
}

export async function getStoreByDomain(shopDomain: string): Promise<Store | null> {
  const db = await getDb();
  const all = await db.select().from(schema.stores);
  return (
    all.find((s) => s.shopDomain === shopDomain) ??
    all.find((s) => credsFor(s.envKey)?.shop === shopDomain) ??
    null
  );
}

