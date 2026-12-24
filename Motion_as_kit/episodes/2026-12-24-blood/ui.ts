// 2D helpers of the Blood video (theme `pitwall`): timing-wall type, code cards, chips, flags and timing bars.
// Pure functions of their arguments.
import { font, F, measure } from '@engine/type';
import { HEX } from '@engine/palette';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';

export type C = CanvasRenderingContext2D;
export const BLACK = F.archivo(100, 900);
export const BOLD = F.archivo(100, 700);
export const MED = F.archivo(100, 500);
export const WIDE = F.archivo(125, 900);
export const WIDEB = F.archivo(112, 700);
export const COND = F.archivo(75, 900);
export const MONO = F.mono(400);
export const MONOM = F.mono(500);
export const MONOB = F.mono(700);

export const INK: string = HEX.ink, INK2: string = HEX.ink2, GRAPH: string = HEX.graphite, ASH: string = HEX.ash, BONE: string = HEX.bone;
export const RED: string = HEX.signal, AMBER: string = HEX.ember, PURPLE: string = HEX.acid;
export const GREEN = '#3CF29A';

export const sm = (a: number, b: number, t: number) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };
export const inOutSine = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;
export const pr = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
export const ob = (x: number) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x)));

export function rr(c: C, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }
export function box(c: C, x: number, y: number, w: number, h: number, r: number, fill?: string, line?: string, lw = 2) {
  rr(c, x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(); }
}
export function text(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.letterSpacing = `${sp}px`; c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.fillText(s, align === 'center' ? x + sp / 2 : x, y);
  c.letterSpacing = '0px'; c.textAlign = 'left';
}
export const tw = (s: string, fam: string, size: number, sp = 0) => measure(s, fam, size, sp);

/** a rounded chip that pops in at t0; returns its width */
export function chip(c: C, x: number, y: number, s: string, size: number, o: { t?: number; t0?: number; fill?: string; col?: string; line?: string; fam?: string; align?: 'left' | 'center' | 'right'; a?: number } = {}) {
  const fam = o.fam ?? BOLD;
  const w = tw(s, fam, size) + size * 1.3, h = size * 1.75;
  const k = o.t0 === undefined ? 1 : ob(((o.t ?? 0) - o.t0) / 0.28);
  if (k <= 0.001) return w;
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  c.save();
  c.translate(x0 + w / 2, y);
  c.scale(k, k);
  if (o.a !== undefined) c.globalAlpha *= o.a;
  box(c, -w / 2, -h / 2, w, h, size * 0.38, o.fill ?? INK2, o.line, 3);
  text(c, s, 0, size * 0.36, size, fam, o.col ?? BONE, 'center');
  c.restore();
  return w;
}

/** the ILLUSTRATION tag, right aligned at (x, y) */
export function illu(c: C, x = 1876, y = 1056, a = 1) {
  c.save(); c.globalAlpha *= 0.85 * a;
  const s = 'ILLUSTRATION', size = 28;
  const w = tw(s, MONOM, size, 2);
  box(c, x - w - 24, y - 33, w + 24, 44, 8, 'rgba(8,10,14,0.82)');
  text(c, s, x - w - 12, y - 1, size, MONOM, ASH, 'left', 2);
  c.restore();
}

/** a source footnote under a panel */
export function source(c: C, s: string, x: number, y: number, a = 1, align: CanvasTextAlign = 'left', size = 28) {
  c.save(); c.globalAlpha *= a;
  text(c, s, x, y, size, MONOM, ASH, align);
  c.restore();
}

