// The screen panel's contents, drawn for a Short (TV screen 856x482, cards 860x540): the stock home with sponsored content and the
// cards are ILLUSTRATIONS; Free My TV's screens follow the project's README and screenshots with our own abstract art and generic app
// tiles (no brand logos, no real posters). Every function draws one state from its arguments.
import { font, F, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';

export type C = CanvasRenderingContext2D;
export const SW = 856, SH = 482, CW = 860, CH = 540;
export const B9 = F.archivo(100, 900), B7 = F.archivo(100, 700), B5 = F.archivo(100, 500);
export const HEAD = F.archivo(75, 900);
export const INK = '#141416', CREAM = '#F3EFE6', ORANGE = '#FF6A3D', AD = '#FFD23F', ACID = '#B8F24A';

export const rr = (c: C, x: number, y: number, w: number, h: number, r: number | number[]) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
export function txt(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.letterSpacing = `${sp}px`;
  const w = measure(s, fam, size, sp);
  c.fillText(s, align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, y);
  c.letterSpacing = '0px';
  return w;
}
export const grad = (c: C, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
};
/** txt() shrunk when needed so it is never wider than maxW */
export function fitTxt(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, maxW: number, align: CanvasTextAlign = 'left') {
  const w = measure(s, fam, size);
  return txt(c, s, x, y, w > maxW ? (size * maxW) / w : size, fam, col, align);
}

/** Our own abstract key art: a sky, a sun, hills; never a real poster. */
export function art(c: C, x: number, y: number, w: number, h: number, seed: number, r = 14, drift = 0) {
  const PAL = [['#20324f', '#5b7fb0', '#f2c38b'], ['#2b1c3e', '#8c5ab0', '#ff9a76'], ['#0f3b39', '#3e8d80', '#e7e1b0'], ['#3a1d1d', '#a6524a', '#f3cf8e'], ['#152445', '#3763a8', '#9fd8ff']];
  const p = PAL[seed % PAL.length]!;
  c.save();
  rr(c, x, y, w, h, r); c.clip();
  c.fillStyle = grad(c, x, y, x, y + h, [[0, p[0]!], [0.62, p[1]!], [1, p[2]!]]); c.fillRect(x, y, w, h);
  const sx = x + w * (0.3 + 0.4 * hash(seed, 1)) + drift * 16, sy = y + h * (0.3 + 0.18 * hash(seed, 2)), sr = Math.min(w, h) * (0.12 + 0.06 * hash(seed, 3));
  c.fillStyle = p[2]!; c.globalAlpha = 0.95; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill(); c.globalAlpha = 1;
  for (let k = 0; k < 3; k++) {
    c.fillStyle = `rgba(8,10,18,${0.26 + 0.22 * k})`;
    c.beginPath(); c.moveTo(x, y + h);
    const base = y + h * (0.62 + 0.13 * k), n = 6;
    for (let i = 0; i <= n; i++) c.lineTo(x + (w * i) / n - drift * (5 + 6 * k), base - h * 0.2 * hash(seed + i * 7, k) * (1 - 0.25 * k));
    c.lineTo(x + w, y + h); c.closePath(); c.fill();
  }
  c.restore();
}

export function icon(c: C, kind: string, x: number, y: number, s: number, col: string) {
  c.save(); c.translate(x, y); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = s * 0.13; c.lineCap = 'round'; c.lineJoin = 'round';
  if (kind === 'film') { c.beginPath(); c.moveTo(-s * 0.3, -s * 0.45); c.lineTo(s * 0.46, 0); c.lineTo(-s * 0.3, s * 0.45); c.closePath(); c.fill(); }
  else if (kind === 'series') { rr(c, -s * 0.5, -s * 0.36, s, s * 0.72, s * 0.12); c.stroke(); c.beginPath(); c.moveTo(-s * 0.22, s * 0.52); c.lineTo(s * 0.22, s * 0.52); c.stroke(); }
  else if (kind === 'music') { c.beginPath(); c.arc(-s * 0.2, s * 0.3, s * 0.18, 0, TAU); c.arc(s * 0.34, s * 0.18, s * 0.18, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-s * 0.04, s * 0.3); c.lineTo(-s * 0.04, -s * 0.38); c.lineTo(s * 0.5, -s * 0.5); c.lineTo(s * 0.5, s * 0.18); c.stroke(); }
  else if (kind === 'live') { c.beginPath(); c.arc(0, 0, s * 0.12, 0, TAU); c.fill(); for (const rad of [0.3, 0.5]) { c.beginPath(); c.arc(0, 0, s * rad, -0.9, 0.9); c.stroke(); c.beginPath(); c.arc(0, 0, s * rad, Math.PI - 0.9, Math.PI + 0.9); c.stroke(); } }
  else { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? s * 0.2 : s * 0.48; c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } c.closePath(); c.fill(); }
  c.restore();
}

