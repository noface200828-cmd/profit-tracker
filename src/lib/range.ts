import { formatInTimeZone } from "date-fns-tz";
import { addDays } from "@/lib/calc";

export const TZ = "Europe/Madrid";

export const RANGE_PRESETS = [
  { id: "today", label: "Hoy" },
  { id: "yesterday", label: "Ayer" },
  { id: "7d", label: "Últimos 7 días" },
  { id: "30d", label: "Últimos 30 días" },
  { id: "90d", label: "Últimos 90 días" },
  { id: "365d", label: "Últimos 365 días" },
  { id: "month", label: "Este mes" },
  { id: "lastmonth", label: "Mes pasado" },
  { id: "year", label: "Este año" },
  { id: "lastyear", label: "Año pasado" },
  { id: "custom", label: "Personalizado" },
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number]["id"];
export type FixedPreset = Exclude<RangePreset, "custom">;

export function todayMadrid(): string {
  return formatInTimeZone(new Date(), TZ, "yyyy-MM-dd");
}

/** Minuto del día (0–1439) en Madrid. */
export function minuteMadrid(d: Date = new Date()): number {
  const [h, m] = formatInTimeZone(d, TZ, "HH:mm").split(":").map(Number);
  return h * 60 + m;
}

export const isDay = (s: string | undefined | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Rango (yyyy-mm-dd, ambos incluidos) de un preset fijo, relativo a `today`. Sin dependencias de zona: sirve en cliente. */
export function presetRange(preset: FixedPreset, today: string): { from: string; to: string } {
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "90d":
      return { from: addDays(today, -89), to: today };
    case "365d":
      return { from: addDays(today, -364), to: today };
    case "month":
      return { from: today.slice(0, 8) + "01", to: today };
    case "lastmonth": {
      const lastPrev = addDays(today.slice(0, 8) + "01", -1);
      return { from: lastPrev.slice(0, 8) + "01", to: lastPrev };
    }
    case "year":
      return { from: today.slice(0, 4) + "-01-01", to: today };
    case "lastyear": {
      const y = String(Number(today.slice(0, 4)) - 1);
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    }
    case "30d":
    default:
      return { from: addDays(today, -29), to: today };
  }
}

const FIXED = new Set<string>(RANGE_PRESETS.map((r) => r.id).filter((id) => id !== "custom"));

export function resolveRange(preset: string | undefined, from?: string, to?: string) {
  const today = todayMadrid();
  const p = preset ?? "30d";
  if (p === "custom") {
    if (isDay(from) && isDay(to) && from <= to && from <= today) return { preset: "custom" as RangePreset, from, to: to > today ? today : to };
  } else if (FIXED.has(p)) {
    return { preset: p as RangePreset, ...presetRange(p as FixedPreset, today) };
  }
  return { preset: "30d" as RangePreset, ...presetRange("30d", today) };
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

/** Parámetros de filtro que se conservan al pasar de una página a otra. */
export function filterParams(q: Record<string, string | string[] | undefined>, extra: Record<string, string> = {}) {
  const out = new URLSearchParams();
  for (const k of ["tienda", "rango", "desde", "hasta", "iva"]) {
    const v = sp(q[k]);
    if (v) out.set(k, v);
  }
  for (const [k, v] of Object.entries(extra)) out.set(k, v);
  return out.toString();
}
