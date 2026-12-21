// The Ladybird Short's look, theme `brutal`: a BRUTALIST POSTER. Raw concrete slabs (a pre-baked noise texture, board seams, tie holes), black rules,
// huge heavy grotesque type, hazard tape, hand-ringed numbers and rubber stamps. Flat 2D only; every helper is a pure function of its arguments.
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU, noise1, keys, springStep, pulse, smoothstep } from '@engine/util';
import { rr, rgb, mix, pr, ob, punch, win, tag, lock } from '@kit/_ui';

export { F, font, measure, clamp, ease, hash, lerp, TAU, noise1, keys, springStep, pulse, smoothstep, rr, rgb, mix, pr, ob, punch, win, tag, lock };
export type C = CanvasRenderingContext2D;

// ---- the palette: the theme's own slots (palette.ts `brutal`) plus a concrete family stepped between them
export const INK = '#0E0E0D', INK2 = '#1A1A18', GRAPH = '#4A4944', ASH = '#A29E94', BONE = '#E8E4D8';
export const ORANGE = '#FF5A1F', AMBER = '#FFC21A', RED = '#E5251B', ACID = '#D4FF3A';
export const C0 = '#D0CCC0', C1 = '#B4B0A5', C2 = '#97938A', C3 = '#74716A', C4 = '#55534D', C5 = '#33322F';

// ---- type: Archivo Black in its narrow, regular and wide cuts, Plex Mono for the small labels
export const H62 = F.archivo(62, 900), H75 = F.archivo(75, 900), H100 = F.archivo(100, 900), H125 = F.archivo(125, 900);
export const MONO = F.mono(600), MONOB = F.mono(700);

export const W = 1080, H = 1920;
export const CX = 480;                                // the centre of the content (YouTube covers the right 14 %)
export const BAND_Y0 = 1100, BAND_Y1 = 1500;          // the black caption band; everything above it is the panel

/** plain text on the baseline, with optional letter-spacing, alignment and alpha */
export function T(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, o: { align?: CanvasTextAlign; sp?: number; a?: number } = {}) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic';
  c.letterSpacing = `${o.sp ?? 0}px`;
  const pa = c.globalAlpha;
  if (o.a !== undefined) c.globalAlpha = pa * o.a;
  c.fillText(s, x, y);
  c.globalAlpha = pa; c.letterSpacing = '0px'; c.textAlign = 'left';
}
/** width of letter-spaced text */
export const wid = (s: string, fam: string, size: number, sp = 0) => measure(s, fam, size, sp);
/** the largest size (<= max) at which every string fits maxW */
export function fit(strs: string[], fam: string, maxW: number, max: number, sp = 0) {
  let k = max;
  for (const s of strs) { const w = measure(s, fam, 100, sp * 100 / max); k = Math.min(k, (100 * maxW) / Math.max(1, w)); }
  return k;
}

