// The two TV screens of this video, drawn at 1920x1080: the stock Google TV home with sponsored content (ILLUSTRATION of what Google's help
// pages describe) and Free My TV's home (recreated from the project's README and screenshots, with our own abstract art and generic app tiles:
// no brand logos, no real posters). Pure functions of their arguments.
import { font, F, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';

type C = CanvasRenderingContext2D;
export const SW = 1920, SH = 1080;
export const B9 = F.archivo(100, 900), B7 = F.archivo(100, 700), B5 = F.archivo(100, 500), B3 = F.archivo(100, 300), MONO = F.mono(500);
export const COL = { ink: '#0b0e1a', ink2: '#151b2e', graph: '#2a3348', ash: '#8a93a8', bone: '#eef3fa', sig: '#6fd3ff', ember: '#ffb35c', blood: '#ff6a55', ad: '#ffd23f' };

export const rr = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
export function txt(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.letterSpacing = `${sp}px`;
  const w = measure(s, fam, size, sp);
  c.fillText(s, align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, y);
  c.letterSpacing = '0px';
  return w;
}
const lg = (c: C, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
};

/** Our own abstract key art: a sky, a sun, hills or shapes, never a real poster. */
export function art(c: C, x: number, y: number, w: number, h: number, seed: number, r = 18, drift = 0) {
  const PAL = [['#20324f', '#5b7fb0', '#f2c38b'], ['#2b1c3e', '#8c5ab0', '#ff9a76'], ['#0f3b39', '#3e8d80', '#e7e1b0'], ['#3a1d1d', '#a6524a', '#f3cf8e'], ['#152445', '#3763a8', '#9fd8ff']];
  const p = PAL[seed % PAL.length]!;
  c.save();
  rr(c, x, y, w, h, r); c.clip();
  c.fillStyle = lg(c, x, y, x, y + h, [[0, p[0]!], [0.62, p[1]!], [1, p[2]!]]); c.fillRect(x, y, w, h);
  const sx = x + w * (0.3 + 0.4 * hash(seed, 1)) + drift * 30, sy = y + h * (0.34 + 0.18 * hash(seed, 2)), sr = Math.min(w, h) * (0.13 + 0.06 * hash(seed, 3));
  c.fillStyle = p[2]!; c.globalAlpha = 0.95; c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill(); c.globalAlpha = 1;
  const motif = seed % 4;
  if (motif === 2) {
    // a ringed planet among stars
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = Math.max(2, sr * 0.16);
    c.beginPath(); c.ellipse(sx, sy, sr * 1.9, sr * 0.55, -0.35, 0, TAU); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 14; i++) c.fillRect(x + w * hash(seed, 11 + i), y + h * 0.6 * hash(seed, 31 + i), 3, 3);
  }
  if (motif === 1) {
    // a skyline with a few lit windows
    for (let i = 0, bx = x - w * 0.02 - drift * 10; bx < x + w; i++) {
      const bw = w * (0.11 + 0.1 * hash(seed + i, 5)), bh = h * (0.2 + 0.32 * hash(seed + i, 6));
      c.fillStyle = 'rgba(8,10,18,0.82)'; c.fillRect(bx, y + h - bh, bw - w * 0.012, bh);
      c.fillStyle = p[2]!;
      for (let k = 0; k < 3; k++) if (hash(seed + i, 7 + k) > 0.45) c.fillRect(bx + bw * 0.28, y + h - bh + h * (0.04 + 0.08 * k), bw * 0.16, h * 0.03);
      bx += bw;
    }
  } else if (motif === 3) {
    // waves under the moon
    for (let k = 0; k < 4; k++) {
      c.fillStyle = `rgba(8,10,18,${0.2 + 0.18 * k})`;
      c.beginPath(); c.moveTo(x, y + h);
      for (let i = 0; i <= 24; i++) c.lineTo(x + (w * i) / 24, y + h * (0.62 + 0.09 * k) + Math.sin((i / 24) * TAU * 2 + k * 1.7 + drift) * h * 0.03);
      c.lineTo(x + w, y + h); c.closePath(); c.fill();
    }
  } else {
    for (let k = 0; k < 3; k++) {
      c.fillStyle = `rgba(8,10,18,${0.28 + 0.22 * k})`;
      c.beginPath(); c.moveTo(x, y + h);
      const base = y + h * (0.62 + 0.13 * k), n = 7;
      for (let i = 0; i <= n; i++) c.lineTo(x + (w * i) / n - drift * (8 + 10 * k), base - h * 0.2 * hash(seed + i * 7, k) * (1 - 0.25 * k));
      c.lineTo(x + w, y + h); c.closePath(); c.fill();
    }
  }
  c.restore();
}

