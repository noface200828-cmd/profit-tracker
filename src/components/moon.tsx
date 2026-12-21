"use client";

import { useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";

/** Parte iluminada de una luna creciente. El área encendida es exactamente `p` (0 a 1). */
function litPath(p: number, r: number) {
  const rx = Math.abs(1 - 2 * p) * r;
  return `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx} ${r} 0 0 ${p < 0.5 ? 0 : 1} 0 ${-r}Z`;
}

const CRATERS = [
  [-14, -16, 9], [16, 8, 7], [-6, 18, 6], [22, -20, 5], [-26, 6, 5], [4, -30, 4], [8, 32, 5], [-20, 28, 3.5], [30, 20, 3],
];

/**
 * La luna es el marcador de la app: cuanto más llena, más cerca de la meta.
 * Si el progreso cambia con la página abierta, se ve crecer.
 */
export function Moon({ value, size, className, label, from }: { value: number; size: number; className?: string; label?: string; from?: number }) {
  const target = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const [p, setP] = useState(from ?? target);
  const shown = useRef(from ?? target);
  const clip = useId();

  useEffect(() => {
    const start = shown.current;
    if (start === target) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = requestAnimationFrame(function step(t) {
      const k = still ? 1 : Math.min(1, (t - t0) / 1400);
      shown.current = start + (target - start) * (1 - (1 - k) ** 3);
      if (k === 1) shown.current = target;
      setP(shown.current);
      if (k < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [target]);

  const full = p >= 0.9995;
  return (
    <svg
      width={size}
      height={size}
      viewBox="-52 -52 104 104"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={clsx("shrink-0 overflow-visible", className)}
      style={full && size >= 40 ? { filter: `drop-shadow(0 0 ${size / 9}px rgba(255,255,255,.35))` } : undefined}
    >
      <circle r="50" fill="#161618" stroke="#2c2c30" strokeWidth={size < 40 ? 3 : 1} />
      {p > 0.004 && <path d={litPath(p, 50)} fill="#fff" />}
      {size >= 90 && p > 0.004 && (
        <>
          <clipPath id={clip}><path d={litPath(p, 50)} /></clipPath>
          <g clipPath={`url(#${clip})`} fill="#e2e2e6">
            {CRATERS.map(([x, y, r]) => <circle key={`${x},${y}`} cx={x} cy={y} r={r} />)}
          </g>
        </>
      )}
    </svg>
  );
}
