"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import * as Slider from "@radix-ui/react-slider";
import { SpeakerHigh } from "@phosphor-icons/react/dist/csr/SpeakerHigh";
import { unlockAudio } from "@/lib/sound/audio-context";
import {
  PRESET_MIX,
  SOUND_EVENTS,
  SOUND_PRESETS,
  assetsFor,
  categoriesFor,
  defaultSoundSettings,
  eventGain,
  type SoundCategory,
  type SoundEventId,
  type SoundSettings,
} from "@/lib/sound/vocabulary";

/** "Listen": a short walk through this greeting's own moments, at the chosen style and volume. */
const DEMO: { event: SoundEventId; at: number }[] = [
  { event: "seal-break", at: 0 },
  { event: "flap-open", at: 100 },
  { event: "letter-rise", at: 400 },
  { event: "film-petals", at: 700 },
  { event: "film-stardust", at: 700 },
  { event: "card-set", at: 1500 },
  { event: "ink", at: 1900 },
  { event: "seal-press", at: 3400 },
  { event: "close", at: 3900 },
];

/**
 * Create Your Own — the sound settings (docs/sound-design/README.md §Studio).
 * Lives in the Opening step (no extra step). Nothing here plays by itself:
 * changing the style, the volume or a category is silent; only "Listen"
 * (an explicit tap) plays a short sample, and "Watch it open" plays the
 * whole greeting with these settings.
 */
export function StudioSound({
  value,
  templateId,
  events,
  onChange,
}: {
  /** The stored settings, or undefined = the world's default (shown as such, written on the first change). */
  value: SoundSettings | undefined;
  templateId: string;
  /** Every cue this design can make (eventsFor): decides which categories are offered. */
  events: SoundEventId[];
  onChange: (next: SoundSettings) => void;
}) {
  const t = useTranslations("wizard.design.sound");
  const settings = value ?? defaultSoundSettings(templateId);
  const categories = useMemo(() => categoriesFor(events), [events]);
  const [playing, setPlaying] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((x) => window.clearTimeout(x)), []);
  const set = (patch: Partial<SoundSettings>) => onChange({ ...settings, ...patch });

  async function listen() {
    if (playing) return;
    unlockAudio(); // inside the tap
    setPlaying(true);
    const plan = { preset: settings.preset, volume: settings.volume, off: settings.off };
    const demo = DEMO.filter((d) => events.includes(d.event) && eventGain(plan, d.event) > 0);
    try {
      const { getSoundEngine } = await import("@/lib/sound/engine");
      const engine = getSoundEngine();
      engine.setMuted(false);
      await engine.load(assetsFor(plan, demo.map((d) => d.event)));
      engine.resetCues();
      for (const d of demo)
        timers.current.push(
          window.setTimeout(() => engine.play(SOUND_EVENTS[d.event].asset, { gain: eventGain(plan, d.event), rate: PRESET_MIX[plan.preset].rate, key: `demo-${d.event}` }), d.at),
        );
    } catch {
      /* silent: no audio here */
    }
    timers.current.push(window.setTimeout(() => setPlaying(false), (demo.at(-1)?.at ?? 0) + 1200));
  }

  return (
    <section className="cy-group cy-sound" aria-labelledby="cy-sound-title" data-testid="design-sound">
      <div className="cy-sound__head">
        <div className="min-w-0">
          <h3 id="cy-sound-title" className="cy-group__label">
            {t("title")}
          </h3>
          <p className="cy-hint">{settings.on ? t("hint") : t("offNote")}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.on}
          aria-labelledby="cy-sound-title"
          className="cy-switch"
          onClick={() => set({ on: !settings.on })}
          data-testid="design-sound-switch"
        >
          <span className="cy-switch__thumb" />
        </button>
      </div>
      {settings.on && (
        <>
          <div role="radiogroup" aria-label={t("profile")} className="cy-sound__presets" data-testid="design-sound-presets">
            {SOUND_PRESETS.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={settings.preset === id} className="cy-chip" data-on={settings.preset === id || undefined} onClick={() => set({ preset: id })} data-testid={`design-sound-preset-${id}`}>
                <span className="cy-chip__name">{t(`presets.${id}`)}</span>
                <span className="cy-chip__note">{t(`presetNotes.${id}`)}</span>
              </button>
            ))}
          </div>
          <label className="cy-sound__volume">
            <span className="cy-group__label">{t("volume")}</span>
            <Slider.Root className="cy-slider" value={[settings.volume]} min={0} max={100} step={5} onValueChange={([v]) => set({ volume: v ?? settings.volume })} aria-label={t("volume")} data-testid="design-sound-volume">
              <Slider.Track className="cy-slider__track">
                <Slider.Range className="cy-slider__range" />
              </Slider.Track>
              <Slider.Thumb className="cy-slider__thumb" aria-label={t("volume")} />
            </Slider.Root>
          </label>
          {categories.length > 1 && (
            <fieldset className="cy-sound__cats">
              <legend className="cy-group__label">{t("categories")}</legend>
              {categories.map((c: SoundCategory) => (
                <label key={c} className="cy-sound__cat">
                  <input
                    type="checkbox"
                    checked={!settings.off.includes(c)}
                    onChange={(e) => set({ off: e.target.checked ? settings.off.filter((x) => x !== c) : [...settings.off, c] })}
                    data-testid={`design-sound-cat-${c}`}
                  />
                  <span>{t(`cats.${c}`)}</span>
                </label>
              ))}
            </fieldset>
          )}
          <button type="button" className="cy-link cy-sound__listen" onClick={() => void listen()} disabled={playing} data-testid="design-sound-listen">
            <SpeakerHigh size={16} aria-hidden />
            {t("listen")}
          </button>
          <p className="cy-hint">{t("listenHint")}</p>
        </>
      )}
    </section>
  );
}
