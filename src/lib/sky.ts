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
  /** Altura de los 0 € en esa hora: el horizonte es curvo y el beneficio se mide desde él. */
  base: number;
  /** Diámetro en px. */
  size: number;
}

const DAY = 1440;
const MIN_SIZE = 12;
const MAX_SIZE = 26;
/** Aire en %: a los lados, arriba (etiqueta «Ahora») y abajo. */
const PAD_X = 4;
const PAD_TOP = 14;
const PAD_BOTTOM = 9.5;
/** Lo que cae el horizonte del centro a los bordes, en %. */
export const SAG = 5.5;
const round = (n: number) => Math.round(n * 100) / 100;

export const minuteToX = (minute: number) => round(PAD_X + (Math.min(Math.max(minute, 0), DAY) / DAY) * (100 - 2 * PAD_X));

/** Caída del horizonte en x (parábola: coincide exactamente con la curva cuadrática que se dibuja). */
export const bend = (x: number, sag = SAG) => sag * ((2 * x) / 100 - 1) ** 2;

/**
 * x = hora, altura sobre el horizonte = beneficio (escala lineal única para ganancias y pérdidas),
 * tamaño = lo cobrado (por área). `horizon` es el punto más alto de la línea de 0 €: por debajo solo
 * hay pedidos que pierden dinero.
 */
export function layoutSky(orders: SkyOrder[]): { stars: SkyStar[]; horizon: number } {
  const profits = orders.map((o) => o.profit);
  const top = Math.max(0, ...profits);
  const bottom = Math.min(0, ...profits);
  const room = 100 - PAD_TOP - PAD_BOTTOM - SAG;
  const perEuro = room / (top - bottom || 1);
  const horizon = orders.length ? round(PAD_TOP + top * perEuro) : 82;
  const biggest = Math.max(1, ...orders.map((o) => o.collected));
  const stars = orders
    .map((o) => {
      const x = minuteToX(o.minute);
      const base = horizon + bend(x);
      return { ...o, x, y: round(base - o.profit * perEuro), base: round(base), size: starSize(o.collected, biggest) };
    })
    .sort((a, b) => a.minute - b.minute || a.name.localeCompare(b.name));
  return { stars, horizon };
}

export const starSize = (collected: number, biggest: number) =>
  Math.round(MIN_SIZE + (MAX_SIZE - MIN_SIZE) * Math.sqrt(Math.max(0, collected) / Math.max(1, biggest)));
