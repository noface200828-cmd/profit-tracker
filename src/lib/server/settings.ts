import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DEFAULT_SETTINGS, type CalcSettings } from "@/lib/calc";

export async function getCalcSettings(): Promise<CalcSettings> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, "calc") });
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<CalcSettings>) ?? {}) };
}

export async function saveCalcSettings(patch: Partial<CalcSettings>) {
  const db = await getDb();
  const current = await getCalcSettings();
  const value = { ...current, ...patch };
  await db
    .insert(schema.settings)
    .values({ key: "calc", value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}
