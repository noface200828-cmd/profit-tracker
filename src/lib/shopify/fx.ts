/**
 * Tipos de cambio a EUR (BCE, vía api.frankfurter.dev; gratis y sin clave).
 * Solo se usan cuando ni la moneda de la tienda ni la que pagó el cliente es EUR,
 * o cuando una comisión viene en otra moneda.
 */
const cache = new Map<string, number>();

export type RateFor = (currency: string, day: string) => number;

export async function fetchRateToEur(currency: string, day: string): Promise<number> {
  const cur = currency.toUpperCase();
  if (cur === "EUR") return 1;
  const key = `${cur}:${day}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const res = await fetch(`https://api.frankfurter.dev/v1/${day}?base=${cur}&symbols=EUR`);
  if (!res.ok) throw new Error(`No pude obtener el cambio ${cur}→EUR del ${day} (HTTP ${res.status})`);
  const json = (await res.json()) as { rates?: { EUR?: number } };
  const rate = json.rates?.EUR;
  if (!rate) throw new Error(`Sin tipo de cambio ${cur}→EUR para ${day}`);
  cache.set(key, rate);
  return rate;
}

/** Precarga los cambios necesarios y devuelve una función síncrona para usarlos. */
export async function preloadRates(needs: { currency: string; day: string }[]): Promise<RateFor> {
  for (const n of needs) await fetchRateToEur(n.currency, n.day);
  return (currency, day) => {
    const cur = currency.toUpperCase();
    if (cur === "EUR") return 1;
    const r = cache.get(`${cur}:${day}`);
    if (!r) throw new Error(`Cambio ${cur}→EUR del ${day} no precargado`);
    return r;
  };
}
