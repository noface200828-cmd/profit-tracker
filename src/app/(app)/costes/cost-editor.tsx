"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import clsx from "clsx";
import { Download, Upload } from "lucide-react";
import type { CostRow } from "@/lib/server/costs";
import { importCostsCsv, saveCosts } from "./actions";

type Draft = {
  productCost: string;
  handlingCost: string;
  DE_f: string;
  DE_a: string;
  IT_f: string;
  IT_a: string;
  REST_f: string;
  REST_a: string;
  supplierId: string;
};

const FIELDS: { k: keyof Draft; label: string; group?: string }[] = [
  { k: "productCost", label: "Producto" },
  { k: "handlingCost", label: "Manip." },
  { k: "DE_f", label: "1ª", group: "Envío DE" },
  { k: "DE_a", label: "+1", group: "Envío DE" },
  { k: "IT_f", label: "1ª", group: "Envío IT" },
  { k: "IT_a", label: "+1", group: "Envío IT" },
  { k: "REST_f", label: "1ª", group: "Envío resto" },
  { k: "REST_a", label: "+1", group: "Envío resto" },
];

const s = (n: number | undefined) => (n == null ? "" : String(n).replace(".", ","));
const toDraft = (r: CostRow): Draft => {
  const c = r.current;
  return {
    productCost: s(c?.productCost),
    handlingCost: s(c?.handlingCost),
    DE_f: s(c?.shipping.DE?.first),
    DE_a: s(c?.shipping.DE?.additional),
    IT_f: s(c?.shipping.IT?.first),
    IT_a: s(c?.shipping.IT?.additional),
    REST_f: s(c?.shipping.REST?.first),
    REST_a: s(c?.shipping.REST?.additional),
    supplierId: r.supplierId ?? "",
  };
};
const parse = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

