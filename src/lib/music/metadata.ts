import "server-only";
import { musicKey, type MusicMeta, type MusicRef } from "./link";
import { musicMetadataEnabled } from "./flag";
import { youTubeThumbnailUrl, type YouTubeMusic } from "./youtube";

/**
 * "Our Song" metadata for YouTube / YouTube Music only: title, channel and
 * thumbnail from the YouTube Data API v3 (videos.list, part=snippet) — the
 * documented YouTube API Services endpoint (Developer Policies III.D.7: no
 * undocumented APIs). Server-side only, per view.
 * Spotify is never fetched: its Developer Policy / Terms do not clear cover art
 * or titles in a paid, branded product (lib/music/flag.ts).
 *
 * Safety (docs/music/OUR-SONG.md §3):
 * - No arbitrary fetch: the only URL ever requested is the fixed videos.list
 *   endpoint with the validated 11-character id. Sender text never reaches a
 *   request. Redirects are refused.
 * - YOUTUBE_API_KEY is read here, on the server, and sent only in the
 *   X-Goog-Api-Key header: never in a URL, a log line, an error or the client.
 * - 2.5 s timeout, 64 KB body cap, JSON only. Anything unexpected = no metadata.
 * - Only snippet.title, snippet.channelTitle and the medium thumbnail are read
 *   (a `fields` mask asks for nothing else). Text fields are stripped of
 *   control / bidi characters, whitespace-collapsed and capped; React escapes them.
 * - The thumbnail is used only if YouTube reports this video's 16:9 medium
 *   thumbnail on i.ytimg.com (mqdefault, 320x180), and is then rebuilt from the
 *   validated id (CSP img-src matches): the same image, shown unaltered.
 * - Nothing is stored: an in-memory cache (1 h for answers, 5 min for
 *   failures, 500 entries) only spares the provider repeated calls — well
 *   inside the 30-day limit (Developer Policies III.E.4). Restart = cache gone.
 * - Outbound budget: 60 calls/min per process; over budget =
 *   no metadata (the card falls back to the sleeve), never an error.
 * - Any failure returns null: music metadata can never stop a greeting opening.
 */

const TIMEOUT_MS = 2500;
const MAX_BODY = 64 * 1024;
const TEXT_MAX = 200;
const OK_TTL_MS = 60 * 60 * 1000;
const FAIL_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 500;
const BUDGET_PER_MIN = 60;


type Entry = { at: number; ttl: number; value: MusicMeta | null };
const cache = new Map<string, Entry>();
const inflight = new Map<string, Promise<MusicMeta | null>>();
const budget = new Map<string, { windowStart: number; used: number }>();

/** Test hook (scripts/verify-music-links.ts): swap the network and clock. */
export const __musicMetaTest = {
  fetch: (input: string, init: RequestInit) => fetch(input, init),
  now: () => Date.now(),
  reset() {
    cache.clear();
    inflight.clear();
    budget.clear();
  },
};

/** Strips control, zero-width and bidi-override characters, collapses whitespace, caps length. */
export function cleanText(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return null;
  return s.length > TEXT_MAX ? `${s.slice(0, TEXT_MAX - 1).trimEnd()}…` : s;
}

const FIELDS = "items(snippet(title,channelTitle,thumbnails/medium/url))";

function endpoint(music: YouTubeMusic): string {
  return `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${music.id}&fields=${encodeURIComponent(FIELDS)}`;
}

function takeBudget(provider: string): boolean {
  const now = __musicMetaTest.now();
  const b = budget.get(provider);
  if (!b || now - b.windowStart >= 60_000) {
    budget.set(provider, { windowStart: now, used: 1 });
    return true;
  }
  if (b.used >= BUDGET_PER_MIN) return false;
  b.used += 1;
  return true;
}

async function fetchMeta(music: YouTubeMusic, apiKey: string): Promise<{ value: MusicMeta | null; ttl: number }> {
  let res: Response;
  try {
    res = await __musicMetaTest.fetch(endpoint(music), {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      headers: { accept: "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { value: null, ttl: FAIL_TTL_MS }; // timeout, DNS, redirect, TLS
  }
  if (!res.ok) return { value: null, ttl: FAIL_TTL_MS }; // 400 bad key, 403 quota / key restriction, 429, 5xx
  if (!(res.headers.get("content-type") ?? "").toLowerCase().includes("json")) return { value: null, ttl: FAIL_TTL_MS };
  const declared = Number(res.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY) return { value: null, ttl: FAIL_TTL_MS };

  let body: unknown;
  try {
    const text = await res.text();
    if (text.length > MAX_BODY) return { value: null, ttl: FAIL_TTL_MS };
    body = JSON.parse(text);
  } catch {
    return { value: null, ttl: FAIL_TTL_MS };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { value: null, ttl: FAIL_TTL_MS };
  const items = (body as { items?: unknown }).items;
  if (!Array.isArray(items)) return { value: null, ttl: FAIL_TTL_MS };
  // No item: the video is deleted or private (videos.list omits what it cannot show).
  if (items.length === 0) return { value: { status: "unavailable" }, ttl: FAIL_TTL_MS };
  const snippet = (items[0] as { snippet?: Record<string, unknown> } | null)?.snippet;
  if (!snippet || typeof snippet !== "object") return { value: null, ttl: FAIL_TTL_MS };

  const title = cleanText(snippet.title);
  const author = cleanText(snippet.channelTitle);
  const thumb = (snippet.thumbnails as { medium?: { url?: unknown } } | undefined)?.medium?.url;
  const expected = youTubeThumbnailUrl(music);
  const artworkUrl = typeof thumb === "string" && thumb.split("?")[0] === expected ? expected : null;

  if (!title && !artworkUrl) return { value: null, ttl: FAIL_TTL_MS };
  return { value: { status: "ok", title, author, artworkUrl, artworkAspect: "wide" }, ttl: OK_TTL_MS };
}

/**
 * Metadata for the card, or null. Never throws, never waits longer than the
 * timeout, and returns null at once while the provider's flag is off.
 * Call only after the caller has established the viewer may see the music
 * (recipient: OPEN + not suspended; sender: valid edit token).
 */
export async function getMusicMetadata(music: MusicRef | null | undefined): Promise<MusicMeta | null> {
  try {
    if (!music || music.provider !== "youtube" || !musicMetadataEnabled(music.provider)) return null;
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) return null;
    const key = musicKey(music);
    const now = __musicMetaTest.now();
    const hit = cache.get(key);
    if (hit && now - hit.at < hit.ttl) return hit.value;
    const pending = inflight.get(key);
    if (pending) return pending;
    if (!takeBudget(music.provider)) return hit?.value ?? null;

    const p = fetchMeta(music, apiKey)
      .then(({ value, ttl }) => {
        cache.delete(key);
        cache.set(key, { at: __musicMetaTest.now(), ttl, value });
        while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
        return value;
      })
      .catch(() => null)
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return await p;
  } catch {
    return null;
  }
}
