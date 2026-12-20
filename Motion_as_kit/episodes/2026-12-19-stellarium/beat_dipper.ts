// beat_dipper.ts: "Run it far enough, and even the Big Dipper bends out of shape."
//   a patch of Ursa Major: the Dipper's seven stars joined in gold, every star drifting by its Hipparcos proper motion from -100,000 to +100,000 years
//   (the guide's own exercise, section 21.12); today's shape stays as a dotted ghost. ILLUSTRATION: linear proper motion.
import { starAt, skyFrame, eqVec, type SkyState } from '@ep/sky';
import type { LineBatch } from '@engine/lines';
import { keys, type Key } from '@engine/util';
import { ASH, BONE, GOLD, ICE, SERIFI, SERIF, MONOB, clamp, ease, lerp, TAU, rgb, font, tagText, glint, lin, sine } from '@ep/zlook';
import { SITES, lookAt, fmtInt, type Plate } from '@ep/plate';

type C = CanvasRenderingContext2D;
const DIP = { Dubhe: 54061, Merak: 53910, Phecda: 58001, Megrez: 59774, Alioth: 62956, Mizar: 65378, Alkaid: 67301 };
const ORDER = [DIP.Dubhe, DIP.Merak, DIP.Phecda, DIP.Megrez, DIP.Alioth, DIP.Mizar, DIP.Alkaid];
const NAMES = ['DUBHE', 'MERAK', 'PHECDA', 'MEGREZ', 'ALIOTH', 'MIZAR', 'ALKAID'];
const SITE = SITES.lapalma!;

export function dipperYears(P: Plate, t: number) {
  const tFar = P.s('far'), tDip = P.s('dipper'), tBends = P.s('bends'), tShape = P.e('shape');
  const ks: Key[] = [[tFar - 0.15, 0], [tDip + 0.35, -100000, ease.inOutCubic], [tBends - 0.2, -100000], [tShape + 0.2, 100000, ease.inOutCubic]];
  return keys(t, ks);
}
export function dipperState(P: Plate, t: number): { st: SkyState; years: number } {
  const st = P.base(SITE, 2026, 12, 21, 4.6);
  st.time = t; st.sunAlt = -30; st.groundAmt = 0; st.mwGain = 3.0; st.starGain = 1.15;
  const years = dipperYears(P, t);
  st.years = years + 26.97;
  // aim at the middle of the Dipper (today)
  let sx = 0, sy = 0, sz = 0;
  for (const h of ORDER) { const v = starAt(P.data, h, 26.97); sx += v[0]; sy += v[1]; sz += v[2]; }
  const m = Math.hypot(sx, sy, sz);
  lookAt(st, [sx / m, sy / m, sz / m]);
  st.fpx = lerp(1240, 1370, clamp((t - P.L[3]!) / 3.5));
  st.pitch = Math.min(st.pitch, 78);
  return { st, years };
}

export function linesDipper(P: Plate, X: LineBatch, t: number) {
  const { years } = dipperState(P, t);
  const fr = P.fr, d = P.data;
  const a = clamp((t - P.L[3]!) / 0.5);
  const pos = (yrs: number) => ORDER.map((h) => fr.proj(starAt(d, h, yrs + 26.97)));
  const now = pos(0), cur = pos(years);
  const [r, g, b] = lin(GOLD, 1.6);
  // the bowl and the handle, in the order Dubhe-Merak-Phecda-Megrez-Dubhe, Megrez-Alioth-Mizar-Alkaid
  const chain = [0, 1, 2, 3, 0, 3, 4, 5, 6];
  for (let i = 1; i < chain.length; i++) {
    const p = cur[chain[i - 1]!], q = cur[chain[i]!];
    if (!p || !q) continue;
    const u = clamp((t - P.L[3]! - 0.05 - i * 0.05) / 0.3);
    if (u <= 0) continue;
    X.seg(p.x, p.y, 0, lerp(p.x, q.x, u), lerp(p.y, q.y, u), 0, 3.2, r, g, b, 0.9 * a);
  }
  // the paths the stars have taken since today
  const [ir, ig, ib] = lin(ICE, 1.1);
  for (let i = 0; i < ORDER.length; i++) {
    const p = now[i], q = cur[i];
    if (!p || !q || Math.abs(years) < 600) continue;
    X.seg(p.x, p.y, 0, q.x, q.y, 0, 1.6, ir, ig, ib, 0.55 * a);
  }
}

