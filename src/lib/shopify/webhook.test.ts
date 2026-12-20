import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { verifyShopifyHmac } from "./webhook";

describe("verifyShopifyHmac", () => {
  const body = JSON.stringify({ id: 1, admin_graphql_api_id: "gid://shopify/Order/1" });
  const secret = "shpss_test";
  const good = createHmac("sha256", secret).update(body).digest("base64");
  it("acepta una firma correcta", () => expect(verifyShopifyHmac(body, good, secret)).toBe(true));
  it("rechaza cuerpo manipulado", () => expect(verifyShopifyHmac(body + " ", good, secret)).toBe(false));
  it("rechaza sin secreto o sin cabecera", () => {
    expect(verifyShopifyHmac(body, good, undefined)).toBe(false);
    expect(verifyShopifyHmac(body, null, secret)).toBe(false);
  });
});
