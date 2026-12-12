import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ARTWORK_IDS,
  BACKGROUND_KINDS,
  CLOSING_ANIMATIONS,
  CLOSING_ATMOSPHERES,
  closingDrift,
  contrast,
  openingFilm,
  DEFAULT_DESIGN,
  DESIGN_FONTS,
  DESIGN_PRESETS,
  designVars,
  ENVELOPE_MATERIALS,
  ENVELOPE_ORNAMENTS,
  ENVELOPE_SHAPES,
  GRADIENT_IDS,
  legibleInk,
  legacyCompatibleDesign,
  MUSIC_SKINS,
  OPENING_EFFECTS,
  PAPER_BASE,
  PAPER_BORDERS,
  PAPER_STOCKS,
  parseDesign,
  parseStoredDesign,
  PHOTO_FRAMES,
  PHOTO_TRANSITIONS,
  SCENE_IDS,
  SEAL_FINISHES,
  SEAL_SHAPES,
  SEAL_SYMBOLS,
  serializeDesign,
  TEXTURE_IDS,
} from "../src/lib/designs/custom-design";
import { DEFAULT_STYLE, isDefaultStyle, readableOn, styleVars } from "../src/lib/designs/personal-style";
import { BACKGROUND_STYLES, CLOSING_STYLES, ENVELOPE_STYLES, LETTER_STYLES, PHOTO_STYLES, SEAL_STYLES } from "../src/lib/designs/studio-styles";

/**
 * Create Your Own — the design document boundary (lib/designs/custom-design.ts).
 * Pure: no browser, no server.
 *
 *  1. Every curated design is valid and round-trips through storage.
 *  2. Untrusted input: code, URLs, CSS escapes, unknown ids, extra keys and
 *     oversized values are rejected (never stored, never rendered).
 *  3. Everything designVars() writes into CSS is a #hex, a number, or authored CSS.
 *  4. Contrast: whatever ink and paper are chosen, the letter's ink is ≥ 4.5:1.
 *  5. Copy: every option id has its label in EN and KA.
 */
let failures = 0;
function check(ok: unknown, label: string) {
  if (ok) console.log(`  ✓ ${label}`);
  else {
    failures++;
    console.error(`  ✗ ${label}`);
  }
}

console.log("1. Curated designs");
for (const [id, d] of Object.entries(DESIGN_PRESETS)) {
  check(parseDesign(d) !== null, `${id} is valid`);
  check(JSON.stringify(parseStoredDesign(serializeDesign(d))) === JSON.stringify(d), `${id} round-trips through storage`);
}
const visual = new Set(Object.values(DESIGN_PRESETS).map((d) => `${d.background.kind}/${d.background.gradient}/${d.background.scene}/${d.letter.paper}/${d.envelope.color}`));
check(visual.size === Object.keys(DESIGN_PRESETS).length, `the ${visual.size} curated designs are visually distinct`);

