// The Ladybird Short (theme `brutal`): a BRUTALIST POSTER about site isolation. Raw concrete slabs wipe in like formwork (planks, a rising pour, colour floods, a black blink), huge heavy type
// is typed or stamped as the voice says it, and a black band across the lower middle carries the word-by-word captions and the tool badge. The poster loops: the last frame IS the first.
//   hook   WHAT IF A WEBSITE TURNS HOSTILE? typed word by word, a page tile turns red (the dated star counter lives on the stats slab)   (tl.ts: hook)
//   proof  the repo card (name, FREE, OPEN SOURCE), then the stats slab: BSD-2-CLAUSE and the stars ringed, NON-PROFIT   (card, stats)
//   trick  twelve rooms (illustration, category labels, no brands) slam in; lights out, one turns hostile                (rooms, dark)
//   intuition  the hostile room pushes at its wall three times and its reach stops there: AS LITTLE AS POSSIBLE          (close)
//   helper the image decoder as its own small sealed cell, photo in, bitmap out, then sealed                              (pipe, seal)
//   catch  ALPHA on a caution slab (LINUX / MACOS), two rows of the project's own words                                   (alpha, some, nopro)
//   ask    WOULD YOU TRY AN ALPHA BROWSER? then the subscribe card on the opening slab                                    (ask, end)
// Everything here is a pure function of time; every time comes from tl.ts (word times + the 108 bpm grid). All drawings are the channel's own: ILLUSTRATION, no logo, no real brand.
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { glyphX } from '@engine/type';
import { Stage, CpuLayer } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { sparks, thousands, lin, star, cross, check } from '@kit/_ui';
import { makeTimes, type BeatSpec } from '@ep/tl';
import { Caps } from '@ep/caps';
import {
  INK, INK2, GRAPH, ASH, BONE, ORANGE, AMBER, RED, ACID, C0, C1, C3, C4, C5, H62, H75, H100, MONO, MONOB, W, H, CX, BAND_Y0, BAND_Y1,
  T as txt, wid, fit, slab, block, hazard, grid, crops, reg, chip, ring, stamp, typedChars, fq, concrete, bakeConcrete, rr, lock, rgb, mix,
  clamp, ease, hash, lerp, TAU, noise1, pr, ob, punch, win, pulse, type C,
} from '@ep/look';

const GX0 = 60, GY0 = 222, CW = 266, CH = 186, GAP = 20;                // the twelve rooms (bottom 1026 + 12 px shadow: 40 px clear of the band tape)
const HI = 4;                                                          // the hostile room: row 1, column 1
const CELL_C: [number, number] = [480, 800];                           // the centre of the decoder cell once it has split off (where the opening circle of the seal beat starts)
const LABELS = ['TRAVEL', 'FOOD', 'MUSIC', 'NEWS', 'BLOG', 'MAPS', 'CHAT', 'VIDEO', 'WIKI', 'GAMES', 'SPORT', 'FORUM'];   // categories of sites, not brands, and none that implies safe banking, payments or mail (the project's FAQ: sensitive sites are at your own risk)
const roomRect = (i: number) => ({ x: GX0 + (i % 3) * (CW + GAP), y: GY0 + Math.floor(i / 3) * (CH + GAP), w: CW, h: CH });
/** the camera's pivot of every beat: x <= 440, so that a 3 % push keeps the content inside the Shorts safe columns (right edge 900 -> 914 px) */
const PIVOT: Record<string, [number, number]> = { hook: [440, 560], hook2: [440, 560], card: [440, 560], docs: [440, 560], stats: [440, 600], rooms: [440, 640], lock: [440, 640], alarm: [440, 640], close: [300, 600], pipe: [440, 600], seal: [440, 600], alpha: [440, 600], some: [440, 640], nopro: [440, 640], ask: [440, 600], ask2: [440, 600], end: [440, 600] };
const FLOODS: Record<string, string> = { orange: ORANGE, bone: BONE, amber: AMBER, ink: INK, red: RED };
const BASE: Record<string, [string, number]> = {   // slab colour and texture offset seed of every beat
  hook: [C1, 1], hook2: [INK, 13], card: [INK2, 2], docs: [C0, 16], stats: [ORANGE, 3], rooms: [C0, 4], lock: [INK, 5], alarm: [INK, 15], close: [INK, 6], pipe: [C1, 7], seal: [INK, 8],
  alpha: [AMBER, 9], some: [INK, 10], nopro: [C0, 11], ask: [ORANGE, 12], ask2: [INK, 17], end: [C1, 1],
};
const LIGHT: Record<string, boolean> = { hook: true, hook2: false, card: false, docs: true, stats: true, rooms: true, lock: false, alarm: false, close: false, pipe: true, seal: false, alpha: true, some: false, nopro: true, ask: true, ask2: false, end: true };

export default class LadybirdShort extends Stage {
  tex!: HTMLCanvasElement;
  nextL = new CpuLayer();
  caps!: Caps;
  E = 0;
  P = 0.5556;
  bs: number[] = [];
  T: Record<string, number> = {};
  beats: BeatSpec[] = [];
  hits: { t: number; z: number; s: number }[] = [];
  pushes: number[] = [];
  roomAt: (r: number, c: number) => number = () => 0;
  hk = { start: [] as number[], end: [] as number[] };
  marks = { some: [] as [number, number][], nopro: [] as [number, number][] };
  sizes: Record<string, number> = {};
  tapeK = 1;
  spk: { t: number; x: number; y: number; col: string; n: number; seed: number }[] = [];
  camS = 1;
  camP: [number, number] = [440, 600];
  curT = 0;
  motes: { x: number; y: number; ax: number; ay: number; jx: number; jy: number; p1: number; p2: number; r: number; a: number; tw: number; ph: number }[] = [];

  build() {
    this.E = this.ctx.end;
    this.bs = this.ctx.audio.beats;
    const tl = makeTimes(this.ctx.lyrics.lines, this.bs, this.E);
    this.P = tl.P; this.T = tl.T; this.beats = tl.beats; this.hits = tl.hits; this.pushes = tl.pushes; this.roomAt = tl.roomAt; this.hk = tl.hk; this.marks = tl.marks;
    this.tex = bakeConcrete(11);
    this.caps = new Caps(this.ctx.lyrics.lines, this.E);
    this.tapeK = Math.max(1, Math.round(this.E * 0.7));
    // dust in the light: 60 specks on slow closed paths (a whole number of turns per loop, so the last frame meets the first)
    for (let i = 0; i < 60; i++) this.motes.push({
      x: hash(i, 1) * W, y: hash(i, 2) * BAND_Y0, ax: 30 + hash(i, 3) * 70, ay: 40 + hash(i, 4) * 90, jx: 1 + Math.floor(hash(i, 5) * 3), jy: 1 + Math.floor(hash(i, 6) * 3),
      p1: hash(i, 7) * TAU, p2: hash(i, 8) * TAU, r: 1.2 + hash(i, 9) * 2.4, a: 0.16 + hash(i, 10) * 0.3, tw: 1 + Math.floor(hash(i, 11) * 4), ph: hash(i, 12) * TAU,
    });
    const S = this.sizes;
    S.head = fit(['WHAT IF A', 'WEBSITE', 'TURNS', 'HOSTILE?', 'NEW TOOL', 'EVERY DAY'], H62, 800, 150);   // the question (4 lines above the page tile); the end card's headline, typed away into the loop, uses the same size
    S.name = fit(['LADYBIRD'], H62, 760, 250);
    S.quote = fit(['\u201C\u2026ARBITRARY', '(AND POSSIBLY', 'HOSTILE)', 'WEB CONTENT.\u201D'], H62, 800, 120);
    S.lic = fit(['BSD-2-CLAUSE'], H62, 700, 200);
    S.alpha = fit(['ALPHA'], H62, 820, 420);
    S.row = fit(['SOME', 'SITES', "WON'T", 'WORK', 'NO', 'PROMISES', 'ABOUT', 'SECURITY', 'YET'], H62, 585, 190);
    S.ask = fit(['WOULD YOU', 'TRY AN', 'ALPHA', 'BROWSER?'], H62, 800, 230);
    S.ask2 = fit(['WHICH SITE', 'WOULD YOU', 'OPEN FIRST?'], H62, 800, 150);
    const T = this.T;
    // sparks (x, y in screen px): the three pushes, the stamps, the slams
    const bs = this.spk;
    bs.push({ t: 0.02, x: 130, y: 300, col: ORANGE, n: 30, seed: 2 });
    bs.push({ t: T.npStamp + 0.13, x: 700, y: 880, col: BONE, n: 26, seed: 3 });
    this.pushes.forEach((p, i) => bs.push({ t: p, x: 516, y: [470, 640, 800][i]!, col: ORANGE, n: 34, seed: 10 + i }));
    bs.push({ t: T.stampLP + 0.13, x: 470, y: 975, col: ACID, n: 30, seed: 7 });
    bs.push({ t: T.alphaWord + 0.04, x: 480, y: 560, col: INK, n: 30, seed: 8 });
  }

  // ------------------------------------------------------------------ the picture
  override draw(c: C, f: Frame) {
    this.world(c, f.t);
    this.platePair(c, f.t);
    this.band(c, f.t);
  }

  /** the beat at t: the last one that has started */
  private beatAt(t: number) {
    let k = 0;
    for (let i = 0; i < this.beats.length; i++) if (t >= this.beats[i]!.t0 - 1e-6) k = i;
    return k;
  }
  private drawBeat(c: C, id: string, t: number) {
    const fn = (this as any)[`b_${id}`] as (c: C, t: number) => void;
    // the camera of the beat: a slow push (3 %) about a pivot; every wipe layer carries its own camera, so nothing jumps at a cut; the end beat gives it back before the loop melts into frame 0
    const k = this.beats.findIndex((b) => b.id === id), B = this.beats[k]!, end = this.beats[k + 1]?.t0 ?? this.E;
    const u = clamp((t - B.t0) / Math.max(0.2, end - B.t0));
    let s = 1 + 0.03 * ease.outQuad(u);
    if (id === 'seal') s += 0.03;                                                    // it opens out of the pipe beat's camera (same pivot, same push): the circle of the wipe shows no seam
    if (id === 'end') s = 1;                                                         // the end card sits on a block under the kit's card: no push (and the loop melts into an exact frame 0)
    const [px, py] = PIVOT[id] ?? [440, 600];
    this.camS = s; this.camP = [px, py]; this.curT = t;
    c.save(); c.translate(px, py); c.scale(s, s); c.translate(-px, -py);
    fn.call(this, c, t);
    c.restore();
  }

