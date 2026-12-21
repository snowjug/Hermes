// The 3D of the Short: a thermal printer (a low dark body across the middle of the frame, a warm slot) and the receipt it feeds UPWARD out of the slot: a subdivided ribbon that leans
// back and curls at the edges, with a custom paper shader (fibres, a lamp pool, the head's warm light from the slot, ink from the receipt canvas, a torn zigzag leading edge), a soft
// shadow on the wall behind it, and the torn-off receipt that flies away at the end. World units are px at the paper's plane (z = 0) with the origin at the frame's centre; +y is up.
// Every transform is set from time by update(); nothing keeps state between frames.
import * as THREE from 'three';
import { GLSL_COMMON } from '@engine/glsl/common';
import { FSPass, Compositor, makeRT, clearRT, W, H } from '@engine/gl';
import type { Pose } from '@ep/rcp_time';
import type { Kick } from '@ep/receipt';
import { PAPER_W, PAPER_CX, SLOT_Y, SCX, WIN_H, font, measure, rr, MONOB, MONOM, HEAVY, PRINT, RED, GRAPH } from '@ep/look';
import { star } from '@kit/_ui';

const D0 = 2300;                                   // the camera distance at which the paper's plane is 1:1
export const Y0 = H / 2 - SLOT_Y;                  // world y of the slot
const PRN_W = 1560, PRN_H = 270, PRN_D = 640;      // the printer body
const WALL_Z = -420;
const KEY_DIR = new THREE.Vector3(-0.42, 0.58, 0.70).normalize();
const SMEAR_K = 8;                                 // stacked copies of the torn-off ticket inside one sub-frame (the motion blur is drawn, not sampled)
const U_SMEAR = 0.27;                              // from this point of its flight the flyer is drawn as a smear (before it the lower end is still behind the bezel)

/** the hash of the shaders (GLSL_COMMON's hash12), for the constants of the background's out-of-focus lights */
function hash12(x: number, y: number): number {
  const f = (v: number) => v - Math.floor(v);
  let a = f(x * 0.1031), b = f(y * 0.1031), c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return f((a + b) * c);
}
const DISCS = Array.from({ length: 16 }, (_, i) => ({
  cx: hash12(i, 1.3) * W, cy: (0.03 + 0.62 * hash12(i, 2.7)) * H, kx: 0.5 + hash12(i, 9.1), r: 34 + 70 * hash12(i, 5.5), w: 0.014 + 0.03 * hash12(i, 7.7),
  col: (hash12(i, 3.3) >= 0.62 ? [0.35, 0.75, 0.85] : [1.0, 0.62, 0.30]) as [number, number, number],
}));

const VERT_COMMON = /* glsl */ `
precision highp float;
in vec3 position; in vec2 uv;
uniform mat4 projectionMatrix; uniform mat4 viewMatrix; uniform mat4 modelMatrix;
uniform float uWinH, uTime, uLean, uCurl, uSway, uJit, uW1, uW2;
uniform vec3 uOrigin;
uniform vec4 uKick[6];
vec3 bend(float x, float d) {
  float u = x / 400.0;
  float f = smoothstep(0.0, 380.0, d);
  float z = -uLean * 190.0 * pow(d / 1000.0, 2.0);
  z += uCurl * 46.0 * u * u * f;
  float dx = uSway * 10.0 * sin(d / 240.0 + uTime * uW1) * f;
  z += uSway * 13.0 * sin(d / 190.0 - uTime * uW2 + x / 300.0) * f;
  for (int i = 0; i < 6; i++) {
    float amp = uKick[i].z;
    if (amp > 0.0) {
      float age = uKick[i].y, dd = abs(d - uKick[i].x);
      z += amp * 22.0 * exp(-age / 0.13) * sin(age * 36.0 - dd / 42.0) * exp(-dd / 320.0) * (1.0 - 0.45 * u * u);
    }
  }
  z += uJit * sin(d * 0.06 + uTime * 130.0) * f;
  return vec3(dx, 0.0, z);
}
`;

const PAPER_VERT = /* glsl */ `${VERT_COMMON}
out vec2 vUv; out vec3 vW; out vec3 vN; out float vD; out float vX;
void main() {
  float d = position.y + uWinH * 0.5, x = position.x;
  vec3 b = bend(x, d);
  vec3 pl = vec3(x + b.x, d, b.z);
  float e = 3.0;
  vec3 bx = bend(x + e, d), by = bend(x, d + e);
  vec3 px = vec3(x + e + bx.x, d, bx.z), py = vec3(x + by.x, d + e, by.z);
  vec3 n = normalize(cross(px - pl, py - pl));
  vec4 w = modelMatrix * vec4(pl + uOrigin, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vUv = uv; vD = d; vX = x;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SHADOW_VERT = /* glsl */ `${VERT_COMMON}
