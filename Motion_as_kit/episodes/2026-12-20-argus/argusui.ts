// The REAL Argus look, recreated for the pane textures (ILLUSTRATION: redrawn from the project's own README demo animations and its screenshot;
// the process names and numbers in it are the demo's). Everything is drawn in "SVG units" (the README demos are 440 x 260) scaled to the pane
// (1920 x 1080), so the geometry is the project's own: window #202020, cards of 3.5 % white with a 7 % hairline, the accent #4CC2FF, the
// stepped CPU chart #46CFF4, heat cells rgba(244,170,60, a), red End task. Pure functions of their arguments (no time inside).
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, noise1, TAU } from '@engine/util';
import { rr } from '@kit/_ui';

type C = CanvasRenderingContext2D;

export const U = {
  win: '#202020', panel: '#2A2B31', card: 'rgba(255,255,255,0.035)', fill6: 'rgba(255,255,255,0.06)', fill12: 'rgba(255,255,255,0.12)',
  line: 'rgba(255,255,255,0.07)', line2: 'rgba(255,255,255,0.12)', text: '#F1F2F6', text2: '#A9ADBB', text3: '#6F7384',
  accent: '#4CC2FF', chart: '#46CFF4', red: '#FF6A5C', redFill: 'rgba(201,71,61,0.22)',
  cpu: '#46CFF4', mem: '#9B8CFF', disk: '#F4B446', net: '#4FD18B', gpu: '#FF7AA8', ecore: '#8EB2FF',
};
export const PANE_W = 1920, PANE_H = 1080;
/** SVG units -> pane px: the 440 x 260 demo window fills the pane's height, centred */
export const K = PANE_H / 260;
export const OX = (PANE_W - 440 * K) / 2;

const fam = (w = 500) => F.archivo(87.5, w);

/** run `fn` with the context in SVG units */
export function svg(c: C, fn: () => void) { c.save(); c.translate(OX, 0); c.scale(K, K); fn(); c.restore(); }

/** text in SVG units; `w` weight 400..700 */
export function st(c: C, s: string, x: number, y: number, size: number, col: string, o: { w?: number; a?: CanvasTextAlign; al?: number } = {}) {
  c.font = font(fam(o.w ?? 500), size); c.fillStyle = col; c.textAlign = o.a ?? 'left'; c.textBaseline = 'alphabetic';
  const ga = c.globalAlpha;
  if (o.al !== undefined) c.globalAlpha = ga * o.al;
  c.fillText(s, x, y);
  c.globalAlpha = ga;
  c.textAlign = 'left';
}
export const sw = (s: string, size: number, w = 500) => measure(s, fam(w), size);

