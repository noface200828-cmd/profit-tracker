import Link from "next/link";
import clsx from "clsx";
import { Filters } from "@/components/filters";
import { PageHeader } from "@/components/ui";
import { readFilters, sp, type SearchParams } from "@/lib/range";
import { getStores } from "@/lib/server/data";
import { countProductsByStatus, listProducts, type ProductListItem } from "@/lib/server/products";
import { keepParams, Money, ProductImage, StatusPill, StoreBadge } from "./parts";

const TABS = [
  { id: "activos", label: "Activos", status: "active" },
  { id: "testeados", label: "Testeados", status: "killed" },
] as const;

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const stores = await getStores();
  const f = await readFilters(Promise.resolve(q), stores.map((s) => s.id));
  const tab = TABS.find((t) => t.id === sp(q.tab)) ?? TABS[0];
  const [products, counts] = await Promise.all([
    listProducts({ from: f.from, to: f.to, storeIds: f.selected, status: tab.status }),
    countProductsByStatus(f.selected),
  ]);
  const total = counts.active + counts.killed;

  return (
    <div className="space-y-4">
      <PageHeader title="Productos" subtitle="Lo que tienes corriendo y lo que ya has testeado. Ventas y beneficio (IVA descontado) del rango elegido.">
        <Filters stores={stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={f.view} />
      </PageHeader>

      <nav className="seg w-fit" aria-label="Pestañas de productos">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/productos?${keepParams(q, { tab: t.id })}`}
            className={t.id === tab.id ? "seg-btn-on" : "seg-btn"}
            aria-current={t.id === tab.id ? "page" : undefined}
          >
            {t.label} <span className="num ml-1 text-xs text-zinc-500">{counts[t.status]}</span>
          </Link>
        ))}
      </nav>

      {total === 0 ? (
        <Empty>Aún no hay productos. Conecta tu tienda Shopify en Ajustes.</Empty>
      ) : products.length === 0 ? (
        <Empty>{tab.status === "active" ? "No hay productos corriendo ahora mismo." : "Todavía no has matado ningún producto."}</Empty>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} p={p} href={`/productos/detalle?${keepParams(q, { id: p.id })}`} />
          ))}
        </div>
      )}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card p-8 text-center text-sm text-zinc-500">{children}</div>;
}

function ProductCard({ p, href }: { p: ProductListItem; href: string }) {
  const s = p.stats;
  return (
    <Link href={href} className="card group flex flex-col overflow-hidden transition hover:border-zinc-700">
      <ProductImage src={p.imageUrl} alt={p.title} className={clsx(p.status === "killed" && "opacity-60 grayscale")} />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="line-clamp-2 text-sm font-medium leading-snug text-white">{p.title}</div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusPill status={p.status} />
          <StoreBadge name={p.storeName} />
        </div>
        <dl className="mt-auto grid grid-cols-2 gap-2 border-t border-zinc-900 pt-2 text-xs">
          <div>
            <dt className="text-zinc-500">Ventas</dt>
            <dd className="font-medium text-zinc-200">
              <Money value={s?.netCollected} />
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">Beneficio</dt>
            <dd className="font-medium text-zinc-200">
              <Money value={s?.profitAfterVat} />
            </dd>
          </div>
        </dl>
        <div className="text-[11px] text-zinc-500">
          {s ? `${s.units} ud. · ${s.orders} pedido${s.orders === 1 ? "" : "s"}` : "Sin ventas en el rango"}
          {s?.missingCost && " · falta coste"}
        </div>
      </div>
    </Link>
  );
}
