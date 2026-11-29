"""Sakura Dream: a blossoming cherry bough (transparent), plus a small sprig. Original, procedural."""
import sys, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from common import hexc, smooth

OUT = sys.argv[1]
S = 2  # supersampling


class Canvas:
    def __init__(s, w, h):
        s.w, s.h = w * S, h * S
        s.rgb = np.zeros((s.h, s.w, 3), np.float32)
        s.a = np.zeros((s.h, s.w), np.float32)

    def put(s, x0, y0, rgb, a):
        h, w = a.shape
        X0, Y0 = max(0, x0), max(0, y0)
        X1, Y1 = min(s.w, x0 + w), min(s.h, y0 + h)
        if X1 <= X0 or Y1 <= Y0:
            return
        sa = a[Y0 - y0 : Y1 - y0, X0 - x0 : X1 - x0]
        sr = rgb[Y0 - y0 : Y1 - y0, X0 - x0 : X1 - x0]
        da = s.a[Y0:Y1, X0:X1]
        out_a = sa + da * (1 - sa)
        s.rgb[Y0:Y1, X0:X1] = (sr * sa[..., None] + s.rgb[Y0:Y1, X0:X1] * (da * (1 - sa))[..., None]) / np.maximum(out_a, 1e-5)[..., None]
        s.a[Y0:Y1, X0:X1] = out_a

    def image(s, w, h, shadow=0.45, blur=9, off=(10, 6)):
        rgb, a = s.rgb, s.a
        if shadow:
            sh = ndi.gaussian_filter(np.roll(np.roll(a, off[0] * S, 0), off[1] * S, 1), blur * S) * shadow
            out_a = a + sh * (1 - a)
            rgb = (rgb * a[..., None]) / np.maximum(out_a, 1e-5)[..., None]
            a = out_a
        im = Image.fromarray(np.dstack([np.clip(rgb, 0, 1) * 255, np.clip(a, 0, 1) * 255]).astype(np.uint8), "RGBA")
        return im.resize((w, h), Image.LANCZOS)


def bezier(p0, p1, p2, p3, n):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t**2 * p2 + t**3 * p3


