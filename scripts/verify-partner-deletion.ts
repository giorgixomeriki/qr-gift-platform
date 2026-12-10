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
const { generatePublicToken } = require("../src/lib/security/public-token") as typeof import("../src/lib/security/public-token");
const { startGreeting } = require("../src/lib/greetings/start") as typeof import("../src/lib/greetings/start");
const content = require("../src/lib/greetings/content") as typeof import("../src/lib/greetings/content");
const { resolveQrState } = require("../src/lib/qr/resolve-state") as typeof import("../src/lib/qr/resolve-state");
const { getOrCreateCheckoutOrder } = require("../src/lib/payments/checkout") as typeof import("../src/lib/payments/checkout");
const { confirmPaymentSuccess, settleConfirmedPayment, recordProviderFailure, startCheckout } = require("../src/lib/payments/service") as typeof import("../src/lib/payments/service");
const { getPartnerInventorySummary } = require("../src/lib/dashboard/inventory") as typeof import("../src/lib/dashboard/inventory");
const { getAdminMetrics } = require("../src/lib/dashboard/admin-metrics") as typeof import("../src/lib/dashboard/admin-metrics");
const { getPartnerUnpaidBalance } = require("../src/lib/payments/payouts") as typeof import("../src/lib/payments/payouts");
const { listPartners, listDeletedPartners } = require("../src/lib/partners/service") as typeof import("../src/lib/partners/service");
const { listQrCodesForBatch } = require("../src/lib/qr/batches") as typeof import("../src/lib/qr/batches");
const { withAdminContext, withUserContext } = require("../src/db/client") as typeof import("../src/db/client");
const deletion = require("../src/lib/partners/deletion") as typeof import("../src/lib/partners/deletion");

/**
 * Admin partner deletion (migrations/0041, lib/partners/deletion.ts) against
 * the local database with the TEST payment provider. No real money.
 *
 *  1. Preview: exact counts per card kind; admin only; central stock protected.
 *  2. A genuine pending bank payment blocks deletion; nothing changes.
 *  3. Stale confirmation (counts changed) deletes nothing.
 *  4. Deletion: unused cards hard-deleted, referenced ones soft-deleted,
 *     drafts + media removed, checkout-only orders canceled, failed orders
 *     kept, paid greeting / ledger / payments untouched, access revoked,
 *     listings and inventory updated, audited.
 *  5. Recipient URLs: paid greeting still opens; deleted tokens not found.
 *  6. Tokens never reused; no reactivation, login, batch or location again;
 *     the app cannot soft-delete or touch deleted cards itself.
 *  7. Once the bank decides (failure), the other partner can be deleted.
 *  8. Global statistics stay consistent (paid sales unchanged).
 */

const migrationsUrl = process.env.MIGRATIONS_DATABASE_URL;
const runtimeUrl = process.env.DATABASE_URL;
if (!migrationsUrl || !runtimeUrl) throw new Error("MIGRATIONS_DATABASE_URL and DATABASE_URL are required");
const admin = postgres(migrationsUrl, { max: 2 });
const runtime = postgres(runtimeUrl, { max: 2 });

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
async function attempt<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    return { ok: false, error: e };
  }
}
const codeOf = (r: { ok: boolean; error?: unknown }) =>
  !r.ok && r.error instanceof deletion.PartnerDeletionError ? r.error.code : r.ok ? "ok" : String((r.error as Error)?.message ?? r.error);
