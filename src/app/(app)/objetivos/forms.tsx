"use client";

import { useActionState, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Moon } from "@/components/moon";
import { eur, eurShort, num } from "@/lib/format";
import { shortDate } from "@/lib/goal-text";
import type { Reward } from "@/lib/server/goals";
import { addReward, redeemReward, removeReward, saveGoals } from "./actions";

const IDEAS = [
  { name: "Una cena fuera", cost: 40 },
  { name: "Unas zapatillas", cost: 120 },
  { name: "Un finde fuera", cost: 300 },
];

export function Rewards({ pot, earned, pct: share, rewards }: { pot: number; earned: number; pct: number; rewards: Reward[] }) {
  const [state, add, adding] = useActionState(addReward, undefined);
  const [busy, start] = useTransition();
  const [won, setWon] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const open = rewards.filter((r) => !r.redeemedAt).sort((a, b) => a.cost - b.cost);
  const done = rewards.filter((r) => r.redeemedAt).sort((a, b) => b.redeemedAt!.localeCompare(a.redeemedAt!));
  const ideas = IDEAS.filter((i) => !rewards.some((r) => r.name === i.name));

  const suggest = (i: (typeof IDEAS)[number]) => {
    const f = new FormData();
    f.set("name", i.name);
    f.set("cost", String(i.cost));
    start(async () => void (await addReward(undefined, f)));
  };
  const redeem = (r: Reward) =>
    start(async () => {
      const { ok } = await redeemReward(r.id);
      setError(!ok);
      setWon(ok ? r.name : null);
    });

  return (
    <section className="rounded-3xl bg-white p-5 text-black sm:p-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-14">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Tu bote de premios</h2>
          <div className="num mt-3 text-5xl font-semibold tracking-tight sm:text-6xl">{eur(pot)}</div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-600">
            Cada día y cada semana que cumples, el {num(share * 100)} % de ese beneficio va al bote. Es dinero que te has ganado gastar en ti.
            La app solo lleva la cuenta, no mueve nada.
          </p>
          {earned > pot + 0.005 && <p className="num mt-2 text-sm text-zinc-600">Has juntado {eur(earned)} en total.</p>}
        </div>

        <div>
          <p aria-live="polite" className="text-sm font-semibold empty:hidden">
            {won ? `«${won}» es tuyo. Disfrútalo.` : error ? "El bote ya no llega para ese premio." : ""}
          </p>
          {open.length > 0 ? (
            <ul className="divide-y divide-zinc-200">
              {open.map((r) => {
                const ready = pot + 0.005 >= r.cost;
                return (
                  <li key={r.id} className="flex items-center gap-4 py-3">
                    <div className="rounded-full bg-black p-1"><Moon value={pot / r.cost} size={36} /></div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{r.name}</div>
                      <div className="num text-xs text-zinc-600">{eurShort(r.cost)}{!ready && `, te faltan ${eur(r.cost - pot)}`}</div>
                    </div>
                    {ready ? (
                      <button type="button" disabled={busy} onClick={() => redeem(r)} className="rounded-xl bg-black px-4 py-2 max-lg:min-h-11 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50">
                        Canjear
                      </button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => start(() => removeReward(r.id))} aria-label={`Quitar ${r.name}`} className="-mr-2 flex h-11 w-11 items-center justify-center text-zinc-500 hover:text-black">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-zinc-600">Elige por qué premio vas a ir. Cuando el bote llegue, lo canjeas.</p>
          )}

          {ideas.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-zinc-600">Ideas:</span>
              {ideas.map((i) => (
                <button key={i.name} type="button" disabled={busy} onClick={() => suggest(i)} className="rounded-full border border-zinc-300 px-3 py-1 max-lg:min-h-11 transition hover:border-black disabled:opacity-50">
                  {i.name}, {eurShort(i.cost)}
                </button>
              ))}
            </div>
          )}
          <form action={add} className="mt-4 flex flex-wrap gap-2">
            <input name="name" required maxLength={60} placeholder="Otro premio" aria-label="Nombre del premio" className="min-w-0 flex-[2_1_10rem] rounded-xl border border-zinc-300 px-3 py-2 text-sm max-lg:min-h-11 outline-none placeholder:text-zinc-500 focus:border-black" />
            <input name="cost" required inputMode="decimal" placeholder="Precio €" aria-label="Precio en euros" className="w-24 rounded-xl border border-zinc-300 px-3 py-2 text-sm max-lg:min-h-11 outline-none placeholder:text-zinc-500 focus:border-black" />
            <button disabled={adding} className="rounded-xl border border-black px-4 py-2 max-lg:min-h-11 text-sm font-semibold transition hover:bg-black hover:text-white disabled:opacity-50">Añadir</button>
          </form>
          {state?.error && <p className="mt-2 text-sm font-medium text-red-600">{state.error}</p>}

          {done.length > 0 && (
            <details className="mt-5 text-sm">
              <summary className="cursor-pointer py-3 text-zinc-600">Premios canjeados ({done.length})</summary>
              <ul className="num mt-2 space-y-1 text-zinc-600">
                {done.map((r) => <li key={r.id}>{r.name}, {eurShort(r.cost)}, el {shortDate(r.redeemedAt!)}</li>)}
              </ul>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}

type Goals = { day: number | null; week: number | null; month: number | null };
const s = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

export function GoalsForm({ current, proposed }: { current: Goals & { pot: number }; proposed: Goals }) {
  const [state, action, saving] = useActionState(saveGoals, undefined);
  const field = (name: keyof Goals, label: string) => (
    <div>
      <label className="label" htmlFor={`goal-${name}`}>{label}</label>
      <input id={`goal-${name}`} name={name} inputMode="decimal" defaultValue={s(current[name])} placeholder={proposed[name] ? `${eurShort(proposed[name])} (automática)` : "automática"} className="input" />
    </div>
  );
  return (
    <details className="group border-t border-zinc-900 pt-6">
      <summary className="cursor-pointer py-2 text-lg font-semibold tracking-tight">Cambiar mis metas</summary>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
        Si dejas una casilla vacía, la meta la pongo yo con tu beneficio medio de las cuatro semanas anteriores: la del día pide un 80 % de esa media,
        para mantener la racha; la semana un 10 % más y el mes un 15 % más, para crecer. Lo que cambies vale desde hoy y no toca lo ya conseguido.
      </p>
      <form action={action} className="mt-4 grid grid-cols-2 items-end gap-3 lg:grid-cols-5">
        {field("day", "Beneficio al día (€)")}
        {field("week", "Beneficio a la semana (€)")}
        {field("month", "Beneficio al mes (€)")}
        <div>
          <label className="label" htmlFor="goal-pot">Va al bote (%)</label>
          <input id="goal-pot" name="pot" inputMode="decimal" defaultValue={s(Math.round(current.pot * 1000) / 10)} className="input" />
        </div>
        <button className="btn-primary" disabled={saving}>{saving ? "Guardando…" : "Guardar metas"}</button>
      </form>
      {state && <p aria-live="polite" className={state.ok ? "mt-3 text-sm" : "mt-3 text-sm text-red-400"}>{state.ok ? "Metas guardadas." : state.error}</p>}
    </details>
  );
}
