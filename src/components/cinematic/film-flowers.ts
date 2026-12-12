/**
 * Flower Burst film (variant F): whole flower heads instead of petals.
 *
 * The envelope opens, painted flower heads (Redouté plates, CC0 — see LICENSES.md) erupt from
 * its mouth toward the viewer, gather into a wall that fills the whole screen, hold for a breath,
 * then fall away to reveal what is behind (the memory galaxy, or the letter).
 *
 * Same approach as film-petals.ts: one instanced draw call, every flight computed on the GPU from
 * per-instance random numbers; the CPU only sets uniforms per frame.
 *
 *  - burst: heads launched out of the mouth, damped by air drag, growing as they come closer;
 *  - wall: heads flying to slots spread over the frame (a low-discrepancy sequence) at several
 *    depths, each sized from the frame's aspect so the slots overlap and the screen is covered;
 *  - macro: a few large heads sweeping past the lens, defocused (mip bias), as in a real camera;
 *  - fall: everything drops away under gravity with a little tumble;
 *  - palette: per-instance tint (luminance-preserving colourise + saturation), so one atlas gives
 *    red/blush roses, cherry blossom pinks or violet and blue.
 *
 * Instances are drawn far to near (sorted at build time) because there are no depth writes.
 */
import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Mesh, NoColorSpace, PlaneGeometry, ShaderMaterial, Texture, type Scene } from "three";

export type FlowerPalette = "roses" | "violet" | "sakura";

export type FlowerOptions = {
  image: HTMLImageElement | ImageBitmap;
  palette: FlowerPalette;
  burst: number;
  wall: number;
  macro: number;
  /** Seconds on the interlude clock: first launch, when the wall starts to fall, when everything is gone. */
  start: number;
  fall: number;
  end: number;
  /** Envelope mouth width in CSS px. */
  mouthPx: number;
};

/** Atlas layout (public/customer/cinematic/flowers-*.webp): 4 × 4 heads, see LICENSES.md for each plate. */
const COLS = 4;
const ROWS = 4;
const T = {
  centifolia: 0,
  indica: 1,
  moss: 2,
  pompon: 3,
  simplex: 4,
  agatha: 5,
  white1: 6,
  white2: 7,
  white3: 8,
  gallicaRed: 9,
  gallicaPurple: 10,
  ipomoeaViolet: 11,
  ipomoeaBlue: 12,
  ipomoeaPlum: 13,
  lily1: 14,
  lily2: 15,
} as const;

type Tint = { tile: number; col: [number, number, number]; amt: number; sat: number; bright: number };
type Pick = (r: () => number) => Tint;

const natural = (tile: number, sat = 1, bright = 1): Tint => ({ tile, col: [1, 1, 1], amt: 0, sat, bright });
const tinted = (tile: number, col: [number, number, number], amt: number, sat = 1, bright = 1): Tint => ({ tile, col, amt, sat, bright });

function weighted<T>(r: () => number, items: [T, number][]): T {
  const total = items.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [v, w] of items) if ((x -= w) <= 0) return v;
  return items[items.length - 1]![0];
}

const VIOLETS: [number, number, number][] = [
  [0.42, 0.5, 1.0], // cornflower blue
  [0.62, 0.42, 0.95], // violet
  [0.8, 0.66, 1.0], // lavender
  [0.36, 0.3, 0.78], // indigo
  [0.86, 0.55, 0.9], // orchid
];

