// NOCA Short (theme `replay`): drawing primitives of the video-referee look. Pure functions of their arguments; static art is cached offscreen.
import { F, font, measure } from '@engine/type';
import { HEX } from '@engine/palette';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { pointer, rgb, rr } from '@kit/_ui';

export type C = CanvasRenderingContext2D;
export const W = 1080, H = 1920;
/** centre of the safe area (x 40..900) */
export const CX = 470;

export const INK = HEX.ink, INK2 = HEX.ink2, GRAPH = HEX.graphite, ASH = HEX.ash, BONE = HEX.bone, YEL = HEX.signal, RED = HEX.blood, CYAN = HEX.acid;

export const COND = F.archivo(75, 900), CONDB = F.archivo(75, 700), BLACK = F.archivo(100, 900), BOLD = F.archivo(100, 700), MED = F.archivo(100, 500), WIDE = F.archivo(125, 900);
export const MONO = F.mono(500), MONOB = F.mono(700);

export const tw = (s: string, fam: string, size: number, sp = 0) => measure(s, fam, size, sp);

export function text(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.letterSpacing = `${sp}px`;
  c.fillText(s, align === 'center' ? x + sp / 2 : align === 'right' ? x + sp : x, y);
  c.letterSpacing = '0px'; c.textAlign = 'left';
}

/** broadcast italic: a slanted heavy face (the baseline stays put) */
export function slant(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.save(); c.translate(x, y); c.transform(1, 0, -0.16, 1, 0, 0);
  text(c, s, align === 'center' ? -size * 0.05 : 0, 0, size, fam, col, align, sp);
  c.restore();
}

/** a parallelogram whose top edge is shifted right by k */
export function para(c: C, x: number, y: number, w: number, h: number, k: number) {
  c.beginPath(); c.moveTo(x + k, y); c.lineTo(x + w + k, y); c.lineTo(x + w, y + h); c.lineTo(x, y + h); c.closePath();
}

export function box(c: C, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string, lw = 2) {
  rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill();
  if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
}

// ------------------------------------------------------------------ soft shadows (baked once per size)
const shadows = new Map<string, HTMLCanvasElement>();
export function shadow(c: C, x: number, y: number, w: number, h: number, r: number, a = 0.5, dy = 24, blur = 34) {
  const key = `${Math.round(w)}x${Math.round(h)}:${r}:${blur}`;
  let s = shadows.get(key);
  if (!s) {
    s = document.createElement('canvas'); s.width = Math.ceil(w + blur * 4); s.height = Math.ceil(h + blur * 4);
    const g = s.getContext('2d', { willReadFrequently: true })!;
    g.filter = `blur(${blur}px)`; g.fillStyle = '#000';
    g.beginPath(); g.roundRect(blur * 2, blur * 2, w, h, r); g.fill();
    shadows.set(key, s);
  }
  c.save(); c.globalAlpha *= a; c.drawImage(s, x - blur * 2, y - blur * 2 + dy); c.restore();
}

