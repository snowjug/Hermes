// Drawing primitives of the stencil look (Canvas2D only; every texture is baked once and cached, nothing here keeps state between frames):
// stencil numerals (heavy digits with bridges), hazard stripes, hard-edged plates with an offset shadow, rubber stamps that slam, typed lines, marker rings and strikes, the iso grid.
import { layout } from '@engine/type';
import { INK, BONE, YEL, RED, clamp, ease, hash, lerp, TAU, noise1, font, measure, HEAVYN, type Ctx, type Scheme } from '@ep/look';
import { makeProj, type Cam } from '@ep/case3d';

export type Pt = [number, number];

// ------------------------------------------------------------------ baked canvases
const CACHE = new Map<string, HTMLCanvasElement>();
export function canvas(w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h));
  return cv;
}
export function ctx2(cv: HTMLCanvasElement): Ctx { return cv.getContext('2d', { willReadFrequently: true })!; }
function cached(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let v = CACHE.get(key);
  if (!v) { v = make(); CACHE.set(key, v); }
  return v;
}

// ------------------------------------------------------------------ text
const LAY = new Map<string, ReturnType<typeof layout>>();
export function lay(text: string, fam: string, size: number, tracking = 0) {
  const k = `${fam}|${size}|${tracking}|${text}`;
  let v = LAY.get(k);
  if (!v) { v = layout(text, fam, size, tracking); LAY.set(k, v); }
  return v;
}
const CAPH = new Map<string, number>();
/** cap height of a face at a size (px) */
export function capH(fam: string, size: number) {
  const k = `${fam}|${size}`;
  let v = CAPH.get(k);
  if (v === undefined) {
    const c = ctx2(canvas(8, 8)); c.font = font(fam, size);
    v = c.measureText('H').actualBoundingBoxAscent || size * 0.7;
    CAPH.set(k, v);
  }
  return v;
}
/** the largest size (<= max) at which `s` is at most `w` wide */
export function fitW(s: string, fam: string, w: number, max = 400, tracking = 0) {
  const m = measure(s, fam, 100, tracking);
  return Math.min(max, (100 * w) / Math.max(1, m));
}
/** plain heavy text with a little bleed (a thin stroke in the same colour) */
export function ink(c: Ctx, s: string, x: number, y: number, size: number, fam: string, col: string, o: { align?: CanvasTextAlign; track?: number; bleed?: number; a?: number } = {}) {
  c.save();
  c.font = font(fam, size); c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic';
  c.letterSpacing = `${o.track ?? 0}px`;
  if (o.a !== undefined) c.globalAlpha *= o.a;
  c.fillStyle = col; c.fillText(s, x, y);
  const b = o.bleed ?? 0;
  if (b > 0) { c.lineWidth = b; c.lineJoin = 'round'; c.strokeStyle = col; c.strokeText(s, x, y); }
  c.restore();
}

/** stencil numerals: heavy narrow digits with a bridge (a slit) through the top and the bottom of every digit, baked once per (text, size, colour) */
export function stencilNum(text: string, size: number, col: string): { cv: HTMLCanvasElement; pad: number; ch: number } {
  const ch = capH(HEAVYN, size), pad = Math.ceil(size * 0.06);
  const cv = cached(`num|${text}|${size}|${col}`, () => {
    const L = lay(text, HEAVYN, size, 0);
    const v = canvas(L.width + pad * 2, ch + pad * 2), c = ctx2(v);
    c.font = font(HEAVYN, size); c.textBaseline = 'alphabetic'; c.fillStyle = col;
    c.fillText(text, pad, pad + ch);
    c.globalCompositeOperation = 'destination-out';
    const g = Math.max(4, size * 0.028);
    for (const gl of L.glyphs) {
      if (gl.ch === ' ' || gl.ch === '.') continue;
      const cx = pad + gl.x + gl.w / 2;
      c.fillRect(cx - g / 2, pad - 2, g, ch * 0.27 + 2);
      c.fillRect(cx - g / 2, pad + ch * 0.73, g, ch * 0.27 + 2);
    }
    return v;
  });
  return { cv, pad, ch };
}
/** draw stencil numerals with the baseline-left (or centre) at (x, yBase) */
export function drawStencilNum(c: Ctx, text: string, x: number, yBase: number, size: number, col: string, o: { a?: number; s?: number; align?: 'left' | 'center' | 'right'; rot?: number; dy?: number } = {}) {
  const { cv, pad, ch } = stencilNum(text, size, col);
  const w = cv.width - 2 * pad;
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  c.save();
  const cx = x0 + w / 2, cy = yBase - ch / 2 + (o.dy ?? 0);
  c.translate(cx, cy); if (o.rot) c.rotate(o.rot); const s = o.s ?? 1; c.scale(s, s);
  if (o.a !== undefined) c.globalAlpha *= o.a;
  c.drawImage(cv, -w / 2 - pad, -ch / 2 - pad);
  c.restore();
  return w;
}

