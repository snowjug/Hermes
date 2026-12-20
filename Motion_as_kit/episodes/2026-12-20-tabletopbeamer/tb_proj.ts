// TableTop Beamer video: the projector. Everything the projector "draws" is made here, in TABLE space (inches, x right, z toward the viewer, the lit
// rectangle is TW x TD) by one fragment shader plus two small 2D canvases (line work, brush masks), into a half-float texture. The 3D materials
// then light the board, the table and the miniatures from that texture through the projector's perspective (see tb_world.ts), so the light falls
// on whatever stands on the table, like the real thing. All of it is a pure function of the (frame-snapped) time and the state the plate hands in.
import * as THREE from 'three';
import { FSPass, makeRT } from '@engine/gl';
import { CpuLayer } from '@kit/_stage';
import { ROOMS, TW, TD } from './tb_art';

export const PRW = 1920, PRH = 1280; // projection texture size: 53 px per inch
export const PPI = PRW / TW;
export const MAX_FIRE = 6, MAX_REVEAL = 5, MAX_CUT = 3;

export interface ProjState {
  t: number;
  /** 0 = the printed station board, 1 = the RPG battlemap on a white mat */
  mode: 0 | 1;
  /** overall projector brightness (0 = the lamp is off) */
  gain: number;
  stars: number;
  /** x, z, radius (in), intensity */
  fires: [number, number, number, number][];
  /** per room: snow, heat, alarm, unused */
  roomFx: [number, number, number, number][];
  dots: number;
  /** a horizontal scan line at table z (inches) or NaN */
  scan: number;
  mapAmt: number;
  fogAmt: number;
  /** 0..1: darkens the fog (the video keeps 0; the thumbnail uses it for a harder light/dark edge) */
  fogDark: number;
  /** x, z, radius, softness */
  reveals: [number, number, number, number][];
  /** x0, z0, x1, z1 */
  cuts: [number, number, number, number][];
  /** tint of the whole picture while the room is "alarmed" etc. (rgb multiplier) */
  tint: [number, number, number];
}

export function newState(): ProjState {
  return {
    t: 0, mode: 0, gain: 1, stars: 0, fires: [], roomFx: ROOMS.map(() => [0, 0, 0, 0] as [number, number, number, number]),
    dots: 0, scan: NaN, mapAmt: 0, fogAmt: 0, fogDark: 0, reveals: [], cuts: [], tint: [1, 1, 1],
  };
}

const roomsGlsl = ROOMS.map((r) => `vec3(${r.x.toFixed(3)}, ${r.z.toFixed(3)}, ${r.r.toFixed(3)})`).join(', ');

