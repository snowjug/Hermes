// ui.ts: the video's drawn parts (all 2D, in logical px): birch plaques with laser-engraved type, chips, timer gauges, signal bars, the hop ticket, a padlock.
import { font, measure } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';
import { rr, rgb, lab, txt } from '@kit/_ui';
import { BONE, SIG, BLOOD, ASH, GRAPH, BIRCH, CHAR, MONOB, MONOM, INK } from '@ep/strata';

type C = CanvasRenderingContext2D;
export const EMB = '#FF8A3D';

/** a small pill: filled, outlined, with a mono caps label. Returns its width. */
export function chip(c: C, s: string, cx: number, cy: number, o: { size?: number; col?: string; fill?: string; line?: string; a?: number; k?: number; padX?: number; fam?: string; sp?: number; lw?: number; rot?: number } = {}) {
  const size = o.size ?? 26, fam = o.fam ?? MONOB, sp = o.sp ?? size * 0.12, padX = o.padX ?? size * 0.7;
  const tw = measure(s, fam, size, sp), h = size * 1.85, w = tw + 2 * padX;
  c.save();
  c.translate(cx, cy); if (o.rot) c.rotate(o.rot);
  const k = o.k ?? 1; c.scale(k, k);
  c.globalAlpha *= o.a ?? 1;
  rr(c, -w / 2, -h / 2, w, h, h / 2);
  if (o.fill) { c.fillStyle = o.fill; c.fill(); }
  if (o.line) { c.lineWidth = o.lw ?? 2.5; c.strokeStyle = o.line; c.stroke(); }
  lab(c, s, 0, size * 0.34, size, fam, o.col ?? BONE, { align: 'center', sp });
  c.restore();
  return w * k;
}

/** a birch plywood plaque (a laser-cut part): bevelled, with a few grain lines and a soft shadow */
export function plaque(c: C, x: number, y: number, w: number, h: number, o: { r?: number; rot?: number; a?: number; dark?: boolean } = {}) {
  const r = o.r ?? 26;
  c.save();
  c.translate(x, y); c.rotate(o.rot ?? 0); c.globalAlpha *= o.a ?? 1;
  c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 50; c.shadowOffsetY = 22;
  rr(c, -w / 2, -h / 2, w, h, r); c.fillStyle = o.dark ? '#2A1A10' : BIRCH; c.fill();
  c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
  rr(c, -w / 2, -h / 2, w, h, r); c.clip();
  const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
  if (o.dark) { g.addColorStop(0, '#34211A'); g.addColorStop(1, '#1B100B'); } else { g.addColorStop(0, '#F3E2BA'); g.addColorStop(0.5, '#E6CC9B'); g.addColorStop(1, '#D3B684'); }
  c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
  // grain: long soft streaks
  for (let i = 0; i < 26; i++) {
    const yy = -h / 2 + ((i * 53.7) % h), a = 0.035 + ((i * 17) % 7) * 0.006;
    c.strokeStyle = o.dark ? `rgba(255,220,170,${a * 0.6})` : `rgba(110,72,34,${a})`; c.lineWidth = 1 + (i % 3) * 0.6;
    c.beginPath(); c.moveTo(-w / 2, yy); c.bezierCurveTo(-w / 4, yy + ((i * 7) % 9) - 4, w / 4, yy - ((i * 5) % 9) + 4, w / 2, yy + ((i * 3) % 7) - 3); c.stroke();
  }
  c.restore();
  // bevel: a light top edge, a dark lower edge
  c.save(); c.translate(x, y); c.rotate(o.rot ?? 0); c.globalAlpha *= o.a ?? 1;
  rr(c, -w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3, r - 1); c.lineWidth = 3; c.strokeStyle = 'rgba(255,248,226,0.55)'; c.stroke();
  rr(c, -w / 2, -h / 2, w, h, r); c.lineWidth = 3; c.strokeStyle = 'rgba(40,24,12,0.6)'; c.stroke();
  c.restore();
}

/**
 * Laser engraving: text revealed left to right by a sweeping laser. p = 0..1 sweep progress. The glyphs just behind the beam glow ember and cool to char.
 * Returns the beam x (or NaN before / after).
 */
