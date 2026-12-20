// The Meshtastic Short's look (theme `transit`): a metro-line diagram on warm paper. One orange line, stations drawn like a printed map,
// a punched ticket that hops station to station, a route bullet that flips like a coin. Everything is a pure function of time.
// This module holds the drawing vocabulary (paper, ticket, station, bullet, signs, confetti, caption stubs); scenes/main.ts holds the story.
import { clearRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import type { Frame, PostOverrides } from '@engine/scene';
import { F, font, layout, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { Stage, CpuLayer } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { rr, rgb, mix, ob, punch } from '@kit/_ui';

export { clamp, ease, hash, lerp, TAU, rr, rgb, mix, ob, punch, measure, layout };
/** outBack with a chosen overshoot (the kit's ob() has none: it always uses 1.70158) */
export const obs = (x: number, s = 1.70158) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x), s));
export const INK = '#101624', INK2 = '#1B2438', GRAPH = '#566074', ASH = '#9AA2B1', PAPER = '#F3EEE3', CARD = '#FFFBF1';
export const SIGNAL = '#FF4A28', EMBER = '#FFB627', BLOOD = '#D61F3F', BLUE = '#1E63FF';
export const DISP = F.archivo(125, 900), HEAD = F.archivo(100, 900), HEADM = F.archivo(100, 700), COND = F.archivo(75, 900), MONO = F.mono(700), MONOM = F.mono(500);

type C = CanvasRenderingContext2D;

/** the river's canvas starts here in the river's own space (see Transit.makeRiver) */
export const RV_X = -300, RV_Y = 200;

// ------------------------------------------------------------------ the world's geometry (px at zoom 1)
/** the line's axis (also the route bullet's centre) and the stations' y (A..G: five real stations and two ghosts beyond the stop) */
export const AX = 300;
export const STY = [790, 960, 1130, 1300, 1470, 1640, 1810];
export const LINE_TOP = 430, LINE_END = 4200, LINE_W = 44, ST_R = 29;
export const NAMES = ['YOU', 'ROOFTOP', 'RIDGE', 'TOWER', 'VALLEY'];
/** the ticket: size, notch, the three punch cells (x relative to the ticket centre), the perforation and the stub's bubble */
export const TW = 330, TH = 140, TR = 16, TN = 18, HR = 19;
export const CELL_X = [-13, 49, 111];
export const PERF_X = -75, BUB_X = -120;

// ------------------------------------------------------------------ small things
export const smooth = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };
/** a window: 0 before a, rises over fi, holds, falls over fo ending at b */
export const win = (t: number, a: number, b: number, fi = 0.12, fo = 0.12) => clamp((t - a) / fi) * clamp((b - t) / fo);
/** damped spring (a landing's squash): 1 at the landing, rings down */
export const ring = (age: number, hl = 0.07, f = 13) => (age < 0 ? 0 : Math.exp(-age / hl) * Math.cos(age * f));
/** soft shadow of a rounded rect: three offset translucent copies */
export function shadowRR(c: C, x: number, y: number, w: number, h: number, r: number, lift = 1, a = 1) {
  const k = lift;
  c.save();
  c.fillStyle = `rgba(16,22,36,${0.09 * a})`; rr(c, x + 6 * k - 4, y + 12 * k - 3, w + 8, h + 8, r + 4); c.fill();
  c.fillStyle = `rgba(16,22,36,${0.11 * a})`; rr(c, x + 4 * k, y + 8 * k, w, h, r); c.fill();
  c.fillStyle = `rgba(16,22,36,${0.15 * a})`; rr(c, x + 2 * k, y + 4 * k, w - 2, h - 2, r); c.fill();
  c.restore();
}
/** a soft elliptical contact shadow */
export function shadowEllipse(c: C, x: number, y: number, rx: number, ry: number, a = 0.25) {
  c.save(); c.fillStyle = `rgba(16,22,36,${a * 0.5})`; c.beginPath(); c.ellipse(x, y, rx * 1.12, ry * 1.15, 0, 0, TAU); c.fill();
  c.fillStyle = `rgba(16,22,36,${a * 0.6})`; c.beginPath(); c.ellipse(x, y, rx * 0.82, ry * 0.8, 0, 0, TAU); c.fill(); c.restore();
}

