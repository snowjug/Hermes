// Small drawing and timing helpers shared by the 2026-12 plates. Colour-agnostic: every colour and font is passed in.
import { font, measure } from '../engine/type';
import { clamp, ease, hash, lerp, TAU } from '../engine/util';
import type { LineBatch } from '../engine/lines';

export { clamp, ease, hash, lerp, TAU };

/** ease.outBack of a 0..1 progress (a pop with overshoot). */
export const ob = (x: number) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x)));
/** 0 before a, 1 after b, eased in between. */
export const pr = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
/** A scale that kicks to 1 + amt at t0 and settles (for numbers that land). */
export const punch = (t: number, t0: number, amt = 0.12, hl = 0.09) => (t > t0 ? 1 + amt * Math.pow(0.5, (t - t0) / hl) : 1);
/** A 0..1 window: rises over `fi` from a, falls over `fo` ending at b. */
export const win = (t: number, a: number, b: number, fi = 0.2, fo = 0.2) => clamp((t - a) / fi) * clamp((b - t) / fo);
/** '#RRGGBB' with alpha as an rgba() string. */
export function rgb(hex: string, a = 1) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
/** Blend two '#RRGGBB' colours (k = 0 is a) into an rgba() string. */
export function mix(a: string, b: string, k: number, al = 1) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), c = clamp(k);
  const ch = (s: number) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, c));
  return `rgba(${ch(16)},${ch(8)},${ch(0)},${al})`;
}
/** '#RRGGBB' to linear-ish float triplet in sRGB 0..1 scaled by `s` (for LineBatch colours that skip the sRGB decode). */
export function lin(hex: string, s = 1): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => { const c = v / 255; return (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)) * s; };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/** Plain text at (x, y) on the baseline. */
export function txt(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left') {
  ctx.font = font(fam, size); ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
  ctx.textAlign = 'left';
}

/** Letter-spaced text (caps labels). Returns the width. */
export function lab(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fam: string, col: string, o: { align?: CanvasTextAlign; sp?: number; a?: number } = {}) {
  const sp = o.sp ?? size * 0.14;
  ctx.font = font(fam, size); ctx.letterSpacing = `${sp}px`;
  ctx.fillStyle = col; ctx.textAlign = o.align ?? 'left'; ctx.textBaseline = 'alphabetic';
  const prev = ctx.globalAlpha;
  if (o.a !== undefined) ctx.globalAlpha = prev * o.a;
  const w = measure(s, fam, size, sp);
  const dx = o.align === 'center' ? sp / 2 : o.align === 'right' ? sp : 0;
  ctx.fillText(s, x + dx, y);
  ctx.globalAlpha = prev;
  ctx.letterSpacing = '0px'; ctx.textAlign = 'left';
  return w;
}

/** A number rolling from a to b between t0 and t1 (eased), formatted with `fmt`. */
export function roll(t: number, t0: number, t1: number, a: number, b: number, fmt: (v: number) => string, fn: (x: number) => number = ease.outCubic) {
  return fmt(lerp(a, b, fn(clamp((t - t0) / (t1 - t0)))));
}
/** 1234 -> '1,234'. */
export const thousands = (n: number) => Math.round(n).toLocaleString('en-US');

/** Mono text typed in from t0 over dur; returns the number of characters shown. */
export function typeText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fam: string, col: string, t: number, t0: number, dur: number, caret?: string) {
  if (t < t0) return 0;
  const n = Math.min(s.length, Math.ceil(s.length * clamp((t - t0) / dur) - 1e-6));
  ctx.font = font(fam, size); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const shown = s.slice(0, n);
  ctx.fillStyle = col; ctx.fillText(shown, x, y);
  if (caret && (n < s.length || Math.floor(t * 3.2) % 2 === 0)) { ctx.fillStyle = caret; ctx.fillRect(x + measure(shown, fam, size) + 3, y - size * 0.78, size * 0.52, size * 0.92); }
  return n;
}

