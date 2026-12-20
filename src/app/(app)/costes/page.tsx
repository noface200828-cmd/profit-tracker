import { PageHeader } from "@/components/ui";
import { getDb, schema } from "@/db";
import { sp, type SearchParams } from "@/lib/range";
import { getCostRows } from "@/lib/server/costs";
import { getStores } from "@/lib/server/data";
import { CostEditor } from "./cost-editor";

export default async function CostsPage({ searchParams }: { searchParams: SearchParams }) {
  const filter = sp((await searchParams).filtro) ?? "";
  const db = await getDb();
  const [rows, stores, suppliers] = await Promise.all([getCostRows(), getStores(), db.select().from(schema.suppliers)]);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Costes por variante (COGS)"
        subtitle="Coste de producto + envío del proveedor por país (1ª unidad y cada adicional). Si el proveedor informa el coste real del pedido (Printify), ese manda."
      />
      <CostEditor
        rows={rows}
        stores={stores.map((s) => ({ id: s.id, name: s.name }))}
        suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
        initialFilter={filter}
      />
    </div>
  );
}