  private world(c: C, t: number) {
    const k = this.beatAt(t), B = this.beats[k]!, lt = t - B.t0;
    if (k > 0 && lt < B.dur && B.wipe !== 'none') {
      const prev = this.beats[k - 1]!;
      const dur = B.dur;
      if (B.wipe === 'planks' || B.wipe === 'rise' || B.wipe === 'iris' || B.wipe === 'tape') {
        this.drawBeat(c, prev.id, t);
        const L = this.nextL;
        L.clear(); this.drawBeat(L.ctx, B.id, t);
        if (B.wipe === 'planks') this.planks(c, L.canvas, lt, dur, k); else if (B.wipe === 'rise') this.rise(c, L.canvas, lt, dur);
        else if (B.wipe === 'tape') this.tape(c, L.canvas, lt, dur, B.id === 'ask' ? -1 : 1); else this.iris(c, L.canvas, lt, dur);
      } else {
        this.drawBeat(c, B.id, t);
        const hold = B.wipe === 'blink' ? 0.07 : 0.05;
        const a = lt < hold ? 1 : Math.pow(clamp(1 - (lt - hold) / (dur - hold)), B.wipe === 'blink' ? 2.2 : 1.7);
        c.save(); c.globalAlpha = a * (B.flood === 'red' ? 0.72 : B.flood === 'ink' ? 0.88 : 1); c.fillStyle = FLOODS[B.flood] ?? INK; c.fillRect(0, 0, W, H); c.restore();
      }
    } else {
      this.drawBeat(c, B.id, t);
    }
    // the loop: the last 0.5 s melt into the opening frame
    const E = this.E;
    if (t > E - 0.5) {
      const a = clamp((t - (E - 0.5)) / 0.42);
      c.save(); c.globalAlpha = ease.inOutCubic(a); this.b_hook(c, 0); c.restore();
    }
  }