uniform vec3 uLd; uniform float uWallZ;
out vec2 vUv; out float vD; out float vX; out float vDist;
void main() {
  float d = position.y + uWinH * 0.5, x = position.x;
  vec3 b = bend(x, d);
  vec3 pl = vec3(x + b.x, d, b.z) + uOrigin;
  float k = (uWallZ - pl.z) / uLd.z;
  vec3 pw = pl + uLd * k;
  vDist = pl.z - uWallZ; vUv = uv; vD = d; vX = x;
  gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(pw, 1.0));
}`;

const PAPER_FRAG = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv; in vec3 vW; in vec3 vN; in float vD; in float vX;
out vec4 fragColor;
${GLSL_COMMON}
uniform sampler2D uInk;
uniform float uL, uTime, uTear, uHot, uHeadI, uTintK;
uniform vec3 uCam, uKeyDir, uKeyCol, uAmb, uHeadCol, uHeadPos, uPool, uTint;
uniform float uPoolR;
float zig(float x) { return 6.0 * abs(fract(x / 13.0) - 0.5) * 2.0; }
void main() {
  float p = uL - vD;
  if (p < zig(vX)) discard;
  if (uTear > 0.5 && vD < zig(vX + 5.0)) discard;
  vec4 ink = texture(uInk, vUv);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCam - vW);
  vec2 pp = vec2(vX, p);
  float mot = snoise(pp * vec2(0.012, 0.0045)) * 0.5 + snoise(pp * vec2(0.05, 0.02)) * 0.28;
  float fib = hash12(floor(pp * vec2(0.8, 0.5))) - 0.5;
  vec3 alb = C_BONE * (0.965 + 0.035 * mot + 0.018 * fib);
  alb *= 1.0 - 0.014 * smoothstep(0.35, 0.5, fract(p / 6.0));           // the thermal head's dot rows, very faint
  float ndl = max(dot(N, uKeyDir), 0.0);
  vec2 q = (vW.xy - uPool.xy) / uPoolR;
  float pool = exp(-dot(q, q));
  vec3 lit = uAmb + uKeyCol * ndl * (0.30 + 0.95 * pool);
  vec3 lp = uHeadPos - vW; float ld = length(lp);
  lit += uHeadCol * uHeadI * max(dot(N, lp / max(ld, 1.0)), 0.0) / (1.0 + ld * ld / 90000.0);
  vec3 col = alb * lit;
  col *= mix(0.80, 1.0, smoothstep(0.0, 10.0, 400.0 - abs(vX)));          // the long edges fall off a little
  vec3 inkCol = ink.rgb * (uAmb + uKeyCol * ndl * 0.75 + (lit - uAmb) * 0.15);
  col = mix(col, inkCol, ink.a);
  vec3 Hh = normalize(uKeyDir + V);
  col += uKeyCol * pow(max(dot(N, Hh), 0.0), 34.0) * 0.10 * (1.0 - ink.a);
  col *= mix(vec3(1.0), vec3(1.05, 0.93, 0.92), uHot);
  col *= mix(vec3(1.0), uTint, uTintK);
  fragColor = vec4(col, 1.0);
}`;

const SHADOW_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; in float vD; in float vX; in float vDist;
out vec4 fragColor;
uniform float uL, uAlpha;
void main() {
  float soft = 16.0 + 0.2 * vDist;
  float a = smoothstep(0.0, soft, 400.0 - abs(vX)) * smoothstep(0.0, soft, uL - vD) * smoothstep(0.0, 40.0, vD);
  fragColor = vec4(0.0, 0.0, 0.0, a * uAlpha);
}`;

/** the torn-off ticket for the motion-blur smear: the paper's lighting without the fibre noise (it is blurred anyway), written premultiplied with weight uW so that K stacked copies add up to their average */
const SMEAR_FRAG = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv; in vec3 vW; in vec3 vN; in float vD; in float vX;
out vec4 fragColor;
${GLSL_COMMON}
uniform sampler2D uInk;
uniform float uL, uTime, uTear, uHot, uHeadI, uTintK, uW;
uniform vec3 uCam, uKeyDir, uKeyCol, uAmb, uHeadCol, uHeadPos, uPool, uTint;
uniform float uPoolR;
float zig(float x) { return 6.0 * abs(fract(x / 13.0) - 0.5) * 2.0; }
void main() {
  float p = uL - vD;
  if (p < zig(vX)) discard;
  if (uTear > 0.5 && vD < zig(vX + 5.0)) discard;
  vec4 ink = texture(uInk, vUv);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCam - vW);
  vec3 alb = C_BONE * 0.965;
  float ndl = max(dot(N, uKeyDir), 0.0);
  vec2 q = (vW.xy - uPool.xy) / uPoolR;
  float pool = exp(-dot(q, q));
  vec3 lit = uAmb + uKeyCol * ndl * (0.30 + 0.95 * pool);
  vec3 lp = uHeadPos - vW; float ld = length(lp);
  lit += uHeadCol * uHeadI * max(dot(N, lp / max(ld, 1.0)), 0.0) / (1.0 + ld * ld / 90000.0);
  vec3 col = alb * lit;
  col *= mix(0.80, 1.0, smoothstep(0.0, 10.0, 400.0 - abs(vX)));
  vec3 inkCol = ink.rgb * (uAmb + uKeyCol * ndl * 0.75 + (lit - uAmb) * 0.15);
  col = mix(col, inkCol, ink.a);
  vec3 Hh = normalize(uKeyDir + V);
  col += uKeyCol * pow(max(dot(N, Hh), 0.0), 34.0) * 0.10 * (1.0 - ink.a);
  col *= mix(vec3(1.0), vec3(1.05, 0.93, 0.92), uHot);
  col *= mix(vec3(1.0), uTint, uTintK);
  fragColor = vec4(col * uW, uW);
}`;

