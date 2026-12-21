"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { markCelebrated } from "@/app/(app)/objetivos/actions";
import { LevelIcon } from "@/components/level-icon";
import { Moon } from "@/components/moon";
import { unlockText } from "@/lib/goal-text";

const ORDER = ["level", "month", "week", "day", "mission", "trophy"];
const rank = (id: string) => ORDER.indexOf(id.split(":")[0]);

/** Polvo blanco que sale de detrás de la luna. Una sola vez, menos de tres segundos. */
function burst(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const ratio = Math.min(2, window.devicePixelRatio);
  const w = (canvas.width = canvas.clientWidth * ratio);
  const h = (canvas.height = canvas.clientHeight * ratio);
  const dots = Array.from({ length: 110 }, () => {
    const a = Math.random() * Math.PI * 2;
    const v = (2 + Math.random() * 9) * ratio;
    return { x: w / 2, y: h * 0.32, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2 * ratio, r: (0.8 + Math.random() * 2) * ratio, life: 0.6 + Math.random() * 0.4 };
  });
  const t0 = performance.now();
  let raf = requestAnimationFrame(function step(t) {
    const k = (t - t0) / 2600;
    ctx.clearRect(0, 0, w, h);
    if (k >= 1) return;
    for (const d of dots) {
      d.x += d.vx;
      d.y += d.vy;
      d.vx *= 0.975;
      d.vy = d.vy * 0.975 + 0.05 * ratio;
      ctx.globalAlpha = Math.max(0, d.life - k);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, 7);
      ctx.fill();
    }
    raf = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(raf);
}

/** Celebra lo conseguido desde la última vez. Solo en Resumen y Objetivos, para no cortar a mitad de un formulario. */
export function Celebration({ fresh, first }: { fresh: string[]; first: boolean }) {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [closed, setClosed] = useState<string[]>([]);
  const [, start] = useTransition();
  const news = fresh.filter((id) => !closed.includes(id)).sort((a, b) => rank(a) - rank(b) || b.localeCompare(a, "es", { numeric: true }));
  const open = news.length > 0 && (path === "/" || path === "/objetivos");

  useEffect(() => {
    const d = dialog.current;
    if (!open || !d || d.open) return;
    d.showModal();
    return canvas.current ? burst(canvas.current) : undefined;
  }, [open]);

  if (!open) return null;
  const close = () => {
    dialog.current?.close();
    setClosed((c) => [...c, ...news]);
    start(() => markCelebrated(news));
  };
  // De varios niveles seguidos, solo se anuncia el más alto.
  const level = news.find((id) => id.startsWith("level:"));
  const [top, ...rest] = news.filter((id) => !id.startsWith("level:") || id === level);
  const listed = first ? [top, ...rest] : rest;
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-labelledby="celebra"
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 text-white backdrop:bg-black"
    >
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
      <div className="relative mx-auto flex min-h-full max-w-lg flex-col items-center px-6 pb-10 pt-[14vh] text-center">
        {top === level && !first ? <LevelIcon index={Number(top.split(":")[1])} size={176} /> : <Moon value={1} from={0} size={176} />}
        <h2 id="celebra" className="mt-10 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {first ? "Todo esto ya te lo has ganado" : unlockText(top)}
        </h2>
        {first && <p className="mt-3 text-zinc-400">He repasado tus ventas y estos premios ya eran tuyos.</p>}
        {listed.length > 0 && (
          <ul className="mt-6 space-y-1.5 text-zinc-300">
            {listed.slice(0, 6).map((id) => <li key={id}>{unlockText(id)}</li>)}
            {listed.length > 6 && <li className="text-zinc-500">y {listed.length - 6} más</li>}
          </ul>
        )}
        <button type="button" autoFocus onClick={close} className="btn-primary mt-10 px-8 py-3">
          Seguir
        </button>
      </div>
    </dialog>
  );
}