  /** formwork: eight boards slam across from alternating sides, the new slab behind each */
  private planks(c: C, src: HTMLCanvasElement, lt: number, dur: number, k: number) {
    const N = 8, bh = H / N, stag = 0.022, run = Math.max(0.12, dur - N * stag), kx = src.width / W;
    for (let i = 0; i < N; i++) {
      const dir = (i + k) % 2 ? 1 : -1;
      const p = ease.outCubic(clamp((lt - i * stag) / run));
      if (p <= 0) continue;
      const y0 = Math.floor(i * bh), y1 = Math.floor((i + 1) * bh), w = Math.round(W * p);
      const xs = dir > 0 ? W - w : 0;
      if (w > 0) c.drawImage(src, xs * kx, y0 * kx, w * kx, (y1 - y0) * kx, xs, y0, w, y1 - y0);
      if (p < 0.995) {            // the board's leading edge: a dark bar and the shadow it throws on the old slab
        const ex = dir > 0 ? xs : xs + w, sg = c.createLinearGradient(ex - dir * 70, 0, ex, 0);
        sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.45)');
        c.save(); c.beginPath(); c.rect(dir > 0 ? ex - 70 : ex, y0, 70, y1 - y0); c.clip();
        c.fillStyle = sg; c.fillRect(ex - 70, y0, 140, y1 - y0); c.restore();
        c.fillStyle = INK; c.fillRect(dir > 0 ? ex - 2 : ex - 14, y0, 16, y1 - y0);
      }
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(0, y0, W, 3);
    }
  }
  /** a pour: the new slab rises from the bottom with a ragged top edge (6 px columns, a smooth edge with one ink cap line) */
  private rise(c: C, src: HTMLCanvasElement, lt: number, dur: number) {
    const p = ease.outCubic(clamp(lt / dur)), kx = src.width / W, step = 6;
    const topAt = (x: number) => H * (1 - p) + (noise1(x / 70, 4) * 0.5 + 0.5) * 120 * (1 - p) + noise1(x / 19, 9) * 9 * (1 - p) - 60 * (1 - p);
    for (let x = 0; x < W; x += step) {
      const y0 = Math.max(0, Math.min(H, Math.round(topAt(x + step / 2)))), wd = Math.min(step, W - x);
      if (y0 < H) c.drawImage(src, x * kx, y0 * kx, wd * kx, (H - y0) * kx, x, y0, wd, H - y0);
    }
    if (p < 0.99) {
      c.save(); c.beginPath();
      for (let x = 0; x <= W; x += step) { const y = topAt(x) - 3; if (x === 0) c.moveTo(x, y); else c.lineTo(x, y); }
      c.strokeStyle = INK; c.lineWidth = 8; c.lineJoin = 'round'; c.stroke(); c.restore();
    }
  }
  /** an opening circle: the new beat grows out of the decoder cell (the cell is drawn the same in both layers), with an ink rim */
  private iris(c: C, src: HTMLCanvasElement, lt: number, dur: number) {
    const p = ease.outCubic(clamp(lt / dur)), R = 1500 * p, cx = CELL_C[0], cy = CELL_C[1];
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.clip();
    c.drawImage(src, 0, 0, src.width, src.height, 0, 0, W, H);
    c.restore();
    if (p < 0.99) { c.save(); c.strokeStyle = INK; c.lineWidth = 18; c.beginPath(); c.arc(cx, cy, R + 9, 0, TAU); c.stroke(); c.restore(); }
  }
  /** a tape swipe: a slanted band of hazard tape drags the new slab across the frame (dir 1: from the left, -1: from the right) */
  private tapeE(lt: number, dur: number) {
    const p = ease.inOutCubic(clamp(lt / dur)), sk = 0.2 * H;
    return { p, sk, bw: 150, e: -150 + (W + sk + 150 + 40) * p };   // e: x of the tape's leading edge at the top of the frame (it lags by `sk` at the bottom)
  }
  private tape(c: C, src: HTMLCanvasElement, lt: number, dur: number, dir: number) {
    const { p, sk, bw, e } = this.tapeE(lt, dur);
    const X = (x: number) => (dir > 0 ? x : W - x), poly = (pts: number[][]) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(X(x!), y!) : c.moveTo(X(x!), y!))); c.closePath(); };
    c.save();
    poly([[0, 0], [e, 0], [e - sk, H], [0, H]]); c.clip();          // the new slab lies behind the tape
    c.drawImage(src, 0, 0, src.width, src.height, 0, 0, W, H);
    c.restore();
    if (p <= 0 || p >= 1) return;
    for (let g = 3; g >= 1; g--) {                                  // the shadow the tape throws on the old slab ahead of it
      c.fillStyle = 'rgba(0,0,0,0.11)'; poly([[e + bw, 0], [e + bw + g * 22, 0], [e + bw + g * 22 - sk, H], [e + bw - sk, H]]); c.fill();
    }
    c.save(); poly([[e, 0], [e + bw, 0], [e + bw - sk, H], [e - sk, H]]); c.clip();
    const x0 = Math.min(X(e - sk), X(e + bw)), x1 = Math.max(X(e - sk), X(e + bw));
    hazard(c, x0 - 4, 0, x1 - x0 + 8, H, ORANGE, INK, { sw: 46, off: dir * p * 900 });
    c.restore();
    c.strokeStyle = INK; c.lineWidth = 8; poly([[e, 0], [e - sk, H]]); c.stroke(); poly([[e + bw, 0], [e + bw - sk, H]]); c.stroke();
  }

  // ------------------------------------------------------------------ furniture shared by the beats
  /** dust in the raking light: two layers (the far one rides with the slab, the near one with the camera: bigger, brighter), each speck on a closed Lissajous path and a slow twinkle */
  private dust(c: C, light: boolean, layer: number) {
    const t = this.curT, u = TAU * t / this.E;
    c.save(); c.fillStyle = light ? '#2A2218' : '#FFF4E0';
    for (let i = layer; i < this.motes.length; i += 2) {
      const m = this.motes[i]!, x = m.x + m.ax * Math.sin(u * m.jx + m.p1), y = m.y + m.ay * Math.sin(u * m.jy + m.p2);
      if (y < 0 || y > BAND_Y0 - 24) continue;
      const tw = 0.55 + 0.45 * Math.sin(u * m.tw * 3 + m.ph), r = m.r * (layer ? 1.45 : 1);
      c.globalAlpha = m.a * tw * (layer ? 1.25 : 0.8) * (light ? 0.75 : 1);
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    c.restore();
  }
  /** the slab of a beat, with its hairline grid and crop marks */
  private ground(c: C, id: string, o: { grid?: boolean } = {}) {
    const [col, seed] = BASE[id]!, light = LIGHT[id]!;
    // the slab lies behind the content: it moves at 0.4 x of the camera push (parallax)
    const s = this.camS, f = (1 + 0.4 * (s - 1)) / s, [px, py] = this.camP;
    c.save(); c.translate(px, py); c.scale(f, f); c.translate(-px, -py);
    slab(c, this.tex, 0, 0, W, H, col, { seed, tex: col === INK || col === INK2 ? 0.55 : 0.8 });
    if (o.grid !== false) {
      grid(c, 60, 140, 840, 940, 60, light ? 'rgba(14,14,13,0.07)' : 'rgba(232,228,216,0.055)');
      crops(c, 60, 150, 840, 920, light ? INK : 'rgba(232,228,216,0.55)', 36, 14);
    }
    this.dust(c, light, 0);
    c.restore();
    this.dust(c, light, 1);
    // light: a raking light from the top left, the shade at the foot of the panel, a soft pool behind the focal point of the beat
    const lg = c.createLinearGradient(0, 0, W * 0.9, H * 0.62);
    lg.addColorStop(0, light ? 'rgba(255,246,228,0.20)' : 'rgba(255,240,215,0.10)'); lg.addColorStop(0.45, 'rgba(255,240,215,0)'); lg.addColorStop(1, light ? 'rgba(20,14,8,0.20)' : 'rgba(0,0,0,0.26)');
    c.fillStyle = lg; c.fillRect(0, 0, W, BAND_Y0);
    const rg = c.createRadialGradient(px, py, 40, px, py, 660);
    rg.addColorStop(0, light ? 'rgba(255,248,232,0.16)' : 'rgba(255,236,205,0.07)'); rg.addColorStop(1, 'rgba(255,240,215,0)');
    c.fillStyle = rg; c.fillRect(0, 0, W, BAND_Y0);
  }
  private illus(c: C, id: string) {
    const light = LIGHT[id]!;
    if (id === 'stats') {   // real, sourced numbers: not an illustration
      chip(c, 'SOURCE: GITHUB, LADYBIRD.ORG', 60, 168, 42, light ? INK : BONE, light ? BONE : INK, { h: 58, r: 4, sp: 0 });
      return;
    }
    const w = chip(c, 'ILLUSTRATION', 60, 168, 42, light ? INK : BONE, light ? BONE : INK, { h: 58, r: 4, sp: 2 });
    // the design beats say whose design it is: the project's own docs (ProcessArchitecture.md), drawn here as an illustration; the verdict of the close beat is the docs' GOAL, not a guarantee
    if (id === 'rooms' || id === 'lock' || id === 'alarm' || id === 'close' || id === 'pipe' || id === 'seal') chip(c, id === 'close' || id === 'alarm' ? "THE DOCS' GOAL" : 'PER THE DOCS', 60 + w + 12, 168, 42, light ? 'rgba(232,228,216,0.74)' : 'rgba(14,14,13,0.74)', light ? INK : BONE, { h: 58, r: 4, line: light ? INK : BONE, sp: 1 });   // a translucent plate: it stays legible while the grid zooms past behind it
  }
  /** the black caption band: hazard tape on its top edge, the tool badge, a thin ruler */
  private band(c: C, t: number) {
    const T = this.T, E = this.E;
    c.fillStyle = INK; c.fillRect(0, BAND_Y0, W, BAND_Y1 - BAND_Y0);
    concrete(c, this.tex, 0, BAND_Y0, W, BAND_Y1 - BAND_Y0, 0.25, 30, 40);
    hazard(c, 0, BAND_Y0 - 22, W, 22, ORANGE, INK, { sw: 26, off: (t / E) * this.tapeK * 52 });
    c.fillStyle = 'rgba(232,228,216,0.5)'; c.fillRect(0, BAND_Y1, W, 3);
    // the tool badge: the name lands with the word Ladybird; the licence chip and the dated star count join it when the stats slab says them; it leaves before the loop; where it is not, the channel's own line
    const a = pr(t, T.name - 0.05, T.name + 0.16, ob) * (1 - pr(t, E - 0.62, E - 0.38, ease.inCubic));
    // the two label groups swap one after the other (a half-and-half dissolve prints two overlapping lines of text)
    const ba = clamp((a - 0.4) / 0.6), sb = clamp((0.6 - a) / 0.6);
    if (ba > 0.01) {
      const by = 1166 + (1 - a) * 40, beat = Math.pow(0.5 + 0.5 * Math.cos(TAU * this.beatPhase(t)), 3);
      c.save(); c.globalAlpha = ba;
      let x = 60;
      x += chip(c, 'LADYBIRD', x, by, 44, ACID, INK, { sp: 3, h: 64, r: 5 }) + 14;
      const pl = ob(pr(t, T.ringLic - 0.02, T.ringLic + 0.16, ease.linear)), pst = ob(pr(t, T.cnt1 - 0.02, T.cnt1 + 0.16, ease.linear));
      if (pl > 0.02) chip(c, 'BSD-2-CLAUSE', x, by, 44, '', BONE, { sp: 1, h: 64, r: 5, line: BONE, sc: pl });
      x += wid('BSD-2-CLAUSE', MONOB, 44, 1) + 2 * 44 * 0.55 + 14;
      if (pst > 0.02) {
        c.save(); c.translate(x + 50, by); c.scale(pst, pst); c.translate(-(x + 50), -by);
        star(c, x + 28, by - 1, 26 * (1 + 0.14 * beat), AMBER);          // the band is never dead: its star beats with the music
        txt(c, '72K', x + 66, by + 15, 44, MONOB, BONE, { sp: 1 });
        c.restore();
        c.save(); c.globalAlpha *= clamp(pst); txt(c, 'AS OF 20 DEC 2026', 60, by + 84, 44, MONO, ASH); c.restore();
      }
      c.restore();
    }
    if (sb > 0.01) {
      c.save(); c.globalAlpha = sb;
      const by = 1166;
      const w = chip(c, 'TOOL MAN', 60, by, 44, ORANGE, INK, { sp: 3, h: 64, r: 5 });
      txt(c, 'A NEW TOOL EVERY DAY', 60 + w + 16, by + 15, 44, MONOB, BONE);
      txt(c, '@tooladay', 60, by + 84, 44, MONO, ASH);
      c.restore();
    }
  }

  // ------------------------------------------------------------------ 1  the hook
  private b_hook(c: C, t: number) { this.hookDraw(c, t, false); }
  /** the same poster, inverted: the slab goes black on "turns" while the question is typed on */
  private b_hook2(c: C, t: number) { this.hookDraw(c, t, true); }
  private hookDraw(c: C, t: number, inv: boolean) {
    const T = this.T, S = this.sizes, fg = inv ? BONE : INK;
    this.ground(c, inv ? 'hook2' : 'hook');
    const size = S.head!, base = (i: number) => 168 + size * 0.76 + i * size * 0.93;
    const lines = [['WHAT', 'IF', 'A'], ['WEBSITE'], ['TURNS'], ['HOSTILE?']], idx = [[0, 1, 2], [3], [4], [5]];
    const words = ['WHAT', 'IF', 'A', 'WEBSITE', 'TURNS', 'HOSTILE?'];
    const n = typedChars(t, this.hk.start.map((s, i) => ({ start: s, end: this.hk.end[i]! })), words.map((w) => w.length));
    // frame 0 is already a poster: the whole question stands ghosted behind the typing (it fades as the last word arrives; the loop re-opens on it)
    const gh = 0.20 * (1 - pr(t, T.hostile - 0.2, T.hostile + 0.4));
    if (gh > 0.003) { c.save(); c.globalAlpha *= gh; lines.forEach((ws, li) => txt(c, ws.join(' '), 60, base(li), size, H62, fg)); c.restore(); }
    // the word that matters sits on a RED band (red = the hostile page) that is poured behind the last line as the typing reaches it
    const bandP = pr(t, T.hostile - 0.3, T.hostile + 0.05, ease.outCubic);
    if (bandP > 0) {
      const y0 = base(3) - size * 0.84, hh = size * 0.98;
      c.fillStyle = RED; c.fillRect(40, y0, 880 * bandP, hh);
      concrete(c, this.tex, 40, y0, 880 * bandP, hh, 0.5, 20, 30);
      c.fillStyle = INK; c.fillRect(40, y0 - 5, 880 * bandP, 5); c.fillRect(40, y0 + hh, 880 * bandP, 5);
    }
    let caretX = 60, caretY = base(0), last = -1;
    lines.forEach((ws, li) => {
      let s = '';
      ws.forEach((w, wi) => { const k = n[idx[li]![wi]!]!; if (k > 0) s += (s ? ' ' : '') + w.slice(0, k); });
      if (s) { txt(c, s, 60, base(li), size, H62, li === 3 ? BONE : fg); caretX = 60 + wid(s, H62, size); caretY = base(li); last = li; }
    });
    const typing = n[5]! < 8;
    const blink = typing || Math.floor(t * 3.4) % 2 === 0;
    if (blink && t < T.card + 0.2) { c.fillStyle = last === 3 ? BONE : ORANGE; c.fillRect(caretX + 8, caretY - size * 0.74, size * 0.2, size * 0.8); }
    // the picture of the question: a website (grey) that turns hostile (red)
    this.hostileTile(c, t);
  }
  /** a web page: grey and calm until 'turns', red with hazard tape and a shake from 'hostile' on */
  private hostileTile(c: C, t: number) {
    const T = this.T, x0 = 60, y0 = 764, w = 840, h = 268;
    const turn = ease.inOutCubic(clamp((t - T.turns) / 0.32)), hot = t >= T.hostile, pop = ob(pr(t, T.hostile, T.hostile + 0.22, ease.linear));
    const sh = (hot ? 3.4 : 1.0 * turn) * (1 + 0.4 * (1 - pop)), cx = x0 + w / 2, cy = y0 + h / 2;
    c.save(); c.translate(noise1(t * 31, 3) * sh, noise1(t * 29, 7) * sh);
    if (hot) { c.translate(cx, cy); c.scale(1 + 0.12 * (1 - pop), 1 + 0.12 * (1 - pop)); c.translate(-cx, -cy); }
    block(c, this.tex, x0, y0, w, h, turn < 0.02 ? C3 : mix(C3, RED, turn), { shadow: 14, wall: INK, wallW: 12, seed: 3, tex: 0.6 });
    // the page: window dots, a title bar, a few lines (calm); hazard tape and the verdict (hostile)
    for (let d = 0; d < 3; d++) { c.fillStyle = turn > 0.5 ? INK : C1; c.beginPath(); c.arc(x0 + 44 + d * 30, y0 + 44, 9, 0, TAU); c.fill(); }
    c.save(); c.globalAlpha *= 1 - turn; c.fillStyle = C0;
    c.fillRect(x0 + 40, y0 + 92, 520, 16); c.fillRect(x0 + 40, y0 + 130, 640, 16); c.fillRect(x0 + 40, y0 + 168, 420, 16);
    c.fillStyle = C1; c.fillRect(x0 + 600, y0 + 150, 190, 74);
    c.restore();
    if (turn > 0.02) {
      c.save(); c.globalAlpha *= turn;
      hazard(c, x0 + 6, y0 + 6, w - 12, 24 * turn, ORANGE, INK, { sw: 22, off: t * 46 });
      hazard(c, x0 + 6, y0 + h - 6 - 24 * turn, w - 12, 24 * turn, ORANGE, INK, { sw: 22, off: -t * 46 });
      txt(c, 'HOSTILE PAGE', cx, y0 + 160, 92, H75, BONE, { align: 'center', sp: 3 });
      c.restore();
    }
    c.restore();
    if (hot) {                                                                                 // rings of alarm leave the tile on every beat
      const ph = this.beatPhase(t);
      for (let j = 0; j < 2; j++) { const u = (ph + j * 0.5) % 1, g = u * 34; c.strokeStyle = rgb(RED, 0.7 * (1 - u)); c.lineWidth = 8; c.strokeRect(x0 - g, y0 - g, w + 2 * g, h + 2 * g); }
    }
  }

  // ------------------------------------------------------------------ 2  the proof: the repo as a browser window (illustration), then the stats slab
  private b_card(c: C, t: number) {
    const T = this.T, S = this.sizes, lt = t - T.card;
    this.ground(c, 'card'); this.illus(c, 'card');
    const k = ob(pr(lt, 0.36, 0.62, ease.linear)), dy = (1 - k) * -150, al = clamp((lt - 0.34) / 0.08);
    c.save(); c.globalAlpha *= al; c.translate(0, dy);
    const X = 60, Y = 296, Wd = 840, Hd = 470;
    block(c, this.tex, X, Y, Wd, Hd, BONE, { shadow: 18, tex: 0.4, seed: 3 });
    // the window: hazard edge, a tab strip (one active tab, two resting), the address bar that types the url, the page
    hazard(c, X, Y, Wd, 14, ORANGE, INK, { sw: 22, off: lt * 40 });
    c.fillStyle = C1; c.fillRect(X, Y + 14, Wd, 56);
    for (let d = 0; d < 3; d++) { c.fillStyle = d === 0 ? INK : GRAPH; c.beginPath(); c.arc(X + 36 + d * 28, Y + 42, 8, 0, TAU); c.fill(); }
    rr(c, X + 130, Y + 24, 250, 46, 10); c.fillStyle = BONE; c.fill(); c.fillStyle = INK; c.fillRect(X + 152, Y + 42, 120, 9);
    for (const [tx, tw] of [[392, 190], [594, 150]] as const) { rr(c, X + tx, Y + 32, tw, 38, 10); c.fillStyle = 'rgba(232,228,216,0.35)'; c.fill(); }
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(X + 782, Y + 38); c.lineTo(X + 806, Y + 38); c.moveTo(X + 794, Y + 26); c.lineTo(X + 794, Y + 50); c.stroke();
    rr(c, X + 20, Y + 80, Wd - 40, 66, 33); c.fillStyle = C0; c.fill();
    lock(c, X + 52, Y + 113, 22, GRAPH, C0);
    const url = 'github.com/LadybirdBrowser', un = Math.ceil(clamp((t - T.url) / 0.55) * url.length), typing = un < url.length;
    const shown = url.slice(0, un);
    txt(c, shown, X + 82, Y + 128, 44, MONO, INK);
    if (t > T.url - 0.1 && (typing || Math.floor(t * 3.4) % 2 === 0)) { c.fillStyle = ORANGE; c.fillRect(X + 87 + wid(shown, MONO, 44), Y + 94, 5, 38); }
    c.fillStyle = INK; c.fillRect(X, Y + 152, Wd, 4);
    // the name lands on the word "Ladybird": letter by letter, from above
    const name = 'LADYBIRD', size = S.name!, nb = Y + 156 + 30 + size * 0.74;
    for (let i = 0; i < name.length; i++) {
      const p = ease.outCubic(clamp((t - T.name + 0.04 - i * 0.03) / 0.16));
      if (p <= 0) continue;
      c.save(); c.globalAlpha *= p;
      txt(c, name[i]!, X + 40 + glyphX(name, i, H62, size), nb + (1 - p) * -46, size, H62, INK);
      c.restore();
    }
    // FREE stamps on when it is said
    const cy = nb + 84;
    const pf = ob(pr(t, T.free - 0.04, T.free + 0.14, ease.linear));
    if (pf > 0.02) chip(c, 'FREE', X + 40, cy, 44, ACID, INK, { sp: 3, h: 72, r: 6, sc: pf });
    c.restore();
    // the disclaimer, outside the window
    c.save(); c.globalAlpha *= pr(lt, 0.40, 0.64);
    txt(c, 'NOT AFFILIATED WITH', 60, Y + Hd + 78, 44, MONOB, BONE, { sp: 1 }); txt(c, 'LADYBIRD BROWSER INITIATIVE', 60, Y + Hd + 132, 44, MONOB, BONE, { sp: 1 });
    c.restore();
  }

  // ------------------------------------------------------------------ 2a  the docs, verbatim: "... in the face of arbitrary (and possibly hostile) web content" (ProcessArchitecture.md)
  private b_docs(c: C, t: number) {
    const T = this.T, S = this.sizes;
    this.ground(c, 'docs');
    chip(c, 'PROCESSARCHITECTURE.MD', 60, 168, 42, INK, BONE, { h: 58, r: 4, sp: 0 });
    const Q = ['\u201C\u2026ARBITRARY', '(AND POSSIBLY', 'HOSTILE)', 'WEB CONTENT.\u201D'];
    const size = S.quote!, base = (i: number) => 330 + size * 0.76 + i * size * 0.98;
    const when = [T.q0, T.q1, T.q2, T.q3];
    Q.forEach((s, i) => {
      const p = ob(clamp((t - when[i]!) / 0.2)), a = clamp((t - when[i]!) / 0.06);
      if (a <= 0) return;
      c.save(); c.globalAlpha *= a; c.translate(0, (1 - p) * -70);
      if (i === 2) {                                                  // the word that matters is marked in red (red = hostile) as it lands
        const ww = wid(s, H62, size);
        c.fillStyle = RED; c.fillRect(60 - 22, base(i) - size * 0.84, ww + 44, size * 1.0);
        c.fillStyle = INK; c.fillRect(60 - 22, base(i) - size * 0.84 - 4, ww + 44, 4); c.fillRect(60 - 22, base(i) + size * 0.16, ww + 44, 4);
      }
      txt(c, s, 60, base(i), size, H62, i === 2 ? BONE : INK);
      c.restore();
    });
    // whose words they are: stamped on 'docs'
    stamp(c, this.tex, 'ITS DOCS SAY', 470, 930, 64, INK, t, T.qDocs, { rot: -0.05, seed: 13 });
  }

  private b_stats(c: C, t: number) {
    const T = this.T, S = this.sizes, lt = t - T.stats;
    this.ground(c, 'stats'); this.illus(c, 'stats');
    // the licence
    chip(c, 'LICENCE', 60, 252, 44, INK, ORANGE, { sp: 4, h: 64, r: 4 });
    const pl = ob(pr(lt, 0.10, 0.30, ease.linear)), bp = 1 + 0.012 * Math.pow(0.5 + 0.5 * Math.cos(TAU * this.beatPhase(t)), 3);   // the rings breathe on the beat once drawn
    c.save(); c.translate(460, 430); c.scale(0.6 + 0.4 * pl, 0.6 + 0.4 * pl); c.translate(-460, -430); c.globalAlpha *= clamp(pl * 2);
    txt(c, 'BSD-2-CLAUSE', 60, 430, S.lic!, H62, INK);
    c.restore();
    ring(c, 412, 384, 376 * bp, 86 * bp, pr(t, T.ringLic, T.ringLic + 0.4, ease.outCubic), BONE, 12, 3);
    // the stars
    chip(c, 'GITHUB STARS', 60, 566, 44, INK, ORANGE, { sp: 4, h: 64, r: 4 });
    // the stars: the number rolls (an odometer) from the start of the slab and lands with a punch before 'backed'
    const ps = clamp((t - (T.cnt0 - 0.05)) / 0.1), kc = clamp((fq(t) - T.cnt0) / (T.cnt1 - T.cnt0)), v = Math.round(72441 * ease.outCubic(kc)), sc = punch(t, T.cnt1, 0.07, 0.08);
    c.save(); c.translate(250, 740); c.scale(sc, sc); c.translate(-250, -740); c.globalAlpha *= ps;
    star(c, 118, 722, 56, INK);
    txt(c, String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','), 200, 790, 190, H62, INK);
    c.restore();
    txt(c, 'AS OF 20 DEC 2026', 62, 884, 44, MONOB, INK, { sp: 0, a: 0.95 });
    ring(c, 358, 716, 316 * bp, 100 * bp, pr(t, T.ringStar, T.ringStar + 0.4, ease.outCubic), BONE, 12, 5);
    // NON-PROFIT: a stamp
    stamp(c, this.tex, 'NON-PROFIT', 600, 950, 74, INK, t, T.npStamp, { rot: -0.1, seed: 5 });
    this.sheen(c, t, T.npStamp + 0.5, 1.1, 'rgba(255,238,205,0.22)');            // a lamp passes over the slab before the next one is poured
  }

  // ------------------------------------------------------------------ 3  the rooms
  /** the page inside a room: a little browser window with something alive in it (four kinds, by room); dim but still running once the room is sealed */
  private page(c: C, i: number, r: { x: number; y: number; w: number; h: number }, t: number, lit: boolean) {
    const wx = r.x + 22, wy = r.y + 18, ww = r.w - 44, wh = 92, ink = lit ? BONE : ASH, ph = i * 1.7;
    c.save(); c.globalAlpha *= lit ? 0.95 : 0.40;
    c.strokeStyle = ink; c.lineWidth = 4; c.strokeRect(wx, wy, ww, wh);
    c.fillStyle = ink; c.fillRect(wx, wy, ww, 16);
    for (let d = 0; d < 3; d++) { c.fillStyle = lit ? C3 : C5; c.beginPath(); c.arc(wx + 11 + d * 13, wy + 8, 3.5, 0, TAU); c.fill(); }
    const x0 = wx + 12, y0 = wy + 26, cw = ww - 24, ch = wh - 38;
    c.fillStyle = ink; c.strokeStyle = ink;
    const kind = i % 4;
    if (kind === 0) {            // typing: three lines fill in a loop, with a caret
      const cyc = (t * 0.62 + i * 0.13) % 1, q = cyc * 3.6;
      for (let l = 0; l < 3; l++) c.fillRect(x0, y0 + 3 + l * 18, cw * (l === 2 ? 0.55 : 0.92) * clamp(q - l), 8);
      const cl = Math.min(2, Math.floor(q));
      if (q < 3 && Math.floor(t * 6) % 2 === 0) c.fillRect(x0 + cw * (cl === 2 ? 0.55 : 0.92) * clamp(q - cl) + 3, y0 + cl * 18, 5, 14);
    } else if (kind === 1) {     // a spinner
      c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.arc(wx + ww / 2, y0 + ch / 2, 17, t * 6 + ph, t * 6 + ph + 4.4); c.stroke();
    } else if (kind === 2) {     // an equaliser
      const n = 7, bw = cw / n;
      for (let k = 0; k < n; k++) { const h = ch * (0.22 + 0.78 * Math.abs(Math.sin(t * 4.2 + k * 1.1 + ph))); c.fillRect(x0 + k * bw + 3, y0 + ch - h, bw - 6, h); }
    } else {                     // two chat bubbles pop in, one after the other
      const cyc = (t * 0.55 + i * 0.21) % 1, out = clamp((0.94 - cyc) / 0.06);
      const b1 = ob(clamp(cyc / 0.14)) * out, b2 = ob(clamp((cyc - 0.32) / 0.14)) * out;
      c.save(); c.translate(x0, y0 + 4); c.scale(b1, b1); rr(c, 0, 0, cw * 0.62, 20, 9); c.fill(); c.restore();
      c.save(); c.translate(x0 + cw * 0.38, y0 + 32); c.scale(b2, b2); rr(c, 0, 0, cw * 0.62, 20, 9); c.fill(); c.restore();
    }
    c.restore();
  }
  /** one room = a walled concrete cell with a living page in it and the category of site on a label plate; sealed: four hazard walls and an acid padlock */
  private room(c: C, i: number, t: number, mode: 'lit' | 'dark', o: { dy?: number; a?: number; red?: number; glow?: number; seal?: number; lockP?: number; wv?: number; shk?: number; lab?: number } = {}) {
    const r = roomRect(i), red = (o.red ?? 0) > 0, lit = mode === 'lit';
    const dx = red ? noise1(t * 31, 3 + i) * (o.shk ?? 3.2) : 0, dy = red ? noise1(t * 29, 7 + i) * (o.shk ?? 3.2) : 0;
    c.save(); c.globalAlpha *= o.a ?? 1; c.translate(dx, (o.dy ?? 0) + dy);
    block(c, this.tex, r.x, r.y, r.w, r.h, red ? RED : lit ? C3 : C5, { shadow: lit ? 12 : 0, wall: red ? INK : lit ? INK : ASH, wallW: red ? 12 : lit ? 12 : 6, seed: i, tex: red ? 0.5 : 0.9 });
    if (red) hazard(c, r.x + 6, r.y + 6, r.w - 12, 20, ORANGE, INK, { sw: 18, off: t * 46 });
    else this.page(c, i, r, t, lit);
    const lx = r.x + 12, ly = r.y + r.h - 12 - 48, lw = r.w - 24, lab = o.lab ?? 1;
    if (lab > 0.02) {                                                                           // the hostile room hands its site label over to the RENDERER tag
      c.save(); c.globalAlpha *= lab;
      c.fillStyle = 'rgba(14,14,13,0.92)'; c.fillRect(lx, ly, lw, 48);
      txt(c, LABELS[i]!, r.x + r.w / 2, ly + 36, 44, H75, lit || red ? BONE : ASH, { align: 'center', sp: 2 });
      if ((o.glow ?? 0) > 0.02) { c.fillStyle = rgb(ORANGE, 0.95 * o.glow!); c.fillRect(lx, ly + 42, lw * (0.3 + 0.7 * o.glow!), 6); }
      c.restore();
    }
    const sp = o.seal ?? 0, wv = o.wv ?? 0;
    if (sp > 0.01 && !red) {
      const th = 14 + 6 * wv, off = (1 - sp) * 46;
      c.save(); c.globalAlpha *= clamp(sp * 3);
      const st: [number, number, number, number, number, number][] = [[r.x, r.y, r.w, th, 0, -off], [r.x, r.y + r.h - th, r.w, th, 0, off], [r.x, r.y + th, th, r.h - 2 * th, -off, 0], [r.x + r.w - th, r.y + th, th, r.h - 2 * th, off, 0]];
      for (const [x, y, w, h, ox, oy] of st) { c.save(); c.translate(ox, oy); hazard(c, x, y, w, h, ORANGE, INK, { sw: 12, off: t * 18 }); c.restore(); }
      c.restore();
    }
    const lp = o.lockP ?? 0;
    if (lp > 0.01 && !red) {
      const k = lp * (1 + 0.22 * wv);
      c.save(); c.translate(r.x + r.w / 2, r.y + 64); c.scale(k, k);
      c.fillStyle = 'rgba(14,14,13,0.84)'; c.beginPath(); c.arc(0, 0, 46, 0, TAU); c.fill();
      lock(c, 0, -9, 64, ACID, INK);
      c.restore();
    }
    c.restore();
  }
  private b_rooms(c: C, t: number) {
    this.ground(c, 'rooms'); this.illus(c, 'rooms');
    const sweep = (t - (this.T.roomsGo + 0.9)) * 7;      // the light that runs over the labels starts at the first room: nothing pops in
    for (let i = 0; i < 12; i++) {
      const r = Math.floor(i / 3), cc = i % 3, ta = this.roomAt(r, cc);
      const p = ease.outCubic(clamp((t - ta) / 0.2)), pp = ob(clamp((t - ta) / 0.3));
      if (p <= 0) continue;
      this.room(c, i, t, 'lit', { dy: (1 - pp) * -90, a: p, glow: pulse(sweep, i, 0.9) });
    }
  }
  /** lights out on "sandboxed": every room goes dark, four hazard walls slam on it and a padlock closes, in a wave; two more seal waves on the beat grid keep the rooms alive */
  private b_lock(c: C, t: number) {
    const T = this.T, lt = t - T.lock;
    this.ground(c, 'lock'); this.illus(c, 'lock');
    for (let i = 0; i < 12; i++) {
      const r = Math.floor(i / 3), cc = i % 3, d = cc * 0.05 + r * 0.04;
      const seal = ease.outBack(clamp((lt - (0.12 + d)) / 0.2), 1.4), lockP = ob(pr(lt, 0.18 + d, 0.36 + d, ease.linear));
      const wv = Math.max(pulse(t, T.lockW0 + d, 0.14), pulse(t, T.lockW1 + d, 0.14));
      this.room(c, i, t, lt < 0.12 ? 'lit' : 'dark', { seal, lockP, wv });
    }
    // a bright scan sweeps down the sealed rooms
    const sy = GY0 + ((t - T.lock) * 380) % (4 * (CH + GAP) + 200) - 100;
    c.save(); c.globalAlpha *= pr(lt, 0.7, 0.9);
    const sg = c.createLinearGradient(0, sy, 0, sy + 90); sg.addColorStop(0, 'rgba(232,228,216,0)'); sg.addColorStop(0.5, 'rgba(232,228,216,0.24)'); sg.addColorStop(1, 'rgba(232,228,216,0)');
    c.fillStyle = sg; c.fillRect(GX0, sy, 3 * CW + 2 * GAP, 90); c.restore();
  }
  /** the alarm: a red wash pulses on the beat; one room turns hostile on the word, swells on 'takes' and names its renderer; in the last 0.4 s the camera dives into it (the match cut into the close-up) */
  private b_alarm(c: C, t: number) {
    const T = this.T, ph = this.beatPhase(t);
    const hc = roomRect(HI), hcx = hc.x + hc.w / 2, hcy = hc.y + hc.h / 2;
    const z = ease.inCubic(clamp((t - T.zoom0) / (T.close - T.zoom0))), zs = 1 + 1.3 * z;
    const hot = t >= T.wHostile, pop = ob(pr(t, T.wHostile, T.wHostile + 0.22, ease.linear)), sw = ob(pr(t, T.takes, T.takes + 0.22, ease.linear));
    const pc = ob(pr(t, T.renderer - 0.05, T.renderer + 0.15, ease.linear));            // the RENDERER tag pops in over the room's site label, which fades out under it
    c.save();
    if (z > 0) { c.translate(hcx, hcy); c.scale(zs, zs); c.translate(-hcx, -hcy); }       // the world dives into the hostile room
    this.ground(c, 'alarm');
    const wash = 0.16 + 0.11 * Math.pow(0.5 + 0.5 * Math.cos(TAU * ph), 2);
    c.fillStyle = rgb(RED, wash); c.fillRect(0, 0, W, BAND_Y0);
    const dim = (1 - 0.12 * sw) * (1 - 0.75 * z);
    for (let i = 0; i < 12; i++) if (i !== HI || !hot) this.room(c, i, t, 'dark', { seal: 1, lockP: 1, a: i === HI ? 1 : dim });
    if (hot) {
      const hs = (1.25 - 0.25 * pop) * (1 + 0.16 * sw);                                     // pops on the word, swells on 'takes'
      c.save(); c.translate(hcx, hcy); c.scale(hs, hs); c.translate(-hcx, -hcy);
      for (let j = 0; j < 2; j++) {                                                         // rings of light leave the room on every beat
        const u = (ph + j * 0.5) % 1, g = u * 34;
        c.strokeStyle = rgb(RED, 0.75 * (1 - u)); c.lineWidth = 8;
        c.strokeRect(hc.x - g, hc.y - g, hc.w + 2 * g, hc.h + 2 * g);
      }
      this.room(c, HI, t, 'dark', { red: 1, shk: 3.2 + 2.8 * sw, lab: 1 - clamp(pc * 1.6) });
      c.save(); c.translate(noise1(t * 31, 3 + HI) * (3.2 + 2.8 * sw), noise1(t * 29, 7 + HI) * (3.2 + 2.8 * sw));
      txt(c, 'HOSTILE', hcx, hc.y + 70, 46, H75, BONE, { align: 'center', sp: 2 });
      txt(c, 'PAGE', hcx, hc.y + 112, 46, H75, BONE, { align: 'center', sp: 2 });
      c.restore(); c.restore();
    }
    c.restore();
    this.illus(c, 'alarm');
    // the word the picture was missing: its RENDERER (a tag on the lower edge of the swollen room, it follows the dive)
    if (pc > 0.02) chip(c, 'RENDERER', hcx, hcy + (hc.h / 2) * 1.16 * zs - 2, 44, INK, BONE, { align: 'center', sp: 1, h: 58, r: 4, line: BONE, sc: pc });
  }
  private beatPhase(t: number) {
    const b0 = this.bs[0] ?? 0.2;
    return (((t - b0) / this.P) % 1 + 1) % 1;
  }

  // ------------------------------------------------------------------ 4  the intuition: its reach stops at the wall
  private b_close(c: C, t: number) {
    const T = this.T, lt = t - T.close, ph = this.beatPhase(t);
    this.ground(c, 'close'); this.illus(c, 'close');
    c.fillStyle = rgb(RED, 0.10 + 0.07 * Math.pow(0.5 + 0.5 * Math.cos(TAU * ph), 2)); c.fillRect(0, 0, W, BAND_Y0);
    // the match cut: the hostile room arrives as the room the camera was diving into (where the alarm beat ends) and tears out to its close-up shape; the wall and the sealed rooms slide in
    const m = ease.outCubic(clamp(lt / 0.27)), mw = ease.outCubic(clamp((lt - 0.04) / 0.26)), mr = ease.outCubic(clamp((lt - 0.12) / 0.26));
    const wx = 520 + (1 - mw) * 560, ww = 112;
    block(c, this.tex, wx, 214, ww, 826, C3, { shadow: 0, wall: INK, wallW: 6, seed: 5 });
    for (const yy of [310, 610, 920]) { c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(wx + ww / 2, yy, 11, 0, TAU); c.fill(); }
    // the dark rooms behind it: sealed, with their padlocks
    [300, 520, 740].forEach((y0, i) => {
      const bx = 700 + (1 - mr) * 420;
      block(c, this.tex, bx, y0, 200, 190, C5, { shadow: 0, wall: ASH, wallW: 5, seed: 20 + i });
      lock(c, bx + 100, y0 + 92, 44, ACID, C5);
    });
    // the hostile room: red, hazard-striped, shaking against its walls; it winds up (a recoil) before every push
    const rx = lerp(114, 70, m), ry = lerp(262, 300, m), rw = lerp(731, 360, m), rh = lerp(511, 600, m), ts = lerp(1.7, 1, m), k = 1 + 0.3 * Math.pow(0.5 + 0.5 * Math.cos(TAU * ph), 4);
    let rec = 0;
    this.pushes.forEach((p) => {
      const dt = t - p;
      rec += -14 * ease.inOutCubic(clamp((dt + 0.28) / 0.16)) * (1 - ease.inCubic(clamp((dt + 0.12) / 0.12))) + (dt >= 0 ? 5 * pulse(t, p, 0.07) : 0);
    });
    const sx = noise1(t * 27, 31) * 3.4 + rec, sy = noise1(t * 23, 32) * 3.4;
    c.save(); c.translate(sx, sy);
    block(c, this.tex, rx, ry, rw, rh, RED, { shadow: 0, wall: INK, wallW: 12, seed: 3, tex: 0.5 });
    hazard(c, rx + 6, ry + 6, rw - 12, lerp(52, 24, m), ORANGE, INK, { sw: 22, off: t * 52 });
    hazard(c, rx + 6, ry + rh - 30, rw - 12, 24, ORANGE, INK, { sw: 22, off: -t * 52 });
    c.fillStyle = rgb(INK, 0.26 + 0.14 * k); c.fillRect(rx + 12, ry + 36, rw - 24, 3);
    txt(c, 'HOSTILE', rx + rw / 2, ry + rh * lerp(0.43, 0.333, m), 78 * ts, H75, BONE, { align: 'center', sp: 3 });
    txt(c, 'PAGE', rx + rw / 2, ry + rh * lerp(0.667, 0.483, m), 78 * ts, H75, BONE, { align: 'center', sp: 3 });
    chip(c, 'RENDERER', rx + rw / 2, ry + rh * lerp(0.99, 0.633, m), 44, INK, BONE, { align: 'center', sp: 1, h: 58, r: 4, line: BONE });
    c.restore();
    // the alarm rings
    for (let j = 0; j < 2; j++) {
      const u = (ph + j * 0.5) % 1, g = u * 40;
      c.strokeStyle = rgb(RED, 0.8 * (1 - u)); c.lineWidth = 9; c.strokeRect(rx - g + rec, ry - g, rw + 2 * g, rh + 2 * g);
    }
    // its reach: a short red stub from the room's right wall; the room recoils (above), thrusts, and the tip stops dead at the wall's face ON the beat, three times; the third dents the wall
    const ys = [470, 640, 800];
    this.pushes.forEach((p, i) => {
      const dt = t - p, yc = ys[i]!;
      if (dt < -0.5 || dt > 1.0) return;
      const back = clamp((dt - 0.32) / 0.28), ext = ease.inCubic(clamp((dt + 0.12) / 0.12)) * (1 - ease.inOutCubic(back));
      const pen = i === 2 ? 12 * ease.outCubic(clamp(dt / 0.05)) * (1 - ease.inOutCubic(back)) : 0;
      const xs = rx + rw - 4 + rec, x1 = rx + rw + 8 + rec + (wx - 2 - (rx + rw + 8 + rec)) * ext + pen, hh = 60 + 24 * ext;
      // the intended reach beyond the wall, a dashed ghost that never gets there
      const gh = clamp((dt + 0.2) / 0.2) * (1 - back);
      if (gh > 0) {
        c.save(); c.strokeStyle = rgb(RED, 0.55 * gh); c.lineWidth = 8; c.setLineDash([16, 14]); c.beginPath(); c.moveTo(wx + ww + 4, yc); c.lineTo(690, yc); c.stroke(); c.restore();
      }
      if (dt < -0.12 || ext < 0.03) return;
      c.fillStyle = INK; c.fillRect(xs, yc - hh / 2 - 6, x1 - xs + 6, hh + 12);
      c.fillStyle = RED; c.fillRect(xs, yc - hh / 2, x1 - xs, hh);
      c.fillStyle = BONE; c.fillRect(x1 - 6, yc - hh / 2, 6, hh);
      // the wall takes the blow: its face flashes, a cross marks the spot
      const hit = pulse(t, p, 0.1);
      if (dt > 0 && dt < 0.8) {
        c.fillStyle = rgb(BONE, 0.85 * hit); c.fillRect(wx, yc - 60, 10, 120);
        c.save(); c.globalAlpha *= clamp(1 - dt / 0.6); cross(c, wx + ww / 2 + 4, yc, 22, ACID, 9); c.restore();
      }
    });
    // the third push cracks the wall face: as little as possible, not nothing (the crack stays)
    const p3 = this.pushes[2]!, y3 = ys[2]!;
    if (t > p3) {
      c.save(); c.globalAlpha *= clamp((t - p3) / 0.05); c.strokeStyle = INK; c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath();
      c.moveTo(wx + 2, y3 - 4); c.lineTo(wx + 24, y3 - 18); c.lineTo(wx + 36, y3 - 8); c.lineTo(wx + 62, y3 - 26);
      c.moveTo(wx + 24, y3 - 18); c.lineTo(wx + 40, y3 - 44);
      c.moveTo(wx + 2, y3 + 8); c.lineTo(wx + 22, y3 + 20); c.lineTo(wx + 30, y3 + 36); c.stroke(); c.restore();
    }
    // the verdict
    stamp(c, this.tex, 'AS LITTLE AS POSSIBLE', 470, 975, 60, ACID, t, T.stampLP, { rot: -0.06, seed: 9, sp: 2 });
  }

  // ------------------------------------------------------------------ 5  the helper: a pipe of three stations, then the cell is sealed
  private px(u: number, v: number): string {   // the picture of the photo, one colour per (u, v) in 0..1: sky, sun, two hills, ground
    const sun = Math.hypot((u - 0.24) * 1.9, v - 0.3) < 0.17;
    const h1 = v > 0.78 - 0.5 * Math.max(0, 1 - Math.abs(u - 0.68) / 0.32), h2 = v > 0.86 - 0.34 * Math.max(0, 1 - Math.abs(u - 0.22) / 0.26);
    if (v > 0.9) return INK;
    if (h1) return GRAPH;
    if (h2) return C4;
    return sun ? ORANGE : C0;
  }
  /** the decoder cell: thick walls, hazard tape on both edges, its name on two lines; every size is derived from its rect, so that it can grow smoothly (split off, then sealed) */
  private cell(c: C, t: number, x: number, y: number, w: number, h: number) {
    const wallW = clamp(h * 0.1, 10, 22), hz = clamp(h * 0.06, 8, 14), sz = Math.max(44, h * 0.31);
    block(c, this.tex, x, y, w, h, C4, { shadow: clamp(h * 0.08, 8, 16), wall: INK, wallW, seed: 7 });
    hazard(c, x + wallW, y + wallW, w - 2 * wallW, hz, ORANGE, INK, { sw: 20, off: t * 40 });
    hazard(c, x + wallW, y + h - wallW - hz, w - 2 * wallW, hz, ORANGE, INK, { sw: 20, off: -t * 40 });
    txt(c, 'IMAGE', x + w / 2, y + h / 2 - 0.03 * sz, sz, H75, BONE, { align: 'center', sp: 2 });
    txt(c, 'DECODER', x + w / 2, y + h / 2 + 0.92 * sz, sz, H75, BONE, { align: 'center', sp: 2 });
  }
  private b_pipe(c: C, t: number) {
    const T = this.T;
    this.ground(c, 'pipe'); this.illus(c, 'pipe');
    // the renderer room: a page with a photo in it
    const R = { x: 120, y: 316, w: 720, h: 290 };
    const ra = ease.outCubic(clamp((t - T.pipeRoom) / 0.2)), rp = ob(clamp((t - T.pipeRoom) / 0.3));
    if (ra > 0) {
      c.save(); c.globalAlpha *= ra; c.translate(0, (1 - rp) * -90);
      block(c, this.tex, R.x, R.y, R.w, R.h, C3, { shadow: 12, wall: INK, wallW: 12, seed: 14, tex: 0.9 });
      const ly = R.y + R.h - 12 - 48;
      c.fillStyle = 'rgba(14,14,13,0.92)'; c.fillRect(R.x + 12, ly, R.w - 24, 48);
      txt(c, 'RENDERER', R.x + R.w / 2, ly + 36, 44, H75, BONE, { align: 'center', sp: 2 });
      // the photo: an encoded image (a PNG) lands in the page
      const pa = ob(pr(t, T.pipePhoto, T.pipePhoto + 0.2, ease.linear));
      if (pa > 0.01) {
        const fx = R.x + 40, fy = R.y + 38, fw = 250, fh = 160;
        c.save(); c.translate(fx + fw / 2, fy + fh / 2); c.scale(pa, pa); c.translate(-(fx + fw / 2), -(fy + fh / 2));
        c.fillStyle = 'rgba(8,8,7,0.8)'; c.fillRect(fx + 8, fy + 8, fw, fh);
        c.fillStyle = BONE; c.fillRect(fx, fy, fw, fh);
        const ix = fx + 10, iy = fy + 10, iw = fw - 20, ih = fh - 20;
        c.save(); c.beginPath(); c.rect(ix, iy, iw, ih); c.clip();
        for (let yy = 0; yy < 16; yy++) for (let xx = 0; xx < 26; xx++) { c.fillStyle = this.px((xx + 0.5) / 26, (yy + 0.5) / 16); c.fillRect(ix + xx * iw / 26, iy + yy * ih / 16, iw / 26 + 0.6, ih / 16 + 0.6); }
        c.restore();
        chip(c, 'PNG', fx + 10, fy + fh - 14, 44, INK, BONE, { h: 56, r: 4, sp: 2 });
        c.restore();
      }
      // encoded bytes run from the photo to the decoder, inside the page
      const fl = pr(t, T.pipeBits, T.pipeBits + 0.15) * (1 - pr(t, T.split, T.split + 0.1));
      if (fl > 0.01) {
        c.save(); c.globalAlpha *= fl;
        c.fillStyle = INK; c.fillRect(R.x + 302, R.y + 112, 26, 10); c.beginPath(); c.moveTo(R.x + 324, R.y + 98); c.lineTo(R.x + 346, R.y + 117); c.lineTo(R.x + 324, R.y + 136); c.closePath(); c.fill();
        for (let j = 0; j < 3; j++) { const u = (((t * 2.6 + j / 3) % 1) + 1) % 1; c.fillStyle = j % 2 ? BONE : ORANGE; c.fillRect(R.x + 296 + u * 40, R.y + 106, 14, 22); }
        c.restore();
      }
      c.restore();
    }
    // the decoder appears inside the page, then it SPLITS OFF: it leaves the room and grows into a cell of its own
    const ca = ob(pr(t, T.pipeCell, T.pipeCell + 0.2, ease.linear)), sp = ease.inOutCubic(clamp((t - T.split) / 0.24));
    const c0 = { x: R.x + 352, y: R.y + 38, w: 340, h: 160 }, c1 = { x: 120, y: 700, w: 720, h: 200 };
    if (ca > 0.01) {
      const cx = lerp(c0.x, c1.x, sp), cy = lerp(c0.y, c1.y, sp), cw = lerp(c0.w, c1.w, sp), chh = lerp(c0.h, c1.h, sp), k = sp > 0 ? 1 : ca;
      c.save(); c.translate(cx + cw / 2, cy + chh / 2); c.scale(k, k); c.translate(-(cx + cw / 2), -(cy + chh / 2));
      this.cell(c, t, cx, cy, cw, chh);
      c.restore();
      const flash = pulse(t, T.pipeCell + 0.06, 0.12);
      if (flash > 0.02 && sp === 0) { c.fillStyle = rgb(ACID, 0.5 * flash); c.fillRect(c0.x + 12, c0.y + 12, c0.w - 24, c0.h - 24); }
    }
  }
  private b_seal(c: C, t: number) {
    const T = this.T, lt = t - T.seal;
    this.ground(c, 'seal'); this.illus(c, 'seal');
    const cx0 = 150, cy0 = 340, cw = 660, chh = 360;
    // the cell is the one that split off (same rect where the previous beat ends) and grows to the middle of its dark world
    const mm = ease.inOutCubic(clamp(lt / 0.30));
    this.cell(c, t, lerp(120, cx0, mm), lerp(700, cy0, mm), lerp(720, cw, mm), lerp(200, chh, mm));
    // four thick walls slam in from the four sides and close the cell
    const slam = (i: number) => ease.outBack(clamp((lt - 0.12 - i * 0.07) / 0.2), 1.4);
    const th = 44;
    const wallsR: [number, number, number, number, number][] = [   // x, y, w, h, travel direction (0 top, 1 right, 2 bottom, 3 left)
      [cx0 - th, cy0 - th, cw + 2 * th, th, 0], [cx0 + cw, cy0 - th, th, chh + 2 * th, 1], [cx0 - th, cy0 + chh, cw + 2 * th, th, 2], [cx0 - th, cy0 - th, th, chh + 2 * th, 3]];
    c.save(); c.beginPath(); c.rect(0, 205, W, H); c.clip();         // the walls never cross the tags at the top
    wallsR.forEach(([x, y, w, h, d], i) => {
      const p = slam(i), off = (1 - p) * 180, dx = d === 1 ? off : d === 3 ? -off : 0, dy = d === 0 ? -off : d === 2 ? off : 0;
      c.save(); c.translate(dx, dy); c.globalAlpha *= clamp(p * 3);
      block(c, this.tex, x, y, w, h, C3, { shadow: 0, wall: INK, wallW: 5, seed: 30 + i });
      hazard(c, x + 6, y + 6, w - 12, h - 12, ORANGE, INK, { sw: 18, off: t * 30 });
      c.restore();
    });
    c.restore();
    // the lock closes on the cell
    const lp = ob(pr(lt, 0.50, 0.70, ease.linear));
    c.save(); c.translate(cx0 + cw / 2, cy0 + chh + 8); c.scale(lp, lp);
    c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 70, 0, TAU); c.fill();
    lock(c, 0, -4, 74, ACID, INK);
    c.restore();
    // in and out: encoded bytes go in at the top, bitmap squares come out at the bottom
    const a = pr(lt, 0.6, 0.9);
    if (a > 0) for (let j = 0; j < 3; j++) {
      const u = (((t * 1.6 + j / 3) % 1) + 1) % 1;
      c.save(); c.globalAlpha *= a;
      c.fillStyle = j % 2 ? BONE : ORANGE; c.fillRect(CX - 68 + j * 28, 200 + u * 80, 22, 22);
      c.fillStyle = [ORANGE, GRAPH, C0][j]!; c.fillRect(CX - 68 + j * 28, 800 + u * 90, 24, 24);
      c.restore();
    }
    stamp(c, this.tex, 'SANDBOXED', 470, 985, 66, ACID, t, T.sandboxed4 + 0.02, { rot: -0.07, seed: 11 });
  }

  // ------------------------------------------------------------------ 6  the catch
  private b_alpha(c: C, t: number) {
    const T = this.T, S = this.sizes, lt = t - T.alpha;
    this.ground(c, 'alpha', { grid: false });
    hazard(c, 0, 128, W, 56, INK, AMBER, { sw: 34, off: lt * 60 });
    chip(c, 'THE CATCH', 60, 262, 44, INK, AMBER, { sp: 5, h: 76, r: 4, padX: 28, sc: ob(pr(t, T.catchPop - 0.04, T.catchPop + 0.16, ease.linear)) });
    // ALPHA lands letter by letter ON the word 'alpha'; once it is down it throbs on the beat
    const word = 'ALPHA', size = S.alpha!, nb = 650, th = clamp((t - (T.alphaIn + 0.5)) / 0.2), bt = Math.pow(0.5 + 0.5 * Math.cos(TAU * this.beatPhase(t)), 3), ts = 1 + 0.012 * th * bt;
    const mx = 60 + wid(word, H62, size) / 2, my = nb - size * 0.4;
    c.save(); c.translate(mx, my); c.scale(ts, ts); c.translate(-mx, -my);
    for (let i = 0; i < word.length; i++) {
      const p = ease.outCubic(clamp((t - (T.alphaIn + i * 0.06)) / 0.14)), sc = 1 + 0.35 * (1 - p);
      if (p <= 0) continue;
      const x = 60 + glyphX(word, i, H62, size), wch = wid(word[i]!, H62, size);
      c.save(); c.globalAlpha *= p; c.translate(x + wch / 2, nb - size * 0.36); c.scale(sc, sc);
      txt(c, word[i]!, -wch / 2, size * 0.36, size, H62, INK);
      c.restore();
    }
    c.restore();
    // the platforms the alpha exists for: one chip with its lead-in, on screen for a second
    chip(c, 'FOR LINUX + MACOS', 60, 840, 44, INK, BONE, { sp: 3, h: 76, r: 4, padX: 28, sc: ob(pr(t, T.platforms, T.platforms + 0.2, ease.linear)) });
    this.sheen(c, t, T.platforms + 0.25, 1.1, 'rgba(255,246,205,0.24)');          // a caution light passes over the slab while the platforms are read
  }
  /** a soft slanted band of light that drags once across a slab (a lamp passing over the poster) */
  private sheen(c: C, t: number, t0: number, dur: number, col: string) {
    const u = (t - t0) / dur;
    if (u <= 0 || u >= 1) return;
    const cx = -260 + (W + 520) * ease.inOutQuad(u), g = c.createLinearGradient(cx - 150, 0, cx + 150, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, col); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.save(); c.beginPath(); c.rect(0, 0, W, BAND_Y0 - 22); c.clip(); c.transform(1, 0, -0.2, 1, 0, 0);
    c.fillStyle = g; c.fillRect(cx - 150, 0, 300, BAND_Y0);
    c.restore();
  }
  /** ONE plate for both rows of the catch: it drops in on 'some' (over the planks) and, as the next slab is poured behind it, its rows flip (split-flap) from SOME SITES WON'T WORK to NO PROMISES ABOUT SECURITY YET; it is drawn over the wipes, so it never leaves the picture */
  private platePair(c: C, t: number) {
    const T = this.T, S = this.sizes, size = S.row!, t0 = T.some + 0.14, ak = this.beats.find((b) => b.id === 'ask')!;
    if (t < t0 || t >= ak.t0 + ak.dur) return;
    c.save();
    if (t >= ak.t0) {                // the plate lives above the beats: the tape of the question (it comes from the right) cuts it away, edge for edge
      const { e, sk, bw } = this.tapeE(t - ak.t0, ak.dur);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(W - e - bw, 0); c.lineTo(W - e - bw + sk, H); c.lineTo(0, H); c.closePath(); c.clip();
    }
    const y = 244, pitch = size * 0.93, b0 = y + 58 + size * 0.74, hRows = (n: number) => 58 + size * 0.74 + (n - 1) * pitch + 58;
    const flip = (i: number) => clamp((t - (T.nopro + i * 0.05)) / 0.18);
    const h = lerp(hRows(4), hRows(5), ease.inOutCubic(flip(4)));
    const s = 1 + 0.06 * clamp((t - T.some) / (T.ask - T.some)), px = 440, py = 640;
    c.save(); c.translate(px, py); c.scale(s, s); c.translate(-px, -py);
    const k = ob(pr(t, t0, t0 + 0.2, ease.linear)), dy = (1 - k) * -170;
    c.save(); c.globalAlpha *= clamp((t - t0) / 0.06); c.translate(0, dy);
    block(c, this.tex, 60, y, 840, h, INK, { shadow: 0, tex: 0.5, wall: BONE, wallW: 6, seed: 4 });
    hazard(c, 66, y + 6, 828, 14, AMBER, INK, { sw: 20, off: t * 40 });
    const rows1 = ['SOME', 'SITES', "WON'T", 'WORK', ''], rows2 = ['NO', 'PROMISES', 'ABOUT', 'SECURITY', 'YET'];
    for (let i = 0; i < 5; i++) {
      const f = flip(i), second = f >= 0.5, sy = second ? 2 * f - 1 : 1 - 2 * f, txtNow = second ? rows2[i]! : rows1[i]!;
      const m = second ? this.marks.nopro[i] : this.marks.some[i];
      if (!txtNow || sy <= 0.02) continue;
      // every row is lit (amber, a short cross-fade) while its word is said, so that the plate is never still
      const on = m ? clamp((t - (m[0] - 0.04)) / 0.08) * clamp((m[1] + 0.14 - t) / 0.08) : 0, yb = b0 + i * pitch, cy = yb - size * 0.36,
        hit = m ? ob(clamp((t - (m[0] - 0.04)) / 0.16)) * clamp((m[1] + 0.14 - t) / 0.16) : 0, pop = 1 + 0.03 * hit;
      c.save(); c.translate(282, cy); c.scale(pop, pop * sy); c.translate(-282, -cy);
      txt(c, txtNow, 282, yb, size, H62, BONE);
      if (on > 0.01) { c.save(); c.globalAlpha *= on; txt(c, txtNow, 282, yb, size, H62, AMBER); c.restore(); }
      c.restore();
    }
    c.restore();
    // the red cross stamps into its box on "won't" and again on "promises" (it flips away with the first row)
    const f0 = flip(0), second = f0 >= 0.5, xp = pr(t, second ? T.promises : T.wont, (second ? T.promises : T.wont) + 0.14, ease.linear), xsy = second ? 1 : 1 - 2 * f0;
    if (xp > 0 && xsy > 0.02 && (!second || t >= T.promises)) {
      c.save(); c.translate(60 + 112, y + 150); c.scale(1 + 0.8 * (1 - ob(xp)), (1 + 0.8 * (1 - ob(xp))) * xsy); c.globalAlpha *= clamp(xp * 2);
      c.fillStyle = RED; c.fillRect(-70, -70, 140, 140);
      cross(c, 0, 0, 36, BONE, 20);
      c.restore();
    }
    // the music's second drop answers on the plate: its frame flashes
    const fl = pulse(t, T.drop13, 0.1);
    if (fl > 0.02) { c.strokeStyle = rgb(BONE, 0.9 * fl); c.lineWidth = 12; c.strokeRect(60, y, 840, h); }
    c.restore();
    c.restore();
  }
  private b_some(c: C, t: number) {
    this.ground(c, 'some');
    txt(c, "MAKERS' ALPHA POST, IN SHORT", 60, 182, 44, MONOB, ASH, { sp: 0 });
    void t;
  }
  private b_nopro(c: C, t: number) {
    this.ground(c, 'nopro');
    txt(c, "MAKERS' ALPHA POST, IN SHORT", 60, 182, 44, MONOB, INK, { sp: 0, a: 0.9 });
    void t;
  }

  // ------------------------------------------------------------------ 7  the question and the end card
  private b_ask(c: C, t: number) {
    const T = this.T, S = this.sizes, lt = t - T.ask;
    this.ground(c, 'ask');
    hazard(c, 0, 128, W, 56, INK, ORANGE, { sw: 34, off: lt * 70 });
    const size = S.ask!, base = (i: number) => 215 + size * 0.76 + i * size * 0.93;
    const when = [T.would - 0.12, T.try - 0.12, T.alpha7 - 0.12, T.browser - 0.12];
    const lines = ['WOULD YOU', 'TRY AN', 'ALPHA', 'BROWSER?'];
    lines.forEach((s, i) => {
      // each line is unmasked from the left (an outExpo reveal) while its letters track in from wide to normal
      const q = clamp((t - when[i]!) / 0.26);
      if (q <= 0) return;
      const rv = ease.outExpo(q);
      c.save(); c.translate(60, base(i) - size * 0.36);
      c.beginPath(); c.rect(-30, -size * 0.7, 40 + 880 * rv, size * 1.4); c.clip();
      c.translate(-40 * (1 - rv), 0);
      if (i === 2) { c.fillStyle = INK; c.fillRect(-20, -size * 0.52, 880, size * 0.98); }
      txt(c, s, 0, size * 0.36, size, H62, i === 2 ? AMBER : INK, { sp: 14 * (1 - rv) });
      c.restore();
    });
  }
  /** the second question, easy to answer in a comment: which site? Twelve labels (the categories of the rooms) pop in as the rooms did, a scan runs over them, then a cursor picks one on 'first' */
  private b_ask2(c: C, t: number) {
    const T = this.T, S = this.sizes, lt = t - T.ask2;
    this.ground(c, 'ask2');
    hazard(c, 0, 128, W, 56, ORANGE, INK, { sw: 34, off: -lt * 70 });
    const size = S.ask2!, base = (i: number) => 215 + size * 0.76 + i * size * 0.93;
    const when = [T.which - 0.12, T.would8 - 0.12, T.open8 - 0.12];
    ['WHICH SITE', 'WOULD YOU', 'OPEN FIRST?'].forEach((s, i) => {
      const q = clamp((t - when[i]!) / 0.26);
      if (q <= 0) return;
      const rv = ease.outExpo(q);
      c.save(); c.translate(60, base(i) - size * 0.36);
      c.beginPath(); c.rect(-30, -size * 0.7, 40 + 880 * rv, size * 1.4); c.clip();
      c.translate(-40 * (1 - rv), 0);
      txt(c, s, 0, size * 0.36, size, H62, i === 2 ? ACID : BONE, { sp: 14 * (1 - rv) });
      c.restore();
    });
    const cw = 266, ch = 84, gx = 20, gy = 14, x0 = 60, y0 = 662, pick = 5;
    const cell = (i: number) => ({ x: x0 + (i % 3) * (cw + gx), y: y0 + Math.floor(i / 3) * (ch + gy) });
    const picked = clamp((t - (T.first + 0.04)) / 0.2), scan = Math.floor((t - (T.which + 0.55)) / 0.11);
    LABELS.forEach((lab, i) => {
      const { x, y } = cell(i), ti = T.which + 0.06 + (Math.floor(i / 3) * 1.0 + (i % 3) * 0.8) * 0.05, p = ob(clamp((t - ti) / 0.2));
      if (p <= 0.02) return;
      const hot = t < T.first + 0.04 ? (scan >= 0 && scan % 12 === i ? 1 : 0) : (i === pick ? 1 : 0), dim = t >= T.first + 0.04 && i !== pick ? 0.55 : 1;
      c.save(); c.globalAlpha *= clamp(p * 2) * dim;
      const mx = x + cw / 2, my = y + ch / 2, sc = p * (i === pick ? 1 + 0.08 * (1 - ease.outCubic(picked)) * (picked > 0 ? 1 : 0) : 1);
      c.translate(mx, my); c.scale(sc, sc); c.translate(-mx, -my);
      rr(c, x, y, cw, ch, 6); c.fillStyle = hot ? ACID : INK2; c.fill(); c.lineWidth = 4; c.strokeStyle = hot ? ACID : BONE; c.stroke();
      txt(c, lab, mx - wid(lab, MONOB, 42, 2) / 2, my + 15, 42, MONOB, hot ? INK : BONE, { sp: 2 });
      c.restore();
    });
    // the pick: a ring leaves the chosen label, and the cursor that chose it
    const pc = cell(pick), pcx = pc.x + cw / 2, pcy = pc.y + ch / 2;
    if (picked > 0 && picked < 1) { c.save(); c.strokeStyle = rgb(ACID, 1 - picked); c.lineWidth = 8; rr(c, pc.x - 40 * picked, pc.y - 40 * picked, cw + 80 * picked, ch + 80 * picked, 6 + 30 * picked); c.stroke(); c.restore(); }
    const u = clamp((t - (T.open8 - 0.1)) / (T.first + 0.02 - (T.open8 - 0.1)));
    if (u > 0) {
      const e = ease.inOutCubic(u), cx = lerp(840, pcx + 70, e), cy = lerp(520, pcy + 28, e) - 70 * Math.sin(Math.PI * e), k = 1.6 * (1 - 0.14 * punch(t, T.first + 0.04, 0.05, 0.1));
      c.save(); c.translate(cx, cy); c.scale(k, k); c.beginPath(); [[0, 0], [0, 34], [8, 27], [14, 40], [21, 37], [15, 25], [25, 25]].forEach(([px, py], j) => (j ? c.lineTo(px!, py!) : c.moveTo(px!, py!))); c.closePath();
      c.fillStyle = BONE; c.fill(); c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(); c.restore();
    }
  }
  private b_end(c: C, t: number) {
    const T = this.T, S = this.sizes, E = this.E, lt = t - T.end;
    this.ground(c, 'end');
    // the channel's line at the size and place of the poster's headline, typed away at the end (the caret waits where the question starts again)
    const size = S.head!, base = (i: number) => 168 + size * 0.76 + i * size * 0.93, a = pr(lt, 0.12, 0.4);
    const tb0 = E - 1.75, tb1 = E - 0.62, left = Math.ceil(17 * (1 - ease.inQuad(clamp((t - tb0) / (tb1 - tb0)))) - 1e-6);
    const l1 = 'NEW TOOL'.slice(0, Math.min(8, left)), l2 = 'EVERY DAY'.slice(0, Math.max(0, left - 8));
    if (a > 0) {
      c.save(); c.globalAlpha *= a; c.translate(0, (1 - a) * 30);
      if (l1) txt(c, l1, 60, base(0), size, H62, INK);
      if (l2) txt(c, l2, 60, base(1), size, H62, INK);
      c.restore();
      const cl = l2 ? 1 : 0, cw = wid(l2 || l1, H62, size);
      if (a > 0.5 && (t >= tb0 || Math.floor(t * 3.4) % 2 === 0)) { c.fillStyle = ORANGE; c.fillRect(60 + cw + 8, base(cl) - size * 0.74, size * 0.2, size * 0.8); }
    }
    // the subscribe card (the kit's, drawn on top) sits on a poured block with hazard strips
    const ba = pr(t, T.sub0 - 0.02, T.sub0 + 0.2) * (1 - pr(t, T.sub1 - 0.1, T.sub1 + 0.3, ease.inCubic));
    if (ba > 0.01) {
      c.save(); c.globalAlpha *= ba; c.translate(0, (1 - ba) * 40);
      block(c, this.tex, 50, 520, 860, 240, INK, { shadow: 14, tex: 0.5, wall: BONE, wallW: 4, seed: 6 });
      hazard(c, 56, 526, 848, 14, ORANGE, INK, { sw: 22, off: t * 30 });
      hazard(c, 56, 740, 848, 14, ORANGE, INK, { sw: 22, off: -t * 30 });
      c.restore();
    }
  }

  // ------------------------------------------------------------------ captions, the end card, impacts
  override top(c: C, f: Frame) {
    const t = f.t, T = this.T;
    this.caps.draw(c, t, 482, 1428);
    // the end card runs subK x faster than its kit timing so that its click and bell fit before the loop
    if (t >= T.sub0) subscribe(c, T.sub0 + (t - T.sub0) * T.subK, T.sub0, T.sub0 + (T.sub1 - T.sub0) * T.subK, { x: CX, y: 640, s: 0.95, dark: false });
  }
  private hitSum(t: number) {
    let z = 0, sx = 0, sy = 0;
    for (const k of this.hits) {
      const d = t - k.t;
      if (d <= 0 || d > 0.8) continue;
      z += k.z * Math.pow(0.5, d / 0.08);
      const a = k.s * Math.pow(0.5, d / 0.09);
      sx += a * noise1(t * 58, 3); sy += a * noise1(t * 53, 4);
    }
    return { z, sx, sy };
  }
  override lines(X: LineBatch, f: Frame) {
    for (const s of this.spk) sparks(X, f.t, s.t, s.x, s.y, lin(s.col, 1), { n: s.n, seed: s.seed, spread: 0.8, boost: 1.4, fall: 420 });
  }
  override post(f: Frame): PostOverrides {
    const k = this.hitSum(f.t);
    return { bloom: 0.22, bloomThreshold: 0.75, bloomKnee: 0.4, bloomRadius: 0.6, vignette: 0.22, grain: 0.055, halation: 0.04, ca: 0.4, zoom: 1 + k.z, shake: [k.sx, k.sy] };
  }
}
