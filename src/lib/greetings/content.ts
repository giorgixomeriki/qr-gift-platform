import "server-only";
import { personalStyleEnabled } from "@/lib/designs/flag";
import { cleanSignature } from "@/lib/designs/personal-style";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { withDraftSession, checkDraftSession } from "./draft-session";
import { greetings, greetingContent, qrCodes, themes } from "@/db/schema";
import { verifyGreetingEditAccess, InvalidEditTokenError } from "./access";
import { isThemeKey, type ThemeKey } from "@/lib/themes/registry";
import { getTemplate } from "@/lib/templates/catalog";
import { greetingMessageSchema } from "@/lib/validation/greeting-text";
import { validateMediaUpload, allowedMimeTypesFor, MEDIA_SLOT_LIMITS, type SupportedContentType } from "@/lib/validation/content-types";
import { buildStorageKey, createSignedUploadUrl, createSignedReadUrl, deleteStorageObject } from "@/lib/storage/media";
import { verifyUploadedContentMatchesMime, ContentVerificationError } from "@/lib/storage/verify-upload";
import { recordAnalyticsEvent } from "@/lib/analytics";
import { parseMusicInput, toStoredMusic, type MusicParseError, type MusicRef } from "@/lib/music/link";
import { checkCountdownInstant, checkUnlockInstant, isValidTimeZone, zonedWallTimeToUtc, type ScheduleError } from "./schedule";
import { countdownInputSchema, parseStoredCountdown, serializeCountdown, type CountdownInput, type EventCountdown } from "./countdown";
import { legacyCompatibleDesign, parseDesign, serializeDesign, type CustomDesign } from "@/lib/designs/custom-design";
import { motionSoundEnabled } from "@/lib/sound/flag";

export { InvalidEditTokenError };
export class ContentActionError extends Error {}
/** A rejected music link; `code` is mapped to localized copy by the client (never the raw input). */
export class MusicLinkError extends ContentActionError {
  constructor(readonly code: MusicParseError) {
    super(`Invalid music link: ${code}`);
  }
}

/** A refused date/time; `code` is mapped to localized copy by the client. */
export class ScheduleInputError extends ContentActionError {
  constructor(readonly code: ScheduleError | "before_unlock" | "invalid_input") {
    super(`Invalid schedule: ${code}`);
  }
}

/**
 * qr_codes is fully publicly readable by RLS design (qr_codes_select: `using
 * (true)`, see migrations/0001) and greetings metadata for a DRAFT/ACTIVE row
 * is too (`greetings_select`'s `status in ('ACTIVE','DRAFT')` branch) — so
 * this join needs no special transaction context. It is NEVER used to read
 * greeting_content, which has no such public branch.
 */
async function getOwningPartnerId(greetingId: string): Promise<string> {
  const [row] = await db
    .select({ partnerId: qrCodes.partnerId })
    .from(qrCodes)
    .innerJoin(greetings, eq(greetings.qrCodeId, qrCodes.id))
    .where(eq(greetings.id, greetingId))
    .limit(1);
  if (!row) throw new ContentActionError("Greeting has no owning QR — inconsistent state");
  return row.partnerId;
}

/**
 * Resolves + authorizes a DRAFT greeting for editing and returns everything
 * the creation wizard needs, content rows included with FRESH signed read
 * URLs (never a stored/permanent URL — see lib/storage/media.ts). Every
 * wizard page load calls this; it is also the single re-verification point
 * every mutation below builds on.
 */
export async function loadDraftForEdit(greetingId: string, editToken: string) {
  const greeting = await verifyGreetingEditAccess(greetingId, editToken);
  const partnerId = await getOwningPartnerId(greetingId);

  const [themeRow] = await db.select({ key: themes.key }).from(themes).where(eq(themes.id, greeting.themeId)).limit(1);

  // greeting_content has NO public-read branch (see migrations/0001's
  // greeting_content_select) — reading it for a DRAFT greeting requires the
  // same editable_greeting_id context the mutations below use.
  const contentRows = await withDraftSession(greetingId, editToken, { touch: false }, (tx) =>
    tx.select().from(greetingContent).where(eq(greetingContent.greetingId, greetingId)),
  );
  const contentWithUrls = await Promise.all(
    contentRows.map(async (row) => ({
      ...row,
      signedUrl: row.storageKey && row.status === "READY" ? await createSignedReadUrl(row.storageKey) : null,
    })),
  );

  return {
    greeting,
    partnerId,
    themeKey: (themeRow?.key ?? "minimal") as ThemeKey,
    content: contentWithUrls,
  };
}

