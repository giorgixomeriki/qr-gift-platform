"use client";

import { useIsLinkGift } from "./gift-channel";
import { styleVars, type PersonalStyle } from "@/lib/designs/personal-style";
import type { MusicEmbedFlags } from "@/lib/music/flag";
import { forwardRef, lazy, Suspense } from "react";
import { useTranslations } from "next-intl";
import { WaxSeal } from "@/components/customer/wax-seal";
import { Spark } from "@/components/ui/logo";
import type { GreetingRenderContent } from "./greeting-renderer";
import { VoicePlayer } from "./voice-player";
import { OurSong } from "./our-song";

const NO_EMBED: MusicEmbedFlags = { spotify: false, youtube: false };

// Luxury Vintage only: its keepsake components (and `motion`, `canvas-confetti`) load with this world alone.
const VintagePrints = lazy(() => import("./vintage-keepsake").then((m) => ({ default: m.VintagePrints })));
const VintageSeal = lazy(() => import("./vintage-keepsake").then((m) => ({ default: m.VintageSeal })));

/**
 * The Signature closing (integration blueprint §2.7), under the world once
 * its finale has come to rest: the letter addressed "for you" (the one full,
 * real-text copy of the words — the world above is decorative), every
 * keepsake as a numbered object to return to, and the seal pressed again
 * with one closing line. In normal flow inside the scrolling stage, so it
 * can never clip or cover the world.
 *
 * Nothing autoplays: the video waits for its own controls, the voice note
 * for its play button. Plays are reported through `onPlayed` like the beats'.
 */
export const RevealClosing = forwardRef<
  HTMLElement,
  {
    content: GreetingRenderContent;
    onPlayed: (type: "video" | "audio") => void;
    /** The Luxury Vintage world (composition `keepsake`): parchment letter, print stack, postmarked seal. */
    vintage?: boolean;
    /** The official Spotify embed may be offered (SPOTIFY_EMBED_ENABLED); otherwise link only. */
    musicEmbed?: MusicEmbedFlags;
    /** The sender's personal style (type, ink, alignment, signature) on the closing letter. */
    textStyle?: PersonalStyle | null;
    /** The letter's paper (contrast guard for a chosen ink). */
    paper?: string;
  }
>(function RevealClosing({ content, onPlayed, vintage = false, musicEmbed = NO_EMBED, textStyle, paper }, ref) {
  const u = styleVars(textStyle, paper);
  const t = useTranslations("greeting");
  const linkGift = useIsLinkGift();
  let n = 0;
  const num = () => String(++n).padStart(2, "0");
  const hasKeepsakes = content.photos.length > 0 || !!content.video || !!content.audio || !!content.music;

  return (
    <section ref={ref} className="sx-closing" aria-label={t("toLetter")} data-testid="greeting-closing" tabIndex={-1}>
      {content.message && (
        <article className={`${vintage ? "sx-letter sx-letter--vintage" : "sx-letter"} u-letter`} style={u.style as React.CSSProperties} {...u.attrs} tabIndex={0} aria-label={t("letterLabel")} data-testid="greeting-closing-letter">
          <p className="sx-letter__for">
            <Spark />
            {t("forYou")}
          </p>
          <p className="sx-letter__text">{content.message}</p>
          {textStyle?.signature && <p className="u-sign">{textStyle.signature}</p>}
        </article>
      )}

      {hasKeepsakes && (
        <div className="sx-keepsakes">
          <h2 className="sx-kicker">{t("keepsakes")}</h2>
          {vintage && content.photos.length > 1 ? (
            <Suspense fallback={<div className="sx-vintage-prints" aria-hidden />}>
              <VintagePrints label={t("printsLabel")} photos={content.photos.map((p, i) => ({ ...p, alt: t("photoAlt", { n: i + 1, total: content.photos.length }) }))} />
              <p className="sx-caption sx-caption--center">
                <span className="sx-num">{content.photos.map(() => num()).join(" · ")}</span>
                {t("keepsakePhoto")}
              </p>
            </Suspense>
          ) : content.photos.length > 0 ? (
            <div className="sx-prints">
              {content.photos.map((p, i) => (
                <figure key={p.id} className="sx-print">
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not eligible for next/image's remote optimizer allowlist */}
                  <img src={p.url} alt={t("photoAlt", { n: i + 1, total: content.photos.length })} loading="lazy" decoding="async" />
                  <figcaption className="sx-caption">
                    <span className="sx-num">{num()}</span>
                    {t("keepsakePhoto")}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : null}
          {content.video && (
            <figure className="sx-film">
              <video src={`${content.video.url}#t=0.1`} controls playsInline preload="metadata" aria-label={t("videoLabel")} onPlay={() => onPlayed("video")} />
              <figcaption className="sx-caption">
                <span className="sx-num">{num()}</span>
                {t("keepsakeVideo")}
              </figcaption>
            </figure>
          )}
          {content.audio && (
            <div className="sx-voice">
              <VoicePlayer src={content.audio.url} refreshSrc={content.audio.refresh} durationMs={null} title={t("voiceTitle")} onPlay={() => onPlayed("audio")} />
              <p className="sx-caption">
                <span className="sx-num">{num()}</span>
                {t("keepsakeVoice")}
              </p>
            </div>
          )}
          {content.music && <OurSong music={content.music} meta={content.musicMeta} embedAllowed={!!content.music && musicEmbed[content.music.provider]} variant="keepsake" num={num()} />}
        </div>
      )}

      <div className="sx-close">
        {vintage ? (
          <Suspense
            fallback={
              <span className="sx-close__seal" aria-hidden>
                <WaxSeal />
              </span>
            }
          >
            <VintageSeal postmark={t("postmark")} />
          </Suspense>
        ) : (
          <span className="sx-close__seal" aria-hidden>
            <WaxSeal />
          </span>
        )}
        <p className="sx-close__title">{t("closingTitle")}</p>
        <p className="sx-close__body">{t(linkGift ? "closingBodyOnline" : "closingBody")}</p>
      </div>
    </section>
  );
});
