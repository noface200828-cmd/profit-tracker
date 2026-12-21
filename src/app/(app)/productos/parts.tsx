import clsx from "clsx";
import { ImageOff } from "lucide-react";
import { eur } from "@/lib/format";

export { filterParams as keepParams } from "@/lib/range";

export function ProductImage({ src, alt, className, small }: { src: string | null; alt: string; className?: string; small?: boolean }) {
  return (
    <div className={clsx("relative aspect-square overflow-hidden bg-zinc-950", !small && "w-full", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-zinc-700">
          <ImageOff className={small ? "h-4 w-4" : "h-8 w-8"} aria-label="Sin foto" />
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