export function engrave(c: C, s: string, cx: number, y: number, size: number, fam: string, p: number, o: { col?: string; sp?: number; rot?: number } = {}) {
  const sp = o.sp ?? 0, tw = measure(s, fam, size, sp), x0 = cx - tw / 2, bx = x0 + clamp(p) * (tw + 40) - 20;
  c.save();
  c.font = font(fam, size); c.letterSpacing = `${sp}px`; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  // 1. engraved (cooled) part: char, with a faint light lip below
  const fin = p >= 1;
  c.save(); c.beginPath(); c.rect(x0 - 30, y - size * 1.1, fin ? tw + 80 : Math.max(0, bx - 70 - (x0 - 30)), size * 1.5); c.clip();
  c.fillStyle = 'rgba(255,246,222,0.55)'; c.fillText(s, x0, y + 2.5);
  c.fillStyle = o.col ?? CHAR; c.fillText(s, x0, y);
  c.restore();
  // 2. the hot zone: ember glyphs fading to char over 70 px behind the beam
  if (p > 0 && p < 1) {
    const z0 = Math.max(x0 - 30, bx - 70);
    c.save(); c.beginPath(); c.rect(z0, y - size * 1.1, Math.max(0, bx - z0), size * 1.5); c.clip();
    const g = c.createLinearGradient(bx - 70, 0, bx, 0); g.addColorStop(0, o.col ?? CHAR); g.addColorStop(0.35, '#A83C14'); g.addColorStop(1, '#FFD27A');
    c.shadowColor = rgb(EMB, 0.9); c.shadowBlur = 22; c.fillStyle = g; c.fillText(s, x0, y);
    c.restore();
    // the beam
    c.save(); c.globalCompositeOperation = 'lighter';
    const bg = c.createLinearGradient(bx - 34, 0, bx + 34, 0); bg.addColorStop(0, 'rgba(255,140,60,0)'); bg.addColorStop(0.5, 'rgba(255,240,200,0.95)'); bg.addColorStop(1, 'rgba(255,140,60,0)');
    c.fillStyle = bg; c.fillRect(bx - 34, y - size * 1.05, 68, size * 1.4);
    c.restore();
    c.restore();
    return bx;
  }
  c.restore();
  return NaN;
}

/** a countdown gauge: a ring that drains from full (k = 1) to empty */
export function gauge(c: C, x: number, y: number, r: number, k: number, o: { col?: string; a?: number; label?: string; done?: boolean; cancelled?: boolean } = {}) {
  c.save(); c.globalAlpha *= o.a ?? 1;
  c.beginPath(); c.arc(x, y, r + 6, 0, TAU); c.fillStyle = 'rgba(6,10,12,0.82)'; c.fill();
  c.lineWidth = 7; c.lineCap = 'round';
  c.strokeStyle = rgb(ASH, 0.28); c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  const col = o.cancelled ? BLOOD : o.col ?? SIG;
  if (k > 0.001) { c.strokeStyle = col; c.shadowColor = rgb(col, 0.8); c.shadowBlur = 14; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * k); c.stroke(); }
  c.shadowBlur = 0;
  if (o.cancelled) { c.strokeStyle = BLOOD; c.lineWidth = 6; c.beginPath(); c.moveTo(x - r * 0.4, y - r * 0.4); c.lineTo(x + r * 0.4, y + r * 0.4); c.moveTo(x + r * 0.4, y - r * 0.4); c.lineTo(x - r * 0.4, y + r * 0.4); c.stroke(); }
  else if (o.done) { c.strokeStyle = SIG; c.lineWidth = 6; c.beginPath(); c.moveTo(x - r * 0.42, y); c.lineTo(x - r * 0.1, y + r * 0.34); c.lineTo(x + r * 0.46, y - r * 0.32); c.stroke(); }
  else {
    // the hand
    c.strokeStyle = rgb(BONE, 0.85); c.lineWidth = 3; const a = -Math.PI / 2 + TAU * k;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55); c.stroke();
    c.fillStyle = rgb(BONE, 0.85); c.beginPath(); c.arc(x, y, 3.5, 0, TAU); c.fill();
  }
  c.restore();
}

/** signal bars: n of 4 lit */
export function bars(c: C, x: number, y: number, n: number, o: { s?: number; col?: string; a?: number } = {}) {
  const s = o.s ?? 1;
  c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha *= o.a ?? 1;
  for (let i = 0; i < 4; i++) { c.fillStyle = i < n ? (o.col ?? SIG) : rgb(ASH, 0.3); const h = 10 + i * 8; rr(c, i * 12, -h, 8, h, 2.5); c.fill(); }
  c.restore();
}

