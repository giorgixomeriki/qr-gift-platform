"use client";

import type { MusicEmbedFlags } from "@/lib/music/flag";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { preload } from "react-dom";
import { ChevronDown, ChevronLeft, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { prefetchMotion } from "@/components/themes/scenes/runtime";
import { PetalDrift } from "@/components/themes/petal-drift";
import { ThemeWorld } from "@/components/themes/theme-world";
import { DesignProvider } from "@/components/themes/design-context";
import { ClosingDrift, EnvelopeOrnament, StudioRoom } from "@/components/themes/studio-art";
import { DEFAULT_DESIGN, openingFilm, designAttrs, designVars, groundIsDark, roomBase, type CustomDesign } from "@/lib/designs/custom-design";
import { TYPE_PAIRS } from "@/lib/templates/vocabulary";
import { Spark } from "@/components/ui/logo";
import { DEFAULT_TEMPLATE_ID, getTemplate, restAssets } from "@/lib/templates/catalog";
import { roomVars } from "@/lib/templates/room";
import { ASSETS, COMPOSITIONS, ROOM_TEXTURE_ASSETS } from "@/lib/templates/vocabulary";
import { getThemeWorld, worldVars } from "@/lib/themes/worlds";
import { tick } from "@/lib/client/haptics";
import { useChromeTint } from "@/lib/client/use-chrome-tint";
import { RevealClosing } from "./reveal-closing";
import { RevealEnvelope } from "./reveal-envelope";
import { VoicePlayer } from "./voice-player";
import { OurSong } from "./our-song";
import type { MusicMeta, MusicRef } from "@/lib/music/link";
import type { EventCountdown } from "@/lib/greetings/countdown";
import { EventCountdownCard } from "@/components/countdown/event-countdown";
import { useGreetingSound } from "@/components/sound/use-greeting-sound";
import { eventsFor, type SoundPlan } from "@/lib/sound/vocabulary";
import "./reveal.css";
import "./reveal-signature.css";
import "./envelope-luxe.css";
import "./media-presentations.css";
import { ClosingScene } from "@/components/themes/closing-scenes";
import { RECOMMENDED_PRESENTATION, WORLD_CLOSING, fontStack, styleVars, type PersonalStyle } from "@/lib/designs/personal-style";

const NO_EMBED: MusicEmbedFlags = { spotify: false, youtube: false };

export type GreetingRenderContent = {
  message: string | null;
  photos: { id: string; url: string }[];
  video: { url: string } | null;
  /** `refresh` re-signs the voice URL (signed URLs expire; the voice beat may come much later). */
  audio: { url: string; refresh?: () => Promise<string | null> } | null;
  /** "Our Song": a validated Spotify/YouTube reference (lib/music/link.ts). Optional: older callers and greetings have none. */
  music?: MusicRef | null;
  /** Provider title/artwork for the song, fetched server-side per view (lib/music/metadata.ts); null = show our own sleeve. */
  musicMeta?: MusicMeta | null;
  /** Celebration Countdown (lib/greetings/countdown.ts): a countdown to another day, its own beat before the ending. */
  countdown?: EventCountdown | null;
  /** Create Your Own (lib/designs/custom-design.ts): the sender's design. Ignored by every other world. */
  design?: CustomDesign | null;
  /** Create Your Own: the uploaded background, a fresh signed URL (private media, like the photos). */
  backdrop?: { url: string } | null;
};

type Beat =
  | { kind: "opening" }
  | { kind: "message" }
  | { kind: "photo"; index: number }
  | { kind: "video" }
  | { kind: "audio" }
  | { kind: "music" }
  | { kind: "countdown" }
  | { kind: "ending" };

/**
 * The envelope opens before the world takes over: the seal gives, the flap
 * folds back and the chosen card rises out (reveal-signature.css; the
 * luxury envelope's 3D turn is in envelope-luxe.css). Short
 * enough to feel like a gesture, not a wait; reduced motion skips it.
 */
const ENVELOPE_OPEN_MS = 1100;
const ENVELOPE_OPEN_REDUCED_MS = 180;
/** If a scene never reports rest (a stalled runtime), the letter still arrives this long after the scene should have ended. */
const REST_GRACE_MS = 1800;
/**
 * A beat ignores Continue/Previous for this long after it arrives. The Open
 * button and Continue share one spot under the thumb: without this, the
 * second tap of a double-tap on Open lands on Continue and skips the message
 * — the one beat the whole greeting exists for. Longer than a double-tap,
 * shorter than any deliberate reading.
 */
const BEAT_GUARD_MS = 450;
/** The ending's controls arrive when its finale comes to rest — or after this long if a finale never reports rest. */
const FINALE_CAP_MS = 5200;

/**
 * The single renderer both Preview and the Recipient Experience use. Never
 * fork it into a "simplified preview": `mode` only changes the chrome around
 * it, never what the recipient sees.
 *
 * The greeting is told inside the template's **world** — the same authored
 * composition the sender chose on Screen #2 (components/themes/), in its own
 * room — so what is picked is what is received:
 *
 * - **Opening:** the world, sealed (its ground, the template's opening line,
 *   a seal in the world's accent). Opening it plays the world's signature
 *   scene with the sender's own message on the card.
 * - **Message:** a message that fits the card is read there. A longer one
 *   (up to 600 characters) keeps its beginning on the card, and once the
 *   scene comes to rest the whole letter rises in the world's paper, ink and
 *   type.
 * - **Photos, video, voice:** one beat each, framed as the composition
 *   frames media (`mediaFrame`: vellum mount, cut-paper slip, deckle mount,
 *   full bleed, inset hairline, plain).
 * - **Ending:** the world returns, the sender's words still on its card, and
 *   closes with its own **finale** (the template's `finale`: evening falls,
 *   paper encore, vellum close, afterglow, gallery doors, full stop), the
 *   template's closing line set in the world's headline. Then replay.
 *
 * Paced as full-screen beats so on a phone each moment has the whole screen
 * and the recipient sets the pace; the world is decorative (aria-hidden), so
 * every word in it is also present as real text. Reduced motion: no scenes,
 * worlds and letters fade in at rest. Content arrives fully resolved (signed
 * URLs generated server-side); this component fetches and authorizes nothing.
 */
export function GreetingRenderer({
  themeKey,
  themeVersion,
  content,
  mode,
  senderControls,
  senderBanner,
  chrome,
  embedded = false,
  onBeatChange,
  onContentPlayed,
  onEndingSettled,
  musicEmbed = NO_EMBED,
  serverNow,
  continuation = false,
  openingInterlude,
  sound,
  referral,
  premium = false,
  afterword,
}: {
  themeKey: string;
  /** The exact template version to render (a sent greeting's frozen version); latest when omitted. */
  themeVersion?: number;
  content: GreetingRenderContent;
  mode: "preview" | "recipient";
  /** Ending-beat-only, Preview mode only — the Activate CTA and its controls. */
  senderControls?: React.ReactNode;
  /**
   * Persistent top banner shown regardless of beat, independent of `mode` —
   * used for the post-activation "this is your own gift" success banner in
   * recipient mode, never for a genuine recipient.
   */
  senderBanner?: React.ReactNode;
  /** Floating top-left control shown on every beat. */
  chrome?: React.ReactNode;
  /** Fill a parent flex container instead of the whole viewport (used inside the Preview layer). */
  embedded?: boolean;
  /** Notified whenever the visible beat changes (Preview uses it to decide which action leads). */
  onBeatChange?: (kind: Beat["kind"]) => void;
  /** Fired at most once per beat visit when the recipient actually plays video/audio. */
  onContentPlayed?: (type: "video" | "audio") => void;
  /** True once the ending's finale has come to rest (the greeting is complete); false on any other beat. */
  onEndingSettled?: (settled: boolean) => void;
  /** SPOTIFY_EMBED_ENABLED, decided server-side; off by default (see lib/music/flag.ts). */
  musicEmbed?: MusicEmbedFlags;
  /** The server's clock when the page rendered (recipient): the countdown beat counts from it, not the device clock. */
  serverNow?: number;
  /** Arrived from the Scheduled Reveal lock screen: the envelope is already in place, so it does not set down again. */
  continuation?: boolean;
  /**
   * Lab only (components/cinematic): a full-screen interlude played over the
   * opening envelope instead of the fixed ENVELOPE_OPEN_MS wait. It calls
   * `reveal` when the letter should start arriving beneath it and `done` when
   * it has gone. Absent (every production caller) = behaviour unchanged.
   */
  openingInterlude?: (controls: { reveal: () => void; done: () => void; pressedAt: number }) => React.ReactNode;
  /**
   * Motion sound design (lib/sound): this greeting's resolved sound plan, decided server-side
   * (MOTION_SOUND_ENABLED, the sender's settings, legacy greetings). Absent/null = no sound, no
   * control, nothing fetched — behaviour unchanged.
   */
  sound?: SoundPlan | null;
  /**
   * Recipient mode only: shown under "Made with" once the ending has settled —
   * the quiet "Create your own gift" link (RECIPIENT_REFERRAL_ENABLED, decided
   * by the page) or the landing demo's call to action. Absent = unchanged.
   */
  referral?: React.ReactNode;
  /**
   * The premium experience (PREMIUM_EXPERIENCE_SINCE, decided server-side per greeting): each world's
   * recommended photo presentation and its cinematic closing scene. Greetings activated before it
   * keep exactly the presentation they were sent with. Absent = unchanged.
   */
  premium?: boolean;
  /** Recipient mode only: shown under the closing once the ending has settled (recipient reactions). Absent = unchanged. */
  afterword?: React.ReactNode;
}) {
  const t = useTranslations("greeting");
  const locale = useLocale();
  const template = (themeVersion !== undefined && getTemplate(themeKey, themeVersion)) || getTemplate(themeKey) || getTemplate(DEFAULT_TEMPLATE_ID)!;
  const world = getThemeWorld(template.id, template.version);
  const composition = COMPOSITIONS[world.composition];
  // Create Your Own: the sender's design dresses the room, envelope, seal and world (same document in preview and for the recipient).
  const studio = world.composition === "studio";
  const design = content.design ?? DEFAULT_DESIGN;
  // The letter can be one of the eight curated worlds, exactly as that theme draws it (its scene, ink and finale).
  const letterTemplate = studio && design.letter.world ? getTemplate(design.letter.world) : undefined;
  const worldKey = letterTemplate?.id ?? template.id;
  const worldVersion = letterTemplate ? letterTemplate.version : template.version;
  const finale = letterTemplate?.spec.finale ?? template.spec.finale;
  // The sender's personal style (any world): type, ink, alignment, signature, photo presentation.
  const personal: PersonalStyle | null = content.design?.style ?? null;
  const letterComposition = letterTemplate?.spec.composition ?? world.composition;
  const frame = personal?.photo ?? (studio ? design.photos.frame : premium ? RECOMMENDED_PRESENTATION[world.composition] : world.mediaFrame);
  const transition = studio ? design.photos.transition : premium ? "dissolve" : null;
  const closingScene = premium && !studio ? WORLD_CLOSING[world.composition] : undefined;

  const beats = useMemo<Beat[]>(() => {
    const list: Beat[] = [{ kind: "opening" }];
    if (content.message) list.push({ kind: "message" });
    content.photos.forEach((_, index) => list.push({ kind: "photo", index }));
    if (content.video) list.push({ kind: "video" });
    if (content.audio) list.push({ kind: "audio" });
    if (content.music) list.push({ kind: "music" });
    if (content.countdown) list.push({ kind: "countdown" });
    list.push({ kind: "ending" });
    return list;
  }, [content]);

  const [beatIndex, setBeatIndex] = useState(0);
  const [pressing, setPressing] = useState(false);
  const [interlude, setInterlude] = useState(false);
  /** Bumped each time the greeting is opened, so the world's scene plays again on replay. */
  const [runId, setRunId] = useState(0);
  /** The message does not fit the card: it is presented as a letter once the world is at rest. */
  const [long, setLong] = useState(false);
  const [atRest, setAtRest] = useState(false);
  /** The ending's finale has come to rest: only then do its controls (replay, the sender's Activate) arrive. */
  const [endingRest, setEndingRest] = useState(false);
  const beat = beats[beatIndex] ?? beats[0]!;
  const playedRef = useRef<Set<string>>(new Set());
  const stageRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef<HTMLElement>(null);
  const beatAtRef = useRef(0);
  const [pressedAt, setPressedAt] = useState(0);
  const reduceMotion = useSyncExternalStore(subscribeReducedMotion, reducedMotion, () => false);
  const ts = useTranslations("greeting.sound");
  const filmVariant = !openingInterlude ? null : studio ? openingFilm(design)?.variant ?? null : "C3";
  const soundEvents = useMemo(
    () =>
      eventsFor({
        composition: letterTemplate?.spec.composition ?? world.composition,
        finale,
        film: filmVariant === "B" ? "stardust" : filmVariant ? "petals" : null,
      }),
    [letterTemplate, world.composition, finale, filmVariant],
  );
  const soundLabels = useMemo(() => ({ name: ts("label"), on: ts("on"), off: ts("off") }), [ts]);
  const greetingSound = useGreetingSound({ plan: sound, rootRef, beat: beat.kind, events: soundEvents, labels: soundLabels });

  // Full screen, the browser around the greeting takes the room's colour.
  useChromeTint(embedded ? null : studio ? roomBase(design) : template.spec.room.base);

  /** Mirrors the guard as `disabled` on Continue/Previous (the ref is the synchronous check). */
  const [guard, setGuard] = useState(false);
  const guarded = () => performance.now() - beatAtRef.current < BEAT_GUARD_MS;
  function advance() {
    if (guarded()) return;
    beatAtRef.current = performance.now();
    setBeatIndex((i) => Math.min(i + 1, beats.length - 1));
  }
  function goBack() {
    if (guarded()) return;
    beatAtRef.current = performance.now();
    setBeatIndex((i) => Math.max(1, i - 1));
  }
  function arrive() {
    setPressing(false);
    setAtRest(false);
    setRunId((n) => n + 1);
    beatAtRef.current = performance.now();
    setBeatIndex((i) => Math.min(i + 1, beats.length - 1));
  }
  function open() {
    if (pressing) return;
    greetingSound.unlock();
    tick();
    setPressing(true);
    if (openingInterlude) {
      // The opening's time limits count from this press, not from when its code-split chunk arrives.
      setPressedAt(performance.now());
      setInterlude(true);
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(arrive, reduce ? ENVELOPE_OPEN_REDUCED_MS : ENVELOPE_OPEN_MS);
  }
  function restart() {
    setInterlude(false);
    playedRef.current = new Set();
    setAtRest(false);
    setBeatIndex(0);
  }
  function notifyPlayed(type: "video" | "audio") {
    const key = `${type}-${beatIndex}`;
    if (playedRef.current.has(key)) return;
    playedRef.current.add(key);
    onContentPlayed?.(type);
  }

  useEffect(() => {
    onBeatChange?.(beat.kind);
  }, [beat.kind, onBeatChange]);

  // Each beat starts its own input guard (see BEAT_GUARD_MS).
  useEffect(() => {
    if (beatIndex === 0) return;
    setGuard(true);
    const timer = window.setTimeout(() => setGuard(false), Math.max(0, BEAT_GUARD_MS - (performance.now() - beatAtRef.current)));
    return () => window.clearTimeout(timer);
  }, [beatIndex]);

  // The ending is complete when its finale rests; never wait longer than the cap.
  const onEnding = beat.kind === "ending";
  useEffect(() => {
    setEndingRest(false);
    if (!onEnding) return;
    const timer = window.setTimeout(() => setEndingRest(true), FINALE_CAP_MS);
    return () => window.clearTimeout(timer);
  }, [onEnding, runId]);
  useEffect(() => {
    onEndingSettled?.(onEnding && endingRest);
  }, [onEnding, endingRest, onEndingSettled]);

  // Move focus to each new beat so keyboard and screen-reader users follow the story.
  useEffect(() => {
    if (beatIndex > 0) stageRef.current?.focus({ preventScroll: true });
  }, [beatIndex]);

  // While the world is sealed, fetch the scene runtime so opening it starts at once.
  useEffect(() => prefetchMotion(), []);

  // Safety: the letter must arrive even if a scene never reports rest.
  const onMessage = beat.kind === "message";
  const sceneMs = letterTemplate ? COMPOSITIONS[letterTemplate.spec.composition].sceneMs : composition.sceneMs;
  useEffect(() => {
    if (!onMessage || atRest) return;
    const timer = window.setTimeout(() => setAtRest(true), sceneMs + REST_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [onMessage, atRest, runId, sceneMs]);

  // The world's rest-state assets. The room's texture and the paper tooth paint at once (the
  // envelope lies on them), so they are preloaded. The world's own artwork only paints once the
  // envelope is opened: it is warmed while the browser is idle, so it neither competes with the
  // first paint nor goes unused for seconds (Chrome warns about such preloads).
  const assets = restAssets(template);
  const roomTextureId = ROOM_TEXTURE_ASSETS[template.spec.room.texture];
  const roomTexture = roomTextureId ? ASSETS[roomTextureId] : null;
  const atOnce = new Set<string>([ASSETS["paper-tooth"].href, ...(roomTexture ? [roomTexture.href] : [])]);
  for (const { asset, high } of assets) {
    if (!atOnce.has(asset.href)) continue;
    preload(asset.href, { as: "image", type: asset.type, ...(high && { fetchPriority: "high" }), ...("crossOrigin" in asset && { crossOrigin: "anonymous" }) });
  }
  const laterHrefs = assets.filter(({ asset }) => !atOnce.has(asset.href)).map(({ asset }) => asset.href).join("|");
  useEffect(() => {
    if (!laterHrefs) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 300));
    const handle = idle(() => {
      for (const href of laterHrefs.split("|")) new Image().src = href;
    });
    return () => (window.cancelIdleCallback ?? window.clearTimeout)(handle as number);
  }, [laterHrefs]);
  const fontFiles = studio ? TYPE_PAIRS[design.letter.font].files : world.fontFiles;
  preload(fontFiles.latin, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  if (locale === "ka") preload(fontFiles.georgian, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  if (personal?.font) preload(fontStack(personal.font).files.latin, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  const letterStyle = styleVars(personal, studio ? undefined : (letterTemplate ?? template).spec.palette.card);
  const roomDark = studio ? groundIsDark(design) : template.spec.room.dark;

  const isOpening = beat.kind === "opening";
  const isEnding = beat.kind === "ending";
  const contentBeats = beats.length - 1; // everything after the opening

  return (
    <DesignProvider design={studio ? design : null} backdropUrl={studio ? content.backdrop?.url : null}>
    <div
      ref={rootRef}
      className={`reveal relative isolate flex w-full flex-col overflow-hidden ${embedded ? "min-h-0 flex-1" : "h-dvh"}`}
      style={{ ...worldVars(world), ...roomVars(template.spec.room), ...(studio && designVars(design)) } as CSSProperties}
      {...(studio && designAttrs(design, !!content.backdrop))}
      data-testid="greeting-renderer"
      data-mode={mode}
      data-beat={beat.kind}
      data-stage={isOpening ? (pressing ? "opening" : "closed") : "open"}
      data-room={roomDark ? "dark" : "light"}
      data-composition={world.composition}
      data-continuation={(continuation && isOpening) || undefined}
    >
      {studio && <StudioRoom />}
      {COMPOSITIONS[world.composition].ambience === "falling-petals" && <PetalDrift />}
      {studio && isEnding && endingRest && <ClosingDrift design={design} />}
      <header className="px-page relative z-20 flex flex-col gap-3 pt-[max(0.875rem,var(--safe-top))]">
        <div className="flex min-h-9 items-center gap-3">
          {chrome}
          {!isOpening && (
            <div className="flex flex-1 gap-1" role="presentation">
              {Array.from({ length: contentBeats }, (_, i) => (
                <span key={i} className="reveal__progress">
                  <span style={{ transform: `scaleX(${i < beatIndex ? 1 : 0})` }} />
                </span>
              ))}
            </div>
          )}
          {greetingSound.toggle}
        </div>
        {senderBanner && (
          <div className="flex justify-center" data-testid="sender-banner">
            {senderBanner}
          </div>
        )}
      </header>

      <div ref={stageRef} tabIndex={-1} className="reveal__stage relative z-10 flex flex-1 flex-col items-center justify-center outline-none" data-ending={isEnding || undefined}>
        {isOpening && (
          // The Signature opening: a sealed stationery envelope lying in the chosen world's room.
          <div className="sx-opening">
            <span className="sx-light" aria-hidden />
            <RevealEnvelope
              state={pressing ? "opening" : "sealed"}
              addressee={t("forYou")}
              onOpen={open}
              ornament={studio ? <EnvelopeOrnament /> : undefined}
            />
          </div>
        )}

        {beat.kind === "message" && content.message && (
          <div key={`message-${runId}`} className="reveal__frame" data-testid="greeting-message-beat" data-reading={(long && atRest) || undefined}>
            <ThemeWorld
              themeKey={worldKey}
              version={worldVersion}
              adaptive={premium}
              message={content.message}
              textStyle={personal}
              active
              onFit={(fits) => setLong(!fits)}
              onRest={() => setAtRest(true)}
              className="reveal__world"
            />
            {long ? (
              atRest && (
                <div className="u-letter contents" style={letterStyle.style as CSSProperties} {...letterStyle.attrs}>
                  <article className="reveal__letter" tabIndex={0} aria-label={t("letterLabel")} data-testid="greeting-letter" data-length={(premium || personal) && content.message.length > 380 ? "long" : undefined}>
                    <Spark className="reveal__letter-mark" />
                    <p>{content.message}</p>
                    {personal?.signature && <p className="u-sign">{personal.signature}</p>}
                  </article>
                </div>
              )
            ) : (
              <p className="sr-only">
                {content.message}
                {personal?.signature ? ` — ${personal.signature}` : ""}
              </p>
            )}
          </div>
        )}

        {beat.kind === "photo" && content.photos[beat.index] && (
          <MediaFrame key={`photo-${beat.index}`} frame={frame} transition={transition} index={beat.index} testId="greeting-photo-beat">
            <Photo url={content.photos[beat.index]!.url} alt={t("photoAlt", { n: beat.index + 1, total: content.photos.length })} />
          </MediaFrame>
        )}

        {beat.kind === "video" && content.video && (
          <MediaFrame key="video" frame={frame} transition={transition} index={0} testId="greeting-video-beat" still>
            <Video url={content.video.url} label={t("videoLabel")} onPlay={() => notifyPlayed("video")} poster={premium} />
          </MediaFrame>
        )}

        {beat.kind === "audio" && content.audio && (
          <div key="audio" className="reveal__audio reveal-enter" data-testid="greeting-audio-beat">
            <p className="reveal__line">{t("listen")}</p>
            <div className="reveal__audio-card">
              <VoicePlayer src={content.audio.url} refreshSrc={content.audio.refresh} durationMs={null} title={t("voiceTitle")} onPlay={() => notifyPlayed("audio")} />
            </div>
          </div>
        )}

        {beat.kind === "music" && content.music && (
          <div key="music" className="reveal__music reveal-enter">
            <OurSong music={content.music} meta={content.musicMeta} embedAllowed={!!content.music && musicEmbed[content.music.provider]} variant="beat" />
          </div>
        )}

        {beat.kind === "countdown" && content.countdown && (
          <div key="countdown" className="reveal__countdown" data-testid="greeting-countdown-beat">
            <EventCountdownCard countdown={content.countdown} serverNow={serverNow} />
          </div>
        )}

        {isEnding && (
          <>
            {/* The world fills the first screen exactly as before the closing arrived, so nothing moves when it does. */}
            <div className="sx-ending-screen relative">
              {closingScene && <ClosingScene key={`scene-${runId}`} kind={closingScene} />}
              <div key={`ending-${runId}`} className="reveal__frame" data-testid="greeting-ending-beat" data-finale={finale}>
                <ThemeWorld
                  themeKey={worldKey}
                  version={worldVersion}
                  adaptive={premium}
                  message={content.message ?? ""}
                  textStyle={personal}
                  finale={finale}
                  active
                  onRest={() => setEndingRest(true)}
                  fit
                  className="reveal__world"
                />
              </div>
              {/* Space for the cue is held from the start, so the world doesn't move when it arrives. */}
              <div className="sx-cue-slot">
                {endingRest && (
                  <button type="button" className="sx-cue" onClick={() => closingRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" })} data-testid="greeting-to-closing">
                    {t("toLetter")}
                    <ChevronDown className="size-4" aria-hidden />
                  </button>
                )}
              </div>
            </div>
            {endingRest && <RevealClosing ref={closingRef} content={content} onPlayed={notifyPlayed} vintage={letterComposition === "keepsake"} musicEmbed={musicEmbed} textStyle={personal} paper={studio ? undefined : (letterTemplate ?? template).spec.palette.card} />}
            {endingRest && mode === "recipient" && afterword}
          </>
        )}
      </div>

      <footer className="relative z-20 pt-2 pr-[max(1.5rem,var(--safe-right))] pb-[max(1.25rem,calc(var(--safe-bottom)+0.75rem))] pl-[max(1.5rem,var(--safe-left))]">
        {isOpening && (
          <div className="mx-auto flex max-w-xs flex-col items-center gap-3">
            <button type="button" onClick={open} disabled={pressing} className="reveal__primary w-full" data-testid="greeting-tap-to-open">
              {t("open")}
            </button>
            <p className="reveal__hint">{t("tapToOpen")}</p>
            {/* Only where the cinematic opening exists, and only when the device asks for reduced motion (never on the server). */}
            {openingInterlude && reduceMotion && <MotionNotice />}
          </div>
        )}
        {!isOpening && !isEnding && (
          <div className="reveal-enter mx-auto flex max-w-sm items-center gap-3">
            {beatIndex > 1 && (
              <button type="button" onClick={goBack} disabled={guard} data-guard={guard || undefined} aria-label={t("previous")} className="reveal__ghost reveal__ghost--square">
                <ChevronLeft className="size-5" aria-hidden />
              </button>
            )}
            <button type="button" onClick={advance} disabled={guard} data-guard={guard || undefined} className="reveal__primary flex-1" data-testid="greeting-continue">
              {t("continue")}
            </button>
          </div>
        )}
        {isEnding && !endingRest && (
          // Holds the footer's height while the finale plays, so the world doesn't shift when the controls arrive.
          <div className="mx-auto min-h-11" aria-hidden />
        )}
        {isEnding && endingRest && (
          <div className="reveal-enter mx-auto flex max-w-sm flex-col items-center gap-3">
            <button type="button" onClick={restart} className="reveal__ghost" data-testid="greeting-replay">
              <RotateCcw className="size-4" aria-hidden />
              {t("replay")}
            </button>
            {mode === "preview" && senderControls}
            {mode === "recipient" && (
              <p className="reveal__hint flex items-center justify-center gap-1.5">
                <Spark className="size-3 text-[var(--sx-accent)]" />
                {t("madeWith")}
              </p>
            )}
            {mode === "recipient" && referral}
          </div>
        )}
      </footer>
      {interlude && openingInterlude?.({ reveal: arrive, done: () => setInterlude(false), pressedAt })}
    </div>
    </DesignProvider>
  );
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** Informational only: the device's reduced-motion setting skips the cinematic opening. Nothing to confirm or change. */
function MotionNotice() {
  const t = useTranslations("greeting");
  return (
    <aside className="sx-motion-note" data-testid="motion-notice" aria-label={t("motionNoticeTitle")}>
      <p className="sx-motion-note__title">{t("motionNoticeTitle")}</p>
      <p className="sx-motion-note__body">{t("motionNoticeBody")}</p>
      <details className="sx-motion-note__more">
        <summary>{t("motionNoticeHow")}</summary>
        <dl>
          <dt>Android</dt>
          <dd>{t("motionNoticeAndroid")}</dd>
          <dt>iPhone</dt>
          <dd>{t("motionNoticeIos")}</dd>
        </dl>
        <p className="sx-motion-note__body">{t("motionNoticeOptional")}</p>
      </details>
    </aside>
  );
}

/** A photo or video, framed the way the world frames media (reveal.css, [data-frame]). */
function MediaFrame({ frame, transition, index, testId, still = false, children }: { frame: string; transition?: string | null; index: number; testId: string; still?: boolean; children: React.ReactNode }) {
  return (
    <div className={`reveal__media ${transition && transition !== "rise" ? "" : "reveal-enter"}`} data-transition={transition ?? undefined} data-testid={testId}>
      <figure className="reveal__mount" data-frame={frame} data-side={still ? undefined : index % 2 === 0 ? "l" : "r"}>
        {children}
      </figure>
    </div>
  );
}

/**
 * The video at its own shape: a portrait phone clip stands as a portrait in
 * the mount instead of a strip inside a black letterbox. Hidden (skeleton
 * held) until its first frame's size is known, so it never jumps from the
 * default 2:1 box to its real proportions; shown anyway after a moment where
 * a browser won't preload metadata.
 */
function Video({ url, label, onPlay, poster = true }: { url: string; label: string; onPlay: () => void; poster?: boolean }) {
  const [ratio, setRatio] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  // Older greetings (premium off) keep the native controls from the first frame.
  const [started, setStarted] = useState(!poster);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <>
      {!(ratio || shown) && <span className="skeleton reveal__photo-skeleton" aria-hidden />}
      <span className="mp-video">
      <video
        ref={videoRef}
        src={`${url}#t=0.1`}
        controls={started}
        preload="metadata"
        playsInline
        onPlay={onPlay}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth && v.videoHeight) setRatio(v.videoWidth / v.videoHeight);
        }}
        aria-label={label}
        className="reveal__video"
        style={ratio ? ({ "--ar": ratio } as CSSProperties) : undefined}
        data-loaded={ratio || shown || undefined}
      />
      {!started && (ratio || shown) && (
        // A poster with the world's play button; the player's own controls appear once it is started (sound only after this tap).
        <button
          type="button"
          className="mp-video__play"
          aria-label={label}
          data-testid="greeting-video-play"
          onClick={() => {
            setStarted(true);
            void videoRef.current?.play().catch(() => undefined);
          }}
        >
          <span>
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden fill="currentColor">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          </span>
        </button>
      )}
      </span>
    </>
  );
}

function Photo({ url, alt }: { url: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded && <span className="skeleton reveal__photo-skeleton" aria-hidden />}
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not eligible for next/image's remote optimizer allowlist */}
      <img src={url} alt={alt} onLoad={() => setLoaded(true)} className="reveal__photo" data-loaded={loaded || undefined} />
    </>
  );
}
