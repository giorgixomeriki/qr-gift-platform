import type { SoundEventId } from "./vocabulary";

/**
 * The sound cue bus: the one thing animation code knows about sound.
 *
 * Scenes, finales, the envelope and the opening film announce *what happened*
 * (`emitSound("seal-press", element)`) on their own clock; they never decide
 * whether anything is heard. A greeting's sound session (use-greeting-sound)
 * listens and plays the cue only when the element belongs to its own greeting
 * and the recipient has sound on. With no session listening — the theme
 * picker, the studio's live preview, a greeting without sound, the feature
 * flag off — a cue is a no-op: nothing is loaded, created or played.
 *
 * Deliberately tiny and dependency-free: it ships with the scenes.
 */
export type SoundSink = (event: SoundEventId, source: Element | null) => void;

const sinks = new Set<SoundSink>();

export function emitSound(event: SoundEventId, source: Element | null): void {
  for (const sink of sinks) {
    try {
      sink(event, source);
    } catch {
      // Sound must never break an animation.
    }
  }
}

/** Listen for cues; returns the unsubscribe. */
export function addSoundSink(sink: SoundSink): () => void {
  sinks.add(sink);
  return () => {
    sinks.delete(sink);
  };
}

/** For tests: how many sessions are listening. */
export function soundSinkCount(): number {
  return sinks.size;
}
