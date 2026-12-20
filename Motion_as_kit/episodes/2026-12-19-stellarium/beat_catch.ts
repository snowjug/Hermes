// beat_catch.ts: "The catch? The Windows installer is about 490 megabytes, and its own guide warns it's not for planning spacecraft missions. Dates far from now only work
//   for drifting stars and Earth's wobble. Ask for the Moon that far out, and the guide calls it nonsense."   (66.3 -> 83.7; the whole beat sits in a red night-vision wash)
//   A  "The catch?"   B  the installer (GitHub release assets, bytes as listed)   C  the guide's Appendix F quote and a stamp   D  what the date range is good for (guide F.1, Table F.1)
//   E  the Moon at -180,000: the guide's own example ("a highly elongated orbit beyond Jupiter ... more than 10% the speed of light. This is obvious nonsense")
import { eqVec, type SkyState } from '@ep/sky';
import * as THREE from 'three';
import type { Compositor } from '@engine/gl';
import { ASH, BONE, GOLD, EMBER, RED, ICE, SERIFI, SERIF, MONOB, clamp, ease, lerp, TAU, rgb, font, tagText, glint, measure } from '@ep/zlook';
import { SITES, lookAt, hash, fmtInt, type Plate } from '@ep/plate';

type C = CanvasRenderingContext2D;
export const CATCH_TINT: [number, number, number] = [1.0, 0.2, 0.15];
let WHITE: THREE.DataTexture | null = null;
/** the red night-vision wash: everything drawn so far in `out` is multiplied by a deep red */
export function redWash(renderer: THREE.WebGLRenderer, comp: Compositor, out: THREE.WebGLRenderTarget) {
  if (!WHITE) { WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); WHITE.needsUpdate = true; }
  comp.draw(renderer, WHITE, out, { mode: 'multiply', tint: CATCH_TINT, premult: false });
}

interface Ks { t0: number; tCatch: number; tWin: number; tInst: number; tN: number; tMB: number; tGuide: number; tWarns: number; tNot: number; tMiss: number; tDates: number; tOnly: number; tStars: number; tWobble: number; tAsk: number; tMoon: number; tFarM: number; tCalls: number; tNon: number; tEnd: number }
function ks(P: Plate): Ks {
  return {
    t0: P.L[8]!, tCatch: P.s('catch'), tWin: P.s('windows'), tInst: P.s('installer'), tN: P.s('n490'), tMB: P.s('megabytes'), tGuide: P.s('guideA'), tWarns: P.s('warns'), tNot: P.s('notW'), tMiss: P.s('missions'),
    tDates: P.s('dates'), tOnly: P.s('only'), tStars: P.s('drifting'), tWobble: P.s('earthW'), tAsk: P.s('ask'), tMoon: P.s('moon'), tFarM: P.s('farM'), tCalls: P.s('calls'), tNon: P.s('nonsense'), tEnd: P.L[9]!,
  };
}
export function catchState(P: Plate, t: number): SkyState {
  const st = P.base(SITES.lapalma!, 2026, 12, 21, 2.5);
  st.time = t; st.sunAlt = -30; st.groundAmt = 0; st.mwGain = 1.6; st.starGain = 0.9;
  lookAt(st, eqVec(110, 20));
  st.yaw += 1.6 * (t - P.L[8]!);                       // the sky behind the cards turns slowly (the wobble the chart talks about)
  st.fpx = 1000;
  return st;
}

