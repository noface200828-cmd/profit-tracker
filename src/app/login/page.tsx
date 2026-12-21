"use client";

import { useActionState } from "react";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <main className="flex min-h-dvh items-center justify-center p-[max(1.5rem,env(safe-area-inset-top))]">
      <form action={action} className="card w-full max-w-sm space-y-4 p-6">
        <div>
          <div className="text-lg font-semibold">Profit Tracker</div>
          <p className="text-sm text-zinc-400">Acceso privado</p>
        </div>
        <div>
          <label className="label" htmlFor="password">Contraseña</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus className="input" />
        </div>
        {state?.error && <p className="text-sm text-red-400">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending}>
          {pending ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}
