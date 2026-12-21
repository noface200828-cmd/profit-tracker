import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath } from "@/lib/auth/public-paths";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

/**
 * Todo es privado salvo el login, el manifest y los iconos (lista exacta en public-paths) y los endpoints que llaman máquinas
 * (webhooks de Shopify: verificados por HMAC; cron: verificado por CRON_SECRET).
 */
export async function proxy(req: NextRequest) {
  if (isPublicPath(req.nextUrl.pathname)) return NextResponse.next();
  const ok = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!api/webhooks/|api/cron/|_next/static/|_next/image).*)"],
};
