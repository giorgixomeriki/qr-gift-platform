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
const { sql } = require("drizzle-orm") as typeof import("drizzle-orm");
const { withAdminContext, withPublicContext } = require("../src/db/client") as typeof import("../src/db/client");
const mp = require("../src/lib/marketplace/service") as typeof import("../src/lib/marketplace/service");
const flags = require("../src/lib/marketplace/flag") as typeof import("../src/lib/marketplace/flag");
const platforms = require("../src/lib/marketplace/platforms") as typeof import("../src/lib/marketplace/platforms");
const { startGreeting } = require("../src/lib/greetings/start") as typeof import("../src/lib/greetings/start");
const { updateGreetingMessage } = require("../src/lib/greetings/content") as typeof import("../src/lib/greetings/content");
const { getOrCreateCheckoutOrder } = require("../src/lib/payments/checkout") as typeof import("../src/lib/payments/checkout");
const { resolveQrState } = require("../src/lib/qr/resolve-state") as typeof import("../src/lib/qr/resolve-state");
const { loadActiveGreetingForRecipient, RecipientAccessError } = require("../src/lib/greetings/recipient") as typeof import("../src/lib/greetings/recipient");
const { getChannelMetrics } = require("../src/lib/dashboard/channel-metrics") as typeof import("../src/lib/dashboard/channel-metrics");
const { getAdminMetrics } = require("../src/lib/dashboard/admin-metrics") as typeof import("../src/lib/dashboard/admin-metrics");
const { renderGiftCardPdf } = require("../src/lib/online-gift/card-pdf") as typeof import("../src/lib/online-gift/card-pdf");

/**
 * verify:marketplace — external marketplace orders (migrations/0034).
 *
 *  A. Privileges: admin-only table, functions for app_runtime only, no Data API roles.
 *  B. Recording: validation, unique receipt (+transaction), created_by = acting admin.
 *  C. Verification: attestation required, only as oneself, immutable afterwards.
 *  D. Guarded transitions: no QR / IN_PROGRESS / ACTIVATED by plain UPDATE; illegal moves refused.
 *  E. QR + greeting: MARKETPLACE QR of the house row, idempotent, normal start flow.
 *  F. Never a bank payment: checkout refused for a MARKETPLACE QR, no orders/payments/ledger rows.
 *  G. Activation: refused without a message or verification; activates greeting + QR; idempotent.
 *  H. Refunds: partial keeps it open; full suspends it (Refund Model C); closed rows frozen.
 *  I. Cancel: before activation only.
 *  J. Reporting: GEL channel metrics and admin card metrics unchanged; USD summary separate.
 *  K. Refund Model C unchanged for greetings without a marketplace order.
 *  L. Audit history; printable card has no customer content.
 *  M. Multi-marketplace (0037): per-channel id formats in app and database,
 *     case-insensitive duplicates, fees, manual payment evidence, reserved
 *     webhook methods inert, per-channel flags, full flow for Fiverr / Gumroad /
 *     Payhip / manual without any bank order or payment, per-channel reporting.
 */

const migrationsUrl = process.env.MIGRATIONS_DATABASE_URL;
if (!migrationsUrl) throw new Error("MIGRATIONS_DATABASE_URL is required");
const su = postgres(migrationsUrl, { max: 1, onnotice: () => {} });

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
    let msg = "";
    for (let x = e as { message?: string; code?: string; cause?: unknown } | undefined, i = 0; x && i < 4; x = x.cause as typeof x, i++) msg += ` ${x.message ?? ""} ${x.code ?? ""}`;
    return match ? match.test(msg) : true;
  }
}
const receipt = () => String(Math.floor(1e9 + Math.random() * 8e9));
const MESSAGE = `Marketplace suite ${crypto.randomUUID()}`;

// Fixture admins have no auth user: remove them at the end, or tools that walk
// admin_users (scripts/ops/admin-access.ts, verify:admin-mfa) trip over them.
const adminId = crypto.randomUUID();
const otherAdminId = crypto.randomUUID();
const dropFixtureAdmins = () => su`delete from admin_users where user_id in (${adminId}, ${otherAdminId})`.catch(() => undefined);