const FRAG = /* glsl */ `
uniform float uTime, uGain, uStars, uDots, uScan, uMapAmt, uFogAmt, uFogDark;
uniform int uMode;
uniform vec2 uSize;
uniform vec3 uTint;
uniform vec4 uFire[${MAX_FIRE}];
uniform vec4 uRoomFx[${ROOMS.length}];
uniform vec4 uReveal[${MAX_REVEAL}];
uniform vec4 uCut[${MAX_CUT}];
uniform sampler2D uMap, uLines, uBrush;

const vec3 ROOMS[${ROOMS.length}] = vec3[${ROOMS.length}](${roomsGlsl});


// 1 below b, 0 above a (a > b): the reverse smoothstep without relying on reversed edges
float sdn(float a, float b, float x) { return 1.0 - smoothstep(b, a, x); }


// Worley noise: x = F1, y = F2, z = id of the nearest cell
vec3 voro(vec2 x) {
  vec2 n = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)); vec2 o = hash22(n + g); vec2 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hash12(n + g); } else if (d < d2) { d2 = d; }
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}

float sdHex(vec2 p, float R) { // pointy-top hexagon with circumradius R
  const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  float r = R * 0.866025404;
  p = abs(p.yx);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

vec3 fireRamp(float v) {
  vec3 c = vec3(0.0);
  c += vec3(0.80, 0.045, 0.008) * smoothstep(0.04, 0.40, v);
  c += vec3(0.22, 0.36, 0.02) * smoothstep(0.34, 0.80, v);
  c += vec3(0.30, 0.34, 0.06) * smoothstep(0.78, 1.25, v);
  c += vec3(0.10, 0.12, 0.10) * smoothstep(1.3, 2.0, v);
  return c;
}

// a billowing flame seen on the table: tongues stream toward -z (up the picture); centre c, radius r (inches), intensity k
vec3 fireAt(vec2 P, vec2 c, float r, float k, float t, float seed) {
  vec2 q = (P - c) / max(r, 0.01);
  float rad = length(vec2(q.x * 1.05, q.y * 0.9 + 0.1));
  if (rad > 2.7 || k <= 0.001) return vec3(0.0);
  vec2 uv = q * vec2(1.15, 0.95) + vec2(seed, t * 1.8);
  float n1 = fbm(vec3(uv, t * 0.30), 5);
  float n2 = fbm(vec3(uv * 2.4 + 4.0, t * 0.7), 3);
  float up = max(-q.y, 0.0);
  float d = rad - 0.78 * n1 - 0.20 * n2 - 0.34 * up * (0.55 + n1);
  float body = sdn(1.02, 0.02, d);
  float core = sdn(0.62, -0.25, d);
  float heat = body * (0.30 + 0.62 * core + 0.40 * (n2 + 0.5)) * k * 1.2;
  float halo = exp(-rad * rad * 0.9) * 0.20 * k;
  return fireRamp(heat) * 1.75 + vec3(1.0, 0.30, 0.05) * halo;
}

float flakes(vec2 P, float t) {
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 g = P * (1.5 + 1.15 * fi) + vec2(t * (0.16 + 0.07 * fi) * (hash11(fi + 3.0) * 2.0 - 1.0), -t * (0.55 + 0.32 * fi));
    vec2 id = floor(g), f = fract(g) - 0.5;
    vec2 o = (hash22(id + fi * 7.0) - 0.5) * 0.7;
    float rr = 0.07 + 0.07 * hash12(id + 3.0);
    float keep = step(0.42, hash12(id + 11.0));
    s += sdn(rr, rr * 0.2, length(f - o)) * keep * (0.55 + 0.25 * fi);
  }
  return s;
}

void main() {
  vec2 P = vec2((vUv.x - 0.5) * uSize.x, (0.5 - vUv.y) * uSize.y);
  float t = uTime;
  vec3 col = vec3(0.0);
  vec2 uvL = vUv;

#ifndef PJ_MODE1
  {
    // ---- the station board: outside the board, drifting parallax stars ("Outside Space")
#ifdef PJ_STARS
    vec2 bq = abs(P) - vec2(15.0, 10.0);
    float outside = smoothstep(-0.4, 1.2, max(bq.x, bq.y));
    if (uStars > 0.001 && outside > 0.0) {
      float s = 0.0;
      for (int i = 0; i < 2; i++) {
        float fi = float(i);
        vec2 g = (P + vec2(t * (0.35 + 0.5 * fi), 0.0)) * (1.4 + 1.3 * fi);
        vec2 id = floor(g), f = fract(g) - 0.5;
        vec2 o = (hash22(id + fi * 13.0) - 0.5) * 0.8;
        float tw = 0.65 + 0.35 * sin(t * (1.2 + hash12(id)) + hash12(id + 1.0) * 6.0);
        s += sdn(0.1 + 0.04 * fi, 0.0, length(f - o)) * step(0.55, hash12(id + 5.0)) * tw;
      }
      col += vec3(0.55, 0.75, 1.0) * s * outside * uStars * 0.8;
    }
#endif
#if defined(PJ_FX_SNOW) || defined(PJ_FX_HEAT) || defined(PJ_FX_ALARM)
    // ---- room effects: snow, heat, alarm
    for (int i = 0; i < ${ROOMS.length}; i++) {
      vec4 fx = uRoomFx[i];
      if (fx.x + fx.y + fx.z < 0.001) continue;
      vec3 R = ROOMS[i];
      float d = sdHex(P - R.xy, R.z * 0.97);
      float inside = sdn(0.12, -0.05, d);
      if (inside <= 0.0 && d > 1.5) continue;
#ifdef PJ_FX_SNOW
      if (fx.x > 0.001) { // snow: cold wash + flakes
        float w = 0.10 + 0.18 * (0.5 + 0.5 * snoise(vec3((P - R.xy) * 0.5, t * 0.3)));
        col += inside * fx.x * (vec3(0.30, 0.55, 1.0) * w + vec3(0.9, 0.97, 1.0) * flakes(P - R.xy + R.xy * 0.37, t) * 1.5);
      }
#endif
#ifdef PJ_FX_HEAT
      if (fx.y > 0.001) { // heat: a shimmering orange wash from the middle
        float n = 0.5 + 0.5 * snoise(vec3((P - R.xy) * 0.9 + vec2(0.0, -t * 0.8), t * 0.5));
        float rc = length(P - R.xy) / R.z;
        col += inside * fx.y * vec3(1.0, 0.26, 0.04) * (0.28 + 0.62 * n) * (1.05 - 0.6 * rc);
      }
#endif
#ifdef PJ_FX_ALARM
      if (fx.z > 0.001) { // alarm: slow red pulse (under 1 Hz) with a bright rim
        float pulse = 0.5 + 0.5 * sin(t * 5.2);
        float rim = exp(-pow(d / 0.28, 2.0));
        col += fx.z * (inside * vec3(0.9, 0.04, 0.03) * (0.22 + 0.5 * pulse) + rim * vec3(1.0, 0.16, 0.08) * (0.55 + 0.6 * pulse));
      }
#endif
    }
#endif
    // ---- calibration test pattern: a grid of dots and a scan line
#ifdef PJ_DOTS
    if (uDots > 0.001) {
      vec2 g = P / 2.4 + 0.5, id = floor(g), f = fract(g) - 0.5;
      float on = step(hash12(id + 17.0), uDots);
      float dd = sdn(0.12, 0.035, length(f));
      col += vec3(0.25, 0.55, 1.0) * dd * on * 1.8;
    }
#endif
#ifdef PJ_SCAN
    if (uScan > -900.0) {
      float d = abs(P.y - uScan);
      col += vec3(0.30, 0.95, 0.72) * (exp(-d * d * 30.0) * 1.4 + exp(-d * 1.6) * 0.06);
    }
#endif
  }
#else
  {
    // ---- the RPG battlemap on a white mat, under fog of war and with brush effects
    vec3 map = texture(uMap, uvL).rgb * 1.35;
    // brushes (masks painted by the plate: r fire, g ice, b water)
    vec3 bm = texture(uBrush, uvL).rgb;
    float tw = t;
    if (bm.r > 0.01) { // fire brush: a line of flames
      float n = fbm(vec3(P * vec2(2.0, 1.5) + vec2(0.0, tw * 2.2), tw * 0.35), 4);
      float heat = bm.r * (0.40 + 0.80 * (n + 0.45));
      map = mix(map, map * 0.12, smoothstep(0.1, 0.6, bm.r));
      map += fireRamp(heat * 0.95) * 1.5;
    }
    if (bm.g > 0.01) { // ice brush: crystal facets with bright edges and sparkle
      vec3 v = voro(P * 2.3 + vec2(3.0, 1.0));
      float edge = 1.0 - smoothstep(0.0, 0.10, v.y - v.x);
      float sp = step(0.985, hash12(floor(P * 16.0) + floor(tw * 8.0)));
      vec3 base = vec3(0.30, 0.66, 0.98) * (0.62 + 0.5 * v.z);
      map = mix(map, base, 0.9 * smoothstep(0.05, 0.5, bm.g));
      map += bm.g * (vec3(0.85, 0.97, 1.0) * edge * 1.1 + vec3(1.0) * sp * 2.5);
    }
    if (bm.b > 0.01) { // water brush
      float c1 = pow(1.0 - abs(snoise(vec3(P * 1.7, tw * 0.55))), 7.0);
      float c2 = pow(1.0 - abs(snoise(vec3(P * 2.9 + 5.0, tw * 0.8))), 8.0);
      map = mix(map, vec3(0.05, 0.28, 0.75), 0.8 * smoothstep(0.05, 0.6, bm.b));
      map += bm.b * vec3(0.35, 0.8, 1.0) * (c1 + c2) * 0.9;
    }
    // fog of war: arcane violet clouds, cleared around the reveal circles with a glowing rim
#ifdef PJ_FOG
    float fn = fbm(vec3(P * 0.20, t * 0.10), 5) * 0.5 + 0.5;
    float fn2 = fbm(vec3(P * 0.55 + 8.0, t * 0.22), 3) * 0.5 + 0.5;
    float vis = 0.0, rimSum = 0.0;
    for (int i = 0; i < ${MAX_REVEAL}; i++) {
      vec4 rv = uReveal[i];
      if (rv.z <= 0.001) continue;
      float dist = length(P - rv.xy) + (fn - 0.5) * 1.1 * rv.w;
      vis = max(vis, sdn(rv.z, rv.z * (1.0 - 0.35 * rv.w) - 0.001, dist));
      rimSum += exp(-pow((dist - rv.z) / (0.35 + 0.5 * rv.w), 2.0));
    }
    vec3 fogCol = mix(vec3(0.03, 0.02, 0.16), vec3(0.34, 0.18, 0.95), smoothstep(0.28, 0.9, fn)) * (0.55 + 0.9 * fn2) * (1.0 - 0.8 * uFogDark);
    float fa = uFogAmt * (1.0 - vis);
    vec3 shown = mix(map, fogCol * 1.25, fa);
    shown += vec3(0.42, 0.24, 1.0) * min(rimSum, 1.2) * uFogAmt * 0.55;
#else
    vec3 shown = map;
#endif
    col = shown * uMapAmt;
    // black cutouts: the projector draws pure black there
    for (int i = 0; i < ${MAX_CUT}; i++) {
      vec4 c = uCut[i];
      if (c.z - c.x <= 0.001) continue;
      vec2 q = P - (c.xy + c.zw) * 0.5, h = (c.zw - c.xy) * 0.5;
      col *= 1.0 - sdn(0.1, -0.1, sdBox(q, h));
    }
  }
#endif

  // ---- fire (any mode): blobs anywhere
#if PJ_NFIRE > 0
  for (int i = 0; i < PJ_NFIRE; i++) {
    vec4 f = uFire[i];
    if (f.w <= 0.001) continue;
    col += fireAt(P, f.xy, f.z, f.w, t, float(i) * 19.0 + 2.0);
  }
#endif

  // ---- the line work (outlines, templates, labels, rulers): premultiplied by alpha, added
  vec4 L = texture(uLines, uvL);
  col += L.rgb * L.a * 1.0;

  col *= uTint * uGain;
  // the picture ends at the edge of the lit rectangle
  vec2 e = min(vUv, 1.0 - vUv);
  col *= smoothstep(0.0, 0.004, min(e.x, e.y));
  fragColor = vec4(col, 1.0);
}`;

