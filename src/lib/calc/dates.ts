import { formatInTimeZone } from "date-fns-tz";

/** Día (yyyy-mm-dd) de un instante en una zona horaria. */
export function dayInTz(iso: string | Date, tz: string): string {
  return formatInTimeZone(typeof iso === "string" ? new Date(iso) : iso, tz, "yyyy-MM-dd");
}

/** Lista de días yyyy-mm-dd entre from y to (ambos incluidos). Trabaja en UTC puro sobre fechas. */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(from + "T00:00:00Z");
  const end = new Date(to + "T00:00:00Z");
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function daysInMonth(day: string): number {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function daysInYear(day: string): number {
  const y = Number(day.slice(0, 4));
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diffDays(from: string, to: string): number {
  return Math.round(
    (new Date(to + "T00:00:00Z").getTime() - new Date(from + "T00:00:00Z").getTime()) / 86400000,
  );
}