const u = (t: number, t0: number, d: number) => clamp((t - t0) / d);
/** a rubber stamp: a ruled box and bold caps, a few ink dropouts */
function stamp(c: C, s: string, cx: number, cy: number, rot: number, k: number, col = RED, size = 54) {
  if (k <= 0) return;
  const pop = ease.outBack(clamp(k)), w = measure(s, MONOB, size, size * 0.12) + 70, h = size * 1.9;
  c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(1.6 - 0.6 * pop, 1.6 - 0.6 * pop); c.globalAlpha = clamp(k * 3) * 0.95;
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 9;
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 12); c.stroke();
  c.lineWidth = 3; c.beginPath(); c.roundRect(-w / 2 + 13, -h / 2 + 13, w - 26, h - 26, 6); c.stroke();
  c.font = font(MONOB, size); c.letterSpacing = `${size * 0.12}px`; c.textBaseline = 'middle'; c.textAlign = 'center';
  c.fillText(s, 0, 4);
  c.fillStyle = 'rgba(10,3,7,0.9)';
  for (let i = 0; i < 70; i++) { c.globalAlpha = 0.5 + 0.5 * hash(i * 3.1); c.beginPath(); c.arc((hash(i * 1.7) - 0.5) * (w + 20), (hash(i * 2.9 + 4) - 0.5) * (h + 20), 1 + 2.4 * hash(i * 5.3), 0, TAU); c.fill(); }
  c.restore();
}
/** a typed string: the first n characters of s */
function typed(s: string, t: number, t0: number, cps: number) { return s.slice(0, Math.max(0, Math.min(s.length, Math.floor((t - t0) * cps)))); }

// ------------------------------------------------------------------------------------------------ A  the catch
function sceneA(P: Plate, c: C, t: number, k: Ks) {
  const out = 1 - u(t, k.tWin - 0.15, 0.2);
  const a = out * u(t, k.t0, 0.12);
  if (a < 0.01) return;
  const pop = ease.outBack(u(t, k.t0, 0.32));
  c.save(); c.globalAlpha = a; c.translate(960, 500); c.scale(0.86 + 0.14 * pop, 0.86 + 0.14 * pop);
  c.font = font(SERIFI, 230); c.textAlign = 'center'; c.fillStyle = BONE; c.shadowColor = rgb(RED, 0.85); c.shadowBlur = 60;
  c.fillText('The catch?', 0, 0); c.shadowBlur = 0;
  c.restore();
  c.save(); c.globalAlpha = a;
  const L = u(t, k.t0 + 0.1, 0.5);
  c.strokeStyle = rgb(RED, 0.95); c.lineWidth = 4; c.beginPath(); c.moveTo(960 - 520 * L, 560); c.lineTo(960 + 520 * L, 560); c.stroke();
  tagText(c, 'THE HONEST PART', 960, 630, { size: 22, col: EMBER, a: u(t, k.t0 + 0.4, 0.3), align: 'center', sp: 8 });
  c.restore();
  glint(c, 1480, 380, 90, EMBER, 0.9 * a * u(t, k.tCatch + 0.2, 0.2) * (1 - u(t, k.tCatch + 0.6, 0.35)));
}

