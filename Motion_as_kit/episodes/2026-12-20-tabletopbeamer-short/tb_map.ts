// The channel's own painted battlemap (a vivid forest clearing: a river with a plank bridge, a dirt road to a castle gate, golden meadows, autumn
// trees), the physical things that stand on the table (a castle model in layers, miniatures, dice) and the shared helpers to paint them.
// Everything is painted ONCE into offscreen canvases at init: the plate only blits them. Not the project's art: drawn from scratch for this Short.
import { TW, TH, INCH, clamp, lerp, TAU, fbm2, noise2, hash, mulberry32, Path, type P } from '@ep/tb_look';

type Ctx = CanvasRenderingContext2D;
const canvas = (w: number, h: number, willRead = false) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext('2d', willRead ? { willReadFrequently: true } : undefined)!] as const; };
const css = (r: number, g: number, b: number, a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
type RGB = [number, number, number];
const hexRGB = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mixRGB = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const scl = (a: RGB, k: number): RGB => [clamp(a[0] * k, 0, 255), clamp(a[1] * k, 0, 255), clamp(a[2] * k, 0, 255)];

// ---------------------------------------------------------------- the world (table px): where things are
/** the river: from the upper left to the lower right, crossed by a plank bridge at BRIDGE */
export const RIVER_CTRL: P[] = [[-70, 292], [70, 352], [190, 424], [312, 514], [432, 594], [566, 658], [696, 734], [830, 812], [950, 868]];
export const RIVER = new Path(RIVER_CTRL, 16);
export const riverW = (u: number) => 56 + 12 * Math.sin(u * 9.0 + 0.6) + 6 * Math.sin(u * 23.0);
/** the road: from the lower left, through the first clearing and over the bridge, to the castle gate */
export const ROAD_CTRL: P[] = [[132, 1250], [206, 1086], [258, 946], [296, 826], [330, 724], [376, 648], [432, 596], [506, 556], [566, 534], [610, 526]];
export const ROAD = new Path(ROAD_CTRL, 16);
export const BRIDGE = { x: 432, y: 596, ang: -0.62, len: 118, wid: 52 };
export const START = { x: 330, y: 724 };            // the hero stands here in the first frame
export const GATE = { x: 610, y: 526 };             // and here at the castle gate
export const CASTLE = { x: 610, y: 290 };

// ---------------------------------------------------------------- the battlemap
const GROUND: [number, RGB][] = [[0, [20, 82, 30]], [0.32, [40, 122, 38]], [0.58, [84, 160, 46]], [0.8, [152, 192, 56]], [1, [214, 182, 62]]];
function ground(t: number): RGB {
  t = clamp(t);
  for (let i = 1; i < GROUND.length; i++) if (t <= GROUND[i]![0]) { const a = GROUND[i - 1]!, b = GROUND[i]!; return mixRGB(a[1], b[1], (t - a[0]) / (b[0] - a[0])); }
  return GROUND[GROUND.length - 1]![1];
}
const GREENS: [RGB, RGB, RGB][] = [
  [hexRGB('#0f4020'), hexRGB('#2a7a2e'), hexRGB('#7cc44c')],
  [hexRGB('#14501f'), hexRGB('#3b8f35'), hexRGB('#9ad655')],
  [hexRGB('#0c3a2a'), hexRGB('#1f6c3e'), hexRGB('#66bc7c')],
];
const AUTUMN: [RGB, RGB, RGB][] = [
  [hexRGB('#8a4a10'), hexRGB('#d9902a'), hexRGB('#ffd65a')],
  [hexRGB('#9a5a14'), hexRGB('#e8a830'), hexRGB('#ffe48a')],
  [hexRGB('#7a3a12'), hexRGB('#c87a22'), hexRGB('#f2c04a')],
];

/** a smooth, irregular closed outline around (x, y) */
function blobPath(c: Ctx, x: number, y: number, r: number, rnd: () => number, n = 14, jit = 0.22) {
  const pts: P[] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, k = r * (1 - jit / 2 + jit * rnd()); pts.push([x + Math.cos(a) * k, y + Math.sin(a) * k]); }
  c.beginPath();
  const m0: P = [(pts[n - 1]![0] + pts[0]![0]) / 2, (pts[n - 1]![1] + pts[0]![1]) / 2];
  c.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) { const p = pts[i]!, q = pts[(i + 1) % n]!; c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  c.closePath();
}
function lobe(c: Ctx, x: number, y: number, r: number, pal: [RGB, RGB, RGB], rnd: () => number, lit = 1) {
  const g = c.createRadialGradient(x - r * 0.36, y - r * 0.42, r * 0.06, x, y, r * 1.08);
  g.addColorStop(0, css(...scl(pal[2], lit)));
  g.addColorStop(0.5, css(...pal[1]));
  g.addColorStop(1, css(...pal[0]));
  c.fillStyle = g; blobPath(c, x, y, r, rnd); c.fill();
}
function tree(c: Ctx, x: number, y: number, R: number, pal: [RGB, RGB, RGB], rnd: () => number) {
  lobe(c, x, y, R, pal, rnd, 0.7);
  c.strokeStyle = css(...scl(pal[0], 0.7), 0.55); c.lineWidth = 1.2; blobPath(c, x, y, R * 0.98, rnd, 16, 0.14); c.stroke();
  const n = 5 + Math.floor(rnd() * 3), ls: [number, number, number][] = [];
  for (let i = 0; i < n; i++) { const a = rnd() * TAU, d = R * (0.22 + 0.34 * rnd()); ls.push([x + Math.cos(a) * d, y + Math.sin(a) * d, R * (0.36 + 0.2 * rnd())]); }
  ls.sort((a, b) => a[1] - b[1]);
  for (const [lx, ly, lr] of ls) lobe(c, lx, ly, lr, pal, rnd, 1);
  c.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const a = rnd() * TAU, d = R * 0.9 * Math.sqrt(rnd()), l = 2 + rnd() * 3.4, b = rnd() * TAU;
    c.strokeStyle = css(...(rnd() < 0.5 ? pal[2] : pal[0]), 0.55); c.lineWidth = 1 + rnd() * 1.1;
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); c.stroke();
  }
}
function strokePts(c: Ctx, pts: P[]) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); }
/** a polyline stroked with a width that follows w(u) (u = arc fraction): many short round-capped segments */
function varStroke(c: Ctx, path: Path, w: (u: number) => number, style: string | ((u: number) => string), step = 3) {
  c.lineCap = 'round';
  for (let s = 0; s < path.len; s += step) {
    const u = s / path.len, a = path.p(u), b = path.p(Math.min(1, (s + step + 1) / path.len));
    c.strokeStyle = typeof style === 'string' ? style : style(u); c.lineWidth = w(u);
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  }
}
const distToPath = (p: Path, x: number, y: number, step = 6) => {
  let best = 1e9;
  for (let s = 0; s <= p.len; s += step) { const q = p.p(s / p.len); const d = Math.hypot(q.x - x, q.y - y); if (d < best) best = d; }
  return best;
};

