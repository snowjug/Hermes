// Drawing kit of the Cinetic video: print stock, cards, code panels, chips, the recreated UI (all ILLUSTRATION) and the little effect demos.
// Everything is a pure function of its arguments.
import { font, measure, F } from '@engine/type';
import { clamp, ease, hash, lerp, noise1, TAU } from '@engine/util';
import { rr, rgb } from '@kit/_ui';

export type C = CanvasRenderingContext2D;
export const PAPER = '#F5F0E4', PAPER2 = '#ECE5D3', CARD = '#FFFDF7', INK = '#141219', INK2 = '#23202B', GREY = '#6A6476', SOFT = '#B9B2C1';
export const COBALT = '#1546D8', CORAL = '#E0342A', LAGOON = '#0C8E79', TANGERINE = '#FF6A14', VIOLET = '#6A3BE0', PINK = '#E22B6E', YELLOW = '#FFC93C', BONE = '#F5F0E4';

export const HEAD = F.archivo(100, 900);
export const WIDE = F.archivo(125, 900);
export const COND = F.archivo(75, 900);
export const BODY = F.archivo(100, 700);
export const LIGHT = F.archivo(100, 500);
export const MONO = F.mono(500);
export const MONOB = F.mono(700);
export const HAND = F.serif(600, true);

/** print stock: paper with fibres and flecks, drawn once */
export function paperCanvas(w: number, h: number, base: string, dark = false) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    const x = hash(i, 1) * w, y = hash(i, 2) * h, a = hash(i, 3) * TAU, l = 6 + hash(i, 4) * 30;
    c.strokeStyle = dark ? rgb('#FFFFFF', 0.018 + 0.02 * hash(i, 5)) : rgb(hash(i, 6) < 0.6 ? '#8C7B55' : '#FFFFFF', 0.05 + 0.08 * hash(i, 5));
    c.lineWidth = 0.6 + hash(i, 7);
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3 * noise1(i), y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  for (let i = 0; i < 1500; i++) {
    c.fillStyle = dark ? rgb('#FFFFFF', 0.04 * hash(i, 11)) : rgb('#3B3327', 0.16 * hash(i, 11));
    c.beginPath(); c.arc(hash(i, 12) * w, hash(i, 13) * h, 0.5 + 1.3 * hash(i, 14) ** 3, 0, TAU); c.fill();
  }
  const g = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 1.05);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, dark ? 'rgba(0,0,0,0.42)' : 'rgba(96,76,40,0.13)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  return cv;
}

let shadowSprite: HTMLCanvasElement | null = null;
/** a soft drop shadow under a rounded card, from one pre-blurred sprite (no shadowBlur at frame time) */
export function shadow(c: C, x: number, y: number, w: number, h: number, a = 0.32, spread = 40, dy = 22) {
  if (!shadowSprite) {
    shadowSprite = document.createElement('canvas'); shadowSprite.width = shadowSprite.height = 256;
    const g = shadowSprite.getContext('2d')!;
    g.filter = 'blur(22px)'; g.fillStyle = '#1A1208'; g.beginPath(); g.roundRect(56, 56, 144, 144, 18); g.fill();
  }
  const s = shadowSprite, m = 56, inner = 144, pad = spread;
  const ga = c.globalAlpha; c.globalAlpha = ga * a;
  const xs = [x - pad, x + pad, x + w - pad, x + w + pad], ys = [y - pad + dy, y + pad + dy, y + h - pad + dy, y + h + pad + dy];
  const sx = [m - 40, m + 40, m + inner - 40, m + inner + 40];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const dw = xs[i + 1]! - xs[i]!, dh = ys[j + 1]! - ys[j]!;
    if (dw > 0 && dh > 0) c.drawImage(s, sx[i]!, sx[j]!, sx[i + 1]! - sx[i]!, sx[j + 1]! - sx[j]!, xs[i]!, ys[j]!, dw, dh);
  }
  c.globalAlpha = ga;
}

export function card(c: C, x: number, y: number, w: number, h: number, o: { fill?: string; r?: number; line?: string; lw?: number; shade?: number } = {}) {
  if ((o.shade ?? 1) > 0) shadow(c, x, y, w, h, 0.3 * (o.shade ?? 1));
  rr(c, x, y, w, h, o.r ?? 18); c.fillStyle = o.fill ?? CARD; c.fill();
  if (o.line) { rr(c, x, y, w, h, o.r ?? 18); c.strokeStyle = o.line; c.lineWidth = o.lw ?? 2; c.stroke(); }
}

