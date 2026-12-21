import { cache } from "react";
import { eq, gte } from "drizzle-orm";
import { formatInTimeZone } from "date-fns-tz";
import { getDb, schema } from "@/db";
import { addDays, computeGoals, fixedCostsByDay, type GoalConfig, type GoalsResult } from "@/lib/calc";
import { todayMadrid, TZ } from "@/lib/range";
import { getExpenseInputs, getOrderProfits, getStores } from "./data";
import { getCalcSettings } from "./settings";

export interface Reward {
  id: string;
  name: string;
  cost: number;
  /** Día en que se canjeó, o null si aún está pendiente. */
  redeemedAt: string | null;
}

export type GoalsState = {
  configs: GoalConfig[];
  rewards: Reward[];
  /** Logros ya celebrados. null = nunca se ha abierto. */
  seen: string[] | null;
};

const EMPTY: GoalsState = { configs: [], rewards: [], seen: null };

export async function getGoalsState(): Promise<GoalsState> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, "goals") });
  return { ...EMPTY, ...((row?.value as Partial<GoalsState>) ?? {}) };
}

/** Lee, cambia y guarda dentro de una transacción para que dos pestañas no se pisen. */
export async function updateGoalsState(change: (s: GoalsState) => GoalsState): Promise<GoalsState> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(schema.settings).where(eq(schema.settings.key, "goals")).for("update");
    const value = change({ ...EMPTY, ...((row?.value as Partial<GoalsState>) ?? {}) });
    await tx
      .insert(schema.settings)
      .values({ key: "goals", value })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
    return value;
  });
}

export interface GoalsView extends GoalsResult {
  state: GoalsState;
  /** Lo que queda en el bote tras los premios canjeados. */
  pot: number;
  /** Conseguido y sin celebrar todavía. */
  fresh: string[];
  storeNames: Record<string, string>;
}

/** null si todavía no hay ningún pedido. Memorizado por petición: lo usan el marco y la página. */
export const getGoals = cache(async (): Promise<GoalsView | null> => {
  const today = todayMadrid();
  const [state, stores, { countFrom }, expenses] = await Promise.all([getGoalsState(), getStores(), getCalcSettings(), getExpenseInputs()]);
  const profits = await getOrderProfits(countFrom ?? "2000-01-01", today);
  if (profits.length === 0) return null;
  const first = profits.reduce((a, o) => (o.day < a ? o.day : a), today);
  const from = countFrom && countFrom <= today ? countFrom : first;

  const db = await getDb();
  const times = await db
    .select({ id: schema.orders.id, at: schema.orders.processedAt })
    .from(schema.orders)
    .where(gte(schema.orders.processedAt, new Date(addDays(from, -1) + "T00:00:00Z")));
  const hourOf = new Map(times.map((t) => [t.id, Number(formatInTimeZone(t.at, TZ, "H"))]));
  const active = stores.filter((s) => s.active).map((s) => s.id);
  const sold = new Set(profits.map((o) => o.storeId));

  const result = computeGoals({
    from, today,
    configs: state.configs,
    storeIds: active.filter((id) => sold.has(id)),
    fixedByDay: new Map(fixedCostsByDay(expenses, from, today, active, active).map((f) => [f.day, f.total])),
    orders: profits.map((o) => ({
      day: o.day, hour: hourOf.get(o.orderId) ?? 12, storeId: o.storeId, country: o.country,
      collected: o.collected, profit: o.profitAfterVat, incomplete: o.incomplete,
    })),
  });
  const seen = new Set(state.seen ?? []);
  const spent = state.rewards.reduce((a, r) => a + (r.redeemedAt ? r.cost : 0), 0);
  return {
    ...result,
    state,
    pot: Math.max(0, result.potEarned - spent),
    fresh: result.unlocked.filter((id) => !seen.has(id)),
    storeNames: Object.fromEntries(stores.map((s) => [s.id, s.name])),
  };
});
