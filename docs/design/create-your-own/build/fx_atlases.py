"""
Create Your Own — opening-film particle atlases (original artwork, rendered for QR Starr).

Same layout as the petal atlases the cinematic engine already plays
(public/customer/cinematic/petals-*.webp): 8 columns x 4 rows; each ROW is one
colour grade (the engine weights rows), each column a shape variation.
Drawn at 4x and downsampled for clean edges. Deterministic (seeded).

  python3 fx_atlases.py <out_dir>
"""
import math, random, sys
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
SS = 4  # supersampling


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(len(a)))


def hexc(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def shade_fill(mask, c_top, c_bot, tile):
    """Vertical gradient clipped by mask, plus a soft sheen."""
    g = Image.new("RGBA", (tile, tile))
    d = ImageDraw.Draw(g)
    for y in range(tile):
        d.line([(0, y), (tile, y)], fill=lerp(c_top, c_bot, y / tile))
    sheen = Image.new("L", (tile, tile), 0)
    ImageDraw.Draw(sheen).ellipse([tile * 0.18, tile * 0.12, tile * 0.55, tile * 0.45], fill=90)
    sheen = sheen.filter(ImageFilter.GaussianBlur(tile * 0.06))
    white = Image.new("RGBA", (tile, tile), (255, 255, 255, 255))
    g = Image.composite(white, g, Image.eval(sheen, lambda v: int(v * 0.6)))
    out = Image.new("RGBA", (tile, tile), (0, 0, 0, 0))
    out.paste(g, (0, 0), mask)
    return out


def heart_mask(tile, rnd):
    m = Image.new("L", (tile, tile), 0)
    d = ImageDraw.Draw(m)
    s = tile * (0.78 + rnd.random() * 0.1)
    cx, cy = tile / 2, tile / 2 + tile * 0.04
    pts = []
    for i in range(240):
        t = i / 240 * 2 * math.pi
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x / 34 * s, cy - y / 34 * s))
    d.polygon(pts, fill=255)
    return m


def star_mask(tile, rnd, points):
    m = Image.new("L", (tile, tile), 0)
    d = ImageDraw.Draw(m)
    cx = cy = tile / 2
    R = tile * 0.46
    r = R * (0.42 if points == 5 else 0.2 + rnd.random() * 0.08)
    rot = rnd.random() * math.pi
    pts = []
    for i in range(points * 2):
        a = rot + i * math.pi / points
        rr = R if i % 2 == 0 else r
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    d.polygon(pts, fill=255)
    return m


def flake_mask(tile, rnd):
    m = Image.new("L", (tile, tile), 0)
    d = ImageDraw.Draw(m)
    cx = cy = tile / 2
    n = rnd.randint(5, 8)
    pts = []
    for i in range(n):
        a = i / n * 2 * math.pi + rnd.random() * 0.5
        rr = tile * (0.22 + rnd.random() * 0.24)
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr * (0.55 + rnd.random() * 0.4)))
    d.polygon(pts, fill=255)
    return m


def wing_mask(tile, cx, cy, w, h, angle):
    m = Image.new("L", (tile, tile), 0)
    d = ImageDraw.Draw(m)
    d.ellipse([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], fill=255)
    return m.rotate(angle, resample=Image.BICUBIC, center=(cx, cy))


