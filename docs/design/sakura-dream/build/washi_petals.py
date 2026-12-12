"""Sakura Dream: washi fibre tile (soft-light relief) and the sakura petal atlas (8 shapes x 4 grades)."""
import sys, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from common import hexc, smooth, fbm

OUT = sys.argv[1]

# ---------------------------------------------------------------- washi (tileable, around mid-grey)
N = 512
rng = np.random.default_rng(42)
img = Image.new("L", (N, N), 128)
dr = ImageDraw.Draw(img)
for i in range(520):
    x, y = rng.random() * N, rng.random() * N
    a = rng.random() * math.pi * 2
    L = 20 + rng.random() ** 2 * 140
    curl = (rng.random() - 0.5) * 0.04
    val = 128 + int((rng.random() - 0.35) * 70)
    w = 1 if rng.random() < 0.8 else 2
    pts = []
    for k in range(int(L)):
        a += curl + rng.normal(0, 0.03)
        x += math.cos(a)
        y += math.sin(a)
        pts.append((x, y))
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            dr.line([(p[0] + ox, p[1] + oy) for p in pts], fill=val, width=w)
arr = np.asarray(img, np.float32) / 255
arr = ndi.gaussian_filter(arr, 0.6, mode="wrap")
# cloudy formation of the sheet (thick and thin pulp), tileable by wrap-blurring noise
cloud = ndi.gaussian_filter(rng.random((N, N)).astype(np.float32), 22, mode="wrap")
cloud = (cloud - cloud.mean()) / (cloud.std() + 1e-6)
speck = ndi.gaussian_filter(rng.random((N, N)).astype(np.float32), 0.8, mode="wrap")
speck = (speck - speck.mean()) / (speck.std() + 1e-6)
arr = arr + cloud * 0.035 + speck * 0.012
arr = np.clip(arr, 0, 1)
Image.fromarray((arr * 255).astype(np.uint8), "L").convert("RGB").save(f"{OUT}/washi-512.png")

# ---------------------------------------------------------------- petal atlas
TW, TH, COLS, ROWS = 256, 256, 8, 4
GRADES = [("#c9577c", "#f1a9bf"), ("#de86a2", "#fad0dc"), ("#eeb0c2", "#fff0f3"), ("#f2d0d6", "#fffaf6")]
atlas = np.zeros((TH * ROWS, TW * COLS, 4), np.float32)
yy, xx = np.mgrid[0:TH, 0:TW].astype(np.float32)
for si in range(COLS):
    r = np.random.default_rng(100 + si)
    length = 0.82 + r.random() * 0.12
    width = 0.50 + r.random() * 0.16
    asym = (r.random() - 0.5) * 0.18
    notch_d = 0.07 + r.random() * 0.08
    notch_w = 0.12 + r.random() * 0.08
    bend = (r.random() - 0.5) * 0.25
    fold = (r.random() - 0.5) * 1.2
    # local coords: u from heel (0) to tip (1), v across (-1..1)
    cx = TW / 2
    u = 1 - (yy - TH * (1 - length) / 2) / (TH * length)
    u = np.clip(u, -0.2, 1.3)
    xc = cx + (bend * (u**2) * TW * 0.3)
    v = (xx - xc) / (TW * width / 2)
    v = v - asym * u
    peak = 0.64 + r.random() * 0.08
    rise = 0.13 + 0.87 * np.sin(np.pi / 2 * np.clip(u / peak, 0, 1)) ** 1.3
    cap = np.sqrt(np.clip(1 - ((u - peak) / (1 - peak)) ** 2, 0, 1)) ** 0.8
    half = np.where(u < peak, rise, cap) * 0.98
    inside = (u > 0) & (u < 1) & (np.abs(v) < half)
    notch = (u > 1 - notch_d * (1 - np.abs(v) / notch_w)) & (np.abs(v) < notch_w)
    edge = np.minimum((half - np.abs(v)) * TW * width / 2, (1 - u) * TH * length)
    a = smooth(edge / 1.6) * inside * ~notch
    wav = 1 + 0.03 * np.sin(v * 18 + si)
    a *= smooth(((half * wav) - np.abs(v)) * TW * width / 2 / 1.4 + 0.5)
    a = ndi.gaussian_filter(a, 0.6)
    for gi, (heel, tip) in enumerate(GRADES):
        t = smooth(np.clip(u / 0.85, 0, 1))[..., None]
        col = hexc(heel) * (1 - t) + hexc(tip) * t
        veins = 1 - 0.06 * (np.cos(v / np.maximum(u, 0.08) * 7) ** 10) * (u > 0.1)
        crease = 1 - 0.12 * smooth((v * np.sign(fold) + 0.2) / 0.8) * abs(fold)
        trans = 1 + 0.1 * np.exp(-edge / 6)  # thin margin lets light through
        col = col * (veins * crease * trans)[..., None]
        tile = np.dstack([np.clip(col, 0, 1), a])
        atlas[gi * TH : (gi + 1) * TH, si * TW : (si + 1) * TW] = tile
# bleed colour into transparent pixels so mipmaps don't fringe dark (as the rose atlas does)
rgb = atlas[..., :3] * atlas[..., 3:4]
w = atlas[..., 3:4].copy()
for _ in range(6):
    rb = ndi.uniform_filter(rgb, (5, 5, 1))
    wb = ndi.uniform_filter(w, (5, 5, 1))
    fill = w[..., 0] < 0.02
    rgb[fill] = rb[fill]
    w[fill] = wb[fill]
out = np.dstack([np.clip(rgb / np.maximum(w, 1e-4), 0, 1), atlas[..., 3:4]])
im = Image.fromarray((out * 255).astype(np.uint8), "RGBA")
im.save(f"{OUT}/petals-sakura-2048.png")
im.resize((1024, 512), Image.LANCZOS).save(f"{OUT}/petals-sakura-1024.png")
prev = Image.new("RGBA", im.size, (20, 22, 50, 255))
prev.alpha_composite(im)
prev.convert("RGB").resize((1024, 512)).save(f"{OUT}/petals-sakura-preview.jpg")
print("ok")
