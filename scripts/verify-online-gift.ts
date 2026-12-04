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
const { generatePublicToken } = require("../src/lib/security/public-token") as typeof import("../src/lib/security/public-token");
const { createOnlineGift } = require("../src/lib/online-gift/create") as typeof import("../src/lib/online-gift/create");
const { updateGreetingMessage } = require("../src/lib/greetings/content") as typeof import("../src/lib/greetings/content");
const { getOrCreateCheckoutOrder } = require("../src/lib/payments/checkout") as typeof import("../src/lib/payments/checkout");
const { confirmPaymentSuccess, settleConfirmedPayment } = require("../src/lib/payments/service") as typeof import("../src/lib/payments/service");
const { recordChargeback } = require("../src/lib/payments/refunds") as typeof import("../src/lib/payments/refunds");
const { resolveQrState } = require("../src/lib/qr/resolve-state") as typeof import("../src/lib/qr/resolve-state");
const { loadActiveGreetingForRecipient, isOriginalSender, RecipientAccessError } = require("../src/lib/greetings/recipient") as typeof import("../src/lib/greetings/recipient");
const { withAdminContext, withPublicContext } = require("../src/db/client") as typeof import("../src/db/client");
const { getPhysicalInventorySummary, listAssignablePartners } = require("../src/lib/qr/handovers") as typeof import("../src/lib/qr/handovers");
const { listPartners } = require("../src/lib/partners/service") as typeof import("../src/lib/partners/service");
const { getAdminMetrics } = require("../src/lib/dashboard/admin-metrics") as typeof import("../src/lib/dashboard/admin-metrics");
const { getChannelMetrics } = require("../src/lib/dashboard/channel-metrics") as typeof import("../src/lib/dashboard/channel-metrics");
const { generateQrSvg, generateQrPng, publicQrUrl } = require("../src/lib/qr/asset") as typeof import("../src/lib/qr/asset");
const { renderGiftCardPdf } = require("../src/lib/online-gift/card-pdf") as typeof import("../src/lib/online-gift/card-pdf");

/**
 * verify:online-gift — direct online digital gifts (migrations/0033).
 *
 *  A. The house row: one, ACTIVE, 0 % commission (CHECK), no logins, flag not settable at runtime.
 *  B. Minting: app_create_direct_online_qr + the normal start flow → DIRECT_ONLINE QR + DRAFT greeting.
 *  C. Channel integrity triggers (batch ↔ partner, code ↔ batch, immutable).
 *  D. Online QRs are never physical handovers.
 *  E. Payment state: unpaid is not public; only the verified confirmation activates;
 *     replay is idempotent; commission 0 in the ledger; Refund Model C suspends.
 *  F. Reporting separation: physical inventory / partner lists / admin card metrics
 *     unchanged by online gifts; the channel panel attributes them to DIRECT_ONLINE.
 *  G. Deliverables: QR SVG/PNG/PDF encode exactly the recipient URL.
 */

const migrationsUrl = process.env.MIGRATIONS_DATABASE_URL;
if (!migrationsUrl) throw new Error("MIGRATIONS_DATABASE_URL is required");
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
    const msg = `${(e as Error).message} ${((e as { cause?: Error }).cause?.message) ?? ""}`;
    return match ? match.test(msg) : true;
  }
}
const MESSAGE = `Online gift suite ${crypto.randomUUID()}`;