/**
 * A fresh signed URL for the draft's saved voice message (the sender's
 * Preview plays it long after the upload signed it). Same edit-token gate and
 * editable-greeting context as loadDraftForEdit; READY rows only.
 */
export async function signDraftVoiceUrl(greetingId: string, editToken: string): Promise<string | null> {
  await verifyGreetingEditAccess(greetingId, editToken);
  const [row] = await withDraftSession(greetingId, editToken, { touch: false }, (tx) =>
    tx
      .select({ storageKey: greetingContent.storageKey })
      .from(greetingContent)
      .where(and(eq(greetingContent.greetingId, greetingId), eq(greetingContent.type, "audio"), eq(greetingContent.status, "READY")))
      .limit(1),
  );
  return row?.storageKey ? createSignedReadUrl(row.storageKey) : null;
}

export async function updateGreetingTheme(greetingId: string, editToken: string, themeKey: string) {
  await verifyGreetingEditAccess(greetingId, editToken);
  if (!isThemeKey(themeKey)) throw new ContentActionError("Unknown theme");

  const [themeRow] = await db.select({ id: themes.id }).from(themes).where(eq(themes.key, themeKey)).limit(1);
  if (!themeRow) throw new ContentActionError("Theme not found");

  await withDraftSession(greetingId, editToken, { touch: true }, (tx) =>
    // The version chosen now is the version the recipient will see (frozen once ACTIVE).
    tx.update(greetings).set({ themeId: themeRow.id, themeVersion: getTemplate(themeKey)!.version, updatedAt: sql`now()` }).where(eq(greetings.id, greetingId)),
  );

  const partnerId = await getOwningPartnerId(greetingId);
  await recordAnalyticsEvent({ eventType: "THEME_SELECTED", greetingId }, { partnerId });
}

export async function updateGreetingMessage(greetingId: string, editToken: string, text: string) {
  await verifyGreetingEditAccess(greetingId, editToken);
  const message = greetingMessageSchema.parse(text);

  await withDraftSession(greetingId, editToken, { touch: true }, async (tx) => {
    const [existing] = await tx
      .select({ id: greetingContent.id })
      .from(greetingContent)
      .where(and(eq(greetingContent.greetingId, greetingId), eq(greetingContent.type, "text"), eq(greetingContent.slot, 0)))
      .limit(1);

    if (existing) {
      await tx.update(greetingContent).set({ textValue: message, status: "READY", updatedAt: sql`now()` }).where(eq(greetingContent.id, existing.id));
    } else {
      await tx.insert(greetingContent).values({ greetingId, type: "text", slot: 0, textValue: message, status: "READY" });
    }
  });

  const partnerId = await getOwningPartnerId(greetingId);
  await recordAnalyticsEvent({ eventType: "CONTENT_CREATED", greetingId }, { partnerId });
}

/**
 * "Our Song": attach (or replace) the greeting's one Spotify track/playlist or
 * YouTube video. Same shape as the message: one greeting_content row (type
 * "music", slot 0, status READY) whose text_value is the canonical
 * `spotify:<kind>:<id>` / `youtube:<kind>:<id>` (lib/music/link.ts) —
 * never the sender's raw input. Serialized per greeting so two quick saves
 * can never leave two music rows. Other content rows are never touched, so
 * editing the message/media can't drop the song and vice versa.
 */