/** the battlemap, painted at S px per table px (TW x TH). The effects strokes (fire / ice / water) go over open ground: `open` lists their guide points. */
export function paintMap(S = 1.5, open: P[] = []): HTMLCanvasElement {
  const [cv, c] = canvas(TW * S, TH * S);
  const rnd = mulberry32(20261220);
  c.scale(S, S);
  // ground: a smooth colour field painted small and scaled up, then grass strokes and speckle on top
  const GS = 5, gw = Math.ceil(TW / GS), gh = Math.ceil(TH / GS);
  const [g, gc] = canvas(gw, gh, true);
  const img = gc.createImageData(gw, gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const nx = (x * GS) / TW, ny = (y * GS) / TH;
    const a = fbm2(nx * 3.1, ny * 4.3, 4, 11), b = fbm2(nx * 9.5, ny * 13, 3, 21);
    const col = ground(0.5 + a * 1.35 + b * 0.28);
    const i = (y * gw + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  gc.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  c.drawImage(g, 0, 0, TW, TH);
  c.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * TW, y = rnd() * TH, l = 4 + rnd() * 7, a = -Math.PI / 2 + (rnd() - 0.5) * 1.1;
    const dark = rnd() < 0.5;
    c.strokeStyle = dark ? css(18, 70, 26, 0.22) : css(176, 226, 80, 0.2);
    c.lineWidth = 1 + rnd() * 1.2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  // flowers in the meadows
  const FLOW = ['#FFF3C4', '#FFD84A', '#FF9ACB', '#C9A6FF', '#FFFFFF'];
  for (let i = 0; i < 420; i++) {
    const x = rnd() * TW, y = rnd() * TH;
    if (fbm2((x / TW) * 6, (y / TH) * 8, 3, 33) < 0.04) continue;
    c.fillStyle = FLOW[Math.floor(rnd() * FLOW.length)]!; c.globalAlpha = 0.85;
    c.beginPath(); c.arc(x, y, 1.1 + rnd() * 1.5, 0, TAU); c.fill();
  }
  c.globalAlpha = 1;

  // the river: wet bank, shingle, deep water, shallow water, a light core, glints, foam
  const wR = (u: number) => riverW(u);
  varStroke(c, RIVER, (u) => wR(u) + 38, css(12, 44, 26, 0.5));
  varStroke(c, RIVER, (u) => wR(u) + 18, css(186, 168, 112, 0.95));
  varStroke(c, RIVER, (u) => wR(u) + 6, css(70, 96, 70, 0.9));
  varStroke(c, RIVER, (u) => wR(u), css(14, 72, 168));
  varStroke(c, RIVER, (u) => wR(u) * 0.8, css(38, 130, 230));
  varStroke(c, RIVER, (u) => wR(u) * 0.46, css(108, 198, 255, 0.85));
  for (let i = 0; i < 90; i++) {
    const u = rnd(), p = RIVER.p(u), nx = -Math.sin(p.a), ny = Math.cos(p.a), off = (rnd() - 0.5) * wR(u) * 0.7, l = 10 + rnd() * 20;
    c.strokeStyle = css(226, 248, 255, 0.4); c.lineWidth = 1.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(p.x + nx * off - Math.cos(p.a) * l / 2, p.y + ny * off - Math.sin(p.a) * l / 2); c.lineTo(p.x + nx * off + Math.cos(p.a) * l / 2, p.y + ny * off + Math.sin(p.a) * l / 2); c.stroke();
  }
  for (let s = 0; s < RIVER.len; s += 9) {
    const u = s / RIVER.len, p = RIVER.p(u);
    for (const side of [-1, 1]) {
      const off = side * (wR(u) / 2 + 1 + rnd() * 3);
      c.fillStyle = css(236, 250, 255, 0.55 + 0.3 * rnd());
      c.beginPath(); c.arc(p.x - Math.sin(p.a) * off, p.y + Math.cos(p.a) * off, 1.4 + rnd() * 2.4, 0, TAU); c.fill();
    }
  }
  for (let i = 0; i < 70; i++) {   // stones on the banks
    const u = rnd(), p = RIVER.p(u), side = rnd() < 0.5 ? -1 : 1, off = side * (wR(u) / 2 + 12 + rnd() * 16), r = 3 + rnd() * 6;
    const x = p.x - Math.sin(p.a) * off, y = p.y + Math.cos(p.a) * off;
    c.fillStyle = css(60, 62, 72, 0.4); c.beginPath(); c.ellipse(x + 2, y + 3, r * 1.1, r * 0.8, 0, 0, TAU); c.fill();
    const rg = c.createRadialGradient(x - r * 0.3, y - r * 0.4, 0.5, x, y, r); rg.addColorStop(0, '#d9d6dc'); rg.addColorStop(1, '#78767f');
    c.fillStyle = rg; c.beginPath(); c.ellipse(x, y, r, r * 0.8, 0, 0, TAU); c.fill();
  }

  // the road
  varStroke(c, ROAD, () => 40, css(40, 28, 10, 0.32));
  varStroke(c, ROAD, () => 31, css(126, 92, 50));
  varStroke(c, ROAD, () => 25, css(196, 160, 100));
  varStroke(c, ROAD, () => 12, css(222, 190, 134, 0.7));
  for (let i = 0; i < 200; i++) {
    const p = ROAD.p(rnd()), off = (rnd() - 0.5) * 24;
    c.fillStyle = rnd() < 0.5 ? css(120, 92, 56, 0.6) : css(232, 208, 160, 0.6);
    c.beginPath(); c.arc(p.x - Math.sin(p.a) * off, p.y + Math.cos(p.a) * off, 0.8 + rnd() * 1.6, 0, TAU); c.fill();
  }
  // the plank bridge
  c.save(); c.translate(BRIDGE.x, BRIDGE.y); c.rotate(BRIDGE.ang);
  const bl = BRIDGE.len, bw = BRIDGE.wid;
  c.fillStyle = css(10, 20, 40, 0.45); c.beginPath(); c.roundRect(-bl / 2 - 4, -bw / 2 + 8, bl + 8, bw + 6, 4); c.fill();
  c.fillStyle = '#7a5226'; c.beginPath(); c.roundRect(-bl / 2, -bw / 2, bl, bw, 3); c.fill();
  for (let i = 0; i < 16; i++) {
    const x0 = -bl / 2 + (i * bl) / 16, k = 0.82 + 0.18 * hash(i, 7);
    c.fillStyle = css(...scl(hexRGB('#a8742f'), k)); c.fillRect(x0 + 0.8, -bw / 2 + 1.5, bl / 16 - 1.6, bw - 3);
    c.fillStyle = css(46, 26, 8, 0.5); c.fillRect(x0 + bl / 16 - 1, -bw / 2 + 1.5, 1, bw - 3);
    c.fillStyle = css(30, 18, 8, 0.7); c.beginPath(); c.arc(x0 + bl / 32, -bw / 2 + 5, 1, 0, TAU); c.arc(x0 + bl / 32, bw / 2 - 5, 1, 0, TAU); c.fill();
  }
  for (const side of [-1, 1]) {
    c.fillStyle = '#4a2f14'; c.fillRect(-bl / 2 - 2, side * (bw / 2 - 1) - 2.5, bl + 4, 5);
    c.fillStyle = css(255, 220, 160, 0.35); c.fillRect(-bl / 2 - 2, side * (bw / 2 - 1) - 2.5, bl + 4, 1.4);
    for (let i = 0; i <= 4; i++) { c.fillStyle = '#34200c'; c.fillRect(-bl / 2 + (i * bl) / 4 - 3, side * (bw / 2 - 1) - 4, 6, 8); }
  }
  c.restore();

  // trees: shadows first, then canopies back to front. Open ground is kept for the effects strokes, the first clearing, the road and the river.
  const spots: { x: number; y: number; r: number; pal: [RGB, RGB, RGB] }[] = [];
  let tries = 0;
  while (spots.length < 330 && tries++ < 9000) {
    const x = rnd() * TW, y = rnd() * TH, r = 19 + rnd() * 21;
    const dr = distToPath(RIVER, x, y), dd = distToPath(ROAD, x, y);
    if (dr < riverW(0.5) / 2 + 22 + r * 0.55 || dd < 26 + r * 0.6) continue;
    if (Math.hypot(x - START.x, y - START.y) < 140 + r * 0.3) continue;
    const edge = Math.hypot((x - TW / 2) / (TW / 2), (y - TH / 2) / (TH / 2)) / 1.2;
    let keep = 0.2 + 0.8 * clamp((edge - 0.22) / 0.55);
    for (const o of open) if (Math.hypot(x - o[0], y - o[1]) < 80) keep *= 0.1;
    if (rnd() > keep) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < (s.r + r) * 0.8)) continue;
    const aut = fbm2((x / TW) * 4.5, (y / TH) * 6, 3, 5) > -0.02 && rnd() < 0.62;
    spots.push({ x, y, r, pal: (aut ? AUTUMN : GREENS)[Math.floor(rnd() * 3)]! });
  }
  spots.sort((a, b) => a.y - b.y);
  c.fillStyle = css(4, 26, 12, 0.34);
  for (const s of spots) { c.beginPath(); c.ellipse(s.x + s.r * 0.24, s.y + s.r * 0.3, s.r * 1.05, s.r * 0.98, 0, 0, TAU); c.fill(); }
  for (const s of spots) tree(c, s.x, s.y, s.r, s.pal, rnd);
  // bushes and boulders in the open
  for (let i = 0; i < 90; i++) {
    const x = rnd() * TW, y = rnd() * TH, r = 6 + rnd() * 8;
    if (distToPath(RIVER, x, y) < riverW(0.5) / 2 + 22 || distToPath(ROAD, x, y) < 24) continue;
    if (rnd() < 0.7) tree(c, x, y, r, GREENS[Math.floor(rnd() * 3)]!, rnd);
    else {
      c.fillStyle = css(20, 40, 20, 0.35); c.beginPath(); c.ellipse(x + 3, y + 4, r * 1.1, r * 0.8, 0, 0, TAU); c.fill();
      const rg = c.createRadialGradient(x - r * 0.3, y - r * 0.4, 1, x, y, r * 1.1); rg.addColorStop(0, '#e2dfe4'); rg.addColorStop(1, '#6c6a76');
      c.fillStyle = rg; c.beginPath(); c.ellipse(x, y, r, r * 0.82, 0.4, 0, TAU); c.fill();
    }
  }
  return cv;
}