/** a filled pill with text; returns its width. (cx, cy) is its centre */
export function pill(c: C, s: string, cx: number, cy: number, size: number, o: { fill?: string; col?: string; fam?: string; line?: string; pad?: number; a?: number; s?: number; rot?: number; sp?: number } = {}) {
  const fam = o.fam ?? BODY, sp = o.sp ?? size * 0.02, pad = o.pad ?? size * 0.6;
  const w = measure(s, fam, size, sp) + pad * 2, h = size * 1.75;
  c.save();
  c.translate(cx, cy); if (o.rot) c.rotate(o.rot); if (o.s !== undefined) c.scale(o.s, o.s);
  c.globalAlpha *= o.a ?? 1;
  rr(c, -w / 2, -h / 2, w, h, h / 2);
  if (o.fill !== 'none') { c.fillStyle = o.fill ?? INK; c.fill(); }
  if (o.line) { c.strokeStyle = o.line; c.lineWidth = 3; c.stroke(); }
  c.font = font(fam, size); c.fillStyle = o.col ?? PAPER; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = `${sp}px`;
  c.fillText(s, sp / 2, size * 0.05);
  c.letterSpacing = '0px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.restore();
  return w;
}

export function text(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, o: { align?: CanvasTextAlign; a?: number; sp?: number } = {}) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic';
  if (o.sp) c.letterSpacing = `${o.sp}px`;
  const ga = c.globalAlpha; c.globalAlpha = ga * (o.a ?? 1);
  c.fillText(s, x, y);
  c.globalAlpha = ga; c.letterSpacing = '0px'; c.textAlign = 'left';
}

/** headline letters that drop in one by one with a squash (from t0, `step` apart) */
export function dropWord(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, t: number, t0: number, step = 0.035, o: { align?: 'left' | 'center'; sp?: number; from?: number } = {}) {
  const sp = o.sp ?? 0;
  const widths = [...s].map((ch) => measure(ch, fam, size) + sp);
  const total = widths.reduce((a, b) => a + b, 0) - sp;
  let cx = o.align === 'center' ? x - total / 2 : x;
  c.font = font(fam, size); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  [...s].forEach((ch, i) => {
    const u = t - (t0 + i * step);
    if (u > -0.001) {
      const k = clamp(u / 0.2), back = ease.outBack(k);
      const drop = (1 - back) * -(o.from ?? size * 0.7);
      const squash = u > 0.14 && u < 0.3 ? 1 - 0.12 * Math.sin(((u - 0.14) / 0.16) * Math.PI) : 1;
      c.save();
      c.translate(cx + widths[i]! / 2, y + drop);
      c.scale(2 - squash, squash);
      c.globalAlpha *= clamp(u / 0.07);
      c.fillStyle = col; c.fillText(ch, -(widths[i]! - sp) / 2, 0);
      c.restore();
    }
    cx += widths[i]!;
  });
  return total;
}

