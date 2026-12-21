import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { printify } from "./printify";
import type { SupplierAdapter } from "./types";

export const ADAPTERS: SupplierAdapter[] = [printify];

/** Trae costes reales de los proveedores con API y los casa con los pedidos de Shopify. */
export async function syncSupplierCosts(sinceDays = 60) {
  const db = await getDb();
  const sinceIso = new Date(Date.now() - sinceDays * 86400000).toISOString();
  const results: Record<string, { fetched: number; matched: number }> = {};
  for (const a of ADAPTERS) {
    if (!a.isConfigured()) continue;
    const [run] = await db.insert(schema.syncRuns).values({ kind: a.id, status: "running" }).returning();
    try {
      const costs = await a.fetchOrderCosts({ sinceIso });
      const fx = Number(process.env[`${a.id.toUpperCase()}_FX_TO_EUR`] ?? 1);
      const ids = [...new Set(costs.map((c) => c.shopOrderId))];
      const orders = ids.length
        ? await db.select({ id: schema.orders.id, legacyId: schema.orders.legacyId }).from(schema.orders).where(inArray(schema.orders.legacyId, ids))
        : [];
      const byLegacy = new Map(orders.map((o) => [o.legacyId, o.id]));
      let matched = 0;
      for (const c of costs) {
        const orderId = byLegacy.get(c.shopOrderId);
        if (!orderId) continue;
        if (c.cancelled) {
          await db
            .delete(schema.supplierOrderCosts)
            .where(and(eq(schema.supplierOrderCosts.supplierId, c.supplierId), eq(schema.supplierOrderCosts.externalId, c.externalId)));
          continue;
        }
        matched++;
        const values = {
          orderId, supplierId: c.supplierId, externalId: c.externalId, productCost: c.productCost * fx,
          shippingCost: c.shippingCost * fx, taxCost: c.taxCost * fx,
          totalEur: (c.productCost + c.shippingCost + c.taxCost) * fx, currency: c.currency, status: c.status,
          skus: c.skus?.length ? c.skus : null,
          fetchedAt: new Date(),
        };
        await db
          .insert(schema.supplierOrderCosts)
          .values(values)
          .onConflictDoUpdate({ target: [schema.supplierOrderCosts.supplierId, schema.supplierOrderCosts.externalId], set: values });
      }
      results[a.id] = { fetched: costs.length, matched };
      await db.update(schema.syncRuns).set({ status: "ok", count: matched, detail: `${costs.length} pedidos leídos, ${matched} casados`, finishedAt: new Date() }).where(eq(schema.syncRuns.id, run.id));
    } catch (e) {
      await db.update(schema.syncRuns).set({ status: "error", detail: e instanceof Error ? e.message : String(e), finishedAt: new Date() }).where(eq(schema.syncRuns.id, run.id));
      results[a.id] = { fetched: -1, matched: 0 };
    }
  }
  return results;
}
