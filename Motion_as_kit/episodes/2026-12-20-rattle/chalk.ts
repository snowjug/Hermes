// The chalkboard look of the Rattle video (theme `slate`): a lecture-hall board in a wooden frame, chalk that is drawn as a function of time
// (strokes with wobble, grain, a soft halo), hand-lettered stroke fonts, mono "code" chalk, dust, an eraser, taped paper cards and prints.
// Everything here is a pure function of its arguments (no Date / Math.random / state between frames): the grain textures are seeded.
import { CpuLayer } from '@kit/_stage';
import { W, H, SCALE } from '@engine/gl';
import { F, font } from '@engine/type';
import { strokeText, drawStrokeText, type StrokeText, type StrokeFontName } from '@engine/stroke';
import { clamp, ease, lerp, hash, noise1, noise2, mulberry32, TAU } from '@engine/util';

export type C = CanvasRenderingContext2D;
export interface Pt { x: number; y: number }

export const CH = {
  slate: '#14201D', slate2: '#1D2C28', white: '#F1EEDF', yellow: '#F4C84E', yellow2: '#FFE49A',
  mint: '#8BE8C2', red: '#FF6B5B', blue: '#8FC1FF', ash: '#9DB0A8', dim: '#4B5E58', ink: '#1B1A17', paper: '#EFE6D0',
};
export const MONO = F.mono(500);
export const MONOB = F.mono(700);
export const SERIF = F.serif(600);
export const SERIFI = F.serif(400, true);

/** inner board area (px) inside the wooden frame; content stays inside x 120..1800, y 90..880 */
export const BX0 = 24, BX1 = W - 24, BY0 = 30, BY1 = 1020;

const mk = (w: number, h: number) => { const cv = document.createElement('canvas'); cv.width = Math.round(w); cv.height = Math.round(h); return cv; };

// ------------------------------------------------------------------ board and grain (built once)
let BOARD: HTMLCanvasElement | null = null;
let GRAIN: HTMLCanvasElement | null = null;
let GRAIN_SOFT: HTMLCanvasElement | null = null;

