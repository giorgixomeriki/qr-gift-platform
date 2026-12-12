import { audioReady, currentAudioContext } from "./audio-context";
import { soundUrl, type SoundAssetId } from "./vocabulary";

/**
 * The sound engine (Web Audio): one per page, shared by every greeting on it,
 * loaded on demand (its own chunk) only where a greeting has sound.
 *
 *   sources → voice gain (fades) → master gain (volume, mute) → soft limiter → speakers
 *
 * - Assets are fetched once and decoded once (cached by id). Decoding happens
 *   before any gesture through an OfflineAudioContext, so the first cue after
 *   the tap is ready at once; where that is unavailable the raw bytes wait and
 *   are decoded on the live context.
 * - A cue is never late: if its sound is not decoded yet, or the context is
 *   not running (a hidden page, no gesture yet), it is dropped, not queued.
 * - At most `maxVoices` sounds at once (the oldest fades out); the same cue
 *   within `dedupMs` plays once (a re-render can never double a sound).
 * - A soft limiter on the master holds overlapping cues below clipping.
 * - Every failure is contained: the engine reports silence, never throws.
 *
 * Dependencies are injected (verify:motion-sound runs it against a fake
 * Web Audio in Node).
 */

export type EngineDeps = {
  /** The live context (created by audio-context.ts inside a gesture), or null. */
  context: () => AudioContext | null;
  fetchBytes: (url: string) => Promise<ArrayBuffer>;
  /** Decode without a live context (OfflineAudioContext); null when unsupported. */
  decodeEarly: ((bytes: ArrayBuffer) => Promise<AudioBuffer>) | null;
  now: () => number;
};

export type PlayOptions = { gain: number; rate?: number; key?: string };
type Voice = { id: SoundAssetId; src: AudioBufferSourceNode; gain: GainNode; startedAt: number; endsAt: number };

const FADE_S = 0.06;

export class SoundEngine {
  private buffers = new Map<SoundAssetId, AudioBuffer>();
  private loading = new Map<SoundAssetId, Promise<void>>();
  private raw = new Map<SoundAssetId, ArrayBuffer>();
  private voices: Voice[] = [];
  private recent = new Map<string, number>();
  private chain: { ctx: AudioContext; master: GainNode; limiter: DynamicsCompressorNode } | null = null;
  private level = 1;
  private muted = false;
  private disposed = false;
  /** Counters for the lab and the tests. */
  readonly stats = { played: 0, dropped: 0, deduped: 0, stolen: 0, failedLoads: 0 };

  constructor(
    private deps: EngineDeps,
    private opts: { maxVoices: number; dedupMs: number } = { maxVoices: 4, dedupMs: 140 },
  ) {}

  /** Fetch and decode these assets (idempotent; failures are remembered as "not available" until retried). */
  load(ids: readonly SoundAssetId[]): Promise<void> {
    return Promise.all(ids.map((id) => this.loadOne(id))).then(() => undefined);
  }

  private loadOne(id: SoundAssetId): Promise<void> {
    if (this.buffers.has(id) || this.raw.has(id)) return Promise.resolve();
    const pending = this.loading.get(id);
    if (pending) return pending;
    const p = this.deps
      .fetchBytes(soundUrl(id))
      .then(async (bytes) => {
        if (this.deps.decodeEarly) {
          try {
            this.buffers.set(id, await this.deps.decodeEarly(bytes.slice(0)));
            return;
          } catch {
            // fall through: decode on the live context later
          }
        }
        this.raw.set(id, bytes);
      })
      .catch(() => {
        this.stats.failedLoads++;
      })
      .finally(() => this.loading.delete(id));
    this.loading.set(id, p);
    return p;
  }

  /** Decode anything still raw on the live context (after a gesture, where early decoding was not possible). */
  private decodeLate(ctx: AudioContext) {
    for (const [id, bytes] of this.raw) {
      this.raw.delete(id);
      void ctx
        .decodeAudioData(bytes)
        .then((b) => void this.buffers.set(id, b))
        .catch(() => {
          this.stats.failedLoads++;
        });
    }
  }

  isLoaded(id: SoundAssetId): boolean {
    return this.buffers.has(id);
  }

  private ensureChain(): AudioContext | null {
    const ctx = this.deps.context();
    if (!ctx) return null;
    if (this.chain?.ctx === ctx) return ctx;
    try {
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.level;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -16;
      limiter.knee.value = 10;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.25;
      master.connect(limiter);
      limiter.connect(ctx.destination);
      this.chain = { ctx, master, limiter };
      this.voices = [];
      if (this.raw.size) this.decodeLate(ctx);
      return ctx;
    } catch {
      return null;
    }
  }

