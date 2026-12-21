import Link from "next/link";
import { Moon } from "@/components/moon";
import type { GoalPeriod } from "@/lib/calc";
import { eur, eurShort, pct } from "@/lib/format";

/**
 * La luna del cielo de hoy: se llena según la meta del día y lleva a Objetivos.
 * La meta es siempre de todas las tiendas y solo cuenta pedidos con el coste completo; si eso la
 * separa de la cifra grande, se dice.
 */
export function TodayMoon({ day, streak, filtered, incomplete }: { day: GoalPeriod | undefined; streak: number; filtered: boolean; incomplete: boolean }) {
  const { goal, profit, done } = day ?? { goal: null, profit: 0, done: false };
  const part = goal ? Math.min(1, Math.max(0, profit / goal)) : 0;
  const notes = [
    goal != null && (done ? `Llevas ${eur(profit)} de ${eurShort(goal)}` : `Meta de hoy: ${eurShort(goal)}`),
    goal != null && filtered && "con todas las tiendas",
    goal != null && incomplete && "sin contar pedidos sin coste",
    goal != null && !filtered && !incomplete && streak > 0 && `racha de ${streak} ${streak === 1 ? "día" : "días"}`,
  ].filter(Boolean);
  return (
    <Link href="/objetivos" className="group flex w-fit max-w-full items-center gap-4 rounded-3xl pr-2">
      <Moon value={part} size={72} label={goal == null ? "Luna sin meta todavía" : `Luna al ${pct(part)} de la meta de hoy`} />
      <span className="min-w-0">
        <span className="num block text-[1.0625rem] font-semibold leading-6 tracking-[-0.02em] text-white underline decoration-transparent underline-offset-4 transition group-hover:decoration-white">
          {goal == null ? "La luna espera tu meta" : done ? "Meta de hoy cumplida" : `Te faltan ${eur(goal - profit)}`}
        </span>
        <span className="num mt-0.5 block text-[0.8125rem] leading-[1.125rem] text-zinc-400">
          {goal == null ? "Se propone sola con tres días de ventas, o ponla tú en Objetivos" : notes.join(", ")}
        </span>
      </span>
    </Link>
  );
}
