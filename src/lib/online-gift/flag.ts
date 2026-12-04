/**
 * Direct online digital gifts (migrations/0033): OFF unless
 * ONLINE_GIFT_ENABLED=1. While off, the home page shows no entry point and
 * /gift, /gift/{token} and their downloads answer 404 — nothing new is
 * reachable. Read on the server per request, so switching it needs no
 * rebuild. Independent of CHECKOUT_ENABLED: an online gift is paid through
 * the same checkout gate as a physical card, so with checkout closed it can
 * be created and previewed but not paid.
 *
 * The database has its own off switch: suspending the house partner
 * (partners.is_direct_online) refuses new online QRs and online checkout.
 */
export function onlineGiftEnabled(): boolean {
  return process.env.ONLINE_GIFT_ENABLED === "1";
}
