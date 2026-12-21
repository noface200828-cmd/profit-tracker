import { NextResponse } from "next/server";
import { refreshAll } from "@/lib/server/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Actualiza Shopify y Printify si hace falta. Privado: la sesión la comprueba `proxy.ts`. */
export async function POST(req: Request) {
  const force = new URL(req.url).searchParams.get("forzar") === "1";
  try {
    return NextResponse.json(await refreshAll(force));
  } catch (e) {
    return NextResponse.json({ lastAt: null, errors: [e instanceof Error ? e.message : String(e)] }, { status: 500 });
  }
}
