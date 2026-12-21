import clsx from "clsx";
import { delta, eur, pct } from "@/lib/format";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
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
  if (d == null) return null;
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
