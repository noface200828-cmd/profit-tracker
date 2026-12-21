import Link from "next/link";
import clsx from "clsx";
import { Filters } from "@/components/filters";
import { DailyChart, WaterfallChart } from "@/components/charts";
import { Card, DualProfit, Kpi, PageHeader } from "@/components/ui";
import { TodayHero } from "@/components/today-hero";
import { countryName, eur, flag, num, pct } from "@/lib/format";
import { minuteMadrid, nowTimeMadrid, readFilters, todayMadrid, type SearchParams } from "@/lib/range";
import { getDashboard, getOrderTimes, getStores } from "@/lib/server/data";
import { credsFor } from "@/lib/shopify/client";

export default async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const stores = await getStores();
  const f = await readFilters(searchParams, stores.map((s) => s.id));
  const today = todayMadrid();
  const [{ current, previous }, day] = await Promise.all([
    getDashboard(f.from, f.to, f.selected),
    getDashboard(today, today, f.selected),
  ]);
  const times = await getOrderTimes(day.orders.map((o) => o.orderId));
  const names = Object.fromEntries(stores.map((s) => [s.id, s.name]));
  const todayOrders = day.orders.map((o) => ({
    id: o.orderId,
    name: o.name,
    storeName: names[o.storeId] ?? o.storeId,
    minute: minuteMadrid(times.get(o.orderId)),
    profit: o.profitAfterVat,
    collected: o.netCollected,
    incomplete: o.incomplete,
  }));
  const t = current.totals;
  const p = previous.totals;
  const view = f.view;
  const anyConnected = stores.some((s) => credsFor(s.envKey) != null);

  const header = (
    <>
      <TodayHero
        today={day.current.totals}
        yesterday={day.previous.totals}
        orders={todayOrders}
        now={minuteMadrid()}
        updatedAt={nowTimeMadrid()}
        store={stores.find((s) => s.id === f.store) ?? null}
      />
      <PageHeader title="Resumen">
        <Filters stores={stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={view} />
      </PageHeader>
    </>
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

  const profit = view === "con" ? t.profitAfterVat : t.profitBeforeVat;
  const profitShare = t.grossSales > 0 ? profit / t.grossSales : null;

  return (
    <div className="space-y-4">
      {header}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-6">
        <DualProfit label="Beneficio neto (tras gastos fijos)" after={t.profitAfterVat} before={t.profitBeforeVat} prevAfter={p.profitAfterVat} prevBefore={p.profitBeforeVat} view={view} />
        <DualProfit label="Margen neto" after={t.marginAfterVat} before={t.marginBeforeVat} view={view} format={pct} />
        <Kpi label="Ventas (cobrado)" value={t.netCollected} prev={p.netCollected} hint="lo que pagaron tus clientes, ya sin descuentos ni reembolsos" className="col-span-2" />
        <Kpi label="IVA a liquidar" value={t.vat} prev={p.vat} invert hint="lo que tendrás que pagar a Hacienda" />
        <Kpi label="Pedidos" value={t.orders} prev={p.orders} format={(n) => num(n)} hint={`${num(t.units)} unidades`} />
        <Kpi label="Ticket medio" value={t.aov} prev={p.aov} />
        <Kpi label="Ingresos netos sin IVA" value={t.netRevenue} prev={p.netRevenue} />
        <Kpi label="Gastos totales" value={t.totalCosts} prev={p.totalCosts} invert hint="IVA + comisiones + coste producto y envío + gastos fijos" className="col-span-2" />
      </div>

      <div className="grid gap-3 lg:grid-cols-5">
        <Card title="Ingresos vs costes vs beneficio por día" className="lg:col-span-3">
          <DailyChart data={current.daily} view={view} />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-zinc-400" /> Ingresos</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-zinc-700" /> Costes{view === "con" ? " (con IVA)" : ""}</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-white" /> Beneficio</span>
          </div>
        </Card>
        <Card title={`De ventas a beneficio (${view === "con" ? "IVA descontado" : "sin restar IVA"})`} className="lg:col-span-2">
          <WaterfallChart steps={view === "con" ? current.waterfall.afterVat : current.waterfall.beforeVat} />
          <p className="mt-2 border-t border-zinc-900 pt-3 text-sm text-zinc-400">
            Beneficio neto:{" "}
            <span className={clsx("num font-semibold", profit < 0 ? "text-red-400" : "text-white")}>{pct(profitShare)}</span> de las ventas brutas
          </p>
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-5">
        <Card title="Por país" className="lg:col-span-3">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-zinc-500">
              <tr>
                <th className="py-1.5 font-medium">País</th>
                <th className="py-1.5 text-right font-medium">Pedidos</th>
                <th className="py-1.5 text-right font-medium">Benef. IVA desc.</th>
                <th className="py-1.5 text-right font-medium">Benef. sin IVA</th>
              </tr>
            </thead>
            <tbody>
              {current.byCountry.map((c) => (
                <tr key={c.key} className="border-t border-zinc-900">
                  <td className="py-2">{flag(c.key)} {countryName(c.key)}</td>
                  <td className="num text-right text-zinc-300">{c.orders}</td>
                  <td className={clsx("num text-right", c.profitAfterVat < 0 ? "text-red-400" : view === "con" ? "text-white" : "text-zinc-400")}>{eur(c.profitAfterVat)}</td>
                  <td className={clsx("num text-right", c.profitBeforeVat < 0 ? "text-red-400" : view === "sin" ? "text-white" : "text-zinc-400")}>{eur(c.profitBeforeVat)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Por tienda" className="lg:col-span-2">
          <div className="space-y-1 text-sm">
            {current.byStore.map((s) => {
              const v = view === "con" ? s.profitAfterVat : s.profitBeforeVat;
              return (
                <div key={s.key} className="flex items-baseline justify-between gap-3 border-b border-zinc-900 py-2 last:border-0">
                  <span className="text-zinc-300">{s.label}</span>
                  <span className="num text-right">
                    <span className={clsx("font-semibold", v < 0 && "text-red-400")}>{eur(v)}</span>{" "}
                    <span className="text-zinc-500">· {s.orders} ped.</span>
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-zinc-500">Beneficio de cada tienda antes de gastos fijos ({view === "con" ? "IVA descontado" : "sin restar IVA"}).</p>
        </Card>
      </div>

      <Card title="Desglose del periodo">
        <div className="gap-x-8 text-sm sm:columns-2">
          {[
            ["Ventas brutas", t.grossSales],
            ["− Descuentos", -t.discounts],
            ["− Reembolsos", -t.refunds],
            ["= Cobrado", t.netCollected],
            ["− IVA", -t.vat],
            ["− Comisiones pasarela", -t.gatewayFees],
            ["− Comisión transacción Shopify", -t.shopifyFees],
            ["− Coste producto", -t.cogsProduct],
            ["− Envío proveedor", -t.cogsShipping],
            ["− Gastos fijos prorrateados", -t.fixedCosts],
          ].map(([l, v]) => (
            <div key={l as string} className="flex break-inside-avoid justify-between border-b border-zinc-900 py-1.5">
              <span className={clsx(String(l).startsWith("=") ? "text-white" : "text-zinc-400")}>{l}</span>
              <span className="num text-zinc-200">{eur(v as number)}</span>
            </div>
          ))}
          <div className={clsx("flex break-inside-avoid justify-between py-1.5 font-semibold", view === "con" ? "text-white" : "text-zinc-400")}>
            <span>= Beneficio neto (IVA descontado)</span>
            <span className={clsx("num", t.profitAfterVat < 0 && "text-red-400")}>{eur(t.profitAfterVat)}</span>
          </div>
          <div className={clsx("flex break-inside-avoid justify-between py-1.5 font-semibold", view === "sin" ? "text-white" : "text-zinc-400")}>
            <span>= Beneficio sin restar IVA</span>
            <span className={clsx("num", t.profitBeforeVat < 0 && "text-red-400")}>{eur(t.profitBeforeVat)}</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