export async function setGreetingMusic(greetingId: string, editToken: string, rawLink: string): Promise<MusicRef> {
  await verifyGreetingEditAccess(greetingId, editToken);
  const parsed = parseMusicInput(rawLink);
  if (!parsed.ok) throw new MusicLinkError(parsed.error);
  const uri = toStoredMusic(parsed.music);

  await withDraftSession(greetingId, editToken, { touch: true }, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`greeting-music:${greetingId}`}))`);
    const rows = await tx
      .select({ id: greetingContent.id })
      .from(greetingContent)
      .where(and(eq(greetingContent.greetingId, greetingId), eq(greetingContent.type, "music")));
    const [keep, ...extra] = rows;
    if (keep) {
      await tx.update(greetingContent).set({ textValue: uri, slot: 0, status: "READY", updatedAt: sql`now()` }).where(eq(greetingContent.id, keep.id));
    } else {
      await tx.insert(greetingContent).values({ greetingId, type: "music", slot: 0, textValue: uri, status: "READY" });
    }
    for (const r of extra) await tx.delete(greetingContent).where(eq(greetingContent.id, r.id));
  });

  return parsed.music;
}

/** Removes the greeting's song (idempotent: removing nothing is fine). */
export async function removeGreetingMusic(greetingId: string, editToken: string): Promise<void> {
  await verifyGreetingEditAccess(greetingId, editToken);
  await withDraftSession(greetingId, editToken, { touch: true }, (tx) => tx.delete(greetingContent).where(and(eq(greetingContent.greetingId, greetingId), eq(greetingContent.type, "music"))));
}

/**
 * Step 1 of a media upload: allocates a content row + a short-lived signed
 * Storage upload URL. The declared mimeType/sizeBytes are validated against
 * the allowlist (lib/validation/content-types.ts) purely to decide whether
 * to issue a URL at all — they are NOT trusted as proof of the eventual
 * upload; finalizeMediaUpload re-verifies the real bytes.
 */
export async function requestMediaUpload(
  greetingId: string,
  editToken: string,
  input: { type: Extract<SupportedContentType, "photo" | "video" | "audio" | "backdrop">; slot: number; mimeType: string; sizeBytes: number },
) {
  await verifyGreetingEditAccess(greetingId, editToken);
  const validated = validateMediaUpload({ type: input.type, slot: input.slot, mimeType: input.mimeType, sizeBytes: input.sizeBytes });

  const limit = MEDIA_SLOT_LIMITS[input.type];
  if (validated.slot < 0 || validated.slot >= limit) {
    throw new ContentActionError(`${input.type} supports at most ${limit} item(s)`);
  }

  const partnerId = await getOwningPartnerId(greetingId);
  const extension = validated.mimeType.split("/")[1]?.replace("quicktime", "mov") ?? "bin";

  return withDraftSession(greetingId, editToken, { touch: true }, async (tx) => {
    // A replacement never touches what the slot already holds: the new row is
    // PENDING (never signed, never shown — loaders only sign READY rows) and
    // the slot's current READY item stays active until finalizeMediaUpload
    // commits the replacement. A failed, cancelled or abandoned upload leaves
    // the greeting exactly as it was.
    const [created] = await tx
      .insert(greetingContent)
      .values({
        greetingId,
        type: validated.type,
        slot: validated.slot,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        status: "PENDING",
      })
      .returning({ id: greetingContent.id });
    if (!created) throw new ContentActionError("Failed to allocate content slot");

    const storageKey = buildStorageKey({ partnerId, greetingId, contentId: created.id, extension });
    await tx.update(greetingContent).set({ storageKey }).where(eq(greetingContent.id, created.id));

    const upload = await createSignedUploadUrl(storageKey);
    return { contentId: created.id, storageKey, uploadUrl: upload.signedUrl };
  });
}

/**
 * Step 2: called after the client's direct PUT to Storage completes.
 * Re-verifies the real uploaded bytes match the declared MIME family
 * (lib/storage/verify-upload.ts) before ever marking content READY — a
 * rejected/mismatched upload is deleted from Storage, not just hidden.
 */
export async function finalizeMediaUpload(greetingId: string, editToken: string, contentId: string) {
  await verifyGreetingEditAccess(greetingId, editToken);

  const [row] = await withDraftSession(greetingId, editToken, { touch: false }, (tx) =>
    tx.select().from(greetingContent).where(and(eq(greetingContent.id, contentId), eq(greetingContent.greetingId, greetingId))).limit(1),
  );
  if (!row || !row.storageKey || !row.mimeType) throw new ContentActionError("Upload not found");
  if (row.status !== "PENDING") throw new ContentActionError("Upload already finalized");

  try {
    await verifyUploadedContentMatchesMime(row.storageKey, row.mimeType);
  } catch (err) {
    await deleteStorageObject(row.storageKey).catch(() => {});
    await withDraftSession(greetingId, editToken, { touch: true }, (tx) => tx.delete(greetingContent).where(eq(greetingContent.id, contentId)));
    if (err instanceof ContentVerificationError) throw new ContentActionError(err.message);
    throw err;
  }

  // Commit: this upload becomes the slot's item and everything it replaces is
  // retired, atomically. Serialized per slot (advisory lock), so overlapping
  // replacements resolve deterministically: the most recently *requested*
  // upload wins. An older upload that finishes after a newer one has already
  // committed is stale — discarded, never shown — so a slow response can
  // never put an earlier photo back over a later one.
  const outcome = await withDraftSession(greetingId, editToken, { touch: true }, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`greeting-slot:${greetingId}:${row.type}:${row.slot}`}))`);
    const slotRows = await tx
      .select({ id: greetingContent.id, status: greetingContent.status, storageKey: greetingContent.storageKey, createdAt: greetingContent.createdAt })
      .from(greetingContent)
      .where(and(eq(greetingContent.greetingId, greetingId), eq(greetingContent.type, row.type), eq(greetingContent.slot, row.slot)));
    const self = slotRows.find((r) => r.id === contentId);
    if (!self || self.status !== "PENDING") return { kind: "gone" as const };
    // Requested earlier than this upload (ties broken by id: deterministic).
    const isOlder = (r: { id: string; createdAt: Date }) => r.createdAt < self.createdAt || (r.createdAt.getTime() === self.createdAt.getTime() && r.id < self.id);
    const newerCommitted = slotRows.some((r) => r.id !== contentId && r.status === "READY" && !isOlder(r));
    if (newerCommitted) {
      await tx.delete(greetingContent).where(eq(greetingContent.id, contentId));
      return { kind: "stale" as const };
    }
    await tx.update(greetingContent).set({ status: "READY", updatedAt: sql`now()` }).where(eq(greetingContent.id, contentId));
    // Retire what this replaces: the previous item and any older upload still pending.
    const retired = slotRows.filter((r) => r.id !== contentId && isOlder(r));
    for (const r of retired) await tx.delete(greetingContent).where(eq(greetingContent.id, r.id));
    return { kind: "committed" as const, retiredKeys: retired.map((r) => r.storageKey).filter((k): k is string => !!k) };
  });

  if (outcome.kind === "gone") throw new ContentActionError("Upload not found");
  if (outcome.kind === "stale") {
    await deleteStorageObject(row.storageKey).catch(() => {});
    throw new ContentActionError("Upload superseded by a newer upload for this slot");
  }

  // Only now — the replacement durably committed — are the old files removed.
  // A failed delete leaves an unreferenced object behind (never a broken
  // greeting); it is logged so it can be swept.
  for (const key of outcome.retiredKeys) {
    await deleteStorageObject(key).catch((err) => console.warn("[media] replaced object not deleted; needs cleanup", { greetingId, key, err: String(err) }));
  }

  // A design's background is part of the design, not greeting content: no MEDIA_UPLOADED event.
  if (row.type !== "backdrop") {
    const partnerId = await getOwningPartnerId(greetingId);
    await recordAnalyticsEvent({ eventType: "MEDIA_UPLOADED", greetingId, contentType: row.type as "photo" | "video" | "audio" }, { partnerId });
  }

  return { signedUrl: await createSignedReadUrl(row.storageKey) };
}

