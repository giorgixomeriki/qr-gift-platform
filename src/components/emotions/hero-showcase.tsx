"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { ArrowsOut } from "@phosphor-icons/react/dist/ssr/ArrowsOut";
import { Play } from "@phosphor-icons/react/dist/ssr/Play";
import { ArrowsClockwise } from "@phosphor-icons/react/dist/ssr/ArrowsClockwise";
import { Iphone } from "@/components/vendor/magicui/iphone";
import { trackFunnel } from "@/lib/analytics-client";
import { rememberLandingDesign } from "@/lib/site/landing-design";
import type { GreetingRenderContent } from "@/components/greeting/greeting-renderer";
import type { EmotionsCopy } from "@/lib/site/emotions";

const PhoneGreeting = dynamic(() => import("./phone-greeting"), { ssr: false });

/** The renderer is laid out at a real phone's CSS size and scaled into the frame, so every world looks exactly as on a phone. */
const SCREEN_W = 390;
const SCREEN_H = 844;

/** Sample media every showcase greeting carries (public/site/media, licences in docs ASSETS.md "Live demo media"). */
export const SAMPLE_VIDEO = "/site/media/video-bouquet-720.mp4";
export const SAMPLE_VOICE = "/site/media/voice-sonnet43.m4a";

type FunnelTheme = "romantic" | "birthday" | "wedding" | "celebration" | "elegant" | "minimal" | "luxury-vintage" | "sakura-dream";

/**
 * The hero's product showcase: a phone running the real recipient renderer
 * on sample content, a selector of every curated design, the way into the
 * full-screen experience (with the Flower Burst film), "Create with this
 * design", and the actual printable QR card (public/site/star/card-*, drawn
 * by the production card template). The renderer loads only once the phone is
 * on screen and the browser is idle; until then a still of the design rests in
 * the frame. No sound or video plays until it is tapped.
 */
