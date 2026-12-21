import { bend, SAG } from "@/lib/sky";

/** Franja entre la curva del horizonte y la misma curva desplazada: un trazo que no se deforma al estirar el SVG. */
const band = (top: number, sag: number, up: number, down: number) => {
  const edge = top + sag;
  const mid = top - sag; // punto de control: el vértice de la curva queda en `top`
  return `M0 ${edge - up}Q50 ${mid - up} 100 ${edge - up}V${edge + down}Q50 ${mid + down} 0 ${edge + down}Z`;
};

/**
 * El planeta a contraluz. La luz asoma en `light` (0–100): en la portada, la hora que es; en el login,
 * un punto fijo. Todo en porcentajes, así que llena la caja que lo contiene.
 */
export function Horizon({ id, top, light, sag = SAG, glow = 0.42, reach = 40, weight = 1, className }: {
  id: string;
  /** Punto más alto del horizonte. */
  top: number;
  light: number;
  sag?: number;
  glow?: number;
  /** Altura del resplandor. */
  reach?: number;
  /** Grosor de la línea: en cajas altas, menor (va en % de la altura). */
  weight?: number;
  className?: string;
}) {
  const y = top + bend(light, sag);
  const edge = top + sag;
  return (
    <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <defs>
        <radialGradient id={`${id}-glow`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform={`translate(${light} ${y}) scale(60 ${reach})`}>
          <stop offset="0" stopColor="#fff" stopOpacity={glow} />
          <stop offset=".22" stopColor="#fff" stopOpacity={glow * 0.42} />
          <stop offset=".6" stopColor="#fff" stopOpacity={glow * 0.11} />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        {/* Encendido hasta la luz; después, casi apagado: esa parte del día no ha llegado */}
        <linearGradient id={`${id}-limb`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity=".4" />
          <stop offset={Math.max(0.01, light / 100 - 0.12)} stopColor="#fff" stopOpacity=".75" />
          <stop offset={light / 100} stopColor="#fff" />
          <stop offset={Math.min(1, light / 100 + 0.1)} stopColor="#fff" stopOpacity=".3" />
          <stop offset="1" stopColor="#fff" stopOpacity=".18" />
        </linearGradient>
        <radialGradient id={`${id}-glint`} gradientUnits="userSpaceOnUse" cx={light} cy={y} r="13">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".35" stopColor="#fff" stopOpacity=".55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id}-glow)`} />
      <path d={`M0 ${edge}Q50 ${top - sag} 100 ${edge}V100H0Z`} fill="#000" />
      <path d={band(top, sag, 0.25 * weight, 0.25 * weight)} fill={`url(#${id}-limb)`} />
      <path d={band(top, sag, 1.5 * weight, 1.5 * weight)} fill={`url(#${id}-glint)`} opacity=".3" />
      <path d={band(top, sag, 0.7 * weight, 0.7 * weight)} fill={`url(#${id}-glint)`} />
    </svg>
  );
}
