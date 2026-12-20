import { Filters } from "@/components/filters";
import { ProductTable } from "@/components/product-table";
import { Card, PageHeader } from "@/components/ui";
import { readFilters, type SearchParams } from "@/lib/range";
import { getDashboard, getStores } from "@/lib/server/data";

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const stores = await getStores();
  const f = await readFilters(searchParams, stores.map((s) => s.id));
  const { current } = await getDashboard(f.from, f.to, f.selected);
  return (
    <div className="space-y-4">
      <PageHeader title="Productos" subtitle="Beneficio y margen por producto o variante, antes de gastos fijos">
        <Filters stores={stores} store={f.store} preset={f.preset} from={f.from} to={f.to} view={f.view} />
      </PageHeader>
      <Card>
        <ProductTable products={current.byProduct} variants={current.byVariant} view={f.view} />
      </Card>
    </div>
  );
}
