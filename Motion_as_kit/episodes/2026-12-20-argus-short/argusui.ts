// The real Argus UI, recreated from the project's own README assets (batch/argus/assets: ai-en-dark.svg History page, performance-en-dark.svg,
// screenshot-en-dark.png, logo.svg) in the English dark theme. Everything in 'UI units' of the 432 x 260 demo window and scaled by the caller.
// The data (a 12:00-18:00 CPU history with one spike, HandBrakeCLI.exe 71.2% ...) is the README demo's own illustrative data: the plate tags it ILLUSTRATION.
import { font, F } from '@engine/type';
import { clamp, ease, lerp, noise1, TAU } from '@engine/util';
import { rr } from '@kit/_ui';

export const U = {
  win: '#202020', card: 'rgba(255,255,255,0.035)', line: 'rgba(255,255,255,0.07)', edge: 'rgba(255,255,255,0.12)', seg: 'rgba(255,255,255,0.06)', seg2: 'rgba(255,255,255,0.12)',
  text: '#f1f2f6', dim: '#a9adbb', faint: '#6f7384', cyan: '#46cff4', cyan2: '#4cc2ff', purple: '#9b8cff', amber: '#f4b446', green: '#4fd18b', pink: '#ff7aa8', heat: '244,170,60',
};
const UR = F.archivo(100, 500), UB = F.archivo(100, 700);
/** the CPU history path of the demo (y values at x = 22 + 5.39 i, chart area y 78..140) */
export const HIST_Y = [131.9, 128.9, 128.7, 129.3, 124.7, 126.5, 125.7, 125.9, 126.0, 127.3, 128.2, 126.3, 130.0, 129.6, 129.4, 129.1, 132.1, 134.2, 124.2, 121.9, 122.8, 122.9, 133.0, 133.8, 132.8, 129.7, 132.8, 131.0, 128.2, 126.8, 129.5, 127.1, 124.1, 125.7, 127.7, 125.3, 105.8, 84.1, 80.2, 82.8, 80.2, 103.2, 128.2, 130.0, 132.5, 133.9, 132.4, 135.5, 130.9, 131.2, 133.2, 130.0, 133.6, 129.5, 127.2, 128.4, 126.9, 127.0, 124.7, 126.4, 123.7, 123.3, 126.3, 124.7, 126.7, 128.8, 130.4, 131.2, 128.2, 132.6, 132.2, 131.9, 133.3];

type C = CanvasRenderingContext2D;
function tx(c: C, s: string, x: number, y: number, size: number, col: string, o: { b?: boolean; align?: CanvasTextAlign; a?: number } = {}) {
  c.font = font(o.b ? UB : UR, size); c.fillStyle = col; c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic';
  if (o.a !== undefined) { const p = c.globalAlpha; c.globalAlpha = p * o.a; c.fillText(s, x, y); c.globalAlpha = p; } else c.fillText(s, x, y);
}

// ------------------------------------------------------------------ the five metric cards (Processes page)
export interface MetricSpec { key: 'cpu' | 'mem' | 'disk' | 'net' | 'gpu'; name: string; big: string; unit: string; detail: string; max: string; col: string; seed: number; amp: number; base: number; spiky: number }
export const METRICS: MetricSpec[] = [
  { key: 'cpu', name: 'CPU', big: '41', unit: '%', detail: '3.94 GHz   88 W', max: '100%', col: U.cyan, seed: 3, amp: 0.34, base: 0.42, spiky: 0.5 },
  { key: 'mem', name: 'Memory', big: '12.3', unit: '/ 32.0 GB', detail: '39%', max: '32.0 GB', col: U.purple, seed: 7, amp: 0.05, base: 0.42, spiky: 0.0 },
  { key: 'disk', name: 'Disk', big: '7.1', unit: 'MB/s', detail: 'Active 6%', max: '100 MB/s', col: U.amber, seed: 11, amp: 0.22, base: 0.2, spiky: 1.0 },
  { key: 'net', name: 'Network', big: '22.7', unit: 'MB/s', detail: 'R: 11.5 MB/s   S: 11.2 MB/s', max: '50 MB/s', col: U.green, seed: 13, amp: 0.2, base: 0.5, spiky: 0.2 },
  { key: 'gpu', name: 'GPU', big: '42', unit: '%', detail: '52 °C   26 W', max: '100%', col: U.pink, seed: 17, amp: 0.4, base: 0.4, spiky: 0.8 },
];

