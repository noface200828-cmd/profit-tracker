/**
 * Prepara las variables para Vercel y las copia al portapapeles (Mac), listas para un solo pegado.
 * Lee .env.local y, si hace falta, otros archivos: npm run claves -- ../otro/.env.local
 * (de esos otros solo coge DATABASE_URL y DATABASE_PASSWORD). No imprime ni guarda ningún valor.
 */
import bcrypt from "bcryptjs";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const read = (f: string): Record<string, string> =>
  Object.fromEntries(
    readFileSync(f, "utf8")
      .split("\n")
      .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
      .filter((m) => m !== null)
      .map((m) => [m[1], m[2].trim().replace(/^(["'])(.*)\1$/, "$2")]),
  );
const fail = (t: string): never => {
  console.error(t);
  process.exit(1);
};
const ask = (label: string) =>
  new Promise<string>((ok) => {
    process.stdout.write(label);
    process.stdin.setRawMode?.(true);
    process.stdin.resume();
    let s = "";
    const on = (b: Buffer) => {
      for (const c of b.toString()) {
        if (c === "\u0003") process.exit(1);
        if (c === "\r" || c === "\n") {
          process.stdin.off("data", on);
          process.stdin.pause();
          console.log();
          return ok(s);
        }
        s = c === "\u007f" ? s.slice(0, -1) : c < " " ? s : s + c;
      }
    };
    process.stdin.on("data", on);
  });

/** Mete la contraseña en la URL si va aparte. */
export function databaseUrl(url: string, password?: string) {
  if (!password) return url;
  const u = new URL(url.replace("[YOUR-PASSWORD]", ""));
  u.password = encodeURIComponent(password);
  return u.toString();
}

async function main() {
  const env = read(".env.local");
  for (const f of process.argv.slice(2)) {
    const { DATABASE_URL, DATABASE_PASSWORD } = read(f);
    if (DATABASE_URL) Object.assign(env, { DATABASE_URL, DATABASE_PASSWORD });
  }
  if (!env.DATABASE_URL) fail("Falta DATABASE_URL (Supabase).");
  if (!env.STORES) fail("Falta STORES en .env.local.");
  const pw = await ask("Contraseña para entrar en la app (no se ve al escribir): ");
  if (pw.length < 10) fail("Tiene que tener 10 caracteres o más. Vuelve a lanzarlo.");
  if (pw !== (await ask("Otra vez: "))) fail("No coinciden. Vuelve a lanzarlo.");
  const out: Record<string, string> = {
    APP_PASSWORD_HASH: Buffer.from(bcrypt.hashSync(pw, 12)).toString("base64"),
    SESSION_SECRET: randomBytes(48).toString("base64url"),
    CRON_SECRET: randomBytes(48).toString("base64url"),
    DATABASE_URL: databaseUrl(env.DATABASE_URL, env.DATABASE_PASSWORD),
  };
  for (const [k, v] of Object.entries(env)) if (v && /^(STORES|SHOPIFY_|PRINTIFY_)/.test(k)) out[k] = v;
  const text = Object.entries(out).map(([k, v]) => `${k}=${/^[\w.:/@=%-]+$/.test(v) ? v : `"${v}"`}`).join("\n");
  execFileSync("pbcopy", { input: text + "\n" });
  console.log(`Copiado: ${Object.keys(out).length} variables. Pégalas en Vercel (Environment Variables) y luego copia otra cosa.`);
}
if (process.argv[1]?.endsWith("claves.ts")) void main();
