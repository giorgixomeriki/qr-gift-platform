/**
 * The page's one AudioContext, created only inside a user gesture.
 *
 * Browsers (iOS Safari above all) start audio only from a gesture: the
 * context is created — or resumed — synchronously in the tap that opens the
 * greeting (or that turns sound on), and a one-sample silent buffer is played
 * in the same tap, which is what unlocks iOS. Never created on page load, so
 * no "AudioContext was not allowed to start" warning and no audio session is
 * taken before the recipient asks for anything.
 *
 * Kept apart from the engine (which is loaded on demand) because the gesture
 * cannot wait for a chunk to arrive. Every failure is swallowed: no Web Audio
 * = silence, never an error in the greeting.
 */

type Ctor = typeof AudioContext;

let shared: AudioContext | null = null;
let failed = false;
/** performance.now() of the last unlock: a context still resuming may be given cues for a moment. */
let unlockedAt = -Infinity;

function audioContextCtor(): Ctor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** The context if one exists (never creates one). */
export function currentAudioContext(): AudioContext | null {
  return shared && shared.state !== "closed" ? shared : null;
}

/** Call synchronously inside a user gesture. Returns the context, or null if this browser has no usable Web Audio. */
export function unlockAudio(): AudioContext | null {
  if (failed) return null;
  try {
    if (!shared || shared.state === "closed") {
      const Ctx = audioContextCtor();
      if (!Ctx) {
        failed = true;
        return null;
      }
      shared = new Ctx({ latencyHint: "interactive" });
    }
    const ctx = shared;
    unlockedAt = performance.now();
    if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
    // iOS: a sound started inside the gesture is what actually opens the output.
    const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
    return ctx;
  } catch {
    failed = true;
    shared = null;
    return null;
  }
}

/** True while cues may be scheduled: running, or resuming right after an unlock. */
export function audioReady(ctx: { state: string } | null, now = performance.now()): boolean {
  if (!ctx) return false;
  if (ctx.state === "running") return true;
  return ctx.state === "suspended" && now - unlockedAt < 600;
}

/** Hidden page / navigating away: stop the clock (no sound in the background). Resumed only by a later gesture. */
export function suspendAudio(): void {
  const ctx = currentAudioContext();
  if (ctx && ctx.state === "running") void ctx.suspend().catch(() => undefined);
  unlockedAt = -Infinity;
}

/** For tests (verify script): forget the shared context. */
export function resetAudioForTests(): void {
  shared = null;
  failed = false;
  unlockedAt = -Infinity;
}
