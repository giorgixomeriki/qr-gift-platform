"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import * as Tabs from "@radix-ui/react-tabs";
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
import { Play } from "@phosphor-icons/react/dist/csr/Play";
import { UploadSimple } from "@phosphor-icons/react/dist/csr/UploadSimple";
import { Crop } from "@phosphor-icons/react/dist/csr/Crop";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { Palette } from "@phosphor-icons/react/dist/csr/Palette";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { SealedEnvelope } from "@/components/signature/chrome";
import { DesignProvider } from "@/components/themes/design-context";
import { DesignDrift, DesignSeal, EnvelopeOrnament, StudioRoom } from "@/components/themes/studio-art";
import { ThemeWorld } from "@/components/themes/theme-world";
import { useC3Opening } from "@/components/cinematic/c3-opening";
import { tick } from "@/lib/client/haptics";
import { CUSTOM_TEMPLATE_ID } from "@/lib/templates/catalog";
import { TYPE_PAIRS } from "@/lib/templates/vocabulary";
import {
  ARTWORK_IDS,
  BACKGROUND_KINDS,
  CLOSING_ANIMATIONS,
  CLOSING_ATMOSPHERES,
  DEFAULT_DESIGN,
  DESIGN_FONTS,
  DESIGN_PRESETS,
  designAttrs,
  designVars,
  ENVELOPE_MATERIALS,
  ENVELOPE_ORNAMENTS,
  ENVELOPE_SHAPES,
  GRADIENT_IDS,
  GRADIENTS,
  legibleInk,
  MUSIC_SKINS,
  openingFilmKey,
  OPENING_EFFECTS,
  PAPER_BASE,
  PAPER_BORDERS,
  PAPER_STOCKS,
  PHOTO_FRAMES,
  PHOTO_TRANSITIONS,
  PRESET_IDS,
  resetSection,
  SCENE_IDS,
  SEAL_SHAPES,
  SEAL_SYMBOLS,
  TEXTURE_IDS,
  type CustomDesign,
  type DesignSection,
} from "@/lib/designs/custom-design";
import { GreetingRenderer, type GreetingRenderContent } from "./greeting-renderer";
import { OurSong } from "./our-song";
import type { MusicRef } from "@/lib/music/link";
import "./design-studio.css";

/**
 * The Design Studio — "Create Your Own" (docs/design/CREATE-YOUR-OWN.md).
 *
 * A live preview of the sender's world above, the design's parts below as
 * tabs of visual choice cards (never dropdowns): curated combinations,
 * background, envelope, seal, letter, opening, photos, music and closing.
 * Every change shows at once (the preview renders the same components the
 * recipient's greeting does, through the same DesignProvider) and is saved
 * automatically once edits settle (`save`; kept on the device meanwhile).
 * "Watch it open" plays the real renderer full screen — exactly what the
 * recipient receives.
 *
 * Persistence is injected (`save`, `uploadBackdrop`, `removeBackdrop`) so the
 * same Studio runs in the sender flow (server actions, private media) and in
 * the lab demo (in memory).
 */

const SAVE_MS = 700;
type SaveState = "idle" | "saving" | "saved" | "error";
export type Backdrop = { contentId: string | null; url: string } | null;

