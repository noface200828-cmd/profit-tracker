import { Horizon } from "@/components/horizon";

/** Cielo del login: pura decoración (ahí no hay datos). Posiciones fijas, sin azar al pintar. */
function dust(seed: number, n: number) {
  let a = seed;
  const rnd = () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
  return Array.from({ length: n }, () => ({
    x: (rnd() * 100).toFixed(1),
    y: (rnd() ** 1.35 * 78).toFixed(1), // más densas arriba, ninguna sobre el planeta
    r: (0.4 + rnd() ** 4 * 1.1).toFixed(2),
    o: (0.25 + rnd() * 0.65).toFixed(2),
  }));
}
const LAYERS = [dust(7, 70), dust(23, 45), dust(91, 45)];

export function NightSky() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {LAYERS.map((stars, i) => (
        <svg key={i} className={`absolute inset-0 h-full w-full night-layer-${i}`}>
          {stars.map((s, j) => (
            <circle key={j} cx={`${s.x}%`} cy={`${s.y}%`} r={s.r} fill="#fff" opacity={s.o} />
          ))}
        </svg>
      ))}
      <Horizon id="login" top={78} light={75} sag={5.2} glow={0.6} reach={23} weight={0.4} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
