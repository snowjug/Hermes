// The Liquid Glass UI Short (1080x1920, theme aurora): the glass kit on a phone-sized stage over an aurora wallpaper. ILLUSTRATION: everything is recreated
// from the docs' descriptions (liquidglass.onemorethink.dev, README), not the project's own footage. One idea: glass bends what is behind it.
//   A  0.0  the action button: the arrow is a separate droplet; press, it melts into the body, Deploying -> Deployed; Start over: it splits off again;
//           a slow macro of the melt on "Press it, and it flows into the button", held through the music's drop (6.52) and snapped out on it
//   B  7.3  "That's Liquid Glass UI: twenty free React components": a wall of the 20 verbs pops in (the counter lands on 20 on "twenty"), a light wave = "drawn in WebGL"
//   C 11.3  tabs: the selection travels as a lens that bends the labels it passes; the figure is a drum the lens turns
//   D 15.2  slide to confirm: a glass bead; confirm; let go early and it springs back
//   E 19.2  the catch card (frosted glass over saturated pills, as in the docs' Card demo): React 19 + Tailwind v4, UI SDK beta, one maintainer
//   F 25.2  the page scrolls back to the button (a copy of beat A in the same world), subscribe card; G: "Watch it melt again": the pointer clicks "Start over", the droplet splits off, last frame = first frame.
// The page is one tall world (beats 1080 px apart, the camera scrolls); wallpaper, grid, ticker and every idle wobble are periodic in the clip length, so it loops.
import * as THREE from 'three';
import { W, H, makeRT } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { font, measure } from '@engine/type';
import { Stage, CpuLayer } from '@kit/_stage';
import { Wallpaper, GlassKit, type GlassShape } from '@ep/glassfx';
import { subShape, subDraw } from '@ep/subglass';
import { clamp, ease, keys, TAU, sstep, io, pulse, pointer, MONO, MONOB, rr, L, type C, type Key } from '@ep/ui';
import { ActionBtn, toScreen, camT, sx, sy, type Cam, type Cyc } from '@ep/parts';
import { Tabs, Slide } from '@ep/parts2';
import { Wall, CatchCard, Caps } from '@ep/parts3';

const SP = 1080;
const Y = (i: number) => 800 + SP * i;
/** the subscribe card (screen space) */
const SUB = { x: 482, y: 1100, s: 0.95 };
type P3 = [number, number, number];

/** a smooth path through (t, x, y) waypoints (Hermite with finite-difference tangents: no stops at the knots unless the points repeat) */
function spl(t: number, p: P3[]): [number, number] {
  const n = p.length;
  if (t <= p[0]![0]) return [p[0]![1], p[0]![2]];
  if (t >= p[n - 1]![0]) return [p[n - 1]![1], p[n - 1]![2]];
  let i = 0;
  while (p[i + 1]![0] < t) i++;
  const a = p[i]!, b = p[i + 1]!, h = b[0] - a[0], u = (t - a[0]) / h;
  const tan = (k: number): [number, number] => {
    const k0 = Math.max(0, k - 1), k1 = Math.min(n - 1, k + 1), dt = p[k1]![0] - p[k0]![0];
    return [(p[k1]![1] - p[k0]![1]) / dt, (p[k1]![2] - p[k0]![2]) / dt];
  };
  const ma = tan(i), mb = tan(i + 1);
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
  return [h00 * a[1] + h10 * h * ma[0] + h01 * b[1] + h11 * h * mb[0], h00 * a[2] + h10 * h * ma[1] + h01 * b[2] + h11 * h * mb[1]];
}

const GEO_KEYS = new Set(['w', 'h', 'r', 'bezel', 'thick', 'shadowBlur', 'shadowDy']);
/** two glass shapes blended: the position by `wp`, the size and the bezel by `u`, the material (tint, rim, dispersion, glow) by the faster `um` (a half-way pill would be milky grey) */
function mixShape(A: GlassShape, B: GlassShape, u: number, wp: number, um: number): GlassShape {
  const a = A as unknown as Record<string, unknown>, b = B as unknown as Record<string, unknown>, o: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const q = k === 'x' || k === 'y' ? wp : GEO_KEYS.has(k) ? u : um, va = a[k], vb = b[k];
    if (typeof va === 'number' && typeof vb === 'number') o[k] = va + (vb - va) * q;
    else if (Array.isArray(va) && Array.isArray(vb)) o[k] = va.map((v: number, i: number) => v + ((vb[i] as number) - v) * q);
    else o[k] = vb === undefined ? va : va === undefined ? vb : q < 0.5 ? va : vb;
  }
  return o as unknown as GlassShape;
}

