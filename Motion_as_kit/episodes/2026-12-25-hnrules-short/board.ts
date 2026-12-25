// Drawing for the switchboard Short: a blurred back wall of switches, the page panels (recreated, illustrative: invented titles
// and names, no HN or YC logo), the address bar, the four toggle switches and small helpers.
import { clamp, ease, hash, lerp } from '@engine/util';
import { F, font, measure } from '@engine/type';

export type C = CanvasRenderingContext2D;
export const B9 = F.archivo(100, 900), B7 = F.archivo(100, 700), B5 = F.archivo(100, 500), B3 = F.archivo(100, 300), NAR = F.archivo(75, 900), MONO = F.mono(700), MONO5 = F.mono(500);
export const INK = '#101417', INK2 = '#1C2429', STEEL = '#36434B', ASH = '#97A6AD', CREAM = '#F4EFE3', ORANGE = '#FF7A1A', AMBER = '#FFC24A', XRED = '#CC1010', GREEN = '#3FCB6B';
export const HNBAR = '#FF6600', RG = '#005A00', RR = '#BE2828', PAGEINK = '#1c1b22', PAGEGREY = '#77747d';

export function txt(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic'; c.letterSpacing = `${sp}px`;
  c.fillText(s, x, y); c.letterSpacing = '0px'; c.textAlign = 'left';
}
export function box(c: C, x: number, y: number, w: number, h: number, r: number | number[], fill?: string, line?: string, lw = 3) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(); }
}
const tri = (c: C, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.7); c.lineTo(x - r, y + r * 0.7); c.closePath(); c.fill(); };
export function star(c: C, x: number, y: number, r: number, col: string) {
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.44 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  c.closePath(); c.fill();
}
export function pill(c: C, s: string, cx: number, cy: number, size: number, fill: string, col: string, a = 1, sc = 1, fam = B9) {
  if (a <= 0 || sc <= 0.001) return;
  const w = measure(s, fam, size, 2) + size * 1.2;
  c.save(); c.globalAlpha *= a; c.translate(cx, cy); c.scale(sc, sc);
  box(c, -w / 2, -size * 0.92, w, size * 1.45, size * 0.72, fill);
  txt(c, s, 0, size * 0.18, size, fam, col, 'center', 2);
  c.restore();
}

/** the far wall: rows of small switches, lamps and cables, blurred once */
export function wall(w: number, h: number) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#232d33'); bg.addColorStop(1, '#0c1013');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.filter = 'blur(7px)';
  for (let row = 0; row < 14; row++) for (let col = 0; col < 8; col++) {
    const x = 70 + col * 160 + 30 * hash(row, col, 1), y = 70 + row * 148 + 20 * hash(row, col, 2);
    box(g, x - 42, y - 30, 84, 96, 12, '#1a2227');
    g.fillStyle = '#3a4850'; g.beginPath(); g.arc(x, y + 26, 18, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5b6b73'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y + 26); g.lineTo(x + 14 * (hash(row, col, 3) - 0.5), y - 4); g.stroke();
    const lamp = hash(row, col, 4);
    g.fillStyle = lamp < 0.08 ? '#ffb347' : lamp < 0.13 ? '#3fcb6b' : '#2c373d';
    g.beginPath(); g.arc(x, y - 16, 9, 0, Math.PI * 2); g.fill();
  }
  for (let k = 0; k < 6; k++) {
    g.strokeStyle = ['#a33c2b', '#1f5f4a', '#3a4a8c'][k % 3]!; g.lineWidth = 14; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-40, 200 + 290 * k); g.bezierCurveTo(300, 80 + 290 * k, 800, 420 + 290 * k, w + 40, 250 + 290 * k); g.stroke();
  }
  g.filter = 'none';
  const v = g.createRadialGradient(w / 2, h * 0.42, 200, w / 2, h * 0.5, h * 0.65);
  v.addColorStop(0, 'rgba(0,0,0,0.18)'); v.addColorStop(1, 'rgba(0,0,0,0.66)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  return cv;
}

