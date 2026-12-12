import "server-only";
import { cleanText, getMusicMetadata } from "./metadata";
import { spotifyMetadataEnabled } from "./flag";
import { spotifyOpenUrl, type SpotifyMusic } from "./spotify";
import type { MusicMeta, MusicRef } from "./link";

/**
 * "Our Song" cover art + title for Spotify, from Spotify's documented oEmbed
 * endpoint (developer.spotify.com/documentation/embeds/reference/oembed) — no
 * credentials, no scraping. OFF unless SPOTIFY_METADATA_ENABLED=1 (lib/music/flag.ts).
 * oEmbed carries no artist: the official Embed player shows it once tapped.
 *
 * Same safety as the YouTube lookup (metadata.ts): the only URL requested is the
 * fixed endpoint with the canonical open.spotify.com URL rebuilt from the
 * validated id; redirects refused; 2.5 s timeout; 64 KB JSON cap; `html` and
 * `iframe_url` never read; text sanitised; the cover is used only if it is a
 * Spotify image-CDN URL of the exact expected shape (CSP img-src matches); an
 * in-memory cache (1 h / 5 min on failure, 500 entries) and 60 calls/min per
 * process; any failure = null (our record sleeve). Never stored.
 */

const ENDPOINT = "https://open.spotify.com/oembed";
const TIMEOUT_MS = 2500;
const MAX_BODY = 64 * 1024;
const OK_TTL_MS = 60 * 60 * 1000;
const FAIL_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 500;
const BUDGET_PER_MIN = 60;
const ART_RE = /^https:\/\/(?:i\.scdn\.co|image-cdn-[a-z]{2}\.spotifycdn\.com)\/image\/[a-f0-9]{40}$/;

type Entry = { at: number; ttl: number; value: MusicMeta | null };
const cache = new Map<string, Entry>();
const inflight = new Map<string, Promise<MusicMeta | null>>();
let budget = { windowStart: 0, used: 0 };

/** Test hook (scripts/verify-music-providers.ts): swap the network and clock. */
export const __spotifyMetaTest = {
  fetch: (input: string, init: RequestInit) => fetch(input, init),
  now: () => Date.now(),
  reset() {
    cache.clear();
    inflight.clear();
    budget = { windowStart: 0, used: 0 };
  },
};

function takeBudget(): boolean {
  const now = __spotifyMetaTest.now();
  if (now - budget.windowStart >= 60_000) budget = { windowStart: now, used: 0 };
  if (budget.used >= BUDGET_PER_MIN) return false;
  budget.used += 1;
  return true;
}

async function fetchMeta(music: SpotifyMusic): Promise<{ value: MusicMeta | null; ttl: number }> {
  let res: Response;
  try {
    res = await __spotifyMetaTest.fetch(`${ENDPOINT}?url=${encodeURIComponent(spotifyOpenUrl(music))}`, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { value: null, ttl: FAIL_TTL_MS };
  }
  if (res.status === 404) return { value: { status: "unavailable" }, ttl: FAIL_TTL_MS };
  if (!res.ok) return { value: null, ttl: FAIL_TTL_MS };
  if (!(res.headers.get("content-type") ?? "").toLowerCase().includes("json")) return { value: null, ttl: FAIL_TTL_MS };
  if (Number(res.headers.get("content-length") ?? "0") > MAX_BODY) return { value: null, ttl: FAIL_TTL_MS };
  let body: unknown;
  try {
    const text = await res.text();
    if (text.length > MAX_BODY) return { value: null, ttl: FAIL_TTL_MS };
    body = JSON.parse(text);
  } catch {
    return { value: null, ttl: FAIL_TTL_MS };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { value: null, ttl: FAIL_TTL_MS };
  const o = body as Record<string, unknown>;
  const title = cleanText(o.title);
  const artworkUrl = typeof o.thumbnail_url === "string" && ART_RE.test(o.thumbnail_url) ? o.thumbnail_url : null;
  if (!title && !artworkUrl) return { value: null, ttl: FAIL_TTL_MS };
  return { value: { status: "ok", title, author: null, artworkUrl, artworkAspect: "square" }, ttl: OK_TTL_MS };
}

export async function getSpotifyMetadata(music: SpotifyMusic): Promise<MusicMeta | null> {
  try {
    if (!spotifyMetadataEnabled()) return null;
    const key = `${music.kind}:${music.id}`;
    const now = __spotifyMetaTest.now();
    const hit = cache.get(key);
    if (hit && now - hit.at < hit.ttl) return hit.value;
    const pending = inflight.get(key);
    if (pending) return pending;
    if (!takeBudget()) return hit?.value ?? null;
    const p = fetchMeta(music)
      .then(({ value, ttl }) => {
        cache.delete(key);
        cache.set(key, { at: __spotifyMetaTest.now(), ttl, value });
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

/** Card metadata for either provider: Spotify here, YouTube unchanged in metadata.ts. */
export function getSongMetadata(music: MusicRef | null | undefined): Promise<MusicMeta | null> {
  if (music && music.provider === "spotify") return getSpotifyMetadata(music);
  return getMusicMetadata(music);
}