/** a hand-drawn ring (ellipse with a wobble), drawn on 0..1 */
export function ring(c: C, cx: number, cy: number, rx: number, ry: number, k: number, col: string, lw = 7, seed = 1) {
  if (k <= 0) return;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath();
  const n = 80;
  for (let i = 0; i <= n * k; i++) {
    const a = -2.4 + (i / n) * TAU * 1.08, w = 1 + 0.035 * noise1(i * 0.13, seed);
    const px = cx + Math.cos(a) * rx * w, py = cy + Math.sin(a) * ry * w + (i / n) * 8;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.stroke(); c.restore();
}

/** a brush underline, drawn on 0..1 */
export function stroke(c: C, x0: number, y: number, x1: number, k: number, col: string, lw = 18, seed = 3) {
  if (k <= 0) return;
  c.save(); c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  const n = 40, m = Math.max(1, Math.round(n * k));
  for (const [dy, w, al] of [[0, lw, 1], [lw * 0.28, lw * 0.35, 0.55], [-lw * 0.3, lw * 0.25, 0.4]] as const) {
    c.globalAlpha = al; c.lineWidth = w; c.beginPath();
    for (let i = 0; i <= m; i++) {
      const u = i / n, px = lerp(x0, x1, u), py = y + dy + 6 * noise1(u * 4, seed) - 3 * Math.sin(u * Math.PI);
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
  }
  c.restore();
}

/** a code line with coloured tokens: [text, colour][]; returns the width. `upto` = characters shown */
export function code(c: C, tokens: [string, string][], x: number, y: number, size: number, upto = 1e9, fam = MONO) {
  c.font = font(fam, size); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  let cx = x, left = upto;
  for (const [s, col] of tokens) {
    const show = s.slice(0, Math.max(0, left));
    left -= s.length;
    c.fillStyle = col; c.fillText(show, cx, y);
    cx += c.measureText(show).width;
    if (left <= 0) break;
  }
  return cx - x;
}

export function caret(c: C, x: number, y: number, size: number, col: string, on: boolean) {
  if (on) { c.fillStyle = col; c.fillRect(x + 4, y - size * 0.82, size * 0.09, size * 1.02); }
}

/** the three traffic dots and a title of a window */
export function windowChrome(c: C, x: number, y: number, w: number, title: string, dark: boolean) {
  [CORAL, YELLOW, LAGOON].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x + 30 + i * 28, y + 30, 8, 0, TAU); c.fill(); });
  text(c, title, x + w / 2, y + 38, 24, MONO, dark ? SOFT : GREY, { align: 'center' });
}

/** the corner tag on every recreated screen (`plate` = an opaque backing where art passes behind it) */
export function illustrationTag(c: C, s: string, x: number, y: number, dark: boolean, a = 1, plate?: string) {
  c.save(); c.globalAlpha *= a;
  const size = 22, w = measure(s, MONO, size, 1) + 28;
  if (plate) { rr(c, x - w, y - 30, w, 40, 8); c.fillStyle = plate; c.fill(); }
  rr(c, x - w, y - 30, w, 40, 8); c.fillStyle = dark ? 'rgba(255,255,255,0.10)' : 'rgba(20,18,25,0.08)'; c.fill();
  text(c, s, x - w + 14, y - 3, size, MONO, dark ? '#E9E4F0' : '#3D3848', { sp: 1 });
  c.restore();
}