// ------------------------------------------------------------------------------------------------ B  the installer
const FILES: [string, string, number][] = [['ARM64 \u00B7 QT6', 'stellarium-26.3-qt6-arm64.exe', 457224640], ['X64 \u00B7 QT6', 'stellarium-26.3-qt6-win64.exe', 489006448], ['X64 \u00B7 QT5', 'stellarium-26.3-qt5-win64.exe', 501891176]];
function sceneB(P: Plate, c: C, t: number, k: Ks) {
  const tIn = k.tWin - 0.15, tOut = k.tGuide - 0.42;
  const a = u(t, tIn, 0.3) * (1 - u(t, tOut, 0.15));
  if (a < 0.01) return;
  c.save(); c.globalAlpha = a; c.translate((1 - ease.outCubic(u(t, tIn, 0.4))) * -50, 0);
  const x = 96, y = 190, w = 880, h = 520;
  c.fillStyle = 'rgba(14,4,8,0.93)'; c.beginPath(); c.roundRect(x, y, w, h, 16); c.fill();
  c.strokeStyle = rgb(EMBER, 0.65); c.lineWidth = 2; c.beginPath(); c.roundRect(x, y, w, h, 16); c.stroke();
  tagText(c, 'WINDOWS  \u00B7  GITHUB RELEASE V26.3', x + 36, y + 58, { size: 22, col: ASH, sp: 3 });
  // the icon: a box with an arrow into a tray
  const ix = x + 36, iy = y + 100;
  c.strokeStyle = BONE; c.lineWidth = 5; c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath(); c.roundRect(ix, iy, 120, 120, 16); c.stroke();
  c.beginPath(); c.moveTo(ix + 60, iy + 26); c.lineTo(ix + 60, iy + 74); c.moveTo(ix + 38, iy + 54); c.lineTo(ix + 60, iy + 76); c.lineTo(ix + 82, iy + 54); c.moveTo(ix + 32, iy + 96); c.lineTo(ix + 88, iy + 96); c.stroke();
  c.font = font(MONOB, 33); c.fillStyle = BONE; c.fillText(typed('stellarium-26.3-qt6-win64.exe', t, k.tInst - 0.1, 42), x + 180, y + 160);
  tagText(c, 'THE WINDOWS X64 (QT6) INSTALLER', x + 182, y + 200, { size: 22, col: EMBER, a: u(t, k.tInst + 0.4, 0.3), sp: 3 });
  // the counter: it runs while the name types and lands on "490", with a short ember pulse
  const cu = u(t, k.tInst + 0.2, 1.3), n = ease.outExpo(cu) * 489006448;
  const mb = n / 1e6, pulse = Math.sin(Math.PI * u(t, k.tInst + 1.0, 0.5));
  c.save(); c.shadowColor = rgb(EMBER, 0.95); c.shadowBlur = 46 * pulse;
  c.fillStyle = BONE; c.font = font(SERIF, 200); c.fillText(String(Math.floor(mb)), x + 36, y + 410);
  c.restore();
  const wnum = measure(String(Math.floor(mb)), SERIF, 200);
  c.font = font(MONOB, 54); c.fillStyle = EMBER; c.fillText('MB', x + 36 + wnum + 18, y + 410);
  tagText(c, `${fmtInt(n)} BYTES`, x + 40, y + 452, { size: 22, col: ASH, sp: 3 });
  // the bar
  c.fillStyle = 'rgba(255,255,255,0.08)'; c.beginPath(); c.roundRect(x + 36, y + 480, w - 72, 16, 8); c.fill();
  c.fillStyle = EMBER; c.beginPath(); c.roundRect(x + 36, y + 480, (w - 72) * (n / 489006448), 16, 8); c.fill();
  c.restore();
  // the three Windows builds
  const bx = 1040, bw = 780, ba = a * u(t, k.tN + 0.3, 0.4);
  if (ba > 0.01) {
    c.save(); c.globalAlpha = ba;
    tagText(c, 'ALL THREE WINDOWS INSTALLERS', bx, 250, { size: 22, col: ASH, sp: 3 });
    FILES.forEach(([lab, name, size], i) => {
      const yy = 300 + i * 120, hot = i === 1;
      const g = ease.outCubic(u(t, k.tN + 0.4 + i * 0.12, 0.5));
      tagText(c, lab, bx, yy + 4, { size: 22, col: hot ? EMBER : ASH, sp: 3 });
      c.fillStyle = 'rgba(255,255,255,0.07)'; c.beginPath(); c.roundRect(bx, yy + 20, bw, 34, 8); c.fill();
      c.fillStyle = hot ? EMBER : 'rgba(255,170,150,0.55)'; c.beginPath(); c.roundRect(bx, yy + 20, bw * (size / 520e6) * g, 34, 8); c.fill();
      c.font = font(MONOB, 26); c.fillStyle = BONE; c.fillText(`${Math.round(size / 1e6)} MB`, bx + 16 + bw * (size / 520e6) * g, yy + 47);
      tagText(c, name, bx, yy + 86, { size: 22, col: ASH, a: 0.9, sp: 1 });
    });
    tagText(c, 'SIZES IN BYTES FROM THE V26.3 RELEASE, 19 DEC 2026', bx, 690, { size: 22, col: ASH, a: 0.95, sp: 1 });
    tagText(c, '1 MB = 1,000,000 BYTES. THE RELEASE PAGE SHOWS', bx, 722, { size: 22, col: ASH, a: 0.95, sp: 1 });
    tagText(c, 'THE SAME FILES IN MiB: 436 / 466 / 479 MB', bx, 754, { size: 22, col: ASH, a: 0.95, sp: 1 });
    c.restore();
  }
}

