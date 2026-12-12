"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { Play } from "@phosphor-icons/react/dist/ssr/Play";
import { X } from "@phosphor-icons/react/dist/ssr/X";
import { Eye } from "@phosphor-icons/react/dist/ssr/Eye";
import { ShieldCheck } from "@phosphor-icons/react/dist/ssr/ShieldCheck";
import { LockKey } from "@phosphor-icons/react/dist/ssr/LockKey";
import { EnvelopeSimple } from "@phosphor-icons/react/dist/ssr/EnvelopeSimple";
import { Images } from "@phosphor-icons/react/dist/ssr/Images";
import { Microphone } from "@phosphor-icons/react/dist/ssr/Microphone";
import { MusicNotes } from "@phosphor-icons/react/dist/ssr/MusicNotes";
import { LinkSimple } from "@phosphor-icons/react/dist/ssr/LinkSimple";
import { QrCode } from "@phosphor-icons/react/dist/ssr/QrCode";
import { trackFunnel } from "@/lib/analytics-client";
import type { EmotionsCopy, OccasionKey } from "@/lib/site/emotions";
import type { StarPageData } from "@/lib/site/star-page";
import { rememberLandingDesign } from "@/lib/site/landing-design";
import { StardustTrail } from "./stardust-trail";
import { HeroShowcase, SAMPLE_VIDEO, SAMPLE_VOICE } from "./hero-showcase";

/** Create Your Own (lib/templates CUSTOM_TEMPLATE_ID), kept literal so the landing bundle skips the template catalog. */
const CUSTOM_TEMPLATE_ID = "create-your-own";

const DemoGreeting = dynamic(() => import("./demo-greeting"), { ssr: false });

/** The hero's six "what it can hold" lines, in copy order. */
const FEATURE_ICONS = [EnvelopeSimple, Images, Microphone, MusicNotes, LinkSimple, QrCode];

type Locale = "ka" | "en";
type Theme = "romantic" | "birthday" | "wedding" | "celebration" | "elegant" | "minimal" | "luxury-vintage" | "sakura-dream";
/** `showcase`: opened from the hero phone — the Flower Burst film and the sample video and voice, like the phone itself. */
type Demo = { theme: string; occasion: OccasionKey; message?: string; showcase?: boolean };

/** "in lari" etc. for the Georgian charge note. */
const KA_CURRENCY_IN: Record<string, string> = { GEL: "ლარში", USD: "აშშ დოლარში", EUR: "ევროში" };

export type SeasonHero = { eyebrow: string; title: string; lead: string; faq: { q: string; a: string }[] };

/**
 * Starlight: a fixed, composed set of glints (not random particles), placed
 * along the Milky Way and around the envelope; each twinkles slowly on its own
 * rhythm. Positions are % of the hero; size in px; delay/duration in s.
 */
const GLINTS: { x: number; y: number; s: number; d: number; t: number; m?: boolean }[] = [
  { x: 8, y: 18, s: 10, d: 0.2, t: 5.5, m: true },
  { x: 21, y: 34, s: 7, d: 1.8, t: 6.5 },
  { x: 33, y: 12, s: 12, d: 3.1, t: 7, m: true },
  { x: 46, y: 26, s: 6, d: 0.9, t: 5 },
  { x: 57, y: 9, s: 9, d: 2.4, t: 6, m: true },
  { x: 64, y: 31, s: 14, d: 4.0, t: 7.5 },
  { x: 72, y: 15, s: 8, d: 1.2, t: 5.8, m: true },
  { x: 83, y: 24, s: 11, d: 3.6, t: 6.8 },
  { x: 91, y: 11, s: 7, d: 0.5, t: 5.2, m: true },
  { x: 88, y: 58, s: 9, d: 2.9, t: 6.2 },
  { x: 59, y: 66, s: 7, d: 4.6, t: 7.2 },
  { x: 14, y: 62, s: 8, d: 1.5, t: 6.4, m: true },
  { x: 40, y: 48, s: 6, d: 3.3, t: 5.6 },
  { x: 95, y: 40, s: 12, d: 5.1, t: 7.8, m: true },
];

