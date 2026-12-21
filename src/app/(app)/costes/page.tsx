import { PageHeader } from "@/components/ui";
import { getDb, schema } from "@/db";
import { sp, todayMadrid, type SearchParams } from "@/lib/range";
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
        title="Costes de producto"
        subtitle="Aquí pones cuánto te cuesta cada producto. Lo que pone «Printify automático» no hace falta rellenarlo: su coste real entra solo con cada pedido."
      />
      <div className="card grid gap-3 p-3 text-sm sm:grid-cols-3 sm:p-4">
        <div>
          <div className="font-medium text-white">Coste producto y manipulación</div>
          <p className="text-xs text-zinc-400">Lo que te cobra el proveedor por fabricar una unidad, más cualquier extra fijo por unidad (embalaje, etc.).</p>
        </div>
        <div>
          <div className="font-medium text-white">Envío: 1ª unidad / cada unidad extra</div>
          <p className="text-xs text-zinc-400">Lo que te cobra el proveedor por enviar. La 1ª taza de un pedido suele costar más; las siguientes del mismo pedido, menos.</p>
        </div>
        <div>
          <div className="font-medium text-white">Sin coste = beneficio inflado</div>
          <p className="text-xs text-zinc-400">Mientras una variante esté «sin coste», sus pedidos salen con más beneficio del real. Las que ya has vendido salen las primeras: rellénalas y pulsa Guardar.</p>
        </div>
      </div>
      <CostEditor
        rows={rows}
        stores={stores.map((s) => ({ id: s.id, name: s.name }))}
        suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
        initialFilter={filter}
        today={todayMadrid()}
      />
    </div>
  );
}
