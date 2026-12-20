"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import type { FeeRule } from "@/lib/calc";
import { saveCalcSettings } from "@/lib/server/settings";
import { clearDemo, seedDemo } from "@/lib/server/seed";
import { credsFor, shopifyGraphql } from "@/lib/shopify/client";
import { SHOP_QUERY, WEBHOOK_CREATE, WEBHOOKS_LIST } from "@/lib/shopify/queries";
import { reconcileStore, syncOrders, syncProducts } from "@/lib/shopify/sync";
import { WEBHOOK_TOPICS } from "@/lib/shopify/webhook";
import { syncSupplierCosts } from "@/lib/suppliers/sync";

type Result = { ok: boolean; message: string } | undefined;
const pctIn = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", ".")) / 100;
const numIn = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));
const err = (e: unknown): Result => ({ ok: false, message: e instanceof Error ? e.message : String(e) });

export async function saveSettings(_p: Result, form: FormData): Promise<Result> {
  const vatRates: Record<string, number> = {};
  for (const part of String(form.get("vatRates") ?? "").split(/[\s,;]+/)) {
    const m = part.match(/^([A-Za-z]{2})=([\d.,]+)$/);
    if (m) vatRates[m[1].toUpperCase()] = pctIn(m[2]);
  }
  if (!Object.keys(vatRates).length) return { ok: false, message: "Formato de tipos de IVA: DE=19 IT=22 ES=21" };
  const rule = (k: string): FeeRule => ({ pct: pctIn(form.get(`${k}_pct`)), fixed: numIn(form.get(`${k}_fixed`)) });
  const rules = { default: rule("default"), shopify_payments: rule("shopify_payments"), paypal: rule("paypal") };
  if (Object.values(rules).some((r) => !Number.isFinite(r.pct) || !Number.isFinite(r.fixed)))
    return { ok: false, message: "Revisa las reglas de comisión" };
  await saveCalcSettings({
    vatRates,
    vatRegime: form.get("vatRegime") === "oss" ? "oss" : "origin",
    defaultEuVatRate: pctIn(form.get("defaultEuVatRate")),
    pricesIncludeVat: form.get("pricesIncludeVat") === "on",
    vatMode: form.get("vatMode") === "shopify" ? "shopify" : "computed",
    gatewayFeeRules: rules,
    shopifyTransactionFeePct: pctIn(form.get("shopifyTransactionFeePct")),
    countFrom: /^\d{4}-\d{2}-\d{2}$/.test(String(form.get("countFrom") ?? "")) ? String(form.get("countFrom")) : null,
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Ajustes guardados" };
}

async function storeById(id: string) {
  const db = await getDb();
  const s = await db.query.stores.findFirst({ where: eq(schema.stores.id, id) });
  if (!s) throw new Error("Tienda no encontrada");
  return s;
}

export async function testConnection(_p: Result, form: FormData): Promise<Result> {
  try {
    const store = await storeById(String(form.get("storeId")));
    const c = credsFor(store.envKey);
    if (!c) return { ok: false, message: `Faltan SHOPIFY_${store.envKey}_SHOP / _CLIENT_ID / _CLIENT_SECRET` };
    const data = await shopifyGraphql<{ shop: { name: string; currencyCode: string; myshopifyDomain: string } }>(c, SHOP_QUERY);
    const db = await getDb();
    await db.update(schema.stores).set({ shopDomain: data.shop.myshopifyDomain, currency: data.shop.currencyCode }).where(eq(schema.stores.id, store.id));
    revalidatePath("/ajustes");
    return { ok: true, message: `Conectado a ${data.shop.name} (${data.shop.myshopifyDomain}, ${data.shop.currencyCode})` };
  } catch (e) {
    return err(e);
  }
}

export async function runSync(_p: Result, form: FormData): Promise<Result> {
  try {
    const store = await storeById(String(form.get("storeId")));
    const kind = String(form.get("kind"));
    let message = "";
    if (kind === "products") message = `${(await syncProducts(store)).count} productos importados`;
    else if (kind === "orders") message = `${(await syncOrders(store)).count} pedidos importados`;
    else {
      const r = await reconcileStore(store, 3);
      message = `Reconciliado: ${r.products} productos y ${r.orders} pedidos actualizados en 3 días`;
    }
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (e) {
    return err(e);
  }
}

export async function registerWebhooks(_p: Result, form: FormData): Promise<Result> {
  try {
    const store = await storeById(String(form.get("storeId")));
    const c = credsFor(store.envKey);
    if (!c) return { ok: false, message: "Tienda sin credenciales" };
    const h = await headers();
    const base = process.env.APP_URL ?? `https://${h.get("x-forwarded-host") ?? h.get("host")}`;
    if (base.includes("localhost")) return { ok: false, message: "Los webhooks necesitan una URL pública (despliega en Vercel o define APP_URL)." };
    const uri = `${base.replace(/\/$/, "")}/api/webhooks/shopify`;
    const existing = await shopifyGraphql<{ webhookSubscriptions: { nodes: { topic: string; uri: string }[] } }>(c, WEBHOOKS_LIST);
    const have = new Set(existing.webhookSubscriptions.nodes.filter((w) => w.uri === uri).map((w) => w.topic));
    const created: string[] = [];
    const errors: string[] = [];
    for (const topic of WEBHOOK_TOPICS) {
      if (have.has(topic)) continue;
      const r = await shopifyGraphql<{ webhookSubscriptionCreate: { userErrors: { message: string }[] } }>(c, WEBHOOK_CREATE, { topic, uri });
      if (r.webhookSubscriptionCreate.userErrors.length) errors.push(`${topic}: ${r.webhookSubscriptionCreate.userErrors[0].message}`);
      else created.push(topic);
    }
    return {
      ok: errors.length === 0,
      message: `${created.length} webhooks creados, ${have.size} ya existían → ${uri}${errors.length ? `. Errores: ${errors.join("; ")}` : ""}`,
    };
  } catch (e) {
    return err(e);
  }
}

export async function runSupplierSync(_p: Result): Promise<Result> {
  try {
    const r = await syncSupplierCosts(60);
    revalidatePath("/", "layout");
    const p = r.printify;
    if (!p) return { ok: false, message: "Falta PRINTIFY_API_TOKEN" };
    if (p.fetched < 0) return { ok: false, message: "Error al leer Printify (mira el registro de sincronizaciones)" };
    return { ok: true, message: `Printify: ${p.fetched} pedidos leídos, ${p.matched} casados con Shopify` };
  } catch (e) {
    return err(e);
  }
}

export async function addStore(_p: Result, form: FormData): Promise<Result> {
  const name = String(form.get("name") ?? "").trim();
  const envKey = String(form.get("envKey") ?? "").trim().toUpperCase().replace(/[^A-Z0-9_]/g, "");
  if (!name || !envKey) return { ok: false, message: "Nombre y clave de entorno obligatorios" };
  const id = envKey.toLowerCase();
  const db = await getDb();
  await db.insert(schema.stores).values({ id, name, envKey }).onConflictDoNothing();
  revalidatePath("/", "layout");
  return { ok: true, message: `Tienda ${name} creada. Define SHOPIFY_${envKey}_SHOP, _CLIENT_ID y _CLIENT_SECRET.` };
}

export async function demoData(_p: Result, form: FormData): Promise<Result> {
  if (form.get("op") === "clear") {
    await clearDemo();
    revalidatePath("/", "layout");
    return { ok: true, message: "Datos de ejemplo borrados" };
  }
  const r = await seedDemo();
  revalidatePath("/", "layout");
  return { ok: true, message: `Cargados ${r.orders} pedidos de ejemplo` };
}
