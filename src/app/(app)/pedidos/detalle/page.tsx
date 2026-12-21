import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import clsx from "clsx";
import { getDb, schema } from "@/db";
import { computeOrderProfit } from "@/lib/calc";
import { Badge, Card, MobileRow, PageHeader } from "@/components/ui";
import { countryName, dayEs, eur, flag, pct } from "@/lib/format";
import { filterParams, sp, type SearchParams } from "@/lib/range";
import { getCostIndex, getSupplierTotals, rowToOrderInput } from "@/lib/server/data";
import { getCalcSettings } from "@/lib/server/settings";

const COST_NOTE: Record<string, string> = {
  supplier: "real del proveedor", manual: "el que pusiste en Costes", partial: "falta el de algún producto", missing: "sin rellenar",
};
const STATUS: Record<string, string> = {
  PAID: "pagado", PARTIALLY_REFUNDED: "reembolso parcial", REFUNDED: "reembolsado", PENDING: "pago pendiente", VOIDED: "anulado",
  AUTHORIZED: "autorizado", EXPIRED: "caducado", PARTIALLY_PAID: "pago parcial", FULFILLED: "enviado", UNFULFILLED: "sin enviar",
  SALE: "cobro", CAPTURE: "cobro", AUTHORIZATION: "autorización", REFUND: "reembolso", VOID: "anulación", SUCCESS: "correcto",
  FAILURE: "fallido", ERROR: "error", CANCELED: "cancelado", CANCELLED: "cancelado", IN_PRODUCTION: "en producción",
  SHOPIFY_PAYMENTS: "Shopify Payments", PAYPAL: "PayPal", PRINTIFY: "Printify", TEEMDROP: "Teemdrop", ALIEXPRESS: "AliExpress",
  PARTIALLY_FULFILLED: "enviado en parte", IN_PROGRESS: "en preparación", ON_HOLD: "en espera",
};
const status = (s: string | null) => (s ? (STATUS[s.toUpperCase().replace(/[ -]/g, "_")] ?? s.toLowerCase().replaceAll("_", " ")) : null);