// ---------------------------------------------------------------- the castle model: a physical terrain piece, painted in layers so the plate can slide them against each other (parallax = depth)
export interface Castle { S: number; size: number; ox: number; oy: number; shadow: HTMLCanvasElement; base: HTMLCanvasElement; side: HTMLCanvasElement; walls: HTMLCanvasElement; roofs: HTMLCanvasElement; extent: [number, number, number, number] }
const LIGHT_A = -2.35;   // the direction the key light comes from on the page (up and to the left)
/** brightness of a surface facing angle a (0.62..1.15) */
const facing = (a: number) => 0.9 + 0.26 * Math.cos(a - LIGHT_A);
const IVORY: RGB = hexRGB('#F3E9CF'), STONE: RGB = hexRGB('#B9B4C6'), STONE_D: RGB = hexRGB('#6C6780');

export function paintCastle(S = 2): Castle {
  const size = 480, ox = size / 2, oy = size / 2 - 8;
  const mk = () => { const [cv, c] = canvas(size * S, size * S); c.scale(S, S); c.translate(ox, oy); return [cv, c] as const; };
  const [shadow, sh] = mk(), [base, bs] = mk(), [side, sd] = mk(), [walls, wl] = mk(), [roofs, rf] = mk();
  const H = 135, T = 26, TR = 40;   // wall half-size, wall thickness, tower radius
  const towers: P[] = [[-H, -H], [H, -H], [-H, H], [H, H]];
  const gate = { y: H, w: 36 };
  const rnd = mulberry32(4242);

  // ---- silhouette helper: the whole footprint of the walls and towers (used for the shadow, the plinth and the dark sides)
  const silhouette = (c: Ctx, grow = 0) => {
    c.beginPath();
    c.rect(-H - T / 2 - grow, -H - T / 2 - grow, 2 * H + T + 2 * grow, 2 * H + T + 2 * grow);
    for (const [x, y] of towers) { c.moveTo(x + TR + grow, y); c.arc(x, y, TR + grow, 0, TAU); }
    for (const sx of [-46, 46]) { c.moveTo(sx + 20 + grow, H + 4); c.arc(sx, H + 4, 20 + grow, 0, TAU); }
    c.rect(-gate.w - 6 - grow, H - 8, 2 * (gate.w + 6) + 2 * grow, 34 + grow);
  };
  // ---- 1. the contact shadow: soft, baked once (the plate offsets it away from the projector)
  sh.save(); sh.filter = `blur(${12 * S}px)`; sh.fillStyle = 'rgba(0,0,6,0.92)'; silhouette(sh, 2); sh.fill(); sh.restore();
  sh.save(); sh.filter = `blur(${3 * S}px)`; sh.fillStyle = 'rgba(0,0,6,0.55)'; silhouette(sh, 0); sh.fill(); sh.restore();
  // ---- 2. the base: a plinth under the walls, the courtyard cobbles, the drawbridge
  bs.fillStyle = css(34, 30, 44); bs.beginPath(); silhouette(bs, 4); bs.fill();
  const cob = (x0: number, y0: number, x1: number, y1: number) => {
    bs.save(); bs.beginPath(); bs.rect(x0, y0, x1 - x0, y1 - y0); bs.clip();
    bs.fillStyle = '#8a8070'; bs.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let i = 0; i < 520; i++) {
      const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), r = 4 + rnd() * 5, k = 0.8 + rnd() * 0.4;
      bs.fillStyle = css(...scl(hexRGB('#b0a794'), k)); bs.beginPath(); bs.ellipse(x, y, r, r * 0.78, rnd() * 3, 0, TAU); bs.fill();
      bs.strokeStyle = 'rgba(40,36,30,0.45)'; bs.lineWidth = 0.9; bs.stroke();
    }
    bs.restore();
  };
  cob(-H + T / 2, -H + T / 2, H - T / 2, H - T / 2);
  // soft occlusion along the inside of the walls
  {
    const a = -H + T / 2, b = H - T / 2, d = 24;
    const strip = (x: number, y: number, w: number, h: number, vertical: boolean, flip: boolean) => {
      const g = vertical ? bs.createLinearGradient(0, flip ? y + h : y, 0, flip ? y : y + h) : bs.createLinearGradient(flip ? x + w : x, 0, flip ? x : x + w, 0);
      g.addColorStop(0, 'rgba(10,8,20,0.55)'); g.addColorStop(1, 'rgba(10,8,20,0)');
      bs.fillStyle = g; bs.fillRect(x, y, w, h);
    };
    strip(a, a, b - a, d, true, false); strip(a, b - d, b - a, d, true, true); strip(a, a, d, b - a, false, false); strip(b - d, a, d, b - a, false, true);
  }
  // drawbridge: planks leaning out of the gate
  bs.save(); bs.translate(0, H + 24);
  bs.fillStyle = css(20, 12, 6, 0.5); bs.fillRect(-gate.w + 3, 4, 2 * gate.w, 44);
  for (let i = 0; i < 9; i++) { bs.fillStyle = css(...scl(hexRGB('#9b6a30'), 0.82 + 0.18 * hash(i, 3))); bs.fillRect(-gate.w + 2, i * 4.6, 2 * gate.w - 4, 4.1); }
  bs.fillStyle = '#4a2f14'; bs.fillRect(-gate.w, 0, 4, 42); bs.fillRect(gate.w - 4, 0, 4, 42);
  bs.restore();

  // ---- 3. the dark sides: the footprint again at the heights between the plinth and the wall tops, so the walls read as solid when the layers slide
  const ring = (c: Ctx) => { c.beginPath(); silhouette(c, 1); c.rect(-H + T / 2, -H + T / 2, 2 * H - T, 2 * H - T); };
  sd.fillStyle = css(...STONE_D); ring(sd); sd.fill('evenodd');
  const sg = sd.createLinearGradient(0, -H - 60, 0, H + 60); sg.addColorStop(0, 'rgba(255,255,255,0.12)'); sg.addColorStop(1, 'rgba(0,0,10,0.25)');
  sd.fillStyle = sg; ring(sd); sd.fill('evenodd');

  // ---- 4. the wall tops: stone with a lit edge, merlons on the outside, the tower rings
  const wallTop = (x: number, y: number, w: number, h: number) => {
    const g = wl.createLinearGradient(x, y, x + w * 0.4, y + h);
    g.addColorStop(0, css(...scl(STONE, 1.08))); g.addColorStop(1, css(...scl(STONE, 0.9)));
    wl.fillStyle = g; wl.fillRect(x, y, w, h);
    wl.fillStyle = 'rgba(255,255,255,0.22)'; wl.fillRect(x, y, w, 1.6); wl.fillRect(x, y, 1.6, h);
    wl.fillStyle = 'rgba(10,8,24,0.32)'; wl.fillRect(x, y + h - 1.6, w, 1.6); wl.fillRect(x + w - 1.6, y, 1.6, h);
    for (let i = 0; i < Math.floor(w * h / 90); i++) { wl.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(10,8,24,0.07)'; wl.fillRect(x + rnd() * w, y + rnd() * h, 3 + rnd() * 5, 1.5); }
  };
  wallTop(-H - T / 2, -H - T / 2, 2 * H + T, T);                              // north
  wallTop(-H - T / 2, H - T / 2, (H + T / 2) - gate.w - 6 + 0, T);            // south, left of the gate
  wallTop(gate.w + 6, H - T / 2, (H + T / 2) - gate.w - 6, T);                // south, right of the gate
  wallTop(-H - T / 2, -H - T / 2, T, 2 * H + T);                              // west
  wallTop(H - T / 2, -H - T / 2, T, 2 * H + T);                               // east
  const merlon = (x: number, y: number) => {
    wl.fillStyle = 'rgba(0,0,8,0.4)'; wl.fillRect(x + 1.2, y + 1.8, 9, 9);
    wl.fillStyle = css(...scl(STONE, 1.16)); wl.fillRect(x, y, 9, 9);
    wl.fillStyle = 'rgba(255,255,255,0.3)'; wl.fillRect(x, y, 9, 1.4);
  };
  for (let x = -H - T / 2 + 2; x < H + T / 2 - 8; x += 16) { merlon(x, -H - T / 2 - 4); if (Math.abs(x + 4) > gate.w + 8) merlon(x, H + T / 2 - 5); }
  for (let y = -H - T / 2 + 14; y < H + T / 2 - 14; y += 16) { merlon(-H - T / 2 - 4, y); merlon(H + T / 2 - 5, y); }
  // the towers' stone rings (their roofs sit on top, in the next layer)
  for (const [x, y] of towers) {
    const g = wl.createRadialGradient(x - 10, y - 12, 4, x, y, TR);
    g.addColorStop(0, css(...scl(STONE, 1.14))); g.addColorStop(1, css(...scl(STONE, 0.82)));
    wl.fillStyle = g; wl.beginPath(); wl.arc(x, y, TR, 0, TAU); wl.fill();
    wl.strokeStyle = 'rgba(10,8,24,0.5)'; wl.lineWidth = 1.6; wl.stroke();
    for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; wl.fillStyle = css(...scl(STONE, 1.1)); wl.fillRect(x + Math.cos(a) * (TR - 4) - 3.5, y + Math.sin(a) * (TR - 4) - 3.5, 7, 7); }
  }
  for (const sx of [-46, 46]) {
    wl.fillStyle = css(...scl(STONE, 0.95)); wl.beginPath(); wl.arc(sx, H + 4, 20, 0, TAU); wl.fill(); wl.strokeStyle = 'rgba(10,8,24,0.5)'; wl.lineWidth = 1.4; wl.stroke();
  }
  // the gate: a dark arch with the door
  wl.fillStyle = css(...scl(STONE, 0.86)); wl.fillRect(-gate.w - 6, H - 8, 2 * (gate.w + 6), 34);
  wl.fillStyle = 'rgba(255,255,255,0.18)'; wl.fillRect(-gate.w - 6, H - 8, 2 * (gate.w + 6), 1.5);
  wl.fillStyle = '#14101c'; wl.beginPath(); wl.roundRect(-gate.w + 6, H + 1, 2 * gate.w - 12, 24, [12, 12, 0, 0]); wl.fill();
  wl.strokeStyle = '#5a3a1a'; wl.lineWidth = 2; for (let i = -2; i <= 2; i++) { wl.beginPath(); wl.moveTo(i * 5, H + 8); wl.lineTo(i * 5, H + 25); wl.stroke(); }

  // ---- 5. the roofs (ivory): a hip roof on the keep, a gable on the barn and the gatehouse, cones on the towers
  const ridge = 'rgba(112,92,52,0.55)';
  const hip = (x: number, y: number, w: number, h: number, over: number) => {
    const x0 = x - w / 2 - over, x1 = x + w / 2 + over, y0 = y - h / 2 - over, y1 = y + h / 2 + over, ix0 = x - w * 0.16, ix1 = x + w * 0.16, iy0 = y - h * 0.16, iy1 = y + h * 0.16;
    rf.fillStyle = 'rgba(0,0,10,0.35)'; rf.fillRect(x0 + 3, y0 + 5, x1 - x0, y1 - y0);
    const facet = (pts: P[], a: number) => {
      rf.fillStyle = css(...scl(IVORY, facing(a))); rf.beginPath(); pts.forEach((p, i) => (i ? rf.lineTo(p[0], p[1]) : rf.moveTo(p[0], p[1]))); rf.closePath(); rf.fill();
      rf.strokeStyle = ridge; rf.lineWidth = 1.3; rf.stroke();
    };
    facet([[x0, y0], [x1, y0], [ix1, iy0], [ix0, iy0]], -Math.PI / 2);   // north facet (lit)
    facet([[x0, y0], [ix0, iy0], [ix0, iy1], [x0, y1]], Math.PI);          // west
    facet([[x1, y0], [x1, y1], [ix1, iy1], [ix1, iy0]], 0);               // east
    facet([[x0, y1], [x1, y1], [ix1, iy1], [ix0, iy1]], Math.PI / 2);      // south (shade)
    rf.strokeStyle = 'rgba(112,92,52,0.25)'; rf.lineWidth = 1;
    for (let k = 1; k < 6; k++) { const t = k / 6; rf.beginPath(); rf.moveTo(lerp(x0, ix0, t), lerp(y0, iy0, t)); rf.lineTo(lerp(x1, ix1, t), lerp(y0, iy0, t)); rf.stroke(); rf.beginPath(); rf.moveTo(lerp(x0, ix0, t), lerp(y1, iy1, t)); rf.lineTo(lerp(x1, ix1, t), lerp(y1, iy1, t)); rf.stroke(); }
    rf.fillStyle = css(...scl(IVORY, 1.1)); rf.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0); rf.strokeStyle = ridge; rf.strokeRect(ix0, iy0, ix1 - ix0, iy1 - iy0);
  };
  const gable = (x: number, y: number, w: number, h: number) => {   // ridge along x
    rf.fillStyle = 'rgba(0,0,10,0.35)'; rf.fillRect(x - w / 2 + 3, y - h / 2 + 5, w, h);
    rf.fillStyle = css(...scl(IVORY, facing(-Math.PI / 2))); rf.fillRect(x - w / 2, y - h / 2, w, h / 2);
    rf.fillStyle = css(...scl(IVORY, facing(Math.PI / 2))); rf.fillRect(x - w / 2, y, w, h / 2);
    rf.strokeStyle = ridge; rf.lineWidth = 1.3; rf.strokeRect(x - w / 2, y - h / 2, w, h);
    rf.beginPath(); rf.moveTo(x - w / 2, y); rf.lineTo(x + w / 2, y); rf.lineWidth = 2; rf.stroke();
    rf.strokeStyle = 'rgba(112,92,52,0.22)'; rf.lineWidth = 1; for (let k = 1; k < 5; k++) { rf.beginPath(); rf.moveTo(x - w / 2, y - (h / 2) * (k / 5)); rf.lineTo(x + w / 2, y - (h / 2) * (k / 5)); rf.stroke(); rf.beginPath(); rf.moveTo(x - w / 2, y + (h / 2) * (k / 5)); rf.lineTo(x + w / 2, y + (h / 2) * (k / 5)); rf.stroke(); }
  };
  const cone = (x: number, y: number, r: number) => {
    rf.fillStyle = 'rgba(0,0,10,0.32)'; rf.beginPath(); rf.arc(x + 3, y + 5, r, 0, TAU); rf.fill();
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, am = (a0 + a1) / 2;
      rf.fillStyle = css(...scl(IVORY, facing(am) * (i % 2 ? 1 : 0.965))); rf.beginPath(); rf.moveTo(x, y); rf.arc(x, y, r, a0, a1); rf.closePath(); rf.fill();
      rf.strokeStyle = ridge; rf.lineWidth = 0.9; rf.stroke();
    }
    rf.strokeStyle = 'rgba(112,92,52,0.3)'; rf.lineWidth = 1; for (const k of [0.45, 0.72]) { rf.beginPath(); rf.arc(x, y, r * k, 0, TAU); rf.stroke(); }
    const g = rf.createRadialGradient(x - r * 0.2, y - r * 0.25, 0, x, y, r * 0.3); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    rf.fillStyle = g; rf.beginPath(); rf.arc(x, y, r * 0.3, 0, TAU); rf.fill();
    rf.fillStyle = '#5b4a2a'; rf.beginPath(); rf.arc(x, y, 2.2, 0, TAU); rf.fill();
  };
  // keep walls (stone ring under the roof) are on the walls layer; the roofs layer holds only roofs
  wl.fillStyle = css(...scl(STONE, 0.95)); wl.fillRect(-60, -78, 120, 120); wl.strokeStyle = 'rgba(10,8,24,0.5)'; wl.lineWidth = 2; wl.strokeRect(-60, -78, 120, 120);
  wl.fillStyle = css(...scl(STONE, 0.9)); wl.fillRect(-118, 42, 78, 54); wl.strokeRect(-118, 42, 78, 54);    // the barn's walls
  hip(0, -18, 100, 100, 6);
  gable(-79, 69, 74, 50);
  gable(0, H + 6, 2 * (gate.w + 6), 34);
  for (const [x, y] of towers) cone(x, y, TR - 6);
  for (const sx of [-46, 46]) cone(sx, H + 4, 16);
  // a well in the courtyard (on the walls layer: stone ring, dark water) and a courtyard tree
  wl.fillStyle = css(...scl(STONE, 1.05)); wl.beginPath(); wl.arc(78, 66, 15, 0, TAU); wl.fill(); wl.fillStyle = '#0a1230'; wl.beginPath(); wl.arc(78, 66, 9, 0, TAU); wl.fill();
  wl.strokeStyle = 'rgba(10,8,24,0.5)'; wl.lineWidth = 1.4; wl.beginPath(); wl.arc(78, 66, 15, 0, TAU); wl.stroke();
  tree(rf, 98, -96, 20, GREENS[0]!, rnd);
  return { S, size, ox, oy, shadow, base, side, walls, roofs, extent: [-H - TR, -H - TR, H + TR, H + 70] };
}

