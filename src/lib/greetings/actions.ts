"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { startGreeting, StartGreetingError } from "./start";
import {
  loadDraftForEdit,
  updateGreetingTheme,
  updateGreetingMessage,
  requestMediaUpload,
  finalizeMediaUpload,
  deleteContent,
  markPreviewViewed,
  signDraftVoiceUrl,
  setGreetingMusic,
  removeGreetingMusic,
  ContentActionError,
  MusicLinkError,
  ScheduleInputError,
  setGreetingSchedule,
  setGreetingCountdown,
  removeGreetingCountdown,
  setGreetingDesign,
} from "./content";
import type { CustomDesign } from "@/lib/designs/custom-design";
import type { CountdownInput, EventCountdown } from "./countdown";
import type { MusicMeta, MusicParseError, MusicRef } from "@/lib/music/link";
import { getSongMetadata } from "@/lib/music/spotify-metadata";
import { getEditToken } from "./edit-token-cookie";
import { checkDraftSession, DraftExpiredError, DRAFT_EXPIRED_MESSAGE, StaleDraftSessionError } from "./draft-session";
import { editTokenCookieName, EDIT_TOKEN_COOKIE_OPTIONS } from "@/lib/security/edit-token";
import type { SupportedContentType } from "@/lib/validation/content-types";
import { enforceRateLimit, getClientIp, RateLimitedError } from "@/lib/rate-limit";
import { logServerError } from "@/lib/log";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

function errorResult(scope: string, err: unknown, context: Record<string, string | number | undefined> = {}): ActionResult<never> {
  // An expired draft is an ordinary outcome (the client shows its notice), not a fault.
  if (err instanceof DraftExpiredError) return { ok: false, error: DRAFT_EXPIRED_MESSAGE };
  logServerError(scope, err, context);
  return { ok: false, error: err instanceof Error ? err.message : "Something went wrong" };
}

/**
 * Start flow entry point. On success, sets the HttpOnly edit-token cookie and
 * redirects back to the same public QR URL — the dispatcher (/g/[token])
 * re-resolves state and now sees the DRAFT it just created via the cookie it
 * just set, no id ever appears in the URL.
 *
 * PUBLIC EXPENSIVE per the rate-limiting classification: keyed by the QR
 * token itself (one legitimate sender starts a given QR exactly once — see
 * StartGreetingError's own "already started" case — so a tight limit here
 * only ever throttles a script hammering the same token, never a real
 * sender) and by IP as a second, independent bucket.
 */
export async function startGreetingAction(publicToken: string): Promise<ActionResult<never> | never> {
  let greetingId: string;
  try {
    const ip = getClientIp(await headers());
    await enforceRateLimit({ key: `greeting-start:token:${publicToken}`, limit: 5, windowSeconds: 60 });
    await enforceRateLimit({ key: `greeting-start:ip:${ip}`, limit: 20, windowSeconds: 60 });

    const result = await startGreeting(publicToken);
    greetingId = result.greetingId;
    const cookieStore = await cookies();
    cookieStore.set(editTokenCookieName(greetingId), result.editToken, EDIT_TOKEN_COOKIE_OPTIONS);
  } catch (err) {
    if (err instanceof StartGreetingError) return errorResult("startGreetingAction", err, { publicToken });
    if (err instanceof RateLimitedError) return errorResult("startGreetingAction.rateLimited", err, { publicToken });
    throw err;
  }
  redirect(`/g/${publicToken}`);
}

export async function updateThemeAction(greetingId: string, themeKey: string): Promise<ActionResult> {
  try {
    const token = await getEditToken(greetingId);
    await updateGreetingTheme(greetingId, token, themeKey);
    return { ok: true, data: undefined };
  } catch (err) {
    return errorResult("updateThemeAction", err, { greetingId });
  }
}

export async function updateMessageAction(greetingId: string, text: string): Promise<ActionResult> {
  try {
    const token = await getEditToken(greetingId);
    await updateGreetingMessage(greetingId, token, text);
    return { ok: true, data: undefined };
  } catch (err) {
    return errorResult("updateMessageAction", err, { greetingId });
  }
}

