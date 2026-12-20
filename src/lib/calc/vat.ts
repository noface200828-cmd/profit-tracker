import type { CalcSettings } from "./types";

export const EU_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT",
  "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

/** Tipo de IVA aplicable a una venta B2C a distancia desde España (régimen OSS). */
export function vatRateFor(country: string | null, s: CalcSettings): number {
  // Sin país (raro): tratamos como venta en España.
  const c = (country ?? "ES").toUpperCase();
  if (c in s.vatRates) return s.vatRates[c];
  if (EU_COUNTRIES.has(c)) return s.defaultEuVatRate;
  // Exportación fuera de la UE: exenta de IVA español.
  return 0;
}

/** Parte de IVA contenida en un importe que ya lo incluye. */
export function vatIncluded(amount: number, rate: number): number {
  return rate === 0 ? 0 : amount - amount / (1 + rate);
}
