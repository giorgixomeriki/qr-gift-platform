#!/usr/bin/env python3
"""
QR STARR — original procedural sound library (docs/sound-design/README.md).

Every sound here is synthesised from scratch with numpy/scipy: filtered noise,
damped resonators and short sine "grains". No recordings, samples or sound
libraries are used, so the output is an original work made for QR STARR with
no third-party rights in it (see docs/sound-design/SOUND-ASSETS.md).

Deterministic: each sound has its own fixed seed, so re-running this script
reproduces the same masters byte-for-byte (the MP3 encoder is also
deterministic for the same input and settings).

  python3 -I docs/sound-design/build/synth_sounds.py            # writes public/customer/sound/*.mp3
  python3 -I docs/sound-design/build/synth_sounds.py --wav DIR  # also keeps the 16-bit WAV masters in DIR

Requires: python3 with numpy + scipy, and `lame` on PATH (MP3 encoder).
Loudness: every sound is normalised to the same K-weighted, gated loudness
(about -20 LUFS-style, measured here) with peaks held at or below -1.5 dBFS,
so the mix levels in src/lib/sound/vocabulary.ts are the only level decisions.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np
from scipy import signal

SR = 44100
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
OUT = os.path.join(ROOT, "public", "customer", "sound")
TARGET_LOUDNESS = -20.0  # dB, K-weighted gated RMS (see loudness())
PEAK_CEILING = 10 ** (-1.5 / 20)


# ----------------------------------------------------------------------------- primitives


def n_of(sec: float) -> int:
    return int(round(sec * SR))


def t_of(n: int) -> np.ndarray:
    return np.arange(n) / SR


def white(rng: np.random.Generator, n: int) -> np.ndarray:
    return rng.standard_normal(n)


def pink(rng: np.random.Generator, n: int) -> np.ndarray:
    """1/f noise by spectral shaping (soft, natural — the base of paper and air)."""
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = f[1]
    spec /= np.sqrt(f)
    x = np.fft.irfft(spec, n)
    return x / (np.std(x) + 1e-12)


def bp(x: np.ndarray, lo: float, hi: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, [lo, min(hi, SR / 2 - 100)], btype="band", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def lp(x: np.ndarray, fc: float, order: int = 2) -> np.ndarray:
    return signal.sosfilt(signal.butter(order, fc, btype="low", fs=SR, output="sos"), x)


def hp(x: np.ndarray, fc: float, order: int = 2) -> np.ndarray:
    return signal.sosfilt(signal.butter(order, fc, btype="high", fs=SR, output="sos"), x)


def swept_lp(x: np.ndarray, fc: np.ndarray) -> np.ndarray:
    """A one-pole low-pass whose cutoff follows `fc` sample by sample (smooth tonal motion)."""
    a = np.exp(-2 * np.pi * np.clip(fc, 20, SR / 2.2) / SR)
    y = np.empty_like(x)
    s = 0.0
    for i in range(len(x)):
        s = (1 - a[i]) * x[i] + a[i] * s
        y[i] = s
    return y


def swept_lp2(x: np.ndarray, fc: np.ndarray) -> np.ndarray:
    return swept_lp(swept_lp(x, fc), fc)


def raised(n: int) -> np.ndarray:
    """Raised-cosine 0→1 over n samples (click-free attacks)."""
    if n <= 1:
        return np.ones(max(n, 1))
    return 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n))


def env_ar(n: int, attack: float, release: float, curve: float = 1.0) -> np.ndarray:
    """Attack (raised cosine) then exponential-ish release to the end of n samples."""
    a = min(n_of(attack), n)
    e = np.zeros(n)
    e[:a] = raised(a)
    r = n - a
    if r > 0:
        e[a:] = np.exp(-np.linspace(0, 1, r) * (release * curve))
    return e


def bell(n: int, peak: float) -> np.ndarray:
    """Smooth swell: rises to 1 at `peak` (0–1 of length) and falls back to 0."""
    x = np.linspace(0, 1, n)
    up = np.clip(x / max(peak, 1e-6), 0, 1)
    down = np.clip((1 - x) / max(1 - peak, 1e-6), 0, 1)
    return np.where(x <= peak, np.sin(up * np.pi / 2) ** 2, np.sin(down * np.pi / 2) ** 2)


def mix(*parts: np.ndarray) -> np.ndarray:
    """Sum signals of different lengths (padded with silence)."""
    out = np.zeros(max(len(p) for p in parts))
    for p in parts:
        out[: len(p)] += p
    return out


def place(buf: np.ndarray, at: float, x: np.ndarray, gain: float = 1.0) -> None:
    i = n_of(at)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(x))
    buf[i:j] += x[: j - i] * gain


def grain(rng: np.random.Generator, dur: float, lo: float, hi: float, attack: float = 0.0008) -> np.ndarray:
    """A tiny filtered-noise event (a paper fibre, a crumb of wax, a leaf edge)."""
    n = max(n_of(dur), 16)
    g = bp(white(rng, n + 256), lo, hi)[256:]
    a = max(n_of(attack), 2)
    e = np.exp(-np.linspace(0, 6, n))
    e[:a] *= raised(a)
    return g * e


def resonator(dur: float, freq: float, decay: float, phase: float = 0.0) -> np.ndarray:
    n = n_of(dur)
    t = t_of(n)
    return np.sin(2 * np.pi * freq * t + phase) * np.exp(-t / decay)


def chime(dur: float, f0: float, ratios: list[float], amps: list[float], decays: list[float], attack: float = 0.002) -> np.ndarray:
    """Glass/bell-like tone: a few (in)harmonic partials with their own decays."""
    n = n_of(dur)
    t = t_of(n)
    x = np.zeros(n)
    for r, a, d in zip(ratios, amps, decays):
        f = f0 * r
        if f >= SR / 2 - 500:
            continue
        x += a * np.sin(2 * np.pi * f * t) * np.exp(-t / d)
    an = n_of(attack)
    x[:an] *= raised(an)
    return x


def soften(x: np.ndarray, threshold_db: float = -18, ratio: float = 3.0, attack: float = 0.002, release: float = 0.06) -> np.ndarray:
    """A gentle downward compressor (peak envelope follower): tames clustered transients without clipping."""
    peak = np.max(np.abs(x)) + 1e-12
    y = x / peak
    thr = 10 ** (threshold_db / 20)
    ga, gr = np.exp(-1 / (attack * SR)), np.exp(-1 / (release * SR))
    env = 0.0
    out = np.empty_like(y)
    for i, v in enumerate(np.abs(y)):
        env = ga * env + (1 - ga) * v if v > env else gr * env + (1 - gr) * v
        gain = 1.0 if env <= thr else (thr * (env / thr) ** (1 / ratio)) / env
        out[i] = y[i] * gain
    return out


def fade_edges(x: np.ndarray, fin: float = 0.002, fout: float = 0.012) -> np.ndarray:
    a, b = n_of(fin), n_of(fout)
    x = x.copy()
    x[:a] *= raised(a)
    x[-b:] *= raised(b)[::-1]
    return x


def trim(x: np.ndarray, floor_db: float = -62) -> np.ndarray:
    """Drop the silent tail (below floor relative to peak) and end on a short fade."""
    peak = np.max(np.abs(x)) + 1e-12
    thr = peak * 10 ** (floor_db / 20)
    idx = np.where(np.abs(x) > thr)[0]
    end = min(len(x), (idx[-1] if len(idx) else len(x) - 1) + n_of(0.02))
    return fade_edges(x[:end], 0.0015, 0.02)


def loudness(x: np.ndarray) -> float:
    """K-weighting approximation (high-pass ~60 Hz + ~+4 dB above 1.5 kHz), 50 ms blocks, gated at -50 dB."""
    k = hp(x, 60) + 0.58 * hp(x, 1500)
    blk = n_of(0.05)
    blocks = [np.mean(k[i : i + blk] ** 2) for i in range(0, max(len(k) - blk, 1), blk // 2)]
    blocks = np.array([b for b in blocks if b > 0])
    if not len(blocks):
        return -120.0
    ungated = 10 * np.log10(np.mean(blocks))
    kept = blocks[10 * np.log10(blocks) > max(-70, ungated - 20)]
    return 10 * np.log10(np.mean(kept if len(kept) else blocks))


def master(x: np.ndarray, top_cut: float = 11000) -> np.ndarray:
    """Remove DC/rumble and harsh top, normalise loudness, hold the peak (a soft knee, never a hard clip)."""
    x = hp(x, 70, 2)
    x = lp(x, top_cut, 2)
    x = trim(x)
    gain = 10 ** ((TARGET_LOUDNESS - loudness(x)) / 20)
    x = x * gain
    peak = np.max(np.abs(x))
    if peak > PEAK_CEILING:
        # Gentle: scale down rather than distort (transient sounds land a little under the target loudness).
        x = x * (PEAK_CEILING / peak)
    return x


# ----------------------------------------------------------------------------- the sounds


def seal_break(rng):
    """Wax seal gives: a muffled 'thock', two or three dry cracks, a few crumbs."""
    buf = np.zeros(n_of(0.42))
    # body: a small, dense object being flexed (no sub-bass)
    body = mix(resonator(0.12, 420, 0.018) * 0.55, resonator(0.1, 980, 0.011, 0.6) * 0.35, resonator(0.08, 1650, 0.007, 1.1) * 0.2)
    body[: n_of(0.0015)] *= raised(n_of(0.0015))
    place(buf, 0.004, body, 0.8)
    place(buf, 0.0, lp(white(rng, n_of(0.03)), 900) * env_ar(n_of(0.03), 0.002, 9), 0.35)
    # cracks
    t = 0.006
    for k in range(3):
        place(buf, t, grain(rng, rng.uniform(0.006, 0.014), 1400, 6500, 0.0006), rng.uniform(0.55, 1.0) * (1 - k * 0.18))
        t += rng.uniform(0.012, 0.03)
    # crumbs
    for _ in range(rng.integers(5, 8)):
        at = rng.uniform(0.07, 0.3)
        place(buf, at, grain(rng, rng.uniform(0.002, 0.006), 2500, 8000), rng.uniform(0.08, 0.22) * np.exp(-(at - 0.07) * 6))
    return buf


def flap_open(rng):
    """The flap lifts off its fold: a paper swell whose colour brightens, with fine crinkle."""
    dur = 0.7
    n = n_of(dur)
    base = pink(rng, n)
    lowb = bp(base, 500, 1800)
    highb = bp(base, 1600, 6000)
    mix = np.linspace(0, 1, n) ** 0.8
    swell = bell(n, 0.32) * (1 + 0.12 * np.sin(2 * np.pi * 7 * t_of(n)))
    x = (lowb * (1 - mix) * 0.9 + highb * mix * 0.7) * swell
    # the fold releasing: a soft initial creak
    place(x, 0.0, bp(white(rng, n_of(0.05)), 700, 2400) * env_ar(n_of(0.05), 0.003, 6), 0.9)
    # crinkle, denser at the swell
    for _ in range(46):
        at = rng.beta(2.2, 3.0) * 0.6
        place(x, at, grain(rng, rng.uniform(0.003, 0.011), 2200, 7800), rng.uniform(0.05, 0.22) * (0.4 + bell(100, 0.32)[int(at / 0.7 * 99)]))
    return x


def letter_slide(rng):
    """The card rises out of the pocket: a smooth paper-on-paper slide."""
    dur = 0.8
    n = n_of(dur)
    base = pink(rng, n)
    fc = 900 + 2600 * bell(n, 0.45)
    x = swept_lp2(hp(base, 350), fc) * bell(n, 0.36) * 1.6
    for _ in range(8):
        at = rng.uniform(0.08, 0.6)
        place(x, at, grain(rng, rng.uniform(0.002, 0.006), 2600, 7000), rng.uniform(0.03, 0.08))
    return x


def paper_set(rng):
    """A card is set down: a breath of air pushed out, the light contact of paper, a short settle."""
    buf = np.zeros(n_of(0.48))
    air = bp(pink(rng, n_of(0.22)), 220, 1100) * env_ar(n_of(0.22), 0.025, 7)
    place(buf, 0.0, air, 0.9)
    tap = bp(white(rng, n_of(0.06)), 700, 3200) * env_ar(n_of(0.06), 0.0015, 12)
    tap += resonator(0.06, 310, 0.012) * 0.25
    place(buf, 0.03, tap, 0.85)
    settle = bp(pink(rng, n_of(0.2)), 900, 4000) * env_ar(n_of(0.2), 0.02, 6)
    place(buf, 0.05, settle, 0.3)
    return buf


def paper_toss(rng):
    """A card tossed into place: a quick swish that falls in pitch, with a light flutter."""
    dur = 0.55
    n = n_of(dur)
    t = t_of(n)
    fc = 5200 * np.exp(-t * 3.2) + 900
    flutter = 1 + 0.35 * np.sin(2 * np.pi * (22 - 12 * t / dur) * t) * np.exp(-t * 3)
    x = swept_lp2(hp(pink(rng, n), 600), fc) * env_ar(n, 0.05, 5.5) * flutter * 1.4
    place(x, 0.4, bp(white(rng, n_of(0.05)), 800, 3000) * env_ar(n_of(0.05), 0.002, 10), 0.35)
    return x


def vellum_draw(rng):
    """A sheet of vellum drawn away: long, silky and crisp, very soft."""
    dur = 1.7
    n = n_of(dur)
    base = pink(rng, n)
    silk = bp(base, 1800, 7500) * 0.7 + bp(base, 450, 1500) * 0.35
    x = silk * bell(n, 0.3) * (1 + 0.08 * np.sin(2 * np.pi * 3.1 * t_of(n)))
    for _ in range(30):
        at = rng.uniform(0.15, 1.3)
        place(x, at, grain(rng, rng.uniform(0.002, 0.005), 4000, 9500), rng.uniform(0.03, 0.09) * bell(100, 0.3)[int(at / dur * 99)])
    return x


def pen_write(rng):
    """A fine pen on good paper: a few unhurried strokes, then lifted. Quiet by design."""
    dur = 1.9
    buf = np.zeros(n_of(dur))
    t = 0.02
    while t < dur - 0.25:
        sd = rng.uniform(0.11, 0.26)
        sn = n_of(sd)
        centre = rng.uniform(2600, 4600)
        stroke = bp(white(rng, sn + 512), centre * 0.6, centre * 1.45)[512:]
        speed = np.sin(np.linspace(0, np.pi, sn)) ** 1.5
        texture = 1 + 0.5 * lp(white(rng, sn), 90)  # paper tooth
        stroke *= speed * np.clip(texture, 0.2, 2)
        # the nib's tiny catches
        for _ in range(rng.integers(2, 6)):
            place(stroke, rng.uniform(0, sd * 0.9), grain(rng, 0.0025, 3500, 8000), 0.5)
        place(buf, t, stroke, rng.uniform(0.6, 1.0) * (0.85 if t > 1.2 else 1))
        t += sd + rng.uniform(0.03, 0.11)
    return lp(buf, 7500)


def seal_press(rng):
    """Warm wax pressed by a seal: a soft, muffled press and a small give — never a thump."""
    buf = np.zeros(n_of(0.5))
    press = bp(pink(rng, n_of(0.2)), 160, 620) * env_ar(n_of(0.2), 0.012, 9)
    place(buf, 0.0, press, 1.0)
    t = t_of(n_of(0.16))
    body = np.sin(2 * np.pi * (230 - 60 * t / 0.16) * t) * np.exp(-t / 0.035)
    body[: n_of(0.004)] *= raised(n_of(0.004))
    place(buf, 0.006, body, 0.35)
    squish = bp(white(rng, n_of(0.12)), 700, 2300) * env_ar(n_of(0.12), 0.02, 7)
    place(buf, 0.03, squish, 0.28)
    return buf


def leaves_rustle(rng):
    """Leaves at a window: two soft gusts of fine rustle over a little air."""
    dur = 1.9
    n = n_of(dur)
    x = bp(pink(rng, n), 350, 1800) * bell(n, 0.45) * 0.3
    for c, w, cnt in ((0.45, 0.35, 70), (1.15, 0.4, 55)):
        for _ in range(cnt):
            at = float(np.clip(rng.normal(c, w * 0.45), 0.02, dur - 0.08))
            place(x, at, grain(rng, rng.uniform(0.008, 0.035), 1500, 7500, 0.003), rng.uniform(0.04, 0.16))
    return x


def petal_breeze(rng):
    """A warm breath of air carrying petals: slow swell, airy, with the faintest flutter."""
    dur = 2.7
    n = n_of(dur)
    t = t_of(n)
    fc = 700 + 450 * np.sin(2 * np.pi * 0.55 * t + 0.6) + 300 * np.sin(2 * np.pi * 1.3 * t)
    x = swept_lp2(hp(pink(rng, n), 180), fc) * bell(n, 0.35) * 1.4
    x += bp(pink(rng, n), 2500, 6500) * bell(n, 0.4) * 0.05
    for _ in range(24):
        at = rng.uniform(0.3, 2.2)
        place(x, at, grain(rng, rng.uniform(0.01, 0.03), 3000, 6000, 0.004), rng.uniform(0.02, 0.06))
    return x


PENTA = [1760.0, 1975.5, 2217.5, 2637.0, 2960.0, 3520.0, 3951.1, 4434.9]


def gold_dust(rng):
    """Gold dust in the light: a scatter of tiny glassy grains, rising and settling."""
    dur = 2.4
    buf = np.zeros(n_of(dur))
    for _ in range(54):
        at = float(np.clip(rng.gamma(3.0, 0.22), 0.0, dur - 0.45))
        f0 = float(rng.choice(PENTA)) * float(rng.choice([1, 1, 0.5]))
        d = rng.uniform(0.08, 0.38)
        g = chime(d * 4, f0, [1, 2.76, 5.4], [1, 0.22, 0.06], [d, d * 0.5, d * 0.25])
        place(buf, at, g, rng.uniform(0.04, 0.13))
    air = hp(pink(rng, len(buf)), 5000) * bell(len(buf), 0.3) * 0.03
    return buf + air


def shimmer_soft(rng):
    """A short, restrained shimmer for light passing over a surface or small sparks."""
    dur = 1.3
    buf = np.zeros(n_of(dur))
    notes = sorted(rng.choice(PENTA, size=12))
    for i, f0 in enumerate(notes):
        at = 0.02 + i * 0.045 + rng.uniform(0, 0.02)
        d = rng.uniform(0.12, 0.3)
        place(buf, at, chime(d * 4, float(f0), [1, 2.76], [1, 0.15], [d, d * 0.4]), 0.06 + 0.04 * np.sin(i / 11 * np.pi))
    return buf


def starr_ignite(rng):
    """The Starr ignites: a soft bloom of warm air and one quiet, clear bell."""
    dur = 2.3
    n = n_of(dur)
    t = t_of(n)
    fc = 300 + 2600 * np.exp(-((t - 0.12) ** 2) / 0.012) * (t > 0.0)
    bloom = swept_lp2(hp(pink(rng, n), 160), fc) * env_ar(n, 0.03, 5) * 1.3
    tone = chime(dur, 523.25, [1, 2.0, 3.01, 4.17], [1, 0.32, 0.12, 0.05], [0.9, 0.5, 0.3, 0.2], attack=0.006) * 0.16
    x = bloom + tone
    for k in range(9):
        at = 0.12 + k * 0.06 + rng.uniform(0, 0.03)
        place(x, at, chime(0.6, float(rng.choice(PENTA)), [1, 2.76], [1, 0.12], [0.14, 0.06]), 0.035)
    return x


def confetti_burst(rng):
    """Cut paper released: a muffled puff, then a light scatter of paper landing — no bang."""
    dur = 1.45
    buf = np.zeros(n_of(dur))
    puff = bp(pink(rng, n_of(0.12)), 220, 1300) * env_ar(n_of(0.12), 0.006, 10)
    place(buf, 0.0, puff, 0.35)
    for _ in range(80):
        at = float(np.clip(0.03 + rng.gamma(2.2, 0.14), 0.03, dur - 0.05))
        place(buf, at, lp(grain(rng, rng.uniform(0.003, 0.009), 2200, 7200, 0.0025), 6500), rng.uniform(0.08, 0.2) * np.exp(-at * 1.2))
    for _ in range(10):
        at = rng.uniform(0.5, 1.2)
        place(buf, at, bp(white(rng, n_of(0.02)), 900, 3200) * env_ar(n_of(0.02), 0.001, 12), rng.uniform(0.05, 0.12))
    return soften(buf, -20, 3.0, attack=0.0005)


def confetti_flutter(rng):
    """The cut paper hops once: a small flutter."""
    dur = 0.7
    buf = np.zeros(n_of(dur))
    for _ in range(26):
        at = float(np.clip(rng.gamma(2.0, 0.08), 0.0, dur - 0.05))
        place(buf, at, lp(grain(rng, rng.uniform(0.004, 0.009), 2500, 7000, 0.0025), 6500), rng.uniform(0.1, 0.18))
    return soften(buf, -18, 3.0)


def shutter_glide(rng):
    """Two velvet-covered panels glide: a soft felt movement that eases in and out."""
    dur = 1.95
    n = n_of(dur)
    x = np.linspace(0, 1, n)
    ease = np.where(x < 0.5, 16 * x**5, 1 - (-2 * x + 2) ** 5 / 2)  # derivative-shaped speed of expo/quint inOut
    speed = np.gradient(ease)
    speed /= speed.max()
    felt = bp(pink(rng, n), 160, 900) * speed
    fabric = bp(pink(rng, n), 1100, 3200) * speed * (0.6 + 0.4 * lp(white(rng, n), 30) * 3) * 0.18
    out = felt + fabric
    stop = lp(pink(rng, n_of(0.14)), 600) * env_ar(n_of(0.14), 0.01, 10)
    place(out, 1.62, stop, 0.25)
    return out


def point_tick(rng):
    """Minimal's full stop: one delicate tap of a pencil point on card."""
    buf = np.zeros(n_of(0.22))
    tick = grain(rng, 0.004, 2000, 6000, 0.0004)
    place(buf, 0.0, tick, 0.9)
    place(buf, 0.0, mix(resonator(0.08, 1850, 0.012) * 0.25, resonator(0.06, 640, 0.01, 0.4) * 0.18))
    return buf


