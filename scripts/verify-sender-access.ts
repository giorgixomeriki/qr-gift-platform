import Module from "node:module";
import { existsSync, readFileSync } from "node:fs";

// Same server-only shim as the other verify-*.ts scripts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleInternals = Module as any;
const nodeModuleLoad = ModuleInternals._load;
ModuleInternals._load = function (request: string, ...rest: unknown[]) {
  if (request === "server-only") return {};
  return nodeModuleLoad.call(this, request, ...rest);
};

const postgres = require("postgres") as typeof import("postgres");
const { generateEditToken, hashEditToken } = require("../src/lib/security/edit-token") as typeof import("../src/lib/security/edit-token");
const { generatePublicToken } = require("../src/lib/security/public-token") as typeof import("../src/lib/security/public-token");
const { startCheckout, confirmPaymentSuccess, activatePaidOrder, refundPaidOrder } = require("../src/lib/payments/service") as typeof import("../src/lib/payments/service");
const Content = require("../src/lib/greetings/content") as typeof import("../src/lib/greetings/content");
const A = require("../src/lib/greetings/sender-access") as typeof import("../src/lib/greetings/sender-access");
const E = require("../src/lib/greetings/sender-email") as typeof import("../src/lib/greetings/sender-email");

/**
 * verify:sender-access — private sender links, the opened marker and the
 * optional email (migrations/0046), through the real functions as app_runtime:
 * who gets in, who doesn't, replacing and turning off, verification limits,
 * one notification per event, and no private content in any email.
 *
 * Needs a migrated, seeded LOCAL database, PAYMENTS_PROVIDER=TEST,
 * PARTNER_EMAIL_TRANSPORT=log with PARTNER_EMAIL_LOG_FILE, and
 * REACTIONS_ENABLED / SENDER_ACCESS_ENABLED / SENDER_EMAIL_ENABLED = 1.
 */
const migrationsUrl = process.env.MIGRATIONS_DATABASE_URL;
const runtimeUrl = process.env.DATABASE_URL;
const mailFile = process.env.PARTNER_EMAIL_LOG_FILE;
if (!migrationsUrl || !runtimeUrl) throw new Error("MIGRATIONS_DATABASE_URL and DATABASE_URL are required");
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(migrationsUrl)) throw new Error("Local database only");
if ((process.env.PAYMENTS_PROVIDER ?? "TEST") !== "TEST" || process.env.PARTNER_EMAIL_TRANSPORT !== "log" || !mailFile) throw new Error("Run with the TEST provider and the log email transport");
if (!E.senderEmailEnabled()) throw new Error("Set SENDER_ACCESS_ENABLED=1 and SENDER_EMAIL_ENABLED=1");
const admin = postgres(migrationsUrl, { max: 2 });
const app = postgres(runtimeUrl, { max: 4 });

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) passed++;
  else failed++;
  console.log(`  ${condition ? "PASS" : "FAIL"}  ${name}${condition || detail === undefined ? "" : ` — ${JSON.stringify(detail)}`}`);
}
async function refused(p: Promise<unknown>): Promise<boolean> {
  return p.then(
    () => false,
    (e) => /permission denied/.test(String(e?.message)),
  );
}
type Mail = { to: string; subject: string; text: string; html: string };
const mails = (): Mail[] => (existsSync(mailFile!) ? readFileSync(mailFile!, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as Mail) : []);

const MESSAGE = `secret message ${crypto.randomUUID()}`;
const REPLY = `secret reply ${crypto.randomUUID()}`;

