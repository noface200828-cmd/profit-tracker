"use client";

import { useActionState } from "react";
import clsx from "clsx";
import type { CalcSettings } from "@/lib/calc";
import { addStore, demoData, registerWebhooks, runSupplierSync, runSync, saveSettings, testConnection } from "./actions";

type Result = { ok: boolean; message: string } | undefined;

function Msg({ r }: { r: Result }) {
  if (!r) return null;
  return <p className={clsx("text-sm", r.ok ? "text-emerald-400" : "text-rose-400")}>{r.message}</p>;
}

const p100 = (n: number) => String(Math.round(n * 10000) / 100).replace(".", ",");

export function SettingsForm({ s }: { s: CalcSettings }) {
  const [r, action, pending] = useActionState(saveSettings, undefined);
  const rule = (k: string, label: string) => {
    const v = s.gatewayFeeRules[k] ?? { pct: 0, fixed: 0 };
    return (
      <div className="grid grid-cols-[1fr_5rem_5rem] items-center gap-2">
        <span className="text-sm text-zinc-300">{label}</span>
        <input name={`${k}_pct`} className="input num py-1 text-right" defaultValue={p100(v.pct)} aria-label={`${label} %`} />
        <input name={`${k}_fixed`} className="input num py-1 text-right" defaultValue={String(v.fixed).replace(".", ",")} aria-label={`${label} fijo`} />
      </div>
    );
  };
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Régimen de IVA</label>
          <select name="vatRegime" className="input" defaultValue={s.vatRegime}>
            <option value="origin">No estoy en OSS: IVA español (ES) en todas las ventas UE</option>
            <option value="oss">Estoy en OSS: IVA del país del cliente</option>
          </select>
          <p className="mt-1 text-xs text-zinc-500">Sin OSS solo vale mientras tus ventas a otros países UE no pasen de 10.000 €/año (sumando las dos tiendas). El dashboard te avisa al acercarte.</p>
        </div>
        <div>
          <label className="label">Tipos de IVA por país (%)</label>
          <input name="vatRates" className="input" defaultValue={Object.entries(s.vatRates).map(([k, v]) => `${k}=${p100(v)}`).join(" ")} />
          <p className="mt-1 text-xs text-zinc-500">Sin OSS solo se usa ES. Con OSS, el del país del cliente. Ej.: DE=19 IT=22 ES=21 AT=20 FR=20</p>
        </div>
        <div>
          <label className="label">IVA otros países UE (%)</label>
          <input name="defaultEuVatRate" className="input" defaultValue={p100(s.defaultEuVatRate)} />
          <p className="mt-1 text-xs text-zinc-500">Fuera de la UE el IVA es 0 (exportación).</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="pricesIncludeVat" defaultChecked={s.pricesIncludeVat} />
          Mis precios incluyen IVA (si Shopify no lo indica en el pedido)
        </label>
        <div>
          <label className="label">Cálculo del IVA</label>
          <select name="vatMode" className="input" defaultValue={s.vatMode}>
            <option value="computed">Calcularlo yo con el régimen de arriba (recomendado)</option>
            <option value="shopify">Usar el IVA que informa Shopify en cada pedido</option>
          </select>
        </div>
      </div>
      <div>
        <div className="label">Comisiones de pasarela si no llega la real (% + fijo €)</div>
        <div className="max-w-md space-y-2">
          {rule("shopify_payments", "Shopify Payments")}
          {rule("paypal", "PayPal")}
          {rule("default", "Otras / por defecto")}
        </div>
      </div>
      <div className="max-w-xs">
        <label className="label">Comisión de transacción Shopify (%)</label>
        <input name="shopifyTransactionFeePct" className="input" defaultValue={p100(s.shopifyTransactionFeePct)} />
        <p className="mt-1 text-xs text-zinc-500">Plan Basic: 2 % solo con pasarelas externas. Con Shopify Payments no se cobra.</p>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "Guardando…" : "Guardar ajustes"}</button>
        <Msg r={r} />
      </div>
    </form>
  );
}

function ActionButton({ action, label, fields, className = "btn" }: {
  action: (p: Result, f: FormData) => Promise<Result>;
  label: string;
  fields?: Record<string, string>;
  className?: string;
}) {
  const [r, act, pending] = useActionState(action, undefined);
  return (
    <form action={act} className="space-y-1">
      {Object.entries(fields ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className={className} disabled={pending}>{pending ? "Trabajando…" : label}</button>
      <Msg r={r} />
    </form>
  );
}

export function StoreActions({ storeId, configured }: { storeId: string; configured: boolean }) {
  if (!configured) return null;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <ActionButton action={testConnection} label="Probar conexión" fields={{ storeId }} />
      <ActionButton action={runSync} label="Importar productos" fields={{ storeId, kind: "products" }} />
      <ActionButton action={runSync} label="Importar histórico de pedidos" fields={{ storeId, kind: "orders" }} />
      <ActionButton action={runSync} label="Reconciliar últimos 3 días" fields={{ storeId, kind: "reconcile" }} />
      <ActionButton action={registerWebhooks} label="Registrar webhooks" fields={{ storeId }} />
    </div>
  );
}

export function PrintifyAction() {
  return <ActionButton action={runSupplierSync} label="Traer costes de Printify (60 días)" />;
}

export function DemoActions() {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton action={demoData} label="Cargar datos de ejemplo" fields={{ op: "seed" }} />
      <ActionButton action={demoData} label="Borrar datos de ejemplo" fields={{ op: "clear" }} className="btn text-rose-300" />
    </div>
  );
}

export function AddStoreForm() {
  const [r, action, pending] = useActionState(addStore, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <div>
        <label className="label">Nombre</label>
        <input name="name" className="input py-1.5" placeholder="Nueva tienda" />
      </div>
      <div>
        <label className="label">Clave de entorno</label>
        <input name="envKey" className="input py-1.5" placeholder="NUEVA" />
      </div>
      <button className="btn" disabled={pending}>Añadir tienda</button>
      <Msg r={r} />
    </form>
  );
}
