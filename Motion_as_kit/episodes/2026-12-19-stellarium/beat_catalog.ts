// beat_catalog.ts: "Its default catalogue holds about 600,000 stars. Optional downloads, the biggest 1.8 gigabytes, take it past 200 million."
//   left: a deepening star field (the limiting magnitude rises as each catalogue is added); right: the project's own catalogue ladder
//   (Stellarium's stars/hip_gaia3/defaultStarsConfig.json: stars0-3 are on by default, stars4-8 are optional downloads).
import { eqVec, type SkyState } from '@ep/sky';
import { ASH, BONE, GOLD, ICE, SERIFI, SERIF, MONOB, MONOM, clamp, ease, lerp, rgb, font, tagText, glint, measure } from '@ep/zlook';
import { SITES, lookAt, type Plate } from '@ep/plate';

type C = CanvasRenderingContext2D;
const SITE = SITES.lapalma!;
// id, magnitude range, stars (millions, the config's own 'count'), label, download size, label
const ROWS: [string, string, number, string, string][] = [
  ['stars0', '\u22122 \u2192 6', 0.005, '5,000', '0.2 MB'],
  ['stars1', '6 \u2192 7.5', 0.022, '22,000', '1.0 MB'],
  ['stars2', '7.5 \u2192 9', 0.14, '140,000', '6.5 MB'],
  ['stars3', '9 \u2192 10.5', 0.42, '420,000', '12.8 MB'],
  ['stars4', '10.5 \u2192 12', 1.7, '1.7 M', '53 MB'],
  ['stars5', '12 \u2192 13.75', 8.0, '8.0 M', '245 MB'],
  ['stars6', '13.75 \u2192 15.5', 29.8, '29.8 M', '912 MB'],
  ['stars7', '15.5 \u2192 16.75', 57.5, '57.5 M', '1,710 MB'],
  ['stars8', '16.75 \u2192 18', 122.9, '122.9 M', '1,830 MB'],
];
interface K { t0: number; rows: number[]; tBig: number; tGig: number; t200: number; tEnd: number }
/** the limiting magnitude with 0..9 catalogue rows on screen: the bottom of each row's magnitude range */
const LIM = [5.2, 6, 7.5, 9, 10.5, 12, 13.75, 15.5, 16.75, 18];
function keysOf(P: Plate): K {
  const t0 = P.L[5]!;
  // rows 0-3 on the words "default catalogue holds over", rows 4-8 on "optional downloads, the biggest"
  const rows = [P.s('default') + 0.1, P.s('catalogue') + 0.15, P.s('holds') + 0.0, P.s('about') + 0.05, P.s('optional') + 0.15, P.s('downloads') + 0.25, P.s('the2') + 0.0, P.s('biggest') + 0.25, P.s('biggest') + 0.7];
  return { t0, rows, tBig: P.s('n600'), tGig: P.s('n18'), t200: P.s('n200c'), tEnd: P.L[6]! };
}
export function catalogState(P: Plate, t: number): SkyState {
  const k = keysOf(P);
  const st = P.base(SITE, 2026, 12, 21, 3.0);
  st.time = t; st.sunAlt = -30; st.groundAmt = 0; st.mwGain = 2.4;
  lookAt(st, eqVec(84.0, -1.2));
  const z = ease.inOutCubic(clamp((t - k.t0) / (k.tEnd - k.t0)));
  st.fpx = Math.exp(lerp(Math.log(1500), Math.log(6200), z));
  // every catalogue row that lands pushes the limiting magnitude to the bottom of that row's range (and the sky flashes a little); the optional rows thicken the deep field
  const n = k.rows.filter((r) => t >= r).length;
  const u = n > 0 ? ease.outCubic(clamp((t - k.rows[n - 1]!) / 0.45)) : 1;
  const deepOf = (i: number) => clamp((i - 4) / 5);
  st.limMag = n > 0 ? lerp(LIM[n - 1]!, LIM[n]!, u) : LIM[0]!;
  st.deep = n > 0 ? lerp(deepOf(n - 1), deepOf(n), u) : 0;
  st.starGain = 1.15 + (n > 0 ? 0.45 * Math.exp(-(t - k.rows[n - 1]!) * 7) : 0);
  return st;
}

