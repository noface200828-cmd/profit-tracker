"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { RefreshCw } from "lucide-react";

const CHECK_MS = 60_000;

function ago(iso: string | null, now: number) {
  if (!iso) return "Sin actualizar todavía";
  const min = Math.floor((now - Date.parse(iso)) / 60_000);
  if (min < 1) return "Actualizado ahora";
  if (min < 60) return `Actualizado hace ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `Actualizado hace ${h} h` : `Actualizado hace ${Math.floor(h / 24)} d`;
}

/** Botón «Actualizar» + actualización sola al abrir la app, al volver a la pestaña y cada pocos minutos. */
export function SyncStatus({ lastAt, staleMs, renderedAt, className }: { lastAt: string | null; staleMs: number; renderedAt: number; className?: string }) {
  const router = useRouter();
  const [last, setLast] = useState(lastAt);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(renderedAt);
  const lastRef = useRef(lastAt);
  const busyRef = useRef(false);

  const sync = useCallback(
    async (force: boolean) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        const res = await fetch(`/api/sync${force ? "?forzar=1" : ""}`, { method: "POST" });
        const r = (await res.json()) as { lastAt?: string | null; errors?: string[]; error?: string };
        const problems = r.errors ?? (r.error ? [r.error] : []);
        setError(problems.length ? problems.join(" · ") : null);
        const changed = !!r.lastAt && r.lastAt !== lastRef.current;
        if (r.lastAt) {
          lastRef.current = r.lastAt;
          setLast(r.lastAt);
        }
        if (changed) router.refresh();
      } catch {
        setError("No se pudo conectar con la app. ¿Sigue abierta en tu ordenador?");
      } finally {
        busyRef.current = false;
        setBusy(false);
        setNow(Date.now());
      }
    },
    [router],
  );

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      setNow(Date.now());
      if (!lastRef.current || Date.now() - Date.parse(lastRef.current) > staleMs) void sync(false);
    };
    const first = setTimeout(check, 0);
    const t = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
    };
  }, [staleMs, sync]);

  // Una importación manual desde Ajustes también cuenta.
  const shown = lastAt && (!last || lastAt > last) ? lastAt : last;

  return (
    <button
      type="button"
      onClick={() => sync(true)}
      disabled={busy}
      title={error ?? "Traer ahora los pedidos de Shopify y los costes de Printify"}
      className={clsx("flex items-center gap-2 rounded-xl text-left text-xs transition hover:text-white", error ? "text-red-400" : "text-zinc-500", className)}
    >
      <RefreshCw className={clsx("h-3.5 w-3.5 shrink-0", busy && "animate-spin")} aria-hidden />
      <span aria-live="polite">{busy ? "Actualizando…" : error ? "Error al actualizar. Reintentar" : ago(shown, now)}</span>
    </button>
  );
}
