"use client";

import { GreetingRenderer, type GreetingRenderContent } from "@/components/greeting/greeting-renderer";
import { useC3Opening } from "@/components/cinematic/c3-opening";
import type { FlowerPalette } from "@/components/cinematic/film-flowers";

/**
 * The real recipient experience (GreetingRenderer + the approved C3 opening)
 * with sample content, entirely in the browser: no greeting exists, nothing
 * is fetched from or written to the server. Loaded only when someone opens
 * the demo, so the landing page itself stays light.
 */
export default function DemoGreeting({
  themeKey,
  message,
  photo,
  chrome,
  ending,
  film = "C3",
  palette,
  video = null,
  audio = null,
}: {
  themeKey: string;
  message: string;
  photo: string | null;
  /** The opening film: the approved C3 (default) or the Flower Burst (F), as the hero showcase plays it. */
  film?: "C3" | "F";
  palette?: FlowerPalette;
  /** Sample media beats (static files); none by default. */
  video?: string | null;
  audio?: string | null;
  chrome: React.ReactNode;
  /** The demo's call to action, in the ending's own footer (no overlay over the controls). */
  ending: React.ReactNode;
}) {
  const content: GreetingRenderContent = {
    message,
    photos: photo ? [{ id: "sample", url: photo }] : [],
    video: video ? { url: video } : null,
    audio: audio ? { url: audio } : null,
  };
  const opening = useC3Opening(themeKey, content.photos, film, palette);
  return (
    <GreetingRenderer
      key={`${themeKey}:${message}`}
      themeKey={themeKey}
      content={content}
      mode="recipient"
      chrome={chrome}
      openingInterlude={opening}
      referral={ending}
      premium
    />
  );
}
