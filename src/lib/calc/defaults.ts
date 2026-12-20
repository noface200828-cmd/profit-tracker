import type { CalcSettings } from "./types";

/**
 * Ajustes por defecto. Todos son editables en /ajustes.
 * - IVA: Igor NO está en OSS -> por defecto IVA español (21 %) en toda la UE.
 *   Si se da de alta en OSS: tipo del país del cliente (DE 19 %, IT 22 %, ES 21 %).
 * - Precios con IVA incluido (confirmado por Igor).
 * - Shopify Payments: la comisión real llega de la API; esta regla es solo el plan B.
 * - Plan Basic de Shopify: 2 % de comisión de transacción SOLO si usas una pasarela
 *   externa (PayPal, etc.). Con Shopify Payments es 0.
 */
export const DEFAULT_SETTINGS: CalcSettings = {
  vatRates: { DE: 0.19, IT: 0.22, ES: 0.21 },
  vatRegime: "origin",
  defaultEuVatRate: 0.21,
  pricesIncludeVat: true,
  vatMode: "computed",
  gatewayFeeRules: {
    default: { pct: 0.019, fixed: 0.25 },
    shopify_payments: { pct: 0.019, fixed: 0.25 },
    paypal: { pct: 0.0349, fixed: 0.35 },
  },
  shopifyTransactionFeePct: 0.02,
  shopifyNativeGateways: ["shopify_payments", "manual", "gift_card"],
  timezone: "Europe/Madrid",
};
