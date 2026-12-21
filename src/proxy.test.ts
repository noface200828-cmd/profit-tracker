import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import manifest from "./app/manifest";
import { createSessionToken, SESSION_COOKIE } from "./lib/auth/session";
import { proxy } from "./proxy";

const get = (path: string, cookie?: string) =>
  proxy(new NextRequest(`http://localhost${path}`, { headers: cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {} }));
const passes = (r: Response) => r.headers.get("x-middleware-next") === "1";

describe("proxy: qué se sirve sin sesión", () => {
  it("deja pasar el login, el manifest y todos sus iconos", async () => {
    const icons = manifest().icons!.map((i) => i.src);
    for (const p of ["/login", "/manifest.webmanifest", "/apple-icon.png", "/icon.svg", "/favicon.ico", ...icons])
      expect(passes(await get(p)), p).toBe(true);
  });

  it("manda al login cualquier otra ruta, aunque se parezca a una pública", async () => {
    for (const p of ["/", "/pedidos", "/productos", "/costes", "/gastos", "/ajustes", "/login-x", "/login/x", "/icons/otro.png", "/icon-x", "/manifest", "/manifest.webmanifest/x"]) {
      const r = await get(p);
      expect(r.status, p).toBe(307);
      expect(r.headers.get("location"), p).toBe("http://localhost/login");
    }
  });

  it("responde 401 en la API sin sesión y deja pasar con una sesión válida", async () => {
    expect((await get("/api/costes/csv")).status).toBe(401);
    expect((await get("/", "falsa")).status).toBe(307);
    expect(passes(await get("/", await createSessionToken()))).toBe(true);
  });
});
