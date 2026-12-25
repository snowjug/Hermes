// WLED video (theme `snowglobe`): a miniature winter house at night whose LED strips are run by WLED (ILLUSTRATION), a workbench
// close-up for the three setup steps, and recreations of the WLED web UI, web installer and Time settings. A pure function of time.
// Beats follow the voice (word times in data/lyrics.json); every claim is a row of daily/runs/r20261225-1400-1/FACTS.md.
import * as THREE from 'three';
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { clamp, ease, lerp, mulberry32 } from '@engine/util';
import { measure } from '@engine/type';
import { Stage } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { World, TREE, type Burst, type V3 } from '@ep/wled_world';
import { Bench, BENCH_LEDS } from '@ep/wled_bench';
import { TiltShift } from '@ep/wled_tilt';
import { FX, countdownFill, hsv, mixRGB, type RGB } from '@ep/wled_fx';
import {
  BONE, GOLD, EMBER, MINT, BLOOD, ASH, INK, DISP, HEAD, BODY, MONO, MONOB, txt, card, panel, chip, illTag, dots, phone, wledUI,
  browser, cursorArrow, tap, kin, tick, EFFECT_ROWS, type C, type UiState,
} from '@ep/wled_ui';

interface CamKey { t: number; p: V3; l: V3; f: number; cut?: boolean; stop?: boolean }
const sm = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const pr = (t: number, a: number, d: number) => clamp((t - a) / d);
const ob = (k: number) => (k <= 0 ? 0 : ease.outBack(Math.min(1, k)));
const oc = (k: number) => ease.outCubic(clamp(k));
/** 1 inside [a, b] with soft edges */
const win = (t: number, a: number, b: number, fi = 0.18, fo = 0.14) => clamp((t - a) / fi) * clamp((b - t) / fo);
const snap = (t: number) => Math.round(t * 30) / 30;

/** C1 Hermite camera path; a `cut` key starts a new shot */
function splineCam(all: CamKey[], t: number): CamKey {
  let a0 = 0;
  for (let i = 0; i < all.length; i++) if (all[i]!.cut && all[i]!.t <= t) a0 = i;
  let a1 = a0 + 1; while (a1 < all.length && !all[a1]!.cut) a1++;
  const ks = all.slice(a0, a1);
  if (t <= ks[0]!.t) return ks[0]!;
  if (t >= ks[ks.length - 1]!.t) return ks[ks.length - 1]!;
  let i = 0; while (i < ks.length - 2 && t > ks[i + 1]!.t) i++;
  const a = ks[i]!, b = ks[i + 1]!, dt = b.t - a.t, u = (t - a.t) / dt;
  const gv = (o: CamKey, c: 'p' | 'l' | 'f', ax: number) => (c === 'f' ? o.f : (o[c] as number[])[ax]!);
  const tan = (k: number, c: 'p' | 'l' | 'f', ax: number) => {
    const K = ks[k]!; if (K.stop) return 0;
    const p = ks[Math.max(0, k - 1)]!, n = ks[Math.min(ks.length - 1, k + 1)]!, span = n.t - p.t;
    return span > 1e-6 ? (gv(n, c, ax) - gv(p, c, ax)) / span : 0;
  };
  const h = (c: 'p' | 'l' | 'f', ax: number) => {
    const v0 = gv(a, c, ax), v1 = gv(b, c, ax), m0 = tan(i, c, ax) * dt, m1 = tan(i + 1, c, ax) * dt, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m1;
  };
  return { t, p: [h('p', 0), h('p', 1), h('p', 2)], l: [h('l', 0), h('l', 1), h('l', 2)], f: h('f', 0) };
}

const MONTAGE: [string, string][] = [['rainbow', 'Rainbow'], ['chase', 'Chase'], ['fire', 'Fire 2012'], ['fireworks', 'Fireworks']];

export default class WledVideo extends Stage {
  world!: World; bench!: Bench; tilt!: TiltShift;
  cam = new THREE.PerspectiveCamera(36, W / H, 0.1, 300);
  chunks: CapChunk[] = [];
  keys: CamKey[] = [];
  bkeys: CamKey[] = [];
  L: number[] = [];
  tmp = new THREE.Vector3();