/** a launch/demo/explainer mini film (16:9) in a card, animating */
export function miniFilm(c: C, kind: 'launch' | 'demo' | 'explain', x: number, y: number, w: number, t: number) {
  const h = (w * 9) / 16;
  c.save();
  rr(c, x, y, w, h, 12); c.clip();
  if (kind === 'launch') {
    c.fillStyle = INK; c.fillRect(x, y, w, h);
    const k = (t * 0.55) % 1;
    for (let i = 0; i < 26; i++) {
      const a = hash(i, 41) * TAU, r = (0.1 + ((hash(i, 42) + k) % 1)) * w * 0.55;
      c.fillStyle = [COBALT, TANGERINE, PINK, LAGOON][i % 4]!;
      c.beginPath(); c.arc(x + w / 2 + Math.cos(a) * r, y + h / 2 + Math.sin(a) * r * 0.62, 3 + 7 * hash(i, 43), 0, TAU); c.fill();
    }
    const sc = 1 + 0.06 * Math.sin(t * 3.4);
    c.translate(x + w / 2, y + h / 2); c.scale(sc, sc);
    text(c, 'MEET', 0, -h * 0.04, h * 0.2, HEAD, PAPER, { align: 'center' });
    text(c, 'THE NEW THING', 0, h * 0.18, h * 0.13, BODY, TANGERINE, { align: 'center', sp: 2 });
  } else if (kind === 'demo') {
    c.fillStyle = '#EAF0FF'; c.fillRect(x, y, w, h);
    rr(c, x + w * 0.08, y + h * 0.13, w * 0.84, h * 0.74, 10); c.fillStyle = CARD; c.fill();
    text(c, 'INVITE', x + w * 0.14, y + h * 0.29, h * 0.09, MONOB, COBALT, { sp: 2 });
    const sw = Math.floor(t * 0.9) % 2;
    pill(c, sw ? 'Hast du' : 'Haben Sie', x + w * 0.34, y + h * 0.5, h * 0.13, { fill: sw ? CORAL : COBALT, col: '#FFFFFF', s: 1 + 0.12 * Math.max(0, 1 - ((t * 0.9) % 1) * 7) });
    text(c, 'Zeit?', x + w * 0.62, y + h * 0.54, h * 0.15, BODY, INK);
    rr(c, x + w * 0.14, y + h * 0.66, w * 0.5, h * 0.1, 6); c.fillStyle = '#DAD6E2'; c.fill();
    const px = x + w * (0.66 + 0.12 * Math.sin(t * 1.7)), py = y + h * (0.6 + 0.1 * Math.cos(t * 2.1));
    c.fillStyle = INK; c.beginPath(); c.moveTo(px, py); c.lineTo(px, py + 26); c.lineTo(px + 7, py + 20); c.lineTo(px + 18, py + 20); c.closePath(); c.fill();
  } else {
    c.fillStyle = '#0B0E22'; c.fillRect(x, y, w, h);
    for (let i = 0; i < 40; i++) { c.fillStyle = rgb('#FFFFFF', 0.25 + 0.5 * hash(i, 61)); c.fillRect(x + hash(i, 62) * w, y + hash(i, 63) * h, 2, 2); }
    const ex = x + w * 0.66, ey = y + h * 0.56;
    c.strokeStyle = rgb('#8FA8FF', 0.55); c.lineWidth = 2; c.setLineDash([6, 8]);
    c.beginPath(); c.ellipse(ex, ey, w * 0.2, h * 0.16, -0.35, 0, TAU); c.stroke(); c.setLineDash([]);
    const sun = c.createRadialGradient(x + w * 0.15, y + h * 0.4, 4, x + w * 0.15, y + h * 0.4, h * 0.3);
    sun.addColorStop(0, '#FFF3C4'); sun.addColorStop(0.45, '#FFB21F'); sun.addColorStop(1, 'rgba(255,140,0,0)');
    c.fillStyle = sun; c.beginPath(); c.arc(x + w * 0.15, y + h * 0.4, h * 0.3, 0, TAU); c.fill();
    c.fillStyle = '#3E7BFA'; c.beginPath(); c.arc(ex, ey, h * 0.13, 0, TAU); c.fill();
    c.fillStyle = '#1E8E5A'; c.beginPath(); c.arc(ex - 6, ey - 5, h * 0.05, 0, TAU); c.fill();
    const a = t * 1.3, mx = ex + Math.cos(a) * w * 0.2 * Math.cos(-0.35) - Math.sin(a) * h * 0.16 * Math.sin(-0.35), my = ey + Math.cos(a) * w * 0.2 * Math.sin(-0.35) + Math.sin(a) * h * 0.16 * Math.cos(-0.35);
    c.fillStyle = '#D9D9DE'; c.beginPath(); c.arc(mx, my, h * 0.055, 0, TAU); c.fill();
    text(c, 'why not every month?', x + w * 0.06, y + h * 0.9, h * 0.1, BODY, '#E8E6FF');
  }
  c.restore();
}

