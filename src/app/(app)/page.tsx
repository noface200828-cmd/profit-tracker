import Link from "next/link";
import clsx from "clsx";
import { Filters } from "@/components/filters";
import { DailyChart, WaterfallChart } from "@/components/charts";
import { ProductTable } from "@/components/product-table";
import { Card, DualProfit, Kpi, PageHeader } from "@/components/ui";
import { countryName, eur, flag, num, pct } from "@/lib/format";
import { readFilters, type SearchParams } from "@/lib/range";
import { getAlerts } from "@/lib/server/alerts";
import { getDashboard, getStores } from "@/lib/server/data";

export default async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const stores = await getStores();
  const f = await readFilters(searchParams, stores.map((s) => s.id));
  const { current, previous, orders } = await getDashboard(f.from, f.to, f.selected);
  const alerts = await getAlerts(orders);
  const t = current.totals;
  const p = previous.totals;
  const view = f.view;

  return (
    <div className="space-y-4">
      <PageHeader title="Resumen" subtitle={`${f.from} → ${f.to} · comparado con ${previous.from} → ${previous.to}`}>
        <Filters stores={stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={view} />
      </PageHeader>

      {alerts.length > 0 && (
        <div className="-mx-3 flex snap-x gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {alerts.map((a, i) => {
            const body = (
              <div
                className={clsx(
                  "rounded-xl border px-3 py-2 text-sm",
                  a.tone === "amber" && "border-amber-500/30 bg-amber-500/10 text-amber-200",
                  a.tone === "rose" && "border-rose-500/30 bg-rose-500/10 text-rose-200",
                  a.tone === "sky" && "border-sky-500/30 bg-sky-500/10 text-sky-200",
                )}
              >
                <div className="font-medium">{a.title}</div>
                {a.detail && <div className="text-xs opacity-80">{a.detail}</div>}
              </div>
            );
            return a.href ? <Link key={i} href={a.href} className="w-64 shrink-0 snap-start sm:w-auto">{body}</Link> : <div key={i} className="w-64 shrink-0 snap-start sm:w-auto">{body}</div>;
          })}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-6">
        <DualProfit label="Beneficio neto (tras gastos fijos)" after={t.profitAfterVat} before={t.profitBeforeVat} prevAfter={p.profitAfterVat} prevBefore={p.profitBeforeVat} view={view} />
        <DualProfit label="Margen neto" after={t.marginAfterVat} before={t.marginBeforeVat} view={view} format={pct} />
        <Kpi label="Ventas (cobrado neto)" value={t.netCollected} prev={p.netCollected} />
        <Kpi label="IVA a liquidar" value={t.vat} prev={p.vat} invert hint="acumulado del periodo" />
        <Kpi label="Pedidos" value={t.orders} prev={p.orders} format={(n) => num(n)} hint={`${t.units} uds`} />
        <Kpi label="Ticket medio (AOV)" value={t.aov} prev={p.aov} />
        <Kpi label="Gastos totales" value={t.totalCosts} prev={p.totalCosts} invert hint="IVA + comisiones + COGS + fijos" />
        <Kpi
          label="Beneficio por pedido"
          value={view === "con" ? t.profitPerOrderAfterVat : t.profitPerOrderBeforeVat}
          prev={view === "con" ? p.profitPerOrderAfterVat : p.profitPerOrderBeforeVat}
        />
        <Kpi label="Ingresos netos (sin IVA)" value={t.netRevenue} prev={p.netRevenue} />
        <Kpi
          label="Punto de equilibrio diario"
          value={t.breakevenDailySales}
          format={(n) => (n == null ? "—" : `${eur(n)}/día`)}
          hint={t.breakevenDailyOrders != null ? `≈ ${num(t.breakevenDailyOrders)} pedidos/día para cubrir ${eur(t.fixedCostsPerDay)}/día de fijos` : undefined}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-5">
        <Card title="Ingresos vs costes vs beneficio por día" className="lg:col-span-3">
          <DailyChart data={current.daily} view={view} />
        </Card>
        <Card title={`De ventas a beneficio (${view === "con" ? "IVA descontado" : "sin restar IVA"})`} className="lg:col-span-2">
          <WaterfallChart steps={view === "con" ? current.waterfall.afterVat : current.waterfall.beforeVat} />
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card title="Por país" className="lg:col-span-1">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-zinc-400">
              <tr>
                <th className="py-1 font-medium">País</th>
                <th className="py-1 text-right font-medium">Pedidos</th>
                <th className="py-1 text-right font-medium text-emerald-400">IVA desc.</th>
                <th className="py-1 text-right font-medium text-sky-400">Sin IVA</th>
              </tr>
            </thead>
            <tbody>
              {current.byCountry.map((c) => (
                <tr key={c.key} className="border-t border-zinc-800/70">
                  <td className="py-1.5">{flag(c.key)} {countryName(c.key)}</td>
                  <td className="num text-right">{c.orders}</td>
                  <td className={clsx("num text-right", c.profitAfterVat < 0 && "text-rose-400")}>{eur(c.profitAfterVat)}</td>
                  <td className={clsx("num text-right", c.profitBeforeVat < 0 && "text-rose-400")}>{eur(c.profitBeforeVat)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {current.byStore.length > 1 && (
            <div className="mt-4 space-y-1 border-t border-zinc-800 pt-3 text-sm">
              {current.byStore.map((s) => (
                <div key={s.key} className="flex justify-between">
                  <span className="text-zinc-400">{s.label}</span>
                  <span className="num">{eur(view === "con" ? s.profitAfterVat : s.profitBeforeVat)} <span className="text-zinc-500">· {s.orders} ped.</span></span>
                </div>
              ))}
              <div className="text-xs text-zinc-500">Por tienda, antes de gastos fijos.</div>
            </div>
          )}
        </Card>
        <Card title="Productos: qué funciona y qué matar" className="lg:col-span-2" action={<Link href="/productos" className="text-xs text-zinc-400 hover:text-white">Ver todo →</Link>}>
          <ProductTable products={current.byProduct} variants={current.byVariant} view={view} compact />
        </Card>
      </div>

      <Card title="Desglose del periodo">
        <div className="gap-x-8 text-sm sm:columns-2">
          {[
            ["Ventas brutas", t.grossSales],
            ["− Descuentos", -t.discounts],
            ["− Reembolsos", -t.refunds],
            ["= Cobrado neto", t.netCollected],
            ["− IVA (OSS)", -t.vat],
            ["− Comisiones pasarela", -t.gatewayFees],
            ["− Comisión transacción Shopify", -t.shopifyFees],
            ["− Coste producto", -t.cogsProduct],
            ["− Envío proveedor", -t.cogsShipping],
            ["− Gastos fijos prorrateados", -t.fixedCosts],
          ].map(([l, v]) => (
            <div key={l as string} className="flex break-inside-avoid justify-between border-b border-zinc-800/60 py-1.5">
              <span className="text-zinc-400">{l}</span>
              <span className="num">{eur(v as number)}</span>
            </div>
          ))}
          <div className="flex break-inside-avoid justify-between py-1.5 font-semibold text-emerald-300">
            <span>= Beneficio neto (IVA descontado)</span>
            <span className="num">{eur(t.profitAfterVat)}</span>
          </div>
          <div className="flex break-inside-avoid justify-between py-1.5 font-semibold text-sky-300">
            <span>= Beneficio sin restar IVA</span>
            <span className="num">{eur(t.profitBeforeVat)}</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
