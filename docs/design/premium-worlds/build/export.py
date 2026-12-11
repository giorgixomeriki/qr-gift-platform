import sys, os, numpy as np
from PIL import Image, ImageEnhance
O = "/private/tmp/claude-501/s/183198826397/scratchpad/th/out/"
P = "/Users/Shared/qr-gift-platform-cleanup/public/customer/"

def trim(im, pad=6):
    if im.mode != "RGBA":
        return im
    bb = im.getchannel("A").point(lambda v: 255 if v > 6 else 0).getbbox()
    x0, y0, x1, y1 = bb
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))

def out(im, theme, name, widths, q=62):
    os.makedirs(P + theme, exist_ok=True)
    for w in widths:
        r = im if im.width <= w else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        base = f"{P}{theme}/{name}-{w}"
        r.save(base + ".webp", quality=q + 18, method=6)
        r.save(base + ".avif", quality=q)
        print(theme, name, w, r.size, os.path.getsize(base + ".webp") // 1024, "KB webp", os.path.getsize(base + ".avif") // 1024, "KB avif")

def grade(im, sat=1.0, bright=1.0, tint=None, contrast=1.0):
    a = im.getchannel("A") if im.mode == "RGBA" else None
    rgb = im.convert("RGB")
    rgb = ImageEnhance.Color(rgb).enhance(sat)
    rgb = ImageEnhance.Brightness(rgb).enhance(bright)
    rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
    if tint:
        arr = np.asarray(rgb, np.float32) * np.array(tint, np.float32)
        rgb = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    if a:
        rgb.putalpha(a)
    return rgb

L = lambda n: Image.open(O + n + ".png")
# Birthday
out(L("bday-ground").convert("RGB"), "birthday", "ground", [1080, 720])
out(trim(L("balloons")), "birthday", "balloons", [720, 440])
out(trim(L("curls")), "birthday", "curls", [420])
out(trim(L("streamer")), "birthday", "streamer", [720])
out(L("confetti").resize((480, 360), Image.LANCZOS), "birthday", "confetti", [480])
# Celebration
out(L("celebration-sky").convert("RGB"), "celebration", "sky", [1080, 720])
out(L("fireworks").convert("RGB"), "celebration", "fireworks", [1080, 720])
# Elegant
out(L("elegant-ground").convert("RGB"), "elegant", "plaster", [1080, 720])
out(trim(L("seal-gold")), "elegant", "seal", [320, 160])
out(grade(trim(L("euc-elegant")), sat=0.85, bright=0.62, contrast=1.08), "elegant", "eucalyptus", [342])
# Wedding
out(grade(L("silk-ivory").convert("RGB"), sat=1.25, bright=1.17, tint=(1.0, 0.985, 0.95), contrast=1.05), "wedding", "silk", [1080, 720])
out(grade(trim(L("rose-peach")), sat=0.18, bright=1.08, tint=(1.0, 0.985, 0.95), contrast=1.05), "wedding", "rose", [640, 360])
out(trim(L("pearls")), "wedding", "pearls", [720])
out(grade(trim(L("euc-wedding")), sat=0.9, bright=0.82), "wedding", "eucalyptus", [323])
# Romantic
out(L("silk-blush").convert("RGB"), "romantic", "silk", [1080, 720])
out(trim(L("candle")), "romantic", "candle", [360])
out(trim(L("rose-peach")), "romantic", "rose", [640, 360])
out(trim(L("rose-red")), "romantic", "bud", [420])
# Minimal
out(L("minimal-ground").convert("RGB"), "minimal", "plaster", [1080, 720])
out(L("deckle-sheet"), "minimal", "sheet", [900, 600])
out(trim(L("pen")), "minimal", "pen", [720])
