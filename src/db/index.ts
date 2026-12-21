import path from "node:path";
import * as schema from "./schema";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

/**
 * Conexión a la BD.
 * - Con DATABASE_URL (Supabase/Postgres en producción) usa postgres-js.
 * - Sin DATABASE_URL usa PGlite: Postgres embebido en un archivo local (.data/pglite),
 *   ideal para desarrollo y la demo con datos de ejemplo.
 */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const g = globalThis as unknown as { __db?: Promise<DB> };

async function create(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const postgres = (await import("postgres")).default;
    // prepare:false es necesario con el pooler de Supabase (modo transacción).
    // Fuera de tu ordenador, siempre cifrado: el pooler de Supabase también acepta conexiones sin cifrar.
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
    const client = postgres(url, { prepare: false, max: 3, max_pipeline: 1, onnotice: () => {}, ...(local ? {} : { ssl: "require" as const }) });
    const db = drizzle(client, { schema }) as unknown as DB;
    if (process.env.AUTO_MIGRATE !== "false") {
      const { migrate } = await import("drizzle-orm/postgres-js/migrator");
      await migrate(db as never, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    }
    return db;
  }
  const { drizzle } = await import("drizzle-orm/pglite");
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  const fs = await import("node:fs");
  fs.mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema }) as unknown as DB;
  // En local aplicamos las migraciones automáticamente al arrancar.
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  await migrate(db as never, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return db;
}

export function getDb(): Promise<DB> {
  g.__db ??= create().then(async (db) => {
    // Crea proveedores y las tiendas de STORES si faltan (idempotente).
    const { seedBase } = await import("@/lib/server/seed");
    g.__db = Promise.resolve(db);
    await seedBase();
    return db;
  });
  return g.__db;
}

export { schema };