/** text that slides up through a baseline mask, letter by letter, with overshoot; `out` (a time) slides it back down */
export function kinetic(c: C, s: string, x: number, base: number, size: number, fam: string, col: string, t: number, t0: number, o: { stag?: number; dur?: number; rise?: number; align?: 'left' | 'center' | 'right'; track?: number; over?: number; out?: number; outDur?: number; a?: number; dy?: (i: number) => number } = {}) {
  const tr = o.track ?? 0, L = layout(s, fam, size, tr), stag = o.stag ?? 0.03, dur = o.dur ?? 0.3, rise = o.rise ?? size * 0.9;
  const x0 = o.align === 'center' ? x - L.width / 2 : o.align === 'right' ? x - L.width : x;
  c.save();
  c.beginPath(); c.rect(x0 - size * 0.3, base - size * 1.25, L.width + size * 0.6, size * 1.25 + size * 0.22); c.clip();
  c.font = font(fam, size); c.fillStyle = col; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  if (o.a !== undefined) c.globalAlpha *= o.a;
  L.glyphs.forEach((g, i) => {
    if (g.ch === ' ') return;
    const u = clamp((t - t0 - i * stag) / dur);
    let k = u <= 0 ? 0 : ease.outBack(u, o.over ?? 1.5);
    if (o.out !== undefined) { const v = clamp((t - o.out - i * stag * 0.6) / (o.outDur ?? 0.18)); k *= 1 - ease.inCubic(v); }
    if (k <= 0.002) return;
    c.fillText(g.ch, x0 + g.x, base + (1 - k) * rise + (o.dy ? o.dy(i) : 0));
  });
  c.restore();
  return L.width;
}

/** text that lands like a rubber stamp: it comes down from 1.35x in 0.09 s (inQuad), a little rotated, and squashes once on the paper. Returns the width. */
export function stamped(c: C, s: string, x: number, base: number, size: number, fam: string, col: string, t: number, t0: number, o: { align?: 'left' | 'center' | 'right'; track?: number; dur?: number; a?: number } = {}) {
  const dur = o.dur ?? 0.09, w = measure(s, fam, size, o.track ?? 0);
  if (t < t0) return w;
  const u = clamp((t - t0) / dur), x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  const hit = Math.max(0, t - t0 - dur), k = 1.35 - 0.35 * ease.inQuad(u), sq = 1 - 0.07 * Math.exp(-hit / 0.05) * Math.cos(hit * 40) * (hit > 0 ? 1 : 0);
  c.save(); c.globalAlpha *= clamp(u * 4) * (o.a ?? 1);
  c.translate(x0 + w / 2, base - size * 0.36); c.rotate(-0.055 * (1 - u)); c.scale(k * (2 - sq), k * sq); c.translate(-w / 2, size * 0.36);
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  if (o.track) c.letterSpacing = `${o.track}px`;
  c.fillText(s, 0, 0); c.letterSpacing = '0px';
  c.restore();
  return w;
}

/** a mono chip with an outline (28 px+), anchored by align at x, vertically centred on y */
export function chip(c: C, s: string, x: number, y: number, o: { size?: number; col?: string; line?: string; fill?: string; a?: number; align?: 'right' | 'left' | 'center'; fam?: string; sc?: number; rot?: number; lw?: number; r?: number; sp?: number } = {}) {
  const size = o.size ?? 28, sp = o.sp ?? 2, fam = o.fam ?? MONO, w = measure(s, fam, size, sp) + 30, h = size * 1.55;
  const x0 = o.align === 'left' ? x : o.align === 'center' ? x - w / 2 : x - w;
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  c.translate(x0 + w / 2, y); if (o.rot) c.rotate(o.rot); if (o.sc !== undefined) c.scale(o.sc, o.sc);
  rr(c, -w / 2, -h / 2, w, h, o.r ?? 9);
  if (o.fill) { c.fillStyle = o.fill; c.fill(); }
  if (o.line !== undefined || !o.fill) { c.lineWidth = o.lw ?? 3; c.strokeStyle = o.line ?? INK; c.stroke(); }
  c.font = font(fam, size); c.letterSpacing = `${sp}px`; c.fillStyle = o.col ?? INK; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText(s, sp / 2, size * 0.35);
  c.letterSpacing = '0px';
  c.restore();
  return w;
}

// ------------------------------------------------------------------ the speech bubble (the message)
export function drawBubble(c: C, x: number, y: number, s = 1, o: { a?: number; rot?: number; dots?: string; body?: string } = {}) {
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  c.translate(x, y); if (o.rot) c.rotate(o.rot); c.scale(s, s);
  c.fillStyle = o.body ?? INK; rr(c, -29, -21, 58, 42, 15); c.fill();
  c.beginPath(); c.moveTo(-17, 19); c.lineTo(-23, 35); c.lineTo(-3, 20); c.closePath(); c.fill();
  c.fillStyle = o.dots ?? EMBER; for (const dx of [-14, 0, 14]) { c.beginPath(); c.arc(dx, 0, 4.6, 0, TAU); c.fill(); }
  c.restore();
}

