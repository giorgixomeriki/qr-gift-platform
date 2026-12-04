"""Sakura Dream backdrop: Fuji at dusk over a lake, sakura on the shore. Original, procedural."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from common import hexc, gradient_stops, fbm, over, screen, grain, smooth

OUT = sys.argv[1]
W, H = 1080, 1350
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
X, Y = xx / W, yy / H
HORIZON = 0.655

# ---------------------------------------------------------------- sky
SUNX, SUNY, SUNR = 0.482, 0.262, 0.03
d_sun = np.sqrt(((X - SUNX) * W / H) ** 2 + ((Y - SUNY) * 1.25) ** 2)
sky = gradient_stops(
    np.clip(d_sun / 0.72, 0, 1),
    [(0.0, "#fbe2b0"), (0.07, "#f4c48e"), (0.18, "#eba39f"), (0.32, "#b9779a"), (0.5, "#5f467c"), (0.72, "#272a5c"), (1.0, "#0e1532")],
)
# the horizon keeps a band of afterglow
sky = screen(sky, gradient_stops(np.clip((Y - 0.3) / 0.35, 0, 1), [(0, "#000000"), (1, "#7a4a6a")]) * 0.45)
sky = screen(sky, hexc("#ffdca8") * (np.exp(-((d_sun / 0.06) ** 2)) * 0.7)[..., None])

# stars, faint, only high up
rng = np.random.default_rng(3)
stars = np.zeros((H, W), np.float32)
for _ in range(260):
    sx, sy = rng.random() * W, (rng.random() ** 1.6) * H * 0.34
    stars[int(sy), int(sx)] = rng.random() ** 2 * 0.9 + 0.1
stars = ndi.gaussian_filter(stars, 0.7) * 3.2
stars *= np.clip(1 - Y / 0.3, 0, 1)
sky = screen(sky, np.clip(stars, 0, 1)[..., None] * hexc("#fff4e8"))

# stratus clouds lit from below by the sunset
cl = fbm(H, W, 220, 6, seed=11, stretch=(0.22, 1.6))
band = 0.8 * np.exp(-(((Y - 0.17) / 0.035) ** 2)) + 0.9 * np.exp(-(((Y - 0.36) / 0.04) ** 2)) * np.clip(np.abs(X - 0.48) / 0.25, 0, 1)
cmask = smooth((cl - 0.52) / 0.25) * band
lit = gradient_stops(np.clip(d_sun / 0.6, 0, 1), [(0, "#ffd7a6"), (0.35, "#f1a7a8"), (0.7, "#8a5f8e"), (1, "#3a3468")])
cloud_col = lit
sky = over(sky, np.clip(cloud_col, 0, 1), np.clip(cmask * 0.75, 0, 1))

# the sun, low on the right, half behind the far ridge
sun_a = smooth((SUNR - np.sqrt(((X - SUNX) * W / H) ** 2 + (Y - SUNY) ** 2)) / 0.003)
sun_col = gradient_stops(np.clip((Y - (SUNY - SUNR)) / (2 * SUNR), 0, 1), [(0, "#fff2d2"), (1, "#f8cf92")])
img = over(sky, sun_col, sun_a)

# ---------------------------------------------------------------- Fuji
CX, TOP = 0.47, 0.272
d = np.abs(X - CX)
half = 0.034
de = np.sqrt(np.maximum(d - half, 0) ** 2 + 0.0004) - 0.02
ridge_noise = (fbm(1, W, 40, 4, seed=5)[0] - 0.5) * 0.006
crater = np.where(d < half + 0.01, 0.0022 * np.sin((X - CX) * 260) ** 2, 0)
prof = TOP + 0.43 * np.maximum(de, 0) ** 0.86 + ridge_noise[None, :] + crater
# slight shoulder on the right flank
prof += 0.010 * np.exp(-(((X - (CX + 0.17)) / 0.05) ** 2))
fuji = Y > prof
fuji_a = smooth((Y - prof) * H / 1.6)

# rock: backlit by the sun behind the summit; haze thickens toward the base
side = np.clip((X - CX) / 0.35, -1, 1)
height = np.clip((Y - TOP) / (HORIZON - TOP), 0, 1)
theta = np.arctan2(X - CX, np.maximum(Y - TOP + 0.01, 0.001))
gul = fbm(1, 2048, 70, 4, seed=21)[0]
fgul = fbm(1, 2048, 150, 3, seed=22)[0]
streak = gul[np.clip(((theta + 1.6) / 3.2 * 2047).astype(int), 0, 2047)]
rock = gradient_stops((side + 1) / 2, [(0, "#1d1d45"), (0.5, "#2b2858"), (1, "#3a2f5e")])
rock = rock * (0.9 + 0.16 * streak[..., None] * np.clip(1 - height * 1.4, 0, 1)[..., None])
haze = gradient_stops(height, [(0, "#000000"), (0.5, "#4a3d70"), (1, "#a57594")])
rock = screen(rock, haze * 0.6 * height[..., None])

# snow cap: fingers run down the gullies (radial from the summit)
fing = fgul[np.clip(((theta + 1.6) / 3.2 * 2047 * 2.2).astype(int) % 2048, 0, 2047)]
snow_depth = 0.055 + 0.06 * smooth((fing - 0.4) / 0.35) * smooth(1 - np.abs(theta) / 1.25)
dist_from_top = (Y - prof) + 0.0
snow_a = smooth((snow_depth - (Y - TOP)) * H / 9) * fuji_a
snow_col = gradient_stops((side + 1) / 2, [(0, "#7f7aae"), (0.45, "#a79ccb"), (0.55, "#c7b2d4"), (1, "#d9b9cf")])
snow_col = snow_col * (0.88 + 0.16 * streak[..., None])
snow_col = screen(snow_col, hexc("#ffd8b8") * (np.exp(-(((Y - TOP) / 0.025) ** 2)) * 0.45)[..., None])
snow_a = ndi.gaussian_filter(snow_a, 2.2) * fuji_a
mountain = over(rock, snow_col, snow_a)
img = over(img, mountain, fuji_a)

# rim light along the right ridge
edge = np.abs(Y - prof) < 0.0018
rim = ndi.gaussian_filter(edge.astype(np.float32), 1.4) * 1.3
img = screen(img, rim[..., None] * hexc("#ffd6b0") * (np.exp(-((np.abs(X - SUNX) / 0.16) ** 1.5)))[..., None])
bloom = ndi.gaussian_filter(np.clip(img - 0.78, 0, 1), (18, 18, 0))
img = screen(img, bloom * 1.6)

# low cloud wrapping the mountain's waist (in front of it)
waist = fbm(H, W, 150, 5, seed=31, stretch=(0.25, 2.0))
wm = smooth((waist - 0.5) / 0.3) * np.exp(-(((Y - 0.53) / 0.022) ** 2)) * 0.55
img = over(img, gradient_stops(np.clip(X, 0, 1), [(0, "#8a6c98"), (0.5, "#d79aa6"), (1, "#8a6c98")]), wm)

# ---------------------------------------------------------------- far ridges
def ridge(base, amp, scale, seed):
    n = fbm(1, W, scale, 5, seed=seed)[0]
    return base - amp * n


r1 = ridge(0.615, 0.05, 260, 41)
r1_a = smooth((Y - r1[None, :]) * H / 1.5)
r1_col = gradient_stops(np.clip((Y - 0.56) / 0.12, 0, 1), [(0, "#7d5f8d"), (1, "#5b4878")])

img = over(img, r1_col, r1_a)
mist = np.exp(-(((Y - 0.625) / 0.02) ** 2)) * (0.55 + 0.45 * fbm(H, W, 120, 4, seed=4, stretch=(0.3, 3)))
img = over(img, hexc("#e9b2b0"), mist * 0.55)

r2 = ridge(0.66, 0.035, 140, 42)
r2_a = smooth((Y - r2[None, :]) * H / 1.3)
img = over(img, gradient_stops(np.clip((Y - 0.62) / 0.06, 0, 1), [(0, "#3e3466"), (1, "#2a2550")]), r2_a)


# sakura crowns along the far shore
def crowns(img, n, base_y, ymin, size, seed, shade="#2a2550", light="#f2a9bd", dim=1.0, trunks=False, speck=6, edges=False):
    rng = np.random.default_rng(seed)
    a = np.zeros((H, W), np.float32)
    c = np.zeros((H, W, 3), np.float32)
    ta = np.zeros((H, W), np.float32)
    for i in range(n):
        tx = (i + 0.2 + rng.random() * 0.6) / n
        if edges: tx = [0.06, 0.2, 0.8, 0.95, 0.33][i % 5]
        ty = base_y[int(tx * (W - 1))]
        r = size * (0.7 + rng.random() * 0.6)
        cx, cy = tx * W, ty * H - r * H * 0.9
        if trunks:
            for k in range(3):
                ang = -np.pi / 2 + (k - 1) * 0.5 + rng.normal(0, 0.12)
                L = r * H * (0.7 + rng.random() * 0.4)
                for t in np.linspace(0, 1, 60):
                    px, py = cx + np.cos(ang) * L * t * 0.9, ty * H + np.sin(ang) * L * t
                    rr_ = max(1.0, (1 - t) * r * W * 0.06)
                    y0, y1, x0, x1 = int(py - rr_), int(py + rr_) + 1, int(px - rr_), int(px + rr_) + 1
                    if 0 <= y0 < H and 0 <= x0 < W:
                        ta[y0:y1, x0:x1] = 1
        for j in range(90):
            ang = rng.random() * np.pi * 2
            rr = rng.random() ** 0.7 * r
            bx = cx + np.cos(ang) * rr * W * 1.25
            by = cy + np.sin(ang) * rr * H * 0.55
            br = (0.14 + rng.random() * 0.2) * r * W
            x0, x1 = int(max(0, bx - br * 2)), int(min(W, bx + br * 2))
            y0, y1 = int(max(0, by - br * 2)), int(min(H, by + br * 2))
            if x1 <= x0 or y1 <= y0:
                continue
            sx, sy = np.mgrid[y0:y1, x0:x1]
            dd = np.sqrt((sx - by) ** 2 + (sy - bx) ** 2) / br
            blob = smooth((1 - dd) / 0.5)
            # lit from the sky above and the sunset behind: tops and the side toward the summit glow
            up = np.clip((cy + r * H * 0.4 - sx) / (r * H * 1.2), 0, 1)
            lightness = np.clip(0.25 + 0.75 * up, 0, 1) * dim
            col = hexc(shade) * (1 - lightness[..., None]) + hexc(light) * lightness[..., None]
            m = blob > a[y0:y1, x0:x1]
            c[y0:y1, x0:x1][m] = col[m]
            a[y0:y1, x0:x1] = np.maximum(a[y0:y1, x0:x1], blob)
    sp = fbm(H, W, speck, 3, seed=seed + 100)
    c = c * (0.72 + 0.5 * sp[..., None])
    a = a * smooth((sp + a - 0.75) / 0.25)
    img = over(img, hexc(shade) * 0.6, ndi.gaussian_filter(ta, 0.8) * 0.9)
    return over(img, c, a)


img = crowns(img, 30, r2, 0, 0.014, 5, shade="#3a2d5c", light="#d78ca8", dim=0.7, speck=4)

# ---------------------------------------------------------------- lake (reflection)
LAKE0, LAKE1 = 0.675, 0.9
lake = (Y > LAKE0)
src_y = np.clip(2 * LAKE0 - Y, 0, 1)
ripple = (fbm(H, W, 30, 3, seed=61, stretch=(0.12, 2.5)) - 0.5)
sx_ = np.clip(xx + ripple * 14 * np.clip((Y - LAKE0) / 0.2, 0.2, 1), 0, W - 1)
sy_ = np.clip(src_y * H + ripple * 4, 0, H - 1)
refl = np.stack([ndi.map_coordinates(img[..., k], [sy_, sx_], order=1) for k in range(3)], -1)
refl = ndi.gaussian_filter(refl, (2.5, 1.0, 0))
refl = refl * hexc("#a7a6d6") * 0.78
# the sun's path on the water
path = np.exp(-(((X - SUNX) / (0.012 + 0.06 * (Y - LAKE0))) ** 2)) * (ripple > 0.04) * np.clip((Y - LAKE0) / 0.06, 0, 1) * np.clip(1 - (Y - LAKE0) / 0.2, 0, 1) * 0.5
refl = screen(refl, (path * 0.85)[..., None] * hexc("#ffd59a"))
img = np.where(lake[..., None], refl, img)
img = over(img, hexc("#e7b4b4"), np.exp(-(((Y - LAKE0) / 0.003) ** 2)) * 0.25)

# ---------------------------------------------------------------- near shore with sakura trees
r3 = ridge(0.86, 0.06, 300, 77) + 0.04 * (X[0] - 0.5) ** 2
r3_a = smooth((Y - r3[None, :]) * H / 1.2)
img = over(img, gradient_stops(np.clip((Y - 0.84) / 0.14, 0, 1), [(0, "#17163a"), (1, "#0a0b1f")]), r3_a)
img = crowns(img, 4, r3 + 0.012, 0, 0.07, 9, shade="#3b2448", light="#f4b8c8", dim=0.95, trunks=True, speck=7, edges=True)

# ---------------------------------------------------------------- finish
vig = np.clip(1 - 0.55 * (((X - 0.5) / 0.75) ** 2 + ((Y - 0.48) / 0.85) ** 2), 0.5, 1)
img = img * vig[..., None]
img = grain(img, 0.014)
out = Image.fromarray((np.clip(img, 0, 1) ** (1 / 1.0) * 255).astype(np.uint8), "RGB")
out.save(f"{OUT}/sakura-dusk-1080.png")
print("ok")