def butterfly(tile, rnd, grade):
    """Rounded upper and lower wings (darker rim, veins inside the wing, a pale spot); a slim body."""
    top, mid, rim = grade
    img = Image.new("RGBA", (tile, tile), (0, 0, 0, 0))
    cx, cy = tile / 2, tile / 2
    open_ = 0.78 + rnd.random() * 0.22  # perspective: how far the wings are open
    for side in (-1, 1):
        for upper in (True, False):
            if upper:
                wx, wy, w, h, ang = cx + side * tile * 0.2 * open_, cy - tile * 0.1, tile * 0.42 * open_, tile * 0.34, side * -28
            else:
                wx, wy, w, h, ang = cx + side * tile * 0.14 * open_, cy + tile * 0.13, tile * 0.28 * open_, tile * 0.3, side * 32
            m = wing_mask(tile, wx, wy, w, h, ang)
            wing = shade_fill(m, hexc(top), hexc(mid if upper else rim), tile)
            edge = m.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(tile * 0.018))
            rimc = Image.new("RGBA", (tile, tile), hexc(rim))
            wing = Image.composite(rimc, wing, Image.eval(edge, lambda v: min(255, v * 4)))
            veins = Image.new("RGBA", (tile, tile), (0, 0, 0, 0))
            vd = ImageDraw.Draw(veins)
            for k in range(5):
                a = math.radians((-70 + k * 22) if upper else (20 + k * 18))
                L = tile * 0.4
                vd.line([(cx, cy), (cx + side * math.cos(a) * L, cy + math.sin(a) * L)], fill=hexc(rim, 120), width=max(1, tile // 120))
            if upper:
                sx, sy = wx + side * w * 0.18, wy - h * 0.12
                vd.ellipse([sx - tile * 0.035, sy - tile * 0.035, sx + tile * 0.035, sy + tile * 0.035], fill=(255, 250, 240, 170))
            wing = Image.alpha_composite(wing, veins)
            wing.putalpha(m)
            img = Image.alpha_composite(img, wing)
    d = ImageDraw.Draw(img)
    body = hexc("#2a1d1a")
    d.ellipse([cx - tile * 0.018, cy - tile * 0.16, cx + tile * 0.018, cy + tile * 0.2], fill=body)
    lw = max(1, tile // 140)
    d.line([(cx, cy - tile * 0.15), (cx - tile * 0.07, cy - tile * 0.29)], fill=body, width=lw)
    d.line([(cx, cy - tile * 0.15), (cx + tile * 0.07, cy - tile * 0.29)], fill=body, width=lw)
    return img


GRADES = {
    "butterflies": [("#f4e2b8", "#d9a95e", "#7a4f22"), ("#f8dce4", "#e59bb2", "#8a3a52"), ("#f3eee6", "#d8cbb8", "#7d6a55"), ("#e6e1f4", "#a99ad6", "#4a3d7a")],
    "hearts": [("#a3243e", "#5e0a1c"), ("#e04a62", "#a3243e"), ("#f6c3cc", "#e48ea0"), ("#fff3ee", "#f0d3c8")],
    "stars": [("#fff3cf", "#d9b25e"), ("#ffe9a8", "#b8862e"), ("#ffffff", "#e8e2ff"), ("#f6d9a0", "#c99a4a")],
    "gold": [("#fbe7a6", "#b8892f"), ("#f1d08a", "#8f6420"), ("#fff4d6", "#d6b66a"), ("#e8c27a", "#a0742c")],
}


def render(kind, tile):
    big = tile * SS
    atlas = Image.new("RGBA", (tile * 8, tile * 4), (0, 0, 0, 0))
    rnd = random.Random(f"{kind}-cyo")
    for row in range(4):
        grade = GRADES[kind][row]
        for col in range(8):
            if kind == "butterflies":
                t = butterfly(big, rnd, grade)
            else:
                if kind == "hearts":
                    m = heart_mask(big, rnd)
                elif kind == "stars":
                    m = star_mask(big, rnd, 5 if col % 2 == 0 else 4)
                else:
                    m = flake_mask(big, rnd) if col % 3 else star_mask(big, rnd, 4)
                t = shade_fill(m, hexc(grade[0]), hexc(grade[1]), big)
                if kind in ("stars", "gold"):
                    glow = m.filter(ImageFilter.GaussianBlur(big * 0.05))
                    halo = Image.new("RGBA", (big, big), hexc(grade[0]))
                    halo.putalpha(Image.eval(glow, lambda v: int(v * 0.45)))
                    t = Image.alpha_composite(halo, t)
            t = t.rotate(rnd.uniform(-40, 40), resample=Image.BICUBIC)
            t = t.resize((tile, tile), Image.LANCZOS)
            atlas.alpha_composite(t, (col * tile, row * tile))
    return atlas


for kind in GRADES:
    for px, tile in ((2048, 256), (1024, 128)):
        render(kind, tile).save(f"{OUT}/fx-{kind}-{px}.webp", "WEBP", quality=80, alpha_quality=80, method=6)
        print("wrote", kind, px)