export function drawCatalog(P: Plate, c: C, t: number) {
  const k = keysOf(P), tt = t - k.t0;
  const a = clamp(tt / 0.4);
  // the right-hand card
  const X0 = 1010, X1 = 1850, Y0 = 210, RH = 66;
  c.save(); c.globalAlpha = a;
  // the slab: feathered on every side (the left and right by the gradient, the top and bottom by an eraser)
  const g = c.createLinearGradient(X0 - 60, 0, X1 + 40, 0);
  g.addColorStop(0, 'rgba(2,4,12,0)'); g.addColorStop(0.14, 'rgba(2,4,12,0.78)'); g.addColorStop(1, 'rgba(2,4,12,0.86)');
  const SY0 = 100, SY1 = 940, SX = X0 - 60, SW = 1920 - SX;
  c.fillStyle = g; c.fillRect(SX, SY0, SW, SY1 - SY0);
  c.globalCompositeOperation = 'destination-out';
  for (const [y0, y1, up] of [[SY0, SY0 + 120, true], [SY1 - 120, SY1, false]] as const) {
    const f = c.createLinearGradient(0, y0, 0, y1);
    f.addColorStop(0, `rgba(0,0,0,${up ? 1 : 0})`); f.addColorStop(1, `rgba(0,0,0,${up ? 0 : 1})`);
    c.fillStyle = f; c.fillRect(SX, y0, SW, y1 - y0);
  }
  c.globalCompositeOperation = 'source-over';
  tagText(c, 'THE PROJECT\u2019S OWN STAR CATALOGUES  \u00B7  V26.3', X0 + 30, 170, { size: 22, col: ASH });
  tagText(c, 'ID', X0 + 30, 208, { size: 20, col: ASH, a: 0.75 }); tagText(c, 'MAGNITUDE', X0 + 150, 208, { size: 20, col: ASH, a: 0.75 });
  tagText(c, 'STARS (LOG SCALE)', X0 + 330, 208, { size: 20, col: ASH, a: 0.75 }); tagText(c, 'DOWNLOAD', X1, 208, { size: 20, col: ASH, a: 0.75, align: 'right' });
  const bx0 = X0 + 330, bw = 300, lo = Math.log10(3000), hi = Math.log10(2.6e8);
  ROWS.forEach(([id, mag, cnt, lab, size], i) => {
    const y = Y0 + 20 + i * RH;
    const u = ease.outCubic(clamp((t - k.rows[i]!) / 0.5));
    if (u <= 0) return;
    const def = i < 4, col = def ? GOLD : ICE;
    c.save(); c.globalAlpha = u * a;
    c.translate(0, (1 - u) * 14);
    c.fillStyle = rgb(col, 0.08); c.fillRect(X0 + 14, y - 28, X1 - X0 - 6, RH - 8);
    c.fillStyle = col; c.fillRect(X0 + 14, y - 28, 4, RH - 8);
    c.font = font(MONOB, 24); c.fillStyle = col; c.fillText(id, X0 + 30, y + 8);
    c.font = font(MONOM, 22); c.fillStyle = BONE; c.fillText(mag, X0 + 150, y + 8);
    const len = bw * clamp((Math.log10(cnt * 1e6) - lo) / (hi - lo)) * u;
    c.fillStyle = rgb(col, 0.9); c.fillRect(bx0, y - 12, Math.max(4, len), 22);
    c.font = font(MONOB, 22); c.fillStyle = BONE; c.fillText(lab, bx0 + Math.max(4, len) + 12, y + 7);
    c.textAlign = 'right'; c.font = font(MONOM, 22); c.fillStyle = i === 8 ? GOLD : ASH; c.fillText(size, X1, y + 8); c.textAlign = 'left';
    c.restore();
  });
  // the two groups
  const yD = Y0 + 20 + 1.5 * RH, yO = Y0 + 20 + 6 * RH;
  const gD = clamp((t - k.rows[3]!) / 0.5), gO = clamp((t - k.rows[8]!) / 0.5);
  c.save(); c.globalAlpha = a;
  if (gD > 0) { c.globalAlpha = a * gD; c.save(); c.translate(X0 - 8, yD); c.rotate(-Math.PI / 2); tagText(c, 'ON BY DEFAULT', 0, 0, { size: 22, col: GOLD, align: 'center', sp: 2.6 }); c.restore(); }
  if (gO > 0) { c.globalAlpha = a * gO; c.save(); c.translate(X0 - 8, yO); c.rotate(-Math.PI / 2); tagText(c, 'OPTIONAL DOWNLOADS', 0, 0, { size: 22, col: ICE, align: 'center', sp: 2.6 }); c.restore(); }
  c.restore();
  c.restore();
  // the big numbers on the left: 600,000 -> 1.8 GB -> 220 million, each counting up as it lands
  const commas = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const big = (fin: string, make: (p: number) => string, sub: string, t0: number, t1: number, col: string) => {
    const u = ease.outCubic(clamp((t - t0) / 0.4)) * (1 - clamp((t - t1) / 0.15));
    if (u <= 0.01) return;
    const p = ease.outExpo(clamp((t - t0) / 0.95)), sz = Math.min(200, (840 * 100) / measure(fin, SERIF, 100));
    c.save(); c.globalAlpha = u; c.translate(0, (1 - u) * 24);
    c.font = font(SERIF, sz); c.fillStyle = BONE; c.shadowColor = rgb(col, 0.55); c.shadowBlur = 36; c.fillText(make(p), 96, 560);
    c.shadowBlur = 0; c.font = font(MONOB, 26); c.letterSpacing = '3.5px'; c.fillStyle = col; c.fillText(sub, 100, 616);
    c.letterSpacing = '0px'; c.restore();
    glint(c, 96 + measure(fin, SERIF, sz) + 18, 560 - sz * 0.72 - 12, 58, col, 0.85 * u * clamp((p - 0.9) * 10));
  };
  big('\u2248 600,000', (p) => `\u2248 ${commas(Math.round(600000 * p))}`, 'STARS IN THE DEFAULT CATALOGUE', k.tBig - 0.05, k.rows[4]! - 0.1, GOLD);
  big('1.8 GB', (p) => `${(1.8 * p).toFixed(1)} GB`, 'THE BIGGEST OPTIONAL STAR CATALOGUE', k.tGig - 0.05, k.t200 - 0.05, ICE);
  big('\u2248 220,000,000', (p) => `\u2248 ${commas(Math.round(220000000 * p))}`, 'STARS WITH ALL FIVE \u00B7 SITE: 220 MILLION+', k.t200 + 0.08, 1e9, GOLD);
  // footnotes
  const fa = clamp((t - k.rows[3]!) / 0.5);
  tagText(c, '4 DEFAULTS = 587,000 (CONFIG) \u00B7 THE SITE SAYS \u201COVER 600,000\u201D', 96, 796, { size: 22, col: ASH, a: 0.95 * fa, sp: 1.2 });
  tagText(c, 'ILLUSTRATION: HIPPARCOS STARS + A SYNTHETIC DEEP FIELD', 96, 832, { size: 22, col: ASH, a: 0.95 * fa, sp: 1.2 });
  void SERIFI;
}
