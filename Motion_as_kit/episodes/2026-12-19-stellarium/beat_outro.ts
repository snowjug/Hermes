// beat_outro.ts: "Stellarium: free, open source, and supported by donations. Subscribe for a new tool every day."   (83.76 -> end)
//   the fisheye disc and the title lockup return from the opening, the chips follow the words, the project's links, then the channel's subscribe card.
import { subscribe } from '@kit/_subscribe';
import { D2R, type SkyState } from '@ep/sky';
import { ASH, BONE, GOLD, ICE, SERIF, SERIFI, MONOB, clamp, ease, TAU, rgb, font, tagText, glint, measure, sine } from '@ep/zlook';
import { SITES, type Plate } from '@ep/plate';

type C = CanvasRenderingContext2D;
const R = 400, CEN: [number, number] = [390, 44], SWING = 8;
const u = (t: number, t0: number, d: number) => clamp((t - t0) / d);

interface Ks { t0: number; tFree: number; tOpen: number; tSrc: number; tSup: number; tDon: number; tSub: number; tEnd: number }
function ks(P: Plate): Ks {
  return { t0: P.L[9]!, tFree: P.s('freeO'), tOpen: P.s('openO'), tSrc: P.s('sourceO'), tSup: P.s('supportedO'), tDon: P.s('donations'), tSub: P.s('subscribe'), tEnd: P.ctx.end };
}
export function outroState(P: Plate, t: number): SkyState {
  const k = ks(P);
  const st = P.base(SITES.lapalma!, 2026, 12, 21, 0.5);
  st.time = t; st.sunAlt = -30;
  st.s = 0; st.fpx = R / (Math.PI / 2); st.pitch = 90; st.cen = [...CEN];
  st.yaw = 180 + SWING * sine((t - k.t0) / 9.3);                       // the sky turns slowly under the card; the bezel turns with it
  st.maskR = R * ease.outCubic(u(t, k.t0, 0.9));
  st.mwGain = 4.8; st.starGain = 1.12;
  return st;
}

function ring(c: C, cx: number, cy: number, r: number, a: number, rot = 0, sweep = 0, sweepA = 0) {
  if (a <= 0.01 || r < 4) return;
  c.save(); c.globalAlpha = a;
  c.strokeStyle = GOLD; c.lineWidth = 2.4; c.beginPath(); c.arc(cx, cy, r + 8, 0, TAU); c.stroke();
  c.strokeStyle = rgb(ASH, 0.6); c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, r + 22, 0, TAU); c.stroke();
  for (let i = 0; i < 72; i++) {
    const an = (i / 72) * TAU + rot, r0 = r + 8, r1 = r + (i % 6 === 0 ? 26 : i % 2 === 0 ? 18 : 14);
    c.strokeStyle = i % 6 === 0 ? GOLD : rgb(ASH, 0.7); c.lineWidth = i % 6 === 0 ? 2 : 1.3;
    c.beginPath(); c.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0); c.lineTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1); c.stroke();
  }
  c.strokeStyle = rgb(ICE, 0.22); c.lineWidth = 1.2; c.setLineDash([3, 7]);
  for (const alt of [30, 60]) { c.beginPath(); c.arc(cx, cy, r * (1 - alt / 90), 0, TAU); c.stroke(); }
  c.setLineDash([]);
  c.font = font(SERIFI, 38); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  for (const [s, an0] of [['N', -Math.PI / 2], ['E', Math.PI], ['S', Math.PI / 2], ['W', 0]] as const) {
    const an = an0 + rot;
    c.fillStyle = s === 'N' ? GOLD : BONE; c.fillText(s, cx + Math.cos(an) * (r - 30), cy + Math.sin(an) * (r - 30) + 13);
  }
  // a bright arc sweeps round the bezel
  if (sweep > 0.01) { c.strokeStyle = GOLD; c.lineWidth = 5; c.lineCap = 'round'; c.globalAlpha = a * sweep; c.shadowColor = GOLD; c.shadowBlur = 14; c.beginPath(); c.arc(cx, cy, r + 8, sweepA, sweepA + 0.55); c.stroke(); }
  c.restore();
}
function chip(c: C, s: string, x: number, y: number, k: number, size = 24, hot = false) {
  const e = ease.outBack(clamp(k));
  if (e <= 0) return 0;
  c.save(); c.globalAlpha = clamp(e * 1.5);
  c.font = font(MONOB, size); c.letterSpacing = '3.5px';
  const w = measure(s, MONOB, size, 3.5) + 40;
  c.translate(x + w / 2, y + 24); c.scale(e, e); c.translate(-(x + w / 2), -(y + 24));
  c.fillStyle = rgb(GOLD, hot ? 0.22 : 0.12); c.strokeStyle = GOLD; c.lineWidth = 2;
  c.beginPath(); c.roundRect(x, y, w, 48, 24); c.fill(); c.stroke();
  c.fillStyle = GOLD; c.fillText(s, x + 20, y + 33);
  c.letterSpacing = '0px'; c.restore();
  return w;
}