export default class LiquidGlassShort extends Stage {
  wall = new Wallpaper();
  glass = new GlassKit();
  back = makeRT(W, H, { depthBuffer: false });
  page = new CpuLayer();
  D = 31;
  act!: ActionBtn; tabs!: Tabs; slide!: Slide; chips!: Wall; card!: CatchCard; caps!: Caps;
  /** the window of whip 3, in which the flat pill on "Day" turns into the bead (see morphShape) */
  morphW: [number, number] = [0, 0];
  /** the centres of whips 4 and 5, where the ILLUSTRATION / SOURCE tags change hands (by time: the sub-frames of a fast whip straddle any camera-based threshold) */
  tagCut: [number, number] = [0, 0];
  camKeys: Key[] = [];
  zoomKeys: Key[] = [];
  /** the punch-in on the first press: a zoom that does not pan */
  punchKeys: Key[] = [];
  /** the windows between whips in which the camera rests (it pushes in a little and drifts on each) */
  holds: [number, number][] = [];
  /** per-whip arcs: sideways swing and a zoom change that peak mid-whip and are 0 at both ends */
  arcs: { a: number; b: number; dx: number; dz: number }[] = [];
  /** push-ins on the lens (C) and the bead (D): zoom z, following the object by the fraction f */
  dives: { i0: number; i1: number; o0: number; o1: number; z: number; f: number; x: (t: number) => number }[] = [];
  /** subscribe card window */
  subT0 = 26; subT1 = 28.2;
  /** the action button's own times (the pointer follows them) */
  PT: Record<string, number> = {};

