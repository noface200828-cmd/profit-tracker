"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import clsx from "clsx";
import { Loader2 } from "lucide-react";
import { DateRangePicker } from "@/components/date-range-picker";

type State = { store: string; preset: string; from: string; to: string; view: "con" | "sin" };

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
  // Se pinta la selección al instante mientras el servidor recalcula la página.
  const [opt, setOpt] = useOptimistic<State, Partial<State>>({ store, preset, from, to, view }, (s, p) => ({ ...s, ...p }));

  const set = (patch: Record<string, string | null>, optimistic: Partial<State>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) q.delete(k);
      else q.set(k, v);
    }
    start(() => {
      setOpt(optimistic);
      router.replace(`${path}?${q.toString()}`, { scroll: false });
    });
  };

  return (
    <div className="relative flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center" aria-busy={pending}>
      <div className="seg max-w-full overflow-x-auto" role="group" aria-label="Tienda">
        {[{ id: "todas", name: "Todas" }, ...stores].map((s) => {
          const on = opt.store === s.id;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              onClick={() => !on && set({ tienda: s.id === "todas" ? null : s.id }, { store: s.id })}
              className={clsx("whitespace-nowrap max-sm:flex-1", on ? "seg-btn-on" : "seg-btn")}
            >
              {s.name}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2 sm:contents">
      <DateRangePicker
        preset={opt.preset}
        from={opt.from}
        to={opt.to}
        pending={pending}
        onApply={(r) =>
          set(
            r.preset === "custom" ? { rango: "custom", desde: r.from, hasta: r.to } : { rango: r.preset, desde: null, hasta: null },
            r,
          )
        }
      />

      {showView && (
        <div className="seg max-sm:flex-1" role="group" aria-label="Vista de IVA" title="Qué beneficio usan las gráficas y la ordenación">
          <button
            type="button"
            aria-pressed={opt.view === "con"}
            onClick={() => opt.view !== "con" && set({ iva: null }, { view: "con" })}
            className={clsx("whitespace-nowrap max-sm:flex-1 max-sm:px-2! max-sm:text-[0.8125rem]!", opt.view === "con" ? "seg-btn-on" : "seg-btn")}
          >
            IVA descontado
          </button>
          <button
            type="button"
            aria-pressed={opt.view === "sin"}
            onClick={() => opt.view !== "sin" && set({ iva: "sin" }, { view: "sin" })}
            className={clsx("whitespace-nowrap max-sm:flex-1 max-sm:px-2! max-sm:text-[0.8125rem]!", opt.view === "sin" ? "seg-btn-on" : "seg-btn")}
          >
            Sin restar IVA
          </button>
        </div>
      )}
      </div>

      <span className={clsx("flex h-5 w-5 items-center justify-center max-sm:absolute max-sm:-top-7 max-sm:right-0", !pending && "invisible")} role="status" aria-live="polite">
        <Loader2 className="h-4 w-4 animate-spin text-zinc-400" aria-hidden />
        <span className="sr-only">{pending ? "Actualizando…" : ""}</span>
      </span>
    </div>
  );
}