/** the hop ticket: a small stub with `total` punch positions, `left` still lit */
export function ticket(c: C, x: number, y: number, left: number, total: number, o: { s?: number; a?: number; rot?: number; pulse?: number; label?: string } = {}) {
  const s = o.s ?? 1, w = 196, h = 96;
  c.save(); c.translate(x, y); c.rotate(o.rot ?? 0); c.scale(s, s); c.globalAlpha *= o.a ?? 1;
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 24; c.shadowOffsetY = 10;
  // the stub with notched ends
  c.beginPath(); c.moveTo(-w / 2 + 14, -h / 2); c.lineTo(w / 2 - 14, -h / 2); c.arc(w / 2 - 14, -h / 2 + 14, 14, -Math.PI / 2, 0, false); c.lineTo(w / 2, h / 2 - 14);
  c.arc(w / 2 - 14, h / 2 - 14, 14, 0, Math.PI / 2, false); c.lineTo(-w / 2 + 14, h / 2); c.arc(-w / 2 + 14, h / 2 - 14, 14, Math.PI / 2, Math.PI, false); c.lineTo(-w / 2, -h / 2 + 14); c.arc(-w / 2 + 14, -h / 2 + 14, 14, Math.PI, Math.PI * 1.5, false); c.closePath();
  c.fillStyle = BIRCH; c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0; c.lineWidth = 2.5; c.strokeStyle = 'rgba(40,24,12,0.65)'; c.stroke();
  txt(c, o.label ?? 'HOP LIMIT', 0, -h / 2 + 29, 22, MONOB, CHAR, 'center');
  for (let i = 0; i < total; i++) {
    const px = (i - (total - 1) / 2) * 52, py = 17;
    const lit = i < left;
    c.beginPath(); c.arc(px, py, 17, 0, TAU);
    if (lit) { c.fillStyle = '#1E130C'; c.fill(); c.beginPath(); c.arc(px, py, 8, 0, TAU); c.fillStyle = SIG; c.shadowColor = rgb(SIG, 0.9); c.shadowBlur = 14 * (1 + (o.pulse ?? 0)); c.fill(); c.shadowBlur = 0; }
    else { c.fillStyle = 'rgba(30,19,12,0.16)'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = 'rgba(30,19,12,0.55)'; c.setLineDash([4, 4]); c.stroke(); c.setLineDash([]); }
  }
  c.restore();
}

/** a padlock; open = 0..1 lifts the shackle */
export function padlock(c: C, x: number, y: number, w: number, open: number, col: string, hole = INK) {
  c.save(); c.translate(x, y);
  c.fillStyle = col; c.strokeStyle = col; c.lineWidth = w * 0.13; c.lineCap = 'round';
  rr(c, -w / 2, -w * 0.1, w, w * 0.78, w * 0.12); c.fill();
  const lift = open * w * 0.28;
  c.beginPath(); c.moveTo(-w * 0.3, -w * 0.1); c.lineTo(-w * 0.3, -w * 0.3 - lift); c.arc(0, -w * 0.3 - lift, w * 0.3, Math.PI, 0); c.lineTo(w * 0.3, -w * 0.1 - (open > 0.5 ? w * 0.22 : 0)); c.stroke();
  c.fillStyle = hole; c.beginPath(); c.arc(0, w * 0.26, w * 0.08, 0, TAU); c.fill();
  c.restore();
}

/** a strike-through icon: a circle with a slash */
export function noIcon(c: C, x: number, y: number, r: number, col: string, a = 1) {
  c.save(); c.globalAlpha *= a; c.strokeStyle = col; c.lineWidth = r * 0.16; c.lineCap = 'round';
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  c.beginPath(); c.moveTo(x - r * 0.7, y + r * 0.7); c.lineTo(x + r * 0.7, y - r * 0.7); c.stroke();
  c.restore();
}

/** quote card: char plate with birch text, for the docs' own words */
export function quoteCard(c: C, x: number, y: number, w: number, lines: string[], src: string, o: { size?: number; a?: number; rot?: number; k?: number; col?: string; accent?: string; n?: number } = {}) {
  const size = o.size ?? 40, lh = size * 1.22, h = lines.length * lh + 120;
  c.save(); c.translate(x, y); c.rotate(o.rot ?? 0); const k = o.k ?? 1; c.scale(k, k); c.globalAlpha *= o.a ?? 1;
  c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 44; c.shadowOffsetY = 20;
  rr(c, -w / 2, -h / 2, w, h, 22); c.fillStyle = '#16100C'; c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
  rr(c, -w / 2, -h / 2, w, h, 22); c.lineWidth = 2.5; c.strokeStyle = rgb(o.accent ?? SIG, 0.8); c.stroke();
  c.fillStyle = o.accent ?? SIG; c.fillRect(-w / 2 + 34, -h / 2 + 34, 8, h - 100);
  // o.n = how many characters are typed so far (the docs' words arrive as a typed line with a cursor); undefined = all of it
  let left = o.n ?? Infinity;
  lines.forEach((l, i) => {
    const take = Math.max(0, Math.min(l.length, left)); left -= l.length;
    const by = -h / 2 + 34 + size * 0.95 + i * lh;
    txt(c, l.slice(0, take), -w / 2 + 66, by, size, MONOM, o.col ?? BONE);
    if (o.n !== undefined && take > 0 && take < l.length) { c.fillStyle = o.accent ?? SIG; c.fillRect(-w / 2 + 66 + measure(l.slice(0, take), MONOM, size) + 4, by - size * 0.82, Math.max(4, size * 0.09), size * 0.95); }
  });
  lab(c, src, -w / 2 + 66, h / 2 - 34, 24, MONOB, rgb(ASH, 0.97), { sp: 2.2 });
  c.restore();
}

export { lerp, ease, GRAPH };
