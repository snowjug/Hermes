// beat_script.ts: "...And you can script it in JavaScript, or drive it over a web API."
//   left: the user guide's own tutorial script (chapter 17, "Retrograde motion of Mars") typed into a window, then a curl call to the Remote Control plugin
//   right: what that script does: Mars over 250 days from 1 October 2009 (path computed by the channel from JPL's approximate orbital elements, checked against
//   JPL Horizons to under 0.01 degrees; stars from ESA Hipparcos). Chapter 17 also marks day 75 (retrograde begins) and day 160 (normal motion returns).
import { eqVec, bvRgb, planetVec, julianDay, calendar, D2R, type SkyState, type V3 } from '@ep/sky';
import { keys } from '@engine/util';
import { ASH, BONE, GOLD, ICE, EMBER, SERIF, SERIFI, MONOB, clamp, ease, lerp, TAU, rgb, font, tagText, glint } from '@ep/zlook';
import { SITES, lookAt, gnomonic, MON, pad2, type Plate } from '@ep/plate';

type C = CanvasRenderingContext2D;
const RA0 = (8 + 44 / 60 + 41 / 3600) * 15 * D2R, DE0 = (18 + 9 / 60 + 13 / 3600) * D2R; // the script's moveToRaDec("08h44m41s", "+18d09m13s")
const JD0 = julianDay(2009, 10, 1, 10, 0);
const DAYS = 250;
const CHART = { x: 818, y: 120, w: 1006, h: 700 };
const FOCAL = CHART.w / (2 * Math.tan(20 * D2R)); // the script's zoomTo(40, 1): 40 degrees across
const CODE_PX = 24, CODE_LH = 34, TERM_PX = 24;
const CODE = [
  '// Retrograde motion of Mars',
  'core.setDate("2009-10-01T10:00:00");',
  'core.moveToRaDec("08h44m41s", "+18d09m13s", 1);',
  'StelMovementMgr.zoomTo(40, 1);',
  'for (i=0; i<250; i++) {',
  '  core.setDate("+ 1 days");',
  '  core.wait(0.2);',
  '}',
];
const CURL = ['$ curl -d "id=myScript.ssc" \\', '    http://localhost:8090/api/scripts/run'];

interface Ks { t0: number; tAnd: number; tScript: number; tJs: number; tDrive: number; tApi: number; tRun: number; tEnd: number; tType: number }
function ks(P: Plate): Ks {
  const tScript = P.s('script'), tJs = P.s('javascript');
  return { t0: P.L[7]!, tAnd: P.s('andY'), tScript, tJs, tDrive: P.s('driveW'), tApi: P.s('api'), tType: tScript - 0.05, tRun: tJs + 0.7, tEnd: P.L[8]! };
}
/** the sky behind the windows (dim) */
export function scriptState(P: Plate, t: number): SkyState {
  const st = P.base(SITES.lapalma!, 2026, 12, 21, 2.0);
  st.time = t; st.sunAlt = -30; st.groundAmt = 0; st.mwGain = 1.4; st.starGain = 0.55;
  lookAt(st, eqVec(131, 18));
  st.fpx = 1000;
  return st;
}

let PATH: [number, number][] | null = null;
function path(): [number, number][] {
  if (PATH) return PATH;
  PATH = [];
  for (let d = 0; d <= DAYS; d++) PATH.push(gnomonic(planetVec('Mars', JD0 + d).v, RA0, DE0));
  return PATH;
}
interface St { gx: number; gy: number; mag: number; col: string; hip: number }
let STARS: St[] | null = null;
function stars(P: Plate): St[] {
  if (STARS) return STARS;
  const d = P.data, out: St[] = [];
  const hw = (CHART.w / 2) / FOCAL, hh = (CHART.h / 2) / FOCAL;
  for (let i = 0; i < d.n; i++) {
    if (d.mag[i]! > 6.6) break;
    const [gx, gy] = gnomonic([d.xyz[i * 3]!, d.xyz[i * 3 + 1]!, d.xyz[i * 3 + 2]!], RA0, DE0);
    if (!(Math.abs(gx) < hw && Math.abs(gy) < hh)) continue;
    const c = bvRgb(d.bv[i]!);
    const q = (v: number) => Math.round(255 * Math.pow(Math.min(1, v / 1.25), 1 / 2.2));
    out.push({ gx, gy, mag: d.mag[i]!, col: `rgb(${q(c[0])},${q(c[1])},${q(c[2])})`, hip: d.hip[i]! });
  }
  STARS = out;
  return out;
}