def close_soft(rng):
    """The greeting comes to rest: a slow breath of warm air with a very low, soft bowl tone."""
    dur = 3.2
    n = n_of(dur)
    t = t_of(n)
    breath = swept_lp2(hp(pink(rng, n), 120), 500 + 500 * bell(n, 0.4)) * bell(n, 0.38) * 0.9
    bowl = chime(dur, 196.0, [1, 2.71, 5.15], [1, 0.25, 0.06], [1.6, 0.9, 0.4], attack=0.35)
    bowl2 = chime(dur, 196.6, [1, 2.71], [1, 0.2], [1.6, 0.9], attack=0.35)
    tone = (bowl + bowl2) * 0.5 * (1 - np.exp(-t / 0.5)) * 0.18
    return breath + tone


SOUNDS = {
    "seal-break": (seal_break, 101),
    "flap-open": (flap_open, 102),
    "letter-slide": (letter_slide, 103),
    "paper-set": (paper_set, 104),
    "paper-toss": (paper_toss, 105),
    "vellum-draw": (vellum_draw, 106),
    "pen-write": (pen_write, 107),
    "seal-press": (seal_press, 108),
    "leaves-rustle": (leaves_rustle, 109),
    "petal-breeze": (petal_breeze, 110),
    "gold-dust": (gold_dust, 111),
    "shimmer-soft": (shimmer_soft, 112),
    "starr-ignite": (starr_ignite, 113),
    "confetti-burst": (confetti_burst, 114),
    "confetti-flutter": (confetti_flutter, 115),
    "shutter-glide": (shutter_glide, 116),
    "point-tick": (point_tick, 117),
    "close-soft": (close_soft, 118),
}