export const APPS: [string, string, string, string][] = [
  ['Films', 'film', '#23262f', '#ffffff'], ['Videos', 'series', '#ffffff', '#1c1e24'], ['Music', 'music', '#ff7a45', '#ffffff'], ['Live TV', 'live', '#2f8cff', '#ffffff'],
];

/** An app tile with its icon over its name. */
export function appTile(c: C, i: number, x: number, y: number, w: number, h: number) {
  const [name, kind, bg, fg] = APPS[i]!;
  c.save();
  c.shadowColor = 'rgba(20,26,40,0.28)'; c.shadowBlur = 24; c.shadowOffsetY = 12;
  c.fillStyle = bg; rr(c, x, y, w, h, 26); c.fill();
  c.restore();
  icon(c, kind, x + w / 2, y + h * 0.34, h * 0.28, fg);
  txt(c, name, x + w / 2, y + h * 0.86, 34, B7, fg, 'center');
}

// ------------------------------------------------------------------ the stock home (BEFORE, ILLUSTRATION)
/** the stock home's idle motion repeats over the Short, so the last frame runs into the first */
let LOOP = 30;
export const setLoop = (D: number) => { LOOP = D; };
export const BANNER_H = 200;
/** The sponsored banner on its own (w x h), so it can also leap out of the screen: our own show key art. */
export function drawBanner(c: C, x: number, y: number, w: number, h: number, t: number) {
  const k = w / 812, u = t / LOOP;
  c.save(); c.translate(x, y); c.scale(k, h / BANNER_H);
  c.save(); rr(c, 0, 0, 812, BANNER_H, 20); c.clip();
  c.fillStyle = grad(c, 0, 0, 812, BANNER_H, [[0, '#1c0f33'], [0.42, '#6b1f5e'], [0.72, '#e0523f'], [1, '#ffb23c']]); c.fillRect(0, 0, 812, BANNER_H);
  // turning light rays behind the sun (12-fold, so whole steps of 30 degrees loop)
  c.save(); c.translate(610, 112); c.rotate(u * (TAU / 12) * 22);
  for (let i = 0; i < 12; i++) {
    c.rotate(TAU / 12); c.fillStyle = 'rgba(255,230,150,0.15)';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(360, -36); c.lineTo(360, 36); c.closePath(); c.fill();
  }
  c.restore();
  const sun = c.createLinearGradient(0, 40, 0, 190); sun.addColorStop(0, '#fff4cc'); sun.addColorStop(1, '#ffab3a');
  c.fillStyle = sun; c.beginPath(); c.arc(610, 116, 74, 0, TAU); c.fill();
  // ridges, and a lone figure on the nearest one
  const ridge = (col: string, base: number, amp: number, seed: number) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, BANNER_H);
    for (let i = 0; i <= 10; i++) c.lineTo(i * 81.2, base - amp * hash(seed, i));
    c.lineTo(812, BANNER_H); c.closePath(); c.fill();
  };
  ridge('rgba(64,18,66,0.85)', 176, 52, 7);
  ridge('#240a2e', 196, 30, 13);
  c.fillStyle = '#140418';
  c.beginPath(); c.moveTo(560, BANNER_H); c.quadraticCurveTo(640, 150, 724, 172); c.lineTo(812, 196); c.lineTo(812, BANNER_H); c.fill();
  c.beginPath(); c.arc(662, 126, 9, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(653, 137); c.lineTo(671, 137); c.lineTo(677, 172); c.lineTo(668, 172); c.lineTo(663, 158); c.lineTo(657, 172); c.lineTo(647, 172); c.closePath(); c.fill();
  c.restore();
  // chip, show title (a fictional teaser), buttons
  c.fillStyle = AD; rr(c, 24, 18, 262, 62, 14); c.fill();
  txt(c, 'Sponsored', 155, 63, 44, B9, '#1b1606', 'center');
  txt(c, 'NEW SERIES', 26, 130, 52, B9, '#ffffff');
  txt(c, 'Streaming now', 26, 153, 24, B7, 'rgba(255,255,255,0.88)');
  c.fillStyle = '#ffffff'; rr(c, 26, 160, 176, 42, 21); c.fill(); txt(c, 'Watch now', 114, 189, 22, B7, '#1a1220', 'center');
  c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 3; rr(c, 218, 160, 140, 42, 21); c.stroke(); txt(c, 'More info', 288, 189, 21, B7, '#ffffff', 'center');
  c.restore();
}

/** The old screen powers off like a tube: a flash, the picture collapses to a bright line, the line to a standby dot. */
export function drawPowerOff(c: C, k: number) {
  c.fillStyle = '#07080a'; c.fillRect(0, 0, SW, SH);
  const a = clamp(k / 0.35), b = clamp((k - 0.35) / 0.65);
  if (b >= 1) { c.fillStyle = 'rgba(255,106,61,0.8)'; c.beginPath(); c.arc(SW / 2, SH - 24, 6, 0, TAU); c.fill(); return; }
  const h = lerp(SH, 6, ease.outQuad(a)), w = Math.max(6, SW * (1 - ease.inCubic(b)));
  c.save(); c.shadowColor = 'rgba(190,215,255,0.9)'; c.shadowBlur = 40;
  c.fillStyle = `rgba(236,242,255,${0.45 + 0.55 * a})`;
  rr(c, (SW - w) / 2, (SH - h) / 2, w, h, Math.min(lerp(18, h / 2, a), w / 2)); c.fill();
  c.restore();
}