console.log("2. Untrusted input");
const bad: [string, unknown][] = [
  ["a colour with url()", { ...DEFAULT_DESIGN, envelope: { ...DEFAULT_DESIGN.envelope, color: "url(javascript:alert(1))" } }],
  ["a colour closing the declaration", { ...DEFAULT_DESIGN, seal: { ...DEFAULT_DESIGN.seal, color: "#fff;background:url(//x)" } }],
  ["a var() colour", { ...DEFAULT_DESIGN, letter: { ...DEFAULT_DESIGN.letter, ink: "var(--x)" } }],
  ["an rgb() colour (only #rrggbb is accepted)", { ...DEFAULT_DESIGN, background: { ...DEFAULT_DESIGN.background, color: "rgb(1 2 3)" } }],
  ["an unknown scene id", { ...DEFAULT_DESIGN, background: { ...DEFAULT_DESIGN.background, scene: "../../etc" } }],
  ["an unknown font id", { ...DEFAULT_DESIGN, letter: { ...DEFAULT_DESIGN.letter, font: "Comic Sans" } }],
  ["an extra key (an image URL)", { ...DEFAULT_DESIGN, background: { ...DEFAULT_DESIGN.background, url: "https://evil.example/x.jpg" } }],
  ["an extra top-level key", { ...DEFAULT_DESIGN, css: "body{display:none}" }],
  ["an initial that is markup", { ...DEFAULT_DESIGN, seal: { ...DEFAULT_DESIGN.seal, initial: "<" } }],
  ["an initial of two letters", { ...DEFAULT_DESIGN, seal: { ...DEFAULT_DESIGN.seal, initial: "AB" } }],
  ["a zoom out of range", { ...DEFAULT_DESIGN, background: { ...DEFAULT_DESIGN.background, photo: { x: 0.5, y: 0.5, zoom: 40 } } }],
  ["a focal point out of range", { ...DEFAULT_DESIGN, background: { ...DEFAULT_DESIGN.background, photo: { x: -3, y: 0.5, zoom: 1 } } }],
  ["a dim beyond the veil limit", { ...DEFAULT_DESIGN, background: { ...DEFAULT_DESIGN.background, dim: 1 } }],
  ["another version", { ...DEFAULT_DESIGN, v: 2 }],
  ["a preset name with markup", { ...DEFAULT_DESIGN, preset: "<script>" }],
  ["not an object", "rose-letter"],
];
for (const [label, input] of bad) check(parseDesign(input) === null, `rejects ${label}`);
check(parseDesign({ ...DEFAULT_DESIGN, seal: { ...DEFAULT_DESIGN.seal, finish: "chrome" } }) === null, "rejects an unknown seal finish");
const legacy = JSON.parse(JSON.stringify(DEFAULT_DESIGN));
delete legacy.seal.finish;
check(parseDesign(legacy) !== null, "a design saved before seal finishes (no finish) is still valid");
check(parseStoredDesign("{not json") === null, "a malformed stored row is dropped, not thrown");
check(parseStoredDesign("x".repeat(5000)) === null, "an oversized stored row is dropped");
check(parseDesign({ ...DEFAULT_DESIGN, seal: { ...DEFAULT_DESIGN.seal, symbol: "initial", initial: "ნ" } }) !== null, "a Georgian initial is accepted");

console.log("2a. Closing animations");
{
  const withClosing = (animation: string, effect = "roses") => parseDesign({ ...DEFAULT_DESIGN, opening: { effect }, closing: { ...DEFAULT_DESIGN.closing, animation } });
  const burst = withClosing("flower-burst");
  check(burst !== null && closingDrift(burst) === "flower-burst", "Flower Burst is a valid closing and plays as its own effect");
  const burstSakura = withClosing("flower-burst", "sakura");
  check(burstSakura !== null && closingDrift(burstSakura) === "flower-burst", "Flower Burst after a Sakura opening stays Flower Burst (cherry petals chosen by the renderer)");
  // The falling petals are unchanged: roses after a rose opening, cherry petals after Sakura.
  check(closingDrift(withClosing("petals")!) === "petals", "Falling petals still play the rose petals");
  check(closingDrift(withClosing("petals", "sakura")!) === "sakura", "Falling petals after a Sakura opening still play the cherry petals");
  check(closingDrift(withClosing("rising-lights")!) === "rising-lights" && closingDrift(withClosing("still")!) === "still", "other closings unchanged");
  check(withClosing("flower-bursts") === null, "rejects an unknown closing animation");
}