function icon(c: C, kind: string, x: number, y: number, s: number, col: string) {
  c.save(); c.translate(x, y); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = s * 0.14; c.lineCap = 'round'; c.lineJoin = 'round';
  if (kind === 'film') { c.beginPath(); c.moveTo(-s * 0.3, -s * 0.45); c.lineTo(s * 0.46, 0); c.lineTo(-s * 0.3, s * 0.45); c.closePath(); c.fill(); }
  else if (kind === 'series') { rr(c, -s * 0.5, -s * 0.36, s, s * 0.72, s * 0.12); c.stroke(); c.beginPath(); c.moveTo(-s * 0.22, s * 0.52); c.lineTo(s * 0.22, s * 0.52); c.stroke(); }
  else if (kind === 'music') { c.beginPath(); c.arc(-s * 0.2, s * 0.3, s * 0.18, 0, TAU); c.arc(s * 0.34, s * 0.18, s * 0.18, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-s * 0.04, s * 0.3); c.lineTo(-s * 0.04, -s * 0.38); c.lineTo(s * 0.5, -s * 0.5); c.lineTo(s * 0.5, s * 0.18); c.stroke(); }
  else if (kind === 'live') { c.beginPath(); c.arc(0, 0, s * 0.12, 0, TAU); c.fill(); for (const rad of [0.3, 0.5]) { c.beginPath(); c.arc(0, 0, s * rad, -0.9, 0.9); c.stroke(); c.beginPath(); c.arc(0, 0, s * rad, Math.PI - 0.9, Math.PI + 0.9); c.stroke(); } }
  else if (kind === 'photo') { rr(c, -s * 0.48, -s * 0.38, s * 0.96, s * 0.76, s * 0.1); c.stroke(); c.beginPath(); c.moveTo(-s * 0.34, s * 0.24); c.lineTo(-s * 0.08, -s * 0.06); c.lineTo(s * 0.1, s * 0.12); c.lineTo(s * 0.24, -s * 0.02); c.lineTo(s * 0.38, s * 0.24); c.closePath(); c.fill(); }
  else if (kind === 'game') { rr(c, -s * 0.54, -s * 0.3, s * 1.08, s * 0.6, s * 0.28); c.stroke(); c.beginPath(); c.moveTo(-s * 0.3, 0); c.lineTo(-s * 0.1, 0); c.moveTo(-s * 0.2, -s * 0.1); c.lineTo(-s * 0.2, s * 0.1); c.stroke(); c.beginPath(); c.arc(s * 0.24, -s * 0.06, s * 0.07, 0, TAU); c.arc(s * 0.36, s * 0.08, s * 0.07, 0, TAU); c.fill(); }
  else { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? s * 0.2 : s * 0.48; c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } c.closePath(); c.fill(); }
  c.restore();
}

export const APPS: [string, string, string, string][] = [
  ['Films', 'film', '#20232b', '#ffffff'], ['Videos', 'series', '#f4f5f7', '#1c1e24'], ['Music', 'music', '#ff7a45', '#ffffff'], ['Live TV', 'live', '#2f8cff', '#ffffff'],
  ['Photos', 'photo', '#2b3a7a', '#ffffff'], ['Games', 'game', '#6c3fd1', '#ffffff'], ['Kids', 'star', '#14161c', '#ffd66b'],
];
/** a soft drop shadow without canvas shadowBlur (too slow in software rasterisation) */
function softShadow(c: C, x: number, y: number, w: number, h: number, r: number, a: number, dy: number) {
  for (let i = 3; i >= 1; i--) { c.fillStyle = `rgba(0,0,0,${a / 3.2})`; rr(c, x - i * 4, y + dy - i * 3, w + i * 8, h + i * 7, r + i * 4); c.fill(); }
}
function appTile(c: C, i: number, x: number, y: number, w: number, h: number, lift = 0) {
  const [name, kind, bg, fg] = APPS[i]!;
  softShadow(c, x, y, w, h, h * 0.2, 0.14 + 0.16 * lift, 6 + 8 * lift);
  c.fillStyle = bg; rr(c, x, y, w, h, h * 0.2); c.fill();
  c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.14)'; rr(c, x, y, w, h, h * 0.2); c.stroke();
  icon(c, kind, x + w * 0.24, y + h / 2, h * 0.36, fg);
  txt(c, name, x + w * 0.42, y + h / 2 + h * 0.11, h * 0.3, B7, fg);
}

// ------------------------------------------------------------------ the stock home (BEFORE, ILLUSTRATION)
export interface StockOpts { hiBanner?: number; hiPicks?: number; hiApps?: number; stamp?: number; stampA?: number; punch?: number; pulse?: number; lift?: number }
const adTag = (c: C, x: number, y: number) => { c.fillStyle = COL.ad; rr(c, x, y, 58, 36, 8); c.fill(); txt(c, 'AD', x + 29, y + 27, 24, B9, '#1b1606', 'center'); };

