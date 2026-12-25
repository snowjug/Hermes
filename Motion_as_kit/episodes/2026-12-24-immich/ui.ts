// 2D helpers of the Immich video (theme `keepsake`): type, chips, the recreated Immich UI pieces and small icons.
// Pure functions of their arguments.
import { font, F, measure } from '@engine/type';
import { HEX } from '@engine/palette';
import { clamp, ease, lerp, TAU } from '@engine/util';

export type C = CanvasRenderingContext2D;
export const BLACK = F.archivo(100, 900);
export const BOLD = F.archivo(100, 700);
export const MED = F.archivo(100, 500);
export const WIDE = F.archivo(125, 900);
export const MONO = F.mono(500);
export const MONOB = F.mono(700);

export const INK: string = HEX.ink, INK2: string = HEX.ink2, GRAPH: string = HEX.graphite, ASH: string = HEX.ash, BONE: string = HEX.bone;
export const BLUE: string = HEX.signal, AMBER: string = HEX.ember, RED: string = HEX.blood, GREEN: string = HEX.acid;
/** the recreated app's own dark-mode accent */
export const APPBLUE = '#ADCBFA';

export const sm = (a: number, b: number, t: number) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
export const pr = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
export const ob = (x: number) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x)));
/** fade in from a (over fi), out before b (over fo) */
export const win = (t: number, a: number, b: number, fi = 0.18, fo = 0.18) => clamp((t - a) / fi) * clamp((b - t) / fo);

export function box(c: C, x: number, y: number, w: number, h: number, r: number, fill?: string, line?: string, lw = 2) {
  // large panels lift off the wall with a soft shadow
  if (fill && w >= 480 && h >= 240) {
    for (const [g, dy, a] of [[44, 30, 0.14], [22, 18, 0.2], [8, 8, 0.22]] as const) {
      c.fillStyle = `rgba(0,0,0,${a})`; c.beginPath(); c.roundRect(x - g / 2, y - g / 2 + dy, w + g, h + g, r + g / 2); c.fill();
    }
  }
  c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(); }
}
export function text(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.letterSpacing = `${sp}px`; c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.fillText(s, align === 'center' ? x + sp / 2 : x, y);
  c.letterSpacing = '0px'; c.textAlign = 'left';
}
export const tw = (s: string, fam: string, size: number, sp = 0) => measure(s, fam, size, sp);

/** a kinetic headline: each word rises out of its own mask (at times[j], else tIn + j * 0.05) and leaves upward before tOut */
export function headline(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, t: number, tIn: number, o: { times?: number[]; tOut?: number; align?: 'left' | 'center'; hi?: number } = {}) {
  const out = o.tOut === undefined ? 0 : ease.inCubic(clamp((t - (o.tOut - 0.2)) / 0.2));
  if (out >= 1) return;
  const words = s.split(' '), ws = words.map((w) => tw(w, fam, size));
  const space = tw('a a', fam, size) - 2 * tw('a', fam, size);
  let wx = o.align === 'left' ? x : x - (ws.reduce((a, b) => a + b, 0) + space * (words.length - 1)) / 2;
  words.forEach((w, j) => {
    const u = clamp((t - (o.times?.[j] ?? tIn + j * 0.05)) / 0.3);
    if (u > 0) {
      c.save();
      c.globalAlpha *= clamp(u * 3) * (1 - out);
      if (u < 1) { c.beginPath(); c.rect(wx - size * 0.15, y - size * 1.05, ws[j]! + size * 0.3, size * 1.38); c.clip(); }
      text(c, w, wx, y + (1 - ease.outCubic(u)) * size * 0.95 - out * size * 0.6, size, fam, j === o.hi ? HEX.ember : col);
      c.restore();
    }
    wx += ws[j]! + space;
  });
}

/** the entrance of a large panel: from 86 % with a soft overshoot and a quick fade (never from nothing) */
export const rise = (t: number, t0: number, dur = 0.45) => {
  const u = clamp((t - t0) / dur);
  return { u, s: 0.86 + 0.14 * ob(u), a: clamp(u * 4) };
};