/** A check mark centred at (x, y), half-width r. */
export function check(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, lw = 5) {
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x - r * 0.3, y + r * 0.7); ctx.lineTo(x + r, y - r * 0.7); ctx.stroke(); ctx.restore();
}
/** A cross centred at (x, y), half-width r. */
export function cross(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, lw = 5) {
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke(); ctx.restore();
}
/** A five-point star centred at (x, y), outer radius r. */
export function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  ctx.save(); ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.42 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
/** A padlock centred at (x, y), body width w. */
export function lock(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, col: string, hole: string) {
  ctx.save(); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = w * 0.13; ctx.lineCap = 'round';
  rr(ctx, x - w / 2, y - w * 0.1, w, w * 0.78, w * 0.12); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - w * 0.1, w * 0.3, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = hole; ctx.beginPath(); ctx.arc(x, y + w * 0.26, w * 0.08, 0, TAU); ctx.fill();
  ctx.restore();
}
/** A mouse pointer (arrow) with its tip at (x, y). */
export function pointer(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, fill = '#FFFFFF', line = '#111111', press = 0) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * (1 - 0.12 * press), s * (1 - 0.12 * press));
  ctx.fillStyle = fill; ctx.strokeStyle = line; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 52); ctx.lineTo(13, 40); ctx.lineTo(23, 61); ctx.lineTo(32, 57); ctx.lineTo(22, 36); ctx.lineTo(40, 36); ctx.closePath();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.stroke();
  ctx.restore();
}
/** A thin diagonal hatch inside a rect. */
export function hatch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, gap = 16, lw = 2) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
  for (let d = -h; d < w; d += gap) { ctx.moveTo(x + d, y + h); ctx.lineTo(x + d + h, y); }
  ctx.stroke(); ctx.restore();
}
/** A pill tag centred at (cx, cy). Returns its width. */
export function tag(ctx: CanvasRenderingContext2D, s: string, cx: number, cy: number, fam: string, o: { size?: number; col?: string; fill?: string; line?: string; padX?: number; sp?: number; a?: number; s?: number; rot?: number; lw?: number } = {}) {
  const size = o.size ?? 28, sp = o.sp ?? size * 0.12;
  const tw = measure(s, fam, size, sp), padX = o.padX ?? size * 0.7, h = size * 1.9, w = tw + 2 * padX;
  ctx.save();
  ctx.translate(cx, cy); if (o.rot) ctx.rotate(o.rot); if (o.s !== undefined) ctx.scale(o.s, o.s);
  if (o.a !== undefined) ctx.globalAlpha *= o.a;
  rr(ctx, -w / 2, -h / 2, w, h, h / 2);
  if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
  if (o.line) { ctx.lineWidth = o.lw ?? 2.5; ctx.strokeStyle = o.line; ctx.stroke(); }
  lab(ctx, s, 0, size * 0.34, size, fam, o.col ?? '#FFFFFF', { align: 'center', sp });
  ctx.restore();
  return w;
}

/** A burst of additive sparks at screen (x, y) from time tb. col is linear RGB. */
export function sparks(X: LineBatch, t: number, tb: number, x: number, y: number, col: [number, number, number], o: { n?: number; seed?: number; spread?: number; boost?: number; fall?: number } = {}) {
  const age = t - tb, n = o.n ?? 40, seed = o.seed ?? 1, spread = o.spread ?? 1, I = o.boost ?? 2.4, g = o.fall ?? 360;
  if (age < 0 || age > 0.9) return;
  for (let i = 0; i < n; i++) {
    const life = 0.28 + 0.42 * hash(i, 31, seed);
    if (age > life) continue;
    const an = hash(i, 33, seed) * TAU, sp = (140 + 600 * hash(i, 34, seed) ** 2) * spread;
    const at = (a: number): [number, number] => [x + Math.cos(an) * sp * a, y + Math.sin(an) * sp * a + g * a * a];
    const [x1, y1] = at(age), [x0, y0] = at(Math.max(0, age - 0.024));
    const k = 1 - age / life;
    X.seg2(x0, y0, x1, y1, 1.5 + 2.2 * k, [col[0] * I * (0.4 + k), col[1] * I * (0.4 + k), col[2] * I * (0.4 + k)], Math.min(1, k * 1.6));
  }
}
