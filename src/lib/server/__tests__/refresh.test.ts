import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Base de datos vacía y desechable; ninguna llamada sale a internet.
process.env.PGLITE_DIR = join(mkdtempSync(join(tmpdir(), "pt-refresh-")), "db");
process.env.DATABASE_URL = "";
process.env.STORES = "UNO:Tienda Uno,DOS:Tienda Dos";
for (const k of ["UNO", "DOS"]) {
  process.env[`SHOPIFY_${k}_SHOP`] = k.toLowerCase();
  process.env[`SHOPIFY_${k}_CLIENT_ID`] = "id";
  process.env[`SHOPIFY_${k}_CLIENT_SECRET`] = "secreto";
}
process.env.PRINTIFY_API_TOKEN = "";

const calls: string[] = [];
let broken = "";
const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { "Content-Type": "application/json" } });
const page = { pageInfo: { hasNextPage: false, endCursor: "" } };
vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
  const u = String(url);
  if (u.endsWith("/access_token")) return json({ access_token: "t", expires_in: 86399 });
  const { query, variables } = JSON.parse(String(init?.body));
  const what = /orders\s*\(/.test(query) ? "orders" : "products";
  calls.push(`${u.split("/")[2].split(".")[0]}:${what}:${variables.query ?? "todo"}`);
  if (broken && u.includes(`//${broken}.`)) return json({ errors: [{ message: "Acceso denegado" }] });
  return json({ data: { [what]: { ...page, nodes: [] } } });
});

let refresh: typeof import("../refresh");
beforeAll(async () => {
  refresh = await import("../refresh");
});
beforeEach(() => {
  calls.length = 0;
  broken = "";
});

describe("actualización automática", () => {
  it("si una tienda falla, actualiza la otra y no da el total por al día", async () => {
    broken = "uno";
    const r = await refresh.refreshAll();
    expect(r.errors).toEqual(["Tienda Uno: Acceso denegado"]);
    expect(r.lastAt).toBeNull();
    expect(calls.some((c) => c.startsWith("dos:orders"))).toBe(true);
  });

  it("tras un fallo no insiste sola en cada recarga, pero sigue enseñando el error", async () => {
    const r = await refresh.refreshAll();
    expect(calls).toEqual([]);
    expect(r.errors).toHaveLength(1);
  });

  it("con el botón se actualiza, y dos peticiones a la vez comparten el trabajo", async () => {
    const [a, b] = await Promise.all([refresh.refreshAll(true), refresh.refreshAll(true)]);
    expect(a).toEqual(b);
    expect(a.errors).toEqual([]);
    expect(a.lastAt).not.toBeNull();
    expect(calls.filter((c) => c.startsWith("uno:orders"))).toHaveLength(1);
  });

  it("si ya está al día no llama a nadie; forzada, solo pide lo modificado hace poco", async () => {
    await refresh.refreshAll();
    expect(calls).toEqual([]);
    await refresh.refreshAll(true);
    expect(calls).toHaveLength(4);
    expect(calls.every((c) => c.includes("updated_at:>="))).toBe(true);
  });
});
