"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkPassword } from "@/lib/auth/password";
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth/session";

export async function login(_prev: { error?: string } | undefined, form: FormData) {
  const password = String(form.get("password") ?? "");
  if (!(await checkPassword(password))) return { error: "Contraseña incorrecta" };
  const jar = await cookies();
  // Con `npm start` en tu ordenador la app va por http y Safari descarta las cookies «secure».
  const proto = (await headers()).get("x-forwarded-proto");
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