export interface StockOpts { banner?: boolean; dim?: number; tabs?: boolean; mark?: number }
/** The stock home: the sponsored banner, the viewer's own apps (the same tiles as AFTER), then a sponsored row cut off below.
 *  `mark` = seconds since that row is pointed out. */
export function drawStock(c: C, t: number, o: StockOpts = {}) {
  c.fillStyle = '#17181d'; c.fillRect(0, 0, SW, SH);
  // the tabs Google's help lists
  if (o.tabs !== false) {
    c.fillStyle = '#4a4d57'; c.beginPath(); c.arc(38, 29, 14, 0, TAU); c.fill();
    c.fillStyle = '#e8e9ec'; rr(c, 66, 13, 102, 32, 16); c.fill(); txt(c, 'For you', 117, 36, 20, B7, '#15161a', 'center');
    let x = 188;
    for (const s of ['Movies', 'Shows', 'Apps', 'Library']) x += txt(c, s, x, 36, 20, B5, '#a9acb5') + 28;
    for (let i = 0; i < 3; i++) { c.fillStyle = '#2a2c35'; c.beginPath(); c.arc(748 + i * 38, 29, 13, 0, TAU); c.fill(); }
  }
  if (o.banner !== false) drawBanner(c, 22, 56, 812, BANNER_H, t);
  else { c.fillStyle = '#101115'; rr(c, 22, 56, 812, BANNER_H, 20); c.fill(); }
  txt(c, 'Your apps', 26, 290, 30, B7, '#e3e4e8');
  APPS.forEach((_, i) => appTile(c, i, 26 + i * 204, 302, 192, 96));
  const q = clamp((o.mark ?? 0) / 0.25);
  txt(c, 'Sponsored', 26, 430, 28, B7, q > 0 ? AD : '#e3e4e8');
  for (let i = 0; i < 6; i++) {
    const bx = 26 + i * 140 - (((t / LOOP) * 9 * 14) % 14);
    art(c, bx, 442, 128, 72, 3 + i, 10);
    c.fillStyle = 'rgba(0,0,0,0.22)'; rr(c, bx, 442, 128, 72, 10); c.fill();
  }
  if (q > 0) {
    const s = 1.15 - 0.15 * ease.outBack(q);
    c.save(); c.translate(SW / 2, 440); c.scale(s, s); c.translate(-SW / 2, -440); c.globalAlpha = clamp(q * 3);
    c.strokeStyle = AD; c.lineWidth = 6; rr(c, 12, 402, SW - 24, 74, 16); c.stroke();
    c.restore();
  }
  if (o.dim) { c.fillStyle = `rgba(10,10,12,${0.72 * o.dim})`; c.fillRect(0, 0, SW, SH); }
}

// ------------------------------------------------------------------ Free My TV (AFTER)
const PICK_ART = [11, 4, 7];
function freeBg(c: C, night: number, t: number) {
  const day = night < 0.5;
  c.fillStyle = grad(c, 0, 0, SW, SH, day ? [[0, '#e6e9ee'], [0.55, '#d3d9e1'], [1, '#e9ecf1']] : [[0, '#181d29'], [0.55, '#0e111a'], [1, '#1a1f2c']]);
  c.fillRect(0, 0, SW, SH);
  for (const [gx, gy, gr, col] of [[220, 180, 330, 'rgba(120,170,255,0.2)'], [690, 120, 260, 'rgba(255,170,120,0.14)']] as const) {
    const g = c.createRadialGradient(gx + 20 * Math.sin(t * 0.6), gy, 10, gx, gy, gr); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, SW, SH);
  }
}
/** the top-right buttons of the project's screenshots: live TV, inputs (an HDMI plug), settings (a gear) */
function roundButtons(c: C, night: number, fg: string) {
  for (let i = 0; i < 3; i++) {
    const bx = 724 + i * 48;
    c.fillStyle = night < 0.5 ? '#f8f9fb' : '#232836'; c.beginPath(); c.arc(bx, 52, 18, 0, TAU); c.fill();
    if (i === 0) icon(c, 'live', bx, 52, 20, fg);
    else if (i === 1) {
      // a plug: cable, body and the flat tip
      c.fillStyle = fg; c.fillRect(bx - 12, 50.5, 5, 3); rr(c, bx - 7, 45, 10, 14, 3); c.fill();
      c.beginPath(); c.moveTo(bx + 3, 47); c.lineTo(bx + 11, 47); c.lineTo(bx + 11, 53); c.lineTo(bx + 8, 57); c.lineTo(bx + 3, 57); c.closePath(); c.fill();
    } else {
      c.fillStyle = fg; c.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        for (const [da, r] of [[-0.26, 8], [-0.16, 11], [0.16, 11], [0.26, 8]] as const) c.lineTo(bx + Math.cos(a + da) * r, 52 + Math.sin(a + da) * r);
      }
      c.closePath(); c.moveTo(bx + 3.6, 52); c.arc(bx, 52, 3.6, 0, TAU); c.fill('evenodd');
    }
  }
}

