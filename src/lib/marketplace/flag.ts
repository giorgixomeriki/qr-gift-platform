/**
 * External marketplace orders (migrations/0034): OFF unless
 * MARKETPLACE_ORDERS_ENABLED=1. While off, the admin page answers 404, its
 * actions refuse and the navigation hides it. Switch on only after the
 * marketplace has confirmed in writing that the product is allowed
 * (docs/international/ETSY_FULFILLMENT_MODELS.md) and the owner approves.
 */
export function marketplaceOrdersEnabled(): boolean {
  return process.env.MARKETPLACE_ORDERS_ENABLED === "1";
}
