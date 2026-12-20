// The Meshtastic video (theme `strata`): a laser-cut plywood topographic model on a night workbench; small radios with status LEDs; a message
// is a wavefront of light that climbs the stepped surface, hops from radio to radio and is blocked by ridges.
//   0.0  hook: the phone says No Service, a radio lights up and its wave crosses the model; the odometer lands on 354 km
//   7.1  the name is laser-engraved on a birch plaque; FREE / OPEN SOURCE / GPL-3.0 chips; the links of the mesh light up; NO INTERNET, NO CELL SERVICE
//  16.0  the phone talks to the radio over Bluetooth; the radio broadcasts over LoRa; the neighbours repeat
//  23.5  the clever part: a random wait that is shorter for a weaker signal, the farthest node repeats first, the others cancel
//  32.3  the hop limit: a ticket with three lit punches loses one per repeat; at zero nobody repeats; "Really, 3 is fine."
//  39.9  how far: several km vs the project's 354 km record between two towers in Argentina (an atmospheric duct); air record 206 km
//  50.1  setup: antenna first, flash from Chrome or Edge, set the region, pair the app
//  58.9  the catch: the default key AQ== is published; not as secure as Signal
//  65.8  short messages (about 200 bytes), 1.07 kbit/s default preset, no nodes nearby = no mesh
//  73.9  the mesh relights, the name again, the subscribe card
// Every number is the project's own (FACTS.md rows in the comments); everything drawn is an ILLUSTRATION and says so.
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { font, measure } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';
import { drawCaps } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { tag, lin } from '@kit/_ui';
import {
  Strata, camPath, BONE, SIG, BLOOD, ACID, ASH, GRAPH, CHAR, BIRCH, MONO, MONOM, MONOB, DISPW, DISP, DISPM,
  rr, lab, txt, rgb, pr, ob, win, type NodeSpec, type CamPose,
} from '@ep/strata';
import { chip, plaque, engrave, gauge, bars, ticket, padlock, noIcon, quoteCard, EMB } from '@ep/ui';

type C = CanvasRenderingContext2D;
const sine = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u);
/** one bar of the music (88 bpm, 4/4) */
const BAR_S = (4 * 60) / 88;
const LIME = lin(SIG, 1);

export const N = { YOU: 0, N1: 1, N2: 2, R1: 3, R2: 4, M: 5, S: 6, C: 7, D: 8, E: 9, F: 10, L: 11 } as const;
const SPECS: NodeSpec[] = [
  { id: 'you', u: 0.10, v: 0.70 },
  { id: 'n1', u: 0.165, v: 0.615 },
  { id: 'n2', u: 0.20, v: 0.80 },
  { id: 'r1', u: 0.268, v: 0.444, peak: true },
  { id: 'r2', u: 0.293, v: 0.259, peak: true },
  { id: 'm', u: 0.46, v: 0.52 },
  { id: 's', u: 0.60, v: 0.52 },
  { id: 'c', u: 0.64, v: 0.193, peak: true, role: 'router', ant: 0.8 },
  { id: 'd', u: 0.824, v: 0.319, peak: true },
  { id: 'e', u: 0.833, v: 0.785, peak: true },
  { id: 'f', u: 0.473, v: 0.867, peak: true },
  { id: 'l', u: 0.079, v: 0.274, peak: true },
];
/** which radios hear each other (the links of the mesh) */
const LINKS: [number, number][] = [
  [N.YOU, N.N1], [N.YOU, N.N2], [N.N1, N.N2], [N.N1, N.R1], [N.R1, N.R2], [N.R1, N.M], [N.M, N.S], [N.M, N.C], [N.R2, N.C], [N.S, N.C],
  [N.S, N.D], [N.S, N.E], [N.C, N.D], [N.M, N.F], [N.F, N.E], [N.L, N.R2], [N.L, N.R1],
];

interface Tx { n: number; t0: number; speed: number; A: number; W: number; reach: number; life?: number }
interface Flash { n: number; t0: number; dur: number }

export default class MeshtasticVideo extends Strata {
  L: number[] = [];
  tx: Tx[] = [];
  flashes: Flash[] = [];
  ledK: [number, number][][] = SPECS.map(() => [[0, 0.22]]);
  camFn!: ReturnType<typeof camPath>;
  // the hop-limit chain: YOU -> R1 -> M -> S -> E
  chain = [N.YOU, N.R1, N.M, N.S, N.E];
  tChain: number[] = [];
  // the flooding demo (the cluster YOU, N1, N2, R1)
  fl = { t0: 0, wait: [0, 0, 0] as number[], tR: 0 };
  dimK: [number, number][] = [[0, 1]];
  odoCv: HTMLCanvasElement | null = null;

  nodeSpecs() { return SPECS; }

  build() {
    this.take('Your phone says', ['your', 'phone', 'says', 'no', 'service', 'this', 'radio', 'still', 'texts', 'the', 'projects', 'record', 'link', ['n354', '354'], 'kilometers']);
    this.take("It's called", ['called', 'meshtastic', 'free', 'opensource', 'firmware', 'turns', 'small', 'lora', 'radios', 'into', 'mesh', 'with', 'internet', 'cell', ['service2', 'service']]);
    this.take('Your phone talks', [['phone2', 'phone'], 'talks', 'bluetooth', ['radio2', 'radio'], 'broadcasts', ['over1', 'over', 0], ['over2', 'over', 1], ['lora2', 'lora'], 'any', 'node', 'hears', ['repeat2', 'repeat']]);
    this.take("Here's the clever", ['clever', 'waits', 'random', 'time', 'shorter', ['signal3', 'signal'], 'weak', 'distant', 'nodes', 'tend', ['repeat3', 'repeat'], 'first', 'carry', 'furthest']);
    this.take('Each repeat', ['each', 'repeat', 'lowers', 'hop', 'limit', 'zero', 'nobody', 'repeats', 'default', 'three', 'docs', 'really', ['three2', 'three', 1], 'fine']);
    this.take('How far?', ['how', 'far', 'several', ['kilometers2', 'kilometers'], 'project', ['record2', 'record'], 'page', 'lists', ['n354b', '354'], 'between', 'two', 'towers', 'argentina', 'riding', 'atmospheric', 'duct']);
    this.take('To start', ['start', 'attach', 'antenna', 'powering', 'damage', 'flash', 'chrome', 'edge', 'region', 'pair', 'app']);
    this.take('Now the catch', ['catch', ['default4', 'default'], 'key', 'published', 'anyone', 'read', ['docs4', 'docs'], 'secure', ['signal4', 'signal']]);
    this.take('Messages are short', ['messages', 'short', ['n200', '200'], 'bytes', 'preset', 'tops', 'kilobit', 'second', ['nodes5', 'nodes'], 'nearby', ['no1', 'no', 0], ['no2', 'no', 1], ['mesh5', 'mesh']]);
    this.take("That's Meshtastic", [['meshtastic9', 'meshtastic'], ['free9', 'free'], ['opensource9', 'opensource'], ['mesh9', 'mesh'], 'places', ['signal9', 'signal'], 'subscribe', 'tool', 'day']);
    this.L = this.ctx.lyrics.lines.map((l) => l.start);
    this.camFn = camPath(this.camKeys());
  }

  override init() {
    super.init();
    this.antLift = this.nodes.map(() => 0);
    this.story();
  }

