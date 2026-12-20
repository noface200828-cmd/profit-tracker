"use client";

import { useState } from "react";
import { Badge } from "@/components/ui";
import { eur } from "@/lib/format";
import { deleteExpense } from "./actions";
import { ExpenseForm, type ExpenseFormValue } from "./expense-form";

const PERIOD: Record<string, string> = { monthly: "/mes", yearly: "/año", once: "una vez" };
const CATEGORY: Record<string, string> = { herramienta: "Herramienta", shopify: "Shopify", dominio: "Dominio", ads: "Publicidad", otros: "Otros" };

export function ExpenseList({
  items,
  stores,
}: {
  items: (ExpenseFormValue & { id: number; missingAmount: boolean; perDay: number })[];
  stores: { id: string; name: string }[];
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const names = Object.fromEntries(stores.map((s) => [s.id, s.name]));
  return (
    <div className="divide-y divide-zinc-900">
      {items.map((e) => (
        <div key={e.id} className="py-3 first:pt-0 last:pb-0">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 font-medium text-white">
                <span className="truncate">{e.name}</span>
                {e.missingAmount && <Badge tone="amber">falta importe</Badge>}
              </div>
              <div className="mt-0.5 text-xs text-zinc-500">
                {CATEGORY[e.category] ?? e.category} · {e.storeId ? names[e.storeId] : "Todas las tiendas"} · desde {e.startDate}
                {e.endDate && ` hasta ${e.endDate}`}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="num font-semibold text-white">
                {e.currency === "EUR" ? eur(e.amount ?? 0) : `${e.amount} ${e.currency}`}
                <span className="ml-1 text-xs font-normal text-zinc-500">{PERIOD[e.period]}</span>
              </div>
              {e.period !== "once" && <div className="num text-xs text-zinc-500">{eur(e.perDay * 30.44)}/mes · {eur(e.perDay)}/día</div>}
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <button className="btn px-2.5 py-1 text-xs" onClick={() => setEditing(editing === e.id ? null : e.id)}>
              {editing === e.id ? "Cerrar" : "Editar"}
            </button>
            <form action={deleteExpense}>
              <input type="hidden" name="id" value={e.id} />
              <button className="btn px-2.5 py-1 text-xs text-zinc-400 hover:text-white">Borrar</button>
            </form>
          </div>
          {editing === e.id && (
            <div className="mt-3 rounded-xl border border-zinc-900 bg-black p-3">
              <ExpenseForm value={e} stores={stores} onDone={() => setEditing(null)} />
            </div>
          )}
        </div>
      ))}
      {items.length === 0 && <p className="py-4 text-sm text-zinc-500">Sin gastos todavía.</p>}
    </div>
  );
}
