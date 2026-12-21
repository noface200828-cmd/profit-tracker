import Link from "next/link";
import clsx from "clsx";
import { Filters } from "@/components/filters";
import { PageHeader } from "@/components/ui";
import { readFilters, sp, type SearchParams } from "@/lib/range";
import { getStores } from "@/lib/server/data";
import { countProductsByStatus, listProducts, type ProductListItem } from "@/lib/server/products";
import { num, pct } from "@/lib/format";
import { keepParams, Money, ProductImage, StatusPill, StoreBadge } from "./parts";

const TABS = [
  { id: "activos", label: "Activos", status: "active" },
  { id: "testeados", label: "Testeados", status: "killed" },
] as const;

const VIEWS = [
  { id: "fotos", label: "Fotos" },
  { id: "tabla", label: "Tabla" },
];

type View = "con" | "sin";
const profitOf = (p: ProductListItem, v: View) => (v === "con" ? p.stats?.profitAfterVat : p.stats?.profitBeforeVat) ?? null;
const marginOf = (p: ProductListItem, v: View) => (v === "con" ? p.stats?.marginAfterVat : p.stats?.marginBeforeVat) ?? null;

/** Columnas de la tabla; todas se pueden ordenar. */
const COLUMNS: { id: string; label: string; value: (p: ProductListItem, v: View) => number | null; money?: boolean; pct?: boolean }[] = [
  { id: "unidades", label: "Uds.", value: (p) => p.stats?.units ?? null },
  { id: "ventas", label: "Ventas", value: (p) => p.stats?.netCollected ?? null, money: true },
  { id: "coste", label: "Coste", value: (p) => p.stats?.cogs ?? null, money: true },
  { id: "comisiones", label: "Comisiones", value: (p) => p.stats?.fees ?? null, money: true },
  { id: "iva", label: "IVA", value: (p) => p.stats?.vat ?? null, money: true },
  { id: "beneficio", label: "Beneficio", value: profitOf, money: true },
  { id: "unidad", label: "Por unidad", value: (p, v) => (p.stats?.units ? (profitOf(p, v) ?? 0) / p.stats.units : null), money: true },
  { id: "margen", label: "Margen", value: marginOf, pct: true },
];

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
  const table = sp(q.vista) === "tabla";
  const sort = COLUMNS.find((c) => c.id === sp(q.orden)) ?? COLUMNS.find((c) => c.id === "beneficio")!;
  const asc = sp(q.dir) === "asc";
  // Lo que no se ha vendido va siempre al final.
  const sorted = [...products].sort((a, b) => {
    const x = sort.value(a, f.view);
    const y = sort.value(b, f.view);
    if (x == null || y == null) return (x == null ? 1 : 0) - (y == null ? 1 : 0);
    return asc ? x - y : y - x;
  });
  // En el móvil solo caben dos o tres columnas: la que ordena va la primera, junto al nombre.
  const cols = [{ c: sort, className: "sm:hidden" }, ...COLUMNS.map((c) => ({ c, className: c.id === sort.id ? "max-sm:hidden" : "" }))];
  const state = { ...(table && { vista: "tabla" }), ...(sp(q.orden) && { orden: sort.id }), ...(asc && { dir: "asc" }) };

  return (
    <div className="space-y-4">
      <PageHeader title="Productos" subtitle="Lo que tienes corriendo y lo que ya has testeado. El beneficio es antes de gastos fijos.">
        <Filters stores={stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={f.view} />
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-2">
      <nav className="seg w-fit" aria-label="Pestañas de productos">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/productos?${keepParams(q, { ...state, tab: t.id })}`}
            className={t.id === tab.id ? "seg-btn-on" : "seg-btn"}
            aria-current={t.id === tab.id ? "page" : undefined}
          >
            {t.label} <span className="num ml-1 text-xs text-zinc-500">{counts[t.status]}</span>
          </Link>
        ))}
      </nav>
      <nav className="seg w-fit" aria-label="Forma de verlos">
        {VIEWS.map((v) => {
          const on = (v.id === "tabla") === table;
          return (
            <Link key={v.id} href={`/productos?${keepParams(q, { tab: tab.id, ...(v.id === "tabla" && { vista: "tabla" }) })}`} className={on ? "seg-btn-on" : "seg-btn"} aria-current={on ? "page" : undefined} scroll={false}>
              {v.label}
            </Link>
          );
        })}
      </nav>
      </div>

      {total === 0 ? (
        <Empty>Aún no hay productos. Conecta tu tienda Shopify en Ajustes.</Empty>
      ) : products.length === 0 ? (
        <Empty>{tab.status === "active" ? "No hay productos corriendo ahora mismo." : "Todavía no has matado ningún producto."}</Empty>
      ) : table ? (
        <div className="sheet">
          <table className="w-full text-sm">
            <thead className="text-xs text-zinc-500">
              <tr className="border-b border-zinc-800">
                <th className="sheet-key px-3 py-3 text-left font-medium">Producto</th>
                {cols.map(({ c, className }) => {
                  const on = c.id === sort.id;
                  return (
                    <th key={c.id + className} className={clsx("whitespace-nowrap px-3 py-3 text-right font-medium", className)} aria-sort={on ? (asc ? "ascending" : "descending") : undefined}>
                      <Link
                        href={`/productos?${keepParams(q, { tab: tab.id, vista: "tabla", orden: c.id, ...(on && !asc && { dir: "asc" }) })}`}
                        className={clsx("hover:text-white max-lg:-my-3 max-lg:inline-flex max-lg:min-h-11 max-lg:items-center", on && "font-semibold text-white")}
                        scroll={false}
                      >
                        {c.label}{on ? (asc ? " ↑" : " ↓") : ""}
                      </Link>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.id} className="border-b border-zinc-900 last:border-0 hover:bg-white/[0.02]">
                  <td className="sheet-key px-3 py-2">
                    <Link href={`/productos/detalle?${keepParams(q, { id: p.id })}`} className="flex min-h-11 w-40 items-center gap-3 hover:underline sm:w-64">
                      <ProductImage src={p.imageUrl} alt="" small className="hidden w-10 shrink-0 rounded-lg sm:block" />
                      <span className="min-w-0">
                        <span className="line-clamp-2 leading-snug text-white">{p.title}</span>
                        <span className="block text-[11px] text-zinc-500">{p.storeName}{p.stats?.missingCost && " · falta coste"}</span>
                      </span>
                    </Link>
                  </td>
                  {cols.map(({ c, className }) => {
                    const v = c.value(p, f.view);
                    const strong = c.id === "beneficio";
                    return (
                      <td key={c.id + className} className={clsx("whitespace-nowrap px-3 py-2 text-right", className, strong ? "font-semibold text-white" : "text-zinc-400")}>
                        {c.money ? <Money value={v} /> : <span className="num">{c.pct ? pct(v) : num(v)}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {sorted.map((p) => (
            <ProductCard key={p.id} p={p} view={f.view} href={`/productos/detalle?${keepParams(q, { id: p.id })}`} />
          ))}
        </div>
      )}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card p-8 text-center text-sm text-zinc-500">{children}</div>;
}

function ProductCard({ p, href, view }: { p: ProductListItem; href: string; view: View }) {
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
        <dl className="mt-auto grid grid-cols-2 sm:grid-cols-3 gap-2 border-t border-zinc-900 pt-2 text-xs">
          <div>
            <dt className="text-zinc-500">Ventas</dt>
            <dd className="font-medium text-zinc-200">
              <Money value={s?.netCollected} />
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500">Beneficio</dt>
            <dd className="font-medium text-zinc-200">
              <Money value={profitOf(p, view)} />
            </dd>
          </div>
          <div className="hidden sm:block">
            <dt className="text-zinc-500">Margen</dt>
            <dd className="num font-medium text-zinc-200">{pct(marginOf(p, view))}</dd>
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
