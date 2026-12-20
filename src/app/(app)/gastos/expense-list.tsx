"use client";

import { useState } from "react";
import { Badge } from "@/components/ui";
import { eur } from "@/lib/format";
import { deleteExpense } from "./actions";
import { ExpenseForm, type ExpenseFormValue } from "./expense-form";

const PERIOD: Record<string, string> = { monthly: "/mes", yearly: "/año", once: "puntual" };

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
    <div className="divide-y divide-zinc-800">
      {items.map((e) => (
        <div key={e.id} className="py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1 basis-full sm:basis-auto">
              <div className="font-medium">
                {e.name} {e.missingAmount && <Badge tone="amber">falta importe</Badge>}
              </div>
              <div className="text-xs text-zinc-500">
                {e.storeId ? names[e.storeId] : "Repartido entre todas"} · desde {e.startDate}
                {e.endDate && ` hasta ${e.endDate}`} · {e.category}
              </div>
            </div>
            <div className="text-right">
              <div className="num font-medium">
                {e.currency === "EUR" ? eur(e.amount ?? 0) : `${e.amount} ${e.currency}`} <span className="text-zinc-500">{PERIOD[e.period]}</span>
              </div>
              {e.period !== "once" && <div className="num text-xs text-zinc-500">{eur(e.perDay)}/día</div>}
            </div>
            <button className="btn px-2 py-1 text-xs" onClick={() => setEditing(editing === e.id ? null : e.id)}>
              {editing === e.id ? "Cerrar" : "Editar"}
            </button>
            <form action={deleteExpense}>
              <input type="hidden" name="id" value={e.id} />
              <button className="btn px-2 py-1 text-xs text-rose-300">Borrar</button>
            </form>
          </div>
          {editing === e.id && (
            <div className="mt-3 rounded-xl bg-zinc-950/60 p-3">
              <ExpenseForm value={e} stores={stores} onDone={() => setEditing(null)} />
            </div>
          )}
        </div>
      ))}
      {items.length === 0 && <p className="py-4 text-sm text-zinc-500">Sin gastos todavía.</p>}
    </div>
  );
}
