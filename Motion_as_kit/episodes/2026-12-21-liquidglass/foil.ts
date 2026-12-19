// foil.ts: the look of the Liquid Glass UI video (theme `foil`): a dark plum table, cream card stock with holographic foil (rainbow bands that move with the
// card's tilt, a sweeping specular band, glitter), 3D cards (three.js planes with a foil shader) whose ART WINDOW shows a live glass demo (demo.ts), dust in
// the air, word-by-word captions in gold foil. Everything is a pure function of time.
import * as THREE from 'three';
import { FSPass, W, H } from '@engine/gl';
import { GLSL_COMMON } from '@engine/glsl/common';
import type { Frame, PostOverrides } from '@engine/scene';
import type { Line } from '@engine/lyrics';
import { font, measure } from '@engine/type';
import { hash, keys, type Key } from '@engine/util';
import { Stage, CpuLayer } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { INK, INK2, GRAPH, ASH, BONE, PINK, GOLD, TEAL, BLOOD, DISP, DISPN, SANS, SANSM, MONO, MONOB } from './demos';

export const CW = 3.0, CH = 4.2;                    // a card in world units (5:7)
export const FW = 840, FH = 1176;                    // the face canvas
export const ART = { x: 60, y: 214, w: 720, h: 405 }; // the art window (16:9) on the face canvas
/** the art window in card uv (origin bottom-left) */
export const ART_UV: [number, number, number, number] = [ART.x / FW, 1 - (ART.y + ART.h) / FH, (ART.x + ART.w) / FW, 1 - ART.y / FH];
/** the art window's centre and size in card (world) units */
export const ART_C: [number, number] = [0, CH * (0.5 - (ART.y + ART.h / 2) / FH)];
export const ART_W = (ART.w / FW) * CW, ART_H = (ART.h / FH) * CH;

const PLUM = '#1B1328';
const hx = (s: string) => parseInt(s.slice(1), 16);

// ------------------------------------------------------------------ card faces (painted once)
export interface CardSpec { name: string; comp: string; lines: string[]; num: string; sdk: boolean; nameSize?: number; compSize?: number; foot?: string }

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rrect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function star4(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.closePath();
}

