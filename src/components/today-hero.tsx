import Link from "next/link";
import clsx from "clsx";
import type { Totals } from "@/lib/calc";
import { eur, num } from "@/lib/format";

/** Lo primero en el móvil: el beneficio neto de hoy, elijas el periodo que elijas en los filtros de abajo. */
export function TodayHero({
  today,
  yesterday,
  updatedAt,
  store,
}: {
  today: Totals;
  yesterday: Totals;
  updatedAt: string;
  /** Tienda elegida en los filtros; null = todas. */
  store: { id: string; name: string } | null;
}) {
  const t = today;
  const row = (label: string, value: string) => (
    <div>
      <dt className="text-xs text-zinc-400">{label}</dt>
      <dd className="num text-sm font-semibold text-white">{value}</dd>
    </div>
  );
  return (
    <section aria-label="Beneficio neto de hoy" className="card border-zinc-700 p-4 lg:hidden">
      <div className="flex items-baseline justify-between gap-2 text-xs text-zinc-400">
        <h2 className="text-sm font-medium text-zinc-200">Beneficio neto de hoy{store && ` · ${store.name}`}</h2>
        <span className="num shrink-0">{updatedAt}</span>
      </div>
      <div className={clsx("num mt-1 text-5xl font-semibold tracking-tight", t.profitAfterVat < 0 ? "text-red-400" : "text-white")}>{eur(t.profitAfterVat)}</div>
      <p className="mt-1 text-xs text-zinc-400">
        IVA descontado{t.fixedCosts > 0 && ` y ya restados ${eur(t.fixedCosts)} de gastos fijos del día entero`}.
      </p>
      <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-900 pt-3">
        {row("Ventas", eur(t.netCollected))}
        {row("Sin restar IVA", eur(t.profitBeforeVat))}
        {row("Ayer, día entero", eur(yesterday.profitAfterVat))}
      </dl>
      {t.incompleteOrders > 0 && (
        <p className="mt-3 text-xs text-zinc-200">
          Estimado: a {t.incompleteOrders} pedido{t.incompleteOrders > 1 ? "s" : ""} de hoy le{t.incompleteOrders > 1 ? "s" : ""} falta el coste, así que el beneficio real es menor.
        </p>
      )}
      <Link href={`/pedidos?rango=today${store ? `&tienda=${encodeURIComponent(store.id)}` : ""}`} className="btn mt-3 w-full">
        {t.orders === 0 ? "Hoy aún no hay pedidos" : `Ver ${num(t.orders)} pedido${t.orders === 1 ? "" : "s"} de hoy`}
      </Link>
    </section>
  );
}