  build() {
    const D = this.D = this.ctx.end;
    const s = (k: string, d = 0) => this.s(k, d), e = (k: string, d = 0) => this.e(k, d);
    this.take('Watch this button', ['watch', 'this', 'button', 'melt']);
    this.take('That arrow', ['arrow', 'separate', 'droplet', ['glass1', 'glass'], 'press', 'flows', 'into', ['button1', 'button']]);
    this.take('Liquid Glass', ['liquid', ['glass2', 'glass'], 'ui', 'twenty', 'free', 'react', 'components', 'drawn', 'webgl']);
    this.take('selection travels', ['selection', 'travels', 'lens', 'bends', 'each', 'label', 'passes']);
    this.take('Drag to confirm', ['drag', 'confirm', 'let', 'go', 'early', 'springs', ['back4', 'back']]);
    this.take('The catch', ['catch', ['react5', 'react'], '19', 'tailwind', '4', 'beta', 'sdk', 'behind', 'most', 'parts', 'one', 'maintainer']);
    this.take('Subscribe for', ['subscribe', 'every', 'day']);
    this.take('melt again', [['watch7', 'watch'], ['melt7', 'melt'], 'again']);
    const ls = (i: number) => this.ls(i), le = (i: number) => this.le(i);

    // ---- A: the action button
    const press1 = s('melt', -0.03), hover1 = press1 - 0.4;
    const m0a = press1 + 0.12, m1a = m0a + 0.52, pendA = m1a + 0.06, succA = pendA + 0.36;
    const resetA = s('separate', 0.3), resetEndA = s('glass1', 0.35);
    const press2 = s('press', -0.03), hover2 = press2 - 0.38;
    const m0b = press2 + 0.14, m1b = s('into', 0.42), pendB = m1b + 0.12, succB = pendB + 0.55;
    const resetC = s('melt7', -0.05);
    const cyc: Cyc[] = [
      { hover: hover1, press: press1, m0: m0a, m1: m1a, pend: pendA, succ: succA, reset: resetA, resetEnd: resetEndA },
      { hover: hover2, press: press2, m0: m0b, m1: m1b, pend: pendB, succ: succB },
      { reset: resetC, resetEnd: resetC + 0.8 },
    ];
    this.act = new ActionBtn(cyc, D);
    // the camera: a punch-in on the first press (zoom only, no pan, so the pill's ends stay inside the frame); the macro of the slow melt creeps in through the build, holds through the drop (bar line 6.52) and snaps out ON it
    this.punchKeys = [[0, 0], [press1 - 0.06, 0], [press1 + 0.16, 0.1, io], [m1a + 0.5, 0, io]];
    this.zoomKeys = [[0, 0], [s('glass1'), 0], [press2 + 0.02, 1, io], [succB - 0.03, 1.1], [succB + 0.3, 0, ease.outExpo]];

    // ---- B: the wall (the counter lands on 20 on the word "twenty")
    this.chips = new Wall(s('twenty') - 19 * 0.04, 0.04, s('drawn'), D);

    // ---- C: tabs: the selection travels as a lens (move 1 lands on "lens"), then passes the labels ("bends each label it passes")
    this.tabs = new Tabs([
      { t0: s('travels', -0.02), t1: s('lens', 0.1), from: 1, to: 3 },
      { t0: s('bends'), t1: s('bends') + 0.85, from: 3, to: 0 },
    ], 1);

    // ---- D: slide to confirm
    const a1g = s('drag', 0.06), a1d1 = s('confirm', 0.3);
    const a2g = s('let', 0.42), a2d1 = s('springs', 0.04);
    this.slide = new Slide([
      { grab: a1g, d0: a1g + 0.1, d1: a1d1, rel: a1d1 + 0.14, to: 1, sent: a1d1 + 0.05, reset: s('let', 0.04) },
      { grab: a2g, d0: a2g + 0.06, d1: a2d1, rel: a2d1 + 0.04, to: 0.52 },
    ]);

    // ---- camera: the page scrolls from beat to beat in the pauses between lines (smooth, a small wind-up, a small overshoot, then it settles)
    const sm = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
    const whip = (i: number, t0: number, t1: number): Key[] => {
      const k: Key[] = [];
      if (i > 1) k.push([t0 - 0.14, Y(i - 1)], [t0, Y(i - 1) - 14, sm]);   // a small wind-up against the direction
      else k.push([t0, Y(0)]);
      k.push([t1, Y(i) + 22, sm], [t1 + 0.28, Y(i), sm]);
      return k;
    };
    // whip 1 leaves the macro on the drop and waits for the second "Deployed" check; whip 5 starts when "maintainer" ends and lands on the downbeat and "Subscribe"
    const w1 = [succB + 0.5, succB + 1.2], w2 = [le(2) - 0.3, ls(3)], w3 = [le(3) - 0.16, ls(4) + 0.05], w4 = [le(4) + 0.35, ls(5) + 0.1], w5 = [e('maintainer'), e('maintainer', 0.7)];
    this.morphW = [w3[0]!, w3[1]!]; this.tabs.release = w3[0]!; this.tagCut = [(w4[0]! + w4[1]!) / 2, (w5[0]! + w5[1]!) / 2];
    this.camKeys = [[0, Y(0)], ...whip(1, w1[0]!, w1[1]!), ...whip(2, w2[0]!, w2[1]!), ...whip(3, w3[0]!, w3[1]!), ...whip(4, w4[0]!, w4[1]!), ...whip(5, w5[0]!, w5[1]!)];
    // each whip has its own arc (twice as deep as in v4, so that the eye can read them): 2 pulls back, 3 pushes in, 4 swings right, 5 swings left and pulls back; 1 (the drop's release) stays straight
    this.arcs = [
      { a: w2[0]!, b: w2[1]! + 0.28, dx: 0, dz: -0.09 },
      { a: w3[0]!, b: w3[1]! + 0.28, dx: 0, dz: 0.06 },
      { a: w4[0]!, b: w4[1]! + 0.28, dx: 45, dz: 0 },
      { a: w5[0]!, b: w5[1]! + 0.28, dx: -80, dz: -0.06 },
    ];
    // the holds between whips (a slow push-in and drift on each, 0 at both ends)
    this.holds = [[w1[1]! + 0.28, w2[0]! - 0.14], [w2[1]! + 0.28, w3[0]! - 0.14], [w3[1]! + 0.28, w4[0]! - 0.14], [w4[1]! + 0.28, w5[0]! - 0.14], [w5[1]! + 0.28, D]];
    // C and D are shot closer while the lens / the bead work: a push-in (and a little following) that ends before the next whip
    const m2 = this.tabs.moves[1]!;
    this.dives = [
      { i0: w2[1]! + 0.28, i1: w2[1]! + 0.71, o0: m2.t1 + 0.04, o1: w3[0]! - 0.16, z: 0.12, f: 0.17, x: (tt) => this.tabs.x(tt) },
      { i0: w3[1]!, i1: w3[1]! + 0.4, o0: w4[0]! - 0.45, o1: w4[0]! - 0.17, z: 0.16, f: 0.04, x: (tt) => this.slide.x(tt) },
    ];

    // ---- E: the catch (the card arrives with the whip; a row lands on the beat before its word; something moves on the card at least every ~1.2 s)
    this.card = new CatchCard(w4[1]! - 0.45, w5[0]! + 0.15, s('catch'), [
      { t: s('react5', -0.12), main: 'React 19 + Tailwind v4', sub: 'plus an @/ alias · README', subT: s('19', 0.35), marks: [{ s: '19', t: s('19') }, { s: 'v4', t: s('4') }] },
      { t: s('beta', -0.1), main: 'UI SDK: beta', sub: 'README: 16 of 20 need it', subT: s('sdk'), marks: [{ s: 'beta', t: s('beta') }] },
      { t: s('one', -0.1), main: 'One maintainer', sub: 'README: one person', subT: s('one'), marks: [{ s: 'maintainer', t: s('maintainer') }] },
    ]);

    // ---- F: the subscribe card (its first click lands on the word "Subscribe", it leaves before "Watch")
    this.subT0 = s('subscribe', -0.55); this.subT1 = e('day', 0.08);

    // the pointer's windows (every beat's pointer leaves before its whip and the next one comes in after it has begun; the last one comes in slowly while the card leaves)
    this.PT = { press1, press2, hover1, hover2, resetA, m1b, resetC, succB, aEnd: succB + 0.35, cA: ls(3) - 0.25, cB: w3[0]! - 0.14, dA: ls(4) - 0.55, dB: w4[0]! - 0.14, gA: resetC - 0.7 };

    // ---- captions (words per chunk, per line)
    this.caps = new Caps(this.ctx.lyrics, D, [[2, 2], [4, 2, 2, 2, 3, 3], [2, 2, 2, 2, 3], [3, 3, 2, 4], [3, 3, 4], [2, 2, 3, 3, 3, 2], [2, 3, 2], [2, 2]]);
  }

