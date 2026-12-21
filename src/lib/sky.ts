/** Colocación del "cielo de hoy": puro, sin BD ni UI. Cada estrella es un pedido real. */
export interface SkyOrder {
  id: string;
  name: string;
  storeName: string;
  /** Minuto del día (0–1439) en Madrid. */
  minute: number;
  /** Beneficio del pedido con IVA descontado, antes de gastos fijos. */
  profit: number;
  collected: number;
  incomplete: boolean;
}

export interface SkyStar extends SkyOrder {
  /** Porcentajes dentro del cielo (y = 0 arriba). */
  x: number;
  y: number;
  /** Diámetro en px. */
  size: number;
}

const DAY = 1440;
const MIN_SIZE = 12;
const MAX_SIZE = 26;
const round = (n: number) => Math.round(n * 100) / 100;

export const minuteToX = (minute: number) => round((Math.min(Math.max(minute, 0), DAY) / DAY) * 100);

/**
 * x = hora, y = beneficio (escala lineal única para ganancias y pérdidas), tamaño = lo cobrado
 * (por área). `horizon` es la altura de los 0 €: por debajo solo hay pedidos que pierden dinero.
 */
export function layoutSky(orders: SkyOrder[]): { stars: SkyStar[]; horizon: number } {
  const profits = orders.map((o) => o.profit);
  const top = Math.max(0, ...profits);
  const bottom = Math.min(0, ...profits);
  const span = top - bottom || 1;
  // Aire arriba y abajo para que ninguna estrella toque el borde.
  const hi = top + span * 0.14;
  const lo = bottom - span * 0.12;
  const toY = (v: number) => round(((hi - v) / (hi - lo)) * 100);
  const biggest = Math.max(1, ...orders.map((o) => o.collected));
  const stars = orders
    .map((o) => ({
      ...o,
      x: minuteToX(o.minute),
      y: toY(o.profit),
      size: Math.round(MIN_SIZE + (MAX_SIZE - MIN_SIZE) * Math.sqrt(Math.max(0, o.collected) / biggest)),
    }))
    .sort((a, b) => a.minute - b.minute || a.name.localeCompare(b.name));
  return { stars, horizon: orders.length ? toY(0) : 88 };
}
