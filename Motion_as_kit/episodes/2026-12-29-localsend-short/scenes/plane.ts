// A folded paper dart in a tiny 3D space, drawn with textured triangles on the 2D canvas. The sheet IS the photo: at fold = 0 it is
// flat (a picture), at fold = 1 it is a dart; the printed side stays outside on the wings, the tucked corners and the keel show the
// white back of the paper. Pure functions of the pose, so every frame (and blur sub-sample) is deterministic.
import { clamp, ease, lerp } from '@engine/util';

export type V3 = [number, number, number];
export interface Pose { x: number; y: number; s: number; fwd: V3; up: V3 }

// vertices: 0 nose, 1 top-left corner, 2 top-right, 3 left tip, 4 right tip, 5 left root, 6 right root, 7 keel
const FLAT: V3[] = [[1, 0, 0], [1, 0.75, 0], [1, -0.75, 0], [-1, 0.75, 0], [-1, -0.75, 0], [-1, 0.12, 0], [-1, -0.12, 0], [-1, 0, 0]];
const DART: V3[] = [[1.3, 0, 0], [0.12, 0.27, 0.06], [0.12, -0.27, 0.06], [-0.9, 0.8, 0.2], [-0.9, -0.8, 0.2], [-1.0, 0.05, 0], [-1.0, -0.05, 0], [-0.86, 0, -0.4]];
const FACES: { v: [number, number, number]; corner?: boolean }[] = [
  { v: [0, 1, 3], corner: true }, { v: [0, 4, 2], corner: true },
  { v: [0, 3, 5] }, { v: [0, 6, 4] }, { v: [0, 5, 7] }, { v: [0, 7, 6] },
];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const LIGHT = norm([-0.35, 0.65, 0.68]);

/** The pose of a plane flying along screen heading `ang` (radians, 0 = right, +PI/2 = up), seen a little from above. */
export function flying(x: number, y: number, s: number, ang: number, bank = 0): Pose {
  bank -= 0.35; // seen more from above: edge-on, the dart read as a needle
  const fwd: V3 = [Math.cos(ang), Math.sin(ang), 0];
  let perp: V3 = [-Math.sin(ang), Math.cos(ang), 0];
  if (perp[1] < 0) perp = [-perp[0], -perp[1], 0];
  const up = norm([perp[0] * (0.62 + bank), perp[1] * (0.62 + bank), 0.78 - bank * 0.5]);
  return { x, y, s, fwd, up };
}
/** The flat photo facing the viewer, upright. */
export const upright = (x: number, y: number, s: number): Pose => ({ x, y, s, fwd: [0, 1, 0], up: [0, 0, 1] });

/** Blend two poses (position, size and axes). */
export function between(a: Pose, b: Pose, k: number): Pose {
  const m = (p: V3, q: V3): V3 => norm([lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)]);
  const fwd = m(a.fwd, b.fwd);
  let up = m(a.up, b.up);
  const d = dot(up, fwd);
  up = norm([up[0] - fwd[0] * d, up[1] - fwd[1] * d, up[2] - fwd[2] * d]);
  return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), s: lerp(a.s, b.s, k), fwd, up };
}

