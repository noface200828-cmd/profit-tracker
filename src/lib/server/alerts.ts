import { and, eq, gte, like, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { OrderProfit } from "@/lib/calc";

export interface Alert {
  tone: "amber" | "rose" | "sky";
  title: string;
  detail?: string;
  href?: string;
}

export async function getAlerts(orders: OrderProfit[]): Promise<Alert[]> {
  const db = await getDb();
  const out: Alert[] = [];

  // Variantes activas sin ningún coste asignado
  const noCost = await db
    .select({ id: schema.variants.id })
    .from(schema.variants)
    .innerJoin(schema.products, eq(schema.products.id, schema.variants.productId))
    .where(
      and(
        eq(schema.variants.deleted, false),
        ne(schema.products.status, "DELETED"),
        ne(schema.products.status, "ARCHIVED"),
        sql`not exists (select 1 from ${schema.variantCosts} vc where vc.variant_id = ${schema.variants.id})`,
      ),
    );
  if (noCost.length)
    out.push({
      tone: "amber",
      title: `${noCost.length} variante${noCost.length > 1 ? "s" : ""} sin coste asignado`,
      detail: "Su beneficio se muestra como estimado/incompleto hasta que rellenes el coste.",
      href: "/costes?filtro=sin-coste",
    });

  const incomplete = orders.filter((o) => o.incomplete).length;
  if (incomplete)
    out.push({ tone: "amber", title: `${incomplete} pedido${incomplete > 1 ? "s" : ""} con coste incompleto en el periodo`, href: "/pedidos?filtro=incompletos" });

  const negative = orders.filter((o) => o.profitAfterVat < 0).length;
  if (negative)
    out.push({ tone: "rose", title: `${negative} pedido${negative > 1 ? "s" : ""} con margen negativo`, href: "/pedidos?filtro=negativos" });

  const since = new Date(Date.now() - 7 * 86400000);
  const failed = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.webhookEvents)
    .where(and(gte(schema.webhookEvents.receivedAt, since), ne(schema.webhookEvents.status, "ok")));
  if (Number(failed[0].n) > 0)
    out.push({ tone: "rose", title: `${failed[0].n} webhook${Number(failed[0].n) > 1 ? "s" : ""} fallido${Number(failed[0].n) > 1 ? "s" : ""} (7 días)`, href: "/ajustes#webhooks" });

  const syncErr = await db
    .select({ n: sql<number>`count(*)` })
    .from(schema.syncRuns)
    .where(and(gte(schema.syncRuns.startedAt, since), eq(schema.syncRuns.status, "error")));
  if (Number(syncErr[0].n) > 0) out.push({ tone: "rose", title: `${syncErr[0].n} sincronizaciones con error (7 días)`, href: "/ajustes#sync" });

  const missingExp = await db.select().from(schema.expenses).where(eq(schema.expenses.missingAmount, true));
  if (missingExp.length)
    out.push({ tone: "amber", title: `Falta el importe de: ${missingExp.map((e) => e.name).join(", ")}`, href: "/gastos" });

  const fallback = orders.filter((o) => o.usedFeeFallback).length;
  if (fallback) out.push({ tone: "sky", title: `${fallback} pedidos con comisión estimada (regla % + fijo)`, detail: "Shopify no informó la comisión real (p. ej. PayPal)." });

  const demo = await db.select({ n: sql<number>`count(*)` }).from(schema.orders).where(like(schema.orders.id, "demo:%"));
  if (Number(demo[0].n) > 0)
    out.push({ tone: "sky", title: "Estás viendo datos de ejemplo", detail: "Bórralos en Ajustes cuando conectes tus tiendas.", href: "/ajustes#demo" });

  return out;
}
