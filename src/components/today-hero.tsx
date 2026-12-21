import Link from "next/link";
import clsx from "clsx";
import { TodaySky } from "@/components/today-sky";
import type { Totals } from "@/lib/calc";
import { eur, eurParts } from "@/lib/format";
import { layoutSky, type SkyOrder } from "@/lib/sky";

/**
 * Portada: el beneficio neto de hoy (elijas el periodo que elijas en los filtros de abajo) y el cielo
 * del día. La cifra va en el HTML del servidor, sin animar: se lee antes de que aparezca nada más.
 */
export function TodayHero({
  today,
  yesterday,
  orders,
  now,
  updatedAt,
  store,
}: {
  today: Totals;
  yesterday: Totals;
  orders: SkyOrder[];
  /** Minuto actual del día en Madrid. */
  now: number;
  updatedAt: string;
  /** Tienda elegida en los filtros; null = todas. */
  store: { id: string; name: string } | null;
}) {
  const t = today;
  const { whole, rest } = eurParts(t.profitAfterVat);
  // La cifra llena el ancho disponible sin partirse, tenga las que tenga.
  const chars = whole.length + rest.length * 0.42;
  const sky = layoutSky(orders);
  const stat = (label: string, value: number) => (
    <div>
      <dt className="text-xs text-zinc-400">{label}</dt>
      <dd className={clsx("num mt-0.5 text-sm font-semibold sm:text-base", value < 0 ? "text-red-400" : "text-white")}>{eur(value)}</dd>
    </div>
  );
  return (
    <section aria-label="Beneficio neto de hoy" className="mb-10 grid gap-6 lg:mb-12 lg:grid-cols-2 lg:items-end lg:gap-12">
      <div className="@container min-w-0">
        <h2 className="flex items-baseline justify-between gap-3 text-base font-medium text-zinc-200">
          <span>Beneficio neto de hoy{store && ` en ${store.name}`}</span>
          <span className="num text-xs font-normal text-zinc-400">{updatedAt}</span>
        </h2>
        <div
          className={clsx("num my-3 flex items-baseline whitespace-nowrap font-semibold leading-[0.95] tracking-[-0.04em]", t.profitAfterVat < 0 ? "text-red-400" : "text-white")}
          style={{ fontSize: `min(11rem, ${(100 / (chars * 0.58)).toFixed(2)}cqi)` }}
          aria-label={eur(t.profitAfterVat)}
        >
          {/* El signo, separado: con el espaciado tan cerrado se pegaba a la cifra */}
          {t.profitAfterVat < 0 && <span aria-hidden className="mr-[0.06em]">−</span>}
          <span aria-hidden>{whole.replace(/^[-−]/, "")}</span>
          <span aria-hidden className="ml-[0.06em] text-[0.42em] tracking-[-0.03em]">{rest}</span>
        </div>
        <p className="text-sm text-zinc-400">
          Con el IVA descontado{t.fixedCosts > 0 && ` y ${eur(t.fixedCosts)} de gastos fijos del día entero ya restados`}.
        </p>
        {t.incompleteOrders > 0 && (
          <p className="mt-2 text-sm text-zinc-200">
            Es una estimación: falta el coste de {t.incompleteOrders === 1 ? "1 pedido" : `${t.incompleteOrders} pedidos`} (estrella hueca), así que el beneficio real es menor.
          </p>
        )}
        <dl className="mt-5 grid grid-cols-3 gap-3">
          {stat("Ventas", t.netCollected)}
          {stat("Sin restar IVA", t.profitBeforeVat)}
          {stat("Ayer completo", yesterday.profitAfterVat)}
        </dl>
      </div>

      <div className="min-w-0">
        <TodaySky stars={sky.stars} horizon={sky.horizon} now={now} />
        {t.orders > 0 && (
          <div className="mt-2 flex items-center justify-between gap-4">
            <p className="text-xs leading-snug text-zinc-400">Cuanto más alta la estrella, más beneficio dejó el pedido.</p>
            <Link href={`/pedidos?rango=today${store ? `&tienda=${encodeURIComponent(store.id)}` : ""}`} className="flex min-h-11 shrink-0 items-center text-sm font-medium text-white underline decoration-zinc-600 underline-offset-4 hover:decoration-white">
              {t.orders === 1 ? "Ver el pedido" : `Ver los ${t.orders} pedidos`}
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
