import Link from "next/link";
import clsx from "clsx";
import { Filters } from "@/components/filters";
import { DailyChart } from "@/components/charts";
import { Moon } from "@/components/moon";
import { TodayHero } from "@/components/today-hero";
import { Card, Delta, PageHeader } from "@/components/ui";
import { diffDays, groupDaily, type GroupRow, type PeriodUnit, type WaterfallStep } from "@/lib/calc";
import { countryName, dayEs, eur, eurShort, flag, num, pct } from "@/lib/format";
import { filterParams, minuteMadrid, readFilters, todayMadrid, type SearchParams } from "@/lib/range";
import { getDashboard, getOrderTimes, getStores } from "@/lib/server/data";
import { getGoals, type GoalsView } from "@/lib/server/goals";
import { credsFor } from "@/lib/shopify/client";

const CHART_TITLE: Record<PeriodUnit, string> = { day: "por día", week: "por semana", month: "por mes" };

export default async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const stores = await getStores();
  const f = await readFilters(searchParams, stores.map((s) => s.id));
  const today = todayMadrid();
  const [{ current, previous, clippedBy, from, to }, goals, day] = await Promise.all([
    getDashboard(f.from, f.to, f.selected),
    getGoals(),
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
  const p = previous?.totals;
  const view = f.view;
  const anyConnected = stores.some((s) => credsFor(s.envKey) != null);
  const keep = filterParams(await searchParams);

  const store = stores.find((s) => s.id === f.store) ?? null;
  const header = (
    <>
      <TodayHero
        today={day.current.totals}
        yesterday={day.previous?.totals ?? null}
        orders={todayOrders}
        now={minuteMadrid()}
        store={store}
        goal={goals && <TodayGoal goals={goals} filtered={store != null} />}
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
  const other = con ? t.profitBeforeVat : t.profitAfterVat;
  const days = diffDays(from, to) + 1;
  const unit: PeriodUnit = days <= 45 ? "day" : days <= 200 ? "week" : "month";

  return (
    <div className="space-y-4">
      {header}

      <section className="pb-2 pt-2">
        <div className="text-sm text-zinc-400">Beneficio neto, {con ? "IVA descontado" : "sin restar IVA"}</div>
        <div className={clsx("num mt-1 text-[clamp(2.5rem,11vw,4rem)] font-semibold leading-none tracking-[-0.045em]", profit < 0 && "text-red-400")}>{eur(profit)}</div>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm text-zinc-400">
          {p && <span className="flex items-baseline gap-1.5"><Delta cur={profit} prev={con ? p.profitAfterVat : p.profitBeforeVat} danger={profit < 0} /> que el periodo anterior</span>}
          <span>
            {con ? "Sin restar IVA" : "Con IVA descontado"}{" "}
            <span className={clsx("num text-lg font-semibold", other < 0 ? "text-red-400" : "text-zinc-200")}>{eur(other)}</span>
          </span>
        </div>
        {t.incompleteOrders > 0 && (
          <Link href="/costes?filtro=sin-coste" className="mt-3 inline-block text-xs text-zinc-400 underline decoration-zinc-600 underline-offset-4 hover:text-white">
            El real es menor: falta el coste de un producto en {t.incompleteOrders} pedido{t.incompleteOrders === 1 ? "" : "s"}
          </Link>
        )}
      </section>

      <div className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-zinc-900 py-5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-0 lg:divide-x lg:divide-zinc-900 lg:[&>*:not(:first-child)]:pl-6">
        <Stat label="Ventas" value={eur(t.netCollected)} delta={p && <Delta cur={t.netCollected} prev={p.netCollected} />} />
        <Stat label="Pedidos" value={num(t.orders)} delta={p && <Delta cur={t.orders} prev={p.orders} />} hint={`${num(t.units)} unidades`} href={`/pedidos?${keep}`} />
        <Stat label="Ticket medio" value={eur(t.aov)} delta={p && t.aov != null && p.aov != null && <Delta cur={t.aov} prev={p.aov} />} />
        <Stat label="Margen" value={pct(con ? t.marginAfterVat : t.marginBeforeVat)} hint={con ? "sobre ventas sin IVA" : "sobre ventas"} />
        <Stat label="IVA acumulado" value={eur(t.vat)} hint="apartado para Hacienda" />
      </div>

      {days > 1 && (
        <Card
          title={`Ingresos, costes y beneficio ${CHART_TITLE[unit]}`}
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

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Card title="Dónde se va cada euro">
          <Waterfall steps={con ? current.waterfall.afterVat : current.waterfall.beforeVat} />
        </Card>
        <div className="space-y-3">
          <Card title="Por tienda" action={<span className="text-xs text-zinc-500">gastos fijos incluidos</span>}>
            <GroupTable rows={current.byStore} view={view} head="Tienda" name={(r) => r.label} />
          </Card>
          <Card title="Por país" action={<span className="text-xs text-zinc-500">antes de gastos fijos</span>}>
            <GroupTable rows={current.byCountry} view={view} head="País" name={(r) => `${flag(r.key)} ${countryName(r.key)}`} />
          </Card>
        </div>
      </div>

      <Link href={`/informe?${keep}`} className="card block p-3 text-sm text-zinc-300 transition hover:border-zinc-700 hover:text-white sm:p-4">
        Ver la cuenta de resultados completa y descargarla
      </Link>
    </div>
  );
}

/** La luna de hoy: siempre con todas las tiendas, sin filtros. */
function TodayGoal({ goals, filtered }: { goals: GoalsView; filtered: boolean }) {
  const d = goals.days.at(-1)!;
  if (d.goal == null) return null;
  const { current } = goals.streak;
  return (
    <Link href="/objetivos" className="group flex items-center gap-4 rounded-3xl">
      <Moon value={d.profit / d.goal} size={64} />
      <div>
        <div className="font-semibold underline decoration-transparent underline-offset-4 transition group-hover:decoration-white">
          {d.done ? "Meta de hoy cumplida" : <>Hoy te faltan <span className="num">{eur(d.goal - d.profit)}</span></>}
        </div>
        <div className="num mt-1 text-sm text-zinc-400">{eur(d.profit)} de {eurShort(d.goal)}{filtered && " con todas las tiendas"}{current > 0 && `, racha de ${current} ${current === 1 ? "día" : "días"}`}</div>
      </div>
    </Link>
  );
}

function Stat({ label, value, delta, hint, href }: { label: string; value: string; delta?: React.ReactNode; hint?: string; href?: string }) {
  const body = (
    <>
      <div className={clsx("text-xs text-zinc-400", href && "underline decoration-zinc-700 underline-offset-4 group-hover:text-white")}>{label}</div>
      <div className="num mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{value}</div>
      <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-zinc-500">{delta}{hint}</div>
    </>
  );
  return href ? <Link href={href} className="group block">{body}</Link> : <div>{body}</div>;
}

/** Cascada en horizontal: cada barra empieza donde acaba la anterior. Los % son sobre las ventas brutas. */
function Waterfall({ steps }: { steps: WaterfallStep[] }) {
  const gross = steps[0].value;
  const rows = steps.reduce<{ step: WaterfallStep; a: number; b: number; run: number }[]>((out, step) => {
    const before = out.at(-1)?.run ?? 0;
    const run = step.kind === "minus" ? before + step.value : step.value;
    out.push({ step, run, a: step.kind === "minus" ? Math.min(before, run) : Math.min(0, run), b: step.kind === "minus" ? Math.max(before, run) : Math.max(0, run) });
    return out;
  }, []);
  const min = Math.min(0, ...rows.map((r) => r.a));
  const span = Math.max(...rows.map((r) => r.b)) - min || 1;
  return (
    <ul className="space-y-1">
      {rows.map(({ step, a, b }) => {
        const total = step.kind !== "minus";
        return (
          <li key={step.key} className={clsx("grid grid-cols-[1fr_auto_3.25rem] items-center gap-x-3 py-1.5 text-sm sm:grid-cols-[8.5rem_1fr_auto_3.25rem]", step.kind === "end" && "border-t border-zinc-800 pt-3 font-semibold")}>
            <span className={total ? "text-white" : "text-zinc-400"}>{step.label}</span>
            <span className="relative order-last col-span-3 h-2.5 sm:order-none sm:col-span-1" aria-hidden>
              <span
                className={clsx("absolute inset-y-0 rounded-[3px]", step.kind === "end" ? (step.value < 0 ? "bg-red-400" : "bg-white") : total ? "bg-zinc-400" : "bg-zinc-600")}
                style={{ left: `${((a - min) / span) * 100}%`, width: `max(${b - a > 0.005 ? "2px" : "0px"}, ${((b - a) / span) * 100}%)` }}
              />
            </span>
            <span className={clsx("num text-right", step.kind === "end" && step.value < 0 ? "text-red-400" : total ? "text-white" : "text-zinc-300")}>{eur(step.value)}</span>
            <span className="num text-right text-xs text-zinc-500">{gross > 0 ? pct(Math.abs(step.value) / gross * (step.kind === "end" && step.value < 0 ? -1 : 1)) : ""}</span>
          </li>
        );
      })}
    </ul>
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
