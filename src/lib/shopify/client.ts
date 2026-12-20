/**
 * Cliente mínimo de la Admin GraphQL API de Shopify.
 *
 * Autenticación (2026): las apps se crean en el Dev Dashboard y, para tiendas
 * de tu propia organización, se usa el "client credentials grant": cambiamos
 * client_id + client_secret por un access token que dura 24 h.
 * Doc: https://shopify.dev/docs/apps/build/authentication-authorization/client-credentials-grant
 *
 * Variables de entorno por tienda (envKey = MONDNAH, SPOTHOG, ...):
 *   SHOPIFY_<ENVKEY>_SHOP           -> subdominio, p. ej. "mondnah" (sin .myshopify.com)
 *   SHOPIFY_<ENVKEY>_CLIENT_ID
 *   SHOPIFY_<ENVKEY>_CLIENT_SECRET
 *   SHOPIFY_<ENVKEY>_ACCESS_TOKEN   -> opcional: token fijo de una custom app antigua (legacy)
 */
export const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION ?? "2026-10";

export interface ShopCreds {
  shop: string; // dominio completo: mondnah.myshopify.com
  clientId?: string;
  clientSecret?: string;
  staticToken?: string;
}

export function credsFor(envKey: string): ShopCreds | null {
  const k = envKey.toUpperCase();
  const shopRaw = process.env[`SHOPIFY_${k}_SHOP`];
  if (!shopRaw) return null;
  const shop = shopRaw.includes(".") ? shopRaw : `${shopRaw}.myshopify.com`;
  const clientId = process.env[`SHOPIFY_${k}_CLIENT_ID`];
  const clientSecret = process.env[`SHOPIFY_${k}_CLIENT_SECRET`];
  const staticToken = process.env[`SHOPIFY_${k}_ACCESS_TOKEN`];
  if (!staticToken && !(clientId && clientSecret)) return null;
  return { shop, clientId, clientSecret, staticToken };
}

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

async function accessToken(c: ShopCreds): Promise<string> {
  if (c.staticToken) return c.staticToken;
  const cached = tokenCache.get(c.shop);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const res = await fetch(`https://${c.shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: c.clientId!,
      client_secret: c.clientSecret!,
    }),
  });
  if (!res.ok) throw new Error(`Shopify token ${c.shop}: HTTP ${res.status} ${await res.text()}`);
  const json = (await res.json()) as { access_token: string; expires_in?: number };
  tokenCache.set(c.shop, {
    token: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 86399) * 1000,
  });
  return json.access_token;
}

export class ShopifyError extends Error {}

export async function shopifyGraphql<T>(c: ShopCreds, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const token = await accessToken(c);
    const res = await fetch(`https://${c.shop}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
      body: JSON.stringify({ query, variables }),
    });
    if (res.status === 401 && !c.staticToken) {
      tokenCache.delete(c.shop);
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      continue;
    }
    const json = (await res.json()) as { data?: T; errors?: { message: string; extensions?: { code?: string } }[] };
    if (json.errors?.length) {
      if (json.errors.some((e) => e.extensions?.code === "THROTTLED")) {
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
        continue;
      }
      throw new ShopifyError(json.errors.map((e) => e.message).join("; "));
    }
    return json.data as T;
  }
  throw new ShopifyError("Shopify: demasiados reintentos");
}