/** which parts of the projection shader a frame needs */
export interface ProjVariant { mode: 0 | 1; nfire: number; snow: boolean; heat: boolean; alarm: boolean; stars: boolean; dots: boolean; scan: boolean; fog: boolean }

/**
 * Software GL (SwiftShader, what the render farm runs) executes every branch of a shader whether its uniform guard is open or not: with every
 * feature compiled in, one projection frame costs about 11 CPU-seconds even on a dark board. So each combination of features that is actually on
 * gets its own program: FRAG is the same code under `#ifdef`s, and the guards that stay are the same tests, so the picture is identical and
 * only the code behind a closed guard is gone. (Mode 0 never reads the fog flag, mode 1 never reads the board flags.)
 */
export function variantOf(s: ProjState): ProjVariant {
  let snow = false, heat = false, alarm = false;
  for (const r of s.roomFx) { if (r[0] > 0.001) snow = true; if (r[1] > 0.001) heat = true; if (r[2] > 0.001) alarm = true; }
  const m0 = s.mode === 0;
  return {
    mode: s.mode, nfire: Math.min(MAX_FIRE, s.fires.length), snow: m0 && snow, heat: m0 && heat, alarm: m0 && alarm, stars: m0 && s.stars > 0.001,
    dots: m0 && s.dots > 0.001, scan: m0 && !Number.isNaN(s.scan) && s.scan > -900, fog: !m0 && s.fogAmt > 0,
  };
}
/** every feature of the mode compiled in: the shader as authored (a check that a variant draws the same picture) */
export function fullVariant(mode: 0 | 1): ProjVariant {
  const m0 = mode === 0;
  return { mode, nfire: MAX_FIRE, snow: m0, heat: m0, alarm: m0, stars: m0, dots: m0, scan: m0, fog: !m0 };
}
const variantKey = (v: ProjVariant) => [v.mode, v.nfire, +v.snow, +v.heat, +v.alarm, +v.stars, +v.dots, +v.scan, +v.fog].join('');
const variantDefs = (v: ProjVariant) => [
  v.mode ? '#define PJ_MODE1' : '', `#define PJ_NFIRE ${v.nfire}`, v.snow ? '#define PJ_FX_SNOW' : '', v.heat ? '#define PJ_FX_HEAT' : '', v.alarm ? '#define PJ_FX_ALARM' : '',
  v.stars ? '#define PJ_STARS' : '', v.dots ? '#define PJ_DOTS' : '', v.scan ? '#define PJ_SCAN' : '', v.fog ? '#define PJ_FOG' : '',
].filter(Boolean).join('\n') + '\n';

