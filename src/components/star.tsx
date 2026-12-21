/** Estrella de cuatro puntas: la misma forma en el cielo de hoy, el login y el icono de la app. */
export const STAR_PATH = "M12 0C12.9 7.6 16.4 11.1 24 12C16.4 12.9 12.9 16.4 12 24C11.1 16.4 7.6 12.9 0 12C7.6 11.1 11.1 7.6 12 0Z";

/** `hollow` = beneficio estimado (al pedido le falta el coste). */
export function Star({ size, hollow = false, className }: { size: number; hollow?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="-1 -1 26 26" className={className} aria-hidden>
      <path d={STAR_PATH} fill={hollow ? "#000" : "currentColor"} stroke="currentColor" strokeWidth={hollow ? 1.8 : 0} strokeLinejoin="round" />
    </svg>
  );
}
