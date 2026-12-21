import Link from "next/link";
import clsx from "clsx";
import { LevelIcon } from "@/components/level-icon";
import { Moon } from "@/components/moon";
import { addDays, daysInMonth, diffDays, LEVELS, POINTS, type GoalPeriod } from "@/lib/calc";
import { eur, eurShort, num, pct } from "@/lib/format";
import { missionText, monthName, shortDate, TROPHY } from "@/lib/goal-text";
import { sp, type SearchParams } from "@/lib/range";
import { getGoals, type GoalsView } from "@/lib/server/goals";
import { GoalsForm, Rewards } from "./forms";

export const metadata = { title: "Objetivos" };

const ratio = (g: GoalPeriod | undefined) => (g?.goal ? g.profit / g.goal : 0);
const H2 = "text-lg font-semibold tracking-tight";

export default async function GoalsPage({ searchParams }: { searchParams: SearchParams }) {
  const g = await getGoals();
  if (!g)
    return (
      <div className="flex flex-col items-center px-6 py-24 text-center">
        <Moon value={0} size={140} />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Tu primer pedido enciende la luna</h1>
        <p className="mt-2 max-w-md text-zinc-400">Con tres días de ventas te propondré metas de día, semana y mes a tu medida.</p>
        <Link href="/ajustes" className="btn mt-6">Revisar la conexión con Shopify</Link>
      </div>
    );

  const day = g.days.at(-1)!;
  const level = LEVELS[g.level.index];
  const next = LEVELS[g.level.index + 1];
  return (
    <div className="mx-auto max-w-6xl space-y-12 pb-6">
      <h1 className="sr-only">Objetivos</h1>
      <section className="grid items-center gap-8 pt-2 md:grid-cols-[auto_1fr] md:gap-14 lg:pt-6">
        <Moon value={ratio(day)} size={248} label={day.goal ? `Meta de hoy al ${pct(Math.max(0, ratio(day)))}` : "Sin meta todavía"} className="mx-auto w-44 md:w-auto" />
        <div>
          <Today day={day} perOrder={g.perOrder} />
          <Streak streak={g.streak} />
          <div className="mt-7 grid gap-5 sm:grid-cols-2">
            <PeriodLine title="Esta semana" g={g.weeks.at(-1)!} today={g.today} />
            <PeriodLine title={`En ${monthName(g.today)}`} g={g.months.at(-1)!} today={g.today} />
          </div>
        </div>
      </section>

      {g.pending > 0 && (
        <Link href="/costes?filtro=sin-coste" className="block rounded-2xl border border-zinc-700 p-4 text-sm transition hover:border-white">
          <span className="font-semibold text-white">{g.pending === 1 ? "1 pedido no puntúa todavía" : `${num(g.pending)} pedidos no puntúan todavía`}</span>{" "}
          <span className="text-zinc-400">porque les falta el coste de un producto. Rellénalo en Costes y suman al momento.</span>
        </Link>
      )}

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 className={H2}>Nivel {g.level.index + 1}: {level.name}</h2>
          <p className="num text-sm text-zinc-400">
            {num(g.points)} puntos{next && `, te faltan ${num(next.points - g.points)} para ${next.name}`}
          </p>
        </div>
        <Bar value={next ? (g.points - level.points) / (next.points - level.points) : 1} className="mt-4" />
        <ol className="mt-5 grid grid-cols-5 gap-y-4 sm:grid-cols-10">
          {LEVELS.map((l, i) => (
            <li key={l.name} className={clsx("flex flex-col items-center gap-2 text-center text-[11px] leading-tight", i > g.level.index ? "text-zinc-600" : i === g.level.index ? "font-semibold text-white" : "text-zinc-400")}>
              <LevelIcon index={i} size={34} className={clsx(i > g.level.index && "opacity-25", i === g.level.index && "rounded-full outline-2 outline-offset-[5px] outline-white")} />
              {l.name}
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
        <Calendar g={g} month={sp((await searchParams).mes)} />
        <section>
          <h2 className={H2}>Misiones de esta semana</h2>
          {g.missions.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-400">Llegan el lunes, cuando haya al menos tres días de ventas para prepararlas.</p>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-900">
              {g.missions.map((m) => {
                const t = missionText(m, g.storeNames);
                return (
                  <li key={m.id} className="flex items-center gap-4 py-4">
                    <Moon value={m.current / m.target} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className={clsx("text-sm font-medium", m.done && "text-zinc-400")}>{t.title}</div>
                      <div className="num text-xs text-zinc-500">{m.done ? "Completada" : t.progress}</div>
                    </div>
                    <span className={clsx("num shrink-0 text-xs", m.done ? "font-semibold text-white" : "text-zinc-500")}>+{POINTS.mission}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-2 text-xs leading-relaxed text-zinc-500">
            Cada euro de beneficio es un punto. Además: día cumplido {POINTS.day}, semana {POINTS.week}, mes {POINTS.month}, logro {POINTS.trophy}.
          </p>
        </section>
      </div>

      <Rewards pot={g.pot} earned={g.potEarned} pct={g.potPct} rewards={g.state.rewards} />

      <section>
        <h2 className={H2}>Logros</h2>
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
          {g.trophies.map((t) => {
            const txt = TROPHY[t.kind];
            const won = t.tiers.filter((x) => x.date);
            const last = won.at(-1);
            const goal = t.tiers.find((x) => !x.date);
            return (
              <div key={t.kind}>
                <Moon value={goal ? t.current / goal.target : 1} size={56} />
                <div className="mt-3 text-sm font-medium">{txt.name}</div>
                <div className={clsx("num text-2xl font-semibold tracking-tight", !last && "text-zinc-600")}>{txt.value(t.current)}</div>
                <div className="mt-1 text-xs leading-snug text-zinc-500">
                  {last && <div>{won.length} de {t.tiers.length} conseguidos, el último el {shortDate(last.date!)}</div>}
                  {goal ? <div>Siguiente: {txt.what(goal.target)}</div> : <div>Lo tienes completo</div>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <GoalsForm
        key={JSON.stringify(g.state.configs)}
        current={{ day: day.auto ? null : day.goal, week: g.weeks.at(-1)!.auto ? null : g.weeks.at(-1)!.goal, month: g.months.at(-1)!.auto ? null : g.months.at(-1)!.goal, pot: g.potPct }}
        proposed={{ day: day.auto ? day.goal : null, week: g.weeks.at(-1)!.auto ? g.weeks.at(-1)!.goal : null, month: g.months.at(-1)!.auto ? g.months.at(-1)!.goal : null }}
      />
    </div>
  );
}

function Today({ day, perOrder }: { day: GoalPeriod; perOrder: number | null }) {
  const big = "text-balance text-3xl font-semibold leading-[1.1] tracking-tight sm:text-5xl";
  if (day.goal == null)
    return (
      <>
        <p className={big}>Conociendo tu ritmo</p>
        <p className="mt-3 text-zinc-400">Necesito tres días completos de ventas para proponerte metas que tengan sentido. También puedes ponerlas tú, abajo del todo.</p>
      </>
    );
  if (day.done)
    return (
      <>
        <p className={big}>Meta de hoy cumplida</p>
        <p className="num mt-3 text-zinc-400">Llevas {eur(day.profit)} de beneficio y la meta eran {eurShort(day.goal)}.</p>
      </>
    );
  const left = day.goal - day.profit;
  const n = perOrder && perOrder > 0 ? Math.ceil(left / perOrder) : null;
  return (
    <>
      <p className={big}>Te faltan <span className="num">{eur(left)}</span> para la meta de hoy</p>
      <p className="num mt-3 text-zinc-400">
        Llevas {eur(day.profit)} de {eurShort(day.goal)}.{n && ` Son ${n === 1 ? "un pedido más" : `unos ${num(n)} pedidos más`} a tu ritmo medio.`}
      </p>
    </>
  );
}

function Streak({ streak }: { streak: GoalsView["streak"] }) {
  const { current, best, todayDone } = streak;
  return (
    <p className="mt-4 text-sm text-zinc-300">
      {current === 0
        ? "Cumple hoy y empieza una racha."
        : `Racha de ${current} ${current === 1 ? "día" : "días"}. ${todayDone ? "Hoy ya cuenta." : "Cumple hoy para no perderla."}`}
      {best > current && <span className="text-zinc-500"> Tu mejor racha es de {best}.</span>}
    </p>
  );
}

function PeriodLine({ title, g, today }: { title: string; g: GoalPeriod; today: string }) {
  const left = diffDays(today, g.to);
  return (
    <div className="flex items-center gap-4">
      <Moon value={ratio(g)} size={64} />
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        <div className="num text-lg font-semibold leading-snug">
          {eur(g.profit)} {g.goal != null && <span className="text-sm font-normal text-zinc-500">de {eurShort(g.goal)}</span>}
        </div>
        <div className="text-xs text-zinc-500">{g.done ? "Cumplida" : left === 0 ? "Termina hoy" : left === 1 ? "Queda 1 día" : `Quedan ${left} días`}</div>
      </div>
    </div>
  );
}

function Bar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={clsx("h-1.5 overflow-hidden rounded-full bg-zinc-900", className)}>
      <div className="h-full rounded-full bg-white transition-[width] duration-700" style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
    </div>
  );
}

function Calendar({ g, month }: { g: GoalsView; month?: string }) {
  const thisMonth = g.today.slice(0, 7);
  const m = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month >= g.from.slice(0, 7) && month < thisMonth ? month : thisMonth;
  const first = `${m}-01`;
  const total = daysInMonth(first);
  const offset = (new Date(first + "T00:00:00Z").getUTCDay() + 6) % 7;
  const by = new Map(g.days.map((d) => [d.from, d]));
  const prev = addDays(first, -1).slice(0, 7);
  const next = addDays(first, total).slice(0, 7);
  const met = g.days.filter((d) => d.from.startsWith(m) && d.done).length;
  const link = "max-lg:inline-flex max-lg:min-h-11 max-lg:items-center text-sm text-zinc-400 underline decoration-zinc-700 underline-offset-4 hover:text-white";
  return (
    <section>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className={H2}>Lunas de {monthName(first)}</h2>
        <span className="text-sm text-zinc-400">{met === 1 ? "1 día cumplido" : `${met} días cumplidos`}</span>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-y-3 text-center text-xs text-zinc-500">
        {["L", "M", "X", "J", "V", "S", "D"].map((d) => <div key={d}>{d}</div>)}
        {Array.from({ length: total }, (_, i) => {
          const day = `${m}-${String(i + 1).padStart(2, "0")}`;
          const d = by.get(day);
          const isToday = day === g.today;
          return (
            <div
              key={day}
              style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              className="flex flex-col items-center gap-1"
              title={d ? `${shortDate(day)}: ${eur(d.profit)}${d.goal ? ` de ${eurShort(d.goal)}` : ""}` : undefined}
            >
              {d ? <Moon value={ratio(d)} size={30} label={`${shortDate(day)}: ${eur(d.profit)}${d.goal ? ` de ${eurShort(d.goal)}` : ""}`} /> : <span className="flex h-[30px] items-center"><span className="h-1 w-1 rounded-full bg-zinc-800" /></span>}
              <span className={clsx("num", isToday ? "rounded-full bg-white px-1.5 font-semibold text-black" : d ? "text-zinc-400" : "text-zinc-700")}>{i + 1}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex justify-between max-lg:mt-2">
        {prev >= g.from.slice(0, 7) ? <Link scroll={false} href={`/objetivos?mes=${prev}`} className={link}>{monthName(prev + "-01")}</Link> : <span />}
        {next <= thisMonth && <Link scroll={false} href={next === thisMonth ? "/objetivos" : `/objetivos?mes=${next}`} className={link}>{monthName(next + "-01")}</Link>}
      </div>
    </section>
  );
}
