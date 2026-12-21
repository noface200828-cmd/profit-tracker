"use client";

import { useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays } from "@/lib/calc";
import { RANGE_PRESETS, isDay, presetRange, todayMadrid, type FixedPreset } from "@/lib/range";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
const WEEKDAYS = [
  ["L", "lunes"],
  ["M", "martes"],
  ["X", "miércoles"],
  ["J", "jueves"],
  ["V", "viernes"],
  ["S", "sábado"],
  ["D", "domingo"],
] as const;

const FIXED_PRESETS = RANGE_PRESETS.filter((p) => p.id !== "custom") as readonly { id: FixedPreset; label: string }[];

/* ---------- fechas yyyy-mm-dd (UTC puro) ---------- */

const parts = (d: string) => d.split("-").map(Number) as [number, number, number];
/** Primer día del mes (yyyy-mm-01) desplazado n meses. */
function addMonths(month: string, n: number): string {
  const [y, m] = parts(month);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
}
const monthOf = (d: string) => d.slice(0, 8) + "01";

function monthGrid(month: string): (string | null)[] {
  const [y, m] = parts(month);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7; // lunes = 0
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let i = 0; i < days; i++) cells.push(addDays(month, i));
  while (cells.length % 7) cells.push(null);
  return cells;
}

function shortDay(d: string, withYear: boolean) {
  const [y, m, day] = parts(d);
  return `${day} ${MONTHS_SHORT[m - 1]}${withYear ? ` ${y}` : ""}`;
}

function longDay(d: string) {
  const [y, m, day] = parts(d);
  return `${day} de ${MONTHS[m - 1]} de ${y}`;
}