// ------------------------------------------------------------------------------------------------ C  the guide's warning
const QUOTE: [string, number][] = [['Stellarium does not compute these effects, and is', 0], ['definitely not usable for detailed planning', 1], ['of your spacecraft missions to the planets.', 1]];
function sceneC(P: Plate, c: C, t: number, k: Ks) {
  const tIn = k.tGuide - 0.22, tOut = k.tDates - 0.32;
  const a = u(t, tIn, 0.3) * (1 - u(t, tOut, 0.15));
  if (a < 0.01) return;
  c.save(); c.globalAlpha = a;
  const x = 200, y = 230, w = 1520, h = 470;
  const slide = (1 - ease.outCubic(u(t, tIn, 0.45))) * 40;
  c.translate(0, slide);
  c.fillStyle = 'rgba(14,4,8,0.94)'; c.beginPath(); c.roundRect(x, y, w, h, 16); c.fill();
  c.fillStyle = RED; c.fillRect(x, y + 20, 8, h - 40);
  tagText(c, 'STELLARIUM USER GUIDE  \u00B7  APPENDIX F: ACCURACY', x + 52, y + 64, { size: 22, col: EMBER, sp: 3.6 });
  c.font = font(SERIFI, 62);
  const lh = 96;
  // the marker: it wipes over "definitely not usable ... missions" as the words are said
  const total = measure(QUOTE[1]![0], SERIFI, 62) + measure('of your spacecraft missions', SERIFI, 62);
  const mk = u(t, k.tNot - 0.25, k.tMiss + 0.25 - (k.tNot - 0.25)) * total;
  const w1 = measure(QUOTE[1]![0], SERIFI, 62);
  c.fillStyle = rgb(RED, 0.5);
  c.fillRect(x + 52, y + 140 + lh - 52, Math.min(mk, w1), 70);
  if (mk > w1) c.fillRect(x + 52, y + 140 + 2 * lh - 52, mk - w1, 70);
  const shown = u(t, tIn + 0.15, 0.8);
  QUOTE.forEach(([s], i) => {
    const n = Math.floor(s.length * clamp(shown * 3 - i * 0.55));
    c.fillStyle = i === 0 ? rgb(BONE, 0.62) : BONE; c.fillText(s.slice(0, n), x + 52, y + 140 + i * lh);
  });
  tagText(c, 'PAGE 395  \u00B7  THE FULL SENTENCE (\u201CTHESE EFFECTS\u201D = RELATIVITY, LIGHT BENDING)', x + 52, y + h - 26, { size: 22, col: ASH, a: 0.95, sp: 1.2 });
  c.restore();
  stamp(c, 'NOT FOR SPACECRAFT PLANNING', 1260, 760, -0.07, u(t, k.tNot - 0.05, 0.2) * a, RED, 46);
}

