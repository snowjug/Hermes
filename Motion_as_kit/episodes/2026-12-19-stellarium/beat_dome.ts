// beat_dome.ts: "It can fill a real planetarium dome, with fisheye or a spherical mirror."
//   The fisheye picture (the sky pass in fisheye projection) folds up into a dome: a polar mesh that morphs from the flat disc to a hemisphere, textured with
//   that picture and seen from below, then from the front with the near half cut away. A projector rig is drawn on top: first a fisheye lens in the middle,
//   then a projector aimed at a spherical mirror. The dome and the rigs are the channel's drawing (ILLUSTRATION); the wording is the project website's.
import * as THREE from 'three';
import { subscribe } from '@kit/_subscribe';
import { makeRT, W, H } from '@engine/gl';
import { skyFrame, type SkyState } from '@ep/sky';
import { ASH, BONE, GOLD, ICE, SERIFI, MONOB, clamp, ease, lerp, TAU, rgb, font, tagText, measure, sine } from '@ep/zlook';
import { SITES, type Plate } from '@ep/plate';

type C = CanvasRenderingContext2D;
const R = 540; // radius of the fisheye disc in the picture (px)
const D2R = Math.PI / 180;

interface Gear { rt: THREE.WebGLRenderTarget; scene: THREE.Scene; cam: THREE.PerspectiveCamera; dome: THREE.Mesh; floor: THREE.Mesh; domeMat: THREE.RawShaderMaterial }
let G: Gear | null = null;

