import Link from "next/link";
import clsx from "clsx";
import { Filters } from "@/components/filters";
import { DayOrders, type DayOrder } from "@/components/day-orders";
import { Badge, Card, PageHeader } from "@/components/ui";
import type { OrderProfit } from "@/lib/calc";
import { dayLabel, eur, flag, pct } from "@/lib/format";
import { minuteMadrid, readFilters, sp, todayMadrid, type SearchParams } from "@/lib/range";
import { starSize } from "@/lib/sky";
import { getOrderProfits, getOrderTimes, getStores } from "@/lib/server/data";

const FILTERS = [
  { id: "todos", label: "Todos", test: () => true },
  { id: "negativos", label: "En pérdida", test: (o: OrderProfit) => o.profitAfterVat < 0 },
  { id: "incompletos", label: "Sin coste", test: (o: OrderProfit) => o.incomplete },
  { id: "reembolsos", label: "Con reembolso", test: (o: OrderProfit) => o.refunds > 0 },
];

/** Etiquetas del pedido (null si no lleva ninguna). */
function orderBadges(o: OrderProfit) {
  if (!o.incomplete && o.refunds <= 0 && o.cogsSource !== "supplier") return null;
  return (
    <>
      {o.incomplete && <Badge tone="amber">sin coste</Badge>}
      {o.refunds > 0 && <Badge tone="sky">reembolso</Badge>}
      {o.cogsSource === "supplier" && <Badge tone="emerald">coste real</Badge>}
    </>
  );
}

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const stores = await getStores();
  const names = Object.fromEntries(stores.map((s) => [s.id, s.name]));
  const f = await readFilters(searchParams, stores.map((s) => s.id));
  const q = await searchParams;
  const filtro = sp(q.filtro) ?? "todos";
  const all = await getOrderProfits(f.from, f.to, f.selected);
  const rows = all
    .filter((FILTERS.find((x) => x.id === filtro) ?? FILTERS[0]).test)
    .sort((a, b) => (a.day === b.day ? b.name.localeCompare(a.name) : b.day.localeCompare(a.day)));
  const keep = new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (typeof v === "string" && k !== "filtro" ? [[k, v]] : [])));
  const shown = rows.slice(0, 300);

  // Móvil: una tabla por día, con el total del día (de todos sus pedidos filtrados, aunque la lista se corte).
  const times = await getOrderTimes(shown.map((o) => o.orderId));
  const biggest = Math.max(1, ...shown.map((o) => o.netCollected));
  const profitOf = (o: OrderProfit) => (f.view === "con" ? o.profitAfterVat : o.profitBeforeVat);
  const totals = new Map<string, number>();
  for (const o of rows) totals.set(o.day, (totals.get(o.day) ?? 0) + profitOf(o));
  const days = new Map<string, DayOrder[]>();
  for (const o of shown) {
    const list = days.get(o.day) ?? [];
    days.set(o.day, list);
    list.push({
      id: o.orderId,
      name: o.name,
      minute: minuteMadrid(times.get(o.orderId)),
      place: `${flag(o.country)} ${names[o.storeId] ?? o.storeId}`,
      collected: o.netCollected,
      profit: profitOf(o),
      margin: f.view === "con" ? o.marginAfterVat : o.marginBeforeVat,
      size: starSize(o.netCollected, biggest),
      incomplete: o.incomplete,
      refunded: o.refunds > 0,
    });
  }

  for (const list of days.values()) list.sort((a, b) => b.minute - a.minute || b.name.localeCompare(a.name));

  return (
    <div className="space-y-4">
      <PageHeader title="Pedidos">
        <Filters stores={stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={f.view} />
      </PageHeader>
      <div className="bleed no-scrollbar flex gap-0.5 overflow-x-auto px-4 sm:px-0">
        {FILTERS.map((x) => {
          const p = new URLSearchParams(keep);
          if (x.id !== "todos") p.set("filtro", x.id);
          return (
            <Link key={x.id} href={`/pedidos?${p}`} className={clsx("flex shrink-0 items-center gap-1.5 rounded-[0.875rem] px-3.5 py-1.5 text-[0.9375rem] transition-colors max-lg:min-h-11 lg:text-sm", filtro === x.id ? "bg-zinc-800 font-medium text-white" : "text-zinc-400 hover:text-white")} aria-current={filtro === x.id ? "true" : undefined}>
              {x.label} <span className="num">{all.filter(x.test).length}</span>
            </Link>
          );
        })}
      </div>
      <div className="space-y-8 md:hidden">
        {[...days].map(([day, list]) => (
          <DayOrders key={day} title={dayLabel(day, todayMadrid())} total={totals.get(day) ?? 0} orders={list} />
        ))}
        {shown.length === 0 && <p className="py-10 text-center text-[0.9375rem] text-zinc-400">No hay pedidos con estos filtros.</p>}
      </div>
      <Card className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-zinc-400">
              <tr className="border-b border-zinc-800">
                <th className="px-2 py-2 font-medium">Pedido</th>
                <th className="px-2 font-medium">Fecha</th>
                <th className="px-2 font-medium">Tienda</th>
                <th className="px-2 text-right font-medium">Cobrado</th>
                <th className="px-2 text-right font-medium">IVA</th>
                <th className="px-2 text-right font-medium">Comis.</th>
                <th className="px-2 text-right font-medium">COGS</th>
                <th className="px-2 text-right font-medium text-white">Benef. IVA desc.</th>
                <th className="px-2 text-right font-medium text-zinc-400">Benef. sin IVA</th>
                <th className="px-2 text-right font-medium">Margen</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => (
                <tr key={o.orderId} className="border-b border-zinc-900 hover:bg-zinc-800/40">
                  <td className="px-2 py-2">
                    <Link href={`/pedidos/detalle?id=${encodeURIComponent(o.orderId)}`} className="font-medium text-zinc-100 underline-offset-2 hover:underline">
                      {flag(o.country)} {o.name}
                    </Link>
                    <div className="flex gap-1">
                      {orderBadges(o)}
                    </div>
                  </td>
                  <td className="num px-2 text-zinc-400">{o.day.slice(8, 10)}/{o.day.slice(5, 7)}</td>
                  <td className="px-2 text-zinc-400">{names[o.storeId]}</td>
                  <td className="num px-2 text-right">{eur(o.netCollected)}</td>
                  <td className="num px-2 text-right text-zinc-400">{eur(o.vat)}</td>
                  <td className="num px-2 text-right text-zinc-400">{eur(o.gatewayFees + o.shopifyFees)}</td>
                  <td className="num px-2 text-right text-zinc-400">{eur(o.cogs)}</td>
                  <td className={clsx("num px-2 text-right font-medium", o.profitAfterVat < 0 ? "text-red-400" : "text-white")}>{eur(o.profitAfterVat)}</td>
                  <td className={clsx("num px-2 text-right", o.profitBeforeVat < 0 ? "text-red-400" : "text-zinc-300")}>{eur(o.profitBeforeVat)}</td>
                  <td className="num px-2 text-right">{pct(f.view === "con" ? o.marginAfterVat : o.marginBeforeVat)}</td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr><td colSpan={10} className="py-6 text-center text-zinc-500">No hay pedidos</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="space-y-2 text-[0.8125rem] leading-[1.125rem] text-zinc-400">
        {rows.length > shown.length && <p>Mostrando 300 de {rows.length}. Acota el rango de fechas para ver el resto.</p>}
        <p>Beneficio de cada pedido {f.view === "con" ? "con el IVA descontado" : "sin restar el IVA"}, antes de gastos fijos (esos se reparten por día en el resumen).<span className="md:hidden"> Debajo, el margen.</span></p>
      </div>
    </div>
  );
}
