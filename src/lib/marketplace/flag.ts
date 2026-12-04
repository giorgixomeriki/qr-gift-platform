import { MARKETPLACES, PLATFORMS, type Marketplace } from "./platforms";

/**
 * External marketplace orders (migrations/0034, 0037). Two levels, both OFF by
 * default:
 *
 *  1. MARKETPLACE_ORDERS_ENABLED=1: the admin module exists (page, nav, card
 *     route). While off, the page answers 404 and every action refuses.
 *  2. Per channel: MARKETPLACE_ETSY_ENABLED, MARKETPLACE_FIVERR_ENABLED,
 *     MARKETPLACE_GUMROAD_ENABLED, MARKETPLACE_PAYHIP_ENABLED,
 *     MARKETPLACE_MANUAL_ENABLED (=1). A channel that is off cannot record,
 *     verify, start or activate new work. Orders already recorded can still be
 *     delivered, cancelled or refunded, so switching a channel off never strands
 *     a buyer.
 *
 * Switch a channel on only after that platform has confirmed in writing that
 * the product and delivery are allowed, and the owner approves
 * (docs/international/marketplaces/MULTI_MARKETPLACE_ADMIN.md).
 */
export function marketplaceOrdersEnabled(): boolean {
  return process.env.MARKETPLACE_ORDERS_ENABLED === "1";
}

export function marketplaceChannelEnabled(marketplace: Marketplace): boolean {
  return marketplaceOrdersEnabled() && process.env[PLATFORMS[marketplace].flag] === "1";
}

export function enabledMarketplaces(): Marketplace[] {
  return MARKETPLACES.filter((m) => marketplaceChannelEnabled(m));
}