/** the slate with its eraser ghosts, the wooden frame, the chalk tray and the chalk lying in it */
export function board(): HTMLCanvasElement {
  if (BOARD) return BOARD;
  const S = SCALE, cv = mk(W * S, H * S), c = cv.getContext('2d')!;
  c.scale(S, S);
  const rnd = mulberry32(7);
  // slate: a soft vertical gradient and a lamp glow from the upper left
  let g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1c2c27'); g.addColorStop(0.55, '#17251f'); g.addColorStop(1, '#101a17');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  g = c.createRadialGradient(620, 120, 40, 700, 300, 1500);
  g.addColorStop(0, 'rgba(160,190,178,0.16)'); g.addColorStop(0.5, 'rgba(120,150,138,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // low-frequency mottling: smooth value noise (240x135, upscaled with smoothing) so the slate has soft cloudy patches, never blocks
  const sm = mk(240, 135), sc = sm.getContext('2d')!, im = sc.createImageData(240, 135);
  for (let y = 0; y < 135; y++) for (let x = 0; x < 240; x++) {
    const n = noise2(x / 38, y / 38, 3) * 0.55 + noise2(x / 15, y / 15, 9) * 0.3 + noise2(x / 6, y / 6, 21) * 0.15;
    const i = (y * 240 + x) * 4, light = n > 0;
    im.data[i] = light ? 235 : 0; im.data[i + 1] = light ? 242 : 0; im.data[i + 2] = light ? 236 : 0; im.data[i + 3] = Math.min(30, Math.abs(n) * 46);
  }
  sc.putImageData(im, 0, 0);
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(sm, 0, 0, W, H);
  // old eraser sweeps: broad pale arcs with dusty edges
  c.lineCap = 'round';
  for (let k = 0; k < 26; k++) {
    const y0 = 80 + rnd() * 900, amp = 20 + rnd() * 70, ph = rnd() * TAU, w = 70 + rnd() * 190, x0 = rnd() * W * 0.4, x1 = x0 + 500 + rnd() * 1300;
    c.beginPath();
    for (let i = 0; i <= 40; i++) { const u = i / 40; const x = lerp(x0, x1, u), y = y0 + Math.sin(u * 3.1 + ph) * amp; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.strokeStyle = `rgba(190,208,199,${0.012 + rnd() * 0.02})`; c.lineWidth = w; c.stroke();
  }
  // fine speckle (chalk dust that never left) at full resolution
  const sp = c.getImageData(0, 0, 1, 1); void sp;
  const px = mk(W * S, H * S), pc = px.getContext('2d')!, pim = pc.createImageData(W * S, H * S), r2 = mulberry32(11);
  for (let i = 0; i < pim.data.length; i += 4) {
    const v = r2();
    if (v > 0.986) { pim.data[i] = 225; pim.data[i + 1] = 232; pim.data[i + 2] = 224; pim.data[i + 3] = 14 + r2() * 34; }
    else if (v < 0.01) { pim.data[i] = 0; pim.data[i + 1] = 0; pim.data[i + 2] = 0; pim.data[i + 3] = 20 + r2() * 30; }
  }
  pc.putImageData(pim, 0, 0);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(px, 0, 0); c.restore();
  // inner shadow of the frame
  for (const [x, y, w, h, dx, dy] of [[0, 0, W, 90, 0, 1], [0, H - 140, W, 140, 0, -1], [0, 0, 80, H, 1, 0], [W - 80, 0, 80, H, -1, 0]] as const) {
    const gg = c.createLinearGradient(dx > 0 ? x : dx < 0 ? x + w : x, dy > 0 ? y : dy < 0 ? y + h : y, dx > 0 ? x + w : dx < 0 ? x : x, dy > 0 ? y + h : dy < 0 ? y : y);
    gg.addColorStop(0, 'rgba(0,0,0,0.34)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gg; c.fillRect(x, y, w, h);
  }
  frame(c, rnd);
  BOARD = cv;
  return cv;
}

function wood(c: C, x: number, y: number, w: number, h: number, horizontal: boolean, rnd: () => number, base = ['#6a4a2e', '#4a3220']) {
  const g = horizontal ? c.createLinearGradient(0, y, 0, y + h) : c.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, base[0]!); g.addColorStop(1, base[1]!);
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let i = 0; i < (horizontal ? 26 : 12); i++) {
    c.strokeStyle = `rgba(${rnd() > 0.5 ? '30,18,8' : '150,110,70'},${0.05 + rnd() * 0.1})`; c.lineWidth = 0.6 + rnd() * 1.6;
    c.beginPath();
    if (horizontal) { const yy = y + rnd() * h; c.moveTo(x, yy); c.bezierCurveTo(x + w * 0.3, yy + (rnd() - 0.5) * 5, x + w * 0.6, yy + (rnd() - 0.5) * 5, x + w, yy + (rnd() - 0.5) * 4); }
    else { const xx = x + rnd() * w; c.moveTo(xx, y); c.bezierCurveTo(xx + (rnd() - 0.5) * 4, y + h * 0.3, xx + (rnd() - 0.5) * 4, y + h * 0.6, xx + (rnd() - 0.5) * 3, y + h); }
    c.stroke();
  }
  c.restore();
}

function frame(c: C, rnd: () => number) {
  // rails: top, bottom ledge (the chalk tray), posts
  wood(c, 0, 0, W, BY0, true, rnd);
  wood(c, 0, BY0 - 2, 22, H - BY0 + 2, false, rnd);
  wood(c, W - 22, BY0 - 2, 22, H - BY0 + 2, false, rnd);
  // tray: a lit front face with a top lip and the chalk lying in it
  wood(c, 0, BY1, W, H - BY1, true, rnd, ['#7a5636', '#4c3320']);
  c.fillStyle = 'rgba(255,225,170,0.22)'; c.fillRect(0, BY1, W, 3);
  c.fillStyle = 'rgba(0,0,0,0.38)'; c.fillRect(0, BY1 - 5, W, 5);
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(24, BY1 + 28, W - 48, 22);
  for (const [x, w, col] of [[1180, 62, '#EDE8D8'], [1268, 48, '#F4C84E'], [1342, 54, '#EDE8D8'], [1422, 40, '#8FC1FF']] as const) {
    const y = BY1 + 10;
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.roundRect(x + 3, y + 7, w, 11, 5); c.fill();
    const gg = c.createLinearGradient(0, y, 0, y + 11); gg.addColorStop(0, '#fff'); gg.addColorStop(0.5, col); gg.addColorStop(1, '#8c887a');
    c.fillStyle = gg; c.beginPath(); c.roundRect(x, y, w, 11, 5); c.fill();
  }
  c.fillStyle = 'rgba(240,238,225,0.10)';
  for (let i = 0; i < 70; i++) c.fillRect(160 + rnd() * 1500, BY1 + 6 + rnd() * 18, 1 + rnd() * 3, 1 + rnd() * 2);
  c.fillStyle = 'rgba(255,230,180,0.18)'; c.fillRect(0, 0, W, 2);
}

/** the grain that eats into every chalk stroke: static, fixed to the board, so it slides with its panel */
export function grain(): HTMLCanvasElement {
  if (GRAIN) return GRAIN;
  const S = SCALE, cv = mk(W * S, H * S), c = cv.getContext('2d')!, im = c.createImageData(W * S, H * S), r = mulberry32(41);
  for (let i = 0; i < im.data.length; i += 4) {
    const v = r();
    im.data[i] = 0; im.data[i + 1] = 0; im.data[i + 2] = 0; im.data[i + 3] = v < 0.3 ? 120 + r() * 135 : 0;
  }
  c.putImageData(im, 0, 0);
  GRAIN = cv;
  return cv;
}
/** broad, soft blotches (a 1/6-resolution value noise): the chalk is denser in some places than others */
export function grainSoft(): HTMLCanvasElement {
  if (GRAIN_SOFT) return GRAIN_SOFT;
  const w = Math.round(W / 6), h = Math.round(H / 6), sm = mk(w, h), sc = sm.getContext('2d')!, im = sc.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = 0.5 + 0.5 * (noise2(x / 5, y / 5, 5) * 0.6 + noise2(x / 14, y / 14, 17) * 0.4);
    const i = (y * w + x) * 4; im.data[i] = 0; im.data[i + 1] = 0; im.data[i + 2] = 0; im.data[i + 3] = Math.max(0, (n - 0.5)) * 2 * 150;
  }
  sc.putImageData(im, 0, 0);
  GRAIN_SOFT = sm;
  return sm;
}