/** The whole Free My TV home, as in the project's screenshots: picks above, the glass shelf of apps below. */
export function drawFreeHome(c: C, t: number) {
  freeBg(c, 0, t);
  txt(c, 'For You', 34, 74, 52, B9, '#17181d');
  txt(c, 'Explore', 36, 110, 22, B7, '#17181d'); txt(c, 'Movies', 136, 110, 22, B5, '#6c7079'); txt(c, 'Shows', 232, 110, 22, B5, '#6c7079');
  roundButtons(c, 0, '#17181d');
  const slots: [number, number][] = [[34, 442], [492, 156], [664, 158]];
  slots.forEach(([px, pw], i) => art(c, px, 128, pw, 188, PICK_ART[i]!, 16, Math.sin(t * 0.4 + i)));
  txt(c, 'New this week', 36, 344, 22, B7, '#17181d'); txt(c, 'Series · Trending', 36, 368, 18, B5, '#6c7079');
  c.save(); c.shadowColor = 'rgba(20,30,50,0.22)'; c.shadowBlur = 30; c.shadowOffsetY = 10;
  c.fillStyle = 'rgba(255,255,255,0.66)'; rr(c, 20, 384, 816, 86, 30); c.fill(); c.restore();
  c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.95)'; rr(c, 20, 384, 816, 86, 30); c.stroke();
  APPS.forEach(([name, kind, bg, fg], i) => {
    const x = 36 + i * 198;
    c.fillStyle = bg; rr(c, x, 396, 186, 62, 16); c.fill();
    icon(c, kind, x + 38, 427, 26, fg);
    txt(c, name, x + 68, 436, 26, B7, fg);
  });
}

/** Close-up on the glass shelf, the apps already seated: `glass` = seconds since the light sweep, `hop` = seconds since
 *  the apps jump. */
export function drawShelf(c: C, t: number, glass: number, hop: number) {
  freeBg(c, 0, t);
  txt(c, 'For You', 40, 84, 60, B9, '#17181d');
  roundButtons(c, 0, '#17181d');
  c.save(); c.globalAlpha = 0.4;
  art(c, 40, 112, 450, 130, PICK_ART[0]!, 18); art(c, 508, 112, 150, 130, PICK_ART[1]!, 18); art(c, 672, 112, 144, 130, PICK_ART[2]!, 18);
  c.restore();
  // the shelf: a slab of glass with a lit front edge
  const sy = 300;
  c.save(); c.shadowColor = 'rgba(20,30,50,0.26)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
  c.fillStyle = 'rgba(255,255,255,0.55)'; rr(c, 22, sy - 20, 812, 180, 44); c.fill(); c.restore();
  c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.95)'; rr(c, 22, sy - 20, 812, 180, 44); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.85)'; rr(c, 48, sy + 146, 760, 8, 4); c.fill();
  APPS.forEach((_, i) => {
    const jump = 30 * Math.sin(Math.PI * clamp((hop - i * 0.07) / 0.3));
    const x = 45 + i * 194, y = sy + 2 - jump;
    c.save();
    appTile(c, i, x, y, 180, 130);
    // its reflection on the glass
    c.globalAlpha *= 0.16; c.translate(0, 2 * (sy + 148)); c.scale(1, -1);
    c.fillStyle = APPS[i]![2]; rr(c, x + 8, sy + 148 + jump, 164, 42, 16); c.fill();
    c.restore();
  });
  // a light sweeps across the glass
  const s = clamp(glass / 0.7);
  if (s > 0 && s < 1) {
    c.save(); rr(c, 22, sy - 20, 812, 180, 44); c.clip();
    const gx = lerp(-260, 1100, ease.inOutQuad(s));
    c.fillStyle = grad(c, gx - 90, 0, gx + 90, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]);
    c.beginPath(); c.moveTo(gx - 40, sy - 20); c.lineTo(gx + 130, sy - 20); c.lineTo(gx + 40, sy + 160); c.lineTo(gx - 130, sy + 160); c.closePath(); c.fill();
    c.restore();
  }
}