  // ------------------------------------------------------------------ the radio story
  hop(n: number, t0: number, to: number[], o: { speed?: number; A?: number; W?: number; reach?: number } = {}) {
    const speed = o.speed ?? 6, A = o.A ?? 1;
    this.tx.push({ n, t0, speed, A, W: o.W ?? 0.22, reach: o.reach ?? 20 });
    for (const j of to) this.flashes.push({ n: j, t0: t0 + this.dist(n, j) / speed, dur: 0.5 });
  }
  setLed(n: number, ks: [number, number][]) { this.ledK[n] = ks; }
  dist(a: number, b: number) { const p = this.nodes[a]!, q = this.nodes[b]!; return Math.hypot(p.ax - q.ax, p.ay - q.ay, p.az - q.az); }
  ledAt(i: number, t: number) { const ks = this.ledK[i]!; if (t <= ks[0]![0]) return ks[0]![1]; for (let k = 1; k < ks.length; k++) { const a = ks[k - 1]!, b = ks[k]!; if (t <= b[0]) return lerp(a[1], b[1], sine(clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0])))); } return ks[ks.length - 1]![1]; }

  story() {
    const L = this.L;
    // ---- hook: YOU lights up on "This radio", transmits on "still", the wave runs across the model, every radio it reaches stays lit
    const t0 = this.s('still', -0.05);
    this.setLed(N.YOU, [[0, 0.22], [this.s('this', -0.1), 0.22], [this.s('this', 0.25), 1]]);
    const arr = (a: number, b: number, sp: number, at: number) => at + this.dist(a, b) / sp;
    this.hop(N.YOU, t0, [N.N1, N.N2, N.R1], { speed: 5.2, A: 1.0, reach: 14 });
    const tR1 = arr(N.YOU, N.R1, 5.2, t0) + 0.28;
    this.hop(N.R1, tR1, [N.R2, N.M, N.N1], { speed: 5.8, A: 0.9, reach: 12 });
    const tM = arr(N.R1, N.M, 5.8, tR1) + 0.25;
    this.hop(N.M, tM, [N.S, N.C, N.F], { speed: 6.2, A: 0.9, reach: 12 });
    const tS = arr(N.M, N.S, 6.2, tM) + 0.22;
    this.hop(N.S, tS, [N.C, N.E, N.D], { speed: 6.5, A: 0.9, reach: 12 });
    const tC = arr(N.M, N.C, 6.2, tM) + 0.2;
    this.hop(N.C, tC, [N.D, N.R2, N.L], { speed: 7, A: 1.0, reach: 14 });
    for (const f of this.flashes) if (this.ledK[f.n]!.length === 1) this.ledK[f.n] = [[0, 0.22], [f.t0 - 0.05, 0.22], [f.t0 + 0.15, 1]];
    // the nodes the wave never reached by 7 s light up on the links' reveal (beat B)
    for (let i = 0; i < SPECS.length; i++) if (this.ledK[i]!.length === 1) this.ledK[i] = [[0, 0.22], [this.s('turns', 0.3), 0.22], [this.s('turns', 0.8) + i * 0.05, 1]];
    // ---- beat C: Bluetooth to the radio, LoRa broadcast, the neighbours repeat
    const tb = this.s('over2', -0.02);
    this.hop(N.YOU, tb, [N.N1, N.N2, N.R1], { speed: 5.0, A: 1.0, reach: 15, W: 0.22 });
    const tRep = this.s('repeat2', -0.25);
    this.hop(N.N1, tRep, [N.R1], { speed: 5.0, A: 0.7, reach: 7 });
    this.hop(N.N2, tRep + 0.12, [N.N1], { speed: 5.0, A: 0.7, reach: 7 });
    this.hop(N.R1, tRep + 0.06, [N.R2, N.M], { speed: 5.4, A: 0.8, reach: 10 });
    // ---- beat D: the flooding diagram: YOU transmits, N1 / N2 / R1 wait (random, shorter for a lower SNR), R1 repeats first, N1 and N2 cancel
    const tw = this.s('waits', -0.08);
    this.fl.t0 = tw;
    const tFirst = this.s('repeat3', -0.15);
    this.fl.wait = [tFirst - tw + 1.5, tFirst - tw + 0.75, tFirst - tw]; // N1 (near, strongest), N2, R1 (far, weakest): the far one repeats first
    this.fl.tR = tFirst;
    this.hop(N.YOU, tw, [N.N1, N.N2, N.R1], { speed: 4.2, A: 1.0, reach: 12, W: 0.22 });
    this.hop(N.R1, tFirst, [N.R2, N.M, N.N1, N.N2], { speed: 5.6, A: 1.0, reach: 14, W: 0.22 });
    // ---- beat E: the chain YOU -> R1 -> M -> S -> E, a ticket with 3 punches; each repeat takes one
    // the ticket reaches zero on the word "zero" (34.5 s) and the last radio does not repeat it on "repeats it"
    const t1 = L[4]! + 0.22;
    this.tChain = [t1, t1 + 0.65, t1 + 1.3, t1 + 1.95, t1 + 2.9];
    // the rings run at 11 u/s so each radio has heard the ticket before it repeats it (the next hop starts 0.65 s later)
    this.hop(N.YOU, this.tChain[0]!, [N.R1], { speed: 11, A: 0.9, reach: 7, W: 0.2 });
    this.hop(N.R1, this.tChain[1]!, [N.M], { speed: 11, A: 0.9, reach: 7, W: 0.2 });
    this.hop(N.M, this.tChain[2]!, [N.S], { speed: 11, A: 0.9, reach: 7, W: 0.2 });
    this.hop(N.S, this.tChain[3]!, [N.E], { speed: 11, A: 0.9, reach: 7, W: 0.2 });
    // ---- beat F: the world dims for the range plate
    // the dim darkens the wood, not the light (see strata.ts): 0.72 x 0.75 is the working level of the night workbench, the finale settles lower
    const dm = 0.75;
    this.dimK = ([[0, 0.6], [0.45, 0.78], [L[5]! - 0.1, 0.72], [L[5]! + 0.7, 0.4], [L[6]! - 0.6, 0.4], [L[6]! + 0.3, 0.72], [L[7]! - 0.05, 0.72], [L[7]! + 0.5, 0.55], [L[8]! - 0.1, 0.55], [L[8]! + 0.5, 0.75], [L[8]! + 3.3, 0.6], [L[8]! + 6.2, 0.36], [L[9]! - 0.1, 0.36], [L[9]! + 1.4, 0.62]] as [number, number][]).map(([tk, v]) => [tk, v * dm] as [number, number]);
    // ---- beat G: the antenna comes down on the radio (node YOU)
    // ---- beat I: nodes go dark one by one, YOU keeps calling into the silence; beat J: relight
    const td = this.s('bytes', 0.9);
    this.nodes.forEach((_, i) => {
      if (i === N.YOU) return;
      const off = td + 0.4 + (i * 0.37) % 2.6, on = this.s('meshtastic9', 0.1) + this.dist(N.YOU, i) / 14;
      this.ledK[i] = [...this.ledK[i]!.filter((k) => k[0] < td), [td, 1], [off, 0.04], [on - 0.05, 0.04], [on + 0.3, 1]];
    });
    this.setLed(N.YOU, [[0, 0.22], [this.s('this', -0.1), 0.22], [this.s('this', 0.25), 1]]);
    for (let k = 0; k < 2; k++) this.hop(N.YOU, this.s('nodes5', -0.1) + k * 1.0, [], { speed: 4.6, A: 0.8, reach: 16, W: 0.22 });
    this.hop(N.C, this.s('meshtastic9', 0.0) + 0.9, [], { speed: 8, A: 0.7, reach: 14 });
    this.hop(N.YOU, this.s('meshtastic9', 0.0), [], { speed: 9, A: 1.0, reach: 26 });
    // the signature wave keeps running through the second half: it leaks to everyone on "anyone", a small ring on "200 bytes", a slow one on "kilobit",
    // and the end card breathes on the music's bar lines (bar 29, 30, 31)
    this.hop(N.YOU, this.s('anyone', -0.1), [], { speed: 6, A: 0.8, reach: 26, W: 0.24 });
    this.hop(N.YOU, this.s('n200', 0.0), [], { speed: 4, A: 0.5, reach: 7, W: 0.2 });
    this.hop(N.YOU, this.s('kilobit', 0.0), [], { speed: 1.6, A: 0.6, reach: 12, W: 0.2 });
    for (const tb of [0.3 + 28 * BAR_S, 0.3 + 29 * BAR_S, 0.3 + 30 * BAR_S]) this.hop(N.YOU, tb, [], { speed: 6, A: 0.6, reach: 24, W: 0.24 });
  }

  // ------------------------------------------------------------------ camera
  camKeys() {
    const L = this.L, k = (t: number, p: [number, number, number], l: [number, number, number], fov = 32, roll = 0) => ({ t, p, l, fov, roll });
    const end = this.ctx.end;
    return [
      k(0.0, [-13.4, 1.55, 5.8], [-9.3, 1.15, 2.7], 39),
      k(1.3, [-11.9, 1.95, 6.6], [-9.2, 1.25, 2.5], 36),
      k(2.6, [-10.5, 2.7, 6.0], [-8.8, 1.3, 2.0], 35),
      k(4.1, [-8.2, 5.2, 11.5], [-5.0, 0.9, 0.8], 33),
      k(6.2, [-2.8, 9.6, 17.6], [0.0, 0.4, 0.6], 31),
      k(L[1]!, [-2.4, 8.4, 14.6], [-0.6, 0.5, 0.4], 32),
      k(L[1]! + 3.0, [-1.2, 7.8, 13.4], [-0.9, 0.6, 0.5], 33),
      // "small LoRa radios": a slow push in on the left cluster so the radios are seen as objects, then a pull-back that reveals the mesh
      k(this.s('small', 0.3), [-1.6, 7.6, 13.2], [-1.2, 0.6, 0.5], 33),
      k(this.s('radios', 0.0), [-8.6, 4.4, 9.2], [-7.2, 1.0, 1.0], 34),
      k(this.s('radios', 0.6), [-8.5, 4.5, 9.3], [-7.2, 1.0, 1.0], 34),
      k(this.s('mesh', 1.0), [-1.2, 7.8, 13.4], [-0.9, 0.6, 0.5], 33),
      k(L[2]! - 1.8, [3.2, 10.6, 16.2], [-1.0, 0.8, 0.8], 30),
      k(L[2]! + 2.2, [-14.0, 6.4, 10.5], [-7.0, 1.2, 0.8], 30),
      k(L[2]! + 5.0, [-13.0, 6.6, 9.8], [-7.2, 1.2, 0.9], 30),
      // the clever part: the FAR radio (top of the frame) and its gauge stay in view for the whole beat
      k(L[3]! + 0.4, [-14.0, 8.4, 11.0], [-6.6, 1.4, 0.0], 33),
      k(L[3]! + 5.4, [-13.6, 8.2, 10.8], [-6.4, 1.4, 0.0], 33),
      k(L[4]! + 0.2, [-1.5, 12.8, 20.5], [-0.4, 0.5, 1.0], 36),
      k(L[4]! + 6.6, [-0.8, 13.0, 20.0], [-0.3, 0.5, 1.0], 36),
      // the range panel covers the 3D for 9 s: the long glide to the macro shot runs behind it
      k(L[5]! + 1.0, [2.0, 16.0, 15.0], [0.0, 0.0, 0.6], 30),
      k(L[6]! + 0.5, [-10.9, 3.0, 6.4], [-9.45, 2.0, 2.7], 29),
      k(L[6]! + 4.0, [-9.9, 3.2, 6.0], [-9.5, 2.0, 2.7], 29),
      k(L[7]!, [-6.0, 8.4, 13.2], [-1.0, 0.7, 0.8], 30),
      k(L[7]! + 3.0, [-3.4, 8.8, 14.0], [0.0, 0.6, 0.8], 30),
      k(L[8]!, [-1.6, 10.0, 17.6], [0.0, 0.4, 0.5], 31),
      // a slow push-in over the radios going dark, then the long pull-out of the finale
      k(L[9]!, [-8.6, 5.6, 9.6], [-8.2, 1.0, 1.8], 31),
      k(L[9]! + 5.5, [-1.0, 10.6, 18.4], [0.4, 0.3, 0.5], 30),
      k(end + 1, [0.6, 10.2, 17.0], [0.4, 0.3, 0.5], 30),
    ];
  }
  camAt(t: number): CamPose { return this.camFn(t); }

  // ------------------------------------------------------------------ node state at t
  nodeState(t: number) {
    const L = this.L;
    this.dim = this.dimAt(t);
    // the antenna of the radio YOU comes down on "attach the antenna"
    const ta = this.s('attach', -0.1), tz = this.s('antenna', 0.45);
    const up = ease.inOutCubic(clamp((t - (L[6]! - 0.35)) / 0.35)), down = ease.inOutCubic(clamp((t - ta) / (tz - ta)));
    this.antLift[N.YOU] = t >= L[6]! - 0.35 && t < L[7]! ? up * (1 - down) * 1.1 : 0;
    this.nodes.forEach((_, i) => {
      const s = this.state[i]!;
      let led = this.ledAt(i, t);
      for (const f of this.flashes) if (f.n === i && t >= f.t0 && t < f.t0 + 2) led = Math.max(led, 1.6 * Math.exp(-(t - f.t0) / f.dur) * clamp((t - f.t0) / 0.04 + 1));
      s.led = Math.min(led, 1.6);
      s.glow = 0.55 * Math.min(1, led);
      s.ringA = 0; s.ringR = -5;
      for (const x of this.tx) {
        if (x.n !== i || t < x.t0) continue;
        const R = x.speed * (t - x.t0);
        if (R > x.reach * 1.1) continue;
        s.ringR = R; s.ringW = x.W * (1 + 0.01 * R); s.reach = x.reach;
        s.ringA = x.A * (1 - ease.inQuad(clamp((R - x.reach * 0.2) / (x.reach * 0.8))));
      }
    });
    // the antenna of YOU is detached during the "attach" beat: no ring from a radio without an antenna
  }
  dimAt(t: number) { const ks = this.dimK; if (t <= ks[0]![0]) return ks[0]![1]; for (let k = 1; k < ks.length; k++) { const a = ks[k - 1]!, b = ks[k]!; if (t <= b[0]) return lerp(a[1], b[1], sine(clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0])))); } return ks[ks.length - 1]![1]; }

  // ------------------------------------------------------------------ 2D layers
  override draw(c: C, f: Frame) {
    const t = f.t, L = this.L;
    this.hook(c, t);
    if (t >= L[1]! - 0.5 && t < L[2]! + 0.3) this.what(c, t);
    if (t >= L[2]! - 0.3 && t < L[3]! + 0.3) this.talk(c, t);
    if (t >= L[3]! - 0.3 && t < L[4]! + 0.3) this.flood(c, t);
    if (t >= L[4]! - 0.3 && t < L[5]! + 0.3) this.hops(c, t);
    if (t >= L[5]! - 0.3 && t < L[6]! + 0.5) this.range(c, t);
    if (t >= L[6]! - 0.3 && t < L[7]! + 0.3) this.setup(c, t);
    if (t >= L[7]! - 0.3 && t < L[8]! + 0.3) this.catchBeat(c, t);
    if (t >= L[8]! - 0.3 && t < L[9]! + 0.3) this.limits(c, t);
    if (t >= L[9]! - 0.3) this.outro(c, t);
  }
  override top(c: C, f: Frame) {
    this.captions(c, f.t);
    this.tags(c, f.t);
    this.reminder(c, f.t);
  }
  override lines(X: LineBatch, f: Frame) {
    const t = f.t, L = this.L;
    if (t >= L[1]! + 3.0 && t < L[2]! + 0.4) this.meshLinks(X, t);
    if (t >= L[2]! - 0.2 && t < L[3]! + 0.3) this.talkLines(X, t);
    if (t >= L[3]! - 0.2 && t < L[4]! + 0.2) this.floodLines(X, t);
    if (t >= L[4]! - 0.2 && t < L[5]! + 0.2) this.hopLines(X, t);
    if (t >= L[5]! - 0.2 && t < L[6]! + 0.4) this.rangeLines(X, t);
  }

  // ---------------- shared helpers
  node2(i: number, dy = 0) { const n = this.nodes[i]!; return this.proj(n.ax, n.ay + dy, n.az); }
  arcPts(a: number, b: number, lift = 0.22, n = 18) {
    const p = this.nodes[a]!, q = this.nodes[b]!, d = Math.hypot(p.ax - q.ax, p.az - q.az);
    const out: { x: number; y: number }[] = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n, h = Math.sin(Math.PI * u) * Math.max(0.5, d * lift);
      const r = this.proj(lerp(p.ax, q.ax, u), lerp(p.ay, q.ay, u) + h + 0.1, lerp(p.az, q.az, u));
      out.push({ x: r.x, y: r.y });
    }
    return out;
  }
  /** a glowing polyline with a bright head at u0..u1 (0..1 along it) */
  glowArc(X: LineBatch, pts: { x: number; y: number }[], k: number, a = 1, w = 3) {
    const n = pts.length - 1, e = clamp(k) * n;
    for (let i = 0; i < n; i++) {
      const cov = clamp(e - i);
      if (cov <= 0) break;
      const p = pts[i]!, q = pts[i + 1]!;
      const qx = lerp(p.x, q.x, cov), qy = lerp(p.y, q.y, cov);
      X.seg2(p.x, p.y, qx, qy, w + 4, [LIME[0] * 0.5, LIME[1] * 0.5, LIME[2] * 0.5], 0.26 * a);
      X.seg2(p.x, p.y, qx, qy, w, [LIME[0] * 2.0, LIME[1] * 2.0, LIME[2] * 2.0], 0.95 * a);
    }
  }
  /** a bright pulse running along a polyline */
  pulse(X: LineBatch, pts: { x: number; y: number }[], u: number, a = 1) {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const d = Math.abs((i + 0.5) / n - u);
      if (d > 0.11) continue;
      const k = (1 - d / 0.11) * a, p = pts[i]!, q = pts[i + 1]!;
      X.seg2(p.x, p.y, q.x, q.y, 6 + 4 * k, [LIME[0] * 3.2, LIME[1] * 3.2, LIME[2] * 3.2], k);
    }
  }
  nodeTag(c: C, i: number, s: string, dx: number, dy: number, o: { a?: number; col?: string; line?: string; fill?: string; size?: number; k?: number } = {}) {
    const p = this.node2(i, 0.2), a = o.a ?? 1, k = o.k ?? 1;
    if (a <= 0.01 || p.vis < 0) return;
    const x = p.x + dx, y = p.y + dy;
    c.save(); c.globalAlpha *= a;
    c.strokeStyle = rgb(o.line ?? SIG, 0.8); c.lineWidth = 2; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(x, y + 14 * Math.sign(p.y - y || 1)); c.stroke();
    c.beginPath(); c.arc(p.x, p.y, 5, 0, TAU); c.fillStyle = o.line ?? SIG; c.fill();
    chip(c, s, x, y, { size: o.size ?? 26, col: o.col ?? BONE, fill: o.fill ?? 'rgba(6,10,12,0.86)', line: rgb(o.line ?? SIG, 0.9), k });
    c.restore();
  }

  captions(c: C, t: number) {
    const o = {
      cx: 960, y: this.capY, rise: 14,
      before: (cc: C, box: { x: number; y: number; w: number; size: number; a: number }) => {
        cc.save(); cc.globalAlpha = box.a * 0.84;
        rr(cc, box.x - 38, box.y - box.size * 1.08, box.w + 76, box.size * 1.62, box.size * 0.81);
        cc.fillStyle = 'rgba(6,10,12,0.86)'; cc.fill(); cc.lineWidth = 1.5; cc.strokeStyle = rgb(BONE, 0.14); cc.stroke();
        cc.restore();
      },
      word: (cc: C, d: { s: string; x: number; y: number; size: number; a: number; state: string }) => {
        cc.save();
        cc.font = font(DISPM, d.size); cc.letterSpacing = '1.6px'; cc.textBaseline = 'alphabetic';
        const on = d.state === 'on';
        cc.globalAlpha = d.a * (d.state === 'future' ? 0.42 : 1);
        // the spoken word is lime: a dark edge keeps it readable where the model glows lime too
        if (on) { cc.lineJoin = 'round'; cc.lineWidth = 7; cc.strokeStyle = 'rgba(6,10,12,0.9)'; cc.strokeText(d.s, d.x, d.y); }
        cc.shadowColor = on ? rgb(SIG, 0.7) : 'rgba(0,0,0,0.55)'; cc.shadowBlur = on ? 22 : 8;
        cc.fillStyle = on ? SIG : BONE;
        cc.fillText(d.s, d.x, d.y);
        cc.restore();
      },
    };
    // the first caption is already up at frame 0 (the first frame of a muted feed has to say something)
    const first = this.chunks[0];
    if (first && t < first.start + 0.15) drawCaps(c, [first], first.start - 0.001, { ...o, lead: 0.3, rise: 0 });   // (kept 0.15 s past the start: the hand-off to the normal draw dipped the text for two frames)
    drawCaps(c, this.chunks, t, o);
  }

  tags(c: C, t: number) {
    const a = win(t, 0.2, this.ctx.end - 0.2, 0.4, 0.4);
    const L = this.L;
    const phoneUp = t < L[1]! - 0.2 || (t >= L[2]! - 0.1 && t < L[3]! - 0.3);
    const text = t >= L[5]! - 0.1 && t < L[6]! - 0.1 ? 'ILLUSTRATION · NOT TO SCALE' : t >= L[6]! - 0.1 && t < L[7]! - 0.3 ? 'ILLUSTRATION · SIMPLIFIED STEPS' : phoneUp ? 'ILLUSTRATION · GENERIC PHONE, NOT THE MESHTASTIC® APP' : 'ILLUSTRATION · MODEL TERRAIN, NOT A REAL MESH';
    // the tag's text changes at these times: it dips to nothing for 0.14 s either side of each change instead of swapping in one frame
    const dip = [L[1]! - 0.2, L[2]! - 0.1, L[3]! - 0.3, L[5]! - 0.1, L[6]! - 0.1, L[7]! - 0.3].reduce((m, b) => Math.min(m, clamp(Math.abs(t - b) / 0.14)), 1);
    c.save(); c.globalAlpha = a * 0.88 * dip;
    tag(c, text, 40 + measure(text, MONOM, 22, 1.6) / 2 + 22, 1036, MONOM, { size: 22, col: BONE, fill: 'rgba(6,10,12,0.7)', line: rgb(BONE, 0.25), padX: 18, sp: 1.6 });
    c.restore();
  }

  /** the small subscribe reminder at 55-65 % of the runtime, in a quiet corner */
  reminder(c: C, t: number) {
    const t0 = this.L[6]! + 1.1, t1 = t0 + 4.4;
    if (t < t0 || t > t1 + 0.5) return;
    subscribe(c, t, t0, t1, { x: 1660, y: 108, s: 0.36, dark: true });
  }

  // ------------------------------------------------------------------ beat A: the hook (0 - 7 s)
  /** a feathered pool of darkness behind the hero words: it is 0 before its rectangle ends, so there is no straight edge across the lit terrain */
  heroScrim(c: C) {
    c.save(); c.translate(500, 420); c.scale(2.8, 1);
    const g = c.createRadialGradient(0, 0, 50, 0, 0, 340); g.addColorStop(0, 'rgba(4,8,10,0.88)'); g.addColorStop(0.65, 'rgba(4,8,10,0.6)'); g.addColorStop(1, 'rgba(4,8,10,0)');
    c.fillStyle = g; c.fillRect(-340, -340, 680, 680); c.restore();
  }
  hook(c: C, t: number) {
    // the phone is there from frame 0, opaque (a muted feed's first frame): its bars drain and the "!" blinks.
    // On "this radio" it shrinks into the corner, and on "texts" the message goes through: the hook's promise is seen, not only said
    const tT = this.s('this', -0.05), tx = this.s('texts', 0.0), L1 = this.L[1]!;
    const sh = ease.inOutCubic(clamp((t - tT) / 0.55)), out = ease.inCubic(clamp((t - (L1 - 0.6)) / 0.45));
    if (t < L1 - 0.1) {
      const m = clamp((t - tx) / 0.22);
      this.phone(c, lerp(1470, 1705, sh) + 460 * out, lerp(500, 690, sh), lerp(1.12, 0.62, sh), lerp(0.06, 0.03, sh), 'dead', 'ok', m, t, 1, clamp(t / 0.7));
      const kr = clamp((t - tx) / 0.7);
      if (kr > 0 && kr < 1) {
        c.save(); c.globalAlpha = 1 - kr; c.strokeStyle = SIG; c.lineWidth = 2 + 8 * (1 - kr); c.shadowColor = rgb(SIG, 0.9); c.shadowBlur = 24;
        c.beginPath(); c.arc(1705, 690, 70 + 260 * ease.outCubic(kr), 0, TAU); c.stroke(); c.restore();
      }
    }
    // the phone's complaint in big letters while it is said (0 - 2 s), over a scrim; the radio takes over at "This radio"
    const hk = 1 - pr(t, this.s('this', -0.2), this.s('this', 0.25), ease.inCubic);
    if (hk > 0.01) {
      c.save(); c.globalAlpha = hk;
      this.heroScrim(c);
      c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = 36;
      txt(c, 'NO', 110, 395, 190, DISPW, BONE);
      // SERVICE dies like a neon tube: two drop-outs, a nervous hum in between
      const fl = (t > 0.55 && t < 0.62) || (t > 1.15 && t < 1.2) ? 0.2 : 0.86 + 0.14 * Math.sin(t * 61) * Math.sin(t * 17);
      c.globalAlpha = hk * fl;
      c.shadowColor = rgb(BLOOD, 0.7); c.shadowBlur = 44; txt(c, 'SERVICE', 110, 575, 190, DISPW, BLOOD);
      c.restore();
    }
    // the answer, in the same slot at the same size: STILL on "still", TEXTS. on "texts" (a muted viewer gets the promise at headline size too)
    const tS = this.s('still', -0.04), tX = this.s('texts', -0.04), ha = 1 - pr(t, 2.98, 3.12, ease.inCubic);
    if (t > tS && ha > 0.01) {
      c.save(); c.globalAlpha = ha * clamp((t - tS) / 0.12);
      this.heroScrim(c);
      for (const [w, y, tw, col, glow] of [['STILL', 395, tS, BONE, 'rgba(0,0,0,0.85)'], ['TEXTS.', 575, tX, SIG, rgb(SIG, 0.8)]] as [string, number, number, string, string][]) {
        const u = clamp((t - tw) / 0.3), e = ease.outBack(u);
        if (u <= 0) continue;
        c.save(); c.globalAlpha *= clamp(u * 5); c.translate(110, y + (1 - e) * 56); c.scale(0.84 + 0.16 * e, 0.84 + 0.16 * e);
        c.shadowColor = glow; c.shadowBlur = col === SIG ? 44 : 36; txt(c, w, 0, 0, 190, DISPW, col); c.restore();
      }
      c.restore();
    }
    // the tool's name small, from "This radio" on, until the plaque engraves it
    const mk = ob(clamp((t - this.s('radio', 0.0)) / 0.4)) * (1 - pr(t, this.L[1]! - 0.35, this.L[1]! - 0.05));
    if (mk > 0.01) chip(c, 'MESHTASTIC®', 300, 100, { size: 34, sp: 5, col: BONE, fill: 'rgba(6,10,12,0.9)', line: rgb(BONE, 0.5), k: mk, a: mk, padX: 28 });
    const t354 = this.s('n354'), tkm = this.s('kilometers');
    const ka = pr(t, this.s('the', -0.1), this.s('the', 0.35), ease.outCubic) * (1 - pr(t, this.L[1]! - 0.55, this.L[1]! + 0.1, ease.inCubic));
    if (ka > 0.01) {
      const vAt = (tt: number) => 354 * ease.inOutCubic(clamp((tt - 3.6) / 1.65)), v = vAt(t), vd = (vAt(t + 1 / 120) - vAt(t - 1 / 120)) * 60;
      c.save(); c.globalAlpha = ka;
      const sg = c.createRadialGradient(960, 330, 40, 960, 330, 620); sg.addColorStop(0, 'rgba(5,9,11,0.74)'); sg.addColorStop(0.55, 'rgba(5,9,11,0.42)'); sg.addColorStop(1, 'rgba(5,9,11,0)');
      c.fillStyle = sg; c.fillRect(0, 0, 1920, 1080);
      const lt = 'GROUND RECORD · ONE LINK · TWO TOWERS · MESHTASTIC DOCS', lw = measure(lt, MONOM, 36, 3) + 72;
      rr(c, 960 - lw / 2, 142, lw, 68, 34); c.fillStyle = 'rgba(6,10,12,0.58)'; c.fill();
      lab(c, lt, 960, 190, 36, MONOM, rgb(BONE, 0.94), { align: 'center', sp: 3 });
      this.odometer(c, 960 - 70, 450, 280, v, vd, DISPW, BONE, SIG, t >= 5.25);
      const kp = ob(clamp((t - tkm + 0.05) / 0.4));
      c.save(); c.translate(960 + 330, 450); c.scale(0.7 + 0.3 * kp, 0.7 + 0.3 * kp); c.globalAlpha = ka * clamp((t - tkm + 0.1) / 0.1);
      c.shadowColor = rgb(SIG, 0.8); c.shadowBlur = 40; txt(c, 'KM', 0, 0, 130, DISPW, SIG); c.restore();
      c.restore();
    }
  }

  /** a 3-wheel odometer. `vd` = dv/dt (units per second): a wheel that travels more than a few hundredths of a digit during the shutter is drawn as its smear (the average of its positions
   *  across the shutter window), never as the stacked ghost copies that sub-frame sampling alone gives a 20-digits-per-frame wheel */
  odometer(c: C, cx: number, y: number, size: number, v: number, vd: number, fam: string, col: string, glow: string, done: boolean) {
    const dw = measure('0', fam, size) * 1.02, x0 = cx - (dw * 3) / 2, pitch = size * 0.92, cw = Math.ceil(dw + 8), chh = Math.ceil(size * 0.84);
    const cv = (this.odoCv ??= document.createElement('canvas'));
    if (cv.width !== cw || cv.height !== chh) { cv.width = cw; cv.height = chh; }
    const g = cv.getContext('2d')!;
    c.save();
    for (let p = 0; p < 3; p++) {
      const place = [100, 10, 1][p]!, val = v / place;
      const span = Math.abs(vd) / place / 60;                                  // digits travelled during the shutter (1/60 s)
      const w = p === 2 ? 1 : clamp((Math.abs(vd) / place / 30 - 0.4) / 0.8);   // the ones wheel always scrolls; the others flip, and scroll once they move faster than a digit per frame
      const n = span < 0.03 ? 1 : Math.min(96, Math.ceil(span / 0.09) + 2);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, chh);
      g.globalCompositeOperation = n > 1 ? 'lighter' : 'source-over'; g.globalAlpha = (n > 1 ? 1.7 : 1) / n;
      g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = font(fam, size); g.fillStyle = col;
      for (let j = 0; j < n; j++) {
        const q = val + (n > 1 ? (j / (n - 1) - 0.5) * span : 0), qi = Math.floor(q), fr = (q - qi) * w, d = ((qi % 10) + 10) % 10;
        g.fillText(String(d), 4, size * 0.78 - fr * pitch);
        g.fillText(String((d + 1) % 10), 4, size * 0.78 + (1 - fr) * pitch);
      }
      if (n > 1) {   // the streak fades out at the window's top and bottom instead of ending on a hard edge (the fade grows with the smear, so a nearly still digit keeps its full height)
        const fe = 0.16 * clamp(span / 0.6), gr = g.createLinearGradient(0, 0, 0, chh); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(fe, 'rgba(0,0,0,1)'); gr.addColorStop(1 - fe, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.fillStyle = gr; g.fillRect(0, 0, cw, chh);
      }
      c.save(); c.shadowColor = rgb(glow, done ? 0.75 : 0.3); c.shadowBlur = done ? 46 : 18;
      c.drawImage(cv, x0 + p * dw - 4, y - size * 0.78);
      c.restore();
    }
    c.restore();
  }

  /** the phone, an ILLUSTRATION of a generic messaging screen; `m` crossfades the state `from` into `to`, `drain` runs the signal bars down */
  phone(c: C, x: number, y: number, s: number, rot: number, from: 'dead' | 'bt' | 'ok', to: 'dead' | 'bt' | 'ok', m: number, t: number, a = 1, drain = 1) {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.globalAlpha *= a;
    const W = 300, H = 610, R = 46;
    c.save(); c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 60; c.shadowOffsetY = 30; rr(c, -W / 2, -H / 2, W, H, R); c.fillStyle = '#0D1417'; c.fill(); c.restore();
    const g = c.createLinearGradient(-W / 2, -H / 2, W / 2, H / 2); g.addColorStop(0, '#26343A'); g.addColorStop(1, '#0B1114');
    rr(c, -W / 2, -H / 2, W, H, R); c.fillStyle = g; c.fill(); c.lineWidth = 3; c.strokeStyle = '#4A5E66'; c.stroke();
    rr(c, -W / 2 + 13, -H / 2 + 13, W - 26, H - 26, R - 11); c.fillStyle = '#05090B'; c.fill();
    c.save(); rr(c, -W / 2 + 13, -H / 2 + 13, W - 26, H - 26, R - 11); c.clip();
    const sy = -H / 2 + 52, bx = W / 2 - 30, by = -30, l1 = 'On the ridge.', l2 = 'All good.';
    const tw = Math.max(measure(l1, MONOB, 24), measure(l2, MONOB, 24));
    rr(c, W / 2 - 62, sy - 14, 34, 18, 5); c.strokeStyle = rgb(BONE, 0.8); c.lineWidth = 2; c.stroke(); c.fillStyle = rgb(BONE, 0.85); c.fillRect(W / 2 - 60, sy - 12, 25, 14);
    c.fillStyle = rgb(BONE, 0.08); c.fillRect(-W / 2 + 13, -H / 2 + 86, W - 26, 66);
    c.beginPath(); c.arc(0, -H / 2 + 112, 18, 0, TAU); c.fillStyle = GRAPH; c.fill();
    txt(c, 'Sam', 0, -H / 2 + 148, 18, MONOM, BONE, 'center');
    // the state-dependent part, drawn twice while one state fades into the other
    const layer = (st: 'dead' | 'bt' | 'ok', al: number) => {
      if (al <= 0.002) return;
      const dead = st === 'dead';
      c.save(); c.globalAlpha *= al;
      txt(c, dead ? 'No Service' : 'Bluetooth', -W / 2 + 34, sy + 8, 26, MONOB, dead ? BLOOD : BONE);
      const lit = dead ? Math.ceil(4 * (1 - drain)) : 4;
      for (let i = 0; i < 4; i++) { c.fillStyle = i < lit ? rgb(BONE, 0.9) : rgb(ASH, 0.35); c.fillRect(W / 2 - 112 + i * 9, sy - i * 4.5, 6, 6 + i * 4.5); }
      if (dead && drain > 0.5) { c.save(); c.globalAlpha *= clamp((drain - 0.5) * 3); c.strokeStyle = BLOOD; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(W / 2 - 116, sy + 8); c.lineTo(W / 2 - 74, sy - 16); c.stroke(); c.restore(); }
      // the message, two lines so it stays inside the screen
      rr(c, bx - tw - 40, by - 46, tw + 40, 96, 28); c.fillStyle = dead ? GRAPH : SIG; c.fill();
      txt(c, l1, bx - tw - 20, by - 6, 24, MONOB, dead ? BONE : CHAR); txt(c, l2, bx - tw - 20, by + 30, 24, MONOB, dead ? BONE : CHAR);
      if (dead) {
        txt(c, 'Not Delivered', bx, by + 84, 24, MONOB, BLOOD, 'right');
        c.save(); c.globalAlpha *= Math.floor(t * 4) % 2 ? 0.55 : 1;
        c.beginPath(); c.arc(bx - tw - 70, by + 2, 16, 0, TAU); c.fillStyle = BLOOD; c.fill(); txt(c, '!', bx - tw - 70, by + 10, 22, MONOB, BONE, 'center');
        c.restore();
      } else txt(c, st === 'bt' ? 'Sent to your radio' : 'Delivered', bx, by + 84, 24, MONOB, SIG, 'right');
      c.restore();
    };
    layer(from, 1 - m); layer(to, m);
    rr(c, -W / 2 + 28, H / 2 - 86, W - 56, 44, 22); c.strokeStyle = rgb(BONE, 0.25); c.lineWidth = 2; c.stroke();
    txt(c, 'Message', -W / 2 + 52, H / 2 - 57, 18, MONO, rgb(ASH, 0.8));
    c.restore(); c.restore();
  }

  // ------------------------------------------------------------------ beat B: what it is (7.1 - 16 s)
  what(c: C, t: number) {
    const L = this.L, tn = this.s('meshtastic');
    const a = pr(t, L[1]! - 0.05, L[1]! + 0.3, ease.outCubic) * (1 - pr(t, this.s('turns', -0.1), this.s('turns', 0.4), ease.inCubic));
    if (a > 0.01) {
      const rise = (1 - ease.outBack(clamp((t - L[1]!) / 0.7))) * 46;
      const ts = Math.min(150, (860 / measure('Meshtastic', DISPW, 100)) * 100);
      c.save(); c.globalAlpha = a;
      plaque(c, 960, 190 + rise, 1010, 216, { rot: -0.012 });
      engrave(c, 'Meshtastic', 960, 190 + ts * 0.34 + rise, ts, DISPW, clamp((t - tn) / 1.05), { col: CHAR });
      c.restore();
      // the registered mark, small, at its first use (the project's trademark policy)
      if (clamp((t - tn) / 1.05) >= 1) { c.save(); c.globalAlpha = a; txt(c, '®', 960 + measure('Meshtastic', DISPW, ts) / 2 + 14, 190 + ts * 0.34 + rise - ts * 0.58, ts * 0.26, DISPM, CHAR); c.restore(); }
      // chips, row 1: free, open source, the firmware's licence; row 2: the stars of the firmware repo, dated
      const row1: [string, number][] = [['FREE', this.s('free')], ['OPEN SOURCE', this.s('opensource')], ['FIRMWARE: GPL-3.0', this.s('firmware')]];
      const w1 = row1.map((q) => measure(q[0], MONOB, 27, 3) + 40 + 22), tot1 = w1.reduce((p0, q) => p0 + q, 0) + 18 * (row1.length - 1);
      let x = 960 - tot1 / 2;
      row1.forEach((q, i) => {
        const k = ob(clamp((t - q[1]) / 0.35)), w = w1[i]!;
        if (k > 0) chip(c, q[0], x + w / 2, 338 + rise, { size: 27, sp: 3, col: CHAR, fill: BIRCH, line: 'rgba(40,24,12,0.7)', k, a, padX: 20 });
        x += w + 18;
      });
    }
    // NO INTERNET, NO CELL SERVICE
    const ti = this.s('internet'), tc = this.s('cell');
    for (const [s, t0, x] of [['NO INTERNET', ti - 0.1, 700], ['NO CELL SERVICE', tc - 0.1, 1240]] as [string, number, number][]) {
      const k = ob(clamp((t - t0) / 0.4)) * (1 - pr(t, L[2]! - 0.35, L[2]! + 0.1, ease.inCubic));
      if (k <= 0.01) continue;
      c.save(); c.translate(x, 470); c.scale(k, k);
      rr(c, -230, -64, 460, 128, 64); c.fillStyle = 'rgba(8,12,14,0.88)'; c.fill(); c.lineWidth = 3; c.strokeStyle = rgb(BLOOD, 0.9); c.stroke();
      noIcon(c, -160, 0, 34, BLOOD);
      // the thing that is not needed: a globe / a tower, drawn as a plain glyph
      lab(c, s, 20, 12, 29, MONOB, BONE, { align: 'center', sp: 3 });
      c.restore();
    }
    // LoRa, glossed where it is first said (the docs' glossary), until the no-internet pills take the spot
    const lk = ob(clamp((t - this.s('lora', -0.15)) / 0.4)) * (1 - pr(t, ti - 0.4, ti - 0.1, ease.inCubic));
    if (lk > 0.01) chip(c, 'LoRa = LOW-POWER, LONG-RANGE RADIO · MESHTASTIC DOCS', 960, 330, { size: 28, sp: 3, col: BONE, fill: 'rgba(6,10,12,0.94)', line: rgb(BONE, 0.6), k: lk, a: lk, padX: 26 });
  }

  meshLinks(X: LineBatch, t: number) {
    const tm = this.s('mesh'), t0 = this.s('lora') - 0.4;
    LINKS.forEach(([a, b], i) => {
      const k = clamp((t - (t0 + i * 0.07)) / 0.55);
      if (k <= 0) return;
      const pts = this.arcPts(a, b, 0.2);
      this.glowArc(X, pts, ease.outCubic(k), 0.9 * (1 - pr(t, this.L[2]! - 0.2, this.L[2]! + 0.4, ease.inCubic)), 2.6);
      if (t > tm) this.pulse(X, pts, ((t - tm) * 0.9 + i * 0.13) % 1, 0.9 * (1 - pr(t, this.L[2]! - 0.2, this.L[2]! + 0.4, ease.inCubic)));
    });
  }

  // ------------------------------------------------------------------ beat C: the phone talks to the radio (16 - 23.5 s)
  talk(c: C, t: number) {
    const L = this.L, t0 = L[2]!;
    const a = pr(t, t0 - 0.05, t0 + 0.5, ease.outCubic) * (1 - pr(t, L[3]! - 0.5, L[3]! + 0.1, ease.inCubic));
    if (a <= 0.01) return;
    const btk = clamp((t - this.s('bluetooth', -0.1)) / 0.4);
    const tl = this.s('over2', 0.0), tr = this.s('repeat2', -0.4);
    const btA = 1 - pr(t, tl - 0.15, tl + 0.2);   // the rune and its label leave when the LoRa tag arrives (the tag sat on them for 2.7 s)
    // the phone slides in at full strength (no ghost fade) and settles; it leaves the same way (a slide, not a translucent slab)
    const pe = ease.outCubic(clamp((t - (t0 - 0.05)) / 0.5));
    this.phone(c, lerp(-260, 330, pe) - 620 * ease.inOutCubic(clamp((t - (L[3]! - 0.5)) / 0.6)), 470, 0.86, lerp(-0.14, -0.05, pe), 'dead', 'bt', btk, t, 1);
    // the Bluetooth rune on the link
    if (btk > 0 && btA > 0.01) {
      const p = this.node2(N.YOU, 0.1);
      const x = lerp(470, p.x, 0.5), y = lerp(430, p.y, 0.5) - 40;
      c.save(); c.globalAlpha = a * btk * btA; c.translate(x, y); c.scale(1.5 + 0.2 * Math.sin(t * 8), 1.5 + 0.2 * Math.sin(t * 8));
      c.fillStyle = 'rgba(6,10,12,0.86)'; c.beginPath(); c.arc(0, 0, 26, 0, TAU); c.fill(); c.strokeStyle = BONE; c.lineWidth = 2.5; c.stroke();
      c.strokeStyle = BONE; c.lineWidth = 3; c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath();
      c.moveTo(-6, -7); c.lineTo(7, 7); c.lineTo(0, 13); c.lineTo(0, -13); c.lineTo(7, -7); c.lineTo(-6, 7); c.stroke();
      c.restore();
      lab(c, 'BLUETOOTH', x, y - 62, 28, MONOB, rgb(BONE, a * btk * btA), { align: 'center', sp: 3 });
    }
    // labels: LoRa on the broadcast, REPEAT on the neighbours
    const ka = ob(clamp((t - tl) / 0.4));
    if (ka > 0) this.nodeTag(c, N.YOU, 'LoRa BROADCAST', -10, -118, { k: ka, a: a * (1 - pr(t, tr + 0.3, tr + 0.8)) });
    for (const [i, dx, dy] of [[N.N1, 70, -100], [N.N2, 10, 90], [N.R1, 90, -90]] as [number, number, number][]) {
      const k = ob(clamp((t - (tr + 0.15 + (i % 2) * 0.1)) / 0.35));
      if (k > 0) this.nodeTag(c, i, 'REPEAT', dx, dy, { k, a, line: SIG });
    }
  }
  talkLines(X: LineBatch, t: number) {
    const t0 = this.L[2]!, btk = clamp((t - this.s('bluetooth', -0.1)) / 0.5);
    if (btk <= 0) return;
    const p = this.node2(N.YOU, 0.1);
    const pts: { x: number; y: number }[] = [];
    for (let k = 0; k <= 24; k++) { const u = k / 24; pts.push({ x: lerp(470, p.x, u), y: lerp(430, p.y, u) - Math.sin(Math.PI * u) * 56 }); }
    const col: [number, number, number] = lin(BONE, 1);
    for (let i = 0; i < pts.length - 1; i++) {
      if (i / (pts.length - 1) > btk) break;
      if (i % 2) continue;
      X.seg2(pts[i]!.x, pts[i]!.y, pts[i + 1]!.x, pts[i + 1]!.y, 4, [col[0] * 2, col[1] * 2, col[2] * 2], 0.9 * win(t, t0, this.L[3]! - 0.3, 0.3, 0.3));
    }
    // packets run from the phone to the radio all the while the message is on its way over Bluetooth
    if (btk >= 1) {
      const pa = win(t, t0, this.L[3]! - 0.3, 0.3, 0.3);
      for (let q = 0; q < 3; q++) {
        const u = ((t - this.s('bluetooth', 0.2)) * 0.75 + q / 3) % 1, i = Math.min(pts.length - 2, Math.floor(u * (pts.length - 1)));
        X.seg2(pts[i]!.x, pts[i]!.y, pts[i + 1]!.x, pts[i + 1]!.y, 11, [LIME[0] * 3.4, LIME[1] * 3.4, LIME[2] * 3.4], pa);
      }
    }
  }

  // ------------------------------------------------------------------ beat D: the clever part: a random wait, shorter for a weaker signal (23.5 - 32 s)
  flood(c: C, t: number) {
    const L = this.L, { t0, wait } = this.fl;
    const a = pr(t, L[3]! + 0.1, L[3]! + 0.6, ease.outCubic) * (1 - pr(t, L[4]! - 0.75, L[4]! - 0.15, ease.inCubic));
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    const names: [number, string][] = [[N.YOU, 'SENDER'], [N.N1, 'NEAR'], [N.N2, 'MIDDLE'], [N.R1, 'FAR']];
    const ids = [N.N1, N.N2, N.R1], snr = [4, 2, 1];
    const tag0 = this.s('signal3', -0.1), tr = this.fl.tR;
    ids.forEach((id, k) => {
      const p = this.node2(id, 0.35);
      if (p.vis < 0) return;
      const arrive = t0 + this.dist(N.YOU, id) / 4.2;
      const el = t - arrive, total = wait[k]! - this.dist(N.YOU, id) / 4.2;
      if (el < 0) return;
      const done = id === N.R1 && t >= tr;
      const tCan = tr + this.dist(N.R1, id) / 5.6, cancelled = id !== N.R1 && t >= tCan;
      const kk = done || cancelled ? 0 : clamp(1 - el / Math.max(0.1, total));
      const pk = ob(clamp(el / 0.35));
      // the gauge hangs above its radio but never leaves the frame (the FAR radio stands near the top edge)
      const gy = Math.max(p.y - 96, 192), cy = gy - 104;
      gauge(c, p.x, gy, 62 * pk, kk, { a: pk, done, cancelled });
      if (t >= this.s('random', 0.0) && !cancelled && !done) chip(c, 'WAIT', p.x, cy, { size: 28, col: BONE, fill: 'rgba(6,10,12,0.88)', line: rgb(BONE, 0.4), sp: 3, a: pk });
      // the CANCELLED chip lives 0.75 s beside its crossed-out gauge (the pulled-back camera brings the radios closer than a chip is tall, so a chip above its gauge sat on the next gauge)
      if (cancelled) chip(c, 'CANCELLED', Math.max(260, p.x - 175), gy, { size: 28, col: EMB, fill: 'rgba(6,10,12,0.92)', line: rgb(EMB, 0.9), sp: 3, a: 1 - pr(t, tCan + 0.75, tCan + 1.05) });
      if (done) chip(c, 'REPEATS FIRST', p.x, cy, { size: 28, col: SIG, fill: 'rgba(6,10,12,0.92)', line: rgb(SIG, 0.9), sp: 3 });
      const sk = ob(clamp((t - tag0) / 0.4));
      if (sk > 0) bars(c, p.x + 54, gy + 20, snr[k]!, { s: 2.0 * sk, a: sk });
    });
    const sb = ob(clamp((t - this.s('clever')) / 0.4));
    // the core idea gets its hero word: RANDOM / WAIT drop in letter by letter on "random" and leave before the WEAKER SIGNAL plaque takes the right side
    const tH = this.s('random', -0.05), hO = 1 - pr(t, this.s('shorter', -0.4), this.s('shorter', -0.12), ease.inCubic);
    if (t > tH && hO > 0.01) {
      c.save();
      c.save(); c.translate(440, 330); c.scale(2.2, 1); c.globalAlpha *= hO;
      const hg = c.createRadialGradient(0, 0, 40, 0, 0, 300); hg.addColorStop(0, 'rgba(4,8,10,0.72)'); hg.addColorStop(1, 'rgba(4,8,10,0)');
      c.fillStyle = hg; c.fillRect(-300, -300, 600, 600); c.restore();
      c.shadowColor = rgb(SIG, 0.5); c.shadowBlur = 40;
      ([['RANDOM', 300, BONE], ['WAIT', 424, SIG]] as [string, number, string][]).forEach(([w, y, col], r) => {
        const str = Array.from(w), size = 118, ws = str.map((ch) => measure(ch, DISPW, size));
        let lx = 110;
        str.forEach((ch, i) => {
          const u = clamp((t - tH - r * 0.12 - i * 0.03) / 0.3), e = ease.outBack(u);
          c.save(); c.globalAlpha *= hO * clamp(u * 4); c.translate(lx + ws[i]! / 2, y - (1 - e) * 110 - 40 * (1 - hO)); c.scale(0.7 + 0.3 * e, 0.7 + 0.3 * e);
          txt(c, ch, 0, 0, size, DISPW, col, 'center'); c.restore();
          lx += ws[i]!;
        });
      });
      c.restore();
    }
    names.forEach(([id, s]) => { const p = this.node2(id, -0.2); if (p.vis > 0 && sb > 0) chip(c, s, p.x, p.y + 56, { size: 28, col: BONE, fill: 'rgba(6,10,12,0.86)', line: rgb(BONE, 0.35), sp: 3, k: sb, a: sb }); });
    const rk = ob(clamp((t - this.s('shorter', -0.1)) / 0.45)) * (1 - pr(t, L[4]! - 0.5, L[4]! + 0.1));
    if (rk > 0.01) {
      c.save(); c.translate(1560, 230); c.scale(rk, rk);
      plaque(c, 0, 0, 680, 170, { rot: 0.012, r: 20 });
      txt(c, 'WEAKER SIGNAL', 0, -4, 44, DISPM, CHAR, 'center'); txt(c, 'TENDS TO WAIT LESS', 0, 46, 44, DISPM, CHAR, 'center');
      c.restore();
    }
    c.restore();
  }
  floodLines(X: LineBatch, t: number) {
    const { t0 } = this.fl, tr = this.fl.tR;
    // the sender's arcs to the listeners; the repeat's arcs
    for (const id of [N.N1, N.N2, N.R1]) {
      const pts = this.arcPts(N.YOU, id, 0.2), k = clamp((t - t0 + 0.9) / 0.6);   // the sender's arcs draw in on "part:" (0.9 s before the first ring), not on the ring: the opener of the clever part had a dead second
      this.glowArc(X, pts, ease.outCubic(k), 0.55, 2.2);
    }
    if (t >= tr) for (const id of [N.R2, N.M]) { const pts = this.arcPts(N.R1, id, 0.2); this.glowArc(X, pts, ease.outCubic(clamp((t - tr) / 0.6)), 0.95, 3.4); this.pulse(X, pts, clamp((t - tr) / 0.9), 1); }
  }

  // ------------------------------------------------------------------ beat E: the hop limit (32.3 - 39.9 s)
  hops(c: C, t: number) {
    const L = this.L, tc = this.tChain;
    const t3 = this.s('three', -0.05), gone = 1 - pr(t, t3 - 0.45, t3 - 0.05);   // the parked ticket and the NOT REPEATED pill leave before the docs' 3 lands (the 3 and MAX 7 sat on the ticket)
    const a = pr(t, L[4]! - 0.05, L[4]! + 0.35, ease.outCubic) * (1 - pr(t, L[5]! - 0.4, L[5]! + 0.1, ease.inCubic));
    if (a <= 0.01) return;
    let seg = 0;
    for (let i = 0; i < 4; i++) if (t >= tc[i]!) seg = i;
    const u = clamp((t - tc[seg]! - 0.05) / 0.55), q0 = this.chain[seg]!, q1 = this.chain[seg + 1]!;
    const pts = this.arcPts(q0, q1, 0.22, 24);
    const idx = u * (pts.length - 1), i0 = Math.floor(idx), i1 = Math.min(pts.length - 1, i0 + 1), f = idx - i0;
    const px = lerp(pts[i0]!.x, pts[i1]!.x, f), py = lerp(pts[i0]!.y, pts[i1]!.y, f) - 64;
    const left = [3, 2, 1, 0][seg]!;
    const pop = seg > 0 ? Math.exp(-(t - tc[seg]!) / 0.18) : 0;
    c.save(); c.globalAlpha = a;
    // the HUD: the packet's hop limit, big, on the empty front of the model so no flying ticket crosses it
    {
      const k = ob(clamp((t - this.L[4]!) / 0.5)) * (1 - pr(t, t3 - 0.1, t3 + 0.25));   // the HUD dissolves as the docs' 3 lands: one big numeral at a time
      c.save(); c.translate(300, 760); c.scale(k * 0.86, k * 0.86);
      plaque(c, 0, 0, 520, 300, { dark: true, r: 26, rot: -0.01 });
      lab(c, 'HOP LIMIT', -210, -88, 30, MONOB, rgb(BONE, 0.95), { sp: 6 });
      for (let i = 0; i < 3; i++) {
        const cx = -150 + i * 84, cy = 14, lit = i < left;
        c.beginPath(); c.arc(cx, cy, 34, 0, TAU);
        if (lit) { c.fillStyle = '#0A0705'; c.fill(); c.beginPath(); c.arc(cx, cy, 17, 0, TAU); c.fillStyle = SIG; c.shadowColor = rgb(SIG, 0.95); c.shadowBlur = 24; c.fill(); c.shadowBlur = 0; }
        else { c.fillStyle = 'rgba(255,240,210,0.06)'; c.fill(); c.lineWidth = 3; c.strokeStyle = rgb(BONE, 0.4); c.setLineDash([6, 7]); c.stroke(); c.setLineDash([]); }
      }
      c.save(); c.translate(150, 62); c.scale(1 + 0.22 * pop, 1 + 0.22 * pop);
      if (left === 0 && t > tc[3]! + 0.85) c.globalAlpha *= Math.floor(t * 3) % 2 ? 0.5 : 1;   // the zero blinks once the pill is up: the punchline of the beat is not a frozen frame
      c.shadowColor = rgb(left === 0 ? EMB : SIG, 0.8); c.shadowBlur = 36; txt(c, String(left), 0, 0, 190, DISPW, left === 0 ? EMB : SIG, 'center'); c.restore();
      lab(c, left === 0 ? 'NOBODY REPEATS IT' : 'LEFT TO SPEND', -210, 126, 28, MONOB, left === 0 ? EMB : rgb(ASH, 0.95), { sp: 2.5 });
      c.restore();
    }
    // the stub of the radio the ticket has just left stays for a moment (one at a time: the HUD carries the count)
    this.chain.slice(0, 4).forEach((id, k) => {
      const age = t - tc[k]!;
      const kk = ob(clamp((age + 0.1) / 0.4)) * (1 - pr(t, tc[k]! + 1.0, tc[k]! + 1.4));
      if (kk <= 0 || k === seg) return;
      const p = this.node2(id, 0.2);
      if (p.x < 130 || p.x > 1790) return;
      c.save(); c.globalAlpha = a * 0.8 * kk; ticket(c, p.x, p.y - 110, [3, 2, 1, 0][k]!, 3, { s: 0.85 * kk, a: 1 }); c.restore();
    });
    ticket(c, px, py, left, 3, { s: 1.55 + 0.16 * pop, a: gone, rot: -0.05, pulse: pop });
    // at zero: the last radio receives it and does not repeat it (the pill sits under the node, inside the frame)
    const e = this.node2(N.E, 0.2), tz = tc[3]! + 0.85;
    if (t >= tz && gone > 0.01) {
      const k = ob(clamp((t - tz) / 0.4)) * gone;
      c.save(); c.translate(Math.min(e.x, 1690), Math.min(e.y + 100, 900)); c.scale(k, k);
      rr(c, -190, -48, 380, 96, 48); c.fillStyle = 'rgba(8,12,14,0.92)'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = EMB; c.stroke();
      noIcon(c, -140, 0, 26, EMB); lab(c, 'NOT REPEATED', 30, 11, 30, MONOB, BONE, { align: 'center', sp: 3 });
      c.restore();
      // two ember ripples off the pill's icon: the picture does not hold still for the 1.5 s after the last hop
      for (const dly of [0, 0.55]) {
        const kr = clamp((t - tz - dly) / 0.9);
        if (kr > 0 && kr < 1) { c.save(); c.globalAlpha *= (1 - kr) * gone; c.strokeStyle = EMB; c.lineWidth = 2 + 5 * (1 - kr); c.beginPath(); c.arc(Math.min(e.x, 1690) - 140, Math.min(e.y + 100, 900), 26 + 90 * ease.outCubic(kr), 0, TAU); c.stroke(); c.restore(); }
      }
    }
    // the docs' words: default 3, max 7, "Really, 3 is fine." (the 3 lands on its own word)
    const rk = ob(clamp((t - t3) / 0.5)) * (1 - pr(t, L[5]! - 0.5, L[5]! + 0.1));
    if (rk > 0.01) {
      c.save(); c.translate(1500, 330); c.scale(rk, rk);
      const g = c.createRadialGradient(0, 0, 10, 0, 0, 330); g.addColorStop(0, 'rgba(5,9,11,0.78)'); g.addColorStop(1, 'rgba(5,9,11,0)'); c.fillStyle = g; c.fillRect(-340, -320, 680, 680);
      lab(c, 'DEFAULT', 0, -146, 30, MONOB, rgb(ASH, 0.98), { align: 'center', sp: 8 });
      c.shadowColor = rgb(SIG, 0.7); c.shadowBlur = 44; txt(c, '3', 0, 86, 300, DISPW, SIG, 'center'); c.shadowBlur = 0;
      const mk = ob(clamp((t - t3 - 0.45) / 0.35));
      if (mk > 0.01) chip(c, 'MAX 7', 0, 162, { size: 28, col: BONE, fill: 'rgba(6,10,12,0.9)', line: rgb(ASH, 0.8), sp: 4, k: mk, a: mk });
      c.restore();
    }
    const qk = ob(clamp((t - this.s('really', -0.1)) / 0.5)) * (1 - pr(t, L[5]! - 0.4, L[5]! + 0.1));
    if (qk > 0.01) quoteCard(c, 1080, 722, 1000, ['"Really, 3 is fine."'], 'MESHTASTIC DOCS · LORA CONFIG · MAX HOPS', { size: 68, k: qk, a: qk, rot: -0.008, n: Math.floor((t - this.s('really', 0.0)) / 0.03) });
    c.restore();
  }
  hopLines(X: LineBatch, t: number) {
    const tc = this.tChain;
    for (let i = 0; i < 4; i++) {
      const k = clamp((t - tc[i]!) / 0.5);
      if (k <= 0) continue;
      const pts = this.arcPts(this.chain[i]!, this.chain[i + 1]!, 0.22, 24);
      this.glowArc(X, pts, ease.outCubic(k), i === 3 ? 0.9 : 0.8, 3.2);
    }
  }

  // ------------------------------------------------------------------ beat F: how far (39.9 - 50 s)
  rangeGeom() {
    return { x0: 250, x1: 1670, y: 730, ...{ hA: 120, hB: 215 } };
  }
  range(c: C, t: number) {
    const L = this.L, { x0, x1, y, hA, hB } = this.rangeGeom();
    const a = pr(t, L[5]! - 0.1, L[5]! + 0.5, ease.outCubic) * (1 - pr(t, L[6]! - 0.45, L[6]! + 0.05, ease.inCubic));
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    // the panel opens like an iris from the HOW FAR? hero and closes the same way, so it is a cut into a diagram, not a fade
    const iris = Math.max(0, Math.min(1250 * ease.outCubic(clamp((t - (L[5]! - 0.1)) / 0.75)), 1250 * (1 - ease.inCubic(clamp((t - (L[6]! - 0.5)) / 0.55)))));
    c.save(); c.beginPath(); c.arc(960, 480, iris, 0, TAU); c.clip();
    const bg = c.createLinearGradient(0, 110, 0, 930); bg.addColorStop(0, 'rgba(6,12,16,0.89)'); bg.addColorStop(1, 'rgba(10,18,22,0.93)');
    rr(c, 110, 110, 1700, 830, 30); c.fillStyle = bg; c.fill(); c.lineWidth = 2; c.strokeStyle = rgb(BONE, 0.16); c.stroke();
    c.restore();
    const tRec = this.s('record2', -0.1), t354 = this.s('n354b'), tTw = this.s('between', -0.05), tAr = this.s('argentina', -0.1), tDuct = this.s('riding', -0.1), tSev = this.s('several', -0.1);
    // HOW FAR? slams in with the impact (39.8 s) and stays for the question; it does not wait for the panel
    // (it leaves, lifting, as the question ends: gone before SEVERAL KM comes in on the same baseline)
    const t5 = L[5]! - 0.05, hx = 1 - pr(t, this.s('several', -0.42), this.s('several', -0.12), ease.inCubic);
    if (hx > 0.01 && t > t5) {
      // per letter: each one drops in on a 35 ms stagger and settles with an overshoot (the word is built, not scaled)
      const str = Array.from('HOW FAR?'), size = 220, ws = str.map((ch) => measure(ch, DISPW, size));
      let lx = 960 - ws.reduce((p0, q) => p0 + q, 0) / 2;
      c.save(); c.shadowColor = rgb(SIG, 0.6); c.shadowBlur = 50;
      str.forEach((ch, i) => {
        const u = clamp((t - t5 - i * 0.035) / 0.3), e = ease.outBack(u);
        c.save(); c.globalAlpha = hx * clamp(u * 4); c.translate(lx + ws[i]! / 2, 550 - (1 - e) * 130 - 44 * (1 - hx)); c.scale(0.7 + 0.3 * e, 0.7 + 0.3 * e);
        txt(c, ch, 0, 0, size, DISPW, BONE, 'center'); c.restore();
        lx += ws[i]!;
      });
      c.restore();
    }
    // the ruler: it opens zoomed in on "several kilometers" (the bracket fills it) and zooms OUT on "the record page lists 354", so the typical
    // range shrinks to a speck beside the record. The ruler carries no numbers until the zoom has run: the bracket makes no numeric claim
    const rk = pr(t, tSev - 0.25, tSev + 0.45, ease.outCubic);
    const tZ0 = tRec - 0.15, tZ1 = t354 - 0.05, zu = ease.inOutCubic(clamp((t - tZ0) / (tZ1 - tZ0)));
    const kmMax = 10 * Math.pow(35.4, zu), kx = (km: number) => x0 + (km / kmMax) * (x1 - x0);
    if (rk > 0) {
      c.save(); c.globalAlpha = a * rk; c.strokeStyle = rgb(BONE, 0.4); c.lineWidth = 2.5; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
      for (let km = 0; km <= 350; km += 50) {
        const x = kx(km);
        if (x > x1 + 1) break;
        const ka = km === 0 ? 1 : Math.max(clamp((x1 - x) / 140), ease.inOutCubic(clamp((zu - 0.9) / 0.1)));
        c.save(); c.globalAlpha *= ka; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 16); c.stroke();
        lab(c, String(km), x, y + 52, 28, MONOM, rgb(BONE, 0.88), { align: 'center', sp: 1 });
        c.restore();
      }
      lab(c, 'KILOMETERS', 960, y + 94, 26, MONOB, rgb(ASH, 0.92 * clamp(zu * 3)), { align: 'center', sp: 8 });
      c.restore();
    }
    // SEVERAL KM: the bracket is the project's "over several kilometers" (an illustration, not to scale): it starts huge and ends a speck
    const sk = ob(clamp((t - tSev) / 0.4)) * (1 - pr(t, tTw - 0.15, tTw + 0.35));
    const bw = (9 / kmMax) * (x1 - x0), skl = sk * (1 - pr(t, tZ1 - 0.6, tZ1 + 0.05));
    if (sk > 0.01) {
      c.save(); c.globalAlpha = a * sk; c.strokeStyle = SIG; c.lineWidth = 7; c.beginPath(); c.moveTo(x0, y - 26); c.lineTo(x0, y - 4); c.moveTo(x0, y - 15); c.lineTo(x0 + bw, y - 15); c.moveTo(x0 + bw, y - 26); c.lineTo(x0 + bw, y - 4); c.stroke();
      if (skl > 0.01) {
        c.save(); c.globalAlpha *= skl / Math.max(sk, 0.001);
        lab(c, 'SEVERAL KM', x0 - 20, y - 150, 96, MONOB, SIG, { sp: 6 }); lab(c, '"OVER SEVERAL KILOMETERS": THE PROJECT\'S WORDS', x0 - 20, y - 98, 28, MONOM, rgb(BONE, 0.98), { sp: 2 });
        c.restore();
      }
      // short-range packets run out of the left end and die at the bracket's end: this is how far the project says it usually goes
      for (let r = 0; r < 3; r++) {
        const u = ((t - tSev) * 0.62 + r / 3) % 1;
        c.save(); c.globalAlpha = a * sk * (1 - u * u); c.fillStyle = SIG; c.shadowColor = rgb(SIG, 0.95); c.shadowBlur = 26; c.beginPath(); c.arc(x0 + u * bw, y - 15, 10, 0, TAU); c.fill(); c.restore();
      }
      c.strokeStyle = BONE; c.lineWidth = 3; c.beginPath(); c.moveTo(x0 + bw + 8, y - 22); c.lineTo(x0 + bw + 18, y - 4); c.moveTo(x0 + bw + 16, y - 22); c.lineTo(x0 + bw + 26, y - 4); c.stroke();
      // a ping runs out of the bracket once it closes
      const kp = clamp((t - tSev - 0.3) / 0.8);
      if (kp > 0 && kp < 1) { c.globalAlpha = a * sk * (1 - kp); c.strokeStyle = SIG; c.lineWidth = 2 + 5 * (1 - kp); c.beginPath(); c.arc(x0 + bw, y - 15, 14 + 90 * ease.outCubic(kp), 0, TAU); c.stroke(); }
      c.restore();
    }
    // the towers (the far one slides in with the zoom, to the 354 km mark)
    const tk = pr(t, tRec + 0.1, tRec + 0.9, ease.outCubic);
    if (tk > 0) for (const [km, h] of [[0, hA], [354, hB]] as [number, number][]) {
      const x = kx(km), ta = km === 0 ? 1 : clamp((x1 + 160 - x) / 160);
      if (ta > 0.01) { c.save(); c.globalAlpha *= ta; this.tower(c, x, y, h * tk, BONE, t); c.restore(); }
    }
    // names, heights
    const nk = ob(clamp((t - tTw) / 0.45));
    if (nk > 0) {
      c.save(); c.globalAlpha = a * nk;
      lab(c, 'CARMEN DE PATAGONES · TOWER', 140, y + 128, 28, MONOB, BONE, { sp: 2.5 }); lab(c, 'ANTENNA ABOUT 65 M ABOVE SEA LEVEL', 140, y + 160, 24, MONOM, rgb(ASH, 0.98), { sp: 1.5 });
      lab(c, 'TRES ARROYOS · 90 M TOWER', 1780, y + 128, 28, MONOB, BONE, { align: 'right', sp: 2.5 }); lab(c, "NODE REPORTS 202 M ABOVE SEA LEVEL", 1780, y + 160, 24, MONOM, rgb(ASH, 0.98), { align: 'right', sp: 1.5 });
      c.restore();
    }
    // the source and the record holders (the headline number is theirs, not the channel's)
    const sk2 = ob(clamp((t - this.s('n354b', 0.6)) / 0.5));
    if (sk2 > 0.01) lab(c, 'SOURCE: MESHTASTIC DOCS · RANGE TESTS · HOLDERS: COMARCAMESH + SOMESH', 960, 924, 24, MONOM, rgb(BONE, 0.95 * sk2), { align: 'center', sp: 1.6 });
    const ak = ob(clamp((t - tAr) / 0.4));
    if (ak > 0.01) chip(c, 'ARGENTINA · 1-2 NOV 2026', 925, 166, { size: 28, col: BONE, fill: 'rgba(6,10,12,0.9)', line: rgb(BONE, 0.5), sp: 3, k: ak, a: a * ak });
    // the sea: "path partly over the sea"
    const wk = ob(clamp((t - tAr - 0.4) / 0.5));
    if (wk > 0.01) {
      c.save(); c.globalAlpha = a * wk * 0.85; c.strokeStyle = rgb(ACID, 0.55); c.lineWidth = 3;
      for (let r = 0; r < 3; r++) { c.beginPath(); for (let x = 720; x <= 1230; x += 8) { const yy = y - 34 + r * 16 + Math.sin(x * 0.04 + t * 2 + r) * 4; if (x === 720) c.moveTo(x, yy); else c.lineTo(x, yy); } c.stroke(); }
      lab(c, 'PARTLY OVER THE SEA · POSITION NOT SHOWN', 975, y - 70, 24, MONOB, rgb(ACID, 0.98), { align: 'center', sp: 2 });
      c.restore();
    }
    // the duct: a translucent band the signal rides in
    const dk = pr(t, tDuct, tDuct + 0.9, ease.outCubic);
    if (dk > 0.01) {
      c.save(); c.globalAlpha = a * dk;
      const yy = 478, g = c.createLinearGradient(0, yy - 70, 0, yy + 70); g.addColorStop(0, 'rgba(71,217,255,0)'); g.addColorStop(0.5, 'rgba(71,217,255,0.22)'); g.addColorStop(1, 'rgba(71,217,255,0)');
      c.fillStyle = g; c.fillRect(x0 - 30, yy - 70, x1 - x0 + 60, 140);
      for (let i = 0; i < 16; i++) { const u = (i / 16 + t * 0.05) % 1, px = lerp(x0, x1, u), py = yy + Math.sin(i * 2.1 + t) * 34; c.fillStyle = rgb(ACID, 0.6); c.beginPath(); c.arc(px, py, 2.8, 0, TAU); c.fill(); }
      lab(c, 'ATMOSPHERIC DUCT · AFTER SUNSET', x0 + 10, yy - 84, 30, MONOB, rgb(ACID, 1), { sp: 4 });
      lab(c, 'AIR LAYER THAT BENDS RADIO WAVES', x0 + 10, yy - 46, 28, MONOM, rgb(BONE, 0.95), { sp: 2 });
      c.restore();
    }
    // the big number
    const nvAt = (tt: number) => 354 * ease.outCubic(clamp((tt - (t354 - 0.4)) / 1.0)), nv = nvAt(t), nvd = (nvAt(t + 1 / 120) - nvAt(t - 1 / 120)) * 60;
    if (nv > 0.5) {
      c.save(); c.globalAlpha = a; c.translate(960, 0);
      this.odometer(c, -70, 352, 200, nv, nvd, DISPW, BONE, SIG, t >= t354 + 0.62);
      txt(c, 'km', 300, 352, 90, DISPW, SIG); txt(c, '(220 miles)', 300, 394, 28, MONOM, rgb(BONE, 0.9));
      c.restore();
    }
    const fk = ob(clamp((t - this.s('atmospheric', -0.1)) / 0.4));
    if (fk > 0.01) chip(c, 'GROUND-TO-AIR RECORD: 206 KM', 1500, 166, { size: 28, col: rgb(BONE, 0.98), fill: 'rgba(6,10,12,0.9)', line: rgb(BONE, 0.35), sp: 3, k: fk, a: a * fk });
    c.restore();
  }
  tower(c: C, x: number, y: number, h: number, col: string, t: number) {
    c.save(); c.strokeStyle = rgb(col, 0.9); c.lineWidth = 3; c.lineCap = 'round';
    const w = 26;
    c.beginPath(); c.moveTo(x - w, y); c.lineTo(x, y - h); c.lineTo(x + w, y); c.stroke();
    for (let k = 1; k < 7; k++) { const f = k / 7, hh = h * f, ww = w * (1 - f); c.beginPath(); c.moveTo(x - ww, y - hh); c.lineTo(x + ww, y - hh); c.stroke(); }
    c.beginPath(); c.arc(x, y - h - 8, 7, 0, TAU); c.fillStyle = SIG; c.shadowColor = rgb(SIG, 0.9); c.shadowBlur = 24 + 10 * Math.sin(t * 6); c.fill();
    c.restore();
  }
  rangeLines(X: LineBatch, t: number) {
    const L = this.L, { x0, x1, y, hA, hB } = this.rangeGeom();
    const tRec = this.s('record2', -0.1), t354 = this.s('n354b'), a = pr(t, L[5]! - 0.1, L[5]! + 0.5) * (1 - pr(t, L[6]! - 0.45, L[6]! + 0.05, ease.inCubic));
    if (a <= 0.01) return;
    const k = clamp((t - (t354 - 0.4)) / 1.1);
    const tDuct = this.s('riding', -0.1), dk = pr(t, tDuct, tDuct + 1.0);
    const ax = x0, ay = y - hA - 8, bx = x1, by = y - hB - 8;
    // the signal: a straight line along the ground at first, then an arc through the duct
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= 60; i++) {
      const u = i / 60;
      const straight = lerp(ay, by, u);
      const arc = straight - Math.sin(Math.PI * u) * 105;
      pts.push({ x: lerp(ax, bx, u), y: lerp(straight, arc, dk) });
    }
    this.glowArc(X, pts, ease.inOutCubic(k), a, 3.4);
    if (k >= 1) this.pulse(X, pts, (t * 0.5) % 1, a);
    void tRec;
  }

  // ------------------------------------------------------------------ beat G: how to start (50 - 58.9 s)
  setup(c: C, t: number) {
    const L = this.L;
    const a = pr(t, L[6]! + 0.1, L[6]! + 0.6, ease.outCubic) * (1 - pr(t, L[7]! - 0.4, L[7]! + 0.1, ease.inCubic));
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    // the honest part of "free": the firmware costs nothing, the radio is hardware you buy
    const nk = ob(clamp((t - this.s('start', -0.1)) / 0.4));
    if (nk > 0.01) chip(c, 'NEEDS A SUPPORTED RADIO (BUY ONE) + A PHONE', 520, 168, { size: 28, sp: 2.5, col: BONE, fill: 'rgba(6,10,12,0.92)', line: rgb(BONE, 0.5), k: nk, a: nk, padX: 22 });
    // step 0: the antenna comes first, the warning
    const k0 = ob(clamp((t - this.s('attach', -0.2)) / 0.45));
    if (k0 > 0.01) {
      c.save(); c.translate(1420, 250); c.scale(k0, k0);
      rr(c, -400, -102, 840, 204, 28); c.fillStyle = 'rgba(14,9,6,0.94)'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = EMB; c.stroke();
      c.fillStyle = EMB; c.beginPath(); c.moveTo(-364, 40); c.lineTo(-318, -40); c.lineTo(-272, 40); c.closePath(); c.fill(); txt(c, '!', -318, 30, 46, DISPW, '#1E130C', 'center');
      txt(c, 'ANTENNA FIRST', -236, -14, 52, DISPM, BONE);
      const k1 = clamp((t - this.s('powering', -0.05)) / 0.4);
      txt(c, 'POWERING ON WITHOUT ONE CAN', -236, 36, 30, MONOM, rgb(BONE, 0.55 + 0.45 * k1)); txt(c, 'DAMAGE THE RADIO CHIP (DOCS)', -236, 76, 30, MONOM, rgb(BONE, 0.55 + 0.45 * k1));
      // a ring off the warning sign on the word "damage"
      const kd = clamp((t - this.s('damage', -0.05)) / 0.6);
      if (kd > 0 && kd < 1) { c.save(); c.globalAlpha *= 1 - kd; c.strokeStyle = EMB; c.lineWidth = 2 + 6 * (1 - kd); c.beginPath(); c.arc(-318, 6, 40 + 110 * ease.outCubic(kd), 0, TAU); c.stroke(); c.restore(); }
      c.restore();
    }
    // steps 1-3: flash, region, pair
    const steps: [string, string, string, number][] = [
      ['1', 'FLASH IT', 'flasher.meshtastic.org · Chrome/Edge · ESP32', this.s('flash', -0.1)],
      ['2', 'SET YOUR REGION', 'in the app · unset = no transmit', this.s('region', -0.1)],
      ['3', 'PAIR THE APP', 'Android or Apple', this.s('pair', -0.1)],
    ];
    steps.forEach(([n, title, sub, t0], i) => {
      const k = ob(clamp((t - t0) / 0.45));
      if (k <= 0.01) return;
      const y = 500 + i * 160, done = t > (steps[i + 1]?.[3] ?? this.L[7]! - 0.5) + 0.2;
      c.save(); c.translate(1420, y); c.scale(k, k);
      rr(c, -400, -66, 840, 132, 24); c.fillStyle = 'rgba(8,12,14,0.9)'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = done ? rgb(SIG, 0.9) : rgb(BONE, 0.3); c.stroke();
      c.beginPath(); c.arc(-330, 0, 38, 0, TAU); c.fillStyle = done ? SIG : 'transparent'; c.fill(); c.lineWidth = 4.5; c.strokeStyle = SIG; c.stroke();
      if (done) { c.strokeStyle = CHAR; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(-348, 2); c.lineTo(-333, 18); c.lineTo(-308, -14); c.stroke(); } else txt(c, n, -330, 16, 46, DISPW, SIG, 'center');
      txt(c, title, -268, -6, 40, DISPM, BONE); txt(c, sub, -268, 38, 25, MONOM, rgb(BONE, 0.9));
      // step 1: a progress bar on the flash card
      if (i === 0) { const pk = clamp((t - t0) / 1.8); rr(c, -268, 52, 620, 8, 4); c.fillStyle = rgb(BONE, 0.15); c.fill(); rr(c, -268, 52, 620 * pk, 8, 4); c.fillStyle = SIG; c.fill(); }
      c.restore();
    });
    c.restore();
  }

  // ------------------------------------------------------------------ beat H: the catch (58.9 - 65.8 s)
  catchBeat(c: C, t: number) {
    const L = this.L;
    const a = pr(t, L[7]! - 0.1, L[7]! + 0.2) * (1 - pr(t, L[8]! - 0.1, L[8]! + 0.25, ease.inCubic));
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    const tc = this.s('catch', -0.05);
    // THE CATCH: a stamp that slams in
    const sk = clamp((t - tc) / 0.22), slam = sk < 1 ? 1 + (1 - ease.outCubic(sk)) * 1.3 : 1 + 0.05 * Math.exp(-(t - tc - 0.22) / 0.15);
    if (sk > 0) {
      c.save(); c.translate(560, 168); c.rotate(-0.045); c.scale(slam, slam); c.globalAlpha = a * clamp(sk * 2) * (1 - pr(t, this.s('published', -0.1) + 1.0, this.s('published', -0.1) + 1.5));
      const wS = measure('THE CATCH', DISPW, 82) + 90;   // the frame is sized by the word (a fixed 500 px box cut through the 620 px text)
      rr(c, -wS / 2, -66, wS, 132, 14); c.fillStyle = 'rgba(20,8,4,0.9)'; c.fill(); c.lineWidth = 8; c.strokeStyle = EMB; c.stroke();
      c.shadowColor = rgb(EMB, 0.7); c.shadowBlur = 36; txt(c, 'THE CATCH', 0, 30, 82, DISPW, EMB, 'center');
      c.restore();
    }
    // the key
    const kk = ob(clamp((t - this.s('default4', -0.1)) / 0.5)), tp = this.s('published', -0.05);
    if (kk > 0.01) {
      c.save(); c.translate(960, 400); c.scale(kk, kk);
      plaque(c, 0, 0, 1040, 250, { dark: true, rot: 0.006, r: 24 });
      lab(c, 'DEFAULT CHANNEL KEY', 0, -66, 30, MONOB, rgb(BONE, 0.92), { align: 'center', sp: 6 });
      // the key is typed, one character per 85 ms, with a block cursor that goes away when PUBLISHED is stamped
      const full = 'AQ==', nT = Math.min(4, Math.floor(clamp((t - this.s('default4', 0.15)) / 0.34) * 4.999)), wAll = measure(full, MONOB, 128), xk = -wAll / 2;
      c.shadowColor = rgb(EMB, 0.6); c.shadowBlur = 34; txt(c, full.slice(0, nT), xk, 50, 128, MONOB, EMB); c.shadowBlur = 0;
      if (t < tp && (nT < 4 || Math.floor(t * 2.5) % 2 === 0)) { c.fillStyle = rgb(EMB, 0.9); c.fillRect(xk + measure(full.slice(0, nT), MONOB, 128) + 8, -44, 20, 108); }
      const sk2 = ob(clamp((t - tp) / 0.35));
      if (sk2 > 0.01) { c.save(); c.translate(380, 54); c.rotate(0.12); c.scale(sk2, sk2); rr(c, -150, -34, 300, 68, 10); c.lineWidth = 5; c.strokeStyle = BLOOD; c.stroke(); txt(c, 'PUBLISHED', 0, 12, 36, DISPW, BLOOD, 'center'); c.restore(); }
      padlock(c, -420, 22, 96, ease.outCubic(clamp((t - tp) / 0.5)), BONE, '#1A100B');
      c.restore();
    }
    // "anyone can read it": the message in plain sight
    const rk = ob(clamp((t - this.s('anyone', -0.1)) / 0.45)) * (1 - pr(t, this.s('docs4', -0.3), this.s('docs4', 0.1)));
    if (rk > 0.01) {
      c.save(); c.translate(960, 700); c.scale(rk, rk);
      rr(c, -520, -66, 1040, 132, 66); c.fillStyle = 'rgba(8,12,14,0.94)'; c.fill(); c.lineWidth = 3; c.strokeStyle = rgb(EMB, 0.95); c.stroke();
      txt(c, '"On the ridge. All good."', -470, 14, 38, MONOM, BONE);
      chip(c, 'READABLE BY ANYONE', 290, 0, { size: 30, col: '#1E130C', fill: EMB, sp: 3 });
      c.restore();
    }
    // the docs' own answer
    const qk = ob(clamp((t - this.s('docs4', -0.1)) / 0.5));
    if (qk > 0.01) quoteCard(c, 960, 690, 1300, ['"Is it as secure as … Signal?  No."'], 'MESHTASTIC DOCS · ENCRYPTION', { size: 52, k: qk, a: qk, accent: EMB, rot: -0.006, n: Math.floor((t - this.s('docs4', 0.0)) / 0.028) });
    c.restore();
  }

  // ------------------------------------------------------------------ beat I: short messages, a slow pipe, nobody there (65.8 - 73.9 s)
  limits(c: C, t: number) {
    const L = this.L;
    const a = pr(t, L[8]! - 0.05, L[8]! + 0.4) * (1 - pr(t, L[9]! - 0.5, L[9]! + 0.1, ease.inCubic));
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    // 200 bytes: a short message with a byte counter
    const k1 = ob(clamp((t - this.s('short', -0.2)) / 0.4));
    if (k1 > 0.01) {
      c.save(); c.translate(540, 340); c.scale(k1, k1);
      rr(c, -440, -150, 880, 300, 28); c.fillStyle = 'rgba(8,12,14,0.92)'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = rgb(BONE, 0.3); c.stroke();
      const lines = ['Camp is at the second ridge.', 'Water in the creek below.', 'Back by six.'];
      const total = lines.join(' ').length, n = Math.floor(total * clamp((t - this.s('messages', 0.1)) / 1.5));
      let used = 0;
      lab(c, 'EXAMPLE MESSAGE · LIMIT FROM THE DOCS', -400, -112, 26, MONOB, rgb(ASH, 0.98), { sp: 4 });
      lines.forEach((l, i) => {
        const k = Math.max(0, Math.min(l.length, n - used)); used += l.length + 1;
        txt(c, l.slice(0, k), -400, -68 + i * 44, 32, MONOM, BONE);
        // the caret: steady while typing, blinking at rest on the last line
        const lastTyped = k > 0 && (k < l.length || i === lines.length - 1);
        if (lastTyped && (n < total || Math.floor(t * 2.5) % 2 === 0)) { c.fillStyle = SIG; c.fillRect(-400 + measure(l.slice(0, k), MONOM, 32) + 4, -68 + i * 44 - 28, 4, 34); }
      });
      c.shadowColor = rgb(SIG, 0.7); c.shadowBlur = 20; txt(c, String(n), -400, 118, 70, DISPW, BONE); c.shadowBlur = 0;
      lab(c, 'OF ABOUT', -272, 112, 24, MONOB, rgb(ASH, 0.98), { sp: 3 });
      c.shadowColor = rgb(SIG, 0.7); c.shadowBlur = 26; txt(c, '200', -104, 118, 96, DISPW, SIG); c.shadowBlur = 0; txt(c, 'BYTES MAX', 128, 118, 38, DISPM, BONE);
      c.restore();
    }
    // 1 kbit/s: a slow pipe
    const k2 = ob(clamp((t - this.s('preset', -0.3)) / 0.45));
    if (k2 > 0.01) {
      c.save(); c.translate(1420, 340); c.scale(k2, k2);
      rr(c, -400, -150, 800, 300, 28); c.fillStyle = 'rgba(8,12,14,0.9)'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = rgb(BONE, 0.28); c.stroke();
      lab(c, "DOCS' DEFAULT PRESET · LONG FAST", -360, -96, 28, MONOB, rgb(ASH, 0.98), { sp: 3 });
      rr(c, -360, -50, 720, 16, 8); c.fillStyle = rgb(BONE, 0.16); c.fill();
      for (let i = 0; i < 3; i++) { const u = ((t * 0.22 + i / 3) % 1); c.fillStyle = SIG; c.shadowColor = rgb(SIG, 0.8); c.shadowBlur = 14; c.beginPath(); c.arc(-360 + 720 * u, -42, 10, 0, TAU); c.fill(); }
      c.shadowBlur = 0;
      const kk = ob(clamp((t - this.s('kilobit', -0.2)) / 0.4));
      c.save(); c.scale(kk, kk); c.shadowColor = rgb(SIG, 0.7); c.shadowBlur = 24; txt(c, '1.07', -360, 108, 104, DISPW, SIG); c.shadowBlur = 0; txt(c, 'kbit/s', -84, 108, 42, DISPM, BONE); c.restore();
      txt(c, 'THEORETICAL MAX', 104, 64, 28, MONOB, rgb(BONE, 0.95)); txt(c, 'before headers,', 104, 96, 26, MONOM, rgb(ASH, 0.98)); txt(c, 'hops and retries', 104, 128, 26, MONOM, rgb(ASH, 0.98));
      c.restore();
    }
    // no nodes nearby, no mesh: a counter and a lonely ring
    const k3 = ob(clamp((t - this.s('no1', -0.1)) / 0.45));
    if (k3 > 0.01) {
      c.save(); c.translate(960, 760); c.scale(k3, k3);
      rr(c, -430, -84, 860, 168, 84); c.fillStyle = 'rgba(8,12,14,0.94)'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = rgb(EMB, 0.95); c.stroke();
      txt(c, '0', -330, 46, 132, DISPW, EMB, 'center'); lab(c, 'NODES HEARD', -250, 8, 36, MONOB, BONE, { sp: 5 }); lab(c, 'NO NODES NEARBY = NO MESH', -250, 54, 28, MONOM, rgb(ASH, 0.98), { sp: 3 });
      c.restore();
    }
    c.restore();
  }

  // ------------------------------------------------------------------ beat J: the mesh again, the name, the subscribe card (73.9 - 82.6 s)
  outro(c: C, t: number) {
    const L = this.L, t0 = L[9]!;
    const a = pr(t, t0 + 0.2, t0 + 0.8, ease.outCubic);
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    const tn = this.s('meshtastic9');
    const rise = (1 - ease.outBack(clamp((t - tn) / 0.7))) * 40;
    const ts = Math.min(150, (860 / measure('Meshtastic', DISPW, 100)) * 100);
    plaque(c, 960, 262 + rise, 1010, 216, { rot: -0.01 });
    engrave(c, 'Meshtastic', 960, 262 + ts * 0.34 + rise, ts, DISPW, clamp((t - tn - 0.1) / 0.9), { col: CHAR });
    if (clamp((t - tn - 0.1) / 0.9) >= 1) txt(c, '®', 960 + measure('Meshtastic', DISPW, ts) / 2 + 14, 262 + ts * 0.34 + rise - ts * 0.58, ts * 0.26, DISPM, CHAR);
    const row: [string, number][] = [['FREE', this.s('free9')], ['OPEN SOURCE', this.s('opensource9')], ['FIRMWARE: GPL-3.0', this.s('mesh9')]];
    const ws = row.map((q) => measure(q[0], MONOB, 27, 3) + 40 + 22), tot = ws.reduce((p0, q) => p0 + q, 0) + 18 * 2;
    let x = 960 - tot / 2;
    row.forEach((q, i) => { const k = ob(clamp((t - q[1]) / 0.35)); if (k > 0) chip(c, q[0], x + ws[i]! / 2, 396 + rise, { size: 27, sp: 3, col: CHAR, fill: BIRCH, line: 'rgba(40,24,12,0.7)', k, padX: 18 }); x += ws[i]! + 18; });
    // the repo's stars, dated and rounded down (a number that stays true while it drifts)
    const sk = ob(clamp((t - this.s('mesh9', 0.5)) / 0.35));
    if (sk > 0) chip(c, '8,700+ GITHUB STARS (FIRMWARE REPO) · 19 DEC 2026', 960, 468 + rise, { size: 28, sp: 2.5, col: BONE, fill: 'rgba(6,10,12,0.9)', line: rgb(BONE, 0.6), k: sk, padX: 22 });
    // where to get it
    const wk = ob(clamp((t - this.s('places', -0.2)) / 0.5));
    if (wk > 0.01) {
      c.save(); c.globalAlpha = a * wk;
      chip(c, 'MESHTASTIC.ORG  ·  GITHUB.COM/MESHTASTIC/FIRMWARE', 960, 540, { size: 27, col: BONE, fill: 'rgba(6,10,12,0.9)', line: rgb(BONE, 0.4), sp: 3.5, padX: 30 });
      chip(c, 'Meshtastic® is a registered trademark of Meshtastic LLC. Not affiliated with or endorsed by the Meshtastic project.', 960, 884, { size: 22, fam: MONOM, col: rgb(BONE, 0.95), fill: 'rgba(6,10,12,0.9)', line: rgb(BONE, 0.25), sp: 0.6, padX: 26 });
      c.restore();
    }
    c.restore();
    subscribe(c, t, this.s('subscribe', -0.1), this.ctx.end - 0.15, { x: 960, y: 760, s: 0.92, dark: true });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, end = this.ctx.end;
    // the music's hits land on the picture too: a short punch (zoom, shake, flash, aberration) on the first drop (KM), the record bar, THE CATCH and the revival
    let punch = 0, flash = 0;
    for (const h of [this.s('kilometers'), 0.3 + 16 * BAR_S, this.s('catch', -0.05) + 0.22, 0.3 + 27 * BAR_S]) {
      const d = t - h;
      if (d >= 0) { punch = Math.max(punch, Math.exp(-d / 0.12)); flash = Math.max(flash, 1 - d / 0.1); }
    }
    return {
      bloom: 0.62, bloomThreshold: 0.9, vignette: 0.42, grain: 0.032, halation: 0.18, fade: clamp((t - (end - 0.45)) / 0.45) * 0.0,
      zoom: 1 + 0.03 * punch, shake: [3 * punch * Math.sin(t * 90), 2 * punch * Math.cos(t * 70)], flash: 0.14 * Math.max(0, flash), ca: 1.2 + 3 * punch,
    };
  }
}
