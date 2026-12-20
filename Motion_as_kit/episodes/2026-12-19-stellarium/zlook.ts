// zlook.ts: the `zenith` look's drawing kit: palette, type, HUD frame, captions, glints. Colour-agnostic helpers live in @kit/_ui.
import type { Word } from '@engine/lyrics';
import { F, font, measure } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { rgb, lab, txt, pr, win } from '@kit/_ui';

export { clamp, ease, lerp, TAU, pr, win, rgb, lab, txt, font, measure, F };
export const INK = '#02040C', INK2 = '#070D20', GRAPH = '#1B2644', ASH = '#7E8DB0', BONE = '#EDF2FF', GOLD = '#FFC76B', EMBER = '#FF7A45', RED = '#E0344F', ICE = '#7FE7FF';
export const SERIF = F.serif(600), SERIF4 = F.serif(400), SERIFI = F.serif(600, true), SERIFI4 = F.serif(400, true), MONO = F.mono(400), MONOM = F.mono(500), MONOB = F.mono(600), SANS = F.archivo(100, 700), SANSW = F.archivo(125, 800);
export const sine = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(u));
/** linear-RGB triplet (for LineBatch) from '#RRGGBB' */
export function lin(hex: string, s = 1): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => { const c = v / 255; return (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)) * s; };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}
type C = CanvasRenderingContext2D;

/** corner brackets of the instrument frame */
export function corners(c: C, a = 0.5, m = 34, arm = 30, col = ASH, w = 2) {
  c.save(); c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'square';
  const W = 1920, H = 1080;
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]] as const) {
    c.beginPath(); c.moveTo(x + sx * arm, y); c.lineTo(x, y); c.lineTo(x, y + sy * arm); c.stroke();
  }
  c.restore();
}
/** small letter-spaced mono tag: returns its width */
export function tagText(c: C, s: string, x: number, y: number, o: { size?: number; col?: string; a?: number; align?: CanvasTextAlign; fam?: string; sp?: number } = {}) {
  return lab(c, s, x, y, o.size ?? 22, o.fam ?? MONOM, o.col ?? ASH, { align: o.align, a: o.a ?? 0.9, sp: o.sp ?? (o.size ?? 22) * 0.16 });
}
/** the honesty tag, bottom left */
export function illus(c: C, s = 'ILLUSTRATION · SKY DRAWN BY THE CHANNEL FROM ESA HIPPARCOS DATA, NOT STELLARIUM\u2019S OWN RENDER', a = 1) {
  tagText(c, s, 96, 1054, { size: 20, col: ASH, a: 0.85 * a, sp: 2 });
}
/** a four-point glint (additive look) */
export function glint(c: C, x: number, y: number, r: number, col = BONE, a = 1, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.35);
  g.addColorStop(0, rgb(col, 0.95 * a)); g.addColorStop(1, rgb(col, 0));
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 0.35, 0, TAU); c.fill();
  for (const ang of [0, Math.PI / 2]) {
    c.save(); c.rotate(ang);
    const l = c.createLinearGradient(-r, 0, r, 0);
    l.addColorStop(0, rgb(col, 0)); l.addColorStop(0.5, rgb(col, 0.9 * a)); l.addColorStop(1, rgb(col, 0));
    c.fillStyle = l; c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * 0.045, r, 0); c.quadraticCurveTo(0, r * 0.045, -r, 0); c.fill();
    c.restore();
  }
  c.restore();
}
/** soft radial glow */
export function glow(c: C, x: number, y: number, r: number, col: string, a = 1) {
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgb(col, a)); g.addColorStop(0.35, rgb(col, a * 0.35)); g.addColorStop(1, rgb(col, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.restore();
}
/** a glow with a Gaussian-like falloff: glow()'s linear ramp ends in a visible rim (a Mach-band disc, boosted by the bloom) around a bright point; this one fades out before the radius */
export function softGlow(c: C, x: number, y: number, r: number, col: string, a = 1) {
  c.save(); c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [s, k] of [[0, 1], [0.12, 0.62], [0.25, 0.3], [0.45, 0.1], [0.7, 0.025], [1, 0]] as const) g.addColorStop(s, rgb(col, a * k));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.restore();
}
/** a thin line with an end cap, drawn on over u 0..1 */
export function drawLine(c: C, x0: number, y0: number, x1: number, y1: number, u: number, col: string, w = 2, a = 1) {
  if (u <= 0) return;
  c.save(); c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(lerp(x0, x1, clamp(u)), lerp(y0, y1, clamp(u))); c.stroke(); c.restore();
}

// ------------------------------------------------------------------ captions: serif words that ignite like stars as they are spoken
export interface CapStyle { y: number; size: number; maxW: number; maxWords: number }
export function makeCaps(lines: Parameters<typeof makeChunks>[0], end: number, st: Partial<CapStyle> = {}, plan?: number[][]): CapChunk[] {
  return makeChunks(lines, end, { fam: SERIF, size: st.size ?? 60, maxW: st.maxW ?? 1500, maxWords: st.maxWords ?? 4, gap: 20, tracking: 0.6, plan, hold: 0.55 });
}
/** bottom fade so captions read on any sky */
export function capShade(c: C, a = 1) {
  const g = c.createLinearGradient(0, 860, 0, 1080);
  g.addColorStop(0, rgb(INK, 0)); g.addColorStop(1, rgb(INK, 0.62 * a));
  c.fillStyle = g; c.fillRect(0, 860, 1920, 220);
}
export function drawCaptions(c: C, chunks: CapChunk[], t: number, y = 992, tint = GOLD, a = 1) {
  drawCaps(c, chunks, t, {
    cx: 960, y, rise: 14, lead: 0.05,
    before: (ctx, box) => {
      // a hairline "horizon" under the chunk that grows with the chunk
      ctx.save(); ctx.globalAlpha = 0.35 * box.a * a; ctx.strokeStyle = ASH; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(box.x - 10, box.y + 26); ctx.lineTo(box.x + box.w + 10, box.y + 26); ctx.stroke(); ctx.restore();
    },
    word: (ctx, d) => {
      const on = d.state === 'on', past = d.state === 'past';
      const k = clamp(d.age / 0.22);
      const ign = on || past ? 1 - ease.outCubic(clamp(d.age / 0.5)) : 0;       // the flash of a word that has just started
      ctx.save();
      ctx.font = font(SERIF, d.size); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      const alpha = d.a * a * (d.state === 'future' ? 0.45 : 1);
      ctx.globalAlpha = alpha;
      const sc = on ? 1 + 0.05 * (1 - ease.outCubic(k)) : 1;
      ctx.translate(d.x + d.w / 2, d.y); ctx.scale(sc, sc); ctx.translate(-(d.x + d.w / 2), -d.y);
      if (on || past) { ctx.shadowColor = rgb(GOLD, 0.65 * ign + (on ? 0.22 : 0)); ctx.shadowBlur = 26 * ign + (on ? 10 : 0); }
      ctx.fillStyle = on ? tint : past ? BONE : ASH;
      ctx.fillText(d.s, d.x, d.y);
      ctx.restore();
      if (ign > 0.25) glint(ctx, d.x + 2, d.y - d.size * 0.62, d.size * (0.5 + 0.5 * ign), GOLD, 0.8 * ign * alpha);
    },
  });
}

/** counter formatting */
export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');
export type { Word, CapChunk };
