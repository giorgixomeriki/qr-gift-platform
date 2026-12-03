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
        Object.keys(v.verification_evidence).every((k) => ["receipt_paid", "receipt_status", "amount_matches", "checked_in"].includes(k)),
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
