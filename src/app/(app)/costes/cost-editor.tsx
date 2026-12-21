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

type Field = { k: keyof Draft; label: string; group: string };
const FIELDS: Field[] = [
  { k: "productCost", label: "Coste producto", group: "Coste producto" },
  { k: "handlingCost", label: "Manipulación", group: "Manipulación" },
  { k: "DE_f", label: "1ª unidad", group: "Envío a Alemania" },
  { k: "DE_a", label: "cada unidad extra", group: "Envío a Alemania" },
  { k: "IT_f", label: "1ª unidad", group: "Envío a Italia" },
  { k: "IT_a", label: "cada unidad extra", group: "Envío a Italia" },
  { k: "REST_f", label: "1ª unidad", group: "Envío resto de países" },
  { k: "REST_a", label: "cada unidad extra", group: "Envío resto de países" },
];
const SHIP_GROUPS = ["Envío a Alemania", "Envío a Italia", "Envío resto de países"];

type Group = { key: string; productTitle: string; storeName: string; rows: CostRow[] };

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
/** Necesita que alguien ponga el coste a mano. */
const needsCost = (r: CostRow) => r.unitsMissing > 0 || (!r.current && !r.auto);
const units = (n: number) => `${n} ud${n === 1 ? "" : "s"}.`;
const parse = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