  override init() {
    this.world = new World();
    this.bench = new Bench();
    this.tilt = new TiltShift();
    this.build();
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: DISP, size: 46, maxW: 1400, maxWords: 4 });
  }

  build() {
    const seen = new Set<string>();
    const k = (line: string, specs: (string | [string, string, number?])[]) => {
      for (const s of specs) {
        const key = typeof s === 'string' ? s : s[0];
        if (seen.has(key)) throw new Error(`duplicate word key: ${key}`);
        seen.add(key);
      }
      return this.take(line, specs);
    };
    k('Five, four', [['h5', 'five'], ['h4', 'four'], ['h3', 'three'], 'lights', 'count', ['ny', 'New'], 'themselves', 'switch', ['fw', 'fireworks']]);
    k('This is WLED', ['this', ['wled1', 'WLED'], 'free', 'firmware', ['esp', 'ESP32'], ['board1', 'board'], 'runs', 'addressable', 'every', 'color']);
    k('It has over', [['n200', '200'], 'effects', ['n50', '50'], 'palettes']);
    k('Setup is', ['setup', 'steps', 'one', ['wire1', 'wire'], 'data', ['board2', 'board'], ['power1', 'power'], ['supply0', 'supply'], 'connect', 'grounds']);
    k('Two: flash', ['two', 'flash', ['browser1', 'browser'], ['installurl', 'install.wled.me'], ['n30', 'Thirty'], 'orange', 'worked']);
    k('Three: join', ['three', 'join', 'wifi', 'open', ['wledme', 'wled.me'], 'home', 'network']);
    k('Now any browser', ['now', ['browser2', 'browser'], 'remote', ['color2', 'color'], 'effect', 'speed', 'intensity']);
    k('Split a', ['split', 'segments', 'fire', 'roof', 'aurora', ['window', 'windows'], 'save', ['preset1', 'preset']]);
    k('For midnight', [['midnight2', 'midnight'], 'clock', 'overlay', 'countdown', 'mode', 'goal', 'year', 'pick', ['fwp', 'fireworks'], ['preset2', 'preset']]);
    k('The strip counts', [['strip2', 'strip'], 'counts', 'down']);
    k('And at zero', ['zero', ['fwz', 'fireworks'], 'own']);
    k('The catch', ['catch', ['power2', 'power'], ['v5', 'five-volt'], 'full', 'white', ['n55', '55'], 'milliamps', ['n100', '100'], 'five', 'half', 'amps']);
    k('Use a proper', ['proper', 'supply', 'thick', ['wire2', 'wire'], 'brightness', 'limiter']);
    k('Already running', ['already', 'update', ['v161', '16.1'], 'christmas', 'day', 'stops', 'malicious', 'websites', 'quietly', 'changing', 'settings']);
    k('What would', ['what', 'yours', ['mid3', 'midnight'], 'subscribe', 'tool', ['day2', 'day']]);
    this.L = this.ctx.lyrics.lines.map((l) => l.start);
    this.camPath();
  }

  // ------------------------------------------------------------------ beats
  /** scene boundaries (s), on half frames so no motion-blur shutter straddles a cut; cuts land just before the line starts */
  get B() {
    const L = this.L, h = (x: number) => (Math.floor(x * 30) + 0.5) / 30;
    return {
      l2: h(L[1]! - 0.1), l3: h(L[2]! - 0.1), l4: h(L[3]! - 0.06), l5: h(L[4]! - 0.1), l6: h(L[5]! - 0.1), l7: h(L[6]! - 0.06), l8: h(L[7]! - 0.1), l9: h(L[8]! - 0.1), l10: h(L[9]! - 0.1),
      catch: h(L[11]! - 0.06), check: h(L[12]! - 0.1), update: h(L[13]! - 0.06), end: h(L[14]! - 0.1),
      // cutaways: the real board on "tiny ESP32 board", the roof on "thirty orange LEDs"
      ins0: h(this.s('esp', -0.65)), ins1: h(this.s('runs', -0.1)), roof: h(this.s('n30', -0.15)),
    };
  }
  isBench(t: number) {
    const B = this.B;
    return (t >= B.l4 && t < B.roof) || (t >= B.l6 && t < B.l7) || (t >= B.catch && t < B.update) || (t >= B.ins0 && t < B.ins1);
  }
  /** the countdown hits zero on the music's bar-1 downbeat (76 bpm, downbeat at 0.26 s) */
  get tfw() { return 0.26 + 240 / 76; }
  get tz() { return this.s('zero'); }
  get tc0() { return this.s('counts', -0.1); }

  /** hook countdown: start times of 5..0 (5, 4, 3 on the spoken words; 2, 1 and 0 on beats) */
  get ticks(): number[] {
    const beat = 60 / 76;
    return [0, this.s('h4'), this.s('h3'), 0.26 + 2 * beat, 0.26 + 3 * beat, this.tfw];
  }
  /** a quick push into and out of the hard cuts */
  zoomThrough(t: number) {
    const B = this.B;
    let k = 1;
    for (const c of [B.ins0, B.ins1, B.l4, B.roof, B.l6, B.l7, B.catch, B.update]) {
      if (t >= c - 0.2 && t < c) k *= 1 - 0.1 * ease.inCubic((t - (c - 0.2)) / 0.2);
      else if (t >= c && t < c + 0.25) k *= 1 - 0.1 * (1 - ease.outCubic((t - c) / 0.25));
    }
    return k;
  }
  /** the montage switches on the beat after the first downbeat following its cut (music: 76 bpm, downbeat at 0.26 s) */
  montageAt(t: number) {
    const bar = 240 / 76, beat = 60 / 76, t0 = 0.26 + Math.ceil((this.B.l3 - 0.26) / bar) * bar;
    const i = Math.min(MONTAGE.length - 1, Math.max(0, Math.floor((t - t0) / beat + 1e-6)));
    return { i, since: t - (i === 0 ? this.B.l3 : t0 + i * beat) };
  }

  camPath() {
    const B = this.B, s = (k: string, d = 0) => this.s(k, d), G = 0.35;
    this.keys = [
      // hook: close on the gable with sky above for the countdown, then back for the fireworks
      { t: 0, p: [-2.6, 4.6, 19.5], l: [-0.2, 6.6, 0], f: 36, cut: true },
      { t: this.tfw - 0.1, p: [-1.2, 4.8, 21], l: [0, 6.6, 0], f: 36 },
      { t: this.tfw + 1.0, p: [0.6, 4.0, 28], l: [0, 6.6, 0], f: 40 },
      { t: B.l2 - G, p: [2.0, 4.2, 27], l: [0, 6.3, 0], f: 40, stop: true },
      // this is WLED: glide in close on the left rake; the house sits left, the name right
      { t: B.l2 + G, p: [-6.2, 5.6, 14.8], l: [2.4, 5.3, 3.4], f: 30, stop: true },
      { t: B.ins1, p: [-4.4, 6.1, 12.6], l: [2.0, 5.7, 3.6], f: 28.5 },
      { t: B.l3 - G, p: [-3.0, 6.2, 10.6], l: [1.0, 5.9, 3.8], f: 27, stop: true },
      // effects montage: the whole house, slow orbit
      { t: B.l3 + G, p: [6.5, 4.4, 23.5], l: [-0.4, 3.9, 0], f: 37, stop: true },
      { t: B.l4, p: [1.5, 5.2, 24.5], l: [-0.4, 3.8, 0], f: 37 },
      // cutaway: the left rake, the first 30 LEDs
      { t: B.roof, p: [-5.4, 4.6, 16.8], l: [-2.4, 5.4, 3.8], f: 30, cut: true },
      { t: B.l6, p: [-4.3, 4.9, 14.8], l: [-2.3, 5.6, 3.8], f: 29 },
      // remote: house left of centre, phone on the right
      { t: B.l7, p: [1.0, 4.6, 25], l: [3.4, 3.7, 0], f: 40, cut: true },
      { t: B.l8 - G, p: [2.2, 4.8, 24.4], l: [3.6, 3.6, 0], f: 35, stop: true },
      { t: B.l8 + G, p: [1.2, 5.4, 26], l: [3.2, 3.4, 0], f: 39, stop: true },
      { t: B.l9 - G, p: [2.6, 5.6, 25], l: [3.6, 3.4, 0], f: 39, stop: true },
      // setup panel on the right, the whole house left of it
      { t: B.l9 + G, p: [3.4, 4.6, 28], l: [6.8, 3.6, 0], f: 39, stop: true },
      { t: B.l10 - G, p: [4.2, 4.6, 27], l: [7.0, 3.6, 0], f: 39, stop: true },
      // the countdown: centred, pushing in; then back for the fireworks
      { t: B.l10 + G, p: [0, 4.4, 27], l: [0, 5.8, 0], f: 40, stop: true },
      { t: this.tz - 0.05, p: [0, 4.6, 22.5], l: [0, 5.6, 0], f: 38, stop: true },
      { t: this.tz + 0.7, p: [-0.6, 4.0, 28], l: [0, 6.6, 0], f: 39 },
      { t: B.catch, p: [-2.0, 4.2, 28.5], l: [0, 6.3, 0], f: 39 },
      // update card on the left, house right
      { t: B.update, p: [-2.4, 4.6, 24.5], l: [-4.5, 3.7, 0], f: 40, cut: true },
      { t: B.end - G, p: [-3.8, 4.6, 23.5], l: [-3.9, 3.6, 0], f: 34, stop: true },
      // the end: centred and low, title above, subscribe to the right
      { t: B.end + G, p: [3.0, 4.4, 28], l: [0, 6.0, 0], f: 38, stop: true },
      { t: this.ctx.end, p: [-1.0, 4.6, 26], l: [0, 6.0, 0], f: 38 },
    ];
    this.bkeys = [
      // cutaway: the real board
      { t: B.ins0, p: [-1.9, 4.3, 4.9], l: [-3.2, 0.1, 0.25], f: 32, cut: true },
      { t: B.ins1, p: [-2.8, 3.2, 3.6], l: [-3.35, 0.2, 0.3], f: 30 },
      // step 1: push towards each wire as it is named
      { t: B.l4, p: [-1.0, 8.6, 8.2], l: [-0.6, 0, 0.5], f: 34, cut: true },
      { t: s('data', -0.1), p: [-1.6, 7.6, 7.2], l: [-1.5, 0, 0.45], f: 30 },
      { t: s('power1', 0.3), p: [-0.7, 7.4, 8.0], l: [-0.8, 0, 1.1], f: 29 },
      { t: s('grounds', -0.1), p: [-1.6, 8.0, 8.0], l: [-1.6, 0, 0.9], f: 31 },
      { t: B.l5 - G, p: [-1.4, 8.4, 8.3], l: [-1.2, 0, 0.7], f: 32, stop: true },
      // step 2: the board right of the installer window
      { t: B.l5 + G, p: [-4.2, 9.6, 8.2], l: [-4.0, 0, -0.3], f: 36 },
      { t: B.roof, p: [-3.2, 8.6, 7.2], l: [-2.9, 0, -0.5], f: 32 },
      // step 3: back from the roof
      { t: B.l6, p: [-2.4, 10.2, 8.4], l: [-2.6, 0, -0.4], f: 37, cut: true },
      { t: B.l7, p: [-1.5, 8.8, 7.2], l: [-2.2, 0, -0.5], f: 32 },
      // the catch: strip and board left of the meter panel
      { t: B.catch, p: [2.4, 8.6, 7.8], l: [1.4, 0, -0.6], f: 36, cut: true },
      { t: B.check - G, p: [1.8, 7.6, 6.9], l: [0.8, 0, -0.7], f: 37, stop: true },
      { t: B.check + G, p: [-4.8, 9.4, 8.2], l: [-4.2, 0, -0.6], f: 38, stop: true },
      { t: B.update, p: [-4.0, 8.2, 7.1], l: [-3.9, 0, -0.6], f: 36 },
    ];
  }

  // ------------------------------------------------------------------ LED programs
  private paint(name: string, f: (i: number, n: number) => RGB): RGB[] {
    const n = this.world.strips[name]!.pts.length;
    return Array.from({ length: n }, (_, i) => f(i, n));
  }
  private all(f: (i: number, n: number, zone: string) => RGB): Record<string, RGB[]> {
    const o: Record<string, RGB[]> = {};
    for (const z of this.world.order) o[z] = this.paint(z, (i, n) => f(i, n, z));
    return o;
  }
  private scaleC(c: RGB, k: number): RGB { return [c[0] * k, c[1] * k, c[2] * k]; }

  houseColours(t: number): Record<string, RGB[]> {
    const B = this.B;
    const dim = (i: number, tt: number) => this.scaleC(FX.twinkle!(i, 60, tt * 0.6), 0.34);
    const floor = (c: RGB, k: number): RGB => [Math.max(c[0], k), Math.max(c[1], 0.62 * k), Math.max(c[2], 0.22 * k)];
    const lit = (a: RGB, b: RGB, k: number): RGB => [Math.max(a[0], b[0] * k), Math.max(a[1], b[1] * k), Math.max(a[2], b[2] * k)];
    const hook = (): Record<string, RGB[]> => {
      const tf = this.tfw;
      // the last seconds of a real WLED countdown: the overlay is already about 90 % of the way (it spans 60 s)
      const p = lerp(0.9, 1, pr(t, 0.05, tf - 0.05));
      const k = pr(t, tf, 0.35);
      // each tick lands on the roof too: a pulse, and the newest LEDs flash
      const last = this.ticks.reduce((m, tk) => (tk > 0 && t >= tk ? tk : m), -1);
      const pulse = last >= 0 && t < tf ? Math.exp(-(t - last) / 0.15) : 0;
      return this.all((i, n, z) => {
        let before: RGB = z === 'roof' ? floor(countdownFill(i, n, p), 0.2) : floor(dim(i, t), 0.35);
        if (z === 'roof' && pulse > 0.01) {
          // a warm-white lift: a plain multiply clipped red first and turned the gold lime
          before = mixRGB(before, [1.0, 0.86, 0.6], 0.7 * pulse);
          if (i < p * n && i >= p * n - 5) before = mixRGB(before, [1.3, 1.25, 1.1], pulse);
        }
        // fireworks over a rainbow, so the house stays fully lit
        return k <= 0 ? before : mixRGB(before, lit(FX.fireworks!(i, n, t), FX.rainbow!(i, n, t), 0.35), k);
      });
    };
    if (t < B.l2) return hook();
    if (t < B.l3) {
      const own = pr(t, this.s('every'), 0.5);
      const next = this.all((i, n, z) => {
        if (z !== 'roof') return this.scaleC(FX.aurora!(i, n, t), 0.35);
        const slow = FX.rainbow!(i, n, t * 0.35);
        const step = Math.floor((t - this.s('every')) * 1.6 - i * 0.04);
        const r = mulberry32((i + 3) * 977 + Math.max(0, step) * 7919)();
        return mixRGB(slow, hsv(r, 0.92, 1), own);
      });
      // the glide into the close-up: cross-fade out of the hook's colours instead of a one-frame dip
      const cut = pr(t, B.l2, 0.3);
      if (cut >= 1) return next;
      const was = hook();
      return Object.fromEntries(Object.entries(next).map(([z, cols]) => [z, cols.map((c2, i) => mixRGB(was[z]![i]!, c2, cut))]));
    }
    if (t < B.l4) {
      const { i: idx, since } = this.montageAt(t);
      const cur = MONTAGE[idx]!, prev = MONTAGE[(idx + MONTAGE.length - 1) % MONTAGE.length]!;
      const k = pr(since, 0, 0.06);
      // fireworks alone leave the house dark: run them over a rainbow, as the payoff does
      const fx = (name: string, i: number, n: number) => (name === 'fireworks' ? lit(FX.fireworks!(i, n, t), FX.rainbow!(i, n, t), 0.35) : FX[name]!(i, n, t));
      return this.all((i, n) => (idx === 0 || k >= 1 ? fx(cur[0], i, n) : mixRGB(fx(prev[0], i, n), fx(cur[0], i, n), k)));
    }
    if (t >= B.roof && t < B.l6) {
      // a fresh install: the first 30 LEDs light orange, one after another
      const t0 = this.s('n30', -0.1);
      return this.all((i, n, z) => (z === 'roof' && i < 30 ? mixRGB([0.03, 0.025, 0.04], [1.0, 0.4, 0.02], pr(t, t0 + i * 0.012, 0.12)) : [0.03, 0.025, 0.04]));
    }
    if (t < B.l8) {
      const pick: RGB = [0.05, 0.85, 0.95];
      const kc = pr(t, this.s('color2'), 0.3), ke = pr(t, this.s('effect', 0.12), 0.25);
      const sp = this.s('speed', 0.1), tau = t + 1.6 * Math.max(0, t - sp);
      const wide = pr(t, this.s('intensity', 0.1), 0.3);
      return this.all((i, n) => {
        let c = mixRGB([1.0, 0.6, 0.22], pick, kc);
        if (ke > 0) {
          const p = (((i - tau * 9) % 9) + 9) % 9, lit2 = lerp(2.5, 4.5, wide);
          const ch: RGB = p < lit2 ? [0.05, 0.85, 0.95] : p >= 6 && p < 6 + lit2 * 0.6 ? [1, 0.2, 0.55] : [0.03, 0.04, 0.08];
          c = mixRGB(c, ch, ke);
        }
        return c;
      });
    }
    if (t < B.l10) {
      const at = (k: string, d = 0) => pr(t, this.s(k, d), 0.3);
      const zoneK: Record<string, number> = { roof: at('fire', -0.25), windows: at('aurora'), fence: at('window', 0.15), tree: at('save', -0.25), door: at('save', -0.25) };
      const fx: Record<string, string> = { roof: 'fire', windows: 'aurora', fence: 'chase', tree: 'twinkle', door: 'twinkle' };
      const split = pr(t, this.s('segments'), 0.25);
      return this.all((i, n, z) => {
        const before = this.scaleC(FX.chase!(i, n, t), 1 - 0.45 * split);
        let after = FX[fx[z]!]!(i, n, t);
        // the aurora alone is faint on the short window frames: give it a teal floor
        if (z === 'windows') after = [after[0], Math.max(after[1], 0.3), Math.max(after[2], 0.26)];
        return mixRGB(before, after, zoneK[z]!);
      });
    }
    if (t < B.catch) {
      const tz = this.tz, c0 = this.tc0;
      const p = pr(t, c0, tz - c0);
      const k = pr(t, tz, 0.3);
      return this.all((i, n, z) => {
        // the overlay paints the roof; the preset keeps running dimly on the other segments
        const seg = z === 'windows' ? this.scaleC(FX.aurora!(i, n, t), 0.12) : z === 'fence' ? this.scaleC(FX.chase!(i, n, t), 0.22) : this.scaleC(FX.twinkle!(i, n, t), 0.4);
        const before: RGB = z === 'roof' ? countdownFill(i, n, p) : floor(seg, 0.08);
        return k <= 0 ? before : mixRGB(before, lit(FX.fireworks!(i, n, t * 1.15), FX.rainbow!(i, n, t), 0.35), k);
      });
    }
    if (t < B.end) return this.all((i, n) => FX.xmas!(i, n, t));
    return this.all((i, n, z) => (z === 'roof' || z === 'fence' ? FX.twinkle!(i, n, t) : z === 'tree' ? FX.xmas!(i, n, t) : [1.0, 0.62, 0.22]));
  }

  benchColours(t: number): RGB[] {
    const B = this.B;
    const off: RGB = [0.03, 0.028, 0.035];
    return Array.from({ length: BENCH_LEDS }, (_, i): RGB => {
      if (t < B.l5) return off;
      if (t < B.catch) {
        const k = pr(t, this.s('orange', -0.1) + i * 0.012, 0.12);
        const c: RGB = i < 30 ? mixRGB(off, [1.0, 0.4, 0.02], k) : off;
        const later = pr(t, this.s('home', 0.25) + i * 0.008, 0.3);
        return mixRGB(c, FX.rainbow!(i, BENCH_LEDS, t), later);
      }
      if (t < B.check) return mixRGB(off, [0.96, 0.95, 0.92], pr(t, this.s('power2') + i * 0.006, 0.2));
      // the limiter: the strip dims to stay within the supply
      return this.scaleC(FX.warm!(i, BENCH_LEDS, t), lerp(1, 0.45, ease.inOutCubic(pr(t, this.s('brightness'), 0.7))));
    });
  }

  bursts(t: number): Burst[] {
    const tf = this.tfw, tz = this.tz, B = this.B;
    const list: Burst[] = [];
    const add = (t0: number, p: V3, col: RGB, seed: number, v = 7.5, n = 80) => list.push({ t0, p, col, n, v, seed });
    if (t < B.l2 + 1.2) {
      add(tf - 0.02, [-12.5, 10.5, -9], [1, 0.72, 0.2], 11, 9, 120);
      add(tf + 0.28, [12, 11.5, -10], [1, 0.3, 0.6], 12, 9, 120);
      add(tf + 0.72, [4, 16.5, -12], [0.3, 0.85, 1], 13, 8.5, 110);
      add(this.s('fw') - 0.02, [-7.5, 15, -11], [0.35, 1, 0.6], 14, 9, 120);
    }
    if (t >= B.l10 && t < B.catch) {
      // kept low behind the roof or out to the sides, clear of the "2027"
      const cols: RGB[] = [[1, 0.75, 0.2], [0.35, 1, 0.6], [1, 0.3, 0.55], [0.4, 0.7, 1], [1, 0.45, 0.2], [0.8, 0.5, 1], [1, 0.85, 0.45]];
      const pos: V3[] = [[-14, 11, -9], [14, 12, -10], [-13, 15.5, -12], [16, 9.5, -8], [9, 8, -11], [-17, 13, -11], [15, 15.5, -13]];
      pos.forEach((p, i) => add(tz + i * 0.27, p, cols[i]!, 31 + i, 10, 150));
      add(tz + 0.14, [-9, 8.2, -9], [0.4, 0.7, 1], 41, 9, 120);
      add(tz + 0.5, [9.5, 16, -12], [1, 0.3, 0.55], 42, 9, 130);
      add(tz + 0.95, [-16, 10, -10], [0.35, 1, 0.6], 43, 9, 130);
      add(tz + 2.3, [-10, 8.4, -10], [1, 0.8, 0.35], 51, 9, 110);
      add(tz + 2.6, [17, 14, -10], [0.45, 0.9, 1], 52, 9, 110);
    }
    if (t >= B.end) {
      add(this.s('yours'), [-15, 12, -10], [1, 0.3, 0.55], 61, 6.5);
      add(this.s('subscribe'), [-12, 16, -12], [0.35, 1, 0.6], 62, 6.5);
      add(this.s('day2'), [-14, 14, -12], [1, 0.75, 0.2], 63, 6.5);
    }
    return list;
  }

  // ------------------------------------------------------------------ 3D
  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, B = this.B, r = this.ctx.renderer;
    if (this.isBench(t)) {
      const k = splineCam(this.bkeys, t);
      this.bench.look(k.p, k.l, k.f * this.zoomThrough(t));
      const s = (w: string, d = 0) => this.s(w, d);
      const usbK = oc(pr(t, s('flash', -0.3), 0.6)), g = oc(pr(t, s('grounds', -0.2), 0.45));
      const ghost = t >= B.l4 && t < B.l5 ? pr(t, s('wire1', -0.2), 0.4) : 0;
      this.bench.update({ wires: [oc(pr(t, s('power1', -0.12), 0.45)), oc(pr(t, s('data', -0.12), 0.45)), g, g, oc(pr(t, s('supply0', -0.1), 0.45))], usb: t < B.catch ? usbK : 0, colours: this.benchColours(t), t, ghost });
      this.tilt.render(r, this.bench.scene, this.bench.camera, out, 0.5, t < B.ins1 ? 0.9 : 0.75);
      return;
    }
    const k = splineCam(this.keys, t);
    this.cam.fov = k.f * this.zoomThrough(t); this.cam.position.set(...k.p); this.cam.lookAt(...k.l); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    const hookDark = t < B.l2 ? 1 - 0.3 * (1 - pr(t, this.tfw, 0.4)) : t >= B.l10 && t < B.catch ? lerp(0.5, 1, pr(t, this.tz, 0.4)) : 1;
    const power = t >= B.l10 && t < B.catch && t > this.tz ? 1.2 : 1;
    const moon = !(t >= B.l2 && t < B.l3) && !(t >= B.roof && t < B.l6);
    // the gable close-up keeps its material: less LED spill there
    const spill = t >= B.l2 && t < B.l3 ? 0.6 : 1;
    this.world.update(t, this.houseColours(t), { bursts: this.bursts(t), windows: hookDark, power, moon, spill, cam: this.cam });
    // miniature focus: softer while fireworks are up (they stay crisp) and in the close-ups
    const fwk = t < B.l2 ? pr(t, this.tfw - 0.6, 0.6) : t >= B.l10 && t < B.catch ? pr(t, this.tz - 0.6, 0.6) : t >= B.end ? 1 : 0;
    const close = t >= B.roof && t < B.l6 ? 1 : sm(B.l2 - 0.35, B.l2 + 0.35, t) - sm(B.l3 - 0.35, B.l3 + 0.35, t);
    this.tilt.render(r, this.world.scene, this.cam, out, 0.6, (1 - 0.6 * fwk) * (1 - 0.5 * close));
  }

  /** screen position of a world point with the current house camera */
  private scr(p: V3): [number, number] {
    this.tmp.set(...p).project(this.cam);
    return [(this.tmp.x * 0.5 + 0.5) * W, (0.5 - this.tmp.y * 0.5) * H];
  }
  private bscr(p: V3): [number, number] {
    this.tmp.set(...p).project(this.bench.camera);
    return [(this.tmp.x * 0.5 + 0.5) * W, (0.5 - this.tmp.y * 0.5) * H];
  }

  // ------------------------------------------------------------------ 2D
  override draw(c: C, f: Frame) {
    const t = f.t, B = this.B;
    if (t < B.l2) this.hook(c, t);
    else if (t >= B.ins0 && t < B.ins1) this.boardShot(c, t);
    else if (t < B.l3) this.thisIsWled(c, t);
    else if (t < B.l4) this.montage(c, t);
    else if (t < B.l5) this.stepWire(c, t);
    else if (t >= B.roof && t < B.l6) this.roofShot(c, t);
    else if (t < B.l6) this.stepFlash(c, t);
    else if (t < B.l7) this.stepConnect(c, t);
    else if (t < B.l8) this.remote(c, t);
    else if (t < B.l9) this.segments(c, t);
    else if (t < B.l10) this.setup(c, t);
    else if (t < B.catch) this.countdown(c, t);
    else if (t < B.check) this.catchPower(c, t);
    else if (t < B.update) this.checklist(c, t);
    else if (t < B.end) this.update161(c, t);
    else this.ending(c, t);
  }

  /** panels move a short way in and out with a 0.1 s fade: a long throw smears into comb-like copies */
  private slide(t: number, t0: number, t1: number, dx: number) {
    return ((1 - oc(pr(t, t0, 0.3))) + ease.inCubic(pr(t, t1 - 0.18, 0.18))) * Math.sign(dx) * 140;
  }
  private shown(t: number, t0: number, t1: number) { return t >= t0 && t < t1 ? Math.min(clamp((t - t0) / 0.1), clamp((t1 - t) / 0.1)) : 0; }

  private badge(c: C, t: number, t0: number, t1: number, step: string, s: string) {
    const a = win(t, t0, t1, 0.16, 0.1);
    if (a <= 0) return;
    const k = ob(pr(t, t0, 0.35));
    const w = measure(s, DISP, 44) + measure(step, MONOB, 26) + 130;
    const x = W / 2 - w / 2, y = 108 - (1 - k) * 30;
    c.save(); c.globalAlpha = a;
    card(c, x, y, w, 76, 38, 'rgba(14,18,34,0.92)', 'rgba(255,194,71,0.55)', 2);
    card(c, x + 8, y + 8, measure(step, MONOB, 26) + 40, 60, 30, GOLD);
    txt(c, step, x + 28, y + 48, 26, MONOB, INK);
    txt(c, s, x + 70 + measure(step, MONOB, 26), y + 54, 44, DISP, BONE);
    c.restore();
  }

  private hook(c: C, t: number) {
    const tf = this.tfw, B = this.B;
    const st = snap(t);
    // headline from frame 0: the first words are there, the rest rise in letter by letter
    const head = 'COUNTING DOWN', tail = ' TO 2027';
    const x0 = W / 2 - measure(head + tail, DISP, 80) / 2, out = 1 - pr(st, tf - 0.14, 0.12);
    if (out > 0) {
      c.save(); c.globalAlpha = out;
      txt(c, head, x0, 180, 80, DISP, BONE);
      kin(c, tail, x0 + measure(head, DISP, 80), 180, 80, DISP, BONE, t, -0.45);
      c.restore();
    }
    // the countdown in LED dots, popping on every tick and reaching zero with the fireworks
    const ticks = this.ticks;
    let i = 0;
    while (i < ticks.length - 1 && st >= ticks[i + 1]!) i++;
    const left = 5 - i, pop = lerp(1.12, 1, oc(pr(t, ticks[i]!, 0.2)));
    if (st < tf + 0.34) {
      c.save(); c.translate(W / 2, 285); c.scale(pop, pop);
      dots(c, `00:00:0${left}`, 0, -57, 19, left === 0 ? '#FF9A45' : '#FFD27A', 1 - pr(st, tf + 0.16, 0.16));
      c.restore();
    }
    const show = tf + 0.34;
    if (t > show) {
      const al = win(t, show, B.l2 - 0.02, 0.12, 0.12), pw = measure('THEN: FIREWORKS', DISP, 96) + 80;
      c.save(); c.globalAlpha = al; card(c, W / 2 - pw / 2, 166, pw, 116, 58, 'rgba(7,11,24,0.66)'); c.restore();
      kin(c, 'THEN: FIREWORKS', W / 2, 250, 96, DISP, GOLD, t, show, { center: true, a: win(t, show, B.l2 - 0.02, 0.01, 0.12) });
    }
    chip(c, 'WLED', 190, 150, 34, { fill: 'rgba(255,194,71,0.95)', col: INK, fam: DISP, a: 1 - pr(t, B.l2 - 0.2, 0.15) });
  }

  private thisIsWled(c: C, t: number) {
    const B = this.B;
    const t0 = this.s('wled1', -0.1);
    const a = win(t, t0, B.l3 + 0.02, 0.05, 0.1);
    if (a > 0) {
      c.save(); c.shadowColor = 'rgba(255,190,70,0.55)'; c.shadowBlur = 40;
      kin(c, 'WLED', 1440, 290, 220, DISP, BONE, t, t0, { center: true, a, stagger: 0.07 });
      c.restore();
      chip(c, 'FREE · OPEN SOURCE', 1440, 375, 40, { a: a * pr(t, this.s('free', -0.05), 0.2), fill: 'rgba(95,227,154,0.95)', col: INK, fam: DISP, scale: lerp(0.85, 1, ob(pr(t, this.s('free', -0.05), 0.35))) });
      const s1 = this.s('firmware', -0.05);
      chip(c, '★ 19k+ stars · EUPL-1.2', 1440, 462, 34, { a: a * pr(t, s1, 0.2), col: GOLD, scale: lerp(0.85, 1, ob(pr(t, s1, 0.35))) });
    }
    // every LED its own colour: three LEDs named one by one (labels hang below, inside the gable), gone before the glide
    const e = this.s('every');
    const r = this.world.strips['roof']!.pts;
    [24, 27, 30].forEach((idx, j) => {
      const t0 = e + j * 0.22, al = win(t, t0, B.l3 - 0.45, 0.12, 0.1);
      if (al <= 0) return;
      const p = r[idx]!;
      const [x, y] = this.scr([p.x, p.y, p.z]);
      const k = oc(pr(t, t0, 0.3));
      const lx = x + 30 + j * 40, ly = y + 150 + j * 46 - (1 - k) * 20;
      c.save(); c.globalAlpha = al;
      c.strokeStyle = 'rgba(243,238,228,0.85)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x, y + 16); c.lineTo(lx, ly - 26); c.stroke();
      c.beginPath(); c.arc(x, y, 18, 0, Math.PI * 2); c.stroke();
      chip(c, `LED ${idx + 1}`, lx, ly, 32, { fam: MONOB });
      c.restore();
    });
  }

  /** cutaway to the real board as it is named */
  private boardShot(c: C, t: number) {
    const t0 = this.B.ins0 + 0.18;
    const [x, y] = this.bscr([-3.0, 0.4, -0.5]);
    chip(c, 'WLED runs on an ESP32 board', Math.min(1400, Math.max(520, x)), Math.max(200, y - 120), 44, { a: pr(t, t0, 0.15), fam: DISP, dot: GOLD, scale: lerp(0.85, 1, ob(pr(t, t0, 0.35))) });
  }

  private montage(c: C, t: number) {
    const B = this.B;
    const { i: idx, since } = this.montageAt(t);
    const name = MONTAGE[idx]![1];
    const k = ob(pr(since, 0, 0.22));
    chip(c, `effect: ${name}`, W / 2, 150, 40, { fam: MONOB, scale: lerp(0.85, 1, k), dot: GOLD });
    const t200 = this.s('n200');
    const a2 = pr(t, t200 - 0.32, 0.12) * (1 - pr(t, B.l4 - 0.12, 0.1));
    c.save(); c.globalAlpha = a2;
    panel(c, 70, 150, 420, 230);
    // the figure arrives whole (never a counting value): a pop on "200"
    const pop = lerp(0.7, 1, ob(pr(t, t200 - 0.3, 0.4)));
    c.save(); c.translate(280, 234); c.scale(pop, pop); txt(c, '200+', 0, 54, 150, DISP, GOLD, 'center'); c.restore();
    txt(c, 'built-in effects', 280, 348, 36, HEAD, BONE, 'center');
    const t50 = this.s('n50');
    const a5 = pr(t, t50 - 0.3, 0.2) * (1 - pr(t, B.l4 - 0.12, 0.1));
    c.globalAlpha = a5;
    panel(c, 1430, 150, 420, 230);
    txt(c, '50+', 1640, 268, 110, DISP, MINT, 'center');
    txt(c, 'color palettes', 1640, 318, 36, HEAD, BONE, 'center');
    const pals = [['#FF0040', '#FFB000', '#2040FF'], ['#00FF9C', '#00B3FF', '#7A3CFF'], ['#FF2000', '#FF9000', '#FFF2A0'], ['#FF5FD2', '#5FC8FF', '#FFFFFF']];
    pals.forEach((p, j) => {
      const x = 1462 + j * 94, gr = c.createLinearGradient(x, 0, x + 80, 0);
      p.forEach((col, i) => gr.addColorStop(i / (p.length - 1), col));
      const kk = ob(pr(t, t50 - 0.1 + j * 0.08, 0.3));
      card(c, x, 340 + (1 - kk) * 14, 80, 22, 11, gr as unknown as string);
    });
    c.restore();
  }

  private stepWire(c: C, t: number) {
    const B = this.B;
    this.badge(c, t, B.l4 + 0.05, B.l5, 'STEP 1 OF 3', 'Wire it');
    const lbl = (s: string, p: V3, col: string, t0: number, dx: number, dy: number) => {
      const a = win(t, t0, B.l5 - 0.2, 0.14, 0.08);
      if (a <= 0) return;
      const [x, y] = this.bscr(p);
      const k = oc(pr(t, t0, 0.3));
      // never over the step badge as the camera pushes in
      const ey = Math.max(250, y + dy);
      c.save(); c.globalAlpha = a;
      c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx * k, y + (ey - y) * k); c.stroke();
      c.fillStyle = col; c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill();
      chip(c, s, x + dx, ey - 6, 34, { col: col, fam: DISP, fill: 'rgba(7,11,24,0.92)', line: col });
      c.restore();
    };
    const w = this.bench.wires;
    const at = (i: number, u = 0.45) => { const p = w[i]!.curve.getPointAt(u); return [p.x, p.y, p.z] as V3; };
    lbl('DATA · GPIO16', at(1), '#4DE59A', this.s('data', -0.05), -70, -215);
    lbl('5 V POWER', at(0, 0.5), '#FF6B6F', this.s('power1', -0.05), 250, -40);
    lbl('GROUNDS JOINED', at(3), '#F1F1F5', this.s('connect', -0.1), -260, 60);
    lbl('FUSE', at(0, 0.18), '#FFC247', this.s('power1', 0.25), 200, 90);
    // the part names give way once all the wire labels are up
    const a = win(t, B.l4 + 0.35, B.l5 - 0.2) * (1 - pr(t, this.s('connect', -0.1), 0.2));
    if (a > 0) {
      const [bx, by] = this.bscr([-4.3, 0.4, -0.55]);
      chip(c, 'ESP32 board', bx, by - 60, 32, { a, fam: HEAD });
      const [sx, sy] = this.bscr([2.6, 0.2, -1.2]);
      chip(c, 'addressable LED strip', Math.min(sx + 60, 1660), sy - 80, 32, { a, fam: HEAD });
      // left of the supply, clear of the captions
      const [px, py] = this.bscr([-1.35, 0.6, 2.95]);
      chip(c, '5 V power supply', px - 390, Math.min(py - 20, 880), 32, { a, fam: HEAD });
    }
  }

  private stepFlash(c: C, t: number) {
    const B = this.B;
    this.badge(c, t, B.l5 + 0.05, B.l6, 'STEP 2 OF 3', 'Flash it');
    const a = this.shown(t, this.s('two', -0.05), B.roof);
    if (a <= 0) return;
    const x = 60, y = 230, w = 660, h = 540;
    const shown = a;
    c.save(); c.translate(this.slide(t, this.s('two', -0.05), B.roof, -760), 0);
    browser(c, x, y, w, h, 'install.wled.me', pr(t, this.s('browser1', -0.15), 0.7), a);
    c.globalAlpha = a;
    txt(c, 'WLED web installer', x + w / 2, y + 160, 46, DISP, BONE, 'center');
    const click = this.s('installurl', 0.55);
    const press = clamp(1 - Math.abs(t - click - 0.04) / 0.09);
    // finished half a second before the cut to the roof, so "Done" is seen
    const prog = pr(t, click + 0.1, Math.max(0.6, this.B.roof - 0.6 - click));
    const bw = 340, bx = x + w / 2 - bw / 2, by = y + 214;
    // a ring calls the button before the click
    const ring = pr(t, this.s('installurl', -0.3), 0.5);
    if (ring > 0 && ring < 1) { c.save(); c.globalAlpha = a * (1 - ring); card(c, bx - 20 * ring, by - 20 * ring, bw + 40 * ring, 96 + 40 * ring, 48 + 20 * ring, 'rgba(0,0,0,0)', GOLD, 4); c.restore(); }
    card(c, bx + 6 * press, by + 4 * press, bw - 12 * press, 96 - 8 * press, 48, prog >= 1 ? MINT : GOLD);
    txt(c, prog >= 1 ? 'Done' : prog > 0 ? 'Installing…' : 'INSTALL', x + w / 2, by + 62, 40, DISP, INK, 'center');
    if (prog > 0) {
      card(c, x + 90, y + 340, w - 180, 22, 11, '#232946');
      card(c, x + 90, y + 340, Math.max(22, (w - 180) * prog), 22, 11, prog >= 1 ? MINT : GOLD);
    }
    txt(c, 'desktop Chrome, Edge, Opera', x + w / 2, y + 406, 30, BODY, ASH, 'center');
    txt(c, 'or Firefox 151+ (not Safari)', x + w / 2, y + 446, 30, BODY, ASH, 'center');
    const ok = pr(t, this.s('worked', -0.05), 0.35);
    if (ok > 0) { card(c, x + w / 2 - 150, y + 470, 300, 56, 28, 'rgba(95,227,154,0.18)', MINT, 2); tick(c, x + w / 2 - 98, y + 498, 34, ok); txt(c, 'it worked', x + w / 2 + 16, y + 509, 32, HEAD, MINT, 'center'); }
    // cursor to the button
    if (t > this.s('browser1') && t < click + 0.5) {
      const k = ease.inOutCubic(pr(t, this.s('installurl', -0.1), 0.55));
      cursorArrow(c, lerp(x + 560, x + w / 2 + 150, k), lerp(y + 480, by + 62, k), 1.1, press);
    }
    c.restore();
    // the firmware travelling up the USB cable while it installs
    const flow = shown * pr(t, click, 0.25) * (1 - pr(t, B.roof - 0.3, 0.2));
    if (flow > 0) {
      for (let j = 0; j < 5; j++) {
        const u = 0.55 * (1 - ((t * 1.1 + j / 5) % 1));
        const p = this.bench.usbCurve.getPointAt(u);
        const [px, py] = this.bscr([p.x, p.y + 0.1, p.z]);
        if (px < x + w + 10) continue;
        c.save(); c.globalAlpha = flow; c.fillStyle = 'rgba(95,227,154,0.3)'; c.beginPath(); c.arc(px, py, 16, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#C9FFE2'; c.beginPath(); c.arc(px, py, 7, 0, Math.PI * 2); c.fill(); c.restore();
      }
    }
  }

  /** cutaway to the roof: the first 30 LEDs of a fresh install */
  private roofShot(c: C, t: number) {
    const B = this.B;
    this.badge(c, t, B.l5 + 0.05, B.l6, 'STEP 2 OF 3', 'Flash it');
    const t0 = this.s('n30', -0.1), t1 = this.s('worked', -0.2);
    const p = this.world.strips['roof']!.pts[15]!;
    const [x, y] = this.scr([p.x, p.y, p.z]);
    chip(c, 'the first 30 LEDs glow orange', Math.min(1500, x + 330), Math.min(880, y + 190), 40, { a: pr(t, t0, 0.15), fill: 'rgba(255,122,30,0.95)', col: INK, fam: DISP, scale: lerp(0.85, 1, ob(pr(t, t0, 0.35))) });
    const ok = pr(t, t1, 0.3);
    if (ok > 0) {
      const cy = Math.min(880, y + 190) + 86, cx = Math.min(1500, x + 330);
      card(c, cx - 150, cy - 30, 300, 60, 30, 'rgba(16,42,32,0.95)', MINT, 2); tick(c, cx - 92, cy, 36, ok); txt(c, 'it worked', cx + 20, cy + 11, 34, HEAD, MINT, 'center');
    }
  }

  private stepConnect(c: C, t: number) {
    const B = this.B;
    this.badge(c, t, B.l6 + 0.05, B.l7, 'STEP 3 OF 3', 'Connect');
    // Wi-Fi from the board once the phone joins it
    const tj = this.s('join');
    if (t > tj) {
      const [bx, by] = this.bscr([-2.75, 0.45, 0.3]);
      for (let j = 0; j < 3; j++) {
        const k = (((t - tj) / 1.0 + j / 3) % 1);
        c.save(); c.globalAlpha = (1 - k) * 0.8 * pr(t, tj, 0.3); c.strokeStyle = MINT; c.lineWidth = 5 * (1 - k) + 1;
        c.beginPath(); c.ellipse(bx, by, 40 + 210 * ease.outCubic(k), 26 + 130 * ease.outCubic(k), 0, -Math.PI * 0.85, -Math.PI * 0.15); c.stroke(); c.restore();
      }
    }
    const a = this.shown(t, B.l6, B.l7);
    const x = 170, y = 150, w = 440, h = 830;
    c.save(); c.translate(this.slide(t, B.l6, B.l7, -700), 0);
    phone(c, x, y, w, h, a);
    c.globalAlpha = a;
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, 46); c.clip();
    const tOpen = this.s('wledme', -0.25), tHome = this.s('home', -0.1);
    if (t < tOpen) {
      txt(c, 'Wi-Fi', x + 36, y + 110, 46, DISP, '#fff');
      const nets = ['MyHome', 'WLED-AP', 'Coffee corner'];
      nets.forEach((n, i) => {
        const ry = y + 150 + i * 90, sel = n === 'WLED-AP' && t > this.s('join');
        card(c, x + 24, ry, w - 48, 76, 20, sel ? '#2A3A6A' : '#1D1D23');
        txt(c, n, x + 54, ry + 49, 30, sel ? DISP : BODY, '#fff');
        for (let b = 0; b < 3; b++) { c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.arc(x + w - 76, ry + 52, 10 + b * 10, -Math.PI * 0.78, -Math.PI * 0.22); c.stroke(); }
      });
      const pw = pr(t, this.s('join', 0.25), 0.5);
      if (pw > 0) {
        txt(c, 'Password', x + 36, y + 478, 30, BODY, ASH);
        card(c, x + 24, y + 500, w - 48, 72, 18, '#1D1D23', '#3F4C7C', 2);
        txt(c, 'wled1234'.slice(0, Math.round(8 * pw)), x + 50, y + 548, 34, MONOB, '#fff');
        txt(c, 'the default on every', x + 36, y + 622, 30, BODY, GOLD);
        txt(c, 'WLED device', x + 36, y + 660, 30, BODY, GOLD);
      }
    } else if (t < tHome) {
      card(c, x + 24, y + 70, w - 48, 60, 30, '#1D1D23'); txt(c, 'wled.me'.slice(0, Math.round(7 * pr(t, tOpen, 0.4))), x + w / 2, y + 110, 30, MONOB, '#fff', 'center');
      txt(c, 'Welcome to WLED!', x + w / 2, y + 260, 36, DISP, '#fff', 'center');
      ['WiFi settings', 'To the controls!'].forEach((s2, i) => {
        const k = pr(t, tOpen + 0.45 + i * 0.22, 0.35), ry = y + 320 + i * 96 + (1 - ob(k)) * 30;
        if (k <= 0) return;
        c.save(); c.globalAlpha = a * clamp(k * 3);
        card(c, x + 70, ry, w - 140, 72, 36, i === 0 ? '#4A4A55' : '#222228'); txt(c, s2, x + w / 2, ry + 47, 30, HEAD, '#fff', 'center');
        c.restore();
      });
    } else {
      txt(c, 'WiFi & Network Settings', x + w / 2, y + 110, 32, DISP, '#fff', 'center');
      txt(c, 'Network name', x + 36, y + 190, 30, BODY, ASH);
      card(c, x + 24, y + 206, w - 48, 68, 16, '#1D1D23'); txt(c, 'MyHome'.slice(0, Math.round(6 * pr(t, tHome, 0.35))), x + 50, y + 252, 30, MONO, '#fff');
      txt(c, 'Network password', x + 36, y + 330, 30, BODY, ASH);
      card(c, x + 24, y + 346, w - 48, 68, 16, '#1D1D23'); txt(c, '••••••••'.slice(0, Math.round(8 * pr(t, tHome + 0.3, 0.35))), x + 50, y + 392, 34, MONO, '#fff');
      txt(c, 'AP password: change it!', x + 36, y + 470, 31, HEAD, GOLD);
      const ok = pr(t, this.s('network', -0.05), 0.3);
      card(c, x + 70, y + 520, w - 140, 74, 37, ok > 0 ? 'rgba(95,227,154,0.95)' : '#4A4A55');
      txt(c, ok > 0 ? 'Connected' : 'Save & Connect', x + w / 2, y + 568, 30, HEAD, ok > 0 ? INK : '#fff', 'center');
    }
    c.restore();
    c.restore();
    chip(c, 'change the default password', 1420, 250, 34, { a: win(t, this.s('join', 0.7), B.l7 - 0.02), dot: GOLD });
  }

  private remote(c: C, t: number) {
    const B = this.B;
    const x = 1390, y = 100, w = 440, h = 870;
    const a = this.shown(t, B.l7, B.l8 + 0.1);
    c.save(); c.translate(this.slide(t, B.l7, B.l9, 560), 0);
    phone(c, x, y, w, h, a);
    c.globalAlpha = a;
    const tc = this.s('color2'), te = this.s('effect', -0.25), tsp = this.s('speed'), tin = this.s('intensity');
    const st: UiState = t < te
      ? { tab: 'colors', bright: 0.92, hue: lerp(0.12, 0.52, oc(pr(t, tc - 0.3, 0.45))), sat: lerp(0.55, 0.95, oc(pr(t, tc - 0.3, 0.45))), press: clamp(1 - Math.abs(t - tc - 0.1) / 0.12) }
      : { tab: 'effects', bright: 0.92, hue: 0.5, sat: 0.9, effect: t > this.s('effect', 0.08) ? 'Chase' : 'Solid', speed: lerp(0.45, 0.9, oc(pr(t, tsp, 0.45))), intensity: lerp(0.35, 0.85, oc(pr(t, tin, 0.45))) };
    wledUI(c, x, y, w, h, st);
    // the pointer
    let px: number, py: number;
    const ry = y + 52 + 84 + 30 + 104 + 2 * 58 + 24, sy = y + 52 + 84 + 30 + 104 + EFFECT_ROWS.length * 58 + 10 + 20;
    if (t < te) { const k = oc(pr(t, tc - 0.35, 0.45)); px = lerp(x + 330, x + 220 - 108, k); py = lerp(y + 520, y + 52 + 84 + 30 + 160 + 18, k); }
    else if (t < tsp - 0.3) { const k = ease.inOutCubic(pr(t, te, 0.35)); px = lerp(x + 112, x + 250, k); py = lerp(y + 344, ry + 10, k); }
    else if (t < tin - 0.25) { const k = ease.inOutCubic(pr(t, tsp - 0.3, 0.28)); const v = lerp(0.45, 0.9, oc(pr(t, tsp, 0.45))); px = lerp(x + 250, x + 162 + (w - 222) * v, k); py = lerp(ry + 10, sy, k); }
    else { const k = ease.inOutCubic(pr(t, tin - 0.25, 0.25)); const v = lerp(0.35, 0.85, oc(pr(t, tin, 0.45))); const v2 = lerp(0.45, 0.9, 1); px = lerp(x + 162 + (w - 222) * v2, x + 162 + (w - 222) * v, k); py = lerp(sy, sy + 46, k); }
    const hit = (at: number) => clamp(1 - Math.abs(t - at) / 0.16);
    const drag = (t >= tsp && t < tsp + 0.45) || (t >= tin && t < tin + 0.45) ? 0.6 : 0;
    if (t > B.l7 + 0.3) tap(c, px, py, Math.max(hit(tc + 0.15), hit(this.s('effect', 0.08)), drag));
    c.restore();
    this.remoteHead(c, t, a);
  }

  /** the remote's headline, control pills and address; it outlives the beat a moment so INTENSITY is read */
  private remoteHead(c: C, t: number, a: number) {
    const B = this.B, x = 1390, w = 440, t1 = B.l8 + 0.25;
    // the point, as big type, and the four controls lighting as they are named
    const t0 = this.s('browser2', -0.2);
    if (t < t1) {
      c.save(); c.globalAlpha = clamp((t1 - t) / 0.1); c.translate(-ease.inCubic(pr(t, t1 - 0.18, 0.18)) * 140, 0);
      c.save(); c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = 18;
      kin(c, 'YOUR BROWSER IS THE REMOTE', 90, 170, 62, DISP, BONE, t, t0, { stagger: 0.018 });
      c.restore();
      let cx = 90;
      ([['COLOR', 'color2'], ['EFFECT', 'effect'], ['SPEED', 'speed'], ['INTENSITY', 'intensity']] as [string, string][]).forEach(([label, key], i) => {
        const on = pr(t, this.s(key, -0.05), 0.25), k = ob(on);
        const w2 = measure(label, DISP, 40) + 44;
        c.save(); c.globalAlpha *= pr(t, t0 + 0.25 + i * 0.06, 0.25);
        c.translate(cx + w2 / 2, 236); c.scale(1 + 0.12 * Math.max(0, k - on), 1 + 0.12 * Math.max(0, k - on));
        card(c, -w2 / 2, -34, w2, 68, 34, on > 0 ? GOLD : 'rgba(14,18,34,0.85)', on > 0 ? undefined : 'rgba(150,170,230,0.3)');
        txt(c, label, 0, 14, 40, DISP, on > 0 ? INK : 'rgba(243,238,228,0.55)', 'center');
        c.restore();
        cx += w2 + 18;
      });
      c.restore();
    }
    // the address bar: the device's own local name (wled.me only works on its setup hotspot); it stays with the phone
    chip(c, 'http://wled-a1b2c3.local', x + w / 2, 50, 30, { a: a * pr(t, this.s('browser2', -0.1), 0.3), fam: MONOB, fill: '#1A1F36', line: 'rgba(150,170,230,0.45)' });
  }

  private segments(c: C, t: number) {
    const B = this.B;
    const x = 1390, y = 100, w = 440, h = 870;
    // the phone is already on screen from the remote beat: only fade it out
    const a = clamp((B.l9 - t) / 0.1);
    c.save(); c.translate(this.slide(t, B.l7, B.l9, 560), 0);
    phone(c, x, y, w, h, a);
    c.globalAlpha = a;
    const tp = this.s('preset1', -0.35), split = pr(t, this.s('fire', -0.1), 0.2);
    const segs = [
      { name: 'Roof', fx: 'Fire 2012', col: '#FF7A45', on: pr(t, this.s('fire', -0.1), 0.3) },
      { name: 'Windows', fx: 'Aurora', col: '#5FE39A', on: pr(t, this.s('aurora', -0.1), 0.3) },
      { name: 'Fence', fx: 'Chase', col: '#FF5A6E', on: pr(t, this.s('window', 0.15), 0.3) },
      { name: 'Tree', fx: 'Twinkle', col: '#FFC247', on: pr(t, this.s('save', -0.25), 0.3) },
    ];
    // before the split there is one segment, as in the real UI
    const rows = split > 0 ? segs : [{ name: 'Segment 0', fx: 'Chase', col: '#FF5A6E', on: 1 }];
    // the fireworks look was saved earlier; this one is saved now
    const st: UiState = t < tp
      ? { tab: 'segments', bright: 0.92, hue: 0.1, sat: 1, segs: rows }
      : { tab: 'presets', bright: 0.92, hue: 0.1, sat: 1, presets: [{ name: 'Winter night', a: pr(t, this.s('preset1', -0.15), 0.35) }, { name: 'Fireworks', a: 1 }] };
    wledUI(c, x, y, w, h, st);
    c.restore();
    this.remoteHead(c, t, a);
    // zone labels on the house
    const zl: [string, V3, number, number, string][] = [
      ['ROOF · Fire 2012', [0, 7.75, 3.9], 0, -52, '#FF7A45'],
      ['WINDOWS · Aurora', [2.7, 2.6, 3.7], 165, -90, '#5FE39A'],
      ['FENCE · Chase', [5.6, 1.05, 6.6], 60, 92, '#FF5A6E'],
      ['TREE · Twinkle', [TREE.x, TREE.h + 0.5, TREE.z], 0, -52, '#FFC247'],
    ];
    zl.forEach(([s2, p, dx, dy, col], i) => {
      const al = segs[i]!.on * win(t, B.l8, B.l9 - 0.02, 0.01, 0.08);
      if (al <= 0) return;
      const [sx, sy] = this.scr(p);
      const k = ob(segs[i]!.on);
      c.save(); c.globalAlpha = al;
      c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + dx * k, sy + dy * k * 0.7); c.stroke();
      chip(c, s2, sx + dx * k, sy + dy * k, 30, { col, line: col, fam: DISP, fill: 'rgba(7,11,24,0.92)' });
      c.restore();
    });
  }

  private setup(c: C, t: number) {
    const B = this.B;
    const a = this.shown(t, B.l9, B.l10);
    const x = 990, y = 130, w = 860, h = 770;
    c.save(); c.translate(this.slide(t, B.l9, B.l10, 940), 0);
    panel(c, x, y, w, h, a);
    c.globalAlpha = a;
    txt(c, 'Time setup', x + 44, y + 70, 50, DISP, BONE);
    txt(c, 'Config → Time & Macros', x + 46, y + 116, 30, BODY, ASH);
    c.fillStyle = 'rgba(150,170,230,0.2)'; c.fillRect(x + 44, y + 136, w - 88, 2);
    const t0n = this.s('midnight2', 0.15), t1 = this.s('overlay', -0.05), t2 = this.s('mode'), t3 = this.s('goal'), t4 = this.s('fwp');
    // [label, has a check box, time, value]
    const rows: [string, boolean, number, string?][] = [
      ['NTP time + your time zone', true, t0n],
      ['Analog Clock overlay', true, t1, 'LEDs 0–123'],
      ['Countdown Mode', true, t2],
      ['Countdown Goal', false, t3, '2027-01-01 00:00'],
      ['Countdown-Over Preset', false, t4, '2 · Fireworks'],
    ];
    rows.forEach(([label, box, t0, val], i) => {
      const ry = y + 154 + i * 98;
      const on = pr(t, t0, 0.3);
      const act = win(t, t0 - 0.05, t0 + 0.9, 0.1, 0.3);
      card(c, x + 30, ry, w - 60, 86, 18, act > 0.02 ? `rgba(255,194,71,${0.16 * act})` : 'rgba(255,255,255,0.03)', act > 0.02 ? `rgba(255,194,71,${0.7 * act})` : undefined);
      txt(c, label, x + 56, ry + 55, 34, HEAD, BONE);
      if (box) {
        card(c, x + w - 116, ry + 18, 50, 50, 12, on > 0 ? '#1E3A2D' : '#101427', on > 0 ? MINT : '#4A5480', 2);
        tick(c, x + w - 91, ry + 44, 30, on, MINT, 6);
      }
      if (val) {
        const vw = box ? 230 : 320, vx = x + w - (box ? 116 + 16 + vw : 66 + vw);
        const vk = box ? pr(t, t0 + 0.45, 0.3) : on;
        card(c, vx, ry + 14, vw, 58, 14, '#0C1022', vk > 0 ? GOLD : '#4A5480', 2);
        txt(c, val.slice(0, Math.round(val.length * clamp(vk * 1.2))), vx + 18, ry + 54, 31, MONOB, vk > 0 ? GOLD : ASH);
      }
    });
    // v16.1.0 takes the overlay colour from the first selected segment (the main segment only when none is selected)
    c.globalAlpha = a * pr(t, t2, 0.3);
    txt(c, 'The countdown uses the first selected segment’s', x + w / 2, y + 690, 32, HEAD, GOLD, 'center');
    txt(c, 'Bg colour (black by default): pick one.', x + w / 2, y + 734, 32, HEAD, GOLD, 'center');
    c.restore();
  }

  private countdown(c: C, t: number) {
    const B = this.B, tz = this.tz, c0 = this.tc0;
    const st = snap(t);
    const p = pr(st, c0, tz - c0);
    // the overlay counts its last minute: the clock runs from 1:00 to zero, sped up, as the roof fills
    const left = Math.max(0, Math.ceil(60 * (1 - p) - 0.001));
    const a = win(t, B.l10, B.catch, 0.14, 0.12);
    if (st < tz + 0.26) {
      const clock = left >= 60 ? '00:01:00' : `00:00:${String(left).padStart(2, '0')}`;
      const pop = left === 0 ? lerp(1.14, 1, oc((t - tz) / 0.2)) : 1;
      c.save(); c.translate(W / 2, 191); c.scale(pop, pop);
      dots(c, clock, 0, -63, 21, left === 0 ? '#FF9A45' : '#FFD27A', a * (1 - pr(st, tz + 0.12, 0.12)));
      c.restore();
      chip(c, 'goal: 1 Jan 2027, 00:00 · sped up', W / 2, 304, 30, { a: a * (1 - pr(t, tz - 0.1, 0.15)), fam: MONOB });
    }
    if (st >= tz + 0.24) {
      const step = 30, x0 = W / 2 - (4 * 6 * step - step) / 2;
      [...'2027'].forEach((ch, i) => {
        const k = pr(t, tz + 0.24 + i * 0.06, 0.4);
        if (k > 0) dots(c, ch, x0 + i * 6 * step + 2.5 * step, 140 + (1 - ease.outBack(k)) * 70, step, '#FFE2A0', a * clamp(k * 3));
      });
    }
    const t1 = this.s('fwz', -0.05);
    if (t > t1) {
      const al = win(t, t1, B.catch - 0.05, 0.12, 0.12);
      // a dark plate: gold type over gold and pink bursts was hard to read
      const pw = measure('WLED APPLIES THE PRESET: FIREWORKS', DISP, 50) + 64;
      c.save(); c.globalAlpha = al; card(c, W / 2 - pw / 2, 356, pw, 74, 37, 'rgba(7,11,24,0.74)'); c.restore();
      c.save(); c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = 18; c.globalAlpha = win(t, t1, B.catch - 0.05, 0.01, 0.12);
      kin(c, 'WLED APPLIES THE PRESET: FIREWORKS', W / 2, 406, 50, DISP, GOLD, t, t1, { center: true, stagger: 0.012 });
      c.restore();
    }
  }

  private update161(c: C, t: number) {
    const B = this.B;
    const a = this.shown(t, B.update, B.end);
    const x = 80, y = 150, w = 640, h = 720;
    c.save(); c.translate(this.slide(t, B.update, B.end, -760), 0);
    panel(c, x, y, w, h, a);
    c.globalAlpha = a;
    txt(c, 'WLED 16.1.0', x + 46, y + 100, 76, DISP, BONE);
    txt(c, '"Christmas update"', x + 46, y + 152, 34, HEAD, BONE);
    txt(c, 'released 25 Dec 2026', x + 46, y + 196, 30, BODY, ASH);
    // already running it? the version bar fills as the voice says to update
    const up = ease.inOutCubic(pr(t, this.s('update', -0.05), Math.max(0.6, this.s('v161', 0.35) - this.s('update'))));
    chip(c, 'your version', x + 160, y + 262, 30, { a, fam: HEAD });
    card(c, x + 290, y + 254, 160, 16, 8, '#232946');
    if (up > 0) card(c, x + 290, y + 254, Math.max(16, 160 * up), 16, 8, up >= 1 ? MINT : GOLD);
    chip(c, '16.1.0', x + 530, y + 262, 34, { a, fam: MONOB, fill: up >= 1 ? 'rgba(95,227,154,0.95)' : 'rgba(14,18,34,0.9)', col: up >= 1 ? INK : BONE, scale: 1 + 0.12 * Math.max(0, 1 - Math.abs(t - this.s('v161', 0.4)) / 0.2) });
    card(c, x + 46, y + 320, 360, 210, 22, '#171C33', '#4A5480', 2);
    card(c, x + 76, y + 338, 300, 40, 20, '#0C1022'); txt(c, 'a web page you visit', x + 226, y + 367, 28, BODY, ASH, 'center');
    txt(c, 'change settings', x + 226, y + 434, 34, HEAD, BONE, 'center');
    txt(c, 'install firmware', x + 226, y + 492, 34, HEAD, BONE, 'center');
    // inside the panel's translate, so they leave with it
    chip(c, 'security fixes: update now', x + w / 2, y + 596, 34, { a: a * pr(t, this.s('v161', 0.1), 0.25), fill: 'rgba(232,64,90,0.95)', col: '#fff', fam: DISP, scale: lerp(0.85, 1, ob(pr(t, this.s('v161', 0.1), 0.35))) });
    chip(c, 'also new: the Xmas Twinkle effect', x + w / 2, y + 668, 30, { a: a * pr(t, this.s('christmas', -0.1), 0.3), col: GOLD });
    c.restore();
    // the requests head for the real house and stop at the shield
    const [hx, hy] = this.scr([-5.4, 3.2, 3.6]);
    const sx = Math.max(hx - 70, x + w + 90), sy = hy;
    const k0 = this.s('stops', -0.1), block = this.s('changing', -0.15);
    const out = 1 - ease.inCubic(pr(t, B.end - 0.22, 0.22));
    for (let j = 0; j < 2; j++) {
      const x0 = x + 406, y0 = y + 424 + j * 58, x1 = sx - 74, y1 = sy - 24 + j * 48;
      const go = pr(t, k0 + j * 0.15, 0.45);
      if (go <= 0) continue;
      c.save(); c.globalAlpha = a * out;
      c.strokeStyle = go >= 1 ? BLOOD : GOLD; c.lineWidth = 6; c.setLineDash([14, 10]); c.lineDashOffset = -t * 60;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(lerp(x0, x1, go), lerp(y0, y1, go)); c.stroke(); c.setLineDash([]);
      if (go >= 1) { c.lineWidth = 8; c.beginPath(); c.moveTo(x1 + 4, y1 - 16); c.lineTo(x1 + 36, y1 + 16); c.moveTo(x1 + 36, y1 - 16); c.lineTo(x1 + 4, y1 + 16); c.stroke(); }
      c.restore();
    }
    const sk = ob(pr(t, block, 0.35));
    if (sk > 0) {
      c.save(); c.globalAlpha = a * out; c.translate(sx, sy); c.scale(sk * 1.25, sk * 1.25);
      c.beginPath(); c.moveTo(0, -92); c.lineTo(62, -64); c.quadraticCurveTo(62, 46, 0, 92); c.quadraticCurveTo(-62, 46, -62, -64); c.closePath();
      c.fillStyle = 'rgba(95,227,154,0.22)'; c.fill(); c.strokeStyle = MINT; c.lineWidth = 6; c.stroke();
      tick(c, 0, 0, 56, pr(t, block + 0.15, 0.3), MINT, 10);
      c.restore();
    }
    const [lx, ly] = this.scr([0, 8.9, 3.6]);
    chip(c, 'your lights', lx, Math.max(120, ly), 34, { a: a * out * pr(t, B.update + 0.3, 0.25), fam: DISP });
  }

  private catchPower(c: C, t: number) {
    const B = this.B;
    const a = win(t, B.catch, B.check, 0.08, 0.06);
    const st = ob(pr(t, this.s('catch', -0.15), 0.35));
    c.save(); c.translate(470, 150); c.scale(lerp(1.4, 1, st), lerp(1.4, 1, st)); c.globalAlpha = a * pr(t, this.s('catch', -0.15), 0.1);
    card(c, -350, -58, 700, 106, 18, 'rgba(232,64,90,0.95)');
    kin(c, 'THE CATCH: POWER', 0, 18, 56, DISP, '#fff', t, this.s('catch', -0.12), { center: true, stagger: 0.02 });
    c.restore();
    this.currentDots(c, t, a, this.s('power2'));
    const t0 = this.s('v5', -0.2);
    const pa = this.shown(t, t0, B.check);
    if (pa <= 0) return;
    // the panel grows with its content instead of waiting half empty
    const grow = oc(pr(t, this.s('n100', -0.35), 0.5));
    const x = 1150, y = 180, w = 700, h = lerp(410, 660, grow);
    c.save(); c.translate(this.slide(t, t0, B.check, 820), 0);
    panel(c, x, y, w, h, pa);
    c.globalAlpha = pa;
    txt(c, '5 V WS281x strip · per LED', x + 50, y + 76, 34, HEAD, ASH);
    const full = ob(pr(t, this.s('v5', 0.15), 0.35));
    if (full > 0) { c.save(); c.translate(x + 50, y + 176); c.scale(lerp(0.85, 1, full), lerp(0.85, 1, full)); c.globalAlpha = pa * clamp(full * 2); txt(c, 'FULL WHITE', 0, 0, 92, DISP, BONE); c.restore(); }
    // the meter rises while "full white" is said and is full on the figure; the figures arrive whole (never a counting value)
    const m = 55 * ease.inOutCubic(pr(t, this.s('full'), this.s('n55', -0.1) - this.s('full')));
    card(c, x + 50, y + 214, w - 100, 40, 20, '#1A1F36');
    if (m > 0.5) {
      const gr = c.createLinearGradient(x + 50, 0, x + w - 50, 0);
      gr.addColorStop(0, '#FFD27A'); gr.addColorStop(1, '#FF7A45');
      card(c, x + 50, y + 214, Math.max(40, ((w - 100) * m) / 60), 40, 20, gr as unknown as string);
    }
    const figure = (s: string, at: number, fy: number, size: number, col: string) => {
      const k = pr(t, at, 0.35);
      if (k <= 0) return;
      c.save(); c.globalAlpha *= clamp(k * 3); c.translate(x + 50, fy); c.scale(lerp(0.8, 1, ob(k)), lerp(0.8, 1, ob(k))); txt(c, s, 0, 0, size, DISP, col); c.restore();
    };
    figure('≈ 55 mA', this.s('n55', -0.15), y + 342, 86, GOLD);
    c.globalAlpha = pa * pr(t, this.s('n100', -0.15), 0.25);
    c.fillStyle = 'rgba(150,170,230,0.2)'; c.fillRect(x + 50, y + 378, w - 100, 2);
    txt(c, '100 LEDs × 55 mA', x + 50, y + 446, 48, MONOB, BONE);
    c.globalAlpha = pa;
    figure('≈ 5.5 A', this.s('five', -0.15), y + 578, 130, EMBER);
    c.globalAlpha = pa * pr(t, this.s('n100', 0.15), 0.3);
    txt(c, 'source: WLED docs (LED settings, mA/LED)', x + 50, y + 634, 30, BODY, ASH);
    c.restore();
  }

  /** current flowing from the supply (and data from the board) along the wires into the strip */
  private currentDots(c: C, t: number, a: number, t0: number) {
    const k = a * pr(t, t0, 0.3);
    if (k <= 0) return;
    ([[0, '#FFD27A', 0.9], [1, '#9DFFC8', 1.4], [2, '#E8E8EE', 0.9], [4, '#FFD27A', 0.7]] as [number, string, number][]).forEach(([wi, col, sp]) => {
      const curve = this.bench.wires[wi]!.curve;
      for (let j = 0; j < 4; j++) {
        const u = (t * sp + j / 4) % 1;
        const p = curve.getPointAt(u);
        const [x, y] = this.bscr([p.x, p.y, p.z]);
        c.save(); c.globalAlpha = k * clamp(Math.min(u, 1 - u) * 6);
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = col; c.globalAlpha *= 0.35; c.beginPath(); c.arc(x, y, 14, 0, Math.PI * 2); c.fill();
        c.globalAlpha /= 0.35; c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.fill();
        c.restore();
      }
    });
  }

  private checklist(c: C, t: number) {
    const B = this.B;
    const a = this.shown(t, B.check, B.update);
    this.currentDots(c, t, a * (1 - pr(t, B.update - 0.2, 0.2)), B.check);
    const x = 80, y = 180, w = 800, h = 660;
    c.save(); c.translate(this.slide(t, B.check, B.update, -940), 0);
    panel(c, x, y, w, h, a);
    c.globalAlpha = a;
    txt(c, 'Before you buy', x + 48, y + 86, 52, DISP, BONE);
    // the fuse: "not optional" on the official 5 V wiring diagram
    const rows: [string, number][] = [['a proper power supply', this.s('supply', -0.1)], ['thick enough wire', this.s('wire2', -0.05)], ['a fuse on the supply lead', this.s('wire2', 0.55)], ['the brightness limiter, set', this.s('limiter', -0.1)]];
    rows.forEach(([s2, t0], i) => {
      const ry = y + 118 + i * 82, k = pr(t, t0, 0.35);
      card(c, x + 48, ry, 60, 60, 14, k > 0 ? '#163527' : '#101427', k > 0 ? MINT : '#4A5480', 2);
      tick(c, x + 78, ry + 31, 40, k);
      txt(c, s2, x + 134, ry + 44, 42, HEAD, k > 0 ? BONE : ASH);
    });
    // the limiter at work: brightness comes down so the draw stays inside the supply
    const dim = ease.inOutCubic(pr(t, this.s('brightness'), 0.7));
    c.globalAlpha = a * pr(t, this.s('brightness', -0.25), 0.25);
    txt(c, 'brightness', x + 134, y + 478, 30, BODY, ASH);
    card(c, x + 300, y + 458, 440, 24, 12, '#232946');
    card(c, x + 300, y + 458, 440 * lerp(1, 0.45, dim), 24, 12, dim > 0.95 ? MINT : GOLD);
    c.globalAlpha = a;
    c.fillStyle = 'rgba(150,170,230,0.2)'; c.fillRect(x + 48, y + 512, w - 96, 2);
    // quieter than the ticked rows, so the eye reads the rows first
    txt(c, 'photosensitive epilepsy?', x + 48, y + 564, 32, BODY, ASH);
    txt(c, 'the project recommends not using WLED', x + 48, y + 608, 32, BODY, ASH);
    c.restore();
  }

  private ending(c: C, t: number) {
    const B = this.B;
    const a = pr(t, B.end + 0.05, 0.25);
    c.save(); c.shadowColor = 'rgba(255,190,70,0.6)'; c.shadowBlur = 40;
    kin(c, 'WLED', W / 2, 212, 170, DISP, BONE, t, this.s('what', -0.25), { center: true, a, stagger: 0.07 });
    c.restore();
    const q = this.s('yours', -0.1);
    chip(c, 'What would yours do at midnight?', W / 2, 294, 44, { a: pr(t, q, 0.2), fam: DISP, fill: 'rgba(255,194,71,0.95)', col: INK, scale: lerp(0.85, 1, ob(pr(t, q, 0.35))) });
    chip(c, 'free · open source · github.com/wled/WLED', W / 2, 370, 30, { a: pr(t, this.s('what', 0.05), 0.2), fam: MONOB });
    subscribe(c, t, this.s('subscribe', -0.15), this.ctx.end + 1, { x: 1590, y: 660, s: 0.65, dark: true });
  }

  override top(c: C, f: Frame) {
    const t = f.t, B = this.B;
    // "saved" stays up into the next screen so it can be read
    const sv = this.s('save', -0.1);
    chip(c, 'saved as a preset', 340, 150, 42, { a: win(t, sv, sv + 2.1), fill: 'rgba(95,227,154,0.95)', col: INK, fam: DISP, scale: lerp(0.8, 1, ob(pr(t, sv, 0.35))) });
    // the mid-video subscribe reminder (P15), in the empty top-left once the remote headline has left
    const sr = this.s('split', 0.3);
    subscribe(c, t, sr, sr + 1.9, { x: 320, y: 200, s: 0.55, dark: true });
    illTag(c, 1 - pr(t, B.end + 0.2, 0.3) * 0.4, t < B.l2 || (t >= B.l10 && t < B.catch));
    drawCaps(c, this.chunks, t, {
      cx: W / 2, y: 985, rise: 14,
      before: (ctx, box) => {
        ctx.globalAlpha = box.a * 0.72;
        ctx.fillStyle = 'rgba(5,8,18,0.9)'; ctx.beginPath(); ctx.roundRect(box.x - 26, box.y - box.size * 0.98, box.w + 52, box.size * 1.36, box.size * 0.45); ctx.fill();
        ctx.globalAlpha = 1;
      },
      word: (ctx, d) => {
        ctx.globalAlpha = d.a;
        if (d.state === 'on') { ctx.fillStyle = GOLD; ctx.beginPath(); ctx.roundRect(d.x - 8, d.y - d.size * 0.86, d.w + 16, d.size * 1.13, d.size * 0.24); ctx.fill(); }
        txt(ctx as C, d.s, d.x, d.y, d.size, DISP, d.state === 'on' ? INK : d.state === 'future' ? 'rgba(243,238,228,0.62)' : BONE);
        ctx.globalAlpha = 1;
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, B = this.B;
    const kick = (t0: number) => (t >= t0 ? 0.03 * Math.exp(-(t - t0) / 0.18) : 0);
    const beat = t >= B.l3 && t < B.l4 ? this.montageAt(t) : null;
    // each tick of the hook countdown lands with a small push
    const tick2 = t < B.l2 ? this.ticks.slice(1, 5).reduce((s, t0) => s + (t >= t0 ? 0.015 * clamp((t - t0) / 0.07) * Math.exp(-(t - t0) / 0.12) : 0), 0) : 0;
    const zoom = 1 + kick(this.tfw) + kick(this.tz) + tick2 + kick(B.l10) * 0.5 + (beat && beat.i > 0 ? 0.012 * Math.exp(-beat.since / 0.12) : 0);
    return { bloom: 0.62, bloomThreshold: 0.82, halation: 0.18, ca: 0.6, grain: 0.035, vignette: 0.38, zoom, paper: 0, frame: 0 };
  }
}
