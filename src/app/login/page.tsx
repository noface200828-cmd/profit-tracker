"use client";

import { useActionState } from "react";
import { NightSky } from "@/components/night-sky";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))]">
      <NightSky />
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-[26dvh] pt-[max(2rem,env(safe-area-inset-top))]">
        <h1 className="text-[clamp(3.5rem,22vw,5.75rem)] font-semibold leading-[0.88] tracking-[-0.05em]">
          Profit
          <br />
          Tracker
        </h1>
        <p className="mt-5 text-lg leading-snug text-zinc-300">Lo que ganas de verdad, pedido a pedido.</p>
        <form action={action} className="mt-10 space-y-3">
          <label className="block text-[0.9375rem] text-zinc-300" htmlFor="password">Contraseña</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={state?.error ? true : undefined}
            aria-describedby={state?.error ? "login-error" : undefined}
            className="h-14 w-full rounded-[1.125rem] border border-zinc-500 bg-black px-4 text-base text-white outline-none focus:border-white focus:ring-1 focus:ring-white"
          />
          {state?.error && <p id="login-error" role="alert" className="text-sm text-red-400">{state.error}</p>}
          <button className="h-14 w-full rounded-[1.125rem] bg-white text-base font-semibold text-black transition hover:bg-zinc-200 active:scale-[0.99] disabled:opacity-60" disabled={pending}>
            {pending ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </div>
    </main>
  );
}