console.log("2a'. Flower Burst opening film");
{
  const withOpening = (effect: string, world?: string) =>
    parseDesign({ ...DEFAULT_DESIGN, opening: { effect }, letter: { ...DEFAULT_DESIGN.letter, ...(world ? { world } : {}) } });
  const roses = withOpening("flowers");
  check(roses !== null && JSON.stringify(openingFilm(roses)) === JSON.stringify({ key: "romantic", variant: "F", palette: "roses" }), "Flower Burst opens with the rose palette by default");
  const cherry = withOpening("flowers", "sakura-dream");
  check(cherry !== null && openingFilm(cherry)?.palette === "sakura" && openingFilm(cherry)?.key === "sakura-dream", "Flower Burst with a Sakura Dream letter uses cherry blossom");
  check(cherry !== null && closingDrift(cherry) === "sakura", "…and its falling-petals closing follows with cherry petals");
  const violet = withOpening("flowers-violet", "sakura-dream");
  check(violet !== null && openingFilm(violet)?.palette === "violet", "Flower Burst · Violet stays violet whatever the world");
  // Existing openings unchanged.
  check(JSON.stringify(openingFilm(withOpening("roses"))) === JSON.stringify({ key: "romantic", variant: "C3" }), "Rose petals opening unchanged");
  check(JSON.stringify(openingFilm(withOpening("sakura"))) === JSON.stringify({ key: "sakura-dream", variant: "C3" }), "Sakura opening unchanged");
  check(JSON.stringify(openingFilm(withOpening("gold"))) === JSON.stringify({ key: "romantic", variant: "B" }), "Golden stardust opening unchanged");
  check(openingFilm(withOpening("none")) === null, "Simply open unchanged");
  check(withOpening("flowers-blue") === null, "rejects an unknown opening");
}

console.log("2b. Ready-made styles");
const STYLE_SETS = { background: BACKGROUND_STYLES, envelope: ENVELOPE_STYLES, seal: SEAL_STYLES, letter: LETTER_STYLES, photos: PHOTO_STYLES, closing: CLOSING_STYLES } as const;
for (const [section, styles] of Object.entries(STYLE_SETS)) {
  const bad = styles.filter((st) => parseDesign({ ...DEFAULT_DESIGN, [section]: { ...(DEFAULT_DESIGN as unknown as Record<string, object>)[section], ...st.patch } }) === null);
  check(bad.length === 0, `${section}: all ${styles.length} ready-made styles produce valid designs${bad.length ? ` (bad: ${bad.map((b) => b.id).join(", ")})` : ""}`);
  check(new Set(styles.map((st) => st.id)).size === styles.length, `${section}: style ids unique`);
}