const PALETTES: Record<FlowerPalette, Pick> = {
  // Romantic: the plates' own reds, pinks, blush and white, a few turban lilies.
  roses: (r) =>
    weighted(r, [
      [natural(T.centifolia), 3],
      [natural(T.indica), 2],
      [natural(T.moss), 2],
      [natural(T.pompon, 1.05), 3],
      [natural(T.simplex), 2],
      [natural(T.agatha), 1],
      [natural(T.white1), 1.5],
      [natural(T.white2), 1.5],
      [natural(T.white3), 1.5],
      [natural(T.gallicaRed, 1.05, 1.08), 3],
      [natural(T.lily1), 0.8],
      [natural(T.lily2), 0.8],
    ]),
  // Sakura Dream: single white and pink roses coloured as cherry blossom (five broad petals, gold stamens).
  sakura: (r) => {
    const pink: [number, number, number] = r() < 0.5 ? [1.0, 0.8, 0.87] : [1.0, 0.7, 0.8];
    return weighted(r, [
      [tinted(T.white1, pink, 0.42, 1, 1.02), 4],
      [tinted(T.white2, pink, 0.42, 1, 1.02), 4],
      [tinted(T.white3, pink, 0.42, 1, 1.02), 4],
      [tinted(T.simplex, [1.0, 0.72, 0.82], 0.55, 0.9, 1.12), 2],
      [tinted(T.indica, [1.0, 0.78, 0.86], 0.4, 1, 1.06), 1.5],
      [tinted(T.agatha, [1.0, 0.74, 0.84], 0.45, 0.95, 1.08), 1],
    ]);
  },
  // Violet and blue (the reference look): the morning-glories and the purple gallica as painted,
  // the other roses and lilies coloured blue, violet, lavender and indigo.
  violet: (r) => {
    const c = VIOLETS[Math.floor(r() * VIOLETS.length)]!;
    return weighted(r, [
      // The painted morning-glories are greyed with age: coloured back toward blue and violet.
      [tinted(T.ipomoeaBlue, [0.36, 0.5, 1.0], 0.55, 1.35, 1.12), 1.6],
      [tinted(T.ipomoeaViolet, [0.6, 0.4, 1.0], 0.55, 1.35, 1.15), 1.4],
      [tinted(T.ipomoeaPlum, [0.7, 0.45, 0.95], 0.5, 1.3, 1.15), 1],
      [tinted(T.gallicaPurple, [0.55, 0.38, 0.95], 0.45, 1.2, 1.25), 1.5],
      [tinted(T.centifolia, c, 0.78, 1.15, 1.05), 2],
      [tinted(T.indica, c, 0.72, 1.1, 1.05), 2],
      [tinted(T.agatha, c, 0.7, 1.1, 1.05), 2.5],
      [tinted(T.simplex, c, 0.75, 1.15, 1.02), 1.5],
      [tinted(T.white1, c, 0.6, 1, 1), 1.2],
      [tinted(T.white2, c, 0.6, 1, 1), 1.2],
      [tinted(T.white3, c, 0.6, 1, 1), 1.2],
      [tinted(T.lily1, [0.9, 0.7, 1.0], 0.72, 1, 1.08), 1],
      [tinted(T.lily2, [0.9, 0.7, 1.0], 0.72, 1, 1.08), 1],
    ]);
  },
};

