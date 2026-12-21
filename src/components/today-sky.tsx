"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import { Star } from "@/components/star";
import { eur } from "@/lib/format";
import { minuteToX, type SkyStar } from "@/lib/sky";

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const HOURS = [0, 6, 12, 18, 24];

/**
 * El día como cielo: cada estrella es un pedido (hora, beneficio, tamaño = cobrado).
 * Arrastrando el dedo se recorre; debajo sale el pedido señalado, que enlaza a su desglose.
 */
export function TodaySky({ stars, horizon, now }: { stars: SkyStar[]; horizon: number; now: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const current = stars.find((s) => s.id === picked) ?? stars.at(-1) ?? null;

  const pick = (e: React.PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || stars.length === 0) return;
    // Manda la hora: al deslizar en horizontal se pasa por todos los pedidos, estén a la altura que estén.
    const dist = (s: SkyStar) => Math.hypot(r.left + (s.x / 100) * r.width - e.clientX, (r.top + (s.y / 100) * r.height - e.clientY) * 0.3);
    setPicked(stars.reduce((a, b) => (dist(b) < dist(a) ? b : a)).id);
  };

  return (
    <div className="flex flex-col">
      <div
        ref={box}
        role="img"
        aria-label={`Pedidos de hoy por hora y beneficio: ${stars.length}`}
        onPointerDown={pick}
        onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons > 0) && pick(e)}
        className="relative h-52 touch-pan-y select-none lg:h-64"
      >
        {/* Horizonte = 0 € */}
        <div className="sky-horizon" style={{ top: `${horizon}%` }} />
        <span className="absolute right-0 pt-1 text-[11px] text-zinc-400" style={{ top: `${horizon}%` }}>0 €</span>
        {/* Ahora: a la derecha todavía no ha pasado nada */}
        <div className="absolute inset-y-0 w-px bg-gradient-to-b from-transparent via-zinc-600 to-transparent" style={{ left: `${minuteToX(now)}%` }} />

        {stars.length > 1 && (
          <svg className="sky-line absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <polyline points={stars.map((s) => `${s.x},${s.y}`).join(" ")} fill="none" stroke="#fff" strokeOpacity={0.22} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          </svg>
        )}

        {stars.map((s, i) => (
          <div
            key={s.id}
            className={clsx("sky-star", s.profit < 0 ? "text-red-400" : "text-white")}
            style={{ left: `${s.x}%`, top: `${s.y}%`, zIndex: s === current ? 2 : 1, animationDelay: `${Math.min(i * 45, 600)}ms` }}
          >
            {s === current && <span className="sky-halo" />}
            <Star size={s.size} hollow={s.incomplete} className="relative" />
          </div>
        ))}
      </div>

      <div className="relative mt-1 h-4 text-[11px] text-zinc-400" aria-hidden>
        {HOURS.map((h) => (
          <span key={h} className={clsx("num absolute whitespace-nowrap", h === 24 ? "-translate-x-full" : h > 0 && "-translate-x-1/2")} style={{ left: `${(h / 24) * 100}%` }}>
            {h} h
          </span>
        ))}
      </div>

      {current ? (
        <Link
          href={`/pedidos/detalle?id=${encodeURIComponent(current.id)}`}
          prefetch={false}
          className="mt-3 flex min-h-14 items-center gap-3 rounded-2xl border border-zinc-800 bg-black px-3 transition-colors hover:border-zinc-600 active:bg-zinc-900"
        >
          <Star size={20} hollow={current.incomplete} className={clsx("shrink-0", current.profit < 0 ? "text-red-400" : "text-white")} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-white">
              {current.name} <span className="num font-normal text-zinc-400">{clock(current.minute)}</span>
            </span>
            <span className="block truncate text-xs text-zinc-400">
              {current.storeName}
              {current.incomplete && ", falta el coste"}
            </span>
          </span>
          <span className={clsx("num text-base font-semibold", current.profit < 0 ? "text-red-400" : "text-white")}>{eur(current.profit)}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
        </Link>
      ) : (
        <p className="mt-3 flex min-h-14 items-center text-sm text-zinc-400">Aún no hay pedidos hoy. Cada uno que entre será una estrella.</p>
      )}
    </div>
  );
}
