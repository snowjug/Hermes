// beat_time.ts: "Now drag the clock. Day races into night, the stars wheel overhead, and you can jump 200,000 years either way."  (the WOW)
//   a dusk sky over La Palma, the clock is dragged (a cursor on a timeline whose scale zooms out from hours to 400,000 years), the sky time-lapses through
//   sunset, the stars wheel (long trails), then every star slides by its proper motion to -200,000 and to +200,000 years (stamped).
import { skyFrame, julianDay, calendar, sunVec, bvRgb, D2R, type SkyState } from '@ep/sky';
import type { LineBatch } from '@engine/lines';
import { keys, type Key } from '@engine/util';
import { pointer } from '@kit/_ui';
import { ASH, BONE, GOLD, ICE, SANS, SERIFI, MONO, MONOB, MONOM, TAU, clamp, ease, lerp, rgb, txt, font, measure, tagText, glint, drawLine, lin } from '@ep/zlook';
import { SITES, MON, pad2, fmtInt, type Plate } from '@ep/plate';

type C = CanvasRenderingContext2D;
const SITE = SITES.lapalma!;
const H0 = 17.5; // local hour at the start of the beat (20 Dec 2026)

interface TimeKeys { t0: number; tDay: number; tNight: number; tStars: number; tOver: number; tJump: number; tYears: number; tWay: number; tEnd: number }
export function timeKeys(P: Plate): TimeKeys {
  return { t0: P.L[2]!, tDay: P.s('day'), tNight: P.e('night'), tStars: P.s('stars'), tOver: P.e('overhead'), tJump: P.s('jump'), tYears: P.s('years'), tWay: P.s('way'), tEnd: P.L[3]! };
}
/** days since the start of the beat's clock */
export function tposAt(P: Plate, t: number) {
  const k = timeKeys(P);
  const ks: Key[] = [[k.t0, 0], [k.tDay, 0.013, ease.inOutQuad], [k.tNight + 0.15, 0.12, ease.inOutCubic], [k.tStars, 0.12], [k.tOver + 0.35, 0.47, ease.inOutQuad]];
  return keys(t, ks);
}
export function yearsAt(P: Plate, t: number) {
  const k = timeKeys(P);
  // years from now; the extremes are the calendar years -200,000 and +200,000 (the guide's limits)
  const ks: Key[] = [[k.tJump - 0.25, 0], [k.tJump + 0.95, -202026.97, ease.inOutQuart], [k.tYears - 0.1, -202026.97], [k.tWay + 0.12, 197973.03, ease.inOutCubic]];
  return keys(t, ks);
}
let SUN0: { az: number; alt: number } | null = null;
/** where the Sun stands at the start of the beat (azimuth from north toward east, altitude: degrees) */
function sun0(P: Plate) {
  if (SUN0) return SUN0;
  const [e, n, u] = skyFrame(P.base(SITE, 2026, 12, 20, H0)).sunEnu;
  SUN0 = { az: ((Math.atan2(e, n) / D2R) + 360) % 360, alt: Math.asin(u) / D2R };
  return SUN0;
}
export function timeState(P: Plate, t: number): { st: SkyState; tpos: number; years: number } {
  const k = timeKeys(P);
  const st = P.base(SITE, 2026, 12, 20, H0);
  const tpos = tposAt(P, t), years = yearsAt(P, t);
  st.jd += tpos; st.time = t; st.years = years + 26.97;
  if (tpos > 0.118) st.sunAlt = -30;
  st.mwGain = 3.8; st.starGain = 1.12;
  // west at dusk -> north for the wheel
  const turn = ease.inOutCubic(clamp((t - (k.tStars - 0.3)) / 1.5));
  // the match-cut from the eyepiece: the Sun's glow sits in the middle of the frame and a circle (the eyepiece's, 344 px) opens out to the whole sky
  const sk = sun0(P), settle = ease.outCubic(clamp((t - k.t0) / 1.8));
  st.yaw = lerp(lerp(sk.az, 262 + 6 * (t - k.t0) / 3, settle), 360, turn);
  st.pitch = lerp(lerp(sk.alt, 8 + 1.2 * (t - k.t0), settle), 40, turn);
  st.fpx = lerp(820, 700, turn);
  st.glow = 1;
  const open = clamp((t - (k.t0 + 0.08)) / 0.5);
  st.maskR = open < 1 ? lerp(344, 2400, ease.inOutCubic(open)) : 0;
  return { st, tpos, years };
}