/** the face (alpha 0 inside the art window) and its foil mask */
export function paintFace(s: CardSpec, k = 1) {
  const face = canvas(Math.round(FW * k), Math.round(FH * k)), fm = canvas(Math.round(FW * k), Math.round(FH * k));
  const c = face.getContext('2d')!, m = fm.getContext('2d')!;
  c.scale(k, k); m.scale(k, k);
  // stock
  const g = c.createLinearGradient(0, 0, FW * 0.3, FH);
  g.addColorStop(0, '#FBF4E6'); g.addColorStop(1, '#EFE0C2');
  c.fillStyle = g; c.fillRect(0, 0, FW, FH);
  for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(75,59,107,${0.02 + 0.04 * hash(i, 5)})`; c.fillRect(hash(i, 1) * FW, hash(i, 2) * FH, 1 + 2 * hash(i, 3), 1 + 2 * hash(i, 4)); }
  m.fillStyle = 'rgb(26,26,26)'; m.fillRect(0, 0, FW, FH);
  // frame
  c.strokeStyle = '#C99A2E'; c.lineWidth = 12; rrect(c, 34, 34, FW - 68, FH - 68, 44); c.stroke();
  m.strokeStyle = '#fff'; m.lineWidth = 22; rrect(m, 34, 34, FW - 68, FH - 68, 44); m.stroke();
  // name
  const ns = s.nameSize ?? 150;
  const wmax = 600, w0 = measure(s.name, DISP, ns), size = w0 > wmax ? ns * wmax / w0 : ns;
  c.font = font(DISP, size); c.textBaseline = 'alphabetic'; c.fillStyle = PLUM; c.fillText(s.name, 72, 170);
  m.font = font(DISP, size); m.fillStyle = '#fff'; m.fillText(s.name, 72, 170);
  c.font = font(MONOB, 34); c.fillStyle = '#7A6A9A'; c.textAlign = 'right'; c.fillText(s.num, FW - 72, 100); c.textAlign = 'left';
  // art window: cut a hole and frame it
  c.save(); c.globalCompositeOperation = 'destination-out'; rrect(c, ART.x, ART.y, ART.w, ART.h, 24); c.fill(); c.restore();
  c.strokeStyle = PLUM; c.lineWidth = 8; rrect(c, ART.x - 4, ART.y - 4, ART.w + 8, ART.h + 8, 28); c.stroke();
  m.strokeStyle = '#fff'; m.lineWidth = 14; rrect(m, ART.x - 8, ART.y - 8, ART.w + 16, ART.h + 16, 32); m.stroke();
  // component, what it does, requirements
  c.font = font(MONOB, s.compSize ?? 46); c.fillStyle = '#C2185B'; c.fillText(s.comp, 72, 700);
  c.font = font(SANSM, 38); c.fillStyle = '#3A2A52';
  s.lines.forEach((l, i) => c.fillText(l, 72, 774 + i * 52));
  c.fillStyle = '#C99A2E'; c.fillRect(72, 1000, FW - 144, 5);
  m.fillStyle = '#fff'; m.fillRect(72, 1000, FW - 144, 5);
  c.font = font(MONOB, 27); c.fillStyle = '#4B3B6B';
  c.fillText(s.foot ?? 'REACT 19 · TAILWIND V4' + (s.sdk ? ' · UI SDK BETA' : ''), 72, 1066);
  // sparkles
  for (const [x, y, r] of [[728, 152, 20], [780, 128, 11], [120, 1112, 14], [716, 1110, 18]] as const) { c.fillStyle = '#C99A2E'; star4(c, x, y, r); c.fill(); m.fillStyle = '#fff'; star4(m, x, y, r); m.fill(); }
  return { face, mask: fm };
}

/** the back of a card: plum, a gold foil border, a droplet and the set name */
export function paintBack(title = 'LIQUID GLASS', sub = 'UI') {
  const back = canvas(FW, FH), bm = canvas(FW, FH);
  const c = back.getContext('2d')!, m = bm.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, FW, FH);
  g.addColorStop(0, '#2A1B47'); g.addColorStop(1, '#120B1F');
  c.fillStyle = g; c.fillRect(0, 0, FW, FH);
  m.fillStyle = 'rgb(20,20,20)'; m.fillRect(0, 0, FW, FH);
  c.strokeStyle = '#C99A2E'; c.lineWidth = 12; rrect(c, 34, 34, FW - 68, FH - 68, 44); c.stroke();
  m.strokeStyle = '#fff'; m.lineWidth = 24; rrect(m, 34, 34, FW - 68, FH - 68, 44); m.stroke();
  // a droplet
  const dx = FW / 2, dy = FH / 2 - 60;
  const drop = (cx: CanvasRenderingContext2D, col: string | CanvasGradient) => {
    cx.fillStyle = col; cx.beginPath(); cx.moveTo(dx, dy - 220); cx.bezierCurveTo(dx + 40, dy - 120, dx + 190, dy - 20, dx + 190, dy + 90); cx.bezierCurveTo(dx + 190, dy + 215, dx + 100, dy + 280, dx, dy + 280); cx.bezierCurveTo(dx - 100, dy + 280, dx - 190, dy + 215, dx - 190, dy + 90); cx.bezierCurveTo(dx - 190, dy - 20, dx - 40, dy - 120, dx, dy - 220); cx.closePath(); cx.fill();
  };
  const lg = c.createLinearGradient(dx - 180, dy - 200, dx + 180, dy + 280); lg.addColorStop(0, 'rgba(255,79,163,0.35)'); lg.addColorStop(1, 'rgba(63,224,208,0.25)');
  drop(c, lg); drop(m, '#fff');
  const ts = Math.min(86, 86 * (FW - 150) / measure(title, DISP, 86));
  c.font = font(DISP, ts); c.fillStyle = '#FBF4E6'; c.textAlign = 'center'; c.fillText(title, FW / 2, 930);
  m.font = font(DISP, ts); m.fillStyle = '#fff'; m.textAlign = 'center'; m.fillText(title, FW / 2, 930);
  c.font = font(MONOB, 40); c.fillStyle = '#B8A9D9'; c.fillText(sub, FW / 2, 1000);
  return { back, mask: bm };
}

/** generic glass art for the cards that have no live demo: colour blobs and a few translucent shapes with a bright rim (illustration; 960 x 540) */
export function paintArt(seed: number) {
  const cv = canvas(960, 540), c = cv.getContext('2d')!;
  const cols = [PINK, GOLD, TEAL, '#7B61FF', BLOOD];
  const g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, '#1B1328'); g.addColorStop(1, '#0F0A18');
  c.fillStyle = g; c.fillRect(0, 0, 960, 540);
  for (let i = 0; i < 4; i++) {
    const x = 120 + hash(seed, i, 1) * 720, y = 80 + hash(seed, i, 2) * 380, r = 230 + hash(seed, i, 3) * 160;
    const rg = c.createRadialGradient(x, y, 0, x, y, r); const col = cols[Math.floor(hash(seed, i, 4) * cols.length)]!;
    rg.addColorStop(0, col + 'CC'); rg.addColorStop(1, col + '00'); c.fillStyle = rg; c.fillRect(0, 0, 960, 540);
  }
  c.strokeStyle = 'rgba(251,244,230,0.12)'; c.lineWidth = 1.5;
  for (let x = 0; x <= 960; x += 48) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 540); c.stroke(); }
  for (let y = 0; y <= 540; y += 48) { c.beginPath(); c.moveTo(0, y); c.lineTo(960, y); c.stroke(); }
  // two or three glass shapes
  const n = 2 + Math.floor(hash(seed, 9) * 2);
  for (let i = 0; i < n; i++) {
    const w = 200 + hash(seed, i, 5) * 300, h = i === 0 ? 96 + hash(seed, 6) * 90 : 70 + hash(seed, i, 7) * 80;
    const x = 480 + (hash(seed, i, 8) - 0.5) * 380 - w / 2, y = 270 + (i - 1) * 120 + (hash(seed, i, 10) - 0.5) * 60 - h / 2;
    const r = hash(seed, i, 11) > 0.5 ? h / 2 : h * 0.28;
    c.save(); c.shadowColor = 'rgba(15,10,24,0.45)'; c.shadowBlur = 36; c.shadowOffsetY = 14;
    const gg = c.createLinearGradient(x, y, x, y + h); gg.addColorStop(0, 'rgba(255,255,255,0.30)'); gg.addColorStop(1, 'rgba(255,255,255,0.10)');
    c.fillStyle = gg; rrect(c, x, y, w, h, r); c.fill(); c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 3; rrect(c, x, y, w, h, r); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 2; rrect(c, x + 9, y + 9, w - 18, h - 18, Math.max(4, r - 9)); c.stroke();
  }
  return cv;
}

export function tex(cv: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.flipY = true;
  return t;
}

// ------------------------------------------------------------------ the foil card
/** a prismatic palette (magenta, cyan, violet, gold, back to magenta): no yellow-green, so the foil never goes olive */
export const PRISM_GLSL = /* glsl */ `
vec3 prism(float x) {
  float k = fract(x) * 4.0;
  vec3 c0 = vec3(1.0, 0.30, 0.72), c1 = vec3(0.22, 0.86, 1.0), c2 = vec3(0.56, 0.40, 1.0), c3 = vec3(1.0, 0.80, 0.34);
  vec3 a = mix(c0, c1, smoothstep(0.0, 1.0, k));
  vec3 b = mix(c1, c2, smoothstep(0.0, 1.0, k - 1.0));
  vec3 c = mix(c2, c3, smoothstep(0.0, 1.0, k - 2.0));
  vec3 d = mix(c3, c0, smoothstep(0.0, 1.0, k - 3.0));
  return k < 1.0 ? a : (k < 2.0 ? b : (k < 3.0 ? c : d));
}`;
const CARD_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const CARD_FRAG = /* glsl */ `
${GLSL_COMMON}
${PRISM_GLSL}
uniform sampler2D uFace; uniform sampler2D uMask; uniform sampler2D uArt; uniform sampler2D uBack; uniform sampler2D uBackMask;
uniform vec4 uArtRect; uniform vec2 uSize; uniform float uTime; uniform float uFoil; uniform float uArtOn; uniform float uAlpha; uniform float uGlow; uniform float uSeed; uniform float uBandK;
varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float d = sdRR(p, uSize * 0.5, 0.17);
  float aa = max(fwidth(d), 1e-4);
  float a = (1.0 - smoothstep(-aa, aa, d)) * uAlpha;
  if (a < 0.002) discard;
  vec3 V = normalize(cameraPosition - vWorld);
  bool front = gl_FrontFacing;
  vec3 n = front ? vN : -vN;
  vec3 col; float fm;
  if (front) {
    vec4 f = texture2D(uFace, vUv);
    vec2 au = (vUv - uArtRect.xy) / (uArtRect.zw - uArtRect.xy);
    vec3 art = texture2D(uArt, clamp(au, 0.0, 1.0)).rgb * uArtOn;
    col = mix(art, f.rgb, f.a);
    fm = texture2D(uMask, vUv).r;
  } else {
    vec2 b = vec2(1.0 - vUv.x, vUv.y);
    col = texture2D(uBack, b).rgb;
    fm = texture2D(uBackMask, b).r;
  }
  float t = uTime + uSeed * 7.0;
  // holographic foil: thin-film bands that follow the tilt of the card and slide across it
  float ph = dot(vUv - 0.5, vec2(1.3, 0.9)) * 2.2 + n.x * 2.4 + n.y * 1.6 + t * 0.045 + 0.12 * snoise(vUv * 3.0 + t * 0.05);
  vec3 rainbow = prism(ph * 0.5);
  vec3 gold = toLinear(vec3(1.0, 0.78, 0.34));
  vec3 foil = mix(gold, toLinear(rainbow), 0.72);
  float sw = dot(vUv - 0.5, normalize(vec2(1.0, 0.55))) * 1.5 - (n.x * 1.6 + n.y * 1.0 + 0.3 * sin(t * 0.45));
  float band = exp(-sw * sw * 26.0);
  foil *= 0.62 + 1.25 * band * uBandK;
  vec2 gcell = floor(vUv * vec2(380.0, 532.0));
  float h = hash12(gcell + floor(t * 5.0 + n.x * 18.0));
  foil += step(0.9962, h) * (0.5 + 1.4 * band) * vec3(1.0, 0.95, 0.9);
  col = mix(col, foil * uFoil, clamp(fm, 0.0, 1.0) * 0.94);
  // a faint sheen over the whole stock, and a pulse of light (uGlow) when the card is picked
  col += band * 0.05 * vec3(1.0, 0.92, 0.9);
  col += uGlow * toLinear(vec3(1.0, 0.7, 0.85)) * (0.25 + 0.75 * band * uBandK);
  gl_FragColor = vec4(col * a, a);
}`;

/** a soft shadow behind each card (a plane a little larger than the card, offset down and to the right): it falls on whatever lies behind the card, so overlaps in the fan, the pile and under the pop-ups read as depth */
const SHADOW_FRAG = /* glsl */ `
uniform vec2 uSize; uniform float uAlpha; uniform float uK;
varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = (vUv - 0.5) * uSize * 1.3;
  float d = sdRR(p, uSize * 0.5 * 0.96, 0.17);
  float a = (d < 0.0 ? 1.0 : exp(-d * 6.5)) * 0.5 * uK * uAlpha;
  if (a < 0.002) discard;
  gl_FragColor = vec4(vec3(0.010, 0.004, 0.020) * a, a);
}`;
export const CARD_SHADOWS = true;

export class FoilCard {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  shadow: THREE.Mesh;
  shadowMat: THREE.ShaderMaterial;
  constructor(public spec: CardSpec | null, back: { back: HTMLCanvasElement; mask: HTMLCanvasElement } | THREE.Texture[], seed: number, scene: THREE.Scene, art: THREE.Texture | null = null, res = 1) {
    const u: Record<string, THREE.IUniform> = {
      uFace: { value: null }, uMask: { value: null }, uArt: { value: art }, uBack: { value: null }, uBackMask: { value: null },
      uArtRect: { value: new THREE.Vector4(...ART_UV) }, uSize: { value: new THREE.Vector2(CW, CH) }, uTime: { value: 0 }, uFoil: { value: 1.0 }, uArtOn: { value: 1 }, uAlpha: { value: 1 }, uGlow: { value: 0 }, uSeed: { value: seed }, uBandK: { value: 1.0 },
    };
    if (spec) { const f = paintFace(spec, res); u.uFace!.value = tex(f.face); u.uMask!.value = tex(f.mask, false); }
    if (Array.isArray(back)) { u.uBack!.value = back[0]; u.uBackMask!.value = back[1]; }
    else { u.uBack!.value = tex(back.back); u.uBackMask!.value = tex(back.mask, false); }
    this.mat = new THREE.ShaderMaterial({ vertexShader: CARD_VERT, fragmentShader: CARD_FRAG, uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: true });
    this.mat.premultipliedAlpha = true;
    this.mat.blending = THREE.CustomBlending;
    this.mat.blendEquation = THREE.AddEquation; this.mat.blendSrc = THREE.OneFactor; this.mat.blendDst = THREE.OneMinusSrcAlphaFactor; this.mat.blendSrcAlpha = THREE.OneFactor; this.mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), this.mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    // the shadow plane shares the card's size and alpha uniforms
    this.shadowMat = new THREE.ShaderMaterial({ vertexShader: CARD_VERT, fragmentShader: SHADOW_FRAG, uniforms: { uSize: u.uSize!, uAlpha: u.uAlpha!, uK: { value: 0.35 } }, side: THREE.DoubleSide, transparent: true, depthWrite: false });
    this.shadowMat.premultipliedAlpha = true;
    this.shadowMat.blending = THREE.CustomBlending;
    this.shadowMat.blendEquation = THREE.AddEquation; this.shadowMat.blendSrc = THREE.OneFactor; this.shadowMat.blendDst = THREE.OneMinusSrcAlphaFactor; this.shadowMat.blendSrcAlpha = THREE.OneFactor; this.shadowMat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(CW * 1.3, CH * 1.3), this.shadowMat);
    this.shadow.frustumCulled = false;
    scene.add(this.shadow);
  }
  get u() { return this.mat.uniforms; }
  set art(t: THREE.Texture | null) { this.mat.uniforms.uArt!.value = t; }
  /** shadow strength 0..1 (more when the card is high above what lies behind it) */
  set shadowK(k: number) { this.shadowMat.uniforms.uK!.value = k; }
  pose(o: { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number; vis?: boolean }) {
    const m = this.mesh;
    m.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
    m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ');
    m.scale.setScalar(o.s ?? 1);
    m.visible = o.vis ?? true;
    // the shadow lies just behind the card, shifted down and to the right in the card's own (in-plane) rotation
    const s = o.s ?? 1, rz = o.rz ?? 0, cs = Math.cos(rz), sn = Math.sin(rz), sh = this.shadow;
    sh.position.set((o.x ?? 0) + (0.09 * cs + 0.13 * sn) * s, (o.y ?? 0) + (0.09 * sn - 0.13 * cs) * s, (o.z ?? 0) - 0.008);
    sh.rotation.set(o.rx ?? 0, o.ry ?? 0, rz, 'YXZ');
    sh.scale.setScalar(s);
    sh.visible = CARD_SHADOWS && m.visible;
  }
}

// ------------------------------------------------------------------ the plum table behind everything
const TABLE_FRAG = /* glsl */ `
uniform float uTime; uniform vec2 uRes; uniform vec2 uPan; uniform float uK;
void main() {
  vec2 q = vUv; vec2 p = (q - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  vec3 col = mix(C_INK2 * 1.15, C_INK * 0.7, smoothstep(0.1, 0.95, q.y));
  vec2 pp = p + uPan * 0.06;
  col += toLinear(vec3(1.0, 0.31, 0.64)) * 0.085 * exp(-dot(pp - vec2(0.55, 0.22), pp - vec2(0.55, 0.22)) * 2.4) * uK;
  col += toLinear(vec3(0.25, 0.88, 0.82)) * 0.05 * exp(-dot(pp - vec2(-0.7, -0.3), pp - vec2(-0.7, -0.3)) * 2.8) * uK;
  col += toLinear(vec3(1.0, 0.78, 0.34)) * 0.04 * exp(-dot(pp - vec2(0.0, -0.45), pp - vec2(0.0, -0.45)) * 3.4) * uK;
  float felt = snoise(gl_FragCoord.xy * 0.9) * 0.5 + snoise(gl_FragCoord.xy * 2.3 + 11.0) * 0.5;
  col *= 1.0 + 0.018 * felt;
  col *= 1.0 - 0.55 * dot(p, p) * 0.9;
  fragColor = vec4(col, 1.0);
}`;

export function makeTable() {
  return new FSPass(TABLE_FRAG, { uTime: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) }, uPan: { value: new THREE.Vector2() }, uK: { value: 1 } });
}

// ------------------------------------------------------------------ dust in the air (additive points)
export function makeDust(scene: THREE.Scene, n = 520) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = (hash(i, 1) - 0.5) * 18; pos[i * 3 + 1] = (hash(i, 2) - 0.5) * 11; pos[i * 3 + 2] = -3 + hash(i, 3) * 9; seed[i] = hash(i, 4); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uScale: { value: H }, uA: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uScale; attribute float aSeed; varying float vA; varying float vH;
      void main() {
        vec3 p = position; p.x += sin(uTime * 0.17 + aSeed * 40.0) * 0.5; p.y += mod(uTime * (0.05 + 0.1 * aSeed) + aSeed * 11.0, 11.0) - 5.5 + sin(uTime * 0.3 + aSeed * 30.0) * 0.2;
        vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
        float d = -mv.z;
        gl_PointSize = max(4.0, (0.03 + 0.06 * aSeed) * uScale * 1.6 / max(d, 0.5));
        vA = (0.2 + 0.8 * aSeed) * smoothstep(0.5, 3.0, d) * exp(-d * 0.05) * (0.6 + 0.4 * sin(uTime * (1.0 + aSeed * 3.0) + aSeed * 50.0));
        vA *= clamp(gl_PointSize / 9.0, 0.3, 1.0);
        vH = aSeed;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uA; varying float vA; varying float vH;
      void main() {
        vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c));
        vec3 col = mix(vec3(1.0, 0.55, 0.8), vec3(1.0, 0.82, 0.45), step(0.5, fract(vH * 7.0)));
        col = mix(col, vec3(0.4, 0.95, 0.9), step(0.85, fract(vH * 3.0)));
        gl_FragColor = vec4(col * a * vA * 1.6 * uA, a * vA);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false; pts.renderOrder = 5;
  scene.add(pts);
  return mat;
}

// ------------------------------------------------------------------ captions: gold-foil words
export function foilCaps(lines: Line[], to: number, plan: number[][] = []): CapChunk[] {
  return makeChunks(lines, to, { fam: DISPN, size: 54, maxW: 1500, maxWords: 4, gap: 18, plan });
}
export function drawFoilCaps(c: CanvasRenderingContext2D, chunks: CapChunk[], t: number, y = 986, a0 = 1) {
  // a plum plate under the words. It is fully solid under the glyph row (the 2D layer is blended in linear light, so anything
  // below ~0.995 lets a bright card show through) and fades up into the picture. It does not blink between chunks: it comes up
  // 0.2 s before the first word of a chunk and goes 0.3 s after the last one.
  let sa = 0;
  for (const ch of chunks) {
    const u = Math.min(1, Math.max(0, (t - (ch.start - 0.2)) / 0.2)) * Math.min(1, Math.max(0, (ch.end + 0.3 - t) / 0.3));
    if (u > sa) sa = u;
  }
  if (sa > 0.002) {
    const k = sa * a0, y0 = y - 160;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    const g = c.createLinearGradient(0, y0, 0, y + 60);
    g.addColorStop(0, 'rgba(15,10,24,0)'); g.addColorStop(0.27, `rgba(15,10,24,${0.5 * k})`); g.addColorStop(0.52, `rgba(15,10,24,${0.995 * k})`); g.addColorStop(1, `rgba(15,10,24,${k})`);
    c.fillStyle = g; c.fillRect(0, y0, W, 1080 - y0);
    c.restore();
  }
  drawCaps(c, chunks, t, {
    cx: W / 2, y, rise: 14,
    word: (c, d) => {
      c.font = font(DISPN, d.size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.globalAlpha = d.a * a0;
      c.save(); c.lineJoin = 'round'; c.lineWidth = 8; c.strokeStyle = 'rgba(15,10,24,0.55)'; c.strokeText(d.s, d.x, d.y); c.restore();
      if (d.state === 'on') {
        const k = Math.min(1, d.age / 0.12);
        const grad = c.createLinearGradient(d.x, d.y - d.size, d.x + d.w, d.y);
        const sh = (t * 0.9) % 1;
        grad.addColorStop(0, '#FFE49A'); grad.addColorStop(Math.max(0.01, Math.min(0.99, sh)), '#FFFFFF'); grad.addColorStop(1, '#FFB347');
        c.save(); c.shadowColor = 'rgba(255,200,87,0.75)'; c.shadowBlur = 22 * k;
        c.fillStyle = grad; c.fillText(d.s, d.x, d.y); c.restore();
      } else {
        c.fillStyle = d.state === 'past' ? 'rgba(251,244,230,0.96)' : 'rgba(251,244,230,0.66)';
        c.fillText(d.s, d.x, d.y);
      }
      c.globalAlpha = 1;
    },
  });
}

/** a tag in the corner: ILLUSTRATION and friends */
export function tagChip(c: CanvasRenderingContext2D, s: string, x: number, y: number, a: number, col = GOLD) {
  if (a <= 0.01) return;
  c.save(); c.globalAlpha *= a;
  c.font = font(MONOB, 22); c.letterSpacing = '3px';
  const w = c.measureText(s).width + 44, h = 44;
  c.fillStyle = 'rgba(15,10,24,0.72)'; c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill();
  c.strokeStyle = col; c.lineWidth = 2; c.stroke();
  c.fillStyle = col; c.beginPath(); c.arc(x + 22, y + h / 2, 5, 0, Math.PI * 2); c.fill();
  c.fillText(s, x + 38, y + 29);
  c.letterSpacing = '0px'; c.restore();
  return w;
}

export { INK, INK2, GRAPH, ASH, BONE, PINK, GOLD, TEAL, BLOOD, DISP, DISPN, SANS, SANSM, MONO, MONOB, keys, hx };
export type { Frame, PostOverrides, Key };
export { Stage, CpuLayer };