function vertex(i: number, fold: number): V3 {
  const f = ease.inOutCubic(clamp(fold)), a = FLAT[i]!, b = DART[i]!;
  const v: V3 = [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
  if (i === 1 || i === 2) v[2] += Math.sin(Math.PI * f) * 0.55; // the corners fold over the top
  return v;
}

/** A photo-sized canvas: our own illustration (a dog on a jetty at sunset), used on phones, in the plane and in Downloads. */
export function photoCanvas(w = 360, h = 480): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const sky = c.createLinearGradient(0, 0, 0, h * 0.66);
  sky.addColorStop(0, '#4B4E9B'); sky.addColorStop(0.55, '#E9806E'); sky.addColorStop(1, '#FFC879');
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  c.fillStyle = '#FFE8A3'; c.beginPath(); c.arc(w * 0.66, h * 0.42, w * 0.13, 0, Math.PI * 2); c.fill();
  const ridge = (base: number, pts: [number, number][], col: string) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, h * base);
    for (const [x, y] of pts) c.lineTo(w * x, h * y);
    c.lineTo(w, h * base); c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
  };
  ridge(0.56, [[0.14, 0.44], [0.3, 0.55], [0.5, 0.4], [0.68, 0.54], [0.84, 0.47]], '#8B5E8E');
  ridge(0.63, [[0.22, 0.54], [0.42, 0.64], [0.6, 0.56], [0.8, 0.65], [0.92, 0.6]], '#4E3F6B');
  const lake = c.createLinearGradient(0, h * 0.66, 0, h);
  lake.addColorStop(0, '#E08A72'); lake.addColorStop(1, '#3B3566');
  c.fillStyle = lake; c.fillRect(0, h * 0.66, w, h * 0.34);
  c.fillStyle = 'rgba(255,224,160,0.75)';
  for (let i = 0; i < 9; i++) { const y = h * (0.675 + i * 0.032), ww = w * (0.26 - i * 0.022); c.fillRect(w * 0.66 - ww / 2 + (i % 2 ? 8 : -6), y, ww, 4); }
  // the jetty and the dog
  c.fillStyle = '#2A1B2E';
  c.beginPath(); c.moveTo(0, h * 0.86); c.lineTo(w * 0.52, h * 0.84); c.lineTo(w * 0.52, h * 0.89); c.lineTo(0, h * 0.93); c.closePath(); c.fill();
  c.fillRect(w * 0.1, h * 0.9, w * 0.04, h * 0.1); c.fillRect(w * 0.4, h * 0.87, w * 0.04, h * 0.13);
  const dx = w * 0.3, dy = h * 0.85;
  c.beginPath(); c.ellipse(dx, dy - h * 0.07, w * 0.085, h * 0.075, -0.25, 0, Math.PI * 2); c.fill(); // body
  c.beginPath(); c.arc(dx + w * 0.075, dy - h * 0.17, w * 0.065, 0, Math.PI * 2); c.fill(); // head
  c.beginPath(); c.ellipse(dx + w * 0.14, dy - h * 0.163, w * 0.045, w * 0.03, 0.1, 0, Math.PI * 2); c.fill(); // snout
  c.beginPath(); c.ellipse(dx + w * 0.035, dy - h * 0.17, w * 0.025, w * 0.06, 0.5, 0, Math.PI * 2); c.fill(); // ear
  c.fillRect(dx + w * 0.04, dy - h * 0.07, w * 0.035, h * 0.07); // front leg
  c.lineWidth = w * 0.03; c.lineCap = 'round'; c.strokeStyle = '#2A1B2E';
  c.beginPath(); c.moveTo(dx - w * 0.07, dy - h * 0.04); c.quadraticCurveTo(dx - w * 0.17, dy - h * 0.09, dx - w * 0.14, dy - h * 0.14); c.stroke(); // tail
  c.strokeStyle = '#E5484D'; c.lineWidth = w * 0.022; c.beginPath(); c.arc(dx + w * 0.075, dy - h * 0.17, w * 0.066, 0.95, 2.2); c.stroke(); // collar
  return cv;
}

function texTriangle(ctx: CanvasRenderingContext2D, tex: HTMLCanvasElement, uv: [number, number][], p: [number, number][]) {
  const [[u0, v0], [u1, v1], [u2, v2]] = uv as [[number, number], [number, number], [number, number]];
  const [[x0, y0], [x1, y1], [x2, y2]] = p as [[number, number], [number, number], [number, number]];
  const den = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
  if (Math.abs(den) < 1e-6) return;
  const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / den, b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / den;
  const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / den, d = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / den;
  const e = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / den;
  const f = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / den;
  ctx.save(); ctx.clip(); ctx.transform(a, b, c, d, e, f); ctx.drawImage(tex, 0, 0); ctx.restore();
}