  // ------------------------------------------------------------------ camera
  camAt(t: number): Cam {
    const ph = TAU * t / this.D;
    const env = keys(t, this.zoomKeys);
    const y = keys(t, this.camKeys) + 4 * Math.sin(ph * 2 + 1.1);
    // a slow push-in and drift on every hold (0 at both ends of it, so it never fights a whip)
    let push = 0, drift = 0;
    this.holds.forEach(([a, b], i) => {
      if (t <= a || t >= b) return;
      const s2 = Math.pow(Math.sin(Math.PI * (t - a) / (b - a)), 2);
      push = Math.max(push, 0.05 * s2); drift += (i % 2 ? -22 : 22) * s2;
    });
    // every whip has its own arc
    let ax = 0, az = 0;
    for (const w of this.arcs) if (t > w.a && t < w.b) { const b2 = Math.pow(Math.sin(Math.PI * (t - w.a) / (w.b - w.a)), 2); ax += w.dx * b2; az += w.dz * b2; }
    // C and D: a push-in on the lens / the bead, following it a little
    let dz = 0, fx = 0;
    for (const d of this.dives) {
      const k = sstep(t, d.i0, d.i1) * (1 - sstep(t, d.o0, d.o1));
      if (k > 0) { dz = Math.max(dz, d.z * k); fx += d.f * (d.x(t) - 482) * k; }
    }
    return { x: 482 + (705 - 482) * env + 5 * Math.sin(ph * 3 + 0.4) + drift + ax + fx, y, z: 1 + 1.05 * env + keys(t, this.punchKeys) + push + az + dz };
  }
  /** how visible beat i is (1 when the camera rests on it, 0 a screen away) */
  env(i: number, cam: Cam) { return 1 - sstep(Math.abs(cam.y - Y(i)), 380, 800); }
  /** depth: the glass and what is bound to it (labels, pointer) travel 1.2x as far as the page during a whip, the ticker 0.6x */
  par(i: number, cam: Cam) { return 0.2 * (Y(i) - cam.y); }
  tick(i: number, cam: Cam) { return 0.4 * (cam.y - Y(i)); }
  /** while the subscribe card is up the button copy behind it steps back (0..1) */
  cta(t: number) { return sstep(t, this.subT0 - 0.15, this.subT0 + 0.25) * (1 - sstep(t, this.subT1 + 0.3, this.subT1 + 0.7)); }
  /** how far the button copy steps back: deeper while the page still scrolls through the subscribe card (the whip), then a ghost behind it */
  ctaDim(t: number) { return this.cta(t) * (0.65 + 0.35 * (1 - sstep(t, this.subT0 + 0.33, this.subT0 + 0.58))); }

