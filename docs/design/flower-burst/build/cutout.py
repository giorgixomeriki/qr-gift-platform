"""Cut flower heads out of Redouté plates (CMA Open Access, CC0) into a 4x4 atlas.

Background = paper connected to the crop border (flood fill on colour distance from the
paper colour), plus leaves/stems (green hues). Foreground = the component nearest the crop
centre, holes filled, softly feathered, colour-decontaminated against the paper, limited by
a soft ellipse so neighbouring flowers are faded out.
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

SRC, OUT = sys.argv[1], sys.argv[2]
TILE = int(sys.argv[3]) if len(sys.argv) > 3 else 512

# (plate, box x0,y0,x1,y1, bg threshold, label)
HEADS = [
    ("1943.137", (850, 520, 1800, 1380), 22, "centifolia-anglica"),
    ("1943.138", (430, 980, 1260, 1760), 20, "indica-vulgaris"),
    ("1943.141", (700, 950, 1300, 1540), 22, "moss-anemone"),
    ("1943.142", (1230, 600, 1740, 1020), 22, "pompon-large"),
    ("1959.14", (1000, 840, 1680, 1520), 22, "centifolia-simplex"),
    ("1959.20", (800, 820, 1580, 1650), 18, "gallica-agatha"),
    ("1965.291", (950, 480, 1660, 1090), 7, "damascena-1"),
    ("1965.291", (1540, 380, 2260, 1010), 7, "damascena-2"),
    ("1965.291", (860, 1060, 1540, 1660), 7, "damascena-3"),
    ("1965.293", (700, 410, 1310, 920), 22, "gallica-red"),
    ("1965.293", (1140, 650, 1800, 1190), 22, "gallica-purple"),
    ("1939.292", (900, 930, 1600, 1540), 20, "ipomoea-violet"),
    ("1939.292", (380, 1530, 1050, 2240), 20, "ipomoea-blue"),
    ("1939.292", (1680, 1960, 2320, 2660), 20, "ipomoea-plum"),
    ("2020.164", (1320, 620, 1800, 1010), 11, "lilium-1"),
    ("2020.164", (1020, 780, 1450, 1240), 13, "lilium-2"),
]


def rgb2hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(-1); mn = a.min(-1); d = mx - mn + 1e-6
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = np.where(mx > 0, (mx - mn) / (mx + 1e-6), 0)
    return h, s, mx


def cut(plate, box, thr, keep_holes=False, lily=False):
    full = Image.open(os.path.join(SRC, plate + ".jpg")).convert("RGB")
    im = np.asarray(full.crop(box), dtype=np.float32)
    H, W, _ = im.shape
    # The paper colour: low-saturation pixels in a ring around the crop (the plate's own ground),
    # not the crop border, which a tight crop fills with petals and stems.
    x0, y0, x1, y1 = box
    pad = int(max(W, H) * 0.35)
    ring = np.asarray(full.crop((max(0, x0 - pad), max(0, y0 - pad), min(full.width, x1 + pad), min(full.height, y1 + pad))), dtype=np.float32).reshape(-1, 3)
    hh, ss, vv = rgb2hsv(ring / 255.0)
    cand = ring[(ss < 0.12) & (vv > 0.72)]
    paper = np.median(cand if len(cand) > 500 else ring, axis=0)
    # Colour distance from the paper on a lightly blurred copy (the scans' paper grain is ±20).
    blur = ndi.gaussian_filter(im, (2.2, 2.2, 0))
    dist = np.sqrt((((blur - paper) * np.array([0.9, 1.1, 0.8])) ** 2).sum(-1))
    # Paper connected to the outside of an ellipse inscribed in the crop (not just the crop border:
    # a stem or a neighbouring flower touching the border would otherwise wall paper in).
    yy, xx = np.mgrid[0:H, 0:W]
    cy, cx = H // 2, W // 2
    r = np.sqrt(((xx - cx) / (W / 2)) ** 2 + ((yy - cy) / (H / 2)) ** 2)
    paperish = dist < thr
    lab, _ = ndi.label(ndi.binary_opening(paperish, iterations=1))
    seeds = np.unique(lab[(r > 0.97) & (lab > 0)])
    bg = np.isin(lab, seeds) | (r > 1.0)
    # Leaves, sepals and stems.
    h, s, v = rgb2hsv(im / 255.0)
    green = (h > 62) & (h < 200) & (s > 0.14)
    fg = ~bg & ~green
    if lily:
        # Saturated petals and stamens on neutral paper: saturation separates them better than distance.
        fg = ndi.gaussian_filter(s, 1.5) > 0.22
        fg &= ~green
    fg = ndi.binary_opening(fg, iterations=3)
    lab, n = ndi.label(fg)
    if n == 0:
        raise SystemExit(f"nothing found in {plate} {box}")
    # The component(s) covering the crop centre region.
    core = lab[cy - H // 6: cy + H // 6, cx - W // 6: cx + W // 6]
    ids, counts = np.unique(core[core > 0], return_counts=True)
    keep = ids[counts > counts.max() * 0.15] if len(ids) else [np.bincount(lab.ravel())[1:].argmax() + 1]
    m0 = np.isin(lab, keep)
    m = ndi.binary_closing(m0, iterations=2) if lily else ndi.binary_fill_holes(ndi.binary_closing(m0, iterations=4))
    # Paper enclosed by curling petals (lilies) stays out: large paper-coloured holes are removed.
    holes, nh = ndi.label(m & ~m0 & ndi.binary_opening(dist < thr * 0.75, iterations=2)) if keep_holes is False else (None, 0)
    if nh:
        sizes = ndi.sum(np.ones_like(holes), holes, index=np.arange(1, nh + 1))
        big = np.arange(1, nh + 1)[sizes > (H * W) * 0.0015]
        m &= ~np.isin(holes, big)
    if keep_holes:
        # Pale, star-shaped flowers (white roses on cream paper): fill every ray from the flower's
        # centre out to its outermost petal edge (radius smoothed over angle), so petals the colour
        # threshold missed are kept and paper between petals stays out.
        ys, xs = np.nonzero(m)
        ccy, ccx = np.median(ys), np.median(xs)
        ang = np.arctan2(yy - ccy, xx - ccx)
        rad = np.hypot(yy - ccy, xx - ccx)
        nb = 720
        bins = ((ang + np.pi) / (2 * np.pi) * nb).astype(int) % nb
        R = np.zeros(nb)
        np.maximum.at(R, bins[m], rad[m])
        R = ndi.median_filter(R, size=15, mode="wrap")
        R = ndi.gaussian_filter1d(R, 3, mode="wrap")
        m = rad <= R[bins]
    m = ndi.binary_erosion(m, iterations=2)
    a = ndi.gaussian_filter(m.astype(np.float32), 1.6)
    # Soft ellipse: fade whatever reaches into the crop from a neighbouring flower.
    a *= np.clip((1.0 - r) / 0.12, 0, 1)
    # Colour decontamination against the paper at the soft edge.
    aa = np.clip(a, 1e-3, 1)[..., None]
    col = np.clip((im - (1 - aa) * paper) / aa, 0, 255)
    col = np.where(a[..., None] > 0.02, col, 0)
    rgba = np.dstack([col, np.clip(a * 255, 0, 255)]).astype(np.uint8)
    img = Image.fromarray(rgba)
    bb = img.getbbox()
    img = img.crop(bb)
    side = int(max(img.size) * 1.04)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.paste(img, ((side - img.width) // 2, (side - img.height) // 2))
    return sq, paper.tolist()


tiles, meta = [], []
for plate, box, thr, label in HEADS:
    t, paper = cut(plate, box, thr, keep_holes=label.startswith("damascena"), lily=label.startswith("lilium"))
    tiles.append(t.resize((TILE, TILE), Image.LANCZOS))
    meta.append({"plate": plate, "box": box, "label": label})
    print(label, t.size)

atlas = Image.new("RGBA", (TILE * 4, TILE * 4), (0, 0, 0, 0))
for i, t in enumerate(tiles):
    atlas.paste(t, ((i % 4) * TILE, (i // 4) * TILE))
atlas.save(OUT)
json.dump(meta, open(OUT.rsplit(".", 1)[0] + ".json", "w"), indent=1)
# Review sheet on a dark and a light ground.
rev = Image.new("RGB", (TILE * 4 // 2 * 2, TILE * 4 // 2), (24, 14, 30))
small = atlas.resize((TILE * 2, TILE * 2), Image.LANCZOS)
rev.paste(small, (0, 0), small)
light = Image.new("RGB", (TILE * 2, TILE * 2), (200, 215, 235))
light.paste(small, (0, 0), small)
rev.paste(light, (TILE * 2, 0))
rev.save(OUT.rsplit(".", 1)[0] + "-review.png")
