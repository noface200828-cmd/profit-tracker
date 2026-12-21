const eurFmt = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const eur0 = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" });
const pctFmt = new Intl.NumberFormat("es-ES", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const numFmt = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1, useGrouping: "always" });
/** Signo menos tipográfico: el guion que da Intl se pierde junto a las cifras. */
const minus = (s: string) => s.replace("-", "−");
/** Sin «−0,00 €». */
const cents = (n: number) => (Math.abs(n) < 0.005 ? 0 : n);

export const eur = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : minus(eurFmt.format(cents(n))));
/** Importe partido para titulares: "1.234" + ",56 €". */
export function eurParts(n: number): { whole: string; rest: string } {
  const parts = eurFmt.formatToParts(cents(n));
  const i = parts.findIndex((p) => p.type === "decimal");
  const join = (ps: Intl.NumberFormatPart[]) => ps.map((p) => p.value).join("");
  return { whole: join(parts.slice(0, i)), rest: join(parts.slice(i)) };
}
export const eurShort = (n: number) => minus(eur0.format(n));
export const pct = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : minus(pctFmt.format(n)));
export const num = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : numFmt.format(n));

/** yyyy-mm-dd -> 16/12/2026 */
export const dayEs = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Variación relativa entre dos valores (null si no tiene sentido). */
export function delta(cur: number, prev: number): number | null {
  if (!Number.isFinite(prev) || Math.abs(prev) < 1e-9) return null;
  return (cur - prev) / Math.abs(prev);
}

export const COUNTRY_NAMES: Record<string, string> = {
  DE: "Alemania", IT: "Italia", ES: "España", AT: "Austria", FR: "Francia", CH: "Suiza", NL: "Países Bajos",
  BE: "Bélgica", PT: "Portugal", PL: "Polonia", "??": "Desconocido",
};
export const countryName = (c: string | null) => (c ? COUNTRY_NAMES[c] ?? c : "Desconocido");
export const flag = (c: string | null) =>
  c && /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((ch) => 0x1f1a5 + ch.charCodeAt(0))) : "🌍";

/** Minuto del día → "20:41". */
export const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const dayFmt = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
/** "Hoy", "Ayer" o "Viernes, 18 de diciembre" a partir de días "yyyy-MM-dd". */
export function dayLabel(day: string, today: string): string {
  const ago = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
  if (ago === 0) return "Hoy";
  if (ago === 1) return "Ayer";
  const s = dayFmt.format(new Date(day));
  return s[0].toUpperCase() + s.slice(1);
}