export function CostEditor({
  rows,
  suppliers,
  stores,
  initialFilter,
}: {
  rows: CostRow[];
  suppliers: { id: string; name: string }[];
  stores: { id: string; name: string }[];
  initialFilter: string;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(rows.map((r) => [r.variantId, toDraft(r)])));
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [store, setStore] = useState("todas");
  const [onlyMissing, setOnlyMissing] = useState(initialFilter === "sin-coste");
  const today = new Date().toISOString().slice(0, 10);
  const [effective, setEffective] = useState(today);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, start] = useTransition();
  const [imp, importAction, importing] = useActionState(importCostsCsv, undefined);

  const visible = useMemo(
    () =>
      rows.filter(
        (r) =>
          (store === "todas" || r.storeId === store) &&
          (!onlyMissing || !r.current) &&
          `${r.productTitle} ${r.variantTitle} ${r.sku ?? ""}`.toLowerCase().includes(q.toLowerCase()),
      ),
    [rows, store, onlyMissing, q],
  );
  const missingCount = rows.filter((r) => !r.current).length;

  const set = (id: string, k: keyof Draft, v: string) => {
    setDrafts((d) => ({ ...d, [id]: { ...d[id], [k]: v } }));
    setDirty((d) => new Set(d).add(id));
  };

  /** Copia los envíos de la fila a todas las visibles del mismo proveedor (útil para tazas de Printify). */
  const copyShipping = (from: CostRow) => {
    const src = drafts[from.variantId];
    setDrafts((d) => {
      const next = { ...d };
      for (const r of visible)
        if (r.variantId !== from.variantId && (d[r.variantId].supplierId || "") === (src.supplierId || ""))
          next[r.variantId] = { ...d[r.variantId], DE_f: src.DE_f, DE_a: src.DE_a, IT_f: src.IT_f, IT_a: src.IT_a, REST_f: src.REST_f, REST_a: src.REST_a };
      return next;
    });
    setDirty((d) => {
      const n = new Set(d);
      for (const r of visible) if ((drafts[r.variantId].supplierId || "") === (src.supplierId || "")) n.add(r.variantId);
      return n;
    });
  };

  const save = () => {
    const items = [...dirty].map((id) => {
      const d = drafts[id];
      const row = rows.find((r) => r.variantId === id)!;
      const shipping: Record<string, { first: number; additional: number }> = {};
      for (const k of ["DE", "IT", "REST"] as const) {
        const f = parse(d[`${k}_f`]);
        const a = parse(d[`${k}_a`]);
        if (f != null) shipping[k] = { first: f, additional: a ?? f };
      }
      return {
        variantId: id,
        // Primer coste de una variante: vale para todo su histórico.
        effectiveFrom: row.current ? effective : "2000-01-01",
        productCost: parse(d.productCost) ?? NaN,
        handlingCost: parse(d.handlingCost) ?? 0,
        shipping,
        supplierId: d.supplierId || null,
      };
    });
    const bad = items.filter((i) => !Number.isFinite(i.productCost));
    if (bad.length) {
      setMsg({ ok: false, text: `Falta el coste de producto en ${bad.length} fila(s) modificada(s).` });
      return;
    }
    start(async () => {
      const r = await saveCosts(items);
      setMsg(r.ok ? { ok: true, text: `Guardadas ${r.saved} variantes.` } : { ok: false, text: r.error ?? "Error" });
      if (r.ok) setDirty(new Set());
    });
  };

  return (
    <div className="space-y-3">
      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div>
          <label className="label">Buscar</label>
          <input className="input py-1.5" placeholder="Producto, variante o SKU" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div>
          <label className="label">Tienda</label>
          <select className="input py-1.5" value={store} onChange={(e) => setStore(e.target.value)}>
            <option value="todas">Todas</option>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm text-zinc-300">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
          Solo sin coste ({missingCount})
        </label>
        <div>
          <label className="label" title="Si cambias un coste existente, se guarda como nuevo registro del historial a partir de esta fecha. Los pedidos anteriores mantienen el coste antiguo.">
            Nuevos costes vigentes desde ⓘ
          </label>
          <input type="date" className="input py-1.5" value={effective} onChange={(e) => setEffective(e.target.value)} />
        </div>
        <div className="flex gap-2 sm:ml-auto">
          <a href="/api/costes/csv" className="btn"><Download className="h-4 w-4" /> CSV</a>
          <button className="btn-primary" onClick={save} disabled={saving || dirty.size === 0}>
            {saving ? "Guardando…" : `Guardar${dirty.size ? ` (${dirty.size})` : ""}`}
          </button>
        </div>
      </div>
      {msg && <p className={clsx("text-sm", msg.ok ? "text-emerald-400" : "text-rose-400")}>{msg.text}</p>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="text-xs text-zinc-400">
            <tr>
              <th className="sticky left-0 bg-zinc-900 px-2 pt-2 text-left font-medium" rowSpan={2}>Variante</th>
              <th className="px-1 pt-2 text-left font-medium" rowSpan={2}>Proveedor</th>
              <th className="px-1 pt-2 font-medium" colSpan={2}>Coste unidad €</th>
              <th className="px-1 pt-2 font-medium" colSpan={2}>Envío DE</th>
              <th className="px-1 pt-2 font-medium" colSpan={2}>Envío IT</th>
              <th className="px-1 pt-2 font-medium" colSpan={2}>Envío resto</th>
              <th rowSpan={2}></th>
            </tr>
            <tr className="border-b border-zinc-800">
              {FIELDS.map((f) => <th key={f.k} className="px-1 pb-2 font-normal text-zinc-500">{f.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const d = drafts[r.variantId];
              return (
                <tr key={r.variantId} className={clsx("border-b border-zinc-900", dirty.has(r.variantId) && "bg-emerald-500/5")}>
                  <td className="sticky left-0 max-w-[240px] bg-zinc-900 px-2 py-1.5">
                    <div className="truncate" title={r.productTitle}>{r.productTitle}</div>
                    <div className="truncate text-xs text-zinc-500">
                      {r.storeName} · {r.variantTitle} {r.price != null && `· PVP ${String(r.price).replace(".", ",")} €`}
                    </div>
                    {!r.current && <span className="text-[11px] text-amber-400">⚠ sin coste asignado</span>}
                    {r.history.length > 1 && (
                      <div className="text-[11px] text-zinc-500" title={r.history.map((h) => `${h.effectiveFrom}: ${h.productCost} €`).join("\n")}>
                        {r.history.length} versiones · desde {r.current?.effectiveFrom === "2000-01-01" ? "siempre" : r.current?.effectiveFrom}
                      </div>
                    )}
                  </td>
                  <td className="px-1">
                    <select className="input min-w-[7.5rem] px-2 py-1" value={d.supplierId} onChange={(e) => set(r.variantId, "supplierId", e.target.value)}>
                      <option value="">—</option>
                      {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </td>
                  {FIELDS.map((f) => (
                    <td key={f.k} className="px-1">
                      <input
                        inputMode="decimal"
                        className={clsx("input num w-[4.5rem] px-2 py-1 text-right", f.k === "productCost" && !d.productCost && "border-amber-500/60")}
                        value={d[f.k]}
                        onChange={(e) => set(r.variantId, f.k, e.target.value)}
                        aria-label={`${f.group ?? "Coste"} ${f.label} — ${r.productTitle} ${r.variantTitle}`}
                      />
                    </td>
                  ))}
                  <td className="px-1">
                    <button className="text-xs text-zinc-500 hover:text-zinc-200" title="Copiar estos envíos a las variantes visibles del mismo proveedor" onClick={() => copyShipping(r)}>
                      copiar envíos ↓
                    </button>
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr><td colSpan={11} className="py-6 text-center text-zinc-500">No hay variantes con este filtro</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <form action={importAction} className="card flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
        <div className="text-sm text-zinc-300">
          <Upload className="mr-1 inline h-4 w-4" /> Importar CSV
          <span className="block text-xs text-zinc-500">Mismo formato que la exportación. Casa por variant_id o SKU. Coma o punto decimal.</span>
        </div>
        <input type="file" name="file" accept=".csv,text/csv" className="text-sm text-zinc-400 file:mr-2 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-zinc-200" />
        <button className="btn sm:ml-auto" disabled={importing}>{importing ? "Importando…" : "Importar"}</button>
        {imp && (
          <p className={clsx("whitespace-pre-line text-sm", imp.ok ? "text-emerald-400" : "text-amber-300")}>
            {imp.saved != null && `${imp.saved} costes importados. `}
            {imp.error}
          </p>
        )}
      </form>
    </div>
  );
}