// ---------------------------------------------------------------- miniatures, painted top-down on round bases (S px per unit), plus dice
export interface Mini { cv: HTMLCanvasElement; S: number; r: number; size: number }
export type MiniKind = 'hero' | 'goblin' | 'ogre' | 'archer';
export function paintMini(kind: MiniKind, S = 3): Mini {
  const r = kind === 'ogre' ? 31 : 22, size = r * 2 + 28;
  const [cv, c] = canvas(size * S, size * S);
  c.scale(S, S); c.translate(size / 2, size / 2);
  const base = () => {
    c.fillStyle = '#17141f'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    const g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#6d6a7c'); g.addColorStop(0.5, '#2d2a3a'); g.addColorStop(1, '#0d0b14');
    c.strokeStyle = g; c.lineWidth = 2.6; c.beginPath(); c.arc(0, 0, r - 1.3, 0, TAU); c.stroke();
    const t = c.createRadialGradient(-r * 0.3, -r * 0.35, 2, 0, 0, r); t.addColorStop(0, '#4a4a3a'); t.addColorStop(1, '#2a2a22');
    c.fillStyle = t; c.beginPath(); c.arc(0, 0, r - 3, 0, TAU); c.fill();
    for (let i = 0; i < 40; i++) { const a = hash(i, 1) * TAU, d = (r - 5) * Math.sqrt(hash(i, 2)); c.fillStyle = hash(i, 3) < 0.5 ? 'rgba(180,200,120,0.25)' : 'rgba(10,20,10,0.3)'; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, 0.9, 0, TAU); c.fill(); }
  };
  const blob = (x: number, y: number, rx: number, ry: number, rot: number, light: string, mid: string, dark: string) => {
    c.save(); c.translate(x, y); c.rotate(rot);
    const g = c.createRadialGradient(-rx * 0.3, -ry * 0.4, 0.5, 0, 0, Math.max(rx, ry) * 1.1); g.addColorStop(0, light); g.addColorStop(0.55, mid); g.addColorStop(1, dark);
    c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(0,0,12,0.55)'; c.lineWidth = 0.9; c.stroke(); c.restore();
  };
  base();
  if (kind !== 'ogre') c.scale(1.22, 1.22);
  if (kind === 'hero') {
    // a knight in violet: a plumed helm, a round shield on the left arm, a sword raised on the right
    c.save(); c.rotate(-0.2);
    c.strokeStyle = '#e8ecff'; c.lineWidth = 3.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(13, -2); c.lineTo(19, -19); c.stroke();
    c.strokeStyle = '#8f93b5'; c.lineWidth = 1; c.beginPath(); c.moveTo(13.6, -4); c.lineTo(19.4, -18.5); c.stroke();
    c.fillStyle = '#c9a23a'; c.fillRect(11, -4, 7, 2.2);
    blob(0, 3, 15, 9.5, 0, '#8ea2e8', '#4e63b4', '#1f2a68');                       // shoulders / cuirass
    blob(-13, 6, 8.5, 8.5, 0, '#a37bff', '#6a3de0', '#2c1488');                    // the shield
    c.strokeStyle = '#d7b44a'; c.lineWidth = 1.4; c.beginPath(); c.arc(-13, 6, 7, 0, TAU); c.stroke();
    c.fillStyle = '#ffe28a'; c.beginPath(); c.arc(-13, 6, 2.2, 0, TAU); c.fill();
    blob(0, -3, 7.6, 7.6, 0, '#f2f6ff', '#aab4d8', '#58628e');                     // the helm
    c.fillStyle = '#10142e'; c.fillRect(-4.5, -4.6, 9, 1.8);
    blob(0, -10, 3.4, 5.4, 0, '#ff9a9a', '#d83a54', '#7a1030');                    // the plume
    c.restore();
  } else if (kind === 'goblin') {
    blob(0, 4, 11, 8, 0, '#ffb25a', '#d9741c', '#7c3a0c');                         // an orange tunic
    blob(0, -3, 7, 7, 0, '#b6ec6a', '#6cb32e', '#2c6a12');                         // a green head
    blob(-8, -4, 3.2, 5.2, -0.5, '#b6ec6a', '#6cb32e', '#2c6a12'); blob(8, -4, 3.2, 5.2, 0.5, '#b6ec6a', '#6cb32e', '#2c6a12');
    c.fillStyle = '#ffee66'; c.beginPath(); c.arc(-2.6, -4, 1.3, 0, TAU); c.arc(2.6, -4, 1.3, 0, TAU); c.fill();
    c.strokeStyle = '#cfd2da'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(10, 4); c.lineTo(15, -8); c.stroke();
  } else if (kind === 'archer') {
    blob(0, 4, 12, 8.5, 0, '#6fe0c0', '#2f9e86', '#0f4a44');
    blob(0, -3, 7, 7, 0, '#ffe0c2', '#e0a982', '#8a5a3a');
    blob(0, -5, 8.4, 6.2, 0, '#6fe0c0', '#2f9e86', '#0f4a44');
    c.strokeStyle = '#7a4a22'; c.lineWidth = 2; c.beginPath(); c.arc(-14, 3, 11, -1.1, 1.1); c.stroke();
    c.strokeStyle = '#e8e2d0'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-14 + 11 * Math.cos(-1.1), 3 + 11 * Math.sin(-1.1)); c.lineTo(-14 + 11 * Math.cos(1.1), 3 + 11 * Math.sin(1.1)); c.stroke();
  } else {
    // an ogre: huge shoulders, a small head, a club
    c.strokeStyle = '#5a3a1c'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(20, 6); c.lineTo(26, -20); c.stroke();
    c.strokeStyle = '#8a5a30'; c.lineWidth = 3; c.beginPath(); c.moveTo(20.6, 4); c.lineTo(25.6, -18); c.stroke();
    blob(0, 4, 24, 15, 0, '#d9926a', '#a85a3a', '#4e2214');
    blob(-20, 5, 9, 9, 0, '#e0a47a', '#b06a44', '#5a2c18'); blob(19, 7, 9, 9, 0, '#e0a47a', '#b06a44', '#5a2c18');
    blob(0, -5, 10, 9.4, 0, '#c5d9a4', '#869f68', '#3e5a2e');
    c.fillStyle = '#ffdd55'; c.beginPath(); c.arc(-3.4, -6, 1.5, 0, TAU); c.arc(3.4, -6, 1.5, 0, TAU); c.fill();
    c.fillStyle = '#f4efe0'; c.beginPath(); c.moveTo(-3, -0.4); c.lineTo(-1.6, 3); c.lineTo(-0.4, -0.4); c.moveTo(3, -0.4); c.lineTo(1.6, 3); c.lineTo(0.4, -0.4); c.fill();
  }
  if (kind !== 'ogre') c.scale(1 / 1.22, 1 / 1.22);
  // a rim light on the base
  c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, r - 0.8, Math.PI * 1.05, Math.PI * 1.6); c.stroke();
  return { cv, S, r, size };
}