const VERT = /* glsl */ `
attribute vec4 aR;
attribute vec4 aR2;
attribute vec3 aSlot;
attribute float aMode;
attribute float aTile;
attribute vec4 aTint;
attribute vec3 aTintCol;
uniform float uTime, uStart, uFall, uEnd, uAspect, uSize, uMouthW, uCamZ, uCamX, uWallN;
uniform vec3 uOrigin;
varying vec2 vUv;
varying float vAlpha;
varying float vDepth;
varying float vMacro;
varying float vShade;
varying vec4 vTint;
varying vec3 vTintCol;

mat3 rotX(float a) { float s = sin(a), c = cos(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotY(float a) { float s = sin(a), c = cos(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotZ(float a) { float s = sin(a), c = cos(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }

const float HALF_K = 0.36397; // tan(20°)

void main() {
  float wall = step(0.5, aMode) * (1.0 - step(1.5, aMode));
  float macro = step(1.5, aMode);
  float burst = 1.0 - wall - macro;

  // Launch times: bursts first and accelerating, the wall gathering just after, macros through the peak.
  float spawn = uStart + burst * pow(aR.x, 0.75) * 0.95 + wall * (0.2 + aR.x * 0.8) + macro * (0.45 + aR.x * 0.6);
  float t = uTime - spawn;
  float alive = step(0.0, t);
  t = max(t, 0.0);
  // The fall: together, with a little scatter (lower heads let go a touch earlier).
  float fallAt = uFall + aR2.x * 0.22 + wall * (aSlot.y + 1.0) * 0.06;
  float ft = max(uTime - fallAt, 0.0);

  vec3 o = uOrigin + vec3((aR2.y - 0.5) * uMouthW, 0.0, -0.1);
  vec3 pos;
  float size;
  if (wall > 0.5) {
    float dist = uCamZ - aSlot.z;
    float hH = HALF_K * dist;
    vec3 target = vec3(uCamX + aSlot.x * hH * uAspect, aSlot.y * hH, aSlot.z);
    float p = 1.0 - exp(-t * 3.4);
    vec3 path = mix(o, target, p);
    // An arc toward the viewer on the way out, so the heads seem to fly at you.
    path.z += sin(p * 3.14159) * (0.9 + aR.z * 0.8);
    pos = path;
    // Cover the frame: N heads over 2·hH·aspect by 2·hH, with generous overlap.
    float d = 2.0 * hH * sqrt(4.0 * uAspect / (uWallN * 3.14159)) * mix(1.55, 1.95, aR.y);
    size = d * (0.18 + 0.82 * smoothstep(0.0, 0.6, t));
    // Fall: gravity scaled to the frame at that depth.
    pos.y -= hH * (5.0 * ft * ft + 0.3 * ft);
    pos.x += (aR2.z - 0.5) * hH * 0.5 * ft;
  } else if (macro > 0.5) {
    // Large heads sweeping past the lens at the edges, out of focus.
    float side = aR.y < 0.5 ? -1.0 : 1.0;
    float zEnd = uCamZ - mix(1.7, 2.4, aR.z);
    float hH = HALF_K * (uCamZ - zEnd);
    vec3 target = vec3(uCamX + side * hH * uAspect * mix(0.75, 1.05, aR2.w), mix(-0.8, 0.8, aR2.z) * hH, zEnd);
    float p = 1.0 - exp(-t * 2.2);
    pos = mix(o, target, p) + vec3(side * t * 0.35, -t * 0.12, 0.0);
    size = hH * mix(0.9, 1.25, aR.w) * smoothstep(0.0, 0.5, t);
    pos.y -= hH * 3.0 * ft * ft;
  } else {
    // Burst: out of the mouth toward the viewer, damped by drag, spreading outward.
    float a = aR.w * 6.2831;
    float rad = mix(0.25, 1.0, sqrt(aR.y));
    vec3 v0 = vec3(cos(a) * rad * 2.4, 1.3 + sin(a) * rad * 1.7 + aR.x * 0.6, 2.6 + aR.z * 2.4);
    float k = 1.35;
    pos = o + v0 * (1.0 - exp(-k * t)) / k;
    float hH = HALF_K * (uCamZ - pos.z);
    size = mix(0.55, 1.05, aR.z) * uSize * (0.12 + 0.88 * smoothstep(0.0, 0.7, t));
    pos.y -= hH * (3.2 * ft * ft + 0.2 * ft) + 0.35 * t * t * 0.5;
  }

  // Orientation: facing the viewer, tilted and turning gently; tumbling as it falls.
  float roll = aR2.w * 6.2831 + (aR.y - 0.5) * 1.6 * t + (aR2.z - 0.5) * 5.0 * ft;
  float tiltX = (aR.z - 0.5) * 0.9 * (1.0 - wall * 0.5) + sin(t * 1.7 + aR.x * 6.28) * 0.12 + ft * (aR2.y - 0.5) * 3.0;
  float tiltY = (aR2.x - 0.5) * 0.9 * (1.0 - wall * 0.5) + sin(t * 1.3 + aR.w * 6.28) * 0.12;
  mat3 R = rotY(tiltY) * rotX(tiltX) * rotZ(roll);
  // A slight dome: the head is not a flat card.
  vec3 p = position;
  p.z += (0.25 - dot(p.xy, p.xy)) * 0.18;
  vec3 local = R * (p * size);
  vShade = 0.86 + 0.14 * clamp((R * vec3(0.0, 0.0, 1.0)).y * 0.5 + (R * vec3(0.0, 0.0, 1.0)).z * 0.5, 0.0, 1.0);

  vec4 mv = viewMatrix * modelMatrix * vec4(pos + local, 1.0);
  vDepth = -mv.z;
  vMacro = macro;
  float endFade = 1.0 - smoothstep(uEnd - 0.5, uEnd, uTime);
  float nearFade = macro > 0.5 ? 1.0 : smoothstep(0.6, 1.6, -mv.z);
  vAlpha = alive * endFade * nearFade * smoothstep(0.0, 0.12, t) * (macro > 0.5 ? 0.92 : 1.0);
  float col = mod(aTile, ${COLS}.0);
  float row = floor(aTile / ${COLS}.0);
  vUv = vec2((uv.x + col) / ${COLS}.0, (uv.y + (${ROWS - 1}.0 - row)) / ${ROWS}.0);
  vTint = aTint;
  vTintCol = aTintCol;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uGlow, uFocus;
varying vec2 vUv;
varying float vAlpha;
varying float vDepth;
varying float vMacro;
varying float vShade;
varying vec4 vTint;
varying vec3 vTintCol;

void main() {
  // Depth of field without a post pass: a blurrier mip away from the focus plane, macros the most.
  float coc = clamp(abs(vDepth - uFocus) / 4.0, 0.0, 1.0);
  float bias = min(coc * coc * 1.6 + vMacro * 2.2, 2.4);
  vec4 tex = texture2D(uMap, vUv, bias);
  float a = tex.a * vAlpha;
  if (a < 0.02) discard;
  vec3 c = tex.rgb;
  // Palette: luminance-preserving colourise, then saturation and brightness.
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 colorised = vTintCol * lum / max(dot(vTintCol, vec3(0.299, 0.587, 0.114)), 0.08);
  c = mix(c, colorised, vTint.x);
  float l2 = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l2), c, vTint.y) * vTint.z * vShade;
  // A warm breath of the envelope's light on the first heads out.
  c += c * vec3(0.35, 0.22, 0.08) * uGlow;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), a);
}
`;