  /** Play a sound now. Returns false when it was dropped (and why is counted in `stats`). */
  play(id: SoundAssetId, { gain, rate = 1, key = id }: PlayOptions): boolean {
    if (this.disposed || this.muted || !(gain > 0)) return this.drop();
    const now = this.deps.now();
    const last = this.recent.get(key);
    if (last !== undefined && now - last < this.opts.dedupMs) {
      this.stats.deduped++;
      return false;
    }
    const ctx = this.ensureChain();
    if (!ctx || !audioReady(ctx, now)) return this.drop();
    const buffer = this.buffers.get(id);
    if (!buffer) return this.drop();
    try {
      this.reap(ctx.currentTime);
      while (this.voices.length >= this.opts.maxVoices) {
        this.fadeOut(this.voices.shift()!, ctx.currentTime, 0.04);
        this.stats.stolen++;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = Math.min(1.5, Math.max(0.5, rate));
      const g = ctx.createGain();
      g.gain.value = Math.min(1.5, gain);
      src.connect(g);
      g.connect(this.chain!.master);
      const t = ctx.currentTime;
      src.start(t);
      const voice: Voice = { id, src, gain: g, startedAt: t, endsAt: t + buffer.duration / src.playbackRate.value };
      src.onended = () => {
        this.voices = this.voices.filter((v) => v !== voice);
        try {
          g.disconnect();
        } catch {
          /* already gone */
        }
      };
      this.voices.push(voice);
      this.recent.set(key, now);
      this.stats.played++;
      // Tests and the lab only: a page that defines `window.__qrsSoundLog = []` gets a record of each sound played.
      const log = (globalThis as { __qrsSoundLog?: unknown[] }).__qrsSoundLog;
      if (Array.isArray(log)) log.push({ id, key, gain: Math.round(gain * 1000) / 1000, rate: src.playbackRate.value, at: Math.round(now) });
      return true;
    } catch {
      return this.drop();
    }
  }

  private drop(): false {
    this.stats.dropped++;
    return false;
  }

  private reap(t: number) {
    this.voices = this.voices.filter((v) => v.endsAt > t);
  }

  private fadeOut(v: Voice, t: number, seconds: number) {
    try {
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setValueAtTime(v.gain.gain.value, t);
      v.gain.gain.linearRampToValueAtTime(0, t + seconds);
      v.src.stop(t + seconds + 0.01);
    } catch {
      /* already stopped */
    }
  }

  /** Fade out everything playing (beat change, media starts, mute, page hidden, unmount). */
  stopAll(fadeMs = 120) {
    const ctx = this.chain?.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const v of this.voices) this.fadeOut(v, t, Math.max(0.005, fadeMs / 1000));
    this.voices = [];
  }

  /** Volume 0–1 (already curved; see volumeToGain), ramped so a change never clicks. */
  setLevel(level: number) {
    this.level = Math.min(1, Math.max(0, level));
    this.applyMaster();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stopAll(80);
    this.applyMaster();
  }

  private applyMaster() {
    const c = this.chain;
    if (!c) return;
    try {
      const t = c.ctx.currentTime;
      c.master.gain.cancelScheduledValues(t);
      c.master.gain.setTargetAtTime(this.muted ? 0 : this.level, t, FADE_S / 3);
    } catch {
      /* closed */
    }
  }

  /** Forget the per-greeting state (a replay starts a fresh lifecycle). */
  resetCues() {
    this.recent.clear();
  }

  activeVoices(): number {
    const t = this.chain?.ctx.currentTime ?? 0;
    this.reap(t);
    return this.voices.length;
  }

  dispose() {
    this.stopAll(20);
    this.disposed = true;
    try {
      this.chain?.master.disconnect();
      this.chain?.limiter.disconnect();
    } catch {
      /* gone */
    }
    this.chain = null;
  }
}

let shared: SoundEngine | null = null;

/** The page's engine (browser dependencies). */
export function getSoundEngine(): SoundEngine {
  if (shared) return shared;
  const Offline = typeof window === "undefined" ? undefined : (window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext);
  let offline: OfflineAudioContext | null = null;
  shared = new SoundEngine({
    context: currentAudioContext,
    fetchBytes: (url) =>
      fetch(url, { credentials: "omit" }).then((r) => {
        if (!r.ok) throw new Error(`sound ${r.status}`);
        return r.arrayBuffer();
      }),
    decodeEarly: Offline
      ? (bytes) => {
          offline ??= new Offline(1, 1, 44100);
          return offline.decodeAudioData(bytes);
        }
      : null,
    now: () => performance.now(),
  });
  return shared;
}