export interface PickOpts { in: number; from: number; step1: number; step2: number; ghost: number; cross: number; zero: number }
/** The picks row at night (the README: light by day, dark by night). Times are seconds since each moment. */
export function drawPicks(c: C, t: number, o: PickOpts) {
  freeBg(c, 1, t);
  txt(c, 'For You', 34, 66, 48, B9, '#f4f6fa');
  txt(c, 'Explore', 36, 102, 24, B7, '#f4f6fa'); txt(c, 'Movies', 140, 102, 24, B5, '#9aa3b5'); txt(c, 'Shows', 240, 102, 24, B5, '#9aa3b5');
  // our notes are stickers, so they never read as the product's own interface
  const sticker = (label: string, cx: number, cy: number, size: number, tilt: number, pad: number) => {
    const cw = measure(label, B9, size) + pad;
    c.rotate(tilt); c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 16; c.shadowOffsetY = 6;
    c.fillStyle = CREAM; rr(c, cx - cw / 2, cy - size * 0.95, cw, size * 1.8, 14); c.fill(); c.shadowColor = 'transparent';
    return cw;
  };
  // the picks need a free TMDB key (FACTS F6)
  const chipK = clamp((o.in - 0.3) / 0.28);
  if (chipK > 0) {
    const label = 'picks need a free TMDB key';
    const cw = measure(label, B9, 28) + 76, cx = 830 - cw / 2;
    c.save(); c.translate(cx, 51); const s = ease.outBack(chipK); c.scale(s, s); c.globalAlpha = clamp(chipK * 2.5);
    sticker(label, 0, 0, 28, 0.025, 76);
    c.strokeStyle = INK; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.arc(-cw / 2 + 26, 0, 8, 0, TAU); c.moveTo(-cw / 2 + 34, 0); c.lineTo(-cw / 2 + 50, 0); c.moveTo(-cw / 2 + 45, 0); c.lineTo(-cw / 2 + 45, 7); c.stroke();
    txt(c, label, -cw / 2 + 58, 10, 28, B9, INK);
    c.restore();
  }
  const slots: [number, number, number, string][] = [[34, 420, 4, 'from Videos'], [468, 178, 7, 'Films'], [660, 162, 1, 'Videos']];
  slots.forEach(([px, pw, seed, chip], i) => {
    const k = ease.outBack(clamp((o.in - i * 0.08) / 0.4));
    if (k <= 0) return;
    const y = 118 + (1 - k) * 90;
    c.save(); c.globalAlpha = clamp((o.in - i * 0.08) / 0.15);
    c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 26; c.shadowOffsetY = 12;
    c.fillStyle = '#000'; rr(c, px, y, pw, 176, 18); c.fill(); c.shadowColor = 'transparent';
    art(c, px, y, pw, 176, seed, 18, Math.sin(t * 0.5 + i));
    const q = clamp((o.from - i * 0.07) / 0.22);
    if (q > 0) {
      const s = ease.outBack(q), cw = measure(chip, B7, 28) + 34;
      c.save(); c.translate(px + 10 + cw / 2, y + 144); c.scale(s, s);
      c.fillStyle = 'rgba(10,12,18,0.86)'; rr(c, -cw / 2, -23, cw, 46, 23); c.fill();
      txt(c, chip, 0, 10, 28, B7, '#ffffff', 'center');
      c.restore();
    }
    c.restore();
  });
  // the remote's focus ring jumps along the posters, settling onto each (a sliding ring combs at this speed)
  if (o.in > 0.4) {
    const [i, since] = o.step2 >= 0 ? [2, o.step2] : o.step1 >= 0 ? [1, o.step1] : [0, 1];
    const [px, pw] = slots[i]!, s = 1 + 0.1 * (1 - ease.outBack(clamp(since / 0.18)));
    c.save(); c.translate(px + pw / 2, 206); c.scale(s, s);
    c.lineWidth = 6; c.strokeStyle = '#ffffff'; rr(c, -pw / 2 - 3, -91, pw + 6, 182, 21); c.stroke();
    c.restore();
  }
  // the glass shelf with your apps stays under the picks
  c.fillStyle = 'rgba(255,255,255,0.09)'; rr(c, 22, 310, 812, 76, 26); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 2; rr(c, 22, 310, 812, 76, 26); c.stroke();
  APPS.forEach(([name, kind, bg, fg], i) => {
    const x = 34 + i * 199;
    c.fillStyle = bg; rr(c, x, 320, 189, 56, 16); c.fill();
    icon(c, kind, x + 36, 348, 24, fg);
    txt(c, name, x + 66, 357, 26, B7, fg);
  });
  // a sponsored row tries to come in and is refused
  const gIn = ease.outCubic(clamp(o.ghost / 0.3)), gOut = ease.inCubic(clamp((o.cross - 0.1) / 0.09));
  if (gIn > 0 && gOut < 1) {
    c.save(); c.translate((1 - gIn) * 860, 0); c.translate(428, 439); c.scale(1 - 0.5 * gOut, 1 - gOut); c.translate(-428, -439);
    c.globalAlpha = 1 - gOut;
    c.fillStyle = '#2a2410'; rr(c, 22, 398, 812, 82, 18); c.fill();
    c.setLineDash([14, 10]); c.strokeStyle = AD; c.lineWidth = 3; rr(c, 22, 398, 812, 82, 18); c.stroke(); c.setLineDash([]);
    txt(c, 'Sponsored', 48, 453, 40, B9, AD);
    for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(255,210,63,0.24)'; rr(c, 298 + i * 106, 410, 94, 58, 10); c.fill(); }
    const x = clamp(o.cross / 0.1);
    if (x > 0) {
      c.strokeStyle = '#ff5340'; c.lineWidth = 14; c.lineCap = 'round';
      c.beginPath(); c.moveTo(60, 408); c.lineTo(60 + 736 * clamp(x * 2), 408 + 62 * clamp(x * 2)); c.stroke();
      if (x > 0.5) { c.beginPath(); c.moveTo(796, 408); c.lineTo(796 - 736 * clamp(x * 2 - 1), 408 + 62 * clamp(x * 2 - 1)); c.stroke(); }
    }
    c.restore();
  }
  const z = clamp(o.zero / 0.22);
  if (z > 0) {
    const s = 1.3 - 0.3 * ease.outBack(z);
    c.save(); c.translate(428, 438); c.scale(s, s); c.globalAlpha = clamp(z * 3);
    const none = 'Sponsored rows: none', cw = sticker(none, 0, 0, 46, -0.035, 128), x = -(cw - 64) / 2;
    c.strokeStyle = '#1f9d55'; c.lineWidth = 9; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x, -2); c.lineTo(x + 16, 16); c.lineTo(x + 44, -18); c.stroke();
    txt(c, none, x + 64, 17, 46, B9, INK);
    c.restore();
  }
}