// ---- cheap deterministic noise (integer hash, no allocation): the texture is baked once
const ih = (x: number, y: number, s: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const vn = (x: number, y: number, s: number) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = ih(ix, iy, s), b = ih(ix + 1, iy, s), c = ih(ix, iy + 1, s), d = ih(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

export const TEX_W = 1240, TEX_H = 2160;              // 1 texture px = 1 logical px: a 1080x1920 frame reads (0..1080, 0..1920) + an offset of up to (160, 240)
/**
 * The concrete: blotches, mottling, horizontal board streaks, pores and flecks, baked into one RGBA overlay (black where the concrete is darker than
 * average, white where it is lighter, transparent in between) that lies on any slab colour.
 */
export function bakeConcrete(seed = 11): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = TEX_W; cv.height = TEX_H;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(TEX_W, TEX_H), d = img.data;
  for (let y = 0; y < TEX_H; y++) {
    for (let x = 0; x < TEX_W; x++) {
      let v = 0.5;
      v += 0.30 * (vn(x / 220, y / 220, seed) - 0.5);
      v += 0.22 * (vn(x / 76, y / 76, seed + 1) - 0.5);
      v += 0.15 * (vn(x / 24, y / 24, seed + 2) - 0.5);
      v += 0.09 * (vn(x / 6.8, y / 6.8, seed + 3) - 0.5);
      v += 0.05 * (vn(x / 2.6, y / 2.6, seed + 5) - 0.5);                // the 1:1 grain of the surface
      v += 0.10 * (vn(x / 600, y / 14, seed + 4) - 0.5);
      const p = ih(x >> 1, y >> 1, seed + 9);                              // pores and flecks are 2 px specks
      if (p > 0.9972) v -= 0.30 + 0.35 * ih(x >> 1, y >> 1, seed + 10);   // pores
      else if (p < 0.0015) v += 0.22;                                    // flecks of aggregate
      const k = v - 0.5, i = (y * TEX_W + x) * 4;
      if (k < 0) { d[i] = 6; d[i + 1] = 6; d[i + 2] = 5; d[i + 3] = Math.min(255, -k * 2.1 * 255); }
      else { d[i] = 250; d[i + 1] = 247; d[i + 2] = 238; d[i + 3] = Math.min(255, k * 1.6 * 255); }
    }
  }
  g.putImageData(img, 0, 0);
  return cv;
}

/** lay the concrete over the rect (x, y, w, h); (ox, oy) pick which part of the baked texture (0..80, 0..120 logical px, drawn at twice that) */
export function concrete(c: C, tex: HTMLCanvasElement, x: number, y: number, w: number, h: number, alpha = 1, ox = 0, oy = 0) {
  const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
  if (x1 <= x0 || y1 <= y0) return;
  c.save(); c.globalAlpha *= alpha;
  c.drawImage(tex, x0 + 2 * ox, y0 + 2 * oy, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  c.restore();
}

/** a poured slab: the base colour, the concrete, board seams, tie holes and a lit top edge */
export function slab(c: C, tex: HTMLCanvasElement, x: number, y: number, w: number, h: number, base: string, o: { seed?: number; seams?: boolean; ties?: boolean; edge?: boolean; tex?: number; seamAlpha?: number } = {}) {
  const sd = o.seed ?? 0;
  c.fillStyle = base; c.fillRect(x, y, w, h);
  concrete(c, tex, x, y, w, h, o.tex ?? 0.9, (sd * 23) % 80, (sd * 41) % 120);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  if (o.seams !== false) {
    const sa = o.seamAlpha ?? 1;
    for (let yy = y + 170 + (sd % 3) * 31; yy < y + h; yy += 170) {
      c.fillStyle = `rgba(0,0,0,${0.16 * sa})`; c.fillRect(x, yy, w, 2);
      c.fillStyle = `rgba(255,255,255,${0.10 * sa})`; c.fillRect(x, yy + 2, w, 1.5);
    }
  }
  if (o.ties !== false) {
    for (let yy = y + 85 + (sd % 3) * 31; yy < y + h; yy += 340) {
      for (let xx = x + 60 + (sd % 2) * 40; xx < x + w; xx += 360) {
        c.fillStyle = 'rgba(0,0,0,0.34)'; c.beginPath(); c.arc(xx, yy, 9, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.16)'; c.beginPath(); c.arc(xx + 1.5, yy + 2, 9, 0.15, Math.PI - 0.15); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.16)'; c.stroke();
      }
    }
  }
  if (o.edge !== false) { c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x, y, w, 3); c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x, y + h - 4, w, 4); }
  c.restore();
}

