import { createHmac, timingSafeEqual } from "node:crypto";

/** Verifica la firma HMAC-SHA256 (base64) de un webhook de Shopify sobre el cuerpo en bruto. */
export function verifyShopifyHmac(rawBody: string, headerHmac: string | null, secret: string | undefined): boolean {
  if (!secret || !headerHmac) return false;
  const digest = createHmac("sha256", secret).update(rawBody, "utf8").digest("base64");
  const a = Buffer.from(digest, "utf8");
  const b = Buffer.from(headerHmac, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export const WEBHOOK_TOPICS = [
  "ORDERS_CREATE",
  "ORDERS_UPDATED",
  "ORDERS_CANCELLED",
  "REFUNDS_CREATE",
  "PRODUCTS_CREATE",
  "PRODUCTS_UPDATE",
  "PRODUCTS_DELETE",
] as const;
