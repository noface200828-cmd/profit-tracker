/**
 * Pasa los datos de tu ordenador (PGlite) a Supabase. El destino tiene que estar vacío.
 *   PGLITE_DIR=<copia de .data/pglite> DATABASE_URL=… npm run db:copy
 * Usa una COPIA de la carpeta: PGlite no admite dos programas a la vez.
 */
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { getDb } from "../src/db";
import { copyData } from "../src/lib/server/copy-data";
import { databaseUrl } from "./claves";

async function main() {
  const dir = process.env.PGLITE_DIR;
  if (!dir || !process.env.DATABASE_URL) throw new Error("Faltan PGLITE_DIR o DATABASE_URL");
  const url = (process.env.DATABASE_URL = databaseUrl(process.env.DATABASE_URL, process.env.DATABASE_PASSWORD));
  await getDb(); // crea las tablas en el destino
  const lite = new PGlite(dir);
  const pg = postgres(url, { prepare: false, max: 1, max_pipeline: 1, ssl: "require", onnotice: () => {} });
  const c = await pg.reserve();
  const counts = await copyData(
    { query: async (q, p) => (await lite.query(q, p)).rows as never },
    { query: async (q, p) => [...(await c.unsafe(q, p as never[]))] as never },
  );
  console.table(counts);
}
main().then(() => process.exit(0), (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