// ------------------------------------------------------------------ the ticket
export interface TicketSt {
  x: number; y: number; rot: number; sx: number; sy: number; lift: number; a?: number;
  /** punch time per cell (Infinity = not punched), the attention pulse per cell (0..1), how much of the ticket is printed (0 = only the bubble) and how visible the cells are */
  punched: number[]; pulse: number[]; grow?: number; cells?: number; bub?: boolean;
  t: number;
}
function outline(p: Path2D) {
  const x0 = -TW / 2, x1 = TW / 2, y0 = -TH / 2, y1 = TH / 2;
  p.moveTo(x0 + TR, y0); p.lineTo(x1 - TR, y0); p.arcTo(x1, y0, x1, y0 + TR, TR);
  p.lineTo(x1, -TN); p.arc(x1, 0, TN, -Math.PI / 2, Math.PI / 2, true);
  p.lineTo(x1, y1 - TR); p.arcTo(x1, y1, x1 - TR, y1, TR);
  p.lineTo(x0 + TR, y1); p.arcTo(x0, y1, x0, y1 - TR, TR);
  p.lineTo(x0, TN); p.arc(x0, 0, TN, Math.PI / 2, -Math.PI / 2, true);
  p.lineTo(x0, y0 + TR); p.arcTo(x0, y0, x0 + TR, y0, TR);
  p.closePath();
}
export function drawTicket(c: C, s: TicketSt) {
  const lift = s.lift, grow = s.grow ?? 1, cellsA = s.cells ?? 1;
  c.save();
  if (s.a !== undefined) c.globalAlpha *= s.a;
  const clipW = -TW / 2 + (TW + 40) * smooth(grow) - 20;
  // the shadow on the paper: it grows and drifts away from the ticket as it lifts
  if (grow > 0.02) {
    const sh = new Path2D(); outline(sh);
    for (const [dx, dy, al, g] of [[6 + 16 * lift, 12 + 34 * lift, 0.09, 1.07], [4 + 10 * lift, 8 + 22 * lift, 0.11, 1.03], [2 + 5 * lift, 4 + 10 * lift, 0.17, 1.0]] as const) {
      c.save(); c.translate(s.x + dx, s.y + dy); c.rotate(s.rot); c.scale(s.sx * g * (1 + 0.1 * lift), s.sy * g * (1 + 0.1 * lift));
      if (grow < 1) { c.beginPath(); c.rect(-TW, -TH, clipW + TW, TH * 2); c.clip(); }
      c.fillStyle = `rgba(16,22,36,${al})`; c.fill(sh); c.restore();
    }
  }
  c.translate(s.x, s.y); c.rotate(s.rot); c.scale(s.sx * (1 + 0.13 * lift), s.sy * (1 + 0.13 * lift));
  if (grow < 1) { c.save(); c.beginPath(); c.rect(-TW, -TH, clipW + TW, TH * 2); c.clip(); }
  if (grow > 0.02) {
    const body = new Path2D(); outline(body);
    const holes = new Path2D();
    for (let k = 0; k < 3; k++) if (s.t >= s.punched[k]!) { holes.moveTo(CELL_X[k]! + HR, 0); holes.arc(CELL_X[k]!, 0, HR, 0, TAU); }
    for (let j = -3; j <= 3; j++) { holes.moveTo(PERF_X + 3.6, j * 16); holes.arc(PERF_X, j * 16, 3.6, 0, TAU); }
    const full = new Path2D(); full.addPath(body); full.addPath(holes);
    c.fillStyle = EMBER; c.fill(full, 'evenodd');
    // a printed orange stripe along the bottom of the cell area, a lighter band on top
    c.save(); c.clip(full, 'evenodd');
    c.fillStyle = SIGNAL; c.fillRect(PERF_X + 12, TH / 2 - 24, TW, 13);
    c.fillStyle = 'rgba(255,255,255,0.30)'; c.fillRect(-TW / 2, -TH / 2, TW, 14);
    c.restore();
    c.lineJoin = 'round'; c.lineWidth = 6.5; c.strokeStyle = INK; c.stroke(body);
    // the cells: a dashed target until the station punches it, a hole with a rim and a little shadow after
    for (let k = 0; k < 3; k++) {
      const cx = CELL_X[k]!, age = s.t - s.punched[k]!;
      if (age < 0) {
        if (cellsA <= 0.01) continue;
        const p = s.pulse[k]!, sc = (1 + 0.24 * p) * ob(cellsA);
        c.save(); c.translate(cx, 0); c.scale(sc, sc);
        c.strokeStyle = INK; c.lineWidth = 4; c.setLineDash([7, 6]); c.beginPath(); c.arc(0, 0, HR + 2.5, 0, TAU); c.stroke(); c.setLineDash([]);
        c.fillStyle = p > 0.02 ? SIGNAL : INK; c.beginPath(); c.arc(0, 0, 4.6 + 3.6 * p, 0, TAU); c.fill();
        c.restore();
      } else {
        // a clean hole: you see the dark under the ticket through it, a thin light edge on the lower rim
        c.fillStyle = 'rgba(16,22,36,0.55)'; c.beginPath(); c.arc(cx, 0, HR, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(120,64,0,0.65)'; c.lineWidth = 3.2; c.beginPath(); c.arc(cx, 0, HR + 1.3, 0, TAU); c.stroke();
        c.strokeStyle = 'rgba(255,248,230,0.55)'; c.lineWidth = 3; c.beginPath(); c.arc(cx, 0, HR - 1.5, Math.PI * 0.1, Math.PI * 0.9); c.stroke();
      }
    }
  }
  if (grow < 1) c.restore();
  // the stub's speech bubble (the message)
  if (s.bub !== false) drawBubble(c, BUB_X, -4, 1);
  c.restore();
}

// ------------------------------------------------------------------ stations, radio waves
export interface StationSt { x: number; y: number; r?: number; fill?: string; ink?: string; pop?: number; a?: number; antenna?: number; arcs?: [number, number] }
export function drawStation(c: C, s: StationSt) {
  const r = (s.r ?? ST_R) * (1 + 0.34 * (s.pop ?? 0));
  c.save(); if (s.a !== undefined) c.globalAlpha *= s.a;
  c.fillStyle = 'rgba(16,22,36,0.14)'; c.beginPath(); c.arc(s.x + 3, s.y + 6, r + 6, 0, TAU); c.fill();
  if (s.antenna && s.antenna > 0.01) {   // a radio: a leaning mast with a ball on top and two broadcast arcs (their brightness in s.arcs)
    const k = ob(s.antenna), ax = s.x + 22 * k, ay0 = s.y - r + 2, bx = ax + 36 * k, by = s.y - r - 110 * k;
    c.strokeStyle = s.ink ?? INK; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay0); c.lineTo(bx, by); c.stroke();
    c.fillStyle = SIGNAL; c.beginPath(); c.arc(bx, by, 14 * k, 0, TAU); c.fill(); c.lineWidth = 5; c.stroke();
    if (s.arcs) {
      c.strokeStyle = SIGNAL; c.lineWidth = 6;
      for (let j = 0; j < 2; j++) {
        const al = s.arcs[j]! * Math.min(1, k); if (al < 0.02) continue;
        c.save(); c.globalAlpha *= al; c.beginPath(); c.arc(bx, by, (34 + 22 * j) * k, -0.85, 0.85); c.stroke(); c.restore();
      }
    }
  }
  c.fillStyle = s.fill ?? CARD; c.beginPath(); c.arc(s.x, s.y, r, 0, TAU); c.fill();
  c.lineWidth = 10; c.strokeStyle = s.ink ?? INK; c.beginPath(); c.arc(s.x, s.y, r, 0, TAU); c.stroke();
  c.restore();
}
/** expanding rings from a station: the repeat */
export function drawRipples(c: C, x: number, y: number, age: number, col = SIGNAL, o: { n?: number; max?: number; a?: number } = {}) {
  const n = o.n ?? 3, max = o.max ?? 190;
  if (age < 0 || age > 1.2) return;
  c.save(); c.strokeStyle = col; c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const u = clamp((age - i * 0.13) / 0.85);
    if (u <= 0 || u >= 1) continue;
    const r = ST_R + 6 + max * ease.outCubic(u);
    c.globalAlpha = (1 - u) * 0.9 * (o.a ?? 1); c.lineWidth = 3 + 10 * (1 - u);
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  }
  c.restore();
}

