"""Procedural photographic plates for the theme worlds (numpy/scipy/Pillow)."""
import sys, math
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

OUT = "/private/tmp/claude-501/s/183198826397/scratchpad/th/out/"
W, H = 1080, 1350


def lin(h):
    h = h.lstrip("#")
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x > 0.0031308, 1.055 * x ** (1 / 2.4) - 0.055, 12.92 * x)


def tonemap(x, exposure=1.0):
    x = x * exposure
    return x / (1 + x * 0.35)  # soft shoulder


def save(rgb, name, alpha=None):
    a = (to_srgb(rgb) * 255).round().astype(np.uint8)
    if alpha is not None:
        a = np.dstack([a, (np.clip(alpha, 0, 1) * 255).astype(np.uint8)])
        im = Image.fromarray(a, "RGBA")
    else:
        im = Image.fromarray(a, "RGB")
    im.save(OUT + name + ".png")
    return im


rng = np.random.default_rng(11)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def disc(img, cx, cy, r, col, soft=0.12, ring=0.35):
    """A bokeh disc: flat with a slightly brighter rim (lens), soft edge."""
    x0, x1 = int(max(0, cx - r - 4)), int(min(W, cx + r + 4))
    y0, y1 = int(max(0, cy - r - 4)), int(min(H, cy + r + 4))
    if x1 <= x0 or y1 <= y0:
        return
    d = np.hypot(xx[y0:y1, x0:x1] - cx, yy[y0:y1, x0:x1] - cy) / r
    body = np.clip((1 - d) / soft, 0, 1)
    rim = np.exp(-((d - 0.93) / 0.07) ** 2) * ring
    img[y0:y1, x0:x1] += (body * (1 + rim))[..., None] * col


def grain(img, s=0.012):
    return img + rng.normal(0, s, img.shape).astype(np.float32) * (img.mean(-1, keepdims=True) ** 0.5 + 0.05)


def bday_ground():
    # deep warm amber-rose room, a golden glow low-centre, out-of-focus party lights
    g = np.zeros((H, W, 3), np.float32)
    top, mid, low = lin("#2e0f0e"), lin("#7c2d22"), lin("#b85a36")
    t = yy / H
    base = np.where((t < 0.55)[..., None], top + (mid - top) * (t / 0.55)[..., None], mid + (low - mid) * ((t - 0.55) / 0.45)[..., None])
    g += base
    glow = np.exp(-(((xx - W * 0.38) / (W * 0.42)) ** 2 + ((yy - H * 0.66) / (H * 0.3)) ** 2))
    g += glow[..., None] * lin("#ffb257") * 0.7
    b = np.zeros_like(g)
    cols = [lin("#ffc879"), lin("#ffd9a0"), lin("#f6a2a6"), lin("#ffe3b8"), lin("#7fc9bf")]
    near = np.zeros_like(g)
    for i in range(46):
        r = rng.uniform(14, 46)
        cx, cy = rng.uniform(-40, W + 40), rng.uniform(H * 0.05, H)
        k = rng.choice(len(cols), p=[0.34, 0.24, 0.18, 0.16, 0.08])
        disc(b, cx, cy, r, cols[k] * rng.uniform(0.1, 0.42))
    for i in range(12):
        r = rng.uniform(80, 150)
        cx, cy = rng.uniform(-60, W + 60), rng.uniform(0, H)
        k = rng.choice(len(cols), p=[0.4, 0.25, 0.15, 0.2, 0.0])
        disc(near, cx, cy, r, cols[k] * rng.uniform(0.05, 0.12), soft=0.3, ring=0.15)
    b = gaussian_filter(b, (1.6, 1.6, 0)) + gaussian_filter(near, (9, 9, 0))
    g = g + b
    g = g * np.clip(1 - 0.6 * (((xx / W - 0.45) ** 2 + (yy / H - 0.6) ** 2) * 2.4), 0.25, 1)[..., None]  # vignette
    g = grain(tonemap(g, 1.05), 0.008)
    save(g, "bday-ground")


