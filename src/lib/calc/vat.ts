import type { CalcSettings } from "./types";

export const EU_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT",
  "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

/** Tipo de IVA aplicable a una venta B2C a distancia desde España. */
export function vatRateFor(country: string | null, s: CalcSettings): number {
  // Sin país (raro): tratamos como venta en España.
  const c = (country ?? "ES").toUpperCase();
  // Exportación fuera de la UE: exenta de IVA español.
  if (!EU_COUNTRIES.has(c)) return 0;
  // Sin OSS: IVA español en toda la UE (por debajo del umbral de 10.000 €/año).
  if (s.vatRegime === "origin") return s.vatRates.ES ?? 0.21;
  if (c in s.vatRates) return s.vatRates[c];
  return s.defaultEuVatRate;
}

/** Parte de IVA contenida en un importe que ya lo incluye. */
export function vatIncluded(amount: number, rate: number): number {
  return rate === 0 ? 0 : amount - amount / (1 + rate);
}

/** Umbral anual de ventas a distancia intracomunitarias (sin IVA) a partir del cual hay que aplicar el IVA de destino. */
export const EU_DISTANCE_SALES_THRESHOLD = 10_000;

/** Ventas a distancia a otros países de la UE (base imponible, sin IVA) de una lista de pedidos. */
export function euDistanceSales(orders: { country: string | null; netRevenue: number }[]): number {
  return orders
    .filter((o) => o.country && o.country !== "ES" && EU_COUNTRIES.has(o.country))
    .reduce((a, o) => a + o.netRevenue, 0);
}
