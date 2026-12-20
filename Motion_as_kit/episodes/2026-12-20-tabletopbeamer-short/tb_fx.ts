// The three live brushes of the RPG mode, redrawn: FIRE (a molten strip with flame tongues and embers), ICE (frost and crystal shards that grow, sparkles) and
// WATER (a blue band with caustics and ripples). Each is a pure function of (stroke progress, time); `c` draws the body, `g` the soft light it throws on the table.
import { Path, clamp, ease, hash, lerp, noise1, frameIdx, TAU, FIRE, FIRE2, GOLD, HOT, ICE, ICE2, ICE3, WATER, WATER2, WATER3, type P } from '@ep/tb_look';
import type { LineBatch } from '@engine/lines';

type Ctx = CanvasRenderingContext2D;
const rgba = (r: number, g: number, b: number, a: number | string) => `rgba(${r},${g},${b},${a})`;

function glowAlong(g: Ctx, path: Path, p: number, rad: number, col: [number, number, number], alpha: number, step = 44) {
  const a = clamp(alpha, 0, 1);
  if (a < 0.003) return;
  const n = Math.max(2, Math.floor((path.len * p) / step));
  for (let i = 0; i <= n; i++) {
    const q = path.p((i / n) * p);
    const gr = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, rad);
    gr.addColorStop(0, rgba(col[0], col[1], col[2], a.toFixed(4))); gr.addColorStop(1, rgba(col[0], col[1], col[2], 0));
    g.fillStyle = gr; g.fillRect(q.x - rad, q.y - rad, rad * 2, rad * 2);
  }
}
function strokeUp(c: Ctx, pts: P[], w: number, style: string) {
  if (pts.length < 2) return;
  c.lineWidth = w; c.strokeStyle = style; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke();
}

