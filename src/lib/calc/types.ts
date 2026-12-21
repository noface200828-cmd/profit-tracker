/**
 * Tipos del motor de cálculo. Este módulo es PURO: no importa nada de la BD,
 * de Next.js ni de la UI. Todo entra como datos y sale como datos, así que
 * se puede testear de forma aislada.
 *
 * Convención de importes: números en la moneda indicada (normalmente EUR),
 * sin redondear. Se redondea solo al mostrar.
 */

/** Coste de envío del proveedor: primera unidad del pedido y cada unidad adicional. */
export interface ShippingCost {
  first: number;
  additional: number;
}

/** Un registro del historial de costes de una variante (vigente desde una fecha). */
export interface VariantCost {
  variantKey: string;
  /** yyyy-mm-dd (zona Europe/Madrid). El coste aplica a pedidos desde ese día. */
  effectiveFrom: string;
  productCost: number;
  handlingCost: number;
  /** Claves: código ISO de país (DE, IT, ...) o "REST" para el resto. */
  shipping: Record<string, ShippingCost>;
}

export interface OrderLine {
  /** Identificador estable de la variante (p. ej. GID de Shopify). null si se borró. */
  variantKey: string | null;
  productKey: string | null;
  title: string;
  variantTitle?: string | null;
  quantity: number;
  /** Precio unitario tal y como se cobró (con IVA si la tienda incluye IVA). */
  unitPrice: number;
  /** Descuento total asignado a esta línea. */
  discount: number;
  /** SKU de la línea (para casar con el proveedor). */
  sku?: string | null;
}

export interface RefundLine {
  variantKey: string | null;
  quantity: number;
  /** Importe reembolsado de la línea (con IVA si la tienda incluye IVA). */
  subtotal: number;
  /**
   * true si las unidades NO llegaron a enviarse (cancelación antes de cumplir):
   * entonces no hay coste de producto/envío para ellas.
   */
  restock: boolean;
}

export interface Refund {
  createdAt: string;
  /** Dinero total devuelto al cliente en este reembolso (líneas + envío + ajustes). */
  amount: number;
  lines: RefundLine[];
}

export type TransactionKind =
  | "SALE"
  | "CAPTURE"
  | "AUTHORIZATION"
  | "REFUND"
  | "VOID"
  | "CHANGE"
  | "EMV_AUTHORIZATION"
  | "SUGGESTED_REFUND";

export interface Transaction {
  kind: TransactionKind | string;
  status: string;
  gateway: string;
  amount: number;
  /** Comisión real (Shopify Payments la informa). null si no se conoce. */
  fee: number | null;
}

export interface OrderInput {
  id: string;
  storeId: string;
  name: string;
  /** ISO datetime (UTC) */
  processedAt: string;
  currency: string;
  /** Multiplicador de la moneda del pedido a EUR. 1 si ya es EUR. */
  fxRateToEur: number;
  /** País de envío (ISO-2). */
  countryCode: string | null;
  /** Si los precios del pedido incluyen IVA. null = usar el ajuste global. */
  taxesIncluded: boolean | null;
  lines: OrderLine[];
  shippingCharged: number;
  shippingDiscount: number;
  /** IVA total que informa Shopify (en la moneda del pedido). */
  totalTax: number | null;
  refunds: Refund[];
  transactions: Transaction[];
  cancelled: boolean;
  test?: boolean;
  /**
   * Coste real que informa el proveedor (Printify...) para este pedido, ya en EUR.
   * Si existe, MANDA sobre el coste manual.
   */
  /**
   * Coste real del proveedor para el pedido. Si trae `skus`, solo cubre las líneas con
   * esos SKU; el resto usa el coste manual (o queda sin coste). Sin `skus`, cubre todo.
   */
  supplierCost?: {
    total: number;
    /** Parte de `total` que es envío (EUR). El resto (producto e impuestos) va a coste de producto. */
    shipping?: number;
    source: string;
    skus?: string[] | null;
  } | null;
}

