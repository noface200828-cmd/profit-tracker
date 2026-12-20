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
        <input name="amount" inputMode="decimal" className="input" defaultValue={value?.amount ?? ""} placeholder="vacío = pendiente" />
      </div>
      <div>
        <label className="label">Moneda</label>
        <select name="currency" className="input" defaultValue={value?.currency ?? "EUR"}>
          <option>EUR</option>
          <option>USD</option>
        </select>
      </div>
      <div>
        <label className="label">Periodicidad</label>
        <select name="period" className="input" defaultValue={value?.period ?? "monthly"}>
          <option value="monthly">Mensual</option>
          <option value="yearly">Anual</option>
          <option value="once">Puntual</option>
        </select>
      </div>
      <div>
        <label className="label">Tienda</label>
        <select name="storeId" className="input" defaultValue={value?.storeId ?? ""}>
          <option value="">Repartido entre todas</option>
          {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Inicio (o fecha si es puntual)</label>
        <input type="date" name="startDate" className="input" required defaultValue={value?.startDate ?? today} />
      </div>
      <div>
        <label className="label">Fin (opcional)</label>
        <input type="date" name="endDate" className="input" defaultValue={value?.endDate ?? ""} />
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
      <div>
        <label className="label">Cambio a EUR (si no es EUR)</label>
        <input name="fxRateToEur" inputMode="decimal" className="input" defaultValue={value?.fxRateToEur ?? 1} />
      </div>
      <div className="col-span-2 flex items-end gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={pending}>{pending ? "Guardando…" : value?.id ? "Guardar" : "Añadir gasto"}</button>
        {state?.error && <span className="text-sm text-rose-400">{state.error}</span>}
      </div>
    </form>
  );
}
