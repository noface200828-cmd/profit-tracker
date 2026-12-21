import { and, eq, lt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { credsFor } from "@/lib/shopify/client";
import { syncOrders, syncProducts } from "@/lib/shopify/sync";
import { syncSupplierCosts } from "@/lib/suppliers/sync";
import { getStores } from "./data";

/**
 * Actualización automática: al abrir la app (y cada pocos minutos mientras está abierta)
 * trae lo que ha cambiado en Shopify y Printify desde la última vez. Así la app está al día
 * también en local, donde no llegan webhooks ni hay cron.
 */
export const STALE_MS = 10 * 60_000;
const MIN_GAP_MS = 60_000; // si algo falla, no machacar las APIs en cada recarga
const OVERLAP_MS = 60 * 60_000; // se releen los últimos 60 min para no perder nada en el borde

export interface RefreshResult {
  /** Hora ISO de la última actualización completa, o null si nunca la hubo. */
  lastAt: string | null;
  errors: string[];
}

// En globalThis para compartirlo entre módulos y recargas en caliente.
const g = globalThis as unknown as { __ptRefresh?: { running: Promise<RefreshResult> | null; lastTry: number; last: RefreshResult | null } };
const state = (g.__ptRefresh ??= { running: null, lastTry: 0, last: null });

async function connectedStores() {
  return (await getStores()).filter((s) => s.active && credsFor(s.envKey));
}

/** Última vez que TODAS las tiendas conectadas quedaron al día. `connected` = hay algo que actualizar. */
export async function refreshStatus(): Promise<{ connected: boolean; lastAt: string | null }> {
  const stores = await connectedStores();
  const times = stores.map((s) => s.lastOrderSyncAt?.getTime() ?? 0);
  const min = times.length ? Math.min(...times) : 0;
  return { connected: stores.length > 0, lastAt: min ? new Date(min).toISOString() : null };
}

const since = (d: Date | null) => (d ? new Date(d.getTime() - OVERLAP_MS).toISOString() : undefined);
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function doRefresh(): Promise<RefreshResult> {
  const errors: string[] = [];
  for (const s of await connectedStores()) {
    try {
      await syncProducts(s, since(s.lastProductSyncAt), "auto-productos");
      await syncOrders(s, since(s.lastOrderSyncAt), "auto-pedidos");
    } catch (e) {
      errors.push(`${s.name}: ${msg(e)}`);
    }
  }
  const suppliers = await syncSupplierCosts(30);
  for (const [id, r] of Object.entries(suppliers)) if (r.fetched < 0) errors.push(`No se pudieron leer los costes de ${id}`);

  // Las actualizaciones automáticas correctas no aportan nada al registro pasado un día.
  const db = await getDb();
  await db
    .delete(schema.syncRuns)
    .where(and(eq(schema.syncRuns.status, "ok"), lt(schema.syncRuns.startedAt, new Date(Date.now() - 86400_000))));
  return { lastAt: (await refreshStatus()).lastAt, errors };
}

/** `force`: botón «Actualizar». Si ya hay una en marcha, espera a esa en lugar de lanzar otra. */
export async function refreshAll(force = false): Promise<RefreshResult> {
  if (state.running) return state.running;
  const { connected, lastAt } = await refreshStatus();
  const fresh = lastAt != null && Date.now() - Date.parse(lastAt) < STALE_MS;
  const justTried = Date.now() - state.lastTry < MIN_GAP_MS;
  if (!connected || (!force && (fresh || justTried))) return { lastAt, errors: fresh ? [] : (state.last?.errors ?? []) };
  // Otra petición pudo empezar mientras se consultaba la base de datos.
  if (state.running) return state.running;
  state.lastTry = Date.now();
  state.running = doRefresh()
    .then((r) => (state.last = r))
    .finally(() => {
      state.running = null;
    });
  return state.running;
}
