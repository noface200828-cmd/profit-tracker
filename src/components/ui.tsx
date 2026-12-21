import Link from "next/link";
import clsx from "clsx";
import { delta, eur, pct } from "@/lib/format";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
      <div className="min-w-0">
        <h1 className="text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.05em] text-white lg:text-2xl lg:tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-zinc-400">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/**
 * Variación frente al periodo anterior, en blanco/gris.
 * `invert`: para costes, subir es malo (se pinta en gris). `danger`: la cifra ha pasado a negativo (rojo).
 */
export function Delta({ cur, prev, invert = false, danger = false }: { cur: number; prev: number; invert?: boolean; danger?: boolean }) {
  const d = delta(cur, prev);
  if (d == null) return <span className="text-xs text-zinc-600">sin periodo anterior</span>;
  const flat = Math.abs(d) < 0.005;
  const good = invert ? d < 0 : d > 0;
  return (
    <span
      className={clsx("num text-xs font-medium", danger ? "text-red-400" : flat ? "text-zinc-500" : good ? "text-white" : "text-zinc-500")}
      title="Comparado con el periodo anterior de la misma duración"
    >
      {d > 0 ? "▲" : d < 0 ? "▼" : "•"} {pct(Math.abs(d))}
    </span>
  );
}

export function Kpi({
  label,
  value,
  prev,
  format = eur,
  invert,
  hint,
  className,
}: {
  label: string;
  value: number | null;
  prev?: number | null;
  format?: (n: number | null) => string;
  invert?: boolean;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={clsx("card flex flex-col p-3 sm:p-4", className)}>
      <div className="text-xs text-zinc-400">{label}</div>
      <div className={clsx("num mt-1 text-lg font-semibold sm:text-xl", value != null && value < 0 && format === eur && "text-red-400")}>{format(value)}</div>
      {hint && <div className="mt-0.5 text-[11px] leading-snug text-zinc-500">{hint}</div>}
      {value != null && prev != null && (
        <div className="mt-auto pt-1">
          <Delta cur={value} prev={prev} invert={invert} />
        </div>
      )}
    </div>
  );
}

/** KPI con las dos cifras de beneficio lado a lado. La vista elegida va resaltada en blanco. */
export function DualProfit({
  label,
  after,
  before,
  prevAfter,
  prevBefore,
  view,
  format = eur,
}: {
  label: string;
  after: number | null;
  before: number | null;
  prevAfter?: number | null;
  prevBefore?: number | null;
  view: "con" | "sin";
  format?: (n: number | null) => string;
}) {
  const cell = (title: string, v: number | null, prev: number | null | undefined, on: boolean) => (
    <div className={clsx("rounded-xl border p-2.5", on ? "border-white/80 bg-white/[0.04]" : "border-zinc-900")}>
      <div className={clsx("text-[11px] font-medium uppercase tracking-wide", on ? "text-white" : "text-zinc-500")}>{title}</div>
      <div className={clsx("num text-xl font-semibold sm:text-2xl", (v ?? 0) < 0 ? "text-red-400" : on ? "text-white" : "text-zinc-300")}>{format(v)}</div>
      {v != null && prev != null && <Delta cur={v} prev={prev} danger={v < 0 && prev >= 0} />}
    </div>
  );
  return (
    <div className="card col-span-2 p-3 sm:p-4">
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:gap-3">
        {cell("IVA descontado", after, prevAfter, view === "con")}
        {cell("Sin restar IVA", before, prevBefore, view === "sin")}
      </div>
    </div>
  );
}

export function Card({
  title,
  children,
  className,
  action,
  id,
}: {
  title?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className={clsx("card p-3 sm:p-4", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold text-white">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Fila de una tabla en móvil: a la izquierda qué es, a la derecha el beneficio. Con `href`, toda la fila es pulsable. */
export function MobileRow({
  title,
  sub,
  value,
  valueSub,
  badges,
  href,
}: {
  title: string;
  sub?: string;
  value: number | null | undefined;
  valueSub?: string;
  badges?: React.ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-sm font-medium text-white">{title}</div>
        {sub && <div className="mt-0.5 text-xs text-zinc-400">{sub}</div>}
        {badges && <div className="mt-1 flex flex-wrap gap-1">{badges}</div>}
      </div>
      <div className="num shrink-0 text-right">
        <div className={clsx("text-base font-semibold", (value ?? 0) < 0 ? "text-red-400" : "text-white")}>{eur(value)}</div>
        {valueSub && <div className="text-xs text-zinc-400">{valueSub}</div>}
      </div>
    </>
  );
  const cls = "-mx-3 flex min-h-14 items-center gap-3 px-3 py-2.5";
  return href ? <Link href={href} prefetch={false} className={clsx(cls, "active:bg-zinc-900")}>{body}</Link> : <div className={cls}>{body}</div>;
}

/**
 * Etiqueta pequeña en blanco/negro. Los tonos antiguos se conservan como significado:
 * emerald = bien (blanco sólido), amber = atención (borde claro), rose = error (borde blanco), sky/zinc = neutro.
 */
export function Badge({ children, tone = "zinc" }: { children: React.ReactNode; tone?: "zinc" | "amber" | "rose" | "emerald" | "sky" }) {
  const tones = {
    zinc: "border-zinc-800 bg-zinc-900 text-zinc-300",
    sky: "border-zinc-800 bg-zinc-900 text-zinc-300",
    emerald: "border-white bg-white text-black",
    amber: "border-zinc-500 bg-transparent text-zinc-200",
    rose: "border-white bg-transparent text-white",
  };
  return <span className={clsx("inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium", tones[tone])}>{children}</span>;
}

export const money = (n: number) => <span className={clsx("num", n < 0 && "text-red-400")}>{eur(n)}</span>;