// ------------------------------------------------------------------ signs
/** the STOP roundel: a red disc with a cream ring and the word */
export function drawStop(c: C, x: number, y: number, s = 1, o: { a?: number; rot?: number } = {}) {
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  c.translate(x, y); if (o.rot) c.rotate(o.rot); c.scale(s, s);
  c.fillStyle = 'rgba(16,22,36,0.16)'; c.beginPath(); c.arc(4, 9, 78, 0, TAU); c.fill();
  c.fillStyle = BLOOD; c.beginPath(); c.arc(0, 0, 72, 0, TAU); c.fill();
  c.lineWidth = 9; c.strokeStyle = INK; c.beginPath(); c.arc(0, 0, 72, 0, TAU); c.stroke();
  c.lineWidth = 6; c.strokeStyle = CARD; c.beginPath(); c.arc(0, 0, 55, 0, TAU); c.stroke();
  c.font = font(HEAD, 33); c.fillStyle = CARD; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.letterSpacing = '1px';
  c.fillText('STOP', 0.5, 12); c.letterSpacing = '0px';
  c.restore();
}
/** a prohibition sign: cream disc, red ring and slash, an ink pictogram */
export function drawNoSign(c: C, x: number, y: number, kind: 'wifi' | 'bars', s = 1, o: { a?: number; slash?: number } = {}) {
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  c.translate(x, y); c.scale(s, s);
  c.fillStyle = 'rgba(16,22,36,0.16)'; c.beginPath(); c.arc(4, 9, 80, 0, TAU); c.fill();
  c.fillStyle = CARD; c.beginPath(); c.arc(0, 0, 76, 0, TAU); c.fill();
  c.strokeStyle = INK; c.fillStyle = INK; c.lineCap = 'round'; c.lineWidth = 9;
  if (kind === 'wifi') {
    c.beginPath(); c.arc(0, 28, 7.5, 0, TAU); c.fill();
    for (const r of [24, 44, 64]) { c.beginPath(); c.arc(0, 28, r, -Math.PI * 0.75, -Math.PI * 0.25); c.stroke(); }
  } else {
    for (let i = 0; i < 4; i++) { const h = 16 + 15 * i; rr(c, -42 + i * 24, 34 - h, 14, h, 4); c.fill(); }
  }
  const k = o.slash ?? 1;
  c.save(); c.beginPath(); c.arc(0, 0, 76, 0, TAU); c.clip();
  c.strokeStyle = BLOOD; c.lineWidth = 15; c.lineCap = 'butt';
  c.beginPath(); c.moveTo(-54, -54); c.lineTo(-54 + 108 * k, -54 + 108 * k); c.stroke();
  c.restore();
  c.lineWidth = 15; c.strokeStyle = BLOOD; c.beginPath(); c.arc(0, 0, 70, 0, TAU); c.stroke();
  c.lineWidth = 4; c.strokeStyle = INK; c.beginPath(); c.arc(0, 0, 77.5, 0, TAU); c.stroke();
  c.restore();
}