/** Free My TV > Home Screen: the focus moves to Original, `ok` = seconds since the press. */
export function drawMenu(c: C, t: number, focus: number, ok: number) {
  c.fillStyle = grad(c, 0, 0, SW, SH, [[0, '#1c2130'], [1, '#0e1118']]); c.fillRect(0, 0, SW, SH);
  txt(c, 'Free My TV  ›  Home Screen', 44, 70, 34, B7, '#9fb0c8');
  const row = (y: number, label: string, on: number) => {
    c.fillStyle = on > 0.5 ? '#eef3fa' : 'rgba(255,255,255,0.07)'; rr(c, 44, y, 768, 150, 30); c.fill();
    txt(c, label, 90, y + 100, 72, B9, on > 0.5 ? '#10131b' : '#eef3fa');
    c.strokeStyle = on > 0.5 ? '#2f8cff' : '#59607a'; c.lineWidth = 7; c.beginPath(); c.arc(750, y + 75, 30, 0, TAU); c.stroke();
    if (on > 0.5) { c.fillStyle = '#2f8cff'; c.beginPath(); c.arc(750, y + 75, 16, 0, TAU); c.fill(); }
  };
  row(108, 'Free My TV', 1 - focus);
  row(282, 'Original', focus);
  txt(c, 'keep USB debugging on', 428, 470, 32, B7, '#9fb0c8', 'center');
  if (ok > 0 && ok < 0.35) {
    const k = ok / 0.35;
    c.strokeStyle = `rgba(255,106,61,${1 - k})`; c.lineWidth = 12; rr(c, 44 - 26 * k, 282 - 26 * k, 768 + 52 * k, 150 + 52 * k, 44); c.stroke();
  }
}

// ------------------------------------------------------------------ cards
const card = (c: C, fill: string) => { c.clearRect(0, 0, CW, CH); c.save(); rr(c, 0, 0, CW, CH, 40); c.clip(); c.fillStyle = fill; c.fillRect(0, 0, CW, CH); };

const HELP_SIZE = 116;
/** the highlight under "sponsored" in card px: the banner's chip flies onto it */
export const helpBand = () => ({ x: 30, y: 286, w: measure('sponsored', B9, HELP_SIZE) + 18, h: 92 });

/** Google's help on Apps only mode (FACTS F21, support.google.com/googletv/answer/10070784), its words exactly, the middle
 *  sentence cut with […]. `land` = the chip has arrived, `under` = 0..1 underline on "Apps only mode", `swipe` = 0..1
 *  highlighter under "content", `pulse` = seconds since the voice says "sponsored". */
