import Link from "next/link";
import clsx from "clsx";
import { Download } from "lucide-react";
import { Filters } from "@/components/filters";
import { PageHeader } from "@/components/ui";
import type { Period, PeriodUnit } from "@/lib/calc";
import { dayEs, eur, num, pct } from "@/lib/format";
import { filterParams, type SearchParams } from "@/lib/range";
import { getReport, ROWS, UNITS, type ReportRow } from "@/lib/server/report";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const short = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const heading = (p: Period, unit: PeriodUnit) =>
  unit === "month" ? `${MONTHS[Number(p.from.slice(5, 7)) - 1]} ${p.from.slice(0, 4)}` : p.from === p.to ? short(p.from) : `${short(p.from)} – ${short(p.to)}`;

const show = (r: ReportRow, v: number | null) => (r.kind === "count" ? num(v) : r.kind === "pct" ? pct(v) : eur(v));

export default async function ReportPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const r = await getReport(searchParams);
  const f = r.filters;
  const id = UNITS.find((u) => u.unit === r.unit)!.id;
  return (
    <div className="space-y-4">
      <PageHeader title="Informe" subtitle={`Cuenta de resultados del ${dayEs(r.from)} al ${dayEs(r.to)}. Los gastos fijos van repartidos por día.`}>
        <Filters stores={r.stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={f.view} showView={false} />
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav className="seg w-fit max-sm:w-full max-sm:*:flex-1" aria-label="Agrupar por">
          {UNITS.map((u) => (
            <Link key={u.id} href={`/informe?${filterParams(q, { por: u.id })}`} className={u.id === id ? "seg-btn-on" : "seg-btn"} aria-current={u.id === id ? "page" : undefined} scroll={false}>
              {u.label}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
          <a className="btn" href={`/api/informe/csv?${filterParams(q, { por: id })}`}><Download className="h-4 w-4" /> Informe</a>
          <a className="btn" href={`/api/informe/csv?${filterParams(q, { tipo: "pedidos" })}`}><Download className="h-4 w-4" /> Pedidos</a>
        </div>
      </div>

      <div className="sheet">
        <table className="w-full text-sm">
          <thead className="text-xs text-zinc-500">
            <tr className="border-b border-zinc-800">
              <th className="sheet-key px-3 py-3 text-left font-medium sm:px-4"><span className="sr-only">Concepto</span></th>
              {r.periods.length > 1 && <th className="px-3 py-3 text-right font-semibold text-white">Total</th>}
              {r.periods.map((p) => (
                <th key={p.from} className="whitespace-nowrap px-3 py-3 text-right font-medium">{heading(p, r.unit)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => {
              const strong = row.kind === "head" || row.kind === "end";
              const cell = (key: string, v: number | null, total: boolean) => (
                <td
                  key={key}
                  className={clsx(
                    "num whitespace-nowrap px-3 py-2 text-right max-sm:h-11",
                    strong && v != null && v < 0 ? "text-red-400" : strong || total ? "text-white" : "text-zinc-400",
                    strong && "font-semibold",
                  )}
                >
                  {show(row, v)}
                </td>
              );
              return (
                <tr key={row.label} className={clsx("border-b border-zinc-900 last:border-0", row.kind === "end" && "border-t border-t-zinc-700")}>
                  <th scope="row" className={clsx("sheet-key px-3 py-2 text-left max-sm:w-34 max-sm:min-w-34 max-sm:leading-snug sm:whitespace-nowrap sm:px-4", strong ? "font-semibold text-white" : "font-normal text-zinc-400")}>
                    {row.label}
                  </th>
                  {r.periods.length > 1 && cell("total", row.value(r.total), true)}
                  {r.periods.map((p) => cell(p.from, row.value(p.totals), false))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {r.total.incompleteOrders > 0 && (
        <p className="text-xs text-zinc-400">
          Falta el coste de un producto en {r.total.incompleteOrders} pedido{r.total.incompleteOrders === 1 ? "" : "s"}, así que el beneficio real es menor.{" "}
          <Link href="/costes?filtro=sin-coste" className="underline underline-offset-2 hover:text-white">Rellenar costes</Link>
        </p>
      )}
    </div>
  );
}