async function main() {
  const adminUserId = crypto.randomUUID();
  await admin`insert into admin_users (user_id) values (${adminUserId})`;
  const [house] = await admin`select id, status, commission_rate_bps, is_central_stock from partners where is_direct_online`;

  console.log("\n--- A. The house row ---");
  {
    const n = (await admin`select count(*)::int as n from partners where is_direct_online`)[0]!.n;
    check("A1. Exactly one direct-online partner, ACTIVE, 0 bps, not central stock", n === 1 && house?.status === "ACTIVE" && house.commission_rate_bps === 0 && house.is_central_stock === false);
    check("A2. CHECK refuses a commission on it (even as superuser)", await rejects(() => admin`update partners set commission_rate_bps = 100 where id = ${house!.id}`, /partners_direct_online_house/));
    check(
      "A3. app_runtime (as an admin) cannot clear the flag",
      await rejects(() => withAdminContext(adminUserId, (tx) => tx.execute(sql`update partners set is_direct_online = false where id = ${house!.id}`)), /only by a migration/),
    );
    check("A4. No member can be attached", await rejects(() => admin`insert into partner_members (partner_id, user_id, role) values (${house!.id}, ${crypto.randomUUID()}, 'OWNER')`, /cannot have logins/));
    check("A5. A second house row is refused (unique)", await rejects(() => admin`insert into partners (slug, name, commission_rate_bps, is_direct_online) values (${"x-" + crypto.randomUUID().slice(0, 8)}, 'X', 0, true)`, /partners_one_direct_online/));
  }

  console.log("\n--- B. Minting an online gift ---");
  const physicalBefore = await withAdminContext(adminUserId, (tx) => getPhysicalInventorySummary(tx));
  const cardsBefore = await withAdminContext(adminUserId, (tx) => getAdminMetrics(tx));
  const gift = await createOnlineGift();
  {
    const [q] = await admin`select q.status, q.channel, q.partner_id, b.channel as batch_channel, b.quantity from qr_codes q join qr_batches b on b.id = q.batch_id where q.public_token = ${gift.publicToken}`;
    check("B1. DIRECT_ONLINE QR in a DIRECT_ONLINE batch of 1, owned by the house row, claimed (DRAFT)", q?.channel === "DIRECT_ONLINE" && q.batch_channel === "DIRECT_ONLINE" && q.quantity === 1 && q.partner_id === house!.id && q.status === "DRAFT");
    check("B2. Token = printed-card scheme (24 chars, unambiguous alphabet)", /^[23456789A-HJ-NP-Z]{24}$/.test(gift.publicToken));
    const g = (await admin`select status, edit_token_hash from greetings where id = ${gift.greetingId}`)[0];
    check("B3. Greeting DRAFT with a hashed edit token (plaintext never stored)", g?.status === "DRAFT" && typeof g.edit_token_hash === "string" && g.edit_token_hash !== gift.editToken);
    check("B4. Edit token proves the sender; a wrong one does not", (await isOriginalSender(gift.greetingId, gift.editToken)) && !(await isOriginalSender(gift.greetingId, "nope")));
    const r = await resolveQrState(gift.publicToken);
    check("B5. resolveQrState → draft, channel DIRECT_ONLINE", r.kind === "draft" && r.channel === "DIRECT_ONLINE");
    check("B6. Bad token refused by the database", await rejects(() => withPublicContext((tx) => tx.execute(sql`select app_create_direct_online_qr('short')`)), /online_qr_bad_token/));
    const priv = async (role: string) => {
      if (!(await admin`select 1 from pg_roles where rolname = ${role}`).length) return null;
      return (await admin`select has_function_privilege(${role}, 'app_create_direct_online_qr(text)', 'execute') as p`)[0]!.p as boolean;
    };
    check("B7. Only app_runtime may mint (anon / authenticated may not)", (await priv("app_runtime")) === true && (await priv("anon")) !== true && (await priv("authenticated")) !== true);
  }

  console.log("\n--- C. Channel integrity ---");
  {
    const [partner] = await admin`insert into partners (slug, name, commission_rate_bps, status) values (${"og-" + crypto.randomUUID().slice(0, 8)}, 'Online suite partner', 3000, 'ACTIVE') returning id`;
    const [partner2] = await admin`insert into partners (slug, name, commission_rate_bps, status) values (${"og2-" + crypto.randomUUID().slice(0, 8)}, 'Online suite partner 2', 3000, 'ACTIVE') returning id`;
    check("C1. A physical batch for the house row is refused", await rejects(() => admin`insert into qr_batches (partner_id, label, quantity) values (${house!.id}, 'x', 1)`, /does not match partner/));
    check("C2. A DIRECT_ONLINE batch for a store is refused", await rejects(() => admin`insert into qr_batches (partner_id, label, quantity, channel) values (${partner!.id}, 'x', 1, 'DIRECT_ONLINE')`, /does not match partner/));
    const [pb] = await admin`insert into qr_batches (partner_id, label, quantity) values (${partner!.id}, 'online-suite', 5) returning id`;
    check("C3. A DIRECT_ONLINE code in a physical batch is refused", await rejects(() => admin`insert into qr_codes (public_token, batch_id, partner_id, channel) values (${generatePublicToken()}, ${pb!.id}, ${partner!.id}, 'DIRECT_ONLINE')`, /does not match its batch/));
    check("C4. A code's channel can never change", await rejects(() => admin`update qr_codes set channel = 'PHYSICAL_PARTNER' where public_token = ${gift.publicToken}`, /immutable/));
    const [phys] = await admin`insert into qr_codes (public_token, batch_id, partner_id) values (${generatePublicToken()}, ${pb!.id}, ${partner!.id}) returning channel`;
    check("C5. Existing insert paths still default to PHYSICAL_PARTNER", phys?.channel === "PHYSICAL_PARTNER");

    console.log("\n--- D. No handovers for online QRs ---");
    const [qid] = await admin`select id, batch_id from qr_codes where public_token = ${gift.publicToken}`;
    check("D1. A handover to the house row is refused", await rejects(() => admin`insert into qr_handovers (from_partner_id, to_partner_id, quantity, idempotency_key, created_by) values (${partner!.id}, ${house!.id}, 1, ${crypto.randomUUID()}, ${adminUserId})`, /no physical cards/));
    // One transaction: a handover may not be left PENDING at commit (0027), and the item insert must fail inside it.
    check(
      "D2. An online QR as a handover item is refused",
      await rejects(
        () =>
          admin.begin(async (tx) => {
            const [ho] = await tx`insert into qr_handovers (from_partner_id, to_partner_id, quantity, idempotency_key, created_by) values (${partner!.id}, ${partner2!.id}, 1, ${crypto.randomUUID()}, ${adminUserId}) returning id`;
            await tx`insert into qr_handover_items (handover_id, qr_code_id, from_batch_id) values (${ho!.id}, ${qid!.id}, ${qid!.batch_id})`;
          }),
        // 0026's ownership trigger fires first (alphabetical); 0033's channel trigger is the second backstop.
        /not a physical card|not held by the handover source/,
      ),
    );
    const pickers = await withAdminContext(adminUserId, async (tx) => ({ assignable: await listAssignablePartners(tx), all: await listPartners(tx) }));
    check("D3. Partner pickers and the partner list never show the house row", !pickers.assignable.some((p) => p.id === house!.id) && !pickers.all.some((p) => p.id === house!.id));
  }

  console.log("\n--- E. Payment state ---");
  {
    await updateGreetingMessage(gift.greetingId, gift.editToken, MESSAGE);
    let refusedUnpaid = false;
    try {
      await loadActiveGreetingForRecipient(gift.greetingId);
    } catch (e) {
      refusedUnpaid = e instanceof RecipientAccessError;
    }
    check("E1. Unpaid: the recipient loader refuses", refusedUnpaid);
    const { summary } = await getOrCreateCheckoutOrder(gift.greetingId, gift.editToken);
    const [o] = await admin`select partner_id, gross_amount_minor, partner_commission_minor, platform_share_minor, commission_rate_bps, status from orders where id = ${summary.orderId}`;
    const [defaultPrice] = await admin`select pr.amount_minor from prices pr join products p on p.id = pr.product_id where p.key = 'PREMIUM_GREETING' and pr.partner_id is null and pr.active limit 1`;
    check("E2. Order: house partner, retail price, commission 0, platform share = gross", o?.partner_id === house!.id && o?.gross_amount_minor === defaultPrice?.amount_minor && o?.partner_commission_minor === 0 && o?.platform_share_minor === o?.gross_amount_minor && o?.commission_rate_bps === 0, JSON.stringify(o));
    check("E3. Checkout opened but unpaid: still draft (no client-side activation path)", (await resolveQrState(gift.publicToken)).kind === "draft");
    const [pay] = await admin`select provider_payment_id, amount_minor, currency from payments where order_id = ${summary.orderId} and status = 'PENDING'`;
    const confirm = () => confirmPaymentSuccess({ provider: "TEST", providerPaymentId: pay!.provider_payment_id, orderId: summary.orderId, amountMinor: pay!.amount_minor, currency: pay!.currency });
    const settled = await settleConfirmedPayment(await confirm());
    check("E4. Verified confirmation → PAID and activated", settled.status === "PAID" && settled.activated === true, JSON.stringify(settled));
    const replay = await confirm();
    await settleConfirmedPayment(replay);
    const ledger = await admin`select partner_id, type, amount_minor from partner_ledger_entries where order_id = ${summary.orderId}`;
    const paidCount = (await admin`select count(*)::int as n from orders where greeting_id = ${gift.greetingId} and status = 'PAID'`)[0]!.n;
    check("E5. Replay is idempotent: alreadyProcessed, one PAID order, one ledger row", replay.alreadyProcessed && paidCount === 1 && ledger.length === 1);
    check("E6. Ledger: COMMISSION_EARNED 0 for the house row — no partner credited", ledger[0]?.type === "COMMISSION_EARNED" && ledger[0].amount_minor === 0 && ledger[0].partner_id === house!.id);
    check("E7. Wrong amount is refused", await rejects(() => confirmPaymentSuccess({ provider: "TEST", providerPaymentId: `x-${crypto.randomUUID()}`, orderId: summary.orderId, amountMinor: 1, currency: "GEL" })));
    const r = await resolveQrState(gift.publicToken);
    const data = await loadActiveGreetingForRecipient(gift.greetingId);
    check("E8. Recipient URL open, message delivered", r.kind === "active" && data.content.some((c) => c.type === "text" && c.textValue === MESSAGE));
    check("E9. Sender still recognised after activation (delivery screen gate)", await isOriginalSender(gift.greetingId, gift.editToken));

    console.log("\n--- F. Reporting separation ---");
    const physicalAfter = await withAdminContext(adminUserId, (tx) => getPhysicalInventorySummary(tx));
    const cardsAfter = await withAdminContext(adminUserId, (tx) => getAdminMetrics(tx));
    check("F1. Physical inventory: online gift not counted", physicalAfter.generated === physicalBefore.generated + 1 /* C5's physical card */ && physicalAfter.active === physicalBefore.active, `${physicalBefore.generated}/${physicalBefore.active} → ${physicalAfter.generated}/${physicalAfter.active}`);
    check(
      "F2. Admin card metrics / partner-card sales / partner count: online gift and house row not counted",
      cardsAfter.qrActive === cardsBefore.qrActive && cardsAfter.successfulSales === cardsBefore.successfulSales && cardsAfter.partnerCount === cardsBefore.partnerCount + 2 /* the two stores of C */,
      JSON.stringify({ before: [cardsBefore.qrActive, cardsBefore.successfulSales, cardsBefore.partnerCount], after: [cardsAfter.qrActive, cardsAfter.successfulSales, cardsAfter.partnerCount] }),
    );
    const ch = await withAdminContext(adminUserId, (tx) => getChannelMetrics(tx));
    check("F3. Channel panel: online activation, revenue and 0 commission under DIRECT_ONLINE", ch.DIRECT_ONLINE.activations >= 1 && ch.DIRECT_ONLINE.paidOrders >= 1 && ch.DIRECT_ONLINE.grossMinor >= (defaultPrice?.amount_minor ?? 1) && ch.DIRECT_ONLINE.commissionMinor === 0 && ch.DIRECT_ONLINE.platformMinor === ch.DIRECT_ONLINE.netMinor, JSON.stringify(ch.DIRECT_ONLINE));

    console.log("\n--- E (cont.). Refund Model C ---");
    await recordChargeback(adminUserId, summary.orderId, { reference: `CB-${crypto.randomUUID().slice(0, 8)}`, disputedOn: new Date().toISOString().slice(0, 10) });
    check("E10. Full return → recipient URL suspended", (await resolveQrState(gift.publicToken)).kind === "suspended");
    const rev = await admin`select amount_minor from partner_ledger_entries where order_id = ${summary.orderId} and type = 'COMMISSION_REVERSAL'`;
    check("E11. Reversal is 0 too", rev.length === 1 && rev[0]!.amount_minor === 0);
    const ch2 = await withAdminContext(adminUserId, (tx) => getChannelMetrics(tx));
    check("E12. Channel panel nets the refund", ch2.DIRECT_ONLINE.refundsMinor >= (defaultPrice?.amount_minor ?? 1) && ch2.DIRECT_ONLINE.netMinor === ch2.DIRECT_ONLINE.grossMinor - ch2.DIRECT_ONLINE.refundsMinor);
  }

  console.log("\n--- G. Deliverables encode the recipient URL ---");
  {
    const jsQR = require("jsqr") as typeof import("jsqr").default;
    const { PNG } = require("pngjs") as { PNG: { sync: { read(b: Buffer): { width: number; height: number; data: Buffer } } } };
    const url = publicQrUrl(gift.publicToken);
    const png = PNG.sync.read(await generateQrPng(gift.publicToken, 2048));
    const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
    check("G1. PNG is 2048 px and decodes to the recipient URL", png.width === 2048 && decoded === url, decoded ?? "not decoded");
    const svg = await generateQrSvg(gift.publicToken);
    check("G2. SVG is a QR SVG (vector)", svg.startsWith("<svg") && svg.includes("<path"));
    check("G3. URL carries only the public token (no edit token, no ids)", url.endsWith(`/g/${gift.publicToken}`) && !url.includes(gift.editToken) && !url.includes(gift.greetingId));
    for (const lang of ["ka", "en"] as const) {
      const pdf = await renderGiftCardPdf(gift.publicToken, lang);
      check(`G4. Printable card (${lang}) is a PDF without customer content`, pdf.subarray(0, 5).toString() === "%PDF-" && !pdf.includes(Buffer.from(MESSAGE)));
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  await admin.end();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await admin.end();
  process.exit(1);
});