// ------------------------------------------------------------------ the stadium backdrop
export class Backdrop {
  private base = document.createElement('canvas');
  private stripes = document.createElement('canvas');
  constructor() {
    const b = this.base; b.width = W; b.height = H;
    const g = b.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = INK; g.fillRect(0, 0, W, H);
    const glow = (x: number, y: number, r: number, col: string, a: number) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rgb(col, a)); gr.addColorStop(0.5, rgb(col, a * 0.35)); gr.addColorStop(1, rgb(col, 0));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    };
    glow(0, -40, 1150, '#2A5DB0', 0.55);
    glow(1100, 0, 1000, '#1E8FB8', 0.34);
    glow(470, 820, 820, '#20386E', 0.45);
    glow(1080, 1920, 900, '#3A2F78', 0.3);
    // halftone screen fading in from two corners
    for (let y = 0; y < H; y += 22) {
      for (let x = (y / 22) % 2 ? 11 : 0; x < W; x += 22) {
        const k = Math.max(0, 1 - Math.hypot(x - W, y - 420) / 620) + Math.max(0, 1 - Math.hypot(x, y - 1560) / 640);
        if (k <= 0.02) continue;
        g.fillStyle = rgb('#9DC3FF', 0.13 * Math.min(1, k));
        g.beginPath(); g.arc(x, y, 1 + 4.2 * Math.min(1, k), 0, TAU); g.fill();
      }
    }
    const low = g.createLinearGradient(0, 1240, 0, H);
    low.addColorStop(0, rgb('#020611', 0)); low.addColorStop(1, rgb('#020611', 0.55));
    g.fillStyle = low; g.fillRect(0, 1240, W, H - 1240);
    const s = this.stripes; s.width = W + 320; s.height = H;
    const q = s.getContext('2d', { willReadFrequently: true })!;
    q.fillStyle = rgb('#BFD8FF', 0.028);
    for (let x = -160; x < W + 1500; x += 160) {
      q.beginPath(); q.moveTo(x, 0); q.lineTo(x + 58, 0); q.lineTo(x + 58 - 0.62 * H, H); q.lineTo(x - 0.62 * H, H); q.closePath(); q.fill();
    }
  }
  draw(c: C, t: number) {
    c.drawImage(this.base, 0, 0);
    c.drawImage(this.stripes, -(((t * 26) % 160) + 160) % 160, 0);
    const beam = (x0: number, ang: number, spread: number, col: string, a: number) => {
      const ex = x0 + Math.sin(ang) * 2000, ey = -70 + Math.cos(ang) * 2000;
      const g = c.createLinearGradient(x0, -70, x0 + Math.sin(ang) * 1300, -70 + Math.cos(ang) * 1300);
      g.addColorStop(0, rgb(col, a)); g.addColorStop(1, rgb(col, 0));
      c.fillStyle = g; c.beginPath(); c.moveTo(x0 - 10, -70); c.lineTo(x0 + 10, -70); c.lineTo(ex + spread, ey); c.lineTo(ex - spread, ey); c.closePath(); c.fill();
    };
    beam(30, 0.5 + 0.09 * Math.sin(t * 0.9), 170, '#8FD8FF', 0.11);
    beam(60, 0.16 + 0.07 * Math.sin(t * 0.7 + 1.9), 90, '#8FD8FF', 0.08);
    beam(1060, -0.5 + 0.09 * Math.sin(t * 0.8 + 3.1), 170, '#C8E6FF', 0.1);
    beam(1000, -0.14 + 0.07 * Math.sin(t * 1.1 + 4.4), 80, '#FFF0B0', 0.06);
    for (let i = 0; i < 40; i++) {
      const x = W * hash(i, 1, 41) + 14 * Math.sin(t * (0.6 + hash(i, 4, 41)) + i);
      const y = (((H * hash(i, 2, 41) - t * (18 + 34 * hash(i, 3, 41))) % H) + H) % H;
      c.fillStyle = rgb('#D7ECFF', 0.1 + 0.22 * hash(i, 5, 41));
      c.fillRect(x, y, 3, 3);
    }
  }
}

// ------------------------------------------------------------------ broadcast furniture
export type BarKind = 'yellow' | 'navy' | 'red';
/**
 * A ruling bar with slanted ends around one line of slanted caps, centred on cx. `n` = characters typed so far (the plate grows with them);
 * `caret` draws the typing caret; `pop` draws the text from index `at` on as one whole word, scaled by `s` about its own centre.
 */