/** the carbon timing-wall background of the 2D beats: weave, sector marks and a slow scan */
export function wall(c: C, t: number, tint = PURPLE) {
  // the carbon panel is slightly see-through: the code city drifts behind it (depth)
  c.fillStyle = hexA(INK, 0.74); c.fillRect(0, 0, 1920, 1080);
  c.save();
  c.globalAlpha = 0.05; c.strokeStyle = BONE; c.lineWidth = 1;
  c.beginPath();
  const off = (t * 14) % 40;
  for (let x = -40 + off; x < 1960; x += 40) { c.moveTo(x, 0); c.lineTo(x - 260, 1080); }
  c.stroke();
  c.globalAlpha = 0.1; c.strokeStyle = BONE; c.lineWidth = 2;
  for (let y = 140; y < 1000; y += 120) { c.beginPath(); c.moveTo(0, y); c.lineTo(1920, y); c.stroke(); }
  c.restore();
  // a soft moving glow
  const gx = 960 + 620 * Math.sin(t * 0.33), gy = 220 + 80 * Math.cos(t * 0.41);
  const g = c.createRadialGradient(gx, gy, 0, gx, gy, 900);
  g.addColorStop(0, hexA(tint, 0.13)); g.addColorStop(0.45, hexA(tint, 0.05)); g.addColorStop(1, hexA(tint, 0));
  c.fillStyle = g; c.fillRect(0, 0, 1920, 1080);
  // sector ticks along the bottom, running
  c.save();
  for (let k = 0; k < 48; k++) {
    const x = ((k * 40 + t * 60) % 1920);
    c.globalAlpha = 0.18 + 0.12 * hash(k, 2);
    c.fillStyle = k % 16 === 0 ? RED : k % 8 === 0 ? PURPLE : GRAPH;
    c.fillRect(x, 1070, 24, 6);
  }
  c.restore();
}

export function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** a section header: red tab + wide label, sliding in from the left */
export function header(c: C, label: string, x: number, y: number, t: number, t0: number, col = RED) {
  const k = pr(t, t0, t0 + 0.35);
  if (k <= 0) return;
  c.save();
  c.globalAlpha *= clamp(k * 1.5);
  const dx = (1 - k) * -80;
  c.fillStyle = col; c.fillRect(x + dx, y - 38, 14, 46);
  text(c, label, x + 30 + dx, y, 40, WIDE, BONE, 'left', 3);
  c.restore();
}

const KEYWORDS = new Set(['pub', 'fn', 'needs', 'provide', 'let', 'test', 'assert', 'fails', 'mut', 'move', 'struct', 'return']);
/** one line of Blood code with light syntax colouring; returns its width */
export function codeLine(c: C, s: string, x: number, y: number, size: number, alpha = 1) {
  c.save(); c.globalAlpha *= alpha;
  const re = /("[^"]*"|\/\/.*$|std(?:\.[A-Za-z_#]+)+|[A-Za-z_][A-Za-z0-9_]*|\d+|\s+|.)/g;
  let px = x;
  for (const m of s.match(re) ?? []) {
    const col = m.startsWith('//') ? ASH : m.startsWith('"') ? GREEN : KEYWORDS.has(m) ? PURPLE : m.startsWith('std.') ? AMBER : /^\d+$/.test(m) ? AMBER : BONE;
    text(c, m, px, y, size, MONOM, col);
    px += tw(m, MONOM, size);
  }
  c.restore();
  return px - x;
}

/** a code card: a window bar with `title`, then lines; `hi` = [line index, from char, to char, k 0..1] highlight boxes */
export function codeCard(c: C, x: number, y: number, w: number, title: string, lines: string[], size: number, o: { hi?: [number, number, number, number][]; hiCol?: string; lineH?: number; reveal?: number } = {}) {
  const lh = o.lineH ?? size * 1.55;
  const h = 72 + lines.length * lh + 30;
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
  box(c, x, y, w, h, 18, '#10131B');
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  box(c, x, y, w, h, 18, undefined, GRAPH, 2);
  c.fillStyle = '#1A1F2B'; rr(c, x, y, w, 60, 18); c.fill(); c.fillRect(x, y + 40, w, 20);
  for (let i = 0; i < 3; i++) { c.fillStyle = [RED, AMBER, GREEN][i]!; c.beginPath(); c.arc(x + 30 + i * 30, y + 30, 8, 0, TAU); c.fill(); }
  text(c, title, x + 130, y + 40, 28, MONOM, ASH);
  const nchar = o.reveal === undefined ? Infinity : o.reveal;
  let used = 0;
  lines.forEach((ln, i) => {
    const yy = y + 72 + (i + 1) * lh - lh * 0.28;
    for (const [li, a, b, k] of o.hi ?? []) {
      if (li !== i || k <= 0) continue;
      const x0 = x + 36 + tw(ln.slice(0, a), MONOM, size), ww = tw(ln.slice(a, b), MONOM, size);
      c.fillStyle = hexA(o.hiCol ?? PURPLE, 0.26); c.fillRect(x0 - 6, yy - size * 1.02, (ww + 12) * k, size * 1.38);
      c.fillStyle = o.hiCol ?? PURPLE; c.fillRect(x0 - 6, yy + size * 0.36, (ww + 12) * k, 4);
    }
    const room = Math.max(0, nchar - used);
    codeLine(c, ln.slice(0, Math.min(ln.length, room)), x + 36, yy, size);
    used += ln.length;
  });
  c.restore();
  return h;
}

