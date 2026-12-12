"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { PersonalStylePanel } from "./personal-style-panel";
import { useTranslations } from "next-intl";
import * as Dialog from "@radix-ui/react-dialog";
import * as Slider from "@radix-ui/react-slider";
import { HexColorInput, HexColorPicker } from "react-colorful";
import Cropper, { type Area } from "react-easy-crop";
import "react-easy-crop/react-easy-crop.css";
import { Sparkle } from "@phosphor-icons/react/dist/csr/Sparkle";
import { Image as ImageIcon } from "@phosphor-icons/react/dist/csr/Image";
import { Envelope } from "@phosphor-icons/react/dist/csr/Envelope";
import { Seal } from "@phosphor-icons/react/dist/csr/Seal";
import { Scroll } from "@phosphor-icons/react/dist/csr/Scroll";
import { Butterfly } from "@phosphor-icons/react/dist/csr/Butterfly";
import { Images } from "@phosphor-icons/react/dist/csr/Images";
import { MusicNotes } from "@phosphor-icons/react/dist/csr/MusicNotes";
import { MoonStars } from "@phosphor-icons/react/dist/csr/MoonStars";
import { ArrowCounterClockwise } from "@phosphor-icons/react/dist/csr/ArrowCounterClockwise";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretDown } from "@phosphor-icons/react/dist/csr/CaretDown";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { ArrowsOutSimple } from "@phosphor-icons/react/dist/csr/ArrowsOutSimple";
import { UploadSimple } from "@phosphor-icons/react/dist/csr/UploadSimple";
import { Crop } from "@phosphor-icons/react/dist/csr/Crop";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { Palette } from "@phosphor-icons/react/dist/csr/Palette";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { SealedEnvelope } from "@/components/signature/chrome";
import { DesignProvider, useStudioProps } from "@/components/themes/design-context";
import { DesignDrift, DesignSeal, EnvelopeOrnament, StudioRoom } from "@/components/themes/studio-art";
import { ThemeWorld } from "@/components/themes/theme-world";
import { useC3Opening } from "@/components/cinematic/c3-opening";
import { FLOWER_ATLAS } from "@/components/cinematic/flower-atlas";
import { tick } from "@/lib/client/haptics";
import { CUSTOM_TEMPLATE_ID } from "@/lib/templates/catalog";
import { TYPE_PAIRS } from "@/lib/templates/vocabulary";
import {
  ARTWORK_IDS,
  BACKGROUND_KINDS,
  CLOSING_ATMOSPHERES,
  DEFAULT_DESIGN,
  DESIGN_FONTS,
  DESIGN_PRESETS,
  designAttrs,
  designVars,
  GRADIENT_IDS,
  GRADIENTS,
  legibleInk,
  MUSIC_SKINS,
  openingFilm,
  LETTER_WORLDS,
  PAPER_BASE,
  PAPER_BORDERS,
  PAPER_STOCKS,
  PRESET_IDS,
  resetSection,
  SCENE_IDS,
  SEAL_FINISHES,
  TEXTURE_IDS,
  type CustomDesign,
  type DesignSection,
} from "@/lib/designs/custom-design";
import { BACKGROUND_STYLES, CLOSING_STYLES, ENVELOPE_STYLES, LETTER_STYLES, PHOTO_STYLES, SEAL_STYLES, styleMatches, type StudioStyle } from "@/lib/designs/studio-styles";
import { GreetingRenderer, type GreetingRenderContent } from "./greeting-renderer";
import { OurSong } from "./our-song";
import type { MusicRef } from "@/lib/music/link";
import type { MusicEmbedFlags } from "@/lib/music/flag";
import { getTemplate } from "@/lib/templates/catalog";
import { StudioSound } from "./studio-sound";
import { eventsFor, resolveSoundPlan } from "@/lib/sound/vocabulary";
import "./design-studio.css";

/**
 * The Design Studio — "Create Your Own" (docs/design/CREATE-YOUR-OWN.md).
 *
 * A curated studio, not a configuration panel: the live preview of the
 * sender's world, then the design's nine parts as a 3 × 3 grid of category
 * cards (each with a live thumbnail of its current choice). A category opens
 * as a gallery of ready-made, realistic styles — one tap sets a complete,
 * coherent look — with the fine controls folded away under "Refine details".
 * Every change shows at once (the preview renders the recipient's own
 * components through the same DesignProvider) and is saved automatically
 * once edits settle. "Watch it open" plays the real renderer full screen.
 *
 * Persistence is injected (`save`, `uploadBackdrop`, `removeBackdrop`) so the
 * same Studio runs in the sender flow (server actions, private media) and in
 * the lab demo (in memory).
 */

const SAVE_MS = 700;
const NO_EMBED: MusicEmbedFlags = { spotify: false, youtube: false };
/** Which template draws the letter: one of the eight worlds, or the sender's own stationery. */
const letterKey = (d: CustomDesign) => d.letter.world ?? CUSTOM_TEMPLATE_ID;
type SaveState = "idle" | "saving" | "saved" | "error";
export type Backdrop = { contentId: string | null; url: string } | null;

const CATEGORIES = [
  { id: "inspiration", Icon: Sparkle },
  { id: "background", Icon: ImageIcon },
  { id: "envelope", Icon: Envelope },
  { id: "seal", Icon: Seal },
  { id: "letter", Icon: Scroll },
  { id: "opening", Icon: Butterfly },
  { id: "photos", Icon: Images },
  { id: "music", Icon: MusicNotes },
  { id: "closing", Icon: MoonStars },
] as const;
type TabId = (typeof CATEGORIES)[number]["id"];
const SECTION_OF: Record<TabId, DesignSection | null> = {
  inspiration: null,
  background: "background",
  envelope: "envelope",
  seal: "seal",
  letter: "letter",
  opening: "opening",
  photos: "photos",
  music: "music",
  closing: "closing",
};

/** Envelope papers offered: the photographed envelope as-is (embossed / plain) or in a real paper finish. */
const REAL_MATERIALS = ["embossed", "cotton", "kraft", "satin", "velvet"] as const;
/** Openings offered: the production films only (components/cinematic). */
const REAL_EFFECTS = ["roses", "flowers", "flowers-violet", "sakura", "gold", "none"] as const;
/** Closing particles offered: production assets only (custom-design.ts closingDrift). */
const REAL_DRIFTS = ["petals", "flower-burst", "rising-lights", "still"] as const;
/** The cinematic closing scenes (closing-scenes.tsx), offered while PERSONAL_STYLE_ENABLED is on. */
const SCENE_DRIFTS = ["rose-heart", "butterflies", "balloons", "fireworks", "light-trails", "antique-light", "soft-light"] as const;

