// ui.ts: overlay pieces of the Magnitude video: brass plates, rubber stamps, index cards, typewriter lines, the card-catalogue drawer, the gauge.
// Screen-space Canvas2D, pure functions of the arguments (time comes in as t / t0).
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { F, font, measure } from '@engine/type';
import { HEX } from '@engine/palette';
import { BRASS, PAPER, WOOD, STAMP, MINT, AMBER, EMBER, BONE, INK, rgba, type C } from './art';

export const SERIF = (w = 600) => F.serif(w);
export const SERIFI = (w = 600) => F.serif(w, true);
export const SANS = (w = 800, width = 100) => F.archivo(width, w);
export const MONO = (w = 500) => F.mono(w);
export const TYPE_INK = '#2B2118';

/** 0 before a, 1 after b, eased */
export const prg = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
/** pop with overshoot: 0 before t0, then 0 -> 1 with a spring */
export const pop = (t: number, t0: number, dur = 0.38) => (t <= t0 ? 0 : ease.outBack(clamp((t - t0) / dur)));

export function rrect(c: C, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }

/** a brass plate centred at (cx, cy): engraved caps, four screws, optional small line under the caps. */
export function plate(c: C, text: string, cx: number, cy: number, size: number, o: { a?: number; s?: number; rot?: number; sub?: string; tone?: 'brass' | 'mint' | 'red' | 'ink'; w?: number; subSize?: number } = {}) {
  const tone = o.tone ?? 'brass';
  const pad = size * 0.8;
  const subSize = o.subSize ?? Math.max(24, size * 0.5);
  const tw = Math.max(measure(text, SANS(800, 100), size, size * 0.1), o.sub ? measure(o.sub, MONO(600), subSize, subSize * 0.04) : 0);
  const w = o.w ?? tw + pad * 2, h = o.sub ? size * 1.25 + subSize * 1.5 : size * 1.75;
  c.save();
  c.translate(cx, cy); if (o.rot) c.rotate(o.rot); if (o.s !== undefined) c.scale(o.s, o.s); if (o.a !== undefined) c.globalAlpha *= o.a;
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = size * 0.5; c.shadowOffsetY = size * 0.18;
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
  if (tone === 'brass') { g.addColorStop(0, BRASS.hot); g.addColorStop(0.45, BRASS.mid); g.addColorStop(1, BRASS.dim); }
  else if (tone === 'mint') { g.addColorStop(0, '#A8F0CC'); g.addColorStop(0.5, MINT); g.addColorStop(1, '#3E9F73'); }
  else if (tone === 'red') { g.addColorStop(0, '#E0705F'); g.addColorStop(0.5, STAMP); g.addColorStop(1, '#8E2D22'); }
  else { g.addColorStop(0, '#2D3F37'); g.addColorStop(1, '#16231E'); }
  c.fillStyle = g; rrect(c, -w / 2, -h / 2, w, h, size * 0.22); c.fill();
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.strokeStyle = tone === 'ink' ? 'rgba(242,176,60,0.55)' : 'rgba(255,240,200,0.55)'; c.lineWidth = Math.max(1.5, size * 0.04); rrect(c, -w / 2 + size * 0.1, -h / 2 + size * 0.1, w - size * 0.2, h - size * 0.2, size * 0.14); c.stroke();
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { c.fillStyle = 'rgba(40,25,5,0.55)'; c.beginPath(); c.arc(sx * (w / 2 - size * 0.34), sy * (h / 2 - size * 0.34), size * 0.07, 0, TAU); c.fill(); }
  const ink = tone === 'ink' ? BRASS.hot : '#2A1A06';
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.font = font(SANS(800, 100), size); c.letterSpacing = `${size * 0.1}px`;
  const ty = o.sub ? -h / 2 + size * 0.2 + size * 0.84 : size * 0.34;
  if (tone !== 'ink') { c.fillStyle = 'rgba(255,240,200,0.55)'; c.fillText(text, size * 0.05, ty + size * 0.04); }
  c.fillStyle = ink; c.fillText(text, 0, ty);
  c.letterSpacing = '0px';
  if (o.sub) { c.font = font(MONO(600), subSize); c.letterSpacing = `${subSize * 0.04}px`; c.fillStyle = tone === 'ink' ? 'rgba(242,235,215,0.92)' : 'rgba(42,26,6,0.92)'; c.fillText(o.sub, 0, h / 2 - size * 0.2 - subSize * 0.12); c.letterSpacing = '0px'; }
  c.restore();
  return w;
}

