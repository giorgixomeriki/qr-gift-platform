"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { addSoundSink, emitSound } from "@/lib/sound/bus";
import { suspendAudio, unlockAudio } from "@/lib/sound/audio-context";
import type { SoundEngine } from "@/lib/sound/engine";
import { ENVELOPE_ANIMATION_EVENTS, PRESET_MIX, SOUND_EVENTS, assetsFor, eventGain, type SoundEventId, type SoundPlan } from "@/lib/sound/vocabulary";
import { SoundToggle } from "./sound-toggle";

/** The recipient's choice for this tab (a replay or a refresh keeps it); never written to the greeting. */
const MUTE_KEY = "qrs:sound-muted";

let engineChunk: Promise<SoundEngine | null> | null = null;
/** The engine chunk, fetched once per page and only for a greeting with sound. */
function loadEngine(): Promise<SoundEngine | null> {
  engineChunk ??= import("@/lib/sound/engine").then(
    (m) => m.getSoundEngine(),
    () => {
      engineChunk = null; // a failed chunk may be retried by the next greeting
      return null;
    },
  );
  return engineChunk;
}

/** A voice note, a video or a provider's player is (or may be) playing in this greeting: decorative sound waits. */
function mediaBusy(root: HTMLElement): boolean {
  if (root.querySelector("iframe")) return true;
  for (const m of root.querySelectorAll<HTMLMediaElement>("audio, video")) if (!m.paused && !m.muted) return true;
  return false;
}

export type GreetingSound = {
  /** Call first thing in the tap that opens the greeting (the gesture that may start audio). */
  unlock: () => void;
  /** The recipient's sound control, or null when the greeting has no sound. */
  toggle: React.ReactNode;
};

/**
 * One greeting's sound session (docs/sound-design/README.md).
 *
 * With no `plan` this does nothing at all: no chunk, no fetch, no listener,
 * no control — the greeting behaves exactly as without the feature.
 *
 * With a plan:
 * - while the envelope is sealed, the engine chunk and this greeting's own
 *   sounds are fetched when the browser is idle (nothing plays);
 * - the opening tap unlocks audio (`unlock`), then every cue comes from the
 *   animation itself: the envelope's CSS animations (animationstart), the
 *   opening film's and the world's GSAP timelines (emitSound via the bus);
 * - a cue counts only if it comes from inside this greeting (`root`), sound
 *   is on, and no voice note / video / music player is playing;
 * - leaving a beat, replaying, a hidden page or a starting voice note fades
 *   out what is sounding; a hidden page also suspends audio, which comes back
 *   only with the recipient's next tap or key in the greeting.
 */