export async function deleteContent(greetingId: string, editToken: string, contentId: string) {
  await verifyGreetingEditAccess(greetingId, editToken);

  const [row] = await withDraftSession(greetingId, editToken, { touch: true }, (tx) =>
    tx.select({ storageKey: greetingContent.storageKey }).from(greetingContent).where(and(eq(greetingContent.id, contentId), eq(greetingContent.greetingId, greetingId))).limit(1),
  );
  if (!row) return;

  await withDraftSession(greetingId, editToken, { touch: true }, (tx) => tx.delete(greetingContent).where(eq(greetingContent.id, contentId)));
  if (row.storageKey) await deleteStorageObject(row.storageKey).catch(() => {});
}

export async function markPreviewViewed(greetingId: string, editToken: string) {
  await verifyGreetingEditAccess(greetingId, editToken);
  // Looking at the preview is a meaningful step of creating the greeting (migrations/0038).
  await checkDraftSession(greetingId, editToken, { touch: true });
  const partnerId = await getOwningPartnerId(greetingId);
  await recordAnalyticsEvent({ eventType: "PREVIEW_VIEWED", greetingId }, { partnerId });
}

export { allowedMimeTypesFor };

/**
 * Scheduled Reveal: when the recipient may open the greeting. `null` = as
 * soon as it is activated. The wall time is converted to an instant here, on
 * the server, in the zone the sender chose (lib/greetings/schedule.ts); the
 * client's own conversion is never trusted. Editable only while DRAFT (edit
 * token + greetings_update_by_token RLS), frozen afterwards (DB trigger).
 *
 * Refused when a countdown is already set for a moment before the new unlock
 * time: the recipient could never see that countdown counting.
 */