/** a timing bar: label left, a bar filling to k of `w`, the value at its end */
export function bar(c: C, x: number, y: number, w: number, h: number, k: number, col: string, label: string, value: string, o: { labelW?: number; size?: number; valueCol?: string } = {}) {
  const lw = o.labelW ?? 320, size = o.size ?? 40;
  text(c, label, x, y + h * 0.66, size, BOLD, BONE);
  const bx = x + lw;
  box(c, bx, y, w, h, 8, '#141923', GRAPH, 2);
  const fw = Math.max(0, Math.min(1, k)) * (w - 8);
  if (fw > 0.5) { c.fillStyle = col; rr(c, bx + 4, y + 4, fw, h - 8, 6); c.fill(); }
  // tick marks
  c.save(); c.globalAlpha *= 0.3; c.fillStyle = INK;
  for (let q = 1; q < 10; q++) c.fillRect(bx + (w * q) / 10, y + 4, 2, h - 8);
  c.restore();
  if (value) text(c, value, bx + w + 28, y + h * 0.7, size * 1.25, MONOB, o.valueCol ?? BONE);
}

/** a waving racing flag */
export function flag(c: C, x: number, y: number, w: number, h: number, t: number, col: string, a = 1) {
  c.save(); c.globalAlpha *= a;
  const base = c.globalAlpha;
  c.fillStyle = '#C9CFDA'; c.fillRect(x - 12, y - 10, 10, h + 180);
  const N = 40;
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N;
    const wob = (u: number) => Math.sin(u * 7 - t * 7) * 16 * u + Math.sin(u * 3 - t * 4) * 8 * u;
    const shade = 0.82 + 0.18 * Math.cos(u0 * 7 - t * 7);
    c.fillStyle = col; c.globalAlpha = base;
    c.beginPath();
    c.moveTo(x + u0 * w, y + wob(u0)); c.lineTo(x + u1 * w + 0.8, y + wob(u1)); c.lineTo(x + u1 * w + 0.8, y + h + wob(u1)); c.lineTo(x + u0 * w, y + h + wob(u0));
    c.closePath(); c.fill();
    c.globalAlpha = base * (1 - shade); c.fillStyle = '#000000'; c.fill();
  }
  c.restore();
}

/** a strike-through drawn over a box from t0 */
export function strike(c: C, x0: number, y: number, x1: number, k: number, col = RED, lw = 9) {
  if (k <= 0) return;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, y + 6); c.lineTo(lerp(x0, x1, k), y - 6); c.stroke(); c.restore();
}

/** a stamp that slams in (scale 1.6 -> 1) */
export function stamp(c: C, s: string, x: number, y: number, size: number, t: number, t0: number, col = RED, rot = -0.08) {
  const k = clamp((t - t0) / 0.18);
  if (t < t0) return;
  const sc = lerp(1.6, 1, ease.outCubic(k));
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(sc, sc); c.globalAlpha *= clamp(k * 2);
  const w = tw(s, BLACK, size, 3) + size;
  box(c, -w / 2, -size * 0.85, w, size * 1.35, 12, 'rgba(11,13,17,0.9)', col, 8);
  text(c, s, 0, size * 0.22, size, BLACK, col, 'center', 3);
  c.restore();
}
