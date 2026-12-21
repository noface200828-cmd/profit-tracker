import Link from "next/link";
import clsx from "clsx";
import { desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { credsFor, SHOPIFY_API_VERSION } from "@/lib/shopify/client";
import { getEuSalesThisYear, getRecentAlerts } from "@/lib/server/alerts";
import { getCalcSettings } from "@/lib/server/settings";
import { printify } from "@/lib/suppliers/printify";
import { logout } from "@/app/login/actions";
import { AddStoreForm, DemoActions, PrintifyAction, SettingsForm, StoreActions } from "./forms";

export const maxDuration = 300;

const fmt = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Madrid" }).format(d) : "nunca";

export default async function SettingsPage() {
  const db = await getDb();
  const [settings, stores, runs, hooks, alerts, euSales] = await Promise.all([
    getCalcSettings(),
    db.select().from(schema.stores).orderBy(schema.stores.name),
    db.select().from(schema.syncRuns).orderBy(desc(schema.syncRuns.startedAt)).limit(15),
    db.select().from(schema.webhookEvents).orderBy(desc(schema.webhookEvents.receivedAt)).limit(15),
    getRecentAlerts(),
    getEuSalesThisYear(),
  ]);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title="Ajustes" subtitle={`Shopify Admin API ${SHOPIFY_API_VERSION} · zona horaria Europe/Madrid · EUR`} />

      <Card title="Avisos" id="avisos">
        {alerts.length === 0 ? (
          <p className="text-sm text-zinc-400">Todo en orden: no hay nada que revisar.</p>
        ) : (
          <ul className="divide-y divide-zinc-900">
            {alerts.map((a, i) => {
              const body = (
                <div className="flex items-start gap-3 py-2.5 max-lg:min-h-11">
                  <span
                    className={clsx(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      a.tone === "rose" ? "bg-white" : a.tone === "amber" ? "bg-zinc-400" : "bg-zinc-700",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className={clsx("text-sm", a.tone === "sky" ? "text-zinc-300" : "font-medium text-white")}>{a.title}</div>
                    {a.detail && <div className="text-xs text-zinc-500">{a.detail}</div>}
                  </div>
                  {a.href && <span className="shrink-0 text-xs text-zinc-500">Ver →</span>}
                </div>
              );
              return (
                <li key={i}>
                  {a.href ? <Link href={a.href} className="block hover:bg-white/[0.02]">{body}</Link> : body}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Tiendas Shopify">
        <div className="space-y-4">
          {stores.map((s) => {
            const c = credsFor(s.envKey);
            return (
              <div key={s.id} className="rounded-xl border border-zinc-900 bg-black p-3">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="font-medium">{s.name}</span>
                  {c ? <Badge tone="emerald">conectada</Badge> : <Badge tone="amber">sin conectar</Badge>}
                  <span className="text-xs text-zinc-500">{s.shopDomain ?? c?.shop ?? ""}</span>
                </div>
                <div className="mb-2 text-xs text-zinc-500">
                  Productos: {fmt(s.lastProductSyncAt)} · Pedidos: {fmt(s.lastOrderSyncAt)}
                </div>
                {c ? (
                  <StoreActions storeId={s.id} configured />
                ) : (
                  <p className="text-sm text-zinc-400">
                    Para conectarla, define en Vercel (o en <code className="text-zinc-200">.env.local</code>) <code className="text-zinc-200">SHOPIFY_{s.envKey}_SHOP</code>,{" "}
                    <code className="text-zinc-200">SHOPIFY_{s.envKey}_CLIENT_ID</code> y{" "}
                    <code className="text-zinc-200">SHOPIFY_{s.envKey}_CLIENT_SECRET</code> (ver README).
                  </p>
                )}
              </div>
            );
          })}
          <AddStoreForm />
        </div>
      </Card>

      <Card title="Proveedores">
        <div className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Printify</span>
            {printify.isConfigured() ? <Badge tone="emerald">API conectada</Badge> : <Badge tone="amber">sin conectar (falta PRINTIFY_API_TOKEN)</Badge>}
          </div>
          {printify.isConfigured() && <PrintifyAction />}
          <p className="text-zinc-400">Con Printify conectado, el coste real de cada pedido entra solo. Para Teemdrop y AliExpress pon el coste a mano (o por CSV) en <Link className="text-white underline underline-offset-2" href="/costes">Costes</Link>.</p>
        </div>
      </Card>

      <Card title="Cálculo">
        <SettingsForm s={settings} euSales={euSales} />
      </Card>

      <Card title="Datos de prueba (inventados)" id="demo">
        <div className="space-y-2">
          <p className="text-sm text-zinc-400">
            Pedidos y tazas <b className="text-zinc-200">falsos</b>, solo para ver cómo queda la app sin tiendas conectadas. No son tus números.
            Bórralos cuando conectes tus tiendas; no tocan tus datos reales (solo registros que empiezan por «demo:»).
          </p>
          <DemoActions />
        </div>
      </Card>

      <Card title="Registro de sincronizaciones" id="sync">
        <div className="space-y-1 text-sm">
          {runs.map((r) => (
            <div key={r.id} className="flex flex-wrap justify-between gap-2 border-b border-zinc-900 py-1 [overflow-wrap:anywhere]">
              <span>
                {r.status === "ok" ? <Badge tone="emerald">ok</Badge> : r.status === "error" ? <Badge tone="rose">error</Badge> : <Badge>…</Badge>}{" "}
                {r.storeId ?? "—"} · {r.kind} · {r.count}
              </span>
              <span className="text-xs text-zinc-500">{fmt(r.startedAt)}</span>
              {r.detail && <span className="w-full text-xs text-zinc-500">{r.detail}</span>}
            </div>
          ))}
          {runs.length === 0 && <p className="text-zinc-500">Aún no hay sincronizaciones.</p>}
        </div>
      </Card>

      <Card title="Webhooks recibidos" id="webhooks">
        <div className="space-y-1 text-sm">
          {hooks.map((h) => (
            <div key={h.id} className="flex flex-wrap justify-between gap-2 border-b border-zinc-900 py-1 [overflow-wrap:anywhere]">
              <span>{h.status === "ok" ? <Badge tone="emerald">ok</Badge> : <Badge tone="rose">{h.status}</Badge>} {h.storeId ?? "—"} · {h.topic}</span>
              <span className="text-xs text-zinc-500">{fmt(h.receivedAt)}</span>
              {h.error && <span className="w-full text-xs text-zinc-300">{h.error}</span>}
            </div>
          ))}
          {hooks.length === 0 && <p className="text-zinc-500">Aún no ha llegado ningún webhook.</p>}
        </div>
      </Card>

      {/* En escritorio "Salir" está en la barra lateral. */}
      <form action={logout} className="lg:hidden">
        <button className="btn w-full">Cerrar sesión</button>
      </form>
    </div>
  );
}
