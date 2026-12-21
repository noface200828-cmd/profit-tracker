import { like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { OrderLine, Refund, Transaction } from "@/lib/calc";
import { addDays } from "@/lib/calc";
import { formatInTimeZone } from "date-fns-tz";

/**
 * Tiendas definidas por la variable STORES, formato "CLAVE:Nombre,CLAVE2:Nombre 2"
 * (p. ej. STORES="TIENDA1:Mi tienda,TIENDA2:Mi otra tienda"). La CLAVE es el prefijo de las
 * variables SHOPIFY_<CLAVE>_*. También se pueden añadir desde Ajustes.
 */
export function storesFromEnv(): { id: string; name: string; envKey: string }[] {
  return (process.env.STORES ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const [key, ...rest] = p.split(":");
      const envKey = key.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "");
      return { id: envKey.toLowerCase(), envKey, name: rest.join(":").trim() || key.trim() };
    })
    .filter((s) => s.envKey);
}

/**
 * Configuración base: proveedores y tiendas de STORES. Idempotente; se ejecuta
 * automáticamente al conectar a la BD, así que en Vercel no hay que hacer nada.
 */
export async function seedBase() {
  const db = await getDb();
  const stores = storesFromEnv();
  if (stores.length) await db.insert(schema.stores).values(stores).onConflictDoNothing();
  await db
    .insert(schema.suppliers)
    .values([
      { id: "printify", name: "Printify", kind: "printify" },
      { id: "teemdrop", name: "Teemdrop", kind: "manual" },
      { id: "aliexpress", name: "AliExpress", kind: "manual" },
    ])
    .onConflictDoNothing();
}

// ---------- Datos de ejemplo ----------