def stroke(cv, pts, w0, w1, rng):
    """A tapered branch along pts (already supersampled px) with bark shading and lenticels."""
    pts = np.asarray(pts, np.float32)
    n = len(pts)
    d = np.gradient(pts, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
    nrm = np.stack([-d[:, 1], d[:, 0]], 1)
    wid = np.linspace(w0, w1, n) * S
    wid *= 1 + 0.08 * np.sin(np.linspace(0, 9, n) + rng.random() * 6)
    x0, y0 = int(pts[:, 0].min() - w0 * S * 2), int(pts[:, 1].min() - w0 * S * 2)
    x1, y1 = int(pts[:, 0].max() + w0 * S * 2), int(pts[:, 1].max() + w0 * S * 2)
    W, H = x1 - x0, y1 - y0
    if W <= 0 or H <= 0:
        return
    # signed offset field: draw bands across the width so we can shade by position across the branch
    across = Image.new("L", (W, H), 0)
    mask = Image.new("L", (W, H), 0)
    da, dm = ImageDraw.Draw(across), ImageDraw.Draw(mask)
    bands = 12
    for b in range(bands):
        f0, f1 = -1 + 2 * b / bands, -1 + 2 * (b + 1) / bands
        L = pts + nrm * (wid[:, None] / 2) * f0
        R = pts + nrm * (wid[:, None] / 2) * f1
        poly = [tuple(p - (x0, y0)) for p in L] + [tuple(p - (x0, y0)) for p in R[::-1]]
        da.polygon(poly, fill=int(255 * (b + 0.5) / bands))
        dm.polygon(poly, fill=255)
    # rounded end
    e = pts[-1] - (x0, y0)
    r = wid[-1] / 2
    dm.ellipse([e[0] - r, e[1] - r, e[0] + r, e[1] + r], fill=255)
    da.ellipse([e[0] - r, e[1] - r, e[0] + r, e[1] + r], fill=128)
    m = np.asarray(mask, np.float32) / 255
    m = ndi.gaussian_filter(m, 0.7)
    t = np.asarray(across, np.float32) / 255  # 0 = one edge, 1 = other edge
    # light from above-left: the upper edge catches the sunset
    light = np.clip(1 - np.abs(t - 0.28) / 0.5, 0, 1) ** 1.5
    base = hexc("#2a1a26")
    hi = hexc("#7a5560")
    col = base[None, None, :] * (1 - light[..., None]) + hi[None, None, :] * light[..., None] * 0.85
    # bark texture: fine streaks along the branch + horizontal lenticels (cherry bark)
    nz = ndi.gaussian_filter(rng.random((H, W)).astype(np.float32), (1.2, 1.2))
    col *= (0.85 + 0.3 * nz)[..., None]
    cv.put(x0, y0, col, m)
    # lenticels
    for i in range(0, n, max(3, int(9 / max(w0 / 10, 0.5)))):
        if rng.random() < 0.45 and wid[i] > 7 * S:
            c = pts[i] + nrm[i] * (rng.random() - 0.5) * wid[i] * 0.6
            ln = wid[i] * (0.25 + rng.random() * 0.25)
            a0 = c - nrm[i] * ln / 2
            a1 = c + nrm[i] * ln / 2
            img = Image.new("L", (int(ln * 2 + 8), int(ln * 2 + 8)), 0)
            ImageDraw.Draw(img).line([tuple(a0 - c + ln + 4), tuple(a1 - c + ln + 4)], fill=200, width=max(1, int(1.3 * S)))
            la = ndi.gaussian_filter(np.asarray(img, np.float32) / 255, 0.6) * 0.55
            cv.put(int(c[0] - ln - 4), int(c[1] - ln - 4), np.broadcast_to(hexc("#a88a8a"), la.shape + (3,)).copy(), la)


PETAL_BASE = hexc("#e27d9b")
PETAL_MID = hexc("#f5b9c9")
PETAL_TIP = hexc("#fff1f2")


def flower(cv, cx, cy, R, rot, tilt, rng, bloom=1.0, glow=0.0):
    """A five-petal cherry blossom with notched petals, veins, a crimson eye and gold-tipped stamens."""
    R *= S
    pad = int(R * 1.25)
    yy, xx = np.mgrid[-pad:pad, -pad:pad].astype(np.float32)
    ct, st = math.cos(rot), math.sin(rot)
    # un-tilt: the flower is a disc seen at an angle
    lx = xx * ct + yy * st
    ly = (-xx * st + yy * ct) / max(math.cos(tilt), 0.35)
    r = np.sqrt(lx**2 + ly**2)
    phi = np.arctan2(ly, lx)
    rgb = np.zeros(xx.shape + (3,), np.float32)
    alpha = np.zeros(xx.shape, np.float32)
    order = list(range(5))
    rng.shuffle(order)
    for k in order:
        ang = k * 2 * math.pi / 5 + rng.normal(0, 0.08)
        u = r * np.cos(phi - ang)  # along the petal
        v = r * np.sin(phi - ang)
        pl = R * bloom * (0.92 + rng.random() * 0.14)
        un = u / pl
        half = pl * 0.40 * np.maximum(np.sin(np.pi * np.clip(un, 0, 1) ** 0.72), 0) ** 0.8 + pl * 0.05
        inside = (un > 0) & (un < 1.0) & (np.abs(v) < half)
        # the notch at the tip
        notch = (un > 0.86 - 0.06 * rng.random()) & (np.abs(v) < pl * 0.09 * (1 - (1 - un) / 0.14))
        edge = np.minimum(half - np.abs(v), (1 - un) * pl)
        pa = smooth(edge / (1.2 * S)) * inside * ~notch
        # wavy margin
        pa *= smooth((half * (0.96 + 0.04 * np.sin(v / pl * 40)) - np.abs(v)) / (1.0 * S) + 0.5)
        tcol = np.clip(un, 0, 1)[..., None]
        col = np.where(tcol < 0.35, PETAL_BASE * (1 - tcol / 0.35) + PETAL_MID * (tcol / 0.35), PETAL_MID * (1 - (tcol - 0.35) / 0.65) + PETAL_TIP * ((tcol - 0.35) / 0.65))
        veins = 1 - 0.07 * (np.cos(v / np.maximum(u, 1) * 26) ** 8) * (un > 0.15)
        rim = 1 - 0.16 * np.exp(-edge / (2.2 * S))  # darker rim separates overlapping petals
        cup = 1 - 0.18 * (v / (half + 1e-3)) ** 2  # the petal curves away from the light at its sides
        col = col * (veins * rim * cup)[..., None]
        if glow:
            col = col + hexc("#ffd9a8") * (glow * np.clip(-ly / (R * 1.2), 0, 1) * 0.35)[..., None]
        rgb = col * pa[..., None] + rgb * (1 - pa[..., None])
        alpha = pa + alpha * (1 - pa)
    # eye and stamens
    eye = smooth((R * 0.17 - r) / (1.0 * S))
    rgb = rgb * (1 - eye[..., None]) + hexc("#b3304f")[None, None] * eye[..., None]
    sta = np.zeros_like(alpha)
    anth = np.zeros_like(alpha)
    for i in range(18):
        a = rng.random() * 2 * math.pi
        L = R * (0.32 + rng.random() * 0.18)
        u = r * np.cos(phi - a)
        v = r * np.sin(phi - a)
        line = (u > 0) & (u < L) & (np.abs(v) < 0.55 * S)
        sta = np.maximum(sta, line.astype(np.float32))
        dx, dy = lx - math.cos(a) * L, ly - math.sin(a) * L
        anth = np.maximum(anth, smooth((1.5 * S - np.sqrt(dx * dx + dy * dy)) / (0.7 * S)))
    sta = ndi.gaussian_filter(sta, 0.4)
    rgb = rgb * (1 - sta[..., None] * 0.8) + hexc("#f6dfe2") * (sta[..., None] * 0.8)
    rgb = rgb * (1 - anth[..., None]) + hexc("#e8b94e") * anth[..., None]
    alpha = np.maximum(alpha, np.maximum(sta * 0.9, anth) * (r < R * 0.6))
    cv.put(int(cx * S - pad), int(cy * S - pad), rgb, alpha)


def bud(cv, cx, cy, size, ang, rng):
    s = size * S
    pad = int(s * 2)
    yy, xx = np.mgrid[-pad:pad, -pad:pad].astype(np.float32)
    ca, sa = math.cos(ang), math.sin(ang)
    u = xx * ca + yy * sa
    v = -xx * sa + yy * ca
    body = ((u / (s * 0.9)) ** 2 + (v / (s * 0.55)) ** 2) < 1
    a = ndi.gaussian_filter(body.astype(np.float32), 0.8)
    t = np.clip((u / s + 1) / 2, 0, 1)[..., None]
    col = hexc("#c84f74") * (1 - t) + hexc("#f2a5bb") * t
    col = col * (1 - 0.25 * ((v / (s * 0.55)) ** 2))[..., None]
    calyx = ((u + s * 0.75) ** 2 / (s * 0.4) ** 2 + (v / (s * 0.45)) ** 2) < 1
    ca_ = ndi.gaussian_filter(calyx.astype(np.float32), 0.8)
    col = col * (1 - ca_[..., None]) + hexc("#5a3a2e") * ca_[..., None]
    cv.put(int(cx * S - pad), int(cy * S - pad), col, np.maximum(a, ca_))


def bough(w, h, seed, spec):
    rng = np.random.default_rng(seed)
    cv = Canvas(w, h)
    blossoms = []
    twigs = []

    def grow(p0, p3, w0, w1, depth, bend):
        p0, p3 = np.array(p0, np.float32), np.array(p3, np.float32)
        dv = p3 - p0
        nv = np.array([-dv[1], dv[0]]) / (np.linalg.norm(dv) + 1e-6)
        p1 = p0 + dv * 0.33 + nv * np.linalg.norm(dv) * bend
        p2 = p0 + dv * 0.66 - nv * np.linalg.norm(dv) * bend * 0.6
        pts = bezier(p0, p1, p2, p3, max(24, int(np.linalg.norm(dv) / 3)))
        twigs.append((pts * S, w0, w1))
        L = np.linalg.norm(dv)
        if depth < spec["depth"]:
            nb = spec["branches"][depth]
            for i in range(nb):
                t = 0.25 + 0.6 * (i + rng.random() * 0.6) / nb
                idx = int(t * (len(pts) - 1))
                base = pts[idx]
                tang = pts[min(idx + 1, len(pts) - 1)] - pts[max(idx - 1, 0)]
                ta = math.atan2(tang[1], tang[0])
                side = 1 if (i % 2 == 0) else -1
                a = ta + side * (0.45 + rng.random() * 0.35)
                ll = L * (0.22 + rng.random() * 0.14) * (1.4 if depth else 1)
                end = base + np.array([math.cos(a), math.sin(a)]) * ll
                ww = w0 + (w1 - w0) * t
                grow(base, end, ww * 0.55, max(1.4, ww * 0.18), depth + 1, (rng.random() - 0.5) * 0.35)
        # blossoms gather toward the ends and on the younger wood
        k = spec["flowers"][depth]
        for i in range(k):
            t = 1 - (rng.random() ** 1.8) * 0.75
            idx = int(t * (len(pts) - 1))
            blossoms.append((pts[idx], depth))

    for b in spec["boughs"]:
        grow(*b)
    # draw: wood first (thick to thin), then blossoms (back to front by size)
    for pts, w0, w1 in sorted(twigs, key=lambda q: -q[1]):
        stroke(cv, pts, w0, w1, rng)
    items = []
    for p, depth in blossoms:
        for j in range(rng.integers(1, 4)):
            off = rng.normal(0, spec["R"] * 0.7, 2)
            R = spec["R"] * (0.75 + rng.random() * 0.45)
            if rng.random() < 0.16:
                items.append(("bud", p + off * 0.8, R * 0.32, rng.random() * 6.28))
            else:
                items.append(("flower", p + off, R, rng.random() * 6.28, rng.random() * 0.95))
    items.sort(key=lambda it: it[2])
    for it in items:
        if it[0] == "bud":
            bud(cv, it[1][0], it[1][1], it[2], it[3], rng)
        else:
            flower(cv, it[1][0], it[1][1], it[2], it[3], it[4], rng, bloom=1.0, glow=1.0)
    return cv


# The bough: enters from the top-right corner and sweeps down and to the left.
spec = dict(
    boughs=[((1300, 210), (250, 430), 30, 6, 0, 0.1)],
    depth=2,
    branches=[5, 2],
    flowers=[10, 4, 3],
    R=34,
)
cv = bough(1200, 1000, 11, spec)
cv.image(1200, 1000).crop((0, 20, 1200, 780)).save(f"{OUT}/sakura-bough-1200.png")

# A small sprig for the envelope, letter and music card.
spec2 = dict(boughs=[((505, 30), (150, 250), 9, 2.5, 0, -0.2)], depth=1, branches=[3], flowers=[7, 4], R=27)
cv2 = bough(520, 380, 5, spec2)
cv2.image(520, 380, shadow=0.22, blur=4, off=(4, 2)).save(f"{OUT}/sakura-sprig-520.png")
print("ok")