// ---------------------------------------------------------------- icons (16 x 16 SVG units, top-left at x, y)
export type IconKind = 'edge' | 'code' | 'excel' | 'handbrake' | 'onedrive' | 'node' | 'explorer' | 'term' | 'java' | 'curl' | 'svc' | 'doc' | 'argus';
export function icon(c: C, k: IconKind, x: number, y: number, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const sq = (col: string) => { c.fillStyle = col; rr(c, 0, 0, 16, 16, 3.5); c.fill(); };
  c.lineCap = 'round'; c.lineJoin = 'round';
  switch (k) {
    case 'edge':
      c.fillStyle = '#1C9A8F'; c.beginPath(); c.arc(8, 8, 7, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1; c.beginPath(); c.ellipse(8, 8, 3, 7, 0, 0, TAU); c.moveTo(1.5, 8); c.lineTo(14.5, 8); c.stroke(); break;
    case 'code':
      sq('#2F7FD8'); c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(6.3, 5.2); c.lineTo(3.6, 8); c.lineTo(6.3, 10.8); c.moveTo(9.7, 5.2); c.lineTo(12.4, 8); c.lineTo(9.7, 10.8); c.stroke(); break;
    case 'excel':
      sq('#1F8F4E'); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(4, 5); c.lineTo(12, 5); c.moveTo(4, 8); c.lineTo(12, 8); c.moveTo(4, 11); c.lineTo(12, 11); c.moveTo(8, 4); c.lineTo(8, 12); c.stroke(); break;
    case 'handbrake':
      sq('#D9682F'); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(6.3, 4.8); c.lineTo(6.3, 11.2); c.lineTo(11.2, 8); c.closePath(); c.fill(); break;
    case 'onedrive':
      sq('#2A6FD6'); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(5, 11.5); c.lineTo(11.3, 11.5); c.arc(11.3, 9.3, 2.2, Math.PI / 2, -Math.PI / 2, true); c.arc(8.4, 7.6, 3, -0.3, Math.PI, true); c.arc(5.4, 9.4, 2.1, Math.PI * 1.45, Math.PI / 2, true); c.closePath(); c.fill(); break;
    case 'node':
      c.fillStyle = '#3C873A'; c.beginPath(); c.moveTo(8, 0.8); c.lineTo(14.3, 4.4); c.lineTo(14.3, 11.6); c.lineTo(8, 15.2); c.lineTo(1.7, 11.6); c.lineTo(1.7, 4.4); c.closePath(); c.fill();
      c.font = font(F.archivo(100, 700), 8); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('n', 8, 11.2); c.textAlign = 'left'; break;
    case 'explorer':
      c.fillStyle = '#E8B33A'; c.beginPath(); c.moveTo(1, 4.5); c.arcTo(1, 3, 2.5, 3, 1.5); c.lineTo(6.3, 3); c.lineTo(7.9, 4.6); c.lineTo(13.5, 4.6); c.arcTo(15, 4.6, 15, 6.1, 1.5); c.lineTo(15, 6.5); c.lineTo(1, 6.5); c.closePath(); c.fill();
      c.fillStyle = '#F6CD5B'; rr(c, 1, 6.5, 14, 7.5, [0, 0, 1.5, 1.5]); c.fill(); break;
    case 'term':
      sq('#3C404C'); c.strokeStyle = '#fff'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(4, 5.5); c.lineTo(6.5, 8); c.lineTo(4, 10.5); c.moveTo(8, 11); c.lineTo(12, 11); c.stroke(); break;
    case 'java':
      sq('#C9473D'); c.font = font(F.archivo(100, 700), 10); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('J', 8, 12); c.textAlign = 'left'; break;
    case 'curl':
      sq('#245FB8'); c.font = font(F.archivo(100, 700), 10); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('c', 8, 12); c.textAlign = 'left'; break;
    case 'svc':
      sq('#4B5563'); c.fillStyle = 'rgba(255,255,255,0.9)'; rr(c, 3.5, 4, 9, 3, 1); c.fill(); c.fillStyle = 'rgba(255,255,255,0.6)'; rr(c, 3.5, 9, 9, 3, 1); c.fill(); break;
    case 'doc':
      c.fillStyle = '#E9ECF2'; c.strokeStyle = '#9AA0AD'; c.lineWidth = 1; c.beginPath(); c.moveTo(3, 1.5); c.lineTo(9.5, 1.5); c.lineTo(13, 5); c.lineTo(13, 14.5); c.lineTo(3, 14.5); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#1F8F4E'; rr(c, 5, 7.5, 6, 5, 0.8); c.fill(); break;
    case 'argus': logo(c, 0, 0, 16); break;
  }
  c.restore();
}

// ---------------------------------------------------------------- the logo (logo.svg: a tile, three window dots, columns of dots)
const DIM: [number, number][] = [[47.36, 78.49], [47.36, 110.74], [47.36, 143], [47.36, 175.26], [79.61, 78.49], [79.61, 110.74], [79.61, 143], [111.87, 78.49], [111.87, 110.74], [111.87, 143], [111.87, 175.26], [144.13, 78.49], [144.13, 110.74], [176.39, 78.49], [176.39, 110.74], [176.39, 143], [208.64, 78.49]];
const LIT: [number, number][] = [[47.36, 207.51], [79.61, 175.26], [79.61, 207.51], [111.87, 207.51], [144.13, 143], [144.13, 175.26], [144.13, 207.51], [176.39, 175.26], [176.39, 207.51]];
const ACC: [number, number][] = [[208.64, 110.74], [208.64, 143], [208.64, 175.26], [208.64, 207.51]];
/** the Argus app icon; `on` 0..1 lights the dots (a sweep from the left), `s` is the size in px */
export function logo(c: C, x: number, y: number, s: number, on = 1, glow = 0) {
  c.save(); c.translate(x, y); c.scale(s / 256, s / 256);
  const g = c.createLinearGradient(0, 12, 0, 244); g.addColorStop(0, '#2D3137'); g.addColorStop(1, '#16181D');
  c.fillStyle = g; rr(c, 12, 12, 232, 232, 54); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 3; rr(c, 13.5, 13.5, 229, 229, 52.5); c.stroke();
  const dot = (px: number, py: number, r: number, col: string, a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.arc(px, py, r, 0, TAU); c.fill(); };
  dot(47.36, 39.56, 7.5, '#4CC2FF'); dot(71.36, 39.56, 7.5, '#CFD1D5', 0.7); dot(95.36, 39.56, 7.5, '#CFD1D5', 0.7);
  const k = (px: number) => clamp(on * 1.35 - (px - 40) / 190 * 0.35);
  for (const [px, py] of DIM) dot(px, py, 11.36, '#CFD1D5', 0.13);
  for (const [px, py] of LIT) dot(px, py, 11.36, '#CFD1D5', 0.13 + 0.87 * k(px));
  for (const [px, py] of ACC) {
    if (glow > 0) { c.globalAlpha = 0.35 * glow; c.fillStyle = '#4CC2FF'; c.beginPath(); c.arc(px, py, 11.36 * (1.7 + glow), 0, TAU); c.fill(); }
    dot(px, py, 11.36, '#4CC2FF', 0.13 + 0.87 * k(px));
  }
  c.restore();
}

// ---------------------------------------------------------------- window, tabs (SVG units)
export const TABS = ['Processes', 'Performance', 'Services', 'Startup', 'Connections', 'History'];
const TAB_X = [18, 86.72, 172.68, 232.27, 287.68, 371.95];
/** centre x of tab i (SVG units) */
export const tabCx = (i: number) => TAB_X[i]! + sw(TABS[i]!, 12.5, 600) / 2;

/** the window body and the tab strip; `tab` may be fractional while the underline slides */
export function windowSvg(c: C, tab: number) {
  c.fillStyle = U.win; rr(c, 0.5, 0.5, 439, 259, 10); c.fill();
  c.strokeStyle = U.line2; c.lineWidth = 1; rr(c, 0.5, 0.5, 439, 259, 10); c.stroke();
  const ti = Math.round(tab);
  TABS.forEach((s, i) => st(c, s, TAB_X[i]!, 22, 12.5, i === ti ? U.text : U.text2, { w: i === ti ? 600 : 500 }));
  const a = Math.floor(clamp(tab, 0, TABS.length - 1 - 1e-6)), f = tab - a;
  const cx = lerp(tabCx(a), tabCx(Math.min(TABS.length - 1, a + 1)), f);
  c.fillStyle = U.accent; rr(c, cx - 8, 28, 16, 3, 1.5); c.fill();
}

export function chip(c: C, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) {
  c.fillStyle = fill; rr(c, x, y, w, h, r); c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; rr(c, x + 0.5, y + 0.5, w - 1, h - 1, r); c.stroke(); }
}
const chevron = (c: C, x: number, y: number) => { c.strokeStyle = U.text2; c.lineWidth = 1.3; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x + 1, y + 3); c.lineTo(x + 5, y + 7); c.lineTo(x + 9, y + 3); c.stroke(); };
const xmark = (c: C, x: number, y: number, d = 6) => { c.strokeStyle = U.text2; c.lineWidth = 1.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + d, y + d); c.moveTo(x + d, y); c.lineTo(x, y + d); c.stroke(); };