const NAMED = [37826, 36850, 49669, 37279, 46390]; // Pollux, Castor, Regulus, Procyon, Alphard
function frame(c: C, x: number, y: number, w: number, h: number, title: string, a: number, tint = GOLD) {
  c.save(); c.globalAlpha = a;
  c.fillStyle = 'rgba(4,8,24,0.95)'; c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill();
  c.strokeStyle = rgb(ASH, 0.6); c.lineWidth = 1.8; c.beginPath(); c.roundRect(x, y, w, h, 14); c.stroke();
  c.fillStyle = 'rgba(126,141,176,0.12)'; c.beginPath(); c.roundRect(x, y, w, 46, [14, 14, 0, 0]); c.fill();
  for (let i = 0; i < 3; i++) { c.fillStyle = i === 0 ? tint : rgb(ASH, 0.7); c.beginPath(); c.arc(x + 28 + i * 24, y + 23, 6, 0, TAU); c.fill(); }
  tagText(c, title, x + 112, y + 31, { size: 22, col: ASH, a: 1, sp: 2.4 });
  c.restore();
}
/** a line of code with a little syntax colour */
function codeLine(c: C, s: string, x: number, y: number, n: number) {
  c.save(); c.font = font(MONOB, CODE_PX); c.textBaseline = 'alphabetic';
  const cw = c.measureText('0').width;
  const re = /(\/\/.*$)|("[^"]*")|(\b(?:for|var)\b)|([A-Za-z_]\w*(?=\())|(\d+(?:\.\d+)?)|([\s\S])/g;
  let m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(s))) {
    const tok = m[0];
    const col = m[1] ? ASH : m[2] ? ICE : m[3] ? EMBER : m[4] ? GOLD : m[5] ? BONE : 'rgba(237,242,255,0.85)';
    for (const ch of tok) {
      if (i >= n) { c.restore(); return; }
      c.fillStyle = col; c.fillText(ch, x + i * cw, y); i++;
    }
  }
  c.restore();
}