// ------------------------------------------------------------------ star trails while the clock runs
export function trailsTime(P: Plate, X: LineBatch, t: number) {
  const tpos = tposAt(P, t), prev = tposAt(P, t - 0.55);
  const dt = tpos - prev;
  if (dt < 0.004 || t < timeKeys(P).tStars - 0.2) return;
  const fr = P.fr, st0 = fr.st;
  const N = 18, NS = 360;
  const frames = [];
  for (let j = 0; j <= N; j++) {
    const s = { ...st0, jd: st0.jd - dt * (1 - j / N) * 1.0 + 0 };
    s.jd = st0.jd - dt * (N - j) / N;
    frames.push(skyFrame(s));
  }
  const d = P.data;
  for (let i = 0; i < NS; i++) {
    const v: [number, number, number] = [d.xyz[i * 3]!, d.xyz[i * 3 + 1]!, d.xyz[i * 3 + 2]!];
    const c = bvRgb(d.bv[i]!), g = Math.max(0.12, 1.0 - 0.14 * Math.max(0, d.mag[i]!));
    let prevP: { x: number; y: number } | null = null;
    for (let j = 0; j <= N; j++) {
      const p = frames[j]!.proj(v);
      if (p && prevP) {
        const a = Math.pow(j / N, 1.4) * 0.5 * g;
        X.seg(prevP.x, prevP.y, 0, p.x, p.y, 0, 1.5, c[0] * 0.9, c[1] * 0.95, c[2], a);
      }
      prevP = p;
    }
  }
}