def write_wav(path: str, x: np.ndarray) -> None:
    pcm = np.clip(np.round(x * 32767), -32768, 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--wav", help="also keep WAV masters in this directory")
    ap.add_argument("--only", nargs="*", help="only these ids")
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    manifest = []
    for sid, (fn, seed) in SOUNDS.items():
        if args.only and sid not in args.only:
            continue
        rng = np.random.default_rng(seed)
        x = master(fn(rng))
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(args.wav or tmp, f"{sid}.wav")
            if args.wav:
                os.makedirs(args.wav, exist_ok=True)
            write_wav(wav, x)
            mp3 = os.path.join(OUT, f"{sid}.mp3")
            # Mono VBR (quality 4), no ID3 tags (no metadata beyond the LAME/Xing header).
            subprocess.run(["lame", "--quiet", "-m", "m", "-V", "4", "--noreplaygain", "-t", wav, mp3], check=True)
        data = open(mp3, "rb").read()
        manifest.append(
            {
                "id": sid,
                "file": f"customer/sound/{sid}.mp3",
                "seed": seed,
                "generator": fn.__name__,
                "durationMs": round(len(x) / SR * 1000),
                "bytes": len(data),
                "peakDbfs": round(20 * np.log10(np.max(np.abs(x)) + 1e-12), 2),
                "loudnessDb": round(loudness(x), 2),
                "sha256": hashlib.sha256(data).hexdigest(),
            }
        )
        print(f"{sid:18s} {manifest[-1]['durationMs']:5d} ms {len(data)/1024:6.1f} KiB  peak {manifest[-1]['peakDbfs']:6.2f} dBFS  loud {manifest[-1]['loudnessDb']:6.2f}")
    if not args.only:
        with open(os.path.join(os.path.dirname(__file__), "manifest.json"), "w") as f:
            json.dump({"sampleRate": SR, "encoder": "lame -m m -V 4 --noreplaygain -t", "sounds": manifest}, f, indent=2)
            f.write("\n")
        total = sum(m["bytes"] for m in manifest)
        print(f"total {len(manifest)} sounds, {total/1024:.1f} KiB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
