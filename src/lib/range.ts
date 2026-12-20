import { formatInTimeZone } from "date-fns-tz";
import { addDays } from "@/lib/calc";

export const TZ = "Europe/Madrid";

export const RANGE_PRESETS = [
  { id: "today", label: "Hoy" },
  { id: "yesterday", label: "Ayer" },
  { id: "7d", label: "7 días" },
  { id: "30d", label: "30 días" },
  { id: "month", label: "Este mes" },
  { id: "lastmonth", label: "Mes pasado" },
  { id: "custom", label: "Personalizado" },
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number]["id"];

export function todayMadrid(): string {
  return formatInTimeZone(new Date(), TZ, "yyyy-MM-dd");
}

const isDay = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function resolveRange(preset: string | undefined, from?: string, to?: string) {
  const today = todayMadrid();
  const p = (preset ?? "30d") as RangePreset;
  switch (p) {
    case "today":
      return { preset: p, from: today, to: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { preset: p, from: y, to: y };
    }
    case "7d":
      return { preset: p, from: addDays(today, -6), to: today };
    case "month":
      return { preset: p, from: today.slice(0, 8) + "01", to: today };
    case "lastmonth": {
      const firstThis = today.slice(0, 8) + "01";
      const lastPrev = addDays(firstThis, -1);
      return { preset: p, from: lastPrev.slice(0, 8) + "01", to: lastPrev };
    }
    case "custom":
      if (isDay(from) && isDay(to) && from <= to) return { preset: p, from, to };
      return { preset: "30d" as const, from: addDays(today, -29), to: today };
    default:
      return { preset: "30d" as const, from: addDays(today, -29), to: today };
  }
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
export const sp = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Lee los filtros comunes (tienda, rango, vista de IVA) de la URL. */
export async function readFilters(searchParams: SearchParams, storeIds: string[]) {
  const q = await searchParams;
  const store = sp(q.tienda) ?? "todas";
  const selected = store === "todas" || !storeIds.includes(store) ? storeIds : [store];
  const range = resolveRange(sp(q.rango), sp(q.desde), sp(q.hasta));
  const view: "con" | "sin" = sp(q.iva) === "sin" ? "sin" : "con";
  return { store: selected.length === 1 && storeIds.length > 1 ? selected[0] : "todas", selected, view, ...range };
}