async function main() {
  const [product] = await admin`select id from products where key = 'PREMIUM_GREETING' limit 1`;
  const [theme] = await admin`select id from themes where key = 'romantic' limit 1`;
  if (!product || !theme) throw new Error("Seed data missing — run npm run db:seed first");
  const partnerId = crypto.randomUUID();
  const batchId = crypto.randomUUID();
  const adminUserId = crypto.randomUUID();
  await admin`insert into partners (id, slug, name, commission_rate_bps) values (${partnerId}, ${`sender-${partnerId.slice(0, 8)}`}, 'Sender access verify', 3000)`;
  await admin`insert into qr_batches (id, partner_id, label, quantity) values (${batchId}, ${partnerId}, 'SENDER', 6)`;
  await admin`insert into admin_users (user_id) values (${adminUserId})`;

  async function greeting(opts: { activate: boolean; schedule?: { date: string; time: string } }) {
    const [qrId, id, publicToken, edit] = [crypto.randomUUID(), crypto.randomUUID(), generatePublicToken(), generateEditToken()];
    await admin`insert into qr_codes (id, public_token, batch_id, partner_id, status) values (${qrId}, ${publicToken}, ${batchId}, ${partnerId}, 'DRAFT')`;
    await admin`insert into greetings (id, qr_code_id, theme_id, product_id, status, edit_token_hash) values (${id}, ${qrId}, ${theme!.id}, ${product!.id}, 'DRAFT', ${hashEditToken(edit)})`;
    await Content.updateGreetingMessage(id, edit, MESSAGE);
    if (opts.schedule) await Content.setGreetingSchedule(id, edit, { ...opts.schedule, timeZone: "Asia/Tbilisi" });
    let orderId: string | null = null;
    if (opts.activate) {
      const { order } = await startCheckout({ greetingId: id, editToken: edit, productId: product!.id as string });
      await confirmPaymentSuccess({ provider: "TEST", providerPaymentId: `test_${order.grossAmountMinor}_${order.currency}_${crypto.randomUUID()}`, orderId: order.id, amountMinor: order.grossAmountMinor, currency: order.currency });
      await activatePaidOrder(order.id);
      orderId = order.id as string;
    }
    return { qrId, id, publicToken, edit: hashEditToken(edit), orderId };
  }
  type G = Awaited<ReturnType<typeof greeting>>;
  const newToken = () => {
    const token = A.generateSenderToken();
    return { token, hash: A.hashSenderToken(token) };
  };
  const create = async (g: G, edit: string | null, link: string | null, hash: string, replace = false) => (await app`select app_sender_link_create(${g.id}::uuid, ${edit}, ${link}, ${hash}, ${replace}) as r`)[0]!.r as string;
  const page = async (id: string, edit: string | null, link: string | null) => (await app`select * from app_sender_dashboard(${id}::uuid, ${edit}, ${link})`)[0];
  const resolve = async (hash: string) => (await app`select app_sender_resolve_link(${hash}) as id`)[0]!.id as string | null;
  const react = async (g: G, reaction: string, reply: string | null) => (await app`select app_set_greeting_reaction(${g.publicToken}, ${reaction}, ${reply}) as ok`)[0]!.ok as boolean;

  console.log("\n--- 1. Tokens and grants ---");
  const g = await greeting({ activate: true });
  const other = await greeting({ activate: true });
  const draft = await greeting({ activate: false });
  const L = newToken();
  check("256-bit url-safe token; link keeps it in the #fragment", A.isSenderTokenShape(L.token) && A.senderLinkUrl(L.token).endsWith(`/my-gift#${L.token}`));
  check("Sender-link hash ≠ edit-token hash of the same string", L.hash !== hashEditToken(L.token));
  for (const role of ["app_runtime", "anon", "authenticated", "service_role"]) {
    const [p] = await admin`select bool_or(has_table_privilege(${role}, t, 'select, insert, update, delete')) as any from unnest(array['greeting_sender_access', 'greeting_sender_tokens']) t`;
    check(`${role}: no privilege on either table`, p!.any === false);
  }
  check("app_runtime cannot read the tables directly", (await refused(app`select * from greeting_sender_access`)) && (await refused(app`select * from greeting_sender_tokens`)));
  const fns = await admin`select p.oid::regprocedure::text as f, has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') as open, has_function_privilege('app_runtime', p.oid, 'execute') as app
    from pg_proc p where p.proname like 'app_sender\\_%' or p.proname = 'app_mark_greeting_opened'`;
  check("11 functions: app_runtime only, never the API roles", fns.length === 11 && fns.every((f) => f.app && !f.open), fns);

  console.log("\n--- 2. Who may create a link ---");
  check("Nobody without proof", (await create(g, null, null, L.hash)) === "denied");
  check("Not with the public token as either proof", (await create(g, hashEditToken(g.publicToken), A.hashSenderToken(g.publicToken), L.hash)) === "denied");
  check("Not with another greeting's edit token", (await create(g, other.edit, null, L.hash)) === "denied");
  check("Not for an unpaid draft, even by its sender", (await create(draft, draft.edit, null, L.hash)) === "denied");
  const raced = await Promise.all([newToken(), newToken(), newToken()].map((t) => create(other, other.edit, null, t.hash)));
  check("Three tabs at once create exactly one link", raced.filter((r) => r === "created").length === 1 && raced.filter((r) => r === "exists").length === 2, raced);
  check("The original browser creates it (existing greetings too)", (await create(g, g.edit, null, L.hash)) === "created");
  const stored = JSON.stringify(await admin`select * from greeting_sender_tokens`);
  check("Only the hash is stored", stored.includes(L.hash) && !stored.includes(L.token));

  console.log("\n--- 3. Cross-device access and privacy ---");
  check("The link alone resolves to its greeting", (await resolve(L.hash)) === g.id);
  check("Another device (link only) gets the page, marked as such", (await page(g.id, null, L.hash))?.proof === "link");
  check("No page: no proof / wrong token / public token", !(await page(g.id, null, null)) && !(await page(g.id, null, newToken().hash)) && !(await page(g.id, hashEditToken(g.publicToken), A.hashSenderToken(g.publicToken))));
  check("A link opens only its own greeting", !(await page(other.id, null, L.hash)));
  check("A link's token is no edit token", !(await page(g.id, L.hash, null)));
  let p = await page(g.id, null, L.hash);
  check("Waiting state: not opened, no reaction", p?.opened_at === null && p.reaction === null && p.public_token === g.publicToken);
  check("Opened: recorded by the recipient link, first time only", (await app`select app_mark_greeting_opened(${g.publicToken}) as ok`)[0]!.ok === true && (await app`select app_mark_greeting_opened(${g.publicToken}) as ok`)[0]!.ok === false);
  check("Opened: unknown and unpaid links record nothing", (await app`select app_mark_greeting_opened('NOPE') as ok`)[0]!.ok === false && (await app`select app_mark_greeting_opened(${draft.publicToken}) as ok`)[0]!.ok === false);
  await react(g, "love", REPLY);
  p = await page(g.id, null, L.hash);
  check("The sender sees opening, reaction, reply and time", !!p?.opened_at && p.reaction === "love" && p.reply === REPLY && !!p.reacted_at);
  check("app_runtime still cannot read reactions directly", await refused(app`select * from greeting_reactions`));

  console.log("\n--- 4. Replace and turn off ---");
  const L2 = newToken();
  check("A stranger cannot replace or turn off", (await create(g, null, newToken().hash, L2.hash, true)) === "denied" && (await app`select app_sender_link_revoke(${g.id}::uuid, null, ${newToken().hash}) as ok`)[0]!.ok === false);
  check("The link's holder can replace it", (await create(g, null, L.hash, L2.hash, true)) === "created");
  check("The old link is dead everywhere at once", (await resolve(L.hash)) === null && !(await page(g.id, null, L.hash)) && (await create(g, null, L.hash, newToken().hash, true)) === "denied");
  check("The new one works", (await resolve(L2.hash)) === g.id);
  check("Turned off: the link is dead, the original browser is not", (await app`select app_sender_link_revoke(${g.id}::uuid, null, ${L2.hash}) as ok`)[0]!.ok === true && (await resolve(L2.hash)) === null && (await page(g.id, g.edit, null))?.link_revoked === true);
  check("Loading a page never quietly turns it back on", (await create(g, g.edit, null, newToken().hash)) === "revoked");
  const L3 = newToken();
  check("The sender can, on purpose", (await create(g, g.edit, null, L3.hash, true)) === "created" && (await resolve(L3.hash)) === g.id);

  console.log("\n--- 5. Email ---");
  const addr = `sender-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const start = async (x: G, link: string | null, email: string, code: string) => (await app`select app_sender_email_start(${x.id}::uuid, null, ${link}, ${email}, 'en', ${E.hashEmailCode(x.id, code)}, ${E.emailConsentSha256("en")}) as r`)[0]!.r as string;
  const verify = async (x: G, link: string | null, code: string) => (await app`select app_sender_email_verify(${x.id}::uuid, null, ${link}, ${E.hashEmailCode(x.id, code)}) as r`)[0]!.r as string;
  check("A stranger cannot add an address", (await start(g, null, addr, "111111")) === "denied");
  const before = mails().length;
  check("Pending address: shown as pending, not used", (await start(g, L3.hash, addr, "123456")) === "ok" && (await page(g.id, null, L3.hash))?.email === null);
  await E.notifySenderOfReaction(g.id);
  check("No notification to an unverified address", mails().length === before);
  for (let i = 0; i < 5; i++) await verify(g, L3.hash, "000000");
  check("Five wrong tries end the code, even for the right one", (await verify(g, L3.hash, "123456")) === "expired");
  await start(g, L3.hash, addr, "654321");
  check("The right code verifies and turns notifications on", (await verify(g, L3.hash, "654321")) === "ok" && (await page(g.id, null, L3.hash))?.notify_enabled === true);
  check("A code works once", (await verify(g, L3.hash, "654321")) === "expired");
  const [row] = await admin`select email_consent_at, email_consent_sha256, code_hash from greeting_sender_access where greeting_id = ${g.id}`;
  check("Consent time and wording recorded; code erased", !!row!.email_consent_at && row!.email_consent_sha256 === E.emailConsentSha256("en") && row!.code_hash === null);

  console.log("\n--- 6. Notifications ---");
  const n = await greeting({ activate: true });
  const N = newToken();
  await create(n, n.edit, null, N.hash);
  await start(n, N.hash, addr, "222222");
  await verify(n, N.hash, "222222");
  const from = mails().length;
  await E.notifySenderOfReaction(n.id);
  check("Nothing to say before a reaction", mails().length === from);
  await react(n, "happy", null);
  await Promise.all([E.notifySenderOfReaction(n.id), E.notifySenderOfReaction(n.id), E.notifySenderOfReaction(n.id)]);
  check("One email for the first reaction, however many saves race", mails().length === from + 1);
  await react(n, "heart", null);
  await E.notifySenderOfReaction(n.id);
  check("Changing the reaction sends nothing", mails().length === from + 1);
  await react(n, "heart", REPLY);
  await E.notifySenderOfReaction(n.id);
  await react(n, "heart", `${REPLY} again`);
  await E.notifySenderOfReaction(n.id);
  const sent = mails().slice(from);
  check("One email for the first reply, none for later edits", sent.length === 2 && sent.every((m) => m.to === addr));
  check("No greeting, reaction, reply or recipient link in any email", mails().every((m) => ![MESSAGE, REPLY, n.publicToken, g.publicToken, "heart", "/g/"].some((s) => (m.subject + m.text + m.html).includes(s))));
  const emailed = /\/my-gift#([A-Za-z0-9_-]{43})/.exec(sent[0]!.text)?.[1];
  check("The email's link opens the private page", !!emailed && (await resolve(A.hashSenderToken(emailed))) === n.id);
  const N2 = newToken();
  await create(n, n.edit, null, N2.hash, true);
  check("Replacing the link also ends the emailed ones", !!emailed && (await resolve(A.hashSenderToken(emailed))) === null);

  const q = await greeting({ activate: true });
  const Q = newToken();
  await create(q, q.edit, null, Q.hash);
  await start(q, Q.hash, addr, "333333");
  await verify(q, Q.hash, "333333");
  await react(q, "happy", null);
  const count = mails().length;
  process.env.SENDER_EMAIL_DAILY_LIMIT = "0";
  await E.notifySenderOfReaction(q.id);
  delete process.env.SENDER_EMAIL_DAILY_LIMIT;
  const [links] = await admin`select count(*)::int as n from greeting_sender_tokens where greeting_id = ${q.id}`;
  check("Daily budget used up: no email, and its link is withdrawn", mails().length === count && links!.n === 1);
  await app`select app_sender_email_set(${q.id}::uuid, null, ${Q.hash}, false, false)`;
  await E.notifySenderOfReaction(q.id);
  check("Turned off: no email", mails().length === count);
  await app`select app_sender_email_set(${q.id}::uuid, null, ${Q.hash}, false, true)`;
  const [gone] = await admin`select email, email_consent_at from greeting_sender_access where greeting_id = ${q.id}`;
  check("Removed: the address is erased", gone!.email === null && gone!.email_consent_at === null);
  await admin`update greeting_sender_access set codes_sent = 10 where greeting_id = ${q.id}`;
  check("At most 10 codes per greeting, ever", (await start(q, Q.hash, addr, "444444")) === "limit");

  console.log("\n--- 7. Scheduled and refunded ---");
  const soon = new Date(Date.now() + 3 * 86_400_000).toISOString();
  const s = await greeting({ activate: true, schedule: { date: soon.slice(0, 10), time: "12:00" } });
  const T = newToken();
  check("Scheduled: the sender gets a link and sees SCHEDULED", (await create(s, s.edit, null, T.hash)) === "created" && (await page(s.id, null, T.hash))?.state === "SCHEDULED");
  check("Scheduled: an early visit is not an opening", (await app`select app_mark_greeting_opened(${s.publicToken}) as ok`)[0]!.ok === false);
  await refundPaidOrder(adminUserId, n.orderId!);
  const r = await page(n.id, n.edit, null);
  check("Refunded: only the state — no reaction, reply, opening or recipient link", r?.state === "SUSPENDED" && r.reaction === null && r.reply === null && r.opened_at === null && r.public_token === null, r);
  check("Refunded: no new link, no new address", (await create(n, n.edit, null, newToken().hash, true)) === "denied" && (await start(n, N2.hash, addr, "555555")) === "denied");
  await admin`update greeting_sender_access set notified_reaction_at = null, notified_reply_at = null where greeting_id = ${n.id}`;
  const c2 = mails().length;
  await E.notifySenderOfReaction(n.id);
  check("Refunded: no notification", mails().length === c2);

  console.log(`\n${passed} passed, ${failed} failed`);
  await Promise.all([admin.end(), app.end()]);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