export async function setGreetingSchedule(
  greetingId: string,
  editToken: string,
  input: { date: string; time: string; timeZone: string } | null,
): Promise<{ unlockAt: string | null; timeZone: string | null }> {
  await verifyGreetingEditAccess(greetingId, editToken);
  if (input === null) {
    await withDraftSession(greetingId, editToken, { touch: true }, (tx) =>
      tx.update(greetings).set({ unlockAt: null, unlockTimeZone: null, updatedAt: sql`now()` }).where(eq(greetings.id, greetingId)),
    );
    return { unlockAt: null, timeZone: null };
  }
  if (typeof input.date !== "string" || typeof input.time !== "string" || !isValidTimeZone(input.timeZone)) throw new ScheduleInputError("invalid_input");
  const zoned = zonedWallTimeToUtc(input.date, input.time, input.timeZone);
  if (!zoned.ok) throw new ScheduleInputError(zoned.error);
  const problem = checkUnlockInstant(zoned.instant);
  if (problem) throw new ScheduleInputError(problem);

  await withDraftSession(greetingId, editToken, { touch: true }, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`greeting-schedule:${greetingId}`}))`);
    const [row] = await tx
      .select({ textValue: greetingContent.textValue })
      .from(greetingContent)
      .where(and(eq(greetingContent.greetingId, greetingId), eq(greetingContent.type, "countdown")))
      .limit(1);
    const countdown = parseStoredCountdown(row?.textValue);
    if (countdown && new Date(countdown.at).getTime() <= zoned.instant.getTime()) throw new ScheduleInputError("before_unlock");
    await tx.update(greetings).set({ unlockAt: zoned.instant, unlockTimeZone: input.timeZone, updatedAt: sql`now()` }).where(eq(greetings.id, greetingId));
  });
  return { unlockAt: zoned.instant.toISOString(), timeZone: input.timeZone };
}

/**
 * Celebration Countdown: attach (or replace) the greeting's one countdown.
 * Stored like "Our Song" — one greeting_content row, slot 0, READY — so it is
 * gated exactly like the message (migrations/0030). Serialized per greeting
 * (shared lock with the schedule) so two quick saves never leave two rows.
 */
export async function setGreetingCountdown(greetingId: string, editToken: string, raw: CountdownInput): Promise<EventCountdown> {
  await verifyGreetingEditAccess(greetingId, editToken);
  const parsed = countdownInputSchema.safeParse(raw);
  if (!parsed.success) throw new ScheduleInputError("invalid_input");
  const input = parsed.data;
  const zoned = zonedWallTimeToUtc(input.date, input.time, input.timeZone);
  if (!zoned.ok) throw new ScheduleInputError(zoned.error);
  const problem = checkCountdownInstant(zoned.instant);
  if (problem) throw new ScheduleInputError(problem);

  const countdown: EventCountdown = {
    title: input.title,
    at: zoned.instant.toISOString(),
    timeZone: input.timeZone,
    style: input.style,
    note: input.note || null,
    occasion: input.occasion,
  };
  const value = serializeCountdown(countdown);

  await withDraftSession(greetingId, editToken, { touch: true }, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`greeting-schedule:${greetingId}`}))`);
    const [g] = await tx.select({ unlockAt: greetings.unlockAt }).from(greetings).where(eq(greetings.id, greetingId)).limit(1);
    if (g?.unlockAt && zoned.instant.getTime() <= g.unlockAt.getTime()) throw new ScheduleInputError("before_unlock");
    const rows = await tx
      .select({ id: greetingContent.id })
      .from(greetingContent)
      .where(and(eq(greetingContent.greetingId, greetingId), eq(greetingContent.type, "countdown")));
    const [keep, ...extra] = rows;
    if (keep) {
      await tx.update(greetingContent).set({ textValue: value, slot: 0, status: "READY", updatedAt: sql`now()` }).where(eq(greetingContent.id, keep.id));
    } else {
      await tx.insert(greetingContent).values({ greetingId, type: "countdown", slot: 0, textValue: value, status: "READY" });
    }
    for (const r of extra) await tx.delete(greetingContent).where(eq(greetingContent.id, r.id));
  });

  return countdown;
}