// ------------------------------------------------------------------ shapes
export function rrPath(c: Ctx, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }
export function polyPath(c: Ctx, pts: Pt[]) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); }

/** a tile of 45-degree hazard stripes (colour a, colour b), baked per (size, stripe, colours) */
export function hazardTile(w: number, h: number, sw: number, a: string, b: string): HTMLCanvasElement {
  return cached(`haz|${w}|${h}|${sw}|${a}|${b}`, () => {
    const cv = canvas(w, h), c = ctx2(cv);
    c.fillStyle = a; c.fillRect(0, 0, w, h);
    c.fillStyle = b;
    const per = sw * 2;
    for (let d = -h - per; d < w + per; d += per) { c.beginPath(); c.moveTo(d, h); c.lineTo(d + sw, h); c.lineTo(d + sw + h, 0); c.lineTo(d + h, 0); c.closePath(); c.fill(); }
    return cv;
  });
}
/** hazard stripes clipped to a rectangle; `phase` shifts the stripes (px) */
export function hazard(c: Ctx, x: number, y: number, w: number, h: number, sw = 34, a = YEL, b = INK, phase = 0) {
  const tile = hazardTile(Math.ceil(w + sw * 4), Math.ceil(h), sw, a, b);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.drawImage(tile, x - (((phase % (sw * 2)) + sw * 2) % (sw * 2)), y);
  c.restore();
}

/** a hard-edged plate: an offset block in the spot colour behind it, the fill, a bold outline */
export function plate(c: Ctx, x: number, y: number, w: number, h: number, o: { fill?: string; line?: string | null; lw?: number; spot?: string | null; sx?: number; sy?: number; a?: number; rot?: number; r?: number } = {}) {
  c.save();
  if (o.a !== undefined) c.globalAlpha *= o.a;
  if (o.rot) { c.translate(x + w / 2, y + h / 2); c.rotate(o.rot); c.translate(-(x + w / 2), -(y + h / 2)); }
  const sx = o.sx ?? 9, sy = o.sy ?? 10;
  if (o.spot !== null && (sx || sy)) { rrPath(c, x + sx, y + sy, w, h, o.r ?? 0); c.fillStyle = o.spot ?? INK; c.fill(); }
  rrPath(c, x, y, w, h, o.r ?? 0);
  if (o.fill) { c.fillStyle = o.fill; c.fill(); }
  if (o.line !== null) { c.lineWidth = o.lw ?? 5; c.strokeStyle = o.line ?? INK; c.lineJoin = 'miter'; c.stroke(); }
  c.restore();
}

// ------------------------------------------------------------------ motion helpers
/** the slam of a stamp: scale from `from` to 1 over `dur`, a short bounce; returns the draw state (scale, 0..1 impact flash) */
export function slam(t: number, t0: number, from = 2.2, dur = 0.1) {
  const age = t - t0;
  if (age < 0) return { on: false, s: 1, hit: 0, age };
  const k = clamp(age / dur);
  const fall = lerp(from, 1, ease.inCubic(k));
  const bounce = age > dur ? 1 + 0.05 * Math.exp(-(age - dur) * 15) * Math.cos((age - dur) * 40) : 1;
  return { on: true, s: fall * bounce, hit: age > dur ? Math.exp(-(age - dur) * 9) : 0, age };
}

/** evenly spread strike times of a line: character i of `text` between t0 and t1 (spaces share the next letter's instant) */
export function strikeTimes(text: string, t0: number, t1: number): number[] {
  const out: number[] = [], idx: number[] = [];
  for (let i = 0; i < text.length; i++) if (text[i] !== ' ') idx.push(i);
  const m = Math.max(1, idx.length - 1);
  let k = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ') { out.push(t0 + ((t1 - t0) * Math.min(k, m)) / m - 0.001); continue; }
    out.push(t0 + ((t1 - t0) * k) / m); k++;
  }
  return out;
}

export interface TypeOpts { track?: number; align?: 'left' | 'center' | 'right'; caret?: string | null; caretUntil?: number; spot?: string | null; pop?: number; alpha?: number; caretSteady?: boolean; colorOf?: (i: number, ch: string) => string }
/**
 * One typed line, per letter: a letter is struck at times[i] with a scale overshoot and a drop from above, a hard offset copy in the spot colour sits behind it, a block caret follows the last letter.
 * (x, y) = left (or centre / right) of the full line and its baseline. Returns how many characters are struck, the line's left edge and its width.
 */