/** a concrete block (a room, a card): hard offset shadow, the slab, a bevel */
export function block(c: C, tex: HTMLCanvasElement, x: number, y: number, w: number, h: number, base: string, o: { shadow?: number; seed?: number; wall?: string; wallW?: number; tex?: number } = {}) {
  const sh = o.shadow ?? 12;
  if (sh > 0) {
    // a soft penumbra round the hard offset shadow (three widening translucent rects: no blur filter, almost free)
    for (let k = 3; k >= 1; k--) { const g = k * 8; c.fillStyle = 'rgba(8,8,7,0.06)'; c.fillRect(x + sh - g, y + sh - g, w + 2 * g, h + 2 * g); }
    c.fillStyle = 'rgba(8,8,7,0.82)'; c.fillRect(x + sh, y + sh, w, h);
  }
  c.fillStyle = base; c.fillRect(x, y, w, h);
  concrete(c, tex, x, y, w, h, o.tex ?? 0.85, ((o.seed ?? 0) * 17) % 80, ((o.seed ?? 0) * 29) % 120);
  c.fillStyle = 'rgba(255,255,255,0.20)'; c.fillRect(x, y, w, 3); c.fillRect(x, y, 3, h);
  c.fillStyle = 'rgba(0,0,0,0.30)'; c.fillRect(x, y + h - 4, w, 4); c.fillRect(x + w - 4, y, 4, h);
  if (o.wall) { c.strokeStyle = o.wall; c.lineWidth = o.wallW ?? 8; c.strokeRect(x + (o.wallW ?? 8) / 2, y + (o.wallW ?? 8) / 2, w - (o.wallW ?? 8), h - (o.wallW ?? 8)); }
}

/** diagonal hazard tape inside a rect; `off` slides the stripes */
export function hazard(c: C, x: number, y: number, w: number, h: number, a: string, b: string, o: { sw?: number; off?: number } = {}) {
  const sw = o.sw ?? 34, off = ((o.off ?? 0) % (2 * sw) + 2 * sw) % (2 * sw);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = a; c.fillRect(x, y, w, h);
  c.fillStyle = b;
  for (let d = -h - 2 * sw; d < w + h; d += 2 * sw) {
    const x0 = x + d + off;
    c.beginPath(); c.moveTo(x0, y + h); c.lineTo(x0 + sw, y + h); c.lineTo(x0 + sw + h, y); c.lineTo(x0 + h, y); c.closePath(); c.fill();
  }
  c.restore();
}

/** hairline grid */
export function grid(c: C, x: number, y: number, w: number, h: number, step: number, col: string) {
  c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath();
  for (let xx = x; xx <= x + w + 0.5; xx += step) { c.moveTo(xx, y); c.lineTo(xx, y + h); }
  for (let yy = y; yy <= y + h + 0.5; yy += step) { c.moveTo(x, yy); c.lineTo(x + w, yy); }
  c.stroke();
}
/** crop / registration marks outside the corners of a rect */
export function crops(c: C, x: number, y: number, w: number, h: number, col: string, len = 34, gap = 12, lw = 3) {
  c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
  for (const [px, py, sx, sy] of [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]] as const) {
    c.moveTo(px + sx * gap, py); c.lineTo(px + sx * (gap + len), py);
    c.moveTo(px, py + sy * gap); c.lineTo(px, py + sy * (gap + len));
  }
  c.stroke();
}
/** a plus-shaped registration mark */
export function reg(c: C, x: number, y: number, r: number, col: string, lw = 3) {
  c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
  c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); c.stroke();
  c.beginPath(); c.arc(x, y, r * 0.55, 0, TAU); c.stroke();
}

/** a keyword pill / label chip with square-ish corners; returns its width */
export function chip(c: C, s: string, x: number, y: number, size: number, fill: string, col: string, o: { fam?: string; sp?: number; padX?: number; h?: number; r?: number; line?: string; a?: number; align?: 'left' | 'center'; sc?: number } = {}) {
  const fam = o.fam ?? MONOB, sp = o.sp ?? size * 0.08, padX = o.padX ?? size * 0.55, h = o.h ?? size * 1.7;
  const w = wid(s, fam, size, sp) + 2 * padX;
  const x0 = o.align === 'center' ? x - w / 2 : x;
  c.save();
  if (o.a !== undefined) c.globalAlpha *= o.a;
  if (o.sc !== undefined && o.sc !== 1) { c.translate(x0 + w / 2, y); c.scale(o.sc, o.sc); c.translate(-(x0 + w / 2), -y); }
  rr(c, x0, y - h / 2, w, h, o.r ?? 6);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (o.line) { c.lineWidth = 3; c.strokeStyle = o.line; c.stroke(); }
  T(c, s, x0 + padX, y + size * 0.34, size, fam, col, { sp });
  c.restore();
  return w;
}

