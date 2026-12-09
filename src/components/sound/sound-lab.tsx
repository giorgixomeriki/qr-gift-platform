"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { GreetingRenderer } from "@/components/greeting/greeting-renderer";
import { useC3Opening } from "@/components/cinematic/c3-opening";
import { unlockAudio } from "@/lib/sound/audio-context";
import { CUSTOM_TEMPLATE_ID } from "@/lib/templates/catalog";
import { DEFAULT_DESIGN, openingFilm } from "@/lib/designs/custom-design";
import { SOUND_ASSET_IDS, SOUND_ASSETS, SOUND_PRESETS, THEME_DEFAULT_PRESET, volumeToGain, type SoundAssetId, type SoundPlan } from "@/lib/sound/vocabulary";

const THEMES = Object.keys(THEME_DEFAULT_PRESET);

/**
 * Lab only (/lab/sound): the real renderer with a sound plan from the URL, a
 * small switcher above it, and a board to audition every sound alone.
 * Nothing here reaches the server; no greeting, no payment.
 */
export function SoundLab({ view, theme, plan, film, photos, withVoice, search }: { view: "greeting" | "board"; theme: string; plan: SoundPlan | null; film: boolean; photos: boolean; withVoice: boolean; search: string }) {
  const tt = useTranslations("themes");
  const custom = theme === CUSTOM_TEMPLATE_ID;
  const filmSpec = custom ? openingFilm(DEFAULT_DESIGN) : { key: theme, variant: "C3" as const };
  const photoList = photos ? [{ id: "p1", url: "/customer/envelope/photo/flap-inside.webp" }] : [];
  const opening = useC3Opening(filmSpec?.key ?? theme, photoList, filmSpec?.variant, filmSpec?.palette);
  if (view === "board") return <Board />;
  const href = (patch: Record<string, string | null>) => {
    const u = new URLSearchParams(search);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) u.delete(k);
      else u.set(k, v);
    }
    return `?${u.toString()}`;
  };
  return (
    <div className="flex h-dvh flex-col">
      <nav className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-neutral-900 px-3 py-2 text-xs text-neutral-200" data-testid="sound-lab-bar">
        <span className="font-semibold">Sound lab</span>
        {THEMES.map((id) => (
          <a key={id} href={href({ theme: id })} className={id === theme ? "underline" : "opacity-70"}>
            {id}
          </a>
        ))}
        <span className="opacity-40">|</span>
        {SOUND_PRESETS.map((p) => (
          <a key={p} href={href({ preset: p })} className={plan?.preset === p ? "underline" : "opacity-70"}>
            {p}
          </a>
        ))}
        <span className="opacity-40">|</span>
        {[0, 15, 30, 60, 100].map((v) => (
          <a key={v} href={href({ vol: String(v) })} className={plan?.volume === v ? "underline" : "opacity-70"}>
            {v}%
          </a>
        ))}
        <span className="opacity-40">|</span>
        <a href={href({ legacy: "1" })}>legacy</a>
        <a href={href({ flag: "0" })}>flag off</a>
        <a href={href({ voice: withVoice ? null : "1" })}>{withVoice ? "no voice" : "+voice"}</a>
        <a href={href({ view: "board" })}>board</a>
        <span data-testid="sound-lab-plan" className="ml-auto opacity-70">
          {plan ? `${plan.preset} · ${plan.volume}%${plan.off.length ? ` · off: ${plan.off.join(",")}` : ""}` : "no sound plan"}
        </span>
      </nav>
      <div className="flex min-h-0 flex-1 flex-col">
        <GreetingRenderer
          key={`${theme}-${JSON.stringify(plan)}`}
          themeKey={theme}
          content={{
            message: tt(`${theme}.sample`),
            photos: photoList,
            video: null,
            // A stand-in voice note (one of the library's own sounds) for checking that effects give way to it.
            audio: withVoice ? { url: "/customer/sound/close-soft.mp3" } : null,
            design: custom ? DEFAULT_DESIGN : null,
          }}
          mode="preview"
          embedded
          openingInterlude={film && filmSpec ? opening : undefined}
          sound={plan}
        />
      </div>
    </div>
  );
}

function Board() {
  const [level, setLevel] = useState(30);
  async function play(id: SoundAssetId) {
    unlockAudio();
    const { getSoundEngine } = await import("@/lib/sound/engine");
    const engine = getSoundEngine();
    engine.setMuted(false);
    await engine.load([id]);
    engine.play(id, { gain: volumeToGain(level), key: `board-${id}-${Date.now()}` });
  }
  return (
    <main className="mx-auto max-w-2xl p-6" data-testid="sound-board">
      <h1 className="mb-2 text-lg font-semibold">Sound board — original QR STARR library</h1>
      <p className="mb-4 text-sm opacity-70">Every asset at the same level (before the mix). docs/sound-design/SOUND-ASSETS.md</p>
      <label className="mb-4 flex items-center gap-3 text-sm">
        Level {level}%
        <input type="range" min={0} max={100} step={5} value={level} onChange={(e) => setLevel(Number(e.target.value))} />
      </label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {SOUND_ASSET_IDS.map((id) => (
          <button key={id} type="button" onClick={() => void play(id)} className="rounded-lg border px-3 py-3 text-left text-sm" data-testid={`board-${id}`}>
            <span className="block font-medium">{id}</span>
            <span className="text-xs opacity-60">{SOUND_ASSETS[id].ms} ms</span>
          </button>
        ))}
      </div>
      <p className="mt-6 text-sm">
        <a href="?" className="underline">
          ← back to the greeting
        </a>
      </p>
    </main>
  );
}