/**
 * "Send someone a star" — the cinematic landing (direction B). A night sky
 * painted for QR STARR (public/site/star/sky-*), a composed set of glints and
 * gentle pointer parallax; the photographic envelope opens into a real greeting.
 * Then the real product in three steps, a playable gallery of every design,
 * the seasonal experiences, the price and the reassurances. Every create link
 * goes to the existing /gift page; nothing here buys or stores anything.
 */
export function EmotionsLanding({ copy, data, season, defaultOccasion }: { copy: EmotionsCopy; data: StarPageData; season?: SeasonHero; defaultOccasion?: OccasionKey }) {
  const tt = useTranslations("themes");
  const { locale, createHref, price, occasions, links, gallery } = data;
  const [occasion, setOccasion] = useState<OccasionKey | null>(defaultOccasion ?? null);
  const [demo, setDemo] = useState<Demo | null>(null);
  const heroRef = useRef<HTMLElement>(null);
  const chosen = occasions.find((o) => o.key === occasion) ?? null;
  const [design, setDesign] = useState<string>(season ? "elegant" : "romantic");
  /** Set once the visitor picks a design in the showcase: the hero's main CTA then carries it to the editor. */
  const [picked, setPicked] = useState(false);

  useEffect(() => {
    trackFunnel({ eventType: "LANDING_VIEWED", surface: "emotions", locale });
  }, [locale]);

  // Pointer parallax (fine pointers only, never with reduced motion): one rAF per frame, two CSS variables.
  useEffect(() => {
    const el = heroRef.current;
    if (!el || !matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        el.style.setProperty("--my", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      });
    };
    el.addEventListener("pointermove", onMove);
    return () => {
      el.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  const openDemo = useCallback(
    (d: Demo) => {
      trackFunnel({ eventType: "DEMO_OPENED", surface: "emotions", locale, occasion: d.occasion, theme: d.theme as Theme });
      setDemo(d);
    },
    [locale],
  );

  const priceLine = price ? copy.hero.priceLine.replace("{price}", price.label) : copy.hero.priceUnavailable;
  const demoOccasion = occasions.find((o) => o.key === demo?.occasion);
  const occasionOf = (id: string): OccasionKey => (season ? "newyear" : (occasions.find((o) => o.themes[0] === id) ?? occasions.find((o) => o.themes.includes(id)))?.key ?? "love");
  const photoFor = (id: string) => occasions.find((o) => o.key === occasionOf(id))?.photo || null;
  const playHero = (id: string = design) => openDemo({ theme: id, occasion: occasionOf(id), message: tt(`${id}.sample`), showcase: true });
  const faq = season ? [...season.faq, ...copy.faq.items] : copy.faq.items;
  const shown = chosen ? gallery.filter((id) => chosen.themes.includes(id)) : gallery;
  const occasionFor = (id: string): OccasionKey => occasions.find((o) => o.themes[0] === id)?.key ?? chosen?.key ?? "love";

  return (
    <div className="emo sx" data-testid="emotions-landing">
      <StardustTrail />
      <section ref={heroRef} className="sx-hero" aria-labelledby="emo-title">
        <div className="sx-sky" aria-hidden>
          <picture>
            <source media="(max-width: 767px)" srcSet="/site/star/sky-mobile.avif" type="image/avif" />
            <source media="(max-width: 767px)" srcSet="/site/star/sky-mobile.webp" type="image/webp" />
            <source srcSet="/site/star/sky-desktop.avif" type="image/avif" />
            <img src="/site/star/sky-desktop.webp" alt="" width={2400} height={1400} decoding="async" />
          </picture>
        </div>
        <div className="sx-glints" aria-hidden>
          {GLINTS.map((g, i) => (
            <span
              key={i}
              className={`sx-glint${g.m ? " sx-glint--m" : ""}`}
              style={{ left: `${g.x}%`, top: `${g.y}%`, width: g.s, height: g.s, animationDelay: `${g.d}s`, animationDuration: `${g.t}s` }}
            />
          ))}
        </div>
        <div className="sx-hero__copy">
          <p className="emo-eyebrow">{season?.eyebrow ?? copy.hero.eyebrow}</p>
          <h1 id="emo-title" className="sx-title">
            {season?.title ?? copy.hero.title}
          </h1>
          <p className="sx-lead">{season?.lead ?? copy.hero.lead}</p>
          <ul className="sx-feats" aria-label={copy.hero.featuresLabel} data-testid="hero-features">
            {copy.hero.features.map((f, i) => {
              const Icon = FEATURE_ICONS[i] ?? EnvelopeSimple;
              return (
                <li key={f}>
                  <Icon size={18} weight="light" aria-hidden />
                  {f}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="sx-hero__visual">
          <HeroShowcase
            copy={copy}
            locale={locale}
            designs={gallery}
            design={design}
            onDesign={(id) => {
              setDesign(id);
              setPicked(true);
            }}
            photoFor={photoFor}
            createHref={createHref}
            onFullscreen={playHero}
          />
        </div>
        <div className="sx-hero__actions">
          <div className="sx-ctas">
            <a className="sx-btn sx-btn--gold" href={createHref} data-testid="emotions-create" onClick={() => picked && rememberLandingDesign(design)}>
              {copy.hero.create}
              <ArrowRight size={17} weight="bold" aria-hidden />
            </a>
            <button type="button" className="sx-btn sx-btn--ghost" onClick={() => playHero()} data-testid="emotions-demo">
              <Play size={15} weight="fill" aria-hidden />
              {copy.hero.demo}
            </button>
          </div>
          <p className="sx-price sx-price--hero" data-testid="emotions-price" data-currency={price?.currency}>
            {price ? copy.hero.priceOnce.replace("{price}", price.label) : copy.hero.priceUnavailable}
          </p>
          <ul className="sx-badges">
            {copy.hero.badges.map((b) => (
              <li key={b}>{b.replace("{count}", String(gallery.length))}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sx-section sx-steps-section" aria-labelledby="emo-steps">
        <h2 id="emo-steps" className="sx-h2">
          {copy.steps.title}
        </h2>
        <ol className="sx-steps">
          {copy.steps.items.map((s, i) => (
            <li key={s.title} className="sx-step">
              <div className="sx-phone">
                <picture>
                  <source srcSet={`/site/star/step-${["create", "pay", "send"][i]}-${locale}.avif`} type="image/avif" />
                  <img src={`/site/star/step-${["create", "pay", "send"][i]}-${locale}.webp`} width={600} height={800} alt={copy.steps.alts[i]} loading="lazy" decoding="async" />
                </picture>
              </div>
              <div className="sx-step__text">
                <span className="sx-step__n" aria-hidden>
                  {i + 1}
                </span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="sx-section sx-gallery-section" aria-labelledby="emo-gallery">
        <div className="sx-head">
          <h2 id="emo-gallery" className="sx-h2">
            {copy.gallery.title}
          </h2>
          <p className="sx-sub">{copy.gallery.lead}</p>
        </div>
        <div className="sx-chips" role="radiogroup" aria-label={copy.occasions.title}>
          <button type="button" role="radio" aria-checked={occasion === null} className="sx-chip" onClick={() => setOccasion(null)} data-testid="emotions-occasion-all">
            {copy.gallery.all}
          </button>
          {occasions.map((o) => (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={occasion === o.key}
              className="sx-chip"
              onClick={() => setOccasion(occasion === o.key ? null : o.key)}
              data-testid={`emotions-occasion-${o.key}`}
            >
              {copy.occasions.labels[o.key]}
            </button>
          ))}
        </div>
        <ul className="sx-gallery" aria-live="polite" data-testid="emotions-suggestions">
          {shown.map((id) => (
            <li key={id}>
              <button type="button" className="sx-design" onClick={() => openDemo({ theme: id, occasion: occasionFor(id), message: tt(`${id}.sample`) })} data-testid={`emotions-design-${id}`}>
                <span className="sx-design__art">
                  <picture>
                    <source srcSet={`/site/designs/design-${id}-${locale}-400.avif`} type="image/avif" />
                    <img src={`/site/designs/design-${id}-${locale}-400.webp`} width={400} height={501} alt="" loading="lazy" decoding="async" />
                  </picture>
                  <span className="sx-design__play" aria-hidden>
                    <Play size={13} weight="fill" />
                  </span>
                </span>
                <span className="sx-design__name">{tt(`${id}.name`)}</span>
                <span className="sx-design__tag">{tt(`${id}.tagline`)}</span>
                <span className="sr-only">{copy.gallery.play}</span>
              </button>
            </li>
          ))}
          {occasion === null && (
            <li>
              <a href={createHref} className="sx-design sx-design--custom" onClick={() => rememberLandingDesign(CUSTOM_TEMPLATE_ID)} data-testid="emotions-design-create-your-own">
                <span className="sx-design__art">
                  <picture>
                    <source srcSet={`/site/designs/design-create-your-own-${locale}-400.avif`} type="image/avif" />
                    <img src={`/site/designs/design-create-your-own-${locale}-400.webp`} width={400} height={501} alt="" loading="lazy" decoding="async" />
                  </picture>
                  <span className="sx-design__badge">{copy.gallery.custom.badge}</span>
                </span>
                <span className="sx-design__name">{tt(`${CUSTOM_TEMPLATE_ID}.name`)}</span>
                <span className="sx-design__tag">{tt(`${CUSTOM_TEMPLATE_ID}.tagline`)}</span>
                <span className="sx-design__cta">
                  {copy.gallery.custom.cta} <ArrowRight size={14} weight="bold" aria-hidden />
                </span>
              </a>
            </li>
          )}
        </ul>
      </section>

      {!season && (
        <section className="sx-section sx-seasons-section" aria-labelledby="emo-seasonal">
          <div className="sx-head">
            <h2 id="emo-seasonal" className="sx-h2">
              {copy.seasonal.title}
            </h2>
            <p className="sx-sub">{copy.seasonal.lead}</p>
          </div>
          <div className="sx-seasons">
            {(["christmas", "newyear"] as const).map((k) => (
              <a key={k} href={links[k]} className={`sx-season sx-season--${k}`} data-testid={k === "christmas" ? "emotions-christmas" : "emotions-newyear"}>
                <picture className="sx-season__photo">
                  <source srcSet={`/site/star/season-${k}.avif`} type="image/avif" />
                  <img src={`/site/star/season-${k}.webp`} alt="" loading="lazy" decoding="async" />
                </picture>
                <span className="sx-season__card" aria-hidden>
                  <img src={`/site/designs/design-${k === "christmas" ? "luxury-vintage" : "celebration"}-${locale}-400.webp`} width={400} height={501} alt="" loading="lazy" decoding="async" />
                </span>
                <span className="sx-season__text">
                  <span className="sx-season__title">{copy.seasonCards[k].title}</span>
                  <span className="sx-season__body">{copy.seasonCards[k].body}</span>
                  <span className="sx-season__cta">
                    {copy.seasonCards[k].cta}
                    <ArrowRight size={15} weight="bold" aria-hidden />
                  </span>
                </span>
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="sx-section" aria-labelledby="emo-pricing">
        <div className="sx-offer" data-testid="emotions-pricing">
          <div className="sx-offer__price">
            <h2 id="emo-pricing" className="sx-offer__title">
              {copy.pricing.title}
            </h2>
            {price && (
              <p className="sx-bigprice">
                <span data-testid="intl-price-amount">{price.label}</span>
                <small>{copy.pricing.perGreeting}</small>
              </p>
            )}
            <a className="sx-btn sx-btn--gold" href={createHref}>
              {copy.hero.create}
              <ArrowRight size={17} weight="bold" aria-hidden />
            </a>
            {price && <p className="sx-fine">{copy.pricing.charged.replace("{currency}", locale === "ka" ? (KA_CURRENCY_IN[price.currency] ?? price.currency) : price.currency)}</p>}
          </div>
          <ul className="sx-included">
            {copy.pricing.included.map((t) => (
              <li key={t}>{t}</li>
            ))}
            <li className="sx-included__link">
              <a className="emo-link" href={links.refunds}>
                {copy.pricing.policies}
              </a>
            </li>
          </ul>
        </div>
        <div className="sx-trust" data-testid="emotions-trust">
          <h2 className="sr-only">{copy.trust.title}</h2>
          <ul>
            {copy.trust.items.map((t, i) => {
              const Icon = [Eye, ShieldCheck, LockKey][i] ?? Eye;
              return (
                <li key={t.title}>
                  <Icon size={22} weight="light" aria-hidden />
                  <span>
                    <strong>{t.title}</strong>
                    {t.body}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="sx-fine sx-trust__who">
            {data.operator && <>{copy.trust.operator.replace("{name}", data.operator)} </>}
            {data.supportEmail && (
              <>
                {copy.trust.support.split("{email}")[0]}
                <a className="emo-link" href={`mailto:${data.supportEmail}`}>
                  {data.supportEmail}
                </a>
                {copy.trust.support.split("{email}")[1]}{" "}
              </>
            )}
            <a className="emo-link" href={links.contact}>
              {copy.trust.contact}
            </a>
          </p>
        </div>
      </section>

      <section className="sx-section sx-section--narrow" aria-labelledby="emo-faq">
        <h2 id="emo-faq" className="sx-h2">
          {copy.faq.title}
        </h2>
        <div className="emo-faq sx-faq">
          {faq.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="sx-closing" aria-labelledby="emo-closing">
        <img className="sx-closing__seal" src="/customer/envelope/photo/seal.webp" width={400} height={400} alt="" loading="lazy" decoding="async" aria-hidden />
        <h2 id="emo-closing" className="sx-h2">
          {copy.closing.title}
        </h2>
        <a className="sx-btn sx-btn--gold" href={createHref}>
          {copy.closing.create}
          <ArrowRight size={17} weight="bold" aria-hidden />
        </a>
        <p className="sx-price">{priceLine}</p>
        <p className="sx-partners">
          {copy.partners.body}{" "}
          <a className="emo-link" href={links.partners} data-testid="emotions-partners">
            {copy.partners.link}
          </a>
        </p>
      </section>

      {demo && (
        <DemoLayer
          copy={copy}
          locale={locale}
          createHref={createHref}
          theme={demo.theme}
          message={demo.message ?? copy.samples[demo.occasion]}
          photo={demoOccasion?.photo || null}
          showcase={!!demo.showcase}
          onClose={() => setDemo(null)}
        />
      )}
    </div>
  );
}

function DemoLayer({
  copy,
  locale,
  createHref,
  theme,
  message,
  photo,
  showcase,
  onClose,
}: {
  copy: EmotionsCopy;
  locale: Locale;
  createHref: string;
  theme: string;
  message: string;
  photo: string | null;
  showcase: boolean;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<Element | null>(null);

  // Back (phone gesture or browser) closes the demo instead of leaving the page.
  useEffect(() => {
    returnFocus.current = document.activeElement;
    history.pushState({ emoDemo: true }, "");
    const onPop = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") history.back();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = overflow;
      (returnFocus.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="emo-demo" role="dialog" aria-modal="true" aria-label={copy.hero.demo} data-testid="emotions-demo-layer">
      <DemoGreeting
        themeKey={theme}
        message={message}
        photo={photo}
        {...(showcase && { film: "F" as const, palette: theme === "sakura-dream" ? ("sakura" as const) : ("roses" as const), video: SAMPLE_VIDEO, audio: SAMPLE_VOICE })}
        ending={
          <div className="emo-demo__end" data-testid="emotions-demo-end">
            <span>{copy.demo.sampleNote}</span>
            <a
              href={createHref}
              className="emo-btn emo-btn--gold emo-btn--sm"
              onClick={() => {
                rememberLandingDesign(theme);
                trackFunnel({ eventType: "REFERRAL_CLICKED", surface: "demo", locale });
              }}
            >
              {copy.demo.createOwn}
              <ArrowRight size={14} weight="bold" aria-hidden />
            </a>
          </div>
        }
        chrome={
          <button ref={closeRef} type="button" className="reveal__ghost reveal__ghost--chip" onClick={() => history.back()} aria-label={copy.demo.close} data-testid="emotions-demo-close">
            <X size={16} weight="bold" aria-hidden />
          </button>
        }
      />
    </div>
  );
}