export function drawDipper(P: Plate, c: C, t: number) {
  const { years } = dipperState(P, t);
  const fr = P.fr, d = P.data, tt = t - P.L[3]!;
  const a = clamp(tt / 0.4);
  const now = ORDER.map((h) => fr.proj(starAt(d, h, 26.97))), cur = ORDER.map((h) => fr.proj(starAt(d, h, years + 26.97)));
  // today's ghost: dotted shape and rings
  c.save(); c.globalAlpha = 0.7 * a;
  c.strokeStyle = rgb(ASH, 0.8); c.lineWidth = 1.6; c.setLineDash([2, 9]); c.lineCap = 'round';
  const chain = [0, 1, 2, 3, 0, 3, 4, 5, 6];
  c.beginPath();
  for (let i = 0; i < chain.length; i++) { const p = now[chain[i]!]; if (!p) continue; if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); }
  c.stroke(); c.setLineDash([]);
  for (const p of now) if (p) { c.strokeStyle = rgb(ASH, 0.9); c.lineWidth = 1.5; c.beginPath(); c.arc(p.x, p.y, 11, 0, TAU); c.stroke(); }
  c.restore();
  // star names beside the moving stars: each stands in the widest gap between the lines that leave its star
  c.save(); c.globalAlpha = a;
  const NB: number[][] = [[1, 3], [0, 2], [1, 3], [2, 0, 4], [3, 5], [4, 6], [5]];
  for (let i = 0; i < ORDER.length; i++) {
    const p = cur[i]; if (!p) continue;
    const ang: number[] = [];
    for (const j of NB[i]!) { const q = cur[j]; if (q) ang.push(Math.atan2(q.y - p.y, q.x - p.x)); }
    ang.sort((x, y) => x - y);
    let best = -1, mid = 0;
    for (let k = 0; k < ang.length; k++) { const a0 = ang[k]!, g = (k + 1 < ang.length ? ang[k + 1]! : ang[0]! + TAU) - a0; if (g > best) { best = g; mid = a0 + g / 2; } }
    const ox = ang.length ? Math.cos(mid) : 1, oy = ang.length ? Math.sin(mid) : 0;
    const lx = p.x + ox * 46, ly = p.y + oy * 40 + 8, al = ox > 0.35 ? 'left' : ox < -0.35 ? 'right' : 'center';
    tagText(c, NAMES[i]!, lx, ly, { size: 22, col: BONE, a: 0.92, align: al });
    glint(c, p.x, p.y, 38, GOLD, 0.8);
  }
  c.restore();
  // the title and the year readout
  c.save(); c.globalAlpha = a;
  tagText(c, 'URSA MAJOR', 96, 86, { size: 20, col: ASH });
  c.font = font(SERIFI, 40); c.fillStyle = BONE; c.fillText('The Big Dipper', 96, 130);
  tagText(c, 'EACH STAR MOVED IN A STRAIGHT LINE BY ITS HIPPARCOS PROPER MOTION', 96, 168, { size: 22, col: GOLD, a: 0.95, sp: 1 });
  c.restore();
  const yr = Math.round(years / 100) * 100;
  const lbl = Math.abs(years) < 700 ? 'TODAY' : `${years < 0 ? '\u2212' : '+'}${fmtInt(Math.abs(yr)).replace('\u2212', '')}`;
  c.save(); c.globalAlpha = a;
  c.textAlign = 'right'; c.font = font(SERIFI, Math.abs(years) < 700 ? 84 : 112); c.fillStyle = Math.abs(years) < 700 ? BONE : GOLD; c.shadowColor = rgb(GOLD, 0.5); c.shadowBlur = 24;
  c.fillText(lbl, 1850, 250);
  c.shadowBlur = 0; c.font = font(MONOB, 24); c.letterSpacing = '6px'; c.fillStyle = ASH;
  c.fillText(Math.abs(years) < 700 ? 'THE SKY YOU KNOW' : 'YEARS FROM NOW', 1850, 296);
  c.letterSpacing = '0px';
  // a slider from -100,000 to +100,000
  const x0 = 1450, x1 = 1850, y = 340, u = (years + 100000) / 200000;
  c.strokeStyle = rgb(ASH, 0.6); c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
  for (const k of [0, 0.5, 1]) { c.beginPath(); c.moveTo(lerp(x0, x1, k), y - 9); c.lineTo(lerp(x0, x1, k), y + 9); c.stroke(); }
  c.fillStyle = GOLD; c.beginPath(); c.arc(lerp(x0, x1, clamp(u)), y, 9, 0, TAU); c.fill();
  c.restore();
  void eqVec; void skyFrame; void SERIF; void sine;
}