// ---------------------------------------------------------------- FIRE
export function fire(c: Ctx, g: Ctx, path: Path, p: number, t: number, k: number, seed = 1) {
  if (p <= 0 || k <= 0) return;
  const pts = path.upTo(p), len = path.len * p, fi = frameIdx(t);
  c.save(); c.globalAlpha = clamp(k);
  strokeUp(c, pts, 60, 'rgba(18,3,0,0.5)');                       // scorched ground
  strokeUp(c, pts, 42, 'rgba(110,14,2,0.85)'); strokeUp(c, pts, 29, 'rgba(206,46,8,0.85)');
  c.globalCompositeOperation = 'lighter';
  // the heat: a few hundred blobs that wander across the strip, white in the middle and red at the edge
  const nb = Math.floor(len / 2.6);
  for (let i = 0; i < nb; i++) {
    const u = ((i + hash(i, seed)) / nb) * p, q = path.p(Math.min(p, u)), nx = -Math.sin(q.a), ny = Math.cos(q.a);
    const off = (noise1(fi * 0.15 + i * 0.41, seed) * 0.9 + 0.7 * (hash(i, 7 + seed) - 0.5)) * 15;
    const r = 5 + 9 * hash(i, 9 + seed) * (0.55 + 0.45 * Math.abs(noise1(fi * 0.21 + i, seed + 3)));
    const hot = 1 - Math.min(1, Math.abs(off) / 17), x = q.x + nx * off, y = q.y + ny * off;
    const gr = c.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba(255, Math.round(120 + 95 * hot), Math.round(20 + 120 * hot * hot), 0.36)); gr.addColorStop(0.55, rgba(255, 78, 8, 0.2)); gr.addColorStop(1, rgba(255, 40, 0, 0));
    c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // flame tongues rising off the strip (up the page), swaying in a breeze, a brighter tongue inside each
  const nt = Math.floor(len / 9);
  for (let i = 0; i < nt; i++) {
    const u = ((i + hash(i, seed) * 0.7) / nt) * p, q = path.p(Math.min(p, u));
    const h = 44 + 96 * hash(i, 4 + seed), fl = 0.6 + 0.4 * (0.5 + 0.5 * noise1(fi * 0.3 + i * 2.3, seed + 5));
    const H = h * fl * (0.55 + 0.45 * Math.min(1, (p - u) * 7 + 0.15)), wd = 7 + 9 * hash(i, 6 + seed);
    for (let layer = 0; layer < 2; layer++) {
      const sc = layer ? 0.52 : 1, HH = H * (layer ? 0.7 : 1), ww = wd * sc, lean = (9 * noise1(fi * 0.18 + i * 1.3, seed + 8) + 6) * (layer ? 0.7 : 1), bx = q.x + (layer ? 1 : 0), by = q.y + 2;
      const gr = c.createLinearGradient(bx, by, bx + lean, by - HH);
      if (layer) { gr.addColorStop(0, rgba(255, 252, 226, 0.9)); gr.addColorStop(0.5, rgba(255, 214, 90, 0.7)); gr.addColorStop(1, rgba(255, 150, 20, 0)); }
      else { gr.addColorStop(0, rgba(255, 190, 70, 0.7)); gr.addColorStop(0.45, rgba(255, 96, 14, 0.5)); gr.addColorStop(1, rgba(190, 20, 0, 0)); }
      c.fillStyle = gr;
      c.beginPath(); c.moveTo(bx - ww, by);
      c.bezierCurveTo(bx - ww * 1.25, by - HH * 0.4, bx + lean * 0.3 - ww * 0.35, by - HH * 0.8, bx + lean, by - HH);
      c.bezierCurveTo(bx + lean * 0.6 + ww * 0.5, by - HH * 0.65, bx + ww * 1.25, by - HH * 0.35, bx + ww, by);
      c.closePath(); c.fill();
    }
  }
  c.restore();
  g.save(); g.globalCompositeOperation = 'lighter';
  glowAlong(g, path, p, 120, [255, 96, 18], 0.30 * k, 40); glowAlong(g, path, p, 200, [255, 60, 10], 0.13 * k, 70);
  g.restore();
}
/** embers: glowing specks that rise off the fire strip and die (additive lines in screen px; `map` = table px -> screen px) */
export function embers(X: LineBatch, path: Path, p: number, t: number, k: number, map: (x: number, y: number) => [number, number], scale: number, seed = 1) {
  if (p <= 0 || k <= 0) return;
  for (let j = 0; j < 46; j++) {
    const ph = ((t * (0.55 + 0.4 * hash(j, seed)) + hash(j, 2 + seed)) % 1 + 1) % 1, u = hash(j, 3 + seed) * p;
    const q = path.p(u), sway = Math.sin(t * 2.2 + j * 1.7) * 9 * ph;
    const [x, y] = map(q.x + sway + 10 * ph, q.y - 14 - ph * (90 + 60 * hash(j, 5)));
    const a = (1 - ph) * (1 - ph) * k, [x2, y2] = map(q.x + sway + 10 * ph - 2, q.y - 14 - ph * (90 + 60 * hash(j, 5)) + 7 + 3 * (1 - ph));
    X.seg2(x, y, x2, y2, (1.6 + 1.8 * hash(j, 8)) * scale, [2.4, 0.9 + 0.7 * (1 - ph), 0.12], a);
  }
}

