import Papa from "papaparse";
import { CSV_HEADERS, getCostRows } from "@/lib/server/costs";

export const dynamic = "force-dynamic";

/** Exporta los costes actuales en CSV (separador ; y coma decimal, para Excel en español). */
export async function GET() {
  const rows = await getCostRows();
  const n = (x: number | undefined) => (x == null ? "" : String(x).replace(".", ","));
  const data = rows.map((r) => {
    const c = r.current;
    const s = c?.shipping ?? {};
    return [
      r.storeName, r.productTitle, r.variantTitle, r.sku ?? "", r.variantId, r.supplierId ?? "", c?.effectiveFrom ?? "",
      n(c?.productCost), n(c?.handlingCost),
      n(s.DE?.first), n(s.DE?.additional), n(s.IT?.first), n(s.IT?.additional), n(s.REST?.first), n(s.REST?.additional),
    ];
  });
  const csv = "\ufeff" + Papa.unparse({ fields: CSV_HEADERS, data }, { delimiter: ";" });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="costes-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