const LIT_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal; in vec2 uv;
uniform mat4 projectionMatrix; uniform mat4 viewMatrix; uniform mat4 modelMatrix;
out vec3 vW; out vec3 vN; out vec2 vUv;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const LIT_FRAG = /* glsl */ `
precision highp float; precision highp int;
in vec3 vW; in vec3 vN; in vec2 vUv;
out vec4 fragColor;
${GLSL_COMMON}
uniform vec3 uAlbedo, uCam, uKeyDir, uKeyCol, uAmb, uHeadCol, uHeadPos, uRimCol, uRimDir, uTint;
uniform float uHeadI, uRough, uUseTex, uRimK, uTintK, uBrightL, uBrightR, uSplit;
uniform sampler2D uTex;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  vec3 alb = uAlbedo;
  float a = 1.0;
  if (uUseTex > 0.5) { vec4 t = texture(uTex, vUv); alb = mix(alb, t.rgb, t.a); a = 1.0; }
  float ndl = max(dot(N, uKeyDir), 0.0);
  vec3 lit = uAmb + uKeyCol * ndl;
  vec3 lp = uHeadPos - vW; float ld = length(lp);
  lit += uHeadCol * uHeadI * max(dot(N, lp / max(ld, 1.0)), 0.0) / (1.0 + ld * ld / 70000.0);
  vec3 col = alb * lit;
  vec3 Hh = normalize(uKeyDir + V);
  col += uKeyCol * pow(max(dot(N, Hh), 0.0), mix(18.0, 90.0, 1.0 - uRough)) * 0.55 * (1.0 - uRough) * ndl;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col += uRimCol * fres * uRimK * (0.35 + 0.65 * max(dot(N, uRimDir), 0.0));
  col *= mix(vec3(1.0), uTint, uTintK);
  col *= vUv.x > uSplit ? uBrightR : uBrightL;
  fragColor = vec4(col, 1.0);
}`;

