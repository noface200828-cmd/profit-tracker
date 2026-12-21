"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { todayMadrid } from "@/lib/range";
import { getGoals, updateGoalsState } from "@/lib/server/goals";

export type FormState = { ok: boolean; error?: string } | undefined;

/** «1.250,50» -> 1250.5; vacío -> null */
const money = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim().replace(/[€%\s]/g, "");
  if (s === "") return null;
  return Number(s.includes(",") ? s.replaceAll(".", "").replace(",", ".") : s);
};
const goal = z.number({ error: "Las metas tienen que ser números." }).positive("Las metas tienen que ser mayores que cero.").max(1e7, "Esa meta es demasiado grande.").nullable();

export async function saveGoals(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = z
    .object({ day: goal, week: goal, month: goal, pot: z.number({ error: "El bote tiene que ser un número." }).min(0, "El bote va del 0 al 50 %.").max(50, "El bote va del 0 al 50 %.") })
    .safeParse({ day: money(form.get("day")), week: money(form.get("week")), month: money(form.get("month")), pot: money(form.get("pot")) ?? 0 });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const from = todayMadrid();
  const cfg = { ...parsed.data, pot: parsed.data.pot / 100, from };
  await updateGoalsState((s) => ({ ...s, configs: [...s.configs.filter((c) => c.from !== from), cfg] }));
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function addReward(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Escribe qué premio te vas a dar.").max(60, "El nombre es demasiado largo."),
      cost: z.number({ error: "Pon cuánto cuesta el premio." }).positive("El precio tiene que ser mayor que cero.").max(1e6, "Ese precio es demasiado alto."),
    })
    .safeParse({ name: String(form.get("name") ?? ""), cost: money(form.get("cost")) });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await updateGoalsState((s) => ({ ...s, rewards: [...s.rewards, { id: randomUUID(), ...parsed.data, redeemedAt: null }] }));
  revalidatePath("/objetivos");
  return { ok: true };
}

export async function removeReward(id: string) {
  // Un premio canjeado no se borra: devolvería su dinero al bote.
  await updateGoalsState((s) => ({ ...s, rewards: s.rewards.filter((r) => r.id !== id || r.redeemedAt) }));
  revalidatePath("/objetivos");
}

export async function redeemReward(id: string): Promise<{ ok: boolean }> {
  const goals = await getGoals();
  if (!goals) return { ok: false };
  let ok = false;
  await updateGoalsState((s) => {
    // El saldo se recalcula con lo guardado: dos clics seguidos no pueden gastar dos veces.
    const left = goals.potEarned - s.rewards.reduce((a, r) => a + (r.redeemedAt ? r.cost : 0), 0);
    return {
      ...s,
      rewards: s.rewards.map((r) => {
        if (r.id !== id || r.redeemedAt || r.cost > left + 0.005) return r;
        ok = true;
        return { ...r, redeemedAt: todayMadrid() };
      }),
    };
  });
  revalidatePath("/objetivos");
  return { ok };
}

/** Apunta como celebrado todo lo que se acaba de enseñar. */
export async function markCelebrated(ids: string[]) {
  const parsed = z.array(z.string().max(80)).max(5000).safeParse(ids);
  if (!parsed.success) return;
  await updateGoalsState((s) => ({ ...s, seen: [...new Set([...(s.seen ?? []), ...parsed.data])] }));
  revalidatePath("/", "layout");
}