/** a CPU layer the chalk is drawn on; `end` bites the grain into it */
const HEADS: { x: number; y: number }[] = [];   // pen tips of the strokes being drawn in the frame (cleared by begin()), for penSparks()
export class ChalkLayer {
  L = new CpuLayer();
  begin(): C { this.L.clear(); HEADS.length = 0; return this.L.ctx; }
  end(strength = 1) {
    const c = this.L.ctx;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = 0.62 * strength; c.drawImage(grain(), 0, 0, W, H);
    c.globalAlpha = 0.55 * strength; c.imageSmoothingEnabled = true; c.drawImage(grainSoft(), 0, 0, W, H);
    c.restore();
    return this.L.canvas;
  }
}

// ------------------------------------------------------------------ chalk strokes
export interface ChalkOpts { w?: number; p?: number; seed?: number; amp?: number; alpha?: number; step?: number; dash?: number[]; halo?: number }

function densify(pts: Pt[], step: number) {
  const out: Pt[] = [pts[0]!], L: number[] = [0];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(d / step));
    for (let k = 1; k <= n; k++) { const u = k / n; out.push({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) }); acc += d / n; L.push(acc); }
  }
  return { pts: out, L, total: acc };
}
/** the polyline as Path2D, wobbling like a hand, drawn up to the fraction p; returns it with the pen position */
function wobblePath(pts: Pt[], p: number, seed: number, amp: number, step: number): { path: Path2D; head: (Pt & { ang: number }) | null; total: number } {
  const d = densify(pts, step), target = d.total * p, path = new Path2D();
  let head: (Pt & { ang: number }) | null = null;
  const wx = (s: number) => noise1(s * 0.031 + seed * 13.7, seed) * amp, wy = (s: number) => noise1(s * 0.027 + seed * 7.1, seed + 4) * amp;
  for (let i = 0; i < d.pts.length; i++) {
    const s = d.L[i]!;
    if (s > target) {
      const j = i - 1, u = (target - d.L[j]!) / Math.max(1e-6, s - d.L[j]!);
      const q = { x: lerp(d.pts[j]!.x, d.pts[i]!.x, u), y: lerp(d.pts[j]!.y, d.pts[i]!.y, u) };
      path.lineTo(q.x + wx(target), q.y + wy(target));
      head = { x: q.x, y: q.y, ang: Math.atan2(d.pts[i]!.y - d.pts[j]!.y, d.pts[i]!.x - d.pts[j]!.x) };
      return { path, head, total: d.total };
    }
    const x = d.pts[i]!.x + wx(s), y = d.pts[i]!.y + wy(s);
    i ? path.lineTo(x, y) : path.moveTo(x, y);
  }
  const n = d.pts.length, a = d.pts[n - 2] ?? d.pts[0]!, b = d.pts[n - 1]!;
  head = { x: b.x, y: b.y, ang: Math.atan2(b.y - a.y, b.x - a.x) };
  return { path, head, total: d.total };
}
function inkPath(c: C, path: Path2D, col: string, w: number, a: number, dash?: number[]) {
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col;
  if (dash) c.setLineDash(dash);
  c.globalAlpha = a * 0.15; c.lineWidth = w * 2.7; c.stroke(path);
  c.globalAlpha = a * 0.84; c.lineWidth = w; c.stroke(path);
  c.globalAlpha = a * 0.5; c.lineWidth = Math.max(1.2, w * 0.38); c.translate(0.7, -0.5); c.stroke(path);
  c.restore();
}
/** a chalk line through pts, drawn up to p (0..1); returns the pen position */
export function chalkPath(c: C, pts: Pt[], col: string, o: ChalkOpts = {}): (Pt & { ang: number }) | null {
  const p = clamp(o.p ?? 1);
  if (p <= 0 || pts.length < 2) return null;
  const r = wobblePath(pts, p, o.seed ?? 1, o.amp ?? 1.1, o.step ?? 6);
  inkPath(c, r.path, col, o.w ?? 5, o.alpha ?? 1, o.dash);
  if (p < 0.999 && r.head && !o.dash) HEADS.push({ x: r.head.x, y: r.head.y });
  return r.head;
}
export const chalkLine = (c: C, x0: number, y0: number, x1: number, y1: number, col: string, o: ChalkOpts = {}) => chalkPath(c, [{ x: x0, y: y0 }, { x: x1, y: y1 }], col, o);