const DUST_N = 64;
const DUST_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec4 aSeed;
uniform mat4 projectionMatrix; uniform mat4 viewMatrix; uniform mat4 modelMatrix;
uniform float uTime, uLoop;
out float vA;
void main() {
  // every mote drifts on its own slow loop (1-3 whole periods per piece) and twinkles; they hang in the lamp's light behind the ticket
  float w = 6.28318 * aSeed.y / uLoop, ph = aSeed.x * 6.28318;
  vec3 p = position + vec3(26.0 * sin(w * uTime + ph), 34.0 * sin(w * uTime + 2.0 * ph + 1.3), 20.0 * sin(w * uTime + 0.5 * ph));
  vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSeed.z * (2300.0 / max(-mv.z, 400.0));
  vA = aSeed.w * (0.65 + 0.35 * sin(2.0 * w * uTime + ph * 6.0));
}`;
const DUST_FRAG = /* glsl */ `
precision highp float;
in float vA;
out vec4 fragColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.15, d) * vA;
  fragColor = vec4(1.0, 0.80, 0.58, a);
}`;

const BG_FRAG = /* glsl */ `
uniform float uTime, uHot, uGreen, uLoop, uHorizon, uPrnTop, uPulse, uGlow, uTintK;
uniform vec2 uDrift, uRes;
uniform vec3 uTint;
uniform vec4 uDiscA[16];
uniform vec3 uDiscC[16];
void main() {
  vec2 sp = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  vec2 q = sp / uRes;
  // a shop at night: a graphite-teal wall that goes darker towards the top and the corners, a warm pool of light behind the receipt
  vec3 col = mix(vec3(0.010, 0.016, 0.020), vec3(0.022, 0.032, 0.038), smoothstep(0.0, 0.55, q.y) * (1.0 - smoothstep(0.55, 0.62, q.y) * 0.4));
  vec3 warm = mix(vec3(1.0, 0.70, 0.42), vec3(1.0, 0.18, 0.10), uHot);
  warm = mix(warm, vec3(0.30, 1.0, 0.62), uGreen * 0.85);
  float pool = exp(-pow((q.x - 0.44) * 1.35, 2.0) - pow((q.y - 0.40) * 1.5, 2.0));
  col += warm * (0.028 + 0.05 * (uHot + uGreen)) * (1.0 + 0.25 * uPulse) * pool;
  // the key light's shaft: a soft slanted band from the upper left across the wall
  float bm = 0.8 * q.x - 0.6 * q.y - 0.02;
  float shaft = exp(-bm * bm * 30.0) * smoothstep(0.0, 0.2, q.y) * (1.0 - smoothstep(0.5, 0.74, q.y));
  col += vec3(1.0, 0.80, 0.58) * 0.024 * shaft;
  col += vec3(0.30, 0.55, 0.62) * 0.010 * exp(-pow((q.x - 0.86) * 2.2, 2.0) - pow((q.y - 0.12) * 2.6, 2.0));
  // out-of-focus lights of the shop: soft discs that drift against the paper (parallax with the camera); their centres, sizes and colours are computed once per frame on the CPU
  vec3 bcol = vec3(0.0);
  if (sp.y < 1080.0) {
    for (int i = 0; i < 16; i++) {
      vec4 a = uDiscA[i];
      vec2 dv = sp - a.xy;
      if (abs(dv.x) > a.z || abs(dv.y) > a.z) continue;
      float d = length(dv) / a.z;
      float disc = smoothstep(1.0, 0.86, d) * (0.55 + 0.45 * smoothstep(0.55, 1.0, d));
      bcol += uDiscC[i] * disc * a.w;
    }
  }
  col += bcol * smoothstep(1050.0, 500.0, sp.y);
  // the counter under the printer: darker, lit by the warm lamp, with the printer's contact shadow
  float onCounter = smoothstep(uHorizon - 6.0, uHorizon + 6.0, sp.y);
  vec3 counter = mix(vec3(0.010, 0.011, 0.012), vec3(0.030, 0.026, 0.023), exp(-pow((q.x - 0.45) * 1.3, 2.0) - pow((sp.y - uHorizon - 260.0) / 520.0, 2.0)));
  counter += warm * 0.008 * exp(-pow((sp.y - uHorizon) / 90.0, 2.0)) * (0.6 + uGlow);
  float sh = exp(-pow(max(sp.y - uHorizon, 0.0) / 70.0, 1.0)) * 0.7;
  counter *= 1.0 - sh;
  col = mix(col, counter, onCounter);
  col *= 1.0 - 1.1 * dot(q - vec2(0.45, 0.5), q - vec2(0.45, 0.5));
  col *= mix(vec3(1.0), uTint, uTintK);
  col += (hash12(sp + floor(uTime * 24.0)) - 0.5) * 0.004;
  fragColor = vec4(max(col, 0.0), 1.0);
}`;

/** a box with rounded edges: a rounded rectangle extruded with a rounded bevel (core three only: modules outside the app's own imports cannot be resolved by the dev server) */
function roundedBox(w: number, h: number, d: number, r: number, bevel: number): THREE.BufferGeometry {
  const ww = w - 2 * bevel, hh = h - 2 * bevel, rr0 = Math.min(r, Math.min(ww, hh) / 2 - 1);
  const s = new THREE.Shape();
  s.moveTo(-ww / 2 + rr0, -hh / 2);
  s.lineTo(ww / 2 - rr0, -hh / 2); s.quadraticCurveTo(ww / 2, -hh / 2, ww / 2, -hh / 2 + rr0);
  s.lineTo(ww / 2, hh / 2 - rr0); s.quadraticCurveTo(ww / 2, hh / 2, ww / 2 - rr0, hh / 2);
  s.lineTo(-ww / 2 + rr0, hh / 2); s.quadraticCurveTo(-ww / 2, hh / 2, -ww / 2, hh / 2 - rr0);
  s.lineTo(-ww / 2, -hh / 2 + rr0); s.quadraticCurveTo(-ww / 2, -hh / 2, -ww / 2 + rr0, -hh / 2);
  const depth = d - 2 * bevel;
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** the receipt's rating plate: the permanent TOOL BADGE on the printer's front (text and shapes only); 1 canvas px = 1 world px, the plate is nearer the camera than the paper (x1.16 on screen) */
function badgeTexture(): THREE.CanvasTexture {
  const w = 700, h = 150, S = 2, cv = document.createElement('canvas');
  cv.width = w * S; cv.height = h * S;
  const g = cv.getContext('2d')!; g.scale(S, S);
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#F4F1E9'); gr.addColorStop(1, '#DCD8CC');
  g.fillStyle = gr; rr(g, 4, 4, w - 8, h - 8, 14); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; rr(g, 4, 4, w - 8, h - 8, 14); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1.5; rr(g, 11, 11, w - 22, h - 22, 9); g.stroke();
  g.fillStyle = PRINT; g.textBaseline = 'alphabetic';
  g.font = font(HEAVY, 58); g.letterSpacing = '4px'; g.fillText('RATTLE', 34, 68);
  g.letterSpacing = '0px';
  g.font = font(MONOM, 26); g.fillStyle = GRAPH; g.fillText('RESEARCH PREVIEW', 34, 100); g.fillText('BY ANTHROPIC', 34, 128);
  const lw = Math.max(measure('RATTLE', HEAVY, 58, 4), measure('RESEARCH PREVIEW', MONOM, 26)), sx = 34 + lw + 24, x0 = sx + 26;
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(sx, 24, 2, h - 48);
  g.fillStyle = PRINT; g.font = font(MONOB, 36); g.textAlign = 'left';
  g.fillText('APACHE-2.0', x0, 50);
  star(g, x0 + 16, 76, 16, RED);
  g.fillStyle = PRINT; g.font = font(MONOB, 36); g.fillText('23,000+', x0 + 44, 89);
  g.font = font(MONOM, 26); g.fillStyle = GRAPH; g.fillText('AS OF 20 DEC 2026', x0, 126);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  t.userData.split = (sx - 8) / w;                  // the licence and stars block of the plate starts here (u)
  return t;
}
function glowTexture(round = false): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = round ? 256 : 64;
  const g = cv.getContext('2d')!;
  if (!round) g.scale(1, 0.25);
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,190,110,1)'); gr.addColorStop(0.18, 'rgba(255,150,70,0.55)'); gr.addColorStop(0.5, 'rgba(255,110,40,0.16)'); gr.addColorStop(1, 'rgba(255,100,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

export interface RigIn {
  t: number;
  pose: Pose;
  shake: [number, number];
  inkTex: THREE.Texture;
  L: number;
  kicks: { d: number; age: number; amp: number }[];
  jit: number;
  glow: number;
  hot: number;
  led: [number, number, number];
  lean: number; curl: number; sway: number;
  fly?: { tex: THREE.Texture; L: number; u: number; du: number; side: number };
  flood: { tint: [number, number, number]; k: number };
  /** the colour of the room's light for the beat: red for the problem tickets, green for the answer (0 at the loop seam) */
  amb: { hot: number; green: number };
  /** the rating plate's brightness: [left block (name), right block (licence and stars)]; dimmed outside the proof beat, the right block lights up as the rings close */
  plate: { l: number; r: number };
  loop: number;
  pulse: number;
}

export class Rig {
  scene = new THREE.Scene();
  cam: THREE.PerspectiveCamera;
  bg: FSPass;
  private paper: THREE.Mesh; private flyer: THREE.Mesh; private shadow: THREE.Mesh;
  private smear: THREE.Mesh; private smearMat: THREE.RawShaderMaterial; private smearScene = new THREE.Scene(); private smearRT: THREE.WebGLRenderTarget; private smearOn = false;
  private comp = new Compositor();
  private body: THREE.Mesh; private plate: THREE.Mesh; private lip: THREE.Mesh; private slit: THREE.Mesh; private glow: THREE.Mesh; private led: THREE.Mesh; private ledGlow: THREE.Mesh;
  private details: THREE.Mesh[] = [];
  private dust!: THREE.Points; private dustU!: Record<string, THREE.IUniform>;
  private pU: Record<string, THREE.IUniform>; private fU: Record<string, THREE.IUniform>; private sU: Record<string, THREE.IUniform>;
  private bodyMat: THREE.RawShaderMaterial; private lipMat: THREE.RawShaderMaterial; private plateMat: THREE.RawShaderMaterial;
  private tmp = new THREE.Vector3();

  constructor(paperTex: THREE.Texture) {
    this.cam = new THREE.PerspectiveCamera((2 * Math.atan(H / 2 / D0) * 180) / Math.PI, W / H, 200, 12000);
    const kick0 = () => Array.from({ length: 6 }, () => new THREE.Vector4(0, 9, 0, 0));
    const common = () => ({
      uWinH: { value: WIN_H }, uTime: { value: 0 }, uLean: { value: 0.8 }, uCurl: { value: 1 }, uSway: { value: 1 }, uJit: { value: 0 }, uW1: { value: 0.7 }, uW2: { value: 0.9 },
      uOrigin: { value: new THREE.Vector3(PAPER_CX, Y0, 0) }, uKick: { value: kick0() },
    });
    const lights = () => ({
      uCam: { value: new THREE.Vector3() }, uKeyDir: { value: KEY_DIR.clone() }, uKeyCol: { value: new THREE.Vector3(0.95, 0.86, 0.72) },
      uAmb: { value: new THREE.Vector3(0.20, 0.215, 0.24) }, uHeadCol: { value: new THREE.Vector3(1.0, 0.52, 0.22) },
      uHeadPos: { value: new THREE.Vector3(PAPER_CX, Y0 + 30, 40) }, uHeadI: { value: 0.5 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uTintK: { value: 0 },
    });
    this.pU = { ...common(), ...lights(), uInk: { value: paperTex }, uL: { value: 0 }, uTear: { value: 0 }, uHot: { value: 0 }, uPool: { value: new THREE.Vector3(PAPER_CX - 40, 300, 0) }, uPoolR: { value: 760 } };
    this.fU = { ...common(), ...lights(), uInk: { value: paperTex }, uL: { value: 0 }, uTear: { value: 1 }, uHot: { value: 0 }, uPool: { value: new THREE.Vector3(PAPER_CX - 40, 300, 0) }, uPoolR: { value: 760 } };
    this.sU = { ...common(), uLd: { value: new THREE.Vector3(0.30, -0.20, -1).normalize() }, uWallZ: { value: WALL_Z }, uL: { value: 0 }, uAlpha: { value: 0.62 } };
    const geo = new THREE.PlaneGeometry(PAPER_W, WIN_H, 48, 200);
    const mk = (frag: string, vert: string, u: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
      new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms: u, side: THREE.DoubleSide, ...extra });
    this.paper = new THREE.Mesh(geo, mk(PAPER_FRAG, PAPER_VERT, this.pU));
    this.flyer = new THREE.Mesh(geo, mk(PAPER_FRAG, PAPER_VERT, this.fU));
    this.shadow = new THREE.Mesh(geo, mk(SHADOW_FRAG, SHADOW_VERT, this.sU, { transparent: true, depthWrite: false, depthTest: true }));
    for (const m of [this.paper, this.flyer, this.shadow]) m.frustumCulled = false;
    this.paper.renderOrder = 2; this.flyer.renderOrder = 3; this.shadow.renderOrder = 1;
    // the torn-off ticket's motion blur: K stacked copies per sub-frame, summed (additive, premultiplied) into their own target and laid over the picture
    this.smearMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: PAPER_VERT, fragmentShader: SMEAR_FRAG, uniforms: { ...this.fU, uW: { value: 1 / SMEAR_K } }, side: THREE.DoubleSide,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.smear = new THREE.Mesh(geo, this.smearMat); this.smear.frustumCulled = false;
    this.smearScene.add(this.smear);
    this.smearRT = makeRT(W, H, { depthBuffer: false });
    // the printer
    const litU = (albedo: number[], rough: number, rim: number, tex: THREE.Texture | null = null) => ({
      ...lights(), uAlbedo: { value: new THREE.Vector3(...albedo) }, uRough: { value: rough }, uRimK: { value: rim }, uUseTex: { value: tex ? 1 : 0 }, uTex: { value: tex },
      uRimCol: { value: new THREE.Vector3(0.45, 0.62, 0.8) }, uRimDir: { value: new THREE.Vector3(0.7, 0.3, -0.65).normalize() },
      uBrightL: { value: 1 }, uBrightR: { value: 1 }, uSplit: { value: 0 },
    });
    this.bodyMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: LIT_VERT, fragmentShader: LIT_FRAG, uniforms: litU([0.016, 0.018, 0.022], 0.36, 0.20) });
    this.lipMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: LIT_VERT, fragmentShader: LIT_FRAG, uniforms: litU([0.030, 0.032, 0.037], 0.30, 0.25) });
    const badge = badgeTexture();
    this.plateMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: LIT_VERT, fragmentShader: LIT_FRAG, uniforms: litU([0.8, 0.78, 0.72], 0.55, 0.0, badge) });
    this.plateMat.uniforms.uSplit!.value = badge.userData.split;
    this.body = new THREE.Mesh(roundedBox(PRN_W, PRN_H, PRN_D, 46, 26), this.bodyMat);
    this.body.position.set(PAPER_CX, Y0 - PRN_H / 2, 0);
    // the feed bezel: a raised dark housing around the slot; the paper comes out of a slit in its top
    this.lip = new THREE.Mesh(roundedBox(PAPER_W + 150, 60, 170, 14, 12), this.lipMat);
    this.lip.position.set(PAPER_CX, Y0 + 4, 0);
    this.slit = new THREE.Mesh(new THREE.BoxGeometry(PAPER_W + 14, 3, 12), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    this.slit.position.set(PAPER_CX, Y0 + 34.5, 0);
    // small details on the printer's front below the rating plate: a seam and two buttons (they catch the key light a little and keep the face from looking like a flat slab)
    const seam = new THREE.Mesh(new THREE.BoxGeometry(PRN_W - 340, 3, 3), new THREE.MeshBasicMaterial({ color: 0x040506 }));
    seam.position.set(PAPER_CX, Y0 - 212, PRN_D / 2 + 1);
    const seamHi = new THREE.Mesh(new THREE.BoxGeometry(PRN_W - 340, 2, 2), new THREE.MeshBasicMaterial({ color: 0x1b2027 }));
    seamHi.position.set(PAPER_CX, Y0 - 215, PRN_D / 2 + 1);
    this.details = [seam, seamHi];
    for (const dx of [-210, -130, 210]) {
      const b = new THREE.Mesh(new THREE.CircleGeometry(15, 24), new THREE.MeshBasicMaterial({ color: 0x0d1013 }));
      b.position.set(PAPER_CX + dx, Y0 - 242, PRN_D / 2 + 1.5);
      const r = new THREE.Mesh(new THREE.RingGeometry(15, 18, 24), new THREE.MeshBasicMaterial({ color: 0x232a31 }));
      r.position.copy(b.position);
      this.details.push(b, r);
    }
    this.plate = new THREE.Mesh(new THREE.PlaneGeometry(700, 150), this.plateMat);
    this.plate.position.set(PAPER_CX, Y0 - 120, PRN_D / 2 + 1.5);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1000, 190), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0.6 }));
    this.glow.position.set(PAPER_CX, Y0 + 40, 34); this.glow.renderOrder = 4;
    this.led = new THREE.Mesh(new THREE.CircleGeometry(15, 24), new THREE.MeshBasicMaterial({ color: 0x1f8a6b }));
    this.led.position.set(PAPER_CX + 345, Y0 + 2, 88);
    this.ledGlow = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshBasicMaterial({ map: glowTexture(true), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, color: 0x1f8a6b }));
    this.ledGlow.position.set(PAPER_CX + 345, Y0 + 2, 90); this.ledGlow.renderOrder = 5;
    this.scene.add(this.shadow, this.paper, this.flyer, this.body, this.lip, this.slit, this.plate, this.glow, this.led, this.ledGlow, ...this.details);
    // motes of dust in the lamp's light behind the ticket (parallax with the camera: depth)
    {
      const pos = new Float32Array(DUST_N * 3), seed = new Float32Array(DUST_N * 4);
      for (let i = 0; i < DUST_N; i++) {
        pos.set([(hash12(i, 11.1) - 0.5) * 1500, -300 + hash12(i, 12.2) * 1300, -430 + hash12(i, 13.3) * 380], i * 3);
        seed.set([hash12(i, 14.4), 1 + Math.floor(hash12(i, 15.5) * 3), 2.4 + 4.2 * hash12(i, 16.6), 0.05 + 0.13 * hash12(i, 17.7)], i * 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
      this.dustU = { uTime: { value: 0 }, uLoop: { value: 30 } };
      this.dust = new THREE.Points(g, new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, uniforms: this.dustU,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true,
      }));
      this.dust.frustumCulled = false; this.dust.renderOrder = 0;
      this.scene.add(this.dust);
    }
    this.bg = new FSPass(BG_FRAG, {
      uTime: { value: 0 }, uRes: { value: [W, H] }, uHot: { value: 0 }, uGreen: { value: 0 }, uLoop: { value: 30 }, uHorizon: { value: 1330 }, uPrnTop: { value: SLOT_Y },
      uPulse: { value: 0 }, uGlow: { value: 0 }, uDrift: { value: [0, 0] }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uTintK: { value: 0 },
      uDiscA: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
      uDiscC: { value: DISCS.map((d) => new THREE.Vector3(...d.col)) },
    });
  }

  /** set the camera: the pose orbits the slot; the view offset puts the slot at (SCX, SLOT_Y) on screen whatever the pose */
  private setCamera(p: Pose, shake: [number, number]) {
    const S = this.tmp.set(PAPER_CX, Y0, 0);
    const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    this.cam.position.set(S.x + p.dolly * sy * cp, S.y + p.dolly * sp, p.dolly * cy * cp);
    this.cam.up.set(Math.sin(p.roll), Math.cos(p.roll), 0);
    this.cam.lookAt(S);
    const dx = SCX - W / 2 + shake[0], dy = SLOT_Y - H / 2 + shake[1];
    this.cam.setViewOffset(W, H, -dx, -dy, W, H);
    this.cam.updateMatrixWorld(true);
  }

  /** screen y (px) of a world point */
  screenOf(x: number, y: number, z: number): [number, number] {
    const v = new THREE.Vector3(x, y, z).project(this.cam);
    return [(v.x * 0.5 + 0.5) * W, (1 - (v.y * 0.5 + 0.5)) * H];
  }

  update(renderer: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget, s: RigIn) {
    this.setCamera(s.pose, s.shake);
    const cam = this.cam.position;
    const setL = (U: Record<string, THREE.IUniform>) => {
      if (U.uCam) (U.uCam.value as THREE.Vector3).copy(cam);
      U.uTime!.value = s.t; U.uLean!.value = s.lean; U.uCurl!.value = s.curl; U.uSway!.value = s.sway; U.uJit!.value = s.jit;
      // the paper's sway repeats exactly once per loop (3 and 4 whole periods), so the last frame meets the first
      U.uW1!.value = (Math.PI * 2 * 3) / s.loop; U.uW2!.value = (Math.PI * 2 * 4) / s.loop;
    };
    setL(this.pU); setL(this.fU); setL(this.sU);
    const kk = (U: Record<string, THREE.IUniform>, list: RigIn['kicks']) => {
      const a = U.uKick!.value as THREE.Vector4[];
      for (let i = 0; i < 6; i++) { const k = list[i]; if (k) a[i]!.set(k.d, k.age, k.amp, 0); else a[i]!.set(0, 9, 0, 0); }
    };
    kk(this.pU, s.kicks); kk(this.sU, s.kicks);
    this.pU.uInk!.value = s.inkTex; this.pU.uL!.value = s.L; this.pU.uHot!.value = s.hot;
    this.sU.uL!.value = s.L;
    (this.pU.uHeadI as THREE.IUniform).value = 0.35 + 1.1 * s.glow; (this.fU.uHeadI as THREE.IUniform).value = 0.35 + 1.1 * s.glow;
    this.paper.visible = true;
    this.smearOn = false;
    if (s.fly) {
      const f = s.fly;
      this.fU.uInk!.value = f.tex; this.fU.uL!.value = f.L; this.fU.uHot!.value = 0;
      this.smearOn = f.u >= U_SMEAR;
      this.flyer.visible = !this.smearOn;
      if (!this.smearOn) this.placeFly(this.flyer, f.u, f.side);
    } else this.flyer.visible = false;
    for (const U of [this.pU, this.fU]) { (U.uTint!.value as THREE.Vector3).set(...s.flood.tint); U.uTintK!.value = s.flood.k; }
    for (const m of [this.bodyMat, this.lipMat, this.plateMat]) { (m.uniforms.uTint!.value as THREE.Vector3).set(...s.flood.tint); m.uniforms.uTintK!.value = s.flood.k * 0.7; }
    this.plateMat.uniforms.uBrightL!.value = s.plate.l; this.plateMat.uniforms.uBrightR!.value = s.plate.r;
    this.shadow.visible = true; (this.sU.uAlpha as THREE.IUniform).value = 0.62;
    // the head's glow and the LED
    (this.glow.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.5 * s.glow;
    (this.led.material as THREE.MeshBasicMaterial).color.setRGB(...s.led);
    (this.ledGlow.material as THREE.MeshBasicMaterial).color.setRGB(...s.led);
    for (const m of [this.bodyMat, this.lipMat, this.plateMat]) {
      const u = m.uniforms;
      (u.uCam!.value as THREE.Vector3).copy(cam); (u.uHeadI as THREE.IUniform).value = 0.35 + 1.1 * s.glow;
    }
    // the background pass: it knows where the printer's front-bottom edge is, to put the counter under it
    const [, hy] = this.screenOf(PAPER_CX, Y0 - PRN_H, PRN_D / 2);
    const u = this.bg.u;
    u.uTime!.value = s.t; u.uHot!.value = Math.max(s.hot, s.amb.hot); u.uGreen!.value = s.amb.green; u.uLoop!.value = s.loop; u.uHorizon!.value = hy; u.uPulse!.value = s.pulse; u.uGlow!.value = s.glow;
    this.dustU.uTime!.value = s.t; this.dustU.uLoop!.value = s.loop;
    u.uDrift!.value = [-this.cam.position.x * 0.06 + 0, 0];
    {
      // the out-of-focus lights: drift against the paper with the camera and breathe once per loop
      const lp = (Math.PI * 2 * s.t) / s.loop, dx = -this.cam.position.x * 0.06, A = u.uDiscA!.value as THREE.Vector4[];
      DISCS.forEach((d, i) => A[i]!.set(d.cx + dx * d.kx + 14 * Math.sin(lp + i * 1.7), d.cy + 8 * Math.sin(2 * lp + i), d.r, d.w));
    }
    (u.uTint!.value as THREE.Vector3).set(...s.flood.tint); u.uTintK!.value = s.flood.k * 0.8;
    this.bg.render(renderer, out);
    renderer.setRenderTarget(out);
    renderer.clearDepth();
    renderer.render(this.scene, this.cam);
    if (this.smearOn && s.fly) {
      // the torn-off ticket, smeared over the time this sub-frame covers: K copies at evenly spread instants, each of weight 1/K
      const f = s.fly;
      clearRT(renderer, this.smearRT, [0, 0, 0], 0);
      for (let j = 0; j < SMEAR_K; j++) {
        this.placeFly(this.smear, Math.min(1, Math.max(0, f.u + f.du * ((j + 0.5) / SMEAR_K - 0.5))), f.side);
        renderer.render(this.smearScene, this.cam);
      }
      this.comp.draw(renderer, this.smearRT.texture, out, { mode: 'normal', premult: false });
    }
  }

  /** the pose of the torn-off ticket at flight progress u: a dip against the slot, then up and out, turning toward the camera; it leaves to the right or to the left by ticket parity (`side`) */
  private placeFly(m: THREE.Mesh, u: number, side: number) {
    const dip = u < 0.24 ? -46 * Math.sin((u / 0.24) * Math.PI) : 0;
    const a = Math.max(0, u - 0.2) / 0.8;
    m.position.set(side * 420 * a * a, dip + 4600 * Math.pow(a, 1.9), 700 * a * a);
    m.rotation.set(-0.6 * a * a, side * 0.25 * a, side * 0.7 * a * a);
  }

}