export function bar(c: C, s: string, cx: number, base: number, size: number, kind: BarKind, o: { n?: number; caret?: boolean; max?: number; pop?: { at: number; s: number } } = {}) {
  if (o.n !== undefined && o.n <= 0) return;
  const max = o.max ?? 700;
  const sp = size * 0.01;
  const fit = tw(s, COND, size, sp) > max ? (size * max) / tw(s, COND, size, sp) : size;
  const full = tw(s, COND, fit, sp);
  const shown = o.n === undefined ? s : s.slice(0, o.n);
  const sw = o.n === undefined ? full : tw(shown, COND, fit, sp);
  const pad = fit * 0.24, h = fit * 1.03, top = base - fit * 0.85, k = h * 0.19;
  const cw = o.caret ? fit * 0.34 : 0;
  const x = cx - full / 2 - pad - k / 2, w = sw + pad * 2 + cw;
  c.save();
  para(c, x + 9, top + 13, w, h, k); c.fillStyle = 'rgba(0,0,0,0.34)'; c.fill();
  para(c, x, top, w, h, k);
  if (kind === 'yellow') {
    const g = c.createLinearGradient(0, top, 0, top + h); g.addColorStop(0, '#FFEA6E'); g.addColorStop(1, '#FFD814'); c.fillStyle = g;
  } else if (kind === 'red') {
    const g = c.createLinearGradient(0, top, 0, top + h); g.addColorStop(0, '#F2453F'); g.addColorStop(1, '#C9231F'); c.fillStyle = g;
  } else c.fillStyle = 'rgba(15,27,51,0.96)';
  c.fill();
  if (kind === 'navy') { c.fillStyle = rgb('#8FB4FF', 0.45); para(c, x + k * 0.96, top, w, 3, k * 0.04); c.fill(); }
  para(c, x - fit * 0.17, top, fit * 0.09, h, k);
  c.fillStyle = kind === 'navy' ? CYAN : kind === 'red' ? YEL : BONE; c.fill();
  const tx = cx - full / 2, ink = kind === 'yellow' ? INK : BONE;
  if (o.pop) {
    // a touch more word space: the slanted A and B otherwise close up into one word at phone size
    const head = s.slice(0, o.pop.at), word = s.slice(o.pop.at), gap = fit * 0.08, hx = tx - gap / 2;
    slant(c, head, hx, base, fit, COND, ink, 'left', sp);
    const wx = hx + tw(head, COND, fit, sp) + gap, mx = wx + tw(word, COND, fit, sp) / 2, my = base - fit * 0.36;
    c.save(); c.translate(mx, my); c.scale(o.pop.s, o.pop.s); c.translate(-mx, -my);
    slant(c, word, wx, base, fit, COND, ink, 'left', sp);
    c.restore();
  } else slant(c, shown, tx, base, fit, COND, ink, 'left', sp);
  if (o.caret) { c.fillStyle = kind === 'yellow' ? INK : YEL; para(c, tx + sw + fit * 0.14, base - fit * 0.72, fit * 0.14, fit * 0.74, fit * 0.1); c.fill(); }
  c.restore();
}

/** the live-replay bug, top left */
export function bug(c: C, t: number) {
  const x = 44, y = 120, w = 352, h = 66;
  c.save();
  para(c, x + 6, y + 9, w, h, 16); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
  para(c, x, y, w, h, 16); c.fillStyle = 'rgba(15,27,51,0.96)'; c.fill();
  c.strokeStyle = GRAPH; c.lineWidth = 2; c.stroke();
  para(c, x, y, 14, h, 16); c.fillStyle = YEL; c.fill();
  const on = 0.5 + 0.5 * Math.cos(t * 7);
  c.fillStyle = rgb(RED, 0.3 * on); c.beginPath(); c.arc(x + 54, y + h / 2, 20, 0, TAU); c.fill();
  c.fillStyle = RED; c.beginPath(); c.arc(x + 54, y + h / 2, 12, 0, TAU); c.fill();
  slant(c, 'REPLAY CHECK', x + 82, y + 47, 40, COND, BONE, 'left', 1.5);
  c.restore();
}

export function illustrationTag(c: C) {
  const s = 'ILLUSTRATION';
  const w = tw(s, BOLD, 30, 2) + 40;
  c.save();
  box(c, 890 - w, 126, w, 52, 26, 'rgba(7,16,31,0.84)', 'rgba(244,246,250,0.55)', 2);
  text(c, s, 890 - w / 2, 163, 30, BOLD, BONE, 'center', 2);
  c.restore();
}

export function badge(c: C, y = 1262) {
  const a = 'NOCA', b = '  ·  Apache-2.0  ·  open source';
  const wa = tw(a, BLACK, 35), wb = tw(b, BOLD, 35);
  const w = wa + wb + 60, x = CX - w / 2;
  c.save();
  box(c, x, y - 33, w, 66, 33, 'rgba(10,20,40,0.93)', rgb(CYAN, 0.8), 2.5);
  text(c, a, x + 30, y + 12, 35, BLACK, YEL);
  text(c, b, x + 30 + wa, y + 12, 35, BOLD, BONE);
  c.restore();
}

