// The TableTop Beamer Short, look "the projector's-eye view" (theme `arcana`): constants, the table's geometry, the camera and small helpers
// shared by the tb_* modules. Everything here is a pure function of its arguments (no state between frames).
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU, noise1, noise2, fbm2, keys, frameIdx, mulberry32, type Key } from '@engine/util';
import { rr, rgb, mix, lin, pr, ob, punch, win, lab } from '@kit/_ui';

export { F, font, measure, clamp, ease, hash, lerp, TAU, noise1, noise2, fbm2, keys, frameIdx, mulberry32, rr, rgb, mix, lin, pr, ob, punch, win, lab };
export type { Key };

// ---- the palette (theme arcana, palette.ts) and the colours of the projected content
export const INK = '#020207', INK2 = '#0B0A1C', GRAPH = '#3A3560', ASH = '#A29DCB', BONE = '#F2EEFF';
export const VIOLET = '#8B5CFF', LILAC = '#C9B6FF', INDIGO = '#4B22C9', CYAN = '#27F1FF';
export const FIRE = '#FF6A12', FIRE2 = '#FFA21F', GOLD = '#FFD45C', HOT = '#FFF6D6';
export const ICE = '#D6F7FF', ICE2 = '#6FD4F5', ICE3 = '#2F8FD8';
export const WATER = '#2D86F0', WATER2 = '#62C4FF', WATER3 = '#0B3C9A';

// ---- type
export const CAPF = F.archivo(112, 900);          // captions: wide heavy caps
export const TITF = F.archivo(125, 900);          // the title
export const TAGF = F.archivo(100, 800);          // tags and labels
export const NUMF = F.archivo(112, 800);

// ---- the table (px). One inch is 36 px: the 1-inch grid, the radius circle (6 in) and the ruler (12 in) use it.
export const TW = 836, TH = 1180;
export const SCX = 482, SCY = 766;                 // where the table's centre sits on screen at zoom 1 (x 64..900, y 176..1356)
export const INCH = 36;
export const E_LIGHT = { x: TW / 2, y: -560 };     // the ceiling projector over the table's far edge: shadows fall away from it

export interface Cam { s: number; cx: number; cy: number; dx: number; dy: number }
/** extra drift per px of height (the parallax of tall things against the ground) and extra scale per px of height when the camera pushes in */
const PAR = 0.018, ZP = 0.0016;
/** table px -> screen px for something lying on the table (z = 0) or standing on it with its top z px above it */
export function sx(cam: Cam, x: number, z = 0) { return SCX + (x - cam.cx) * cam.s + cam.dx * (1 + z * PAR) + (x - cam.cx) * (cam.s - 1) * z * ZP; }
export function sy(cam: Cam, y: number, z = 0) { return SCY + (y - cam.cy) * cam.s + cam.dy * (1 + z * PAR) + (y - cam.cy) * (cam.s - 1) * z * ZP; }
/** screen px -> table px (ground) */
export function tx(cam: Cam, X: number) { return (X - SCX - cam.dx) / cam.s + cam.cx; }
export function ty(cam: Cam, Y: number) { return (Y - SCY - cam.dy) / cam.s + cam.cy; }

/** the direction a shadow falls at table point (x, y): away from the projector */
export function shadowDir(x: number, y: number): [number, number] {
  const dx = x - E_LIGHT.x, dy = y - E_LIGHT.y, l = Math.hypot(dx, dy);
  return [dx / l, dy / l];
}

// ---- the alignment of the projected image to the table (the calibration the first beat snaps). image coords q (0..TW, 0..TH) <-> table coords w.
export interface Align { k: number; rot: number; ox: number; oy: number }
export const ALIGNED: Align = { k: 0, rot: 0, ox: 0, oy: 0 };
/** image point -> table point (the same maths as the table shader, inverted) */
export function imgToTable(a: Align, qx: number, qy: number): [number, number] {
  const c0x = TW / 2, c0y = TH / 2;
  const dy = qy - c0y, ks = 1 + a.k * (dy / TH);
  const dx = (qx - c0x) * ks;
  const cr = Math.cos(a.rot), sr = Math.sin(a.rot);
  return [c0x + a.ox + cr * dx - sr * dy, c0y + a.oy + sr * dx + cr * dy];
}

// ---- polylines
export type P = [number, number];
export function catmull(pts: P[], n = 12): P[] {
  const out: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}
export function lengths(ps: P[]) {
  const L = new Float64Array(ps.length);
  for (let i = 1; i < ps.length; i++) L[i] = L[i - 1]! + Math.hypot(ps[i]![0] - ps[i - 1]![0], ps[i]![1] - ps[i - 1]![1]);
  return L;
}
/** the point at arc length s along a polyline, with its direction */
export function at(ps: P[], L: Float64Array, s: number): { x: number; y: number; a: number } {
  const n = ps.length;
  s = clamp(s, 0, L[n - 1]!);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m]! < s) lo = m; else hi = m; }
  const a = ps[lo]!, b = ps[hi]!, seg = L[hi]! - L[lo]!, u = seg > 0 ? (s - L[lo]!) / seg : 0;
  return { x: lerp(a[0], b[0], u), y: lerp(a[1], b[1], u), a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
export class Path {
  pts: P[]; L: Float64Array; len: number;
  constructor(ctrl: P[], n = 14) { this.pts = catmull(ctrl, n); this.L = lengths(this.pts); this.len = this.L[this.L.length - 1]!; }
  /** position at 0..1 */
  p(u: number) { return at(this.pts, this.L, clamp(u) * this.len); }
  /** the polyline up to u (for drawing a stroke as it grows) */
  upTo(u: number): P[] {
    const s = clamp(u) * this.len, out: P[] = [];
    for (let i = 0; i < this.pts.length; i++) { if (this.L[i]! <= s) out.push(this.pts[i]!); else break; }
    const e = this.p(u); out.push([e.x, e.y]);
    return out;
  }
}

/** 0..1 smooth progress of t through [a, b] with an easing */
export const prog = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
/** a bump that rises over `fi` from a and falls over `fo` ending at b */
export const bump = (t: number, a: number, b: number, fi = 0.15, fo = 0.2) => clamp((t - a) / fi) * clamp((b - t) / fo);
/** linear RGB (for LineBatch) of a hex colour at intensity k (k > 1 blooms) */
export const L = (hex: string, k = 1) => lin(hex, k);
