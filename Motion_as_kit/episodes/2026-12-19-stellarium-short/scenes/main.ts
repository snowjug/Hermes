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
const RAMP_A = 0.45, RAMP_B = 1.5;                  // the pole's velocity ramps (s): a quick departure (the hook shows the claim as it is said), a long settle into 14,000; sfx_cues.py time_at_years uses the same
const CREEP = 260;                                  // years the parked arm drifts on between 14,000 and the full circle (the counter keeps 14,000)
const TOP_Y = 280;                                  // the top slot: odometer plate -> catch tag -> title plate (the ILLUSTRATION tag ends at y 230)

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
const smooth = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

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
  plan = [[3, 3, 1, 1, 3, 3], [2, 2, 2, 3, 2, 3, 1, 3, 3], [3, 2, 3, 3, 3, 3], [2, 2, 2, 3, 2, 3], [3, 2, 2, 3, 2]];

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
    this.take('The catch', ['catch', 'drifting', 'stars', 'wobble']);
    this.take('Full video', ['full', 'video', 'channel', 'subscribe', 'new', 'every', 'day']);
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
    T.sub0 = s('subscribe') - 0.34;                 // the kit's subscribe card starts here (its click lands on the word); it is drawn from sub0 + 0.15, when its own alpha ramp is over
    T.sub1 = e('day') + 0.55;
    T.title = bar(s('full', -0.3));
    T.lap0 = s('once') - 0.04; T.lap1 = e('years') + 0.05;   // the comet runs once round the circle over "once every 26,000 years"
    T.ctr0 = 0.35; T.ctr1 = T.n47 - 0.12;           // the odometer ('+0') is on from the first beat of the hook (the poster gets a timer) and hands over to the 47-degree plate: one big numeral at a time
    this.chunks = makeChunks(this.ctx.lyrics.lines, E, { fam: SERIF, size: 60, maxW: 780, maxWords: 3, upper: true, plan: this.plan, gap: 30, tracking: 3, hold: 0.45 });

    // ---- the star labels: lit as the pole nears them (the closest pass of the simplified model); Polaris is labelled at the start, on the word "Polaris" and again for the measurement
    const names: [string, string, number][] = [['11767', 'POLARIS', 1], ['116727', 'ERRAI', -1], ['105199', 'ALDERAMIN', 1], ['102098', 'DENEB', 1], ['91262', 'VEGA', -1]];
    for (const [hip, name, side] of names) {
      const n = this.chart.named[hip]!;
      const [x, y] = projectRaDec(n.ra, n.dec);
      const wins: [number, number][] = [];
      if (hip === '11767') { wins.push([-0.9, this.T.go + 0.3]); wins.push([s('polaris', -0.1), e('behind')]); wins.push([T.measure0 + 0.5, T.stamp - 0.6]); wins.push([T.home, E + 1]); }   // open at frame 0 and again from the eye's landing on: the loop has no pop
      else {
        const pass = closestPass(radec(n.ra, n.dec), 0, 14000, 10), a0 = this.timeAtYears(pass.t - 650);
        wins.push([a0, hip === '105199' ? this.timeAtYears(pass.t) + 0.5 : a0 + 2.0]);   // Alderamin's plate leaves soon after the pass: the eye climbs through the star's spot
      }
      this.labels.push({ hip, name, x, y, wins, side: side as 1 | -1, dy: hip === '102098' || hip === '105199' ? 200 : hip === '116727' ? 20 : 0 });
    }

    // ---- the camera: key poses on the bars; the last repeats the first so the loop is seamless (see spline)
    const K = (t: number, az: number, el: number, dist: number, tx: number, ty: number, tz: number, fov: number, roll = 0): Key => ({ t, az, el, dist, tx, ty, tz, fov, roll });
    this.keys = [
      K(0, -14, 36, 2.6, 0.02, 0.1, 0.01, 24, -0.6),           // macro on the eye ring (the far rim sits above the tag zone; 36 degrees so the near rim of the ring does not cover Polaris)
      K(down[1]!, -8, 50, 6.4, 0.04, 0.1, -0.1, 31, 0.5),      // the reveal: the whole wheel ("Stellarium, a free app")
      K(down[2]!, -2, 54, 4.6, 0.06, 0.1, -0.3, 30, 0),        // in on the precession circle
      K(down[4]!, 16, 46, 3.7, 0.05, 0.1, -0.3, 29, -1.2),     // "Slide the clock forward": the camera swings low and wide on the bar line (a pattern interrupt)
      K(down[6]!, 2, 66, 4.3, 0.03, 0.1, -0.42, 30, 0),
      K(down[8]!, -6, 64, 4.1, 0.0, 0.1, -0.44, 30, 0.3),      // high, but not top-down, for the measurement: the brass arm keeps a glint
      K(down[9]!, -9, 54, 4.7, -0.02, 0.1, 0.12, 29, -0.4),    // lower angle on the stamp
      K(down[10]!, -6, 52, 4.6, -0.02, 0.1, 0.06, 29, -0.3),   // a slow drift while the catch is explained (the eye must stay clear of the tag slot above, the stamp of the caption below)
      K(down[11]!, 8, 48, 6.6, 0.0, 0.1, -0.1, 31, 0.3),       // pull back for the end card
      K(E - 1.7, 4, 40, 4.4, 0.0, 0.1, -0.12, 27, 0),
      K(E, -14, 36, 2.6, 0.02, 0.1, 0.01, 24, -0.6),
    ];

    // ---- camera kicks (zoom, flash, shake) on the landings; the flash is additive in linear light (0.014 = +31 sRGB levels on a dark plate = a grey ghost for 2-3 frames), so the big impacts carry <= 0.008 and the small kicks are zoom + shake only
    const KK = (t: number, z: number, f = 0, sh = 0) => this.kicks.push({ t, z, f, s: sh });
    KK(-0.04, 0.014, 0, 4);   // the wheel is set down on the desk with the thump at frame 0 (a visual partner for the sound; the loop restarts on it)
    KK(T.go, 0.008, 0.002); KK(down[2]!, 0.008, 0.002, 2); KK(down[4]!, 0.012, 0.002, 2); KK(T.land14, 0.012, 0.006); KK(T.n47, 0.016, 0.006, 3); KK(T.stamp, 0.03, 0.01, 9); KK(T.title, 0.01, 0.003, 2); KK(T.home, 0.014, 0.005, 2);
  }

  // ------------------------------------------------------------------ the pole's years, the ink's tail
  /** the odometer's number (and the label windows): the clean trapezoid to 14,000, then the full circle */
  yearsAt(t: number) {
    const T = this.T;
    if (t < T.wob0! - 0.05) return trap(t, T.go!, T.land14!, 14000, RAMP_A, RAMP_B);
    return 14000 + trap(t, T.wob0!, T.home!, PERIOD - 14000, 1.5, 1.6);
  }
  /** the arm's years: the number plus a landing settle (240 years, 0.5 s period = about 12 px, dead in a second) and a slow creep while it is parked, so the hero never rests; the counter keeps the clean number */
  armAt(t: number) {
    const T = this.T;
    if (t < T.land14!) return this.yearsAt(t);
    const d = t - T.land14!, settle = 240 * Math.exp(-d / 0.3) * Math.sin((TAU * d) / 0.5);
    if (t < T.wob0! - 0.05) return 14000 + settle + CREEP * ease.inOutQuad(clamp(d / (T.wob0! - T.land14!)));
    return 14000 + CREEP + trap(t, T.wob0!, T.home!, PERIOD - 14000 - CREEP, 1.5, 1.6);
  }
  tailAt(t: number) {
    const T = this.T, a = T.wob0! + 1.0, b = T.home!;
    return t <= a ? 0 : PERIOD * ease.inOutCubic(clamp((t - a) / (b - a)));
  }
  timeAtYears(y: number) {
    const T = this.T;
    let lo = T.go!, hi = T.land14!;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (trap(m, T.go!, T.land14!, 14000, RAMP_A, RAMP_B) < y) lo = m; else hi = m; }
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
    const y = this.armAt(t), tail = this.tailAt(t);
    // the eye sits exactly on Polaris for the hook and again at the landing (today's pole star IS the pole to the eye: 0.74 deg of the model's J2000 pole is 20 px); the offset eases away as the pole leaves
    const pl = this.polarisPos(), ow = 1 - smooth(T.go!, T.go! + 1.4, t) + smooth(T.home! - 1.6, T.home!, t);
    const off: [number, number] = [pl[0] * ow, pl[1] * ow];
    w.setPole(y, tail, y, 1, off);
    // the parked eye breathes on the beat while the guide's numbers are spoken and the stamp comes down: the hero never rests (a pulse with a 0.12 s half-life; the ring swells 7 %, its halo 30 %)
    let p = 0;
    if (t > T.land14! + 0.1 && t < T.wob0! - 0.3) for (const b of this.bs) { const d = t - b; if (d >= 0 && d < 0.5) p += Math.pow(0.5, d / 0.12); }
    p = Math.min(1, p);
    w.eye.scale.setScalar(1 + 0.07 * p); w.halo.scale.setScalar(1 + 0.3 * p);
    // Polaris is a star of its own: it shines under the eye and keeps a warm glow (60 %) once the eye has left it, until the arm comes home
    const pg = 0.6 + 0.4 * (1 - smooth(T.go!, T.go! + 0.6, t)) + 0.4 * smooth(T.home! - 1.5, T.home!, t);
    w.setPolGlow(this.polarisPos(), Math.min(1, pg), 1 + 0.1 * Math.sin((TAU * 27 * t) / this.E));
    w.focusOnEye(cp.dist);
    w.setRing(y);
    // the comet: once round the circle over "once every twenty-six thousand years"
    const lapK = clamp((t - T.lap0!) / (T.lap1! - T.lap0!)), lapOn = t >= T.lap0! && t <= T.lap1! + 0.9;
    w.setGlint(this.yearsAt(T.lap0!) + PERIOD * ease.inOutCubic(lapK), 8000, lapOn ? clamp((T.lap1! + 0.9 - t) / 0.9) : 0);
    // the guide circle brightens while the voice says "a circle" and again on "Earth's wobble"
    const circ = Math.max(win(t, this.s('circle') - 0.1, this.e('circle') + 1.0, 0.2, 0.7), win(t, T.wob0! - 0.1, T.wob0! + 1.4, 0.15, 0.9));
    w.setGuide(0.38 * circ);
    // the dimension line: Polaris to the pole of date; on "47" a brass glow runs along it from Polaris to the pole
    const pol = this.polarisPos(), pp = polePos(14000);
    const mk = clamp((t - T.measure0!) / (T.n47! - T.measure0! - 0.1)), dimA = win(t, T.measure0!, T.stamp! - 0.5, 0.2, 0.25);
    const hotK = ease.outCubic(clamp((t - T.n47!) / 0.4)), hotA = t < T.n47! ? 0 : 1 - clamp((t - T.n47! - 0.45) / 0.55);
    w.setDim(pol, pp, DIM_OFF, ease.inOutCubic(mk), dimA, hotK, hotA);
    // the stamp comes down on the chart and prints
    const st = t - (T.stamp! - 0.34), sk = clamp(st / 0.34), stH = (1 - ease.inQuad(sk)) * 0.36;
    const hit = t >= T.stamp!, dry = hit ? 0.85 + 0.15 * clamp((t - T.stamp!) / 0.4) : 1;   // the ink takes about 0.4 s to dry to full strength
    const stA = clamp(st / 0.05) * clamp((T.wob0! + 0.2 - t) / 0.5) * dry;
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
    c.strokeStyle = o.line ?? rgb(BRASS, 0.6); c.lineWidth = o.lw ?? 2.4; rr(c, x + 1, y + 1, w - 2, h - 2, r - 1); c.stroke();
    c.restore();
  }
  override draw(c: C, f: Frame) {
    const t = f.t;
    this.tags(c, t);
    this.starLabels(c, t);
    this.poleTag(c, t);
    this.counter(c, t);
    this.dimension(c, t);
    this.featurePlate(c, t);
    this.nameSub(c, t);
    this.closurePulse(c, t);
    this.titlePlate(c, t);
    this.catchTags(c, t);
  }

  /** ILLUSTRATION: always on, top left, one line (the poster frame's quietest corner); the model and the catalogue are credited on the chart's margin and in the description */
  tags(c: C, t: number) {
    const s1 = 'ILLUSTRATION', s2 = ' · NOT STELLARIUM FOOTAGE', size = 28, w1 = measure(s1, MONO_B, size, 5), w2 = measure(s2, MONO, size, 1.5);
    const w = w1 + w2 + 38;
    this.plate(c, 45, 128, w, 62, { r: 12, line: rgb(BONE, 0.7 - 0.15 * clamp((t - 3) / 1)) });
    lab(c, s1, 45 + 19, 128 + 40, size, MONO_B, BRASS, { sp: 5 });
    lab(c, s2, 45 + 19 + w1, 128 + 40, size, MONO, rgb(BONE, 0.95), { sp: 1.5 });
  }

  starLabels(c: C, t: number) {
    const wh = this.wheel, T = this.T;
    // the pin: a brass ring that stays on Polaris while the vermilion eye leaves it (what the pole leaves behind); the labels open on top of it
    const P = this.labels[0]!, p0 = T.go! + 0.3, p1 = T.stamp! - 0.6;
    if (t >= p0 && t <= p1 + 0.2) {
      const [sx, sy] = wh.chartToScreen(P.x, P.y), r = 22 * (1 - ease.inCubic(clamp((t - p1) / 0.2)));
      c.save(); c.strokeStyle = rgb(BRASS, 0.9); c.lineWidth = 2.6; c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.stroke(); c.restore();
    }
    for (const L of this.labels) {
      const win_ = L.wins.find(([a, b]) => t >= a && t <= b + 0.2);
      if (!win_) continue;
      const [t0, t1] = win_;
      const xk = clamp((t - t1) / 0.18);                              // the exit: the plate and its leader pull back into the star
      const [sx, sy] = wh.chartToScreen(L.x, L.y);
      const age = t - t0, lit = clamp(age / 0.9);
      c.save();
      const r = 22 + 22 * Math.pow(0.5, age / 0.18) + 3 * Math.sin((TAU * 27 * t) / this.E);   // the star ring opens like an iris, then shimmers (periodic, so the loop seam matches)
      c.strokeStyle = rgb(BRASS, 0.95); c.lineWidth = 2.6; c.beginPath(); c.arc(sx, sy, r * (1 - ease.inCubic(xk)), 0, TAU); c.stroke();
      const size = 34, tw = measure(L.name, SERIF, size, 4) + 44, th = 58, dir = L.side;
      let tx = sx + dir * (tw / 2 + 62), ty = sy - 80 + L.dy;
      tx = clamp(tx, 45 + tw / 2, 900 - tw / 2); ty = clamp(ty, TOP_Y + 260, 1300);   // below the odometer plate
      const k = ob(clamp(age / 0.3)) * (1 - ease.inCubic(xk)), ex = tx - dir * (tw / 2), ey = ty;   // plates pop in and out by scale only (an alpha fade of a dark plate over bright paper reads as a grey ghost)
      c.strokeStyle = rgb(BONE, 0.85); c.lineWidth = 2.4; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + (ex - sx) * k, sy + (ey - sy) * k); c.stroke();
      c.translate(tx, ty); c.scale(k, k);
      this.plate(c, -tw / 2, -th / 2, tw, th, { r: 12, line: rgb(lit > 0.5 ? BRASS : ASH, 0.9) });
      lab(c, L.name, 0, size * 0.34, size, SERIF, BONE, { align: 'center', sp: 4 });
      c.restore();
    }
  }

  /** "CELESTIAL POLE" (the guide's term) rides with the vermilion eye for 0.9 s when the drift starts and again on the word "pole" (it is gone before the first star label opens) */
  poleTag(c: C, t: number) {
    const t0 = [this.T.go! + 0.4, this.s('pole') - 0.05].find((a) => t >= a && t <= a + 1.1);
    if (t0 === undefined) return;
    const t1 = t0 + 0.9, age = t - t0, xk = clamp((t - t1) / 0.18), k = ob(clamp(age / 0.25)) * (1 - ease.inCubic(xk));
    const [x, y] = polePos(this.yearsAt(t));
    const [sx, sy] = this.wheel.chartToScreen(x, y, 0.03);
    const size = 32, s = 'CELESTIAL POLE', tw = measure(s, SERIF, size, 4) + 44, th = 56;
    const tx = clamp(sx - (tw / 2 + 90), 45 + tw / 2, 900 - tw / 2), ty = clamp(sy + 16, TOP_Y + 260, 1300), ex = tx + tw / 2;
    c.save();
    c.strokeStyle = rgb(VERM, 0.95); c.lineWidth = 2.6; c.beginPath(); c.moveTo(sx - 34, sy); c.lineTo(sx - 34 + (ex - sx + 34) * k, sy + (ty - sy) * k); c.stroke();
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
    const xk = clamp((t - t1) / 0.18), a = 1, sc = ob(clamp((t - t0) / 0.3)) * (1 - ease.inCubic(xk));
    const slide = (1 - ease.outCubic(clamp((t - t0) / 0.45))) * 40;     // rises into the slot from below (it never crosses the ILLUSTRATION tag above)
    // the reels dwell, then roll over the second half of the thousand: slow enough (~25 px a frame at the peak) for the 4 sub-frames to blend into a streak
    const V = this.yearsAt(t) / 1000, fl = Math.floor(V), fr = V - fl, roll = ease.inOutCubic(clamp((fr - 0.5) / 0.5));
    const size = 150, rowH = size * 1.08, cw = 84;                      // the next row stays out of the window while a digit is settled (no ghost digits under it)
    const trail = ease.inOutCubic(clamp((V - 0.85) / 0.15));            // the comma and the three zeros arrive as the drum shows its first thousand
    const blank4 = fl < 9 ? 1 : fl === 9 ? 1 - roll : 0;               // the ten-thousands drum stays blank until the thousands carry over
    const plusW = 70, d4W = (1 - blank4) * cw, trailW = (30 + 3 * cw) * trail, groupW = plusW + d4W + cw + trailW;
    const pw = 616, ph = 226, px = SCX - pw / 2, py = TOP_Y + slide;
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
    g.addColorStop(0, 'rgba(9,12,28,0.95)'); g.addColorStop(0.1, 'rgba(9,12,28,0)'); g.addColorStop(0.7, 'rgba(9,12,28,0)'); g.addColorStop(1, 'rgba(9,12,28,1)');
    c.fillStyle = g; c.fillRect(px + 18, wy0, pw - 36, wy1 - wy0);
    c.restore();
    c.restore();
  }

  /** the dimension: a plate that interrupts the dimension line like drafting text; it starts as the guide's citation (on the word "guide") and opens into NEARLY 47° on the bar line */
  dimension(c: C, t: number) {
    const T = this.T, d0 = this.s('guide') - 0.05;
    if (t < d0 || t > T.stamp! - 0.45) return;
    const a = t >= d0 ? 1 : 0, xk = clamp((t - (T.stamp! - 0.66)) / 0.16), sIn = ob(clamp((t - d0) / 0.25));   // pops by scale only (an alpha ramp makes the first frames a grey ghost)
    const pol = this.polarisPos(), pp = polePos(14000), wh = this.wheel;
    const { a2, b2 } = wh.dimPoints(pol, pp, DIM_OFF);
    const [x0, y0] = wh.chartToScreen(a2[0], a2[1], 0.004), [x1, y1] = wh.chartToScreen(b2[0], b2[1], 0.004);
    const k = clamp((t - (T.n47! - 0.05)) / 0.3), ko = ob(k);
    const big = t >= T.n47! ? ob(clamp((t - T.n47!) / 0.3)) : 0;                  // on "47" the plate grows by a third: the payoff is the biggest thing on screen
    const pop = (1 + 0.35 * big) * sIn * (1 - ease.inCubic(xk));
    const w = 300, h = 66 + 170 * ko, hw = (w * (1 + 0.35 * big)) / 2;
    const mx = clamp((x0 + x1) / 2, 45 + hw, 900 - hw), my = (y0 + y1) / 2;   // the plate sits on the dimension line's middle but never leaves the safe area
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
    const T = this.T, t0 = T.title!, t1 = T.sub0! + 0.2;   // the plate hands over to the subscribe card (drawn from sub0 + 0.15): the end card never stacks more than three plates for long
    if (t < t0 || t > t1 + 0.2) return;
    const a = 1, so = ob(clamp((t - t0) / 0.22)) * (1 - ease.inCubic(clamp((t - t1) / 0.18))), name = 'STELLARIUM', size = 104;   // pops in and out, opaque (see counter)
    const pw = 780, ph = 236, px = SCX - pw / 2, py = TOP_Y + 4;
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
    c.globalAlpha = a * clamp((t - t0 - 0.2) / 0.15);
    lab(c, 'FREE PLANETARIUM · OPEN SOURCE', SCX, py + ph - 38, 30, MONO_B, BRASS, { align: 'center', sp: 3 });   // what it is (README: "a free open source planetarium for your computer"); the licence stays in the description
    c.restore();
  }

  /** what it is, said before it is shown: a small plate over the first caption words ("Stellarium, a free app, shows you why") */
  nameSub(c: C, t: number) {
    const t0 = this.s('stellarium') - 0.05, t1 = this.e('why') + 0.1;
    if (t < t0 || t > t1 + 0.2) return;
    const sc = ob(clamp((t - t0) / 0.22)) * (1 - ease.inCubic(clamp((t - t1) / 0.18))), s = 'FREE PLANETARIUM FOR YOUR COMPUTER', size = 28;
    const pw = measure(s, MONO_B, size, 2) + 52, ph = 58, py = 1292;
    c.save(); c.translate(SCX, py + ph / 2); c.scale(sc, sc); c.translate(-SCX, -(py + ph / 2));
    this.plate(c, SCX - pw / 2, py, pw, ph, { r: 12 });
    lab(c, s, SCX, py + 38, size, MONO_B, BONE, { align: 'center', sp: 2 });
    c.restore();
  }

  /** the tool itself, in the guide's words (View menu F4, tab Markings, Precession Circles): it pops in on "circle" and its box is ticked while the guide circle lights */
  featurePlate(c: C, t: number) {
    const t0 = this.s('circle') - 0.12, t1 = t0 + 1.3;
    if (t < t0 || t > t1 + 0.2) return;
    const sc = ob(clamp((t - t0) / 0.22)) * (1 - ease.inCubic(clamp((t - t1) / 0.18)));
    const pw = 650, ph = 112, px = SCX - pw / 2, py = 1232;
    c.save(); c.translate(SCX, py + ph / 2); c.scale(sc, sc); c.translate(-SCX, -(py + ph / 2));
    this.plate(c, px, py, pw, ph, { r: 16 });
    const f1 = 'STELLARIUM', f2 = 'VIEW MENU (F4)', w1 = measure(f1, SERIF, 32, 5), w2 = measure(f2, MONO, 26, 1.5), gap = 22;
    let x = SCX - (w1 + gap + w2) / 2;
    lab(c, f1, x, py + 42, 32, SERIF, BRASS, { sp: 5 }); x += w1 + gap;
    lab(c, f2, x, py + 41, 26, MONO, rgb(BONE, 0.9), { sp: 1.5 });
    const g1 = 'MARKINGS >', g2 = 'PRECESSION CIRCLES', gw1 = measure(g1, MONO_B, 26, 1.5), gw2 = measure(g2, MONO_B, 26, 1.5), bx = 26, gp = 16;
    x = SCX - (gw1 + gp + bx + gp + gw2) / 2;
    const ly = py + 90;
    lab(c, g1, x, ly, 26, MONO_B, rgb(BONE, 0.9), { sp: 1.5 }); x += gw1 + gp;
    c.strokeStyle = rgb(BRASS, 0.95); c.lineWidth = 3; rr(c, x, ly - bx + 2, bx, bx, 5); c.stroke();
    const ck = clamp((t - (this.s('circle') + 0.1)) / 0.16);   // the box is ticked as "circle" is said
    if (ck > 0) {
      c.fillStyle = rgb(BRASS, 0.3 * ck); rr(c, x, ly - bx + 2, bx, bx, 5); c.fill();
      c.strokeStyle = rgb(BONE, 1); c.lineWidth = 4.2; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
      const p0: [number, number] = [x + 5, ly - 11], p1: [number, number] = [x + 11, ly - 4], p2: [number, number] = [x + 21, ly - 19];
      c.moveTo(p0[0], p0[1]);
      if (ck < 0.4) { const u = ck / 0.4; c.lineTo(p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u); }
      else { const u = (ck - 0.4) / 0.6; c.lineTo(p1[0], p1[1]); c.lineTo(p1[0] + (p2[0] - p1[0]) * u, p1[1] + (p2[1] - p1[1]) * u); }
      c.stroke();
    }
    x += bx + gp;
    lab(c, g2, x, ly, 26, MONO_B, rgb(BONE, 0.95), { sp: 1.5 });
    c.restore();
  }

  /** when the comet closes its lap on the circle's start (year 0 = 25,772), the closure tick pulses once */
  closurePulse(c: C, t: number) {
    const t0 = this.T.lap1! - 0.05, d = t - t0;
    if (d < 0 || d > 0.55) return;
    const [x, y] = polePos(0), [sx, sy] = this.wheel.chartToScreen(x, y, 0.01), k = ease.outCubic(d / 0.55);
    c.save(); c.strokeStyle = rgb(VERM, 0.9 * (1 - k)); c.lineWidth = 4 * (1 - k) + 1.2; c.beginPath(); c.arc(sx, sy, 16 + 56 * k, 0, TAU); c.stroke(); c.restore();
  }

  catchTags(c: C, t: number) {
    const T = this.T, t0 = T.stamp! + 0.25, t1 = T.wob0! + 0.2, t3 = this.s('drifting') - 0.1;
    if (t < t0 || t > t1 + 0.2) return;
    const a = 1, sc = ob(clamp((t - t0) / 0.22)) * (1 - ease.inCubic(clamp((t - t1) / 0.18)));   // pops in and out, opaque
    const s1 = 'GUIDE · APPENDIX F.1', s2 = 'ONLY STAR MOTION + EARTH\'S WOBBLE', s3 = 'MOON + PLANETS: NOT MADE FOR THIS RANGE', size = 28;
    const k3 = ob(clamp((t - t3) / 0.2)), w2 = Math.max(measure(s2, MONO_B, size, 1.5), k3 > 0.01 ? measure(s3, MONO_B, size, 1.5) : 0) + 40, ph = 100 + 40 * k3;
    c.save(); c.globalAlpha = a;
    c.translate(SCX, TOP_Y + 50); c.scale(sc, sc); c.translate(-SCX, -(TOP_Y + 50));
    this.plate(c, SCX - w2 / 2, TOP_Y, w2, ph, { r: 14, line: rgb(VERM, 0.95) });
    lab(c, s1, SCX, TOP_Y + 38, size, MONO, BRASS, { align: 'center', sp: 2 });
    lab(c, s2, SCX, TOP_Y + 78, size, MONO_B, BONE, { align: 'center', sp: 1.5 });
    if (k3 > 0.05) { c.globalAlpha = a * clamp(k3 * 1.4); lab(c, s3, SCX, TOP_Y + 118, size, MONO_B, '#F2806A', { align: 'center', sp: 1.5 }); }   // what does not work (the guide: all other components were not made for this range)
    c.restore();
  }

  // ------------------------------------------------------------------ captions + subscribe (flat, on top)
  override top(c: C, f: Frame) {
    const t = f.t, T = this.T;
    this.captions(c, t);
    // the kit's subscribe card runs from sub0; it is drawn from sub0 + 0.15 (past its own alpha ramp) and pops in and out by scale: a translucent dark card over bright paper reads as a grey ghost
    const show0 = T.sub0! + 0.15, so = ob(clamp((t - show0) / 0.2)) * (1 - ease.inCubic(clamp((t - T.sub1!) / 0.2)));
    if (t >= show0 && so > 0.01) subscribe(c, t, T.sub0!, T.sub1! + 100, { x: SCX, y: 1176, s: 0.94 * so, dark: true });
  }
  captions(c: C, t: number) {
    const CH = this.chunks;
    for (let ci = 0; ci < CH.length; ci++) {
      const ch = CH[ci]!, nx = CH[ci + 1], pv = CH[ci - 1];
      const t0 = ci === 0 ? -1.0 : ch.start - 0.1, t1 = nx ? Math.min(ch.end + 0.05, nx.start - 0.1) : ch.end + 0.05;   // each plate is cut by the next one (no cross-fade of two dark plates over the paper)
      if (t < t0 || t >= t1) continue;
      // one plate, many words: between contiguous chunks it stays and its width eases (0.12 s); after a pause it pops in
      const contig = !!pv && pv.end + 0.05 >= t0 - 1e-6;
      const size = ch.size, pad = 34, h = 112, wCur = ch.width + pad * 2, wPrev = pv ? pv.width + pad * 2 : wCur;
      const w = contig ? wPrev + (wCur - wPrev) * ease.outCubic(clamp((t - t0) / 0.12)) : wCur;
      const x0 = SCX - ch.width / 2, y = CAP_Y, top = y - 78;
      const inK = clamp((t - t0) / 0.14), pop = contig ? 0 : ci < 3 ? 0.08 : 0.05, sc0 = 1 - pop + pop * ease.outBack(inK);
      const rise = contig ? 0 : (1 - ease.outCubic(clamp((t - t0) / 0.16))) * 34;   // a fresh plate (after a pause) rises its own height into the slot while the plate stays opaque: no empty bar with letters sliding in
      c.save();
      c.translate(SCX, top + h / 2 + rise); c.scale(sc0, sc0); c.translate(-SCX, -(top + h / 2));
      this.plate(c, SCX - w / 2, top, w, h, { r: 16, line: rgb(BRASS, 0.55), lw: 2 });
      // a star above each word, joined as the words are said (inside the plate, clear of the border and of the cap tops)
      const stars: [number, number, boolean][] = ch.words.map((wd, i) => [x0 + ch.xs[i]! + ch.ws[i]! / 2, top + 22, t >= wd.start - 0.03]);
      c.strokeStyle = rgb(BRASS, 0.75); c.lineWidth = 2;
      for (let i = 1; i < stars.length; i++) if (stars[i]![2]) { c.beginPath(); c.moveTo(stars[i - 1]![0], stars[i - 1]![1]); c.lineTo(stars[i]![0], stars[i]![1]); c.stroke(); }
      for (const [sx, sy, on] of stars) {
        c.fillStyle = on ? BRASS : rgb(BONE, 0.35); c.beginPath(); c.arc(sx, sy, on ? 5 : 3.6, 0, TAU); c.fill();
        if (on) { c.strokeStyle = rgb(BRASS, 0.5); c.lineWidth = 1.6; c.beginPath(); c.arc(sx, sy, 9, 0, TAU); c.stroke(); }
      }
      // the letters rise from under the plate's lower edge (clipped to the plate), one after the other across the chunk; the spoken word turns brass and swells
      c.save(); rr(c, SCX - w / 2 + 3, top + 3, w - 6, h - 6, 13); c.clip();
      const cum: number[] = []; let acc = 0; for (const tx of ch.texts) { cum.push(acc); acc += Array.from(tx).length; }
      const step = Math.min(0.014, 0.22 / Math.max(1, acc));
      ch.words.forEach((wd, i) => {
        const next = ch.words[i + 1]?.start ?? ch.end, on = t >= wd.start - 0.03 && t < next - 0.03, past = t >= next - 0.03;
        const chars = Array.from(ch.texts[i]!), wx = x0 + ch.xs[i]!, wwid = ch.ws[i]!;
        const adv = chars.map((q) => measure(q, SERIF, size, 0)), wordW = adv.reduce((p, q) => p + q, 0) + 3 * (chars.length - 1);
        c.font = font(SERIF, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        const sc = on ? punch(t, wd.start - 0.03, 0.07, 0.08) : 1;
        c.save(); c.translate(wx + wwid / 2, y); c.scale(sc, sc);
        let lx = -wordW / 2;
        chars.forEach((chr, li) => {
          // letters rise from under the plate's lower edge, but only while the plate is already filled with the previous words: a fresh plate (first chunk after a pause) shows its letters at once
          const k = contig ? ob(clamp((t - t0 - 0.02 - (cum[i]! + li) * step) / 0.22)) : ob(clamp((t - t0 + 0.02 + 0.1 - (cum[i]! + li) * step * 0.4) / 0.12));
          c.fillStyle = on ? BRASS : past ? BONE : rgb(BONE, ci === 0 ? 0.9 : 0.55);   // the first chunk is lit from frame 0 (the poster frame of the Short)
          c.fillText(chr, lx, (1 - k) * (contig ? 34 : 12)); lx += adv[li]! + 3;
        });
        c.restore();
      });
      c.restore();
      c.restore();
    }
  }

  override lines(X: LineBatch, f: Frame) {
    const t = f.t, T = this.T;
    const [sx, sy] = this.wheel.chartToScreen(-0.06, -0.5);
    sparks(X, t, T.stamp!, sx, sy, lin(VERM, 1), { n: 40, spread: 0.5, fall: 400, seed: 7 });   // ink spatter where the stamp lands
    const [hx, hy] = this.wheel.chartToScreen(...this.polarisPos(), 0.02);
    sparks(X, t, T.home!, hx, hy, lin(BRASS, 1), { n: 34, spread: 0.4, fall: 300, seed: 11 });
  }

  override post(f: Frame): PostOverrides {
    const k = this.kickAt(f.t);
    // a high threshold with a narrow knee: only the hot highlights (the eye's glow, the comet, the lamp on the brass) bloom. With the kit's default knee the bright paper blooms into the dark plates over it and lifts them to a see-through grey.
    return { bloom: 0.3, bloomThreshold: 1.0, bloomKnee: 0.12, grain: 0.07, vignette: 0.42, halation: 0.05, ca: 0.6, zoom: 1 + k.z, flash: k.f, shake: [k.sx, k.sy] };
  }
}
