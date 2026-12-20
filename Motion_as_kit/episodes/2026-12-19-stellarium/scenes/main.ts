// The Stellarium video (theme zenith). One continuous plate; every beat is keyed to the spoken lines (this.L = line starts).
//   0  hook        the sky above Atacama, the date rolls back ("the night you were born"), three observatory sites ("from anywhere on Earth")
//   1  the dome    the sky folds into a dome-master disc, STELLARIUM, then a zoom ride: eyes -> binoculars -> telescope
// Everything is a pure function of time. The stars are ESA Hipparcos (sky.ts); the figures are drawn by the channel (tagged ILLUSTRATION).
import type * as THREE from 'three';
import { Vector2, Vector3, Vector4 } from 'three';
import { clearRT, makeRT, FSPass, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { Stage } from '@kit/_stage';
import {
  loadSky, SkyRenderer, skyFrame, defaultState, julianDay, gmstDeg, eqVec, type SkyData, type SkyState, type SkyFrame, type V3,
} from '@ep/sky';
import {
  ASH, BONE, GOLD, ICE, SERIF, SERIFI, MONOB, clamp, ease, lerp, TAU, rgb, txt, font, measure, sine,
  corners, tagText, illus, glint, glow, softGlow, drawLine, makeCaps, capShade, drawCaptions, type CapChunk,
} from '@ep/zlook';
import { SITES, type Site, fmtLat, fmtLon, MON, pad2, hash, lookAt, type Plate } from '@ep/plate';
import { timeState, drawTime, trailsTime } from '@ep/beat_time';
import { dipperState, drawDipper, linesDipper } from '@ep/beat_dipper';
import { sightsState, drawSights, linesSights, linesMeteor, meteorHead, irisT0, type Meteor } from '@ep/beat_sights';
import { catalogState, drawCatalog } from '@ep/beat_catalog';
import { culturesState, drawCultures, linesCultures } from '@ep/beat_cultures';
import { domeMid, drawDome, domeEnd } from '@ep/beat_dome';
import { scriptState, drawScript } from '@ep/beat_script';
import { catchState, drawCatch, redWash } from '@ep/beat_catch';
import { outroState, drawOutro } from '@ep/beat_outro';

type C = CanvasRenderingContext2D;

/**
 * Camera motion blur for the sky pass. The engine averages a few sharp sub-frames, so a whip or a fast zoom of 60+ px per frame prints stepped copies of every
 * star (rows of dots). Each sub-frame's sky is therefore smeared along the camera's own path over its slice of the shutter: the average of the slices is a
 * continuous streak. Every pixel of the output is followed back through the camera model (the same pinhole / stereographic / fisheye maths as sky.ts) to
 * where that piece of sky stood in the picture rendered for this sub-frame, at taps spread over the slice. SAMPLE_MAP mirrors the rq --samples-map of
 * the render (parts are 5 s long and take the largest entry that touches them, 3 elsewhere): the slice is 1/N of the shutter.
 */
const SAMPLE_MAP: [number, number, number][] = [[0, 25, 4], [29.5, 31, 4], [44, 45, 4], [55, 60, 4], [80, 85, 4]];
const samplesAt = (t: number) => { const a = Math.floor(t / 5) * 5, b = a + 5; let n = 3; for (const [x0, x1, s] of SAMPLE_MAP) if (x0 < b && x1 > a) n = Math.max(n, s); return n; };
const SMEAR_FRAG = /* glsl */ `
uniform sampler2D src;
uniform vec3 uSR; uniform vec3 uSU; uniform vec3 uSF; uniform vec4 uSP;   // the picture's camera: right, up, forward (J2000) and fpx, s, centre (px, y up)
uniform vec3 uR0; uniform vec3 uU0; uniform vec3 uF0; uniform vec4 uP0;   // the camera at the start of the slice
uniform vec3 uR1; uniform vec3 uU1; uniform vec3 uF1; uniform vec4 uP1;   // ... and at its end
uniform vec2 uMR;   // radius of the circular mask (px) at the start and the end of the slice (0, 0: no mask; the sky was drawn without it)
uniform vec2 uRes;
uniform int uTaps;
vec3 rayOf(vec2 pp, vec3 R, vec3 U, vec3 F, vec4 P) {
  vec2 d0 = pp - P.zw;
  float rho = length(d0);
  float th = P.y < 0.001 ? rho / P.x : atan(P.y * rho / P.x) / P.y;
  vec2 d = rho > 1e-6 ? d0 / rho : vec2(0.0);
  return d.x * sin(th) * R + d.y * sin(th) * U + cos(th) * F;
}
bool pixOf(vec3 v, vec3 R, vec3 U, vec3 F, vec4 P, out vec2 q) {
  float t = acos(clamp(dot(v, F), -1.0, 1.0));
  if (P.y > 0.001 && P.y * t > 1.5558) return false;
  float rr = P.y < 0.001 ? P.x * t : P.x * tan(P.y * t) / P.y;
  vec2 c = vec2(dot(v, R), dot(v, U));
  float dl = length(c);
  q = (dl > 1e-9 ? c / dl : vec2(0.0)) * rr + P.zw;
  return true;
}
void main() {
  vec2 pp = (vUv - 0.5) * uRes;
  vec4 acc = vec4(0.0);
  for (int j = 0; j < 24; j++) {
    if (j >= uTaps) break;
    float u = (float(j) + 0.5) / float(uTaps);
    vec4 P = mix(uP0, uP1, u);
    float Rm = mix(uMR.x, uMR.y, u);
    if (Rm > 0.0 && length(pp - P.zw) > Rm) continue;
    vec3 R = normalize(mix(uR0, uR1, u)), U = normalize(mix(uU0, uU1, u)), F = normalize(mix(uF0, uF1, u));
    vec2 q;
    if (!pixOf(rayOf(pp, R, U, F, P), uSR, uSU, uSF, uSP, q)) continue;
    acc += texture(src, 0.5 + q / uRes);
  }
  fragColor = acc / float(uTaps);
}`;
interface SmearCam { R: V3; U: V3; F: V3; P: number[] }
/** an ENU vector of a sky frame as a J2000 vector */
function enuToJ2000(fr: SkyFrame, e: V3): V3 {
  return [e[0] * fr.E2[0] + e[1] * fr.N2[0] + e[2] * fr.U2[0], e[0] * fr.E2[1] + e[1] * fr.N2[1] + e[2] * fr.U2[1], e[0] * fr.E2[2] + e[1] * fr.N2[2] + e[2] * fr.U2[2]];
}
/** a sky frame's camera for the smear pass: its right / up / forward axes as J2000 vectors, then fpx, s and the projection's centre (px, y up) */
const smearCam = (fr: SkyFrame): SmearCam => ({ R: enuToJ2000(fr, fr.R), U: enuToJ2000(fr, fr.Uc), F: enuToJ2000(fr, fr.F), P: [fr.st.fpx, fr.st.s, fr.st.cen[0], fr.st.cen[1]] });

/** one meteor across the opening sky, before the date starts to roll back (below the date readout) */
const HOOK_METEOR: Meteor = { t0: 0.5, x0: 1500, y0: 270, x1: 700, y1: 640, trail: 720, w: 5, dur: 0.55 };

interface Wisp { pts: [number, number][]; r: number; col: string; al: number; dark: boolean }
let WISPS: Wisp[] | null = null;
/** the nebula's filaments: a fixed set of curved chains of soft blobs around M42 (offsets in degrees from the core), drawn by the channel */
function nebulaWisps(): Wisp[] {
  if (WISPS) return WISPS;
  const out: Wisp[] = [];
  const flow = (x: number, y: number) => TAU * (0.5 + 0.5 * Math.sin(x * 2.6 + 1.3 * Math.cos(y * 3.1)) * Math.cos(y * 2.2 - x * 1.4));
  for (let i = 0; i < 170; i++) {
    const h1 = hash(i * 1.37), h2 = hash(i * 2.11 + 5), h3 = hash(i * 3.73 + 9), h4 = hash(i * 5.19 + 2);
    const a0 = h1 * TAU, rad = 0.04 + 0.5 * h2 * h2;
    let x = Math.cos(a0) * rad * 0.9, y = Math.sin(a0) * rad * 0.7 + 0.05;
    const pts: [number, number][] = [];
    const n = 7 + Math.floor(h3 * 5), step = 0.028 + 0.04 * h4;
    for (let j = 0; j < n; j++) { pts.push([x, y]); const th = flow(x, y) + h3 * 2; x += Math.cos(th) * step; y += Math.sin(th) * step; }
    const rr = Math.hypot(pts[0]![0], pts[0]![1]);
    const col = rr < 0.14 ? '#FFB4D4' : rr < 0.32 ? '#E0589E' : rr < 0.5 ? '#9A62D4' : '#4D7CD8';
    out.push({ pts, r: 0.035 + 0.07 * h4, col, al: 0.07 * (1 - rr / 0.9) + 0.02, dark: false });
  }
  for (let i = 0; i < 7; i++) {
    const h1 = hash(i * 7.7 + 40), h2 = hash(i * 4.4 + 41), h3 = hash(i * 9.1 + 42);
    let x = (h1 - 0.5) * 0.3, y = (h2 - 0.5) * 0.3 - 0.08;
    const pts: [number, number][] = [];
    for (let j = 0; j < 9; j++) { pts.push([x, y]); const th = flow(x, y) + h3 * 3; x += Math.cos(th) * 0.045; y += Math.sin(th) * 0.045; }
    out.push({ pts, r: 0.05 + 0.04 * h3, col: '#0A0418', al: 0.3, dark: true });
  }
  WISPS = out;
  return out;
}

export default class StellariumVideo extends Stage {
  data!: SkyData;
  sky!: SkyRenderer;
  fr!: SkyFrame;
  /** the sky pass lands here first when the camera moves fast, then it is smeared into the layer */
  skyRT = makeRT(W, H);
  smear = new FSPass(SMEAR_FRAG, {
    src: { value: null }, uRes: { value: new Vector2(W, H) }, uTaps: { value: 4 }, uMR: { value: new Vector2() },
    uSR: { value: new Vector3() }, uSU: { value: new Vector3() }, uSF: { value: new Vector3() }, uSP: { value: new Vector4() },
    uR0: { value: new Vector3() }, uU0: { value: new Vector3() }, uF0: { value: new Vector3() }, uP0: { value: new Vector4() },
    uR1: { value: new Vector3() }, uU1: { value: new Vector3() }, uF1: { value: new Vector3() }, uP1: { value: new Vector4() },
  });
  L: number[] = [];
  Le: number[] = [];
  chunks: CapChunk[] = [];
  /** the date the hook lands on: "the night you were born" (local time at Atacama) */
  born = { y: 1998, m: 7, d: 14, h: 23 };

  override async init() {
    this.data = await loadSky();
    this.sky = new SkyRenderer(this.data);
    this.build();
  }

  build() {
    this.take('Rewind the clock', [['nightB', 'night'], 'born', 'free', 'app', 'draw', 'from', 'anywhere', 'earth']);
    this.take("It's called", ['called', 'stellarium', 'free', ['open', 'open-source'], 'planetarium', 'eyes', 'binoculars', 'telescope']);
    this.take('Now drag the clock', ['drag', 'clock', 'day', 'night', 'stars', 'wheel', 'overhead', 'jump', ['n200', '200,000'], 'years', 'either', 'way']);
    this.take('Run it far enough', ['far', 'dipper', 'bends', 'shape']);
    this.take('Its default catalogue', ['default', 'catalogue', 'holds', 'about', ['n600', '600,000'], 'optional', 'downloads', ['the2', 'the'], 'biggest', ['n18', '1.8'], 'gigabytes', ['n200c', '200'], 'million']);
    this.take('It simulates', ['simulates', 'shooting', ['starsS', 'stars'], 'comet', 'tails', 'eclipses', 'too']);
    this.take("The sky isn't only Greek", ['greek', 'offers', ['forty', 'forty-plus'], ['heres', 'Orion'], ['orionW', 'Orion'], 'ways', ['v263', '26.3'], 'potawatomi']);
    this.take('It can fill a real', [['planetariumD', 'planetarium'], 'dome', 'fisheye', 'spherical', 'mirror', ['andY', 'And'], 'script', 'javascript', ['driveW', 'drive'], 'web', 'api']);
    this.take('The catch', ['catch', 'windows', 'installer', ['n490', '490'], 'megabytes', ['guideA', 'guide', 0], 'warns', ['notW', 'not'], 'missions', 'dates', 'only', 'drifting', ['earthW', "Earth's"], 'ask', 'moon', ['farM', 'far', 1], 'calls', 'nonsense']);
    this.take('Stellarium: free', [['stellariumO', 'Stellarium'], ['freeO', 'free'], ['openO', 'open'], ['sourceO', 'source'], ['supportedO', 'supported'], 'donations', 'subscribe']);
    this.L = this.ctx.lyrics.lines.map((l) => l.start);
    this.Le = this.ctx.lyrics.lines.map((l) => l.end);
    this.chunks = makeCaps(this.ctx.lyrics.lines, this.ctx.end, { size: 60, maxW: 1560, maxWords: 4 });
  }

  // ------------------------------------------------------------------ sky states
  base(site: Site, y: number, m: number, d: number, hLocal: number): SkyState {
    const st = defaultState();
    st.lat = site.lat; st.lon = site.lon;
    st.jd = julianDay(y, m, d, hLocal - site.utc, 0);
    st.mwGain = 4.6; st.starGain = 1.12; st.groundAmt = 1;
    return st;
  }
  /** which part of the video */
  beat(t: number) { let k = 0; for (let i = 0; i < this.L.length; i++) if (t >= this.L[i]! - 1e-6) k = i; return k; }

  /** days to add to the birth night so the stars stand as they do tonight (20 Dec 2026, 23:00 at Atacama), plus one full turn for the whirl */
  rewindDays() {
    const b = this.born, site = SITES.atacama!;
    // tonight is 23:00 local time at Atacama in Chilean summer time (UTC-3); the birth night is 14 July: winter time (UTC-4)
    const jdBorn = julianDay(b.y, b.m, b.d, b.h - site.utc, 0), jdNow = julianDay(2026, 12, 20, 23 + 3, 0);
    const d = (((gmstDeg(jdNow) - gmstDeg(jdBorn)) % 360) + 360) % 360;
    return d / 360.98564736629 + 0.9972695663;
  }
  /** the rewind starts here: until then tonight's sky creeps forward at about 1000x real time and the minutes tick */
  rewindT0() { return 1.0; }
  hookState(t: number): { st: SkyState; site: Site } {
    const b = this.born;
    const tAny = this.s('anywhere'), tEarth = this.s('earth');
    let site = SITES.atacama!;
    if (t >= tEarth - 0.04) site = SITES.lapalma!; else if (t >= tAny - 0.04) site = SITES.maunakea!;
    const st = this.base(site, b.y, b.m, b.d, b.h);
    st.time = t;
    st.sunAlt = -30;
    st.mwGain = 5.6; st.starGain = 1.25;
    const t0 = this.rewindT0(), t1 = this.e('born') - 0.05;
    const k = 1 - ease.inOutCubic(clamp((t - t0) / (t1 - t0)));
    // the rewind: tonight's sky (the same stars at tonight's sidereal time) whirls back to the night of the birth while the date digits spin
    st.jd += (this.rewindDays() + 0.012 * Math.min(t, t0)) * k;
    if (site === SITES.atacama) {
      st.yaw = 172 + 5 * sine(t / 6); st.pitch = 30 + 12 * sine(clamp(t / 4.6)); st.fpx = lerp(690, 800, ease.outCubic(clamp(t / 4.5)));
    } else if (site === SITES.maunakea) {
      st.yaw = 205; st.pitch = 30; st.fpx = 720;
    } else {
      st.yaw = 0; st.pitch = 38; st.fpx = 700;
    }
    // a whip-pan into each new place (a fast yaw swing that settles) instead of a plain cut
    if (site !== SITES.atacama) {
      const w = 1 - ease.outCubic(clamp((t - (site === SITES.maunakea ? tAny : tEarth) + 0.04) / 0.4));
      st.yaw += 70 * w; st.fpx *= 1 + 0.12 * w;
    }
    return { st, site };
  }

  /** the dome and the zoom ride (6.9 .. 17.1) */
  domeState(t: number): { st: SkyState; disc: number; ride: number } {
    const t0 = this.L[1]!;
    const st = this.base(SITES.lapalma!, 2026, 12, 20, 0.5);
    st.time = t; st.sunAlt = -30;
    const fold = ease.inOutCubic(clamp((t - (t0 - 0.2)) / 2.0));
    const hold = clamp((t - 8.9) / 4.3);
    const R = 400;
    // the ride is keyed to the spoken words: "eyes" (wide), "binoculars" (7 degrees), "telescope" (under one degree)
    const tEyes = this.s('eyes'), tBin = this.s('binoculars'), tTel = this.s('telescope');
    const m42 = eqVec(83.82, -5.39);
    let ride = 0;
    if (t > tEyes - 0.3) ride = clamp((t - (tEyes - 0.3)) / (tBin - (tEyes - 0.3)), 0, 1) * 0.5 + clamp((t - tBin) / (tTel + 0.6 - tBin), 0, 1) * 0.5;
    const rz = ease.inOutCubic(ride);
    const fDome = R / (Math.PI / 2);
    const pose = { ...st };
    pose.s = 0; pose.fpx = fDome; pose.pitch = 90; pose.yaw = 180;
    const domeYaw = 180 + 20 * sine(hold);
    lookAt(pose, m42);
    const k1 = ease.inOutCubic(clamp(ride * 1.6));
    st.fpx = Math.exp(lerp(Math.log(fDome), Math.log(14000), rz));
    // after the telescope lands the eyepiece keeps creeping in, so nothing holds still until the drop
    st.fpx *= 1 + 0.45 * sine((t - (tTel + 0.6)) / (this.L[2]! - 0.15 - (tTel + 0.6)));
    st.s = ease.inOutCubic(clamp(ride * 2.2));
    st.yaw = lerp(domeYaw, pose.yaw, k1);
    st.pitch = lerp(90, pose.pitch, k1);
    st.groundAmt = 1 - clamp(ride * 3);
    st.mwGain = 4.8 * (1 - 0.92 * clamp(ride * 1.6));
    st.deep = clamp((ride - 0.4) / 0.3);
    const eye = ride > 0.5 ? lerp(1, 0.86, clamp((ride - 0.5) / 0.5)) : 1;
    st.maskR = lerp(0, R, ease.outCubic(clamp((t - (t0 - 0.2)) / 1.1))) * eye;
    const centerX = lerp(390, 0, ease.inOutCubic(clamp((t - (tEyes - 0.6)) / 1.4)));
    st.cen = [centerX * fold, 44 * (1 - clamp(ride * 1.4))];
    return { st, disc: fold, ride: rz };
  }

  // ------------------------------------------------------------------ the 3D / sky layer
  override bg(_f: Frame, out: THREE.WebGLRenderTarget) { clearRT(this.ctx.renderer, out, LIN.ink); }
  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, k = this.beat(t), P = this as unknown as Plate;
    if (k === 7 && t < domeEnd(P)) { domeMid(P, t, out); return; }
    this.fr = skyFrame(this.skyStateFor(k, t));
    const sm = this.smearFor(k, t);
    if (sm) {
      // the iris (a circular mask that opens fast) is smeared too: the sky is drawn without its mask and the pass applies the mask at each tap's radius;
      // when the stars turn over a ground that stays put (the hook's date whirl) the sky is smeared alone and the ground is drawn over it afterwards
      this.sky.render(this.ctx.renderer, this.skyRT, sm.mask ? skyFrame({ ...this.fr.st, maskR: 0 }) : this.fr, { ground: !sm.groundSep });
      const u = this.smear.u;
      u.src!.value = this.skyRT.texture;
      const put = (r: string, up: string, f: string, p: string, c: SmearCam) => {
        (u[r]!.value as Vector3).set(c.R[0], c.R[1], c.R[2]); (u[up]!.value as Vector3).set(c.U[0], c.U[1], c.U[2]); (u[f]!.value as Vector3).set(c.F[0], c.F[1], c.F[2]);
        (u[p]!.value as Vector4).set(c.P[0]!, c.P[1]!, c.P[2]!, c.P[3]!);
      };
      put('uSR', 'uSU', 'uSF', 'uSP', sm.src); put('uR0', 'uU0', 'uF0', 'uP0', sm.c0); put('uR1', 'uU1', 'uF1', 'uP1', sm.c1);
      (u.uMR!.value as Vector2).set(sm.mask ? sm.mask[0]! : 0, sm.mask ? sm.mask[1]! : 0);
      u.uTaps!.value = sm.taps;
      this.smear.render(this.ctx.renderer, out);
      if (sm.groundSep) this.sky.renderGround(this.ctx.renderer, out, this.fr);
    } else this.sky.render(this.ctx.renderer, out, this.fr);
    if (k === 8) redWash(this.ctx.renderer, this.ctx.comp, out);
  }

  /** the sky state of beat k at time t (the dome's first part draws its own 3D scene and has none) */
  skyStateFor(k: number, t: number): SkyState {
    const P = this as unknown as Plate;
    if (k === 0) return this.hookState(t).st;
    if (k === 1) return this.domeState(t).st;
    if (k === 2) return timeState(P, t).st;
    if (k === 3) return dipperState(P, t).st;
    if (k === 4) return t >= irisT0(P) ? catalogState(P, t) : sightsState(P, t);
    if (k === 5) return catalogState(P, t);
    if (k === 6) return culturesState(P, t);
    if (k === 7) return scriptState(P, t);
    if (k === 8) return catchState(P, t);
    return outroState(P, t);
  }

  /** this sub-frame's slice of the shutter as the camera at its start and its end (the picture itself is the camera at t), or null while the camera is nearly still or the slice crosses a cut */
  smearFor(k: number, t: number): { src: SmearCam; c0: SmearCam; c1: SmearCam; taps: number; mask: number[] | null; groundSep: boolean } | null {
    if (k !== 0 && k !== 1 && k !== 2 && k !== 4 && k !== 6) return null;
    const h = 0.5 / (30 * samplesAt(t)) / 2;
    // the slice stays inside one beat and on one side of the sky's own jumps (the hook's change of place, the iris' hand-over, the Potawatomi sky)
    const cuts = k === 0 ? [this.s('anywhere') - 0.04, this.s('earth') - 0.04] : k === 4 ? [irisT0(this as unknown as Plate)] : k === 6 ? [this.s('v263', -0.12)] : [];
    let lo = Math.max(t - h, this.L[k]!), hi = Math.min(t + h, (this.L[k + 1] ?? this.ctx.end) - 1e-4);
    for (const c of cuts) { if (c > t) hi = Math.min(hi, c - 1e-4); else lo = Math.max(lo, c); }
    if (hi - lo < 1e-5) return null;
    const src = smearCam(this.fr), s0 = this.skyStateFor(k, lo), s1 = this.skyStateFor(k, hi), f0 = skyFrame(s0), f1 = skyFrame(s1);
    // the stars turning over a ground that stays put (the hook's date whirl): the sky is smeared alone, the ground is drawn over it
    const groundSep = Math.abs(s1.jd - s0.jd) * 360.9856 > 0.15 && (s0.groundAmt > 0.01 || s1.groundAmt > 0.01);
    // how far the picture's sky moves over the slice: followed at the centre and four points around it
    let reach = 0;
    for (const [x, y] of [[960, 540], [160, 90], [1760, 90], [160, 990], [1760, 990]] as const) {
      const e0 = f0.unproj(x, y), e1 = f1.unproj(x, y);
      if (!e0 || !e1) return null;
      const a = this.fr.proj(enuToJ2000(f0, e0)), b = this.fr.proj(enuToJ2000(f1, e1));
      if (!a || !b) continue;
      reach = Math.max(reach, Math.hypot(b.x - a.x, b.y - a.y));
    }
    // the telescope's iris (beat 2) is a circular mask that opens fast: its edge needs the same smear
    const mr0 = s0.maskR > 0 ? s0.maskR : 1e5, mr1 = s1.maskR > 0 ? s1.maskR : 1e5;
    const mask = k === 2 && (s0.maskR > 0 || s1.maskR > 0) && Math.min(mr0, mr1) < 1300 ? [mr0, mr1] : null;
    const edge = mask ? Math.abs(Math.min(mr1, 1300) - Math.min(mr0, 1300)) : 0;
    if (Math.max(reach, edge) < 2 || reach > 900) return null;
    return { src, c0: smearCam(f0), c1: smearCam(f1), taps: Math.min(24, Math.max(4, Math.ceil(Math.max(reach, edge) / 1.5))), mask, groundSep };
  }

  // ------------------------------------------------------------------ the 2D layer
  override draw(c: C, f: Frame) {
    const t = f.t, k = this.beat(t);
    if (k === 0) this.drawHook(c, t);
    else if (k === 1) this.drawDome(c, t);
    else if (k === 2) drawTime(this as unknown as Plate, c, t);
    else if (k === 3) drawDipper(this as unknown as Plate, c, t);
    else if (k === 4) drawSights(this as unknown as Plate, c, t);
    else if (k === 5) drawCatalog(this as unknown as Plate, c, t);
    else if (k === 6) drawCultures(this as unknown as Plate, c, t);
    else if (k === 7) { if (t < domeEnd(this as unknown as Plate)) drawDome(this as unknown as Plate, c, t); else drawScript(this as unknown as Plate, c, t); }
    else if (k === 8) drawCatch(this as unknown as Plate, c, t);
    else if (k === 9) drawOutro(this as unknown as Plate, c, t);
  }
  override top(c: C, f: Frame) {
    const t = f.t;
    capShade(c, 0.9);
    corners(c, 0.55);
    illus(c);
    drawCaptions(c, this.chunks, t, 962);
  }
  override lines(X: LineBatch, f: Frame) {
    const k = this.beat(f.t);
    if (k === 0) linesMeteor(X, f.t, HOOK_METEOR);
    else if (k === 2) trailsTime(this as unknown as Plate, X, f.t);
    else if (k === 3) linesDipper(this as unknown as Plate, X, f.t);
    else if (k === 4) linesSights(this as unknown as Plate, X, f.t);
    else if (k === 6) linesCultures(this as unknown as Plate, X, f.t);
  }
  override post(f: Frame): PostOverrides {
    const t = f.t, o: PostOverrides = { bloom: 0.62, bloomThreshold: 1.0, bloomKnee: 0.55, bloomRadius: 0.8, halation: 0.07, grain: 0.03, vignette: 0.4, ca: 0.8 };
    // the cuts: a very short, faint flash and a small punch-in on the beats that matter (the flash is additive in linear light: 0.02 is already a dark grey), a tap of shake on the stamps
    let flash = 0, zoom = 1;
    const FL: [number, number][] = [[this.L[1]!, 0.02], [this.L[6]!, 0.015], [this.L[9]!, 0.02]];
    for (const [b, a] of FL) { const d = (t - b) / 0.16; if (d >= 0 && d < 1) flash = Math.max(flash, a * (1 - d) * (1 - d)); }
    for (const b of [this.L[1]!, this.L[2]!, this.L[6]!, this.L[9]!]) { const d = (t - b) / 0.2; if (d >= 0 && d < 1) zoom = Math.max(zoom, 1 + 0.02 * (1 - d) * (1 - d)); }
    for (const b of this.L.slice(3, 9)) { const d = (t - b) / 0.3; if (d >= 0 && d < 1) zoom = Math.max(zoom, 1 + 0.014 * (1 - d) * (1 - d)); }
    // the music's hit at 84.3 (bar 36): the title lands with a punch
    { const d = (t - (0.3 + 35 * 2.4)) / 0.32; if (d >= 0 && d < 1) zoom = Math.max(zoom, 1 + 0.022 * (1 - d) * (1 - d)); }
    const hits = [this.s('catch', 0.0), this.s('notW', 0.2), this.s('nonsense', 0.12)];
    let sx = 0, sy = 0;
    for (const h of hits) { const d = (t - h) / 0.36; if (d >= 0 && d < 1) { const k = (1 - d) * (1 - d); sx += 12 * k * Math.sin(d * 22); sy += 9 * k * Math.cos(d * 19); } }
    o.flash = flash; o.zoom = zoom; o.shake = [sx, sy];
    o.fade = clamp((t - (this.ctx.end - 0.45)) / 0.45);
    return o;
  }

  // ------------------------------------------------------------------ hook
  /** the date readout: tonight's minutes tick up, then the digits spin until `land` and settle (a small overshoot) */
  rollDate(c: C, x: number, y: number, t: number, t0: number, land: number, now: { y: number; m: number; d: number; h: number }, size = 44) {
    const fmt = (yy: number, m: number, d: number, h: number, mi: number) => `${pad2(d)} ${MON[m - 1]} ${yy}   ${pad2(h)}:${pad2(mi)}`;
    const full = fmt(now.y, now.m, now.d, now.h, 0), pre = fmt(2026, 12, 20, 23, Math.floor(17.28 * Math.min(t, t0)));
    const step = Math.floor(t * 24);
    const fake = fmt(1950 + Math.floor(hash(step * 1.7) * 76), 1 + Math.floor(hash(step * 2.3) * 12), 1 + Math.floor(hash(step * 3.1) * 28), Math.floor(hash(step * 4.9) * 24), Math.floor(hash(step * 5.3) * 60));
    c.save(); c.font = font(MONOB, size); c.textBaseline = 'alphabetic';
    let cx = x;
    const cw = measure('0', MONOB, size);
    for (let i = 0; i < full.length; i++) {
      const ch = full[i]!;
      const settle = land - 0.35 + i * 0.03;
      const g = t < settle && t >= t0 ? fake[i]! : t < t0 ? pre[i]! : ch;
      const landed = clamp((t - settle) / 0.18);
      const dy = t >= settle ? -size * 0.23 * (1 - ease.outBack(landed)) : 0;
      c.fillStyle = t >= settle ? BONE : GOLD;
      c.shadowColor = rgb(GOLD, 0.5); c.shadowBlur = t >= settle ? 0 : size * 0.3;
      c.fillText(g, cx, y + dy);
      cx += ch === ' ' ? cw * 0.6 : cw;
    }
    c.restore();
    return cx - x;
  }
  /** a small wireframe globe (orthographic) turned to the observer's place: the pins are the three sites of the hook */
  globe(c: C, cx: number, cy: number, R: number, lam0: number, phi0: number, pins: Site[], cur: Site, a: number) {
    const D = Math.PI / 180, p0 = phi0 * D;
    const proj = (lat: number, lon: number): [number, number, number] => {
      const ph = lat * D, dl = (lon - lam0) * D;
      return [R * Math.cos(ph) * Math.sin(dl), -R * (Math.cos(p0) * Math.sin(ph) - Math.sin(p0) * Math.cos(ph) * Math.cos(dl)), Math.sin(p0) * Math.sin(ph) + Math.cos(p0) * Math.cos(ph) * Math.cos(dl)];
    };
    c.save(); c.globalAlpha = a; c.translate(cx, cy);
    c.fillStyle = 'rgba(4,8,24,0.55)'; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
    c.strokeStyle = rgb(ASH, 0.45); c.lineWidth = 1.4;
    const line = (pts: [number, number, number][]) => { c.beginPath(); let pen = false; for (const [x, y, z] of pts) { if (z <= 0) { pen = false; continue; } if (pen) c.lineTo(x, y); else c.moveTo(x, y); pen = true; } c.stroke(); };
    for (let lon = -180; lon < 180; lon += 30) { const pts: [number, number, number][] = []; for (let lat = -90; lat <= 90; lat += 5) pts.push(proj(lat, lon)); line(pts); }
    for (let lat = -60; lat <= 60; lat += 30) { const pts: [number, number, number][] = []; for (let lon = -180; lon <= 180; lon += 5) pts.push(proj(lat, lon)); line(pts); }
    c.strokeStyle = rgb(ASH, 0.9); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke();
    for (const s of pins) {
      const [x, y, z] = proj(s.lat, s.lon);
      if (z <= 0) continue;
      const on = s === cur;
      c.fillStyle = on ? GOLD : rgb(ASH, 0.9); c.beginPath(); c.arc(x, y, on ? 6.5 : 4, 0, TAU); c.fill();
      if (on) { c.strokeStyle = GOLD; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 13, 0, TAU); c.stroke(); }
    }
    c.restore();
  }
  drawHook(c: C, t: number) {
    const { site } = this.hookState(t);
    const a = 0.35 + 0.65 * clamp(t / 0.3);
    tagText(c, 'OBSERVER', 96, 86, { size: 20, col: ASH, a: 0.9 * a });
    c.save(); c.globalAlpha = a;
    const tAny = this.s('anywhere') - 0.04, tEarth = this.s('earth') - 0.04;
    const tCut = site === SITES.atacama ? 0 : site === SITES.maunakea ? tAny : tEarth;
    const u = clamp((t - tCut) / 0.28);
    const name = site.name.slice(0, Math.ceil(site.name.length * (tCut === 0 ? 1 : u)));
    txt(c, name, 96, 132, 44, SERIFI, BONE);
    tagText(c, `${fmtLat(site.lat)}  ${fmtLon(site.lon)}`, 96, 174, { size: 24, col: GOLD, a: 0.95 });
    c.restore();
    // the globe turns to each place as the sky changes
    const sites = [SITES.atacama!, SITES.maunakea!, SITES.lapalma!], cuts = [0, tAny, tEarth];
    const idx = t >= tEarth ? 2 : t >= tAny ? 1 : 0, prev = sites[Math.max(0, idx - 1)]!, cur = sites[idx]!;
    const m = idx === 0 ? 1 : ease.inOutCubic(clamp((t - cuts[idx]!) / 0.7));
    let dl = cur.lon - prev.lon; while (dl > 180) dl -= 360; while (dl < -180) dl += 360;
    this.globe(c, 96 + 74, 292, 74, prev.lon + dl * m, lerp(prev.lat, cur.lat, m), sites, cur, a);
    const t0 = this.rewindT0(), land = this.e('born');
    const hx = 1920 - 96, DS = 84;
    // the flare of the opening meteor, drawn over the sky
    const mh = meteorHead(HOOK_METEOR, t);
    if (mh.flare > 0.02) { softGlow(c, mh.x, mh.y, 170 * mh.flare + 24, '#DDEBFF', 0.55 * mh.flare); glint(c, mh.x, mh.y, 110 * mh.flare, '#FFFFFF', 0.85 * mh.flare); }
    tagText(c, 'EXAMPLE DATE  \u00B7  PRESS F5 TO SET YOURS', hx, 86, { size: 20, col: ASH, a: 0.95 * a, align: 'right' });
    tagText(c, 'STELLARIUM  \u00B7  A FREE PLANETARIUM', hx, 238, { size: 22, col: GOLD, a: 0.95 * a, align: 'right', sp: 3.2 });
    const cw = measure('0', MONOB, DS);
    const wDate = 14 * cw + 5 * 0.6 * cw; // 19 characters, five of them spaces
    this.rollDate(c, hx - wDate, 172, t, t0, land, this.born, DS);
    const us = clamp((t - (land - 0.2)) / 0.5);
    drawLine(c, hx - wDate, 196, hx, 196, ease.outCubic(us), GOLD, 3, 0.9);
  }

  // ------------------------------------------------------------------ the dome and the ride
  drawDome(c: C, t: number) {
    const { st, disc, ride } = this.domeState(t);
    const cx = W / 2 + st.cen[0], cy = H / 2 - st.cen[1], R = st.maskR;
    const ringA = disc * (1 - clamp((ride - 0.35) / 0.3));
    if (ringA > 0.01 && R > 4) {
      c.save(); c.globalAlpha = ringA;
      c.strokeStyle = GOLD; c.lineWidth = 2.4; c.beginPath(); c.arc(cx, cy, R + 8, 0, TAU); c.stroke();
      c.strokeStyle = rgb(ASH, 0.6); c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, R + 22, 0, TAU); c.stroke();
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU, r0 = R + 8, r1 = R + (i % 6 === 0 ? 26 : i % 2 === 0 ? 18 : 14);
        c.strokeStyle = i % 6 === 0 ? GOLD : rgb(ASH, 0.7); c.lineWidth = i % 6 === 0 ? 2 : 1.3;
        c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke();
      }
      c.strokeStyle = rgb(ICE, 0.22); c.lineWidth = 1.2; c.setLineDash([3, 7]);
      for (const alt of [30, 60]) { c.beginPath(); c.arc(cx, cy, R * (1 - alt / 90), 0, TAU); c.stroke(); }
      c.setLineDash([]);
      const lab4: [string, number][] = [['N', -Math.PI / 2], ['E', Math.PI], ['S', Math.PI / 2], ['W', 0]];
      for (const [s, a] of lab4) txt(c, s, cx + Math.cos(a) * (R - 30), cy + Math.sin(a) * (R - 30) + 13, 38, SERIFI, s === 'N' ? GOLD : BONE, 'center');
      c.restore();
    }
    // the title lockup on the left (6.9 -> the ride): per-letter mask reveal with tracking-in and a small overshoot
    const tt = t - this.L[1]!;
    const out = clamp((t - (this.s('eyes') - 0.75)) / 0.45);
    const A = clamp(tt / 0.3) * (1 - out);
    if (A > 0.01) {
      const name = 'STELLARIUM', size = 118, sp = 9, by = 574;
      const tw = measure(name, SERIF, size, sp) - sp;
      c.save(); c.font = font(SERIF, size); c.textBaseline = 'alphabetic'; c.letterSpacing = `${sp}px`;
      let x = 96;
      for (let i = 0; i < name.length; i++) {
        const ch = name[i]!, w = measure(ch, SERIF, size, sp);
        const u = clamp((tt - 0.5 - i * 0.045) / 0.55), e = ease.outBack(u, 1.4), spread = (1 - ease.outCubic(u)) * (i - 4.5) * 16;
        c.save();
        c.beginPath(); c.rect(x - 14 + spread, by - size * 0.86, w + 28, size * 1.02); c.clip();
        c.globalAlpha = A * clamp(u * 2.5);
        c.fillStyle = BONE; c.shadowColor = rgb(GOLD, 0.35 * (1 - u)); c.shadowBlur = 30 * (1 - u);
        c.fillText(ch, x + spread, by + (1 - e) * size * 0.9); c.restore(); x += w;
      }
      c.letterSpacing = '0px'; c.restore();
      drawLine(c, 100, by + 38, 100 + tw, by + 38, ease.outCubic(clamp((tt - 1.0) / 0.9)), GOLD, 2.2, 0.9 * A);
      const chips: [string, number][] = [['FREE', this.s('free', -0.08)], ['OPEN SOURCE', this.s('open', -0.08)], ['GPL-2.0', this.s('planetarium', 0.05)]];
      let cxp = 100;
      for (const [s, t0] of chips) {
        const u = ease.outBack(clamp((t - t0) / 0.35));
        if (u <= 0) continue;
        c.save(); c.globalAlpha = A * clamp(u * 1.5);
        c.font = font(MONOB, 24); c.letterSpacing = '3.5px';
        const w = measure(s, MONOB, 24, 3.5) + 40;
        c.translate(cxp + w / 2, 652); c.scale(u, u); c.translate(-(cxp + w / 2), -652);
        c.fillStyle = rgb(GOLD, 0.12); c.strokeStyle = GOLD; c.lineWidth = 2;
        c.beginPath(); c.roundRect(cxp, 628, w, 48, 24); c.fill(); c.stroke();
        c.fillStyle = GOLD; c.fillText(s, cxp + 20, 661);
        c.restore(); cxp += w + 16;
      }
      const plat = 'WINDOWS  \u00B7  MACOS  \u00B7  LINUX', pu = clamp((tt - 3.4) / 1.1);
      tagText(c, plat.slice(0, Math.ceil(plat.length * pu)), 100, 722, { size: 22, col: ASH, a: A * clamp(pu * 8) });
      glint(c, 100 + tw, by + 38, 58, GOLD, 0.9 * A * clamp((tt - 1.7) / 0.3) * (1 - clamp((tt - 2.4) / 0.4)), 0);
      // a second glint sweeps the underline while the disc is still drifting
      const sw = clamp((tt - 3.0) / 1.5);
      if (sw > 0 && sw < 1) glint(c, 100 + tw * ease.inOutCubic(sw), by + 38, 66, GOLD, 0.9 * A * Math.sin(Math.PI * sw), 0);
    }
    // the zoom ride: the three field-of-view labels, keyed to the spoken words and exclusive (one label at a time: the next rises in only after the old one has left)
    if (ride > 0.3) this.nebula(c, clamp((ride - 0.3) / 0.35));
    if (ride > 0.02) {
      const tE = this.s('eyes'), tB = this.s('binoculars'), tT = this.s('telescope');
      const L = [['NAKED EYE', tE - 0.35, tB - 0.05], ['BINOCULARS', tB - 0.05, tT - 0.45], ['TELESCOPE', tT - 0.45, 1e9]] as const;
      for (const [s, ta, tb] of L) {
        const u = clamp((t - ta - 0.06) / 0.10) * (1 - clamp((t - tb) / 0.06));
        if (u <= 0.01) continue;
        const fov = s === 'NAKED EYE' ? 'ALL SKY' : s === 'BINOCULARS' ? '~7\u00B0' : '~2\u00B0';
        c.save(); c.globalAlpha = u; c.translate(0, (1 - u) * 10);
        tagText(c, 'TYPICAL FIELD OF VIEW', 96, 530, { size: 22, col: ASH });
        txt(c, s, 96, 600, 64, SERIFI, BONE);
        tagText(c, fov, 100, 646, { size: 30, col: GOLD, sp: 4 });
        c.restore();
      }
    }
  }

  /** the Orion Nebula as the eyepiece shows it: a soft drawn glow at the real position (M42, M43, NGC 1977), tagged ILLUSTRATION */
  nebula(c: C, a: number) {
    const fr = this.fr, ppd = (fr.st.fpx * Math.PI) / 180;
    const at = (ra: number, de: number) => fr.proj(eqVec(ra, de));
    // everything stays inside the eyepiece circle
    c.save();
    if (fr.st.maskR > 0) { c.beginPath(); c.arc(W / 2 + fr.st.cen[0], H / 2 - fr.st.cen[1], fr.st.maskR, 0, TAU); c.clip(); }
    const blobs: [number, number, number, string, number][] = [
      [83.82, -5.39, 0.75, '#5B6BD8', 0.16], [83.82, -5.39, 0.34, '#C23D8E', 0.42], [83.80, -5.42, 0.17, '#FF86B6', 0.55], [83.79, -5.39, 0.07, '#FFF0F5', 0.95],
      [83.90, -5.28, 0.06, '#BFD2FF', 0.6], [83.86, -4.85, 0.30, '#4D7CD8', 0.20], [83.76, -5.55, 0.22, '#9C3BA8', 0.28],
    ];
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const [ra, de, rad, col, al] of blobs) {
      const p = at(ra, de);
      if (!p) continue;
      const r = rad * ppd;
      if (r < 3 || p.x < -r || p.x > W + r) continue;
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, rgb(col, al * a)); g.addColorStop(0.45, rgb(col, al * a * 0.45)); g.addColorStop(1, rgb(col, 0));
      c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.fill();
    }
    c.restore();
    // filaments: smoky wisps along a swirling flow field (a procedural stand-in for the nebula's texture, tagged ILLUSTRATION by the footer), plus a few dark lanes
    const WI = nebulaWisps(), core0 = at(83.82, -5.39);
    if (core0 && ppd > 120) {
      const aw = a * clamp((ppd - 120) / 120);
      c.save(); c.globalCompositeOperation = 'lighter';
      for (const w of WI) {
        if (w.dark) continue;
        for (let j = 0; j < w.pts.length; j++) {
          const [dx, dy] = w.pts[j]!, px = core0.x + dx * ppd, py = core0.y - dy * ppd, r = w.r * ppd * (0.6 + 0.4 * Math.sin((j / (w.pts.length - 1)) * Math.PI));
          if (r < 2) continue;
          const g = c.createRadialGradient(px, py, 0, px, py, r);
          g.addColorStop(0, rgb(w.col, w.al * aw)); g.addColorStop(1, rgb(w.col, 0));
          c.fillStyle = g; c.beginPath(); c.arc(px, py, r, 0, TAU); c.fill();
        }
      }
      c.restore();
      c.save();
      for (const w of WI) {
        if (!w.dark) continue;
        for (let j = 0; j < w.pts.length; j++) {
          const [dx, dy] = w.pts[j]!, px = core0.x + dx * ppd, py = core0.y - dy * ppd, r = w.r * ppd;
          const g = c.createRadialGradient(px, py, 0, px, py, r);
          g.addColorStop(0, `rgba(10,4,24,${0.5 * aw})`); g.addColorStop(1, 'rgba(10,4,24,0)');
          c.fillStyle = g; c.beginPath(); c.arc(px, py, r, 0, TAU); c.fill();
        }
      }
      c.restore();
    }
    // the Trapezium: four stars in the core (their spacing is exaggerated about five times so they read in the eyepiece)
    const core = at(83.81, -5.39);
    if (core && ppd > 150) {
      for (const [dx, dy, m] of [[0, 0, 1], [0.06, -0.03, 0.8], [-0.05, 0.025, 0.7], [0.02, 0.06, 0.6]] as const) glint(c, core.x + dx * ppd, core.y - dy * ppd, 24 * m, BONE, 0.9 * a * clamp((ppd - 150) / 150), 0);
    }
    c.restore();
  }
}
