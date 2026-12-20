// TableTop Beamer video, procedural art: everything the plate shows on the table is painted here, once, into canvases (a generic orbital-station board,
// the wooden table, a forest battlemap). None of it is the project's art or any publisher's board: it is the channel's own ILLUSTRATION.
import { hash, mulberry32, noise2, fbm2, TAU } from '@engine/util';

export const BW = 30, BD = 20; // the printed board, inches
export const TW = 36, TD = 24; // the rectangle the projector lights, inches (3:2)

export interface Room { x: number; z: number; r: number; id: string }
/** the rooms of the illustrative board (board space, inches; x right, z toward the viewer) */
export const ROOMS: Room[] = [
  { x: -9.6, z: -5.4, r: 3.3, id: '001' }, { x: -3.2, z: -6.5, r: 3.3, id: '002' }, { x: 3.4, z: -5.5, r: 3.3, id: '003' }, { x: 9.8, z: -6.4, r: 3.3, id: '004' },
  { x: -10.3, z: 1.1, r: 3.3, id: '005' }, { x: -4.0, z: 0.3, r: 3.6, id: '006' }, { x: 2.6, z: 1.5, r: 3.3, id: '007' }, { x: 9.0, z: 0.7, r: 3.3, id: '008' },
  { x: -7.0, z: 6.4, r: 3.3, id: '009' }, { x: 0.3, z: 6.9, r: 3.3, id: '010' }, { x: 6.8, z: 6.4, r: 3.3, id: '011' },
];
export const LINKS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [0, 4], [1, 5], [2, 6], [3, 7], [4, 5], [5, 6], [6, 7], [4, 8], [5, 8], [5, 9], [6, 9], [6, 10], [7, 10], [8, 9], [9, 10],
];

/** pointy-top hexagon corners around (x, z) */
export function hexPts(x: number, z: number, r: number, rot = 0): [number, number][] {
  const p: [number, number][] = [];
  for (let k = 0; k < 6; k++) { const a = TAU / 12 + rot + (k * TAU) / 6; p.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
  return p;
}

function mk(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return { c, g: c.getContext('2d', { willReadFrequently: true })! };
}

/** the wooden table (tileable enough at the scale it is seen) */
export function paintTable(): HTMLCanvasElement {
  const { c, g } = mk(1024, 1024);
  const rnd = mulberry32(77);
  g.fillStyle = '#1d1511'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 520; i++) {
    const y = rnd() * 1024, l = 0.5 + rnd() * 0.9, a = 0.03 + rnd() * 0.07;
    g.strokeStyle = rnd() < 0.5 ? `rgba(70,48,34,${a})` : `rgba(8,5,4,${a * 1.6})`; g.lineWidth = 0.7 + rnd() * 2.6;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + noise2(x / 300, y / 90, 5) * 7 * l);
    g.stroke();
  }
  for (let i = 0; i < 6; i++) { // a few knots
    const x = rnd() * 1024, y = rnd() * 1024;
    for (let k = 1; k < 6; k++) { g.strokeStyle = `rgba(10,6,4,${0.12 / k})`; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 10 * k, 4 * k, 0, 0, TAU); g.stroke(); }
  }
  return c;
}

