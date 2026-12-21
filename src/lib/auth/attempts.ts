import { and, eq, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

export const MAX_ATTEMPTS = 10; // por conexión cada cuarto de hora
const SLOT_MS = 15 * 60_000;
const slotOf = (now: number) => new Date(Math.floor(now / SLOT_MS) * SLOT_MS).toISOString();

/** Apunta un intento y dice si esa conexión ya ha gastado los suyos. */
export async function tooManyAttempts(client: string, now = Date.now()): Promise<boolean> {
  const db = await getDb();
  const slot = slotOf(now);
  const t = schema.loginAttempts;
  await db.delete(t).where(lt(t.slot, slot));
  const [row] = await db
    .insert(t)
    .values({ slot, client: client.slice(0, 100) })
    .onConflictDoUpdate({ target: [t.slot, t.client], set: { n: sql`${t.n} + 1` } })
    .returning({ n: t.n });
  return row.n > MAX_ATTEMPTS;
}

/** Al entrar bien se perdonan los fallos. */
export async function clearAttempts(client: string, now = Date.now()) {
  const db = await getDb();
  const t = schema.loginAttempts;
  await db.delete(t).where(and(eq(t.slot, slotOf(now)), eq(t.client, client.slice(0, 100))));
}