const DOME_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 aTP;
uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
uniform float uK; uniform vec2 uDisc;
out vec2 vUv; out float vTh;
void main() {
  float th = aTP.x, ph = aTP.y;
  float rf = th / 1.5707963;
  float r = mix(rf, sin(th), uK);
  float y = uK * cos(th);
  vUv = vec2(0.5 + rf * cos(ph) * uDisc.x, 0.5 + rf * sin(ph) * uDisc.y);
  vTh = th;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(r * cos(ph), y, r * sin(ph), 1.0);
}`;
const DOME_FRAG = /* glsl */ `
precision highp float; precision highp int;
uniform sampler2D uSky; uniform float uK;
in vec2 vUv; in float vTh;
out vec4 fragColor;
void main() {
  vec3 c = texture(uSky, vUv).rgb;
  // the picture thins out a little toward the base of the dome, as projected light does
  c *= mix(0.5, 1.0, smoothstep(1.57, 1.42, vTh) * uK + (1.0 - uK));
  fragColor = vec4(c, 1.0);
}`;
const FLOOR_VERT = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
out vec2 vP;
void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLOOR_FRAG = /* glsl */ `
precision highp float; precision highp int;
in vec2 vP;
out vec4 fragColor;
void main() {
  float r = length(vP);
  float aa = fwidth(r) * 1.4;
  float rows = 0.0;
  for (int i = 0; i < 6; i++) { float rr = 0.42 + 0.085 * float(i); rows += 1.0 - smoothstep(0.0, aa * 1.6, abs(r - rr) - 0.008); }
  vec3 base = mix(vec3(0.012, 0.020, 0.050), vec3(0.004, 0.008, 0.022), r);
  vec3 col = base + vec3(1.0, 0.78, 0.42) * 0.07 * rows + vec3(0.35, 0.5, 0.9) * 0.05 * (1.0 - r);
  fragColor = vec4(col, 1.0);
}`;

function gear(): Gear {
  if (G) return G;
  const NT = 36, NP = 120;
  const tp = new Float32Array((NT + 1) * (NP + 1) * 2), idx: number[] = [];
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NP; j++) { const o = (i * (NP + 1) + j) * 2; tp[o] = (i / NT) * (Math.PI / 2); tp[o + 1] = (j / NP) * TAU; }
  for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) { const a = i * (NP + 1) + j, b = (i + 1) * (NP + 1) + j, c = (i + 1) * (NP + 1) + j + 1, d = i * (NP + 1) + j + 1; idx.push(a, b, c, a, c, d); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((tp.length / 2) * 3), 3));
  geo.setAttribute('aTP', new THREE.BufferAttribute(tp, 2));
  geo.setIndex(idx);
  const rt = makeRT(W, H);
  const domeMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: DOME_VERT, fragmentShader: DOME_FRAG,
    uniforms: { uSky: { value: rt.texture }, uK: { value: 0 }, uDisc: { value: new THREE.Vector2(R / W, R / H) } },
    side: THREE.FrontSide, depthTest: true, depthWrite: true,
  });
  const dome = new THREE.Mesh(geo, domeMat);
  dome.frustumCulled = false;
  const floorMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG, side: THREE.FrontSide, depthTest: true, depthWrite: true });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(floor, dome);
  const cam = new THREE.PerspectiveCamera(43.6, W / H, 0.1, 60);
  G = { rt, scene, cam, dome, floor, domeMat };
  return G;
}

interface Ks { t0: number; tFold: number; tDome: number; tPlan: number; tFish: number; tMirror: number; tEnd: number }
function ks(P: Plate): Ks {
  const t0 = P.L[7]!;
  return { t0, tFold: t0 + 0.25, tDome: t0 + 1.75, tPlan: P.s('planetariumD'), tFish: P.s('fisheye') - 0.05, tMirror: P.s('spherical') - 0.05, tEnd: P.s('andY') - 0.04 };
}
export const domeEnd = (P: Plate) => ks(P).tEnd;

/** the sky in fisheye projection, filling a disc of radius R: the picture the projector sends to the dome */
function fisheye(P: Plate, t: number): SkyState {
  const st = P.base(SITES.lapalma!, 2026, 12, 21, 1.5);
  st.time = t; st.sunAlt = -30; st.s = 0; st.fpx = R / (Math.PI / 2); st.pitch = 90; st.yaw = 180; st.maskR = R; st.cen = [0, 0];
  st.mwGain = 4.4; st.starGain = 1.12;
  return st;
}
/** camera and fold at time t */
function pose(P: Plate, t: number) {
  const k = ks(P);
  const fold = ease.inOutCubic(clamp((t - k.tFold) / 1.5));
  const el = lerp(-88, 16, ease.inOutCubic(clamp((t - (k.t0 + 0.1)) / 2.0)));
  const orbit = 22 * sine((t - (k.tDome + 0.2)) / 3.3);
  const dist = lerp(3.9, 3.35, ease.inOutCubic(clamp((t - k.t0) / 2.4)));
  return { fold, el, az: orbit, dist };
}
function aim(P: Plate, t: number) {
  const g = gear(), p = pose(P, t);
  const e = p.el * D2R, a = p.az * D2R;
  g.cam.position.set(p.dist * Math.cos(e) * Math.sin(a), p.dist * Math.sin(e) + 0.15, p.dist * Math.cos(e) * Math.cos(a));
  // the up vector turns with the elevation, in the camera's vertical plane: no flip when the camera passes under the floor
  g.cam.up.set(-Math.sin(e) * Math.sin(a), Math.cos(e), -Math.sin(e) * Math.cos(a));
  g.cam.lookAt(0, 0.15, 0);
  // the picture starts in the middle of the frame and slides right to make room for the words
  const shift = 300 * ease.inOutCubic(clamp((t - (ks(P).tPlan - 0.5)) / 0.9));
  g.cam.setViewOffset(W, H, -shift, 24, W, H);
  g.cam.updateMatrixWorld(true);
  return { g, p };
}

export function domeMid(P: Plate, t: number, out: THREE.WebGLRenderTarget) {
  const { g, p } = aim(P, t);
  const r = P.ctx.renderer;
  // 1 the fisheye picture
  const fr = skyFrame(fisheye(P, t));
  P.sky.render(r, g.rt, fr);
  // 2 the dome (the output already holds the background)
  g.domeMat.uniforms.uK!.value = p.fold;
  g.floor.visible = p.fold > 0.35 && p.el > 2;
  const prev = r.autoClear;
  r.autoClear = false;
  r.setRenderTarget(out);
  r.clearDepth();
  r.render(g.scene, g.cam);
  r.autoClear = prev;
}

const V = new THREE.Vector3();
function scr(x: number, y: number, z: number) {
  const g = gear();
  V.set(x, y, z).project(g.cam);
  return { x: (V.x * 0.5 + 0.5) * W, y: (0.5 - V.y * 0.5) * H, z: V.z };
}
function ring(c: C, rad: number, y: number, col: string, w: number, a: number) {
  c.strokeStyle = rgb(col, a); c.lineWidth = w; c.beginPath();
  for (let i = 0; i <= 120; i++) { const q = scr(rad * Math.cos((i / 120) * TAU), y, rad * Math.sin((i / 120) * TAU)); if (i === 0) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y); }
  c.stroke();
}
function ray(c: C, a: [number, number, number], b: [number, number, number], col: string, w: number, al: number) {
  const p = scr(...a), q = scr(...b);
  const g = c.createLinearGradient(p.x, p.y, q.x, q.y);
  g.addColorStop(0, rgb(col, al)); g.addColorStop(1, rgb(col, al * 0.25));
  c.strokeStyle = g; c.lineWidth = w; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
}
const onDome = (th: number, ph: number): [number, number, number] => [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];

function chip(c: C, s: string, x: number, y: number, u: number) {
  if (u <= 0) return;
  c.save(); c.globalAlpha = clamp(u * 1.5);
  c.font = font(MONOB, 26); c.letterSpacing = '4px';
  const w = measure(s, MONOB, 26, 4) + 44;
  c.translate(x + w / 2, y + 26); c.scale(0.9 + 0.1 * u, 0.9 + 0.1 * u); c.translate(-(x + w / 2), -(y + 26));
  c.fillStyle = rgb(GOLD, 0.12); c.strokeStyle = GOLD; c.lineWidth = 2.2;
  c.beginPath(); c.roundRect(x, y, w, 52, 26); c.fill(); c.stroke();
  c.fillStyle = GOLD; c.fillText(s, x + 22, y + 35);
  c.letterSpacing = '0px'; c.restore();
}

export function drawDome(P: Plate, c: C, t: number) {
  const k = ks(P), { p } = aim(P, t);
  const dome = clamp((t - k.tDome) / 0.5);
  // the base ring and the seats once the dome stands
  if (p.fold > 0.5) {
    const a = clamp((p.fold - 0.5) / 0.5);
    ring(c, 1.0, 0.0, GOLD, 2.6, 0.95 * a);
    ring(c, 1.05, 0.0, ASH, 1.4, 0.7 * a);
    for (let i = 0; i < 48; i++) { const an = (i / 48) * TAU; const q = scr(1.05 * Math.cos(an), 0, 1.05 * Math.sin(an)); const q2 = scr(1.11 * Math.cos(an), 0, 1.11 * Math.sin(an)); c.strokeStyle = rgb(i % 4 === 0 ? GOLD : ASH, 0.7 * a); c.lineWidth = i % 4 === 0 ? 2 : 1.2; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q2.x, q2.y); c.stroke(); }
    if (p.el > 6) for (const [rr, n] of [[0.5, 26], [0.6, 32], [0.7, 38], [0.8, 44]] as const) for (let i = 0; i < n; i++) { const an = (i / n) * TAU + rr; const q = scr(rr * Math.cos(an), 0.012, rr * Math.sin(an)); c.fillStyle = rgb(ICE, 0.32 * a * clamp((p.el - 6) / 10)); c.beginPath(); c.ellipse(q.x, q.y, 3.4, 2.0, 0, 0, TAU); c.fill(); }
  }
  // the fisheye lens in the middle (59.2 -> 60.25)
  const fish = clamp((t - k.tFish) / 0.3) * (1 - clamp((t - (k.tMirror - 0.02)) / 0.25));
  if (fish > 0.01 && dome > 0.5) {
    c.save(); c.globalAlpha = fish; c.lineCap = 'round';
    const top: [number, number, number] = [0, 0.17, 0];
    for (let i = 0; i < 16; i++) ray(c, top, onDome(lerp(0.35, 1.5, (i % 4) / 3), (i / 16) * TAU + 0.2), GOLD, 1.5, 0.5);
    for (let i = 0; i < 24; i++) ray(c, top, [Math.cos((i / 24) * TAU), 0.02, Math.sin((i / 24) * TAU)], GOLD, 1.1, 0.22);
    const a0 = scr(0, 0.02, 0), a1 = scr(0, 0.17, 0);
    c.strokeStyle = rgb(BONE, 0.95); c.lineWidth = 16; c.beginPath(); c.moveTo(a0.x, a0.y); c.lineTo(a1.x, a1.y); c.stroke();
    c.fillStyle = rgb(ICE, 0.95); c.beginPath(); c.arc(a1.x, a1.y, 9, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(a1.x - 2, a1.y - 3, 3.5, 0, TAU); c.fill();
    const lab = scr(0.14, 0.1, 0.05);
    c.strokeStyle = rgb(ASH, 0.9); c.lineWidth = 1.6; c.beginPath(); c.moveTo(a1.x + 12, a1.y + 4); c.lineTo(lab.x + 60, lab.y + 40); c.stroke();
    tagText(c, 'FISHEYE LENS', lab.x + 66, lab.y + 46, { size: 17, col: BONE, a: 0.95, sp: 3 });
    c.restore();
  }
  // the spherical mirror (60.25 ->)
  const mir = clamp((t - k.tMirror) / 0.3);
  if (mir > 0.01) {
    c.save(); c.globalAlpha = mir; c.lineCap = 'round';
    const mp: [number, number, number] = [-0.28, 0.26, 0.9], pj: [number, number, number] = [-0.62, 0.08, 1.3];
    // the beam to the mirror, and the mirror's reflection over the dome
    ray(c, [pj[0] - 0.05, pj[1] + 0.02, pj[2]], [mp[0] - 0.05, mp[1], mp[2]], ICE, 2, 0.85);
    ray(c, [pj[0] + 0.05, pj[1] + 0.02, pj[2]], [mp[0] + 0.05, mp[1], mp[2]], ICE, 2, 0.85);
    for (let i = 0; i < 18; i++) ray(c, mp, onDome(lerp(0.5, 1.45, (i % 3) / 2), Math.PI * 1.0 + ((i / 17) - 0.5) * 2.6), GOLD, 1.5, 0.5);
    const pp = scr(...pj), pm = scr(...mp), pf = scr(0, 0, mp[2]);
    // the stand and the projector
    c.strokeStyle = rgb(ASH, 0.95); c.lineWidth = 3; c.beginPath(); c.moveTo(pm.x, pm.y); c.lineTo(pf.x, pf.y); c.stroke();
    c.fillStyle = rgb(BONE, 0.95); c.beginPath(); c.roundRect(pp.x - 36, pp.y - 16, 72, 32, 7); c.fill();
    c.fillStyle = rgb(ICE, 0.95); c.beginPath(); c.arc(pp.x, pp.y - 16, 7, 0, TAU); c.fill();
    const rad = Math.abs(scr(0, mp[1] + 0.085, mp[2]).y - pm.y);
    const g = c.createRadialGradient(pm.x - rad * 0.3, pm.y - rad * 0.3, 1, pm.x, pm.y, rad);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.45, '#A9C3E8'); g.addColorStop(1, '#22304F');
    c.fillStyle = g; c.beginPath(); c.arc(pm.x, pm.y, rad, 0, TAU); c.fill();
    c.strokeStyle = rgb(BONE, 0.9); c.lineWidth = 1.6; c.stroke();
    c.strokeStyle = rgb(ASH, 0.9); c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(pm.x + rad + 4, pm.y - rad * 0.4); c.lineTo(pm.x + rad + 70, pm.y - rad * 0.4 - 30); c.stroke();
    tagText(c, 'MIRROR', pm.x + rad + 76, pm.y - rad * 0.4 - 24, { size: 17, col: BONE, a: 0.95, sp: 3 });
    c.beginPath(); c.moveTo(pp.x + 40, pp.y); c.lineTo(pp.x + 100, pp.y + 24); c.stroke();
    tagText(c, 'PROJECTOR', pp.x + 106, pp.y + 30, { size: 17, col: BONE, a: 0.95, sp: 3 });
    c.restore();
  }
  // ---------------------------------------------------------------- the left column
  const a0 = clamp((t - (k.tPlan - 0.6)) / 0.5);
  tagText(c, 'THE PROJECT WEBSITE', 96, 196, { size: 19, col: ASH, a: a0 });
  const ti = ease.outCubic(clamp((t - (k.tPlan - 0.05)) / 0.5));
  if (ti > 0) {
    c.save(); c.globalAlpha = ti; c.translate(0, (1 - ti) * 20);
    c.font = font(SERIFI, 84); c.fillStyle = BONE; c.shadowColor = rgb(GOLD, 0.4); c.shadowBlur = 24;
    c.fillText('A planetarium', 96, 296); c.fillText('dome', 96, 384); c.shadowBlur = 0;
    c.restore();
  }
  const cu = ease.outBack(clamp((t - k.tFish) / 0.35)), cm = ease.outBack(clamp((t - k.tMirror) / 0.35));
  chip(c, 'FISHEYE', 96, 470, cu);
  tagText(c, '\u201CFISHEYE PROJECTION FOR PLANETARIUM DOMES\u201D', 100, 548, { size: 15, col: ASH, a: clamp(cu), sp: 1.8 });
  chip(c, 'SPHERICAL MIRROR', 96, 590, cm);
  tagText(c, '\u201CSPHERIC MIRROR PROJECTION FOR YOUR OWN LOW-COST DOME\u201D', 100, 668, { size: 15, col: ASH, a: clamp(cm), sp: 1.8 });
  tagText(c, 'THE DOME AND THE PROJECTORS ARE THE CHANNEL\u2019S DRAWING', 100, 780, { size: 15, col: ASH, a: 0.9 * a0, sp: 1.8 });
  // the small mid-video reminder, in the quiet corner under the dome (at 63 % of the runtime)
  subscribe(c, t, k.tDome + 0.1, k.tDome + 2.7, { x: 1500, y: 830, s: 0.62, dark: true });
}
