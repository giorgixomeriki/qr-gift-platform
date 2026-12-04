"""Shared helpers for the Sakura Dream artwork (all procedural, original)."""
import numpy as np
from scipy import ndimage as ndi

RNG = np.random.default_rng(20261129)


def hexc(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def gradient_stops(t, stops):
    """t: array 0..1; stops: [(pos, hex)] -> rgb array."""
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,), np.float32)
    pos = [p for p, _ in stops]
    cols = [hexc(c) for _, c in stops]
    for i in range(len(stops) - 1):
        a, b = pos[i], pos[i + 1]
        m = (t >= a) & (t <= b)
        u = smooth((t[m] - a) / max(b - a, 1e-6))[..., None]
        out[m] = cols[i] * (1 - u) + cols[i + 1] * u
    out[t < pos[0]] = cols[0]
    out[t > pos[-1]] = cols[-1]
    return out


def fbm(h, w, scale, octaves=5, seed=0, stretch=(1.0, 1.0)):
    """Fractal value noise in 0..1 (sum of blurred random fields)."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    s = scale
    for _ in range(octaves):
        gh, gw = max(2, int(h / (s * stretch[0]))), max(2, int(w / (s * stretch[1])))
        g = rng.random((gh, gw)).astype(np.float32)
        z = ndi.zoom(g, (h / gh, w / gw), order=3)[:h, :w]
        if z.shape != (h, w):
            z = np.pad(z, ((0, h - z.shape[0]), (0, w - z.shape[1])), mode="edge")
        out += amp * z
        tot += amp
        amp *= 0.5
        s /= 2
    out /= tot
    out = (out - out.min()) / (out.max() - out.min() + 1e-6)
    return out


def over(dst, src_rgb, alpha):
    a = alpha[..., None] if alpha.ndim == 2 else alpha
    return dst * (1 - a) + src_rgb * a


def screen(a, b):
    return 1 - (1 - a) * (1 - b)


def grain(img, amount=0.018, seed=7):
    rng = np.random.default_rng(seed)
    n = rng.normal(0, 1, img.shape[:2]).astype(np.float32)
    n = ndi.gaussian_filter(n, 0.6)
    return np.clip(img + n[..., None] * amount, 0, 1)