export function drawOutro(P: Plate, c: C, t: number) {
  const k = ks(P), tt = t - k.t0;
  const R0 = R * ease.outCubic(u(t, k.t0, 0.9));
  // the bezel turns with the sky (clockwise on screen: the sky's north moves to the right of up as the yaw grows); a bright arc makes a lap every 4.6 s
  const rot = SWING * D2R * sine(tt / 9.3), lap = (tt - 1.0) / 4.6, lapU = lap - Math.floor(lap);
  ring(c, 960 + CEN[0], 540 - CEN[1], R0, u(t, k.t0 + 0.2, 0.5), rot, tt > 1.0 ? Math.sin(Math.PI * lapU) * 0.85 : 0, -Math.PI / 2 + lapU * TAU);
  // the title lockup: the letters slam in as the word is said and the music hits (84.3)
  const name = 'STELLARIUM', size = 88, sp = 9;
  c.save(); c.font = font(SERIF, size); c.textBaseline = 'alphabetic'; c.letterSpacing = `${sp}px`;
  let x = 96;
  for (let i = 0; i < name.length; i++) {
    const ch = name[i]!, w = measure(ch, SERIF, size, sp);
    const e = ease.outCubic(u(tt, i * 0.035, 0.24));
    c.save(); c.globalAlpha = e; c.fillStyle = BONE; c.shadowColor = rgb(GOLD, 0.35 * (1 - e)); c.shadowBlur = 30 * (1 - e);
    c.fillText(ch, x, 300 + (1 - e) * 36); c.restore(); x += w;
  }
  c.letterSpacing = '0px'; c.restore();
  const ul = ease.outCubic(u(tt, 0.5, 0.7));
  c.strokeStyle = rgb(GOLD, 0.9); c.lineWidth = 2.2; c.beginPath(); c.moveTo(100, 338); c.lineTo(100 + 690 * ul, 338); c.stroke();
  glint(c, 790, 338, 54, GOLD, 0.9 * u(tt, 1.2, 0.3) * (1 - u(tt, 2.2, 0.8)));
  // a glint runs along the underline every few seconds
  const gs = ((tt - 3.0) / 3.2) - Math.floor((tt - 3.0) / 3.2);
  if (tt > 3.0 && gs < 0.4) glint(c, 100 + 690 * (gs / 0.4), 338, 46, GOLD, 0.85 * Math.sin(Math.PI * gs / 0.4));
  // the callback to the hook: the viewer's own night (F5 opens the Date and Time dialog)
  const tr = u(t, k.tDon + 0.4, 0.4);
  if (tr > 0) { c.save(); c.globalAlpha = tr; c.translate(0, (1 - tr) * 10); tagText(c, 'TRY IT: PRESS F5, TYPE THE NIGHT YOU WERE BORN', 100, 206, { size: 22, col: GOLD, sp: 1.2 }); c.restore(); }
  // the chips follow the words
  let cx = 100;
  for (const [s, t0] of [['FREE', k.tFree - 0.08], ['OPEN SOURCE', k.tOpen - 0.08], ['GPL-2.0', k.tSrc - 0.02]] as const) { const w = chip(c, s, cx, 384, (t - t0) / 0.35); if (w) cx += w + 16; }
  const cw = chip(c, 'SUPPORTED BY DONATIONS', 100, 452, (t - (k.tSup - 0.05)) / 0.4, 22, true);
  if (cw) {
    const qa = u(t, k.tDon - 0.05, 0.35);
    tagText(c, 'STELLARIUM.ORG:', 104, 540, { size: 22, col: ASH, a: qa, sp: 1.2 });
    tagText(c, '\u201CSTELLARIUM IS FREE, BUT HUMAN WORK FORCE IS NOT\u201D', 104, 572, { size: 22, col: ASH, a: qa, sp: 1.2 });
  }
  // the project's links
  const la = ease.outCubic(u(t, k.tOpen + 0.2, 0.5));
  if (la > 0) {
    c.save(); c.globalAlpha = la; c.translate(0, (1 - la) * 14);
    tagText(c, 'GET IT', 100, 618, { size: 22, col: ASH, sp: 4 });
    c.font = font(MONOB, 34); c.fillStyle = BONE; c.fillText('stellarium.org', 100, 660);
    c.font = font(MONOB, 26); c.fillStyle = rgb(BONE, 0.82); c.fillText('github.com/Stellarium/stellarium', 100, 698);
    c.restore();
  }
  // the channel's card
  subscribe(c, t, k.tSub - 0.15, k.tEnd - 0.3, { x: 540, y: 808, s: 0.86, dark: true });
}