/** a hand-drawn marker ring round (cx, cy): drawn from angle a0 over p (0..1) of a turn and a bit, wobbling a little */
export function ring(c: C, cx: number, cy: number, rx: number, ry: number, p: number, col: string, lw = 9, seed = 1, a0 = -2.4) {
  if (p <= 0) return;
  const n = 64, turn = TAU * 1.06 * clamp(p);
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = a0 + turn * u;
    const wob = 1 + 0.035 * noise1(a * 1.7 + seed * 5, seed) + 0.05 * (u > 0.9 ? (u - 0.9) * 3 : 0);
    const x = cx + Math.cos(a) * rx * wob * (1 + 0.04 * u), y = cy + Math.sin(a) * ry * wob * (1 + 0.04 * u);
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.stroke(); c.restore();
}

// ---- stamps: the ink is eroded with the concrete so it looks pressed
let scratch: HTMLCanvasElement | null = null;
/**
 * A rubber stamp slamming at t0: the text in a double frame, rotated, scaling in from big with a tiny overshoot, eroded by the texture.
 * (cx, cy) is its centre; returns the 0..1 landing progress.
 */
export function stamp(c: C, tex: HTMLCanvasElement, s: string, cx: number, cy: number, size: number, col: string, t: number, t0: number, o: { rot?: number; fam?: string; fill?: string; padX?: number; padY?: number; sp?: number; seed?: number; dur?: number } = {}) {
  const dur = o.dur ?? 0.13, k = clamp((t - t0) / dur);
  if (t < t0) return 0;
  const fam = o.fam ?? H75, sp = o.sp ?? size * 0.04, padX = o.padX ?? size * 0.42, padY = o.padY ?? size * 0.28;
  const tw = wid(s, fam, size, sp), bw = tw + 2 * padX, bh = size * 0.78 + 2 * padY;
  const SW = Math.ceil(bw + 40), SH = Math.ceil(bh + 40);
  if (!scratch) { scratch = document.createElement('canvas'); scratch.width = 1000; scratch.height = 420; }
  const g = scratch.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, scratch.width, scratch.height); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  const ox = SW / 2, oy = SH / 2;
  if (o.fill) { g.fillStyle = o.fill; g.fillRect(ox - bw / 2, oy - bh / 2, bw, bh); }
  g.strokeStyle = col; g.lineWidth = Math.max(5, size * 0.09); g.strokeRect(ox - bw / 2, oy - bh / 2, bw, bh);
  g.lineWidth = Math.max(2, size * 0.035); g.strokeRect(ox - bw / 2 + size * 0.15, oy - bh / 2 + size * 0.15, bw - size * 0.3, bh - size * 0.3);
  g.font = font(fam, size); g.letterSpacing = `${sp}px`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = o.fill ? (col === BONE ? INK : BONE) : col;
  g.fillText(s, ox + sp / 2, oy + size * 0.29);
  g.letterSpacing = '0px';
  const sd = o.seed ?? 3;
  g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.9;
  g.drawImage(tex, 40 + (sd * 37) % 200, 60 + (sd * 53) % 300, SW / 2, SH / 2, 0, 0, SW, SH);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const sc = 1 + 0.9 * Math.pow(1 - ease.outCubic(k), 1.6) + (t > t0 + dur ? 0.05 * Math.pow(0.5, (t - t0 - dur) / 0.06) : 0);
  c.save(); c.translate(cx, cy); c.rotate(o.rot ?? -0.1); c.scale(sc, sc); c.globalAlpha *= clamp(k * 3);
  c.drawImage(scratch, 0, 0, SW, SH, -SW / 2, -SH / 2, SW, SH);
  c.restore();
  return k;
}

/** word-synchronous typing: how many characters of each word are out at t (words: their start / end times) */
export function typedChars(t: number, ws: { start: number; end: number }[], lens: number[], lead = 0.04) {
  return ws.map((w, i) => Math.ceil(clamp((t - (w.start - lead)) / Math.max(0.1, w.end - w.start - lead)) * lens[i]! - 1e-6));
}

export const fq = (t: number) => Math.round(t * 30) / 30;