function path(ctx: CanvasRenderingContext2D, p: [number, number][], grow = 0) {
  const cx = (p[0]![0] + p[1]![0] + p[2]![0]) / 3, cy = (p[0]![1] + p[1]![1] + p[2]![1]) / 3;
  ctx.beginPath();
  p.forEach(([x, y], i) => {
    const d = Math.hypot(x - cx, y - cy) || 1, gx = x + ((x - cx) / d) * grow, gy = y + ((y - cy) / d) * grow;
    if (i) ctx.lineTo(gx, gy); else ctx.moveTo(gx, gy);
  });
  ctx.closePath();
}

/** Draw the sheet at `fold` (0 photo .. 1 dart) in pose `pose`; `shadow` > 0 casts a soft shadow down and to the right. */
export function dart(ctx: CanvasRenderingContext2D, tex: HTMLCanvasElement, pose: Pose, fold: number, shadow = 0) {
  const left = cross(pose.up, pose.fwd);
  const world = (v: V3): V3 => [
    v[0] * pose.fwd[0] + v[1] * left[0] + v[2] * pose.up[0],
    v[0] * pose.fwd[1] + v[1] * left[1] + v[2] * pose.up[1],
    v[0] * pose.fwd[2] + v[1] * left[2] + v[2] * pose.up[2],
  ];
  const P = FLAT.map((_, i) => world(vertex(i, fold)));
  const screen = (w: V3): [number, number] => { const k = 1 / (1 - w[2] * 0.12); return [pose.x + pose.s * w[0] * k, pose.y - pose.s * w[1] * k]; };
  const uvOf = (i: number): [number, number] => [((0.75 - FLAT[i]![1]) / 1.5) * tex.width, ((1 - FLAT[i]![0]) / 2) * tex.height];
  const flat = fold < 0.02;
  const faces = FACES.map((f) => {
    const [a, b, c] = f.v.map((i) => P[i]!) as [V3, V3, V3];
    let n = norm(cross(sub(b, a), sub(c, a)));
    const front = n[2] >= 0;
    if (!front) n = [-n[0], -n[1], -n[2]];
    const depth = (a[2] + b[2] + c[2]) / 3 + (f.corner ? (pose.up[2] >= 0 ? 0.06 : -0.06) * clamp(fold * 3) : 0);
    return { f, n, front, depth };
  }).sort((x, y) => x.depth - y.depth);
  if (shadow > 0) {
    ctx.save(); ctx.translate(pose.s * 0.28, pose.s * 0.5); ctx.fillStyle = `rgba(20,33,61,${shadow})`;
    for (const { f } of faces) { path(ctx, f.v.map((i) => screen(P[i]!)) as [number, number][], 0.6); ctx.fill(); }
    ctx.restore();
  }
  for (const { f, n, front } of faces) {
    const pts = f.v.map((i) => screen(P[i]!)) as [number, number][];
    path(ctx, pts, 0.8);
    if (front) texTriangle(ctx, tex, f.v.map(uvOf) as [number, number][], pts);
    else { ctx.fillStyle = '#FBF7EE'; ctx.fill(); }
    if (flat) continue;
    const shade = 0.58 + 0.5 * Math.max(0, dot(n, LIGHT));
    path(ctx, pts, 0.4);
    ctx.fillStyle = shade < 1 ? `rgba(20,20,50,${(1 - shade) * 0.75 * clamp(fold * 2)})` : `rgba(255,255,255,${(shade - 1) * 0.9 * clamp(fold * 2)})`;
    ctx.fill();
    path(ctx, pts, 0);
    ctx.strokeStyle = `rgba(20,33,61,${0.22 * clamp(fold * 2)})`; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke();
  }
}
