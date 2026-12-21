/**
 * Capa común de proveedores. Cada proveedor con API implementa `SupplierAdapter`;
 * los que no tienen API (Teemdrop, AliExpress por ahora) usan coste manual + CSV.
 * Si un adaptador devuelve el coste real de un pedido, ese coste manda sobre el manual.
 */
export interface SupplierOrderCost {
  supplierId: string;
  externalId: string;
  /** id numérico del pedido de Shopify (legacyResourceId) para casarlo. */
  shopOrderId: string;
  productCost: number;
  shippingCost: number;
  taxCost: number;
  currency: string;
  status: string;
  /** Pedido cancelado en el proveedor: ya no cuesta nada, hay que borrar el coste guardado. */
  cancelled?: boolean;
  /** SKUs de las líneas que sirve el proveedor. Sirve para saber qué líneas de Shopify cubre. */
  skus?: string[];
}

export interface SupplierAdapter {
  id: string;
  name: string;
  isConfigured(): boolean;
  fetchOrderCosts(opts: { sinceIso?: string }): Promise<SupplierOrderCost[]>;
}