/** Low-discrepancy points in [-1, 1]² (R2 sequence): evenly spread slots with no visible grid. */
function r2(i: number): [number, number] {
  const g = 1.32471795724474602596;
  return [((0.5 + i / g) % 1) * 2 - 1, ((0.5 + i / (g * g)) % 1) * 2 - 1];
}

export function createFilmFlowers(scene: Scene, rand: () => number, o: FlowerOptions) {
  type Inst = { mode: number; z: number; r: number[]; r2: number[]; slot: [number, number, number]; tint: Tint };
  const pick = PALETTES[o.palette];
  const list: Inst[] = [];
  const rs = () => [rand(), rand(), rand(), rand()];
  for (let i = 0; i < o.burst; i++) list.push({ mode: 0, z: rand() * 3, r: rs(), r2: rs(), slot: [0, 0, 0], tint: pick(rand) });
  for (let i = 0; i < o.wall; i++) {
    const [x, y] = r2(i);
    const z = 1.2 + rand() * 3.4;
    // Slots reach a little past the frame so its edges are covered too.
    list.push({ mode: 1, z, r: rs(), r2: rs(), slot: [x * 1.1, y * 1.12, z], tint: pick(rand) });
  }
  for (let i = 0; i < o.macro; i++) list.push({ mode: 2, z: 99, r: [rand(), i % 2 ? 0.75 : 0.25, rand(), rand()], r2: rs(), slot: [0, 0, 0], tint: pick(rand) });
  // Far to near: bursts (which the wall then covers), the wall by depth, the macros last.
  list.sort((a, b) => a.mode - b.mode || a.z - b.z);
  const n = list.length;
  const aR = new Float32Array(n * 4);
  const aR2 = new Float32Array(n * 4);
  const aSlot = new Float32Array(n * 3);
  const aMode = new Float32Array(n);
  const aTile = new Float32Array(n);
  const aTint = new Float32Array(n * 4);
  const aTintCol = new Float32Array(n * 3);
  list.forEach((it, i) => {
    aR.set(it.r, i * 4);
    aR2.set(it.r2, i * 4);
    aSlot.set(it.slot, i * 3);
    aMode[i] = it.mode;
    aTile[i] = it.tint.tile;
    aTint.set([it.tint.amt, it.tint.sat, it.tint.bright, 0], i * 4);
    aTintCol.set(it.tint.col, i * 3);
  });
  const base = new PlaneGeometry(1, 1, 4, 4);
  const geo = new InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute("position", base.getAttribute("position"));
  geo.setAttribute("uv", base.getAttribute("uv"));
  geo.setAttribute("aR", new InstancedBufferAttribute(aR, 4));
  geo.setAttribute("aR2", new InstancedBufferAttribute(aR2, 4));
  geo.setAttribute("aSlot", new InstancedBufferAttribute(aSlot, 3));
  geo.setAttribute("aMode", new InstancedBufferAttribute(aMode, 1));
  geo.setAttribute("aTile", new InstancedBufferAttribute(aTile, 1));
  geo.setAttribute("aTint", new InstancedBufferAttribute(aTint, 4));
  geo.setAttribute("aTintCol", new InstancedBufferAttribute(aTintCol, 3));
  geo.instanceCount = n;
  const map = new Texture(o.image);
  map.colorSpace = NoColorSpace;
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  const mat = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uStart: { value: o.start },
      uFall: { value: o.fall },
      uEnd: { value: o.end },
      uAspect: { value: 1 },
      uSize: { value: 1 },
      uMouthW: { value: 1 },
      uCamZ: { value: 10 },
      uCamX: { value: 0 },
      uWallN: { value: o.wall },
      uOrigin: { value: [0, 0, 0] },
      uMap: { value: map },
      uGlow: { value: 0 },
      uFocus: { value: 7.0 },
    },
  });
  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  return {
    mat,
    geo,
    total: n,
    dispose() {
      base.dispose();
      geo.dispose();
      mat.dispose();
      map.dispose();
    },
  };
}