/** A fictional, brand-free show teaser (ILLUSTRATION): vivid key art, a headline, autoplay progress. */
function bannerArt(c: C, t: number) {
  c.save(); rr(c, 60, 122, 1800, 390, 30); c.clip();
  c.fillStyle = lg(c, 60, 122, 1860, 512, [[0, '#1a0b3b'], [0.35, '#4a1268'], [0.62, '#c11f6b'], [0.85, '#ff6a2b'], [1, '#ffb32b']]); c.fillRect(60, 122, 1800, 390);
  c.save(); c.translate(1380, 440); c.rotate(t * 0.07); c.fillStyle = 'rgba(255,240,180,0.13)';
  for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.beginPath(); c.moveTo(0, 0); c.lineTo(760, -66); c.lineTo(760, 66); c.closePath(); c.fill(); }
  c.restore();
  c.fillStyle = '#fff1b8'; c.beginPath(); c.arc(1380, 420, 150, 0, TAU); c.fill();
  const ridge = (base: number, amp: number, col: string, seed: number, shift: number) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(60, 520);
    for (let x = 60; x <= 1860; x += 45) c.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin((x + shift) * 0.006 + seed)) - amp * 0.3 * Math.sin((x + shift) * 0.019 + seed * 2));
    c.lineTo(1860, 520); c.closePath(); c.fill();
  };
  ridge(470, 80, '#5a0f4a', 1.3, t * 6);
  ridge(520, 60, '#240733', 2.9, t * 12);
  // a lone figure on the ridge against the sun
  c.fillStyle = '#0d0316'; c.beginPath(); c.arc(1380, 376, 18, 0, TAU); c.fill(); rr(c, 1361, 394, 38, 74, 17); c.fill(); c.fillRect(1366, 460, 10, 44); c.fillRect(1384, 460, 10, 44);
  c.fillStyle = lg(c, 60, 122, 1100, 122, [[0, 'rgba(12,4,28,0.7)'], [1, 'rgba(12,4,28,0)']]); c.fillRect(60, 122, 1100, 390);
  c.restore();
  txt(c, 'NEW SERIES', 108, 330, 118, B9, '#ffffff', 'left', -1);
  txt(c, 'Streaming now', 112, 392, 44, B7, '#ffd66b');
  c.fillStyle = '#f4f5f7'; rr(c, 110, 424, 220, 60, 30); c.fill(); txt(c, 'Watch now', 220, 465, 30, B7, '#17181d', 'center');
  c.fillStyle = 'rgba(255,255,255,0.2)'; rr(c, 348, 424, 200, 60, 30); c.fill(); txt(c, 'More info', 448, 465, 30, B7, '#ffffff', 'center');
  c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(90, 500, 1740, 8);
  c.fillStyle = '#ffffff'; c.fillRect(90, 500, 1740 * ((t * 0.13 + 0.15) % 1), 8);
  const dot = Math.floor(t * 0.13 + 0.15) % 5;
  for (let i = 0; i < 5; i++) { c.fillStyle = i === dot ? '#ffffff' : 'rgba(255,255,255,0.5)'; rr(c, 1650 + i * 32 + (i > dot ? 14 : 0), 462, i === dot ? 28 : 14, 14, 7); c.fill(); }
  c.fillStyle = COL.ad; rr(c, 110, 150, 250, 64, 14); c.fill();
  txt(c, 'Sponsored', 235, 194, 40, B9, '#1b1606', 'center');
}