def firework(acc, cx, cy, n, speed, col_core, col_tail, life=1.0, droop=1.0, crackle=0.0, willow=False):
    """Long-exposure firework: each star's ballistic path drawn as a fading trail."""
    dirs = rng.normal(size=(n, 3))
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    for d in dirs:
        v = d[:2] * speed * rng.uniform(0.85, 1.12) * (0.55 + 0.45 * abs(d[2]) ** 0.0)
        p = np.array([cx, cy], np.float64)
        steps = int(60 * life)
        drag = 0.962 if not willow else 0.95
        for s in range(steps):
            f = s / steps
            v = v * drag + np.array([0, 0.075 * droop * (2.6 if willow else 1.0)])
            q = p + v
            # brightness: hot at the head end of the trail, fading
            ign = min(1.0, f / 0.12)
            br = ign * ign * (1 - f) ** (1.1 if not willow else 0.7) * 0.32
            col = col_core * (1 - f) + col_tail * f
            seg = int(max(2, np.hypot(*(q - p))))
            for k in range(seg):
                x, y = p + (q - p) * (k / seg)
                ix, iy = int(x), int(y)
                if 0 <= ix < W and 0 <= iy < H:
                    acc[iy, ix] += col * br * 0.9
            p = q
        if crackle and rng.random() < crackle:
            for _ in range(6):
                x, y = p + rng.normal(0, 9, 2)
                ix, iy = int(x), int(y)
                if 0 <= ix < W and 0 <= iy < H:
                    acc[iy, ix] += col_core * 1.6


def celebration_fireworks():
    acc = np.zeros((H, W, 3), np.float32)
    gold_core, gold_tail = lin("#ffd07a") * 1.0, lin("#ff6f0a") * 0.8
    firework(acc, W * 0.84, H * 0.12, 180, 11.5, gold_core, gold_tail, life=1.0, crackle=0.5)
    firework(acc, W * 0.13, H * 0.6, 110, 8, gold_core, gold_tail * 1.1, life=0.9, crackle=0.3)
    firework(acc, W * 0.97, H * 0.45, 80, 6.5, lin("#ffe9c2"), lin("#ffb347") * 0.5, life=1.4, willow=True)
    firework(acc, W * 0.52, H * 0.02, 60, 5.5, lin("#fff0d0"), lin("#f4a340") * 0.5, life=0.8, crackle=0.6)
    # glitter falling through the lower sky
    for _ in range(260):
        x, y = rng.uniform(0, W), rng.uniform(H * 0.3, H)
        acc[int(y), int(x)] += lin("#ffd38a") * rng.uniform(0.2, 1.4)
    core = gaussian_filter(acc, (0.9, 0.9, 0))
    bloom = gaussian_filter(acc, (4, 4, 0)) * 1.6 + gaussian_filter(acc, (30, 30, 0)) * 4
    img = tonemap(core * 1.4 + bloom, 1.0)
    save(img, "fireworks")  # on black: composited with screen


