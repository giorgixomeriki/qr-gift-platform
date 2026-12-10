import Module from "node:module";

// Same server-only shim as the other verify-*.ts scripts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleInternals = Module as any;
const nodeModuleLoad = ModuleInternals._load;
ModuleInternals._load = function (request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return nodeModuleLoad.call(this, request, ...rest);
};

const postgres = require("postgres") as typeof import("postgres");
const { generateKeyPairSync } = require("node:crypto") as typeof import("node:crypto");
const cur = require("../src/lib/currency/currency") as typeof import("../src/lib/currency/currency");
const { generatePublicToken } = require("../src/lib/security/public-token") as typeof import("../src/lib/security/public-token");
const { createOnlineGift } = require("../src/lib/online-gift/create") as typeof import("../src/lib/online-gift/create");
const { getOnlineDisplayPrice } = require("../src/lib/online-gift/price") as typeof import("../src/lib/online-gift/price");
const { startGreeting } = require("../src/lib/greetings/start") as typeof import("../src/lib/greetings/start");
const { updateGreetingMessage } = require("../src/lib/greetings/content") as typeof import("../src/lib/greetings/content");
const checkout = require("../src/lib/payments/checkout") as typeof import("../src/lib/payments/checkout");
const service = require("../src/lib/payments/service") as typeof import("../src/lib/payments/service");
const { getDefaultProductPrice } = require("../src/lib/payments/display-price") as typeof import("../src/lib/payments/display-price");
const { withAdminContext } = require("../src/db/client") as typeof import("../src/db/client");
const { getChannelMetrics, getSalesByCurrency } = require("../src/lib/dashboard/channel-metrics") as typeof import("../src/lib/dashboard/channel-metrics");
const { getAdminMetrics } = require("../src/lib/dashboard/admin-metrics") as typeof import("../src/lib/dashboard/admin-metrics");
const daily = require("../src/lib/payments/daily-report") as typeof import("../src/lib/payments/daily-report");
const { BOGPaymentProvider } = require("../src/lib/payments/providers/bog-provider") as typeof import("../src/lib/payments/providers/bog-provider");
const { mapReceipt } = require("../src/lib/payments/providers/bog/receipt") as typeof import("../src/lib/payments/providers/bog/receipt");
const { receiptSchema } = require("../src/lib/payments/providers/bog/schemas") as typeof import("../src/lib/payments/providers/bog/schemas");
const { ALL_CHECKOUT_CONSENTS } = require("../src/lib/payments/checkout-codes") as typeof import("../src/lib/payments/checkout-codes");

/**
 * verify:multicurrency — GEL / USD / EUR for direct online gifts (migrations/0042).
 *
 *  A. Currency suggestion: Georgia → GEL, euro countries → EUR, rest → USD;
 *     manual choice wins; time zone / language fallbacks; garbage ignored.
 *  B. Channel rule: physical cards are GEL always; online only while the flag is on.
 *  C. Database guards (0042): supported currencies, non-GEL only for the house
 *     partner, non-GEL orders only for DIRECT_ONLINE QRs, one active row per currency.
 *  D. Online checkout in USD / EUR / GEL: server prices, 0 commission, switch
 *     before payment re-prices, consent locks, shown-price check, wrong-currency
 *     confirmation refused, activation only after confirmed payment, refund and
 *     reconciliation in currency.
 *  E. Physical card: a USD preference still yields a GEL order with 30 % commission.
 *  F. Flag off: everything GEL, exactly as before.
 *  G. BOG adapter: USD/EUR order request, receipt mapping, refund amount.
 *  H. Statistics: GEL tables unchanged, other currencies reported separately, never summed.
 */

