import type { TransactionSql } from "postgres";
import Module from "node:module";

// Same server-only shim as the other verify-*.ts scripts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleInternals = Module as any;
const nodeModuleLoad = ModuleInternals._load;
ModuleInternals._load = function (request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return nodeModuleLoad.call(this, request, ...rest);
};

// Read by lib/env when it is first loaded (section 19).
const CRON_SECRET = `verify-${crypto.randomUUID()}-${crypto.randomUUID()}`;
process.env.CRON_SECRET = CRON_SECRET;
process.env.DRAFT_IDLE_TIMEOUT_SECONDS = "300";
process.env.DRAFT_UPLOAD_GRACE_SECONDS = "900";
process.env.DRAFT_PAYMENT_GRACE_SECONDS = "1800";

const postgres = require("postgres") as typeof import("postgres");
const { generatePublicToken } = require("../src/lib/security/public-token") as typeof import("../src/lib/security/public-token");
const { hashEditToken } = require("../src/lib/security/edit-token") as typeof import("../src/lib/security/edit-token");
const { startGreeting, StartGreetingError } = require("../src/lib/greetings/start") as typeof import("../src/lib/greetings/start");
const content = require("../src/lib/greetings/content") as typeof import("../src/lib/greetings/content");
const { verifyGreetingEditAccess, InvalidEditTokenError } = require("../src/lib/greetings/access") as typeof import("../src/lib/greetings/access");
const ds = require("../src/lib/greetings/draft-session") as typeof import("../src/lib/greetings/draft-session");
const { resolveQrState } = require("../src/lib/qr/resolve-state") as typeof import("../src/lib/qr/resolve-state");
const { getOrCreateCheckoutOrder, acceptCheckoutTerms, ALL_CHECKOUT_CONSENTS } = require("../src/lib/payments/checkout") as typeof import("../src/lib/payments/checkout");
const { confirmPaymentSuccess, settleConfirmedPayment, recordProviderFailure, startCheckout } = require("../src/lib/payments/service") as typeof import("../src/lib/payments/service");
const { getPartnerInventorySummary } = require("../src/lib/dashboard/inventory") as typeof import("../src/lib/dashboard/inventory");
const { withAdminContext } = require("../src/db/client") as typeof import("../src/db/client");
const { DEFAULT_DESIGN } = require("../src/lib/designs/custom-design") as typeof import("../src/lib/designs/custom-design");
const { env } = require("../src/lib/env") as typeof import("../src/lib/env");
const cronRoute = require("../src/app/api/cron/draft-expiry/route") as typeof import("../src/app/api/cron/draft-expiry/route");

