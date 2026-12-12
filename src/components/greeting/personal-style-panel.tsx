"use client";

import { useId, useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { AlignCenter, AlignLeft, AlignRight, Bold, ChevronDown, Italic, RotateCcw, Wand2 } from "lucide-react";
import { ThemeWorld } from "@/components/themes/theme-world";
import { getThemeWorld, worldVars } from "@/lib/themes/worlds";
import { getTemplate } from "@/lib/templates/catalog";
import { roomVars } from "@/lib/templates/room";
import {
  DEFAULT_STYLE,
  PREMIUM_PRESENTATIONS,
  RECOMMENDED_PRESENTATION,
  SIGNATURE_MAX,
  STYLE_FONTS,
  STYLE_INKS,
  fontStack,
  isDefaultStyle,
  type PersonalStyle,
  type PhotoPresentation,
} from "@/lib/designs/personal-style";
import "@/components/themes/personal-style.css";
import "./media-presentations.css";
import "./personal-style-panel.css";

const SAMPLE_PHOTO = "/site/photos/bouquet-garden-480.webp";

/**
 * "Personalise your words" — the sender's typography, signature and photo
 * presentation inside any world (lib/designs/personal-style.ts). Optional and
 * closed by default: the world's recommended styling is the default and
 * always premium; every change shows at once in the live card above the
 * controls, and "Recommended" returns to the world as authored.
 *
 * Create Your Own passes `ownFont` = false: its font and ink are the
 * Studio's Letter step (one place per choice).
 */
export function PersonalStylePanel({
  themeKey,
  message,
  value,
  onChange,
  photos,
  ownFont = true,
  defaultOpen = false,
  preview = true,
}: {
  themeKey: string;
  message: string;
  value: PersonalStyle | undefined;
  onChange: (style: PersonalStyle) => void;
  /** The sender's photos (signed URLs) for the presentation swatches; none = no presentation choice shown. */
  photos: { url: string }[];
  ownFont?: boolean;
  defaultOpen?: boolean;
  /** Show the live card (phones; the desktop studio has its own large preview). */
  preview?: boolean;
}) {
  const t = useTranslations("wizard.style");
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  const style = value ?? DEFAULT_STYLE;
  const set = (patch: Partial<PersonalStyle>) => onChange({ ...style, ...patch });
  const world = getThemeWorld(themeKey);
  const template = getTemplate(world.key);
  const recommended = RECOMMENDED_PRESENTATION[world.composition];
  const presentations: PhotoPresentation[] = [recommended, ...PREMIUM_PRESENTATIONS.filter((p) => p !== recommended)];
  const photo = photos[0]?.url ?? SAMPLE_PHOTO;
  const custom = !isDefaultStyle(style);

  return (
    <section className="ps" data-open={open || undefined} data-testid="personal-style">
      <button type="button" className="ps__toggle" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen((o) => !o)} data-testid="personal-style-toggle">
        <Wand2 className="size-4" aria-hidden />
        <span className="ps__toggle-text">
          <span>{t("title")}</span>
          <small>{custom ? t("customised") : t("subtitle")}</small>
        </span>
        <ChevronDown className="ps__chev size-4" aria-hidden />
      </button>

      {open && (
        <div id={`${id}-body`} className="ps__body">
          {preview && (
            <div className="ps__preview" style={{ ...(template && roomVars(template.spec.room)), ...worldVars(world) } as CSSProperties} aria-hidden>
              <ThemeWorld themeKey={world.key} message={message.trim() || t("sample")} textStyle={style} adaptive fit className="ps__world" />
            </div>
          )}

          {ownFont && (
            <fieldset className="ps__group">
              <legend>{t("font")}</legend>
              <div className="ps__chips ps__chips--scroll" role="radiogroup" aria-label={t("font")}>
                <Chip on={style.font === null} onClick={() => set({ font: null })} testId="ps-font-theme">
                  <span className="ps__aa" style={{ fontFamily: world.type.text }}>Aa ა</span>
                  {t("theme")}
                </Chip>
                {STYLE_FONTS.map((f) => (
                  <Chip key={f} on={style.font === f} onClick={() => set({ font: f })} testId={`ps-font-${f}`}>
                    <span className="ps__aa" style={{ fontFamily: fontStack(f).text }}>
                      Aa ა
                    </span>
                    {t(`fonts.${f}`)}
                  </Chip>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="ps__group">
            <legend>{t("size")}</legend>
            <div className="ps__range">
              <span aria-hidden className="ps__a ps__a--s">A</span>
              <input
                type="range"
                min={0.8}
                max={1.25}
                step={0.05}
                value={style.size}
                onChange={(e) => set({ size: Number(e.currentTarget.value) })}
                aria-label={t("size")}
                aria-valuetext={style.size === 1 ? t("sizeAuto") : `${Math.round(style.size * 100)}%`}
                data-testid="ps-size"
              />
              <span aria-hidden className="ps__a ps__a--l">A</span>
            </div>
            <p className="ps__note">{t("sizeNote")}</p>
          </fieldset>

          {ownFont && (
            <fieldset className="ps__group">
              <legend>{t("color")}</legend>
              <div className="ps__chips" role="radiogroup" aria-label={t("color")}>
                <Chip on={style.color === null} onClick={() => set({ color: null })} testId="ps-ink-theme">
                  <span className="ps__ink" style={{ background: world.palette.ink }} />
                  {t("theme")}
                </Chip>
                {STYLE_INKS.map((ink) => (
                  <button
                    key={ink}
                    type="button"
                    role="radio"
                    aria-checked={style.color === ink}
                    aria-label={t(`inks.${ink.slice(1)}`)}
                    className="ps__swatch"
                    style={{ background: ink }}
                    onClick={() => set({ color: ink })}
                    data-testid={`ps-ink-${ink.slice(1)}`}
                  />
                ))}
              </div>
            </fieldset>
          )}

          <div className="ps__row">
            <fieldset className="ps__group">
              <legend>{t("align")}</legend>
              <div className="ps__seg" role="radiogroup" aria-label={t("align")}>
                {(["auto", "start", "center", "end"] as const).map((a) => (
                  <button key={a} type="button" role="radio" aria-checked={style.align === a} aria-label={t(`aligns.${a}`)} title={t(`aligns.${a}`)} onClick={() => set({ align: a })} data-testid={`ps-align-${a}`}>
                    {a === "auto" ? <span className="ps__seg-text">{t("auto")}</span> : a === "start" ? <AlignLeft className="size-4" /> : a === "center" ? <AlignCenter className="size-4" /> : <AlignRight className="size-4" />}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="ps__group">
              <legend>{t("emphasis")}</legend>
              <div className="ps__seg">
                <button type="button" aria-pressed={style.bold} aria-label={t("bold")} title={t("bold")} onClick={() => set({ bold: !style.bold })} data-testid="ps-bold">
                  <Bold className="size-4" />
                </button>
                <button type="button" aria-pressed={style.italic} aria-label={t("italic")} title={t("italic")} onClick={() => set({ italic: !style.italic })} data-testid="ps-italic">
                  <Italic className="size-4" />
                </button>
              </div>
            </fieldset>
          </div>

          <label className="ps__group ps__sign">
            <span className="ps__legend">{t("signature")}</span>
            <input
              type="text"
              maxLength={SIGNATURE_MAX}
              value={style.signature}
              placeholder={t("signaturePlaceholder")}
              onChange={(e) => set({ signature: e.currentTarget.value.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, "") })}
              autoComplete="off"
              data-testid="ps-signature"
            />
            <span className="ps__note">{t("signatureNote")}</span>
          </label>

          {photos.length > 0 && (
            <fieldset className="ps__group">
              <legend>{t("photo")}</legend>
              <div className="ps__frames" role="radiogroup" aria-label={t("photo")}>
                {presentations.map((p) => {
                  const on = (style.photo ?? recommended) === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className="ps__frame"
                      onClick={() => set({ photo: p === recommended ? null : p })}
                      data-testid={`ps-photo-${p}`}
                      style={worldVars(world) as CSSProperties}
                    >
                      <span className="ps__frame-stage" aria-hidden>
                        <figure className="reveal__mount" data-frame={p} data-side="l">
                          {/* eslint-disable-next-line @next/next/no-img-element -- the sender's own signed photo, or a sample */}
                          <img src={photo} alt="" className="reveal__photo" data-loaded />
                        </figure>
                      </span>
                      <span className="ps__frame-name">
                        {t(`photos.${p}` as "title")}
                        {p === recommended && <small>{t("recommended")}</small>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <button type="button" className="ps__reset" onClick={() => onChange(DEFAULT_STYLE)} disabled={!custom} data-testid="ps-reset">
            <RotateCcw className="size-4" aria-hidden />
            {t("reset")}
          </button>
        </div>
      )}
    </section>
  );
}

function Chip({ on, onClick, testId, children }: { on: boolean; onClick: () => void; testId: string; children: React.ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={on} className="ps__chip" onClick={onClick} data-testid={testId}>
      {children}
    </button>
  );
}
