import Link from "next/link";
import { notFound } from "next/navigation";
import clsx from "clsx";
import { Filters } from "@/components/filters";
import { Card, MobileRow } from "@/components/ui";
import { dayEs, countryName, eur, flag, num, pct } from "@/lib/format";
import { readFilters, sp, type SearchParams } from "@/lib/range";
import { getStores } from "@/lib/server/data";
import { getProductDetail } from "@/lib/server/products";
import { keepParams, Money, ProductImage, StatusPill, StoreBadge } from "../parts";
import { StatusButton } from "../status-button";

export default async function ProductDetailPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const id = sp(q.id);
  if (!id) notFound();
  const stores = await getStores();
  const f = await readFilters(Promise.resolve(q), stores.map((s) => s.id));
  // La ficha siempre calcula con la tienda del producto; el selector de tienda no le afecta.
  const d = await getProductDetail(id, f.from, f.to);
  if (!d) notFound();
  const { product: p, variants, orders } = d;
  const s = p.stats;
  const backTab = p.status === "active" ? "activos" : "testeados";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <Link href={`/productos?${keepParams(q, { tab: backTab })}`} className="back-link">
          ← Productos
        </Link>
        <Filters stores={stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={f.view} />
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,320px)_1fr]">
        <div className="card mx-auto w-full max-w-[240px] overflow-hidden md:max-w-none">
          <ProductImage src={p.imageUrl} alt={p.title} className={clsx(p.status === "killed" && "opacity-60 grayscale")} />
        </div>
        <div className="flex flex-col gap-4">
          <div className="space-y-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{p.title}</h1>
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={p.status} />
              <StoreBadge name={p.storeName} />
              <span className="text-xs text-zinc-500">
                {p.variantCount > 0 ? `${p.variantCount} variante${p.variantCount === 1 ? "" : "s"}` : null}
                {p.testedFrom ? ` · testeado desde ${p.testedFrom}` : null}
                {p.status === "killed" && p.killedAt ? ` · muerto el ${p.killedAt}` : null}
                {p.trackStatus == null ? " · estado según Shopify" : null}
              </span>
            </div>
            <StatusButton id={p.id} status={p.status} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <ProfitBox label="Beneficio IVA descontado" value={s?.profitAfterVat} highlight={f.view === "con"} />
            <ProfitBox label="Beneficio sin restar IVA" value={s?.profitBeforeVat} highlight={f.view === "sin"} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Pedidos" value={s ? num(s.orders) : "—"} />
            <Stat label="Unidades" value={s ? num(s.units) : "—"} />
            <Stat label="Ventas cobradas" value={eur(s?.netCollected)} />
            <Stat label="IVA" value={eur(s?.vat)} />
            <Stat label="Coste y envío" value={eur(s?.cogs)} />
            <Stat label="Margen" value={pct(f.view === "con" ? s?.marginAfterVat : s?.marginBeforeVat)} hint={f.view === "con" ? "sobre ventas sin IVA" : "sobre ventas"} />
          </div>
          {s?.missingCost && (
            <p className="text-xs text-zinc-400">
              Falta el coste de alguna variante: el beneficio está inflado.{" "}
              <Link href="/costes?filtro=sin-coste" className="underline hover:text-white">Rellenar costes</Link>
            </p>
          )}
        </div>
      </div>

      <Card title="Variantes">
        {variants.length === 0 ? (
          <p className="text-sm text-zinc-500">Este producto no tiene variantes registradas.</p>
        ) : (
          <>
          <div className="divide-y divide-zinc-900 md:hidden">
            {variants.map((v) => (
              <MobileRow
                key={v.key}
                title={v.title}
                sub={[v.price != null ? eur(v.price) : null, `${v.stats ? num(v.stats.units) : 0} ud.`, `ventas ${eur(v.stats?.netCollected)}`, v.deleted ? "borrada en Shopify" : null].filter(Boolean).join(" · ")}
                value={v.stats?.profitAfterVat}
                valueSub={`sin restar IVA ${eur(v.stats?.profitBeforeVat)}`}
              />
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-zinc-900 text-left text-xs text-zinc-500">
                  <th className="px-3 py-2 font-medium sm:pl-0">Variante</th>
                  <th className="px-3 py-2 text-right font-medium">Unidades</th>
                  <th className="px-3 py-2 text-right font-medium">Ventas</th>
                  <th className="px-3 py-2 text-right font-medium">Benef. IVA desc.</th>
                  <th className="px-3 py-2 text-right font-medium sm:pr-0">Benef. sin restar IVA</th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v) => (
                  <tr key={v.key} className="border-b border-zinc-900/60 last:border-0">
                    <td className="px-3 py-2 sm:pl-0">
                      <div className="text-zinc-200">{v.title}</div>
                      <div className="text-[11px] text-zinc-500">
                        {[v.sku, v.price != null ? eur(v.price) : null, v.deleted ? "borrada en Shopify" : null].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td className="num px-3 py-2 text-right">{v.stats ? num(v.stats.units) : "—"}</td>
                    <td className="px-3 py-2 text-right"><Money value={v.stats?.netCollected} /></td>
                    <td className="px-3 py-2 text-right"><Money value={v.stats?.profitAfterVat} /></td>
                    <td className="px-3 py-2 text-right sm:pr-0"><Money value={v.stats?.profitBeforeVat} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>

      <Card title={`Pedidos (${orders.length})`}>
        {orders.length === 0 ? (
          <p className="text-sm text-zinc-500">No hay pedidos con este producto en el rango elegido.</p>
        ) : (
          <>
          <div className="divide-y divide-zinc-900 md:hidden">
            {orders.map((o) => (
              <MobileRow
                key={o.orderId}
                href={`/pedidos/detalle?id=${encodeURIComponent(o.orderId)}`}
                title={`${flag(o.country)} ${o.name}`}
                sub={`${o.day.slice(8, 10)}/${o.day.slice(5, 7)} · ${num(o.units)} ud. · ventas ${eur(o.netCollected)}${o.missingCost ? " · sin coste" : ""}`}
                value={o.profitAfterVat}
                valueSub={`sin restar IVA ${eur(o.profitBeforeVat)}`}
              />
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-zinc-900 text-left text-xs text-zinc-500">
                  <th className="px-3 py-2 font-medium sm:pl-0">Fecha</th>
                  <th className="px-3 py-2 font-medium">Pedido</th>
                  <th className="px-3 py-2 font-medium">País</th>
                  <th className="px-3 py-2 text-right font-medium">Ud.</th>
                  <th className="px-3 py-2 text-right font-medium">Ventas</th>
                  <th className="px-3 py-2 text-right font-medium">Benef. IVA desc.</th>
                  <th className="px-3 py-2 text-right font-medium sm:pr-0">Sin restar IVA</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.orderId} className="border-b border-zinc-900/60 last:border-0">
                    <td className="num whitespace-nowrap px-3 py-2 text-zinc-400 sm:pl-0">{dayEs(o.day)}</td>
                    <td className="px-3 py-2">
                      <Link href={`/pedidos/detalle?${keepParams(q, { id: o.orderId, producto: p.id })}`} className="text-white hover:underline">
                        {o.name}
                      </Link>
                      {o.missingCost && <span className="ml-1 text-[11px] text-zinc-500">sin coste</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-zinc-300">
                      {o.country ? `${flag(o.country)} ${countryName(o.country)}` : "—"}
                    </td>
                    <td className="num px-3 py-2 text-right">{num(o.units)}</td>
                    <td className="px-3 py-2 text-right"><Money value={o.netCollected} /></td>
                    <td className="px-3 py-2 text-right"><Money value={o.profitAfterVat} /></td>
                    <td className="px-3 py-2 text-right sm:pr-0"><Money value={o.profitBeforeVat} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
    </div>
  );
}

function ProfitBox({ label, value, highlight }: { label: string; value: number | null | undefined; highlight?: boolean }) {
  return (
    <div className={clsx("card p-3 sm:p-4", highlight && "border-white/80")}>
      <div className="text-[11px] font-medium text-zinc-400">{label}</div>
      <Money value={value} className="mt-1 block text-xl font-semibold sm:text-2xl" />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-3">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="num mt-0.5 text-base font-semibold">{value}</div>
      {hint && <div className="text-[11px] text-zinc-600">{hint}</div>}
    </div>
  );
}
