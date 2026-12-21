"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveExpense } from "./actions";

export interface ExpenseFormValue {
  id?: number;
  name: string;
  category: string;
  amount: number | null;
  currency: string;
  fxRateToEur: number;
  period: string;
  startDate: string;
  endDate: string | null;
  storeId: string | null;
}

export function ExpenseForm({
  value,
  stores,
  onDone,
}: {
  value?: ExpenseFormValue;
  stores: { id: string; name: string }[];
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState(saveExpense, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      if (!value?.id) ref.current?.reset();
      onDone?.();
    }
  }, [state, value?.id, onDone]);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form ref={ref} action={action} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {value?.id && <input type="hidden" name="id" value={value.id} />}
      <div className="col-span-2">
        <label className="label">Nombre</label>
        <input name="name" className="input" required defaultValue={value?.name} placeholder="p. ej. Higgsfield" />
      </div>
      <div>
        <label className="label">Importe</label>
        <input name="amount" inputMode="decimal" className="input num" defaultValue={value?.amount ?? ""} placeholder="vacío = pendiente" />
      </div>
      <div>
        <label className="label">Moneda</label>
        <select name="currency" className="input" defaultValue={value?.currency ?? "EUR"}>
          <option>EUR</option>
          <option>USD</option>
        </select>
      </div>
      <div>
        <label className="label">Cada cuánto</label>
        <select name="period" className="input" defaultValue={value?.period ?? "monthly"}>
          <option value="monthly">Mensual</option>
          <option value="yearly">Anual</option>
          <option value="once">Una vez</option>
        </select>
      </div>
      <div>
        <label className="label">Categoría</label>
        <select name="category" className="input" defaultValue={value?.category ?? "herramienta"}>
          <option value="herramienta">Herramienta</option>
          <option value="shopify">Shopify (plan/apps)</option>
          <option value="dominio">Dominio</option>
          <option value="ads">Publicidad</option>
          <option value="otros">Otros</option>
        </select>
      </div>
      <div className="col-span-2">
        <label className="label">Tienda</label>
        <select name="storeId" className="input" defaultValue={value?.storeId ?? ""}>
          <option value="">Repartido entre todas</option>
          {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Desde</label>
        <input type="date" name="startDate" className="input" required defaultValue={value?.startDate ?? today} />
      </div>
      <div>
        <label className="label">Hasta (opcional)</label>
        <input type="date" name="endDate" className="input" defaultValue={value?.endDate ?? ""} />
      </div>
      <div className="col-span-2">
        <label className="label">Cambio a EUR</label>
        <input name="fxRateToEur" inputMode="decimal" className="input num" defaultValue={value && value.currency !== "EUR" ? value.fxRateToEur : ""} placeholder="automático" />
        <p className="mt-1 text-[11px] text-zinc-500">Si no pagas en euros, déjalo vacío y uso el cambio de hoy del BCE. Si es puntual, «Desde» es el día del pago.</p>
      </div>
      <div className="col-span-2 flex flex-col gap-2 sm:col-span-4 sm:flex-row sm:items-center">
        <button className="btn-primary w-full sm:w-auto" disabled={pending}>{pending ? "Guardando…" : value?.id ? "Guardar cambios" : "Añadir gasto"}</button>
        {state?.error && <span className="text-sm text-red-400">{state.error}</span>}
      </div>
    </form>
  );
}
