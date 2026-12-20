import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { credsFor } from "@/lib/shopify/client";
import { verifyShopifyHmac } from "@/lib/shopify/webhook";
import { getStoreByDomain, markProductDeleted, syncOrderById, syncProductById } from "@/lib/shopify/sync";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text();
  const topic = req.headers.get("x-shopify-topic") ?? "unknown";
  const shopDomain = req.headers.get("x-shopify-shop-domain") ?? "";
  const webhookId = req.headers.get("x-shopify-webhook-id");
  const db = await getDb();

  const store = await getStoreByDomain(shopDomain);
  const creds = store ? credsFor(store.envKey) : null;
  if (!store || !creds?.clientSecret) {
    // Sin secreto no se puede verificar: 500 para que Shopify reintente cuando esté configurado.
    await db.insert(schema.webhookEvents).values({ topic, webhookId, status: "error", error: `Tienda no configurada: ${shopDomain}` });
    return NextResponse.json({ error: "store not configured" }, { status: 500 });
  }
  if (!verifyShopifyHmac(raw, req.headers.get("x-shopify-hmac-sha256"), creds.clientSecret)) {
    await db.insert(schema.webhookEvents).values({ storeId: store.id, topic, webhookId, status: "invalid_hmac" });
    return NextResponse.json({ error: "invalid hmac" }, { status: 401 });
  }

  // Duplicados: Shopify puede reenviar el mismo webhook.
  if (webhookId) {
    const dup = await db.query.webhookEvents.findFirst({ where: eq(schema.webhookEvents.webhookId, webhookId) });
    if (dup?.status === "ok") return NextResponse.json({ ok: true, duplicate: true });
  }

  try {
    const payload = JSON.parse(raw) as { id?: number; admin_graphql_api_id?: string; order_id?: number };
    if (topic.startsWith("orders/")) {
      await syncOrderById(store, payload.admin_graphql_api_id ?? `gid://shopify/Order/${payload.id}`);
    } else if (topic === "refunds/create") {
      await syncOrderById(store, `gid://shopify/Order/${payload.order_id}`);
    } else if (topic === "products/delete") {
      await markProductDeleted(`gid://shopify/Product/${payload.id}`);
    } else if (topic.startsWith("products/")) {
      await syncProductById(store, payload.admin_graphql_api_id ?? `gid://shopify/Product/${payload.id}`);
    }
    await db.insert(schema.webhookEvents).values({ storeId: store.id, topic, webhookId, status: "ok" });
  } catch (e) {
    // Respondemos 200 igualmente: el job de reconciliación lo recuperará y el aviso sale en el dashboard.
    await db.insert(schema.webhookEvents).values({
      storeId: store.id, topic, webhookId, status: "error", error: e instanceof Error ? e.message : String(e),
    });
  }
  return NextResponse.json({ ok: true });
}