// ------------------------------------------------------------------------------------------------ D  what the date range is good for
const Y0 = -200000, Y1 = 200000;
const ROWS: { lab: string; sub: string; from: number; to: number; star?: boolean }[] = [
  { lab: 'STARS DRIFTING', sub: 'PROPER MOTION', from: Y0, to: Y1, star: true },
  { lab: 'EARTH\u2019S AXIS WOBBLING', sub: 'PRECESSION', from: Y0, to: Y1, star: true },
  { lab: 'MERCURY \u00B7 VENUS \u00B7 MARS', sub: '1 ARC-SECOND: 2000 BC \u2192 6000 AD', from: -1999, to: 6000 },
  { lab: 'JUPITER \u00B7 SATURN', sub: '1 ARC-SECOND: 0 \u2192 4000 AD', from: 0, to: 4000 },
  { lab: 'URANUS \u00B7 NEPTUNE', sub: '1 ARC-SECOND: 4000 BC \u2192 8000 AD', from: -3999, to: 8000 },
];
function sceneD(P: Plate, c: C, t: number, k: Ks) {
  const tIn = k.tDates - 0.18, tOut = k.tAsk - 0.32;
  const a = u(t, tIn, 0.25) * (1 - u(t, tOut, 0.15));
  if (a < 0.01) return;
  c.save(); c.globalAlpha = a;
  const x0 = 220, x1 = 1760, X = (yr: number) => lerp(x0, x1, (yr - Y0) / (Y1 - Y0));
  tagText(c, 'WHAT THE \u2212200,000 \u2026 +200,000 YEAR RANGE IS GOOD FOR', 96, 150, { size: 26, col: BONE, sp: 3.6 });
  tagText(c, 'THE GUIDE, APPENDIX F: F.1 DATE RANGE AND TABLE F.1', 96, 188, { size: 22, col: ASH, a: 0.95, sp: 2 });
  const yA = 770;
  // the axis is complete in the first half second: line, five ticks, the labels and the two far ends
  const ax = ease.outCubic(u(t, tIn, 0.5));
  c.strokeStyle = rgb(ASH, 0.9); c.lineWidth = 2; c.beginPath(); c.moveTo(x0, yA); c.lineTo(lerp(x0, x1, ax), yA); c.stroke();
  for (const yr of [-200000, -100000, 0, 100000, 200000]) {
    const xx = X(yr), reach = (xx - x0) / (x1 - x0);
    if (reach > ax) continue;
    c.strokeStyle = rgb(ASH, 0.8); c.lineWidth = 2; c.beginPath(); c.moveTo(xx, yA - 8); c.lineTo(xx, yA + 8); c.stroke();
    c.strokeStyle = rgb(ASH, 0.16); c.lineWidth = 1; c.beginPath(); c.moveTo(xx, 230); c.lineTo(xx, yA - 8); c.stroke();
    tagText(c, yr === 0 ? 'TODAY' : `${yr < 0 ? '\u2212' : '+'}${fmtInt(Math.abs(yr))}`, xx, yA + 42, { size: 22, col: yr === 0 ? GOLD : ASH, align: 'center', sp: 2 });
  }
  const pulse = 0.55 + 0.45 * Math.max(0, Math.sin((t - k.tOnly) * 7)) * u(t, k.tOnly, 0.2) * (1 - u(t, k.tStars, 0.2));
  tagText(c, 'FAR FROM NOW', x0, yA + 88, { size: 22, col: EMBER, a: u(t, tIn + 0.2, 0.3) * pulse, sp: 3 });
  tagText(c, 'FAR FROM NOW', x1, yA + 88, { size: 22, col: EMBER, a: u(t, tIn + 0.2, 0.3) * pulse, align: 'right', sp: 3 });
  // the rows: every rail comes with its label; the planets' slivers pop on "Dates far from now", the gold bars sweep on "drifting stars" and "Earth's wobble"
  ROWS.forEach((r, i) => {
    const yy = 270 + i * 100;
    const lab = ease.outCubic(u(t, tIn + 0.25 + i * 0.1, 0.35));
    const t0 = r.star ? (i === 0 ? k.tStars - 0.05 : k.tWobble - 0.12) : k.tDates + 0.45 + (i - 2) * 0.17;
    const g = ease.outCubic(u(t, t0, r.star ? 0.8 : 0.35));
    tagText(c, r.lab, x0, yy - 14, { size: 28, col: r.star ? BONE : EMBER, a: lab, sp: 2.8 });
    tagText(c, r.sub, x1, yy - 14, { size: 22, col: ASH, a: lab * 0.95, sp: 2, align: 'right' });
    c.fillStyle = `rgba(255,255,255,${0.05 * lab})`; c.beginPath(); c.roundRect(x0, yy, x1 - x0, 26, 6); c.fill();
    if (r.star) {
      if (g > 0.01) { c.fillStyle = GOLD; c.shadowColor = rgb(GOLD, 0.6); c.shadowBlur = 14; c.beginPath(); c.roundRect(x0, yy, (x1 - x0) * g, 26, 6); c.fill(); c.shadowBlur = 0; }
    } else {
      const bx = X(r.from), bw = Math.max(8, X(r.to) - X(r.from));
      if (g > 0.01) { c.fillStyle = EMBER; c.shadowColor = rgb(RED, 0.9); c.shadowBlur = 16; c.fillRect(bx, yy - 6, bw, 38 * g + 0.1); c.shadowBlur = 0; }
    }
  });
  const q = u(t, k.tDates + 0.9, 0.4);
  tagText(c, 'THE PLANETS: A SLIVER OF THE RANGE', X(6000) + 44, 270 + 2 * 100 + 22, { size: 24, col: EMBER, a: q, sp: 2.6 });
  c.restore();
}

