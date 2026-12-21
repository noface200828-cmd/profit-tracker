import { addDays, diffDays, eachDay } from "./dates";
import { splitRange, type PeriodUnit } from "./periods";

/**
 * Objetivos: convierte los pedidos reales en metas, rachas, puntos, misiones y logros.
 * Módulo puro. Todo se deduce de los datos: no se guarda ninguna puntuación, así que un reembolso
 * o un coste nuevo corrigen el marcador solos.
 *
 * Los pedidos a los que les falta un coste NO cuentan hasta tenerlo: su beneficio está inflado.
 */

export interface GoalOrder {
  day: string;
  /** Hora local, 0-23. */
  hour: number;
  storeId: string;
  country: string | null;
  collected: number;
  /** Beneficio con IVA descontado, antes de gastos fijos. */
  profit: number;
  incomplete: boolean;
}

/** Metas puestas a mano desde `from`. null = la calcula la app. Las ya pasadas no cambian. */
export interface GoalConfig {
  from: string;
  day: number | null;
  week: number | null;
  month: number | null;
  /** Parte del beneficio que va al bote al cumplir (0,05 = 5 %). */
  pot: number;
}

export const DEFAULT_POT = 0.05;
export const POINTS = { day: 25, week: 150, month: 600, mission: 75, trophy: 50 } as const;

export const LEVELS = [
  { name: "Luna nueva", points: 0 },
  { name: "Creciente", points: 500 },
  { name: "Cuarto creciente", points: 1500 },
  { name: "Gibosa", points: 3500 },
  { name: "Luna llena", points: 7000 },
  { name: "Superluna", points: 14000 },
  { name: "Eclipse", points: 28000 },
  { name: "Constelación", points: 55000 },
  { name: "Supernova", points: 110000 },
  { name: "Galaxia", points: 250000 },
] as const;

export interface GoalPeriod {
  id: string;
  from: string;
  /** Último día del periodo completo (puede ser futuro). */
  to: string;
  profit: number;
  /** null: aún no hay días suficientes para proponer una meta. */
  goal: number | null;
  auto: boolean;
  done: boolean;
}

export interface Mission {
  id: string;
  kind: "best" | "store" | "countries" | "big";
  /** Dato que acompaña al texto (id de tienda o importe). */
  ref: string | number | null;
  current: number;
  target: number;
  done: boolean;
}

export type TrophyKind = "orders" | "total" | "bestDay" | "streak" | "countries" | "bigOrder" | "allStores" | "night";
export interface Trophy {
  kind: TrophyKind;
  tiers: { target: number; date: string | null }[];
  current: number;
}

export interface GoalsResult {
  from: string;
  today: string;
  days: GoalPeriod[];
  weeks: GoalPeriod[];
  months: GoalPeriod[];
  streak: { current: number; best: number; todayDone: boolean };
  points: number;
  level: { index: number; from: number; to: number | null };
  missions: Mission[];
  trophies: Trophy[];
  potEarned: number;
  /** Beneficio medio por pedido, para traducir euros a pedidos. */
  perOrder: number | null;
  potPct: number;
  /** Pedidos que no puntúan todavía porque les falta un coste. */
  pending: number;
  /** Todo lo conseguido, con un id estable, para saber qué queda por celebrar. */
  unlocked: string[];
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Redondea hacia arriba a una cifra fácil de recordar. */
export function niceGoal(n: number): number {
  const step = n < 100 ? 5 : n < 1000 ? 10 : n < 10000 ? 50 : 500;
  return Math.max(5, Math.ceil(n / step - 1e-9) * step);
}

const MIN_DAYS = 3; // con menos historia, una meta sería inventada
const LOOKBACK = 28;
/** Ritmo al que se piden las metas: la del día mantiene el ritmo, la semana y el mes lo suben. */
const PUSH: Record<PeriodUnit, number> = { day: 0.8, week: 1.1, month: 1.15 };

const monday = (day: string) => addDays(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));

/** Final natural del periodo que empieza en `from`. */
function periodEnd(from: string, unit: PeriodUnit): string {
  return splitRange(from, addDays(from, 40), unit)[0].to;
}