  // ------------------------------------------------------------------ pointer
  pointerAt(t: number): { x: number; y: number; beat: number; down: number; a: number } | null {
    const P = this.PT, D = this.D;
    const dn = (a: number, b: number) => clamp((t - a) / 0.04) * (1 - clamp((t - b) / 0.06));
    // A: the action button
    if (t < P.aEnd) {
      const p: P3[] = [[0, 880, 1210], [0.4, 760, 1040], [0.78, 600, 868], [1.02, 566, 842], [1.3, 562, 840], [1.8, 590, 872], [2.35, 640, 930], [P.resetA - 0.12, 520, 972], [P.resetA + 0.1, 488, 974], [P.resetA + 0.3, 487, 973],
        [P.resetA + 0.7, 560, 905], [P.hover2, 590, 850], [P.press2 - 0.04, 578, 842], [P.press2 + 0.3, 576, 842], [P.press2 + 1.0, 610, 860], [P.m1b + 0.2, 700, 940], [P.aEnd - 0.1, 860, 1200]];
      const [x, y] = spl(t, p);
      const down = Math.max(dn(P.press1, P.press1 + 0.2), dn(P.resetA, P.resetA + 0.13), dn(P.press2, P.press2 + 0.26));
      return { x, y, beat: 0, down, a: 1 - sstep(t, P.m1b + 0.1, P.m1b + 0.45) };
    }
    // C: tabs: it clicks the destination and the lens travels there (the same twice)
    const tb = this.tabs, m1 = tb.moves[0]!, m2 = tb.moves[1]!;
    if (t >= P.cA && t < P.cB) {
      const h1 = tb.xOf(3) + 8, h2 = tb.xOf(0) + 8;
      const [x, y] = spl(t, [[P.cA, 980, 1200], [P.cA + 0.25, 900, 990], [m1.t0 - 0.02, h1, 900], [m1.t0 + 0.14, h1, 900], [m1.t0 + 0.4, h1 - 6, 905], [m2.t0 - 0.12, h2, 930], [m2.t0 + 0.14, h2, 930], [m2.t1 + 0.1, h2, 930], [m2.t1 + 0.3, 300, 1020], [P.cB, 520, 1180]]);
      const down = Math.max(dn(m1.t0 - 0.02, m1.t0 + 0.14), dn(m2.t0 - 0.12, m2.t0 + 0.14));
      return { x, y, beat: 2, down, a: sstep(t, P.cA, P.cA + 0.2) * (1 - sstep(t, P.cB - 0.3, P.cB)) };
    }
    // D: slide to confirm
    const sl = this.slide, a1 = sl.at[0]!, a2 = sl.at[1]!;
    if (t >= P.dA && t < P.dB) {
      const tx = (tt: number) => sl.x(tt) + 12, ty = 896;
      let x: number, y: number;
      if (t < a1.grab) [x, y] = spl(t, [[P.dA, 840, 1230], [P.dA + 0.3, 600, 1060], [a1.grab - 0.02, sl.xmin + 12, ty]]);
      else if (t < a1.rel) { x = tx(t); y = ty; }
      else if (t < a2.grab) [x, y] = spl(t, [[a1.rel, tx(a1.rel), ty], [(a1.rel + a2.grab) / 2, 640, 1010], [a2.grab, sl.xmin + 12, ty]]);
      else if (t < a2.rel + 0.02) { x = tx(t); y = ty; }
      else [x, y] = spl(t, [[a2.rel + 0.02, tx(a2.rel), ty], [a2.rel + 0.5, 720, 1060], [P.dB, 860, 1260]]);
      const down = Math.max(dn(a1.grab, a1.rel), dn(a2.grab, a2.rel));
      return { x: x!, y: y!, beat: 3, down, a: sstep(t, P.dA, P.dA + 0.12) * (1 - sstep(t, P.dB - 0.3, P.dB)) };
    }
    // G: the pointer comes in, clicks "Start over" on the word "melt", and parks where it was at frame 0 (the loop)
    if (t >= P.gA) {
      const [x, y] = spl(t, [[P.gA, 1090, 1450], [P.resetC - 0.06, 505, 985], [P.resetC + 0.14, 508, 988], [P.resetC + 0.4, 540, 1000], [P.resetC + 1.0, 700, 1110], [D - 0.35, 850, 1200], [D, 880, 1210], [D + 0.4, 760, 1040]]);
      return { x, y, beat: 5, down: dn(P.resetC, P.resetC + 0.13), a: sstep(t, P.gA, P.gA + 0.2) };
    }
    return null;
  }

