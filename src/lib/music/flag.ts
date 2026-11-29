/**
 * Spotify's official embedded player is OFF unless SPOTIFY_EMBED_ENABLED=1.
 *
 * QR STARR is a paid product. Spotify's Developer Policy (15 May 2025, §IV.2)
 * says "commercial uses are not permitted" for streaming integrations, and
 * embeds are governed by the separate Widget Terms (2014); neither explicitly
 * clears an embed inside a paid greeting. Until Spotify confirms in writing
 * that this use is permitted, the recipient gets the canonical link and a
 * "Listen on Spotify" action only. See docs/music/OUR-SONG.md.
 *
 * Read on the server per request (page + CSP middleware) — never shipped as a
 * public build-time constant, so turning it off needs no rebuild.
 */
export function spotifyEmbedEnabled(): boolean {
  return process.env.SPOTIFY_EMBED_ENABLED === "1";
}

/**
 * YouTube's official embedded player (IFrame player) inline on the "Our Song"
 * card: OFF unless YOUTUBE_EMBED_ENABLED=1. Enabled in production by the
 * owner on 2026-11-29, accepting that Developer Policies III.G.1.b (written
 * approval to sell access to a component) and III.A.2 (privacy-policy
 * agreement before use) are not confirmed by YouTube. Unset to switch off.
 */
export function youtubeEmbedEnabled(): boolean {
  return process.env.YOUTUBE_EMBED_ENABLED === "1";
}

/**
 * Per-provider "official player may open inline" flags, decided on the server and
 * handed to the client whole — the card picks by its own provider, so a song the
 * sender adds or changes after the page loaded still gets the right answer.
 */
export type MusicEmbedFlags = { spotify: boolean; youtube: boolean };

export function musicEmbedFlags(): MusicEmbedFlags {
  return { spotify: spotifyEmbedEnabled(), youtube: youtubeEmbedEnabled() };
}

/**
 * Title / artist / artwork on the "Our Song" card, fetched per view from the
 * provider's documented API (lib/music/metadata.ts). OFF unless set:
 *
 * - Spotify: never. Developer Policy IV.2 ("commercial uses are not permitted"
 *   except narrow Non-Streaming cases), Terms III.1.1 / V.5 and the design rules
 *   (no co-branding; artwork unaltered, with the full Spotify logo) do not clear
 *   cover art or titles inside a paid, branded greeting (checked 2026-11-26).
 *   No env switch on purpose: enabling it needs Spotify's written permission and
 *   a code change, not a config flip. The Spotify card is our record sleeve + link.
 * - MUSIC_METADATA_YOUTUBE=1 and YOUTUBE_API_KEY set (server-only) — YouTube
 *   Data API v3 videos.list. Our Terms link YouTube's Terms of Service and our
 *   Privacy Policy names YouTube API Services + links Google's Privacy Policy
 *   (Developer Policies III.A.1–2; live since the legal release f1f5198).
 *
 * Off, the card is QR STARR's own record sleeve + the provider link: nothing
 * is fetched from either provider. Read per request; no rebuild to toggle.
 */
export function musicMetadataEnabled(provider: "spotify" | "youtube"): boolean {
  return provider === "youtube" && process.env.MUSIC_METADATA_YOUTUBE === "1" && !!process.env.YOUTUBE_API_KEY;
}

/**
 * Spotify cover art + title on the "Our Song" card from Spotify's documented
 * oEmbed endpoint (lib/music/spotify-metadata.ts): OFF unless
 * SPOTIFY_METADATA_ENABLED=1. Same terms question as the embed above (Developer
 * Policy IV.2, Developer Terms V.5): switch on only once Spotify has confirmed in
 * writing that cover art and titles may be shown inside a paid greeting.
 * (The retired MUSIC_METADATA_SPOTIFY name still does nothing.)
 */
export function spotifyMetadataEnabled(): boolean {
  return process.env.SPOTIFY_METADATA_ENABLED === "1";
}

/** Hosts the card may load artwork from (must match lib/music/metadata.ts); csp.ts adds them only while the flag is on. */
const YOUTUBE_ART_ORIGINS = ["https://i.ytimg.com"] as const;
/** Spotify's image CDNs (must match lib/music/spotify-metadata.ts). */
const SPOTIFY_ART_ORIGINS = ["https://i.scdn.co", "https://*.spotifycdn.com"] as const;

export function musicArtOrigins(): string[] {
  return [...(musicMetadataEnabled("youtube") ? YOUTUBE_ART_ORIGINS : []), ...(spotifyMetadataEnabled() ? SPOTIFY_ART_ORIGINS : [])];
}
