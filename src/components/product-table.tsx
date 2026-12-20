"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import type { GroupRow } from "@/lib/calc";
import { eur, pct } from "@/lib/format";

type Key = "label" | "units" | "orders" | "netCollected" | "vat" | "cogs" | "profitAfterVat" | "profitBeforeVat" | "margin";

export function ProductTable({
  products,
  variants,
  view,
  compact = false,
}: {
  products: GroupRow[];
  variants: GroupRow[];
  view: "con" | "sin";
  compact?: boolean;
}) {
  const [level, setLevel] = useState<"p" | "v">("p");
  const [q, setQ] = useState("");
  const [onlyLosing, setOnlyLosing] = useState(false);
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: view === "con" ? "profitAfterVat" : "profitBeforeVat", dir: -1 });

  const rows = useMemo(() => {
    const src = level === "p" ? products : variants;
    const val = (r: GroupRow, k: Key) =>
      k === "margin" ? (view === "con" ? r.marginAfterVat : r.marginBeforeVat) ?? -Infinity : k === "label" ? r.label : r[k];
    return src
      .filter((r) => r.label.toLowerCase().includes(q.toLowerCase()))
      .filter((r) => !onlyLosing || (view === "con" ? r.profitAfterVat : r.profitBeforeVat) < 0)
      .sort((a, b) => {
        const x = val(a, sort.k);
        const y = val(b, sort.k);
        return (typeof x === "string" ? x.localeCompare(String(y)) : (x as number) - (y as number)) * sort.dir;
      });
  }, [products, variants, level, q, onlyLosing, sort, view]);

  const th = (k: Key, label: string, cls = "") => (
    <th
      className={clsx("cursor-pointer select-none whitespace-nowrap px-2 py-2 font-medium", cls, sort.k === k && "text-zinc-100")}
      onClick={() => setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : -1 }))}
    >
      {label} {sort.k === k ? (sort.dir === -1 ? "↓" : "↑") : ""}
    </th>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs py-1.5" placeholder="Buscar producto…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex rounded-xl border border-zinc-800 bg-zinc-900 p-0.5 text-sm">
          <button className={clsx("rounded-lg px-3 py-1", level === "p" ? "bg-zinc-700" : "text-zinc-400")} onClick={() => setLevel("p")}>Producto</button>
          <button className={clsx("rounded-lg px-3 py-1", level === "v" ? "bg-zinc-700" : "text-zinc-400")} onClick={() => setLevel("v")}>Variante</button>
        </div>
        <label className="flex items-center gap-2 text-sm text-zinc-400">
          <input type="checkbox" checked={onlyLosing} onChange={(e) => setOnlyLosing(e.target.checked)} /> Solo en pérdidas
        </label>
      </div>
      <div className="-mx-3 overflow-x-auto sm:mx-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-zinc-400">
            <tr className="border-b border-zinc-800">
              {th("label", "Producto", "sticky left-0 bg-zinc-900")}
              {th("units", "Uds", "text-right")}
              {!compact && th("orders", "Pedidos", "text-right")}
              {th("netCollected", "Cobrado", "text-right")}
              {!compact && th("vat", "IVA", "text-right")}
              {!compact && th("cogs", "COGS", "text-right")}
              {th("profitAfterVat", "Benef. IVA desc.", "text-right text-emerald-400")}
              {th("profitBeforeVat", "Benef. sin IVA", "text-right text-sky-400")}
              {th("margin", "Margen", "text-right")}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const margin = view === "con" ? r.marginAfterVat : r.marginBeforeVat;
              return (
                <tr key={r.key} className="border-b border-zinc-900 hover:bg-zinc-800/40">
                  <td className="sticky left-0 max-w-[220px] bg-zinc-900 px-2 py-2">
                    <div className="truncate" title={r.label}>{r.label}</div>
                    {r.missingCost && <span className="text-[11px] text-amber-400">⚠ sin coste · estimado</span>}
                  </td>
                  <td className="num px-2 text-right">{r.units}</td>
                  {!compact && <td className="num px-2 text-right">{r.orders}</td>}
                  <td className="num px-2 text-right">{eur(r.netCollected)}</td>
                  {!compact && <td className="num px-2 text-right text-zinc-400">{eur(r.vat)}</td>}
                  {!compact && <td className="num px-2 text-right text-zinc-400">{eur(r.cogs)}</td>}
                  <td className={clsx("num px-2 text-right font-medium", r.profitAfterVat < 0 ? "text-rose-400" : "text-emerald-300")}>{eur(r.profitAfterVat)}</td>
                  <td className={clsx("num px-2 text-right", r.profitBeforeVat < 0 ? "text-rose-400" : "text-sky-300")}>{eur(r.profitBeforeVat)}</td>
                  <td className={clsx("num px-2 text-right", (margin ?? 0) < 0 && "text-rose-400")}>{pct(margin)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="py-6 text-center text-zinc-500">Sin ventas en este periodo</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
