import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { withPublicContext, withClaimableQr, type Tx } from "@/db/client";
import { qrCodes, greetings, themes, products } from "@/db/schema";
import { generateEditToken, hashEditToken } from "@/lib/security/edit-token";
import { DEFAULT_THEME_KEY } from "@/lib/themes/registry";
import { getTemplate } from "@/lib/templates/catalog";
import { recordAnalyticsEvent } from "@/lib/analytics";
import { DEFAULT_PRODUCT_KEY } from "./constants";
import { expireDraftIfAbandoned } from "./draft-session";

export class StartGreetingError extends Error {}

/**
 * Sender-facing start flow (Phase 2 §2): AVAILABLE QR -> DRAFT Greeting ->
 * DRAFT QR -> fresh edit token. Returns the PLAINTEXT edit token exactly
 * once — callers must set it as an HttpOnly cookie immediately and never
 * persist or log it; only its hash is stored (greetings.edit_token_hash).
 *
 * Race safety: the actual claim is a single conditional
 * `UPDATE qr_codes SET status='DRAFT' WHERE id=? AND status='AVAILABLE'`
 * inside the transaction (via qr_codes_update_by_claim's RLS, which itself
 * requires status='AVAILABLE' in USING). Two concurrent calls for the same
 * QR: Postgres serializes the row-locking UPDATE, the loser's WHERE clause
 * matches zero rows once the winner has committed, .returning() comes back
 * empty, and we throw — no greeting is ever inserted for the loser. This
 * needs no explicit SELECT FOR UPDATE; the conditional UPDATE IS the lock.
 */
export async function startGreeting(publicToken: string): Promise<{ greetingId: string; editToken: string }> {
  const lookup = () => withPublicContext(async (tx) => {
    const [row] = await tx
      .select({
        id: qrCodes.id,
        status: qrCodes.status,
        partnerId: qrCodes.partnerId,
        partnerActive: sql<boolean>`app_partner_is_active(${qrCodes.partnerId})`,
      })
      .from(qrCodes)
      .where(eq(qrCodes.publicToken, publicToken))
      .limit(1);
    return row ?? null;
  });

  let qr = await lookup();
  if (!qr) throw new StartGreetingError("QR not found");
  // A printed card whose previous draft was abandoned (migrations/0038): the
  // database expires it here, if every protection allows, and the card is
  // AVAILABLE again for this sender. Anything else answers "already started".
  if (qr.status === "DRAFT" && (await expireDraftIfAbandoned(qr.id, "start"))) {
    qr = await lookup();
    if (!qr) throw new StartGreetingError("QR not found");
  }
  if (qr.status !== "AVAILABLE") {
    throw new StartGreetingError("This QR has already been started or is unavailable");
  }
  // Suspended partner: no new claims. qr_codes_update_by_claim enforces the
  // same rule in RLS (migrations/0011) in case this check is ever bypassed.
  if (!qr.partnerActive) {
    throw new StartGreetingError("This QR is unavailable");
  }

  const [defaultTheme, defaultProduct] = await withPublicContext(async (tx) => {
    const [theme] = await tx.select({ id: themes.id }).from(themes).where(eq(themes.key, DEFAULT_THEME_KEY)).limit(1);
    const [product] = await tx.select({ id: products.id }).from(products).where(eq(products.key, DEFAULT_PRODUCT_KEY)).limit(1);
    return [theme, product] as const;
  });
  if (!defaultTheme || !defaultProduct) {
    throw new StartGreetingError("Catalog not seeded (theme/product missing)");
  }

  const editToken = generateEditToken();
  const editTokenHash = hashEditToken(editToken);

  const greetingId = await withClaimableQr(qr.id, async (tx: Tx) => {
    const claimed = await tx
      .update(qrCodes)
      .set({ status: "DRAFT" })
      .where(and(eq(qrCodes.id, qr.id), eq(qrCodes.status, "AVAILABLE")))
      .returning({ id: qrCodes.id });
    if (claimed.length === 0) {
      throw new StartGreetingError("This QR was just started by someone else");
    }

    // A fresh session: nothing of an earlier sender's draft survives a re-claim
    // (content rows are already gone; the schedule lives on this row).
    // clock_timestamp(): after the claim above, so strictly later than every
    // order of an earlier session (app_expire_abandoned_draft relies on it).
    const fresh = {
      themeId: defaultTheme.id,
      themeVersion: getTemplate(DEFAULT_THEME_KEY)!.version,
      productId: defaultProduct.id,
      status: "DRAFT" as const,
      editTokenHash,
      unlockAt: null,
      unlockTimeZone: null,
      draftStartedAt: sql`clock_timestamp()`,
      draftActivityAt: sql`clock_timestamp()`,
    };

    // A card released by an admin (lib/greetings/release.ts, FA-01) keeps its
    // one greeting row (qr_code_id is unique): it is re-claimed with a fresh
    // token and the default design. greetings_reclaim_released (migrations/0024)
    // allows this only for a DRAFT without a token on the card this
    // transaction has just claimed; anything else matches 0 rows.
    const [existing] = await tx.select({ id: greetings.id }).from(greetings).where(eq(greetings.qrCodeId, qr.id)).limit(1);
    if (existing) {
      const [reclaimed] = await tx
        .update(greetings)
        .set({ ...fresh, version: sql`${greetings.version} + 1`, updatedAt: sql`now()` })
        .where(and(eq(greetings.id, existing.id), eq(greetings.status, "DRAFT"), isNull(greetings.editTokenHash)))
        .returning({ id: greetings.id });
      if (!reclaimed) throw new StartGreetingError("This QR is unavailable");
      return reclaimed.id;
    }

    const [greeting] = await tx
      .insert(greetings)
      .values({ qrCodeId: qr.id, ...fresh })
      .returning({ id: greetings.id });
    if (!greeting) throw new StartGreetingError("Failed to create greeting");
    return greeting.id;
  });

  await recordAnalyticsEvent({ eventType: "CREATION_STARTED", qrCodeId: qr.id, greetingId }, { partnerId: qr.partnerId });

  return { greetingId, editToken };
}