/** "Hoy", "Últimos 30 días"… o "1 dic – 20 dic 2026" para un rango propio. */
export function rangeLabel(preset: string, from: string, to: string): string {
  const p = FIXED_PRESETS.find((x) => x.id === preset);
  if (p) return p.label;
  if (from === to) return shortDay(from, true);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${shortDay(from, !sameYear)} – ${shortDay(to, true)}`;
}

/** Si un rango coincide con un preset, devuelve su id (como hace Shopify). */
function matchPreset(from: string, to: string, today: string): FixedPreset | null {
  for (const p of FIXED_PRESETS) {
    const r = presetRange(p.id, today);
    if (r.from === from && r.to === to) return p.id;
  }
  return null;
}

type Draft = { preset: string; from: string; to: string };

export function DateRangePicker({
  preset,
  from,
  to,
  onApply,
  pending = false,
}: {
  preset: string;
  from: string;
  to: string;
  onApply: (r: Draft) => void;
  pending?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [today, setToday] = useState(to);
  const [draft, setDraft] = useState<Draft>({ preset, from, to });
  const [picking, setPicking] = useState(false); // ya hay inicio, falta el fin
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState(monthOf(to)); // mes de la derecha
  const [alignRight, setAlignRight] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialogId = useId();

  const show = () => {
    const t = todayMadrid();
    setToday(t);
    setDraft({ preset, from, to });
    setPicking(false);
    setHover(null);
    setView(monthOf(to > t ? t : to));
    const rect = trigger.current?.getBoundingClientRect();
    if (rect) setAlignRight(rect.left + 760 > window.innerWidth);
    setOpen(true);
  };

  const close = (focus = true) => {
    setOpen(false);
    if (focus) trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  const choosePreset = (id: FixedPreset) => {
    const r = presetRange(id, today);
    setDraft({ preset: id, ...r });
    setPicking(false);
    setView(monthOf(r.to));
  };

  const clickDay = (d: string) => {
    if (d > today) return;
    if (!picking) {
      setDraft({ preset: "custom", from: d, to: d });
      setPicking(true);
    } else {
      const [a, b] = d < draft.from ? [d, draft.from] : [draft.from, d];
      setDraft({ preset: matchPreset(a, b, today) ?? "custom", from: a, to: b });
      setPicking(false);
      setHover(null);
    }
  };

  const typeDay = (which: "from" | "to", v: string) => {
    if (!isDay(v) || v > today) return;
    const next = { ...draft, [which]: v };
    if (next.from > next.to) {
      if (which === "from") next.to = v;
      else next.from = v;
    }
    setDraft({ ...next, preset: matchPreset(next.from, next.to, today) ?? "custom" });
    setPicking(false);
    setView(monthOf(which === "to" ? v : next.to));
  };

  const apply = () => {
    const fixed = FIXED_PRESETS.some((p) => p.id === draft.preset);
    onApply(fixed ? { preset: draft.preset, from: draft.from, to: draft.to } : { preset: "custom", from: draft.from, to: draft.to });
    close();
  };

  // Rango visible (con vista previa al pasar el ratón mientras se elige el fin)
  let selFrom = draft.from;
  let selTo = draft.to;
  if (picking && hover && hover <= today) [selFrom, selTo] = hover < draft.from ? [hover, draft.from] : [draft.from, hover];

  const canNext = view < monthOf(today);
  const label = rangeLabel(preset, from, to);

  const renderMonth = (month: string, className?: string) => {
    const [y, m] = parts(month);
    const lastDay = addDays(addMonths(month, 1), -1);
    return (
      <div className={clsx("w-full sm:w-[252px]", className)}>
        <div className="mb-2 text-center text-sm font-semibold capitalize text-white" aria-live="polite">
          {MONTHS[m - 1]} {y}
        </div>
        <div role="grid" aria-label={`${MONTHS[m - 1]} ${y}`} className="grid grid-cols-7 gap-y-1 text-center text-sm">
          {WEEKDAYS.map(([s, l]) => (
            <div key={l} role="columnheader" aria-label={l} className="pb-1 text-xs font-medium text-zinc-500">
              {s}
            </div>
          ))}
          {monthGrid(month).map((d, i) => {
            if (!d) return <div key={`e${i}`} aria-hidden />;
            const disabled = d > today;
            const start = d === selFrom;
            const end = d === selTo;
            const inRange = d > selFrom && d < selTo;
            const col = i % 7;
            return (
              <div
                key={d}
                className={clsx(
                  "relative h-11 sm:h-9",
                  (inRange || (start && selTo > selFrom) || (end && selTo > selFrom)) && "bg-zinc-800/80",
                  start && selTo > selFrom && "rounded-l-full",
                  end && selTo > selFrom && "rounded-r-full",
                  inRange && (col === 0 || d.endsWith("-01")) && "rounded-l-full",
                  inRange && (col === 6 || d === lastDay) && "rounded-r-full",
                )}
              >
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => clickDay(d)}
                  onMouseEnter={() => picking && setHover(d)}
                  aria-label={longDay(d)}
                  aria-pressed={start || end || inRange}
                  className={clsx(
                    "mx-auto flex h-11 w-11 max-w-full sm:h-9 sm:w-9 items-center justify-center rounded-full tabular-nums",
                    disabled && "cursor-not-allowed text-zinc-700",
                    !disabled && !(start || end) && "text-zinc-200 hover:bg-zinc-700",
                    (start || end) && "bg-white font-semibold text-black",
                    d === today && !(start || end) && "ring-1 ring-inset ring-zinc-500",
                  )}
                >
                  {Number(d.slice(8))}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div ref={root} className="relative max-sm:grow">
      <button
        ref={trigger}
        type="button"
        onClick={() => (open ? close() : show())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-label={`Rango de fechas: ${label}`}
        className={clsx("btn whitespace-nowrap max-sm:w-full", open && "border-white")}
      >
        <CalendarDays className="h-4 w-4 text-zinc-400 max-sm:hidden" aria-hidden />
        <span>{label}</span>
        {pending && <span className="sr-only">Cargando…</span>}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-[90] bg-black/70 sm:hidden" aria-hidden onClick={() => close(false)} />
          <div
            id={dialogId}
            role="dialog"
            aria-modal="true"
            aria-label="Elegir rango de fechas"
            className={clsx(
              "fixed inset-x-0 bottom-0 z-[100] max-h-[92dvh] overflow-y-auto rounded-t-2xl pb-[env(safe-area-inset-bottom)] border border-zinc-900 bg-[#0b0b0b] shadow-2xl shadow-black",
              "sm:absolute sm:inset-x-auto sm:bottom-auto sm:top-full sm:mt-2 sm:max-h-none sm:w-max sm:overflow-visible sm:rounded-2xl",
              alignRight ? "sm:right-0" : "sm:left-0",
            )}
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-zinc-700 sm:hidden" aria-hidden />
            <div className="flex flex-col sm:flex-row">
              {/* Presets */}
              <div
                role="listbox"
                aria-label="Rangos predefinidos"
                className="flex gap-1.5 overflow-x-auto border-b border-zinc-900 p-3 sm:w-44 sm:flex-col sm:gap-0.5 sm:overflow-visible sm:border-b-0 sm:border-r"
              >
                {FIXED_PRESETS.map((p) => {
                  const on = draft.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="option"
                      aria-selected={on}
                      onClick={() => choosePreset(p.id)}
                      className={clsx(
                        "shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-left text-sm transition max-sm:min-h-11",
                        "border sm:border-0",
                        on ? "border-white bg-white font-semibold text-black" : "border-zinc-800 text-zinc-300 hover:bg-zinc-900 hover:text-white",
                      )}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {/* Calendario */}
              <div className="p-4">
                <div className="mb-3 grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="label">Inicio</span>
                    <input
                      type="date"
                      className="input"
                      value={draft.from}
                      max={today}
                      onChange={(e) => typeDay("from", e.target.value)}
                    />
                  </label>
                  <label className="block">
                    <span className="label">Fin</span>
                    <input
                      type="date"
                      className="input"
                      value={picking ? "" : draft.to}
                      max={today}
                      onChange={(e) => typeDay("to", e.target.value)}
                    />
                  </label>
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setView(addMonths(view, -1))}
                    aria-label="Mes anterior"
                    className="absolute left-0 top-0 rounded-lg p-1 max-sm:-top-3 max-sm:p-3 text-zinc-400 hover:bg-zinc-900 hover:text-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setView(addMonths(view, 1))}
                    disabled={!canNext}
                    aria-label="Mes siguiente"
                    className="absolute right-0 top-0 rounded-lg p-1 max-sm:-top-3 max-sm:p-3 text-zinc-400 hover:bg-zinc-900 hover:text-white disabled:pointer-events-none disabled:opacity-30"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <div className="flex gap-6" onMouseLeave={() => setHover(null)}>
                    {renderMonth(addMonths(view, -1), "hidden sm:block")}
                    {renderMonth(view)}
                  </div>
                </div>

                <p className="mt-3 min-h-5 text-xs text-zinc-500" aria-live="polite">
                  {picking ? "Elige el día final" : rangeLabel(draft.preset, draft.from, draft.to)}
                </p>

                <div className="mt-3 flex justify-end gap-2 border-t border-zinc-900 pt-3 max-sm:*:flex-1">
                  <button type="button" className="btn" onClick={() => close()}>
                    Cancelar
                  </button>
                  <button type="button" className="btn-primary" onClick={apply}>
                    Aplicar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