export function drawStock(c: C, t: number, o: StockOpts = {}) {
  c.fillStyle = '#16171b'; c.fillRect(0, 0, SW, SH);
  // tabs as Google's help lists them (For you, Movies, Shows, Apps, Library)
  c.fillStyle = '#4a4d57'; c.beginPath(); c.arc(84, 66, 30, 0, TAU); c.fill();
  c.fillStyle = '#e8e9ec'; rr(c, 140, 36, 150, 60, 30); c.fill();
  txt(c, 'For you', 215, 77, 34, B7, '#15161a', 'center');
  let x = 330;
  for (const s of ['Movies', 'Shows', 'Apps', 'Library']) x += txt(c, s, x, 77, 34, B5, '#a9acb5') + 54;
  for (let i = 0; i < 3; i++) { c.fillStyle = '#262830'; c.beginPath(); c.arc(1690 + i * 74, 66, 28, 0, TAU); c.fill(); }
  // the sponsored banner: show key art, as Google describes it ("sponsored content and teasers for popular movies and shows").
  // `lift` slides it away (the rows move up) so it can drop back and push them down.
  const up = -412 * (o.lift ?? 0);
  c.save(); c.beginPath(); c.rect(0, 110, SW, SH); c.clip(); c.translate(0, up);
  bannerArt(c, t);
  c.restore();
  c.save(); c.beginPath(); c.rect(0, 110, SW, SH); c.clip(); c.translate(0, up);
  // the viewer's own apps, pushed down below the banner: the same tiles as on Free My TV
  txt(c, 'Your apps', 60, 570, 36, B7, '#e3e4e8');
  for (let i = 0; i < 7; i++) appTile(c, i, 60 + i * 258, 592, 236, 124, 0);
  // then a sponsored row, cut by the bottom edge (and the next one, seen while the banner is away)
  const row = (label: string, y: number, seed: number, ad: boolean) => {
    txt(c, label, 60, y, 36, B7, '#e3e4e8'); if (ad) adTag(c, 60 + measure(label, B7, 36) + 18, y - 28);
    for (let i = 0; i < 6; i++) {
      const bx = 60 + i * 318 - 20 - 20 * Math.sin(t * 0.45);
      art(c, bx, y + 24, 296, 320, seed + i, 16);
      c.fillStyle = 'rgba(0,0,0,0.2)'; rr(c, bx, y + 24, 296, 320, 16); c.fill();
      if (ad) adTag(c, bx + 16, y + 40);
      c.fillStyle = 'rgba(255,255,255,0.75)'; rr(c, bx + 18, y + 228, 170, 14, 7); c.fill(); rr(c, bx + 18, y + 252, 110, 10, 5); c.fill();
    }
  };
  row('Sponsored', 782, 9, true);
  if (up < 0) row('Top picks for you', 1194, 21, false);
  c.restore();
  // the hook: the "Sponsored" tag pulses and a stamp slams onto the banner
  c.save(); c.translate(0, up);
  const p = o.pulse ?? 0;
  if (p > 0) { c.save(); c.globalAlpha = p; c.lineWidth = 9; c.strokeStyle = '#fff3c4'; rr(c, 96 - 10 * p, 136 - 10 * p, 278 + 20 * p, 92 + 20 * p, 22); c.stroke(); c.restore(); }
  const st = o.stamp ?? 0, sa = o.stampA ?? 1;
  if (st > 0 && sa > 0) {
    const k = (1.35 - 0.35 * ease.outBack(clamp(st))) * (o.punch ?? 1);
    c.save(); c.globalAlpha = clamp(st * 3) * sa; c.translate(1600, 300); c.rotate(-0.18); c.scale(k, k);
    c.fillStyle = 'rgba(0,0,0,0.45)'; rr(c, -188, -110, 390, 246, 38); c.fill();
    c.fillStyle = '#ff3b30'; rr(c, -195, -123, 390, 246, 38); c.fill();
    c.lineWidth = 11; c.strokeStyle = '#ffffff'; rr(c, -176, -104, 352, 208, 26); c.stroke();
    txt(c, 'AD', 0, 72, 200, B9, '#ffffff', 'center', 4);
    c.restore();
  }
  // highlights the narration points at
  const ring = (rx: number, ry: number, rw: number, rh: number, a: number) => {
    if (a <= 0) return;
    c.save(); c.globalAlpha = a; c.lineWidth = 10; c.strokeStyle = COL.ad; c.shadowColor = COL.ad; c.shadowBlur = 30; rr(c, rx, ry, rw, rh, 26); c.stroke(); c.restore();
  };
  ring(52, 114, 1816, 406, o.hiBanner ?? 0);
  ring(44, 740, 1832, 334, o.hiPicks ?? 0);
  ring(44, 530, 1832, 200, o.hiApps ?? 0);
  c.restore();
}

