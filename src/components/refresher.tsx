"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useTransition } from "react";
import clsx from "clsx";
import { RotateCw } from "lucide-react";

const STALE_MS = 60_000;

/**
 * Instalada en el móvil, la app no tiene botón de recargar y al volver a ella enseña lo que había
 * (quizá el "hoy" de ayer). Se recalcula al volver tras un minuto, o tocando el botón.
 * Solo en pantallas de consulta: en costes, gastos y ajustes podría haber algo a medio escribir.
 */
export function Refresher() {
  const path = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const readOnly = path === "/" || path.startsWith("/productos") || path.startsWith("/pedidos");

  const refresh = useCallback(async () => {
    // Sin conexión, Next recargaría la página entera y dejaría la app en una pantalla de error.
    // El manifest es público y pequeño: sirve para saber si el servidor responde.
    const online = await fetch("/manifest.webmanifest", { method: "HEAD", cache: "no-store" }).then((r) => r.ok, () => false);
    if (online) start(() => router.refresh());
  }, [router]);

  const hiddenAt = useRef<number | null>(null);
  useEffect(() => {
    if (!readOnly) return;
    const onChange = () => {
      if (document.visibilityState === "hidden") hiddenAt.current = Date.now();
      else if (hiddenAt.current != null) {
        if (Date.now() - hiddenAt.current > STALE_MS) void refresh();
        hiddenAt.current = null;
      }
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [readOnly, refresh]);

  if (!readOnly) return null;
  return (
    <button
      type="button"
      onClick={() => void refresh()}
      disabled={pending}
      aria-label={pending ? "Actualizando" : "Actualizar"}
      className="-mr-2 flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 active:bg-zinc-900"
    >
      <RotateCw className={clsx("h-5 w-5", pending && "animate-spin")} aria-hidden />
    </button>
  );
}
