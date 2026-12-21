import type { SupplierAdapter, SupplierOrderCost } from "./types";

/**
 * Printify API v1. Token personal: Printify > My profile > Connections > Generate.
 * Variables: PRINTIFY_API_TOKEN, PRINTIFY_CURRENCY (EUR por defecto).
 *
 * Los importes de Printify vienen en céntimos. Casamos con Shopify por
 * metadata.shop_order_id (= legacyResourceId del pedido de Shopify).
 *
 * Verificado con pedidos reales (dic 2026): line_items[].cost es el coste TOTAL de la línea
 * (ya multiplicado por la cantidad) y total_shipping es la suma de shipping_cost de las líneas.
 * total_tax es el IVA que cobra Printify (19 % en DE sobre producto + envío).
 */
const BASE = "https://api.printify.com/v1";

interface PfyOrder {
  id: string;
  status: string;
  created_at: string;
  total_price: number;
  total_shipping: number;
  total_tax: number;
  metadata?: { shop_order_id?: number | string; shop_order_label?: string };
  line_items: { cost: number; shipping_cost: number; quantity: number; metadata?: { sku?: string } }[];
}

async function pfy<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${process.env.PRINTIFY_API_TOKEN}`, "User-Agent": "profit-tracker" },
  });
  if (!res.ok) throw new Error(`Printify ${path}: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

export const printify: SupplierAdapter = {
  id: "printify",
  name: "Printify",
  isConfigured: () => !!process.env.PRINTIFY_API_TOKEN,
  async fetchOrderCosts({ sinceIso }) {
    const shops = await pfy<{ id: number; title: string }[]>("/shops.json");
    const out: SupplierOrderCost[] = [];
    const currency = process.env.PRINTIFY_CURRENCY ?? "EUR";
    for (const shop of shops) {
      for (let page = 1; page < 200; page++) {
        const res = await pfy<{ data: PfyOrder[]; last_page: number }>(
          `/shops/${shop.id}/orders.json?limit=50&page=${page}`,
        );
        let older = false;
        for (const o of res.data) {
          if (sinceIso && o.created_at < sinceIso) older = true;
          const shopOrderId = o.metadata?.shop_order_id;
          if (!shopOrderId) continue;
          const product = o.line_items.reduce((a, l) => a + l.cost, 0) / 100;
          const shipping = o.total_shipping / 100;
          out.push({
            supplierId: "printify",
            externalId: o.id,
            shopOrderId: String(shopOrderId),
            productCost: product,
            shippingCost: shipping,
            taxCost: (o.total_tax ?? 0) / 100,
            currency,
            status: o.status,
            cancelled: o.status === "canceled",
            skus: o.line_items.map((l) => l.metadata?.sku).filter((s): s is string => !!s),
          });
        }
        if (older || page >= res.last_page) break;
      }
    }
    return out;
  },
};