// ------------------------------------------------------------------ Free My TV (AFTER)
export interface FreeOpts { night?: number; focus?: number; drawer?: number; picks?: number; rise?: number; hiShelf?: number; hiPicks?: number; glint?: number }
export const mixHex = (a: string, b: string, k: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, clamp(k)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};
const PICKS: [string, string][] = [['New this week', 'Series · Trending'], ['Fresh release', 'Movie'], ['Top series', 'Series']];
export function drawFree(c: C, t: number, o: FreeOpts = {}) {
  const n = o.night ?? 0;
  const fg = mixHex('#17181d', '#f4f6fa', n), dim = mixHex('#6c7079', '#a8aeb9', n);
  c.fillStyle = lg(c, 0, 0, SW, SH, [[0, mixHex('#e3e6ea', '#141821', n)], [0.55, mixHex('#d3d8de', '#0d1017', n)], [1, mixHex('#e8ebef', '#171b25', n)]]);
  c.fillRect(0, 0, SW, SH);
  // soft colour from the focused pick behind the glass
  for (const [gx, gy, gr, col] of [[520, 420, 620, 'rgba(120,170,255,0.16)'], [1500, 300, 520, 'rgba(255,170,120,0.12)']] as const) {
    const g = c.createRadialGradient(gx + 40 * Math.sin(t * 0.5), gy, 40, gx, gy, gr); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, SW, SH);
  }
  const dr = o.drawer ?? 0;
  const lift = -560 * ease.inOutCubic(clamp(dr));
  c.save(); c.translate(0, lift);
  txt(c, 'For You', 80, 140, 96, B9, fg, 'left', -2);
  txt(c, 'Explore', 80, 214, 36, B7, fg); txt(c, 'Movies', 262, 214, 36, B5, dim); txt(c, 'Shows', 430, 214, 36, B5, dim);
  // round buttons: live TV, inputs, settings
  for (let i = 0; i < 3; i++) {
    const bx = 1630 + i * 90;
    c.fillStyle = 'rgba(0,0,0,0.07)'; c.beginPath(); c.arc(bx, 110, 40, 0, TAU); c.fill();
    c.fillStyle = mixHex('#f8f9fb', '#20242e', n); c.beginPath(); c.arc(bx, 104, 36, 0, TAU); c.fill();
    c.strokeStyle = fg; c.fillStyle = fg; c.lineWidth = 4;
    if (i === 0) icon(c, 'live', bx, 104, 40, fg);
    else if (i === 1) { c.fillRect(bx - 4, 96, 22, 16); c.beginPath(); c.moveTo(bx - 22, 104); c.lineTo(bx - 4, 104); c.stroke(); }
    else { c.beginPath(); c.arc(bx, 104, 11, 0, TAU); c.stroke(); for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8; c.beginPath(); c.moveTo(bx + Math.cos(a) * 13, 104 + Math.sin(a) * 13); c.lineTo(bx + Math.cos(a) * 19, 104 + Math.sin(a) * 19); c.stroke(); } }
  }
  // picks: the focused one wide, the others posters
  const pk = o.picks ?? 0; // 0..n: how many times the row has refreshed
  const base = Math.floor(pk), f = ease.inOutCubic(pk - base);
  const slot = (i: number) => [[80, 1040], [1160, 320], [1520, 320]][i]!;
  for (let i = 0; i < 3; i++) {
    const [px, pw] = slot(i);
    for (let layer = 0; layer < 2; layer++) {
      const seed = (base + layer) * 3 + i + 11;
      const dy = layer === 0 ? -f * 520 : (1 - f) * 520;
      if ((layer === 1 && f === 0) || (layer === 0 && f === 1)) continue;
      c.save(); rr(c, px, 258, pw, 456, 22); c.clip(); c.translate(0, dy);
      art(c, px, 262, pw, 446, seed, 20, Math.sin(t * 0.35 + i));
      c.restore();
    }
    const [name, meta] = PICKS[i]!;
    txt(c, name, px, 760, 36, B7, fg); if (i === 0) txt(c, meta, px, 798, 28, B5, dim);
  }
  if (o.hiPicks) { c.save(); c.globalAlpha = o.hiPicks; c.lineWidth = 8; c.strokeStyle = COL.sig; rr(c, 68, 246, 1064, 480, 30); c.stroke(); c.restore(); }
  // the glass shelf with the viewer's apps
  const sy = 830 + 140 * (1 - ease.outBack(clamp(o.rise ?? 1)));
  softShadow(c, 40, sy, 1840, 210, 64, 0.2, 14);
  c.fillStyle = `rgba(${n < 0.5 ? '255,255,255' : '38,44,58'},${n < 0.5 ? 0.62 : 0.72})`; rr(c, 40, sy, 1840, 210, 64); c.fill();
  c.lineWidth = 3; c.strokeStyle = `rgba(255,255,255,${lerp(0.9, 0.22, n)})`; rr(c, 40, sy, 1840, 210, 64); c.stroke();
  const focus = o.focus ?? 0;
  for (let i = 0; i < 7; i++) {
    const d = Math.abs(focus - i), k = Math.max(0, 1 - d);
    const w = 224 + 26 * k, h = 128 + 18 * k;
    appTile(c, i, 72 + i * 258 - 13 * k, sy + 105 - h / 2 - 8 * k, w, h, k);
  }
  // a light runs across the glass rim as the voice names the shelf
  if (o.glint && o.glint > 0 && o.glint < 1) {
    const gx = lerp(-260, SW + 260, ease.inOutQuad(o.glint));
    c.save(); rr(c, 40, sy, 1840, 210, 64); c.clip();
    c.fillStyle = lg(c, gx - 200, 0, gx + 200, 0, [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]); c.fillRect(gx - 200, sy, 400, 210);
    c.restore();
  }
  if (o.hiShelf) { c.save(); c.globalAlpha = o.hiShelf; c.lineWidth = 8; c.strokeStyle = COL.sig; c.shadowColor = COL.sig; c.shadowBlur = 24; rr(c, 30, sy - 10, 1860, 230, 70); c.stroke(); c.restore(); }
  c.restore();
  // the drawer rides up under the shelf, never over it
  if (dr > 0) { c.save(); c.translate(0, 560 + lift); drawDrawer(c, t, dr, n, fg, dim); c.restore(); }
}

