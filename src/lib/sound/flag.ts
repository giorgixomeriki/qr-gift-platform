import { resolveSoundPlan, type SoundPlan, type SoundSettings } from "./vocabulary";

/**
 * Motion sound design: OFF unless MOTION_SOUND_ENABLED=1. While off, no
 * greeting gets a sound plan — no control is shown, no sound or engine code
 * is fetched, nothing plays, the studio shows no sound panel — and every
 * greeting renders exactly as before. Read on the server per request (like
 * the music and online-gift flags), so switching it needs no rebuild.
 */
export function motionSoundEnabled(): boolean {
  return process.env.MOTION_SOUND_ENABLED === "1";
}

/**
 * MOTION_SOUND_SINCE (ISO instant): greetings activated at or after it get
 * their world's default sound; greetings activated earlier — or any greeting
 * while it is unset — stay silent unless their sender chose sound explicitly
 * (Create Your Own). Existing paid greetings never gain sound they were not
 * made with. Set it to the moment the flag is first switched on.
 */
export function motionSoundSince(): Date | null {
  const raw = process.env.MOTION_SOUND_SINCE;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** The recipient's plan for an activated greeting. */
export function recipientSoundPlan({ templateId, settings, activatedAt }: { templateId: string; settings?: SoundSettings | null; activatedAt: Date | null }): SoundPlan | null {
  const since = motionSoundSince();
  const legacy = !since || !activatedAt || activatedAt.getTime() < since.getTime();
  return resolveSoundPlan({ enabled: motionSoundEnabled(), templateId, settings, legacy });
}