console.log("3. CSS values");
const SAFE = /^(hue-rotate\(-?\d+deg\) saturate\([\d.]+\) brightness\([\d.]+\)( contrast\([\d.]+\))?|#[0-9a-f]{6}|-?\d+(\.\d+)?%?|rgb\(\d{1,3} \d{1,3} \d{1,3} \/ 0\.\d+\)|(radial|linear)-gradient\([#0-9a-z%(),.\s/-]+\)|"QS [A-Za-z ]+",[" A-Za-z,-]+|\d{1,3} \d{1,3} \d{1,3})$/i;
for (const d of Object.values(DESIGN_PRESETS)) {
  for (const [k, v] of Object.entries(designVars(d))) {
    if (!SAFE.test(v)) check(false, `${d.preset}: ${k} = ${v} is not an expected CSS value`);
  }
}
check(true, "designVars writes only #hex, numbers, authored gradients and authored font stacks");

console.log("4. Contrast");
let worst = 99;
const inks = ["#000000", "#ffffff", "#f3e6c4", "#f8f1e5", "#777777", "#c4607f", "#b8955a", "#1a2036"];
for (const paper of Object.values(PAPER_BASE)) for (const ink of inks) worst = Math.min(worst, contrast(legibleInk(ink, paper), paper));
check(worst >= 4.5, `ink on every paper ≥ 4.5:1 after the guard (worst ${worst.toFixed(2)})`);

console.log("5. Copy (EN, KA)");
const groups: Record<string, readonly string[]> = {
  kind: BACKGROUND_KINDS,
  gradient: GRADIENT_IDS,
  texture: TEXTURE_IDS,
  scene: SCENE_IDS,
  artwork: ARTWORK_IDS,
  shape: ENVELOPE_SHAPES,
  material: ENVELOPE_MATERIALS,
  ornament: ENVELOPE_ORNAMENTS,
  sealShape: SEAL_SHAPES,
  symbol: SEAL_SYMBOLS,
  paper: PAPER_STOCKS,
  border: PAPER_BORDERS,
  font: DESIGN_FONTS,
  effect: OPENING_EFFECTS,
  frame: PHOTO_FRAMES,
  transition: PHOTO_TRANSITIONS,
  skin: MUSIC_SKINS,
  atmosphere: CLOSING_ATMOSPHERES,
  animation: CLOSING_ANIMATIONS,
  presets: Object.keys(DESIGN_PRESETS),
  presetMoods: Object.keys(DESIGN_PRESETS),
  finish: SEAL_FINISHES,
  letterWorlds: [],
  effectMoods: OPENING_EFFECTS,
  subtitles: ["inspiration", "background", "envelope", "seal", "letter", "opening", "photos", "music", "closing"],
  tabs: ["inspiration", "background", "envelope", "seal", "letter", "opening", "photos", "music", "closing"],
};
const styleGroups = Object.fromEntries(Object.entries(STYLE_SETS).map(([k, v]) => [k, v.map((st) => st.id)]));
for (const locale of ["en", "ka"]) {
  const m = JSON.parse(readFileSync(path.join(__dirname, "..", "src", "messages", `${locale}.json`), "utf8")).wizard.design as Record<string, Record<string, string>>;
  const missing = Object.entries(groups).flatMap(([g, ids]) => ids.filter((id) => !m[g]?.[id]?.trim()).map((id) => `${g}.${id}`));
  check(missing.length === 0, `${locale}: every option has a label${missing.length ? ` (missing ${missing.join(", ")})` : ""}`);
  const styles = (m as unknown as { styles: Record<string, Record<string, string>> }).styles ?? {};
  const missingStyles = Object.entries(styleGroups).flatMap(([g, ids]) => ids.filter((id) => !styles[g]?.[id]?.trim()).map((id) => `${g}.${id}`));
  check(missingStyles.length === 0, `${locale}: every ready-made style has a name${missingStyles.length ? ` (missing ${missingStyles.join(", ")})` : ""}`);
}

// ---- Personal style (Premium Product Experience) ---------------------------
{
  const withStyle = (style: unknown) => parseDesign({ ...DEFAULT_DESIGN, style });
  check(withStyle(DEFAULT_STYLE) !== null, "a default personal style validates");
  check(withStyle({ ...DEFAULT_STYLE, font: "handwriting", size: 1.2, color: "#5a1a2a", align: "center", bold: true, italic: true, signature: "With love, ნინო", photo: "polaroid" }) !== null, "a full personal style validates (KA/EN signature)");
  check(withStyle({ ...DEFAULT_STYLE, signature: "a\nb" }) === null, "a signature with a line break is rejected");
  check(withStyle({ ...DEFAULT_STYLE, signature: "x".repeat(41) }) === null, "a signature over 40 characters is rejected");
  check(withStyle({ ...DEFAULT_STYLE, size: 2 }) === null && withStyle({ ...DEFAULT_STYLE, color: "red" }) === null, "size and colour are bounded/validated");
  check(withStyle({ ...DEFAULT_STYLE, extra: 1 }) === null, "unknown style keys are rejected (strict)");
  const premium = parseDesign({ ...DEFAULT_DESIGN, style: DEFAULT_STYLE, photos: { frame: "gold-frame", transition: "zoom" }, closing: { atmosphere: "starlit", animation: "fireworks" } })!;
  const legacy = legacyCompatibleDesign(premium);
  check(!("style" in legacy) && legacy.photos.frame === "soft-shadow" && legacy.closing.animation === "gold", "flag off: stored in the previous release's vocabulary");
  check(closingDrift(premium) === "fireworks" && closingDrift({ ...premium, closing: { ...premium.closing, animation: "butterflies" } }) === "white-butterflies", "closing scenes map to their scene");
  check(readableOn("#f8efe2", "#fbf7f0") !== "#f8efe2" && readableOn("#5a1a2a", "#fbf7f0") === "#5a1a2a", "a chosen ink is always readable on its paper");
  check(isDefaultStyle(DEFAULT_STYLE) && Object.keys(styleVars(DEFAULT_STYLE).style).length === 0, "the default style changes nothing");
}

if (failures) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nAll custom-design checks passed.");