/** Removes the greeting's countdown (idempotent). */
export async function removeGreetingCountdown(greetingId: string, editToken: string): Promise<void> {
  await verifyGreetingEditAccess(greetingId, editToken);
  await withDraftSession(greetingId, editToken, { touch: true }, (tx) =>
    tx.delete(greetingContent).where(and(eq(greetingContent.greetingId, greetingId), eq(greetingContent.type, "countdown"))),
  );
}

/**
 * Create Your Own: save the sender's design (lib/designs/custom-design.ts).
 * Stored like the countdown — one greeting_content row (type "design", slot
 * 0, READY), so it is gated exactly like the message: editable only while
 * DRAFT (withDraftSession + the edit token), public only once the
 * greeting is open. The input is untrusted: only a document that validates
 * against the closed vocabulary is stored (ids, #hex colours, bounded
 * numbers), so nothing a client sends can reach CSS or markup. Serialized
 * per greeting so rapid autosaves never leave two rows.
 */
export async function setGreetingDesign(greetingId: string, editToken: string, raw: unknown): Promise<CustomDesign> {
  await verifyGreetingEditAccess(greetingId, editToken);
  const parsed = parseDesign(raw);
  if (!parsed) throw new ContentActionError("Invalid design");
  // Sound settings are stored only while motion sound is on, so with the flag off
  // every saved design stays readable by the pre-sound release (rollback safety;
  // docs/sound-design/README.md §Rollback).
  const { sound, ...rest } = parsed;
  const withSound: CustomDesign = sound && motionSoundEnabled() ? { ...rest, sound } : rest;
  // Personal style (lib/designs/flag.ts): stored only while the flag is on; otherwise in the form the previous release reads.
  const design: CustomDesign = !personalStyleEnabled()
    ? legacyCompatibleDesign(withSound)
    : withSound.style
      ? { ...withSound, style: { ...withSound.style, signature: cleanSignature(withSound.style.signature) } }
      : withSound;
  const value = serializeDesign(design);

  await withDraftSession(greetingId, editToken, { touch: true }, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`greeting-design:${greetingId}`}))`);
    const rows = await tx
      .select({ id: greetingContent.id })
      .from(greetingContent)
      .where(and(eq(greetingContent.greetingId, greetingId), eq(greetingContent.type, "design")));
    const [keep, ...extra] = rows;
    if (keep) {
      await tx.update(greetingContent).set({ textValue: value, slot: 0, status: "READY", updatedAt: sql`now()` }).where(eq(greetingContent.id, keep.id));
    } else {
      await tx.insert(greetingContent).values({ greetingId, type: "design", slot: 0, textValue: value, status: "READY" });
    }
    for (const r of extra) await tx.delete(greetingContent).where(eq(greetingContent.id, r.id));
  });
  return design;
}