/** the font size (<= size) at which `s` fits in maxW */
export function fitSize(s: string, fam: string, size: number, maxW: number, tracking = 0) {
  const w = measure(s, fam, size, tracking);
  return w > maxW ? size * (maxW / w) : size;
}

/** a rubber stamp that slams at t0: scale 1.9 -> 1 in 0.12 s with a small overshoot, then sits slightly rotated; returns the slam progress 0..1 (1 = landed) */
export function stamp(c: C, text: string, cx: number, cy: number, size: number, rot: number, t: number, t0: number, o: { col?: string; sub?: string; a?: number } = {}) {
  if (t < t0) return 0;
  const k = clamp((t - t0) / 0.14);
  const sc = k < 1 ? lerp(1.9, 1, ease.outCubic(k)) : 1 + 0.05 * Math.exp(-(t - t0 - 0.14) / 0.09) * Math.cos((t - t0 - 0.14) * 30);
  const col = o.col ?? STAMP;
  const tw = measure(text, SANS(900, 100), size, size * 0.06), w = tw + size * 0.9, h = size * (o.sub ? 2.2 : 1.55);
  c.save();
  c.translate(cx, cy); c.rotate(rot); c.scale(sc, sc);
  c.globalAlpha *= (o.a ?? 1) * clamp(k * 3);
  c.strokeStyle = col; c.fillStyle = col; c.lineWidth = size * 0.1;
  rrect(c, -w / 2, -h / 2, w, h, size * 0.12); c.stroke();
  c.lineWidth = size * 0.035; rrect(c, -w / 2 + size * 0.15, -h / 2 + size * 0.15, w - size * 0.3, h - size * 0.3, size * 0.06); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = font(SANS(900, 100), size); c.letterSpacing = `${size * 0.06}px`;
  c.fillText(text, 0, o.sub ? -size * 0.04 : size * 0.36);
  if (o.sub) { c.font = font(MONO(600), size * 0.4); c.letterSpacing = `${size * 0.05}px`; c.fillText(o.sub, 0, size * 0.72); }
  c.letterSpacing = '0px';
  // worn ink: a few paper-coloured specks over the print
  c.globalAlpha = clamp(k * 3) * (o.a ?? 1); c.fillStyle = PAPER.warm;
  for (let i = 0; i < 26; i++) { const sx = (hash(i, 5) - 0.5) * w, sy = (hash(i, 6) - 0.5) * h; c.beginPath(); c.arc(sx, sy, size * (0.015 + 0.03 * hash(i, 7)), 0, TAU); c.fill(); }
  c.restore();
  return k;
}

