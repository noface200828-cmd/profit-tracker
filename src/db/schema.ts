import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { CalcSettings, OrderLine, Refund, ShippingCost, Transaction } from "@/lib/calc";

/*
 * Todas las tablas llevan enableRLS(): la app entra como dueña y no le afecta, pero la API pública
 * de Supabase (si está activada) no puede leer nada.
 */

/**
 * Tiendas. Las credenciales NO se guardan aquí: se leen de variables de entorno
 * con el prefijo `envKey` (p. ej. SHOPIFY_MONDNAH_CLIENT_ID).
 */
export const stores = pgTable("stores", {
  id: text("id").primaryKey(), // slug: "mondnah"
  name: text("name").notNull(),
  shopDomain: text("shop_domain"), // mondnah.myshopify.com
  envKey: text("env_key").notNull(), // MONDNAH
  currency: text("currency").notNull().default("EUR"),
  active: boolean("active").notNull().default(true),
  isDemo: boolean("is_demo").notNull().default(false),
  lastProductSyncAt: timestamp("last_product_sync_at", { withTimezone: true }),
  lastOrderSyncAt: timestamp("last_order_sync_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** Proveedores: printify (API), teemdrop / aliexpress (manual + CSV), ... */
export const suppliers = pgTable("suppliers", {
  id: text("id").primaryKey(), // "printify"
  name: text("name").notNull(),
  kind: text("kind").notNull(), // "printify" | "manual"
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
}).enableRLS();

export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(), // GID de Shopify
    storeId: text("store_id").notNull().references(() => stores.id),
    title: text("title").notNull(),
    status: text("status").notNull().default("ACTIVE"), // ACTIVE | ARCHIVED | DRAFT | DELETED
    imageUrl: text("image_url"),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    /**
     * Estado de testeo que marca el dueño (o Claude): "active" (corriendo) | "killed" (muerto) | "hidden" (oculto en Productos).
     * null = se deduce del estado de Shopify (ACTIVE -> active; el resto -> killed).
     * Shopify nunca lo sobrescribe.
     */
    trackStatus: text("track_status").$type<"active" | "killed" | "hidden">(),
    testedFrom: date("tested_from"),
    killedAt: date("killed_at"),
  },
  (t) => [index("products_store_idx").on(t.storeId)],
).enableRLS();

export const variants = pgTable(
  "variants",
  {
    id: text("id").primaryKey(), // GID de Shopify
    productId: text("product_id").notNull().references(() => products.id),
    storeId: text("store_id").notNull().references(() => stores.id),
    title: text("title").notNull(),
    sku: text("sku"),
    price: doublePrecision("price"),
    supplierId: text("supplier_id").references(() => suppliers.id),
    deleted: boolean("deleted").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("variants_product_idx").on(t.productId)],
).enableRLS();

/** Historial de costes por variante con fecha de vigencia. */
export const variantCosts = pgTable(
  "variant_costs",
  {
    id: serial("id").primaryKey(),
    variantId: text("variant_id").notNull().references(() => variants.id),
    effectiveFrom: date("effective_from").notNull(),
    productCost: doublePrecision("product_cost").notNull().default(0),
    handlingCost: doublePrecision("handling_cost").notNull().default(0),
    shipping: jsonb("shipping").$type<Record<string, ShippingCost>>().notNull().default({}),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("variant_costs_variant_date_uq").on(t.variantId, t.effectiveFrom)],
).enableRLS();

/**
 * Pedidos normalizados. Líneas, reembolsos y transacciones van en JSONB porque
 * siempre se leen y se reescriben junto con el pedido (cada webhook trae el
 * pedido entero) y el cálculo se hace en memoria con el motor puro.
 */
export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(), // GID de Shopify
    storeId: text("store_id").notNull().references(() => stores.id),
    legacyId: text("legacy_id"), // id numérico (lo usa Printify para casar pedidos)
    name: text("name").notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    currency: text("currency").notNull().default("EUR"),
    fxRateToEur: doublePrecision("fx_rate_to_eur").notNull().default(1),
    countryCode: text("country_code"),
    taxesIncluded: boolean("taxes_included"),
    shippingCharged: doublePrecision("shipping_charged").notNull().default(0),
    shippingDiscount: doublePrecision("shipping_discount").notNull().default(0),
    totalTax: doublePrecision("total_tax"),
    financialStatus: text("financial_status"),
    fulfillmentStatus: text("fulfillment_status"),
    cancelled: boolean("cancelled").notNull().default(false),
    test: boolean("test").notNull().default(false),
    lines: jsonb("lines").$type<OrderLine[]>().notNull().default([]),
    refunds: jsonb("refunds").$type<Refund[]>().notNull().default([]),
    transactions: jsonb("transactions").$type<Transaction[]>().notNull().default([]),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("orders_store_processed_idx").on(t.storeId, t.processedAt)],
).enableRLS();

/** Coste real que informa un proveedor para un pedido (manda sobre el manual). */
export const supplierOrderCosts = pgTable(
  "supplier_order_costs",
  {
    id: serial("id").primaryKey(),
    orderId: text("order_id").notNull().references(() => orders.id),
    supplierId: text("supplier_id").notNull().references(() => suppliers.id),
    externalId: text("external_id").notNull(),
    productCost: doublePrecision("product_cost").notNull(),
    shippingCost: doublePrecision("shipping_cost").notNull(),
    taxCost: doublePrecision("tax_cost").notNull().default(0),
    totalEur: doublePrecision("total_eur").notNull(),
    /** SKUs que sirvió el proveedor en este pedido (para saber qué líneas cubre su coste). */
    skus: jsonb("skus").$type<string[]>(),
    currency: text("currency").notNull().default("EUR"),
    status: text("status"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("supplier_order_costs_uq").on(t.supplierId, t.externalId)],
).enableRLS();

/** Gastos fijos (mensual/anual) y puntuales. */
export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull().default("herramienta"),
  amount: doublePrecision("amount").notNull().default(0),
  currency: text("currency").notNull().default("EUR"),
  fxRateToEur: doublePrecision("fx_rate_to_eur").notNull().default(1),
  period: text("period").$type<"monthly" | "yearly" | "once">().notNull().default("monthly"),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  storeId: text("store_id").references(() => stores.id),
  missingAmount: boolean("missing_amount").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** Ajustes clave/valor (cálculo, etc.). */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Partial<CalcSettings> | Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/** Registro de webhooks recibidos (para avisar de fallos). */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: serial("id").primaryKey(),
    storeId: text("store_id"),
    topic: text("topic").notNull(),
    webhookId: text("webhook_id"),
    status: text("status").notNull(), // ok | error | invalid_hmac
    error: text("error"),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("webhook_events_received_idx").on(t.receivedAt)],
).enableRLS();

/** Ejecuciones de sincronización (importación, reconciliación, Printify). */
export const syncRuns = pgTable("sync_runs", {
  id: serial("id").primaryKey(),
  storeId: text("store_id"),
  kind: text("kind").notNull(), // products | orders | reconcile | printify
  status: text("status").notNull(), // running | ok | error
  detail: text("detail"),
  count: integer("count").notNull().default(0),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}).enableRLS();

/** Intentos de entrar por conexión y cuarto de hora (frena a quien pruebe contraseñas). */
export const loginAttempts = pgTable(
  "login_attempts",
  {
    slot: text("slot").notNull(),
    client: text("client").notNull(),
    n: integer("n").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.slot, t.client] })],
).enableRLS();