/** The drawer below the shelf: inputs, shortcuts and the weather card (values as in the project's screenshots). */
function drawDrawer(c: C, t: number, k: number, n: number, fg: string, dim: string) {
  c.save();
  const card = mixHex('#f7f8fa', '#1d222d', n), line = `rgba(255,255,255,${lerp(0.9, 0.14, n)})`;
  txt(c, 'Inputs', 80, 540, 36, B7, dim); txt(c, 'Shortcuts', 1080, 540, 36, B7, dim);
  const tile = (x: number, label: string, kind: string, focus: boolean) => {
    softShadow(c, x, 566, 214, 150, 24, focus ? 0.22 : 0.1, focus ? 12 : 4);
    c.fillStyle = focus ? mixHex('#ffffff', '#3b4356', n) : card; rr(c, x, 566, 214, 150, 24); c.fill();
    c.strokeStyle = line; c.lineWidth = 2; rr(c, x, 566, 214, 150, 24); c.stroke();
    icon(c, kind, x + 107, 620, 52, fg); txt(c, label, x + 107, 694, 30, B7, fg, 'center');
  };
  const focusAt = Math.floor(clamp((k - 0.6) * 5, 0, 2.99));
  [['Live TV', 'live'], ['HDMI 1', 'series'], ['Console', 'game'], ['HDMI 2', 'series']].forEach(([l, ic], i) => tile(80 + i * 238, l!, ic!, i === focusAt));
  [['All Apps', 'photo'], ['Home Settings', 'star'], ['TV Settings', 'series']].forEach(([l, ic], i) => tile(1080 + i * 250, l!, ic!, false));
  softShadow(c, 80, 748, 1760, 236, 30, 0.16, 10); c.fillStyle = card; rr(c, 80, 748, 1760, 236, 30); c.fill();
  txt(c, 'Weather', 120, 800, 32, B7, dim);
  txt(c, '76°', 120, 912, 104, B5, fg);
  txt(c, 'Mostly Clear', 120, 956, 30, B5, dim);
  const hrs: [string, string][] = [['6 AM', '77°'], ['7 AM', '79°'], ['8 AM', '82°'], ['9 AM', '83°'], ['10 AM', '83°'], ['11 AM', '83°']];
  hrs.forEach(([h, v], i) => {
    const x = 540 + i * 214;
    txt(c, h, x, 812, 28, B5, dim, 'center');
    c.fillStyle = i < 3 ? COL.ember : '#aeb6c6'; c.beginPath(); c.arc(x, 862, 22 + 2 * Math.sin(t * 2 + i), 0, TAU); c.fill();
    txt(c, v, x, 944, 38, B7, fg, 'center');
  });
  c.restore();
}

// ------------------------------------------------------------------ setup screens (ILLUSTRATION)
const panel = (c: C, title: string, sub: string) => {
  c.fillStyle = lg(c, 0, 0, SW, SH, [[0, '#1b2030'], [1, '#0e1119']]); c.fillRect(0, 0, SW, SH);
  txt(c, title, 130, 170, 76, B9, COL.bone);
  if (sub) txt(c, sub, 134, 232, 36, B5, '#9aa3b8');
};
const item = (c: C, y: number, label: string, right: string, focus: number, on?: number) => {
  c.fillStyle = focus > 0.5 ? '#eef3fa' : 'rgba(255,255,255,0.07)'; rr(c, 130, y, 1660, 130, 26); c.fill();
  const col = focus > 0.5 ? '#10131b' : COL.bone;
  txt(c, label, 180, y + 80, 48, B7, col);
  if (on !== undefined) {
    const k = ease.inOutQuad(clamp(on));
    c.fillStyle = k > 0.5 ? '#2fb3f0' : '#6b7285'; rr(c, 1620, y + 38, 120, 56, 28); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(1648 + 64 * k, y + 66, 22, 0, TAU); c.fill();
  } else if (right) txt(c, right, 1740, y + 80, 40, B5, focus > 0.5 ? '#3c4355' : '#9aa3b8', 'right');
};
/** Step 1, two screens in the README's order: About (press the build 7 times), then Developer options (USB debugging).
 *  `taps` 0..7, `page` 0..1 slides to the second screen, `usb` 0..1. */
