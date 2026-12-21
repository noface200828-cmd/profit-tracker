/**
 * Copia todos los datos de una base a otra vacía, en una sola transacción, y comprueba que quedan idénticos.
 * El origen solo se lee.
 */
export interface Sql {
  query<T = Record<string, unknown>>(q: string, params?: unknown[]): Promise<T[]>;
}
// En orden de dependencias
export const TABLES = [
  "stores", "suppliers", "products", "variants", "variant_costs", "orders",
  "supplier_order_costs", "expenses", "settings", "webhook_events", "sync_runs",
] as const;
const SERIAL = ["variant_costs", "supplier_order_costs", "expenses", "webhook_events", "sync_runs"];

const print = async (db: Sql, t: string) =>
  (await db.query<{ n: number; h: string | null }>(
    `select count(*)::int n, md5(string_agg(x, '|' order by x collate "C")) h from (select to_jsonb(t)::text x from public."${t}" t) s`,
  ))[0];

export async function copyData(from: Sql, to: Sql): Promise<Record<string, number>> {
  await from.query("set timezone to 'UTC'");
  await from.query("set extra_float_digits to 1");
  await to.query("begin");
  try {
    await to.query("set local timezone to 'UTC'");
    await to.query("set local extra_float_digits to 1"); // el pooler de Supabase redondea al escribir los decimales
    for (const t of ["orders", "variant_costs", "expenses"]) {
      if ((await print(to, t)).n) throw new Error(`El destino ya tiene datos en ${t}. No se toca.`);
    }
    // Lo que la app crea sola al arrancar
    for (const t of [...TABLES].reverse()) await to.query(`delete from public."${t}"`);
    const counts: Record<string, number> = {};
    for (const t of TABLES) {
      const rows = await from.query<{ j: string }>(`select to_jsonb(t)::text j from public."${t}" t`);
      for (let i = 0; i < rows.length; i += 50) {
        const json = `[${rows.slice(i, i + 50).map((r) => r.j).join(",")}]`;
        await to.query(`insert into public."${t}" select * from jsonb_populate_recordset(null::public."${t}", $1::text::jsonb)`, [json]);
      }
      if (SERIAL.includes(t)) {
        await to.query(`select setval(pg_get_serial_sequence('public.${t}', 'id'), greatest((select max(id) from public."${t}"), 1))`);
      }
      const [a, b] = [await print(from, t), await print(to, t)];
      if (a.n !== b.n || a.h !== b.h) throw new Error(`${t} no ha quedado igual (${a.n} / ${b.n})`);
      counts[t] = b.n;
    }
    await to.query("commit");
    return counts;
  } catch (e) {
    await to.query("rollback");
    throw e;
  }
}