export interface FeeRule {
  pct: number; // 0.019 = 1,9 %
  fixed: number; // en EUR
}

export interface CalcSettings {
  /** Tipos de IVA por país (0.19 = 19 %). */
  vatRates: Record<string, number>;
  /**
   * "origin": no estás en OSS -> se aplica el IVA español (ES) a todas las ventas UE.
   *           Válido mientras las ventas a distancia a otros países UE no superen 10.000 €/año.
   * "oss":    estás en OSS -> se aplica el IVA del país del cliente.
   */
  vatRegime: "origin" | "oss";
  /** Tipo para países UE sin tipo configurado (solo régimen OSS). */
  defaultEuVatRate: number;
  /** Si los precios incluyen IVA cuando el pedido no lo dice. */
  pricesIncludeVat: boolean;
  /**
   * "computed": IVA calculado con el tipo del país del cliente (OSS).
   * "shopify": usar el IVA que informa Shopify en cada pedido.
   */
  vatMode: "computed" | "shopify";
  /** Regla de comisión por pasarela cuando no hay comisión real. Clave = gateway o "default". */
  gatewayFeeRules: Record<string, FeeRule>;
  /** Comisión de transacción de Shopify (plan) para pasarelas externas. 0.02 = 2 %. */
  shopifyTransactionFeePct: number;
  /** Pasarelas que no pagan la comisión de transacción de Shopify. */
  shopifyNativeGateways: string[];
  timezone: string;
  /**
   * "Contar desde" (yyyy-mm-dd). Si está puesto, los pedidos anteriores no cuentan
   * y los gastos fijos empiezan, como pronto, ese día. Los datos no se borran.
   */
  countFrom?: string | null;
}

export interface LineProfit {
  variantKey: string | null;
  productKey: string | null;
  title: string;
  variantTitle?: string | null;
  quantity: number;
  /** Lo que pagó el cliente por la línea (incl. su parte de envío), menos reembolsos. */
  netCollected: number;
  vat: number;
  fees: number;
  cogs: number;
  profitBeforeVat: number;
  profitAfterVat: number;
  missingCost: boolean;
}

export type CogsSource = "supplier" | "manual" | "missing" | "partial";

export interface OrderProfit {
  orderId: string;
  storeId: string;
  name: string;
  /** yyyy-mm-dd en la zona horaria configurada. */
  day: string;
  country: string | null;
  vatRate: number;
  taxesIncluded: boolean;
  units: number;
  /** Subtotal + envío cobrado (+ IVA añadido si los precios no lo incluyen), antes de descuentos. */
  grossSales: number;
  discounts: number;
  /** Lo que pagó el cliente = grossSales − discounts. */
  collected: number;
  refunds: number;
  /** collected − refunds */
  netCollected: number;
  /** IVA a liquidar (neto de reembolsos). */
  vat: number;
  /** Ingresos netos sin IVA = netCollected − vat */
  netRevenue: number;
  gatewayFees: number;
  shopifyFees: number;
  cogsProduct: number;
  cogsShipping: number;
  cogs: number;
  cogsSource: CogsSource;
  /** Beneficio SIN restar el IVA (sobre lo que cobra el cliente). */
  profitBeforeVat: number;
  /** Beneficio con el IVA descontado (el real). */
  profitAfterVat: number;
  marginAfterVat: number | null;
  marginBeforeVat: number | null;
  incomplete: boolean;
  missingCostVariants: string[];
  usedFeeFallback: boolean;
  lines: LineProfit[];
}

export type ExpensePeriod = "monthly" | "yearly" | "once";

export interface ExpenseInput {
  id: string;
  name: string;
  /** Importe en EUR por periodo. */
  amount: number;
  period: ExpensePeriod;
  /** yyyy-mm-dd */
  startDate: string;
  endDate: string | null;
  /** null = compartido entre todas las tiendas. */
  storeId: string | null;
  missingAmount?: boolean;
}
