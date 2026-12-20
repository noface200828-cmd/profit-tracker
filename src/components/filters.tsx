"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import clsx from "clsx";
import { RANGE_PRESETS } from "@/lib/range";

export function Filters({
  stores,
  store,
  preset,
  from,
  to,
  view,
  showView = true,
}: {
  stores: { id: string; name: string }[];
  store: string;
  preset: string;
  from: string;
  to: string;
  view: "con" | "sin";
  showView?: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();

  const set = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) q.delete(k);
      else q.set(k, v);
    }
    start(() => router.replace(`${path}?${q.toString()}`, { scroll: false }));
  };

  return (
    <div className={clsx("flex flex-wrap items-center gap-2", pending && "opacity-60")}>
      <div className="flex rounded-xl border border-zinc-800 bg-zinc-900 p-0.5 text-sm">
        {[{ id: "todas", name: "Todas" }, ...stores].map((s) => (
          <button
            key={s.id}
            onClick={() => set({ tienda: s.id === "todas" ? null : s.id })}
            className={clsx("rounded-lg px-3 py-1.5", store === s.id ? "bg-zinc-700 text-white" : "text-zinc-400")}
          >
            {s.name}
          </button>
        ))}
      </div>
      <select
        aria-label="Rango de fechas"
        className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 outline-none focus:border-emerald-500"
        value={preset}
        onChange={(e) =>
          set(e.target.value === "custom" ? { rango: "custom", desde: from, hasta: to } : { rango: e.target.value, desde: null, hasta: null })
        }
      >
        {RANGE_PRESETS.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </select>
      {preset === "custom" && (
        <div className="flex items-center gap-1">
          <input type="date" className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 outline-none focus:border-emerald-500" value={from} max={to} onChange={(e) => set({ rango: "custom", desde: e.target.value, hasta: to })} />
          <span className="text-zinc-500">→</span>
          <input type="date" className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 outline-none focus:border-emerald-500" value={to} min={from} onChange={(e) => set({ rango: "custom", desde: from, hasta: e.target.value })} />
        </div>
      )}
      {showView && (
        <div className="flex rounded-xl border border-zinc-800 bg-zinc-900 p-0.5 text-sm" title="Qué beneficio usan las gráficas y la ordenación">
          <button onClick={() => set({ iva: null })} className={clsx("rounded-lg px-3 py-1.5", view === "con" ? "bg-emerald-500 font-semibold text-zinc-950" : "text-zinc-400")}>
            IVA descontado
          </button>
          <button onClick={() => set({ iva: "sin" })} className={clsx("rounded-lg px-3 py-1.5", view === "sin" ? "bg-sky-400 font-semibold text-zinc-950" : "text-zinc-400")}>
            Sin restar IVA
          </button>
        </div>
      )}
    </div>
  );
}