async function runtimeError(settings: Record<string, string>, query: (sql: import("postgres").TransactionSql) => Promise<unknown>): Promise<string | null> {
  try {
    await runtime.begin(async (sql) => {
      for (const [k, v] of Object.entries(settings)) await sql`select set_config(${k}, ${v}, true)`;
      await query(sql);
    });
    return null;
  } catch (e) {
    return String(e instanceof Error ? e.message : e);
  }
}
const hex64 = () => (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
const count = async (q: Promise<{ n: number }[]>) => Number((await q)[0]!.n);

async function main() {
  console.log("Setting up fixtures (superuser)...");
  const adminUserId = crypto.randomUUID();
  await admin`insert into admin_users (user_id) values (${adminUserId})`;
  const [product] = await admin`select id from products where key = 'PREMIUM_GREETING'`;

  async function makePartner(label: string) {
    const id = crypto.randomUUID();
    const batchId = crypto.randomUUID();
    await admin`insert into partners (id, slug, name, commission_rate_bps, status, contact_email)
      values (${id}, ${"del-" + id.slice(0, 8)}, ${label}, 3000, 'ACTIVE', ${`del-${id.slice(0, 8)}@example.test`})`;
    await admin`insert into qr_batches (id, partner_id, label, quantity) values (${batchId}, ${id}, 'deletion', 50)`;
    await admin`insert into prices (product_id, partner_id, currency, amount_minor, active) values (${product!.id}, ${id}, 'GEL', 1000, true)`;
    return { id, batchId };
  }
  async function card(p: { id: string; batchId: string }) {
    const qrId = crypto.randomUUID();
    const token = generatePublicToken();
    await admin`insert into qr_codes (id, public_token, batch_id, partner_id, status, distribution_status, distributed_at)
      values (${qrId}, ${token}, ${p.batchId}, ${p.id}, 'AVAILABLE', 'DISTRIBUTED', now())`;
    return { qrId, token };
  }
  async function draft(p: { id: string; batchId: string }) {
    const c = await card(p);
    const g = await startGreeting(c.token);
    await content.updateGreetingMessage(g.greetingId, g.editToken, `Message ${crypto.randomUUID()}`);
    return { ...c, ...g };
  }
  const lastPayment = async (orderId: string) =>
    (await admin`select provider_payment_id, amount_minor, currency from payments where order_id = ${orderId} order by created_at desc limit 1`)[0]!;
  async function succeed(orderId: string) {
    const p = await lastPayment(orderId);
    return settleConfirmedPayment(await confirmPaymentSuccess({ provider: "TEST", providerPaymentId: p.provider_payment_id, orderId, amountMinor: p.amount_minor, currency: p.currency }));
  }
  async function fail(orderId: string) {
    const p = await lastPayment(orderId);
    return recordProviderFailure({ provider: "TEST", providerPaymentId: p.provider_payment_id, orderId });
  }
  const preview = (partnerId: string) => withAdminContext(adminUserId, (tx) => deletion.previewPartnerDeletion(tx, partnerId));
  const del = (partnerId: string, qrToDelete: number, paidPreserved: number) =>
    withAdminContext(adminUserId, (tx) => deletion.deletePartner(tx, partnerId, { qrToDelete, paidPreserved }));

  // Partner P: every kind of card.
  const P = await makePartner("Deletion Partner");
  const unused = await card(P); // never touched → hard delete
  const scanned = await card(P); // scanned once → soft delete (scan history kept)
  await admin`insert into analytics_events (event_type, qr_code_id, partner_id) values ('QR_SCANNED', ${scanned.qrId}, ${P.id})`;
  const abandoned = await draft(P); // draft + media, no order; funnel events → soft delete, content erased
  const mediaKey = `partners/${P.id}/greetings/${abandoned.greetingId}/${crypto.randomUUID()}.jpg`;
  await admin`insert into greeting_content (greeting_id, type, slot, storage_key, mime_type, size_bytes, status)
    values (${abandoned.greetingId}, 'photo', 0, ${mediaKey}, 'image/jpeg', 1000, 'READY')`;
  const checkoutOnly = await draft(P); // checkout opened, never paid → order CANCELED, soft delete
  const { order: coOrder } = await startCheckout({
    greetingId: checkoutOnly.greetingId,
    editToken: checkoutOnly.editToken,
    productId: (await admin`select product_id from greetings where id = ${checkoutOnly.greetingId}`)[0]!.product_id,
    createAttempt: false,
  });
  const failedPay = await draft(P); // bank said no → FAILED order kept, soft delete
  const { summary: fpOrder } = await getOrCreateCheckoutOrder(failedPay.greetingId, failedPay.editToken);
  const fpRes = await fail(fpOrder.orderId);
  const paid = await draft(P); // paid → preserved
  const { summary: paidOrder } = await getOrCreateCheckoutOrder(paid.greetingId, paid.editToken);
  const settled = await succeed(paidOrder.orderId);
  const blocked = await card(P); // moderated card → preserved
  await admin`update qr_codes set status = 'BLOCKED' where id = ${blocked.qrId}`;
  const memberUser = crypto.randomUUID();
  await admin`insert into partner_members (partner_id, user_id, role) values (${P.id}, ${memberUser}, 'OWNER')`;
  await admin`insert into partner_invitations (partner_id, channel, contact, token_hash, status, expires_at, created_by)
    values (${P.id}, 'EMAIL', 'x@example.test', ${hex64()}, 'PENDING', now() + interval '1 day', ${adminUserId})`;
  await admin`insert into partner_locations (partner_id, address_ka, city_ka, latitude, longitude, is_public, coordinates_verified_at, coordinates_verified_by)
    values (${P.id}, 'მისამართი', 'თბილისი', 41.7, 44.8, true, now(), ${adminUserId})`;
  check("0a. Fixtures: paid order PAID, failed order FAILED, checkout-only order open",
    settled.status === "PAID" && fpRes.orderStatus === "FAILED" && coOrder.status === "PENDING_PAYMENT");

  // Partner Q: a genuine pending bank payment.
  const Q = await makePartner("Pending Partner");
  const pendingDraft = await draft(Q);
  const { summary: pendingOrder } = await getOrCreateCheckoutOrder(pendingDraft.greetingId, pendingDraft.editToken); // TEST opens a PENDING attempt
  const pendingUnused = await card(Q);

  // Central stock (protected).
  let [central] = await admin`select id from partners where is_central_stock`;
  if (!central) {
    [central] = await admin`insert into partners (slug, name, status, commission_rate_bps, is_central_stock)
      values (${"central-" + crypto.randomUUID().slice(0, 8)}, 'Central stock', 'SUSPENDED', 0, true) returning id`;
  }

  const before = {
    paidOrders: await count(admin`select count(*)::int as n from orders where status = 'PAID'`),
    ledger: await count(admin`select count(*)::int as n from partner_ledger_entries`),
    ledgerSum: await count(admin`select coalesce(sum(amount_minor), 0)::int as n from partner_ledger_entries`),
    payments: await count(admin`select count(*)::int as n from payments`),
    grossPaid: await count(admin`select coalesce(sum(gross_amount_minor), 0)::int as n from orders where status = 'PAID'`),
    metrics: await withAdminContext(adminUserId, (tx) => getAdminMetrics(tx)),
    balance: await withAdminContext(adminUserId, (tx) => getPartnerUnpaidBalance(tx, P.id, "GEL")),
  };

  console.log("\n--- 1. Preview ---");
  const pv = await preview(P.id);
  check("1a. QR codes to delete = 5 (unused, scanned, abandoned, checkout-only, failed)", pv.qrToDelete === 5, JSON.stringify(pv));
  check("1b. Hard 1 (never touched) / soft 4 (scan or funnel history)", pv.qrHardDelete === 1 && pv.qrSoftDelete === 4, `${pv.qrHardDelete}/${pv.qrSoftDelete}`);
  check("1c. Paid greetings preserved = 1, other preserved = 1 (blocked)", pv.paidPreserved === 1 && pv.otherPreserved === 1);
  check("1d. Drafts 3, media 1, orders to cancel 1, pending payments 0",
    pv.draftsToRemove === 3 && pv.mediaFiles === 1 && pv.ordersToCancel === 1 && pv.paymentPending === 0, JSON.stringify(pv));
  check("1e. Logins 1, pending invitations 1, public locations 1", pv.logins === 1 && pv.pendingInvitations === 1 && pv.publicLocations === 1);
  const notAdmin = await attempt(() => withUserContext(memberUser, (tx) => deletion.previewPartnerDeletion(tx, P.id)));
  check("1f. A non-admin (even the partner's own login) is refused", codeOf(notAdmin) === "partner_delete_forbidden", codeOf(notAdmin));
  const notAdminDel = await attempt(() => withUserContext(memberUser, (tx) => deletion.deletePartner(tx, P.id, { qrToDelete: 5, paidPreserved: 1 })));
  check("1g. ...and cannot delete", codeOf(notAdminDel) === "partner_delete_forbidden", codeOf(notAdminDel));
  const anon = await runtimeError({}, (sql) => sql`select app_admin_delete_partner(${P.id}::uuid, 5, 1)`);
  check("1h. No user context at all: refused", anon !== null && anon.includes("partner_delete_forbidden"), anon ?? "succeeded");
  const centralDel = await attempt(() => del(central!.id, 0, 0));
  check("1i. Central stock cannot be deleted", codeOf(centralDel) === "partner_protected", codeOf(centralDel));

  console.log("\n--- 2. A pending bank payment blocks deletion ---");
  const pq = await preview(Q.id);
  check("2a. Preview shows 1 pending payment", pq.paymentPending === 1 && pq.qrToDelete === 1, JSON.stringify(pq));
  const qDel = await attempt(() => del(Q.id, pq.qrToDelete, pq.paidPreserved));
  check("2b. Deletion refused: payment_pending", codeOf(qDel) === "payment_pending", codeOf(qDel));
  const qAfter = (await admin`select status, deleted_at from partners where id = ${Q.id}`)[0]!;
  const qCards = await count(admin`select count(*)::int as n from qr_codes where partner_id = ${Q.id} and deleted_at is null`);
  const qOrder = (await admin`select status from orders where id = ${pendingOrder.orderId}`)[0]!;
  check("2c. Nothing changed: partner ACTIVE, both cards present, order still open",
    qAfter.status === "ACTIVE" && qAfter.deleted_at === null && qCards === 2 && qOrder.status === "PENDING_PAYMENT");

  console.log("\n--- 3. Stale confirmation ---");
  const stale = await attempt(() => del(P.id, 4, 1));
  check("3a. Wrong card count: counts_changed", codeOf(stale) === "counts_changed", codeOf(stale));
  const stale2 = await attempt(() => del(P.id, 5, 0));
  check("3b. Wrong paid count: counts_changed", codeOf(stale2) === "counts_changed", codeOf(stale2));
  check("3c. Nothing deleted", (await admin`select deleted_at from partners where id = ${P.id}`)[0]!.deleted_at === null
    && (await count(admin`select count(*)::int as n from qr_codes where partner_id = ${P.id}`)) === 7);

  console.log("\n--- 4. Deletion ---");
  const res = await attempt(() => del(P.id, pv.qrToDelete, pv.paidPreserved));
  check("4a. Deleted", res.ok, codeOf(res));
  const r = res.ok ? res.value : null;
  check("4b. Result counts", r?.qrDeleted === 5 && r.qrHardDeleted === 1 && r.qrSoftDeleted === 4 && r.ordersCanceled === 1 && r.mediaQueued === 1
    && r.paidPreserved === 1 && r.loginsRevoked === 1 && r.invitationsRevoked === 1 && r.locationsHidden === 1, JSON.stringify(r));
  const pRow = (await admin`select status, deleted_at, deleted_by, contact_email, contact_phone from partners where id = ${P.id}`)[0]!;
  check("4c. Partner soft-deleted: SUSPENDED, deleted_at/by set, contacts freed",
    pRow.status === "SUSPENDED" && pRow.deleted_at !== null && pRow.deleted_by === adminUserId && pRow.contact_email === null);
  check("4d. Unused card: row gone", (await count(admin`select count(*)::int as n from qr_codes where id = ${unused.qrId}`)) === 0);
  check("4e. Abandoned draft: content gone, token dead, card soft-deleted (funnel events keep their link)",
    (await admin`select deleted_at from qr_codes where id = ${abandoned.qrId}`)[0]?.deleted_at !== null
    && (await admin`select edit_token_hash from greetings where id = ${abandoned.greetingId}`)[0]?.edit_token_hash === null
    && (await count(admin`select count(*)::int as n from greeting_content where greeting_id = ${abandoned.greetingId}`)) === 0);
  const queued = await admin`select storage_key from draft_media_cleanup where greeting_id = ${abandoned.greetingId} and done_at is null`;
  check("4f. Its media is queued for the existing cleanup worker (exact key)", queued.length === 1 && queued[0]!.storage_key === mediaKey);
  const soft = await admin`select id, deleted_at from qr_codes where id in ${admin([scanned.qrId, checkoutOnly.qrId, failedPay.qrId])}`;
  check("4g. Scanned / checkout-only / failed cards soft-deleted", soft.length === 3 && soft.every((s) => s.deleted_at !== null));
  check("4h. Scan history kept on the soft-deleted card",
    (await count(admin`select count(*)::int as n from analytics_events where qr_code_id = ${scanned.qrId}`)) === 1);
  const coRow = (await admin`select status from orders where id = ${coOrder.id}`)[0]!;
  const fpRow = (await admin`select status from orders where id = ${fpOrder.orderId}`)[0]!;
  check("4i. Checkout-only order CANCELED; FAILED order kept as is", coRow.status === "CANCELED" && fpRow.status === "FAILED");
  const softG = await admin`select edit_token_hash, (select count(*)::int from greeting_content c where c.greeting_id = g.id) as n from greetings g where id in ${admin([checkoutOnly.greetingId, failedPay.greetingId])}`;
  check("4j. Their draft content erased and edit tokens dead", softG.length === 2 && softG.every((g) => g.edit_token_hash === null && Number(g.n) === 0));
  const paidQr = (await admin`select status, deleted_at from qr_codes where id = ${paid.qrId}`)[0]!;
  const paidG = (await admin`select status from greetings where id = ${paid.greetingId}`)[0]!;
  check("4k. Paid card + greeting untouched (ACTIVE)", paidQr.status === "ACTIVE" && paidQr.deleted_at === null && paidG.status === "ACTIVE");
  check("4l. Blocked card preserved", (await admin`select status, deleted_at from qr_codes where id = ${blocked.qrId}`)[0]!.deleted_at === null);
  check("4m. Logins revoked, invitation REVOKED, location hidden",
    (await count(admin`select count(*)::int as n from partner_members where partner_id = ${P.id}`)) === 0
    && (await admin`select status from partner_invitations where partner_id = ${P.id}`)[0]!.status === "REVOKED"
    && (await admin`select is_public from partner_locations where partner_id = ${P.id}`)[0]!.is_public === false);
  const audit = await admin`select actor_type, actor_id, metadata from audit_logs where action = 'PARTNER_DELETED' and target_id = ${P.id}`;
  check("4n. Audited once, by the admin, with the counts", audit.length === 1 && audit[0]!.actor_id === adminUserId && audit[0]!.metadata.qrDeleted === 5);
  const inv = await withAdminContext(adminUserId, (tx) => getPartnerInventorySummary(tx, P.id));
  check("4o. Inventory: issued 2 = active 1 + blocked 1 (deleted cards never counted)",
    inv.issued === 2 && inv.active === 1 && inv.blocked === 1 && inv.available === 0 && inv.draft === 0, JSON.stringify(inv));
  const listed = await withAdminContext(adminUserId, (tx) => listPartners(tx));
  const deletedList = await withAdminContext(adminUserId, (tx) => listDeletedPartners(tx));
  check("4p. Gone from the active partner list, listed under deleted partners",
    !listed.some((p) => p.id === P.id) && deletedList.some((p) => p.id === P.id));
  const batchCards = await withAdminContext(adminUserId, (tx) => listQrCodesForBatch(tx, P.batchId));
  check("4q. Batch listing / export shows only the 2 preserved cards", batchCards.length === 2);
  const retired = await count(admin`select count(*)::int as n from retired_qr_tokens where partner_id = ${P.id}`);
  check("4r. 5 tokens retired", retired === 5);
  const again = await attempt(() => del(P.id, 0, 1));
  check("4s. Deleting again: partner_already_deleted", codeOf(again) === "partner_already_deleted", codeOf(again));

  console.log("\n--- 5. Recipient URLs ---");
  check("5a. The paid greeting still opens for its recipient", (await resolveQrState(paid.token)).kind === "active");
  const gone = await Promise.all([unused, scanned, abandoned, checkoutOnly, failedPay].map((c) => resolveQrState(c.token)));
  check("5b. Every deleted token resolves as not found", gone.every((g) => g.kind === "not_found"), gone.map((g) => g.kind).join(","));
  const restart = await attempt(() => startGreeting(scanned.token));
  check("5c. A deleted card cannot be started", !restart.ok);

  console.log("\n--- 6. Guards ---");
  const reuseHard = await attempt(() => admin`insert into qr_codes (public_token, batch_id, partner_id) values (${unused.token}, ${Q.batchId}, ${Q.id})`);
  check("6a. A hard-deleted card's token can never be minted again (even by a superuser)", !reuseHard.ok);
  const reuseSoft = await attempt(() => admin`insert into qr_codes (public_token, batch_id, partner_id) values (${scanned.token}, ${Q.batchId}, ${Q.id})`);
  check("6b. A soft-deleted card's token can never be minted again", !reuseSoft.ok);
  const asAdmin = { "app.user_id": adminUserId };
  const react = await runtimeError(asAdmin, (sql) => sql`update partners set status = 'ACTIVE' where id = ${P.id}`);
  check("6c. An admin cannot reactivate a deleted partner", react !== null, react ?? "succeeded");
  const reactSu = await attempt(() => admin`update partners set status = 'ACTIVE', deleted_at = null where id = ${P.id}`);
  check("6d. Deletion is final even for a superuser", !reactSu.ok);
  const rename = await runtimeError(asAdmin, (sql) => sql`update partners set name = 'x' where id = ${P.id}`);
  check("6e. The app cannot edit a deleted partner", rename !== null);
  const member = await attempt(() => admin`insert into partner_members (partner_id, user_id, role) values (${P.id}, ${crypto.randomUUID()}, 'OWNER')`);
  const batch = await attempt(() => admin`insert into qr_batches (partner_id, label, quantity) values (${P.id}, 'x', 1)`);
  const invite = await attempt(() => admin`insert into partner_invitations (partner_id, channel, contact, token_hash, status, expires_at, created_by) values (${P.id}, 'EMAIL', 'y@example.test', ${hex64()}, 'PENDING', now() + interval '1 day', ${adminUserId})`);
  const loc = await attempt(() => admin`update partner_locations set is_public = true where partner_id = ${P.id}`);
  check("6f. No new login, invitation, batch or public location", !member.ok && !batch.ok && !invite.ok && !loc.ok);
  const softSet = await runtimeError(asAdmin, (sql) => sql`update qr_codes set deleted_at = now() where id = ${paid.qrId}`);
  check("6g. The app cannot soft-delete a card directly", softSet !== null);
  const touch = await runtimeError(asAdmin, (sql) => sql`update qr_codes set distribution_status = 'NOT_DISTRIBUTED' where id = ${scanned.qrId}`);
  check("6h. The app cannot change a deleted card", touch !== null);
  const readRetired = await runtimeError(asAdmin, (sql) => sql`select count(*) from retired_qr_tokens`);
  check("6i. The app cannot read retired tokens", readRetired !== null);
  const softNew = await runtimeError(asAdmin, (sql) => sql`update partners set deleted_at = now(), status = 'SUSPENDED' where id = ${Q.id}`);
  check("6j. The app cannot mark a partner deleted without the function", softNew !== null);

  console.log("\n--- 7. After the bank decides ---");
  await fail(pendingOrder.orderId);
  const pq2 = await preview(Q.id);
  check("7a. No pending payment left: 2 cards to delete", pq2.paymentPending === 0 && pq2.qrToDelete === 2, JSON.stringify(pq2));
  const qRes = await attempt(() => del(Q.id, pq2.qrToDelete, pq2.paidPreserved));
  check("7b. Deleted", qRes.ok, codeOf(qRes));
  check("7c. Formerly pending draft soft-deleted (order history), unused card hard-deleted",
    (await admin`select deleted_at from qr_codes where id = ${pendingDraft.qrId}`)[0]?.deleted_at !== null
    && (await count(admin`select count(*)::int as n from qr_codes where id = ${pendingUnused.qrId}`)) === 0);

  console.log("\n--- 8. Statistics ---");
  const after = {
    paidOrders: await count(admin`select count(*)::int as n from orders where status = 'PAID'`),
    ledger: await count(admin`select count(*)::int as n from partner_ledger_entries`),
    ledgerSum: await count(admin`select coalesce(sum(amount_minor), 0)::int as n from partner_ledger_entries`),
    payments: await count(admin`select count(*)::int as n from payments`),
    grossPaid: await count(admin`select coalesce(sum(gross_amount_minor), 0)::int as n from orders where status = 'PAID'`),
    metrics: await withAdminContext(adminUserId, (tx) => getAdminMetrics(tx)),
    balance: await withAdminContext(adminUserId, (tx) => getPartnerUnpaidBalance(tx, P.id, "GEL")),
  };
  check("8a. Paid orders, gross, payments and ledger unchanged",
    after.paidOrders === before.paidOrders && after.grossPaid === before.grossPaid && after.payments === before.payments
    && after.ledger === before.ledger && after.ledgerSum === before.ledgerSum, JSON.stringify({ before: { ...before, metrics: undefined }, after: { ...after, metrics: undefined } }));
  check("8b. The deleted partner's commission is still owed (payout possible)", after.balance === before.balance && after.balance > 0, `${before.balance} → ${after.balance}`);
  const mb = before.metrics;
  const ma = after.metrics;
  check("8c. Admin dashboard: QR total down by the 7 deleted cards, active/blocked/sales unchanged",
    ma.qrGenerated === mb.qrGenerated - 7 && ma.qrActive === mb.qrActive && ma.qrBlocked === mb.qrBlocked
    && ma.successfulSales === mb.successfulSales && ma.totalCommissionMinor === mb.totalCommissionMinor,
    JSON.stringify({ mb: { ...mb, funnel: undefined }, ma: { ...ma, funnel: undefined } }));
  check("8d. Admin dashboard: partner total down by 2", ma.partnerCount === mb.partnerCount - 2, `${mb.partnerCount} → ${ma.partnerCount}`);

  console.log(`\n${passed} passed, ${failed} failed`);
  await admin.end();
  await runtime.end();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (err) => {
  console.error(err);
  await admin.end().catch(() => {});
  await runtime.end().catch(() => {});
  process.exit(1);
});
