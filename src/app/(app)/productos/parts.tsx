import clsx from "clsx";
import { ImageOff } from "lucide-react";
import { eur } from "@/lib/format";

/** Parámetros de filtro que se conservan al navegar entre listado y ficha. */
export function keepParams(q: Record<string, string | string[] | undefined>, extra: Record<string, string> = {}) {
  const out = new URLSearchParams();
  for (const k of ["tienda", "rango", "desde", "hasta", "iva"]) {
    const v = q[k];
    const s = Array.isArray(v) ? v[0] : v;
    if (s) out.set(k, s);
  }
  for (const [k, v] of Object.entries(extra)) out.set(k, v);
  return out.toString();
}

export function ProductImage({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  return (
    <div className={clsx("relative aspect-square w-full overflow-hidden bg-zinc-950", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-zinc-700">
          <ImageOff className="h-8 w-8" aria-label="Sin foto" />
        </div>
      )}
    </div>
  );
}

export function StatusPill({ status }: { status: "active" | "killed" }) {
  return status === "active" ? (
    <span className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-black">Corriendo</span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-400">Muerto</span>
  );
}

export function StoreBadge({ name }: { name: string }) {
  return (
    <span className="inline-flex max-w-full items-center truncate rounded-md border border-zinc-800 px-1.5 py-0.5 text-[11px] font-medium text-zinc-300">
      {name}
    </span>
  );
}

/** Importe con rojo si es negativo; "—" si no hay dato. */
export function Money({ value, className }: { value: number | null | undefined; className?: string }) {
  return <span className={clsx("num", value != null && value < 0 && "text-red-400", className)}>{eur(value)}</span>;
}