export function useGreetingSound({
  plan,
  rootRef,
  beat,
  events,
  labels,
}: {
  plan: SoundPlan | null | undefined;
  rootRef: RefObject<HTMLElement | null>;
  beat: string;
  /** Every cue this greeting can make (vocabulary.ts eventsFor): what is fetched. */
  events: readonly SoundEventId[];
  labels: { name: string; on: string; off: string };
}): GreetingSound {
  const active = !!plan;
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const planRef = useRef(plan);
  const engineRef = useRef<SoundEngine | null>(null);
  const needsGestureRef = useRef(false);
  planRef.current = plan;
  const assetKey = useMemo(() => (plan ? assetsFor(plan, events).join("|") : ""), [plan, events]);

  // The recipient's earlier choice in this tab (after hydration: server and first render agree).
  useEffect(() => {
    if (!active) return;
    try {
      if (sessionStorage.getItem(MUTE_KEY) === "1") {
        mutedRef.current = true;
        setMuted(true);
      }
    } catch {
      /* storage unavailable: sound stays on */
    }
  }, [active]);

  // While sealed: fetch the engine and this greeting's sounds when the browser is idle.
  useEffect(() => {
    if (!active || !assetKey) return;
    let cancelled = false;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 400));
    const handle = idle(() => {
      void loadEngine().then((engine) => {
        if (cancelled || !engine) return;
        engineRef.current = engine;
        engine.setMuted(mutedRef.current);
        void engine.load(assetKey.split("|") as Parameters<SoundEngine["load"]>[0]);
      });
    });
    return () => {
      cancelled = true;
      (window.cancelIdleCallback ?? window.clearTimeout)(handle as number);
    };
  }, [active, assetKey]);

  // Cues → sound: only this greeting's, only when sound is on and no media is playing.
  useEffect(() => {
    if (!active) return;
    return addSoundSink((event, source) => {
      const root = rootRef.current;
      const p = planRef.current;
      const engine = engineRef.current;
      if (!root || !p || !engine || !source || !root.contains(source) || mutedRef.current) return;
      if (mediaBusy(root)) return;
      const gain = eventGain(p, event);
      if (gain <= 0) return;
      engine.play(SOUND_EVENTS[event].asset, { gain, rate: PRESET_MIX[p.preset].rate, key: event });
    });
  }, [active, rootRef]);

  // The envelope's own CSS animations are the clock for its sounds (envelope-luxe.css).
  useEffect(() => {
    const root = rootRef.current;
    if (!active || !root) return;
    const onAnimation = (e: AnimationEvent) => {
      if (e.pseudoElement) return;
      const event = ENVELOPE_ANIMATION_EVENTS[e.animationName];
      if (event) emitSound(event, e.target as Element);
    };
    // A voice note or video starts: what is sounding gives way at once (`play` doesn't bubble; capture sees it).
    const onPlay = (e: Event) => {
      const m = e.target;
      if (m instanceof HTMLMediaElement && !m.muted) engineRef.current?.stopAll(120);
    };
    // Back from a hidden page: audio returns only with the recipient's next gesture here.
    const onGesture = () => {
      if (!needsGestureRef.current || mutedRef.current) return;
      needsGestureRef.current = false;
      unlockAudio();
    };
    root.addEventListener("animationstart", onAnimation);
    root.addEventListener("play", onPlay, true);
    root.addEventListener("pointerdown", onGesture, true);
    root.addEventListener("keydown", onGesture, true);
    return () => {
      root.removeEventListener("animationstart", onAnimation);
      root.removeEventListener("play", onPlay, true);
      root.removeEventListener("pointerdown", onGesture, true);
      root.removeEventListener("keydown", onGesture, true);
    };
  }, [active, rootRef]);

  // A hidden page or leaving it: silence now, and no sound in the background.
  useEffect(() => {
    if (!active) return;
    const quiet = () => {
      engineRef.current?.stopAll(60);
      suspendAudio();
      needsGestureRef.current = true;
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") quiet();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", quiet);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", quiet);
    };
  }, [active]);

  // A new beat: what belonged to the last one fades (the opening's sounds carry into the letter they reveal).
  const lastBeat = useRef(beat);
  useEffect(() => {
    const from = lastBeat.current;
    lastBeat.current = beat;
    if (!active || from === beat) return;
    if (from === "opening" && beat === "message") return;
    engineRef.current?.stopAll(beat === "opening" ? 120 : 220);
    if (beat === "opening") engineRef.current?.resetCues();
  }, [active, beat]);

  // Unmount (navigation, closing a preview): nothing keeps sounding.
  useEffect(() => {
    if (!active) return;
    return () => engineRef.current?.stopAll(60);
  }, [active]);

  const unlock = useCallback(() => {
    if (!active || mutedRef.current) return;
    needsGestureRef.current = false;
    unlockAudio();
    engineRef.current?.resetCues();
    // A very fast tap (before the idle fetch): start loading now; cues that arrive before decoding are skipped.
    if (!engineRef.current)
      void loadEngine().then((engine) => {
        if (!engine) return;
        engineRef.current = engine;
        engine.setMuted(mutedRef.current);
        if (planRef.current) void engine.load(assetsFor(planRef.current, events));
      });
  }, [active, events]);

  const onToggle = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    try {
      sessionStorage.setItem(MUTE_KEY, next ? "1" : "0");
    } catch {
      /* not remembered */
    }
    if (!next) unlockAudio(); // turning sound on is itself a gesture
    engineRef.current?.setMuted(next);
  }, []);

  return {
    unlock,
    toggle: active ? <SoundToggle muted={muted} onToggle={onToggle} labels={labels} /> : null,
  };
}