// ------------------------------------------------------------------------------------------------ E  the Moon at -180,000
const AU = { moon: 0.00257, jupiter: 5.2 };
/** the absurd orbit: an ellipse with Earth at one focus, from 0.05 AU out to 7 AU (beyond Jupiter's ring), in AU with Earth at the origin; ang 0 at periapsis */
function absurd(ang: number): [number, number] {
  const rp = 0.05, ra = 7.0, a = (rp + ra) / 2, e = (ra - rp) / (ra + rp), p = a * (1 - e * e);
  const r = p / (1 + e * Math.cos(ang));
  return [-r * Math.cos(ang), r * Math.sin(ang)];
}
function sceneE(P: Plate, c: C, t: number, k: Ks) {
  const tIn = k.tAsk - 0.14;
  const a = u(t, tIn, 0.3);
  if (a < 0.01) return;
  c.save(); c.globalAlpha = a;
  // the zoom: from the Moon's real orbit (about 0.0026 AU across) out to Jupiter's ring
  const z = ease.inOutCubic(u(t, k.tFarM - 0.35, 1.9));
  const scale = Math.exp(lerp(Math.log(26000), Math.log(80), z));       // px per AU
  const cxAU = lerp(1, 1.4, z);                                         // view centre, AU from the Sun along +x (Earth at +1)
  const cx = 1260, cy = 520;
  const S = (ax: number, ay: number): [number, number] => [cx + (ax - (cxAU - 1)) * scale, cy - ay * scale];   // Earth-centred AU -> px
  const [ex, ey] = S(0, 0);
  // rings: Moon's orbit today, Earth's distance from the Sun, Jupiter's orbit (centred on the Sun at -1 AU from Earth)
  const ring = (rx: number, ry: number, r: number, col: string, al: number, lw = 2) => { if (r * scale < 3) return; c.strokeStyle = rgb(col, al); c.lineWidth = lw; c.beginPath(); c.arc(rx, ry, r * scale, 0, TAU); c.stroke(); };
  const [sx, sy] = S(-1, 0);
  const near = 1 - u(t, k.tFarM + 0.15, 1.0);
  ring(ex, ey, AU.moon, ICE, 0.95 * near + 0.0, 2);
  ring(sx, sy, 1, ASH, 0.55 * u(t, k.tFarM, 0.8), 1.8);
  ring(sx, sy, AU.jupiter, ASH, 0.7 * u(t, k.tFarM + 0.2, 0.8), 2);
  // the Sun, Earth and the Moon
  const sunA = u(t, k.tFarM + 0.3, 0.8);
  if (sunA > 0.01) {
    c.globalAlpha = a * sunA; c.fillStyle = GOLD; c.shadowColor = rgb(GOLD, 0.9); c.shadowBlur = 24; c.beginPath(); c.arc(sx, sy, 9, 0, TAU); c.fill(); c.shadowBlur = 0; c.globalAlpha = a;
    tagText(c, 'SUN', sx, sy + 38, { size: 22, col: GOLD, align: 'center', sp: 3, a: sunA });
    tagText(c, 'JUPITER\u2019S ORBIT', sx, sy - AU.jupiter * scale - 16, { size: 22, col: ASH, align: 'center', sp: 3, a: sunA });
  }
  c.fillStyle = '#5FA8FF'; c.shadowColor = '#5FA8FF'; c.shadowBlur = 14; c.beginPath(); c.arc(ex, ey, 8, 0, TAU); c.fill(); c.shadowBlur = 0;
  tagText(c, 'EARTH', ex + 14, ey + 36, { size: 22, col: '#9CC8FF', sp: 3 });
  // the Moon: first on its real orbit, then on the absurd one
  const swing = u(t, k.tFarM - 0.1, 1.2);
  let mx: number, my: number;
  if (swing <= 0) { const an = (t - k.tAsk) * 2.6; mx = ex + Math.cos(an) * AU.moon * scale; my = ey - Math.sin(an) * AU.moon * scale; }
  else {
    // the absurd path is drawn as the Moon flies along it
    const ang = ease.inCubic(swing) * (Math.PI - 0.03) + 0.001;
    c.strokeStyle = rgb(RED, 0.95); c.lineWidth = 3; c.shadowColor = rgb(RED, 0.9); c.shadowBlur = 12; c.beginPath();
    for (let i = 0; i <= 140; i++) { const an = (i / 140) * ang, [qx, qy] = absurd(an), [px, py] = S(qx, qy); if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); }
    c.stroke(); c.shadowBlur = 0;
    const [qx, qy] = absurd(ang); [mx, my] = S(qx, qy);
  }
  c.fillStyle = BONE; c.shadowColor = BONE; c.shadowBlur = 12; c.beginPath(); c.arc(mx, my, 9, 0, TAU); c.fill(); c.shadowBlur = 0;
  if (mx > 1700) tagText(c, 'MOON', mx - 16, my - 18, { size: 22, col: BONE, sp: 3, align: 'right' }); else tagText(c, 'MOON', mx + 16, my - 16, { size: 22, col: BONE, sp: 3 });
  const beyond = u(t, k.tFarM + 1.1, 0.4);
  if (beyond > 0 && swing >= 1) tagText(c, 'BEYOND JUPITER', Math.min(mx - 40, 1700), my - 64, { size: 22, col: RED, a: beyond, sp: 3, align: 'center' });
  c.restore();
  // the left column
  c.save(); c.globalAlpha = a;
  tagText(c, 'THE MOON  \u00B7  DATE: \u2212180,000', 96, 200, { size: 22, col: ASH, sp: 3.4 });
  c.font = font(SERIFI, 70); c.fillStyle = BONE;
  const w1 = u(t, k.tFarM - 0.1, 0.6);
  c.globalAlpha = a * u(t, k.tAsk + 0.1, 0.4);
  c.fillText('Ask for the Moon', 96, 320); c.fillText('in the year \u2212180,000.', 96, 400);
  c.globalAlpha = a * w1;
  tagText(c, '\u201CA HIGHLY ELONGATED ORBIT BEYOND JUPITER\u201D', 96, 476, { size: 22, col: EMBER, sp: 1.2 });
  tagText(c, '\u201CAT UP TO MORE THAN 10% THE SPEED OF LIGHT\u201D', 96, 512, { size: 22, col: EMBER, sp: 1.2 });
  tagText(c, 'GUIDE, F.1  \u00B7  THE PICTURE IS A SCHEMATIC', 96, 556, { size: 22, col: ASH, a: 0.95, sp: 1.2 });
  c.restore();
  stamp(c, 'OBVIOUS NONSENSE', 520, 730, -0.06, u(t, k.tNon - 0.05, 0.22), RED, 54);
}

export function drawCatch(P: Plate, c: C, t: number) {
  const k = ks(P);
  sceneA(P, c, t, k);
  sceneB(P, c, t, k);
  sceneC(P, c, t, k);
  sceneD(P, c, t, k);
  sceneE(P, c, t, k);
}