// ------------------------------------------------------------------ the HUD: the clock and a timeline that zooms out from hours to 400,000 years
const STEPS: number[] = [1 / 48, 1 / 24, 1 / 12, 1 / 8, 1 / 4, 1 / 2, 1, 7, 30.4375, 91.3125, 365.2425, 3652.425, 36524.25, 365242.5, 3652425, 36524250];
function tickLabel(step: number, d: number): string {
  if (step < 1) { const h = (((H0 + d * 24) % 24) + 24) % 24; return `${pad2(Math.floor(h))}:${pad2(Math.round((h % 1) * 60) % 60)}`; }
  if (step < 365) { const [, m, dd] = calendar(julianDay(2026, 12, 20, H0) + d); return `${pad2(dd)} ${MON[m - 1]}`; }
  return fmtInt(Math.round(2026.97 + d / 365.2425));
}
function drawRuler(P: Plate, c: C, t: number, centerD: number, spanD: number, a: number, bandA: number) {
  const x0 = 220, x1 = 1700, y = 868, W = x1 - x0, cx = (x0 + x1) / 2;
  c.save(); c.globalAlpha = a;
  // day / night band along the ruler
  if (bandA > 0.01) {
    const st = P.base(SITE, 2026, 12, 20, H0);
    for (let px = 0; px < W; px += 5) {
      const d = centerD + ((x0 + px - cx) / W) * spanD;
      const s = { ...st, jd: st.jd + d };
      const fr = skyFrame(s);
      const alt = fr.sunAlt;
      const day = clamp((alt + 6) / 12), tw = clamp((alt + 18) / 14);
      const col = alt > 0 ? [255, 214, 140] : alt > -18 ? [Math.round(255 * (0.5 + 0.5 * tw)), Math.round(120 + 40 * tw), Math.round(70 + 90 * tw)] : [20, 30, 64];
      c.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${(0.28 + 0.5 * day) * bandA})`;
      c.fillRect(x0 + px, y + 14, 5.5, 7);
    }
  }
  c.strokeStyle = rgb(ASH, 0.55); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
  let step = STEPS[0]!;
  for (const s of STEPS) { step = s; if (spanD / s <= 13) break; }
  const half = spanD / 2, lo = centerD - half - step, hi = centerD + half + step;
  const origin = step < 1 ? -H0 / 24 : step < 365 ? 0 : -2026.97 * 365.2425 + 0;
  const k0 = Math.ceil((lo - origin) / step), k1 = Math.floor((hi - origin) / step);
  c.font = font(MONOM, 21); c.textBaseline = 'alphabetic'; c.textAlign = 'center';
  for (let k = k0; k <= k1 && k - k0 < 60; k++) {
    let d: number;
    if (step >= 365) { const yr = Math.round(k * (step / 365.2425)); d = (yr - 2026.97) * 365.2425; } else d = origin + k * step;
    const x = cx + ((d - centerD) / spanD) * W;
    if (x < x0 - 4 || x > x1 + 4) continue;
    const major = step >= 365 ? true : k % 2 === 0;
    c.strokeStyle = rgb(ASH, major ? 0.9 : 0.5); c.lineWidth = major ? 2 : 1.2;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - (major ? 18 : 10)); c.stroke();
    if (major) { c.fillStyle = rgb(BONE, 0.85); c.fillText(tickLabel(step, d), x, y - 28); }
  }
  c.textAlign = 'left';
  // the playhead
  c.strokeStyle = GOLD; c.lineWidth = 3; c.beginPath(); c.moveTo(cx, y - 44); c.lineTo(cx, y + 26); c.stroke();
  c.fillStyle = GOLD; c.beginPath(); c.moveTo(cx - 11, y - 44); c.lineTo(cx + 11, y - 44); c.lineTo(cx, y - 28); c.closePath(); c.fill();
  c.restore();
  return { cx, y };
}
/** Stellarium's Date and Time window (F5), redrawn from Fig. 4.1 of the user guide (574 x 117 px there): title bar, the two tabs, year / month / day and hour / minute / second with spin arrows */
function drawDateDialog(c: C, x: number, y: number, S: number, a: number, v: { y: string; mo: string; d: string; h: string; mi: string; s: string }) {
  if (a <= 0.01) return;
  const W = 574, HH = 117, INKD = '#0c0d12';
  c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(S, S);
  c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 40 / S; c.shadowOffsetY = 12 / S;
  c.fillStyle = '#262b34'; c.beginPath(); c.roundRect(0, 0, W, HH, 5); c.fill();
  c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.beginPath(); c.roundRect(0, 0, W, HH, 5); c.clip();
  let g = c.createLinearGradient(0, 0, 0, 24); g.addColorStop(0, '#2e3641'); g.addColorStop(1, '#232832');
  c.fillStyle = g; c.fillRect(0, 0, W, 24);
  c.fillStyle = '#24282f'; c.fillRect(0, 24, W, 36);
  g = c.createLinearGradient(0, 25, 0, 59); g.addColorStop(0, '#474b55'); g.addColorStop(1, '#575b67');
  c.fillStyle = g; c.beginPath(); c.roundRect(0, 25, 191, 34, [9, 9, 0, 0]); c.fill();
  g = c.createLinearGradient(0, 59, 0, HH); g.addColorStop(0, '#dae2f2'); g.addColorStop(1, '#c4cbdc');
  c.fillStyle = g; c.fillRect(0, 59, W, HH - 59);
  c.fillStyle = '#494e57'; c.fillRect(287, 59, 6, HH - 59);
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.font = font(SANS, 15); c.fillStyle = '#dfe3ec'; c.fillText('Date and Time', 288, 18);
  c.fillStyle = '#d6dae3'; c.fillText('Date and Time', 96, 48);
  c.fillStyle = '#a2a7b3'; c.fillText('Julian Day', 287, 48);
  c.strokeStyle = '#c9ced8'; c.lineWidth = 2.6; c.lineCap = 'butt';
  c.beginPath(); c.moveTo(556, 8); c.lineTo(566, 18); c.moveTo(566, 8); c.lineTo(556, 18); c.stroke();
  c.font = font(MONO, 19.5);
  const cols: [number, string][] = [[65, v.y], [175, v.mo], [253, v.d], [336, v.h], [431, v.mi], [527, v.s]];
  for (const [cx, s] of cols) {
    c.fillStyle = INKD; c.fillText(s, cx, 96);
    c.fillStyle = '#98a1b5';
    c.beginPath(); c.moveTo(cx - 7, 70); c.lineTo(cx + 7, 70); c.lineTo(cx, 62); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(cx - 7, 106); c.lineTo(cx + 7, 106); c.lineTo(cx, 114); c.closePath(); c.fill();
  }
  c.strokeStyle = INKD; c.lineWidth = 2.6; c.lineCap = 'round';
  for (const sx of [135, 213]) { c.beginPath(); c.moveTo(sx - 4.5, 102); c.lineTo(sx + 4.5, 78); c.stroke(); }
  c.fillStyle = INKD;
  for (const sx of [383, 479]) { for (const sy of [86, 98]) { c.beginPath(); c.arc(sx, sy, 2.6, 0, TAU); c.fill(); } }
  c.restore();
}
export function drawTime(P: Plate, c: C, t: number) {
  const k = timeKeys(P);
  const tpos = tposAt(P, t), years = yearsAt(P, t);
  const a = clamp((t - (k.t0 + 0.3)) / 0.35);
  // F5: the plain readout hands over to Stellarium's own Date and Time window (redrawn)
  const tF5 = k.tNight + 0.45;
  const plain = 1 - clamp((t - tF5 - 0.05) / 0.2), dlg = ease.outCubic(clamp((t - (tF5 + 0.15)) / 0.4));
  // the clock
  const yr = 2026.97 + years;
  const mode = clamp((Math.abs(years) - 1) / 400);
  const hh = (((H0 + tpos * 24) % 24) + 24) % 24;
  const dayN = 20 + Math.floor((H0 + tpos * 24) / 24);
  if (plain > 0.01) {
    c.save(); c.globalAlpha = a * plain;
    tagText(c, mode > 0.5 ? 'YEAR' : `LOCAL TIME  \u00B7  ${SITE.name}`, 960, 84, { size: 19, col: ASH, align: 'center', a: 0.95 });
    const s = mode > 0.5 ? fmtInt(Math.round(yr)) : `${pad2(dayN)} DEC 2026   ${pad2(Math.floor(hh))}:${pad2(Math.floor((hh % 1) * 60))}`;
    c.font = font(MONOB, 58); c.textAlign = 'center'; c.fillStyle = mode > 0.5 ? GOLD : BONE;
    c.shadowColor = rgb(GOLD, 0.35); c.shadowBlur = 18;
    c.fillText(s, 960, 146);
    c.shadowBlur = 0; c.textAlign = 'left';
    c.restore();
  }
  if (dlg > 0.01) {
    const [cy, cmo, cd, ch, cmi, cs] = calendar(julianDay(2026, 12, 20, H0) + tpos);
    const far = Math.abs(years) > 1;
    const S = 1.45, dw = 574 * S;
    c.save(); c.globalAlpha = a * dlg;
    tagText(c, 'ILLUSTRATION  \u00B7  THE DATE AND TIME WINDOW (F5), REDRAWN FROM THE USER GUIDE, FIG. 4.1', 960, 78 - (1 - dlg) * 14, { size: 20, col: ASH, align: 'center', a: 0.95 });
    drawDateDialog(c, 960 - dw / 2, 96 - (1 - dlg) * 28, S, 1, { y: far ? String(Math.round(yr)) : String(cy), mo: String(cmo), d: String(cd), h: pad2(ch), mi: pad2(cmi), s: pad2(cs) });
    c.restore();
  }
  // the ruler: hours -> days -> years -> 400,000 years
  const span = Math.exp(keys(t, [[k.t0, Math.log(0.14)], [k.tDay, Math.log(0.17), ease.inOutQuad], [k.tNight, Math.log(1.0), ease.inOutCubic], [k.tOver + 0.3, Math.log(1.1), ease.inOutQuad], [k.tJump - 0.15, Math.log(1.2)], [k.tJump + 0.95, Math.log(146000000), ease.inOutQuart]]));
  const centerD = tpos + years * 365.2425;
  const bandA = clamp(1 - (span - 1.5) / 3);
  const pos = drawRuler(P, c, t, centerD, span, a, bandA);
  // the cursor that drags the knob (17.1 .. 19.9), with the guide's key combination for time dragging (guide 3.1: Ctrl + left mouse button + slide)
  const drag = clamp((t - k.t0 - 0.15) / 0.3) * (1 - clamp((t - (k.tNight + 0.35)) / 0.4));
  if (drag > 0.01) {
    c.save(); c.globalAlpha = drag;
    const wob = Math.sin(t * 2.4) * 6;
    pointer(c, pos.cx + 18 + wob, pos.y - 8, 1.0, '#FFFFFF', '#111111', clamp((t - k.t0 - 0.35) / 0.2) < 1 ? 0 : 1);
    c.restore();
  }
  const keycap = (key: string, rest: string, x: number, y: number, al: number) => {
    if (al <= 0.01) return;
    c.save(); c.globalAlpha = al; c.font = font(MONOB, 24); c.letterSpacing = '2px';
    const kw = c.measureText(key).width + 40, rw = c.measureText(rest).width, x0 = x - (kw + 16 + rw) / 2;
    c.fillStyle = rgb(BONE, 0.12); c.strokeStyle = rgb(BONE, 0.85); c.lineWidth = 2.2;
    c.beginPath(); c.roundRect(x0, y - 32, kw, 46, 9); c.fill(); c.stroke();
    c.strokeStyle = rgb(BONE, 0.85); c.lineWidth = 5; c.beginPath(); c.moveTo(x0 + 8, y + 18); c.lineTo(x0 + kw - 8, y + 18); c.stroke();
    c.fillStyle = BONE; c.fillText(key, x0 + 20, y); c.fillStyle = GOLD; c.fillText(rest, x0 + kw + 16, y);
    c.letterSpacing = '0px'; c.restore();
  };
  keycap('CTRL', '+ DRAG', pos.cx + 150, pos.y - 124, drag * ease.outCubic(clamp((t - k.t0 - 0.35) / 0.3)));
  keycap('F5', 'OPENS THE DATE AND TIME WINDOW', 960, 322, clamp((t - tF5) / 0.3) * (1 - clamp((t - (k.tOver + 0.6)) / 0.3)));
  // the two stamps
  const stamp = (txtS: string, sub: string, t0: number, t1: number) => {
    const u = clamp((t - t0) / 0.28), o = 1 - clamp((t - t1) / 0.3);
    if (u <= 0 || o <= 0) return;
    const e = ease.outBack(u);
    c.save(); c.globalAlpha = clamp(u * 1.6) * o;
    c.translate(960, 470); c.scale(0.92 + 0.08 * e, 0.92 + 0.08 * e);
    c.font = font(SERIFI, 132); c.textAlign = 'center'; c.fillStyle = BONE; c.shadowColor = rgb(GOLD, 0.55); c.shadowBlur = 40;
    c.fillText(txtS, 0, 0);
    c.shadowBlur = 0; c.font = font(MONOB, 24); c.letterSpacing = '6px'; c.fillStyle = GOLD; c.fillText(sub, 0, 58);
    c.letterSpacing = '0px';
    c.restore();
    glint(c, 960 - 400 * (1 - e), 470 - 90, 66, GOLD, 0.8 * o);
  };
  stamp('\u2212200,000', 'THE EARLIEST YEAR \u00B7 THE GUIDE\u2019S LIMIT', k.tJump + 0.7, k.tYears + 0.05);
  stamp('+200,000', 'THE LATEST YEAR \u00B7 THE GUIDE\u2019S LIMIT', k.tWay - 0.2, k.tEnd - 0.2);
  void ICE; void txt; void measure; void drawLine; void lin; void MONOM; void D2R; void sunVec; void lerp;
}
