"""
Create Your Own — realistic backgrounds rendered for QR Starr (original, procedural).

  velvet-*.webp     grayscale crushed-velvet drape (tinted by the sender's colour in CSS, multiply)
  satin-*.webp      grayscale satin/silk folds (tinted the same way)
  candlelight-*.webp warm candle glow with out-of-focus bokeh
  moonlit-*.webp    moon over night clouds, faint stars, mist
  studio-*.webp     seamless paper studio backdrop with soft light falloff

  python3 scenes.py <out_dir>
Deterministic (seeded). Portrait 1080x1350 + 720x900 encodes.
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

OUT = sys.argv[1]
W, H = 1080, 1350
rng = np.random.default_rng(29)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
u, v = xx / W, yy / H


def noise(scale, octaves=4, seed=0):
    r = np.random.default_rng(seed)
    acc = np.zeros((H, W), np.float32)
    amp = 1.0
    for o in range(octaves):
        n = r.standard_normal((H, W)).astype(np.float32)
        acc += gaussian_filter(n, scale / (2 ** o)) * amp * (2 ** o) ** 0.5
        amp *= 0.5
    acc -= acc.min()
    return acc / (acc.max() + 1e-6)


def save(name, rgb):
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    for w in (1080, 720):
        im.resize((w, int(w * H / W)), Image.LANCZOS).save(f"{OUT}/{name}-{w}.webp", "WEBP", quality=82, method=6)


def gray(a):
    return np.repeat((a * 255)[..., None], 3, axis=2)


# Velvet: long vertical drapes, crushed pile (fine noise), sheen on fold crests.
warp = noise(260, 1, 1) * 0.10
folds = np.sin((u + warp) * np.pi * 7.0 + np.sin(v * 3.1) * 0.6)
crest = np.clip(folds, 0, 1) ** 3
valley = np.clip(-folds, 0, 1)
pile = noise(1.4, 2, 2)
light = 0.36 + 0.40 * crest - 0.24 * valley + (pile - 0.5) * 0.06 + 0.10 * (1 - v)
light = gaussian_filter(light, 3.0) + (pile - 0.5) * 0.05
save("velvet", gray(np.clip(light, 0, 1) * 0.95 + 0.04))

# Satin: broad diagonal folds with bright specular ridges.
d = (u * 0.8 + v * 0.55) + noise(320, 1, 3) * 0.35
s = np.sin(d * np.pi * 3.4 + np.sin(u * 4.0) * 0.8)
spec = np.exp(-((s - 0.95) ** 2) / 0.02)
sat = 0.42 + 0.26 * s + 0.30 * spec
sat = gaussian_filter(sat, 6.0)
save("satin", gray(np.clip(sat, 0, 1) * 0.9 + 0.05))

# Candlelight: warm dark room, a glow low-centre, bokeh discs.
base = np.stack([np.full((H, W), 26.0), np.full((H, W), 14.0), np.full((H, W), 10.0)], 2)
g = np.exp(-(((u - 0.5) / 0.42) ** 2 + ((v - 0.78) / 0.32) ** 2))
glow = np.stack([255 * g, 168 * g, 92 * g], 2) * 0.85
img = base + glow
bok = np.zeros((H, W, 3), np.float32)
for i in range(46):
    cx, cy = rng.uniform(0, W), rng.uniform(H * 0.25, H)
    r = rng.uniform(18, 70)
    a = rng.uniform(0.15, 0.55) * np.exp(-((cy / H - 0.75) ** 2) / 0.2)
    disc = np.clip((r - np.hypot(xx - cx, yy - cy)) / 3.0, 0, 1)
    ring = np.clip(1 - np.abs(np.hypot(xx - cx, yy - cy) - r * 0.92) / 4, 0, 1) * 0.35
    col = np.array([255, rng.uniform(170, 215), rng.uniform(90, 140)], np.float32)
    bok += (disc * 0.8 + ring)[..., None] * col * a
img = img + gaussian_filter(bok, (2, 2, 0))
img += (noise(1.0, 1, 5)[..., None] - 0.5) * 6
save("candlelight", img)

# Moonlit: deep blue sky, moon with halo, drifting clouds, stars, low mist.
sky = np.stack([10 + 22 * (1 - v), 16 + 34 * (1 - v), 40 + 60 * (1 - v)], 2)
mx, my, mr = W * 0.7, H * 0.2, 62
dist = np.hypot(xx - mx, yy - my)
halo = np.exp(-(dist / 330) ** 2) * 0.55 + np.exp(-(dist / 120) ** 2) * 0.5
sky += np.stack([halo * 150, halo * 165, halo * 200], 2)
moon = np.clip((mr - dist) / 2.0, 0, 1)
maria = 1 - 0.18 * gaussian_filter((noise(6, 2, 8) > 0.6).astype(np.float32), 4)
sky = sky * (1 - moon[..., None]) + (moon * maria)[..., None] * np.array([238, 240, 232], np.float32)
stars = (rng.random((H, W)) > 0.9993).astype(np.float32) * (1 - v) * (dist > 200)
sky += gaussian_filter(stars, 0.7)[..., None] * 900
cl = noise(160, 2, 9)
cloud = gaussian_filter(np.clip((cl - 0.5) * 2.2, 0, 1), 8) * (0.35 + 0.65 * np.exp(-(dist / 420) ** 2))
sky = sky * (1 - cloud[..., None] * 0.55) + cloud[..., None] * np.array([70, 82, 112], np.float32) * 0.9
mist = np.clip((v - 0.72) * 3, 0, 1) * (0.5 + 0.5 * noise(60, 3, 10))
sky += mist[..., None] * np.array([40, 50, 75], np.float32)
save("moonlit", sky)

# Studio: seamless paper sweep, warm neutral, light from upper left, floor curve.
lum = 0.86 - 0.22 * np.hypot((u - 0.3) * 1.1, (v - 0.25) * 0.9) - 0.10 * np.clip((v - 0.68) * 3, 0, 1) ** 2
lum += (noise(1.0, 1, 11) - 0.5) * 0.012 + (noise(40, 3, 12) - 0.5) * 0.03
studio = np.stack([lum * 250, lum * 240, lum * 228], 2)
save("studio", studio)
print("ok")