/** a d20 seen from above: an ivory die with a violet numeral face (a prop: it says "real table") */
export function paintDie(S = 3): { cv: HTMLCanvasElement; S: number; size: number } {
  const size = 60, R = 19;
  const [cv, c] = canvas(size * S, size * S);
  c.scale(S, S); c.translate(size / 2, size / 2);
  const hex: P[] = Array.from({ length: 6 }, (_, i) => [Math.cos(i * TAU / 6 + Math.PI / 6) * R, Math.sin(i * TAU / 6 + Math.PI / 6) * R]);
  const g = c.createLinearGradient(-R, -R, R, R); g.addColorStop(0, '#6a3df0'); g.addColorStop(1, '#2a1070');
  c.fillStyle = g; c.beginPath(); hex.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.2; c.stroke();
  const tri: P[] = [[0, -R * 0.62], [R * 0.54, R * 0.32], [-R * 0.54, R * 0.32]];
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); tri.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.stroke();
  for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(tri[i]![0], tri[i]![1]); c.lineTo(hex[(i * 2 + 1) % 6]![0], hex[(i * 2 + 1) % 6]![1]); c.strokeStyle = 'rgba(255,255,255,0.3)'; c.stroke(); }
  c.fillStyle = '#fff3c4'; c.font = '700 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('20', 0, 3);
  return { cv, S, size };
}

export { INCH, noise2 };