// ---------------------------------------------------------------- CPU history data (150 bins over three days) and the stepped chart
export const BINS = 150;
export interface Spike { at: number; h: number; w: number }
/** deterministic series: a quiet base with a daily swell and a few spikes (the culprit is the tallest) */
export function series(seed: number, spikes: Spike[], base = 0.1): number[] {
  const out: number[] = [];
  for (let i = 0; i < BINS; i++) {
    let v = base + 0.035 * noise1(i * 0.31, seed) + 0.025 * noise1(i * 1.7 + 4, seed + 1) + 0.03 * Math.max(0, Math.sin((i / 50) * TAU - 1.7));
    for (const s of spikes) v += s.h * Math.exp(-(((i - s.at) / s.w) ** 2));
    out.push(clamp(v, 0.02, 0.98));
  }
  return out;
}
/** a stepped area + line (the Argus chart), values 0..1 in [x, x+w] x [y, y+h]; `reveal` 0..1 draws only the left part */
export function stepChart(c: C, v: number[], x: number, y: number, w: number, h: number, o: { reveal?: number; col?: string; lw?: number; fill?: number; from?: number; to?: number } = {}) {
  const i0 = o.from ?? 0, i1 = o.to ?? v.length, n = i1 - i0, bw = w / n, rv = o.reveal ?? 1;
  const last = Math.max(1, Math.round(n * rv));
  const col = o.col ?? U.chart;
  const pt = (i: number): [number, number, number] => [x + i * bw, y + h - clamp(v[i0 + i]!) * h, x + (i + 1) * bw];
  c.save();
  c.beginPath(); c.rect(x - 2, y - 4, w + 4, h + 8); c.clip();
  c.beginPath();
  for (let i = 0; i < last; i++) { const [px, py, nx] = pt(i); if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); c.lineTo(Math.min(nx, x + w), py); }
  const ex = x + Math.min(w, last * bw);
  c.lineTo(ex, y + h); c.lineTo(x, y + h); c.closePath();
  { const ga = c.globalAlpha; c.fillStyle = col; c.globalAlpha = ga * (o.fill ?? 0.16); c.fill(); c.globalAlpha = ga; }
  c.beginPath();
  for (let i = 0; i < last; i++) { const [px, py, nx] = pt(i); if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); c.lineTo(Math.min(nx, x + w), py); }
  c.strokeStyle = col; c.lineWidth = o.lw ?? 1.3; c.lineJoin = 'round'; c.stroke();
  c.restore();
}

