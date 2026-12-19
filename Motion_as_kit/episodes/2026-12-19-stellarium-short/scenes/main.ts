// The Stellarium Short (theme `planisphere`): a brass-and-paper star wheel on a dark desk (three.js, see wheel.ts). One continuous plate, every beat anchored to a spoken word and to the 108 bpm grid.
//   0.0   macro on the brass arm: its vermilion eye ring encloses Polaris (the pole of today); the camera is already moving (frame 0 is the last frame of the loop)
//   hook  "won't always be north": the arm unlocks and the pole starts to slide along the precession circle, a year counter (an odometer plate) rolls up, the pen inks the path
//   drift the pole passes Errai, Alderamin, Deneb and Vega (labels light as it nears them); "once every 26,000 years": a comet runs once round the whole circle
//   14,000 the counter lands on the bar line as the guide's number is spoken; a dimension line measures Polaris to the pole: 47 degrees ("nearly", the guide's own sentence)
//   catch a rubber stamp THE CATCH comes down on the chart (thunk), the guide's appendix tag
//   end   the pole completes its circle (26,000 years) and the ink erases itself behind it: the arm lands on Polaris, the camera dives back into frame 0 (the loop)
// The chart, the circle and the 47 degrees are the channel's own illustration (simplified model, Hipparcos stars; tools/pole_model.py), tagged on screen; the guide's sentences are attributed.
import type * as THREE from 'three';
import { clearRT, W, H } from '@engine/gl';
import { LIN, HEX } from '@engine/palette';
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { F, font, measure } from '@engine/type';
import { Stage } from '@kit/_stage';
import { makeChunks, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { rr, lab, rgb, ob, punch, sparks, lin, clamp, ease, TAU } from '@kit/_ui';
import { Wheel, type CamPose } from '@ep/wheel';
import type { Chart } from '@ep/chart';
import { DEG, PERIOD, closestPass, polePos, projectRaDec, radec } from '@ep/model';

type C = CanvasRenderingContext2D;
const SCX = 482;                                   // the content's centre (YouTube covers the right 14 %): captions, plates and the 3D lens shift all use it
const SERIF = F.serif(600), MONO = F.mono(500), MONO_B = F.mono(700);
const BONE = HEX.bone, BRASS = HEX.ember, VERM = HEX.signal, ASH = HEX.ash;
const CAP_Y = 1452;
const DIM_OFF = 0.2;                                // the dimension line stands this far (world units) left of the measured line

interface Key { t: number; az: number; el: number; dist: number; tx: number; ty: number; tz: number; fov: number; roll: number }
interface StarLabel { hip: string; name: string; x: number; y: number; wins: [number, number][]; side: 1 | -1; dy: number }
interface Kick { t: number; z: number; f: number; s: number }

/** a periodic cardinal spline through ks[0..n] (ks[n] repeats ks[0] at t = E): the camera keeps its speed through the loop point */
function spline(t: number, ks: Key[], E: number, get: (k: Key) => number) {
  const n = ks.length - 1;
  let i = 0;
  while (i < n - 1 && t >= ks[i + 1]!.t) i++;
  const k0 = ks[i]!, k1 = ks[i + 1]!;
  const pt = i === 0 ? ks[n - 1]!.t - E : ks[i - 1]!.t, pv = get(i === 0 ? ks[n - 1]! : ks[i - 1]!);
  const nt = i + 1 === n ? E + ks[1]!.t : ks[i + 2]!.t, nv = get(i + 1 === n ? ks[1]! : ks[i + 2]!);
  const h = k1.t - k0.t, u = clamp((t - k0.t) / h);
  const m0 = (get(k1) - pv) / (k1.t - pt), m1 = (nv - get(k0)) / (nt - k0.t);
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * get(k0) + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * get(k1) + (u3 - u2) * h * m1;
}
/** distance covered at time t by a move of total D from t0 to t1 with a velocity that ramps up over ta, cruises and ramps down over tb */
function trap(t: number, t0: number, t1: number, D: number, ta: number, tb: number) {
  const T = t1 - t0, x = t - t0;
  if (x <= 0) return 0;
  if (x >= T) return D;
  const v = D / (T - (ta + tb) / 2);
  if (x < ta) return (v * x * x) / (2 * ta);
  if (x < T - tb) return v * (ta / 2 + (x - ta));
  const y = T - x;
  return D - (v * y * y) / (2 * tb);
}
const win = (t: number, a: number, b: number, fi = 0.2, fo = 0.2) => clamp((t - a) / fi) * clamp((b - t) / fo);

export default class StellariumShort extends Stage {
  chart!: Chart;
  wheel!: Wheel;
  E = 30;
  bs: number[] = [];
  P = 0.5556;
  T: Record<string, number> = {};
  keys: Key[] = [];
  labels: StarLabel[] = [];
  chunks: CapChunk[] = [];
  kicks: Kick[] = [];
  plan = [[3, 3, 1, 1, 3, 3], [2, 2, 2, 3, 2, 3, 1, 3, 3], [3, 2, 3, 3, 3, 3], [2, 3, 3, 1, 3, 3], [3, 2, 3, 2]];

  override async init() {
    this.chart = await (await fetch('data/chart.json')).json();
    this.wheel = new Wheel(this.ctx.renderer, this.chart, W, H);
    this.build();
  }

  build() {
    const E = this.E = this.ctx.end;
    this.bs = this.ctx.audio.beats; this.P = this.bs[1]! - this.bs[0]!;
    this.take('The North Star', ['star', ['wont', "won't"], 'always', ['northEnd', 'north', 1], 'stellarium', 'free', 'why']);
    this.take('Earth\'s axis', ['axis', 'circle', 'once', ['26000', '26,000'], 'years', 'slide', 'clock', 'pole', 'polaris', 'behind']);
    this.take('project\'s own guide', ['guide', 'says', ['14000', '14,000'], ['47', '47'], 'degrees']);
    this.take('The catch', ['catch', 'stars', 'wobble']);
    this.take('open source', ['open', 'source', 'subscribe', 'new', 'every', 'day']);
    const s = (k: string, d = 0) => this.s(k, d), e = (k: string, d = 0) => this.e(k, d);
    const down = this.ctx.audio.downbeats;
    const bar = (t: number) => { let b = down[0]!; for (const d of down) if (Math.abs(d - t) < Math.abs(b - t)) b = d; return b; };
    const beat = (t: number) => { let b = this.bs[0]!; for (const d of this.bs) if (Math.abs(d - t) < Math.abs(b - t)) b = d; return b; };
    const T = this.T;
    T.go = beat(s('always'));                       // the arm unlocks on the beat of "always"
    T.land14 = bar(s('14000', 0.7));                // the counter lands on the bar line inside "fourteen thousand"
    T.measure0 = e('says') + 0.1;                   // the dimension line starts drawing after "guide says:"
    T.n47 = bar(s('47', 0.05));                     // "47" lands on the bar line
    T.stamp = bar(s('catch'));                      // the stamp's contact: the bar line just before "catch"
    T.wob0 = s('wobble') - 0.05;                    // the full circle starts as "Earth's wobble" is said
    T.home = Math.max(...down.filter((d) => d <= E - 0.5));   // the eye lands on Polaris on the music's last bar line (the button chord)
    T.sub0 = s('subscribe') - 0.34;
    T.sub1 = e('day') + 0.55;
    T.title = bar(s('open', -0.3));
    T.lap0 = s('once') - 0.04; T.lap1 = e('years') + 0.05;   // the comet runs once round the circle over "once every 26,000 years"
    T.ctr0 = T.go + 0.1; T.ctr1 = T.stamp - 0.8;
    this.chunks = makeChunks(this.ctx.lyrics.lines, E, { fam: SERIF, size: 60, maxW: 780, maxWords: 3, upper: true, plan: this.plan, gap: 30, tracking: 3, hold: 0.45 });

    // ---- the star labels: lit as the pole nears them (the closest pass of the simplified model); Polaris is labelled at the start and again for the measurement
    const names: [string, string, number][] = [['11767', 'POLARIS', 1], ['116727', 'ERRAI', -1], ['105199', 'ALDERAMIN', 1], ['102098', 'DENEB', 1], ['91262', 'VEGA', -1]];
    for (const [hip, name, side] of names) {
      const n = this.chart.named[hip]!;
      const [x, y] = projectRaDec(n.ra, n.dec);
      const wins: [number, number][] = [];
      if (hip === '11767') { wins.push([s('star', -0.15), this.T.go + 0.3]); wins.push([T.measure0 + 0.5, T.stamp - 0.6]); }
      else {
        const pass = closestPass(radec(n.ra, n.dec), 0, 14000, 10);
        wins.push([this.timeAtYears(pass.t - 650), this.timeAtYears(pass.t - 650) + 2.0]);
      }
      this.labels.push({ hip, name, x, y, wins, side: side as 1 | -1, dy: hip === '102098' ? 150 : hip === '116727' ? 20 : 0 });
    }

    // ---- the camera: key poses on the bars; the last repeats the first so the loop is seamless (see spline)
    const K = (t: number, az: number, el: number, dist: number, tx: number, ty: number, tz: number, fov: number, roll = 0): Key => ({ t, az, el, dist, tx, ty, tz, fov, roll });
    this.keys = [
      K(0, -14, 30, 2.6, 0.02, 0.1, -0.05, 24, -0.6),          // macro on the eye ring
      K(down[1]!, -8, 50, 6.4, 0.04, 0.1, -0.1, 31, 0.5),      // the reveal: the whole wheel ("Stellarium, a free app")
      K(down[2]!, -2, 54, 4.6, 0.06, 0.1, -0.3, 30, 0),        // in on the precession circle
      K(down[4]!, 5, 58, 4.4, 0.04, 0.1, -0.4, 30, -0.4),
      K(down[6]!, 2, 66, 4.3, 0.03, 0.1, -0.42, 30, 0),
      K(down[8]!, 0, 74, 4.1, 0.0, 0.1, -0.44, 30, 0.3),       // top-down for the measurement
      K(down[9]!, -9, 54, 4.7, -0.02, 0.1, 0.12, 29, -0.4),    // lower angle on the stamp
      K(down[11]!, 8, 48, 6.6, 0.0, 0.1, -0.1, 31, 0.3),       // pull back for the end card
      K(E - 1.7, 4, 40, 4.4, 0.0, 0.1, -0.12, 27, 0),
      K(E, -14, 30, 2.6, 0.02, 0.1, -0.05, 24, -0.6),
    ];

    // ---- camera kicks (zoom, flash, shake) on the landings
    const KK = (t: number, z: number, f = 0, sh = 0) => this.kicks.push({ t, z, f, s: sh });
    KK(-0.04, 0.014, 0, 4);   // the wheel is set down on the desk with the thump at frame 0 (a visual partner for the sound; the loop restarts on it)
    KK(T.go, 0.008, 0.01); KK(down[2]!, 0.008, 0.012, 2); KK(T.land14, 0.012, 0.02); KK(T.n47, 0.016, 0.03, 3); KK(T.stamp, 0.03, 0.05, 9); KK(T.title, 0.01, 0.015, 2); KK(T.home, 0.014, 0.03, 2);
  }

  // ------------------------------------------------------------------ the pole's years, the ink's tail
  yearsAt(t: number) {
    const T = this.T;
    if (t < T.land14! + 0.02) return trap(t, T.go!, T.land14!, 14000, 1.2, 1.5);
    return 14000 + trap(t, T.wob0!, T.home!, PERIOD - 14000, 1.5, 1.6);
  }
  tailAt(t: number) {
    const T = this.T, a = T.wob0! + 1.0, b = T.home!;
    return t <= a ? 0 : PERIOD * ease.inOutCubic(clamp((t - a) / (b - a)));
  }
  timeAtYears(y: number) {
    const T = this.T;
    let lo = T.go!, hi = T.land14!;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (trap(m, T.go!, T.land14!, 14000, 1.2, 1.5) < y) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

  // ------------------------------------------------------------------ the camera
  pose(t: number): CamPose {
    const E = this.E, k = this.keys, g = (f: (q: Key) => number) => spline(t, k, E, f), w = TAU / E;
    return {
      az: (g((q) => q.az) + 0.9 * Math.sin(w * 3 * t)) * DEG,
      el: (g((q) => q.el) + 0.7 * Math.sin(w * 4 * t + 1)) * DEG,
      dist: g((q) => q.dist) * (1 + 0.006 * Math.sin(w * 5 * t + 2)),
      target: [g((q) => q.tx), g((q) => q.ty), g((q) => q.tz)],
      fov: g((q) => q.fov),
      roll: (g((q) => q.roll) + 0.25 * Math.sin(w * 2 * t + 0.5)) * DEG,
      shift: W / 2 - SCX,
    };
  }
  kickAt(t: number) {
    let z = 0, f = 0, sx = 0, sy = 0;
    for (const k of this.kicks) {
      const d = t - k.t;
      if (d <= 0 || d > 1.2) continue;
      z += k.z * Math.pow(0.5, d / 0.09); f += k.f * Math.pow(0.5, d / 0.07);
      if (k.s) { const a = k.s * Math.pow(0.5, d / 0.12); sx += a * Math.sin(d * 130 + 1); sy += a * Math.cos(d * 117); }
    }
    return { z, f, sx, sy };
  }

  // ------------------------------------------------------------------ 3D
  override bg(_f: Frame, out: THREE.WebGLRenderTarget) { clearRT(this.ctx.renderer, out, LIN.ink); }
  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, w = this.wheel, T = this.T, cp = this.pose(t);
    w.setCamera(cp);
    const y = this.yearsAt(t), tail = this.tailAt(t);
    w.setPole(y, tail, y, 1);
    w.focusOnEye(cp.dist);
    w.setRing(y);
    // the comet: once round the circle over "once every twenty-six thousand years"
    const lapK = clamp((t - T.lap0!) / (T.lap1! - T.lap0!)), lapOn = t >= T.lap0! && t <= T.lap1! + 0.9;
    w.setGlint(this.yearsAt(T.lap0!) + PERIOD * ease.inOutCubic(lapK), 5200, lapOn ? clamp((T.lap1! + 0.9 - t) / 0.9) : 0);
    // the guide circle brightens while the voice says "a circle" and again on "Earth's wobble"
    const circ = Math.max(win(t, this.s('circle') - 0.1, this.e('circle') + 1.0, 0.2, 0.7), win(t, T.wob0! - 0.1, T.wob0! + 1.4, 0.15, 0.9));
    w.setGuide(0.38 * circ);
    // the dimension line: Polaris to the pole of date
    const pol = this.polarisPos(), pp = polePos(14000);
    const mk = clamp((t - T.measure0!) / (T.n47! - T.measure0! - 0.1)), dimA = win(t, T.measure0!, T.stamp! - 0.5, 0.2, 0.25);
    w.setDim(pol, pp, DIM_OFF, ease.inOutCubic(mk), dimA);
    // the stamp comes down on the chart and prints
    const st = t - (T.stamp! - 0.34), sk = clamp(st / 0.34), stH = (1 - ease.inQuad(sk)) * 0.36;
    const stA = clamp(st / 0.05) * clamp((T.wob0! + 0.2 - t) / 0.5), hit = t >= T.stamp!;
    w.setStamp([-0.06, -0.5], hit ? 0 : stH, -0.14 + 0.05 * (1 - sk), stA, hit ? 1 + 0.06 * Math.pow(0.5, (t - T.stamp!) / 0.08) : 1 + stH * 0.5);
    // the scanning sweep over the stars on "the stars" (the line is widened with its speed so the sub-frame copies blend)
    const sw0 = this.s('stars') - 0.1, sw1 = sw0 + 1.4, swA = (x: number) => TAU * ease.inOutQuad(clamp((x - sw0) / (sw1 - sw0)));
    w.setSweep(swA(t), win(t, sw0, sw1 + 0.5, 0.15, 0.5), Math.abs(swA(t + 1 / 120) - swA(t - 1 / 120)) * 0.3);
    w.setDust(t, this.E);
    w.render(this.ctx.renderer, out);
  }
  polarisPos(): [number, number] { const n = this.chart.named['11767']!; return projectRaDec(n.ra, n.dec); }

  // ------------------------------------------------------------------ 2D: plates, labels, the counter
  plate(c: C, x: number, y: number, w: number, h: number, o: { a?: number; r?: number; fill?: string; line?: string; lw?: number } = {}) {
    c.save();
    if (o.a !== undefined) c.globalAlpha *= o.a;
    const r = o.r ?? 14;
    for (const [d, al] of [[12, 0.1], [8, 0.13], [4, 0.18]] as [number, number][]) {   // a soft drop shadow from stacked translucent plates (shadowBlur is slow on a CPU canvas)
      c.fillStyle = `rgba(0,0,0,${al})`; rr(c, x - d * 0.35, y + d * 0.8, w + d * 0.7, h + d * 0.5, r + d * 0.4); c.fill();
    }
    c.fillStyle = o.fill ?? 'rgb(9,12,28)'; rr(c, x, y, w, h, r); c.fill();   // opaque: 4 % of a bright paper behind a translucent plate is a visible grey lift in linear light
    c.strokeStyle = o.line ?? rgb(BRASS, 0.85); c.lineWidth = o.lw ?? 2.4; rr(c, x + 1, y + 1, w - 2, h - 2, r - 1); c.stroke();
    c.restore();
  }
  override draw(c: C, f: Frame) {
    const t = f.t;
    this.tags(c);
    this.starLabels(c, t);
    this.poleTag(c, t);
    this.counter(c, t);
    this.dimension(c, t);
    this.titlePlate(c, t);
    this.catchTags(c, t);
  }

  /** ILLUSTRATION: always on, top left (one plate, two lines) */
  tags(c: C) {
    const s1 = 'ILLUSTRATION', s2 = 'SIMPLIFIED MODEL · HIPPARCOS STARS';
    const w = measure(s2, MONO, 28, 1.5) + 36;
    this.plate(c, 45, 128, w, 102, { r: 12, line: rgb(BONE, 0.7) });
    lab(c, s1, 45 + 18, 128 + 40, 28, MONO_B, BRASS, { sp: 5 });
    lab(c, s2, 45 + 18, 128 + 84, 28, MONO, rgb(BONE, 0.95), { sp: 1.5 });
  }

  starLabels(c: C, t: number) {
    const wh = this.wheel;
    for (const L of this.labels) {
      const win_ = L.wins.find(([a, b]) => t >= a && t <= b + 0.2);
      if (!win_) continue;
      const [t0, t1] = win_;
      const xk = clamp((t - t1) / 0.18);                              // the exit: the plate and its leader pull back into the star
      const a = clamp((t - t0) / 0.05) * (1 - clamp((t - (t1 + 0.12)) / 0.06));   // quick in and out: a slow fade of a dark plate over the paper reads as a grey ghost
      const [sx, sy] = wh.chartToScreen(L.x, L.y);
      const age = t - t0, lit = clamp(age / 0.9);
      c.save(); c.globalAlpha = a;
      const r = 18 + 22 * Math.pow(0.5, age / 0.18) + 3 * Math.sin(age * 5);   // the star ring opens like an iris
      c.strokeStyle = rgb(BRASS, 0.95); c.lineWidth = 2.6; c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.stroke();
      const size = 34, tw = measure(L.name, SERIF, size, 4) + 44, th = 58, dir = L.side;
      let tx = sx + dir * (tw / 2 + 62), ty = sy - 80 + L.dy;
      tx = clamp(tx, 45 + tw / 2, 900 - tw / 2); ty = clamp(ty, 280, 1300);
      const k = ob(clamp(age / 0.3)) * (1 - ease.inCubic(xk)), ex = tx - dir * (tw / 2), ey = ty;
      c.strokeStyle = rgb(BONE, 0.85); c.lineWidth = 2.4; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + (ex - sx) * k, sy + (ey - sy) * k); c.stroke();
      c.translate(tx, ty); c.scale(k, k);
      this.plate(c, -tw / 2, -th / 2, tw, th, { r: 12, line: rgb(lit > 0.5 ? BRASS : ASH, 0.9) });
      lab(c, L.name, 0, size * 0.34, size, SERIF, BONE, { align: 'center', sp: 4 });
      c.restore();
    }
  }

  /** "THE POLE" rides with the vermilion eye for the first seconds of the drift */
  poleTag(c: C, t: number) {
    const t0 = this.T.go! + 0.4, t1 = t0 + 1.5;
    if (t < t0 || t > t1 + 0.2) return;
    const age = t - t0, xk = clamp((t - t1) / 0.18);
    const a = clamp(age / 0.05) * (1 - clamp((t - (t1 + 0.12)) / 0.06)), k = ob(clamp(age / 0.25)) * (1 - ease.inCubic(xk));
    const [x, y] = polePos(this.yearsAt(t));
    const [sx, sy] = this.wheel.chartToScreen(x, y, 0.03);
    const size = 32, s = 'THE POLE', tw = measure(s, SERIF, size, 4) + 44, th = 56;
    const tx = clamp(sx - (tw / 2 + 74), 45 + tw / 2, 900 - tw / 2), ty = clamp(sy + 16, 300, 1300), ex = tx + tw / 2;
    c.save(); c.globalAlpha = a;
    c.strokeStyle = rgb(VERM, 0.95); c.lineWidth = 2.6; c.beginPath(); c.moveTo(sx - 26, sy); c.lineTo(sx - 26 + (ex - sx + 26) * k, sy + (ty - sy) * k); c.stroke();
    c.translate(tx, ty); c.scale(k, k);
    this.plate(c, -tw / 2, -th / 2, tw, th, { r: 12, fill: 'rgb(120,32,16)', line: rgb(BONE, 0.7) });
    lab(c, s, 0, size * 0.34, size, SERIF, BONE, { align: 'center', sp: 4 });
    c.restore();
  }

  /** the odometer plate: YEARS FROM NOW and thousands reels that dwell on a number and roll to the next */
  counter(c: C, t: number) {
    const T = this.T, t0 = T.ctr0!, t1 = T.ctr1!;
    if (t < t0 || t > t1 + 0.2) return;
    // in and out are pops (the plate stays opaque): a dark plate fading over bright paper reads as a grey ghost
    const xk = clamp((t - t1) / 0.18), a = clamp((t - t0) / 0.08), sc = ob(clamp((t - t0) / 0.3)) * (1 - ease.inCubic(xk));
    const slide = (1 - ease.outCubic(clamp((t - t0) / 0.45))) * -60;
    // the reels dwell, then roll over the second half of the thousand: slow enough (~25 px a frame at the peak) for the 4 sub-frames to blend into a streak
    const V = this.yearsAt(t) / 1000, fl = Math.floor(V), fr = V - fl, roll = ease.inOutCubic(clamp((fr - 0.5) / 0.5));
    const size = 150, rowH = size * 0.86, cw = 84;
    const trail = ease.inOutCubic(clamp((V - 0.85) / 0.15));            // the comma and the three zeros arrive as the drum shows its first thousand
    const blank4 = fl < 9 ? 1 : fl === 9 ? 1 - roll : 0;               // the ten-thousands drum stays blank until the thousands carry over
    const plusW = 70, d4W = (1 - blank4) * cw, trailW = (30 + 3 * cw) * trail, groupW = plusW + d4W + cw + trailW;
    const pw = 616, ph = 226, px = SCX - pw / 2, py = 250 + slide;
    c.save(); c.globalAlpha = a;
    c.translate(SCX, py + ph / 2); c.scale(sc, sc); c.translate(-SCX, -(py + ph / 2));
    this.plate(c, px, py, pw, ph, { r: 22, lw: 3 });
    lab(c, 'YEARS FROM NOW', SCX, py + 44, 28, MONO_B, rgb(BONE, 0.95), { align: 'center', sp: 5 });
    const wy0 = py + 62, wy1 = py + ph - 20;
    c.save(); c.beginPath(); c.rect(px + 18, wy0, pw - 36, wy1 - wy0); c.clip();
    const baseY = wy0 + (wy1 - wy0) * 0.5 + size * 0.22;
    c.font = font(SERIF, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    let x = SCX - groupW / 2;
    c.fillStyle = BRASS; c.fillText('+', x + plusW / 2, baseY); x += plusW;
    const reel = (cx: number, p: number, skipZero: boolean) => {
      const base = Math.floor(p + 1e-9), off = p - base;
      for (const dd of [0, 1]) {
        const d = base + dd;
        if (skipZero && d === 0) continue;   // no leading zero on the ten-thousands drum
        c.fillStyle = BONE; c.fillText(String(d % 10), cx, baseY + (dd - off) * rowH);
      }
    };
    if (d4W > 1) { reel(x + cw / 2, Math.floor(fl / 10) + (fl % 10 === 9 ? roll : 0), true); x += d4W; }
    reel(x + cw / 2, fl + roll, false); x += cw;
    if (trail > 0.01) {
      c.globalAlpha = a * trail; c.fillStyle = BONE; c.fillText(',', x + 15, baseY); x += 30;
      c.fillStyle = rgb(BONE, 0.62);
      for (let i = 0; i < 3; i++) { c.fillText('0', x + cw / 2, baseY); x += cw; }
      c.globalAlpha = a;
    }
    // the drums curve away at the window's top and bottom
    const g = c.createLinearGradient(0, wy0, 0, wy1);
    g.addColorStop(0, 'rgba(9,12,28,0.95)'); g.addColorStop(0.2, 'rgba(9,12,28,0)'); g.addColorStop(0.8, 'rgba(9,12,28,0)'); g.addColorStop(1, 'rgba(9,12,28,0.95)');
    c.fillStyle = g; c.fillRect(px + 18, wy0, pw - 36, wy1 - wy0);
    c.restore();
    c.restore();
  }

  /** the dimension: a plate that interrupts the dimension line like drafting text; it starts as the guide's citation and opens into NEARLY 47° on the bar line */
  dimension(c: C, t: number) {
    const T = this.T;
    if (t < T.measure0! + 0.3 || t > T.stamp! - 0.45) return;
    const a = clamp((t - (T.measure0! + 0.3)) / 0.06), xk = clamp((t - (T.stamp! - 0.66)) / 0.16), sIn = ob(clamp((t - (T.measure0! + 0.3)) / 0.25));
    const pol = this.polarisPos(), pp = polePos(14000), wh = this.wheel;
    const { a2, b2 } = wh.dimPoints(pol, pp, DIM_OFF);
    const [x0, y0] = wh.chartToScreen(a2[0], a2[1], 0.004), [x1, y1] = wh.chartToScreen(b2[0], b2[1], 0.004);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const k = clamp((t - (T.n47! - 0.05)) / 0.3), ko = ob(k), pop = (1 + 0.08 * Math.pow(0.5, Math.max(0, t - T.n47!) / 0.08) * (t >= T.n47! ? 1 : 0)) * sIn * (1 - ease.inCubic(xk));
    const w = 300, h = 66 + 170 * ko;
    c.save(); c.globalAlpha = a; c.translate(mx, my); c.scale(pop, pop);
    this.plate(c, -w / 2, -h / 2, w, h, { r: 20, lw: 3 });
    lab(c, 'GUIDE §18.8', 0, h / 2 - 22, 28, MONO_B, rgb(BONE, 0.95), { align: 'center', sp: 2 });
    if (k > 0.01) {
      c.globalAlpha = a * clamp(k * 1.6);
      lab(c, 'NEARLY', 0, -h / 2 + 46, 30, MONO_B, BRASS, { align: 'center', sp: 6 });
      c.font = font(SERIF, 150); c.fillStyle = BONE; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillText('47°', 0, h / 2 - 64);
    }
    c.restore();
  }

  titlePlate(c: C, t: number) {
    const T = this.T, t0 = T.title!, t1 = this.ctx.end - 0.62;
    if (t < t0 || t > t1 + 0.2) return;
    const a = clamp((t - t0) / 0.04), so = ob(clamp((t - t0) / 0.22)) * (1 - ease.inCubic(clamp((t - t1) / 0.18))), name = 'STELLARIUM', size = 104;   // pops in and out, opaque (see counter)
    const pw = 780, ph = 236, px = SCX - pw / 2, py = 254;
    c.save(); c.globalAlpha = a;
    c.translate(SCX, py + ph / 2); c.scale(so, so); c.translate(-SCX, -(py + ph / 2));
    this.plate(c, px, py, pw, ph, { r: 24, lw: 3 });
    c.save(); c.beginPath(); c.rect(px + 10, py + 22, pw - 20, 140); c.clip();   // per-letter rise from a mask
    const lay = name.split(''), ws = lay.map((ch) => measure(ch, SERIF, size, 0)), sp = 8, total = ws.reduce((p, q) => p + q, 0) + sp * (lay.length - 1);
    let x = SCX - total / 2;
    lay.forEach((ch, i) => {
      const k = ob(clamp((t - t0 - i * 0.03) / 0.26));
      c.font = font(SERIF, size); c.fillStyle = BONE; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.fillText(ch, x, py + 128 + (1 - k) * 110); x += ws[i]! + sp;
    });
    c.restore();
    c.globalAlpha = a * clamp((t - t0 - 0.45) / 0.3);
    lab(c, 'FREE · OPEN SOURCE · GPL-2.0', SCX, py + ph - 38, 30, MONO_B, BRASS, { align: 'center', sp: 3 });
    c.restore();
  }

  catchTags(c: C, t: number) {
    const T = this.T, t0 = T.stamp! + 0.25, t1 = T.wob0! + 0.2;
    if (t < t0 || t > t1 + 0.2) return;
    const a = clamp((t - t0) / 0.06), sc = ob(clamp((t - t0) / 0.22)) * (1 - ease.inCubic(clamp((t - t1) / 0.18)));   // pops in and out, opaque
    const s1 = 'GUIDE · APPENDIX F.1', s2 = 'ONLY STAR MOTION + EARTH\'S WOBBLE', size = 28;
    const w2 = measure(s2, MONO_B, size, 1.5) + 40;
    c.save(); c.globalAlpha = a;
    c.translate(SCX, 300); c.scale(sc, sc); c.translate(-SCX, -300);
    this.plate(c, SCX - w2 / 2, 250, w2, 100, { r: 14, line: rgb(VERM, 0.95) });
    lab(c, s1, SCX, 250 + 38, size, MONO, BRASS, { align: 'center', sp: 2 });
    lab(c, s2, SCX, 250 + 78, size, MONO_B, BONE, { align: 'center', sp: 1.5 });
    c.restore();
  }

  // ------------------------------------------------------------------ captions + subscribe (flat, on top)
  override top(c: C, f: Frame) {
    const t = f.t, T = this.T;
    this.captions(c, t);
    if (t >= T.sub0!) subscribe(c, t, T.sub0!, T.sub1!, { x: SCX, y: 1176, s: 0.94, dark: true });
  }
  captions(c: C, t: number) {
    for (let ci = 0; ci < this.chunks.length; ci++) {
      const ch = this.chunks[ci]!, nx = this.chunks[ci + 1];
      const t0 = ci === 0 ? -0.3 : ch.start - 0.1, t1 = nx ? Math.min(ch.end + 0.05, nx.start - 0.1) : ch.end + 0.05;   // each plate is cut by the next one (no cross-fade of two dark plates over the paper)
      if (t < t0 || t >= t1) continue;
      const size = ch.size, pad = 34, h = 100, w = ch.width + pad * 2, x0 = SCX - ch.width / 2, y = CAP_Y, top = y - h * 0.66;
      const inK = clamp((t - t0) / 0.14), sc0 = 0.92 + 0.08 * ease.outBack(inK);
      c.save();
      c.translate(SCX, top + h / 2); c.scale(sc0, sc0); c.translate(-SCX, -(top + h / 2));
      this.plate(c, SCX - w / 2, top, w, h, { r: 16, line: rgb(BRASS, 0.55), lw: 2 });
      // a star above each word, joined as the words are said
      const stars: [number, number, boolean][] = ch.words.map((wd, i) => [x0 + ch.xs[i]! + ch.ws[i]! / 2, top + 17, t >= wd.start - 0.03]);
      c.strokeStyle = rgb(BRASS, 0.75); c.lineWidth = 2;
      for (let i = 1; i < stars.length; i++) if (stars[i]![2]) { c.beginPath(); c.moveTo(stars[i - 1]![0], stars[i - 1]![1]); c.lineTo(stars[i]![0], stars[i]![1]); c.stroke(); }
      for (const [sx, sy, on] of stars) {
        c.fillStyle = on ? BRASS : rgb(BONE, 0.35); c.beginPath(); c.arc(sx, sy, on ? 5.5 : 4, 0, TAU); c.fill();
        if (on) { c.strokeStyle = rgb(BRASS, 0.5); c.lineWidth = 1.6; c.beginPath(); c.arc(sx, sy, 10, 0, TAU); c.stroke(); }
      }
      // the letters: each rises and settles with its own delay; the spoken word turns brass and swells
      ch.words.forEach((wd, i) => {
        const next = ch.words[i + 1]?.start ?? ch.end, on = t >= wd.start - 0.03 && t < next - 0.03, past = t >= next - 0.03;
        const chars = Array.from(ch.texts[i]!), wx = x0 + ch.xs[i]!, wwid = ch.ws[i]!;
        const adv = chars.map((q) => measure(q, SERIF, size, 0)), wordW = adv.reduce((p, q) => p + q, 0) + 3 * (chars.length - 1);
        c.font = font(SERIF, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        const sc = on ? punch(t, wd.start - 0.03, 0.07, 0.08) : 1;
        c.save(); c.translate(wx + wwid / 2, y); c.scale(sc, sc);
        let lx = -wordW / 2;
        chars.forEach((chr, li) => {
          const k = ob(clamp((t - t0 - 0.02 - (i * 3 + li) * 0.006) / 0.2));
          c.fillStyle = on ? BRASS : past ? BONE : rgb(BONE, ci === 0 ? 0.9 : 0.55);   // the first chunk is lit from frame 0 (the poster frame of the Short)
          c.fillText(chr, lx, (1 - k) * 22); lx += adv[li]! + 3;
        });
        c.restore();
      });
      c.restore();
    }
  }

  override lines(X: LineBatch, f: Frame) {
    const t = f.t, T = this.T;
    const [sx, sy] = this.wheel.chartToScreen(-0.06, -0.5);
    sparks(X, t, T.stamp!, sx, sy, lin(VERM, 1), { n: 40, spread: 0.5, fall: 400, seed: 7 });   // ink spatter where the stamp lands
    const [hx, hy] = this.wheel.chartToScreen(0, 0, 0.02);
    sparks(X, t, T.home!, hx, hy, lin(BRASS, 1), { n: 34, spread: 0.4, fall: 300, seed: 11 });
  }

  override post(f: Frame): PostOverrides {
    const k = this.kickAt(f.t);
    return { bloom: 0.3, bloomThreshold: 0.95, grain: 0.05, vignette: 0.42, halation: 0.1, ca: 0.6, zoom: 1 + k.z, flash: k.f, shake: [k.sx, k.sy] };
  }
}
