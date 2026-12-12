import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
src, out, thr, mode = sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4]
im = np.asarray(Image.open(src).convert("RGB")).astype(np.float32) / 255
r, g, b = im[..., 0], im[..., 1], im[..., 2]
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
if mode == "head":  # flower head only (drop leaves: green-dominant)
    m = (lum > thr) & ~((g > r * 1.05) & (g > b))
else:
    m = lum > thr
m = ndi.binary_opening(m, iterations=2)
m = ndi.binary_closing(m, iterations=6)
m = ndi.binary_fill_holes(m)
lab, n = ndi.label(m)
if n > 1:
    sizes = ndi.sum(m, lab, range(1, n + 1))
    keep = 1 + np.argsort(sizes)[::-1][: (1 if mode == "head" else 3)]
    m = np.isin(lab, keep)
a = ndi.gaussian_filter(m.astype(np.float32), 2.0)
a = np.clip((a - 0.2) / 0.6, 0, 1)
# soft luminance alpha in deep shadows of the edge (avoid dark fringe)
core = ndi.binary_erosion(m, iterations=10)
soft = np.clip((lum - thr * 0.5) / (thr * 0.8), 0.0, 1.0) ** 0.5
a = a * np.where(core, 1.0, soft)
ys, xs = np.where(a > 0.02)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
pad = 12
y0, x0 = max(0, y0 - pad), max(0, x0 - pad)
y1, x1 = min(im.shape[0], y1 + pad), min(im.shape[1], x1 + pad)
rgba = np.dstack([im, a])[y0:y1, x0:x1]
Image.fromarray((rgba * 255).astype(np.uint8)).save(out)
print(out, rgba.shape)
