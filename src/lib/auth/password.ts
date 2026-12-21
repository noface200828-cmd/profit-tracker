import bcrypt from "bcryptjs";
import { timingSafeEqual } from "node:crypto";

/**
 * Comprueba la contraseña del único usuario.
 * - APP_PASSWORD_HASH: hash bcrypt (recomendado en producción), tal cual o en base64 (sin los «$», que algunos sitios interpretan).
 *   Genera uno con `npm run claves` o `npm run hash-password`.
 * - APP_PASSWORD: contraseña en claro (cómodo en local).
 */
export async function checkPassword(input: string): Promise<boolean> {
  const hash = process.env.APP_PASSWORD_HASH;
  if (hash) return bcrypt.compare(input, hash.startsWith("$") ? hash : Buffer.from(hash, "base64").toString());
  const plain = process.env.APP_PASSWORD;
  if (!plain) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(plain);
  return a.length === b.length && timingSafeEqual(a, b);
}