const migrationsUrl = process.env.MIGRATIONS_DATABASE_URL;
if (!migrationsUrl) throw new Error("MIGRATIONS_DATABASE_URL is required");
if (process.env.PAYMENTS_PROVIDER !== "TEST") throw new Error("Run with PAYMENTS_PROVIDER=TEST");
const admin = postgres(migrationsUrl, { max: 1, onnotice: () => {} });

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}
async function rejects(fn: () => Promise<unknown>, match?: RegExp): Promise<boolean> {
  try {
    await fn();
    return false;
  } catch (e) {
    const msg = `${(e as Error).name} ${(e as Error).message} ${((e as { cause?: Error }).cause?.message) ?? ""}`;
    return match ? match.test(msg) : true;
  }
}
const setFlag = (on: boolean) => {
  if (on) process.env.MULTICURRENCY_ENABLED = "1";
  else delete process.env.MULTICURRENCY_ENABLED;
};

async function main() {
  console.log("\n--- A. Currency suggestion ---");
  {
    const s = cur.suggestCurrency;
    check("A1. Georgia (edge header) → GEL", s({ geoCountry: "GE" }).currency === "GEL");
    check("A2. Germany, Bulgaria (euro since 2026), Croatia, Monaco → EUR", ["DE", "BG", "HR", "MC"].every((c) => s({ geoCountry: c }).currency === "EUR"));
    check("A3. US, UK, Poland, Ukraine, Turkey → USD", ["US", "GB", "PL", "UA", "TR"].every((c) => s({ geoCountry: c }).currency === "USD"));
    check("A4. Manual choice wins over every signal", s({ cookie: "EUR", geoCountry: "GE", tzCountry: "GE" }).currency === "EUR" && s({ cookie: "EUR" }).source === "manual");
    check("A5. A forged cookie value is ignored", s({ cookie: "BTC", geoCountry: "GE" }).currency === "GEL" && s({ cookie: "gel" }).source !== "manual");
    check("A6. Unknown edge country (XX) falls through to the time zone", s({ geoCountry: "XX", tzCountry: "GE" }).currency === "GEL");
    check("A7. Time zone Asia/Tbilisi → GE; Europe/Paris → FR; America/New_York → null", cur.countryFromTimeZone("Asia/Tbilisi") === "GE" && cur.countryFromTimeZone("Europe/Paris") === "FR" && cur.countryFromTimeZone("America/New_York") === null);
    check("A8. tz hint XX (known, not GE/euro) → USD", s({ tzCountry: "XX", acceptLanguage: "ka" }).currency === "USD");
    check("A9. Accept-Language de-AT → EUR; en-US → USD; ka → GEL", s({ acceptLanguage: "de-AT,de;q=0.9" }).currency === "EUR" && s({ acceptLanguage: "en-US,en;q=0.9" }).currency === "USD" && s({ acceptLanguage: "ka,en;q=0.8" }).currency === "GEL");
    check("A10. Nothing known → USD (source default)", s({}).currency === "USD" && s({}).source === "default");
    check("A11. Supported set is exactly GEL, USD, EUR", cur.SUPPORTED_CURRENCIES.join() === "GEL,USD,EUR" && !cur.isCurrency("GBP"));
  }

  console.log("\n--- B. Channel rule ---");
  {
    setFlag(true);
    check("B1. Physical card: USD/EUR request → GEL", service.checkoutCurrency("PHYSICAL_PARTNER", "USD") === "GEL" && service.checkoutCurrency("PHYSICAL_PARTNER", "EUR") === "GEL");
    check("B2. Online card, flag on: USD / EUR / GEL honoured", ["USD", "EUR", "GEL"].every((c) => service.checkoutCurrency("DIRECT_ONLINE", c as never) === c));
    check("B3. Online card, garbage → GEL", service.checkoutCurrency("DIRECT_ONLINE", "BTC" as never) === "GEL");
    process.env.MULTICURRENCY_CURRENCIES = "USD";
    check("B5. Only USD listed: EUR request → GEL, USD honoured", service.checkoutCurrency("DIRECT_ONLINE", "EUR") === "GEL" && service.checkoutCurrency("DIRECT_ONLINE", "USD") === "USD");
    process.env.MULTICURRENCY_CURRENCIES = "";
    check("B6. Empty list: online is GEL only", service.checkoutCurrency("DIRECT_ONLINE", "USD") === "GEL");
    delete process.env.MULTICURRENCY_CURRENCIES;
    setFlag(false);
    check("B4. Flag off: online USD → GEL", service.checkoutCurrency("DIRECT_ONLINE", "USD") === "GEL");
  }

  console.log("\n--- C. Database guards (0042) ---");
  const [product] = await admin`select id from products where key = 'PREMIUM_GREETING'`;
  const [house] = await admin`select id from partners where is_direct_online`;
  const partnerId = crypto.randomUUID();
  const batchId = crypto.randomUUID();
  await admin`insert into partners (id, slug, name, commission_rate_bps, status) values (${partnerId}, ${"mc-" + partnerId.slice(0, 8)}, 'Multicurrency partner', 3000, 'ACTIVE')`;
  await admin`insert into qr_batches (id, partner_id, label, quantity) values (${batchId}, ${partnerId}, 'mc', 20)`;
  await admin`insert into prices (product_id, partner_id, currency, amount_minor, active) values (${product!.id}, ${partnerId}, 'GEL', 1000, true)`;
  {
    const rows = await admin`select currency, amount_minor from prices where partner_id = ${house!.id} and active order by currency`;
    check("C1. House partner has EUR 499 and USD 499", rows.length === 2 && rows[0]!.currency === "EUR" && rows[0]!.amount_minor === 499 && rows[1]!.currency === "USD" && rows[1]!.amount_minor === 499);
    const gelDefault = await admin`select amount_minor from prices where partner_id is null and currency = 'GEL' and active and product_id = ${product!.id}`;
    check("C2. GEL platform default untouched (one active row)", gelDefault.length === 1);
    check("C3. GBP price refused", await rejects(() => admin`insert into prices (product_id, partner_id, currency, amount_minor) values (${product!.id}, ${house!.id}, 'GBP', 499)`, /prices_currency_supported/));
    check("C4. USD platform default refused", await rejects(() => admin`insert into prices (product_id, currency, amount_minor) values (${product!.id}, 'USD', 499)`, /direct online channel/));
    check("C5. USD price for a physical partner refused", await rejects(() => admin`insert into prices (product_id, partner_id, currency, amount_minor) values (${product!.id}, ${partnerId}, 'USD', 499)`, /direct online channel/));
    check("C6. A second active USD row for the house refused", await rejects(() => admin`insert into prices (product_id, partner_id, currency, amount_minor) values (${product!.id}, ${house!.id}, 'USD', 599)`, /prices_one_active_per_partner_product/));
    check("C7. Existing orders all valid under the new CHECK", (await admin`select count(*)::int as n from orders where currency not in ('GEL','USD','EUR')`)[0]!.n === 0);
  }

  async function physicalDraft() {
    const token = generatePublicToken();
    const qrId = crypto.randomUUID();
    await admin`insert into qr_codes (id, public_token, batch_id, partner_id, status, distribution_status, distributed_at) values (${qrId}, ${token}, ${batchId}, ${partnerId}, 'AVAILABLE', 'DISTRIBUTED', now())`;
    const g = await startGreeting(token);
    await updateGreetingMessage(g.greetingId, g.editToken, `Physical ${crypto.randomUUID()}`);
    return { qrId, token, ...g };
  }
  async function onlineDraft() {
    const g = await createOnlineGift();
    await updateGreetingMessage(g.greetingId, g.editToken, `Online ${crypto.randomUUID()}`);
    const [q] = await admin`select id from qr_codes where public_token = ${g.publicToken}`;
    return { ...g, qrId: q!.id as string };
  }
  const ordersOf = (greetingId: string) => admin`select id, status, currency, gross_amount_minor, partner_commission_minor, platform_share_minor, price_id from orders where greeting_id = ${greetingId} order by created_at`;
  const greetingStatus = async (id: string) => (await admin`select status from greetings where id = ${id}`)[0]!.status as string;
  async function pay(orderId: string, over: { amountMinor?: number; currency?: string } = {}) {
    const [p] = await admin`select provider_payment_id, amount_minor, currency from payments where order_id = ${orderId} and status = 'PENDING' order by created_at desc limit 1`;
    return service.settleConfirmedPayment(
      await service.confirmPaymentSuccess({ provider: "TEST", providerPaymentId: p!.provider_payment_id, orderId, amountMinor: over.amountMinor ?? p!.amount_minor, currency: over.currency ?? p!.currency }),
    );
  }

  console.log("\n--- C8. Order trigger: a physical card's order is GEL only ---");
  {
    const d = await physicalDraft();
    const [qr] = await admin`select partner_id from qr_codes where id = ${d.qrId}`;
    check(
      "C8. USD order for a physical QR refused by the database",
      await rejects(
        () => admin`insert into orders (greeting_id, qr_code_id, partner_id, product_id, currency, gross_amount_minor, partner_commission_minor, platform_share_minor) values (${d.greetingId}, ${d.qrId}, ${qr!.partner_id}, ${product!.id}, 'USD', 499, 149, 350)`,
        /charged in GEL only/,
      ),
    );
  }

  setFlag(true);
  console.log("\n--- D. Online checkout, flag on ---");
  {
    check("D0. Display price per currency (house rows / GEL default)", (await getOnlineDisplayPrice("USD"))?.amountMinor === 499 && (await getOnlineDisplayPrice("EUR"))?.currency === "EUR" && (await getOnlineDisplayPrice("GEL"))?.currency === "GEL");
    const gelDisplay = (await getOnlineDisplayPrice("GEL"))!.amountMinor;
    const g = await onlineDraft();
    const usdLabel = await getDefaultProductPrice(house!.id, g.qrId, "USD");
    check("D0b. Wizard price label for the online gift in USD = 4.99", usdLabel?.amountMinor === 499 && usdLabel.currency === "USD");

    const a = await checkout.getOrCreateCheckoutOrder(g.greetingId, g.editToken, "USD");
    let os = await ordersOf(g.greetingId);
    check("D1. USD order: 499 USD, commission 0, platform 499, price_id set", a.summary.currency === "USD" && a.summary.grossAmountMinor === 499 && os.length === 1 && os[0]!.partner_commission_minor === 0 && os[0]!.platform_share_minor === 499 && !!os[0]!.price_id);
    check("D2. Summary offers GEL/USD/EUR before payment", a.summary.currencyOptions.join() === "GEL,USD,EUR");

    const b = await checkout.getOrCreateCheckoutOrder(g.greetingId, g.editToken, "EUR");
    os = await ordersOf(g.greetingId);
    check("D3. Switch to EUR: old order CANCELED, new 499 EUR open", b.summary.currency === "EUR" && b.summary.grossAmountMinor === 499 && os.length === 2 && os[0]!.status === "CANCELED" && os[1]!.status === "PENDING_PAYMENT");
    const cancelledPay = await admin`select status from payments where order_id = ${os[0]!.id}`;
    check("D4. The replaced order's simulated attempt is closed (FAILED)", cancelledPay.every((p) => p.status === "FAILED"));

    const c = await checkout.getOrCreateCheckoutOrder(g.greetingId, g.editToken, "GEL");
    check("D5. Switch to GEL: server GEL price (platform default)", c.summary.currency === "GEL" && c.summary.grossAmountMinor === gelDisplay);
    const same = await checkout.getOrCreateCheckoutOrder(g.greetingId, g.editToken, "GEL");
    check("D6. Re-entry in the same currency reuses the open order", same.summary.orderId === c.summary.orderId);

    const back = await checkout.getOrCreateCheckoutOrder(g.greetingId, g.editToken, "USD");
    check(
      "D7. Pay with a stale shown price (GEL) is refused, nothing recorded",
      await rejects(() => checkout.acceptCheckoutTerms(g.greetingId, g.editToken, "en", ALL_CHECKOUT_CONSENTS, { amountMinor: gelDisplay, currency: "GEL" }), /CheckoutPriceChangedError/) &&
        (await admin`select count(*)::int as n from checkout_consents where greeting_id = ${g.greetingId}`)[0]!.n === 0,
    );
    check(
      "D8. Pay with a tampered amount (1 cent) is refused",
      await rejects(() => checkout.acceptCheckoutTerms(g.greetingId, g.editToken, "en", ALL_CHECKOUT_CONSENTS, { amountMinor: 1, currency: "USD" }), /CheckoutPriceChangedError/),
    );
    await checkout.acceptCheckoutTerms(g.greetingId, g.editToken, "en", ALL_CHECKOUT_CONSENTS, { amountMinor: 499, currency: "USD" });
    check("D9. Consent recorded against the USD order", (await admin`select count(*)::int as n from checkout_consents where order_id = ${back.summary.orderId}`)[0]!.n === 1);

    const locked = await checkout.getOrCreateCheckoutOrder(g.greetingId, g.editToken, "EUR");
    os = await ordersOf(g.greetingId);
    check("D10. After Pay was pressed the currency is locked (EUR request keeps USD, no new order)", locked.summary.orderId === back.summary.orderId && locked.summary.currency === "USD" && locked.summary.currencyOptions.length === 0 && os.filter((o) => o.status === "PENDING_PAYMENT").length === 1);
    check("D11. Greeting is not active before payment", (await greetingStatus(g.greetingId)) === "DRAFT");

    check(
      "D12. A confirmation in the wrong currency (GEL 4.99 for a USD order) is refused",
      await rejects(() => pay(back.summary.orderId, { currency: "GEL" }), /does not match order/),
    );
    check("D13. ...and recorded as an anomaly, greeting still DRAFT", (await admin`select count(*)::int as n from audit_logs where action = 'PAYMENT_AMOUNT_MISMATCH' and target_id = ${back.summary.orderId}`)[0]!.n >= 1 && (await greetingStatus(g.greetingId)) === "DRAFT");

    const settled = await pay(back.summary.orderId);
    const [paid] = await admin`select status, currency, gross_amount_minor from orders where id = ${back.summary.orderId}`;
    const [pmt] = await admin`select status, amount_minor, currency from payments where order_id = ${back.summary.orderId} and status = 'SUCCEEDED'`;
    const ledger = await admin`select type, amount_minor, currency from partner_ledger_entries where order_id = ${back.summary.orderId}`;
    check("D14. Confirmed USD payment → order PAID 499 USD, payment SUCCEEDED 499 USD", settled.status === "PAID" && paid?.status === "PAID" && pmt?.amount_minor === 499 && pmt.currency === "USD");
    check("D15. Ledger: COMMISSION_EARNED 0 in USD (no partner credited)", ledger.length === 1 && ledger[0]!.type === "COMMISSION_EARNED" && ledger[0]!.amount_minor === 0 && ledger[0]!.currency === "USD");
    check("D16. Greeting ACTIVE only now", (await greetingStatus(g.greetingId)) === "ACTIVE");

    // Refund in the original currency (TEST provider completes at once).
    const adminUserId = crypto.randomUUID();
    await admin`insert into admin_users (user_id) values (${adminUserId})`;
    const r = await service.refundPaidOrder(adminUserId, back.summary.orderId);
    const [ref] = await admin`select status, amount_minor, currency from payment_refunds where order_id = ${back.summary.orderId}`;
    const [after] = await admin`select status from orders where id = ${back.summary.orderId}`;
    const rev = await admin`select amount_minor, currency from partner_ledger_entries where order_id = ${back.summary.orderId} and type = 'COMMISSION_REVERSAL'`;
    check("D17. Full refund recorded 499 USD and order REFUNDED", !r.alreadyRefunded && ref?.status === "COMPLETED" && ref.amount_minor === 499 && ref.currency === "USD" && after?.status === "REFUNDED");
    check("D18. Commission reversal (if any) in USD, 0", rev.every((x) => x.currency === "USD" && x.amount_minor === 0));
    await admin`delete from admin_users where user_id = ${adminUserId}`;

    // EUR end to end
    const e = await onlineDraft();
    const eo = await checkout.getOrCreateCheckoutOrder(e.greetingId, e.editToken, "EUR");
    await checkout.acceptCheckoutTerms(e.greetingId, e.editToken, "ka", ALL_CHECKOUT_CONSENTS, { amountMinor: eo.summary.grossAmountMinor, currency: eo.summary.currency });
    const es = await pay(eo.summary.orderId);
    check("D19. EUR purchase end to end: 499 EUR PAID, greeting ACTIVE", es.status === "PAID" && eo.summary.currency === "EUR" && eo.summary.grossAmountMinor === 499 && (await greetingStatus(e.greetingId)) === "ACTIVE");

    // GEL online end to end
    const l = await onlineDraft();
    const lo = await checkout.getOrCreateCheckoutOrder(l.greetingId, l.editToken, "GEL");
    await checkout.acceptCheckoutTerms(l.greetingId, l.editToken, "ka", ALL_CHECKOUT_CONSENTS, { amountMinor: lo.summary.grossAmountMinor, currency: "GEL" });
    const ls = await pay(lo.summary.orderId);
    check("D20. GEL online purchase end to end: GEL default price PAID", ls.status === "PAID" && lo.summary.currency === "GEL" && lo.summary.grossAmountMinor === gelDisplay);

    // A failed attempt then a retry: new order, new currency choice allowed
    const f = await onlineDraft();
    const fo = await checkout.getOrCreateCheckoutOrder(f.greetingId, f.editToken, "USD");
    await service.markPaymentFailed(fo.summary.orderId);
    const fr = await checkout.getOrCreateCheckoutOrder(f.greetingId, f.editToken, "EUR");
    check("D21. After a failed attempt a fresh order can be in another currency", fr.summary.orderId !== fo.summary.orderId && fr.summary.currency === "EUR");

    // Reconciliation (the cron / return path) settles a USD order from the provider's own verdict.
    const rc = await onlineDraft();
    const ro = await checkout.getOrCreateCheckoutOrder(rc.greetingId, rc.editToken, "USD");
    await checkout.acceptCheckoutTerms(rc.greetingId, rc.editToken, "en", ALL_CHECKOUT_CONSENTS, { amountMinor: 499, currency: "USD" });
    const rr = await service.verifyAndReconcileOrder(ro.summary.orderId);
    const [rp] = await admin`select amount_minor, currency from payments where order_id = ${ro.summary.orderId} and status = 'SUCCEEDED'`;
    check("D22. Reconciliation settles the USD order: PAID, 499 USD, activated", rr.status === "PAID" && rp?.currency === "USD" && rp.amount_minor === 499 && (await greetingStatus(rc.greetingId)) === "ACTIVE");
  }

  console.log("\n--- E. Physical card (flag on) ---");
  {
    const d = await physicalDraft();
    const o = await checkout.getOrCreateCheckoutOrder(d.greetingId, d.editToken, "USD");
    const [row] = await ordersOf(d.greetingId);
    check("E1. USD preference on a physical card → GEL 10.00 order", o.summary.currency === "GEL" && o.summary.grossAmountMinor === 1000);
    check("E2. 30 % partner commission preserved (300 / 700)", row?.partner_commission_minor === 300 && row.platform_share_minor === 700);
    check("E3. No currency switch offered on a physical card", o.summary.currencyOptions.length === 0);
    const again = await checkout.getOrCreateCheckoutOrder(d.greetingId, d.editToken, "EUR");
    check("E4. EUR request later: same GEL order, never re-priced", again.summary.orderId === o.summary.orderId && again.summary.currency === "GEL");
    await checkout.acceptCheckoutTerms(d.greetingId, d.editToken, "ka", ALL_CHECKOUT_CONSENTS, { amountMinor: 1000, currency: "GEL" });
    const s = await pay(o.summary.orderId);
    const [led] = await admin`select amount_minor, currency from partner_ledger_entries where order_id = ${o.summary.orderId} and type = 'COMMISSION_EARNED'`;
    check("E5. Paid physical card: ledger +300 GEL for the partner", s.status === "PAID" && led?.amount_minor === 300 && led.currency === "GEL");
    check("E6. Physical display price is GEL whatever is asked", (await getDefaultProductPrice(partnerId, d.qrId, "GEL"))?.currency === "GEL");
  }

  setFlag(false);
  console.log("\n--- F. Flag off ---");
  {
    const g = await onlineDraft();
    const o = await checkout.getOrCreateCheckoutOrder(g.greetingId, g.editToken, "USD");
    check("F1. Online USD preference while off → GEL order, no switch offered", o.summary.currency === "GEL" && o.summary.currencyOptions.length === 0);
  }

  console.log("\n--- G. BOG adapter (offline fake) ---");
  {
    const { publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const calls: { url: string; body: unknown }[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      if (url.endsWith("/token")) return new Response(JSON.stringify({ access_token: `h.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.s` }), { status: 200 });
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      calls.push({ url, body });
      if (url.includes("/ecommerce/orders")) return new Response(JSON.stringify({ id: "bog-1", _links: { redirect: { href: "https://payment.bog.ge/?order_id=bog-1" } } }), { status: 200 });
      return new Response(JSON.stringify({ key: "request_received", action_id: "a1" }), { status: 200 });
    };
    const p = new BOGPaymentProvider(
      { clientId: "c", clientSecret: "s", apiBaseUrl: "https://api.bog.ge/payments/v1", tokenUrl: "https://oauth2.bog.ge/token", callbackPublicKey: publicKey.export({ type: "spki", format: "pem" }).toString(), callbackUrl: "https://qrapp.ge/api/webhooks/payments/BOG", refundsEnabled: true },
      { fetch: fetchImpl as never },
    );
    await p.createPayment({ orderId: crypto.randomUUID(), amountMinor: 499, currency: "USD", returnUrls: { success: "https://qrapp.ge/s", cancel: "https://qrapp.ge/c" } });
    await p.createPayment({ orderId: crypto.randomUUID(), amountMinor: 499, currency: "EUR", returnUrls: { success: "https://qrapp.ge/s", cancel: "https://qrapp.ge/c" } });
    const u = (calls[0]!.body as { purchase_units: { currency: string; total_amount: number } }).purchase_units;
    const e = (calls[1]!.body as { purchase_units: { currency: string; total_amount: number } }).purchase_units;
    check("G1. USD order request: currency USD, total 4.99", u.currency === "USD" && u.total_amount === 4.99);
    check("G2. EUR order request: currency EUR, total 4.99", e.currency === "EUR" && e.total_amount === 4.99);
    check("G3. Unsupported currency refused before any call", await rejects(() => p.createPayment({ orderId: crypto.randomUUID(), amountMinor: 499, currency: "JPY", returnUrls: { success: "https://qrapp.ge/s", cancel: "https://qrapp.ge/c" } }), /unsupported currency/));
    await p.refundPayment("bog-1", 499, crypto.randomUUID());
    check("G4. Refund body: amount 4.99 (the payment's own currency at BOG)", (calls[2]!.body as { amount: number }).amount === 4.99);
    const m = mapReceipt(receiptSchema.parse({ order_id: "bog-1", external_order_id: "x", order_status: { key: "completed" }, purchase_units: { request_amount: "4.99", transfer_amount: "4.99", currency_code: "usd" } }));
    check("G5. Receipt → 499 USD SUCCEEDED (currency upper-cased)", m.amountMinor === 499 && m.currency === "USD" && m.status === "SUCCEEDED");
  }

  console.log("\n--- H. Statistics ---");
  {
    const adminUserId = crypto.randomUUID();
    await admin`insert into admin_users (user_id) values (${adminUserId})`;
    const { channels, byCur, metrics } = await withAdminContext(adminUserId, async (tx) => ({ channels: await getChannelMetrics(tx), byCur: await getSalesByCurrency(tx), metrics: await getAdminMetrics(tx) }));
    const gelOnline = (await admin`select coalesce(sum(gross_amount_minor),0)::int as s, count(*)::int as n from orders o join qr_codes q on q.id = o.qr_code_id where o.paid_at is not null and o.currency = 'GEL' and q.channel = 'DIRECT_ONLINE'`)[0]!;
    check("H1. Channel table money is GEL only (online gross = GEL online orders)", channels.DIRECT_ONLINE.grossMinor === gelOnline.s && channels.DIRECT_ONLINE.paidOrders === gelOnline.n);
    const usd = byCur.find((r) => r.channel === "DIRECT_ONLINE" && r.currency === "USD");
    const eur = byCur.find((r) => r.channel === "DIRECT_ONLINE" && r.currency === "EUR");
    check("H2. USD row: own amounts, refund netted (≥1 paid, refunds ≥ 499)", !!usd && usd.paidOrders >= 1 && usd.refundsMinor >= 499 && usd.netMinor === usd.grossMinor - usd.refundsMinor);
    check("H3. EUR row separate", !!eur && eur.grossMinor >= 499);
    check("H4. No physical row in USD/EUR", !byCur.some((r) => r.channel === "PHYSICAL_PARTNER" && r.currency !== "GEL"));
    check("H5. Commission total is GEL ledger only", metrics.totalCommissionMinor === (await admin`select coalesce(sum(amount_minor),0)::int as s from partner_ledger_entries where type = 'COMMISSION_EARNED' and currency = 'GEL'`)[0]!.s);
    const f = await daily.readDailyFinanceFigures(adminUserId);
    const allGel = (await admin`select coalesce(sum(gross_amount_minor),0)::int as s from orders where status = 'PAID' and currency = 'GEL'`)[0]!.s;
    check("H6. Daily report all-time GEL excludes USD/EUR; others listed per currency", f.allTimePaidMinor === allGel && (f.otherAllTimePaid?.EUR ?? 0) >= 499);
    const report = daily.buildDailyReport({ ...f, otherPaidYesterday: { USD: 499, EUR: 998 } }, { dailyMinor: 100000, monthlyMinor: 500000, transactionMinor: 50000 }, 0, true);
    const joined = report.lines.join("\n");
    check("H7. Report shows 4.99 USD and 9.98 EUR separately, no non-GEL warning when released", /4\.99 USD/.test(joined) && /9\.98 EUR/.test(joined) && !/multi-currency is not released/.test(joined));
    const reportOff = daily.buildDailyReport({ ...f, nonGelPaid: 1 }, { dailyMinor: 100000, monthlyMinor: 500000, transactionMinor: 50000 }, 0, false);
    check("H8. While not released, a non-GEL payment still warns", reportOff.lines.some((l) => /multi-currency is not released/.test(l)));
    await admin`delete from admin_users where user_id = ${adminUserId}`;
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  await admin.end();
  process.exit(failed ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await admin.end().catch(() => {});
  process.exit(1);
});