export function CostEditor({
  rows,
  suppliers,
  stores,
  initialFilter,
  today,
}: {
  rows: CostRow[];
  suppliers: { id: string; name: string }[];
  stores: { id: string; name: string }[];
  initialFilter: string;
  today: string;
}) {
  // Solo se guarda lo que se ha tocado; el resto se lee siempre de `rows`, que puede cambiar
  // (p. ej. al entrar una variante nueva con la actualización automática).
  const [edits, setEdits] = useState<Record<string, Draft>>({});
  const draftOf = (r: CostRow) => edits[r.variantId] ?? toDraft(r);
  const dirty = new Set(Object.keys(edits));
  const [q, setQ] = useState("");
  const [store, setStore] = useState("todas");
  const [onlyMissing, setOnlyMissing] = useState(initialFilter === "sin-coste");
  const [showHidden, setShowHidden] = useState(false);
  const [effective, setEffective] = useState(today);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, start] = useTransition();
  const [imp, importAction, importing] = useActionState(importCostsCsv, undefined);

  // Lo oculto no molesta, salvo que se haya vendido y le falte el coste.
  const listed = useMemo(() => rows.filter((r) => showHidden || !r.hidden || r.unitsMissing > 0), [rows, showHidden]);
  const hiddenCount = rows.filter((r) => r.hidden && r.unitsMissing === 0).length;
  const visible = useMemo(
    () =>
      listed.filter(
        (r) =>
          (store === "todas" || r.storeId === store) &&
          (!onlyMissing || needsCost(r)) &&
          `${r.productTitle} ${r.variantTitle} ${r.sku ?? ""}`.toLowerCase().includes(q.toLowerCase()),
      ),
    [listed, store, onlyMissing, q],
  );
  const missingCount = listed.filter(needsCost).length;
  const groups = useMemo(() => {
    const out: Group[] = [];
    const idx = new Map<string, Group>();
    for (const r of visible) {
      const key = `${r.storeId}|${r.productTitle}`;
      let g = idx.get(key);
      if (!g) {
        g = { key, productTitle: r.productTitle, storeName: r.storeName, rows: [] };
        idx.set(key, g);
        out.push(g);
      }
      g.rows.push(r);
    }
    // Primero lo que más unidades ha vendido sin coste: es lo que más falsea el beneficio.
    const sold = (g: Group) => g.rows.reduce((a, r) => a + r.unitsMissing, 0);
    return out.sort((a, b) => sold(b) - sold(a));
  }, [visible]);
  const multiStore = stores.length > 1;

  const set = (r: CostRow, k: keyof Draft, v: string) =>
    setEdits((e) => ({ ...e, [r.variantId]: { ...(e[r.variantId] ?? toDraft(r)), [k]: v } }));

  /** Copia los envíos de la fila a todas las visibles del mismo proveedor (útil para tazas de Printify). */
  const copyShipping = (from: CostRow) => {
    const src = draftOf(from);
    const ship = { DE_f: src.DE_f, DE_a: src.DE_a, IT_f: src.IT_f, IT_a: src.IT_a, REST_f: src.REST_f, REST_a: src.REST_a };
    setEdits((e) => {
      const next = { ...e };
      for (const r of visible) {
        const d = e[r.variantId] ?? toDraft(r);
        if (r.variantId !== from.variantId && d.supplierId === src.supplierId) next[r.variantId] = { ...d, ...ship };
      }
      return next;
    });
  };

  const save = () => {
    const sent = edits;
    const items = Object.entries(sent).map(([id, d]) => {
      const row = rows.find((r) => r.variantId === id);
      const shipping: Record<string, { first: number; additional: number }> = {};
      for (const k of ["DE", "IT", "REST"] as const) {
        const f = parse(d[`${k}_f`]);
        const a = parse(d[`${k}_a`]);
        if (f != null) shipping[k] = { first: f, additional: a ?? f };
      }
      return {
        variantId: id,
        // Primer coste de una variante: vale para todo su histórico.
        effectiveFrom: row?.current ? effective : "2000-01-01",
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
      // Si has seguido escribiendo mientras guardaba, eso no se pierde.
      if (r.ok) setEdits((e) => Object.fromEntries(Object.entries(e).filter(([id, d]) => sent[id] !== d)));
    });
  };

  const input = (r: CostRow, f: Field, className?: string) => {
    const d = draftOf(r);
    return (
      <input
        inputMode="decimal"
        placeholder="—"
        className={clsx("input num px-2 py-1 text-right", className)}
        value={d[f.k]}
        onChange={(e) => set(r, f.k, e.target.value)}
        aria-label={`${f.group}${f.group === f.label ? "" : ` (${f.label})`} — ${r.productTitle} ${r.variantTitle}`}
      />
    );
  };
  const supplierSelect = (r: CostRow, className?: string) => (
    <select
      className={clsx("input px-2 py-1", className)}
      value={draftOf(r).supplierId}
      onChange={(e) => set(r, "supplierId", e.target.value)}
      aria-label={`Proveedor — ${r.productTitle} ${r.variantTitle}`}
    >
      <option value="">—</option>
      {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  );
  const status = (r: CostRow) => {
    const base = "inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px]";
    if (needsCost(r))
      return (
        <span className={clsx(base, "border-white bg-white font-semibold text-black")}>
          {r.unitsMissing > 0 ? `${units(r.unitsMissing)} vendidas sin coste` : "sin coste"}
        </span>
      );
    return <span className={clsx(base, "border-zinc-800 text-zinc-400")}>{r.auto ? "Printify automático" : "con coste"}</span>;
  };
  const variantMeta = (r: CostRow) => (
    <>
      {r.price != null && <span>PVP {String(r.price).replace(".", ",")} €</span>}
      {r.sku && <span> · {r.sku}</span>}
      {r.history.length > 1 && (
        <span title={r.history.map((h) => `${h.effectiveFrom}: ${h.productCost} €`).join("\n")}>
          {" "}· {r.history.length} versiones
        </span>
      )}
    </>
  );
  const groupHead = (g: Group) => {
    const missing = g.rows.filter(needsCost).length;
    return (
      <>
        <span className="font-semibold text-white">{g.productTitle}</span>
        <span className="text-xs text-zinc-500">
          {multiStore && `${g.storeName} · `}
          {g.rows.length} variante{g.rows.length > 1 ? "s" : ""}
          {missing > 0 && ` · ${missing} sin coste`}
        </span>
      </>
    );
  };

  return (
    <div className="space-y-3">
      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="sm:w-56">
          <label className="label">Buscar</label>
          <input className="input py-1.5" placeholder="Producto, variante o SKU" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {multiStore && (
          <div>
            <label className="label">Tienda</label>
            <select className="input py-1.5" value={store} onChange={(e) => setStore(e.target.value)}>
              <option value="todas">Todas</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="label" title="Si cambias un coste que ya existía, el nuevo vale a partir de esta fecha. Los pedidos anteriores siguen con el coste antiguo.">
            Los cambios cuentan desde
          </label>
          <input type="date" className="input py-1.5" value={effective} onChange={(e) => setEffective(e.target.value)} />
        </div>
        <label className="check text-sm text-zinc-300 lg:pb-2">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
          Solo sin coste ({missingCount})
        </label>
        {hiddenCount > 0 && (
          <label className="check text-sm text-zinc-300 lg:pb-2">
            <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
            Ver ocultos ({hiddenCount})
          </label>
        )}
        <div className="flex gap-2 max-sm:*:flex-1 sm:ml-auto">
          <a href="/api/costes/csv" className="btn" title="Descargar todos los costes en una hoja (CSV)"><Download className="h-4 w-4" /> Exportar</a>
          <button className="btn-primary" onClick={save} disabled={saving || dirty.size === 0}>
            {saving ? "Guardando…" : dirty.size ? `Guardar cambios (${dirty.size})` : "Guardar"}
          </button>
        </div>
      </div>
      {msg && <p className={clsx("text-sm", msg.ok ? "text-white" : "text-red-400")}>{msg.ok ? "✓ " : ""}{msg.text}</p>}

      {/* Escritorio: tabla agrupada por producto */}
      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full min-w-[1080px] text-sm">
          <thead className="text-xs">
            <tr className="text-zinc-300">
              <th className="px-3 pt-3 text-left font-medium" rowSpan={2}>Producto / variante</th>
              <th className="px-1 pt-3 text-left font-medium" rowSpan={2}>Proveedor</th>
              <th className="px-1 pt-3 text-right font-medium" rowSpan={2}>Coste<br />producto</th>
              <th className="px-1 pt-3 text-right font-medium" rowSpan={2}>Manipu-<br />lación</th>
              {SHIP_GROUPS.map((g) => (
                <th key={g} className="border-l border-zinc-900 px-1 pt-3 text-center font-medium" colSpan={2}>{g}</th>
              ))}
              <th rowSpan={2}></th>
            </tr>
            <tr className="border-b border-zinc-800 text-zinc-500">
              {SHIP_GROUPS.map((g) => [
                <th key={g + "f"} className="border-l border-zinc-900 px-1 pb-2 pt-1 text-center font-normal">1ª unidad</th>,
                <th key={g + "a"} className="px-1 pb-2 pt-1 text-center font-normal">cada extra</th>,
              ])}
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.key} className="border-b border-zinc-900 last:border-0">
              <tr>
                <td colSpan={11} className="px-3 pb-1 pt-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">{groupHead(g)}</div>
                </td>
              </tr>
              {g.rows.map((r) => (
                <tr key={r.variantId} className={clsx(dirty.has(r.variantId) && "bg-white/[0.04]")}>
                  <td className="max-w-[260px] py-1.5 pl-7 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-zinc-200" title={r.variantTitle}>{r.variantTitle}</span>
                      {status(r)}
                    </div>
                    <div className="truncate text-[11px] text-zinc-500">{variantMeta(r)}</div>
                  </td>
                  <td className="px-1">{supplierSelect(r, "min-w-[7.5rem]")}</td>
                  {FIELDS.map((f, i) => (
                    <td key={f.k} className={clsx("px-1", i >= 2 && i % 2 === 0 && "border-l border-zinc-900")}>
                      {input(r, f, "w-[4.75rem]")}
                    </td>
                  ))}
                  <td className="px-2">
                    <button className="whitespace-nowrap text-xs text-zinc-500 hover:text-white" title="Copiar estos envíos a todas las variantes visibles del mismo proveedor" onClick={() => copyShipping(r)}>
                      copiar envíos ↓
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
          {groups.length === 0 && (
            <tbody>
              <tr><td colSpan={11} className="py-8 text-center text-zinc-500">{rows.length ? "No hay variantes con este filtro" : "Todavía no hay productos. Se importan desde Shopify en Ajustes."}</td></tr>
            </tbody>
          )}
        </table>
      </div>

      {/* Móvil: una ficha por producto, variantes debajo */}
      <div className="space-y-3 md:hidden">
        {groups.map((g) => (
          <div key={g.key} className="card p-3">
            <div className="mb-2 flex flex-col">{groupHead(g)}</div>
            <div className="divide-y divide-zinc-900">
              {g.rows.map((r) => (
                <div key={r.variantId} className={clsx("-mx-3 px-3 py-3", dirty.has(r.variantId) && "bg-white/[0.04]")}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-medium text-zinc-200">{r.variantTitle}</span>
                    {status(r)}
                  </div>
                  <div className="mb-2 text-[11px] text-zinc-500">{variantMeta(r)}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2">
                      <label className="label">Proveedor</label>
                      {supplierSelect(r, "py-1.5")}
                    </div>
                    {FIELDS.slice(0, 2).map((f) => (
                      <div key={f.k}>
                        <label className="label">{f.label}</label>
                        {input(r, f, "py-1.5")}
                      </div>
                    ))}
                    {SHIP_GROUPS.map((sg) => (
                      <div key={sg} className="col-span-2">
                        <div className="label">{sg}</div>
                        <div className="grid grid-cols-2 gap-2">
                          {FIELDS.filter((f) => f.group === sg).map((f) => (
                            <div key={f.k} className="flex items-center gap-2">
                              <span className="w-16 shrink-0 text-[11px] leading-tight text-zinc-500">{f.label}</span>
                              {input(r, f, "py-1.5")}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <button className="mt-1 min-h-11 text-left text-xs text-zinc-400 hover:text-white" onClick={() => copyShipping(r)}>
                    Copiar estos envíos a las demás del mismo proveedor ↓
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
        {groups.length === 0 && (
          <p className="card p-6 text-center text-sm text-zinc-500">{rows.length ? "No hay variantes con este filtro" : "Todavía no hay productos. Se importan desde Shopify en Ajustes."}</p>
        )}
      </div>

      {dirty.size > 0 && (
        <div className="sticky bottom-[calc(var(--nav-h)+0.75rem)] z-10 flex justify-end lg:bottom-4">
          <button className="btn-primary shadow-lg shadow-black max-sm:w-full" onClick={save} disabled={saving}>
            {saving ? "Guardando…" : `Guardar cambios (${dirty.size})`}
          </button>
        </div>
      )}

      <form action={importAction} className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <div className="text-sm text-zinc-200">
          <Upload className="mr-1 inline h-4 w-4" /> Importar desde una hoja (CSV)
          <span className="block text-xs text-zinc-500">Usa el mismo formato que «Exportar». Se reconoce cada variante por su id o SKU. Vale coma o punto decimal.</span>
        </div>
        <input type="file" name="file" accept=".csv,text/csv" className="max-w-full text-sm text-zinc-400 max-sm:py-1 file:mr-2 file:rounded-lg file:border file:border-zinc-800 file:bg-black file:px-3 file:py-1.5 file:text-white" />
        <button className="btn sm:ml-auto" disabled={importing}>{importing ? "Importando…" : "Importar"}</button>
        {imp && (
          <p className={clsx("whitespace-pre-line text-sm", imp.ok ? "text-white" : "text-red-400")}>
            {imp.saved != null && `${imp.saved} costes importados. `}
            {imp.error}
          </p>
        )}
      </form>
    </div>
  );
}