  // ------------------------------------------------------------------ the page: the backdrop the glass bends
  drawPage(c: C, t: number, cam: Cam) {
    const z = cam.z, D = this.D;
    const mz = 1 - 0.9 * clamp((cam.z - 1) / 1.05);       // the ticker and the link step back during the macro
    const wx0 = cam.x - 482 / z - 130, wx1 = cam.x + (W - 482) / z + 130, wy0 = cam.y - 800 / z - 130, wy1 = cam.y + (H - 800) / z + 130;
    c.save(); camT(c, cam);
    // the ruled grid drifts one cell per loop in x and y
    const gs = 120, drift = (t / D) * gs;
    c.lineWidth = 2 / z; c.strokeStyle = 'rgba(255,255,255,0.22)'; c.beginPath();
    for (let x = Math.floor((wx0 - drift) / gs) * gs + drift; x < wx1; x += gs) { c.moveTo(x, wy0); c.lineTo(x, wy1); }
    for (let y = Math.floor((wy0 - drift) / gs) * gs + drift; y < wy1; y += gs) { c.moveTo(wx0, y); c.lineTo(wx1, y); }
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.2)';
    for (let x = Math.floor((wx0 - drift) / gs) * gs + drift; x < wx1; x += gs) for (let y = Math.floor((wy0 - drift) / gs) * gs + drift; y < wy1; y += gs) {
      c.fillRect(x - 1.5 / z, y - 8 / z, 3 / z, 16 / z); c.fillRect(x - 8 / z, y - 1.5 / z, 16 / z, 3 / z);
    }
    // the ticker rows sandwich the button (beat A and its copy): the docs' headline, 'THAT BENDS' above and 'THE PAGE' below the button at t = 0 so the idea can be read in the first second;
    // big letters whose edges the glass bends. They drift one text width per loop (the phase is a constant, so the loop still closes) and travel 0.6x of the page in a whip
    const txt = 'GLASS THAT BENDS THE PAGE · ', fam = 'Archivo-1250-900', FS = 124, tw = measure(txt, fam, FS);
    const ph1 = measure('GLASS ', fam, FS) + measure('THAT BENDS', fam, FS) / 2 - 482, ph2 = measure('GLASS THAT BENDS ', fam, FS) + measure('THE PAGE', fam, FS) / 2 - 482;
    c.font = font(fam, FS); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    for (const bi of [0, 5]) {
      const e = this.env(bi, cam);
      if (e <= 0.01) continue;
      c.fillStyle = `rgba(255,255,255,${0.38 * e * mz * (bi === 5 ? 1 - 0.95 * this.cta(t) : 1)})`;
      const o1 = -(((t / D) * tw + ph1) % tw), o2 = ((((t / D) * tw - ph2) % tw) + tw) % tw - tw, ty = this.tick(bi, cam);
      for (let j = -1; j < 4; j++) { c.fillText(txt, o1 + j * tw, Y(bi) - 40 + ty); c.fillText(txt, o2 + j * tw, Y(bi) + 135 + ty); }
    }
    // under-glass content of the beats (what the glass bends); it is bound to its glass, so it travels with it
    const ml = 1 - clamp((cam.z - 1) / 0.45);               // the "Start over" link is gone once the macro is deep
    for (const bi of [0, 5]) { const e = this.env(bi, cam); if (e > 0.01) this.act.link(c, t, SP * bi + this.par(bi, cam), e * ml * (bi === 5 ? 1 - this.cta(t) : 1)); }
    const e2 = this.env(2, cam); if (e2 > 0.01) { const o = SP * 2 + this.par(2, cam); this.tabs.under(c, t, o, e2); this.tabs.figure(c, t, o, e2); }
    const e3 = this.env(3, cam); if (e3 > 0.01) { const o = SP * 3 + this.par(3, cam); this.slide.under(c, t, o, e3); this.slideFigure(c, t, o, e3); }
    const e4 = this.env(4, cam); if (e4 > 0.01) this.card.under(c, t, SP * 4, e4);
    c.restore();
  }
  /** the amount above the slide track: it answers the confirm with a small pop and a cyan glow */
  slideFigure(c: C, t: number, oy: number, a: number) {
    const pu = pulse(t, this.slide.at[0]!.sent!, 0.14);
    c.save(); c.globalAlpha *= a;
    c.translate(482, 600 + oy); c.scale(1 + 0.05 * pu, 1 + 0.05 * pu); c.translate(-482, -(600 + oy));
    c.save(); c.shadowColor = `rgba(39,227,255,${(0.75 * pu).toFixed(3)})`; c.shadowBlur = 50 * pu;
    c.font = font('Archivo-1000-900', 220); c.textAlign = 'center'; c.fillStyle = '#FFFFFF'; c.fillText('$240', 482, 668 + oy);
    c.restore();
    c.font = font('Archivo-1000-500', 44); c.fillStyle = 'rgba(255,255,255,0.78)'; c.fillText('Send payment', 482, 740 + oy);
    c.restore();
  }

  // ------------------------------------------------------------------ the glass
  /** whip 3: the flat pill on "Day" turns into the bead IN PLACE: one glass object that stays on the screen while the page scrolls past (a match cut), then settles into the bead's own place; null outside the whip */
  morphShape(t: number): GlassShape | null {
    const [a, b] = this.morphW, t0 = a;
    if (t < t0 || t >= b) return null;
    const c0 = this.camAt(t0), A = toScreen(this.tabs.shapes(t0, SP * 2 + this.par(2, c0))[0]!, c0);
    const c1 = this.camAt(t), B = toScreen(this.slide.shapes(t, SP * 3 + this.par(3, c1))[0]!, c1);
    return mixShape(A, B, sstep(t, a, b), sstep(t, a + 0.45 * (b - a), b), sstep(t, a, a + 0.3 * (b - a)));
  }
  shapes(t: number, cam: Cam): GlassShape[] {
    const out: GlassShape[] = [];
    const add = (list: GlassShape[], e: number) => { for (const s of list) out.push(toScreen({ ...s, alpha: (s.alpha ?? 1) * e }, cam)); };
    for (const bi of [0, 5]) { const e = this.env(bi, cam); if (e > 0.01) add(this.act.shapes(t, SP * bi + this.par(bi, cam)), e * (bi === 5 ? 1 - this.ctaDim(t) : 1)); }
    const e1 = this.env(1, cam); if (e1 > 0.01) add(this.chips.shapes(t, SP + this.par(1, cam), 1), e1);
    const mp = this.morphShape(t);
    const e2 = this.env(2, cam); if (e2 > 0.01 && !mp) add(this.tabs.shapes(t, SP * 2 + this.par(2, cam)), e2);
    const e3 = this.env(3, cam); if (e3 > 0.01 && !mp) add(this.slide.shapes(t, SP * 3 + this.par(3, cam)), e3);
    if (mp) out.push(mp);
    const e4 = this.env(4, cam); if (e4 > 0.01) add(this.card.shapes(t, SP * 4 + this.par(4, cam), 1), e4);
    const cp = this.caps.shape(t); if (cp) out.push(cp);
    const sg = subShape(t, this.subT0, this.subT1, SUB); if (sg) out.push(sg);
    const f = this.full(t);
    if (f.a > 0.01) out.push({ x: 482, y: 1237, w: f.w, h: 62, bezel: 22, thick: 34, ior: 1.46, disp: 0.04, mag: 1.0, frost: 1.0, tint: L('#0A0828'), tintA: 0.5, spec: 0.8, fres: 0.35, mirror: 0.4, shadow: 0.35, shadowBlur: 30, shadowDy: 14, shadowCol: [0, 0, 0.06], alpha: f.a });
    return out;
  }
  /** the "FULL VIDEO · @TOOLADAY" pill under the subscribe card: its texts, width and alpha (the body is glass, see shapes()) */
  full(t: number) {
    const s1 = 'FULL VIDEO', s2 = ' · @TOOLADAY', w1 = measure(s1, MONOB, 34), w2 = measure(s2, MONO, 34);
    return { s1, s2, w1, w: w1 + w2 + 52, a: sstep(t, this.subT0 + 0.5, this.subT0 + 0.8) * (1 - sstep(t, this.subT1, this.subT1 + 0.3)) };
  }

  // ------------------------------------------------------------------ crisp things above the glass
  drawUi(c: C, t: number, cam: Cam) {
    c.save(); camT(c, cam);
    for (const bi of [0, 5]) { const e = this.env(bi, cam); if (e > 0.01) { c.save(); c.globalAlpha *= e * (bi === 5 ? 1 - this.ctaDim(t) : 1); this.act.over(c, t, SP * bi + this.par(bi, cam), 1 - 0.7 * clamp((cam.z - 1.2) / 0.55)); c.restore(); } }
    const e1 = this.env(1, cam);
    if (e1 > 0.01) this.chips.over(c, t, SP + this.par(1, cam), e1, this.s('liquid', 0.6), this.w['twenty']!.start, this.w['free']!.start, this.w['react']!.start, this.w['components']!.start, this.w['drawn']!.start);
    const [ma, mb] = this.morphW;
    const e2 = this.env(2, cam); if (e2 > 0.01) this.tabs.over(c, t, SP * 2 + this.par(2, cam), e2 * (1 - sstep(t, ma - 0.12, ma + 0.04)));     // the dark "Day" on the flat pill leaves with the pill
    const e3 = this.env(3, cam); if (e3 > 0.01) this.slide.over(c, t, SP * 3 + this.par(3, cam), e3 * (t < mb ? sstep(t, mb - 0.2, mb) : 1));   // the chevron arrives with the bead
    const e4 = this.env(4, cam); if (e4 > 0.01) this.card.over(c, t, SP * 4 + this.par(4, cam), e4);
    c.restore();
    // the pointer keeps its size
    const p = this.pointerAt(t);
    if (p && p.a > 0.01) pointer(c, sx(cam, p.x), sy(cam, p.y + SP * p.beat + this.par(p.beat, cam)), 1.35, p.down, p.a);
    // tags, captions, the subscribe card
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.kicker(c, t);
    this.tags(c, t, cam);
    this.caps.draw(c, t);
    if (t >= this.subT0 - 0.02 && t < this.subT1 + 0.5) {
      subDraw(c, t, this.subT0, this.subT1, SUB);
      // the funnel to the long video, under the card (its body is glass: see shapes())
      const f = this.full(t);
      if (f.a > 0.01) {
        c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = f.a;
        c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.font = font(MONOB, 34); c.fillStyle = '#FFD6F7'; c.fillText(f.s1, 482 - f.w / 2 + 26, 1248);
        c.font = font(MONO, 34); c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillText(f.s2, 482 - f.w / 2 + 26 + f.w1, 1248);
        c.restore();
      }
    }
  }

  /** what this is, in the first seconds and in the copy of beat A the loop ends on: free, glass UI, React; each word lights on the beat */
  kicker(c: C, t: number) {
    const a = 1 - sstep(t, 3.3, 3.5) + sstep(t, this.subT1 + 0.8, this.subT1 + 1.1);
    if (a <= 0.01) return;
    const TXT = 'FREE · GLASS UI · REACT', BEATS = [0.2, 0.99, 1.78];   // the first three beats of the bar grid: FREE lands with the voice's first word
    const tokOf = (i: number) => (i <= 3 ? 0 : i >= 7 && i <= 14 ? 1 : i >= 18 ? 2 : -1);
    c.save();
    c.font = font(MONOB, 44); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    const adv = measure('M', MONOB, 44) + 9, x0 = 482 - (TXT.length * adv - 9) / 2 + adv / 2;
    for (let i = 0; i < TXT.length; i++) {
      const ch = TXT[i]!;
      if (ch === ' ') continue;
      const k = tokOf(i), pu = k >= 0 ? pulse(t, BEATS[k]!, 0.12) : 0, sc = 1 + 0.1 * pu;
      c.save(); c.translate(x0 + i * adv, 262); c.scale(sc, sc);
      c.globalAlpha = a * 0.96; c.fillStyle = `rgb(${255 - Math.round(98 * pu)},${255 - Math.round(13 * pu)},255)`;
      c.shadowColor = 'rgba(4,2,40,0.5)'; c.shadowBlur = 10; c.shadowOffsetY = 2;
      c.fillText(ch, 0, 0); c.restore();
    }
    c.restore();
  }

  tags(c: C, t: number, cam: Cam) {
    // ILLUSTRATION (top left) and the source of what is on screen (above the captions); the two pills share one place and cross-fade
    const e4 = this.env(4, cam);
    const pill = (txt1: string, txt2: string, a: number, x: number, y: number) => {
      if (a <= 0.01) return;
      c.save(); c.globalAlpha = a;
      c.font = font(MONOB, 28); const w1 = measure(txt1, MONOB, 28); c.font = font(MONO, 28); const w2 = measure(txt2, MONO, 28);
      const w = w1 + w2 + 44;
      c.fillStyle = 'rgba(8,6,44,0.62)'; rr(c, x, y, w, 52, 26); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 2; rr(c, x + 1, y + 1, w - 2, 50, 25); c.stroke();
      c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      c.font = font(MONOB, 28); c.fillStyle = '#FFD6F7'; c.fillText(txt1, x + 22, y + 36);
      c.font = font(MONO, 28); c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillText(txt2, x + 22 + w1, y + 36);
      c.restore();
    };
    const [c4, c5] = this.tagCut;   // one tag at a time, never none, never both: a 30 ms gap, wider than the 0.5-frame shutter of the sub-frames
    const ill = 1 - sstep(t, c4 - 0.075, c4 - 0.015) + sstep(t, c5 + 0.01, c5 + 0.07), srcA = sstep(t, c4 + 0.015, c4 + 0.075) * (1 - sstep(t, c5 - 0.08, c5 - 0.02));
    pill('ILLUSTRATION', ' · RECREATED FROM THE DOCS', ill, 72, 128);
    pill('SOURCE', ' · GITHUB, 19 DEC 2026', srcA, 72, 128);
    const src: [number, string][] = [[0, 'docs · liquidglass.onemorethink.dev'], [1, 'README · the set: 20 components + 1 function'], [2, 'docs · GlassTabs'], [3, 'docs · GlassSlideToConfirm'], [4, 'github.com/bilalgursen/liquid-glass · MIT'], [5, 'docs · liquidglass.onemorethink.dev']];
    c.font = font(MONO, 28); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(4,2,40,0.7)'; c.shadowBlur = 10; c.shadowOffsetY = 2;
    for (const [bi, s] of src) {
      const e = sstep(this.env(bi, cam), 0.72, 0.97) * (bi === 5 ? 1 - this.cta(t) : 1);   // two lines are never up in the same frame (in a whip's middle both beats' env are ~0.68)
      if (e <= 0.01) continue;
      c.globalAlpha = 0.92 * e; c.fillStyle = '#FFFFFF'; c.fillText(s, 482, 1338);
    }
    c.globalAlpha = 1; c.shadowBlur = 0; c.shadowOffsetY = 0;
  }

  // ------------------------------------------------------------------ frame
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, cam = this.camAt(t), D = this.D;
    const mood = sstep(t, this.card.tIn - 0.15, this.card.tIn + 0.3) * (1 - sstep(t, this.card.tOut, this.card.tOut + 0.45));   // quick, inside the whips: the cool-to-warm mix passes a desaturated grey
    const wall = this.wall.render(renderer, { ph: TAU * t / D, scroll: 150 * Math.sin(TAU * (cam.y - Y(0)) / (5 * SP)), mood, zoom: 1 + 0.5 * (cam.z - 1) });   // the sky follows half of the dolly: depth
    comp.draw(renderer, wall, this.back, { mode: 'replace', premult: false });
    const P = this.page; P.clear(); this.drawPage(P.ctx, t, cam);
    comp.draw(renderer, P.upload(), this.back);
    this.glass.frost(renderer, this.back.texture);
    comp.draw(renderer, this.back.texture, out, { mode: 'replace', premult: false });
    this.glass.draw(renderer, out, this.back.texture, this.shapes(t, cam));
    const U = this.ui; U.clear();
    this.drawUi(U.ctx, t, cam);
    comp.draw(renderer, U.upload(), out);
    // the music's drop lands on the second "Deployed", exactly as the macro snaps out: a push, a flash and a fringe (the swell and the glow are in the button)
    const kick = pulse(t, this.PT.succB!, 0.14), kf = pulse(t, this.PT.succB!, 0.07);
    return { hud: 0, bloom: 0.5, bloomThreshold: 0.8, vignette: 0.28, grain: 0.03, halation: 0.12, ca: 0.35 + 0.7 * kick, zoom: 1 + 0.03 * kick, flash: 0.07 * kf };
  }
}