export function drawDev(c: C, t: number, taps: number, page: number, usb: number) {
  const n = Math.floor(clamp(taps, 0, 7)), p = ease.inOutCubic(clamp(page));
  const note = () => txt(c, "Note the TV's IP address: Settings > Network & Internet", 134, 852, 36, B5, '#9aa3b8');
  if (p < 1) {
    c.save(); c.translate(-SW * p, 0);
    panel(c, 'About', 'Settings > System > About');
    item(c, 300, 'Android TV OS build', `press ${n}/7`, 1);
    if (n > 0 && n < 7) { const k = (t * 6) % 1; c.strokeStyle = `rgba(47,179,240,${1 - k})`; c.lineWidth = 6; c.beginPath(); c.arc(1440, 366, 14 + 46 * k, 0, TAU); c.stroke(); c.fillStyle = 'rgba(47,179,240,0.85)'; c.beginPath(); c.arc(1440, 366, 14, 0, TAU); c.fill(); }
    if (n >= 7) { c.fillStyle = '#4be38a'; rr(c, 610, 500, 700, 110, 55); c.fill(); txt(c, 'Developer mode on', 960, 572, 50, B9, '#06230f', 'center'); }
    note();
    c.restore();
  }
  if (p > 0) {
    c.save(); c.translate(SW * (1 - p), 0);
    panel(c, 'Developer options', 'Settings > System > Developer options');
    item(c, 300, 'USB debugging', '', 1, usb);
    note();
    c.restore();
  }
}
/** Step 2 on the TV: `adb connect` makes it ask to allow the computer; `k` is the terminal's progress. */
export function drawInstall(c: C, t: number, k: number) {
  panel(c, 'Your computer connects', '');
  txt(c, 'the TV asks you to allow it', 134, 250, 58, B5, '#c3cad9');
  c.fillStyle = '#f4f6fa'; rr(c, 500, 330, 920, 340, 34); c.fill();
  txt(c, 'Allow USB debugging?', 960, 430, 56, B9, '#14161d', 'center');
  c.strokeStyle = '#2f8cff'; c.lineWidth = 6; rr(c, 610, 480, 50, 50, 8); c.stroke();
  if (k > 0.4) { c.beginPath(); c.moveTo(621, 505); c.lineTo(632, 518); c.lineTo(651, 493); c.stroke(); }
  txt(c, 'Always allow', 680, 520, 42, B5, '#2b3040');
  const press = k > 0.44;
  c.fillStyle = press ? '#22b866' : '#2f8cff'; rr(c, 1080, 570, 240, 70, 35); c.fill(); txt(c, 'Allow', 1200, 618, 38, B7, '#ffffff', 'center');
  txt(c, 'then adb install sends the app', 960, 790, 46, B5, '#c3cad9', 'center');
}
/** Step 3 / back: Free My TV > Home Screen. `sel` 0 = Free My TV, 1 = Original (the highlight slides between them);
 *  `ask` shows the TV's own USB debugging prompt. */
export function drawMenu(c: C, t: number, sel: number, ask = 0, press = 0) {
  panel(c, 'Home Screen', 'Free My TV > Home Screen');
  for (const iy of [320, 480]) { c.fillStyle = 'rgba(255,255,255,0.07)'; rr(c, 130, iy, 1660, 130, 26); c.fill(); }
  c.fillStyle = '#eef3fa'; rr(c, 130, 320 + 160 * clamp(sel), 1660, 130, 26); c.fill();
  [['Free My TV', ''], ['Original', "the TV's factory screen"]].forEach(([label, note], i) => {
    const on = clamp(1 - Math.abs(sel - i) * 1.6), iy = 320 + 160 * i;
    txt(c, label!, 180, iy + 80, 48, B7, mixHex('#eef3fa', '#10131b', on));
    const right = Math.abs(sel - i) < 0.5 ? 'selected' : note!;
    if (right) txt(c, right, 1740, iy + 80, 40, B5, mixHex('#9aa3b8', '#3c4355', on), 'right');
  });
  if (press > 0) { const y = sel < 0.5 ? 385 : 545; c.strokeStyle = `rgba(47,179,240,${1 - press})`; c.lineWidth = 10; rr(c, 130 - 30 * press, y - 65 - 30 * press, 1660 + 60 * press, 130 + 60 * press, 40); c.stroke(); }
  if (ask > 0) {
    const e = ease.outBack(clamp(ask));
    c.save(); c.globalAlpha = clamp(ask * 2); c.translate(960, 760); c.scale(e, e);
    c.fillStyle = '#f4f6fa'; rr(c, -460, -150, 920, 300, 34); c.fill();
    txt(c, 'Allow USB debugging?', 0, -58, 52, B9, '#14161d', 'center');
    c.strokeStyle = '#2f8cff'; c.lineWidth = 5; rr(c, -350, -8, 46, 46, 8); c.stroke();
    c.beginPath(); c.moveTo(-340, 14); c.lineTo(-330, 26); c.lineTo(-312, 2); c.stroke();
    txt(c, 'Always allow', -282, 30, 40, B5, '#2b3040');
    c.fillStyle = '#2f8cff'; rr(c, 180, 58, 220, 66, 33); c.fill(); txt(c, 'Allow', 290, 103, 36, B7, '#ffffff', 'center');
    c.restore();
  }
}
/** The safety net: `n` crashes so far (0..3, each popping at `at[i]`), then it goes back to the original screen. */
export function drawCrash(c: C, t: number, n: number, back: number, at: number[] = []) {
  panel(c, 'Safety net', 'three crashes in five minutes');
  for (let i = 0; i < 3; i++) {
    const hit = i < n, cx = 540 + i * 420;
    const q = hit ? 0.8 + 0.2 * ease.outBack(clamp((t - (at[i] ?? 0)) / 0.25)) : 1;
    c.save(); c.translate(cx, 485); c.scale(q, q); c.translate(-cx, -485);
    c.fillStyle = hit ? '#ff6a55' : 'rgba(255,255,255,0.08)'; rr(c, 360 + i * 420, 360, 360, 250, 36); c.fill();
    txt(c, hit ? 'crash' : '·', cx, 470, 56, B9, hit ? '#220906' : '#59607a', 'center');
    txt(c, `${i + 1}`, cx, 570, 80, B9, hit ? '#220906' : '#59607a', 'center');
    c.restore();
  }
  if (back > 0) {
    const s = 1 + 0.025 * Math.sin(t * 6);
    c.save(); c.globalAlpha = clamp(back); c.translate(960, 760); c.scale(s, s);
    c.fillStyle = '#4be38a'; rr(c, -540, -70, 1080, 140, 40); c.fill();
    txt(c, 'Back to Original, by itself', 0, 22, 56, B9, '#06230f', 'center');
    c.restore();
  }
}
/** The stock warning Google Play Protect can show for a sideloaded APK (wording from the README).
 *  `press` 0..1: the pointer opens More details, then Install anyway appears. */