/** PRNG determinista (mulberry32) para que la demo sea siempre igual. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface DemoVariant {
  id: string;
  title: string;
  price: number;
  cost: number | null; // null = sin coste asignado (producto nuevo)
  supplier: string;
}
interface DemoProduct {
  id: string;
  store: string;
  title: string;
  weight: number; // popularidad relativa
  variants: DemoVariant[];
}

const P = (store: string, slug: string, title: string, weight: number, variants: [string, number, number | null, string][]): DemoProduct => ({
  id: `demo:product:${store}:${slug}`,
  store,
  title,
  weight,
  variants: variants.map(([vt, price, cost, supplier], i) => ({
    id: `demo:variant:${store}:${slug}:${i}`,
    title: vt,
    price,
    cost,
    supplier,
  })),
});

const DEMO_PRODUCTS: DemoProduct[] = [
  P("mondnah", "kaffee", "Tasse „Erst Kaffee, dann Welt“", 5, [
    ["11 oz", 22.99, 6.2, "printify"],
    ["15 oz", 26.99, 7.4, "printify"],
  ]),
  P("mondnah", "dackel", "Tasse Dackel-Liebe", 3, [["11 oz", 24.99, 6.2, "printify"]]),
  P("mondnah", "mama", "Tasse Beste Mama der Welt", 2, [
    ["Weiß", 21.99, 5.9, "teemdrop"],
    ["Schwarz", 23.99, 6.6, "teemdrop"],
  ]),
  P("mondnah", "magic", "Zaubertasse (Farbwechsel)", 1, [["11 oz", 29.99, null, "aliexpress"]]),
  P("spothog", "gatto", "Tazza Gatto Nero", 4, [["11 oz", 21.99, 6.4, "printify"]]),
  P("spothog", "nonna", "Tazza „La Nonna ha sempre ragione“", 4, [
    ["11 oz", 22.99, 6.4, "printify"],
    ["15 oz", 25.99, 7.6, "printify"],
  ]),
  P("spothog", "calcio", "Tazza Calcio Forever", 1, [["11 oz", 19.99, 7.9, "aliexpress"]]),
];

const SHIPPING = {
  printify: { DE: { first: 4.29, additional: 2.39 }, IT: { first: 5.49, additional: 2.99 }, REST: { first: 6.49, additional: 3.49 } },
  teemdrop: { DE: { first: 3.9, additional: 2.1 }, IT: { first: 4.2, additional: 2.3 }, REST: { first: 5.5, additional: 3.0 } },
  aliexpress: { DE: { first: 2.5, additional: 1.5 }, IT: { first: 2.5, additional: 1.5 }, REST: { first: 3.5, additional: 2.0 } },
} as const;

export async function clearDemo() {
  const db = await getDb();
  await db.delete(schema.supplierOrderCosts).where(like(schema.supplierOrderCosts.orderId, "demo:%"));
  await db.delete(schema.orders).where(like(schema.orders.id, "demo:%"));
  await db.delete(schema.variantCosts).where(like(schema.variantCosts.variantId, "demo:%"));
  await db.delete(schema.variants).where(like(schema.variants.id, "demo:%"));
  await db.delete(schema.products).where(like(schema.products.id, "demo:%"));
}

export async function seedDemo(days = 120) {
  await seedBase();
  await clearDemo();
  const db = await getDb();
  // La demo usa tus dos primeras tiendas; si no hay, crea dos de ejemplo.
  let stores = await db.select().from(schema.stores).orderBy(schema.stores.createdAt);
  if (stores.length === 0) {
    await db.insert(schema.stores).values([
      { id: "demo-de", name: "Tienda Demo DE", envKey: "DEMO_DE", isDemo: true },
      { id: "demo-it", name: "Tienda Demo IT", envKey: "DEMO_IT", isDemo: true },
    ]);
    stores = await db.select().from(schema.stores).orderBy(schema.stores.createdAt);
  }
  const map: Record<string, string> = { mondnah: stores[0].id, spothog: (stores[1] ?? stores[0]).id };
  const rand = rng(42);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const today = formatInTimeZone(new Date(), "Europe/Madrid", "yyyy-MM-dd");
  const firstDay = addDays(today, -days);
  const priceRiseDay = addDays(today, -40);

  // Productos, variantes y costes
  for (const p of DEMO_PRODUCTS) {
    await db.insert(schema.products).values({
      id: p.id, storeId: map[p.store], title: p.title, status: "ACTIVE",
      createdAt: new Date(firstDay + "T09:00:00Z"), updatedAt: new Date(),
    });
    for (const v of p.variants) {
      await db.insert(schema.variants).values({
        id: v.id, productId: p.id, storeId: map[p.store], title: v.title, price: v.price, supplierId: v.supplier,
        sku: v.id.split(":").slice(2).join("-").toUpperCase(),
      });
      if (v.cost != null) {
        await db.insert(schema.variantCosts).values({
          variantId: v.id, effectiveFrom: "2000-01-01", productCost: v.cost, handlingCost: 0,
          shipping: SHIPPING[v.supplier as keyof typeof SHIPPING],
        });
        // El proveedor subió el precio de la taza "Kaffee" hace 40 días.
        if (p.id.endsWith("kaffee")) {
          await db.insert(schema.variantCosts).values({
            variantId: v.id, effectiveFrom: priceRiseDay, productCost: v.cost + 0.7, handlingCost: 0,
            shipping: SHIPPING[v.supplier as keyof typeof SHIPPING], note: "Subida de Printify",
          });
        }
      }
    }
  }

  // Pedidos
  const countryMix: Record<string, [string, number][]> = {
    mondnah: [["DE", 0.78], ["AT", 0.1], ["IT", 0.06], ["FR", 0.03], ["ES", 0.03]],
    spothog: [["IT", 0.82], ["DE", 0.08], ["ES", 0.05], ["CH", 0.02], ["FR", 0.03]],
  };
  const pickCountry = (store: string) => {
    let r = rand();
    for (const [c, w] of countryMix[store]) {
      if ((r -= w) <= 0) return c;
    }
    return countryMix[store][0][0];
  };

  type OrderRow = typeof schema.orders.$inferInsert;
  const rows: OrderRow[] = [];
  const supplierRows: (typeof schema.supplierOrderCosts.$inferInsert)[] = [];
  const n = { mondnah: 1001, spothog: 2001 } as Record<string, number>;
  for (let d = 0; d <= days; d++) {
    const day = addDays(firstDay, d);
    for (const store of ["mondnah", "spothog"]) {
      const growth = 0.6 + (d / days) * 1.2; // las ventas crecen con el tiempo
      const count = Math.floor(rand() * 5 * growth);
      const prods = DEMO_PRODUCTS.filter((p) => p.store === store && (!p.id.endsWith("magic") || d > days - 12));
      const totalW = prods.reduce((a, p) => a + p.weight, 0);
      for (let k = 0; k < count; k++) {
        const country = pickCountry(store);
        const nLines = rand() < 0.15 ? 2 : 1;
        const lines: OrderLine[] = [];
        for (let li = 0; li < nLines; li++) {
          let r = rand() * totalW;
          let prod = prods[0];
          for (const p of prods) if ((r -= p.weight) <= 0) { prod = p; break; }
          const v = pick(prod.variants);
          if (lines.some((l) => l.variantKey === v.id)) continue;
          lines.push({
            variantKey: v.id, productKey: prod.id, title: prod.title, variantTitle: v.title,
            quantity: rand() < 0.12 ? 2 : 1, unitPrice: v.price, discount: 0,
          });
        }
        const subtotal = lines.reduce((a, l) => a + l.unitPrice * l.quantity, 0);
        if (rand() < 0.18) {
          // Código de descuento del 15 %
          for (const l of lines) l.discount = Math.round(l.unitPrice * l.quantity * 0.15 * 100) / 100;
        }
        const shipping = subtotal >= 40 ? 0 : 4.99;
        const collected = subtotal - lines.reduce((a, l) => a + l.discount, 0) + shipping;
        const hour = 7 + Math.floor(rand() * 15);
        const minute = Math.floor(rand() * 60);
        const processedAt = new Date(`${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+01:00`);
        if (processedAt > new Date()) continue;
        const fee = Math.round((collected * 0.015 + 0.25) * 100) / 100;
        const transactions: Transaction[] = [
          { kind: "SALE", status: "SUCCESS", gateway: rand() < 0.08 ? "paypal" : "shopify_payments", amount: collected, fee: null },
        ];
        if (transactions[0].gateway === "shopify_payments") transactions[0].fee = fee;

        const refunds: Refund[] = [];
        let cancelled = false;
        const rr = rand();
        if (rr < 0.02) {
          cancelled = true;
          refunds.push({
            createdAt: processedAt.toISOString(), amount: collected,
            lines: lines.map((l) => ({ variantKey: l.variantKey, quantity: l.quantity, subtotal: l.unitPrice * l.quantity - l.discount, restock: true })),
          });
        } else if (rr < 0.06) {
          // Reembolso parcial (taza rota en el envío, etc.)
          const l = lines[0];
          refunds.push({
            createdAt: new Date(processedAt.getTime() + 9 * 86400000).toISOString(),
            amount: Math.round(l.unitPrice * 0.5 * 100) / 100, lines: [],
          });
        }
        const num = n[store]++;
        const id = `demo:order:${store}:${num}`;
        rows.push({
          id, storeId: map[store], legacyId: String(num), name: `#${num}`, processedAt, updatedAt: processedAt,
          currency: "EUR", fxRateToEur: 1, countryCode: country, taxesIncluded: true,
          shippingCharged: shipping, shippingDiscount: 0, totalTax: null,
          financialStatus: cancelled ? "REFUNDED" : refunds.length ? "PARTIALLY_REFUNDED" : "PAID",
          fulfillmentStatus: cancelled ? "UNFULFILLED" : "FULFILLED", cancelled, test: false,
          lines, refunds, transactions,
        });

        // Coste real de Printify para pedidos de los últimos 30 días que son 100 % Printify
        const allPrintify = lines.every((l) =>
          DEMO_PRODUCTS.some((p) => p.variants.some((v) => v.id === l.variantKey && v.supplier === "printify")),
        );
        if (allPrintify && !cancelled && day >= addDays(today, -30)) {
          let product = 0;
          let ship = 0;
          let first = true;
          const sh = SHIPPING.printify[(country as "DE" | "IT") in SHIPPING.printify ? (country as "DE" | "IT") : "REST"];
          for (const l of lines) {
            const v = DEMO_PRODUCTS.flatMap((p) => p.variants).find((x) => x.id === l.variantKey)!;
            product += (v.cost! + (l.productKey!.endsWith("kaffee") ? 0.7 : 0) + 0.12) * l.quantity; // Printify cobra un poco más que lo estimado
            for (let q = 0; q < l.quantity; q++) { ship += first ? sh.first : sh.additional; first = false; }
          }
          supplierRows.push({
            orderId: id, supplierId: "printify", externalId: `demo-pfy-${store}-${num}`,
            productCost: product, shippingCost: ship, taxCost: 0, totalEur: product + ship, status: "fulfilled",
          });
        }
      }
    }
  }
  for (let i = 0; i < rows.length; i += 200) await db.insert(schema.orders).values(rows.slice(i, i + 200));
  for (let i = 0; i < supplierRows.length; i += 200)
    await db.insert(schema.supplierOrderCosts).values(supplierRows.slice(i, i + 200));
  return { orders: rows.length, supplierCosts: supplierRows.length };
}