export function cameraIcon(c: C, x: number, y: number, s: number, col: string, lens: string) {
  c.save(); c.fillStyle = col;
  rr(c, x - 22 * s, y - 13 * s, 44 * s, 30 * s, 6 * s); c.fill();
  rr(c, x - 9 * s, y - 20 * s, 18 * s, 10 * s, 3 * s); c.fill();
  c.fillStyle = lens; c.beginPath(); c.arc(x, y + 2 * s, 9 * s, 0, TAU); c.fill();
  c.fillStyle = col; c.beginPath(); c.arc(x, y + 2 * s, 4.5 * s, 0, TAU); c.fill();
  c.restore();
}

/** a pill chip centred at (cx, cy); returns its width */
export function chip(c: C, s: string, cx: number, cy: number, size: number, o: { fill: string; col: string; line?: string; fam?: string; cam?: boolean; sc?: number; a?: number } = { fill: INK2, col: BONE }) {
  const fam = o.fam ?? MONOB;
  const icon = o.cam ? size * 1.45 : 0;
  const w = tw(s, fam, size) + size * 1.2 + icon, h = size * 1.72;
  c.save(); c.translate(cx, cy); if (o.sc !== undefined) c.scale(o.sc, o.sc); if (o.a !== undefined) c.globalAlpha *= o.a;
  box(c, -w / 2 + 5, -h / 2 + 9, w, h, h * 0.3, 'rgba(0,0,0,0.35)');
  box(c, -w / 2, -h / 2, w, h, h * 0.3, o.fill, o.line, 3);
  if (o.cam) cameraIcon(c, -w / 2 + size * 0.6 + size * 0.55, -1, size / 36, o.col, o.fill);
  text(c, s, -w / 2 + size * 0.6 + icon, size * 0.35, size, fam, o.col);
  c.restore();
  return w;
}

/** viewfinder corners around a rect */
export function brackets(c: C, x: number, y: number, w: number, h: number, len: number, col: string, lw: number) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'square';
  for (const [px, py, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]] as const) {
    c.beginPath(); c.moveTo(px, py + dy * len); c.lineTo(px, py); c.lineTo(px + dx * len, py); c.stroke();
  }
  c.restore();
}

/** a target reticle locked on a point */
export function reticle(c: C, x: number, y: number, r: number, col: string, rot: number, a = 1) {
  c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha *= a; c.lineCap = 'round';
  const path = () => {
    c.beginPath();
    for (let i = 0; i < 4; i++) { const q = (i * TAU) / 4; c.moveTo(Math.cos(q + 0.28) * r, Math.sin(q + 0.28) * r); c.arc(0, 0, r, q + 0.28, q + TAU / 4 - 0.28); }
    for (let i = 0; i < 4; i++) { const q = (i * TAU) / 4; c.moveTo(Math.cos(q) * (r - 17), Math.sin(q) * (r - 17)); c.lineTo(Math.cos(q) * (r + 19), Math.sin(q) * (r + 19)); }
  };
  path(); c.strokeStyle = INK; c.lineWidth = 15; c.stroke();
  path(); c.strokeStyle = col; c.lineWidth = 7.5; c.stroke();
  c.restore();
}