export class Projection {
  rt = makeRT(PRW, PRH, { depthBuffer: false, pxScale: 1 });
  lines = new CpuLayer(PRW, PRH, 1);
  brush = new CpuLayer(PRW / 2, PRH / 2, 1);
  mapTex: THREE.CanvasTexture;
  private uni: Record<string, THREE.IUniform>;
  private passes = new Map<string, FSPass>();
  private fire = Array.from({ length: MAX_FIRE }, () => new THREE.Vector4());
  private rfx = ROOMS.map(() => new THREE.Vector4());
  private rev = Array.from({ length: MAX_REVEAL }, () => new THREE.Vector4());
  private cut = Array.from({ length: MAX_CUT }, () => new THREE.Vector4());

  constructor(battlemap: HTMLCanvasElement) {
    this.mapTex = new THREE.CanvasTexture(battlemap);
    this.mapTex.colorSpace = THREE.SRGBColorSpace; this.mapTex.minFilter = THREE.LinearFilter; this.mapTex.generateMipmaps = false;
    this.uni = {
      uTime: { value: 0 }, uGain: { value: 1 }, uStars: { value: 0 }, uDots: { value: 0 }, uScan: { value: -999 }, uMapAmt: { value: 0 }, uFogAmt: { value: 0 }, uFogDark: { value: 0 },
      uMode: { value: 0 }, uSize: { value: new THREE.Vector2(TW, TD) }, uTint: { value: new THREE.Vector3(1, 1, 1) },
      uFire: { value: this.fire }, uRoomFx: { value: this.rfx }, uReveal: { value: this.rev }, uCut: { value: this.cut },
      uMap: { value: this.mapTex }, uLines: { value: this.lines.texture }, uBrush: { value: this.brush.texture },
    };
  }