export function computeGoals(p: {
  orders: GoalOrder[];
  fixedByDay: Map<string, number>;
  from: string;
  today: string;
  configs: GoalConfig[];
  storeIds: string[];
}): GoalsResult {
  const { from, today } = p;
  const orders = p.orders.filter((o) => !o.incomplete && o.day >= from && o.day <= today);
  const pending = p.orders.filter((o) => o.incomplete && o.day >= from && o.day <= today).length;
  const configs = [...p.configs].sort((a, b) => a.from.localeCompare(b.from));
  const configAt = (day: string) => configs.findLast((c) => c.from <= day);

  const profitOf = new Map(eachDay(from, today).map((d) => [d, -(p.fixedByDay.get(d) ?? 0)]));
  for (const o of orders) profitOf.set(o.day, profitOf.get(o.day)! + o.profit);
  const profitIn = (a: string, b: string) => sum(eachDay(a > from ? a : from, b < today ? b : today).map((d) => profitOf.get(d) ?? 0));

  /** Días de referencia para lo que empieza en `start`: solo lo anterior, para que la meta no se mueva. */
  const reference = (start: string): { from: string; to: string } | null => {
    const a = addDays(start, -LOOKBACK) > from ? addDays(start, -LOOKBACK) : from;
    const b = addDays(start, -1);
    if (diffDays(a, b) + 1 >= MIN_DAYS) return { from: a, to: b };
    // Al principio no hay «antes»: se usan los primeros días completos.
    const yesterday = addDays(today, -1);
    const firstEnd = addDays(from, 4) < yesterday ? addDays(from, 4) : yesterday;
    return diffDays(from, firstEnd) + 1 >= MIN_DAYS ? { from, to: firstEnd } : null;
  };

  const build = (unit: PeriodUnit): GoalPeriod[] =>
    splitRange(from, today, unit).map((r) => {
      const to = periodEnd(r.from, unit);
      const cfg = configAt(to < today ? to : today);
      const custom = cfg?.[unit] ?? null;
      let goal = custom;
      if (goal == null) {
        // La meta diaria se fija cada lunes y vale toda la semana.
        const start = unit === "day" ? monday(r.from) : r.from;
        const ref = reference(start);
        if (ref) {
          const perDay = profitIn(ref.from, ref.to) / (diffDays(ref.from, ref.to) + 1);
          goal = niceGoal(Math.max(0, perDay) * PUSH[unit] * (diffDays(r.from, to) + 1));
        }
      }
      const profit = profitIn(r.from, r.to);
      return { id: `${unit}:${r.from}`, from: r.from, to, profit, goal, auto: custom == null, done: goal != null && profit >= goal };
    });
  const days = build("day");
  const weeks = build("week");
  const months = build("month");

  // ---- Racha ----
  let run = 0;
  let best = 0;
  const streakDates: string[] = []; // streakDates[n-1] = primer día en que la racha llegó a n
  for (const d of days) {
    if (d.done) {
      run++;
      if (run > best) {
        best = run;
        streakDates.push(d.from);
      }
    } else if (d.from !== today) run = 0; // el día de hoy aún se puede cumplir
  }
  const todayDone = days.at(-1)?.done ?? false;

  // ---- Misiones ----
  const missionsOf = (start: string): Mission[] => {
    const before = orders.filter((o) => o.day < start && o.day >= addDays(start, -LOOKBACK));
    const first = addDays(start, -LOOKBACK) > from ? addDays(start, -LOOKBACK) : from;
    const n = start > first ? diffDays(first, start) : 0;
    if (n < MIN_DAYS || before.length === 0) return [];
    const now = orders.filter((o) => o.day >= start && o.day <= addDays(start, 6));
    const week = (count: number, push: number, min: number) => Math.max(min, Math.ceil(((count / n) * 7) * push - 1e-9));
    const make = (kind: Mission["kind"], ref: Mission["ref"], current: number, target: number): Mission => ({
      id: `mission:${start}:${kind}`, kind, ref, current, target, done: current >= target,
    });

    const allDays = eachDay(from, addDays(start, -1)).map((d) => profitOf.get(d) ?? 0);
    const nowDays = eachDay(start, addDays(start, 6)).map((d) => profitOf.get(d) ?? 0);
    const perStore = p.storeIds
      .map((id) => ({ id, n: before.filter((o) => o.storeId === id).length }))
      .filter((s) => s.n > 0)
      .sort((a, b) => a.n - b.n);
    const store = perStore[0];
    const avg = sum(before.map((o) => o.collected)) / before.length;
    const big = Math.ceil((avg * 1.4) / 5) * 5;
    const countries = new Set(before.filter((o) => o.day >= addDays(start, -7)).map((o) => o.country)).size;
    const all = [
      make("best", null, Math.max(0, ...nowDays), Math.max(5, Math.floor(Math.max(...allDays)) + 1)),
      make("store", store.id, now.filter((o) => o.storeId === store.id).length, week(store.n, 1.2, 3)),
      make("big", big, now.filter((o) => o.collected >= big).length, week(before.filter((o) => o.collected >= big).length, 1.2, 2)),
      make("countries", null, new Set(now.map((o) => o.country)).size, Math.max(2, countries + 1)),
    ];
    // Tres por semana; la que descansa va rotando.
    const rest = Math.abs(Math.round(diffDays("2026-01-05", start) / 7)) % all.length;
    return all.filter((_, i) => i !== rest);
  };
  const mondays = [...new Set(days.map((d) => monday(d.from)))];
  const missionWeeks = mondays.map((m) => missionsOf(m));
  const missionsDone = missionWeeks.flat().filter((m) => m.done);

  // ---- Logros ----
  const chrono = [...orders].sort((a, b) => a.day.localeCompare(b.day));
  const firstDay = (test: (d: GoalPeriod) => boolean) => days.find(test)?.from ?? null;
  const tiers = (targets: number[], date: (t: number) => string | null) => targets.map((target) => ({ target, date: date(target) }));

  let acc = 0;
  let peak = 0;
  const cumulative = days.map((d) => ({ day: d.from, total: (acc += d.profit) }));
  for (const c of cumulative) peak = Math.max(peak, c.total);
  const seen = new Set<string>();
  const countryDates: string[] = [];
  for (const o of chrono) {
    if (!o.country || seen.has(o.country)) continue;
    seen.add(o.country);
    countryDates.push(o.day);
  }
  const storesByDay = new Map<string, Set<string>>();
  for (const o of chrono) storesByDay.set(o.day, (storesByDay.get(o.day) ?? new Set()).add(o.storeId));
  const night = chrono.filter((o) => o.hour < 6);

  const trophies: Trophy[] = [
    { kind: "orders", current: chrono.length, tiers: tiers([1, 50, 100, 250, 500, 1000, 5000], (t) => chrono[t - 1]?.day ?? null) },
    { kind: "total", current: Math.max(0, peak), tiers: tiers([500, 1000, 2500, 5000, 10000, 25000, 50000], (t) => cumulative.find((c) => c.total >= t)?.day ?? null) },
    { kind: "bestDay", current: Math.max(0, ...days.map((d) => d.profit)), tiers: tiers([50, 100, 250, 500, 1000, 2500], (t) => firstDay((d) => d.profit >= t)) },
    { kind: "streak", current: best, tiers: tiers([3, 7, 14, 30, 60, 100], (t) => streakDates[t - 1] ?? null) },
    { kind: "countries", current: countryDates.length, tiers: tiers([2, 3, 5, 10, 15], (t) => countryDates[t - 1] ?? null) },
    { kind: "bigOrder", current: Math.max(0, ...chrono.map((o) => o.collected)), tiers: tiers([50, 100, 200, 500], (t) => chrono.find((o) => o.collected >= t)?.day ?? null) },
    { kind: "night", current: night.length, tiers: tiers([1, 10, 50, 200], (t) => night[t - 1]?.day ?? null) },
  ];
  if (p.storeIds.length > 1) {
    const full = [...storesByDay].filter(([, s]) => p.storeIds.every((id) => s.has(id))).map(([d]) => d);
    trophies.push({ kind: "allStores", current: full.length, tiers: tiers([1, 7, 30, 100], (t) => full[t - 1] ?? null) });
  }
  const trophyIds = trophies.flatMap((t) => t.tiers.filter((x) => x.date).map((x) => `trophy:${t.kind}:${x.target}`));

  // ---- Puntos, nivel y bote ----
  const done = { day: days.filter((d) => d.done), week: weeks.filter((d) => d.done), month: months.filter((d) => d.done) };
  const points =
    sum(days.map((d) => Math.max(0, Math.round(d.profit)))) +
    done.day.length * POINTS.day + done.week.length * POINTS.week + done.month.length * POINTS.month +
    missionsDone.length * POINTS.mission + trophyIds.length * POINTS.trophy;
  const index = LEVELS.findLastIndex((l) => points >= l.points);
  const potAt = (day: string) => configAt(day)?.pot ?? DEFAULT_POT;
  const share = (g: GoalPeriod) => Math.max(0, g.profit) * potAt(g.to < today ? g.to : today);
  const potEarned = sum(done.day.map(share)) + sum(done.week.map(share));

  return {
    from, today, days, weeks, months,
    streak: { current: run, best, todayDone },
    points,
    level: { index, from: LEVELS[index].points, to: LEVELS[index + 1]?.points ?? null },
    missions: missionWeeks.at(-1) ?? [],
    perOrder: orders.length ? sum(orders.map((o) => o.profit)) / orders.length : null,
    trophies, potEarned, potPct: potAt(today), pending,
    unlocked: [
      ...LEVELS.slice(1, index + 1).map((_, i) => `level:${i + 1}`),
      ...[...done.month, ...done.week, ...done.day].map((d) => d.id),
      ...missionsDone.map((m) => m.id),
      ...trophyIds,
    ],
  };
}
