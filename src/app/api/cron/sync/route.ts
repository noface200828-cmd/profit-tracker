import { NextResponse } from "next/server";
import { getStores } from "@/lib/server/data";
import { credsFor } from "@/lib/shopify/client";
import { reconcileStore } from "@/lib/shopify/sync";
import { syncSupplierCosts } from "@/lib/suppliers/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Job de reconciliación (Vercel Cron, ver vercel.json). Vercel envía
 * `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const out: Record<string, unknown> = {};
  for (const s of await getStores()) {
    if (!s.active || !credsFor(s.envKey)) continue;
    try {
      out[s.id] = await reconcileStore(s, 3);
    } catch (e) {
      out[s.id] = { error: e instanceof Error ? e.message : String(e) };
    }
  }
  out.suppliers = await syncSupplierCosts(30);
  return NextResponse.json(out);
}
