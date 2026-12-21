import Link from "next/link";
import clsx from "clsx";
import { Filters } from "@/components/filters";
import { Badge, Card, MobileRow, PageHeader } from "@/components/ui";
import type { OrderProfit } from "@/lib/calc";
import { eur, flag, pct } from "@/lib/format";
import { readFilters, sp, type SearchParams } from "@/lib/range";
import { getOrderProfits, getStores } from "@/lib/server/data";

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "negativos", label: "Margen negativo" },
  { id: "incompletos", label: "Coste incompleto" },
  { id: "reembolsos", label: "Con reembolso" },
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
    .filter((o) =>
      filtro === "negativos" ? o.profitAfterVat < 0 : filtro === "incompletos" ? o.incomplete : filtro === "reembolsos" ? o.refunds > 0 : true,
    )
    .sort((a, b) => (a.day === b.day ? b.name.localeCompare(a.name) : b.day.localeCompare(a.day)));
  const keep = new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (typeof v === "string" && k !== "filtro" ? [[k, v]] : [])));
  const shown = rows.slice(0, 300);

  return (
    <div className="space-y-4">
      <PageHeader title="Pedidos" subtitle={`${rows.length} pedidos · ${f.from} → ${f.to}`}>
        <Filters stores={stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={f.view} />
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((x) => {
          const p = new URLSearchParams(keep);
          if (x.id !== "todos") p.set("filtro", x.id);
          return (
            <Link key={x.id} href={`/pedidos?${p}`} className={clsx("flex items-center rounded-lg px-3 py-1 text-sm max-lg:min-h-11", filtro === x.id ? "bg-zinc-700" : "bg-zinc-900 text-zinc-400")}>
              {x.label}
            </Link>
          );
        })}
      </div>
      <Card>
        <div className="divide-y divide-zinc-900 md:hidden">
          {shown.map((o) => (
            <MobileRow
              key={o.orderId}
              href={`/pedidos/detalle?id=${encodeURIComponent(o.orderId)}`}
              title={`${flag(o.country)} ${o.name}`}
              sub={`${o.day.slice(8, 10)}/${o.day.slice(5, 7)} · ${names[o.storeId]} · cobrado ${eur(o.netCollected)}`}
              badges={orderBadges(o)}
              value={f.view === "con" ? o.profitAfterVat : o.profitBeforeVat}
              valueSub={`margen ${pct(f.view === "con" ? o.marginAfterVat : o.marginBeforeVat)}`}
            />
          ))}
          {shown.length === 0 && <p className="py-6 text-center text-sm text-zinc-500">No hay pedidos</p>}
        </div>
        <div className="hidden overflow-x-auto md:block">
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
                <th className="px-2 text-right font-medium text-emerald-400">Benef. IVA desc.</th>
                <th className="px-2 text-right font-medium text-sky-400">Benef. sin IVA</th>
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
                  <td className={clsx("num px-2 text-right font-medium", o.profitAfterVat < 0 ? "text-rose-400" : "text-emerald-300")}>{eur(o.profitAfterVat)}</td>
                  <td className={clsx("num px-2 text-right", o.profitBeforeVat < 0 ? "text-rose-400" : "text-sky-300")}>{eur(o.profitBeforeVat)}</td>
                  <td className="num px-2 text-right">{pct(f.view === "con" ? o.marginAfterVat : o.marginBeforeVat)}</td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr><td colSpan={10} className="py-6 text-center text-zinc-500">No hay pedidos</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {rows.length > shown.length && <p className="mt-2 text-xs text-zinc-500">Mostrando 300 de {rows.length}. Acota el rango de fechas para ver el resto.</p>}
        <p className="mt-2 text-xs text-zinc-500 md:hidden">Beneficio {f.view === "con" ? "con IVA descontado" : "sin restar IVA"}. Toca un pedido para ver el desglose.</p>
        <p className="mt-2 text-xs text-zinc-500">El beneficio por pedido es antes de gastos fijos (esos se reparten por día en el resumen).</p>
      </Card>
    </div>
  );
}
