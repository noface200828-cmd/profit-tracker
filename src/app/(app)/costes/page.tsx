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
        title="Costes de producto"
        subtitle="Aquí pones cuánto te cuesta cada producto. Si usas Printify y está conectado, el coste real de cada pedido entra solo y esto solo se usa como respaldo."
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
          <p className="text-xs text-zinc-400">Si una variante está «sin coste» y Printify no da el coste real, sus pedidos salen con más beneficio del real. Rellénala y pulsa Guardar.</p>
        </div>
      </div>
      <CostEditor
        rows={rows}
        stores={stores.map((s) => ({ id: s.id, name: s.name }))}
        suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
        initialFilter={filter}
      />
    </div>
  );
}
