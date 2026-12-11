# Premium worlds — asset build

Scripts that produced the layers in `public/customer/{romantic,wedding,birthday,celebration,elegant,minimal}/`
(licences: `public/customer/LICENSES.md`, "Premium worlds"). Paths at the top of each script point at the
working folder they were run from; adjust before re-running.

- `bl_common.py` — Blender scene helpers (Cycles/Metal, AgX, CC0 studio HDRI from Poly Haven).
- `bday_balloons.py`, `bday_bits.py` — Birthday balloons, confetti atlas, ribbon, curls: `blender -b -P bday_bits.py -- confetti out.png`.
- `objects.py` — seal, eucalyptus, pearls, candle, pen, silk: `blender -b -P objects.py -- seal-gold out.png`.
- `plates.py` — procedural grounds (bokeh, sky, fireworks, plaster, deckle sheet): `python3 plates.py celebration_fireworks`.
- `key.py` — keys a flower photograph from a dark ground: `python3 key.py in.jpg out.png 0.3 head`.
- `export.py` — trims, grades and encodes everything to AVIF + WebP at the served widths.