/** a hand-drawn rectangle: four sides in one stroke, overshooting corners */
export function chalkRect(c: C, x: number, y: number, w: number, h: number, col: string, o: ChalkOpts = {}) {
  const s = o.seed ?? 1, j = (k: number, a = 4) => (hash(s, k) - 0.5) * 2 * a;
  return chalkPath(c, [
    { x: x - 6 + j(1), y: y + j(2) }, { x: x + w + 5 + j(3), y: y + j(4) }, { x: x + w + j(5), y: y + h + 4 + j(6) },
    { x: x + j(7), y: y + h + j(8) }, { x: x + j(9), y: y - 7 + j(10) },
  ], col, o);
}
export function chalkEllipse(c: C, cx: number, cy: number, rx: number, ry: number, col: string, o: ChalkOpts = {}) {
  const pts: Pt[] = [], a0 = -2.1 + (hash(o.seed ?? 1, 3) - 0.5) * 0.6;
  for (let i = 0; i <= 44; i++) { const a = a0 + (i / 44) * (TAU + 0.35), k = 1 + 0.025 * Math.sin(a * 2 + (o.seed ?? 1)); pts.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k }); }
  return chalkPath(c, pts, col, o);
}
/** an arrow along a gentle curve; the head is drawn over the last 18 % */
export function chalkArrow(c: C, x0: number, y0: number, x1: number, y1: number, col: string, o: ChalkOpts & { bend?: number; head?: number } = {}) {
  const p = clamp(o.p ?? 1), bend = o.bend ?? 0, hs = o.head ?? 22;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, nx = -(y1 - y0), ny = x1 - x0, nl = Math.hypot(nx, ny) || 1;
  const cx = mx + (nx / nl) * bend, cy = my + (ny / nl) * bend, pts: Pt[] = [];
  for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push({ x: (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1, y: (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1 }); }
  const shaft = clamp(p / 0.84);
  const head = chalkPath(c, pts, col, { ...o, p: shaft });
  if (p > 0.84 && head) {
    const k = clamp((p - 0.84) / 0.16), ang = Math.atan2(y1 - pts[pts.length - 2]!.y, x1 - pts[pts.length - 2]!.x);
    chalkPath(c, [{ x: x1 + Math.cos(ang + 2.55) * hs, y: y1 + Math.sin(ang + 2.55) * hs }, { x: x1, y: y1 }, { x: x1 + Math.cos(ang - 2.55) * hs, y: y1 + Math.sin(ang - 2.55) * hs }], col, { ...o, p: k, seed: (o.seed ?? 1) + 9 });
  }
  return head;
}
export const chalkCheck = (c: C, cx: number, cy: number, s: number, col: string, o: ChalkOpts = {}) =>
  chalkPath(c, [{ x: cx - s * 0.62, y: cy + s * 0.04 }, { x: cx - s * 0.2, y: cy + s * 0.5 }, { x: cx + s * 0.7, y: cy - s * 0.58 }], col, { w: s * 0.2, ...o });
export function chalkCross(c: C, cx: number, cy: number, s: number, col: string, o: ChalkOpts = {}) {
  const p = clamp(o.p ?? 1);
  chalkLine(c, cx - s * 0.5, cy - s * 0.5, cx + s * 0.5, cy + s * 0.5, col, { w: s * 0.2, ...o, p: clamp(p / 0.55) });
  if (p > 0.55) chalkLine(c, cx + s * 0.5, cy - s * 0.5, cx - s * 0.5, cy + s * 0.5, col, { w: s * 0.2, ...o, seed: (o.seed ?? 1) + 3, p: clamp((p - 0.55) / 0.45) });
}
export function chalkUnder(c: C, x0: number, x1: number, y: number, col: string, o: ChalkOpts = {}) {
  const pts: Pt[] = []; for (let i = 0; i <= 10; i++) pts.push({ x: lerp(x0, x1, i / 10), y: y + Math.sin(i * 0.9 + (o.seed ?? 1)) * 2.2 + (i / 10) * 3 });
  return chalkPath(c, pts, col, { w: 4, ...o });
}
/** a solid chalk block: diagonal hatch strokes that fill in (the QED square) */
export function chalkFill(c: C, x: number, y: number, w: number, h: number, col: string, o: ChalkOpts = {}) {
  const p = clamp(o.p ?? 1), n = Math.max(6, Math.round((w + h) / 7));
  c.save(); c.beginPath(); c.rect(x - 2, y - 2, w + 4, h + 4); c.clip();
  for (let i = 0; i < n * p; i++) {
    const u = i / n, k = u * (w + h);
    chalkLine(c, x + k - h, y + h, x + k, y, col, { w: 8, amp: 0.9, ...o, seed: (o.seed ?? 1) + i, p: 1 });
  }
  c.restore();
}
/** a brace } or { drawn as a chalk path; side = 1 opens to the right */
export function chalkBrace(c: C, x: number, y0: number, y1: number, col: string, o: ChalkOpts & { side?: number; depth?: number } = {}) {
  const s = o.side ?? 1, d = (o.depth ?? 20) * s, m = (y0 + y1) / 2, pts: Pt[] = [];
  const seg = (ax: number, ay: number, bx: number, by: number, cx2: number, cy2: number, dx: number, dy: number) => { for (let i = 0; i <= 8; i++) { const u = i / 8, v = 1 - u; pts.push({ x: v * v * v * ax + 3 * v * v * u * bx + 3 * v * u * u * cx2 + u * u * u * dx, y: v * v * v * ay + 3 * v * v * u * by + 3 * v * u * u * cy2 + u * u * u * dy }); } };
  seg(x, y0, x + d * 0.1, y0, x, y0 + (m - y0) * 0.1, x + d * 0.5, (y0 + m) / 2);
  seg(x + d * 0.5, (y0 + m) / 2, x + d, m - (m - y0) * 0.15, x + d * 0.1, m - 4, x + d * 1.6, m);
  seg(x + d * 1.6, m, x + d * 0.1, m + 4, x + d, m + (y1 - m) * 0.15, x + d * 0.5, (m + y1) / 2);
  seg(x + d * 0.5, (m + y1) / 2, x, y1 - (y1 - m) * 0.1, x + d * 0.1, y1, x, y1);
  return chalkPath(c, pts, col, o);
}

// ------------------------------------------------------------------ chalk text
const STC = new Map<string, StrokeText>();
/** hand lettering with a single-stroke font; p = fraction written; align 'l' | 'c' | 'r' about x; returns the pen tip */
export function handText(c: C, s: string, x: number, y: number, size: number, fontName: StrokeFontName, col: string, o: { p?: number; align?: 'l' | 'c' | 'r'; w?: number; alpha?: number; tracking?: number } = {}): Pt | null {
  const p = clamp(o.p ?? 1);
  if (p <= 0) return null;
  const key = `${fontName}|${size}|${o.tracking ?? 0}|${s}`;
  let st = STC.get(key);
  if (!st) { st = strokeText(s, fontName, size, o.tracking ?? 0); STC.set(key, st); }
  const ox = o.align === 'c' ? x - st.width / 2 : o.align === 'r' ? x - st.width : x;
  let head: { x: number; y: number } | null = null;
  const lw = o.w ?? Math.max(3.2, size * 0.052), a = o.alpha ?? 1;
  c.save(); c.translate(ox, y); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col;
  c.globalAlpha = a * 0.15; c.lineWidth = lw * 2.7; drawStrokeText(c, st, st.total * p);
  c.globalAlpha = a * 0.85; c.lineWidth = lw; head = drawStrokeText(c, st, st.total * p);
  c.globalAlpha = a * 0.5; c.lineWidth = Math.max(1.1, lw * 0.38); c.translate(0.7, -0.5); drawStrokeText(c, st, st.total * p);
  c.restore();
  if (head && p < 0.999) HEADS.push({ x: ox + head.x, y: y + head.y });
  return head ? { x: ox + head.x, y: y + head.y } : null;
}
/** the chalk stick's tip: a soft glow where a stroke is being drawn and a few specks falling off it (a pure function of t and the strokes drawn this frame) */
export function penSparks(c: C, t: number) {
  c.save();
  HEADS.slice(-3).forEach((h, k) => {
    const g = c.createRadialGradient(h.x, h.y, 0, h.x, h.y, 18);
    g.addColorStop(0, 'rgba(255,250,232,0.5)'); g.addColorStop(1, 'rgba(255,250,232,0)');
    c.globalAlpha = 1; c.fillStyle = g; c.fillRect(h.x - 18, h.y - 18, 36, 36);
    for (let i = 0; i < 4; i++) {
      const ph = (t * 1.6 + hash(k * 7 + i, 5)) % 1, x = h.x + (hash(k * 7 + i, 6) - 0.5) * 18, y = h.y + 4 + ph * 28;
      c.globalAlpha = (1 - ph) * 0.42; c.fillStyle = '#F6EFD8';
      c.beginPath(); c.arc(x, y, 1.3 + hash(k * 7 + i, 8) * 1.5, 0, TAU); c.fill();
    }
  });
  c.restore();
}
export function handWidth(s: string, size: number, fontName: StrokeFontName, tracking = 0) {
  const key = `${fontName}|${size}|${tracking}|${s}`;
  let st = STC.get(key); if (!st) { st = strokeText(s, fontName, size, tracking); STC.set(key, st); }
  return st.width;
}

/** mono "code" chalk. p = fraction typed (a soft leading character); returns the x after the last visible character */
export function monoText(c: C, s: string, x: number, y: number, size: number, col: string, o: { p?: number; align?: CanvasTextAlign; alpha?: number; fam?: string; sp?: number } = {}): number {
  const p = clamp(o.p ?? 1);
  if (p <= 0) return x;
  c.save();
  c.font = font(o.fam ?? MONO, size); c.textBaseline = 'alphabetic'; c.fillStyle = col; c.textAlign = 'left';
  if (o.sp) (c as any).letterSpacing = `${o.sp}px`;
  const n = s.length, k = p * n, full = Math.floor(k), part = k - full;
  const w = c.measureText(s).width;
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  const a = o.alpha ?? 1;
  c.globalAlpha = a * 0.16; c.fillText(s.slice(0, full), x0 - 0.8, y + 0.8); c.fillText(s.slice(0, full), x0 + 0.8, y - 0.8);
  c.globalAlpha = a * 0.92; c.fillText(s.slice(0, full), x0, y);
  let end = x0 + c.measureText(s.slice(0, full)).width;
  if (full < n && part > 0) { c.globalAlpha = a * 0.92 * part; c.fillText(s[full]!, end, y); end += c.measureText(s[full]!).width * part; }
  c.restore();
  return end;
}
export type Span = [text: string, color: string];
/** a code row made of coloured spans, typed left to right across all spans; returns the tip x */
export function codeRow(c: C, spans: Span[], x: number, y: number, size: number, o: { p?: number; alpha?: number } = {}): number {
  const p = clamp(o.p ?? 1), total = spans.reduce((a, s) => a + s[0].length, 0);
  if (p <= 0 || !total) return x;
  c.save(); c.font = font(MONO, size);
  let cx = x, done = 0; const target = p * total;
  for (const [t, col] of spans) {
    const local = clamp((target - done) / Math.max(1, t.length));
    if (local > 0) monoText(c, t, cx, y, size, col, { p: local, alpha: o.alpha });
    cx += c.measureText(t).width; done += t.length;
  }
  c.restore();
  return cx;
}
export const monoW = (c: C, s: string, size: number, fam = MONO) => { c.save(); c.font = font(fam, size); const w = c.measureText(s).width; c.restore(); return w; };

// ------------------------------------------------------------------ dust, eraser, tape, cards
/** chalk / eraser dust: n specks thrown from (x, y) at time t0, gravity pulling them down, fading over `life` */
export function dust(c: C, t: number, t0: number, x: number, y: number, o: { n?: number; spread?: number; life?: number; seed?: number; vx?: number; vy?: number; r?: number; col?: string } = {}) {
  const age = t - t0, life = o.life ?? 1.3;
  if (age < 0 || age > life) return;
  const n = o.n ?? 26, sp = o.spread ?? 80, s = o.seed ?? 1;
  c.save(); c.fillStyle = o.col ?? CH.white;
  for (let i = 0; i < n; i++) {
    const a = hash(s, i, 1) * TAU, v = (0.35 + hash(s, i, 2)) * sp, l = life * (0.55 + 0.45 * hash(s, i, 3)), k = age / l;
    if (k >= 1) continue;
    const e = 1 - Math.exp(-age * 3.2);
    const px = x + Math.cos(a) * v * e + (o.vx ?? 0) * age + 8 * Math.sin(age * 2 + i), py = y + Math.sin(a) * v * e * 0.7 + (o.vy ?? 0) * age + 22 * age * age;
    c.globalAlpha = (1 - k) * (1 - k) * 0.5 * (0.5 + hash(s, i, 4));
    c.beginPath(); c.arc(px, py, ((o.r ?? 2.4) * (0.5 + hash(s, i, 5))) * (1 + k * 1.2), 0, TAU); c.fill();
  }
  c.restore();
}

/** the felt eraser seen from above at a slight angle: wooden back, felt side, soft shadow; (x, y) = centre, ang in radians, s = scale */
export function eraser(u: C, x: number, y: number, ang: number, s = 1) {
  u.save(); u.translate(x, y); u.rotate(ang); u.scale(s, s);
  for (let i = 5; i >= 0; i--) { u.fillStyle = `rgba(0,0,0,${0.05 + (5 - i) * 0.012})`; u.beginPath(); u.roundRect(-150 - i * 3 + 14, -52 - i * 2 + 40, 300 + i * 6, 112 + i * 4, 22 + i * 2); u.fill(); }
  // felt side
  let g = u.createLinearGradient(0, 30, 0, 78); g.addColorStop(0, '#d9d5c6'); g.addColorStop(1, '#8e8a7d');
  u.fillStyle = g; u.beginPath(); u.roundRect(-150, -42, 300, 110, 16); u.fill();
  u.fillStyle = 'rgba(255,255,255,0.12)'; for (let i = 0; i < 40; i++) u.fillRect(-140 + hash(i, 1) * 280, 40 + hash(i, 2) * 26, 2 + hash(i, 3) * 3, 1);
  u.fillStyle = 'rgba(240,238,225,0.5)'; for (let i = 0; i < 22; i++) u.fillRect(-140 + hash(i, 5) * 280, 36 + hash(i, 6) * 30, 3 + hash(i, 7) * 6, 2);
  // wooden back
  g = u.createLinearGradient(0, -54, 0, 40); g.addColorStop(0, '#d9ab70'); g.addColorStop(0.55, '#b88650'); g.addColorStop(1, '#8c5f33');
  u.fillStyle = g; u.beginPath(); u.roundRect(-150, -56, 300, 100, 18); u.fill();
  u.strokeStyle = 'rgba(255,235,190,0.55)'; u.lineWidth = 2; u.beginPath(); u.roundRect(-148, -54, 296, 96, 17); u.stroke();
  u.strokeStyle = 'rgba(70,40,15,0.35)'; u.lineWidth = 1.5;
  for (const yy of [-30, -8, 14]) { u.beginPath(); u.moveTo(-132, yy); u.bezierCurveTo(-60, yy - 4, 60, yy + 4, 132, yy - 1); u.stroke(); }
  u.fillStyle = 'rgba(240,238,225,0.20)'; for (let i = 0; i < 16; i++) u.fillRect(-130 + hash(i, 11) * 260, -44 + hash(i, 12) * 80, 4 + hash(i, 13) * 18, 2);
  u.restore();
}

/** a strip of translucent tape across a corner or an edge */
export function tape(u: C, x: number, y: number, w: number, ang: number, h = 38) {
  u.save(); u.translate(x, y); u.rotate(ang);
  u.fillStyle = 'rgba(234,222,160,0.62)'; u.beginPath();
  u.moveTo(-w / 2, -h / 2);
  for (let i = 0; i <= 5; i++) u.lineTo(-w / 2 - (i % 2 ? 5 : 0), -h / 2 + (h * i) / 5);
  u.lineTo(w / 2, h / 2);
  for (let i = 5; i >= 0; i--) u.lineTo(w / 2 + (i % 2 ? 0 : 5), -h / 2 + (h * i) / 5);
  u.closePath(); u.fill();
  const g = u.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, 'rgba(255,255,240,0.38)'); g.addColorStop(0.5, 'rgba(255,255,240,0)'); g.addColorStop(1, 'rgba(120,100,50,0.2)');
  u.fillStyle = g; u.fillRect(-w / 2, -h / 2, w, h);
  u.restore();
}
/** a soft drop shadow for a rotated card (stacked translucent rounded rects: no shadowBlur on big areas) */
export function cardShadow(u: C, cx: number, cy: number, w: number, h: number, ang: number, lift = 1) {
  u.save(); u.translate(cx, cy); u.rotate(ang);
  for (let i = 8; i >= 1; i--) { u.fillStyle = `rgba(0,0,0,${0.035 * lift})`; const g = i * 3.2; u.beginPath(); u.roundRect(-w / 2 - g + 10 * lift, -h / 2 - g + 16 * lift, w + 2 * g, h + 2 * g, 8 + g); u.fill(); }
  u.restore();
}
/** a taped paper card (ink on cream); draws the paper, calls inner() with the context translated to the card centre; returns nothing */
export function paperCard(u: C, cx: number, cy: number, w: number, h: number, ang: number, inner: (c: C) => void, o: { lift?: number; paper?: string; taped?: boolean; scale?: number } = {}) {
  const s = o.scale ?? 1;
  u.save(); u.translate(cx, cy); u.scale(s, s); u.translate(-cx, -cy);
  cardShadow(u, cx, cy, w, h, ang, o.lift ?? 1);
  u.translate(cx, cy); u.rotate(ang);
  const g = u.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); g.addColorStop(0, o.paper ?? '#F4ECD8'); g.addColorStop(1, '#E3D8BD');
  u.fillStyle = g; u.fillRect(-w / 2, -h / 2, w, h);
  u.strokeStyle = 'rgba(80,60,30,0.18)'; u.lineWidth = 1.5; u.strokeRect(-w / 2 + 0.75, -h / 2 + 0.75, w - 1.5, h - 1.5);
  u.save(); u.beginPath(); u.rect(-w / 2, -h / 2, w, h); u.clip(); inner(u); u.restore();
  if (o.taped !== false) { tape(u, -w / 2 + 34, -h / 2 + 6, 120, -0.5); tape(u, w / 2 - 34, -h / 2 + 6, 120, 0.5); }
  u.restore(); u.restore();
}
/** a photo print: white border, the image covering its window; reveal = 0..1 (a lens-opening wipe) */
export function printCard(u: C, img: CanvasImageSource & { width: number; height: number }, cx: number, cy: number, w: number, h: number, ang: number, o: { lift?: number; scale?: number; kx?: number; ky?: number; zoom?: number; border?: number; taped?: boolean } = {}) {
  const b = o.border ?? 16, s = o.scale ?? 1;
  u.save(); u.translate(cx, cy); u.scale(s, s); u.translate(-cx, -cy);
  cardShadow(u, cx, cy, w, h, ang, o.lift ?? 1.2);
  u.translate(cx, cy); u.rotate(ang);
  u.fillStyle = '#F3EFE3'; u.fillRect(-w / 2, -h / 2, w, h);
  const iw = w - 2 * b, ih = h - 2 * b - 22, z = o.zoom ?? 1;
  u.save(); u.beginPath(); u.rect(-iw / 2, -h / 2 + b, iw, ih); u.clip();
  const ar = img.width / img.height, cw = Math.max(iw, ih * ar) * z, ch = cw / ar;
  u.drawImage(img, -cw / 2 + (o.kx ?? 0), -h / 2 + b + ih / 2 - ch / 2 + (o.ky ?? 0), cw, ch);
  u.restore();
  if (o.taped !== false) { tape(u, -w / 2 + 40, -h / 2 + 4, 130, -0.55); tape(u, w / 2 - 40, -h / 2 + 4, 130, 0.55); }
  u.restore(); u.restore();
}

export function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(`missing ${src}`)); i.src = src; });
}

/** a ragged vertical sweep edge for the eraser: the polygon of everything left of x0 + sweep, between y0 and y1 */
export function sweepPath(x0: number, edgeX: number, y0: number, y1: number, seed = 1): Path2D {
  const P = new Path2D();
  P.moveTo(x0, y0);
  for (let i = 0; i <= 20; i++) { const y = lerp(y0, y1, i / 20); P.lineTo(edgeX + noise1(y * 0.03 + seed, seed) * 18 + Math.sin(y * 0.07) * 8, y); }
  P.lineTo(x0, y1); P.closePath();
  return P;
}
export { ease, clamp, lerp, hash, TAU };