export function HeroShowcase({
  copy,
  locale,
  designs,
  design,
  onDesign,
  photoFor,
  createHref,
  onFullscreen,
}: {
  copy: EmotionsCopy;
  locale: "ka" | "en";
  designs: readonly string[];
  design: string;
  onDesign: (id: string) => void;
  photoFor: (id: string) => string | null;
  createHref: string;
  onFullscreen: (id: string) => void;
}) {
  const tt = useTranslations("themes");
  const s = copy.showcase;
  const stageRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const [live, setLive] = useState(false);
  const [scale, setScale] = useState(0);
  const [cardBack, setCardBack] = useState(false);
  const name = tt(`${design}.name`);

  // Mount the real renderer once the phone is visible and the page has settled (never during first paint).
  useEffect(() => {
    const el = stageRef.current;
    if (!el || live) return;
    let idle = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const go = () => setLive(true);
        idle = typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(go, { timeout: 2500 }) : window.setTimeout(go, 1200);
      },
      { rootMargin: "120px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, [live]);

  // Fit the 390 × 844 screen into the frame at whatever size the layout gives it.
  useEffect(() => {
    const el = screenRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => entry && setScale(entry.contentRect.width / SCREEN_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const content: GreetingRenderContent = {
    message: tt(`${design}.sample`),
    photos: photoFor(design) ? [{ id: "sample", url: photoFor(design)! }] : [],
    video: { url: SAMPLE_VIDEO },
    audio: { url: SAMPLE_VOICE },
  };

  function choose(id: string) {
    if (id === design) return;
    onDesign(id);
  }

  function onKeyDown(e: KeyboardEvent, i: number) {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (i + delta + designs.length) % designs.length;
    choose(designs[next]!);
    radios.current[next]?.focus();
  }

  function openNow() {
    trackFunnel({ eventType: "DEMO_OPENED", surface: "emotions", locale, theme: design as FunnelTheme });
    setLive(true);
  }

  return (
    <div className="sx-show" data-testid="hero-showcase">
      <div ref={stageRef} className="sx-show__stage">
        <div className="sx-show__halo" aria-hidden />
        <div className="sx-show__device">
          <span className="sx-show__shadow" aria-hidden />
          <Iphone className="sx-iphone">
            <div
              ref={screenRef}
              className="sx-screen"
              role="region"
              aria-roledescription={s.sample}
              aria-label={s.phone.replace("{name}", name)}
              data-testid="hero-phone"
              data-design={design}
              data-live={live || undefined}
            >
              <div key={design} className="sx-screen__fade">
                {/* A still of the design while the renderer is not mounted yet (and under it while it loads). */}
                <div className="sx-screen__still" aria-hidden>
                  <picture>
                    <source srcSet={`/site/designs/design-${design}-${locale}-720.avif`} type="image/avif" />
                    <img src={`/site/designs/design-${design}-${locale}-720.webp`} width={720} height={901} alt="" decoding="async" fetchPriority="high" />
                  </picture>
                </div>
                {live && scale > 0 ? (
                  <div className="sx-screen__live" style={{ width: SCREEN_W, height: SCREEN_H, transform: `scale(${scale})` }}>
                    <PhoneGreeting
                      themeKey={design}
                      content={content}
                      chrome={
                        <span className="reveal__ghost reveal__ghost--chip sx-screen__chip" aria-hidden>
                          {s.sample}
                        </span>
                      }
                      ending={
                        <a href={createHref} className="emo-btn emo-btn--gold emo-btn--sm" onClick={() => rememberLandingDesign(design)}>
                          {s.createWith}
                          <ArrowRight size={14} weight="bold" aria-hidden />
                        </a>
                      }
                    />
                  </div>
                ) : (
                  <button type="button" className="sx-screen__open" onClick={openNow} data-testid="hero-phone-open">
                    <span className="sx-screen__play" aria-hidden>
                      <Play size={18} weight="fill" />
                    </span>
                    {s.open}
                  </button>
                )}
              </div>
            </div>
          </Iphone>
        </div>

        <button
          type="button"
          className="sx-card"
          data-side={cardBack ? "back" : "front"}
          aria-pressed={cardBack}
          aria-label={`${s.card}. ${s.cardTurn}`}
          onClick={() => setCardBack((b) => !b)}
          data-testid="hero-qr-card"
        >
          <span className="sx-card__inner">
            <img className="sx-card__face" src={`/site/star/card-front-${locale}.svg`} width={500} height={900} alt={s.cardFront} loading="lazy" decoding="async" />
            <span className="sx-card__face sx-card__face--back">
              <img src={`/site/star/card-back-${locale}.svg`} width={500} height={900} alt={s.cardBack} loading="lazy" decoding="async" />
              <span className="sx-card__sample" aria-hidden>
                {s.sample}
              </span>
            </span>
          </span>
          <span className="sx-card__turn" aria-hidden>
            <ArrowsClockwise size={13} weight="bold" />
          </span>
        </button>
      </div>

      <div className="sx-show__panel">
        <p className="sx-show__label" id="sx-designs-label">
          {s.designs}
        </p>
        <div className="sx-thumbs" role="radiogroup" aria-labelledby="sx-designs-label" data-testid="hero-designs">
          {designs.map((id, i) => (
            <button
              key={id}
              ref={(el) => {
                radios.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={id === design}
              tabIndex={id === design ? 0 : -1}
              aria-label={tt(`${id}.name`)}
              className="sx-thumb"
              onClick={() => choose(id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              data-testid={`hero-design-${id}`}
            >
              <picture>
                <source srcSet={`/site/designs/design-${id}-${locale}-400.avif`} type="image/avif" />
                <img src={`/site/designs/design-${id}-${locale}-400.webp`} width={400} height={501} alt="" loading="lazy" decoding="async" />
              </picture>
            </button>
          ))}
        </div>
        <p className="sx-show__name" aria-live="polite">
          <strong>{name}</strong>
          <span>{tt(`${design}.tagline`)}</span>
        </p>
        <div className="sx-show__actions">
          <button type="button" className="sx-btn sx-btn--ghost sx-btn--sm" onClick={() => onFullscreen(design)} data-testid="hero-fullscreen">
            <ArrowsOut size={15} weight="bold" aria-hidden />
            {s.fullscreen}
          </button>
          <a className="sx-btn sx-btn--line sx-btn--sm" href={createHref} onClick={() => rememberLandingDesign(design)} data-testid="hero-create-with">
            {s.createWith}
            <ArrowRight size={15} weight="bold" aria-hidden />
          </a>
        </div>
        <p className="sx-show__card-note">
          <strong>{s.card}</strong> · {s.cardNote}
        </p>
      </div>
    </div>
  );
}