/**
 * Physical draft expiry (migrations/0038, lib/greetings/draft-session.ts),
 * against the local database with the TEST payment provider. No network
 * beyond the local Supabase stack, no real money.
 *
 *  1. Scanning / opening an unused card creates nothing.
 *  2. Starting creates the DRAFT and its session clock.
 *  3. Expiry after the idle timeout: content erased, token dead, card
 *     AVAILABLE with the same token / partner / batch / distribution, audited,
 *     media queued. Not before the timeout.
 *  4. Every meaningful edit refreshes the clock; passive reads do not.
 *  5. A passive read of an idle draft expires it (server-side, no sweep needed).
 *  6. The next customer starts completely clean (same row, nothing carried over).
 *  7. Cross-device privacy: no token / the previous customer's token cannot
 *     read or write the new draft.
 *  8. Database backstop: a stale edit session cannot write (trigger), even
 *     with the greeting-id context set directly.
 *  9. Race: an edit and an expiry at the same moment never leave a half state.
 * 10. Concurrent expiries → exactly one; concurrent starts after expiry → one.
 * 11. Uploads: an upload in progress protects the draft; a finalize after
 *     expiry is refused.
 * 12. Pending payment protects the draft; the delayed success activates it.
 * 13. A failed payment keeps the draft for the payment grace, then expires.
 * 14. A delayed success for the PREVIOUS customer's order never activates or
 *     touches the new customer's draft, and does not lock the card.
 * 15. Never reset: ACTIVE, BLOCKED, refunded, PAID-but-DRAFT anomaly,
 *     suspended partner.
 * 16. Online gifts (DIRECT_ONLINE) are never expired.
 * 17. Dashboard counts follow at once (sweep before counting).
 * 18. Media cleanup: exact keys only, two passes, referenced keys skipped,
 *     failures retried, foreign keys never queued.
 * 19. Scheduled endpoint: 401 / 200; kill switch; database clamps the timeout.
 * 20. The admin release (FA-01) still works alongside.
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
const errText = (r: { ok: boolean; error?: unknown }) => {
  if (r.ok) return "succeeded";
  const parts: string[] = [];
  let e: unknown = (r as { error: unknown }).error;
  for (let i = 0; e && i < 4; i++) {
    parts.push(e instanceof Error ? e.message : String(e));
    e = e instanceof Error ? (e as Error & { cause?: unknown }).cause : undefined;
  }
  return parts.join(" <- ");
};
async function asRuntime(settings: Record<string, string>, fn: (sql: TransactionSql) => Promise<unknown>): Promise<string | null> {
  try {
    await runtime.begin(async (sql) => {
      for (const [k, v] of Object.entries(settings)) await sql`select set_config(${k}, ${v}, true)`;
      await fn(sql);
    });
    return null;
  } catch (e) {
    return String(e instanceof Error ? e.message : e);
  }
}

async function main() {
  console.log("Setting up fixtures (superuser)...");
  const adminUserId = crypto.randomUUID();
  await admin`insert into admin_users (user_id) values (${adminUserId})`;
  const [product] = await admin`select id from products where key = 'PREMIUM_GREETING'`;
  const partnerId = crypto.randomUUID();
  const batchId = crypto.randomUUID();
  await admin`insert into partners (id, slug, name, commission_rate_bps, status) values (${partnerId}, ${"exp-" + partnerId.slice(0, 8)}, 'Expiry Partner', 3000, 'ACTIVE')`;
  await admin`insert into qr_batches (id, partner_id, label, quantity) values (${batchId}, ${partnerId}, 'expiry', 200)`;
  await admin`insert into prices (product_id, partner_id, currency, amount_minor, active) values (${product!.id}, ${partnerId}, 'GEL', 1000, true)`;

  async function card(pid = partnerId, bid = batchId) {
    const qrId = crypto.randomUUID();
    const token = generatePublicToken();
    await admin`insert into qr_codes (id, public_token, batch_id, partner_id, status, distribution_status, distributed_at) values (${qrId}, ${token}, ${bid}, ${pid}, 'AVAILABLE', 'DISTRIBUTED', now())`;
    return { qrId, token };
  }
  async function draft(message = `Message ${crypto.randomUUID()}`) {
    const c = await card();
    const g = await startGreeting(c.token);
    await content.updateGreetingMessage(g.greetingId, g.editToken, message);
    return { ...c, ...g, message };
  }
  /** As if nobody had touched the draft for `seconds`: activity, row and content clocks. */
  async function age(greetingId: string, seconds: number) {
    await admin`update greetings set draft_activity_at = now() - make_interval(secs => ${seconds}), updated_at = now() - make_interval(secs => ${seconds}) where id = ${greetingId}`;
    await admin`update greeting_content set updated_at = now() - make_interval(secs => ${seconds}), created_at = least(created_at, now() - make_interval(secs => ${seconds})) where greeting_id = ${greetingId}`;
  }
  /** Orders and payment attempts made `seconds` ago, in this same session (its start moves back with them). */
  async function ageOrders(qrId: string, seconds: number) {
    await admin`update greetings set draft_started_at = least(draft_started_at, now() - make_interval(secs => ${seconds + 60})) where qr_code_id = ${qrId}`;
    await admin`update orders set created_at = now() - make_interval(secs => ${seconds}) where qr_code_id = ${qrId}`;
    await admin`update payments set created_at = now() - make_interval(secs => ${seconds}) where order_id in (select id from orders where qr_code_id = ${qrId})`;
    await admin`update checkout_consents set accepted_at = now() - make_interval(secs => ${seconds}) where order_id in (select id from orders where qr_code_id = ${qrId})`;
  }
  const expireOutcome = async (qrId: string) =>
    (await admin`select app_expire_abandoned_draft(${qrId}::uuid, 300, 900, 1800, 'verify') as o`)[0]!.o as string;
  const qrRow = async (qrId: string) => (await admin`select status, public_token, partner_id, batch_id, distribution_status, channel from qr_codes where id = ${qrId}`)[0]!;
  const gRow = async (gid: string) => (await admin`select id, status, edit_token_hash, unlock_at, draft_activity_at, draft_started_at, theme_id, version from greetings where id = ${gid}`)[0]!;
  const contentCount = async (gid: string) => Number((await admin`select count(*)::int as n from greeting_content where greeting_id = ${gid}`)[0]!.n);
  const activityAgeSeconds = async (gid: string) =>
    Number((await admin`select extract(epoch from now() - draft_activity_at)::float8 as s from greetings where id = ${gid}`)[0]!.s);
  const payPending = async (orderId: string) => (await admin`select provider_payment_id, amount_minor, currency from payments where order_id = ${orderId} order by created_at desc limit 1`)[0]!;
  async function succeed(orderId: string) {
    const p = await payPending(orderId);
    return settleConfirmedPayment(await confirmPaymentSuccess({ provider: "TEST", providerPaymentId: p.provider_payment_id, orderId, amountMinor: p.amount_minor, currency: p.currency }));
  }
  async function fail(orderId: string) {
    const p = await payPending(orderId);
    return recordProviderFailure({ provider: "TEST", providerPaymentId: p.provider_payment_id, orderId });
  }
  const [defaultTheme] = await admin`select id from themes where key = 'minimal'`;

  console.log("\n--- 1. Scanning an unused card creates nothing ---");
  {
    const c = await card();
    const res = await resolveQrState(c.token);
    const expired = await ds.expireDraftIfAbandoned(c.qrId, "scan");
    const greetings = await admin`select 1 from greetings where qr_code_id = ${c.qrId}`;
    check("1a. Resolves as available", res.kind === "available");
    check("1b. The scan-time expiry check on an unused card does nothing", expired === false && (await expireOutcome(c.qrId)) === "NOT_FOUND");
    check("1c. No greeting row, card still AVAILABLE", greetings.length === 0 && (await qrRow(c.qrId)).status === "AVAILABLE");
  }

  console.log("\n--- 2. Starting creates the DRAFT and its session clock ---");
  const d2 = await draft();
  {
    const g = await gRow(d2.greetingId);
    check("2a. Card and greeting DRAFT, token hash stored", (await qrRow(d2.qrId)).status === "DRAFT" && g.status === "DRAFT" && g.edit_token_hash === hashEditToken(d2.editToken));
    check("2b. draft_started_at and draft_activity_at set", !!g.draft_started_at && !!g.draft_activity_at);
  }

  console.log("\n--- 3. Expiry after the idle timeout ---");
  {
    const d = await draft();
    const before = await qrRow(d.qrId);
    await content.setGreetingSchedule(d.greetingId, d.editToken, { date: "2027-06-01", time: "12:00", timeZone: "Asia/Tbilisi" });
    const photoKey = `partners/${partnerId}/greetings/${d.greetingId}/${crypto.randomUUID()}.jpg`;
    await admin`insert into greeting_content (greeting_id, type, slot, storage_key, mime_type, size_bytes, status) values (${d.greetingId}, 'photo', 0, ${photoKey}, 'image/jpeg', 1000, 'READY')`;
    await age(d.greetingId, 240);
    check("3a. 4 minutes idle: not expired (ACTIVE_RECENTLY)", (await expireOutcome(d.qrId)) === "ACTIVE_RECENTLY" && (await qrRow(d.qrId)).status === "DRAFT");
    await age(d.greetingId, 301);
    const expired = await ds.expireDraftIfAbandoned(d.qrId, "scan");
    const after = await qrRow(d.qrId);
    const g = await gRow(d.greetingId);
    check("3b. 5 minutes idle: expired, card AVAILABLE", expired && after.status === "AVAILABLE");
    check("3c. Same token, partner, batch, channel and distribution", after.public_token === before.public_token && after.partner_id === before.partner_id && after.batch_id === before.batch_id && after.channel === "PHYSICAL_PARTNER" && after.distribution_status === "DISTRIBUTED");
    check("3d. Content erased, token hash and schedule cleared, greeting still DRAFT", (await contentCount(d.greetingId)) === 0 && g.edit_token_hash === null && g.unlock_at === null && g.status === "DRAFT");
    const [audit] = await admin`select actor_type, metadata from audit_logs where target_id = ${d.qrId} and action = 'QR_DRAFT_EXPIRED'`;
    const meta = (audit?.metadata ?? {}) as { trigger?: string; removedContent?: number; queuedMedia?: number; timeoutSeconds?: number };
    check("3e. Audited as SYSTEM with trigger, counts and timeout", audit?.actor_type === "SYSTEM" && meta.trigger === "scan" && meta.removedContent === 2 && meta.queuedMedia === 1 && meta.timeoutSeconds === 300, JSON.stringify(audit));
    const queued = await admin`select storage_key from draft_media_cleanup where greeting_id = ${d.greetingId}`;
    check("3f. The photo's exact key is queued for deletion", queued.length === 1 && queued[0]!.storage_key === photoKey);
    check("3g. The old link now opens the fresh start", (await resolveQrState(d.token)).kind === "available");
  }

  console.log("\n--- 4. Meaningful edits refresh the clock; passive reads do not ---");
  {
    const d = await draft();
    const edits: [string, () => Promise<unknown>][] = [
      ["typing (message autosave)", () => content.updateGreetingMessage(d.greetingId, d.editToken, "Edited message")],
      ["theme", () => content.updateGreetingTheme(d.greetingId, d.editToken, "minimal")],
      ["design (Create Your Own)", () => content.setGreetingDesign(d.greetingId, d.editToken, DEFAULT_DESIGN)],
      ["preview", () => content.markPreviewViewed(d.greetingId, d.editToken)],
      ["music", () => content.setGreetingMusic(d.greetingId, d.editToken, "https://www.youtube.com/watch?v=dQw4w9WgXcQ")],
      ["schedule", () => content.setGreetingSchedule(d.greetingId, d.editToken, null)],
      ["media upload request", () => content.requestMediaUpload(d.greetingId, d.editToken, { type: "photo", slot: 1, mimeType: "image/jpeg", sizeBytes: 2048 })],
      ["activity ping (taps, scrolling the preview)", () => ds.checkDraftSession(d.greetingId, d.editToken, { touch: true })],
    ];
    for (const [name, run] of edits) {
      await age(d.greetingId, 240);
      const r = await attempt(run);
      const s = await activityAgeSeconds(d.greetingId);
      check(`4. ${name} refreshes the timeout`, r.ok && s < 5, r.ok ? `activity ${s.toFixed(1)} s ago` : errText(r));
    }
    const reads: [string, () => Promise<unknown>][] = [
      ["loading the editor (page load / refresh)", () => content.loadDraftForEdit(d.greetingId, d.editToken)],
      ["re-signing the voice URL", () => content.signDraftVoiceUrl(d.greetingId, d.editToken)],
      ["an access check", () => verifyGreetingEditAccess(d.greetingId, d.editToken)],
      ["a state re-fetch (polling)", () => content.loadDraftForEdit(d.greetingId, d.editToken)],
    ];
    for (const [name, run] of reads) {
      await age(d.greetingId, 240);
      const r = await attempt(run);
      const s = await activityAgeSeconds(d.greetingId);
      check(`4. ${name} does NOT extend the timeout`, r.ok && s >= 239, r.ok ? `activity ${s.toFixed(1)} s ago` : errText(r));
    }
    // A tab left open that polls for 6 minutes still expires (a separate draft:
    // the upload requested above legitimately protects this one for 15 minutes).
    const p = await draft();
    await age(p.greetingId, 200);
    for (let i = 0; i < 3; i++) await content.loadDraftForEdit(p.greetingId, p.editToken);
    await age(p.greetingId, 330);
    const r = await attempt(() => content.loadDraftForEdit(p.greetingId, p.editToken));
    check("4z. Polling a background tab does not keep the draft: the next poll after the timeout is refused", !r.ok && r.error instanceof ds.DraftExpiredError, errText(r));
  }

  console.log("\n--- 5. Server-side enforcement without any sweep ---");
  {
    const d = await draft();
    await age(d.greetingId, 400);
    const r = await attempt(() => content.updateGreetingMessage(d.greetingId, d.editToken, "Too late"));
    check("5a. An edit after the timeout is refused with DraftExpiredError (an InvalidEditTokenError)", !r.ok && r.error instanceof ds.DraftExpiredError && r.error instanceof InvalidEditTokenError, errText(r));
    check("5b. …the draft was expired by that request, nothing written", (await qrRow(d.qrId)).status === "AVAILABLE" && (await contentCount(d.greetingId)) === 0);
    const again = await attempt(() => ds.checkDraftSession(d.greetingId, d.editToken, { touch: true }));
    check("5c. The activity ping of the expired session is refused (token no longer valid)", !again.ok && again.error instanceof InvalidEditTokenError);
  }

  console.log("\n--- 6/7. The next customer starts clean; the previous one is locked out ---");
  {
    const a = await draft("Customer A private message");
    await content.setGreetingSchedule(a.greetingId, a.editToken, { date: "2027-06-01", time: "12:00", timeZone: "Asia/Tbilisi" });
    await content.updateGreetingTheme(a.greetingId, a.editToken, "romantic").catch(() => content.updateGreetingTheme(a.greetingId, a.editToken, "minimal"));
    await age(a.greetingId, 400);
    const b = await startGreeting(a.token); // B scans the same card and taps Start
    const g = await gRow(b.greetingId);
    check("6a. The card's start succeeds for the next customer (lazy expiry inside startGreeting)", b.greetingId === a.greetingId && (await qrRow(a.qrId)).status === "DRAFT");
    const loaded = await content.loadDraftForEdit(b.greetingId, b.editToken);
    check("6b. Completely clean: no content, default theme, no schedule", loaded.content.length === 0 && g.theme_id === defaultTheme!.id && g.unlock_at === null);
    check("6c. A fresh session: new token hash, new start time", g.edit_token_hash === hashEditToken(b.editToken) && g.edit_token_hash !== hashEditToken(a.editToken));
    await content.updateGreetingMessage(b.greetingId, b.editToken, "Customer B private message");

    const readA = await attempt(() => content.loadDraftForEdit(a.greetingId, a.editToken));
    check("7a. Customer A's old token cannot read B's draft", !readA.ok && readA.error instanceof InvalidEditTokenError);
    const pingA = await attempt(() => ds.checkDraftSession(a.greetingId, a.editToken, { touch: true }));
    check("7a2. A's activity ping after someone else expired the draft says StaleDraftSessionError (the client shows 'expired')", !pingA.ok && pingA.error instanceof ds.StaleDraftSessionError, errText(pingA));
    const writeA = await attempt(() => content.updateGreetingMessage(a.greetingId, a.editToken, "A overwrites"));
    check("7b. …nor write to it", !writeA.ok && writeA.error instanceof InvalidEditTokenError);
    const checkoutA = await attempt(() => getOrCreateCheckoutOrder(a.greetingId, a.editToken));
    check("7c. …nor open a checkout on it", !checkoutA.ok);
    const stranger = await attempt(() => content.loadDraftForEdit(b.greetingId, "not-the-token-" + crypto.randomUUID()));
    check("7d. Another device without the token cannot read it", !stranger.ok && stranger.error instanceof InvalidEditTokenError);
    const res = await resolveQrState(a.token);
    check("7e. A third device scanning the card sees a draft in progress, not its content", res.kind === "draft" && !("message" in res));
    const [text] = await admin`select text_value from greeting_content where greeting_id = ${b.greetingId} and type = 'text'`;
    check("7f. B's message intact", text?.text_value === "Customer B private message");
  }

  console.log("\n--- 8. Database backstop: a stale edit session cannot write ---");
  {
    const a = await draft();
    const staleHash = hashEditToken(a.editToken);
    await age(a.greetingId, 400);
    const b = await startGreeting(a.token);
    const freshHash = hashEditToken(b.editToken);
    const ctx = (hash?: string) => ({ "app.editable_greeting_id": b.greetingId, ...(hash ? { "app.edit_session_hash": hash } : {}) });
    const ins = (sql: TransactionSql) => sql`insert into greeting_content (greeting_id, type, slot, text_value, status) values (${b.greetingId}, 'text', 0, 'stale write', 'READY')`;
    const noHash = await asRuntime(ctx(), ins);
    check("8a. Greeting-id context alone (pre-0038 capability) can no longer write content", !!noHash && /edit session is no longer valid/.test(noHash), noHash ?? "inserted");
    const stale = await asRuntime(ctx(staleHash), ins);
    check("8b. The previous customer's token hash cannot write content", !!stale && /edit session is no longer valid/.test(stale), stale ?? "inserted");
    const staleUpd = await asRuntime(ctx(staleHash), (sql) => sql`update greetings set unlock_at = now() + interval '1 day' where id = ${b.greetingId}`);
    check("8c. …nor update the greeting row", !!staleUpd && /edit session is no longer valid/.test(staleUpd), staleUpd ?? "updated");
    const staleOrder = await asRuntime(ctx(staleHash), (sql) =>
      sql`insert into orders (greeting_id, qr_code_id, partner_id, product_id, currency, gross_amount_minor, partner_commission_minor, platform_share_minor, status) values (${b.greetingId}, ${a.qrId}, ${partnerId}, ${product!.id}, 'GEL', 1000, 300, 700, 'PENDING_PAYMENT')`,
    );
    check("8d. …nor open an order", !!staleOrder && /edit session is no longer valid|row-level security/.test(staleOrder), staleOrder ?? "inserted");
    const fresh = await asRuntime(ctx(freshHash), ins);
    check("8e. The current session's hash still writes (the trigger is not over-broad)", fresh === null, fresh ?? "");
  }

  console.log("\n--- 9. Race: an edit and an expiry at the same moment ---");
  {
    let consistent = 0;
    let editWins = 0;
    let expiryWins = 0;
    for (let i = 0; i < 12; i++) {
      const d = await draft();
      await age(d.greetingId, 299 + (i % 3)); // right at the boundary
      const [edit, exp] = await Promise.all([
        attempt(() => content.updateGreetingMessage(d.greetingId, d.editToken, `race ${i}`)),
        attempt(() => ds.expireDraftIfAbandoned(d.qrId, "scan")),
      ]);
      const q = await qrRow(d.qrId);
      const g = await gRow(d.greetingId);
      const n = await contentCount(d.greetingId);
      const ok =
        (q.status === "DRAFT" && g.edit_token_hash !== null && edit.ok && n === 1) ||
        (q.status === "AVAILABLE" && g.edit_token_hash === null && n === 0 && !edit.ok);
      if (ok) consistent++;
      if (q.status === "DRAFT") editWins++;
      else expiryWins++;
      void exp;
    }
    check("9a. 12 boundary races: every outcome is whole (edit kept + draft alive, or draft gone + edit refused)", consistent === 12, `${consistent}/12`);
    console.log(`        (edit won ${editWins}, expiry won ${expiryWins})`);
  }

  console.log("\n--- 10. Concurrent expiries and concurrent starts ---");
  {
    const d = await draft();
    await age(d.greetingId, 400);
    const outcomes = await Promise.all(Array.from({ length: 6 }, () => admin`select app_expire_abandoned_draft(${d.qrId}::uuid, 300, 900, 1800, 'verify') as o`.then((r) => r[0]!.o as string)));
    const audits = await admin`select 1 from audit_logs where target_id = ${d.qrId} and action = 'QR_DRAFT_EXPIRED'`;
    check("10a. Six expiries at once: exactly one EXPIRED, one audit row", outcomes.filter((o) => o === "EXPIRED").length === 1 && audits.length === 1, outcomes.join(","));

    const e = await draft();
    await age(e.greetingId, 400);
    const starts = await Promise.all([attempt(() => startGreeting(e.token)), attempt(() => startGreeting(e.token)), attempt(() => startGreeting(e.token))]);
    const winners = starts.filter((s) => s.ok);
    check("10b. Three customers start the expired card at once: exactly one wins", winners.length === 1 && starts.filter((s) => !s.ok && s.error instanceof StartGreetingError).length === 2);
    const g = await gRow(e.greetingId);
    check("10c. The winner's token is the card's token", winners[0]?.ok === true && g.edit_token_hash === hashEditToken((winners[0] as { value: { editToken: string } }).value.editToken));

    const f = await draft();
    await age(f.greetingId, 400);
    const [sweep, lazy] = await Promise.all([attempt(() => ds.sweepAbandonedDrafts(500)), attempt(() => ds.expireDraftIfAbandoned(f.qrId, "scan"))]);
    const audits2 = await admin`select 1 from audit_logs where target_id = ${f.qrId} and action = 'QR_DRAFT_EXPIRED'`;
    check("10d. A sweep and a scan at once: expired once, no error", sweep.ok && lazy.ok && audits2.length === 1 && (await qrRow(f.qrId)).status === "AVAILABLE", `${errText(sweep)} / ${errText(lazy)}`);
  }

  console.log("\n--- 11. Uploads in progress ---");
  {
    const d = await draft();
    const up = await content.requestMediaUpload(d.greetingId, d.editToken, { type: "video", slot: 0, mimeType: "video/mp4", sizeBytes: 40 * 1024 * 1024 });
    // Everything idle for 6 minutes, the upload itself started 2 minutes ago (slow phone).
    await age(d.greetingId, 360);
    await admin`update greeting_content set created_at = now() - interval '2 minutes' where id = ${up.contentId}`;
    check("11a. An upload started within the grace protects the draft", (await expireOutcome(d.qrId)) === "UPLOAD_IN_PROGRESS" && (await qrRow(d.qrId)).status === "DRAFT");
    await admin`update greeting_content set created_at = now() - interval '16 minutes' where id = ${up.contentId}`;
    check("11b. An upload abandoned beyond the grace does not", (await expireOutcome(d.qrId)) === "EXPIRED");
    const fin = await attempt(() => content.finalizeMediaUpload(d.greetingId, d.editToken, up.contentId));
    check("11c. Finalizing that upload after the expiry is refused", !fin.ok && fin.error instanceof InvalidEditTokenError, errText(fin));
    const [queued] = await admin`select storage_key from draft_media_cleanup where greeting_id = ${d.greetingId}`;
    check("11d. Its storage key is queued (a late upload's object gets deleted)", queued?.storage_key === up.storageKey);
  }

  console.log("\n--- 12. Pending payment protects the draft; the delayed success activates it ---");
  {
    const d = await draft();
    const { summary } = await getOrCreateCheckoutOrder(d.greetingId, d.editToken);
    await age(d.greetingId, 3600);
    await ageOrders(d.qrId, 3600);
    check("12a. One hour idle with a PENDING_PAYMENT order: PAYMENT_OPEN, card stays DRAFT", (await expireOutcome(d.qrId)) === "PAYMENT_OPEN" && (await qrRow(d.qrId)).status === "DRAFT");
    const sweep = await ds.sweepAbandonedDrafts(500);
    check("12b. The sweep reports it as protected, not expired", (await qrRow(d.qrId)).status === "DRAFT" && (sweep.protected.PAYMENT_OPEN ?? 0) >= 1);
    const settled = await succeed(summary.orderId);
    const g = await gRow(d.greetingId);
    check("12c. The delayed bank callback activates the greeting normally", settled.status === "PAID" && g.status === "ACTIVE" && (await qrRow(d.qrId)).status === "ACTIVE");
    check("12d. A paid card is never expired afterwards", (await expireOutcome(d.qrId)) === "NOT_DRAFT");
  }

  console.log("\n--- 13. A failed payment keeps the draft for the payment grace ---");
  {
    const d = await draft();
    const { summary } = await getOrCreateCheckoutOrder(d.greetingId, d.editToken);
    const failedRes = await fail(summary.orderId);
    check("13a. The bank reports the payment failed → order FAILED", failedRes.orderStatus === "FAILED");
    await age(d.greetingId, 600);
    await ageOrders(d.qrId, 600);
    const o13b = await expireOutcome(d.qrId);
    check("13b. 10 minutes after the attempt: still protected (buyer may retry)", o13b === "PAYMENT_OPEN", o13b);
    await age(d.greetingId, 2000);
    await ageOrders(d.qrId, 2000);
    const o13c = await expireOutcome(d.qrId);
    check("13c. After the 30-minute payment grace: expired", o13c === "EXPIRED", o13c);
    const [o] = await admin`select status from orders where id = ${summary.orderId}`;
    check("13d. The FAILED order is kept as history", o?.status === "FAILED");
  }

  console.log("\n--- 14. A delayed callback for the previous customer's order ---");
  {
    const a = await draft("A message");
    const { summary: aOrder } = await getOrCreateCheckoutOrder(a.greetingId, a.editToken);
    const aPay = await payPending(aOrder.orderId);
    // The bank said FAILED (session expired)...
    await fail(aOrder.orderId);
    await age(a.greetingId, 2000);
    await ageOrders(a.qrId, 2000);
    check("14a. A's failed draft expires after the grace", (await expireOutcome(a.qrId)) === "EXPIRED");
    const b = await startGreeting(a.token);
    await content.updateGreetingMessage(b.greetingId, b.editToken, "B message");
    // ...and then, much later, a SUCCESS callback for A's order arrives.
    await admin`update payments set status = 'PENDING' where provider_payment_id = ${aPay.provider_payment_id}`; // the bank changed its mind (late capture)
    const late = await attempt(async () =>
      settleConfirmedPayment(await confirmPaymentSuccess({ provider: "TEST", providerPaymentId: aPay.provider_payment_id, orderId: aOrder.orderId, amountMinor: aPay.amount_minor, currency: aPay.currency })),
    );
    const [ao] = await admin`select status from orders where id = ${aOrder.orderId}`;
    const g = await gRow(b.greetingId);
    check("14b. The late success is routed to a refund, never PAID", late.ok && ao?.status !== "PAID" && ["REFUND_REQUIRED", "REFUNDED"].includes(ao?.status as string), `${errText(late)} order=${ao?.status}`);
    check("14c. B's draft is not activated or touched", g.status === "DRAFT" && (await qrRow(a.qrId)).status === "DRAFT" && g.edit_token_hash === hashEditToken(b.editToken));
    const [text] = await admin`select text_value from greeting_content where greeting_id = ${b.greetingId} and type = 'text'`;
    check("14d. B's content intact", text?.text_value === "B message");
    await age(b.greetingId, 400);
    check("14e. The earlier session's refund does not lock B's abandoned draft", (await expireOutcome(a.qrId)) === "EXPIRED");
    const c = await startGreeting(a.token);
    await content.updateGreetingMessage(c.greetingId, c.editToken, "C message");
    const { summary: cOrder } = await getOrCreateCheckoutOrder(c.greetingId, c.editToken);
    const cPaid = await succeed(cOrder.orderId);
    check("14f. The next customer can still buy the card", cPaid.status === "PAID" && (await gRow(c.greetingId)).status === "ACTIVE");
  }

  console.log("\n--- 15. Never reset: active, blocked, refunded, anomalies, suspended partner ---");
  {
    const d = await draft();
    const { summary } = await getOrCreateCheckoutOrder(d.greetingId, d.editToken);
    await succeed(summary.orderId);
    await admin`update greetings set updated_at = now() - interval '2 days' where id = ${d.greetingId}`;
    check("15a. ACTIVE (paid) greeting: NOT_DRAFT", (await expireOutcome(d.qrId)) === "NOT_DRAFT" && (await qrRow(d.qrId)).status === "ACTIVE");
    await admin`update orders set status = 'REFUNDED' where id = ${summary.orderId}`;
    check("15b. Refunded (suspended access) greeting: NOT_DRAFT, content kept", (await expireOutcome(d.qrId)) === "NOT_DRAFT" && (await contentCount(d.greetingId)) > 0);

    const blk = await draft();
    await age(blk.greetingId, 4000);
    await admin`update qr_codes set status = 'BLOCKED' where id = ${blk.qrId}`;
    check("15c. BLOCKED card: NOT_DRAFT, content kept", (await expireOutcome(blk.qrId)) === "NOT_DRAFT" && (await contentCount(blk.greetingId)) > 0);

    const anomaly = await draft();
    const { summary: s2 } = await getOrCreateCheckoutOrder(anomaly.greetingId, anomaly.editToken);
    await admin`update orders set status = 'PAID', paid_at = now() where id = ${s2.orderId}`; // paid, activation failed
    await age(anomaly.greetingId, 4000);
    await ageOrders(anomaly.qrId, 4000);
    const o15d = await expireOutcome(anomaly.qrId);
    check("15d. PAID order on a still-DRAFT card (activation failed): ORDER_BLOCKS", o15d === "ORDER_BLOCKS" && (await qrRow(anomaly.qrId)).status === "DRAFT", o15d);

    const p2 = crypto.randomUUID();
    const b2 = crypto.randomUUID();
    await admin`insert into partners (id, slug, name, commission_rate_bps, status) values (${p2}, ${"sus-" + p2.slice(0, 8)}, 'Suspended', 3000, 'ACTIVE')`;
    await admin`insert into qr_batches (id, partner_id, label, quantity) values (${b2}, ${p2}, 'sus', 5)`;
    const sc = await card(p2, b2);
    const sg = await startGreeting(sc.token);
    await admin`update partners set status = 'SUSPENDED' where id = ${p2}`;
    await age(sg.greetingId, 4000);
    check("15e. Suspended partner's draft: left for an admin (PARTNER_INACTIVE)", (await expireOutcome(sc.qrId)) === "PARTNER_INACTIVE");
  }

  console.log("\n--- 16. Online digital gifts are never expired ---");
  {
    let [house] = await admin`select id from partners where is_direct_online`;
    if (!house) {
      [house] = await admin`insert into partners (slug, name, commission_rate_bps, status, is_direct_online) values (${"online-" + crypto.randomUUID().slice(0, 8)}, 'QR STARR Online', 0, 'ACTIVE', true) returning id`;
    }
    const token = generatePublicToken();
    const [{ id: qrId }] = (await admin`select app_create_direct_online_qr(${token}) as id`) as unknown as [{ id: string }];
    const g = await startGreeting(token);
    await content.updateGreetingMessage(g.greetingId, g.editToken, "online gift");
    await age(g.greetingId, 86_400);
    check("16a. DIRECT_ONLINE draft idle for a day: NOT_PHYSICAL", (await expireOutcome(qrId)) === "NOT_PHYSICAL");
    await ds.sweepAbandonedDrafts(500);
    const r = await attempt(() => content.updateGreetingMessage(g.greetingId, g.editToken, "still mine"));
    check("16b. The sweep leaves it alone and its sender can still edit", r.ok && (await qrRow(qrId)).status === "DRAFT", errText(r));
  }

  console.log("\n--- 17. Dashboard counts follow at once ---");
  {
    const p3 = crypto.randomUUID();
    const b3 = crypto.randomUUID();
    await admin`insert into partners (id, slug, name, commission_rate_bps, status) values (${p3}, ${"dash-" + p3.slice(0, 8)}, 'Dash', 3000, 'ACTIVE')`;
    await admin`insert into qr_batches (id, partner_id, label, quantity) values (${b3}, ${p3}, 'dash', 10)`;
    const ids: { qrId: string; greetingId: string }[] = [];
    for (let i = 0; i < 4; i++) {
      const c = await card(p3, b3);
      const g = await startGreeting(c.token);
      ids.push({ qrId: c.qrId, greetingId: g.greetingId });
    }
    await card(p3, b3);
    for (const x of ids.slice(0, 3)) await age(x.greetingId, 400);
    const before = await withAdminContext(adminUserId, (tx) => getPartnerInventorySummary(tx, p3));
    await ds.sweepAbandonedDraftsQuietly();
    const after = await withAdminContext(adminUserId, (tx) => getPartnerInventorySummary(tx, p3));
    check("17a. Before: 4 drafts, 1 available", before.draft === 4 && before.available === 1, JSON.stringify(before));
    check("17b. After the dashboard's sweep: 1 draft, 4 available, issued unchanged", after.draft === 1 && after.available === 4 && after.issued === before.issued && after.distributed === before.distributed, JSON.stringify(after));
  }

  console.log("\n--- 18. Media cleanup ---");
  {
    await admin`update draft_media_cleanup set done_at = now(), outcome = 'TEST_RESET' where done_at is null`;
    const d = await draft();
    const own1 = `partners/${partnerId}/greetings/${d.greetingId}/${crypto.randomUUID()}.jpg`;
    const own2 = `partners/${partnerId}/greetings/${d.greetingId}/${crypto.randomUUID()}.m4a`;
    const shared = `themes/shared/${crypto.randomUUID()}.png`;
    const otherGreeting = `partners/${partnerId}/greetings/${crypto.randomUUID()}/${crypto.randomUUID()}.jpg`;
    for (const [k, slot] of [[own1, 0], [shared, 1], [otherGreeting, 2]] as const) {
      await admin`insert into greeting_content (greeting_id, type, slot, storage_key, mime_type, size_bytes, status) values (${d.greetingId}, 'photo', ${slot}, ${k}, 'image/jpeg', 10, 'READY')`;
    }
    await admin`insert into greeting_content (greeting_id, type, slot, storage_key, mime_type, size_bytes, status) values (${d.greetingId}, 'audio', 0, ${own2}, 'audio/mp4', 10, 'READY')`;
    await age(d.greetingId, 400);
    await expireOutcome(d.qrId);
    const queued = (await admin`select storage_key from draft_media_cleanup where greeting_id = ${d.greetingId}`).map((r) => r.storage_key as string).sort();
    check("18a. Only this greeting's own keys are queued (shared / foreign paths never)", JSON.stringify(queued) === JSON.stringify([own1, own2].sort()), JSON.stringify(queued));

    // A key that is referenced again (e.g. by paid content) is never deleted.
    const other = await draft();
    await admin`insert into greeting_content (greeting_id, type, slot, storage_key, mime_type, size_bytes, status) values (${other.greetingId}, 'photo', 0, ${own2}, 'image/jpeg', 10, 'READY')`;

    const removed: string[] = [];
    const first = await ds.processDraftMediaCleanup(50, async (k) => void removed.push(k));
    check("18b. First pass deletes exactly the unreferenced own key", JSON.stringify(removed) === JSON.stringify([own1]) && first.deleted === 1, JSON.stringify(removed));
    const rows = await admin`select storage_key, passes_done, done_at, outcome, next_attempt_at > now() + interval '1 hour' as later from draft_media_cleanup where greeting_id = ${d.greetingId} order by storage_key`;
    const r1 = rows.find((r) => r.storage_key === own1);
    const r2 = rows.find((r) => r.storage_key === own2);
    check("18c. …and schedules a second pass after signed upload URLs lapse", r1?.passes_done === 1 && r1.done_at === null && r1.later === true);
    check("18d. The referenced key is closed as REFERENCED, never handed out", r2?.outcome === "REFERENCED" && !removed.includes(own2));

    await admin`update draft_media_cleanup set next_attempt_at = now() - interval '1 second' where storage_key = ${own1}`;
    const failing = await ds.processDraftMediaCleanup(50, async () => {
      throw new Error("storage down");
    });
    const [rf] = await admin`select passes_done, last_error, done_at, next_attempt_at > now() as later from draft_media_cleanup where storage_key = ${own1}`;
    check("18e. A storage failure is retried later, not lost", failing.failed === 1 && rf?.passes_done === 1 && rf.done_at === null && rf.later === true && /storage down/.test(rf.last_error as string));
    await admin`update draft_media_cleanup set next_attempt_at = now() - interval '1 second' where storage_key = ${own1}`;
    await ds.processDraftMediaCleanup(50, async (k) => void removed.push(k));
    const [done] = await admin`select passes_done, outcome, done_at from draft_media_cleanup where storage_key = ${own1}`;
    check("18f. Second pass completes it (DELETED)", done?.passes_done === 2 && done.outcome === "DELETED" && done.done_at !== null);
    const real = await attempt(() => ds.processDraftMediaCleanup(5));
    check("18g. The real Storage remover runs against the local stack without error (nothing due)", real.ok, errText(real));
  }

  console.log("\n--- 19. Scheduled endpoint, kill switch, clamps ---");
  {
    const bad = await cronRoute.GET(new Request("http://x/api/cron/draft-expiry", { headers: { authorization: "Bearer wrong" } }));
    check("19a. Wrong secret → 401", bad.status === 401);
    const d = await draft();
    await age(d.greetingId, 400);
    const ok = await cronRoute.GET(new Request("http://x/api/cron/draft-expiry", { headers: { authorization: `Bearer ${CRON_SECRET}` } }));
    const body = (await ok.json()) as { expired?: number };
    check("19b. Right secret → 200 with counts; the idle draft is expired", ok.status === 200 && (body.expired ?? 0) >= 1 && (await qrRow(d.qrId)).status === "AVAILABLE", JSON.stringify(body));

    const k = await draft();
    await age(k.greetingId, 400);
    (env as { PHYSICAL_DRAFT_EXPIRY_ENABLED: string }).PHYSICAL_DRAFT_EXPIRY_ENABLED = "0";
    const off = await ds.expireDraftIfAbandoned(k.qrId, "scan");
    const edit = await attempt(() => content.updateGreetingMessage(k.greetingId, k.editToken, "kill switch"));
    (env as { PHYSICAL_DRAFT_EXPIRY_ENABLED: string }).PHYSICAL_DRAFT_EXPIRY_ENABLED = "1";
    check("19c. PHYSICAL_DRAFT_EXPIRY_ENABLED=0: nothing expires, edits continue", off === false && edit.ok && (await qrRow(k.qrId)).status === "DRAFT", errText(edit));

    const c = await draft();
    await age(c.greetingId, 30);
    const [clamped] = await admin`select app_expire_abandoned_draft(${c.qrId}::uuid, 1, 1, 1, 'verify') as o`;
    check("19d. The database clamps a 1-second timeout to 60 s (a 30 s old draft survives)", clamped?.o === "ACTIVE_RECENTLY");
    const visible = await runtime`select count(*)::int as n from draft_media_cleanup`.then((r) => Number(r[0]!.n)).catch(() => 0);
    const total = Number((await admin`select count(*)::int as n from draft_media_cleanup`)[0]!.n);
    const write = await asRuntime({}, (sql) => sql`update draft_media_cleanup set done_at = now()`.then((r) => { if (r.count > 0) throw new Error("updated"); }));
    check("19e. The cleanup queue is invisible to the app role outside its functions (RLS, no policies)", total > 0 && visible === 0 && write === null, `visible=${visible} total=${total} ${write ?? ""}`);
  }

  console.log("\n--- 20. The admin release (FA-01) still works alongside ---");
  {
    const { releaseAbandonedDraft } = require("../src/lib/greetings/release") as typeof import("../src/lib/greetings/release");
    const d = await draft();
    await admin`update greetings set updated_at = now() - interval '30 hours', draft_activity_at = now() - interval '30 hours' where id = ${d.greetingId}`;
    await admin`update greeting_content set updated_at = now() - interval '30 hours' where greeting_id = ${d.greetingId}`;
    const r = await attempt(() => withAdminContext(adminUserId, (tx) => releaseAbandonedDraft(tx, adminUserId, d.qrId, "verify-draft-expiry admin release")));
    check("20a. Admin release succeeds and the card is AVAILABLE", r.ok && (await qrRow(d.qrId)).status === "AVAILABLE", errText(r));
    const n = await startGreeting(d.token);
    check("20b. The next sender re-claims it cleanly", (await contentCount(n.greetingId)) === 0 && (await gRow(n.greetingId)).unlock_at === null);
  }

  // Checkout acceptance under the guard (consent row) still works for the current session.
  {
    const d = await draft();
    await getOrCreateCheckoutOrder(d.greetingId, d.editToken);
    const r = await attempt(() => acceptCheckoutTerms(d.greetingId, d.editToken, "ka", ALL_CHECKOUT_CONSENTS));
    check("21. Accepting checkout terms (consent insert) still works under the guard", r.ok, errText(r));
    // verify:legal-versions compares the newest consent in the database with its own render; keep ours out of its way.
    await admin`update checkout_consents set accepted_at = accepted_at - interval '30 days' where greeting_id = ${d.greetingId}`;
  }

  console.log("\n--- 22. Checkout opened but Pay never pressed (real provider): expires, order canceled (2026-12-09 phone report) ---");
  {
    // A real provider's order exists from checkout ENTRY; the bank payment only after consent + Pay.
    const d = await draft("Opened checkout, closed Chrome");
    const { order } = await startCheckout({ greetingId: d.greetingId, editToken: d.editToken, productId: (await admin`select product_id from greetings where id = ${d.greetingId}`)[0]!.product_id, createAttempt: false });
    await age(d.greetingId, 120);
    const o22a = await expireOutcome(d.qrId);
    check("22a. Within the idle timeout the draft is kept", o22a === "ACTIVE_RECENTLY", o22a);
    await age(d.greetingId, 360);
    const o22b = await expireOutcome(d.qrId);
    check("22b. 6 minutes idle with an unpaid checkout order (no bank attempt): EXPIRED", o22b === "EXPIRED", o22b);
    const [o] = await admin`select status from orders where id = ${order.id}`;
    check("22c. The abandoned checkout order is CANCELED (never reused by the next customer)", o?.status === "CANCELED", o?.status as string);
    check("22d. Card AVAILABLE, content gone", (await qrRow(d.qrId)).status === "AVAILABLE" && (await contentCount(d.greetingId)) === 0);
    const [audit] = await admin`select metadata from audit_logs where action = 'QR_DRAFT_EXPIRED' and target_id = ${d.qrId} order by created_at desc limit 1`;
    check("22e. Audit records the closed order", (audit?.metadata as { closedOrders?: number })?.closedOrders === 1);
    const n = await startGreeting(d.token);
    await content.updateGreetingMessage(n.greetingId, n.editToken, "Next customer");
    const { summary } = await getOrCreateCheckoutOrder(n.greetingId, n.editToken);
    check("22f. The next customer gets a new order of their own", summary.orderId !== order.id);
    const paid = await succeed(summary.orderId);
    check("22g. …and can pay for the card", paid.status === "PAID" && (await gRow(n.greetingId)).status === "ACTIVE");

    // Pay pressed (consent recorded, bank call under way): protected for the payment grace.
    const e = await draft();
    const { order: eOrder } = await startCheckout({ greetingId: e.greetingId, editToken: e.editToken, productId: (await admin`select product_id from greetings where id = ${e.greetingId}`)[0]!.product_id, createAttempt: false });
    await admin`insert into checkout_consents (order_id, greeting_id, locale, consent_text_sha256, policies_effective_date, legal_version, terms_sha256, privacy_sha256, refunds_sha256, accepted_at)
      select ${eOrder.id}, ${e.greetingId}, locale, consent_text_sha256, policies_effective_date, legal_version, terms_sha256, privacy_sha256, refunds_sha256, now() - interval '10 minutes' from checkout_consents order by accepted_at limit 1`;
    await age(e.greetingId, 600);
    const o22h = await expireOutcome(e.qrId);
    check("22h. Pay pressed 10 min ago (consent, no attempt row yet): PAYMENT_OPEN", o22h === "PAYMENT_OPEN", o22h);
    await ageOrders(e.qrId, 2000);
    await age(e.greetingId, 2000);
    const o22i = await expireOutcome(e.qrId);
    check("22i. After the payment grace with no bank attempt: EXPIRED, order CANCELED", o22i === "EXPIRED" && (await admin`select status from orders where id = ${eOrder.id}`)[0]?.status === "CANCELED", o22i);

    // A bank attempt still PENDING keeps the draft however long it takes.
    const f = await draft();
    const { summary: fs } = await getOrCreateCheckoutOrder(f.greetingId, f.editToken); // TEST opens a PENDING attempt
    await age(f.greetingId, 86400);
    await ageOrders(f.qrId, 86400);
    check("22j. A PENDING bank attempt, a day old: PAYMENT_OPEN, order still open", (await expireOutcome(f.qrId)) === "PAYMENT_OPEN" && (await admin`select status from orders where id = ${fs.orderId}`)[0]?.status === "PENDING_PAYMENT");
  }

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