/** one of the eight compositing effects, as a tiny looping demo inside (x,y,w,h) */
export function effectDemo(c: C, i: number, x: number, y: number, w: number, h: number, t: number) {
  c.save(); rr(c, x, y, w, h, 10); c.clip();
  const k = (t * 0.8 + i * 0.13) % 1;
  const bgA = [COBALT, CORAL, LAGOON, VIOLET, INK, TANGERINE, PINK, INK2][i]!;
  c.fillStyle = bgA; c.fillRect(x, y, w, h);
  const cx = x + w / 2, cy = y + h / 2;
  if (i === 0) { // resolution cut: blocks refine
    const step = Math.max(6, Math.round(44 * (1 - ease.outCubic(clamp(k * 1.6)))));
    for (let by = y; by < y + h; by += step) for (let bx = x; bx < x + w; bx += step) {
      const d = Math.hypot(bx + step / 2 - cx, (by + step / 2 - cy) * 1.3);
      c.fillStyle = d < h * 0.33 ? PAPER : d < h * 0.5 ? TANGERINE : bgA;
      c.fillRect(bx, by, step + 1, step + 1);
    }
  } else if (i === 1) { // advancing matte: a jagged edge brings the next picture
    const edge = x - 40 + (w + 80) * ease.inOutCubic(clamp(k * 1.25));
    c.fillStyle = PAPER; c.beginPath(); c.moveTo(x, y);
    for (let j = 0; j <= 14; j++) c.lineTo(edge + 26 * noise1(j * 0.9, 5) + (j % 2) * 14, y + (h * j) / 14);
    c.lineTo(x, y + h); c.closePath(); c.fill();
    c.fillStyle = INK; c.beginPath(); c.arc(cx - 40, cy, h * 0.26, 0, TAU); c.fill();
  } else if (i === 2) { // open a seam: two dark leaves with a bright seam part to show the next picture
    const g = w * 0.36 * ease.outCubic(clamp((k - 0.1) * 2));
    c.fillStyle = INK2; c.fillRect(x, y, w / 2 - g, h); c.fillRect(cx + g, y, w / 2, h);
    c.fillStyle = TANGERINE; c.fillRect(cx - g - 5, y, 5, h); c.fillRect(cx + g, y, 5, h);
    text(c, 'SEAM', cx, cy + 16, 46, HEAD, PAPER, { align: 'center', a: clamp(g / 60) });
  } else if (i === 3) { // moving bands
    for (let j = 0; j < 6; j++) {
      const u = ease.outCubic(clamp(k * 1.7 - j * 0.09)), off = (1 - u) * (j % 2 ? w : -w);
      c.fillStyle = [PAPER, TANGERINE, PAPER, YELLOW, PAPER, TANGERINE][j]!;
      c.fillRect(x + off + (j % 2 ? 6 : 30), y + 8 + (j * (h - 16)) / 6, w - 48, (h - 16) / 6 - 6);
    }
  } else if (i === 4) { // ink transfer: dots fly from a circle to a square
    for (let j = 0; j < 90; j++) {
      const a = hash(j, 71) * TAU, r = Math.sqrt(hash(j, 72)) * h * 0.3;
      const x0 = cx - w * 0.25 + Math.cos(a) * r, y0 = cy + Math.sin(a) * r;
      const x1 = cx + w * 0.25 + (hash(j, 73) - 0.5) * h * 0.55, y1 = cy + (hash(j, 74) - 0.5) * h * 0.55;
      const u = ease.inOutCubic(clamp(k * 1.5 - hash(j, 75) * 0.35));
      c.fillStyle = u > 0.5 ? CORAL : '#6FA8FF';
      c.beginPath(); c.arc(lerp(x0, x1, u), lerp(y0, y1, u) - Math.sin(u * Math.PI) * 34 * hash(j, 76), 5.5, 0, TAU); c.fill();
    }
  } else if (i === 5) { // focus
    const blur = (1 - ease.outCubic(clamp(k * 1.8))) * 26;
    c.textAlign = 'center';
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * TAU;
      text(c, 'FOCUS', cx + Math.cos(a) * blur, cy + 18 + Math.sin(a) * blur, 56, HEAD, INK, { align: 'center', a: blur > 1 ? 0.22 : j === 0 ? 1 : 0 });
    }
  } else if (i === 6) { // passing images behind a protected read
    for (let j = 0; j < 6; j++) {
      const u = ((t * 1.1 + j / 6) % 1), px = x + w + 40 - u * (w + 200);
      c.fillStyle = [PAPER, YELLOW, LAGOON, TANGERINE, COBALT, PAPER][j]!;
      rr(c, px, y + 14 + (j % 3) * (h - 70) / 3, 120, 60, 8); c.fill();
    }
    pill(c, 'your line', cx, cy, 26, { fill: INK, col: PAPER });
  } else { // light on contact
    const u = clamp((k - 0.25) * 2);
    const bx = cx, by = cy + 10 - 60 * Math.abs(Math.cos(clamp(k / 0.25) * Math.PI * 0.5));
    c.strokeStyle = rgb(YELLOW, 1 - u); c.lineWidth = 10 * (1 - u) + 1;
    c.beginPath(); c.ellipse(cx, cy + 34, 20 + u * w * 0.5, 6 + u * 28, 0, 0, TAU); c.stroke();
    c.fillStyle = PAPER; c.fillRect(x + 30, cy + 40, w - 60, 4);
    c.fillStyle = TANGERINE; c.beginPath(); c.arc(bx, k < 0.25 ? by : cy + 22, 18, 0, TAU); c.fill();
  }
  c.restore();
}