// ---------------------------------------------------------------- ICE
export function ice(c: Ctx, g: Ctx, path: Path, p: number, t: number, k: number, seed = 2) {
  if (p <= 0 || k <= 0) return;
  const pts = path.upTo(p), len = path.len * p;
  c.save(); c.globalAlpha = clamp(k);
  strokeUp(c, pts, 54, 'rgba(120,200,255,0.20)'); strokeUp(c, pts, 40, 'rgba(190,235,255,0.30)'); strokeUp(c, pts, 24, 'rgba(235,250,255,0.45)');
  // frost: a fur of fine crystals along both edges
  for (let i = 0; i < Math.floor(len / 3.2); i++) {
    const u = (i / Math.floor(len / 3.2)) * p, q = path.p(u), side = hash(i, 1 + seed) < 0.5 ? -1 : 1, off = side * (18 + 12 * hash(i, 2 + seed)), a = q.a + side * (1.1 + 0.9 * hash(i, 3 + seed)), l = 4 + 11 * hash(i, 4 + seed);
    const x = q.x - Math.sin(q.a) * off, y = q.y + Math.cos(q.a) * off;
    c.strokeStyle = rgba(225, 248, 255, 0.35 + 0.4 * hash(i, 5 + seed)); c.lineWidth = 0.9 + hash(i, 6) * 1.1; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  // shards: grow with the stroke (outBack), two-tone facets, a bright spine
  const ns = Math.floor(len / 17);
  for (let i = 0; i < ns; i++) {
    const u = ((i + 0.5) / Math.max(1, Math.floor(path.len / 17))) , grow = ease.outBack(clamp((p - u) / 0.1)) ;
    if (grow <= 0) continue;
    const q = path.p(Math.min(1, u)), side = i % 2 ? -1 : 1, off = side * (6 + 14 * hash(i, 8 + seed));
    const a = q.a + side * (0.9 + 0.7 * hash(i, 9 + seed)) + 0.12 * Math.sin(t * 0.8 + i), L = (26 + 40 * hash(i, 10 + seed)) * grow, w = (6 + 7 * hash(i, 11 + seed)) * Math.min(1, grow);
    const x = q.x - Math.sin(q.a) * off, y = q.y + Math.cos(q.a) * off, ca = Math.cos(a), sa = Math.sin(a);
    const nx = -sa, ny = ca;
    const pt = (d: number, o: number): [number, number] => [x + ca * d + nx * o, y + sa * d + ny * o];
    const A = pt(0, -w * 0.7), B = pt(L * 0.22, -w), C2 = pt(L, 0), D = pt(L * 0.22, w), E2 = pt(0, w * 0.7), M = pt(L * 0.22, 0);
    c.fillStyle = rgba(230, 250, 255, 0.92); c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.lineTo(...C2); c.lineTo(...M); c.closePath(); c.fill();
    c.fillStyle = rgba(96, 196, 245, 0.92); c.beginPath(); c.moveTo(...A); c.lineTo(...M); c.lineTo(...C2); c.lineTo(...D); c.lineTo(...E2); c.closePath(); c.fill();
    c.strokeStyle = rgba(30, 110, 190, 0.7); c.lineWidth = 0.9; c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.lineTo(...C2); c.lineTo(...D); c.lineTo(...E2); c.closePath(); c.stroke();
    c.strokeStyle = rgba(255, 255, 255, 0.9); c.lineWidth = 1.2; c.beginPath(); c.moveTo(...pt(2, 0)); c.lineTo(...pt(L * 0.94, 0)); c.stroke();
  }
  // sparkles: four-point glints that twinkle
  c.globalCompositeOperation = 'lighter';
  for (let j = 0; j < 22; j++) {
    const u = hash(j, 12 + seed) * p, q = path.p(u), off = (hash(j, 13 + seed) - 0.5) * 50;
    const tw = Math.pow(Math.max(0, Math.sin(t * (2.4 + 2 * hash(j, 14)) + j * 2.1)), 5), s = (5 + 11 * hash(j, 15)) * tw;
    if (tw < 0.05) continue;
    const x = q.x - Math.sin(q.a) * off, y = q.y + Math.cos(q.a) * off;
    c.fillStyle = rgba(240, 252, 255, 0.95);
    c.beginPath(); c.moveTo(x - s, y); c.lineTo(x, y - s * 0.16); c.lineTo(x + s, y); c.lineTo(x, y + s * 0.16); c.closePath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.16, y); c.lineTo(x, y + s); c.lineTo(x - s * 0.16, y); c.closePath(); c.fill();
  }
  c.restore();
  g.save(); g.globalCompositeOperation = 'lighter';
  glowAlong(g, path, p, 100, [120, 214, 255], 0.28 * k, 40); glowAlong(g, path, p, 170, [90, 170, 255], 0.10 * k, 70);
  g.restore();
}