const STEP_IDS = CATEGORIES.map((c) => c.id) as TabId[];
const isStep = (v: string | null): v is TabId => !!v && (STEP_IDS as string[]).includes(v);
/** The step to open: the one in the URL (a refresh), else the first. */
function initialStep(): TabId {
  if (typeof window === "undefined") return "inspiration";
  const part = new URLSearchParams(window.location.search).get("part");
  return isStep(part) ? part : "inspiration";
}
const VISITED_KEY = "qrs:design-steps";
function readVisited(): TabId[] {
  try {
    return (JSON.parse(window.sessionStorage.getItem(VISITED_KEY) ?? "[]") as string[]).filter(isStep);
  } catch {
    return [];
  }
}
function writeVisited(v: Set<TabId>) {
  try {
    window.sessionStorage.setItem(VISITED_KEY, JSON.stringify([...v]));
  } catch {
    /* a convenience only */
  }
}
/** The part of the design a step edits (Ideas: the whole design). */
function sectionValue(d: CustomDesign, step: TabId): unknown {
  const sec = SECTION_OF[step];
  return sec ? d[sec] : d;
}

const PALETTES = {
  ground: ["#3a1424", "#5a1428", "#1a2550", "#0f2a24", "#1b1b1f", "#efe6d6", "#f0c8cc", "#e8d6b4"],
  ground2: ["#a5506a", "#c9a45c", "#f3c9d3", "#6a7fd0", "#2f5a4c", "#f2b5c2", "#ddc9a3", "#ffffff"],
  envelope: ["#f3ead9", "#efe5d3", "#c9a27a", "#f2d3d6", "#ecdcc0", "#5a1428", "#1b2340", "#3a3a3e"],
  seal: ["#7a1f35", "#9b1c2c", "#c9a45c", "#a9adb5", "#e9e0cf", "#2f5a4c", "#1b2340", "#3a0f1a"],
  ink: ["#3a1f28", "#43232c", "#2b2541", "#2f2a1f", "#1d2a26", "#4a1f2b", "#1a1a1a", "#f3e6c4"],
};

const ART_THUMB: Partial<Record<(typeof ARTWORK_IDS)[number], { src: string; mask?: boolean }>> = {
  "sakura-bough": { src: "/customer/sakura/sprig-520.webp" },
  "redoute-rose": { src: "/customer/vintage/redoute-rose-720.webp" },
  "olive-branch": { src: "/customer/engravings/olive-branch-640.webp", mask: true },
  honeysuckle: { src: "/customer/engravings/honeysuckle-440.webp", mask: true },
  "vine-frame": { src: "/customer/vintage/linotype-vine-h.webp", mask: true },
  "garden-rose": { src: "/customer/romantic/rose-360.webp" },
  "white-rose": { src: "/customer/wedding/rose-360.webp" },
  eucalyptus: { src: "/customer/elegant/eucalyptus-342.webp" },
  balloons: { src: "/customer/birthday/balloons-440.webp" },
};
const FX_ATLAS: Record<string, string> = {
  roses: "/customer/cinematic/petals-1024.webp",
  petals: "/customer/cinematic/petals-1024.webp",
  sakura: "/customer/cinematic/petals-sakura-1024.webp",
};
/** A real photograph to show the photo styles on before the sender has added their own (Unsplash License). */
const SAMPLE_PHOTO = "/site/photos/bouquet-garden-480.webp";
const BG_GROUPS = ["floral", "painted", "glow", "night", "interior", "fabric", "paper", "neutral"] as const;