export function typedLine(c: Ctx, text: string, x: number, y: number, size: number, fam: string, col: string, times: number[], t: number, o: TypeOpts = {}) {
  const L = lay(text, fam, size, o.track ?? 0);
  const x0 = o.align === 'center' ? x - L.width / 2 : o.align === 'right' ? x - L.width : x;
  const ch = capH(fam, size), pop = o.pop ?? 0.1;
  let n = 0, tLast = -1e9;
  c.save();
  c.font = font(fam, size); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  for (let i = 0; i < L.glyphs.length; i++) {
    const g = L.glyphs[i]!, ti = times[i] ?? 1e9, age = t - ti;
    if (age < 0) continue;
    n = i + 1; if (g.ch !== ' ') tLast = ti;
    if (g.ch === ' ') continue;
    const k = clamp(age / pop), e = ease.outBack(k, 2.0);
    const sc = lerp(1.3, 1, e), drop = -(1 - ease.outCubic(k)) * size * 0.1;
    const a = clamp(age / 0.03) * (o.alpha ?? 1), col2 = o.colorOf ? o.colorOf(i, g.ch) : col;
    c.save();
    c.translate(x0 + g.x + g.w / 2, y - ch / 2 + drop); c.scale(sc, sc);
    if (o.spot) { c.globalAlpha = a; c.fillStyle = o.spot; c.fillText(g.ch, -g.w / 2 + size * 0.045, ch / 2 + size * 0.05); }
    c.globalAlpha = a; c.fillStyle = col2; c.fillText(g.ch, -g.w / 2, ch / 2);
    c.restore();
  }
  if (o.caret) {
    const live = n < L.glyphs.length || t < (o.caretUntil ?? tLast + 0.9);
    if (live && (o.caretSteady || n < L.glyphs.length || Math.floor(t * 3.2) % 2 === 0)) {
      const cx = n === 0 ? x0 : x0 + (L.glyphs[n - 1]!.x + L.glyphs[n - 1]!.w) + (o.track ?? 0);
      c.fillStyle = o.caret; c.fillRect(cx + size * 0.04, y - ch, size * 0.2, ch * 1.02);
    }
  }
  c.restore();
  return { n, x0, width: L.width };
}

// ------------------------------------------------------------------ the marker
export function polylen(pts: Pt[]) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]); return L; }
/** a hand-drawn ring around an ellipse (about 1.1 turns, a spiral that overshoots its start, wobbling radius) */
export function ringPts(cx: number, cy: number, rx: number, ry: number, seed = 1, a0 = -2.2, turns = 1.12): Pt[] {
  const out: Pt[] = [], n = 90;
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = a0 + u * TAU * turns, w = 1 + 0.035 * Math.sin(u * 17 + seed) + 0.03 * noise1(u * 6, seed) + 0.05 * u;
    out.push([cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w * (1 + 0.02 * Math.sin(u * 9))]);
  }
  return out;
}
/** a scribbled strike: `passes` zig-zags along a line */
export function strikePts(x0: number, y0: number, x1: number, y1: number, passes = 2, seed = 1): Pt[] {
  const out: Pt[] = [], L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
  const per = 14;
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i <= per; i++) {
      const u = i / per, uu = p % 2 ? 1 - u : u, j = (hash(i, p, seed) - 0.5) * 8 + (p ? 8 : -4);
      out.push([x0 + (x1 - x0) * uu + nx * j, y0 + (y1 - y0) * uu + ny * j]);
    }
  }
  return out;
}
/** stroke the first `p` (0..1) of a polyline: a felt-tip marker, round caps, a bone core so it reads on any colour */
export function marker(c: Ctx, pts: Pt[], p: number, col: string, lw = 11, o: { core?: string | null; a?: number } = {}) {
  if (p <= 0 || pts.length < 2) return;
  const total = polylen(pts) * clamp(p);
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (o.a !== undefined) c.globalAlpha *= o.a;
  c.beginPath(); c.moveTo(pts[0]![0], pts[0]![1]);
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (acc + L >= total) { const f = (total - acc) / Math.max(1e-6, L); c.lineTo(lerp(a[0], b[0], f), lerp(a[1], b[1], f)); break; }
    c.lineTo(b[0], b[1]); acc += L;
  }
  c.strokeStyle = col; c.lineWidth = lw; c.stroke();
  if (o.core !== null) { c.strokeStyle = o.core ?? 'rgba(255,255,255,0.28)'; c.lineWidth = lw * 0.28; c.stroke(); }
  c.restore();
}

// ------------------------------------------------------------------ the ground grid of the viewport, in the iso camera of the part
export function drawGrid(c: Ctx, cam: Cam, S: Scheme, a = 1, o: { half?: number; step?: number; fade?: number; minor?: boolean } = {}) {
  const pj = makeProj(cam), half = o.half ?? 140, step = o.step ?? 10;
  c.save(); c.lineCap = 'butt';
  const n = Math.round(half / step);
  for (let i = -n; i <= n; i++) {
    const v = i * step, maj = !o.minor && i % 5 === 0, fade = 1 - Math.pow(Math.abs(i) / (n + 0.5), 2.2);
    c.strokeStyle = maj ? S.gridMaj : S.grid; c.lineWidth = maj ? 2.2 : 1.4; c.globalAlpha = a * (o.fade ?? 1) * (maj ? 0.95 : 0.8) * Math.max(0, fade);
    let p0 = pj.P(v, -half, 0), p1 = pj.P(v, half, 0);
    c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
    p0 = pj.P(-half, v, 0); p1 = pj.P(half, v, 0);
    c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
  }
  c.restore();
  return pj;
}

export { INK, BONE, YEL, RED };