export function drawProtect(c: C, t: number, k: number, press = 0) {
  c.fillStyle = '#11141d'; c.fillRect(0, 0, SW, SH);
  c.save(); c.globalAlpha = 0.1; drawFree(c, t, { night: 1 }); c.restore();
  const e = 0.9 * ease.outBack(clamp(k));
  c.save(); c.translate(960, 540); c.scale(e, e); c.globalAlpha = clamp(k * 2);
  c.fillStyle = '#f5f6f9'; rr(c, -640, -300, 1280, 600, 44); c.fill();
  c.fillStyle = '#ffb01f'; c.beginPath(); c.moveTo(-520, -110); c.lineTo(-440, -250); c.lineTo(-360, -110); c.closePath(); c.fill();
  txt(c, '!', -440, -128, 90, B9, '#3a2500', 'center');
  txt(c, 'Google Play Protect', -320, -196, 44, B5, '#4c5266');
  txt(c, 'Risky app blocked', -320, -126, 66, B9, '#14161d');
  c.fillStyle = 'rgba(60,66,82,0.18)'; rr(c, -540, -20, 1080, 26, 13); c.fill(); rr(c, -540, 36, 820, 26, 13); c.fill();
  const tap = press > 0.45 && press < 0.6 ? 0.94 : 1;
  c.save(); c.translate(370, 195); c.scale(tap, tap);
  c.fillStyle = '#e4e7ee'; rr(c, -190, -45, 380, 90, 45); c.fill(); txt(c, 'More details', 0, 14, 40, B7, '#1b2a5a', 'center');
  c.restore();
  if (press > 0.55) {
    c.save(); c.globalAlpha = clamp((press - 0.55) / 0.15);
    c.fillStyle = '#2f6bff'; rr(c, -560, 150, 420, 90, 45); c.fill(); txt(c, 'Install anyway', -350, 209, 40, B7, '#ffffff', 'center');
    c.restore();
  }
  c.restore();
  if (press > 0 && press < 1) {
    const m = ease.inOutCubic(clamp(press / 0.45));
    const x = lerp(1620, 1320, m), y = lerp(1000, 730, m);
    c.save(); c.globalAlpha = clamp(press * 6) * clamp((1 - press) * 6); c.translate(x, y);
    c.fillStyle = '#ffffff'; c.strokeStyle = '#10131b'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 72); c.lineTo(18, 56); c.lineTo(32, 86); c.lineTo(46, 80); c.lineTo(32, 50); c.lineTo(56, 50); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
  c.save(); c.globalAlpha = clamp(k * 2 - 0.4);
  c.fillStyle = 'rgba(8,10,20,0.92)'; rr(c, 360, 850, 1200, 110, 36); c.fill();
  txt(c, 'Android 14: “built for an older version of Android”', 960, 920, 44, B7, COL.bone, 'center');
  c.restore();
}
