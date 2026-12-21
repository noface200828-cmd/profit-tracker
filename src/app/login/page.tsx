"use client";

import { useActionState } from "react";
import { NightSky } from "@/components/night-sky";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))]">
      <NightSky />
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-[30dvh] pt-[max(2rem,env(safe-area-inset-top))]">
        <h1 className="text-[clamp(3.25rem,17vw,4.75rem)] font-semibold leading-[0.92] tracking-[-0.06em]">
          Profit
          <br />
          Tracker
        </h1>
        <p className="mt-4 text-base text-zinc-300">Lo que ganas de verdad, pedido a pedido.</p>
        <form action={action} className="mt-8 space-y-3">
          <label className="block text-sm text-zinc-300" htmlFor="password">Contraseña</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={state?.error ? true : undefined}
            aria-describedby={state?.error ? "login-error" : undefined}
            className="h-14 w-full rounded-2xl border border-zinc-600 bg-black px-4 text-base text-white outline-none focus:border-white focus:ring-1 focus:ring-white"
          />
          {state?.error && <p id="login-error" role="alert" className="text-sm text-red-400">{state.error}</p>}
          <button className="h-14 w-full rounded-2xl bg-white text-base font-semibold text-black transition hover:bg-zinc-200 active:scale-[0.99] disabled:opacity-60" disabled={pending}>
            {pending ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </div>
    </main>
  );
}
