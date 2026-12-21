"use server";

import Papa from "papaparse";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { todayMadrid } from "@/lib/range";
import { upsertCost } from "@/lib/server/costs";

const ship = z.object({ first: z.number().min(0), additional: z.number().min(0) });
const costSchema = z.object({
  variantId: z.string().min(1),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  productCost: z.number().min(0),
  handlingCost: z.number().min(0),
  shipping: z.record(z.string(), ship),
  supplierId: z.string().nullable().optional(),
});

export async function saveCosts(items: unknown[]) {
  const parsed = z.array(costSchema).safeParse(items);
  if (!parsed.success) return { ok: false, error: "Datos no válidos: revisa que los importes sean números ≥ 0." };
  for (const c of parsed.data) await upsertCost(c);
  revalidatePath("/", "layout");
  return { ok: true, saved: parsed.data.length };
}

const toNum = (v: string | undefined) => {
  if (v == null || v.trim() === "") return null;
  const n = Number(v.trim().replace(/\s/g, "").replace("€", "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

/** Importa costes desde CSV (el mismo formato que la exportación). Casa por variant_id o, si falta, por SKU. */
export async function importCostsCsv(_prev: unknown, form: FormData) {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Selecciona un archivo CSV." };
  const text = (await file.text()).replace(/^\ufeff/, "");
  const { data } = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, delimitersToGuess: [";", ",", "\t"] });
  const db = await getDb();
  const variants = await db.select({ id: schema.variants.id, sku: schema.variants.sku }).from(schema.variants);
  const ids = new Set(variants.map((v) => v.id));
  const bySku = new Map(variants.filter((v) => v.sku).map((v) => [v.sku!, v.id]));
  const suppliers = new Set((await db.select({ id: schema.suppliers.id }).from(schema.suppliers)).map((s) => s.id));
  const errors: string[] = [];
  let saved = 0;
  const today = todayMadrid();
  for (const [i, r] of data.entries()) {
    const line = i + 2;
    const variantId = r.variant_id && ids.has(r.variant_id) ? r.variant_id : r.sku ? bySku.get(r.sku) : undefined;
    if (!variantId) {
      errors.push(`Fila ${line}: variante no encontrada (${r.variant_id || r.sku || "sin id"})`);
      continue;
    }
    const pc = toNum(r.coste_producto);
    if (pc == null) continue; // fila sin coste: se ignora
    const nums = {
      hc: toNum(r.coste_manipulacion) ?? 0,
      deF: toNum(r.envio_DE_primera), deA: toNum(r.envio_DE_adicional),
      itF: toNum(r.envio_IT_primera), itA: toNum(r.envio_IT_adicional),
      reF: toNum(r.envio_REST_primera), reA: toNum(r.envio_REST_adicional),
    };
    if ([pc, ...Object.values(nums)].some((x) => x != null && (Number.isNaN(x) || x < 0))) {
      errors.push(`Fila ${line}: algún importe no es un número válido`);
      continue;
    }
    const shipping: Record<string, { first: number; additional: number }> = {};
    const add = (k: string, f: number | null, a: number | null) => {
      if (f != null) shipping[k] = { first: f, additional: a ?? f };
    };
    add("DE", nums.deF, nums.deA);
    add("IT", nums.itF, nums.itA);
    add("REST", nums.reF, nums.reA);
    const eff = /^\d{4}-\d{2}-\d{2}$/.test(r.vigente_desde ?? "") ? r.vigente_desde : today;
    const sup = r.proveedor?.trim().toLowerCase();
    await upsertCost({
      variantId, effectiveFrom: eff, productCost: pc, handlingCost: nums.hc, shipping,
      supplierId: sup ? (suppliers.has(sup) ? sup : undefined) : undefined,
    });
    saved++;
  }
  revalidatePath("/", "layout");
  return { ok: errors.length === 0, saved, error: errors.slice(0, 10).join("\n") || undefined };
}
