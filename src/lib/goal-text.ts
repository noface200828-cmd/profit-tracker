import { LEVELS, type Mission, type TrophyKind } from "@/lib/calc";
import { eurShort, num } from "@/lib/format";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const monthName = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1];
export const shortDate = (day: string) => `${Number(day.slice(8, 10))} ${monthName(day).slice(0, 3)}`;
const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;

export const TROPHY: Record<TrophyKind, { name: string; what: (n: number) => string; value: (n: number) => string }> = {
  orders: { name: "Pedidos", what: (n) => (n === 1 ? "Tu primer pedido" : `${num(n)} pedidos`), value: num },
  total: { name: "Beneficio acumulado", what: (n) => `${eurShort(n)} de beneficio acumulado`, value: eurShort },
  bestDay: { name: "Mejor día", what: (n) => `${eurShort(n)} de beneficio en un día`, value: eurShort },
  streak: { name: "Mejor racha", what: (n) => `${num(n)} días seguidos cumpliendo`, value: (n) => plural(n, "día", "días") },
  countries: { name: "Países", what: (n) => `Ventas en ${num(n)} países`, value: num },
  bigOrder: { name: "Pedido más grande", what: (n) => `Un pedido de ${eurShort(n)} o más`, value: eurShort },
  night: { name: "Ventas mientras duermes", what: (n) => `${plural(n, "pedido", "pedidos")} entre las 0 y las 6`, value: num },
  allStores: { name: "Todas las tiendas a la vez", what: (n) => `${plural(n, "día", "días")} con ventas en todas`, value: (n) => plural(n, "día", "días") },
};

export function missionText(m: Mission, storeNames: Record<string, string>): { title: string; progress: string } {
  switch (m.kind) {
    case "best":
      return { title: `Bate tu mejor día: ${eurShort(m.target)} de beneficio`, progress: `${eurShort(m.current)} de ${eurShort(m.target)}` };
    case "store":
      return { title: `Saca ${m.target} pedidos en ${storeNames[String(m.ref)] ?? m.ref}`, progress: `${m.current} de ${m.target}` };
    case "big":
      return { title: `Consigue ${m.target} pedidos de ${eurShort(Number(m.ref))} o más`, progress: `${m.current} de ${m.target}` };
    case "countries":
      return { title: `Vende en ${m.target} países distintos`, progress: `${m.current} de ${m.target}` };
  }
}

/** Frase para celebrar algo conseguido, a partir de su id. */
export function unlockText(id: string): string {
  const [type, a, b] = id.split(":");
  switch (type) {
    case "level": return `Nivel ${Number(a) + 1}: ${LEVELS[Number(a)].name}`;
    case "day": return `Meta del ${shortDate(a)} cumplida`;
    case "week": return `Meta de la semana del ${shortDate(a)} cumplida`;
    case "month": return `Meta de ${monthName(a)} cumplida`;
    case "mission": return "Misión de la semana completada";
    case "trophy": return TROPHY[a as TrophyKind].what(Number(b));
    default: return id;
  }
}
