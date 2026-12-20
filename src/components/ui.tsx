import clsx from "clsx";
import { delta, eur, pct } from "@/lib/format";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-zinc-400">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Delta({ cur, prev, invert = false }: { cur: number; prev: number; invert?: boolean }) {
  const d = delta(cur, prev);
  if (d == null) return <span className="text-xs text-zinc-500">sin datos previos</span>;
  const good = invert ? d < 0 : d > 0;
  return (
    <span className={clsx("num text-xs font-medium", Math.abs(d) < 0.005 ? "text-zinc-400" : good ? "text-emerald-400" : "text-rose-400")}>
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
}: {
  label: string;
  value: number | null;
  prev?: number | null;
  format?: (n: number | null) => string;
  invert?: boolean;
  hint?: string;
}) {
  return (
    <div className="card p-3 sm:p-4">
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="num mt-1 text-lg font-semibold sm:text-xl">{format(value)}</div>
      <div className="mt-1 flex items-center gap-2">
        {value != null && prev != null && <Delta cur={value} prev={prev} invert={invert} />}
        {hint && <span className="text-xs text-zinc-500">{hint}</span>}
      </div>
    </div>
  );
}

/** KPI con las dos cifras de beneficio lado a lado. */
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
  return (
    <div className="card col-span-2 p-3 sm:p-4">
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="mt-1 grid grid-cols-2 gap-3">
        <div className={clsx("rounded-xl p-2", view === "con" && "bg-emerald-500/10 ring-1 ring-emerald-500/30")}>
          <div className="text-[11px] font-medium uppercase tracking-wide text-emerald-400">IVA descontado</div>
          <div className={clsx("num text-xl font-semibold sm:text-2xl", (after ?? 0) < 0 && "text-rose-400")}>{format(after)}</div>
          {after != null && prevAfter != null && <Delta cur={after} prev={prevAfter} />}
        </div>
        <div className={clsx("rounded-xl p-2", view === "sin" && "bg-sky-400/10 ring-1 ring-sky-400/30")}>
          <div className="text-[11px] font-medium uppercase tracking-wide text-sky-400">Sin restar IVA</div>
          <div className={clsx("num text-xl font-semibold sm:text-2xl", (before ?? 0) < 0 && "text-rose-400")}>{format(before)}</div>
          {before != null && prevBefore != null && <Delta cur={before} prev={prevBefore} />}
        </div>
      </div>
    </div>
  );
}

export function Card({ title, children, className, action }: { title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={clsx("card p-3 sm:p-4", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold text-zinc-200">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({ children, tone = "zinc" }: { children: React.ReactNode; tone?: "zinc" | "amber" | "rose" | "emerald" | "sky" }) {
  const tones = {
    zinc: "bg-zinc-800 text-zinc-300",
    amber: "bg-amber-500/15 text-amber-300",
    rose: "bg-rose-500/15 text-rose-300",
    emerald: "bg-emerald-500/15 text-emerald-300",
    sky: "bg-sky-500/15 text-sky-300",
  };
  return <span className={clsx("inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium", tones[tone])}>{children}</span>;
}

export const money = (n: number) => <span className={clsx("num", n < 0 && "text-rose-400")}>{eur(n)}</span>;
