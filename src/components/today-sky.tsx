"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import { Horizon } from "@/components/horizon";
import { Star } from "@/components/star";
import { clock, eur } from "@/lib/format";
import { bend, minuteToX, type SkyStar } from "@/lib/sky";

const HOURS = [0, 6, 12, 18, 24];

/**
 * El día como cielo: cada estrella es un pedido (hora, altura = beneficio, tamaño = cobrado).
 * El horizonte son los 0 € y la luz que asoma por él marca la hora que es.
 * Arrastrando el dedo se recorre; debajo sale el pedido señalado, que enlaza a su desglose.
 */
export function TodaySky({ stars, horizon, now, query, moon }: {
  stars: SkyStar[];
  horizon: number;
  /** Minuto actual del día en Madrid. */
  now: number;
  /** Filtros de hoy para los enlaces (rango y tienda). */
  query: string;
  /** La luna de la meta: va en una franja propia, por encima de cualquier estrella. */
  moon?: React.ReactNode;
}) {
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

  const nowX = minuteToX(now);
  const nowY = horizon + bend(nowX);
  const late = nowX > 50;

  return (
    <div>
      {moon && <div className="pb-1 pt-4 lg:pt-0">{moon}</div>}
      <div
        ref={box}
        role="img"
        aria-label={`Pedidos de hoy por hora y beneficio: ${stars.length}`}
        onPointerDown={pick}
        onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons > 0) && pick(e)}
        className={clsx("bleed relative touch-pan-y select-none overflow-hidden", current ? "h-62 lg:h-80" : "h-[clamp(14rem,38dvh,20rem)]")}
      >
        <Horizon id="hoy" top={horizon} light={nowX} className="absolute inset-0 h-full w-full" />
        <span className="absolute right-4 text-xs text-zinc-400" style={{ top: `calc(${horizon + bend(100)}% + 4px)` }}>0 €</span>

        {/* Ahora: a la derecha todavía no ha pasado nada */}
        <div className="absolute top-2 w-px bg-gradient-to-b from-white/50 to-white/10" style={{ left: `${nowX}%`, height: `calc(${nowY}% - 0.5rem)` }} />
        <span className="num absolute top-2 whitespace-nowrap text-xs text-zinc-300" style={late ? { right: `calc(${100 - nowX}% + 8px)` } : { left: `calc(${nowX}% + 8px)` }}>
          Ahora, {clock(now)}
        </span>

        {/* Del horizonte a cada estrella: su longitud es el beneficio */}
        {stars.map((s) => (
          <div
            key={s.id}
            className={clsx("sky-stem", s.profit < 0 ? "text-red-400" : "text-white")}
            style={{
              left: `${s.x}%`,
              top: `${Math.min(s.y, s.base)}%`,
              height: `${Math.abs(s.base - s.y)}%`,
              backgroundImage: `linear-gradient(${s.profit < 0 ? "to top" : "to bottom"}, color-mix(in srgb, currentColor 62%, transparent), color-mix(in srgb, currentColor 8%, transparent))`,
            }}
          />
        ))}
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

        {!current && (
          <p
            className="absolute top-[36%] text-balance text-[1.375rem] font-semibold leading-[1.22] tracking-[-0.025em] text-white"
            style={late ? { left: "1rem", right: `calc(${100 - nowX}% + 1rem)` } : { left: `calc(${nowX}% + 1rem)`, right: "1rem" }}
          >
            Aún no hay pedidos. Cada uno que entre será una estrella.
          </p>
        )}
      </div>

      <div className="bleed relative h-4 text-xs leading-4 text-zinc-400" aria-hidden>
        {HOURS.map((h) => (
          <span key={h} className={clsx("num absolute whitespace-nowrap", h === 24 ? "-translate-x-full" : h > 0 && "-translate-x-1/2")} style={{ left: `${minuteToX(h * 60)}%` }}>
            {h} h
          </span>
        ))}
      </div>

      {current && (
        <div className="mt-4 overflow-hidden rounded-[1.25rem] border border-zinc-800">
          <Link
            href={`/pedidos/detalle?${query}&id=${encodeURIComponent(current.id)}`}
            prefetch={false}
            className="flex min-h-15 items-center gap-3 pl-4 pr-3 transition-colors hover:bg-zinc-950 active:bg-zinc-900"
          >
            <Star size={22} hollow={current.incomplete} className={clsx("shrink-0", current.profit < 0 ? "text-red-400" : "text-white")} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] font-medium leading-5 text-white">
                {current.name} <span className="num font-normal text-zinc-400">{clock(current.minute)}</span>
              </span>
              <span className="block truncate text-[0.8125rem] leading-[1.125rem] text-zinc-400">
                {current.storeName}
                {current.incomplete && ", falta el coste"}
              </span>
            </span>
            <span className={clsx("num text-lg font-semibold tracking-[-0.02em]", current.profit < 0 ? "text-red-400" : "text-white")}>{eur(current.profit)}</span>
            <ChevronRight className="h-4.5 w-4.5 shrink-0 text-zinc-400" aria-hidden />
          </Link>
          <Link href={`/pedidos?${query}`} className="flex min-h-11.5 items-center justify-between border-t border-zinc-800 pl-4 pr-3 text-[0.9375rem] font-medium transition-colors hover:bg-zinc-950 active:bg-zinc-900">
            {stars.length === 1 ? "Ver el pedido" : `Ver los ${stars.length} pedidos`}
            <ChevronRight className="h-4.5 w-4.5 text-zinc-400" aria-hidden />
          </Link>
        </div>
      )}
    </div>
  );
}