const TABS = [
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
type TabId = (typeof TABS)[number]["id"];

const PALETTES = {
  ground: ["#3a1424", "#0d1226", "#0f2a24", "#2a2a5c", "#1b1b1f", "#efe6d6", "#f7d9d9", "#e9dcc3"],
  ground2: ["#a5506a", "#c9a45c", "#f3c9d3", "#6a7fd0", "#2f5a4c", "#f2b5c2", "#ddc9a3", "#ffffff"],
  envelope: ["#efe3d2", "#f6e9ee", "#f4efe4", "#eadcc4", "#f3c7cf", "#d8c3a5", "#1b2340", "#163a31"],
  seal: ["#7a1f35", "#6a2639", "#c4607f", "#d6455d", "#c9a45c", "#8c7a4a", "#1b2340", "#2f5a4c"],
  ink: ["#3a1f28", "#43232c", "#2b2541", "#2f2a1f", "#1d2a26", "#4a1f2b", "#1a1a1a", "#f3e6c4"],
};

const SCENE_THUMB: Record<(typeof SCENE_IDS)[number], string> = {
  "fuji-dusk": "/customer/sakura/dusk-720.webp",
  "night-sky": "/customer/scenes/celebration-sky-rest.webp",
  "window-leaves": "/customer/scenes/romantic-leaves-rest.webp",
  "starlit-room": "/customer/scenes/celebration-room.webp",
};
const ART_THUMB: Partial<Record<(typeof ARTWORK_IDS)[number], { src: string; mask?: boolean }>> = {
  "sakura-bough": { src: "/customer/sakura/sprig-520.webp" },
  "redoute-rose": { src: "/customer/vintage/redoute-rose-720.webp" },
  "olive-branch": { src: "/customer/engravings/olive-branch-640.webp", mask: true },
  honeysuckle: { src: "/customer/engravings/honeysuckle-440.webp", mask: true },
  "vine-frame": { src: "/customer/vintage/linotype-vine-h.webp", mask: true },
};
const FX_ATLAS: Record<string, string> = {
  roses: "/customer/cinematic/petals-1024.webp",
  petals: "/customer/cinematic/petals-1024.webp",
  sakura: "/customer/cinematic/petals-sakura-1024.webp",
  butterflies: "/customer/cinematic/fx-butterflies-1024.webp",
  hearts: "/customer/cinematic/fx-hearts-1024.webp",
  stars: "/customer/cinematic/fx-stars-1024.webp",
  gold: "/customer/cinematic/fx-gold-1024.webp",
};

/** Initial letters a seal accepts (mirrors custom-design.ts INITIAL). */
const INITIAL = /^[A-Za-z0-9ა-ჺ]$/u;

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
}: {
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
  const [tab, setTab] = useState<TabId>("inspiration");
  const [status, setStatus] = useState<SaveState>("idle");
  const [watching, setWatching] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const timerRef = useRef(0);
  const pendingRef = useRef<CustomDesign | null>(null);
  const firstRef = useRef(true);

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

  return (
    <DesignProvider design={design} backdropUrl={backdrop?.url ?? null}>
      <div className="cy-studio" style={vars} {...attrs} data-composition="studio" data-testid="design-studio">
        <div className="cy-studio__head">
          <div>
            <h1 className="sig-title">{t("title")}</h1>
            <p className="sig-sub">{t("lede")}</p>
          </div>
          <p className="cy-status" data-state={status} role="status" aria-live="polite" data-testid="design-save-status">
            {status === "saving" ? t("saving") : status === "saved" ? (
              <>
                <Check size={14} weight="bold" aria-hidden /> {t("saved")}
              </>
            ) : status === "error" ? t("saveError") : null}
          </p>
        </div>

        {/* Live preview: the same pieces the recipient's greeting is made of. */}
        <section className="cy-preview" style={vars} {...attrs} data-composition="studio" data-view={previewFor(tab)} aria-label={t("preview")} data-testid="design-preview">
          <StudioRoom />
          <PreviewStage tab={tab} design={design} sample={sample} opening={tt(`${CUSTOM_TEMPLATE_ID}.opening`)} ending={tt(`${CUSTOM_TEMPLATE_ID}.ending`)} content={content} />
          <button type="button" className="cy-preview__watch" onClick={() => setWatching(true)} data-testid="design-watch">
            <Play size={14} weight="fill" aria-hidden />
            {t("watch")}
          </button>
        </section>

        <Tabs.Root value={tab} onValueChange={(v) => setTab(v as TabId)} className="cy-tabs">
          <Tabs.List className="cy-tabs__list" aria-label={t("sectionNav")}>
            {TABS.map(({ id, Icon }) => (
              <Tabs.Trigger key={id} value={id} className="cy-tabs__tab" data-testid={`design-tab-${id}`}>
                <Icon size={20} weight={tab === id ? "fill" : "regular"} aria-hidden />
                <span>{t(`tabs.${id}`)}</span>
              </Tabs.Trigger>
            ))}
          </Tabs.List>

          <Tabs.Content value="inspiration" className="cy-panel">
            <Group label={t("groups.presets")}>
              <div className="cy-presets" role="radiogroup" aria-label={t("groups.presets")}>
                {PRESET_IDS.map((id) => {
                  const p = DESIGN_PRESETS[id]!;
                  const on = design.preset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className="cy-preset"
                      data-on={on || undefined}
                      onClick={() => {
                        tick();
                        onChange(structuredClone(p));
                      }}
                      data-testid={`design-preset-${id}`}
                    >
                      <DesignProvider design={p} backdropUrl={null}>
                        <span className="cy-preset__world" style={designVars(p) as CSSProperties} {...designAttrs(p, false)} data-composition="studio">
                          <ThemeWorld themeKey={CUSTOM_TEMPLATE_ID} opening="" message="" near={false} />
                        </span>
                      </DesignProvider>
                      <span className="cy-preset__name">{t(`presets.${id}`)}</span>
                    </button>
                  );
                })}
              </div>
            </Group>
            <div className="cy-panel__foot">
              <button type="button" className="cy-link" onClick={() => setConfirmReset(true)} data-testid="design-reset-all">
                <ArrowCounterClockwise size={16} aria-hidden />
                {t("resetAll")}
              </button>
            </div>
          </Tabs.Content>

          <Tabs.Content value="background" className="cy-panel">
            <SectionReset onReset={() => onChange(resetSection(design, "background"))} />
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
                  swatch={(id) => (
                    <span
                      className="cy-sw"
                      style={{ background: id === "two-tone" ? `linear-gradient(170deg, ${design.background.color}, ${design.background.color2})` : GRADIENTS[id].css }}
                    />
                  )}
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
                  swatch={(id) => <span className="cy-sw cy-sw--texture" data-cy-texture={id} />}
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
                swatch={(id) => <span className="cy-sw cy-sw--image" style={{ backgroundImage: `url(${SCENE_THUMB[id]})` }} />}
                testId="design-bg-scene"
              />
            )}
            {design.background.kind === "photo" && (
              <PhotoField
                design={design}
                backdrop={backdrop}
                onBackdropChange={onBackdropChange}
                upload={uploadBackdrop}
                remove={removeBackdrop}
                onFrame={(photo) => set("background", { photo })}
              />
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
          </Tabs.Content>

          <Tabs.Content value="envelope" className="cy-panel">
            <SectionReset onReset={() => onChange(resetSection(design, "envelope"))} />
            <ColorField label={t("color")} value={design.envelope.color} palette={PALETTES.envelope} onPick={(color) => set("envelope", { color })} testId="design-env-color" />
            <Choices
              label={t("groups.shape")}
              value={design.envelope.shape}
              options={ENVELOPE_SHAPES}
              name={(id) => t(`shape.${id}`)}
              onPick={(shape) => set("envelope", { shape })}
              swatch={(id) => <MiniEnvelope shape={id} />}
              testId="design-env-shape"
            />
            <Choices
              label={t("groups.material")}
              value={design.envelope.material}
              options={ENVELOPE_MATERIALS}
              name={(id) => t(`material.${id}`)}
              onPick={(material) => set("envelope", { material })}
              swatch={(id) => <span className="cy-sw cy-sw--material" data-cy-env-material={id} />}
              testId="design-env-material"
            />
            <Choices
              label={t("groups.ornament")}
              value={design.envelope.ornament}
              options={ENVELOPE_ORNAMENTS}
              name={(id) => t(`ornament.${id}`)}
              onPick={(ornament) => set("envelope", { ornament })}
              swatch={(id) => <span className="cy-sw cy-sw--ornament" data-ornament={id} />}
              testId="design-env-ornament"
            />
          </Tabs.Content>

          <Tabs.Content value="seal" className="cy-panel">
            <SectionReset onReset={() => onChange(resetSection(design, "seal"))} />
            <ColorField label={t("color")} value={design.seal.color} palette={PALETTES.seal} onPick={(color) => set("seal", { color })} testId="design-seal-color" />
            <Choices
              label={t("groups.shape")}
              value={design.seal.shape}
              options={SEAL_SHAPES}
              name={(id) => t(`sealShape.${id}`)}
              onPick={(shape) => set("seal", { shape })}
              swatch={(id) => <DesignSeal className="cy-sw-seal" seal={{ ...design.seal, shape: id }} />}
              testId="design-seal-shape"
            />
            <Choices
              label={t("groups.symbol")}
              value={design.seal.symbol}
              options={SEAL_SYMBOLS}
              name={(id) => t(`symbol.${id}`)}
              onPick={(symbol) => set("seal", { symbol, ...(symbol === "initial" && !design.seal.initial && { initial: "A" }) })}
              swatch={(id) => <DesignSeal className="cy-sw-seal" seal={{ ...design.seal, symbol: id, initial: design.seal.initial || "A" }} />}
              testId="design-seal-symbol"
            />
            {design.seal.symbol === "initial" && (
              <label className="cy-field">
                <span className="cy-group__label">{t("groups.initial")}</span>
                <input
                  className="cy-input cy-input--initial"
                  value={design.seal.initial}
                  maxLength={2}
                  inputMode="text"
                  autoCapitalize="characters"
                  aria-describedby="cy-initial-hint"
                  onChange={(e) => {
                    const ch = [...e.target.value.trim()].pop() ?? "";
                    if (ch === "" || INITIAL.test(ch)) set("seal", { initial: ch.toUpperCase() });
                  }}
                  data-testid="design-seal-initial"
                />
                <span id="cy-initial-hint" className="cy-hint">
                  {t("initialHint")}
                </span>
              </label>
            )}
          </Tabs.Content>

          <Tabs.Content value="letter" className="cy-panel">
            <SectionReset onReset={() => onChange(resetSection(design, "letter"))} />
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
            {inkAdjusted && (
              <p className="cy-hint" role="note" data-testid="design-contrast-note">
                {t("contrastNote")}
              </p>
            )}
          </Tabs.Content>

          <Tabs.Content value="opening" className="cy-panel">
            <SectionReset onReset={() => onChange(resetSection(design, "opening"))} />
            <Choices
              label={t("groups.effect")}
              value={design.opening.effect}
              options={OPENING_EFFECTS}
              name={(id) => t(`effect.${id}`)}
              onPick={(effect) => set("opening", { effect })}
              swatch={(id) => <Sprite kind={id} />}
              testId="design-opening-effect"
            />
          </Tabs.Content>

          <Tabs.Content value="photos" className="cy-panel">
            <SectionReset onReset={() => onChange(resetSection(design, "photos"))} />
            <Choices
              label={t("groups.frame")}
              value={design.photos.frame}
              options={PHOTO_FRAMES}
              name={(id) => t(`frame.${id}`)}
              onPick={(frame) => set("photos", { frame })}
              swatch={(id) => (
                <span className="cy-sw cy-sw--frame" data-frame={id}>
                  <i />
                </span>
              )}
              testId="design-photos-frame"
            />
            <Choices
              label={t("groups.transition")}
              value={design.photos.transition}
              options={PHOTO_TRANSITIONS}
              name={(id) => t(`transition.${id}`)}
              onPick={(transition) => set("photos", { transition })}
              swatch={(id) => (
                <span className="cy-sw cy-sw--transition" data-transition={id}>
                  <i />
                </span>
              )}
              testId="design-photos-transition"
            />
          </Tabs.Content>

          <Tabs.Content value="music" className="cy-panel">
            <SectionReset onReset={() => onChange(resetSection(design, "music"))} />
            <Choices
              label={t("groups.skin")}
              value={design.music.skin}
              options={MUSIC_SKINS}
              name={(id) => t(`skin.${id}`)}
              onPick={(skin) => set("music", { skin })}
              swatch={(id) => (
                <span className="cy-sw cy-sw--skin" data-cy-music={id}>
                  <i />
                  <b />
                </span>
              )}
              testId="design-music-skin"
            />
          </Tabs.Content>

          <Tabs.Content value="closing" className="cy-panel">
            <SectionReset onReset={() => onChange(resetSection(design, "closing"))} />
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
              options={CLOSING_ANIMATIONS}
              name={(id) => t(`animation.${id}`)}
              onPick={(animation) => set("closing", { animation })}
              swatch={(id) => <Sprite kind={id} />}
              testId="design-closing-animation"
            />
          </Tabs.Content>
        </Tabs.Root>

        <div className="sig-dock cy-dock">
          <button type="button" className="sig-cta" onClick={() => void handleContinue()} data-testid="design-continue">
            {t("done")}
          </button>
        </div>

        <ConfirmDialog
          open={confirmReset}
          onOpenChange={setConfirmReset}
          title={t("resetAllConfirm")}
          confirm={t("resetYes")}
          cancel={t("cancel")}
          onConfirm={() => onChange(structuredClone(DEFAULT_DESIGN))}
        />
        {watching && <WatchDialog content={{ ...content, message: content.message || sample, design, backdrop: backdrop ? { url: backdrop.url } : null }} onClose={() => setWatching(false)} />}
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
function PreviewStage({ tab, design, sample, opening, ending, content }: { tab: TabId; design: CustomDesign; sample: string; opening: string; ending: string; content: GreetingRenderContent }) {
  const view = previewFor(tab);
  if (view === "envelope")
    return (
      <>
        <div className="cy-preview__envelope">
          <SealedEnvelope seal={<DesignSeal className="sig-env__wax" />} ornament={<EnvelopeOrnament />} />
        </div>
        {tab === "opening" && design.opening.effect !== "none" && (
          <DesignDrift key={design.opening.effect} kind={design.opening.effect === "roses" || design.opening.effect === "sakura" ? "petals" : design.opening.effect} petals={design.opening.effect === "sakura" ? "sakura" : "roses"} />
        )}
      </>
    );
  if (view === "photo")
    return (
      <div className="cy-preview__media">
        <figure key={`${design.photos.frame}-${design.photos.transition}`} className="reveal__mount" data-frame={design.photos.frame} data-side="l">
          {content.photos[0] ? (
            // eslint-disable-next-line @next/next/no-img-element -- the sender's own signed photo URL
            <img src={content.photos[0].url} alt="" className="reveal__photo" data-loaded />
          ) : (
            <span className="cy-preview__photo-sample reveal__photo" data-loaded />
          )}
        </figure>
      </div>
    );
  if (view === "music")
    return (
      <div className="cy-preview__music" inert={!content.music}>
        <OurSong music={content.music ?? SAMPLE_SONG} meta={content.musicMeta ?? null} embedAllowed={false} variant="beat" />
      </div>
    );
  return (
    <div className="cy-preview__world">
      <ThemeWorld
        key={view === "closing" ? `close-${design.closing.atmosphere}-${design.closing.animation}` : "world"}
        themeKey={CUSTOM_TEMPLATE_ID}
        opening={view === "closing" ? ending : opening}
        message={sample}
        finale={view === "closing" ? "studio-close" : undefined}
        active={view === "closing"}
        fit
        className="cy-preview__tw"
      />
    </div>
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

function SectionReset({ onReset }: { onReset: () => void }) {
  const t = useTranslations("wizard.design");
  return (
    <div className="cy-panel__reset">
      <button type="button" className="cy-link" onClick={onReset} data-testid="design-reset-section">
        <ArrowCounterClockwise size={15} aria-hidden />
        {t("reset")}
      </button>
    </div>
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

/** "Watch it open": the real renderer, full screen — the recipient's exact greeting, with the film the design chose. */
function WatchDialog({ content, onClose }: { content: GreetingRenderContent; onClose: () => void }) {
  const t = useTranslations("wizard.design");
  const filmKey = openingFilmKey(content.design);
  const opening = useC3Opening(filmKey ?? CUSTOM_TEMPLATE_ID, content.photos);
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
            openingInterlude={filmKey ? opening : undefined}
            chrome={
              <Dialog.Close className="reveal__ghost reveal__ghost--chip" aria-label={t("cancel")} data-testid="design-watch-close">
                <X size={16} aria-hidden />
              </Dialog.Close>
            }
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** A particle from the opening/closing atlases (or a light / "none"). */
function Sprite({ kind }: { kind: string }) {
  if (kind === "none" || kind === "still") return <span className="cy-sw cy-sw--none" />;
  if (kind === "rising-lights") return <span className="cy-sw cy-sw--lights" />;
  const src = FX_ATLAS[kind];
  return (
    <span className="cy-sw cy-sw--sprite">
      {[0, 1, 2].map((i) => (
        <i key={i} style={{ backgroundImage: `url(${src})`, backgroundPosition: `${((i * 3 + 1) % 8) * (100 / 7)}% ${(i % 4) * (100 / 3)}%` }} />
      ))}
    </span>
  );
}

/** An envelope in miniature, cut to a shape (the selection card for envelope shapes). */
function MiniEnvelope({ shape }: { shape: CustomDesign["envelope"]["shape"] }) {
  const flap =
    shape === "deep" ? "M2 4 L30 30 L58 4" : shape === "rounded" ? "M2 4 Q30 40 58 4" : shape === "straight" ? "M2 4 V15 H58 V4" : "M2 4 L30 24 L58 4";
  return (
    <svg viewBox="0 0 60 42" className="cy-sw cy-sw--env" aria-hidden>
      <rect x="2" y="4" width="56" height="36" rx="2" fill="var(--cy-env)" stroke="var(--cy-env-deep)" strokeWidth="0.8" />
      <path d="M2 40 L24 22 M58 40 L36 22" stroke="var(--cy-env-deep)" strokeWidth="0.8" fill="none" />
      <path d={flap} fill="var(--cy-env-light)" stroke="var(--cy-env-deep)" strokeWidth="0.8" />
      <circle cx="30" cy={shape === "straight" ? 15 : shape === "deep" ? 28 : shape === "rounded" ? 22 : 22} r="4.2" fill="var(--cy-seal)" />
    </svg>
  );
}