async function main() {
  await su`insert into admin_users (user_id) values (${adminId}), (${otherAdminId})`;
  const notAdmin = crypto.randomUUID();
  const asAdmin = <T>(fn: (tx: Parameters<Parameters<typeof withAdminContext>[1]>[0]) => Promise<T>) => withAdminContext(adminId, fn);
  const [house] = await su`select id from partners where is_direct_online`;

  const channelsBefore = await asAdmin((tx) => getChannelMetrics(tx));
  const cardsBefore = await asAdmin((tx) => getAdminMetrics(tx));
  const bankRows = async () => (await su`select (select count(*) from orders)::int as o, (select count(*) from payments)::int as p`)[0]!;
  const bankBefore = await bankRows();

  console.log("\n--- A. Privileges ---");
  {
    const tablePriv = async (role: string) => {
      if (!(await su`select 1 from pg_roles where rolname = ${role}`).length) return false;
      return (await su`select has_table_privilege(${role}, 'marketplace_orders', 'select') as p`)[0]!.p as boolean;
    };
    check("A1. anon / authenticated cannot read marketplace_orders", !(await tablePriv("anon")) && !(await tablePriv("authenticated")));
    const runtimeDelete = (await su`select has_table_privilege('app_runtime', 'marketplace_orders', 'delete') as p`)[0]!.p as boolean;
    check("A1b. app_runtime cannot DELETE a marketplace order (0035; receipts are permanent)", runtimeDelete === false);
    const fnPriv = async (role: string, fn: string) => {
      if (!(await su`select 1 from pg_roles where rolname = ${role}`).length) return false;
      return (await su`select has_function_privilege(${role}, ${fn}, 'execute') as p`)[0]!.p as boolean;
    };
    check(
      "A2. Only app_runtime may call the two functions",
      (await fnPriv("app_runtime", "app_create_marketplace_qr(uuid,text)")) &&
        (await fnPriv("app_runtime", "app_activate_marketplace_order(uuid)")) &&
        !(await fnPriv("anon", "app_activate_marketplace_order(uuid)")) &&
        !(await fnPriv("authenticated", "app_create_marketplace_qr(uuid,text)")),
    );
    const rows = await withAdminContext(notAdmin, (tx) => tx.execute(sql`select count(*)::int as n from marketplace_orders`));
    check("A3. A non-admin sees nothing (RLS)", (rows as unknown as { n: number }[])[0]!.n === 0);
    check(
      "A4. A non-admin cannot insert",
      await rejects(
        () =>
          withAdminContext(notAdmin, (tx) =>
            tx.execute(
              sql`insert into marketplace_orders (marketplace, external_order_id, listing_ref, product_kind, currency, gross_amount_minor, created_by) values ('ETSY', ${receipt()}, 'x', 'STANDARD', 'USD', 1299, ${notAdmin})`,
            ),
          ),
        /row-level security|42501/,
      ),
    );
    check(
      "A5. Public context cannot call the activation function",
      await rejects(() => withPublicContext((tx) => tx.execute(sql`select app_activate_marketplace_order(gen_random_uuid())`)), /admin only/),
    );
  }

  console.log("\n--- B. Recording ---");
  const r1 = receipt();
  const base = {
    marketplace: "ETSY" as const,
    externalOrderId: r1,
    listingRef: "01-digital-love-letter",
    productKind: "STANDARD" as const,
    currency: "USD",
    amount: "12.99",
  };
  const id = await asAdmin((tx) => mp.recordOrder(tx, adminId, base));
  let line = "";
  {
    const [row] = await su`select status, gross_amount_minor, currency, created_by from marketplace_orders where id = ${id}`;
    check("B1. Recorded: RECORDED, 1299 USD, created by the acting admin", row?.status === "RECORDED" && row.gross_amount_minor === 1299 && row.currency === "USD" && row.created_by === adminId);
    check("B2. The same receipt cannot be recorded twice", await rejects(() => asAdmin((tx) => mp.recordOrder(tx, adminId, base)), /duplicate/));
    line = await asAdmin((tx) => mp.recordOrder(tx, adminId, { ...base, externalTransactionId: "123456" }));
    check("B3. Same receipt, a distinct transaction line, is a separate order", typeof line === "string" && line !== id);
    check(
      "B4. Same receipt + same transaction refused",
      await rejects(
        () =>
          asAdmin((tx) =>
            mp.recordOrder(tx, adminId, {
              ...base,
              externalTransactionId: "123456",
            }),
          ),
        /duplicate/,
      ),
    );
    check("B5. Schema refuses a non-numeric receipt", !mp.recordOrderSchema.safeParse({ ...base, externalOrderId: "12a" }).success);
    check("B6. Schema refuses an amount with 3 decimals", !mp.recordOrderSchema.safeParse({ ...base, amount: "12.999" }).success);
    check(
      "B7. Database refuses a non-numeric receipt even bypassing the app",
      await rejects(
        () =>
          su`insert into marketplace_orders (marketplace, external_order_id, listing_ref, product_kind, currency, gross_amount_minor, created_by) values ('ETSY', 'abc', 'x', 'STANDARD', 'USD', 1, ${adminId})`,
      ),
    );
    check(
      "B8. created_by must be the acting admin",
      await rejects(
        () =>
          withAdminContext(adminId, (tx) =>
            tx.execute(
              sql`insert into marketplace_orders (marketplace, external_order_id, listing_ref, product_kind, currency, gross_amount_minor, created_by) values ('ETSY', ${receipt()}, 'x', 'STANDARD', 'USD', 1299, ${otherAdminId})`,
            ),
          ),
        /acting admin/,
      ),
    );
    check(
      "B9. An order cannot start verified or with a QR",
      await rejects(
        () =>
          su`insert into marketplace_orders (marketplace, external_order_id, listing_ref, product_kind, currency, gross_amount_minor, created_by, status) values ('ETSY', ${receipt()}, 'x', 'STANDARD', 'USD', 1, ${adminId}, 'VERIFIED')`,
        /starts RECORDED/,
      ),
    );
    check("B10. toMinor: 12.99 → 1299, 16.9 → 1690, 5 → 500", mp.toMinor("12.99") === 1299 && mp.toMinor("16.9") === 1690 && mp.toMinor("5") === 500);
  }

  console.log("\n--- C/D. Verification and guarded transitions ---");
  {
    check("D1. A QR cannot be minted before verification", await rejects(() => asAdmin((tx) => mp.createOrderQr(tx, id)), /not_verified/));
    check("D2. RECORDED → ACTIVATED by plain UPDATE refused", await rejects(() => asAdmin((tx) => tx.execute(sql`update marketplace_orders set status = 'ACTIVATED' where id = ${id}`))));
    check(
      "C1. Verification needs both attestations",
      await rejects(
        () =>
          asAdmin((tx) =>
            mp.verifyOrder(tx, adminId, id, {
              paid: true,
              amountMatches: false,
            }),
          ),
        /attestation_required/,
      ),
    );
    check(
      "C2. An admin cannot verify in someone else's name",
      await rejects(
        () =>
          asAdmin((tx) =>
            tx.execute(sql`update marketplace_orders set status = 'VERIFIED', verification_method = 'ADMIN_MANUAL', verified_by = ${otherAdminId}, verified_at = now() where id = ${id}`),
          ),
        /only as themselves/,
      ),
    );
    await asAdmin((tx) => mp.verifyOrder(tx, adminId, id, { paid: true, amountMatches: true }));
    const [v] = await su`select status, verified_by, verification_method, verification_evidence from marketplace_orders where id = ${id}`;
    check(
      "C3. Verified: by this admin, ADMIN_MANUAL, evidence without personal data",
      v?.status === "VERIFIED" &&
        v.verified_by === adminId &&
        v.verification_method === "ADMIN_MANUAL" &&
        Object.keys(v.verification_evidence).every((k) => ["receipt_paid", "receipt_status", "amount_matches", "currency_matches", "fee_checked", "checked_in", "payment_method"].includes(k)) &&
        v.verification_evidence.checked_in === "SELLER_PANEL" &&
        v.verification_evidence.payment_method === "MARKETPLACE",
    );
    check("C4. Verification is immutable", await rejects(() => asAdmin((tx) => tx.execute(sql`update marketplace_orders set verified_at = now() - interval '1 day' where id = ${id}`)), /immutable/));
    check(
      "C5. Evidence cannot carry other keys (e.g. buyer e-mail)",
      await rejects(() => su`update marketplace_orders set verification_evidence = '{"buyer_email":"x@y"}' where id = ${line}`, /check constraint|23514/),
    );
    check("D3. Receipt and amount are immutable", await rejects(() => asAdmin((tx) => tx.execute(sql`update marketplace_orders set gross_amount_minor = 1 where id = ${id}`)), /immutable/));
    check(
      "D4. VERIFIED → IN_PROGRESS by plain UPDATE refused (only the QR function)",
      await rejects(() => asAdmin((tx) => tx.execute(sql`update marketplace_orders set status = 'IN_PROGRESS' where id = ${id}`)), /admin functions/),
    );
    check("D5. Activation refused before a QR exists", await rejects(() => asAdmin((tx) => mp.activateOrder(tx, id)), /not_ready/));
  }

  console.log("\n--- E. QR and greeting ---");
  const qr = await asAdmin((tx) => mp.createOrderQr(tx, id));
  const again = await asAdmin((tx) => mp.createOrderQr(tx, id));
  const started = await startGreeting(qr.publicToken);
  {
    const [q] = await su`select q.channel, q.status, q.partner_id, b.channel as bc, b.quantity from qr_codes q join qr_batches b on b.id = q.batch_id where q.id = ${qr.qrCodeId}`;
    check("E1. MARKETPLACE QR in a MARKETPLACE batch of 1, owned by the house row", q?.channel === "MARKETPLACE" && q.bc === "MARKETPLACE" && q.quantity === 1 && q.partner_id === house!.id);
    check("E2. Idempotent: the second call returns the same QR", again.qrCodeId === qr.qrCodeId && again.created === false && qr.created === true);
    const [o] = await su`select status, qr_code_id from marketplace_orders where id = ${id}`;
    check("E3. Order IN_PROGRESS and linked", o?.status === "IN_PROGRESS" && o.qr_code_id === qr.qrCodeId);
    const r = await resolveQrState(qr.publicToken);
    check("E4. Normal start flow claimed it: draft, channel MARKETPLACE", r.kind === "draft" && r.channel === "MARKETPLACE");
    check("E5. The QR link is immutable", await rejects(() => su`update marketplace_orders set qr_code_id = null where id = ${id}`, /immutable/));
    check(
      "E6. A MARKETPLACE batch for a store is refused",
      await rejects(async () => {
        const [p] = await su`insert into partners (slug, name, commission_rate_bps, status) values (${"mp-" + crypto.randomUUID().slice(0, 8)}, 'MP store', 3000, 'ACTIVE') returning id`;
        await su`insert into qr_batches (partner_id, label, quantity, channel) values (${p!.id}, 'x', 1, 'MARKETPLACE')`;
      }, /does not match partner/),
    );
  }

  console.log("\n--- F. Never a bank payment ---");
  {
    await updateGreetingMessage(started.greetingId, started.editToken, MESSAGE);
    check("F1. Bank checkout refused for a marketplace greeting", await rejects(() => getOrCreateCheckoutOrder(started.greetingId, started.editToken), /marketplace/));
    const n = (
      await su`select (select count(*) from orders where greeting_id = ${started.greetingId})::int as o, (select count(*) from payments p join orders o on o.id = p.order_id where o.greeting_id = ${started.greetingId})::int as p`
    )[0]!;
    check("F2. No orders, no payments for it", n.o === 0 && n.p === 0);
  }

  console.log("\n--- G. Activation ---");
  {
    let refused = false;
    try {
      await loadActiveGreetingForRecipient(started.greetingId);
    } catch (e) {
      refused = e instanceof RecipientAccessError;
    }
    check("G1. Before activation the recipient loader refuses", refused);
    await asAdmin((tx) => mp.markPreviewSent(tx, adminId, id));
    await asAdmin((tx) => mp.reopenForChanges(tx, adminId, id));
    await asAdmin((tx) => mp.markPreviewSent(tx, adminId, id));
    check("G2. A non-admin cannot activate", await rejects(() => withAdminContext(notAdmin, (tx) => mp.activateOrder(tx, id))));
    const first = await asAdmin((tx) => mp.activateOrder(tx, id));
    const second = await asAdmin((tx) => mp.activateOrder(tx, id));
    const [g] =
      await su`select g.status as gs, q.status as qs, m.status as ms from greetings g join qr_codes q on q.id = g.qr_code_id join marketplace_orders m on m.qr_code_id = q.id where m.id = ${id}`;
    check("G3. Activated: greeting ACTIVE, QR ACTIVE, order ACTIVATED", first.activated && g?.gs === "ACTIVE" && g.qs === "ACTIVE" && g.ms === "ACTIVATED");
    check("G4. Second activation is a no-op", second.activated === false);
    const data = await loadActiveGreetingForRecipient(started.greetingId);
    check("G5. Recipient sees the message", (await resolveQrState(qr.publicToken)).kind === "active" && data.content.some((c) => c.type === "text" && c.textValue === MESSAGE));
    const ledger = (
      await su`select count(*)::int as n from partner_ledger_entries where partner_id = ${house!.id} and order_id in (select id from orders where greeting_id = ${started.greetingId})`
    )[0]!.n;
    check("G6. No ledger entry (no partner credited, no bank order)", ledger === 0);

    // A second order without a message cannot be activated.
    const id2 = await asAdmin((tx) => mp.recordOrder(tx, adminId, { ...base, externalOrderId: receipt() }));
    await asAdmin((tx) => mp.verifyOrder(tx, adminId, id2, { paid: true, amountMatches: true }));
    const qr2 = await asAdmin((tx) => mp.createOrderQr(tx, id2));
    await startGreeting(qr2.publicToken);
    check("G7. Activation refused while the greeting has no message", await rejects(() => asAdmin((tx) => mp.activateOrder(tx, id2)), /no_message/));
    console.log("\n--- I. Cancel ---");
    await asAdmin((tx) => mp.cancelOrder(tx, adminId, id2, "BUYER_CANCELED"));
    const [c] = await su`select m.status, q.status as qs from marketplace_orders m join qr_codes q on q.id = m.qr_code_id where m.id = ${id2}`;
    check("I1. Canceled before activation: nothing activated", c?.status === "CANCELED" && c.qs === "DRAFT");
    check("I2. A canceled order cannot be activated", await rejects(() => asAdmin((tx) => mp.activateOrder(tx, id2)), /not_ready/));
    check("I3. A canceled order is frozen", await rejects(() => asAdmin((tx) => mp.markPreviewSent(tx, adminId, id2))));
    check("I4. An activated order cannot be canceled (refund instead)", await rejects(() => asAdmin((tx) => mp.cancelOrder(tx, adminId, id, "SELLER_CANCELED")), /bad_transition/));
  }

  console.log("\n--- J. Reporting separation ---");
  {
    const channelsAfter = await asAdmin((tx) => getChannelMetrics(tx));
    const cardsAfter = await asAdmin((tx) => getAdminMetrics(tx));
    check("J1. GEL channel metrics (physical + online) unchanged", JSON.stringify(channelsAfter) === JSON.stringify(channelsBefore), JSON.stringify({ before: channelsBefore, after: channelsAfter }));
    check("J2. Admin card sales unchanged", cardsAfter.successfulSales === cardsBefore.successfulSales);
    const summary = await asAdmin((tx) => mp.getMarketplaceSummary(tx));
    const usd = summary.find((s) => s.currency === "USD");
    check("J3. Marketplace summary in USD: activated 1, gross excludes canceled", !!usd && usd.live >= 1 && usd.canceled >= 1 && usd.gross >= 1299);
    await asAdmin((tx) => mp.markFulfilled(tx, adminId, id));
    const fulfilled = (await asAdmin((tx) => mp.getMarketplaceSummary(tx))).find((s) => s.currency === "USD");
    check("J4. Median verify → delivered hours reported after delivery", fulfilled?.medianHours != null && fulfilled.medianHours >= 0);
  }

  console.log("\n--- H. Refunds ---");
  {
    check(
      "H1. Refund above the price refused",
      await rejects(
        () =>
          asAdmin((tx) =>
            mp.recordRefund(tx, adminId, id, {
              amount: "13.00",
              reason: "GOODWILL",
            }),
          ),
        /invalid/,
      ),
    );
    const part = await asAdmin((tx) => mp.recordRefund(tx, adminId, id, { amount: "3.00", reason: "GOODWILL" }));
    check("H2. Partial refund: PARTIALLY_REFUNDED, greeting stays open", part.status === "PARTIALLY_REFUNDED" && (await resolveQrState(qr.publicToken)).kind === "active");
    const full = await asAdmin((tx) =>
      mp.recordRefund(tx, adminId, id, {
        amount: "9.99",
        reason: "MARKETPLACE_REFUND",
      }),
    );
    check("H3. Remaining refund: REFUNDED (total = price)", full.status === "REFUNDED");
    check("H4. Refund Model C: recipient URL suspended", (await resolveQrState(qr.publicToken)).kind === "suspended");
    let blocked = false;
    try {
      await loadActiveGreetingForRecipient(started.greetingId);
    } catch (e) {
      blocked = e instanceof RecipientAccessError;
    }
    check("H5. Recipient loader refuses the suspended greeting", blocked);
    const content = (await su`select count(*)::int as n from greeting_content where greeting_id = ${started.greetingId}`)[0]!.n;
    check("H6. Nothing deleted (content kept, only access suspended)", content > 0);
    check("H7. A refunded order is frozen", await rejects(() => asAdmin((tx) => tx.execute(sql`update marketplace_orders set closing_reason = 'GOODWILL' where id = ${id}`)), /closed/));
  }

  console.log("\n--- K. Refund Model C unchanged elsewhere ---");
  {
    const [g] = await su`select g.id from greetings g join qr_codes q on q.id = g.qr_code_id where q.channel <> 'MARKETPLACE' limit 1`;
    if (g) {
      const expected = (
        await su`select (exists (select 1 from orders o where o.greeting_id = ${g.id} and o.status = 'REFUNDED') and not exists (select 1 from orders o where o.greeting_id = ${g.id} and o.status = 'PAID')) as v`
      )[0]!.v;
      const actual = (await su`select app_greeting_refund_suspended(${g.id}) as v`)[0]!.v;
      check("K1. Non-marketplace greeting: same result as the 0029 rule", expected === actual);
    } else
      check(
        "K1. Non-marketplace greeting: same result as the 0029 rule (none to compare: random id → false)",
        (await su`select app_greeting_refund_suspended(gen_random_uuid()) as v`)[0]!.v === false,
      );
  }

  console.log("\n--- L. History and deliverables ---");
  {
    const history = await asAdmin((tx) => mp.getOrderHistory(tx, id));
    const actions = history.map((h) => h.action);
    const expected = [
      "MARKETPLACE_ORDER_RECORDED",
      "MARKETPLACE_ORDER_VERIFIED",
      "MARKETPLACE_QR_CREATED",
      "MARKETPLACE_PREVIEW_SENT",
      "MARKETPLACE_CHANGES_REQUESTED",
      "MARKETPLACE_ORDER_ACTIVATED",
      "MARKETPLACE_ORDER_FULFILLED",
      "MARKETPLACE_ORDER_REFUND_RECORDED",
    ];
    check("L1. Audit history holds every step, with the actor", expected.every((a) => actions.includes(a)) && history.every((h) => h.actorId === adminId), actions.join(","));
    const pdf = await renderGiftCardPdf(qr.publicToken, "en");
    check("L2. Printable card is a PDF without the message", pdf.subarray(0, 5).toString() === "%PDF-" && !pdf.includes(Buffer.from(MESSAGE)));
  }


  console.log("\n--- M. Multi-marketplace (0037) ---");
  {
    const rnd = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789"[b % 34]).join("");
    const order = (marketplace: "FIVERR" | "GUMROAD" | "PAYHIP" | "MANUAL", externalOrderId: string, extra: Partial<typeof base> & { fee?: string } = {}) => ({
      ...base,
      marketplace,
      externalOrderId,
      currency: "EUR",
      amount: "25.00",
      ...extra,
    });
    const parse = (v: Record<string, unknown>) => mp.recordOrderSchema.safeParse({ ...base, ...v });

    // M1. Application formats + normalization
    const fo = parse({ marketplace: "FIVERR", externalOrderId: " #fo81a2b3c4d5 " });
    check("M1a. Fiverr id normalized (#, case, spaces) and accepted", fo.success && fo.data.externalOrderId === "FO81A2B3C4D5");
    check("M1b. Fiverr refuses an Etsy-style numeric id", !parse({ marketplace: "FIVERR", externalOrderId: "3456789012" }).success);
    check("M1c. Etsy refuses a Fiverr-style id", !parse({ marketplace: "ETSY", externalOrderId: "FO81A2B3C4D5" }).success);
    check("M1d. Only Etsy accepts a transaction id", !parse({ marketplace: "FIVERR", externalOrderId: "FO81A2B3C4D5", externalTransactionId: "123" }).success);
    check("M1e. Gumroad sale id with == padding accepted, case kept", (() => { const r = parse({ marketplace: "GUMROAD", externalOrderId: "aBc-DeF_12==" }); return r.success && r.data.externalOrderId === "aBc-DeF_12=="; })());
    check("M1f. Gumroad refuses spaces / other symbols", !parse({ marketplace: "GUMROAD", externalOrderId: "abc def 12" }).success && !parse({ marketplace: "GUMROAD", externalOrderId: "abc@def12" }).success);
    check("M1g. Payhip refuses ids shorter than 4", !parse({ marketplace: "PAYHIP", externalOrderId: "AB1" }).success);
    const man = parse({ marketplace: "MANUAL", externalOrderId: "man-2026-001" });
    check("M1h. Manual reference upper-cased; must start with MAN-", man.success && man.data.externalOrderId === "MAN-2026-001" && !parse({ marketplace: "MANUAL", externalOrderId: "2026-001" }).success);
    check("M1i. Fee above the amount refused by the schema", !parse({ fee: "13.00" }).success && parse({ fee: "3.10" }).success);
    check("M1j. Unknown marketplace refused", !parse({ marketplace: "AMAZON", externalOrderId: "123456" }).success);
    check(
      "M1k. platforms.ts and the database agree on every sample",
      await (async () => {
        const samples: [string, string][] = [["ETSY", "123"], ["ETSY", "FO123456"], ["FIVERR", "FO123456"], ["FIVERR", "FX123456"], ["GUMROAD", "abcDEF=="], ["GUMROAD", "ab"], ["PAYHIP", "Ab-12"], ["PAYHIP", "a b c d"], ["MANUAL", "MAN-ABC"], ["MANUAL", "MAN-a"]];
        for (const [m, idv] of samples) {
          const app = platforms.validOrderId(m as never, idv);
          const db = !(await rejects(async () => {
            await su.begin(async (t) => {
              await t`insert into marketplace_orders (marketplace, external_order_id, listing_ref, product_kind, currency, gross_amount_minor, created_by) values (${m}, ${idv}, 'x', 'STANDARD', 'USD', 1, ${adminId})`;
              throw new Error("rollback-ok");
            });
          }, /check constraint|23514/));
          if (app !== db) return false;
        }
        return true;
      })(),
    );

    // M2. Database refuses bad formats even bypassing the app
    const dbInsert = (m: string, idv: string, txn: string | null = null) =>
      su`insert into marketplace_orders (marketplace, external_order_id, external_transaction_id, listing_ref, product_kind, currency, gross_amount_minor, created_by) values (${m}, ${idv}, ${txn}, 'x', 'STANDARD', 'USD', 100, ${adminId})`;
    check("M2a. DB refuses a Fiverr id without FO", await rejects(() => dbInsert("FIVERR", "12345678"), /check constraint|23514/));
    check("M2b. DB refuses a transaction id outside Etsy", await rejects(() => dbInsert("GUMROAD", "abcdef12", "123"), /check constraint|23514/));
    check("M2c. DB refuses an unknown marketplace", await rejects(() => dbInsert("AMAZON", "123456"), /check constraint|23514/));
    check("M2d. DB refuses a manual id without MAN-", await rejects(() => dbInsert("MANUAL", "ORDER-1"), /check constraint|23514/));

    // M3. Duplicates
    const gum = "GumSale" + rnd(8);
    const gumId = await asAdmin((tx) => mp.recordOrder(tx, adminId, order("GUMROAD", gum, { fee: "2.75" })));
    check("M3a. Same Gumroad sale in another case is a duplicate", await rejects(() => asAdmin((tx) => mp.recordOrder(tx, adminId, order("GUMROAD", gum.toLowerCase()))), /duplicate/));
    check("M3b. Same Gumroad sale refused by the DB index directly", await rejects(() => dbInsert("GUMROAD", gum.toUpperCase()), /marketplace_orders_external_unique|23505/));
    const shared = "AB" + rnd(8);
    const payId = await asAdmin((tx) => mp.recordOrder(tx, adminId, order("PAYHIP", shared)));
    check("M3c. The same id on another channel is a different order", typeof (await asAdmin((tx) => mp.recordOrder(tx, adminId, order("GUMROAD", shared)))) === "string");
    check(
      "M3d. Existing Etsy receipt still unique (0034 rule kept)",
      await rejects(() => asAdmin((tx) => mp.recordOrder(tx, adminId, base)), /duplicate/),
    );

    // M4. Fees
    const [g0] = await su`select marketplace_fee_minor as f from marketplace_orders where id = ${gumId}`;
    check("M4a. Fee recorded with the order (minor units)", g0?.f === 275);
    check("M4b. A recorded fee cannot be changed (service)", await rejects(() => asAdmin((tx) => mp.recordFee(tx, adminId, gumId, "1.00")), /fee_already_recorded/));
    check("M4c. A recorded fee cannot be changed (database)", await rejects(() => su`update marketplace_orders set marketplace_fee_minor = 1 where id = ${gumId}`, /fee is recorded once/));
    check("M4d. A fee above the gross refused (service)", await rejects(() => asAdmin((tx) => mp.recordFee(tx, adminId, payId, "25.01")), /invalid/));
    check("M4e. A fee above the gross refused (database)", await rejects(() => su`update marketplace_orders set marketplace_fee_minor = 2501 where id = ${payId}`, /check constraint|23514/));
    await asAdmin((tx) => mp.recordFee(tx, adminId, payId, "1.50"));
    check("M4f. A missing fee can be added once later, audited", (await su`select marketplace_fee_minor as f from marketplace_orders where id = ${payId}`)[0]?.f === 150 && (await asAdmin((tx) => mp.getOrderHistory(tx, payId))).some((h) => h.action === "MARKETPLACE_FEE_RECORDED"));
    const canceledId = await asAdmin((tx) => mp.recordOrder(tx, adminId, order("PAYHIP", "CX" + rnd(8))));
    await asAdmin((tx) => mp.cancelOrder(tx, adminId, canceledId, "NOT_PAID"));
    check("M4g. No fee on a canceled order", await rejects(() => asAdmin((tx) => mp.recordFee(tx, adminId, canceledId, "1.00"))));

    // M5. Verification evidence per channel
    const manId = await asAdmin((tx) => mp.recordOrder(tx, adminId, order("MANUAL", "MAN-" + rnd(8), { currency: "GEL", amount: "40.00" })));
    check("M5a. Manual order cannot be verified without a payment method", await rejects(() => asAdmin((tx) => mp.verifyOrder(tx, adminId, manId, { paid: true, amountMatches: true, checkedIn: "BANK_STATEMENT" })), /invalid/));
    check("M5b. Manual order cannot claim the seller panel", await rejects(() => asAdmin((tx) => mp.verifyOrder(tx, adminId, manId, { paid: true, amountMatches: true, checkedIn: "SELLER_PANEL", paymentMethod: "BANK_TRANSFER" })), /invalid/));
    check(
      "M5c. DB: manual order verified as MARKETPLACE payment refused",
      await rejects(
        () => asAdmin((tx) => tx.execute(sql`update marketplace_orders set status = 'VERIFIED', verification_method = 'ADMIN_MANUAL', verified_by = ${adminId}, verified_at = now(), verification_evidence = '{"receipt_paid":true,"payment_method":"MARKETPLACE"}' where id = ${manId}`)),
        /how it was paid/,
      ),
    );
    check(
      "M5d. DB: a marketplace order cannot claim a bank transfer",
      await rejects(
        () => asAdmin((tx) => tx.execute(sql`update marketplace_orders set status = 'VERIFIED', verification_method = 'ADMIN_MANUAL', verified_by = ${adminId}, verified_at = now(), verification_evidence = '{"receipt_paid":true,"payment_method":"BANK_TRANSFER"}' where id = ${payId}`)),
        /paid on the marketplace/,
      ),
    );
    check(
      "M5e. DB: unknown evidence values refused (checked_in, payment_method)",
      (await rejects(() => su`update marketplace_orders set verification_evidence = '{"checked_in":"buyer@example.com"}' where id = ${payId}`, /check constraint|23514/)) &&
        (await rejects(() => su`update marketplace_orders set verification_evidence = '{"payment_method":"BOG"}' where id = ${payId}`, /check constraint|23514/)),
    );
    check("M5f. Fiverr cannot be verified from a bank statement", await rejects(async () => {
      const f = await asAdmin((tx) => mp.recordOrder(tx, adminId, order("FIVERR", "FO" + rnd(10))));
      await asAdmin((tx) => mp.verifyOrder(tx, adminId, f, { paid: true, amountMatches: true, checkedIn: "BANK_STATEMENT" }));
    }, /invalid/));

    // M6. Reserved webhook / API methods are inert
    check(
      "M6a. Runtime cannot verify by GUMROAD_PING (reserved)",
      await rejects(() => asAdmin((tx) => tx.execute(sql`update marketplace_orders set status = 'VERIFIED', verification_method = 'GUMROAD_PING', verified_at = now() where id = ${gumId}`)), /manual check|42501/),
    );
    check(
      "M6b. Runtime cannot verify by PAYHIP_WEBHOOK (reserved)",
      await rejects(() => asAdmin((tx) => tx.execute(sql`update marketplace_orders set status = 'VERIFIED', verification_method = 'PAYHIP_WEBHOOK', verified_at = now() where id = ${payId}`)), /manual check|42501/),
    );
    check(
      "M6c. A webhook method belongs to its own channel only",
      await rejects(() => su`update marketplace_orders set status = 'VERIFIED', verification_method = 'GUMROAD_PING', verified_at = now() where id = ${payId}`, /check constraint|23514/),
    );
    check("M6d. No webhook route exists in the app", !require("node:fs").existsSync("src/app/api/webhooks/marketplace") && !require("node:fs").existsSync("src/app/api/marketplace"));

    // M7. Per-channel flags
    {
      const saved = { ...process.env };
      const reset = () => {
        for (const k of ["MARKETPLACE_ORDERS_ENABLED", ...platforms.MARKETPLACES.map((m) => platforms.PLATFORMS[m].flag)]) delete process.env[k];
      };
      reset();
      const none = flags.enabledMarketplaces().length === 0;
      process.env.MARKETPLACE_FIVERR_ENABLED = "1";
      const channelWithoutModule = flags.marketplaceChannelEnabled("FIVERR");
      process.env.MARKETPLACE_ORDERS_ENABLED = "1";
      const onlyFiverr = JSON.stringify(flags.enabledMarketplaces()) === JSON.stringify(["FIVERR"]);
      const etsyOff = !flags.marketplaceChannelEnabled("ETSY");
      reset();
      Object.assign(process.env, saved);
      check("M7a. Nothing is on by default", none);
      check("M7b. A channel flag alone does nothing without the module flag", !channelWithoutModule);
      check("M7c. Channels are independent (Fiverr on, Etsy still off)", onlyFiverr && etsyOff);
      check("M7d. Each channel has its own distinct flag", new Set(platforms.MARKETPLACES.map((m) => platforms.PLATFORMS[m].flag)).size === platforms.MARKETPLACES.length);
    }

    // M8. Full flow per new channel: no bank order, no payment, ever
    const flows: [string, "FIVERR" | "GUMROAD" | "PAYHIP" | "MANUAL", import("../src/lib/marketplace/service").VerifyInput][] = [
      ["Fiverr", "FIVERR", { paid: true, amountMatches: true, checkedIn: "SELLER_PANEL" }],
      ["Gumroad", "GUMROAD", { paid: true, amountMatches: true, checkedIn: "MARKETPLACE_EMAIL" }],
      ["Payhip", "PAYHIP", { paid: true, amountMatches: true, checkedIn: "PAYMENT_PROVIDER" }],
      ["Manual", "MANUAL", { paid: true, amountMatches: true, checkedIn: "BANK_STATEMENT", paymentMethod: "BANK_TRANSFER" }],
    ];
    for (const [label, m, attest] of flows) {
      const ref = m === "FIVERR" ? "FO" + rnd(10) : m === "MANUAL" ? "MAN-" + rnd(8) : "Sale" + rnd(10);
      const oid = await asAdmin((tx) => mp.recordOrder(tx, adminId, order(m, ref, { fee: m === "MANUAL" ? "0" : "5.00" })));
      await asAdmin((tx) => mp.verifyOrder(tx, adminId, oid, attest));
      const q = await asAdmin((tx) => mp.createOrderQr(tx, oid));
      const st = await startGreeting(q.publicToken);
      await updateGreetingMessage(st.greetingId, st.editToken, MESSAGE);
      const checkoutRefused = await rejects(() => getOrCreateCheckoutOrder(st.greetingId, st.editToken), /marketplace/);
      await asAdmin((tx) => mp.activateOrder(tx, oid));
      await asAdmin((tx) => mp.markFulfilled(tx, adminId, oid));
      const n = (await su`select (select count(*) from orders where greeting_id = ${st.greetingId})::int as o, (select count(*) from payments p join orders o on o.id = p.order_id where o.greeting_id = ${st.greetingId})::int as p`)[0]!;
      const [row] = await su`select status, verification_evidence as e from marketplace_orders where id = ${oid}`;
      const r = await resolveQrState(q.publicToken);
      check(
        `M8. ${label}: verified → QR → activated → delivered; checkout refused; 0 orders / 0 payments`,
        checkoutRefused && n.o === 0 && n.p === 0 && row?.status === "FULFILLED" && r.kind === "active" && row.e.checked_in === attest.checkedIn && row.e.payment_method === (attest.paymentMethod ?? "MARKETPLACE"),
        JSON.stringify({ checkoutRefused, n, status: row?.status, kind: r.kind }),
      );
      check(`M8. ${label}: second activation is a no-op`, (await asAdmin((tx) => mp.activateOrder(tx, oid))).activated === false);
    }

    // M9. Reporting per channel and currency
    const summary = await asAdmin((tx) => mp.getMarketplaceSummary(tx));
    const key = (s: { marketplace: string; currency: string }) => `${s.marketplace}/${s.currency}`;
    check("M9a. Summary rows are per channel AND currency", new Set(summary.map(key)).size === summary.length && ["FIVERR/EUR", "GUMROAD/EUR", "PAYHIP/EUR", "MANUAL/GEL", "MANUAL/EUR", "ETSY/USD"].every((k) => summary.some((s) => key(s) === k)), summary.map(key).join(","));
    const exp = (await su`select marketplace, currency,
        coalesce(sum(gross_amount_minor) filter (where status <> 'CANCELED'),0)::bigint as g,
        coalesce(sum(refunded_amount_minor),0)::bigint as r,
        coalesce(sum(marketplace_fee_minor) filter (where status <> 'CANCELED'),0)::bigint as f
      from marketplace_orders group by 1,2`).map((x) => ({ k: `${x.marketplace}/${x.currency}`, net: Number(x.g) - Number(x.r) - Number(x.f), fees: Number(x.f) }));
    check("M9b. Net = gross − refunds − fees for every row; cancelled excluded", exp.every((e) => { const s = summary.find((x) => key(x) === e.k); return !!s && s.net === e.net && s.fees === e.fees; }));
    const payRow = summary.find((s) => key(s) === "PAYHIP/EUR");
    check("M9c. Cancelled Payhip order counted as canceled, not in gross", !!payRow && payRow.canceled >= 1 && payRow.gross % 2500 === 0);
    check("M9d. Orders without a fee are flagged, not hidden", summary.some((s) => s.feesMissing > 0));
    const monthly = await asAdmin((tx) => mp.getMarketplaceMonthly(tx, 6));
    const thisMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tbilisi", year: "numeric", month: "2-digit" }).format(new Date());
    check("M9e. Monthly report has this month's rows per channel", ["FIVERR", "GUMROAD", "PAYHIP", "MANUAL"].every((m) => monthly.some((r) => r.month === thisMonth && r.marketplace === m)), JSON.stringify(monthly.slice(0, 3)));
    const filtered = await asAdmin((tx) => mp.listOrders(tx, { marketplace: "FIVERR" }));
    check("M9f. Order list filters by channel", filtered.length > 0 && filtered.every((o) => o.marketplace === "FIVERR"));

    // M10. Channel isolation from BOG
    const channelsNow = await asAdmin((tx) => getChannelMetrics(tx));
    check("M10a. GEL channel metrics still unchanged after every channel's flow", JSON.stringify(channelsNow) === JSON.stringify(channelsBefore));
    const bankAfter = await bankRows();
    check("M10b. Whole suite created no bank order and no payment anywhere", bankAfter.o === bankBefore.o && bankAfter.p === bankBefore.p, JSON.stringify({ bankBefore, bankAfter }));
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  await dropFixtureAdmins();
  await su.end();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await dropFixtureAdmins();
  await su.end();
  process.exit(1);
});