def celebration_sky():
    # midnight blue with a faint warm haze low where the bursts light the smoke
    g = np.zeros((H, W, 3), np.float32)
    t = (yy / H)[..., None]
    g += lin("#070a22") * (1 - t) + lin("#151b4a") * t
    haze = gaussian_filter(rng.random(((H + 7) // 8, (W + 7) // 8)).astype(np.float32), 6)
    haze = np.kron(haze, np.ones((8, 8)))[:H, :W]
    g += (haze[..., None] - haze.mean()) * lin("#3a3f80") * 0.9
    g += np.exp(-(((xx - W * 0.7) / 380) ** 2 + ((yy - H * 0.22) / 330) ** 2))[..., None] * lin("#8a5a2a") * 0.22
    for _ in range(420):
        x, y = rng.uniform(0, W), rng.uniform(0, H * 0.8)
        g[int(y), int(x)] += lin("#e8ecff") * rng.uniform(0.05, 0.6)
    g = grain(tonemap(g, 1.0), 0.006)
    save(g, "celebration-sky")




def fbm(h, w, octaves=6, base=4, seed=0):
    r = np.random.default_rng(seed)
    acc = np.zeros((h, w), np.float32)
    amp = 1.0
    for o in range(octaves):
        n = base * 2 ** o
        g = r.random((n + 1, int(n * w / h) + 2)).astype(np.float32)
        im = Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        acc += (np.asarray(im, np.float32) / 255 - 0.5) * amp
        amp *= 0.55
    return acc


def fibres(h, w, n=2500, seed=1, length=18):
    r = np.random.default_rng(seed)
    acc = np.zeros((h, w), np.float32)
    for _ in range(n):
        x, y = r.uniform(0, w), r.uniform(0, h)
        a = r.uniform(0, np.pi)
        L = r.uniform(length * 0.4, length)
        for t in np.linspace(0, L, int(L)):
            ix, iy = int(x + np.cos(a) * t + np.sin(t * 0.3) * 1.5), int(y + np.sin(a) * t)
            if 0 <= ix < w and 0 <= iy < h:
                acc[iy, ix] += 1
    return gaussian_filter(acc, 0.6)


def shade(height, light=(-1, -1.2), k=6.0):
    gy, gx = np.gradient(height)
    return np.clip(1 + (gx * light[0] + gy * light[1]) * k, 0.4, 1.6)


def bday_ground_light():
    g = np.zeros((H, W, 3), np.float32)
    t = (yy / H)[..., None]
    top, low = lin("#f6d6b4"), lin("#e98a5c")
    g += top * (1 - t) ** 1.2 + low * (1 - (1 - t) ** 1.2)
    glow = np.exp(-(((xx - W * 0.7) / (W * 0.5)) ** 2 + ((yy - H * 0.25) / (H * 0.35)) ** 2))
    g += glow[..., None] * lin("#fff0d8") * 0.35
    b = np.zeros_like(g)
    cols = [lin("#fff1cf"), lin("#ffe0a6"), lin("#ffd0c8"), lin("#fff8ea")]
    for i in range(55):
        r = rng.uniform(16, 52)
        cx, cy = rng.uniform(-40, W + 40), rng.uniform(0, H)
        k = rng.choice(len(cols))
        disc(b, cx, cy, r, cols[k] * rng.uniform(0.08, 0.3))
    near = np.zeros_like(g)
    for i in range(10):
        disc(near, rng.uniform(-60, W + 60), rng.uniform(0, H), rng.uniform(90, 160), lin("#fff3dc") * rng.uniform(0.05, 0.12), soft=0.3, ring=0.1)
    g = g * 0.92 + gaussian_filter(b, (1.6, 1.6, 0)) + gaussian_filter(near, (9, 9, 0))
    g = g * np.clip(1 - 0.35 * (((xx / W - 0.5) ** 2 + (yy / H - 0.45) ** 2) * 2.0), 0.55, 1)[..., None]
    save(grain(g, 0.006), "bday-ground")


def elegant_plaster():
    h = fbm(H, W, 7, 3, seed=4) * 1.0 + fbm(H, W, 4, 40, seed=5) * 0.25
    sh = shade(gaussian_filter(h, 1.2), k=22)
    base = lin("#2a2623")
    t = (yy / H)[..., None]
    g = base * (1.05 - 0.4 * t) * sh[..., None] * (1 + 0.08 * h[..., None])
    g += np.exp(-(((xx - W * 0.25) / (W * 0.6)) ** 2 + ((yy - H * 0.1) / (H * 0.5)) ** 2))[..., None] * lin("#4a4038") * 0.25
    save(grain(g, 0.005), "elegant-ground")


def cotton_card(name="cotton-card", tone="#fbf8f2", size=768, seed=9, strength=1.0):
    global H, W, yy, xx
    H0, W0 = H, W
    H = W = size
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    f = fibres(H, W, n=int(1800 * strength), seed=seed, length=16)
    h = fbm(H, W, 6, 8, seed=seed) * 0.6 + f * 0.25
    sh = shade(gaussian_filter(h, 0.8), k=1.6 * strength)
    g = lin(tone) * sh[..., None] * (1 - 0.02 * f[..., None])
    save(grain(g, 0.004), name)
    H, W = H0, W0
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def minimal_ground():
    # warm plaster wall; the window shadow is applied in CSS from the existing light map
    h = fbm(H, W, 6, 4, seed=21) * 0.6 + fbm(H, W, 3, 60, seed=22) * 0.15
    sh = shade(gaussian_filter(h, 1.0), k=6)
    t = (yy / H)[..., None]
    g = (lin("#ece6dc") * (1 - t) + lin("#ddd5c8") * t) * sh[..., None]
    save(grain(g, 0.004), "minimal-ground")


def deckle_sheet():
    # handmade cotton sheet with torn deckle edges (alpha), 4:5
    global H, W, yy, xx
    H0, W0 = H, W
    W, H = 900, 1080
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    m = 22
    e = fbm(H, W, 5, 30, seed=31) * 7 + fbm(H, W, 3, 220, seed=32) * 3
    d = np.minimum.reduce([xx - m, W - 1 - m - xx, yy - m, H - 1 - m - yy]) + e
    alpha = np.clip(d / 6 + 0.5, 0, 1)
    thin = np.clip(1 - d / 26, 0, 1)  # deckle edges are thinner, translucent
    alpha = alpha * (1 - 0.35 * thin)
    f = fibres(H, W, n=3200, seed=33, length=20)
    h = fbm(H, W, 6, 6, seed=34) * 0.7 + f * 0.3
    sh = shade(gaussian_filter(h, 0.8), k=1.8)
    g = lin("#fdfaf3") * sh[..., None] * (1 - 0.03 * f[..., None]) * (1 - 0.05 * thin[..., None])
    save(grain(g, 0.004), "deckle-sheet", alpha=alpha)
    H, W = H0, W0
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


if __name__ == "__main__":
    for name in sys.argv[1:]:
        globals()[name]()
        print("ok", name)