/** a soft dark plate behind text that sits over photos */
export function scrim(c: C, cx: number, cy: number, rx: number, ry: number, a = 0.82) {
  c.save(); c.translate(cx, cy); c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(12,10,20,${a})`); g.addColorStop(0.55, `rgba(12,10,20,${a * 0.75})`); g.addColorStop(1, 'rgba(12,10,20,0)');
  c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2);
  c.restore();
}

/** a rounded chip that pops in at t0 (centred unless align says otherwise); returns its width */
export function chip(c: C, x: number, y: number, s: string, size: number, o: { t?: number; t0?: number; fill?: string; col?: string; line?: string; fam?: string; align?: 'left' | 'center' | 'right'; a?: number; pad?: number } = {}) {
  const fam = o.fam ?? BOLD;
  const w = tw(s, fam, size) + size * (o.pad ?? 1.3), h = size * 1.75;
  const k = o.t0 === undefined ? 1 : ob(((o.t ?? 0) - o.t0) / 0.3);
  if (k <= 0.001) return w;
  const x0 = (o.align ?? 'center') === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  c.save();
  c.translate(x0 + w / 2, y);
  c.scale(k, k);
  if (o.a !== undefined) c.globalAlpha *= o.a;
  box(c, -w / 2, -h / 2, w, h, h / 2, o.fill ?? INK2, o.line, 3);
  text(c, s, 0, size * 0.35, size, fam, o.col ?? BONE, 'center');
  c.restore();
  return w;
}

/** the ILLUSTRATION tag, right aligned at (x, y) (y = bottom of the tag) */
export function illu(c: C, x = 1880, y = 72, a = 1) {
  if (a <= 0) return;
  c.save(); c.globalAlpha *= 0.9 * a;
  const s = 'ILLUSTRATION', size = 28, w = tw(s, MONO, size, 2);
  box(c, x - w - 28, y - 42, w + 28, 46, 10, 'rgba(12,10,20,0.85)', 'rgba(157,153,187,0.45)', 2);
  text(c, s, x - w - 14, y - 9, size, MONO, ASH, 'left', 2);
  c.restore();
}

/** the source of a recreated screen, under the ILLUSTRATION tag */
export function illuCredit(c: C, s: string, x = 1880, y = 112) {
  const size = 28, w = tw(s, MONO, size);
  box(c, x - w - 28, y - 32, w + 28, 44, 10, 'rgba(12,10,20,0.85)');
  text(c, s, x - 14, y, size, MONO, ASH, 'right');
}

/** the project name chip (top left) */
export function namechip(c: C, a = 1, x = 44, y = 36) {
  if (a <= 0) return;
  c.save(); c.globalAlpha *= a;
  const w = 188 + 30;
  box(c, x, y, w, 64, 32, 'rgba(12,10,20,0.86)', 'rgba(157,153,187,0.4)', 2);
  flower(c, x + 38, y + 32, 20);
  text(c, 'immich', x + 68, y + 45, 40, BOLD, BONE);
  c.restore();
}

/** a five-petal mark in the app's colours (as in its own UI) */
export function flower(c: C, x: number, y: number, r: number) {
  const cols = ['#FA2921', '#ED79B5', '#FFB400', '#1E83F7', '#18C249'];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 5;
    c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2);
    c.fillStyle = cols[i]!;
    c.beginPath(); c.ellipse(0, -r * 0.55, r * 0.36, r * 0.5, 0, 0, TAU); c.fill();
    c.restore();
  }
}

/** the web app's sidebar icons, one distinct shape per entry (about 30 px, centred at (x, y)) */
export function navIcon(c: C, name: string, x: number, y: number, col: string) {
  c.save(); c.translate(x, y); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 3.2; c.lineJoin = 'round'; c.lineCap = 'round';
  const line = (p: number[]) => { c.beginPath(); c.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!); c.stroke(); };
  if (name === 'Photos') {
    box(c, -15, -13, 30, 26, 4, undefined, col, 3.2); line([-12, 9, -4, 0, 2, 6, 7, 1, 12, 7]); c.beginPath(); c.arc(6, -5, 3.2, 0, TAU); c.fill();
  } else if (name === 'Explore') magnifier(c, 0, 0, 18, col, 3.5);
  else if (name === 'Map') { line([-15, -10, -5, -14, 5, -10, 15, -14, 15, 10, 5, 14, -5, 10, -15, 14, -15, -10]); line([-5, -14, -5, 10]); line([5, -10, 5, 14]); }
  else if (name === 'Sharing') {
    c.beginPath(); c.arc(-5, -6, 6, 0, TAU); c.stroke(); c.beginPath(); c.arc(-5, 14, 11, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
    c.beginPath(); c.arc(9, -5, 4.5, 0, TAU); c.stroke(); c.beginPath(); c.arc(10, 13, 8, Math.PI * 1.35, Math.PI * 1.95); c.stroke();
  } else if (name === 'Favorites') {
    c.beginPath(); c.moveTo(0, 13); c.bezierCurveTo(-24, -2, -13, -20, 0, -7); c.bezierCurveTo(13, -20, 24, -2, 0, 13); c.stroke();
  } else if (name === 'Albums') { box(c, -10, -14, 24, 22, 4, undefined, col, 3.2); line([-15, -6, -15, 13, 9, 13]); }
  else if (name === 'Archive') { box(c, -15, -13, 30, 8, 2, undefined, col, 3.2); line([-12, -5, -12, 13, 12, 13, 12, -5]); line([-5, 1, 5, 1]); }
  else { line([-12, -8, 12, -8]); line([-5, -8, -4, -13, 4, -13, 5, -8]); line([-9, -8, -7, 13, 7, 13, 9, -8]); line([-3, -2, -3, 7]); line([3, -2, 3, 7]); }
  c.restore();
}

export function magnifier(c: C, x: number, y: number, r: number, col: string, lw = 4) {
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath(); c.arc(x - r * 0.15, y - r * 0.15, r * 0.62, 0, TAU); c.stroke();
  c.beginPath(); c.moveTo(x + r * 0.3, y + r * 0.3); c.lineTo(x + r * 0.8, y + r * 0.8); c.stroke();
}

/**
 * The app's search box: "Search your photos" until typing starts; `q` is typed from t0 over dur. Returns typed count.
 */
export function searchBar(c: C, x: number, y: number, w: number, h: number, q: string, t: number, t0: number, dur: number, o: { a?: number; mode?: string } = {}) {
  c.save(); c.globalAlpha *= o.a ?? 1;
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(x - 6, y + 4, w + 12, h + 8, (h + 8) / 2); c.fill();
  box(c, x, y, w, h, h / 2, '#212124', 'rgba(173,203,250,0.55)', 3);
  magnifier(c, x + h * 0.62, y + h / 2, h * 0.24, APPBLUE, h * 0.065);
  const size = h * 0.46, tx = x + h * 1.12;
  const n = t < t0 ? 0 : Math.min(q.length, Math.floor(q.length * clamp((t - t0) / dur) + 1e-6));
  if (n === 0) text(c, 'Search your photos', tx, y + h * 0.66, size * 0.92, MED, '#8a8a93');
  else {
    const shown = q.slice(0, n);
    text(c, shown, tx, y + h * 0.66, size, BOLD, BONE);
    if (n < q.length || Math.floor(t * 3) % 2 === 0) { c.fillStyle = APPBLUE; c.fillRect(tx + tw(shown, BOLD, size) + 6, y + h * 0.24, 4, h * 0.52); }
  }
  if (o.mode) chip(c, x + w - 24, y + h / 2, o.mode, h * 0.28, { align: 'right', fill: 'rgba(173,203,250,0.18)', col: APPBLUE, fam: BOLD });
  c.restore();
  return n;
}

/** a small home server glyph */
export function serverGlyph(c: C, x: number, y: number, s: number, col: string) {
  c.save(); c.translate(x, y); c.scale(s, s);
  for (let k = 0; k < 3; k++) { box(c, -30, -36 + k * 26, 60, 20, 5, undefined, col, 4); c.fillStyle = col; c.beginPath(); c.arc(18, -26 + k * 26, 3.4, 0, TAU); c.fill(); }
  c.restore();
}

export function cloudGlyph(c: C, x: number, y: number, s: number, col: string, fill?: string) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath();
  c.moveTo(-70, 30);
  c.bezierCurveTo(-106, 30, -106, -22, -66, -22);
  c.bezierCurveTo(-60, -66, 0, -74, 20, -40);
  c.bezierCurveTo(38, -58, 80, -44, 74, -12);
  c.bezierCurveTo(108, -8, 104, 30, 70, 30);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  c.strokeStyle = col; c.lineWidth = 5; c.stroke();
  c.restore();
}

export function wifi(c: C, x: number, y: number, r: number, col: string, lw = 7) {
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  for (const k of [1, 0.66, 0.33]) { c.beginPath(); c.arc(x, y, r * k, -Math.PI * 0.78, -Math.PI * 0.22); c.stroke(); }
  c.fillStyle = col; c.beginPath(); c.arc(x, y - 2, lw * 0.8, 0, TAU); c.fill();
}

export function checkMark(c: C, x: number, y: number, r: number, col: string, lw = 6, k = 1) {
  if (k <= 0) return;
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  const a = [x - r, y], b = [x - r * 0.3, y + r * 0.7], d = [x + r, y - r * 0.7];
  c.beginPath(); c.moveTo(a[0]!, a[1]!);
  if (k < 0.45) { const u = k / 0.45; c.lineTo(lerp(a[0]!, b[0]!, u), lerp(a[1]!, b[1]!, u)); }
  else { const u = (k - 0.45) / 0.55; c.lineTo(b[0]!, b[1]!); c.lineTo(lerp(b[0]!, d[0]!, u), lerp(b[1]!, d[1]!, u)); }
  c.stroke();
}

export function star(c: C, x: number, y: number, r: number, col: string) {
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.44 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  c.closePath(); c.fill();
}

export function arrow(c: C, x0: number, y0: number, x1: number, y1: number, col: string, lw = 6, k = 1, head = 22) {
  if (k <= 0) return;
  const x = lerp(x0, x1, k), y = lerp(y0, y1, k), a = Math.atan2(y1 - y0, x1 - x0);
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke();
  c.fillStyle = col; c.beginPath(); c.moveTo(x + Math.cos(a) * head * 0.5, y + Math.sin(a) * head * 0.5);
  c.lineTo(x - Math.cos(a - 0.5) * head, y - Math.sin(a - 0.5) * head); c.lineTo(x - Math.cos(a + 0.5) * head, y - Math.sin(a + 0.5) * head); c.closePath(); c.fill();
}

/** a numbers strip standing in for an embedding vector (bars, no digits: nothing here is a real value) */
export function vector(c: C, x: number, y: number, w: number, h: number, seed: number, k: number, col: string, n = 14) {
  box(c, x, y, w, h, 12, 'rgba(12,10,20,0.88)', col, 2);
  const step = (w - 24) / n;
  for (let i = 0; i < n; i++) {
    const v = Math.sin(seed * 7.13 + i * 2.37) * 0.5 + Math.sin(seed * 3.1 + i * 5.9) * 0.45;
    const u = clamp(k * (n + 4) - i);
    const bh = (h * 0.36) * v * u;
    c.fillStyle = v >= 0 ? col : AMBER;
    c.fillRect(x + 12 + i * step + 2, y + h / 2 - Math.max(0, bh), step - 5, Math.abs(bh) + 1.5);
  }
}
