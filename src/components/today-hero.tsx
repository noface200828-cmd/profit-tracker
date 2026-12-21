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
  store,
  goal,
}: {
  today: Totals;
  /** null = ayer no cuenta (anterior a «Contar desde»). */
  yesterday: Totals | null;
  orders: SkyOrder[];
  /** Minuto actual del día en Madrid. */
  now: number;
  /** Tienda elegida en los filtros; null = todas. */
  store: { id: string; name: string } | null;
  /** Meta de hoy. */
  goal?: React.ReactNode;
}) {
  const t = today;
  const { whole, rest } = eurParts(t.profitAfterVat);
  const loss = t.profitAfterVat < 0;
  const digits = whole.replace(/^[-−]/, "");
  // Ancho aproximado en cifras: el punto de millar ocupa media, el signo algo más de una y los decimales van al 40 %.
  const width = digits.replace(/\D/g, "").length + digits.replace(/\d/g, "").length * 0.5 + (loss ? 1.12 : 0) + 1.5;
  const sky = layoutSky(orders);
  const strong = (n: number) => <span className="num whitespace-nowrap text-white">{eur(n)}</span>;
  const stat = (label: string, value: number) => (
    <div>
      <dt className="text-[0.8125rem] leading-4 text-zinc-400">{label}</dt>
      <dd className={clsx("num mt-1 whitespace-nowrap text-[clamp(0.875rem,4.3vw,1.0625rem)] font-semibold leading-5 tracking-[-0.02em]", value < 0 ? "text-red-400" : "text-white")}>{eur(value)}</dd>
    </div>
  );
  return (
    <section aria-label="Beneficio neto de hoy" className="mb-12 grid lg:grid-cols-2 lg:grid-rows-[1fr_auto] lg:gap-x-12">
      <div className="@container min-w-0 lg:self-end">
        <h2 className="text-[1.0625rem] font-medium leading-6 text-zinc-200">
          Beneficio neto de hoy{store && ` en ${store.name}`}
        </h2>
        <div
          className={clsx("num mb-3.5 mt-2.5 flex items-baseline whitespace-nowrap font-semibold leading-[0.8] tracking-[-0.055em]", loss ? "text-red-400" : "text-white")}
          style={{ fontSize: `min(10rem, ${(100 / (width * 0.6)).toFixed(2)}cqi)` }}
          aria-label={eur(t.profitAfterVat)}
        >
          {/* El signo, separado: con el espaciado tan cerrado se pegaba a la cifra */}
          {loss && <span aria-hidden className="mr-[0.05em]">−</span>}
          <span aria-hidden>{digits}</span>
          <span aria-hidden className="ml-[0.07em] text-[0.4em] tracking-[-0.03em]">{rest}</span>
        </div>
        <p className="text-pretty text-[0.9375rem] leading-[1.3125rem] text-zinc-400">
          {t.orders > 0 ? (
            <>
              Los pedidos dejan {strong(t.contributionAfterVat)} con el IVA descontado y hoy {t.fixedCosts > 0 ? <>hay {strong(t.fixedCosts)} de gastos fijos.</> : "no hay gastos fijos."}
            </>
          ) : t.fixedCosts > 0 ? (
            <>Por ahora solo cuentan los gastos fijos del día, {strong(t.fixedCosts)}.</>
          ) : (
            "Todavía no hay ventas ni gastos fijos que contar."
          )}
        </p>
        {t.incompleteOrders > 0 && (
          <p className="mt-2 text-pretty text-[0.9375rem] leading-[1.3125rem] text-zinc-200">
            Es una estimación: falta el coste de {t.incompleteOrders === 1 ? "1 pedido" : `${t.incompleteOrders} pedidos`} (estrella hueca), así que el beneficio real es menor.{" "}
            <Link href="/costes?filtro=sin-coste" className="underline decoration-zinc-600 underline-offset-4 hover:decoration-white">Rellenar costes</Link>
          </p>
        )}
      </div>

      <div className="mt-1 min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <TodaySky stars={sky.stars} horizon={sky.horizon} now={now} query={`rango=today${store ? `&tienda=${encodeURIComponent(store.id)}` : ""}`} />
      </div>

      <div>
      <dl className="mt-5 grid grid-cols-3 gap-3 lg:mt-8">
        {stat("Ventas", t.netCollected)}
        {stat("Sin restar IVA", t.profitBeforeVat)}
        {yesterday && stat("Ayer completo", yesterday.profitAfterVat)}
      </dl>
      {goal && <div className="mt-7">{goal}</div>}
      </div>
    </section>
  );
}
