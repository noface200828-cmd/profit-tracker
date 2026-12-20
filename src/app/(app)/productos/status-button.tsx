"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setProductStatusAction } from "./actions";

/** Botón "Matar producto" / "Volver a activar". */
export function StatusButton({ id, status }: { id: string; status: "active" | "killed" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const next = status === "active" ? "killed" : "active";
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        className={next === "killed" ? "btn" : "btn-primary"}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await setProductStatusAction(id, next);
            if (!r.ok) setError(r.error ?? "No se ha podido guardar.");
            else router.refresh();
          })
        }
      >
        {pending ? "Guardando…" : next === "killed" ? "Matar producto" : "Volver a activar"}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </div>
  );
}