export default async function OrderDetail({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const id = sp(q.id);
  const product = sp(q.producto);
  const filtro = sp(q.filtro);
  if (!id) notFound();
  const db = await getDb();
  const row = await db.query.orders.findFirst({ where: eq(schema.orders.id, id) });
  if (!row) notFound();
  const store = await db.query.stores.findFirst({ where: eq(schema.stores.id, row.storeId) });
  const supplier = await db.select().from(schema.supplierOrderCosts).where(eq(schema.supplierOrderCosts.orderId, id));
  const totals = await getSupplierTotals([id]);
  const settings = await getCalcSettings();
  const o = computeOrderProfit(rowToOrderInput(row, totals.get(id)), await getCostIndex(), settings);

  const steps: [string, number, string?][] = [
    ["Ventas brutas (productos + envío cobrado)", o.grossSales],
    ["− Descuentos", -o.discounts],
    ["= Cobrado al cliente", o.collected],
    ["− Reembolsos", -o.refunds],
    ["= Cobrado neto", o.netCollected],
    ["− Comisión pasarela", -o.gatewayFees, o.usedFeeFallback ? "estimada con regla % + fijo" : "real (Shopify Payments)"],
    ["− Comisión transacción Shopify", -o.shopifyFees],
    ["− Coste producto", -o.cogsProduct, COST_NOTE[o.cogsSource]],
    ["− Envío proveedor", -o.cogsShipping],
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        href={product ? `/productos/detalle?${filterParams(q, { id: product })}` : `/pedidos?${filterParams(q, filtro ? { filtro } : {})}`}
        className="back-link"
      >
        ← {product ? "Producto" : "Pedidos"}
      </Link>
      <PageHeader
        title={`${flag(o.country)} Pedido ${o.name}`}
        subtitle={[
          store?.name, dayEs(o.day), countryName(o.country), `IVA ${pct(o.vatRate)} ${o.taxesIncluded ? "incluido" : "añadido"}`,
          status(row.financialStatus), status(row.fulfillmentStatus),
        ].filter(Boolean).join(" · ")}
      />
      <div className="grid grid-cols-2 gap-3">
        <div className="card border-zinc-600 p-4">
          <div className="text-xs font-medium text-zinc-200">Beneficio IVA descontado</div>
          <div className={clsx("num text-2xl font-semibold", o.profitAfterVat < 0 && "text-red-400")}>{eur(o.profitAfterVat)}</div>
          <div className="text-xs text-zinc-400">Margen {pct(o.marginAfterVat)} sobre ingresos sin IVA</div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-medium text-zinc-400">Beneficio sin restar IVA</div>
          <div className={clsx("num text-2xl font-semibold", o.profitBeforeVat < 0 && "text-red-400")}>{eur(o.profitBeforeVat)}</div>
          <div className="text-xs text-zinc-400">Margen {pct(o.marginBeforeVat)} sobre lo cobrado</div>
        </div>
      </div>
      {o.incomplete && (
        <div className="rounded-xl border border-zinc-500 p-3 text-sm text-zinc-200">
          Beneficio estimado: falta el coste de {o.missingCostVariants.length} variante(s). <Link href="/costes?filtro=sin-coste" className="underline">Rellenar costes</Link>
        </div>
      )}
      <Card title="Cálculo paso a paso">
        <div className="text-sm">
          {steps.map(([l, v, note]) => (
            <div key={l} className="flex items-baseline justify-between gap-3 border-b border-zinc-800/60 py-1.5">
              <span className={clsx(l.startsWith("=") ? "font-medium text-zinc-200" : "text-zinc-400")}>
                {l} {note && <span className="text-xs text-zinc-500">({note})</span>}
              </span>
              <span className="num">{eur(v)}</span>
            </div>
          ))}
          <div className="flex justify-between py-1.5 font-semibold text-zinc-300">
            <span>= Beneficio sin restar IVA</span><span className="num">{eur(o.profitBeforeVat)}</span>
          </div>
          <div className="flex justify-between border-b border-zinc-800/60 py-1.5 text-zinc-400">
            <span>− IVA a liquidar ({countryName(o.country)}, {pct(o.vatRate)})</span><span className="num">{eur(-o.vat)}</span>
          </div>
          <div className="flex justify-between py-1.5 font-semibold text-white">
            <span>= Beneficio con IVA descontado</span><span className="num">{eur(o.profitAfterVat)}</span>
          </div>
        </div>
      </Card>
      <Card title="Líneas">
        <div className="divide-y divide-zinc-900 md:hidden">
          {row.lines.map((l, i) => (
            <MobileRow
              key={i}
              title={l.title}
              sub={[l.variantTitle, `${l.quantity} × ${eur(l.unitPrice)}`, l.discount > 0 ? `desc. ${eur(l.discount)}` : null, `coste ${eur(o.lines[i].cogs)}`].filter(Boolean).join(" · ")}
              badges={o.lines[i].missingCost ? <Badge tone="amber">sin coste</Badge> : null}
              value={o.lines[i].profitAfterVat}
              valueSub={`sin restar IVA ${eur(o.lines[i].profitBeforeVat)}`}
            />
          ))}
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-zinc-400">
              <tr className="border-b border-zinc-800">
                <th className="py-2 font-medium">Producto</th>
                <th className="text-right font-medium">Uds</th>
                <th className="text-right font-medium">Precio</th>
                <th className="text-right font-medium">Desc.</th>
                <th className="text-right font-medium">Coste</th>
                <th className="text-right font-medium">Benef. IVA desc.</th>
                <th className="text-right font-medium">Sin restar IVA</th>
              </tr>
            </thead>
            <tbody>
              {row.lines.map((l, i) => (
                <tr key={i} className="border-b border-zinc-900">
                  <td className="py-2">
                    {l.title} <span className="text-zinc-500">{l.variantTitle}</span>
                    {o.lines[i].missingCost && <Badge tone="amber">sin coste</Badge>}
                  </td>
                  <td className="num text-right">{l.quantity}</td>
                  <td className="num text-right">{eur(l.unitPrice)}</td>
                  <td className="num text-right">{eur(l.discount)}</td>
                  <td className="num text-right">{eur(o.lines[i].cogs)}</td>
                  <td className="num text-right">{eur(o.lines[i].profitAfterVat)}</td>
                  <td className="num text-right">{eur(o.lines[i].profitBeforeVat)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card title="Transacciones">
          {row.transactions.map((t, i) => (
            <div key={i} className="flex justify-between gap-3 py-1 text-sm">
              <span className="text-zinc-400">{status(t.kind)} · {status(t.gateway)} · {status(t.status)}</span>
              <span className="num text-right">{eur(t.amount)} <span className="text-zinc-500">(com. {t.fee == null ? "—" : eur(t.fee)})</span></span>
            </div>
          ))}
          {row.transactions.length === 0 && <p className="text-sm text-zinc-500">Sin transacciones</p>}
        </Card>
        <Card title="Reembolsos y proveedor">
          {row.refunds.map((r, i) => (
            <div key={i} className="flex justify-between gap-3 py-1 text-sm">
              <span className="text-zinc-400">Reembolso {r.createdAt.slice(0, 10)}</span>
              <span className="num text-right">{eur(r.amount)}</span>
            </div>
          ))}
          {supplier.map((s) => (
            <div key={s.id} className="flex justify-between gap-3 py-1 text-sm">
              <span className="text-zinc-400">{status(s.supplierId)} · {status(s.status)}</span>
              <span className="num text-right">{eur(s.totalEur)} <span className="text-zinc-500">(prod. {eur(s.productCost)} + envío {eur(s.shippingCost)})</span></span>
            </div>
          ))}
          {row.refunds.length === 0 && supplier.length === 0 && <p className="text-sm text-zinc-500">Nada que mostrar</p>}
        </Card>
      </div>
    </div>
  );
}