/** a cream index card (ruled) with a soft shadow; returns nothing. (x, y) = top-left before rotation about the centre. */
export function card(c: C, cx: number, cy: number, w: number, h: number, rot = 0, o: { a?: number; s?: number; ruled?: boolean; margin?: boolean; tone?: string; shadow?: number; lift?: number } = {}) {
  c.save();
  c.translate(cx, cy); c.rotate(rot); if (o.s !== undefined) c.scale(o.s, o.s); if (o.a !== undefined) c.globalAlpha *= o.a;
  const lift = o.lift ?? 1;
  c.shadowColor = `rgba(0,0,0,${0.55 * (o.shadow ?? 1)})`; c.shadowBlur = 38 * lift; c.shadowOffsetY = 16 * lift;
  c.fillStyle = o.tone ?? PAPER.warm; rrect(c, -w / 2, -h / 2, w, h, 10); c.fill();
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(120,90,40,0.16)');
  c.fillStyle = g; rrect(c, -w / 2, -h / 2, w, h, 10); c.fill();
  if (o.ruled !== false) {
    c.strokeStyle = 'rgba(70,110,150,0.28)'; c.lineWidth = 1.6;
    for (let y = -h / 2 + 92; y < h / 2 - 20; y += 46) { c.beginPath(); c.moveTo(-w / 2 + 22, y); c.lineTo(w / 2 - 22, y); c.stroke(); }
    c.strokeStyle = 'rgba(200,60,50,0.55)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-w / 2 + 22, -h / 2 + 52); c.lineTo(w / 2 - 22, -h / 2 + 52); c.stroke();
    if (o.margin) { c.strokeStyle = 'rgba(200,60,50,0.4)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-w / 2 + 96, -h / 2); c.lineTo(-w / 2 + 96, h / 2); c.stroke(); }
  }
  c.restore();
}

/** typewriter text typed from t0 at `cps` characters per second, left aligned at (x, y); returns chars shown. A soft per-char alpha makes the last char land. */
export function typed(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, t: number, t0: number, cps = 34, o: { caret?: boolean; sp?: number; a?: number } = {}) {
  if (t < t0) return 0;
  const n = Math.min(s.length, Math.floor((t - t0) * cps) + 1);
  c.save();
  c.font = font(fam, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = col; if (o.a !== undefined) c.globalAlpha *= o.a;
  if (o.sp) c.letterSpacing = `${o.sp}px`;
  c.fillText(s.slice(0, n), x, y);
  if (o.caret && (n < s.length || Math.floor(t * 3) % 2 === 0)) { const w = measure(s.slice(0, n), fam, size, o.sp ?? 0); c.fillStyle = col; c.globalAlpha *= 0.8; c.fillRect(x + w + 2, y - size * 0.78, size * 0.5, size * 0.92); }
  c.letterSpacing = '0px';
  c.restore();
  return n;
}
export const typedEnd = (s: string, t0: number, cps = 34) => t0 + s.length / cps;

/** a big rolling number (Archivo) with a thousands separator; centred */
export function bigNumber(c: C, s: string, cx: number, y: number, size: number, col: string, o: { a?: number; sp?: number; glow?: number; fam?: string } = {}) {
  c.save();
  c.font = font(o.fam ?? SANS(800, 100), size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  if (o.sp) c.letterSpacing = `${o.sp}px`;
  if (o.a !== undefined) c.globalAlpha *= o.a;
  if (o.glow) { c.shadowColor = rgba(EMBER, 0.9); c.shadowBlur = o.glow; }
  c.fillStyle = col; c.fillText(s, cx, y);
  c.restore();
}

/** a small caps tag line (source / ILLUSTRATION) in Plex Mono on a dark pill, >= 26 px, 90 % alpha */
export function tagLine(c: C, s: string, x: number, y: number, o: { size?: number; col?: string; fill?: string; a?: number; align?: 'left' | 'center' | 'right'; line?: string } = {}) {
  const size = o.size ?? 26, fam = MONO(600), sp = size * 0.08;
  const w = measure(s, fam, size, sp) + size * 1.2, h = size * 1.75;
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  c.fillStyle = o.fill ?? 'rgba(8,17,14,0.82)'; rrect(c, x0, y - h / 2, w, h, h / 2); c.fill();
  c.strokeStyle = o.line ?? rgba(BRASS.mid, 0.55); c.lineWidth = 1.8; rrect(c, x0, y - h / 2, w, h, h / 2); c.stroke();
  c.font = font(fam, size); c.letterSpacing = `${sp}px`; c.fillStyle = o.col ?? BONE; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText(s, x0 + size * 0.6, y + size * 0.34);
  c.letterSpacing = '0px'; c.restore();
  return w;
}

/** a card-catalogue drawer front at (cx, cy), size w x h, `out` 0..1 = pulled toward the viewer (grows, shadow); label in the brass holder */
export function drawer(c: C, cx: number, cy: number, w: number, h: number, label: string, out = 0, lit = 0) {
  const k = 1 + 0.16 * out;
  c.save(); c.translate(cx, cy); c.scale(k, k);
  if (out > 0.01) { c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 50 * out; c.shadowOffsetY = 26 * out; }
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, '#5A3C27'); g.addColorStop(0.5, '#47301F'); g.addColorStop(1, '#2F1F14');
  c.fillStyle = g; rrect(c, -w / 2, -h / 2, w, h, 6); c.fill();
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2.5; rrect(c, -w / 2, -h / 2, w, h, 6); c.stroke();
  c.strokeStyle = 'rgba(255,200,130,0.16)'; c.lineWidth = 1.5; rrect(c, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 4); c.stroke();
  // brass label holder and handle
  const lw = w * 0.52, lh = h * 0.28;
  c.fillStyle = BRASS.mid; rrect(c, -lw / 2, -h * 0.28, lw, lh, 3); c.fill();
  c.fillStyle = PAPER.warm; c.fillRect(-lw / 2 + 4, -h * 0.28 + 4, lw - 8, lh - 8);
  c.fillStyle = TYPE_INK; c.font = font(MONO(600), Math.min(lh * 0.5, 20)); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 0, -h * 0.28 + lh / 2 + 1);
  c.fillStyle = BRASS.hot; c.beginPath(); c.ellipse(0, h * 0.2, w * 0.1, h * 0.09, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(0, h * 0.2 + 2, w * 0.06, h * 0.05, 0, 0, TAU); c.fill();
  if (lit > 0) { c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,200,110,${0.18 * lit})`; rrect(c, -w / 2, -h / 2, w, h, 6); c.fill(); }
  c.restore();
}

/** a horizontal gauge 0..100 % with the project's own numbers: the empty track is the scale (it comes up at o.tTrack), the label and the bar start at t0, the bar fills over o.dur s while its value counts up, and the final number pops as it lands */
export function gauge(c: C, x: number, y: number, w: number, h: number, v: number, col: string, label: string, t: number, t0: number, o: { dur?: number; tTrack?: number } = {}) {
  const dur = o.dur ?? 1.5, tTrack = o.tTrack ?? t0 - 0.3;
  const aT = prg(t, tTrack, tTrack + 0.3), aL = prg(t, t0 - 0.25, t0 + 0.05), k = prg(t, t0, t0 + dur, ease.outCubic);
  if (aT <= 0) return;
  c.save(); c.globalAlpha *= aT;
  c.fillStyle = 'rgba(30,20,10,0.18)'; rrect(c, x, y, w, h, h / 2); c.fill();
  if (k > 0.01) { c.fillStyle = col; rrect(c, x, y, Math.max(h, w * v * k), h, h / 2); c.fill(); }
  c.globalAlpha *= aL;
  c.fillStyle = TYPE_INK; c.font = font(SANS(800, 100), h * 0.9); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText(label, x, y - h * 0.4);
  const land = t0 + dur, pu = t > land ? 1 + 0.1 * Math.exp(-(t - land) / 0.13) : 1;
  c.save(); c.translate(x + w, y - h * 0.4); c.scale(pu, pu); c.textAlign = 'right'; c.fillText(`${Math.round(v * 100 * k)} %`, 0, 0); c.restore();
  c.restore();
}

/** a check mark in a ring, drawn on from t0 */
export function tick(c: C, cx: number, cy: number, r: number, col: string, t: number, t0: number) {
  const k = prg(t, t0, t0 + 0.3, ease.outCubic);
  if (k <= 0) return;
  c.save(); c.strokeStyle = col; c.lineWidth = r * 0.22; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * k); c.stroke();
  if (k > 0.5) { const u = (k - 0.5) * 2; c.beginPath(); c.moveTo(cx - r * 0.42, cy + r * 0.02); c.lineTo(cx - r * 0.1, cy + r * 0.34 * Math.min(1, u * 2)); if (u > 0.5) c.lineTo(cx + r * 0.46 * ((u - 0.5) * 2) - r * 0.1 * (1 - (u - 0.5) * 2), cy + r * 0.34 - r * 0.74 * (u - 0.5) * 2); c.stroke(); }
  c.restore();
}