export function drawScript(P: Plate, c: C, t: number) {
  const k = ks(P);
  const a = clamp((t - k.tAnd + 0.05) / 0.3);
  if (a < 0.01) return;
  // ------------------------------------------------------------ the code window
  const cx = 96, cy = 150, cw = 690, ch = 350, lh = CODE_LH;
  const slide = (1 - ease.outCubic(clamp((t - k.tAnd) / 0.45))) * 40;
  c.save(); c.translate(-slide, 0);
  frame(c, cx, cy, cw, ch, 'myScript.ssc', a);
  c.save(); c.globalAlpha = a;
  const total = CODE.reduce((s, l) => s + l.length, 0);
  const typed = clamp((t - k.tType) / (k.tRun - 0.1 - k.tType)) * total;
  let left = typed;
  CODE.forEach((l, i) => {
    const n = Math.max(0, Math.min(l.length, Math.floor(left)));
    left -= l.length;
    codeLine(c, l, cx + 28, cy + 46 + 42 + i * lh, n);
  });
  // the cursor
  if (typed < total + 40) {
    let r = typed, row = 0, col = 0;
    for (let i = 0; i < CODE.length; i++) { if (r <= CODE[i]!.length) { row = i; col = Math.floor(r); break; } r -= CODE[i]!.length; row = i; col = CODE[i]!.length; }
    c.font = font(MONOB, CODE_PX); const w = c.measureText('0').width;
    if (Math.floor(t * 2.4) % 2 === 0 || typed < total) { c.fillStyle = rgb(GOLD, 0.9); c.fillRect(cx + 28 + col * w + 2, cy + 46 + 42 + row * lh - CODE_PX * 0.85, w * 0.7, CODE_PX * 1.1); }
  }
  c.restore();
  // the run button lights when the typing ends
  const run = clamp((t - k.tRun + 0.1) / 0.25);
  if (run > 0) {
    c.save(); c.globalAlpha = a * run;
    const rx = cx + cw - 172, ry = cy + 5;
    c.fillStyle = GOLD; c.beginPath(); c.roundRect(rx, ry, 152, 36, 18); c.fill();
    c.fillStyle = '#02040C'; c.font = font(MONOB, 22); c.letterSpacing = '3px'; c.fillText('\u25B6  RUN', rx + 26, ry + 25); c.letterSpacing = '0px';
    c.restore();
  }
  tagText(c, 'THE GUIDE\u2019S OWN TUTORIAL, CHAPTER 17', cx + 4, cy - 16, { size: 22, col: ASH, a, sp: 1.2 });
  c.restore();
  // the spoken words, big: "JavaScript", then "web API" (the same slot, between the code and the terminal)
  const bigWord = (s: string, t0: number, t1: number, col: string) => {
    const u = ease.outBack(clamp((t - t0) / 0.4)) * (1 - clamp((t - t1) / 0.25));
    if (u <= 0.01) return;
    c.save(); c.globalAlpha = clamp(u * 1.6); c.translate(0, (1 - clamp(u)) * 26);
    c.font = font(SERIFI, 92); c.fillStyle = BONE; c.shadowColor = rgb(col, 0.6); c.shadowBlur = 30; c.fillText(s, cx + 4, 606);
    c.shadowBlur = 0; c.restore();
    glint(c, cx + 4 + c.measureText(s).width + 26, 548, 60, col, 0.85 * clamp(u) * (1 - clamp((t - t0 - 0.7) / 0.5)));
  };
  c.save(); c.font = font(SERIFI, 92);
  bigWord('JavaScript', k.tJs - 0.08, k.tDrive - 0.3, GOLD);
  bigWord('web API', k.tApi - 0.08, 1e9, ICE);
  c.restore();

  // ------------------------------------------------------------ the terminal
  const ty = 646, th = 150, tw = 690;
  const ta = clamp((t - (k.tDrive - 0.35)) / 0.3);
  if (ta > 0.01) {
    c.save(); c.translate(-(1 - ease.outCubic(ta)) * 40, 0);
    frame(c, cx, ty, tw, th, 'terminal', ta, ICE);
    c.save(); c.globalAlpha = ta;
    const tot = CURL[0]!.length + CURL[1]!.length;
    const typedC = clamp((t - k.tDrive) / (k.tApi - 0.1 - k.tDrive)) * tot;
    c.font = font(MONOB, TERM_PX);
    const w = c.measureText('0').width;
    let r = typedC;
    CURL.forEach((l, i) => {
      const n = Math.max(0, Math.min(l.length, Math.floor(r)));
      r -= l.length;
      const s = l.slice(0, n);
      // the path /api/ and the port glow when the word "API" is said
      const hot = clamp((t - k.tApi + 0.05) / 0.2) * (1 - clamp((t - k.tApi - 0.7) / 0.4));
      c.fillStyle = ICE; c.fillText(s, cx + 28, ty + 46 + 40 + i * 36);
      if (i === 1 && n >= l.length && hot > 0) {
        const at = l.indexOf('localhost');
        c.fillStyle = rgb(GOLD, 0.95 * hot); c.fillText(l.slice(at, l.indexOf('/scripts')), cx + 28 + at * w, ty + 46 + 40 + 36);
      }
    });
    if (typedC < tot + 30 && Math.floor(t * 2.4) % 2 === 0) {
      let rr = typedC, row = 0, col = 0;
      for (let i = 0; i < CURL.length; i++) { if (rr <= CURL[i]!.length) { row = i; col = Math.floor(rr); break; } rr -= CURL[i]!.length; row = i; col = CURL[i]!.length; }
      c.fillStyle = rgb(ICE, 0.9); c.fillRect(cx + 28 + col * w + 2, ty + 46 + 40 + row * 36 - 21, w * 0.7, 27);
    }
    c.restore();
    const api = clamp((t - k.tApi + 0.1) / 0.3);
    tagText(c, 'REMOTE CONTROL PLUGIN  \u00B7  PORT 8090', cx + 4, ty + th + 36, { size: 22, col: GOLD, a: ta * (0.5 + 0.5 * api), sp: 1.6 });
    c.restore();
  }

  // ------------------------------------------------------------ the chart: Mars for 250 days
  const pa = clamp((t - (k.tAnd + 0.1)) / 0.35);
  if (pa > 0.01) {
    c.save(); c.globalAlpha = pa; c.translate((1 - ease.outCubic(pa)) * 46, 0);
    const { x, y, w, h } = CHART, mx = x + w / 2, my = y + h / 2;
    c.fillStyle = 'rgba(3,6,20,0.96)'; c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill();
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, 14); c.clip();
    const sx = (gx: number) => mx + gx * FOCAL, sy = (gy: number) => my - gy * FOCAL;
    // the equatorial grid: declination every 5 degrees, right ascension every hour
    c.lineWidth = 1; c.strokeStyle = rgb(ASH, 0.2); c.fillStyle = rgb(ASH, 0.7);
    for (let dec = 5; dec <= 35; dec += 5) {
      c.beginPath();
      for (let i = 0; i <= 64; i++) { const [gx, gy] = gnomonic(eqVec(RA0 / D2R + (i / 64 - 0.5) * 70, dec), RA0, DE0); if (i === 0) c.moveTo(sx(gx), sy(gy)); else c.lineTo(sx(gx), sy(gy)); }
      c.stroke();
    }
    for (let ra = 90; ra <= 165; ra += 15) {
      c.beginPath();
      for (let i = 0; i <= 40; i++) { const [gx, gy] = gnomonic(eqVec(ra, 2 + i), RA0, DE0); if (i === 0) c.moveTo(sx(gx), sy(gy)); else c.lineTo(sx(gx), sy(gy)); }
      c.stroke();
    }
    c.font = font(MONOB, 18); c.letterSpacing = '1.5px';
    for (let dec = 10; dec <= 30; dec += 10) { const [gx, gy] = gnomonic(eqVec(RA0 / D2R - 19, dec), RA0, DE0); c.globalAlpha = pa * 0.8; c.fillText(`+${dec}\u00B0`, sx(gx) - 14, sy(gy) - 6); }
    for (let ra = 105; ra <= 150; ra += 15) { const [gx, gy] = gnomonic(eqVec(ra, DE0 / D2R - 12.5), RA0, DE0); c.globalAlpha = pa * 0.8; c.fillText(`${ra / 15}h`, sx(gx) + 4, sy(gy) - 4); }
    c.letterSpacing = '0px';
    for (const s of stars(P)) {
      const r = clamp(0.7 + 0.5 * (6.6 - s.mag), 0.8, 3.8);
      c.fillStyle = s.col; c.globalAlpha = pa * clamp(0.6 + 0.12 * (6.6 - s.mag), 0.6, 1);
      if (r < 1.2) c.fillRect(sx(s.gx) - r, sy(s.gy) - r, 2 * r, 2 * r); else { c.beginPath(); c.arc(sx(s.gx), sy(s.gy), r, 0, TAU); c.fill(); }
    }
    c.globalAlpha = pa;
    for (const s of stars(P)) {
      if (!NAMED.includes(s.hip)) continue;
      glint(c, sx(s.gx), sy(s.gy), 26, BONE, 0.8 * pa);
      tagText(c, (P.data.meta.names[String(s.hip)] ?? '').toUpperCase(), sx(s.gx) + 14, sy(s.gy) + 28, { size: 22, col: ASH, a: 0.95 * pa, sp: 2 });
    }
    // Mars: the run holds for a moment at day 75 and day 160 (the guide's two marks) so the loop is read
    const T75 = k.tRun + 0.8, T160 = k.tRun + 1.85;
    const day = keys(t, [[k.tRun, 0], [T75, 75], [T75 + 0.3, 75], [T160, 160], [T160 + 0.3, 160], [k.tEnd - 0.2, DAYS]]), di = Math.floor(day), df = day - di;
    const p = path();
    const pos = (d: number): [number, number] => { const i = Math.floor(d), f = d - i, a0 = p[Math.min(DAYS, i)]!, a1 = p[Math.min(DAYS, i + 1)]!; return [lerp(a0[0], a1[0], f), lerp(a0[1], a1[1], f)]; };
    c.lineWidth = 3.4; c.lineCap = 'round'; c.lineJoin = 'round';
    // direct motion in gold, the retrograde days (75 to 160, the guide's own marks) in ember
    const seg = (from: number, to: number, col: string) => {
      if (to <= from) return;
      c.strokeStyle = rgb(col, 0.97); c.shadowColor = rgb(col, 0.6); c.shadowBlur = 8;
      c.beginPath(); c.moveTo(sx(p[from]![0]), sy(p[from]![1]));
      for (let d = from + 1; d <= Math.min(to, di); d++) c.lineTo(sx(p[d]![0]), sy(p[d]![1]));
      if (to > di) { const q = pos(Math.min(DAYS, di + df)); c.lineTo(sx(q[0]), sy(q[1])); }
      c.stroke(); c.shadowBlur = 0;
    };
    seg(0, Math.min(75, di + 1), GOLD);
    if (day > 75) seg(75, Math.min(160, di + 1), EMBER);
    if (day > 160) seg(160, DAYS, GOLD);
    const cur = pos(Math.min(DAYS, di + df));
    // a dot every 10 days
    for (let d = 0; d <= di; d += 10) { c.fillStyle = BONE; c.beginPath(); c.arc(sx(p[d]![0]), sy(p[d]![1]), 2.8, 0, TAU); c.fill(); }
    // the guide's two labels (day 75 and day 160), popping when the run gets there
    const lab = (d: number, tReach: number, text: string, tx: number, ty: number, align: CanvasTextAlign) => {
      const u = ease.outCubic(clamp((t - tReach) / 0.35));
      if (u <= 0) return;
      const q = p[d]!, wTxt = text.length * (TERM_PX * 0.6 + 1.8);
      c.save(); c.globalAlpha = pa * u;
      c.strokeStyle = rgb(ASH, 0.85); c.lineWidth = 1.6; c.beginPath(); c.moveTo(sx(q[0]), sy(q[1])); c.lineTo(tx + (align === 'left' ? wTxt / 2 : -wTxt / 2), ty - 30); c.stroke();
      c.strokeStyle = rgb(EMBER, 0.95); c.lineWidth = 2.4; c.beginPath(); c.arc(sx(q[0]), sy(q[1]), 9 + 8 * (1 - u), 0, TAU); c.stroke();
      tagText(c, text, tx, ty, { size: 24, col: BONE, a: 1, align, sp: 1.8 });
      c.restore();
    };
    lab(75, T75, 'DAY 75: RETROGRADE MOTION BEGINS', x + 36, y + 196, 'left');
    lab(160, T160, 'DAY 160: NORMAL MOTION RETURNS', x + w - 36, y + 128, 'right');
    // Mars itself
    const g = c.createRadialGradient(sx(cur[0]), sy(cur[1]), 0, sx(cur[0]), sy(cur[1]), 26);
    g.addColorStop(0, rgb(EMBER, 0.9)); g.addColorStop(1, rgb(EMBER, 0));
    c.fillStyle = g; c.beginPath(); c.arc(sx(cur[0]), sy(cur[1]), 26, 0, TAU); c.fill();
    c.fillStyle = '#FF9A66'; c.beginPath(); c.arc(sx(cur[0]), sy(cur[1]), 7.5, 0, TAU); c.fill();
    tagText(c, 'MARS', sx(cur[0]) + 16, sy(cur[1]) - 16, { size: 22, col: EMBER, a: 1, sp: 3 });
    c.restore();
    c.strokeStyle = rgb(ASH, 0.6); c.lineWidth = 1.8; c.beginPath(); c.roundRect(x, y, w, h, 14); c.stroke();
    // the counter
    const jd = JD0 + Math.floor(day), [yy, mm, dd] = calendar(jd);
    c.fillStyle = BONE; c.font = font(SERIF, 72); c.fillText(`DAY ${Math.floor(day)}`, x + 30, y + 90);
    tagText(c, `${pad2(dd)} ${MON[mm - 1]} ${yy}  \u00B7  10:00 UT`, x + 34, y + 128, { size: 22, col: GOLD, sp: 3 });
    tagText(c, 'N \u2191   E \u2190   FOV 40\u00B0', x + w - 24, y + 44, { size: 20, col: ASH, a: 0.9, align: 'right', sp: 2.4 });
    tagText(c, 'MARS FOR 250 DAYS FROM 1 OCT 2009', x + 4, y - 16, { size: 22, col: ASH, sp: 1.6 });
    tagText(c, 'PATH: JPL ELEMENTS, CHANNEL\u2019S MATH  \u00B7  DAY MARKS: THE GUIDE\u2019S SCRIPT', x + 4, y + h + 36, { size: 22, col: ASH, a: 0.95, sp: 1 });
    c.restore();
  }
}
