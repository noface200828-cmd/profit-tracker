import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, describe, expect, it } from "vitest";
import { databaseUrl } from "../../../../scripts/claves";
import { copyData, type Sql } from "../copy-data";

process.env.PGLITE_DIR = join(mkdtempSync(join(tmpdir(), "pt-publicar-")), "db");
process.env.DATABASE_URL = "";
process.env.STORES = "UNO:Tienda Uno";

const sql = (d: PGlite): Sql => ({ query: async (q, p) => (await d.query(q, p)).rows as never });
async function base() {
  const d = new PGlite();
  await migrate(drizzle(d), { migrationsFolder: "drizzle" });
  return d;
}

describe("intentos de entrar", () => {
  let a: typeof import("../../auth/attempts");
  beforeAll(async () => {
    a = await import("../../auth/attempts");
  });
  it("corta a los 10 fallos, solo a esa conexión, y vuelve a dejar pasado el cuarto de hora", async () => {
    const t = Date.parse("2026-12-22T10:00:00Z");
    for (let i = 0; i < a.MAX_ATTEMPTS; i++) expect(await a.tooManyAttempts("1.1.1.1", t)).toBe(false);
    expect(await a.tooManyAttempts("1.1.1.1", t)).toBe(true);
    expect(await a.tooManyAttempts("2.2.2.2", t)).toBe(false);
    expect(await a.tooManyAttempts("1.1.1.1", t + 15 * 60_000)).toBe(false);
  });
  it("entrar bien borra los fallos", async () => {
    const t = Date.parse("2026-12-22T12:00:00Z");
    for (let i = 0; i < 9; i++) await a.tooManyAttempts("3.3.3.3", t);
    await a.clearAttempts("3.3.3.3", t);
    for (let i = 0; i < 10; i++) expect(await a.tooManyAttempts("3.3.3.3", t)).toBe(false);
  });
});

it("la contraseña vale con el hash tal cual y en base64", async () => {
  const { checkPassword } = await import("../../auth/password");
  const h = bcrypt.hashSync("una-buena-clave", 4);
  for (const v of [h, Buffer.from(h).toString("base64")]) {
    process.env.APP_PASSWORD_HASH = v;
    expect(await checkPassword("una-buena-clave")).toBe(true);
    expect(await checkPassword("otra")).toBe(false);
  }
  delete process.env.APP_PASSWORD_HASH;
});

it("mete la contraseña de la base en la URL aunque lleve símbolos", () => {
  const u = new URL(databaseUrl("postgresql://yo.ref:[YOUR-PASSWORD]@host:6543/postgres", "a@b:/%#?ñ"));
  expect(decodeURIComponent(u.password)).toBe("a@b:/%#?ñ");
  expect(u.host).toBe("host:6543");
  expect(databaseUrl("postgresql://a:b@h/x")).toBe("postgresql://a:b@h/x");
});

describe("copiar los datos", () => {
  it("quedan idénticos, siguen los contadores y no pisa un destino con datos", async () => {
    const [de, a] = [await base(), await base()];
    await de.exec(`
      insert into stores(id,name,env_key) values ('uno','Tienda «Uno»','UNO');
      insert into products(id,store_id,title) values ('p','uno','Taza ñ "rara" \\ 🍵');
      insert into variants(id,product_id,store_id,title,price) values ('v','p','uno','M',0.1);
      insert into variant_costs(id,variant_id,effective_from,product_cost,shipping) values (7,'v','2026-12-01',4.35,'{"DE":{"first":3.99}}');
      insert into orders(id,store_id,name,processed_at,lines) select 'o'||g,'uno','#'||g,now(),'[{"qty":1}]' from generate_series(1,120) g;
      insert into expenses(name,amount,start_date) values ('Shopify',36.5,'2026-12-01');`);
    await a.exec(`insert into stores(id,name,env_key) values ('uno','Creada al arrancar','UNO')`);
    const n = await copyData(sql(de), sql(a));
    expect(n).toMatchObject({ orders: 120, variant_costs: 1, expenses: 1, stores: 1 });
    const r = await a.query<{ id: number }>("insert into variant_costs(variant_id,effective_from) values ('v','2026-12-09') returning id");
    expect(r.rows[0].id).toBe(8);
    await expect(copyData(sql(de), sql(a))).rejects.toThrow("ya tiene datos");
    expect((await a.query("select 1 from variant_costs")).rows).toHaveLength(2);
  });
});