// ---------------------------------------------------------------- the History page
export interface Proc { icon: IconKind; name: string; cpu: number; mem: string; memV: number }
export interface HistState {
  /** 0 = the 5-minute view, 1 = the 3-day view; fractional crossfades (as in the README demo) */
  range: number;
  /** chart data for the 3-day view and the 5-minute view */
  days: number[]; recent: number[];
  /** hover line (0..1 across the chart) or -1; selection (0..1 centre) or -1 and its fade-in */
  hover: number; sel: number; selA: number;
  /** the value shown beside the chart title */
  val: string;
  /** the process list: title, which segment is on (0 Moment, 1 Range), rows, alpha, slide-in */
  title: string; seg: number; rows: Proc[]; rowsA: number; rowsK: number;
  /** x labels of the 3-day view */
  dayLabels: string[]; first: string; last: string;
  /** a red marker over a selected bin (the freeze) */
  mark?: number;
}
const CH = { x: 22, y: 60, w: 396, h: 66 };
export function historySvg(c: C, p: HistState, chrome = true) {
  if (chrome) windowSvg(c, 5);
  chip(c, 12, 38, 416, 132, 6, U.card, U.line);
  c.fillStyle = U.chart; rr(c, 22, 46.5, 7, 7, 1.5); c.fill();
  st(c, 'CPU utilization', 34, 53.5, 11, U.text, { w: 600 });
  c.save(); c.translate(112.72, 44.5); chevron(c, 0, 0); c.restore();
  st(c, p.val, 132.72, 53.5, 11, U.text, { w: 600 });
  // axes
  const rngA = p.range;
  c.save(); c.globalAlpha *= 1 - rngA;
  for (let i = 0; i < 5; i++) { const x = 69.52 + i * 79.2; c.strokeStyle = U.line; c.lineWidth = 1; c.beginPath(); c.moveTo(x, 60); c.lineTo(x, 126); c.stroke(); st(c, ['15:58', '15:59', '16:00', '16:01', '16:02'][i]!, x, 138, 10, U.text3, { a: 'center' }); }
  c.restore();
  c.save(); c.globalAlpha *= rngA;
  p.dayLabels.forEach((s, i) => { const x = 65.78 + i * 132; c.strokeStyle = U.line; c.lineWidth = 1; c.beginPath(); c.moveTo(x, 60); c.lineTo(x, 126); c.stroke(); st(c, s, x, 138, 10, U.text3, { a: 'center' }); });
  c.restore();
  // the charts
  c.save(); c.globalAlpha *= 1 - rngA; stepChart(c, p.recent, CH.x, CH.y + 2, CH.w, CH.h - 4, { lw: 1.3 }); c.restore();
  c.save(); c.globalAlpha *= rngA; stepChart(c, p.days, CH.x, CH.y + 2, CH.w, CH.h - 4, { lw: 1.3 }); c.restore();
  // hover line and selection
  if (p.hover >= 0 && rngA > 0.5) { const x = CH.x + p.hover * CH.w; c.strokeStyle = 'rgba(241,242,246,0.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, 60); c.lineTo(x, 126); c.stroke(); }
  if (p.sel >= 0 && p.selA > 0) {
    const x = CH.x + p.sel * CH.w, a = p.selA;
    c.save(); c.globalAlpha *= a;
    c.fillStyle = 'rgba(76,194,255,0.12)'; c.fillRect(x - 1.4, 60, 2.75 + 2 * (1 - a), 66);
    c.strokeStyle = 'rgba(76,194,255,0.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 0.9, 60); c.lineTo(x - 0.9, 126); c.moveTo(x + 0.85, 60); c.lineTo(x + 0.85, 126); c.stroke();
    c.restore();
    // the zoom chip
    const cx = clamp(x - 60, 16, 300), ca = clamp((a - 0.3) / 0.7);
    c.save(); c.globalAlpha *= ca; c.translate(0, (1 - ca) * -4);
    chip(c, cx, 63, 123.83, 18, 4, U.panel, U.line2);
    c.strokeStyle = U.text2; c.lineWidth = 1.1; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(cx + 7, 70.5); c.lineTo(cx + 7, 67.5); c.lineTo(cx + 10, 67.5); c.moveTo(cx + 13, 67.5); c.lineTo(cx + 16, 67.5); c.lineTo(cx + 16, 70.5); c.moveTo(cx + 16, 73.5); c.lineTo(cx + 16, 76.5); c.lineTo(cx + 13, 76.5); c.moveTo(cx + 10, 76.5); c.lineTo(cx + 7, 76.5); c.lineTo(cx + 7, 73.5); c.stroke();
    st(c, 'Zoom to selection', cx + 21, 75.5, 10, U.text);
    xmark(c, cx + 110, 69.2, 5.6);
    c.restore();
  }
  // range row
  chip(c, 20, 145, 79.69, 20, 10, U.fill6, U.line2);
  st(c, 'Last 5 min', 30, 159, 11, U.text, { al: 1 - rngA });
  st(c, '3 days', 30, 159, 11, U.text, { al: rngA });
  c.save(); c.translate(82.69, 150.5); chevron(c, 0, 0); c.restore();
  chip(c, 105.69, 145, 314.31, 20, 10, U.fill6, U.line);
  st(c, p.first, 113.69, 158.5, 9.5, U.text3);
  st(c, p.last, 398, 158.5, 9.5, U.text3, { a: 'end' });
  c.strokeStyle = U.accent; c.lineWidth = 1.3; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(404, 155); c.lineTo(412, 155); c.moveTo(408.8, 151.5); c.lineTo(412.3, 155); c.lineTo(408.8, 158.5); c.stroke();
  // the mini map with the range handle
  c.save(); c.globalAlpha *= rngA;
  const mx = 156.55, mw = 203.38;
  c.save(); c.beginPath(); c.rect(mx, 147.5, mw, 15); c.clip(); stepChart(c, p.days, mx, 146, mw, 15, { lw: 0.8, fill: 0.12 }); c.restore();
  c.strokeStyle = U.accent; c.lineWidth = 1.5; rr(c, mx, 147.5, mw, 15, 4); c.stroke();
  c.fillStyle = U.accent; rr(c, mx - 1.5, 151, 3, 8, 1.5); c.fill(); rr(c, mx + mw - 1.5, 151, 3, 8, 1.5); c.fill();
  c.restore();
  // the process card
  chip(c, 12, 176, 416, 78, 6, U.card, U.line);
  const tw = sw(p.title, 11.5, 600);
  st(c, p.title, 22, 194, 11.5, U.text, { w: 600 });
  if (p.seg >= 0) {
    xmark(c, 22 + tw + 6, 187, 6);
    const sx = 22 + tw + 24;
    chip(c, sx, 181, 99.45, 18, 4, U.fill6, U.line);
    st(c, 'Moment', sx + 28.4, 193.5, 10, U.text2, { a: 'center' }); st(c, 'Range', sx + 76.1, 193.5, 10, U.text2, { a: 'center' });
    const px = lerp(sx + 2, sx + 54.8, p.seg), pw = lerp(52.83, 42.62, p.seg);
    chip(c, px, 183, pw, 14, 3, U.fill12, U.line);
    st(c, p.seg < 0.5 ? 'Moment' : 'Range', px + pw / 2, 193.5, 10, U.text, { w: 600, a: 'center' });
  }
  c.save(); c.globalAlpha *= p.rowsA;
  p.rows.forEach((r, i) => {
    const y = 205 + i * 16, k = clamp(p.rowsK * 3.2 - i * 0.6), yy = y + (1 - ease.outCubic(k)) * 6;
    c.save(); c.globalAlpha *= k;
    c.fillStyle = `rgba(244,170,60,${0.02 + 0.32 * clamp(r.cpu / 60)})`; c.fillRect(266, yy, 68, 14);
    c.fillStyle = `rgba(244,170,60,${0.04 + 0.3 * r.memV})`; c.fillRect(338, yy, 84, 14);
    icon(c, r.icon, 22, yy + 1, 0.75);
    st(c, r.name, 40, yy + 10.5, 11, U.text); st(c, r.cpu.toFixed(1) + '%', 330, yy + 10.5, 11, U.text, { a: 'end' }); st(c, r.mem, 416, yy + 10.5, 11, U.text, { a: 'end' });
    c.restore();
  });
  c.restore();
}

// ---------------------------------------------------------------- the Processes page with the file drop and the dialog
export interface FileState {
  /** the dashed drop target (0..1) */
  drop: number;
  /** the dialog: scale-in 0..1; phase 0 = Checking... (progress), 1 = found */
  dlg: number; check: number; found: number;
  /** End task hover (-1, 0, 1) and the row's press 0..1 */
  hov: number; press: number;
  /** the first process is gone (its row removed) 0..1 */
  gone: number;
}
const FILE_ROWS: [IconKind, string, string, string, string, number][] = [
  ['explorer', 'Windows Explorer', 'explorer.exe', '0.2%', '167.5 MB', 0], ['excel', 'Excel', 'EXCEL.EXE', '0.4%', '212.0 MB', 0.2], ['code', 'Visual Studio Code', 'Code.exe', '1.4%', '1.34 GB', 0.34],
  ['edge', 'Microsoft Edge', 'msedge.exe', '3.1%', '2.67 GB', 0.34], ['onedrive', 'OneDrive', 'OneDrive.exe', '0.1%', '48.2 MB', 0], ['node', 'Node.js JavaScript Runtime', 'node.exe', '0.4%', '84.1 MB', 0],
];
export function filesSvg(c: C, p: FileState, chrome = true) {
  if (chrome) windowSvg(c, 0);
  st(c, 'Name', 18, 50, 11, U.text2); st(c, 'CPU', 330, 50, 11, U.text2, { a: 'end' }); st(c, 'Memory', 420, 50, 11, U.text2, { a: 'end' });
  FILE_ROWS.forEach(([ic, name, exe, cpu, mem, heat], i) => {
    const y = 62 + i * 28;
    if (heat > 0) { c.fillStyle = `rgba(244,170,60,${heat})`; c.fillRect(342, y + 1, 86, 26); if (i === 3) { c.fillStyle = 'rgba(244,170,60,0.04)'; c.fillRect(268, y + 1, 70, 26); } }
    icon(c, ic, 18, y);
    st(c, name, 42, y + 12.5, 12.5, U.text); st(c, exe, 42 + sw(name, 12.5) + 8, y + 12.5, 11.5, U.text3);
    st(c, cpu, 330, y + 12.5, 12, U.text, { a: 'end' }); st(c, mem, 420, y + 12.5, 12, U.text, { a: 'end' });
  });
  if (p.drop > 0) {
    c.save(); c.globalAlpha *= p.drop;
    c.fillStyle = 'rgba(76,194,255,0.07)'; rr(c, 6, 36, 428, 218, 8); c.fill();
    c.strokeStyle = U.accent; c.lineWidth = 1.5; c.setLineDash([5, 4]); c.lineDashOffset = 0; rr(c, 6.5, 36.5, 427, 217, 8); c.stroke(); c.setLineDash([]);
    c.restore();
  }
  if (p.dlg > 0) {
    c.fillStyle = `rgba(0,0,0,${0.45 * clamp(p.dlg * 2)})`; rr(c, 1, 1, 438, 258, 9.5); c.fill();
    const s = 0.94 + 0.06 * ease.outBack(clamp(p.dlg)), a = clamp(p.dlg * 2.2);
    c.save(); c.globalAlpha *= a; c.translate(220, 143); c.scale(s, s); c.translate(-220, -143);
    c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 10; c.shadowOffsetY = 3;
    c.fillStyle = U.panel; rr(c, 34, 42, 372, 202, 8); c.fill();
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.strokeStyle = U.line2; c.lineWidth = 1; rr(c, 34.5, 42.5, 371, 201, 8); c.stroke();
    st(c, "What's using the file", 52, 70, 14, U.text, { w: 600 });
    xmark(c, 384, 59, 8);
    chip(c, 50, 82, 340, 42, 6, U.fill6, U.line);
    icon(c, 'doc', 60, 95);
    st(c, 'Quarterly report.xlsx', 84, 99, 12.5, U.text, { w: 600 });
    st(c, 'C:\\Users\\demo\\Documents\\Quarterly report.xlsx', 84, 115, 10.5, U.text3);
    if (p.found < 1) {
      c.save(); c.globalAlpha *= 1 - p.found;
      st(c, 'Checking…', 50, 144, 11.5, U.text2);
      c.fillStyle = 'rgba(255,255,255,0.08)'; rr(c, 50, 152, 340, 3, 1.5); c.fill();
      const px = lerp(-90, 340, p.check % 1); c.save(); c.beginPath(); c.rect(50, 150, 340, 6); c.clip(); c.fillStyle = U.accent; rr(c, 50 + px, 152, 90, 3, 1.5); c.fill(); c.restore();
      c.restore();
    }
    if (p.found > 0) {
      c.save(); c.globalAlpha *= p.found;
      st(c, `Found ${p.gone > 0.5 ? 1 : 2} process${p.gone > 0.5 ? '' : 'es'} using these files or folders.`, 50, 146, 11.5, U.text2);
      const rowY = [160, 198];
      const row = (i: number, y: number, ic: IconKind, name: string, sub: string, pills: string[], endHover: number, press: number) => {
        chip(c, 50, y, 340, 34, 6, U.card, U.line);
        icon(c, ic, 60, y + 9);
        st(c, name, 84, y + 15, 12, U.text); st(c, sub, 84, y + 28, 10, U.text3);
        const bw = 56.74, bx = 327.26; let px = bx - 6;
        for (let k = pills.length - 1; k >= 0; k--) { const pw = sw(pills[k]!, 10.5) + 14; px -= pw; chip(c, px, y + 9, pw, 17, 8.5, 'rgba(255,255,255,0.08)'); st(c, pills[k]!, px + pw / 2, y + 21.2, 10.5, U.text2, { a: 'center' }); px -= 6; }
        c.save(); c.translate(bx + bw / 2, y + 17); c.scale(1 - 0.04 * press, 1 - 0.04 * press); c.translate(-(bx + bw / 2), -(y + 17));
        chip(c, bx, y + 7, bw, 20, 4, endHover > 0.5 ? U.redFill : U.fill6, endHover > 0.5 ? 'rgba(255,106,92,0.5)' : U.line2);
        st(c, 'End task', bx + bw / 2, y + 20.5, 10.5, U.red, { a: 'center' });
        c.restore();
      };
      if (p.gone < 1) { c.save(); c.globalAlpha *= 1 - p.gone; c.translate(-p.gone * 30, 0); row(0, rowY[0]!, 'excel', 'Excel', 'EXCEL.EXE  PID 9876', ['2 handles'], p.hov === 0 ? 1 : 0, p.hov === 0 ? p.press : 0); c.restore(); }
      const y2 = lerp(rowY[1]!, rowY[0]!, ease.inOutCubic(p.gone));
      row(1, y2, 'explorer', 'Windows Explorer', 'explorer.exe  PID 6120', ['File Explorer', '1 handle'], p.hov === 1 ? 1 : 0, p.hov === 1 ? p.press : 0);
      c.restore();
    }
    c.restore();
  }
}

// ---------------------------------------------------------------- the Connections page
export interface ConnState {
  /** characters of "8080" typed (0..4) and the caret blink phase */
  typed: number; caret: number;
  /** the list filters to the two rows (0..1) */
  filter: number;
  /** the row highlight on the connection row (0..1) and the context menu (scale-in) with its hovered item (-1 none) */
  rowHi: number; menu: number; item: number;
  /** the highlight on the listening row, the process that owns the port (0..1) */
  ownerHi?: number;
  /** the connection row has been closed (0..1) */
  closed: number;
}
const PORT_ROWS: { ic: IconKind; name: string; lp: string; ra: string; rp: string; st: string; key?: boolean }[] = [
  { ic: 'svc', name: 'svchost.exe', lp: '135', ra: '—', rp: '—', st: 'Listening' },
  { ic: 'edge', name: 'msedge.exe', lp: '52144', ra: '203.0.113.10', rp: '443', st: 'Established' },
  { ic: 'java', name: 'java.exe', lp: '8080', ra: '—', rp: '—', st: 'Listening', key: true },
  { ic: 'code', name: 'Code.exe', lp: '52011', ra: '127.0.0.1', rp: '52010', st: 'Established' },
  { ic: 'node', name: 'node.exe', lp: '5173', ra: '—', rp: '—', st: 'Listening' },
  { ic: 'curl', name: 'curl.exe', lp: '52190', ra: '127.0.0.1', rp: '8080', st: 'Established', key: true },
];
export function connSvg(c: C, p: ConnState, chrome = true) {
  if (chrome) windowSvg(c, 4);
  // filter chips and the search box
  chip(c, 212.65, 38, 215.35, 26, 4, U.fill6, U.line);
  [['All', 231.65], ['Listening', 280.23], ['Established', 348.87], ['UDP', 405.97]].forEach(([s, x], i) => st(c, s as string, x as number, 55, 11, i === 0 ? U.text : U.text2, { a: 'center', w: i === 0 ? 600 : 500 }));
  chip(c, 214.65, 40, 34, 22, 3, U.fill12, U.line);
  st(c, 'All', 231.65, 55, 11, U.text, { w: 600, a: 'center' });
  chip(c, 12, 38, 190.65, 26, 4, U.fill6, U.line);
  c.strokeStyle = U.text2; c.lineWidth = 1.4; c.lineCap = 'round'; c.beginPath(); c.arc(26, 50, 4.6, 0, TAU); c.moveTo(29.5, 53.5); c.lineTo(33, 57); c.stroke();
  c.fillStyle = U.accent; rr(c, 12, 62, 190.65, 2, 1); c.fill();
  const q = '8080'.slice(0, Math.round(p.typed));
  if (!q) st(c, 'Port, address or process, e.g. 8080', 40, 55.5, 10, U.text3);
  else st(c, q, 40, 55.5, 12, U.text);
  if (Math.floor(p.caret * 2.4) % 2 === 0) { c.fillStyle = U.text; c.fillRect(40 + (q ? sw(q, 12) : 0) + 0.6, 44, 1.2, 15); }
  // headers
  st(c, 'Process', 18, 84, 11, U.text2); st(c, 'Local port', 178, 84, 11, U.text2, { a: 'end' }); st(c, 'Remote address', 190, 84, 11, U.text2);
  st(c, 'Remote', 330, 77, 10, U.text2, { a: 'end' }); st(c, 'port', 330, 88, 10, U.text2, { a: 'end' }); st(c, 'Status', 342, 84, 11, U.text2);
  // rows: all six, the filter slides the two matches up and fades the rest
  let kept = 0;
  PORT_ROWS.forEach((r, i) => {
    const y0 = 99 + i * 26;
    const keep = !!r.key;
    const slot = keep ? (r.name === 'java.exe' ? 0 : 1) : -1;
    const y = keep ? lerp(y0, 99 + slot * 26, ease.inOutCubic(p.filter)) : y0;
    const a = keep ? 1 : 1 - clamp(p.filter * 1.6);
    if (a <= 0.01) return;
    kept++;
    if (r.name === 'curl.exe' && p.closed > 0) { c.save(); c.globalAlpha *= 1 - p.closed; c.translate(p.closed * 36, 0); }
    else c.save();
    c.globalAlpha *= a;
    if (r.name === 'curl.exe' && p.rowHi > 0) { c.fillStyle = `rgba(255,255,255,${0.08 * p.rowHi})`; rr(c, 8, y - 1, 424, 26, 4); c.fill(); }
    if (r.name === 'java.exe' && (p.ownerHi ?? 0) > 0) { c.fillStyle = `rgba(255,255,255,${0.08 * p.ownerHi!})`; rr(c, 8, y - 1, 424, 26, 4); c.fill(); }
    icon(c, r.ic, 18, y);
    const hot = keep && p.filter > 0.5;
    st(c, r.name, 42, y + 12.5, 12, U.text); st(c, r.lp, 178, y + 12.5, 12, hot && r.lp === '8080' ? U.accent : U.text, { a: 'end', w: hot && r.lp === '8080' ? 600 : 500 });
    st(c, r.ra, 190, y + 12.5, 12, r.ra === '—' ? U.text3 : U.text); st(c, r.rp, 330, y + 12.5, 12, r.rp === '—' ? U.text3 : hot && r.rp === '8080' ? U.accent : U.text, { a: 'end', w: hot && r.rp === '8080' ? 600 : 500 });
    st(c, r.st, 342, y + 12.5, 12, U.text2);
    c.restore();
  });
  void kept;
  // the context menu on the curl row
  if (p.menu > 0) {
    const x = 74, y = 148, s = 0.92 + 0.08 * ease.outBack(clamp(p.menu)), a = clamp(p.menu * 2.4);
    c.save(); c.globalAlpha *= a; c.translate(x, y); c.scale(s, s);
    c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 8; c.shadowOffsetY = 3;
    c.fillStyle = U.panel; rr(c, 0, 0, 150, 96, 6); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.strokeStyle = U.line2; c.lineWidth = 1; rr(c, 0.5, 0.5, 149, 95, 6); c.stroke();
    const items = ['Close this connection', 'End curl.exe', 'Copy local address', 'Copy remote address'], ys = [4, 22, 50, 68];
    items.forEach((s2, i) => {
      if (p.item === i) { c.fillStyle = 'rgba(255,255,255,0.1)'; rr(c, 4, ys[i]!, 142, 18, 3); c.fill(); }
      st(c, s2, 12, ys[i]! + 12.5, 10.5, U.text);
    });
    c.strokeStyle = U.line; c.beginPath(); c.moveTo(6, 44); c.lineTo(144, 44); c.stroke();
    c.restore();
  }
}

// ---------------------------------------------------------------- the Processes page as in the screenshot (five metric cards + the table), 1600 x 1000 design units
export interface Metric { name: string; col: string; max: string; big: string; unit: string; sub: string; seed: number; base: number; amp: number }
export const METRICS: Metric[] = [
  { name: 'CPU', col: U.cpu, max: '100%', big: '41', unit: '%', sub: '3.94 GHz   88 W', seed: 3, base: 0.34, amp: 0.34 },
  { name: 'Memory', col: U.mem, max: '32.0 GB', big: '12.3', unit: '/ 32.0 GB', sub: '39%', seed: 7, base: 0.4, amp: 0.05 },
  { name: 'Disk', col: U.disk, max: '100 MB/s', big: '7.1', unit: 'MB/s', sub: 'Active 6%', seed: 11, base: 0.12, amp: 0.7 },
  { name: 'Network', col: U.net, max: '50 MB/s', big: '22.7', unit: 'MB/s', sub: 'Recv 11.5 MB/s  Send 11.2 MB/s', seed: 17, base: 0.45, amp: 0.34 },
  { name: 'GPU', col: U.gpu, max: '100%', big: '42', unit: '%', sub: '52 °C   26 W', seed: 23, base: 0.3, amp: 0.62 },
];
const PROC: { ic: IconKind; name: string; exe: string; pid: string; cpu: string; mem: string; heat: number; n?: string }[] = [
  { ic: 'edge', name: 'Microsoft Edge', exe: 'msedge.exe', pid: '', n: '22', cpu: '11%', mem: '2.67 GB', heat: 0.36 },
  { ic: 'code', name: 'Visual Studio Code', exe: 'Code.exe', pid: '', n: '10', cpu: '1.4%', mem: '1.34 GB', heat: 0.3 },
  { ic: 'handbrake', name: 'HandBrake', exe: 'HandBrake.exe', pid: '14869', cpu: '0.1%', mem: '134.2 MB', heat: 0 },
  { ic: 'argus', name: 'Argus', exe: 'argus.exe', pid: '16071', cpu: '0.2%', mem: '17.8 MB', heat: 0 },
  { ic: 'node', name: 'Node.js JavaScript Runtime', exe: 'node.exe', pid: '13729', cpu: '0.4%', mem: '84.1 MB', heat: 0 },
  { ic: 'explorer', name: 'Windows Explorer', exe: 'explorer.exe', pid: '8844', cpu: '0.2%', mem: '167.5 MB', heat: 0 },
  { ic: 'term', name: 'Git Bash', exe: 'bash.exe', pid: '11212', cpu: '0%', mem: '9.4 MB', heat: 0 },
  { ic: 'doc', name: 'Notepad++', exe: 'notepad++.exe', pid: '7360', cpu: '0%', mem: '38.6 MB', heat: 0 },
  { ic: 'svc', name: 'Windows Search', exe: 'SearchHost.exe', pid: '5504', cpu: '0%', mem: '61.2 MB', heat: 0 },
  { ic: 'term', name: 'Console Window Host', exe: 'conhost.exe', pid: '9988', cpu: '0%', mem: '6.1 MB', heat: 0 },
  { ic: 'svc', name: 'Service Host', exe: 'svchost.exe', pid: '1204', cpu: '0.1%', mem: '12.8 MB', heat: 0 },
  { ic: 'svc', name: 'Windows Audio Device Graph', exe: 'audiodg.exe', pid: '3920', cpu: '0%', mem: '18.3 MB', heat: 0 },
];
/** a sparkline in px: noise shaped like a live meter; `t` moves it left */
export function spark(c: C, x: number, y: number, w: number, h: number, col: string, seed: number, t: number, base: number, amp: number, a = 1) {
  const n = Math.floor(w / 4);
  const v = (u: number) => clamp(base + amp * (0.42 * noise1(u * 7 + t * 0.9 + seed, seed) + 0.3 * noise1(u * 19 + t * 2.3 + seed * 3, seed + 1) + 0.1) * (seed === 7 ? 0.2 : 1));
  c.save(); c.globalAlpha *= a;
  c.beginPath(); c.rect(x, y - 3, w, h + 6); c.clip();
  c.beginPath();
  for (let i = 0; i <= n; i++) { const px = x + (i / n) * w, py = y + h - v(i / n) * h; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
  const stroke = c.createLinearGradient(x, 0, x + w, 0); stroke.addColorStop(0, col + '00'); stroke.addColorStop(0.3, col); stroke.addColorStop(1, col);
  c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath();
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, col + '40'); g.addColorStop(1, col + '00'); c.fillStyle = g; c.fill();
  c.beginPath(); for (let i = 0; i <= n; i++) { const px = x + (i / n) * w, py = y + h - v(i / n) * h; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
  c.strokeStyle = stroke; c.lineWidth = 2.4; c.lineJoin = 'round'; c.stroke();
  c.restore();
}
function ut(c: C, s: string, x: number, y: number, size: number, col: string, o: { w?: number; a?: CanvasTextAlign } = {}) {
  c.font = font(fam(o.w ?? 500), size); c.fillStyle = col; c.textAlign = o.a ?? 'left'; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); c.textAlign = 'left';
}
export interface CardsState {
  t: number;
  /** per card: 0..1 appear (slides up and fades in) */
  on: number[];
  /** the snapshot frame: per card, a tinted flash 0..1 */
  snap: number[];
  /** the process table rows shown (0..1 fade) and a highlighted row (-1) */
  rows: number;
  /** the tab underline index */
  tab: number;
}
/** the Processes page at the screenshot's geometry (1600 x 1000), scaled to the pane */
export function cardsPage(c: C, p: CardsState) {
  const S = PANE_H / 1000, ox = (PANE_W - 1600 * S) / 2;
  c.save(); c.translate(ox, 0); c.scale(S, S);
  c.fillStyle = U.win; rr(c, 0, 0, 1600, 1000, 18); c.fill();
  c.strokeStyle = U.line2; c.lineWidth = 1.5; rr(c, 0.75, 0.75, 1598.5, 998.5, 18); c.stroke();
  // the title bar
  logo(c, 22, 14, 34);
  ut(c, 'Argus', 63, 38, 20, U.text, { w: 500 });
  chip(c, 560, 10, 480, 40, 10, U.fill6, U.line);
  c.strokeStyle = U.text2; c.lineWidth = 1.8; c.lineCap = 'round'; c.beginPath(); c.arc(582, 29, 7, 0, TAU); c.moveTo(587, 34); c.lineTo(593, 40); c.stroke();
  ut(c, 'Search name, PID, path or service', 604, 36, 17, U.text3);
  chip(c, 978, 18, 52, 24, 5, U.fill6, U.line); ut(c, 'Ctrl+F', 1004, 35, 13, U.text3, { a: 'center' });
  // the tabs
  const tabs = ['Processes', 'Performance', 'Services', 'Startup', 'Connections', 'History', 'Components', 'Settings', 'About'];
  let x = 30; const xs: number[] = [];
  tabs.forEach((s, i) => { xs.push(x); const w = measure(s, fam(i === p.tab ? 600 : 500), 17); ut(c, s, x, 86, 17, i === p.tab ? U.text : U.text2, { w: i === p.tab ? 600 : 500 }); x += w + 30; });
  c.fillStyle = U.accent; const tw0 = measure(tabs[p.tab]!, fam(600), 17); rr(c, xs[p.tab]! + tw0 / 2 - 10, 96, 20, 4, 2); c.fill();
  // the five cards
  chip(c, 16, 108, 1568, 160, 8, 'rgba(255,255,255,0.025)', U.line);
  METRICS.forEach((m, i) => {
    const cw = 1568 / 5, cx = 16 + i * cw, a = clamp(p.on[i] ?? 0), k = ease.outCubic(a);
    if (i) { c.strokeStyle = U.line; c.lineWidth = 1; c.beginPath(); c.moveTo(cx, 116); c.lineTo(cx, 260); c.stroke(); }
    if (a <= 0) return;
    c.save(); c.globalAlpha *= a; c.translate(0, (1 - k) * 26);
    const sn = p.snap[i] ?? 0;
    if (sn > 0) {
      const ga = c.globalAlpha;
      c.globalAlpha = ga * 0.18 * sn; c.fillStyle = m.col; c.fillRect(cx + 2, 110, cw - 4, 156);
      c.globalAlpha = ga * 0.85 * sn; c.strokeStyle = m.col; c.lineWidth = 3; rr(c, cx + 3, 111, cw - 6, 154, 6); c.stroke();
      c.globalAlpha = ga;
    }
    c.fillStyle = m.col; c.beginPath(); c.arc(cx + 22, 134, 4.5, 0, TAU); c.fill();
    ut(c, m.name, cx + 36, 140, 17, U.text2, { w: 500 });
    ut(c, m.max, cx + cw - 16, 128, 14, U.text3, { a: 'right' });
    ut(c, m.big, cx + 20, 196, 50, U.text, { w: 500 });
    const bw = measure(m.big, fam(500), 50);
    ut(c, m.unit, cx + 24 + bw, 196, m.unit.length > 3 ? 26 : 24, U.text2, { w: 500 });
    ut(c, m.sub, cx + 20, 232, 17, U.text2, { w: 500 });
    spark(c, cx + cw * 0.42, 150, cw * 0.55, 84, m.col, m.seed, p.t, m.base, m.amp);
    c.restore();
  });
  // the table
  c.save(); c.globalAlpha *= p.rows;
  chip(c, 16, 282, 1120, 674, 8, 'rgba(255,255,255,0.02)', U.line);
  ut(c, '111 processes', 30, 318, 24, U.text, { w: 500 });
  ut(c, 'Name ^', 30, 345, 15, U.text2);
  [['CPU', 546, '41%'], ['Memory', 656, '39%'], ['Disk read', 776, '349 KB/s'], ['Disk write', 896, '6.7 MB/s'], ['Network', 1016, '22.7 MB/s'], ['GPU', 1096, '42%']].forEach(([h, rx, v]) => {
    ut(c, v as string, rx as number, 318, 18, U.text, { a: 'right' }); ut(c, h as string, rx as number, 345, 15, U.text2, { a: 'right' });
  });
  c.fillStyle = 'rgba(76,194,255,0.1)'; c.fillRect(18, 362, 1116, 36);
  ut(c, 'Apps', 76, 388, 19, U.text, { w: 500 }); c.fillStyle = U.accent; c.fillRect(56, 375, 10, 10);
  ut(c, '8', 76 + measure('Apps', fam(500), 19) + 12, 388, 15, U.text3);
  PROC.forEach((r, i) => {
    const y = 402 + i * 37;
    if (r.heat > 0) { c.fillStyle = `rgba(244,170,60,${r.heat})`; c.fillRect(476, y, 90, 36); c.fillRect(556, y, 110, 36); }
    icon(c, r.ic, 50, y + 6, 1.4);
    ut(c, r.name, 82, y + 25, 17, U.text, { w: 500 });
    ut(c, r.exe, 82 + measure(r.name, fam(500), 17) + 14, y + 25, 15, U.text3);
    ut(c, r.pid, 466, y + 25, 15, U.text3, { a: 'right' });
    ut(c, r.cpu, 546, y + 25, 17, U.text, { a: 'right' }); ut(c, r.mem, 656, y + 25, 17, U.text, { a: 'right' });
    ut(c, '0', 776, y + 25, 17, U.text3, { a: 'right' }); ut(c, '0', 896, y + 25, 17, U.text3, { a: 'right' }); ut(c, '0', 1016, y + 25, 17, U.text3, { a: 'right' }); ut(c, '0%', 1096, y + 25, 17, U.text3, { a: 'right' });
  });
  c.restore();
  // the right panel: This PC
  c.save(); c.globalAlpha *= p.rows;
  chip(c, 1150, 282, 434, 674, 8, 'rgba(255,255,255,0.02)', U.line);
  ut(c, 'This PC', 1218, 326, 26, U.text, { w: 500 });
  c.strokeStyle = U.text2; c.lineWidth = 2; rr(c, 1172, 304, 38, 26, 3); c.stroke(); c.beginPath(); c.moveTo(1184, 338); c.lineTo(1198, 338); c.moveTo(1191, 330); c.lineTo(1191, 338); c.stroke();
  [['Processor', 'Intel Core i5-13500HX', '14 cores (6 P + 8 E), 20 threads'], ['Memory', '32 GB DDR5', '5600 MT/s, 2 / 2 slots'], ['Storage', 'Samsung SSD 990 PRO 2TB', '1.8 TB SSD (NVMe), C:'], ['Wi-Fi', 'Intel Wi-Fi 6E AX211 160MHz', 'WLAN, 1.2 Gbps']].forEach(([h, a, b], i) => {
    const y = 388 + i * 130;
    c.fillStyle = 'rgba(70,207,244,0.14)'; rr(c, 1172, y, 44, 44, 9); c.fill();
    // a plain glyph in each square: chip, memory stick, drive, Wi-Fi
    c.save(); c.translate(1194, y + 22); c.strokeStyle = U.accent; c.fillStyle = U.accent; c.lineWidth = 2.2; c.lineCap = 'round'; c.lineJoin = 'round';
    if (i === 0) { rr(c, -8, -8, 16, 16, 2); c.stroke(); for (const p of [-4, 4]) { c.beginPath(); c.moveTo(p, -12); c.lineTo(p, -8); c.moveTo(p, 8); c.lineTo(p, 12); c.moveTo(-12, p); c.lineTo(-8, p); c.moveTo(8, p); c.lineTo(12, p); c.stroke(); } }
    else if (i === 1) { rr(c, -13, -6, 26, 12, 2); c.stroke(); for (const p of [-8, -2, 4]) c.fillRect(p, -3, 3.5, 6); }
    else if (i === 2) { rr(c, -12, -8, 24, 16, 3); c.stroke(); c.beginPath(); c.arc(7, 0, 1.6, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-8, 0); c.lineTo(-1, 0); c.stroke(); }
    else { for (const r of [5, 10, 15]) { c.beginPath(); c.arc(0, 8, r, -Math.PI * 0.8, -Math.PI * 0.2); c.stroke(); } c.beginPath(); c.arc(0, 8, 1.8, 0, TAU); c.fill(); }
    c.restore();
    ut(c, h as string, 1236, y + 14, 14, U.text2); ut(c, a as string, 1236, y + 38, 18, U.text, { w: 500 }); ut(c, b as string, 1236, y + 62, 14, U.text2);
  });
  c.restore();
  c.restore();
  // the page fades into the monitor's dark at the bottom, so that the source tag and the captions never sit on table text
  const sh = c.createLinearGradient(0, PANE_H * 0.6, 0, PANE_H * 0.8); sh.addColorStop(0, 'rgba(4,7,10,0)'); sh.addColorStop(1, 'rgba(4,7,10,0.97)');
  c.fillStyle = sh; c.fillRect(0, PANE_H * 0.6, PANE_W, PANE_H * 0.4);
}