// ---------------------------------------------------------------- WATER
export function water(c: Ctx, g: Ctx, path: Path, p: number, t: number, k: number, seed = 3) {
  if (p <= 0 || k <= 0) return;
  const pts = path.upTo(p), len = path.len * p;
  c.save(); c.globalAlpha = clamp(k);
  strokeUp(c, pts, 60, 'rgba(6,30,110,0.45)'); strokeUp(c, pts, 52, '#0b3c9a'); strokeUp(c, pts, 40, '#1f70e4'); strokeUp(c, pts, 26, '#3f9cff'); strokeUp(c, pts, 11, 'rgba(150,215,255,0.8)');
  c.globalCompositeOperation = 'lighter';
  // caustics: bright threads that slide along the band
  const N = Math.max(8, Math.floor(len / 8));
  for (let j = 0; j < 7; j++) {
    c.strokeStyle = rgba(200, 240, 255, 0.3 + 0.14 * (j % 2)); c.lineWidth = 1.3 + 0.3 * (j % 2); c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * p, q = path.p(u), s = u * path.len;
      const off = 14 * Math.sin(s * (0.045 + 0.012 * j) - t * (1.5 + 0.4 * j) + j * 1.7) * Math.sin(s * 0.013 + t * 0.7 + j) + (j - 3) * 3.6;
      const x = q.x - Math.sin(q.a) * off, y = q.y + Math.cos(q.a) * off;
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.stroke();
  }
  // flow: short bright dashes slide along the band in the direction it runs
  for (let i = 0; i < 26; i++) {
    const u0 = (((hash(i, 30 + seed) + t * (0.25 + 0.2 * hash(i, 31))) % 1) + 1) % 1 * p, q = path.p(u0), off = (hash(i, 32 + seed) - 0.5) * 22;
    const q2 = path.p(Math.min(1, u0 + 0.03)), x = q.x - Math.sin(q.a) * off, y = q.y + Math.cos(q.a) * off;
    c.strokeStyle = rgba(215, 245, 255, 0.5); c.lineWidth = 1.8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (q2.x - q.x), y + (q2.y - q.y)); c.stroke();
  }
  // ripples: rings that spread from a few points on the band and fade
  for (let r = 0; r < 9; r++) {
    const ph = (((t / 1.2 + hash(r, 20 + seed)) % 1) + 1) % 1, u = (0.06 + 0.88 * hash(r, 21 + seed)) * p;
    if (u > p) continue;
    const q = path.p(u), rad = 6 + ph * 52, a = Math.pow(1 - ph, 1.4) * 0.85;
    c.strokeStyle = rgba(210, 242, 255, a); c.lineWidth = 2.2 * (1 - ph) + 0.6; c.beginPath(); c.arc(q.x, q.y, rad, 0, TAU); c.stroke();
    if (ph > 0.18) { c.strokeStyle = rgba(150, 215, 255, a * 0.6); c.lineWidth = 1.2; c.beginPath(); c.arc(q.x, q.y, rad * 0.62, 0, TAU); c.stroke(); }
  }
  // foam and glints on the shore
  for (let i = 0; i < Math.floor(len / 5); i++) {
    const u = (i / Math.floor(len / 5)) * p, q = path.p(u), side = i % 2 ? -1 : 1, off = side * (27 + 3 * hash(i, 22));
    const tw = 0.55 + 0.45 * Math.sin(t * 2.0 + i * 1.3);
    c.fillStyle = rgba(235, 248, 255, 0.5 * tw); c.beginPath(); c.arc(q.x - Math.sin(q.a) * off, q.y + Math.cos(q.a) * off, 1.2 + 1.8 * hash(i, 23), 0, TAU); c.fill();
  }
  c.restore();
  g.save(); g.globalCompositeOperation = 'lighter';
  glowAlong(g, path, p, 100, [40, 130, 255], 0.30 * k, 40); glowAlong(g, path, p, 170, [20, 90, 230], 0.12 * k, 70);
  g.restore();
}

export { lerp, FIRE, FIRE2, GOLD, HOT, ICE, ICE2, ICE3, WATER, WATER2, WATER3 };
