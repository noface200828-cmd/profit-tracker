const MONEY = "shopMoney { amount currencyCode } presentmentMoney { amount currencyCode }";

export const ORDER_FIELDS = `
  id
  legacyResourceId
  name
  processedAt
  updatedAt
  cancelledAt
  test
  taxesIncluded
  currencyCode
  presentmentCurrencyCode
  displayFinancialStatus
  displayFulfillmentStatus
  totalTaxSet { ${MONEY} }
  shippingAddress { countryCodeV2 }
  billingAddress { countryCodeV2 }
  shippingLines(first: 5) { nodes { originalPriceSet { ${MONEY} } discountedPriceSet { ${MONEY} } } }
  lineItems(first: 100) {
    nodes {
      id
      title
      variantTitle
      sku
      quantity
      originalUnitPriceSet { ${MONEY} }
      totalDiscountSet { ${MONEY} }
      discountAllocations { allocatedAmountSet { ${MONEY} } }
      variant { id }
      product { id }
    }
  }
  refunds {
    id
    createdAt
    totalRefundedSet { ${MONEY} }
    refundLineItems(first: 100) {
      nodes {
        quantity
        restockType
        subtotalSet { ${MONEY} }
        totalTaxSet { ${MONEY} }
        lineItem { variant { id } }
      }
    }
  }
  transactions {
    kind
    status
    gateway
    amountSet { ${MONEY} }
    fees { amount { amount currencyCode } }
  }
`;

export const ORDERS_QUERY = `
query Orders($cursor: String, $query: String) {
  orders(first: 50, after: $cursor, query: $query, sortKey: UPDATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes { ${ORDER_FIELDS} }
  }
}`;

export const ORDER_QUERY = `
query Order($id: ID!) {
  order(id: $id) { ${ORDER_FIELDS} }
}`;

const PRODUCT_FIELDS = `
  id
  title
  status
  createdAt
  updatedAt
  featuredMedia { preview { image { url } } }
  variants(first: 100) { nodes { id title sku price } }
`;

export const PRODUCTS_QUERY = `
query Products($cursor: String, $query: String) {
  products(first: 50, after: $cursor, query: $query) {
    pageInfo { hasNextPage endCursor }
    nodes { ${PRODUCT_FIELDS} }
  }
}`;

export const PRODUCT_QUERY = `
query Product($id: ID!) {
  product(id: $id) { ${PRODUCT_FIELDS} }
}`;

export const SHOP_QUERY = `query { shop { name currencyCode myshopifyDomain ianaTimezone } }`;

export const WEBHOOK_CREATE = `
mutation WebhookCreate($topic: WebhookSubscriptionTopic!, $uri: String!) {
  webhookSubscriptionCreate(topic: $topic, webhookSubscription: { uri: $uri, format: JSON }) {
    webhookSubscription { id topic }
    userErrors { field message }
  }
}`;

export const WEBHOOKS_LIST = `
query { webhookSubscriptions(first: 50) { nodes { id topic uri } } }`;
