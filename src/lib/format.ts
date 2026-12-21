const eurFmt = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur0 = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const pctFmt = new Intl.NumberFormat("es-ES", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const numFmt = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

export const eur = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : eurFmt.format(n));
/** Importe partido para titulares: "1234" + ",56 €". */
export function eurParts(n: number): { whole: string; rest: string } {
  const parts = eurFmt.formatToParts(n);
  const i = parts.findIndex((p) => p.type === "decimal");
  const join = (ps: Intl.NumberFormatPart[]) => ps.map((p) => p.value).join("");
  return { whole: join(parts.slice(0, i)), rest: join(parts.slice(i)) };
}
export const eurShort = (n: number) => eur0.format(n);
export const pct = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : pctFmt.format(n));
export const num = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : numFmt.format(n));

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