export function sparkY(m: MetricSpec, i: number, t: number) {
  const x = i * 0.42 + t * 2.4;
  let v = m.base + m.amp * noise1(x, m.seed) * 0.8 + 0.5 * m.amp * noise1(x * 2.3, m.seed + 4);
  if (m.spiky > 0) { const p = Math.max(0, noise1(x * 0.7 + 5, m.seed + 8)); v += m.spiky * 0.45 * Math.pow(p, 2.2); }
  return clamp(v, 0.04, 0.97);
}

/** one metric card at (x, y), size w x h px; `lit` 0..1 brightens it while its word is spoken */
export function metricCard(c: C, m: MetricSpec, x: number, y: number, w: number, h: number, t: number, lit = 0) {
  c.save();
  c.fillStyle = '#25262a'; rr(c, x, y, w, h, 16); c.fill();
  if (lit > 0) { c.fillStyle = `rgba(255,255,255,${0.05 * lit})`; rr(c, x, y, w, h, 16); c.fill(); }
  c.strokeStyle = lit > 0 ? m.col : 'rgba(255,255,255,0.12)'; c.globalAlpha = lit > 0 ? 0.35 + 0.65 * lit : 1; c.lineWidth = 2; rr(c, x + 1, y + 1, w - 2, h - 2, 15); c.stroke(); c.globalAlpha = 1;
  // title row
  c.fillStyle = m.col; c.beginPath(); c.arc(x + 30, y + 32, 6.5, 0, TAU); c.fill();
  tx(c, m.name, x + 46, y + 40, 25, '#cfd2dc');
  tx(c, m.max, x + w - 24, y + 40, 21, U.faint, { align: 'right' });
  // the sparkline: flowing, with a soft fill
  const sx0 = x + w * 0.44, sx1 = x + w - 26, sy0 = y + 52, sy1 = y + h - 14, N = 44;
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) pts.push([lerp(sx0, sx1, i / (N - 1)), lerp(sy1, sy0, sparkY(m, i, t))]);
  const g = c.createLinearGradient(0, sy0, 0, sy1);
  g.addColorStop(0, m.col + '55'); g.addColorStop(1, m.col + '00');
  c.beginPath(); c.moveTo(pts[0]![0], sy1); pts.forEach((p) => c.lineTo(p[0], p[1])); c.lineTo(pts[N - 1]![0], sy1); c.closePath(); c.fillStyle = g; c.fill();
  c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
  c.strokeStyle = m.col; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
  // numbers
  c.font = font(UR, 58); c.fillStyle = U.text; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText(m.big, x + 28, y + 92);
  const bw = c.measureText(m.big).width;
  tx(c, m.unit, x + 28 + bw + 8, y + 92, 24, U.dim);
  tx(c, m.detail, x + 30, y + h - 10, 19, U.dim);
  c.restore();
}

// ------------------------------------------------------------------ the History page (432 x 260 units)
export interface Row { name: string; cpu: string; mem: string; hc: number; hm: number; icon: 'hb' | 'code' | 'edge' | 'folder' }
export const ROWS_LATEST: Row[] = [
  { name: 'msedge.exe', cpu: '3.1%', mem: '2.67 GB', hc: 0.02, hm: 0.34, icon: 'edge' },
  { name: 'Code.exe', cpu: '1.4%', mem: '1.34 GB', hc: 0.01, hm: 0.22, icon: 'code' },
  { name: 'explorer.exe', cpu: '0.2%', mem: '167.5 MB', hc: 0.0, hm: 0.0, icon: 'folder' },
];
export const ROWS_RANGE: Row[] = [
  { name: 'HandBrakeCLI.exe', cpu: '71.2%', mem: '1.82 GB', hc: 0.34, hm: 0.31, icon: 'hb' },
  { name: 'Code.exe', cpu: '9.1%', mem: '1.34 GB', hc: 0.07, hm: 0.22, icon: 'code' },
  { name: 'msedge.exe', cpu: '4.3%', mem: '611.8 MB', hc: 0.03, hm: 0.08, icon: 'edge' },
];

