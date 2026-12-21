import { describe, expect, it } from "vitest";
import { computeGoals, niceGoal, type GoalConfig, type GoalOrder } from "../goals";
import { addDays } from "../dates";

const FROM = "2026-12-16"; // miércoles
const o = (day: string, profit: number, x: Partial<GoalOrder> = {}): GoalOrder => ({
  day, profit, hour: 12, storeId: "a", country: "DE", collected: 30, incomplete: false, ...x,
});
const run = (orders: GoalOrder[], today: string, configs: GoalConfig[] = [], fixed = 0) =>
  computeGoals({
    orders, today, configs, from: FROM, storeIds: ["a", "b"],
    fixedByDay: new Map(Array.from({ length: 60 }, (_, i) => [addDays(FROM, i), fixed])),
  });
const daily = (n: number, profit: number) => Array.from({ length: n }, (_, i) => o(addDays(FROM, i), profit));

describe("metas", () => {
  it("redondea hacia arriba a cifras fáciles", () => {
    expect([niceGoal(0), niceGoal(81), niceGoal(85), niceGoal(812), niceGoal(1201)]).toEqual([5, 85, 85, 820, 1250]);
  });

  it("no propone nada sin al menos 3 días completos", () => {
    const r = run(daily(3, 100), "2026-12-18");
    expect(r.days.at(-1)!.goal).toBeNull();
    expect(r.unlocked.filter((u) => u.startsWith("day:"))).toEqual([]);
  });

  it("salen del ritmo anterior y no cambian con lo que pase durante el periodo", () => {
    const quiet = run(daily(5, 100), "2026-12-21");
    const huge = run([...daily(5, 100), o("2026-12-21", 5000), o("2026-12-22", 5000)], "2026-12-22");
    expect(quiet.days.at(-1)!.goal).toBe(80);
    expect(quiet.weeks.at(-1)!.goal).toBe(770);
    expect(huge.weeks.at(-1)!.goal).toBe(770);
    expect(huge.days.at(-1)!.goal).toBe(80);
  });

  it("restan los gastos fijos y dejan fuera los pedidos sin coste", () => {
    const r = run([...daily(5, 100), o("2026-12-21", 90), o("2026-12-21", 500, { incomplete: true })], "2026-12-21", [], 10);
    expect(r.days.at(-1)!.profit).toBe(80);
    expect(r.pending).toBe(1);
  });

  it("una meta a mano vale desde su día y no toca lo ya pasado", () => {
    const cfg = [{ from: "2026-12-20", day: 500, week: null, month: null, pot: 0.1 }];
    const r = run(daily(6, 100), "2026-12-21", cfg);
    expect(r.days.map((d) => d.done)).toEqual([true, true, true, true, false, false]);
    expect(r.days.at(-1)).toMatchObject({ goal: 500, auto: false });
  });
});

describe("racha", () => {
  it("hoy sin cumplir no la rompe; ayer sin cumplir, sí", () => {
    expect(run(daily(5, 100), "2026-12-21").streak).toEqual({ current: 5, best: 5, todayDone: false });
    expect(run(daily(5, 100), "2026-12-22").streak).toMatchObject({ current: 0, best: 5 });
  });
});

describe("premios", () => {
  it("el bote suma el % de los días y semanas cumplidos, y solo de esos", () => {
    const r = run(daily(5, 100), "2026-12-21", [{ from: FROM, day: 100, week: 9999, month: 9999, pot: 0.1 }]);
    expect(r.potEarned).toBeCloseTo(50);
    const w = run(daily(5, 100), "2026-12-21", [{ from: FROM, day: 100, week: 500, month: 9999, pot: 0.1 }]);
    expect(w.potEarned).toBeCloseTo(100);
  });

  it("los logros llevan la fecha en que se alcanzaron", () => {
    const r = run([...daily(3, 40), o("2026-12-19", 120, { country: "IT", storeId: "b", hour: 3, collected: 110 }), o("2026-12-19", 1)], "2026-12-20");
    const date = (k: string, t: number) => r.trophies.find((x) => x.kind === k)!.tiers.find((x) => x.target === t)!.date;
    expect(date("orders", 1)).toBe(FROM);
    expect(date("bestDay", 100)).toBe("2026-12-19");
    expect(date("bestDay", 250)).toBeNull();
    expect(date("countries", 2)).toBe("2026-12-19");
    expect(date("bigOrder", 100)).toBe("2026-12-19");
    expect(date("night", 1)).toBe("2026-12-19");
    expect(date("allStores", 1)).toBe("2026-12-19");
  });

  it("sin pedidos no hay puntos ni logros, y no revienta", () => {
    const r = run([], "2026-12-21");
    expect(r).toMatchObject({ points: 0, unlocked: [], missions: [], potEarned: 0 });
    expect(r.level.index).toBe(0);
  });

  it("propone tres misiones por semana a partir de la anterior", () => {
    const r = run([...daily(5, 100), o("2026-12-17", 20, { storeId: "b" })], "2026-12-21");
    expect(r.missions).toHaveLength(3);
    for (const m of r.missions) expect(m.target).toBeGreaterThan(0);
  });
});