/** the printed board: 3072 x 2048 for 30 x 20 in */
export function paintBoard(): HTMLCanvasElement {
  const PPI = 102.4, W = 3072, H = 2048;
  const { c, g } = mk(W, H);
  const X = (x: number) => (x + BW / 2) * PPI, Z = (z: number) => (z + BD / 2) * PPI;
  const rnd = mulberry32(11);
  const base = g.createLinearGradient(0, 0, W, H);
  base.addColorStop(0, '#0f161f'); base.addColorStop(1, '#0a0f16');
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  // speckle + brushed panels
  for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${150 + rnd() * 80 | 0},${190 + rnd() * 50 | 0},${210 + rnd() * 40 | 0},${rnd() * 0.05})`; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2); }
  g.strokeStyle = 'rgba(110,160,190,0.06)'; g.lineWidth = 2;
  for (let x = 0; x <= BW; x += 5) { g.beginPath(); g.moveTo(X(x - BW / 2), 0); g.lineTo(X(x - BW / 2), H); g.stroke(); }
  for (let z = 0; z <= BD; z += 5) { g.beginPath(); g.moveTo(0, Z(z - BD / 2)); g.lineTo(W, Z(z - BD / 2)); g.stroke(); }
  // corridors
  g.lineCap = 'round';
  for (const [a, b] of LINKS) {
    const A = ROOMS[a]!, B = ROOMS[b]!;
    g.strokeStyle = '#243f52'; g.lineWidth = 1.25 * PPI; g.beginPath(); g.moveTo(X(A.x), Z(A.z)); g.lineTo(X(B.x), Z(B.z)); g.stroke();
    g.strokeStyle = '#0c141c'; g.lineWidth = 1.1 * PPI; g.beginPath(); g.moveTo(X(A.x), Z(A.z)); g.lineTo(X(B.x), Z(B.z)); g.stroke();
    g.strokeStyle = 'rgba(120,190,220,0.22)'; g.lineWidth = 3; g.setLineDash([22, 26]); g.beginPath(); g.moveTo(X(A.x), Z(A.z)); g.lineTo(X(B.x), Z(B.z)); g.stroke(); g.setLineDash([]);
  }
  // rooms
  g.font = '600 38px "Plex-500", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ROOMS.forEach((R, i) => {
    const pts = hexPts(R.x, R.z, R.r);
    const path = () => { g.beginPath(); pts.forEach(([x, z], k) => (k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); };
    path(); const gr = g.createRadialGradient(X(R.x), Z(R.z), 10, X(R.x), Z(R.z), R.r * PPI);
    gr.addColorStop(0, '#16222e'); gr.addColorStop(1, '#0f1923'); g.fillStyle = gr; g.fill();
    g.strokeStyle = '#3b6b86'; g.lineWidth = 7; g.stroke();
    // inner bevel
    const q = hexPts(R.x, R.z, R.r * 0.86); g.beginPath(); q.forEach(([x, z], k) => (k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath();
    g.strokeStyle = 'rgba(120,190,220,0.22)'; g.lineWidth = 2.5; g.stroke();
    // a console block and a hatch circle
    g.fillStyle = 'rgba(90,140,170,0.16)'; g.fillRect(X(R.x) - 0.9 * PPI, Z(R.z) + 0.55 * PPI, 1.8 * PPI, 0.55 * PPI);
    g.strokeStyle = 'rgba(120,190,220,0.30)'; g.lineWidth = 3; g.beginPath(); g.arc(X(R.x), Z(R.z) - 0.35 * PPI, 0.72 * PPI, 0, TAU); g.stroke();
    g.beginPath(); g.arc(X(R.x), Z(R.z) - 0.35 * PPI, 0.36 * PPI, 0, TAU); g.stroke();
    g.fillStyle = 'rgba(170,215,235,0.42)'; g.fillText(R.id, X(R.x), Z(R.z) + 1.78 * PPI);
    // door ticks on each corner
    for (const [x, z] of pts) { g.fillStyle = '#5fa0c0'; g.beginPath(); g.arc(X(x), Z(z), 7, 0, TAU); g.fill(); }
  });
  // hazard stripes along the bottom edge
  g.save(); g.beginPath(); g.rect(X(-BW / 2 + 1), Z(BD / 2 - 1.5), (BW - 2) * PPI, 0.55 * PPI); g.clip();
  g.fillStyle = 'rgba(230,180,40,0.20)'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(10,12,16,0.8)'; g.lineWidth = 26;
  for (let x = -H; x < W; x += 70) { g.beginPath(); g.moveTo(x, Z(BD / 2)); g.lineTo(x + 200, Z(BD / 2 - 3)); g.stroke(); }
  g.restore();
  // a round track along the top
  g.font = '600 44px "Plex-500", monospace';
  for (let i = 0; i < 12; i++) {
    const x = X(-BW / 2 + 2 + i * 1.3), z = Z(-BD / 2 + 1.2);
    g.strokeStyle = 'rgba(140,200,225,0.45)'; g.lineWidth = 3; g.strokeRect(x, z, 1.05 * PPI, 1.05 * PPI);
    g.fillStyle = 'rgba(170,215,235,0.5)'; g.fillText(String(i + 1), x + 0.52 * PPI, z + 0.56 * PPI);
  }
  // frame and a small legend
  g.strokeStyle = 'rgba(120,190,220,0.45)'; g.lineWidth = 8; g.strokeRect(20, 20, W - 40, H - 40);
  g.font = '500 36px "Plex-500", monospace'; g.textAlign = 'right'; g.fillStyle = 'rgba(170,215,235,0.45)';
  g.fillText('ORBITAL STATION  .  ILLUSTRATION', W - 70, H - 70);
  return c;
}

/** a painterly forest battlemap for the RPG section: 2048 x 1365 for the 36 x 24 in table (sRGB) */
export function paintBattlemap(): HTMLCanvasElement {
  const W = 2048, H = 1365, PPI = W / TW;
  const { c, g } = mk(W, H);
  const rnd = mulberry32(2026);
  const pick = <T,>(a: T[]) => a[(rnd() * a.length) | 0]!;
  // ground: low-res fbm upscaled, deep greens with warm meadow patches
  const lw = 512, lh = Math.round((lw * H) / W);
  const lo = mk(lw, lh); const img = lo.g.createImageData(lw, lh);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const n = fbm2(x / 70, y / 70, 5, 3) * 0.5 + 0.5, m = fbm2(x / 19 + 9, y / 19, 3, 8) * 0.5 + 0.5, k = (y * lw + x) * 4;
    const meadow = Math.max(0, fbm2(x / 110 + 40, y / 110, 3, 21)) * 2.0;
    img.data[k] = 34 + n * 52 + meadow * 105 + m * 14; img.data[k + 1] = 78 + n * 70 + meadow * 70 + m * 14; img.data[k + 2] = 22 + n * 26 + meadow * 6 + m * 8; img.data[k + 3] = 255;
  }
  lo.g.putImageData(img, 0, 0);
  g.imageSmoothingQuality = 'high'; g.drawImage(lo.c, 0, 0, W, H);
  // grass stipple: short strokes
  g.lineCap = 'round';
  const greens = ['#1e5a24', '#2f7d2c', '#4d9a35', '#76b844', '#a6c84c', '#c8b440'];
  for (let i = 0; i < 26000; i++) {
    const x = rnd() * W, y = rnd() * H, l = 5 + rnd() * 11, a = -Math.PI / 2 + (rnd() - 0.5) * 0.9;
    g.strokeStyle = pick(greens); g.globalAlpha = 0.16 + rnd() * 0.3; g.lineWidth = 1.1 + rnd() * 1.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.globalAlpha = 1;
  const riverZ = (xin: number) => { const u = (xin + 1) / (TW + 2); return 16.5 + Math.sin(u * 5.2) * 3.1 + Math.sin(u * 11) * 0.7 - u * 4.0; };
  const river: [number, number][] = [];
  for (let i = 0; i <= 80; i++) { const x = -1 + (i / 80) * (TW + 2); river.push([x, riverZ(x)]); }
  const strokeRiver = (w: number, col: string | CanvasGradient, dz = 0) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); river.forEach(([x, z], i) => (i ? g.lineTo(x * PPI, (z + dz) * PPI) : g.moveTo(x * PPI, (z + dz) * PPI))); g.stroke(); };
  // a dirt path first (the river crosses over it at a ford)
  g.strokeStyle = 'rgba(168,134,84,0.92)'; g.lineWidth = 1.3 * PPI; g.beginPath();
  for (let i = 0; i <= 50; i++) { const u = i / 50, x = (3 + u * 31) * PPI, z = (4.5 + Math.sin(u * 4.4 + 1) * 2.4 + u * 7.5) * PPI; i ? g.lineTo(x, z) : g.moveTo(x, z); }
  g.stroke();
  g.strokeStyle = 'rgba(206,176,120,0.5)'; g.lineWidth = 0.5 * PPI; g.stroke();
  // river: wet bank, sand, water, deep channel, light ripples, foam
  strokeRiver(4.9 * PPI, 'rgba(30,70,30,0.5)'); strokeRiver(4.3 * PPI, '#c9b987'); strokeRiver(3.5 * PPI, '#2c78ab'); strokeRiver(2.5 * PPI, '#3a97cc'); strokeRiver(1.1 * PPI, '#57b6e4');
  for (let i = 0; i < 700; i++) {
    const j = (rnd() * 80) | 0, [x, z] = river[j]!, ox = (rnd() - 0.5) * 2.6, side = rnd() < 0.5 ? -1 : 1;
    const wx = (x + ox) * PPI, wz = (z + (rnd() - 0.5) * 2.2) * PPI;
    g.strokeStyle = `rgba(215,240,255,${0.18 + rnd() * 0.3})`; g.lineWidth = 1.5 + rnd() * 1.5; g.beginPath(); g.moveTo(wx, wz); g.quadraticCurveTo(wx + 14, wz + (rnd() - 0.5) * 8, wx + 30, wz); g.stroke();
    if (rnd() < 0.35) { g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(x * PPI + (rnd() - 0.5) * 8, (z + side * (1.7 + rnd() * 0.15)) * PPI, 2 + rnd() * 2.2, 0, TAU); g.fill(); }
  }
  // a few rocks in the water
  for (let i = 0; i < 14; i++) { const x = (2 + i * 2.5 + rnd()) * PPI, z = (riverZ(x / PPI) + (rnd() - 0.5) * 1.8) * PPI, r = (0.18 + rnd() * 0.3) * PPI; g.fillStyle = 'rgba(0,20,40,0.35)'; g.beginPath(); g.ellipse(x + 3, z + 4, r, r * 0.85, 0, 0, TAU); g.fill(); g.fillStyle = `rgb(${120 + rnd() * 50 | 0},${124 + rnd() * 40 | 0},${118 + rnd() * 40 | 0})`; g.beginPath(); g.ellipse(x, z, r, r * 0.85, rnd() * 3, 0, TAU); g.fill(); }
  // a ruined circle of standing stones (the castle will stand here, at table (9, -4.2))
  const stones: [number, number, number][] = [];
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU + 0.2; stones.push([(27 + Math.cos(a) * 3.9) * PPI, (7.8 + Math.sin(a) * 3.5) * PPI, a]); }
  g.fillStyle = 'rgba(40,36,26,0.55)'; g.beginPath(); g.ellipse(27 * PPI, 7.8 * PPI, 4.5 * PPI, 4.0 * PPI, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(122,100,66,0.65)'; g.beginPath(); g.ellipse(27 * PPI, 7.8 * PPI, 4.3 * PPI, 3.8 * PPI, 0, 0, TAU); g.fill();
  for (const [x, z, a] of stones) {
    g.save(); g.translate(x, z); g.rotate(a);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-0.3 * PPI + 6, -0.42 * PPI + 8, 0.6 * PPI, 0.84 * PPI);
    g.fillStyle = '#b7b1a2'; g.fillRect(-0.3 * PPI, -0.42 * PPI, 0.6 * PPI, 0.84 * PPI);
    g.fillStyle = 'rgba(90,150,70,0.5)'; g.fillRect(-0.3 * PPI, -0.42 * PPI, 0.6 * PPI, 0.2 * PPI);
    g.strokeStyle = '#6b665a'; g.lineWidth = 3; g.strokeRect(-0.3 * PPI, -0.42 * PPI, 0.6 * PPI, 0.84 * PPI); g.restore();
  }
  // trees: a drop shadow, a dark body, then many leaf blobs, lit from the top-left
  const pal: [string, string, string][] = [['#134a22', '#2a7d34', '#6bbf4a'], ['#17552a', '#34903c', '#86d054'], ['#1b4a30', '#2f8a60', '#58c59a'], ['#5c4a12', '#b0851e', '#f0c447'], ['#6a2f12', '#c25a1c', '#ffa23a'], ['#1d5a22', '#3e9a30', '#a8d84a']];
  const trees: { x: number; z: number; r: number; p: [string, string, string] }[] = [];
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W, z = rnd() * H, xin = x / PPI, zin = z / PPI;
    if (Math.abs(zin - riverZ(xin)) < 3.3 || Math.hypot(xin - 27, zin - 7.8) < 5.4) continue;
    const r = (0.5 + rnd() * rnd() * 1.6 + 0.3) * PPI; trees.push({ x, z, r, p: pick(pal) });
  }
  trees.sort((a, b) => a.z - b.z);
  for (const t of trees) {
    g.fillStyle = 'rgba(0,12,0,0.34)'; g.beginPath(); g.ellipse(t.x + t.r * 0.2, t.z + t.r * 0.26, t.r * 1.02, t.r * 0.95, 0, 0, TAU); g.fill();
    g.fillStyle = t.p[0]; g.beginPath(); g.arc(t.x, t.z, t.r, 0, TAU); g.fill();
    const n = Math.round(8 + t.r / PPI * 12);
    for (let k = 0; k < n; k++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * t.r * 0.78, lr = t.r * (0.2 + rnd() * 0.22);
      const lx = t.x + Math.cos(a) * d, lz = t.z + Math.sin(a) * d, lit = clamp01(0.5 + (-Math.cos(a) - Math.sin(a)) * 0.35 * (d / t.r) + (rnd() - 0.5) * 0.4);
      g.fillStyle = lit > 0.62 ? t.p[2] : lit > 0.34 ? t.p[1] : t.p[0]; g.globalAlpha = 0.9;
      g.beginPath(); g.arc(lx, lz, lr, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(5,25,8,0.55)'; g.lineWidth = 2.5; g.beginPath(); g.arc(t.x, t.z, t.r, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(190,240,150,0.30)'; g.lineWidth = 2; g.beginPath(); g.arc(t.x, t.z, t.r * 0.9, Math.PI * 1.05, Math.PI * 1.55); g.stroke();
  }
  // bushes, rocks and flowers
  for (let i = 0; i < 90; i++) {
    const x = rnd() * W, z = rnd() * H, xin = x / PPI, zin = z / PPI; if (Math.abs(zin - riverZ(xin)) < 2.6 || Math.hypot(xin - 27, zin - 7.8) < 4.8) continue;
    if (i % 3 === 0) { g.fillStyle = `rgb(${110 + rnd() * 60 | 0},${108 + rnd() * 50 | 0},${98 + rnd() * 50 | 0})`; g.beginPath(); g.ellipse(x, z, (0.12 + rnd() * 0.26) * PPI, (0.1 + rnd() * 0.2) * PPI, rnd() * 3, 0, TAU); g.fill(); }
    else for (let k = 0; k < 7; k++) { g.fillStyle = pick(['#d8d046', '#f2f2f2', '#e86aa0', '#f09a3a']); g.beginPath(); g.arc(x + (rnd() - 0.5) * 26, z + (rnd() - 0.5) * 26, 2 + rnd() * 2, 0, TAU); g.fill(); }
  }
  // a 1-inch grid
  g.strokeStyle = 'rgba(255,255,255,0.075)'; g.lineWidth = 1.4;
  for (let x = 0; x <= TW; x++) { g.beginPath(); g.moveTo(x * PPI, 0); g.lineTo(x * PPI, H); g.stroke(); }
  for (let z = 0; z <= TD; z++) { g.beginPath(); g.moveTo(0, z * PPI); g.lineTo(W, z * PPI); g.stroke(); }
  return c;
}
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

export { hash };
