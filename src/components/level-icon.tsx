import clsx from "clsx";
import { Moon } from "@/components/moon";

const PHASES = [0, 0.25, 0.5, 0.75, 1];

/** Emblema de cada nivel: las cinco fases de la luna y, a partir de ahí, lo que hay más lejos. */
export function LevelIcon({ index, size, className }: { index: number; size: number; className?: string }) {
  if (index < PHASES.length) return <Moon value={PHASES[index]} size={size} className={className} />;
  return (
    <svg width={size} height={size} viewBox="-52 -52 104 104" fill="#fff" aria-hidden className={clsx("shrink-0 overflow-visible", className)}>
      {index === 5 && (
        <>
          <circle r="36" />
          <circle r="47" fill="none" stroke="#fff" strokeWidth="4" opacity=".45" />
        </>
      )}
      {index === 6 && (
        <>
          <circle r="46" />
          <circle r="39" fill="#000" />
          <circle cx="32" cy="-32" r="9" />
        </>
      )}
      {index === 7 && (
        <>
          <path d="M-40 -22L-14 -34L8 -8L38 -18M8 -8L-6 26L30 38" fill="none" stroke="#fff" strokeWidth="3" opacity=".5" />
          {[[-40, -22, 7], [-14, -34, 6], [8, -8, 10], [38, -18, 7], [-6, 26, 7], [30, 38, 8]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}
        </>
      )}
      {index === 8 && (
        <>
          <path d="M0 -50L7 -13L35 -35L13 -7L50 0L13 7L35 35L7 13L0 50L-7 13L-35 35L-13 7L-50 0L-13 -7L-35 -35L-7 -13Z" />
        </>
      )}
      {index === 9 && (
        <g fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="7">
          <circle r="7" fill="#fff" stroke="none" />
          <path d="M16 -2A18 18 0 0 1 -14 14A32 32 0 0 1 -26 -26A46 46 0 0 1 14 -44" />
          <path d="M-16 2A18 18 0 0 1 14 -14A32 32 0 0 1 26 26A46 46 0 0 1 -14 44" />
        </g>
      )}
    </svg>
  );
}