// ------------------------------------------------------------------ confetti (the paper that leaves the hole)
export function drawConfetti(c: C, x: number, y: number, age: number, seed: number, cols: string[] = [EMBER, SIGNAL, INK, CARD, EMBER]) {
  if (age < 0 || age > 1.3) return;
  {   // the chad: the round of paper itself, tumbling
    const a0 = (hash(seed, 1) - 0.5) * 2.4, vx = 190 * Math.sin(a0), vy = -560 - 120 * hash(seed, 2), g = 1900;
    const px = x + vx * age, py = y + vy * age + 0.5 * g * age * age;
    const sq = Math.cos(age * 22 + seed), fade = 1 - ease.inCubic(clamp((age - 0.7) / 0.5));
    c.save(); c.globalAlpha = fade; c.translate(px, py); c.rotate(age * 6 * (hash(seed, 3) - 0.5)); c.scale(1, 0.25 + 0.75 * Math.abs(sq));
    c.fillStyle = EMBER; c.beginPath(); c.arc(0, 0, HR, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(120,64,0,0.6)'; c.lineWidth = 3; c.stroke(); c.restore();
  }
  for (let i = 0; i < 14; i++) {
    const an = -Math.PI / 2 + (hash(seed, 10 + i) - 0.5) * 3.1, sp = 240 + 560 * hash(seed, 30 + i) ** 1.4, life = 0.55 + 0.6 * hash(seed, 50 + i);
    if (age > life) continue;
    const px = x + Math.cos(an) * sp * age * (1 - 0.35 * age), py = y + Math.sin(an) * sp * age + 0.5 * 1500 * age * age;
    const r = 3.5 + 5.5 * hash(seed, 70 + i), k = 1 - ease.inQuad(age / life);
    c.save(); c.globalAlpha = k; c.translate(px, py); c.rotate(age * 9 * (hash(seed, 90 + i) - 0.5));
    c.fillStyle = cols[i % cols.length]!; c.beginPath(); c.ellipse(0, 0, r, r * (0.35 + 0.65 * Math.abs(Math.cos(age * 18 + i))), 0, 0, TAU); c.fill();
    c.restore();
  }
}

// ------------------------------------------------------------------ the class: paper, camera, captions
export interface Cam { ax: number; ay: number; wx: number; wy: number; z: number }
export abstract class Transit extends Stage {
  chunks: CapChunk[] = [];
  capPlan: number[][] = [];
  private fibre: HTMLCanvasElement | null = null;
  private dots: HTMLCanvasElement | null = null;
  private river: HTMLCanvasElement | null = null;
  override init() {
    this.build();
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: HEAD, size: 66, maxW: 706, maxWords: 3, upper: true, plan: this.capPlan, gap: 26, hold: 0.45 });
    // the caption card does not blink at a swap: a chunk lives until just after the next one has started (its words still fade, the card stays)
    for (let i = 0; i + 1 < this.chunks.length; i++) { const c = this.chunks[i]!, n = this.chunks[i + 1]!; if (n.start - c.end < 0.2) c.end = n.start - 0.04; }
    this.fibre = this.makeFibre();
    this.dots = this.makeDots();
    this.river = this.makeRiver();
  }
  override bg(_f: Frame, out: Parameters<Stage['bg']>[1]) { clearRT(this.ctx.renderer, out, LIN.bone); }

  /** paper fibre: speckles and short streaks, drawn once */
  makeFibre() {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d')!;
    for (let i = 0; i < 5200; i++) {
      const x = hash(i, 1, 41) * W, y = hash(i, 2, 41) * H, l = 2 + hash(i, 3, 41) * 9, a = hash(i, 4, 41) * TAU;
      g.strokeStyle = hash(i, 5, 41) > 0.5 ? `rgba(120,98,66,${0.035 + 0.06 * hash(i, 6, 41)})` : `rgba(255,255,255,${0.18 + 0.25 * hash(i, 6, 41)})`;
      g.lineWidth = 0.9 + hash(i, 7, 41) * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(110,90,60,${0.04 + 0.08 * hash(i, 3, 43)})`; g.fillRect(hash(i, 1, 43) * W, hash(i, 2, 43) * H, 1.4, 1.4); }
    return cv;
  }
  /** a faint dot grid (engineering paper): the world's reference, so a camera move reads. A sprite at twice the dot's size, blitted once per dot */
  makeDots() {
    const S = 16, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d')!; g.fillStyle = 'rgba(86,96,116,0.30)'; g.beginPath(); g.arc(S / 2, S / 2, 4.2, 0, TAU); g.fill();
    return cv;
  }
  /** the river: two wide, faint strokes, drawn once (a stroke this wide is slow to rasterise every frame); the canvas starts at (RV_X, RV_Y) of the river's space */
  makeRiver() {
    const cv = document.createElement('canvas'); cv.width = 1650; cv.height = 1600;
    const g = cv.getContext('2d')!; g.translate(-RV_X, -RV_Y);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const river = (w: number, col: string) => { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.moveTo(1180, 380); g.bezierCurveTo(820, 600, 720, 900, 520, 1140); g.bezierCurveTo(360, 1320, 220, 1500, -120, 1640); g.stroke(); };
    river(210, 'rgba(30,99,255,0.15)'); river(150, 'rgba(30,99,255,0.21)');
    // two pale lines of the same map, far behind the route (they slide at their own pace when the camera moves): depth and a map's company for the empty right side
    const run = (pts: number[][], w: number, col: string) => { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.moveTo(pts[0]![0]!, pts[0]![1]!); for (const p of pts.slice(1)) g.lineTo(p[0]!, p[1]!); g.stroke(); };
    run([[1100, 200], [1100, 470], [830, 740], [830, 1290], [600, 1520], [600, 1800]], 22, 'rgba(255,182,39,0.60)');
    run([[-300, 640], [260, 640], [520, 900], [520, 1150], [740, 1370], [1350, 1370]], 22, 'rgba(30,99,255,0.36)');
    for (const [x, y] of [[1100, 330], [830, 1000], [830, 1200], [260, 640], [520, 1020], [1000, 1370]] as const) {
      g.fillStyle = 'rgba(255,251,241,0.7)'; g.beginPath(); g.arc(x, y, 15, 0, TAU); g.fill();
      g.lineWidth = 6; g.strokeStyle = 'rgba(16,22,36,0.22)'; g.stroke();
    }
    return cv;
  }
  /** the paper: a river, the dot grid in world space (follows the camera), the key light (a warm pool around the hero, a cool falloff far from it), fibre over everything */
  paper(c: C, cam: Cam, a = 1, light?: { x: number; y: number; rgb?: string; k?: number }) {
    c.save();
    c.globalAlpha = a;
    const par = 0.42, ox = (cam.ax - cam.wx * cam.z) * par + cam.ax * (1 - par), oy = (cam.ay - cam.wy * cam.z) * par + cam.ay * (1 - par), rs = cam.z * 0.6 + 0.4;
    if (this.river) { c.save(); c.translate(ox, oy); c.scale(rs, rs); c.drawImage(this.river, RV_X, RV_Y); c.restore(); }
    if (this.dots) {
      const S = 60, z = cam.z, x0 = cam.wx - cam.ax / z, x1 = cam.wx + (W - cam.ax) / z, y0 = cam.wy - cam.ay / z, y1 = cam.wy + (H - cam.ay) / z;
      for (let gy = Math.floor((y0 - 30) / S); gy * S + 30 <= y1 + 8; gy++) {
        for (let gx = Math.floor((x0 - 30) / S); gx * S + 30 <= x1 + 8; gx++) {
          const sx = cam.ax + (gx * S + 30 - cam.wx) * z, sy = cam.ay + (gy * S + 30 - cam.wy) * z;
          c.drawImage(this.dots, sx - 4 * z, sy - 4 * z, 8 * z, 8 * z);
        }
      }
    }
    if (light) {
      if (light.rgb && (light.k ?? 1) > 0.01) {   // the coin throws a little coloured light on the paper around it
        const hg = c.createRadialGradient(light.x + 10, light.y + 26, 200, light.x + 10, light.y + 26, 600);
        hg.addColorStop(0, `rgba(${light.rgb},${0.20 * (light.k ?? 1)})`); hg.addColorStop(1, `rgba(${light.rgb},0)`);
        c.fillStyle = hg; c.fillRect(0, 0, W, H);
      }
      const lx = light.x - 70, ly = light.y - 110;
      const g = c.createRadialGradient(lx, ly, 30, lx, ly, 860);
      g.addColorStop(0, 'rgba(255,251,238,0.85)'); g.addColorStop(0.5, 'rgba(255,248,230,0.36)'); g.addColorStop(1, 'rgba(255,246,226,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      const d = c.createRadialGradient(W + 60, H - 40, 160, W + 60, H - 40, 1280);
      d.addColorStop(0, 'rgba(22,40,88,0.21)'); d.addColorStop(1, 'rgba(22,40,88,0)');
      c.fillStyle = d; c.fillRect(0, 0, W, H);
    }
    c.restore();
    if (this.fibre) { c.save(); c.drawImage(this.fibre, 0, 0); c.restore(); }
  }
  camT(c: C, cam: Cam) { c.translate(cam.ax, cam.ay); c.scale(cam.z, cam.z); c.translate(-cam.wx, -cam.wy); }

  private tapS: CpuLayer | null = null;   // one tap
  private tapA: CpuLayer | null = null;   // the foreground's average
  /**
   * Plate-level motion blur. The engine's sub-frames only shift time, so a fast edge shows as stepped copies (one per sub-frame).
   * Here each sub-frame is itself the average of `m` draws spread over its own slice of the shutter (the engine spreads N sub-frames
   * over half a frame: the slice is half the step handed to the scene), which turns the copies into a continuous streak for the price
   * of a 2D draw per tap. The paper (bg) and the picture on it (fg) have their own tap counts: the paper only moves with the camera.
   * A seek (f.dt = 0) is drawn once. Meant for 2 engine samples per frame (1 is not allowed by the queue): the engine's sub-frame costs
   * ~15x what a tap does.
   */
  tapped(c: C, f: Frame, bg: (c: C, t: number) => void, fg: (c: C, t: number) => void, mBg: number, mFg: number) {
    const slice = f.dt > 0 && f.dt <= 1 / 29 ? 0.5 * f.dt : 0;
    if (slice <= 0) { mBg = 1; mFg = 1; }
    const at = (m: number) => (j: number) => f.t + slice * ((j + 0.5) / m - 0.5);
    this.average(c, mBg, bg, at(mBg));
    if (mFg <= 1) { fg(c, f.t); return; }
    const A = (this.tapA ??= new CpuLayer());
    A.clear();
    this.average(A.ctx, mFg, fg, at(mFg));
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(A.canvas, 0, 0, W, H); c.restore();
  }
  /** dst = the average of m draws. The draws are translucent (paper, shadows, rings), so the running average is made in premultiplied space,
   *  dst = dst (1 - g) + draw g with g = 1/(j+1), not by source-over (which would pile the translucent pixels up) */
  private average(dst: C, m: number, draw: (c: C, t: number) => void, at: (j: number) => number) {
    if (m <= 1) { draw(dst, at(0)); return; }
    draw(dst, at(0));
    const L = (this.tapS ??= new CpuLayer());
    for (let j = 1; j < m; j++) {
      L.clear();
      draw(L.ctx, at(j));
      const g = 1 / (j + 1);
      dst.save(); dst.setTransform(1, 0, 0, 1, 0, 0);
      dst.globalCompositeOperation = 'destination-out'; dst.globalAlpha = g; dst.fillStyle = '#000'; dst.fillRect(0, 0, W, H);
      dst.globalCompositeOperation = 'lighter'; dst.globalAlpha = g; dst.drawImage(L.canvas, 0, 0, W, H);
      dst.restore();
    }
  }
  /** screen position of a world point */
  toScreen(cam: Cam, x: number, y: number): [number, number] { return [cam.ax + (x - cam.wx) * cam.z, cam.ay + (y - cam.wy) * cam.z]; }

  abstract override build(): void;
  /** the highlight colour of the active caption word, the text colour on it and the stub's stripe (the colour script) */
  capHi(_t: number): { hi: string; on: string; line: string } { return { hi: EMBER, on: INK, line: SIGNAL }; }

  /** captions as ticket stubs: a card with notches and a perforated stub, the spoken word marked like a highlighter */
  captions(c: C, t: number, base = 1452, cx = 482) {
    drawCaps(c, this.chunks, Math.max(t, 0.12), {
      cx, y: base, rise: 12, lead: 0.06,
      before: (c2, b, ch) => {
        // the card stays put across a swap (no fade, no rise): only its words change; it fades in at the start of a line and out at its end
        const tt = Math.max(t, 0.12), k = this.chunks.indexOf(ch), prev = this.chunks[k - 1], next = this.chunks[k + 1];
        const fromPrev = !!prev && ch.start - prev.end < 0.2, toNext = !!next && next.start - ch.end < 0.2;
        if (fromPrev && tt <= prev!.end) return;   // the last phrase still owns the card (its words must not be covered by this one's card)
        const ca = (fromPrev ? 1 : clamp((tt - ch.start + 0.06) / 0.05)) * (toNext ? 1 : clamp((ch.end - tt) / 0.04));
        const size = b.size, h = size * 1.46, top = (fromPrev ? base : b.y) - size * 1.04, padL = 78, padR = 40;
        let x0 = b.x - padL, w = b.w + padL + padR;
        const r = 16, nr = 15;
        if (fromPrev) {   // the card glides from the width of the last phrase to the width of this one
          const u = ease.outCubic(clamp((tt - ch.start + 0.06) / 0.1));
          x0 = lerp(cx - prev!.width / 2 - padL, x0, u); w = lerp(prev!.width + padL + padR, w, u);
        }
        const p = new Path2D();
        p.moveTo(x0 + r, top); p.lineTo(x0 + w - r, top); p.arcTo(x0 + w, top, x0 + w, top + r, r);
        p.lineTo(x0 + w, top + h / 2 - nr); p.arc(x0 + w, top + h / 2, nr, -Math.PI / 2, Math.PI / 2, true);
        p.lineTo(x0 + w, top + h - r); p.arcTo(x0 + w, top + h, x0 + w - r, top + h, r);
        p.lineTo(x0 + r, top + h); p.arcTo(x0, top + h, x0, top + h - r, r);
        p.lineTo(x0, top + h / 2 + nr); p.arc(x0, top + h / 2, nr, Math.PI / 2, -Math.PI / 2, true);
        p.lineTo(x0, top + r); p.arcTo(x0, top, x0 + r, top, r); p.closePath();
        c2.save(); c2.globalAlpha = ca;
        const sh = (dx: number, dy: number, al: number) => { c2.save(); c2.translate(dx, dy); c2.fillStyle = `rgba(16,22,36,${al})`; c2.fill(p); c2.restore(); };
        sh(7, 12, 0.08); sh(4, 8, 0.11); sh(2, 4, 0.16);
        const holes = new Path2D();
        for (let j = -2; j <= 2; j++) { holes.moveTo(x0 + 50 + 3.2, top + h / 2 + j * 14); holes.arc(x0 + 50, top + h / 2 + j * 14, 3.2, 0, TAU); }
        const full = new Path2D(); full.addPath(p); full.addPath(holes);
        c2.fillStyle = CARD; c2.fill(full, 'evenodd');
        c2.save(); c2.clip(full, 'evenodd'); c2.fillStyle = this.capHi(t).line; c2.fillRect(x0, top + h - 12, w, 12); c2.restore();
        c2.lineJoin = 'round'; c2.lineWidth = 5; c2.strokeStyle = INK; c2.stroke(p);
        c2.restore();
      },
      word: (c2, d) => {
        const on = d.state === 'on', fut = d.state === 'future', size = d.size, hi = this.capHi(t);
        const pad = 10, hx = d.x - pad, hw = d.w + pad * 2, hy = d.y - size * 0.86, hh = size * 1.02;
        c2.save(); c2.globalAlpha = d.a;
        if (on) {
          const sc = punch(t, t - d.age, 0.06, 0.08), u = clamp(d.age / 0.1);
          c2.translate(hx + hw / 2, hy + hh / 2); c2.scale(sc, sc); c2.translate(-(hx + hw / 2), -(hy + hh / 2));
          c2.fillStyle = hi.hi; rr(c2, hx, hy, hw * (hi.on === INK ? 0.4 + 0.6 * ease.outCubic(u) : 1), hh, 12); c2.fill();
        }
        c2.font = font(HEAD, size); c2.textAlign = 'left'; c2.textBaseline = 'alphabetic';
        c2.fillStyle = on ? hi.on : fut ? 'rgba(86,96,116,0.62)' : INK;
        c2.fillText(d.s, d.x, d.y);
        c2.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    return { bloom: 0.05, bloomThreshold: 0.95, halation: 0.0, vignette: 0.12, grain: 0.04, ca: 0.0, ...this.postX(f) };
  }
  postX(_f: Frame): PostOverrides { return {}; }
}
export { W, H };
