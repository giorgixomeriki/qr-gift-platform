import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SoundLab } from "@/components/sound/sound-lab";
import { SOUND_CATEGORIES, SOUND_PRESETS, resolveSoundPlan, THEME_DEFAULT_PRESET, DEFAULT_SOUND_VOLUME, type SoundCategory, type SoundPreset } from "@/lib/sound/vocabulary";

/**
 * Motion Sound Design lab (mock greeting, no database, no payments). 404 unless NEXT_PUBLIC_LAB=1.
 *
 *   /lab/sound?theme=romantic&preset=&vol=30&off=writing,decorative   a greeting with sound (all nine worlds)
 *   /lab/sound?theme=…&legacy=1                                        a legacy greeting (no plan: silent, no control)
 *   /lab/sound?theme=…&flag=0                                          MOTION_SOUND_ENABLED off (no plan)
 *   /lab/sound?theme=…&film=0                                          without the C3 opening film
 *   /lab/sound?view=board                                              every sound on its own
 */
export const metadata: Metadata = { title: "Sound lab", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const THEMES = Object.keys(THEME_DEFAULT_PRESET);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NEXT_PUBLIC_LAB !== "1") notFound();
  const q = await searchParams;
  const theme = THEMES.includes(q.theme ?? "") ? q.theme! : "romantic";
  const preset = (SOUND_PRESETS as readonly string[]).includes(q.preset ?? "") ? (q.preset as SoundPreset) : THEME_DEFAULT_PRESET[theme]!;
  const vol = Number(q.vol);
  const volume = Number.isFinite(vol) && q.vol !== undefined ? Math.round(Math.min(100, Math.max(0, vol))) : DEFAULT_SOUND_VOLUME;
  const off = (q.off ?? "").split(",").filter((c): c is SoundCategory => (SOUND_CATEGORIES as readonly string[]).includes(c));
  const explicit = q.preset !== undefined || q.vol !== undefined || q.off !== undefined;
  const plan = resolveSoundPlan({
    enabled: q.flag !== "0",
    templateId: theme,
    settings: explicit ? { v: 1, on: true, preset, volume, off: [...new Set(off)] } : null,
    legacy: q.legacy === "1",
  });
  return <SoundLab view={q.view === "board" ? "board" : "greeting"} theme={theme} plan={plan} film={q.film !== "0"} photos={q.photos === "1"} withVoice={q.voice === "1"} search={new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => typeof e[1] === "string")).toString()} />;
}