/**
 * PUBLIC EXPENSIVE: each call allocates a signed Storage upload URL. Keyed
 * by greetingId (a sender legitimately uploads at most a handful of items —
 * 3 photos + 1 video + 1 voice message — so a limit well above that only
 * throttles a script hammering one draft, never real use).
 */
export async function requestUploadAction(
  greetingId: string,
  input: { type: Extract<SupportedContentType, "photo" | "video" | "audio" | "backdrop">; slot: number; mimeType: string; sizeBytes: number },
): Promise<ActionResult<{ contentId: string; uploadUrl: string }>> {
  try {
    await enforceRateLimit({ key: `media-upload:${greetingId}`, limit: 30, windowSeconds: 60 });
    const token = await getEditToken(greetingId);
    const result = await requestMediaUpload(greetingId, token, input);
    return { ok: true, data: { contentId: result.contentId, uploadUrl: result.uploadUrl } };
  } catch (err) {
    return errorResult("requestUploadAction", err, { greetingId });
  }
}

export async function finalizeUploadAction(greetingId: string, contentId: string): Promise<ActionResult<{ signedUrl: string }>> {
  try {
    const token = await getEditToken(greetingId);
    const result = await finalizeMediaUpload(greetingId, token, contentId);
    return { ok: true, data: result };
  } catch (err) {
    return errorResult("finalizeUploadAction", err, { greetingId, contentId });
  }
}

export async function deleteContentAction(greetingId: string, contentId: string): Promise<ActionResult> {
  try {
    const token = await getEditToken(greetingId);
    await deleteContent(greetingId, token, contentId);
    return { ok: true, data: undefined };
  } catch (err) {
    return errorResult("deleteContentAction", err, { greetingId, contentId });
  }
}

/** A fresh signed URL for the draft's voice message (signDraftVoiceUrl); edit token required. */
export async function refreshDraftVoiceUrlAction(greetingId: string): Promise<ActionResult<{ url: string | null }>> {
  try {
    await enforceRateLimit({ key: `voice-url-draft:${greetingId}`, limit: 20, windowSeconds: 60 });
    const token = await getEditToken(greetingId);
    return { ok: true, data: { url: await signDraftVoiceUrl(greetingId, token) } };
  } catch (err) {
    return errorResult("refreshDraftVoiceUrlAction", err, { greetingId });
  }
}

/**
 * "Our Song". Keyed by greetingId like uploads: a sender sets a song a
 * handful of times at most. A rejected link returns its reason code (the
 * client words it in the sender's language) and is not logged as an error —
 * a mistyped link is ordinary input, not a fault.
 */
export async function setMusicAction(
  greetingId: string,
  link: string,
): Promise<{ ok: true; data: MusicRef; meta?: MusicMeta | null } | { ok: false; error: string; code?: MusicParseError }> {
  try {
    await enforceRateLimit({ key: `greeting-music:${greetingId}`, limit: 20, windowSeconds: 60 });
    const token = await getEditToken(greetingId);
    const music = await setGreetingMusic(greetingId, token, typeof link === "string" ? link : "");
    // Saved first; the card's title/artwork (only while that provider's metadata flag is on) is best-effort.
    return { ok: true, data: music, meta: await getSongMetadata(music) };
  } catch (err) {
    if (err instanceof MusicLinkError) return { ok: false, error: err.message, code: err.code };
    return errorResult("setMusicAction", err, { greetingId });
  }
}

export async function removeMusicAction(greetingId: string): Promise<ActionResult> {
  try {
    await enforceRateLimit({ key: `greeting-music:${greetingId}`, limit: 20, windowSeconds: 60 });
    const token = await getEditToken(greetingId);
    await removeGreetingMusic(greetingId, token);
    return { ok: true, data: undefined };
  } catch (err) {
    return errorResult("removeMusicAction", err, { greetingId });
  }
}

/**
 * The sender is actively working (typing before the autosave, scrolling the
 * preview, choosing a design, an upload under way): keep the physical draft
 * alive (migrations/0038). The client sends this only after a real user input
 * in a visible tab, at most about once a minute, so polling and background
 * tabs never extend a draft. Answers DRAFT_EXPIRED once the draft is gone.
 */
