"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { todayMadrid } from "@/lib/range";
import { fetchRateToEur } from "@/lib/shopify/fx";

const num = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(",", "."));

const expenseSchema = z.object({
  name: z.string().trim().min(1, "Pon un nombre"),
  category: z.string().trim().default("herramienta"),
  amount: z.number().min(0, "Importe no válido"),
  currency: z.string().length(3),
  fxRateToEur: z.number().positive(),
  period: z.enum(["monthly", "yearly", "once"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de inicio no válida"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  storeId: z.string().nullable(),
});

export async function saveExpense(_prev: unknown, form: FormData) {
  const amountRaw = String(form.get("amount") ?? "").trim();
  const parsed = expenseSchema.safeParse({
    name: form.get("name"),
    category: form.get("category") || "herramienta",
    amount: amountRaw === "" ? 0 : num(amountRaw),
    currency: String(form.get("currency") || "EUR").toUpperCase(),
    fxRateToEur: form.get("fxRateToEur") ? num(form.get("fxRateToEur")) : 1,
    period: form.get("period"),
    startDate: form.get("startDate"),
    endDate: form.get("endDate") || null,
    storeId: form.get("storeId") || null,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos no válidos" };
  const { currency } = parsed.data;
  if (currency === "EUR") parsed.data.fxRateToEur = 1;
  else if (!String(form.get("fxRateToEur") ?? "").trim()) {
    try {
      parsed.data.fxRateToEur = await fetchRateToEur(currency, todayMadrid());
    } catch {
      return { ok: false, error: `No he podido consultar el cambio de ${currency} a euros. Escríbelo tú en «Cambio a EUR».` };
    }
  }
  const values = { ...parsed.data, missingAmount: amountRaw === "" || parsed.data.amount === 0 };
  const db = await getDb();
  const id = Number(form.get("id") || 0);
  if (id) await db.update(schema.expenses).set(values).where(eq(schema.expenses.id, id));
  else await db.insert(schema.expenses).values(values);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteExpense(form: FormData) {
  const id = Number(form.get("id"));
  if (!id) return;
  const db = await getDb();
  await db.delete(schema.expenses).where(eq(schema.expenses.id, id));
  revalidatePath("/", "layout");
}
