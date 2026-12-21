"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { clearAttempts, tooManyAttempts } from "@/lib/auth/attempts";
import { checkPassword } from "@/lib/auth/password";
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth/session";

export async function login(_prev: { error?: string } | undefined, form: FormData) {
  const password = String(form.get("password") ?? "");
  // Vercel pone la IP real en x-forwarded-for y no deja falsearla.
  const h = await headers();
  const client = h.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (await tooManyAttempts(client)) return { error: "Demasiados intentos. Espera un cuarto de hora." };
  if (!(await checkPassword(password))) return { error: "Contraseña incorrecta" };
  await clearAttempts(client);
  const jar = await cookies();
  // Con `npm start` en tu ordenador la app va por http y Safari descarta las cookies «secure».
  const proto = h.get("x-forwarded-proto");
  jar.set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    secure: proto ? proto.startsWith("https") : process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