export async function touchDraftActivityAction(greetingId: string): Promise<ActionResult> {
  try {
    await enforceRateLimit({ key: `draft-activity:${greetingId}`, limit: 12, windowSeconds: 60 });
    const token = await getEditToken(greetingId);
    await checkDraftSession(greetingId, token, { touch: true });
    return { ok: true, data: undefined };
  } catch (err) {
    // Expired by this ping, or already cleared by someone else's scan / a sweep
    // (the old token no longer matches): either way this sender's draft is gone.
    if (err instanceof DraftExpiredError || err instanceof StaleDraftSessionError) return { ok: false, error: DRAFT_EXPIRED_MESSAGE };
    return errorResult("touchDraftActivityAction", err, { greetingId });
  }
}

export async function viewPreviewAction(greetingId: string): Promise<ActionResult> {
  try {
    const token = await getEditToken(greetingId);
    await markPreviewViewed(greetingId, token);
    return { ok: true, data: undefined };
  } catch (err) {
    return errorResult("viewPreviewAction", err, { greetingId });
  }
}

export { ContentActionError };

type ScheduleResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: ScheduleInputError["code"] };

/**
 * Scheduled Reveal: set (date + time + IANA zone) or clear (null) when the
 * recipient may open the greeting. A refused date is ordinary input — it
 * comes back with a `code` for localized copy, not as a logged fault.
 */
export async function setScheduleAction(
  greetingId: string,
  input: { date: string; time: string; timeZone: string } | null,
): Promise<ScheduleResult<{ unlockAt: string | null; timeZone: string | null }>> {
  try {
    await enforceRateLimit({ key: `greeting-schedule:${greetingId}`, limit: 30, windowSeconds: 60 });
    const token = await getEditToken(greetingId);
    return { ok: true, data: await setGreetingSchedule(greetingId, token, input) };
  } catch (err) {
    if (err instanceof ScheduleInputError) return { ok: false, error: err.message, code: err.code };
    return errorResult("setScheduleAction", err, { greetingId });
  }
}

/** Celebration Countdown: attach or replace the greeting's countdown. */
export async function setCountdownAction(greetingId: string, input: CountdownInput): Promise<ScheduleResult<EventCountdown>> {
  try {
    await enforceRateLimit({ key: `greeting-schedule:${greetingId}`, limit: 30, windowSeconds: 60 });
    const token = await getEditToken(greetingId);
    return { ok: true, data: await setGreetingCountdown(greetingId, token, input) };
  } catch (err) {
    if (err instanceof ScheduleInputError) return { ok: false, error: err.message, code: err.code };
    return errorResult("setCountdownAction", err, { greetingId });
  }
}

export async function removeCountdownAction(greetingId: string): Promise<ActionResult> {
  try {
    await enforceRateLimit({ key: `greeting-schedule:${greetingId}`, limit: 30, windowSeconds: 60 });
    const token = await getEditToken(greetingId);
    await removeGreetingCountdown(greetingId, token);
    return { ok: true, data: undefined };
  } catch (err) {
    return errorResult("removeCountdownAction", err, { greetingId });
  }
}

/** Server-side re-fetch the wizard uses after mutations that change content shape. */
export async function getDraftStateAction(greetingId: string): Promise<ActionResult<Awaited<ReturnType<typeof loadDraftForEdit>>>> {
  try {
    const token = await getEditToken(greetingId);
    const data = await loadDraftForEdit(greetingId, token);
    return { ok: true, data };
  } catch (err) {
    return errorResult("getDraftStateAction", err, { greetingId });
  }
}

/**
 * Create Your Own: autosave the sender's design. The Studio saves once edits
 * settle, so a tight per-greeting limit only throttles a script; the server
 * validates the whole document (setGreetingDesign) and never trusts the client.
 */
export async function setDesignAction(greetingId: string, design: unknown): Promise<ActionResult<CustomDesign>> {
  try {
    await enforceRateLimit({ key: `greeting-design:${greetingId}`, limit: 60, windowSeconds: 60 });
    const token = await getEditToken(greetingId);
    return { ok: true, data: await setGreetingDesign(greetingId, token, design) };
  } catch (err) {
    return errorResult("setDesignAction", err, { greetingId });
  }
}
