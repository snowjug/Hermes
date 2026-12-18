// The microscope's inhabitants: every process is an organism. Stained cells, flagellates, ciliates and rod bacteria swim with deterministic
// drift (a pure function of the time `tm`, which the plate dilates to freeze them). Blur is a focus distance: sharp organisms cross-fade
// into bokeh discs, which is cheap and looks like real defocus.
import { clamp, hash, lerp, mulberry32, noise1, TAU } from '@engine/util';

export type Stain = 'pink' | 'purple' | 'teal' | 'blue' | 'orange';
interface StainDef { body: [number, number, number]; lite: [number, number, number]; rim: string; nuc: string; glow: [number, number, number] }
export const STAIN: Record<Stain, StainDef> = {
  pink: { body: [236, 92, 158], lite: [255, 216, 233], rim: '#B01C6A', nuc: '#56135E', glow: [1.0, 0.36, 0.7] },
  purple: { body: [122, 90, 212], lite: [222, 212, 255], rim: '#4A32A0', nuc: '#261568', glow: [0.62, 0.5, 1.0] },
  teal: { body: [36, 188, 162], lite: [202, 250, 238], rim: '#12847A', nuc: '#0B4852', glow: [0.25, 0.95, 0.8] },
  blue: { body: [62, 122, 232], lite: [208, 228, 255], rim: '#2358C4', nuc: '#142E7A', glow: [0.35, 0.62, 1.0] },
  orange: { body: [255, 124, 44], lite: [255, 228, 198], rim: '#D4480F', nuc: '#7E2108', glow: [1.0, 0.5, 0.15] },
};
const rg = (c: [number, number, number], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export type Kind = 'cell' | 'flag' | 'rods' | 'cil';
export interface Org { id: number; kind: Kind; x: number; y: number; r: number; stain: Stain; layer: 0 | 1 | 2; seed: number; amp: number }

/** the swarm of the hook: deterministic positions inside a round field of radius R around (cx, cy); id 0 is the culprit (orange, big, near the middle) */
export function buildSwarm(cx: number, cy: number, R: number): Org[] {
  const rnd = mulberry32(2012);
  const out: Org[] = [];
  const stains: Stain[] = ['pink', 'purple', 'teal', 'blue', 'pink', 'purple', 'teal'];
  const place = (layer: 0 | 1 | 2, kind: Kind, r: number, stain: Stain, amp: number, fixed?: [number, number]) => {
    for (let tries = 0; tries < 80; tries++) {
      const a = rnd() * TAU, rho = Math.sqrt(rnd()) * (R - r * 0.55);
      const x = fixed ? fixed[0] : cx + Math.cos(a) * rho, y = fixed ? fixed[1] : cy + Math.sin(a) * rho;
      const ok = fixed || out.every((o) => o.layer !== layer || Math.hypot(o.x - x, o.y - y) > (o.r + r) * 0.82);
      if (ok) { out.push({ id: out.length, kind, x, y, r, stain, layer, seed: rnd() * 100, amp }); return; }
    }
  };
  place(1, 'cell', 92, 'orange', 30, [cx + 70, cy + 26]);
  // mid layer (the focus plane): fewer, bigger organisms so the first second reads at phone size
  const mids: [Kind, number][] = [['cell', 74], ['cil', 54], ['cell', 60], ['flag', 36], ['cell', 52], ['rods', 44], ['flag', 31], ['cell', 44], ['cil', 40], ['rods', 36], ['cell', 34], ['flag', 28]];
  mids.forEach(([k, r], i) => place(1, k, r, stains[i % stains.length]!, 38));
  // far layer: only ever seen as soft discs
  for (let i = 0; i < 9; i++) place(0, 'cell', 34 + rnd() * 46, stains[(i + 2) % stains.length]!, 22);
  // near layer: big, blurred, parallax-heavy
  for (let i = 0; i < 4; i++) place(2, 'cell', 78 + rnd() * 50, stains[(i + 1) % stains.length]!, 60);
  return out;
}

/**
 * Where organism o is at motion-time tm (home position plus a smooth wander) and its heading. The wander is a sum of harmonics of the
 * motion period Pm, so the swarm is back where it started when tm reaches Pm (the Short loops). `cam` = camera sway; parallax by layer.
 */
export function orgPos(o: Org, tm: number, cam: [number, number] = [0, 0], Pm = 1e9): [number, number, number] {
  const k = o.layer === 0 ? 0.5 : o.layer === 2 ? 1.9 : 1;
  const u = (tm / Pm) * TAU, s = o.seed;
  const h = (i: number) => hash(s, i) * TAU;
  const x = o.x + o.amp * (0.7 * Math.sin(u * 5 + h(1)) + 0.45 * Math.sin(u * 9 + h(2)) + 0.22 * Math.sin(u * 17 + h(3))) + cam[0] * k;
  const y = o.y + o.amp * (0.7 * Math.sin(u * 6 + h(4)) + 0.45 * Math.sin(u * 10 + h(5)) + 0.22 * Math.sin(u * 15 + h(6))) + cam[1] * k;
  const rot = s + 0.9 * Math.sin(u * 4 + h(7)) + 0.4 * Math.sin(u * 11 + h(8));
  return [x, y, rot];
}

let PERIOD = 0;
/** the motion period of the piece (set by the plate): every phase speed below is rounded to a whole number of turns over it, so the last frame equals the first (the Short loops) */
export function setPeriod(p: number) { PERIOD = p; }
const sp = (m: number) => (PERIOD > 0 ? (TAU * Math.max(1, Math.round((m * PERIOD) / TAU))) / PERIOD : m);

function bodyPath(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, rot: number, tm: number, seed: number, wob = 1, n = 18, ts = 1) {
  const pts: [number, number][] = [];
  const cr = Math.cos(rot), sr = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const w = 1 + wob * (0.07 * Math.sin(2 * a + tm * sp(0.9 * ts) + seed * 6.1) + 0.05 * Math.sin(3 * a - tm * sp(1.3 * ts) + seed * 3.7) + 0.028 * Math.sin(5 * a + tm * sp(1.9 * ts) + seed * 9.3));
    const lx = Math.cos(a) * rx * w, ly = Math.sin(a) * ry * w;
    pts.push([cx + lx * cr - ly * sr, cy + lx * sr + ly * cr]);
  }
  c.beginPath();
  c.moveTo((pts[n - 1]![0] + pts[0]![0]) / 2, (pts[n - 1]![1] + pts[0]![1]) / 2);
  for (let i = 0; i < n; i++) { const p = pts[i]!, q = pts[(i + 1) % n]!; c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  c.closePath();
}

function cellBody(c: CanvasRenderingContext2D, o: Org, x: number, y: number, rx: number, ry: number, rot: number, tm: number, a: number, wob: number) {
  const S = STAIN[o.stain];
  bodyPath(c, x, y, rx, ry, rot, tm, o.seed, wob);
  const g = c.createRadialGradient(x - rx * 0.32, y - ry * 0.32, Math.min(rx, ry) * 0.08, x, y, Math.max(rx, ry) * 1.05);
  g.addColorStop(0, rg(S.lite, 0.78 * a)); g.addColorStop(0.55, rg(S.body, 0.40 * a)); g.addColorStop(1, rg(S.body, 0.72 * a));
  c.fillStyle = g; c.fill();
  c.lineWidth = 7; c.strokeStyle = `rgba(255,255,255,${0.55 * a})`; c.stroke(); // the phase halo
  c.lineWidth = 3.4; c.strokeStyle = S.rim; c.globalAlpha *= 0.95; c.stroke(); c.globalAlpha /= 0.95;
}

/** draw the organism; b = blur in px (0 = in focus), a = alpha */
export function drawOrg(c: CanvasRenderingContext2D, o: Org, tm: number, pos: [number, number, number], b: number, a = 1, scale = 1) {
  if (a <= 0.01) return;
  const S = STAIN[o.stain], [x, y, rot] = pos, r = o.r * scale;
  const detail = a * (1 - clamp((b - 1.2) / 6)), bokeh = a * clamp((b - 0.8) / 6);
  c.save();
  if (bokeh > 0.01) {
    // a soft disc with a brighter rim, like an out-of-focus cell
    const rr0 = r * (o.kind === 'cil' ? 1.5 : 1.0) + b * 0.7;
    const g = c.createRadialGradient(x, y, rr0 * 0.2, x, y, rr0);
    g.addColorStop(0, rg(S.body, 0.16 * bokeh)); g.addColorStop(0.8, rg(S.body, 0.30 * bokeh)); g.addColorStop(1, rg(S.body, 0.0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, rr0, 0, TAU); c.fill();
    c.lineWidth = 2.5; c.strokeStyle = rg(S.lite, 0.45 * bokeh); c.beginPath(); c.arc(x, y, rr0 * 0.86, 0, TAU); c.stroke();
  }
  if (detail > 0.01) {
    c.globalAlpha = detail;
    if (o.kind === 'cell') {
      cellBody(c, o, x, y, r, r, rot, tm, 1, 1);
      const nx = x + Math.cos(rot) * r * 0.16, ny = y + Math.sin(rot) * r * 0.16;
      bodyPath(c, nx, ny, r * 0.38, r * 0.34, rot, tm, o.seed + 1, 0.8, 14, 0.7);
      c.fillStyle = rg([0, 0, 0], 0); const gg = c.createRadialGradient(nx - r * 0.08, ny - r * 0.08, 1, nx, ny, r * 0.4);
      gg.addColorStop(0, rg(S.body, 0.75)); gg.addColorStop(1, S.nuc); c.fillStyle = gg; c.globalAlpha = detail * 0.85; c.fill(); c.globalAlpha = detail;
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.arc(nx - r * 0.12, ny - r * 0.14, r * 0.06, 0, TAU); c.fill();
      for (let i = 0; i < 7; i++) {
        const ga = o.seed + i * 2.4 + tm * sp(0.12 + 0.05 * (i % 3)) * (i % 2 ? 1 : -1), gr = r * (0.42 + 0.42 * hash(o.seed, i));
        c.fillStyle = rg(S.body, 0.6); c.beginPath(); c.arc(x + Math.cos(ga) * gr, y + Math.sin(ga) * gr, r * (0.035 + 0.04 * hash(o.seed, i + 9)), 0, TAU); c.fill();
      }
    } else if (o.kind === 'flag') {
      const cr = Math.cos(rot + Math.PI), sr = Math.sin(rot + Math.PI);
      c.lineCap = 'round'; c.strokeStyle = S.rim; c.lineWidth = 2.6; c.globalAlpha = detail * 0.85;
      c.beginPath();
      const L = r * 3.4;
      for (let s = 0; s <= L; s += 6) {
        const amp = Math.min(1, s / (L * 0.45)) * r * 0.3, ph = s * 0.11 - tm * sp(8) + o.seed;
        const lx = r * 0.8 + s, ly = amp * Math.sin(ph);
        const px = x + lx * cr - ly * sr, py = y + lx * sr + ly * cr;
        if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke(); c.globalAlpha = detail;
      cellBody(c, o, x, y, r, r * 0.9, rot, tm, 1, 0.7);
      c.fillStyle = S.nuc; c.globalAlpha = detail * 0.8; c.beginPath(); c.arc(x + r * 0.12, y, r * 0.3, 0, TAU); c.fill(); c.globalAlpha = detail;
    } else if (o.kind === 'cil') {
      cellBody(c, o, x, y, r * 1.55, r * 0.78, rot, tm, 1, 0.5);
      const cr = Math.cos(rot), sr = Math.sin(rot);
      c.strokeStyle = S.rim; c.lineWidth = 1.5; c.globalAlpha = detail * 0.7; c.beginPath();
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * TAU, ex = Math.cos(a) * r * 1.55, ey = Math.sin(a) * r * 0.78, k = 1.0 + (0.22 + 0.06 * Math.sin(tm * sp(9) + i * 1.7)) * (r > 0 ? 8 / r : 0) * 4.0;
        const x0 = x + ex * cr - ey * sr, y0 = y + ex * sr + ey * cr, x1 = x + ex * k * cr - ey * k * sr, y1 = y + ex * k * sr + ey * k * cr;
        c.moveTo(x0, y0); c.lineTo(x1, y1);
      }
      c.stroke(); c.globalAlpha = detail;
      const nx = x - Math.cos(rot) * r * 0.1, ny = y - Math.sin(rot) * r * 0.1;
      bodyPath(c, nx, ny, r * 0.46, r * 0.3, rot, tm, o.seed + 4, 0.5, 12); c.fillStyle = S.nuc; c.globalAlpha = detail * 0.78; c.fill(); c.globalAlpha = detail;
      c.fillStyle = 'rgba(255,255,255,0.5)';
      for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * cr * r * 0.95, y + s * sr * r * 0.95, r * 0.1, 0, TAU); c.fill(); }
    } else {
      // a colony of rods
      for (let i = 0; i < 8; i++) {
        const la = o.seed + i * 0.9, lr = r * 0.9 * Math.sqrt(hash(o.seed, i + 20)), w = r * 0.26, len = r * 0.95;
        const rx = x + Math.cos(la) * lr, ry = y + Math.sin(la) * lr, ra = rot + i * 0.8 + 0.35 * Math.sin(tm * sp(2.2) + i * 1.9);
        c.save(); c.translate(rx, ry); c.rotate(ra);
        c.beginPath(); c.roundRect(-len / 2, -w / 2, len, w, w / 2);
        c.fillStyle = rg(S.body, 0.55); c.fill(); c.lineWidth = 2; c.strokeStyle = S.rim; c.stroke();
        c.restore();
      }
    }
  }
  c.restore();
}
void lerp;