export function drawHelp(c: C, t: number, o: { land: boolean; under: number; swipe: number; pulse: number }) {
  card(c, '#ffffff');
  c.fillStyle = '#eceff4'; c.fillRect(0, 0, CW, 72);
  for (let i = 0; i < 3; i++) { c.fillStyle = ['#ff6159', '#ffbd2e', '#28c941'][i]!; c.beginPath(); c.arc(34 + i * 28, 36, 9, 0, TAU); c.fill(); }
  c.fillStyle = '#ffffff'; rr(c, 122, 10, 712, 52, 26); c.fill();
  c.strokeStyle = '#6b7280'; c.lineWidth = 3.5; c.beginPath(); c.arc(154, 32, 8, Math.PI, 0); c.stroke(); c.fillStyle = '#6b7280'; rr(c, 143, 32, 22, 17, 4); c.fill();
  fitTxt(c, 'support.google.com/googletv/answer/10070784', 178, 47, 31, B5, '#3a404c', 640);
  c.fillStyle = '#4b84f3'; c.beginPath(); c.arc(56, 102, 19, 0, TAU); c.fill(); txt(c, '?', 56, 112, 28, B9, '#ffffff', 'center');
  txt(c, 'Google TV Help', 88, 113, 30, B7, '#4a5263');
  const q1 = '“In Apps only mode, you don’t get personalized', u = ease.outCubic(clamp(o.under));
  const q1s = Math.min(34, (34 * 784) / measure(q1, B5, 34));
  fitTxt(c, q1, 38, 168, 34, B5, u > 0 ? '#2d3340' : '#6b7280', 784);
  if (u > 0) { c.fillStyle = ORANGE; c.fillRect(38 + measure('“In ', B5, q1s), 177, measure('Apps only mode', B5, q1s) * u, 5); }
  fitTxt(c, 'recommendations on your home screen. […]', 38, 208, 34, B5, '#6b7280', 784);
  txt(c, 'You’ll also find', 38, 270, 48, B7, '#14161d');
  const pk = o.pulse > 0 ? Math.sin(Math.PI * clamp(o.pulse / 0.4)) : 0;
  c.save(); c.translate(330, 400); c.scale(1 + 0.07 * pk, 1 + 0.07 * pk); c.translate(-330, -400);
  if (o.land) {
    const b = helpBand();
    c.fillStyle = AD; c.fillRect(b.x, b.y, b.w, b.h);
    if (o.swipe > 0) c.fillRect(30, 388, (measure('content', B9, HELP_SIZE) + 18) * ease.inOutQuad(clamp(o.swipe)), 92);
  }
  txt(c, 'sponsored', 38, 366, HELP_SIZE, B9, '#14161d');
  txt(c, 'content', 38, 466, HELP_SIZE, B9, '#14161d');
  c.restore();
  fitTxt(c, 'and teasers for popular movies and shows.”', 38, 508, 34, B5, '#2d3340', 784);
  c.restore();
}

export interface ProofOpts { mit: number; stars: number; ring: number }
/** The repository (FACTS F2, F18, F19), four big things: its name, the star count, the licence, the disclaimer. The MIT badge
 *  leads (ringed on "source"), then docks under the count as it stamps. Text and shapes only. */
export function drawProof(c: C, t: number, o: ProofOpts) {
  card(c, '#161a22');
  c.fillStyle = '#1f2430'; c.fillRect(0, 0, CW, 150);
  // a repository glyph, not a company mark
  c.strokeStyle = '#8b949e'; c.lineWidth = 5; rr(c, 40, 34, 46, 58, 8); c.stroke(); c.beginPath(); c.moveTo(52, 34); c.lineTo(52, 78); c.moveTo(40, 78); c.lineTo(86, 78); c.stroke();
  txt(c, 'simbasjungles /', 106, 62, 32, B5, '#8b949e');
  txt(c, 'free-my-tv', 106, 126, 66, B9, '#58a6ff');
  const ring = (cx: number, cy: number, rx: number, ry: number, k: number) => {
    if (k <= 0) return;
    c.save(); c.strokeStyle = ORANGE; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath();
    const n = 60, turns = 1.08 * ease.inOutQuad(clamp(k));
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * turns, an = -Math.PI * 0.75 + u * TAU, wob = 1 + 0.035 * Math.sin(u * 17);
      const x = cx + Math.cos(an) * rx * wob, y = cy + Math.sin(an) * ry * (1 + 0.06 * u);
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.stroke(); c.restore();
  };
  const pill = (cx: number, cy: number, w: number, h: number, k: number) => {
    if (k <= 0) return;
    const r = h / 2, s = w - h, len = 2 * s + TAU * r, turns = 1.06 * ease.inOutQuad(clamp(k));
    const at = (d: number): [number, number] => {
      d = ((d % len) + len) % len;
      if (d < s) return [cx - s / 2 + d, cy - r];
      if ((d -= s) < Math.PI * r) return [cx + s / 2 + r * Math.sin(d / r), cy - r * Math.cos(d / r)];
      if ((d -= Math.PI * r) < s) return [cx + s / 2 - d, cy + r];
      d -= s;
      return [cx - s / 2 - r * Math.sin(d / r), cy + r * Math.cos(d / r)];
    };
    c.save(); c.strokeStyle = ORANGE; c.lineWidth = 9; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = (i / 120) * turns, [x, y] = at(u * len), y1 = y + 2.5 * Math.sin(u * 23) + (y - cy) * 0.04 * u;
      if (i) c.lineTo(x, y1); else c.moveTo(x, y1);
    }
    c.stroke(); c.restore();
  };
  // the licence: big in the middle, then docked at the bottom
  const d = ease.inOutCubic(clamp((o.stars + 0.16) / 0.2));
  const my = lerp(300, 434, d), size = lerp(92, 40, d), bw = lerp(580, 290, d), bh = lerp(156, 68, d);
  c.fillStyle = '#242b38'; rr(c, 430 - bw / 2, my - bh / 2, bw, bh, bh / 2); c.fill();
  txt(c, 'MIT License', 430, my + size * 0.35, size, B9, '#e6edf3', 'center');
  ring(430, my, lerp(340, 178, d), lerp(100, 43, d), o.mit / 0.3);
  // stars: stamped as they are said
  const s = clamp((o.stars - 0.02) / 0.22);
  if (s > 0) {
    const sc = 1.7 - 0.7 * ease.outCubic(s);
    c.save(); c.translate(430, 255); c.scale(sc, sc); c.globalAlpha = clamp(s * 2.4);
    const w = measure('7,000+', B9, 150);
    const x0 = -(w + 136) / 2;
    c.fillStyle = '#ffc533'; c.beginPath();
    for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 27 : 62; c.lineTo(x0 + 56 + Math.cos(an) * r, -2 + Math.sin(an) * r); }
    c.closePath(); c.fill();
    txt(c, '7,000+', x0 + 136, 50, 150, B9, '#ffffff');
    c.restore();
    c.save(); c.globalAlpha = clamp(s * 2);
    fitTxt(c, 'GitHub stars · 7,359 on 26 Dec 2026', 430, 372, 40, B7, '#c3cbd6', 780, 'center');
    c.restore();
  }
  txt(c, 'Not affiliated with Google, LG or Samsung', 430, 510, 30, B5, '#a9b2bd', 'center');
  // a hand-drawn stadium around the count (an ellipse would cut through the star)
  pill(430, 255, 760, 156, o.ring / 0.3);
  c.restore();
}