/** panel frame: shadowed card with a steel bezel */
export function panel(c: C, x: number, y: number, w: number, h: number, fill: string) {
  c.save(); c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 48; c.shadowOffsetY = 26;
  box(c, x - 14, y - 14, w + 28, h + 28, 34, '#4a5961'); c.restore();
  const g = c.createLinearGradient(x, y - 14, x, y + h + 14); g.addColorStop(0, '#7b8c94'); g.addColorStop(0.08, '#4d5c64'); g.addColorStop(1, '#2a343a');
  box(c, x - 14, y - 14, w + 28, h + 28, 34); c.fillStyle = g; c.fill();
  box(c, x, y, w, h, 22, fill);
  for (const [sx, sy] of [[x + 2, y + 2], [x + w - 2, y + 2], [x + 2, y + h - 2], [x + w - 2, y + h - 2]] as const) {
    c.fillStyle = '#aab8bf'; c.beginPath(); c.arc(sx, sy, 9, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#4a5961'; c.lineWidth = 3; c.beginPath(); c.moveTo(sx - 6, sy - 3); c.lineTo(sx + 6, sy + 3); c.stroke();
  }
}

export function bar(c: C, x: number, y: number, w: number, col: string, right = 'new | past | ask | show') {
  box(c, x, y, w, 92, [22, 22, 0, 0], col);
  txt(c, 'Hacker News', x + 28, y + 62, 46, B9, '#14100c');
  if (right) txt(c, right, x + w - 28, y + 60, 30, B5, '#2a1708', 'right');
}

/** the address bar under the orange bar: the host small, the path big (that is what you type) */
export function address(c: C, x: number, y: number, w: number, from: string, to: string, k: number) {
  box(c, x + 24, y, w - 48, 136, 26, '#FFFFFF', '#c9c2b0', 3);
  txt(c, 'news.ycombinator.com/', x + 52, y + 46, 32, MONO5, PAGEGREY);
  const size = 58;
  const tail = from.slice(from.indexOf('?') < 0 ? from.length : from.indexOf('?'));
  const hf = from.slice(0, from.length - tail.length), ht = to.slice(0, to.length - tail.length);
  const wf = measure(hf, MONO, size), wt = measure(ht, MONO, size), ww = lerp(wf, wt, k);
  const bx = x + 52, by = y + 110;
  if (hf !== ht) {
    box(c, bx - 6, by - 52, ww + 12, 70, 10, k > 0.5 ? 'rgba(63,203,107,0.34)' : 'rgba(255,194,74,0.34)');
    c.save(); c.beginPath(); c.rect(bx - 4, by - 56, Math.max(wf, wt) + 8, 74); c.clip();
    txt(c, hf, bx, by - 74 * k, size, MONO, PAGEINK);
    txt(c, ht, bx, by + 74 - 74 * k, size, MONO, '#0A6B36');
    c.restore();
  } else txt(c, hf, bx, by, size, MONO, PAGEINK);
  txt(c, tail, bx + ww, by, size, MONO, PAGEINK);
}

export interface Row { t: string; pts: number; com: number; by: string }
export const ROWS: Row[] = [
  { t: 'A database in one file', pts: 312, com: 148, by: 'quiet_fox7' },
  { t: 'The floppy disk story', pts: 87, com: 41, by: 'mlind' },
  { t: 'Why our build got slow', pts: 412, com: 506, by: 'tern_ops' },
  { t: 'What did you learn?', pts: 256, com: 140, by: 'paperclip7' },
  { t: 'Renaming 10,000 files', pts: 64, com: 22, by: 'okapi_k7' },
];

/** one story row; `points` adds a big points column (green from 200 up), `pop` swells it */
export function row(c: C, r: Row, x: number, y: number, w: number, h: number, rank: number, o: { rankCol?: string; a?: number; points?: boolean; pop?: number } = {}) {
  c.save(); c.globalAlpha *= o.a ?? 1;
  txt(c, `${rank}.`, x + 56, y + h * 0.45, 34, B7, o.rankCol ?? PAGEGREY, 'right');
  tri(c, x + 84, y + h * 0.34, 12, '#9a9aa0');
  txt(c, r.t, x + 112, y + h * 0.45, 40, B7, PAGEINK);
  txt(c, `${r.pts} points by ${r.by} | ${r.com} comments`, x + 114, y + h * 0.82, 28, B3, PAGEGREY);
  if (o.points) txt(c, `${r.pts}`, x + w - 36, y + h * 0.64 + 10 * (o.pop ?? 0), 52 * (1 + (o.pop ?? 0)), B9, r.pts >= 200 ? '#12823b' : '#c2321f', 'right');
  c.restore();
}

export interface Comm { u: string; min: number; s: string; green?: boolean }
// listed in ranked order; newest first moves only the green one up past the other two
export const COMMS: Comm[] = [
  { u: 'rvdm_k7', min: 240, s: 'Same thing with two linkers.' },
  { u: 'quiet_fox7', min: 540, s: 'The cache key was the bug.' },
  { u: 'new_here_42', min: 12, s: 'Did you try a clean build?', green: true },
];
export const ageOf = (m: number) => (m < 60 ? `${m} min ago` : `${Math.round(m / 60)} hours ago`);

/** three comments: ranked order (k = 0) to newest first (k = 1); the newest glows before it moves, its age pulses */
export function comments(c: C, x: number, y: number, w: number, k: number, glow: number, pulse = 0) {
  const byAge = [...COMMS.keys()].sort((i, j) => COMMS[i]!.min - COMMS[j]!.min);
  const order = [...COMMS.keys()].sort((i, j) => (i - byAge.indexOf(i)) - (j - byAge.indexOf(j)));
  order.forEach((i) => {
    const cm = COMMS[i]!, s1 = byAge.indexOf(i);
    const s = lerp(i, s1, k);
    const up = s1 < i;
    const yy = y + s * 138, off = Math.sin(Math.PI * k) * (up ? -46 : 46) * Math.min(1, Math.abs(s1 - i));
    const newest = cm.green;
    c.save(); c.translate(off, newest ? -8 * glow * (1 - k) : 0);
    if (!newest) c.globalAlpha = 1 - 0.6 * Math.sin(Math.PI * k);
    if (newest && glow > 0) { c.shadowColor = 'rgba(30,160,70,0.75)'; c.shadowBlur = 34 * glow; }
    else if (up && k > 0 && k < 1) { c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = 24; c.shadowOffsetY = 10; }
    box(c, x + 24, yy, w - 48, 124, 18, newest && glow > 0 ? '#EAF9E6' : '#FFFFFF', '#e0dbcd', 3);
    c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
    tri(c, x + 60, yy + 40, 12, '#9a9aa0');
    txt(c, cm.u, x + 88, yy + 48, 32, B7, cm.green ? '#2e8b3a' : PAGEGREY);
    const ax = x + 88 + measure(cm.u, B7, 32);
    if (newest && pulse > 0) {
      const size = 32 * (1 + 0.18 * pulse);
      txt(c, ` ${ageOf(cm.min)} [-]`, ax, yy + 48, size, B7, '#2e8b3a');
    } else txt(c, ` ${ageOf(cm.min)} [-]`, ax, yy + 48, 32, B3, PAGEGREY);
    txt(c, cm.s, x + 88, yy + 100, 42, B5, PAGEINK);
    c.restore();
  });
}

/** a book with a spine and a bookmark (the repository, not a brand mark) */
export function bookIcon(c: C, x: number, y: number, col: string, mark: string) {
  c.save(); c.strokeStyle = col; c.lineWidth = 8; c.lineJoin = 'round';
  box(c, x, y, 70, 88, 10, undefined, col, 8);
  c.beginPath(); c.moveTo(x + 20, y); c.lineTo(x + 20, y + 88); c.stroke();
  c.fillStyle = mark; c.beginPath(); c.moveTo(x + 40, y - 2); c.lineTo(x + 56, y - 2); c.lineTo(x + 56, y + 42); c.lineTo(x + 48, y + 32); c.lineTo(x + 40, y + 42); c.closePath(); c.fill();
  c.restore();
}

/** a toggle switch on the steel plate: on 0..1 (may overshoot past 1) */
export function toggle(c: C, cx: number, cy: number, on: number, label: string, col: string) {
  const lit = clamp(on * 1.4 - 0.4);
  c.save();
  if (lit > 0) { c.shadowColor = col; c.shadowBlur = 34 * lit; }
  c.fillStyle = lit > 0 ? col : '#232c31'; c.beginPath(); c.arc(cx, cy - 92, 20, 0, Math.PI * 2); c.fill();
  c.restore();
  c.strokeStyle = '#8697a0'; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy - 92, 23, 0, Math.PI * 2); c.stroke();
  const g = c.createRadialGradient(cx - 14, cy - 14, 6, cx, cy, 58); g.addColorStop(0, '#cfd9de'); g.addColorStop(1, '#5d6e76');
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, 50, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#222b30'; c.beginPath(); c.arc(cx, cy, 28, 0, Math.PI * 2); c.fill();
  const ey = cy + Math.sin(lerp(0.72, -0.72, on)) * 74;
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 30; c.beginPath(); c.moveTo(cx + 6, cy + 8); c.lineTo(cx + 6, ey + 14); c.stroke();
  const lg = c.createLinearGradient(cx - 14, 0, cx + 14, 0); lg.addColorStop(0, '#8d9ca3'); lg.addColorStop(0.45, '#f2f6f8'); lg.addColorStop(1, '#8d9ca3');
  c.strokeStyle = lg; c.lineWidth = 26; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, ey); c.stroke();
  c.fillStyle = '#eef3f5'; c.beginPath(); c.arc(cx, ey, 19, 0, Math.PI * 2); c.fill();
  c.lineCap = 'butt';
  txt(c, label, cx, cy + 112, 42, B9, on > 0.5 ? CREAM : ASH, 'center', 0);
}

export function snow(c: C, t: number, a: number, W: number, H: number) {
  if (a <= 0) return;
  c.save(); c.fillStyle = '#FFFFFF';
  for (let i = 0; i < 90; i++) {
    const sp = 90 + 150 * hash(i, 3);
    const y = ((hash(i, 4) * (H + 100) + t * sp) % (H + 100)) - 50;
    const x = hash(i, 5) * W + 24 * Math.sin(t * (0.6 + hash(i, 6)) + i);
    c.globalAlpha = a * (0.3 + 0.6 * hash(i, 7));
    c.beginPath(); c.arc(x, y, 2 + 4 * hash(i, 8), 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

export { ease, clamp, lerp };