/** a target lock around a button: corner brackets and edge ticks that close in (k 0..1) */
export function targetLock(c: C, x: number, y: number, w: number, h: number, k: number, col: string) {
  const m = 14 + 130 * (1 - k), L = 44;
  const x0 = x - w / 2 - m, y0 = y - h / 2 - m, x1 = x + w / 2 + m, y1 = y + h / 2 + m;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.globalAlpha *= clamp(k * 4);
  const path = () => {
    c.beginPath();
    for (const [px, py, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) { c.moveTo(px, py + dy * L); c.lineTo(px, py); c.lineTo(px + dx * L, py); }
    c.moveTo(x, y0 - 8); c.lineTo(x, y0 + 8); c.moveTo(x, y1 - 8); c.lineTo(x, y1 + 18); c.moveTo(x0 - 18, y); c.lineTo(x0 + 8, y); c.moveTo(x1 - 8, y); c.lineTo(x1 + 18, y);
  };
  path(); c.strokeStyle = INK; c.lineWidth = 17; c.stroke();
  path(); c.strokeStyle = col; c.lineWidth = 9; c.stroke();
  c.restore();
}

export function cursor(c: C, x: number, y: number, s: number, press = 0) {
  pointer(c, x, y, s, '#FFFFFF', INK, press);
}

/** expanding rings from a point (age in seconds) */
export function ripple(c: C, x: number, y: number, age: number, col: string, r0 = 14, r1 = 130, dur = 0.6, lw = 10) {
  if (age < 0 || age > dur) return;
  const k = age / dur;
  c.save(); c.strokeStyle = col; c.globalAlpha *= 1 - k; c.lineWidth = lw * (1 - k) + 2;
  c.beginPath(); c.arc(x, y, lerp(r0, r1, ease.outCubic(k)), 0, TAU); c.stroke(); c.restore();
}

/** a check mark drawn progressively (k 0..1) */
export function tick(c: C, x: number, y: number, r: number, col: string, lw: number, k = 1) {
  if (k <= 0) return;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - r, y);
  const k1 = clamp(k * 2.2), k2 = clamp((k - 0.45) / 0.55);
  c.lineTo(lerp(x - r, x - r * 0.3, k1), lerp(y, y + r * 0.7, k1));
  if (k2 > 0) c.lineTo(lerp(x - r * 0.3, x + r, k2), lerp(y + r * 0.7, y - r * 0.7, k2));
  c.stroke(); c.restore();
}

// ------------------------------------------------------------------ the diagonal replay wipe
const SKEW = 520, BAND = 250;
/** x of the wipe's centre line at half height, for progress k (0 = off the left edge, 1 = off the right), sine eased */
export const wipeX = (k: number) => lerp(-SKEW / 2 - BAND, W + SKEW / 2 + BAND, (1 - Math.cos(Math.PI * clamp(k))) / 2);
export function clipSide(c: C, xc: number, side: 'new' | 'old') {
  c.beginPath();
  if (side === 'new') { c.moveTo(-60, -40); c.lineTo(xc + SKEW / 2, -40); c.lineTo(xc - SKEW / 2, H + 40); c.lineTo(-60, H + 40); }
  else { c.moveTo(xc + SKEW / 2, -40); c.lineTo(W + 60, -40); c.lineTo(W + 60, H + 40); c.lineTo(xc - SKEW / 2, H + 40); }
  c.closePath(); c.clip();
}
export function wipeBands(c: C, xc: number) {
  const band = (off: number, bw: number, col: string) => {
    c.beginPath();
    c.moveTo(xc + off - bw / 2 + SKEW / 2, -40); c.lineTo(xc + off + bw / 2 + SKEW / 2, -40);
    c.lineTo(xc + off + bw / 2 - SKEW / 2, H + 40); c.lineTo(xc + off - bw / 2 - SKEW / 2, H + 40);
    c.closePath(); c.fillStyle = col; c.fill();
  };
  band(-175, 46, CYAN);
  band(-70, 150, '#0F1B33');
  band(45, 84, YEL);
  band(120, 14, BONE);
}

/** the wipe's word, held still while the bands pass under it, so it can be read */
export function wipePlate(c: C, t: number, at: number, label: string) {
  const k = clamp((t - (at - 0.1)) / 0.12), out = clamp((t - (at + 0.3)) / 0.12);
  if (k <= 0 || out >= 1) return;
  const s = 0.6 + 0.4 * ease.outBack(k);
  c.save(); c.globalAlpha *= 1 - out; c.translate(470, 900); c.rotate(-0.06); c.scale(s, s);
  box(c, -200, -74, 400, 140, 18, INK, YEL, 6);
  slant(c, label, 0, 34, 104, COND, BONE, 'center', 4);
  c.restore();
}
