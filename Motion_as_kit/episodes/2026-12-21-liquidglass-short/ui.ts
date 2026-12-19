// Small drawing and timing helpers for the Liquid Glass Short (own code). Everything is a pure function of time.
import { F, font, measure } from '@engine/type';
import { clamp, ease, lerp, TAU, keys, type Key, hash } from '@engine/util';
import { hexToLinear } from '@engine/util';
import type { RGB } from '@ep/glassfx';

export { clamp, ease, lerp, TAU, keys, hash };
export type C = CanvasRenderingContext2D;
export type { Key, RGB };

export const UI = F.archivo(100, 700), UIM = F.archivo(100, 500), UIB = F.archivo(100, 800), UIX = F.archivo(100, 900), WIDE = F.archivo(125, 900), MONO = F.mono(500), MONOB = F.mono(600);
export const L = (hex: string): RGB => hexToLinear(hex);

/** smoothstep of t between a and b */
export const sstep = (t: number, a: number, b: number) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
/** 0 before a, 1 after b, eased */
export const pr = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
export const io = (x: number) => ease.inOutCubic(clamp(x));
export const mixN = (a: number, b: number, k: number) => a + (b - a) * k;
/** a damped spring step response that starts at t0 (0 -> 1 with overshoot) */
export function spring(t: number, t0: number, freq = 3.2, damp = 0.5) {
  const u = t - t0;
  if (u <= 0) return 0;
  const w = TAU * freq, z = Math.min(damp, 0.99);
  return 1 - Math.exp(-z * w * u) * (Math.cos(w * Math.sqrt(1 - z * z) * u) + (z / Math.sqrt(1 - z * z)) * Math.sin(w * Math.sqrt(1 - z * z) * u));
}
/** 1 at t0 decaying with half-life hl */
export const pulse = (t: number, t0: number, hl = 0.12) => (t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl));
/** a bump that rises over [a,b] and falls over [b,c] */
export const bump = (t: number, a: number, b: number, c: number) => sstep(t, a, b) * (1 - sstep(t, b, c));

export function rr(c: C, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }
export function rgba(hex: string, a = 1) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** letters of `s` that have arrived by `age` s, each rising in over `fade` s (0.2 unless given; age < 0: nothing) */
export function typeIn(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, age: number, per = 0.035, align: 'left' | 'center' | 'right' = 'left', fade = 0.2) {
  c.font = font(fam, size); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const w = measure(s, fam, size);
  let px = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  for (let i = 0; i < s.length; i++) {
    const k = clamp((age - i * per) / fade);
    const adv = measure(s.slice(0, i + 1), fam, size) - measure(s.slice(0, i), fam, size);
    if (k > 0) { c.save(); c.globalAlpha *= k; c.fillStyle = col; c.fillText(s[i]!, px, y + (1 - ease.outCubic(k)) * size * 0.35); c.restore(); }
    px += adv;
  }
  return w;
}
export function arrowIcon(c: C, x: number, y: number, r: number, col: string, lw = 5) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x + r * 0.35, y - r * 0.65); c.lineTo(x + r, y); c.lineTo(x + r * 0.35, y + r * 0.65); c.stroke(); c.restore();
}
export function chevron(c: C, x: number, y: number, r: number, col: string, lw = 5) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - r * 0.45, y - r); c.lineTo(x + r * 0.45, y); c.lineTo(x - r * 0.45, y + r); c.stroke(); c.restore();
}
/** a check that draws itself in (k 0..1) */
export function checkIcon(c: C, x: number, y: number, r: number, col: string, k: number, lw = 6) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  const a: [number, number] = [x - r, y + r * 0.05], b: [number, number] = [x - r * 0.3, y + r * 0.7], d: [number, number] = [x + r, y - r * 0.6];
  c.beginPath(); c.moveTo(a[0], a[1]);
  const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(d[0] - b[0], d[1] - b[1]), tot = (l1 + l2) * clamp(k);
  if (tot <= l1) c.lineTo(a[0] + (b[0] - a[0]) * tot / l1, a[1] + (b[1] - a[1]) * tot / l1);
  else { c.lineTo(b[0], b[1]); const u = (tot - l1) / l2; c.lineTo(b[0] + (d[0] - b[0]) * u, b[1] + (d[1] - b[1]) * u); }
  c.stroke(); c.restore();
}
export function spinner(c: C, x: number, y: number, r: number, col: string, t: number, lw = 5) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const a = t * 7 + (i / 10) * TAU;
    c.globalAlpha = 0.15 + 0.85 * (i / 10);
    c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke();
  }
  c.restore();
}
/** the pointer arrow with its tip at (x, y) */
export function pointer(c: C, x: number, y: number, s: number, press = 0, alpha = 1) {
  if (alpha <= 0) return;
  c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.scale(s * (1 - 0.12 * press), s * (1 - 0.12 * press));
  c.fillStyle = '#FFFFFF'; c.strokeStyle = '#0E0F24'; c.lineWidth = 3; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 52); c.lineTo(13, 40); c.lineTo(23, 61); c.lineTo(32, 57); c.lineTo(22, 36); c.lineTo(40, 36); c.closePath();
  c.shadowColor = 'rgba(5,5,40,0.45)'; c.shadowBlur = 14; c.shadowOffsetY = 5;
  c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0; c.stroke();
  c.restore();
}