export interface CatchOpts { lg: number; sams: number; stays: number }
/** LG and Samsung (FACTS F10, F11): an app, their home screens stay. Below, what else Google TV mode turns off (F5). */
export function drawCatch(c: C, t: number, o: CatchOpts) {
  card(c, '#fbf8f2');
  const tv = (x: number, name: string, k: number) => {
    // the app tile drops into their screen, which gives a little shake as it lands
    const q = clamp(k / 0.3), land = k - 0.2;
    const shake = land > 0 ? 6 * Math.sin(land * 70) * Math.exp(-land * 12) : 0;
    txt(c, name, x + 165, 62, 52, B9, '#14161d', 'center');
    c.save(); c.translate(shake, 0);
    c.fillStyle = '#1b1c22'; rr(c, x, 78, 330, 180, 14); c.fill();
    c.fillStyle = '#2c2f39'; rr(c, x + 11, 89, 308, 158, 7); c.fill();
    // their own home screen stays where it is: its rows, not ours
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { c.fillStyle = r ? '#4b5163' : '#5a6175'; rr(c, x + 22 + i * 73, 101 + r * 46, 62, 36, 6); c.fill(); }
    c.fillStyle = '#404656'; rr(c, x + 22, 198, 150, 12, 6); c.fill(); rr(c, x + 22, 220, 104, 9, 4); c.fill();
    c.fillStyle = '#1b1c22'; rr(c, x + 137, 258, 56, 14, 4); c.fill();
    c.fillStyle = '#c9c4ba'; rr(c, x + 92, 270, 146, 8, 4); c.fill();
    if (q > 0) {
      c.save(); c.translate(x + 250, 204 - 120 * (1 - ease.outBack(q))); c.globalAlpha = clamp(q * 3);
      c.shadowColor = 'rgba(255,106,61,0.7)'; c.shadowBlur = 24;
      c.fillStyle = ORANGE; rr(c, -54, -38, 108, 78, 18); c.fill(); c.shadowBlur = 0;
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(-22, -10); c.lineTo(0, -28); c.lineTo(22, -10); c.closePath(); c.fill(); c.fillRect(-16, -12, 32, 20);
      txt(c, 'app', 0, 33, 28, B9, '#ffffff', 'center');
      c.restore();
    }
    c.restore();
  };
  tv(62, 'LG', o.lg); tv(468, 'Samsung', o.sams);
  const s2 = 'Their home screen stays.', w = measure(s2, B9, 64);
  const hl = ease.outCubic(clamp((o.stays + 0.02) / 0.3));
  if (hl > 0) { c.fillStyle = 'rgba(255,106,61,0.55)'; c.fillRect(430 - w / 2 - 12, 292, (w + 24) * hl, 66); }
  fitTxt(c, s2, 430, 344, 64, B9, '#14161d', 820, 'center');
  c.fillStyle = 'rgba(20,22,29,0.18)'; c.fillRect(70, 390, 720, 3);
  fitTxt(c, 'Google TV: casting may stop, and', 430, 446, 44, B7, '#14161d', 790, 'center');
  fitTxt(c, 'YouTube Music + Play Games go off', 430, 500, 44, B9, '#14161d', 790, 'center');
  c.restore();
}