export function DesignStudio({
  design,
  onChange,
  backdrop,
  onBackdropChange,
  content,
  save,
  uploadBackdrop,
  removeBackdrop,
  onContinue,
  musicEmbed = NO_EMBED,
  motionSound = false,
  personalStyle = false,
}: {
  /** PERSONAL_STYLE_ENABLED (server): premium frames, closing scenes and the letter's typography. */
  personalStyle?: boolean;
  /** MOTION_SOUND_ENABLED (server): show the sound settings and play them in "Watch it open". */
  motionSound?: boolean;
  /** The server's music embed flags (lib/music/flag.ts): the same Our Song player the eight themes use. */
  musicEmbed?: MusicEmbedFlags;
  design: CustomDesign;
  onChange: (next: CustomDesign) => void;
  backdrop: Backdrop;
  onBackdropChange: (next: Backdrop) => void;
  /** The greeting as it stands (message, photos, music…) — the preview and "Watch" show the sender's own. */
  content: GreetingRenderContent;
  save: (d: CustomDesign) => Promise<boolean>;
  uploadBackdrop: (file: File, onProgress: (f: number) => void) => Promise<Backdrop>;
  removeBackdrop: (b: NonNullable<Backdrop>) => Promise<void>;
  onContinue: () => void;
}) {
  const t = useTranslations("wizard.design");
  const tt = useTranslations("themes");
  /** The step being designed. Kept in the URL (?part=) so a refresh returns to it. */
  const [tab, setTabState] = useState<TabId>("inspiration");
  /** Steps the sender has already been through (a check on their chip). */
  const [visited, setVisited] = useState<Set<TabId>>(() => new Set());
  /** The section as it was when this step opened: unchanged = "Skip", changed = "Next". */
  const [enteredWith, setEnteredWith] = useState(() => JSON.stringify(sectionValue(design, "inspiration")));
  // After hydration (server and first client render agree on the first step): restore the step and progress of this session.
  useEffect(() => {
    const step = initialStep();
    setVisited(new Set(readVisited()));
    if (step !== "inspiration") {
      setTabState(step);
      setEnteredWith(JSON.stringify(sectionValue(design, step)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [status, setStatus] = useState<SaveState>("idle");
  const [watching, setWatching] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const timerRef = useRef(0);
  const pendingRef = useRef<CustomDesign | null>(null);
  const firstRef = useRef(true);
  const headRef = useRef<HTMLHeadingElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const firstStepRef = useRef(true);

  const runSave = useCallback(
    async (d: CustomDesign) => {
      pendingRef.current = null;
      setStatus("saving");
      const ok = await save(d).catch(() => false);
      setStatus(ok ? "saved" : "error");
      return ok;
    },
    [save],
  );

  // Autosave: once edits settle, the design reaches the server (the device keeps a copy meanwhile — see the wizard).
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    pendingRef.current = design;
    setStatus("saving");
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => void runSave(design), SAVE_MS);
    return () => window.clearTimeout(timerRef.current);
  }, [design, runSave]);

  /**
   * Go to a step. The URL is replaced, not pushed: the browser's Back leaves
   * the Studio for the previous screen (the design is already saved), so it
   * never walks through nine history entries or loses anything.
   */
  const goTo = useCallback(
    (next: TabId) => {
      tick();
      setVisited((v) => {
        const n = new Set(v).add(tab);
        writeVisited(n);
        return n;
      });
      setEnteredWith(JSON.stringify(sectionValue(design, next)));
      setTabState(next);
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("part", next);
        window.history.replaceState(window.history.state, "", url);
      } catch {
        /* the step stays in memory */
      }
    },
    [tab, design],
  );

  // A new step: its chip slides into view, the page returns to the top, focus moves to the step's title.
  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>(`[data-step="${tab}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (firstStepRef.current) {
      firstStepRef.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    headRef.current?.focus({ preventScroll: true });
  }, [tab]);

  async function handleContinue() {
    window.clearTimeout(timerRef.current);
    if (pendingRef.current) await runSave(pendingRef.current);
    onContinue();
  }

  const set = useCallback(
    <S extends DesignSection>(section: S, patch: Partial<CustomDesign[S]>) => {
      tick();
      onChange({ ...design, [section]: { ...design[section], ...patch } });
    },
    [design, onChange],
  );

  const vars = useMemo(() => designVars(design) as CSSProperties, [design]);
  const attrs = useMemo(() => designAttrs(design, !!backdrop), [design, backdrop]);
  const inkAdjusted = legibleInk(design.letter.ink, PAPER_BASE[design.letter.paper]) !== design.letter.ink;
  const sample = content.message?.trim() || tt(`${CUSTOM_TEMPLATE_ID}.sample`);
  const section = SECTION_OF[tab];
  const index = STEP_IDS.indexOf(tab);
  const next = STEP_IDS[index + 1];
  const prev = STEP_IDS[index - 1];
  const changed = JSON.stringify(sectionValue(design, tab)) !== enteredWith;
  const photoSrc = content.photos[0]?.url ?? SAMPLE_PHOTO;

  return (
    <DesignProvider design={design} backdropUrl={backdrop?.url ?? null}>
      <div className="cy-studio" style={vars} {...attrs} data-composition="studio" data-view="step" data-testid="design-studio">
        {/* Where am I: step n of 9, what this step is, saved state, and Finish (any time). */}
        <div className="cy-progress">
          <div className="cy-progress__row">
            <p className="cy-progress__count" data-testid="design-step-count">
              {t("stepOf", { n: index + 1, total: STEP_IDS.length })}
            </p>
            <p className="cy-status" data-state={status} role="status" aria-live="polite" data-testid="design-save-status">
              {status === "saving" ? t("saving") : status === "saved" ? (
                <>
                  <Check size={13} weight="bold" aria-hidden /> {t("saved")}
                </>
              ) : status === "error" ? t("saveError") : null}
            </p>
            <button type="button" className="cy-finish" onClick={() => void handleContinue()} data-testid="design-finish">
              {t("finishNow")}
            </button>
          </div>
          <div className="cy-progress__bar" aria-hidden>
            <span style={{ transform: `scaleX(${(index + 1) / STEP_IDS.length})` }} />
          </div>
        </div>

        {/* The nine steps, in order; any can be opened directly. */}
        <nav className="cy-steps" aria-label={t("sectionNav")}>
          <div ref={navRef} className="cy-steps__track">
            {CATEGORIES.map(({ id, Icon }, i) => {
              const on = id === tab;
              const done = visited.has(id) && !on;
              return (
                <button
                  key={id}
                  type="button"
                  className="cy-step"
                  aria-current={on ? "step" : undefined}
                  data-on={on || undefined}
                  data-done={done || undefined}
                  data-step={id}
                  onClick={() => !on && goTo(id)}
                  data-testid={`design-tab-${id}`}
                >
                  <span className="cy-step__icon" aria-hidden>
                    <Icon size={20} weight={on ? "fill" : "regular"} />
                    {done && (
                      <span className="cy-step__done">
                        <Check size={9} weight="bold" />
                      </span>
                    )}
                  </span>
                  <span className="cy-step__label">{t(`tabs.${id}`)}</span>
                  <span className="sr-only">{t("stepOf", { n: i + 1, total: STEP_IDS.length })}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="cy-head">
          <h1 ref={headRef} tabIndex={-1} className="cy-head__title" data-testid="design-category-title">
            {t(`tabs.${tab}`)}
          </h1>
          <p className="cy-head__sub">{t(`subtitles.${tab}`)}</p>
        </div>

        {/* Live preview, compact; "Full screen" plays the recipient's real greeting. */}
        <section className="cy-preview" style={vars} {...attrs} data-composition="studio" data-view={previewFor(tab)} aria-label={t("preview")} data-testid="design-preview">
          <StudioRoom />
          <PreviewStage tab={tab} design={design} sample={sample} content={content} photoSrc={photoSrc} musicEmbed={musicEmbed} />
          <button type="button" className="cy-preview__watch" onClick={() => setWatching(true)} data-testid="design-watch">
            <ArrowsOutSimple size={15} weight="bold" aria-hidden />
            {t("fullPreview")}
          </button>
        </section>

        <div className="cy-stage">
          <section key={tab} className="cy-panel" aria-labelledby="design-category-title" data-testid={`design-panel-${tab}`}>

            {tab === "inspiration" && (
              <>
                <Gallery label={t("groups.presets")} testId="design-presets" columns={2}>
                  {PRESET_IDS.map((id) => {
                    const p = DESIGN_PRESETS[id]!;
                    return (
                      <StyleCard
                        key={id}
                        id={id}
                        testId={`design-preset-${id}`}
                        on={design.preset === id}
                        name={t(`presets.${id}`)}
                        note={t(`presetMoods.${id}`)}
                        design={p}
                        backdropUrl={null}
                        tall
                        onPick={() => {
                          tick();
                          onChange(structuredClone(p));
                        }}
                      >
                        <StudioRoom />
                        <span className="cy-card__world">
                          <ThemeWorld themeKey={letterKey(p)} message="" near={false} />
                        </span>
                      </StyleCard>
                    );
                  })}
                </Gallery>
                <div className="cy-panel__foot cy-panel__foot--split">
                  <button type="button" className="cy-link" onClick={() => void handleContinue()} data-testid="design-use-preset">
                    <Check size={15} weight="bold" aria-hidden />
                    {t("usePreset")}
                  </button>
                  <button type="button" className="cy-link" onClick={() => setConfirmReset(true)} data-testid="design-reset-all">
                    <ArrowCounterClockwise size={16} aria-hidden />
                    {t("resetAll")}
                  </button>
                </div>
              </>
            )}

            {tab === "background" && (
              <>
                {BG_GROUPS.map((g) => (
                  <Styles
                  design={design}
                  backdropUrl={backdrop?.url ?? null}
                  onApply={set}
                    key={g}
                    sectionKey="background"
                    styles={BACKGROUND_STYLES.filter((s) => s.group === g)}
                    label={t(`bgGroups.${g}`)}
                    testId={`design-bg-styles-${g}`}
                    render={() => <StudioRoom />}
                  />
                ))}
                <Refine>
                  <Choices
                    label={t("groups.kind")}
                    value={design.background.kind}
                    options={BACKGROUND_KINDS}
                    name={(id) => t(`kind.${id}`)}
                    onPick={(kind) => set("background", { kind })}
                    swatch={(id) => <span className="cy-sw cy-sw--kind" data-kind={id} style={id === "photo" && backdrop ? { backgroundImage: `url(${JSON.stringify(backdrop.url)})` } : undefined} />}
                    testId="design-bg-kind"
                  />
                  {design.background.kind === "color" && <ColorField label={t("color")} value={design.background.color} palette={PALETTES.ground} onPick={(color) => set("background", { color })} testId="design-bg-color" />}
                  {design.background.kind === "gradient" && (
                    <>
                      <Choices
                        label={t("groups.gradient")}
                        value={design.background.gradient}
                        options={GRADIENT_IDS}
                        name={(id) => t(`gradient.${id}`)}
                        onPick={(gradient) => set("background", { gradient })}
                        swatch={(id) => <span className="cy-sw" style={{ background: id === "two-tone" ? `linear-gradient(170deg, ${design.background.color}, ${design.background.color2})` : GRADIENTS[id].css }} />}
                        testId="design-bg-gradient"
                      />
                      {design.background.gradient === "two-tone" && (
                        <>
                          <ColorField label={t("color")} value={design.background.color} palette={PALETTES.ground} onPick={(color) => set("background", { color })} />
                          <ColorField label={t("color2")} value={design.background.color2} palette={PALETTES.ground2} onPick={(color2) => set("background", { color2 })} />
                        </>
                      )}
                    </>
                  )}
                  {design.background.kind === "texture" && (
                    <>
                      <Choices
                        label={t("groups.texture")}
                        value={design.background.texture}
                        options={TEXTURE_IDS}
                        name={(id) => t(`texture.${id}`)}
                        onPick={(texture) => set("background", { texture })}
                        swatch={(id) => <MiniRoom design={{ ...design, background: { ...design.background, kind: "texture", texture: id } }} />}
                      />
                      <ColorField label={t("color")} value={design.background.color} palette={PALETTES.ground} onPick={(color) => set("background", { color })} />
                    </>
                  )}
                  {design.background.kind === "scene" && (
                    <Choices
                      label={t("groups.scene")}
                      value={design.background.scene}
                      options={SCENE_IDS}
                      name={(id) => t(`scene.${id}`)}
                      onPick={(scene) => set("background", { scene })}
                      swatch={(id) => <MiniRoom design={{ ...design, background: { ...design.background, kind: "scene", scene: id } }} />}
                      testId="design-bg-scene"
                    />
                  )}
                  {design.background.kind === "photo" && (
                    <PhotoField design={design} backdrop={backdrop} onBackdropChange={onBackdropChange} upload={uploadBackdrop} remove={removeBackdrop} onFrame={(photo) => set("background", { photo })} />
                  )}
                  <Choices
                    label={t("groups.artwork")}
                    value={design.background.artwork}
                    options={ARTWORK_IDS}
                    name={(id) => t(`artwork.${id}`)}
                    onPick={(artwork) => set("background", { artwork })}
                    swatch={(id) => {
                      const a = ART_THUMB[id];
                      if (!a) return <span className="cy-sw cy-sw--none" />;
                      return a.mask ? (
                        <span className="cy-sw cy-sw--mask" style={{ WebkitMaskImage: `url(${a.src})`, maskImage: `url(${a.src})` }} />
                      ) : (
                        <span className="cy-sw cy-sw--image cy-sw--contain" style={{ backgroundImage: `url(${a.src})` }} />
                      );
                    }}
                    testId="design-bg-artwork"
                  />
                  <SliderField label={t("groups.dim")} value={design.background.dim} min={0} max={0.7} step={0.05} onChange={(dim) => onChange({ ...design, background: { ...design.background, dim } })} />
                </Refine>
              </>
            )}

            {tab === "envelope" && (
              <>
                <Styles
                  design={design}
                  backdropUrl={backdrop?.url ?? null}
                  onApply={set}
                  sectionKey="envelope"
                  styles={ENVELOPE_STYLES}
                  label={t("readyMade")}
                  testId="design-env-styles"
                  columns={3}
                  render={() => (
                    <span className="cy-card__env">
                      <SealedEnvelope small ornament={<EnvelopeOrnament />} />
                    </span>
                  )}
                />
                <Refine>
                  <ColorField label={t("color")} value={design.envelope.color} palette={PALETTES.envelope} onPick={(color) => set("envelope", { color })} testId="design-env-color" />
                  <Choices
                    label={t("groups.material")}
                    value={design.envelope.material}
                    options={REAL_MATERIALS}
                    name={(id) => t(`material.${id}`)}
                    onPick={(material) => set("envelope", { material })}
                    swatch={(id) => <span className="cy-sw cy-sw--material" data-cy-env-material={id} />}
                    testId="design-env-material"
                  />
                </Refine>
              </>
            )}

            {tab === "seal" && (
              <>
                <Styles design={design} backdropUrl={backdrop?.url ?? null} onApply={set} sectionKey="seal" styles={SEAL_STYLES} label={t("readyMade")} testId="design-seal-styles" columns={3} render={(d) => <DesignSeal className="cy-card__seal" seal={d.seal} />} />
                <Refine>
                  <ColorField label={t("color")} value={design.seal.color} palette={PALETTES.seal} onPick={(color) => set("seal", { color })} testId="design-seal-color" />
                  <Choices
                    label={t("groups.finish")}
                    value={design.seal.finish ?? "classic"}
                    options={SEAL_FINISHES}
                    name={(id) => t(`finish.${id}`)}
                    onPick={(finish) => set("seal", { finish })}
                    swatch={(id) => <DesignSeal className="cy-sw-seal" seal={{ ...design.seal, finish: id }} />}
                    testId="design-seal-finish"
                  />
                </Refine>
              </>
            )}

            {tab === "letter" && (
              <>
                <Gallery label={t("letterWorlds")} testId="design-letter-worlds" columns={2}>
                  {LETTER_WORLDS.map((id) => {
                    const d: CustomDesign = { ...design, letter: { ...design.letter, world: id } };
                    return (
                      <StyleCard key={id} id={id} on={design.letter.world === id} name={tt(`${id}.name`)} note={tt(`${id}.tagline`)} design={d} backdropUrl={backdrop?.url ?? null} onPick={() => set("letter", { world: id })} tall>
                        <StudioRoom />
                        <span className="cy-card__world">
                          <ThemeWorld themeKey={id} message={t("letterSample")} near={false} />
                        </span>
                      </StyleCard>
                    );
                  })}
                </Gallery>
                <Gallery label={t("ownStationery")} testId="design-letter-own" columns={3}>
                  {LETTER_STYLES.map((st) => {
                    const d: CustomDesign = { ...design, letter: { ...design.letter, ...st.patch, world: undefined } };
                    return (
                      <StyleCard
                        key={st.id}
                        id={st.id}
                        on={!design.letter.world && styleMatches(design.letter, st)}
                        name={t(`styles.letter.${st.id}` as "title")}
                        design={d}
                        backdropUrl={backdrop?.url ?? null}
                        onPick={() => onChange({ ...design, letter: { ...design.letter, ...st.patch, world: undefined } })}
                      >
                        <LetterMini text={t("letterSample")} />
                      </StyleCard>
                    );
                  })}
                </Gallery>
                {!design.letter.world && inkAdjusted && (
                  <p className="cy-hint" role="note" data-testid="design-contrast-note">
                    {t("contrastNote")}
                  </p>
                )}
                {!design.letter.world && <Refine>
                  <Choices
                    label={t("groups.paper")}
                    value={design.letter.paper}
                    options={PAPER_STOCKS}
                    name={(id) => t(`paper.${id}`)}
                    onPick={(paper) => set("letter", { paper })}
                    swatch={(id) => <span className="cy-sw cy-sw--paper" data-cy-paper={id} style={{ backgroundColor: PAPER_BASE[id] }} />}
                    testId="design-letter-paper"
                  />
                  <Choices
                    label={t("groups.border")}
                    value={design.letter.border}
                    options={PAPER_BORDERS}
                    name={(id) => t(`border.${id}`)}
                    onPick={(border) => set("letter", { border })}
                    swatch={(id) => (
                      <span className="cy-sw cy-sw--border" data-cy-border={id}>
                        <span className="tw__card">
                          <span className="cy__border" />
                        </span>
                      </span>
                    )}
                    testId="design-letter-border"
                  />
                  <Choices
                    label={t("groups.font")}
                    value={design.letter.font}
                    options={DESIGN_FONTS}
                    name={(id) => t(`font.${id}`)}
                    onPick={(font) => set("letter", { font })}
                    swatch={(id) => (
                      <span className="cy-sw cy-sw--font" style={{ fontFamily: TYPE_PAIRS[id].display }}>
                        Aa ა
                      </span>
                    )}
                    testId="design-letter-font"
                  />
                  <ColorField label={t("groups.ink")} value={design.letter.ink} palette={PALETTES.ink} onPick={(ink) => set("letter", { ink })} testId="design-letter-ink" />
                </Refine>}
                {personalStyle && (
                  <PersonalStylePanel
                    themeKey={design.letter.world ?? CUSTOM_TEMPLATE_ID}
                    message={content.message ?? ""}
                    value={design.style}
                    onChange={(style) => onChange({ ...design, style })}
                    photos={[]}
                    ownFont={!!design.letter.world}
                    preview={false}
                  />
                )}
              </>
            )}

            {tab === "opening" && (
              <>
                <Gallery label={t("groups.effect")} testId="design-opening-effect" columns={2} radio>
                  {REAL_EFFECTS.map((id) => (
                    <StyleCard key={id} id={id} on={design.opening.effect === id} name={t(`effect.${id}`)} note={t(`effectMoods.${id}`)} design={design} backdropUrl={null} onPick={() => set("opening", { effect: id })} plain>
                      <span className="cy-card__fx">
                        <Sprite kind={id} large />
                      </span>
                    </StyleCard>
                  ))}
                </Gallery>
                {motionSound && (
                  <StudioSound
                    value={design.sound}
                    templateId={CUSTOM_TEMPLATE_ID}
                    events={soundEventsFor(design)}
                    onChange={(sound) => onChange({ ...design, sound })}
                  />
                )}
              </>
            )}

            {tab === "photos" && (
              <>
                <Styles
                  design={design}
                  backdropUrl={backdrop?.url ?? null}
                  onApply={set}
                  sectionKey="photos"
                  styles={PHOTO_STYLES.filter((s) => personalStyle || !s.premium)}
                  label={t("photoStyles")}
                  testId="design-photo-styles"
                  columns={3}
                  render={(d) => (
                    <span className="cy-card__photo">
                      <figure className="reveal__mount" data-frame={d.photos.frame} data-side="l">
                        {/* eslint-disable-next-line @next/next/no-img-element -- the sender's own signed photo, or a sample */}
                        <img src={photoSrc} alt="" className="reveal__photo" data-loaded />
                      </figure>
                    </span>
                  )}
                />
              </>
            )}

            {tab === "music" && (
              <Gallery label={t("groups.skin")} testId="design-music-skin" columns={2} radio>
                {MUSIC_SKINS.map((id) => (
                  <StyleCard key={id} id={id} on={design.music.skin === id} name={t(`skin.${id}`)} design={{ ...design, music: { skin: id } }} backdropUrl={null} onPick={() => set("music", { skin: id })} plain>
                    <span className="cy-card__song" inert>
                      <OurSong music={content.music ?? SAMPLE_SONG} meta={content.musicMeta ?? null} embedAllowed={false} variant="beat" />
                    </span>
                  </StyleCard>
                ))}
              </Gallery>
            )}

            {tab === "closing" && (
              <>
                <Styles
                  design={design}
                  backdropUrl={backdrop?.url ?? null}
                  onApply={set}
                  sectionKey="closing"
                  styles={CLOSING_STYLES.filter((s) => personalStyle || !s.premium)}
                  label={t("readyMade")}
                  testId="design-closing-styles"
                  columns={2}
                  render={(d) => (
                    <>
                      <StudioRoom />
                      <span className="cy__atmo cy-card__atmo" data-atmosphere={d.closing.atmosphere} />
                      <span className="cy-card__fx cy-card__fx--over">
                        <Sprite kind={d.closing.animation} />
                      </span>
                    </>
                  )}
                />
                <Refine>
                  <Choices
                    label={t("groups.atmosphere")}
                    value={design.closing.atmosphere}
                    options={CLOSING_ATMOSPHERES}
                    name={(id) => t(`atmosphere.${id}`)}
                    onPick={(atmosphere) => set("closing", { atmosphere })}
                    swatch={(id) => <span className="cy-sw cy-sw--atmo" data-atmosphere={id} />}
                    testId="design-closing-atmosphere"
                  />
                  <Choices
                    label={t("groups.animation")}
                    value={design.closing.animation}
                    options={personalStyle ? [...REAL_DRIFTS, ...SCENE_DRIFTS] : REAL_DRIFTS}
                    name={(id) => t(`animation.${id}`)}
                    onPick={(animation) => set("closing", { animation })}
                    swatch={(id) => <Sprite kind={id} />}
                    testId="design-closing-animation"
                  />
                </Refine>
              </>
            )}

            {section && (
              <div className="cy-panel__foot">
                <button type="button" className="cy-link" onClick={() => onChange(resetSection(design, section))} data-testid="design-reset-section">
                  <ArrowCounterClockwise size={15} aria-hidden />
                  {t("reset")}
                </button>
              </div>
            )}
          </section>
        </div>

        {/* One-handed: Back and Next (or Skip, when nothing here was changed); the last step finishes. */}
        <div className="cy-actions">
          <button type="button" className="cy-actions__back" onClick={() => prev && goTo(prev)} disabled={!prev} data-testid="design-prev">
            <CaretLeft size={18} weight="bold" aria-hidden />
            <span>{t("back")}</span>
          </button>
          {next ? (
            <button type="button" className="sig-cta cy-actions__next" onClick={() => goTo(next)} data-testid="design-next">
              <span className="cy-actions__next-label">
                {changed ? t("next") : t("skip")}
                <small>{t(`tabs.${next}`)}</small>
              </span>
              <CaretRight size={18} weight="bold" aria-hidden />
            </button>
          ) : (
            <button type="button" className="sig-cta cy-actions__next" onClick={() => void handleContinue()} data-testid="design-continue">
              {t("finishDesign")}
            </button>
          )}
        </div>

        <ConfirmDialog
          open={confirmReset}
          onOpenChange={setConfirmReset}
          title={t("resetAllConfirm")}
          confirm={t("resetYes")}
          cancel={t("cancel")}
          onConfirm={() => onChange(structuredClone(DEFAULT_DESIGN))}
        />
        {watching && <WatchDialog content={{ ...content, message: content.message || sample, design, backdrop: backdrop ? { url: backdrop.url } : null }} musicEmbed={musicEmbed} motionSound={motionSound} onClose={() => setWatching(false)} />}
      </div>
    </DesignProvider>
  );
}

function previewFor(tab: TabId): "world" | "envelope" | "closing" | "photo" | "music" {
  if (tab === "envelope" || tab === "seal" || tab === "opening") return "envelope";
  if (tab === "closing") return "closing";
  if (tab === "photos") return "photo";
  if (tab === "music") return "music";
  return "world";
}

/** What the preview shows for the part being designed — always the recipient's own components. */
function PreviewStage({ tab, design, sample, content, photoSrc, musicEmbed }: { tab: TabId; design: CustomDesign; sample: string; content: GreetingRenderContent; photoSrc: string; musicEmbed: MusicEmbedFlags }) {
  const view = previewFor(tab);
  if (view === "envelope")
    return (
      <>
        <div className="cy-preview__envelope">
          <SealedEnvelope ornament={<EnvelopeOrnament />} />
        </div>
        {tab === "opening" && design.opening.effect !== "none" && (
          // A hint of the opening over the sealed envelope (the film itself plays in the full preview).
          <DesignDrift
            key={design.opening.effect}
            kind={
              design.opening.effect === "roses" || design.opening.effect === "sakura"
                ? "petals"
                : design.opening.effect === "flowers" || design.opening.effect === "flowers-violet"
                  ? "flower-burst"
                  : design.opening.effect
            }
            petals={design.opening.effect === "sakura" || openingFilm(design)?.palette === "sakura" ? "sakura" : "roses"}
            tone={design.opening.effect === "flowers-violet" ? "violet" : undefined}
          />
        )}
      </>
    );
  if (view === "photo")
    return (
      <div className="cy-preview__media">
        <figure key={`${design.photos.frame}-${design.photos.transition}`} className="reveal__mount" data-frame={design.photos.frame} data-side="l">
          {/* eslint-disable-next-line @next/next/no-img-element -- the sender's own signed photo URL, or a sample */}
          <img src={photoSrc} alt="" className="reveal__photo" data-loaded />
        </figure>
      </div>
    );
  if (view === "music")
    return (
      <div className="cy-preview__music" inert={!content.music}>
        <OurSong music={content.music ?? SAMPLE_SONG} meta={content.musicMeta ?? null} embedAllowed={!!content.music && musicEmbed[content.music.provider]} variant="beat" />
      </div>
    );
  const key = letterKey(design);
  return (
    <div className="cy-preview__world">
      <ThemeWorld
        key={view === "closing" ? `close-${key}-${design.closing.atmosphere}-${design.closing.animation}` : `world-${key}`}
        themeKey={key}
        message={sample}
        finale={view === "closing" ? getTemplate(key)!.spec.finale : undefined}
        active={view === "closing"}
        fit
        className="cy-preview__tw"
      />
    </div>
  );
}

/** A gallery of ready-made styles for one section of the design (one tap applies the whole look). */
function Styles<K extends DesignSection>({
  sectionKey,
  styles,
  label,
  render,
  testId,
  columns = 2,
  design,
  backdropUrl,
  onApply,
}: {
  sectionKey: K;
  styles: StudioStyle<K>[];
  label: string;
  render: (d: CustomDesign) => ReactNode;
  testId: string;
  columns?: 2 | 3;
  design: CustomDesign;
  backdropUrl: string | null;
  onApply: (section: K, patch: Partial<CustomDesign[K]>) => void;
}) {
  const t = useTranslations("wizard.design");
  return (
    <Gallery label={label} testId={testId} columns={columns}>
      {styles.map((s) => {
        const preview: CustomDesign = { ...design, [sectionKey]: { ...design[sectionKey], ...s.patch } };
        return (
          <StyleCard key={s.id} id={s.id} on={styleMatches(design[sectionKey], s)} name={t(`styles.${String(sectionKey)}.${s.id}` as "title")} design={preview} backdropUrl={backdropUrl} onPick={() => onApply(sectionKey, s.patch)}>
            {render(preview)}
          </StyleCard>
        );
      })}
    </Gallery>
  );
}

/** A labelled gallery of large visual cards (a radio group). */
function Gallery({ label, testId, columns, radio = true, children }: { label: string; testId: string; columns: 2 | 3; radio?: boolean; children: ReactNode }) {
  return (
    <section className="cy-group">
      <h3 className="cy-group__label">{label}</h3>
      <div className="cy-gallery" data-cols={columns} role={radio ? "radiogroup" : undefined} aria-label={label} data-testid={testId}>
        {children}
      </div>
    </section>
  );
}

/** One ready-made style: its own picture (rendered in the style's design), a name, an optional mood line. */
function StyleCard({
  id,
  on,
  name,
  note,
  design,
  backdropUrl,
  onPick,
  tall = false,
  plain = false,
  testId,
  children,
}: {
  id: string;
  on: boolean;
  name: string;
  note?: string;
  design: CustomDesign;
  backdropUrl: string | null;
  onPick: () => void;
  tall?: boolean;
  plain?: boolean;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <button type="button" role="radio" aria-checked={on} className="cy-card" data-on={on || undefined} data-tall={tall || undefined} onClick={onPick} data-value={id} data-testid={testId}>
      <DesignProvider design={design} backdropUrl={backdropUrl}>
        <span className="cy-card__pic" style={designVars(design) as CSSProperties} {...designAttrs(design, !!backdropUrl)} data-composition="studio" data-plain={plain || undefined} aria-hidden>
          {children}
          <span className="cy-choice__check">
            <Check size={11} weight="bold" />
          </span>
        </span>
      </DesignProvider>
      <span className="cy-card__name">{name}</span>
      {note && <span className="cy-card__note">{note}</span>}
    </button>
  );
}

/** The fine controls of a category, folded away: presets first, details only if wanted. */
function Refine({ children }: { children: ReactNode }) {
  const t = useTranslations("wizard.design");
  return (
    <details className="cy-refine" data-testid="design-refine">
      <summary>
        <span>{t("refine")}</span>
        <CaretDown size={16} aria-hidden className="cy-refine__caret" />
      </summary>
      <div className="cy-refine__body">{children}</div>
    </details>
  );
}

/** A choice card's swatch showing a whole room (texture/scene) in a given design. */
function MiniRoom({ design }: { design: CustomDesign }) {
  return (
    <DesignProvider design={design} backdropUrl={null}>
      <span className="cy-sw cy-sw--room" style={designVars(design) as CSSProperties} {...designAttrs(design, false)}>
        <StudioRoom />
      </span>
    </DesignProvider>
  );
}

/** A sheet of the chosen stationery: the world's own paper, border, type and ink rules (studio.css), at card size. */
function LetterMini({ text }: { text: string }) {
  const studio = useStudioProps(true);
  return (
    <span className="cy-card__letter" aria-hidden>
      <span className="tw tw--studio cy-letter" data-near="" style={studio.style} {...studio.attrs}>
        <span className="tw__card">
          <span className="cy__border" />
          <span className="tw__message">{text}</span>
          <span className="cy__seal">
            <DesignSeal />
          </span>
        </span>
      </span>
    </span>
  );
}

/** A stand-in song so the card's design can be seen before a song is added (shown inert: it opens nothing). */
const SAMPLE_SONG: MusicRef = { provider: "youtube", kind: "video", id: "qrstarr0000" } as MusicRef;


/* ---- Controls --------------------------------------------------------------- */

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="cy-group">
      <h3 className="cy-group__label">{label}</h3>
      {children}
    </section>
  );
}

/** A radio group of visual cards (arrow keys move the choice; only the chosen card is in the tab order). */
function Choices<T extends string>({
  label,
  value,
  options,
  name,
  onPick,
  swatch,
  testId,
}: {
  label: string;
  value: T;
  options: readonly T[];
  name: (id: T) => string;
  onPick: (id: T) => void;
  swatch: (id: T) => ReactNode;
  testId?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function onKeyDown(e: KeyboardEvent, i: number) {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + options.length) % options.length;
    onPick(options[n]!);
    refs.current[n]?.focus();
  }
  return (
    <Group label={label}>
      <div className="cy-choices" role="radiogroup" aria-label={label} data-testid={testId}>
        {options.map((id, i) => {
          const on = id === value;
          return (
            <button
              key={id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              className="cy-choice"
              data-on={on || undefined}
              onClick={() => onPick(id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              data-value={id}
            >
              <span className="cy-choice__swatch" aria-hidden>
                {swatch(id)}
                <span className="cy-choice__check">
                  <Check size={11} weight="bold" />
                </span>
              </span>
              <span className="cy-choice__label">{name(id)}</span>
            </button>
          );
        })}
      </div>
    </Group>
  );
}

/** Curated colours as swatches, plus "Your own colour" (react-colorful) in a bottom sheet. */
function ColorField({ label, value, palette, onPick, testId }: { label: string; value: string; palette: string[]; onPick: (hex: string) => void; testId?: string }) {
  const t = useTranslations("wizard.design");
  const [open, setOpen] = useState(false);
  const custom = !palette.includes(value.toLowerCase());
  return (
    <Group label={label}>
      <div className="cy-colors" role="radiogroup" aria-label={label} data-testid={testId}>
        {palette.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={value.toLowerCase() === c} aria-label={c} className="cy-color" style={{ background: c }} data-on={value.toLowerCase() === c || undefined} onClick={() => onPick(c)} />
        ))}
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger asChild>
            <button type="button" className="cy-color cy-color--custom" data-on={custom || undefined} aria-label={t("customColor")} style={custom ? { background: value } : undefined} data-testid={testId ? `${testId}-custom` : undefined}>
              {!custom && <Palette size={16} aria-hidden />}
            </button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="cy-sheet__overlay" />
            <Dialog.Content className="cy-sheet" aria-describedby={undefined}>
              <div className="cy-sheet__head">
                <Dialog.Title className="cy-sheet__title">{t("customColor")}</Dialog.Title>
                <Dialog.Close className="cy-icon-btn" aria-label={t("cancel")}>
                  <X size={18} />
                </Dialog.Close>
              </div>
              <HexColorPicker color={value} onChange={(c) => onPick(c.toLowerCase())} className="cy-picker" />
              <label className="cy-field cy-field--row">
                <span className="cy-group__label">{t("hex")}</span>
                <span className="cy-hex">
                  <span style={{ background: value }} aria-hidden />#
                  <HexColorInput color={value} onChange={(c) => /^#[0-9a-f]{6}$/i.test(c) && onPick(c.toLowerCase())} className="cy-input" aria-label={t("hex")} />
                </span>
              </label>
              <Dialog.Close className="sig-cta cy-sheet__done">{t("apply")}</Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </Group>
  );
}

function SliderField({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <Group label={label}>
      <Slider.Root className="cy-slider" value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v ?? value)} aria-label={label}>
        <Slider.Track className="cy-slider__track">
          <Slider.Range className="cy-slider__range" />
        </Slider.Track>
        <Slider.Thumb className="cy-slider__thumb" aria-label={label} />
      </Slider.Root>
    </Group>
  );
}

/** The uploaded background: private media (signed URLs), positioned with react-easy-crop. */
function PhotoField({
  design,
  backdrop,
  onBackdropChange,
  upload,
  remove,
  onFrame,
}: {
  design: CustomDesign;
  backdrop: Backdrop;
  onBackdropChange: (b: Backdrop) => void;
  upload: (file: File, onProgress: (f: number) => void) => Promise<Backdrop>;
  remove: (b: NonNullable<Backdrop>) => Promise<void>;
  onFrame: (photo: CustomDesign["background"]["photo"]) => void;
}) {
  const t = useTranslations("wizard.design");
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [cropping, setCropping] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(false);
    setBusy(0);
    try {
      const next = await upload(file, (f) => setBusy(f));
      onBackdropChange(next);
      onFrame({ x: 0.5, y: 0.5, zoom: 1 });
    } catch {
      setError(true);
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Group label={t("groups.photo")}>
      <div className="cy-photo">
        {backdrop ? (
          <span className="cy-photo__thumb" style={{ backgroundImage: `url(${JSON.stringify(backdrop.url)})` }} aria-hidden />
        ) : (
          <span className="cy-photo__thumb cy-photo__thumb--empty" aria-hidden>
            <ImageIcon size={22} />
          </span>
        )}
        <div className="cy-photo__actions">
          <button type="button" className="cy-btn" onClick={() => inputRef.current?.click()} disabled={busy !== null} data-testid="design-photo-upload">
            <UploadSimple size={16} aria-hidden />
            {busy !== null ? `${t("photo.uploading")} ${Math.round(busy * 100)}%` : backdrop ? t("photo.replace") : t("photo.upload")}
          </button>
          {backdrop && (
            <>
              <button type="button" className="cy-btn" onClick={() => setCropping(true)} data-testid="design-photo-adjust">
                <Crop size={16} aria-hidden />
                {t("photo.adjust")}
              </button>
              <button
                type="button"
                className="cy-btn cy-btn--quiet"
                onClick={() => {
                  void remove(backdrop);
                  onBackdropChange(null);
                }}
                data-testid="design-photo-remove"
              >
                <Trash size={16} aria-hidden />
                {t("photo.remove")}
              </button>
            </>
          )}
        </div>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void onFile(e.target.files?.[0])} data-testid="design-photo-input" />
      </div>
      <p className="cy-hint">{error ? t("photo.error") : backdrop ? t("photo.hint") : t("photo.needPhoto")}</p>
      {backdrop && cropping && <CropDialog url={backdrop.url} initial={design.background.photo} onClose={() => setCropping(false)} onApply={onFrame} />}
    </Group>
  );
}

function CropDialog({ url, initial, onClose, onApply }: { url: string; initial: CustomDesign["background"]["photo"]; onClose: () => void; onApply: (p: CustomDesign["background"]["photo"]) => void }) {
  const t = useTranslations("wizard.design");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(initial.zoom);
  const areaRef = useRef<Area | null>(null);
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="cy-sheet__overlay" />
        <Dialog.Content className="cy-sheet cy-sheet--tall" aria-describedby={undefined}>
          <div className="cy-sheet__head">
            <Dialog.Title className="cy-sheet__title">{t("photo.dialogTitle")}</Dialog.Title>
            <Dialog.Close className="cy-icon-btn" aria-label={t("cancel")}>
              <X size={18} />
            </Dialog.Close>
          </div>
          <div className="cy-crop">
            <Cropper
              image={url}
              crop={crop}
              zoom={zoom}
              minZoom={1}
              maxZoom={3}
              aspect={3 / 4}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(area) => {
                areaRef.current = area;
              }}
              disableAutomaticStylesInjection
              objectFit="cover"
            />
          </div>
          <SliderField label={t("photo.zoom")} value={zoom} min={1} max={3} step={0.01} onChange={setZoom} />
          <button
            type="button"
            className="sig-cta cy-sheet__done"
            onClick={() => {
              const a = areaRef.current;
              if (a) {
                const clamp = (v: number) => Math.min(1, Math.max(0, v));
                onApply({ x: clamp((a.x + a.width / 2) / 100), y: clamp((a.y + a.height / 2) / 100), zoom: Math.min(3, Math.max(1, Number(zoom.toFixed(3)))) });
              }
              onClose();
            }}
            data-testid="design-photo-apply"
          >
            {t("apply")}
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ConfirmDialog({ open, onOpenChange, title, confirm, cancel, onConfirm }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; confirm: string; cancel: string; onConfirm: () => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="cy-sheet__overlay" />
        <Dialog.Content className="cy-sheet" aria-describedby={undefined}>
          <Dialog.Title className="cy-sheet__title">{title}</Dialog.Title>
          <div className="cy-sheet__row">
            <Dialog.Close className="cy-btn">{cancel}</Dialog.Close>
            <button
              type="button"
              className="sig-cta"
              onClick={() => {
                onConfirm();
                onOpenChange(false);
              }}
              data-testid="design-reset-confirm"
            >
              {confirm}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Every sound cue this design can make: its envelope, its opening film, the letter's world and its finale. */
function soundEventsFor(d: CustomDesign) {
  const letter = d.letter.world ? getTemplate(d.letter.world) : getTemplate(CUSTOM_TEMPLATE_ID);
  const film = openingFilm(d);
  return eventsFor({ composition: letter?.spec.composition ?? "studio", finale: letter?.spec.finale ?? "studio-close", film: film ? (film.variant === "B" ? "stardust" : "petals") : null });
}

/** "Watch it open": the real renderer, full screen — the recipient's exact greeting, with the film the design chose. */
function WatchDialog({ content, musicEmbed, motionSound, onClose }: { content: GreetingRenderContent; musicEmbed: MusicEmbedFlags; motionSound: boolean; onClose: () => void }) {
  const t = useTranslations("wizard.design");
  const film = openingFilm(content.design);
  const opening = useC3Opening(film?.key ?? CUSTOM_TEMPLATE_ID, content.photos, film?.variant, film?.palette);
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Content className="cy-watch" aria-describedby={undefined} data-testid="design-watch-dialog">
          <Dialog.Title className="sr-only">{t("watch")}</Dialog.Title>
          <GreetingRenderer
            themeKey={CUSTOM_TEMPLATE_ID}
            content={content}
            mode="preview"
            embedded
            musicEmbed={musicEmbed}
            openingInterlude={film ? opening : undefined}
            sound={resolveSoundPlan({ enabled: motionSound, templateId: CUSTOM_TEMPLATE_ID, settings: content.design?.sound, legacy: false })}
            chrome={
              <Dialog.Close className="reveal__ghost reveal__ghost--chip" aria-label={t("backToEditing")} data-testid="design-watch-close">
                <X size={16} aria-hidden />
                <span>{t("backToEditing")}</span>
              </Dialog.Close>
            }
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** A particle from the opening/closing atlases (or a light / "none"). */
function Sprite({ kind, large = false }: { kind: string; large?: boolean }) {
  if (kind === "none" || kind === "still") return <span className="cy-sw cy-sw--none" />;
  if ((SCENE_DRIFTS as readonly string[]).includes(kind)) return <SceneGlyph kind={kind} large={large} />;
  if (kind === "rising-lights") return <span className="cy-sw cy-sw--lights" />;
  if (kind === "gold" || kind === "stars") return <span className="cy-sw cy-sw--stardust" />;
  // Flower Burst film (opening): painted flower heads bursting out of the centre.
  if (kind === "flowers" || kind === "flowers-violet") {
    const violet = kind === "flowers-violet";
    const tiles = violet ? [12, 11, 10, 13, 5, 0, 6] : [0, 3, 4, 9, 1, 6, 14];
    return (
      <span className="cy-sw cy-sw--flowers" data-palette={violet ? "violet" : "roses"} data-large={large || undefined}>
        {tiles.map((tile, i) => (
          <i key={i} data-tint={violet && (tile === 5 || tile === 0 || tile === 6) ? "violet" : undefined} style={{ backgroundImage: `url(${FLOWER_ATLAS.mid})`, backgroundPosition: `${(tile % 4) * (100 / 3)}% ${Math.floor(tile / 4) * (100 / 3)}%` }} />
        ))}
      </span>
    );
  }
  // Flower Burst: one open bloom of the same photographed petals, two sparks flying off (vs. the scattered falling petals).
  if (kind === "flower-burst")
    return (
      <span className="cy-sw cy-sw--bloom" data-large={large || undefined}>
        {Array.from({ length: 9 }, (_, i) => (
          <i
            key={i}
            style={
              {
                "--a": `${i < 6 ? i * 60 : 25 + (i - 6) * 120}deg`,
                backgroundImage: `url(${FX_ATLAS.petals})`,
                backgroundPosition: `${(((i * 3) % 8) * 100) / 7}% ${(i < 6 ? (i % 2 ? 2 : 1) : 0) * (100 / 3)}%`,
              } as CSSProperties
            }
            data-ring={i < 6 ? "out" : "in"}
          />
        ))}
        <b style={{ "--a": "205deg" } as CSSProperties} />
        <b style={{ "--a": "320deg" } as CSSProperties} />
      </span>
    );
  const src = FX_ATLAS[kind];
  return (
    <span className="cy-sw cy-sw--sprite" data-large={large || undefined}>
      {[0, 1, 2].map((i) => (
        <i key={i} style={{ backgroundImage: `url(${src})`, backgroundPosition: `${((i * 3 + 1) % 8) * (100 / 7)}% ${(i % 4) * (100 / 3)}%` }} />
      ))}
    </span>
  );
}


/** A still emblem of a cinematic closing scene (the scene itself plays in the preview). */
function SceneGlyph({ kind, large }: { kind: string; large: boolean }) {
  const glyph: Record<string, React.ReactNode> = {
    "rose-heart": <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
    butterflies: <path d="M12 7v10M12 9c-2-4-7-5-7-1s3 4 7 3c-3 1-6 3-4 5s4-1 4-4m0-3c2-4 7-5 7-1s-3 4-7 3c3 1 6 3 4 5s-4-1-4-4" />,
    balloons: <path d="M12 3c3 0 5 2.4 5 5.4S14.6 14 12 15c-2.6-1-5-3.6-5-6.6S9 3 12 3zm0 12c-.6 2 1 3-.4 6" />,
    fireworks: <path d="M12 4v4m0 8v4M4 12h4m8 0h4M6.3 6.3l2.8 2.8m5.8 5.8 2.8 2.8m0-11.4-2.8 2.8m-5.8 5.8-2.8 2.8" />,
    "light-trails": <path d="M3 17c5-8 9 2 18-9M3 12c6-6 10 4 18-6" />,
    "antique-light": <path d="M8 3l-3 18M13 3l-2 18M18 3l-1 18" />,
    "soft-light": <circle cx="12" cy="12" r="6" />,
  };
  return (
    <span className="cy-sw cy-sw--scene" data-kind={kind} data-large={large || undefined}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {glyph[kind]}
      </svg>
    </span>
  );
}