export function appIcon(c: C, kind: Row['icon'], x: number, y: number, s: number) {
  c.save(); c.translate(x, y); c.scale(s, s);
  if (kind === 'hb') {
    c.fillStyle = '#d9682f'; rr(c, 0, 0, 16, 16, 3.5); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(6.3, 4.8); c.lineTo(6.3, 11.2); c.lineTo(11.2, 8); c.closePath(); c.fill();
  } else if (kind === 'code') {
    c.fillStyle = '#2f7fd8'; rr(c, 0, 0, 16, 16, 3.5); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(6.3, 5.2); c.lineTo(3.6, 8); c.lineTo(6.3, 10.8); c.moveTo(9.7, 5.2); c.lineTo(12.4, 8); c.lineTo(9.7, 10.8); c.stroke();
  } else if (kind === 'edge') {
    c.fillStyle = '#1c9a8f'; c.beginPath(); c.arc(8, 8, 7, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1; c.beginPath(); c.ellipse(8, 8, 3, 7, 0, 0, TAU); c.moveTo(1.5, 8); c.lineTo(14.5, 8); c.stroke();
  } else {
    c.fillStyle = '#e8b33a'; rr(c, 1, 3, 14, 10, 1.5); c.fill();
    c.fillStyle = '#f6cd5b'; rr(c, 1, 5.6, 14, 7.4, 1.5); c.fill();
  }
  c.restore();
}

export interface HistState {
  /** window alpha / chart draw-in progress / the selection band grow / hover x (units) or null / list mode (0 latest, 1 range) / list fade (0..1 progress of the swap) */
  a?: number; draw?: number; sel?: number; hover?: number | null; list?: number; swap?: number;
  /** row reveal 0..1 each, and the culprit highlight 0..1 */
  rows?: [number, number, number]; hot?: number; t?: number;
}

/** the History page of the README demo. (x, y) = top-left of the window, s = px per unit. */
export function historyWindow(c: C, x: number, y: number, s: number, st: HistState) {
  const a = st.a ?? 1, draw = st.draw ?? 1, sel = st.sel ?? 0, list = st.list ?? 0;
  const rows = st.rows ?? [1, 1, 1], hot = st.hot ?? 0, t = st.t ?? 0;
  c.save(); c.globalAlpha *= a; c.translate(x, y); c.scale(s, s);
  // window
  c.fillStyle = U.win; rr(c, 0.5, 0.5, 431, 259, 10); c.fill(); c.strokeStyle = U.edge; c.lineWidth = 1; rr(c, 0.5, 0.5, 431, 259, 10); c.stroke();
  const tabs: [string, number][] = [['Processes', 18], ['Performance', 86.72], ['Services', 172.68], ['Startup', 232.27], ['Connections', 287.68], ['History', 371.95]];
  tabs.forEach(([n, px]) => tx(c, n, px, 22, 12.5, n === 'History' ? U.text : U.dim, { b: n === 'History' }));
  c.fillStyle = U.cyan2; rr(c, 384.35, 28, 16, 3, 1.5); c.fill();
  // chart card
  c.fillStyle = U.card; rr(c, 10, 38, 412, 124, 6); c.fill(); c.strokeStyle = U.line; rr(c, 10, 38, 412, 124, 6); c.stroke();
  c.fillStyle = U.cyan; rr(c, 22, 46.5, 7, 7, 1.5); c.fill();
  tx(c, 'CPU utilization', 34, 53.5, 11, U.text, { b: true });
  c.strokeStyle = U.line; c.lineWidth = 1;
  for (const gx of [22, 216, 410]) { c.beginPath(); c.moveTo(gx, 78); c.lineTo(gx, 140); c.stroke(); }
  tx(c, '12:00', 22, 153, 10, U.faint); tx(c, '15:00', 216, 153, 10, U.faint, { align: 'center' }); tx(c, '18:00', 410, 153, 10, U.faint, { align: 'right' });
  // the line and its area, drawn in from the left
  const n = HIST_Y.length, nd = Math.max(2, Math.floor((n - 1) * draw) + 1);
  c.beginPath(); c.moveTo(22, 140);
  for (let i = 0; i < nd; i++) c.lineTo(22 + i * 5.39, HIST_Y[i]!);
  c.lineTo(22 + (nd - 1) * 5.39, 140); c.closePath(); c.fillStyle = 'rgba(70,207,244,0.16)'; c.fill();
  c.beginPath(); for (let i = 0; i < nd; i++) (i ? c.lineTo(22 + i * 5.39, HIST_Y[i]!) : c.moveTo(22, HIST_Y[0]!));
  c.strokeStyle = U.cyan; c.lineWidth = 1.3; c.lineJoin = 'round'; c.stroke();
  // hover hairline with a dot on the curve
  if (st.hover != null && sel < 0.2) {
    const hx = clamp(st.hover, 22, 410), i = clamp((hx - 22) / 5.39, 0, n - 1), i0 = Math.floor(i), hy = lerp(HIST_Y[i0]!, HIST_Y[Math.min(n - 1, i0 + 1)]!, i - i0);
    c.strokeStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.moveTo(hx, 62); c.lineTo(hx, 140); c.stroke();
    c.fillStyle = U.cyan2; c.beginPath(); c.arc(hx, hy, 2.6, 0, TAU); c.fill();
  }
  // the selection band (15:05-15:20)
  if (sel > 0) {
    const w = 20.48 * ease.outCubic(sel), cx = 229.47;
    c.fillStyle = 'rgba(76,194,255,0.12)'; c.fillRect(cx - w / 2, 62, w, 78);
    c.strokeStyle = 'rgba(76,194,255,0.7)'; c.beginPath(); c.moveTo(cx - w / 2 + 0.5, 62); c.lineTo(cx - w / 2 + 0.5, 140); c.moveTo(cx + w / 2 - 0.5, 62); c.lineTo(cx + w / 2 - 0.5, 140); c.stroke();
    tx(c, '15:05–15:20', cx, 74, 13, U.cyan2, { b: true, align: 'center', a: clamp(sel * 2) });
  }
  // processes card
  c.fillStyle = U.card; rr(c, 10, 168, 412, 84, 6); c.fill(); c.strokeStyle = U.line; rr(c, 10, 168, 412, 84, 6); c.stroke();
  const sw = ease.inOutCubic(clamp(st.swap ?? (list ? 1 : 0)));
  const head = (lst: number, al: number) => {
    c.save(); c.globalAlpha *= al;
    tx(c, lst ? 'Processes from 15:05–15:20' : 'Latest processes', 22, 186, lst ? 10.6 : 11.5, U.text, { b: true });
    const sx = lst ? 176.33 : 116.72, mx = lst ? 204.74 : 145.13, rx = lst ? 252.47 : 192.86;
    c.fillStyle = U.seg; rr(c, sx, 173, 99.45, 18, 4); c.fill(); c.strokeStyle = U.line; rr(c, sx, 173, 99.45, 18, 4); c.stroke();
    const px = lst ? 231.16 : 118.72;
    c.fillStyle = U.seg2; rr(c, px, 175, lst ? 42.62 : 52.83, 14, 3); c.fill();
    tx(c, 'Moment', mx, 185.5, 10, lst ? U.dim : U.text, { b: !lst, align: 'center' }); tx(c, 'Range', rx, 185.5, 10, lst ? U.text : U.dim, { b: !!lst, align: 'center' });
    c.restore();
  };
  const body = (rs: Row[], al: number, reveal: [number, number, number], hotk: number) => {
    rs.forEach((r, i) => {
      const k = ease.outCubic(clamp(reveal[i]!)), ry = 195 + i * 18 + (1 - k) * 7;
      c.save(); c.globalAlpha *= al * k;
      if (r.hc > 0) { c.fillStyle = `rgba(${U.heat},${r.hc * (i === 0 ? 1 + 0.9 * hotk : 1)})`; c.fillRect(262, ry, 68, 15); }
      if (r.hm > 0) { c.fillStyle = `rgba(${U.heat},${r.hm})`; c.fillRect(334, ry, 82, 15); }
      if (i === 0 && hotk > 0) { c.fillStyle = `rgba(255,122,168,${0.12 * hotk})`; c.fillRect(14, ry - 1, 404, 17); c.strokeStyle = `rgba(255,122,168,${0.7 * hotk})`; c.lineWidth = 1; c.strokeRect(14.5, ry - 0.5, 403, 16); }
      appIcon(c, r.icon, 22, ry + 1.5, 0.75);
      tx(c, r.name, 40, ry + 11.5, 11, U.text, { b: i === 0 && hotk > 0.3 }); tx(c, r.cpu, 326, ry + 11.5, 11, U.text, { align: 'right', b: i === 0 && hotk > 0.3 }); tx(c, r.mem, 410, ry + 11.5, 11, U.text, { align: 'right' });
      c.restore();
    });
  };
  head(0, 1 - sw); body(ROWS_LATEST, 1 - sw, [1, 1, 1], 0);
  head(1, sw); body(ROWS_RANGE, sw, rows, hot);
  void t;
  c.restore();
}

// ------------------------------------------------------------------ the magnified top row
/** the top row of the range list, magnified into a card (x, y, w x h px): the culprit's name, its CPU share as a heat bar, the numbers */
export function bigRow(c: C, x: number, y: number, w: number, h: number, hot = 0) {
  c.save();
  c.fillStyle = '#25262a'; rr(c, x, y, w, h, 18); c.fill();
  c.strokeStyle = hot > 0 ? `rgba(255,122,168,${0.35 + 0.65 * hot})` : 'rgba(255,255,255,0.14)'; c.lineWidth = hot > 0 ? 3 : 2; rr(c, x + 1, y + 1, w - 2, h - 2, 17); c.stroke();
  appIcon(c, 'hb', x + 28, y + 32, 4.0);
  tx(c, 'HandBrakeCLI.exe', x + 120, y + 58, 40, U.text, { b: true });
  // the CPU share as a heat bar (71.2% of the bar)
  const bx = x + 120, by = y + 78, bw = 430, bh = 16;
  c.fillStyle = 'rgba(255,255,255,0.08)'; rr(c, bx, by, bw, bh, 8); c.fill();
  const g = c.createLinearGradient(bx, 0, bx + bw * 0.712, 0); g.addColorStop(0, 'rgba(244,170,60,0.55)'); g.addColorStop(1, 'rgba(244,170,60,1)');
  c.fillStyle = g; rr(c, bx, by, bw * 0.712, bh, 8); c.fill();
  tx(c, '71.2%', x + w - 30, y + 62, 54, U.amber, { b: true, align: 'right' });
  tx(c, '1.82 GB', x + w - 30, y + 106, 30, U.dim, { align: 'right' });
  c.restore();
}

// ------------------------------------------------------------------ the logo (a dot-matrix bar chart: the newest column is cyan)
export interface LogoOpts { hs?: number[]; shift?: number; a?: number }
/**
 * The Argus tile. `hs` = lit dots per column (default the real logo's 1 2 1 3 2 4); with 7 entries and shift 0..1 the chart scrolls left by
 * one column (a new cyan column grows in on the right): the metaphor for "saves a sample every 5 seconds".
 */
export function argusLogo(c: C, x: number, y: number, size: number, o: LogoOpts = {}) {
  const s = size / 256, a = o.a ?? 1;
  c.save(); c.globalAlpha *= a; c.translate(x, y); c.scale(s, s);
  const base = c.globalAlpha;
  const g = c.createLinearGradient(0, 12, 0, 244); g.addColorStop(0, '#2d3137'); g.addColorStop(1, '#16181d');
  c.fillStyle = g; rr(c, 12, 12, 232, 232, 54); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 3; rr(c, 13.5, 13.5, 229, 229, 52.5); c.stroke();
  c.fillStyle = 'rgba(207,209,213,0.7)'; for (const cx of [71.36, 95.36]) { c.beginPath(); c.arc(cx, 39.56, 7.5, 0, TAU); c.fill(); }
  c.fillStyle = '#4cc2ff'; c.beginPath(); c.arc(47.36, 39.56, 7.5, 0, TAU); c.fill();
  const hs = o.hs ?? [1, 2, 1, 3, 2, 4], f = o.shift ?? 0, pitch = 32.26, rowsY = [78.49, 110.74, 143, 175.26, 207.51];
  c.save(); c.beginPath(); c.rect(28, 60, 200, 170); c.clip();
  hs.forEach((h, ci) => {
    const cx = 47.36 + (ci - f) * pitch, newest = ci - f > 4.4, edge = clamp(1 - Math.abs(cx - 128) / 96 + 0.0, 0, 1);
    void edge;
    const fadeL = clamp((cx - 30) / 14), fadeR = clamp((226 - cx) / 14);
    rowsY.forEach((ry, ri) => {
      const k = clamp(h - (rowsY.length - 1 - ri) + (ci === hs.length - 1 && f > 0 ? 0 : 0)); // 0..1 lit amount of this dot
      const on = k > 0.5;
      c.globalAlpha = base * Math.min(fadeL, fadeR) * (hs.length === 7 && ci === 6 ? clamp(f * 1.6) : 1);
      c.fillStyle = on ? (newest ? '#4cc2ff' : '#cfd1d5') : 'rgba(207,209,213,0.13)';
      c.beginPath(); c.arc(cx, ry, 11.36, 0, TAU); c.fill();
    });
  });
  c.restore();
  c.restore();
}
void clamp;
