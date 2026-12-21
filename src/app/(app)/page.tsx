import Link from "next/link";
import clsx from "clsx";
import { Filters } from "@/components/filters";
import { DailyChart, WaterfallChart } from "@/components/charts";
import { Card, DualProfit, Kpi, PageHeader } from "@/components/ui";
import { diffDays, groupDaily, type GroupRow, type PeriodUnit } from "@/lib/calc";
import { countryName, dayEs, eur, flag, num, pct } from "@/lib/format";
import { filterParams, readFilters, type SearchParams } from "@/lib/range";
import { getDashboard, getStores } from "@/lib/server/data";
import { credsFor } from "@/lib/shopify/client";

const CHART_TITLE: Record<PeriodUnit, string> = { day: "por día", week: "por semana", month: "por mes" };

export default async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const stores = await getStores();
  const f = await readFilters(searchParams, stores.map((s) => s.id));
  const { current, previous, clippedBy, from, to } = await getDashboard(f.from, f.to, f.selected);
  const t = current.totals;
  const p = previous?.totals;
  const view = f.view;
  const anyConnected = stores.some((s) => credsFor(s.envKey) != null);
  const keep = filterParams(await searchParams);

  const header = (
    <PageHeader title="Resumen">
      <Filters stores={stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={view} />
    </PageHeader>
  );

  if (t.orders === 0) {
    return (
      <div className="space-y-4">
        {header}
        <div className="card flex flex-col items-center px-6 py-14 text-center sm:py-20">
          <div className="text-lg font-semibold">Todavía no hay pedidos en este periodo</div>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            Cuando entren pedidos verás aquí las ventas, el IVA, los costes y el beneficio. Prueba a elegir otro periodo arriba.
          </p>
          {t.fixedCosts > 0 && (
            <p className="mt-2 text-sm text-zinc-400">
              Gastos fijos del periodo: <span className="num text-white">{eur(t.fixedCosts)}</span>
            </p>
          )}
          {!anyConnected && (
            <div className="mt-6 flex flex-col items-center gap-2">
              <p className="text-sm text-zinc-300">Ninguna tienda está conectada todavía.</p>
              <Link href="/ajustes" className="btn-primary">Conecta tu tienda en Ajustes</Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  const con = view === "con";
  const profit = con ? t.profitAfterVat : t.profitBeforeVat;
  const profitShare = t.grossSales > 0 ? profit / t.grossSales : null;
  const share = (v: number) => (t.netCollected > 0 ? `${pct(v / t.netCollected)} de lo cobrado` : undefined);
  const days = diffDays(from, to) + 1;
  const unit: PeriodUnit = days <= 45 ? "day" : days <= 200 ? "week" : "month";
  const costsTotal = con ? t.totalCosts : t.totalCosts - t.vat;
  const costsPrev = p && (con ? p.totalCosts : p.totalCosts - p.vat);

  return (
    <div className="space-y-4">
      {header}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-6">
        <DualProfit
          label="Beneficio neto"
          after={t.profitAfterVat}
          before={t.profitBeforeVat}
          prevAfter={p?.profitAfterVat}
          prevBefore={p?.profitBeforeVat}
          view={view}
          note={
            t.incompleteOrders > 0 && (
              <Link href="/costes?filtro=sin-coste" className="underline decoration-zinc-600 underline-offset-2 hover:text-white">
                El real es menor: falta el coste de un producto en {t.incompleteOrders} pedido{t.incompleteOrders === 1 ? "" : "s"}
              </Link>
            )
          }
        />
        <Kpi label="Ventas" value={t.netCollected} prev={p?.netCollected} hint="cobrado, con descuentos y reembolsos ya quitados" />
        <Kpi label="Margen neto" value={con ? t.marginAfterVat : t.marginBeforeVat} format={pct} hint={con ? "beneficio sobre ventas sin IVA" : "beneficio sobre ventas"} />
        <Kpi label="Pedidos" value={t.orders} prev={p?.orders} format={(n) => num(n)} hint={`${num(t.units)} unidades · ver lista`} href={`/pedidos?${keep}`} />
        <Kpi label="Ticket medio" value={t.aov} prev={p?.aov} hint="cobrado por pedido" />

        <Kpi label="IVA a liquidar" value={t.vat} prev={p?.vat} invert hint={share(t.vat)} />
        <Kpi label="Coste de producto" value={t.cogsProduct} prev={p?.cogsProduct} invert hint={share(t.cogsProduct)} />
        <Kpi label="Envío del proveedor" value={t.cogsShipping} prev={p?.cogsShipping} invert hint={share(t.cogsShipping)} />
        <Kpi label="Comisiones de pago" value={t.gatewayFees + t.shopifyFees} prev={p && p.gatewayFees + p.shopifyFees} invert hint={share(t.gatewayFees + t.shopifyFees)} />
        <Kpi label="Gastos fijos" value={t.fixedCosts} prev={p?.fixedCosts} invert hint={share(t.fixedCosts)} href="/gastos" />
        <Kpi label={con ? "Total costes e IVA" : "Total costes (sin IVA)"} value={costsTotal} prev={costsPrev} invert hint={share(costsTotal)} />
      </div>

      <div className="grid gap-3 lg:grid-cols-5">
        {days > 1 && (
          <Card
            title={`Ingresos, costes y beneficio ${CHART_TITLE[unit]}`}
            className="lg:col-span-3"
            action={clippedBy && <span className="text-xs text-zinc-500">desde el {dayEs(clippedBy)}</span>}
          >
            <DailyChart data={groupDaily(current.daily, unit)} view={view} />
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-zinc-400" /> Ingresos</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-zinc-700" /> Costes{con ? " (con IVA)" : ""}</span>
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-white" /> Beneficio</span>
            </div>
          </Card>
        )}
        <Card title={`De ventas a beneficio (${con ? "IVA descontado" : "sin restar IVA"})`} className={days > 1 ? "lg:col-span-2" : "lg:col-span-5"}>
          <WaterfallChart steps={con ? current.waterfall.afterVat : current.waterfall.beforeVat} />
          <p className="mt-2 border-t border-zinc-900 pt-3 text-sm text-zinc-400">
            Beneficio neto:{" "}
            <span className={clsx("num font-semibold", profit < 0 ? "text-red-400" : "text-white")}>{pct(profitShare)}</span> de las ventas brutas
          </p>
        </Card>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Card title="Por tienda" action={<span className="text-xs text-zinc-500">gastos fijos incluidos</span>}>
          <GroupTable rows={current.byStore} view={view} head="Tienda" name={(r) => r.label} />
        </Card>
        <Card title="Por país" action={<span className="text-xs text-zinc-500">antes de gastos fijos</span>}>
          <GroupTable rows={current.byCountry} view={view} head="País" name={(r) => `${flag(r.key)} ${countryName(r.key)}`} />
        </Card>
      </div>

      <Link href={`/informe?${keep}`} className="card flex items-center justify-between gap-3 p-3 text-sm text-zinc-300 transition hover:border-zinc-700 hover:text-white sm:p-4">
        <span>Ver la cuenta de resultados completa y descargarla</span>
        <span aria-hidden>→</span>
      </Link>
    </div>
  );
}

function GroupTable({ rows, view, head, name }: { rows: GroupRow[]; view: "con" | "sin"; head: string; name: (r: GroupRow) => string }) {
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-zinc-500">
        <tr>
          <th className="py-1.5 font-medium">{head}</th>
          <th className="py-1.5 text-right font-medium">Pedidos</th>
          <th className="py-1.5 text-right font-medium">Ventas</th>
          <th className="py-1.5 text-right font-medium">Beneficio</th>
          <th className="py-1.5 text-right font-medium">Margen</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const v = view === "con" ? r.profitAfterVat : r.profitBeforeVat;
          return (
            <tr key={r.key} className="border-t border-zinc-900">
              <td className="py-2 pr-2 text-zinc-200">{name(r)}</td>
              <td className="num text-right text-zinc-400">{num(r.orders)}</td>
              <td className="num pl-2 text-right text-zinc-400">{eur(r.netCollected)}</td>
              <td className={clsx("num pl-2 text-right font-semibold", v < 0 ? "text-red-400" : "text-white")}>{eur(v)}</td>
              <td className="num pl-2 text-right text-zinc-400">{pct(view === "con" ? r.marginAfterVat : r.marginBeforeVat)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