  private passFor(v: ProjVariant) {
    const k = variantKey(v);
    let p = this.passes.get(k);
    if (!p) { p = new FSPass(variantDefs(v) + FRAG, this.uni); this.passes.set(k, p); }
    return p;
  }

  /** table-space 2D: the callback draws in inches (x right, z toward the viewer, origin at the table's centre) */
  paintLines(fn: (c: CanvasRenderingContext2D) => void) {
    const L = this.lines; L.clear();
    const c = L.ctx; c.save(); c.setTransform(PPI, 0, 0, PPI, PRW / 2, PRH / 2); fn(c); c.restore(); L.upload();
  }
  paintBrush(fn: (c: CanvasRenderingContext2D) => void) {
    const L = this.brush; L.clear();
    const c = L.ctx; c.save(); c.setTransform(PPI / 2, 0, 0, PPI / 2, PRW / 4, PRH / 4); fn(c); c.restore(); L.upload();
  }

  /** `full` draws with every feature compiled in (only to check a variant against it) */
  render(renderer: THREE.WebGLRenderer, s: ProjState, full = false) {
    const u = this.uni;
    u.uTime!.value = s.t; u.uGain!.value = s.gain; u.uStars!.value = s.stars; u.uDots!.value = s.dots; u.uScan!.value = Number.isNaN(s.scan) ? -999 : s.scan;
    u.uMapAmt!.value = s.mapAmt; u.uFogAmt!.value = s.fogAmt; u.uFogDark!.value = s.fogDark; u.uMode!.value = s.mode; (u.uTint!.value as THREE.Vector3).set(...s.tint);
    for (let i = 0; i < MAX_FIRE; i++) { const f = s.fires[i]; if (f) this.fire[i]!.set(f[0], f[1], f[2], f[3]); else this.fire[i]!.set(0, 0, 1, 0); }
    ROOMS.forEach((_, i) => { const r = s.roomFx[i]!; this.rfx[i]!.set(r[0], r[1], r[2], r[3]); });
    for (let i = 0; i < MAX_REVEAL; i++) { const v = s.reveals[i]; if (v) this.rev[i]!.set(v[0], v[1], v[2], v[3]); else this.rev[i]!.set(0, 0, 0, 0); }
    for (let i = 0; i < MAX_CUT; i++) { const v = s.cuts[i]; if (v) this.cut[i]!.set(v[0], v[1], v[2], v[3]); else this.cut[i]!.set(0, 0, 0, 0); }
    this.passFor(full ? fullVariant(s.mode) : variantOf(s)).render(renderer, this.rt, true);
  }
}
