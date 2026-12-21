import Papa from "papaparse";
import { getReport, ROWS } from "@/lib/server/report";

export const dynamic = "force-dynamic";

/** Formato que abren bien Excel y Numbers en español: «;» como separador, coma decimal y BOM para los acentos. */
const n = (v: number | null, digits = 2) => (v == null ? "" : (Math.abs(v) < 0.005 && digits === 2 ? 0 : v).toFixed(digits).replace(".", ","));
/** Un texto que empieza por = + - @ se ejecutaría como fórmula al abrirlo en Excel. */
const text = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

export async function GET(req: Request) {
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const r = await getReport(Promise.resolve(q));
  const orders = q.tipo === "pedidos";
  const names = new Map(r.stores.map((s) => [s.id, s.name]));

  const rows: string[][] = orders
    ? [
        ["pedido", "fecha", "tienda", "pais", "unidades", "cobrado", "reembolsos", "iva", "comisiones", "coste_producto", "envio_proveedor", "beneficio_iva_descontado", "beneficio_sin_restar_iva", "falta_coste"],
        ...r.orders.map((o) => [
          text(o.name), o.day, text(names.get(o.storeId) ?? o.storeId), o.country ?? "", String(o.units), n(o.netCollected), n(o.refunds), n(o.vat),
          n(o.gatewayFees + o.shopifyFees), n(o.cogsProduct), n(o.cogsShipping), n(o.profitAfterVat), n(o.profitBeforeVat), o.incomplete ? "si" : "",
        ]),
      ]
    : [
        ["concepto", "total", ...r.periods.map((p) => (p.from === p.to ? p.from : `${p.from} a ${p.to}`))],
        ...ROWS.map((row) => {
          const cell = (v: number | null) => (row.kind === "count" ? n(v, 0) : row.kind === "pct" ? n(v, 4) : n(v));
          return [row.label, cell(row.value(r.total)), ...r.periods.map((p) => cell(row.value(p.totals)))];
        }),
      ];

  return new Response("\ufeff" + Papa.unparse(rows, { delimiter: ";" }), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${orders ? "pedidos" : "informe"}-${r.from}_${r.to}.csv"`,
    },
  });
}
