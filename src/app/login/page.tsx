"use client";

import { useActionState } from "react";
import { Moon } from "@/components/moon";
import { login } from "./actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <form action={action} className="w-full max-w-xs space-y-5">
        <Moon value={0.25} size={72} />
        <h1 className="text-2xl font-semibold tracking-tight">Profit Tracker</h1>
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
