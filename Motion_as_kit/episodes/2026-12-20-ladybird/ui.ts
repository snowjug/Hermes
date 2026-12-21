// ui.ts: the 2D vocabulary of the Ladybird video (theme `isocity`): dark glass panels with a coloured edge, process labels that hang from a building by a leader
// line, outlined chips, heavy stamps, a typed headline and the word-by-word captions (the current word on a cyan pill).
import { F, font, measure } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';
import { rr, lab, txt, rgb, mix, pr, ob, win, punch, sparks, lin, hatch } from '@kit/_ui';
import type { WordDraw } from '@kit/_caps';
import { INK, INK2, GRAPH, ASH, BONE, SIG, EMB, RED, MINT, ACC } from '@ep/pav';

export { rr, lab, txt, rgb, mix, pr, ob, win, punch, sparks, lin, hatch, clamp, ease, lerp, TAU, INK, INK2, GRAPH, ASH, BONE, SIG, EMB, RED, MINT, ACC };
export type C = CanvasRenderingContext2D;
export const HEAVY = F.archivo(100, 900), HEAVYW = F.archivo(125, 900), BOLD = F.archivo(100, 700), MED = F.archivo(100, 500), COND = F.archivo(75, 700);
export const MONO = F.mono(500), MONOB = F.mono(600), MONOL = F.mono(400);
const W = 1920, H = 1080;
export { W, H };

/** a dark glass panel, optional coloured edge */
export function glass(c: C, x: number, y: number, w: number, h: number, o: { acc?: string; a?: number; r?: number; fill?: string; lw?: number } = {}) {
  const r = o.r ?? 16;
  c.save(); c.globalAlpha *= o.a ?? 1;
  // no shadowBlur (it is the slowest thing a software canvas does): two offset dark layers give the lift
  rr(c, x + 4, y + 12, w, h, r); c.fillStyle = 'rgba(2,6,18,0.32)'; c.fill();
  rr(c, x + 2, y + 6, w, h, r); c.fillStyle = 'rgba(2,6,18,0.3)'; c.fill();
  rr(c, x, y, w, h, r); c.fillStyle = o.fill ?? 'rgba(8,14,34,0.88)'; c.fill();
  if (o.acc) { c.lineWidth = o.lw ?? 2.5; c.strokeStyle = rgb(o.acc, 0.95); rr(c, x, y, w, h, r); c.stroke(); }
  c.restore();
}

/** an outlined or filled pill centred at (cx, cy); returns its width */
export function chip(c: C, s: string, cx: number, cy: number, o: { size?: number; acc?: string; fill?: string; col?: string; a?: number; sc?: number; fam?: string; sp?: number; lw?: number } = {}) {
  const size = o.size ?? 28, fam = o.fam ?? MONOB, sp = o.sp ?? size * 0.1;
  const tw = measure(s, fam, size, sp), padX = size * 0.8, h = size * 1.85, w = tw + 2 * padX;
  c.save(); c.translate(cx, cy); if (o.sc !== undefined) c.scale(o.sc, o.sc); c.globalAlpha *= o.a ?? 1;
  rr(c, -w / 2, -h / 2, w, h, h / 2);
  if (o.fill) { c.fillStyle = o.fill; c.fill(); }
  if (o.acc) { c.lineWidth = o.lw ?? 2.5; c.strokeStyle = o.acc; c.stroke(); }
  lab(c, s, 0, size * 0.34, size, fam, o.col ?? o.acc ?? BONE, { align: 'center', sp });
  c.restore();
  return w;
}

/** a process label that hangs from (ax, ay) by a leader line; the panel is placed with its anchor corner at (x, y) (px = 0 left, 1 right, 0.5 centre) */
export function procLabel(c: C, o: { name: string; exec?: string; role?: string; acc: string; x: number; y: number; ax: number; ay: number; a: number; pop?: number; px?: number; w?: number }) {
  const a = clamp(o.a); if (a <= 0.003) return;
  const pop = o.pop ?? 1, size = 34;
  const wName = measure(o.name, HEAVY, size, 2), wExec = o.exec ? measure(o.exec, MONOB, 25) : 0, wRole = o.role ? measure(o.role, MED, 28) : 0;
  const w = o.w ?? Math.max(wName, wExec, wRole) + 70, h = 22 + 40 + (o.exec ? 32 : 0) + (o.role ? 38 : 0) + 18;
  const x0 = o.x - (o.px ?? 0.5) * w, y0 = o.y;
  c.save(); c.globalAlpha *= a;
  // leader
  const lx = clamp(o.ax, x0 + 20, x0 + w - 20), ly = y0 + h;
  const ge = ease.outCubic(clamp(pop));
  c.strokeStyle = rgb(o.acc, 0.9); c.lineWidth = 2.5; c.beginPath(); c.moveTo(o.ax, o.ay); c.lineTo(lerp(o.ax, lx, ge), lerp(o.ay, ly, ge)); c.stroke();
  c.fillStyle = o.acc; c.beginPath(); c.arc(o.ax, o.ay, 6, 0, TAU); c.fill();
  c.strokeStyle = rgb(o.acc, 0.5); c.lineWidth = 2; c.beginPath(); c.arc(o.ax, o.ay, 14 + 6 * (1 - pop), 0, TAU); c.stroke();
  c.translate(0, 14 * (1 - pop));
  c.translate(x0 + w / 2, y0 + h / 2); c.scale(0.94 + 0.06 * pop, 0.94 + 0.06 * pop); c.translate(-(x0 + w / 2), -(y0 + h / 2));
  glass(c, x0, y0, w, h, { acc: o.acc });
  c.fillStyle = o.acc; rr(c, x0, y0 + 14, 7, h - 28, 3.5); c.fill();
  let y = y0 + 22 + size * 0.86;
  lab(c, o.name, x0 + 30, y, size, HEAVY, BONE, { sp: 2 }); y += 8;
  if (o.exec) { y += 26; lab(c, o.exec, x0 + 30, y, 25, MONOB, o.acc, { sp: 0.6 }); }
  if (o.role) { y += 36; txt(c, o.role, x0 + 30, y, 28, MED, rgb(BONE, 0.85)); }
  c.restore();
}

/** a heavy stamp (rotated, double border) centred at (cx, cy) */
export function stamp(c: C, s: string, cx: number, cy: number, o: { size?: number; acc?: string; rot?: number; a?: number; sc?: number; fam?: string } = {}) {
  const size = o.size ?? 54, fam = o.fam ?? HEAVY, acc = o.acc ?? RED, sp = size * 0.08;
  const tw = measure(s, fam, size, sp), w = tw + size * 1.0, h = size * 1.5;
  c.save(); c.translate(cx, cy); c.rotate(o.rot ?? -0.05); c.scale(o.sc ?? 1, o.sc ?? 1); c.globalAlpha *= o.a ?? 1;
  rr(c, -w / 2, -h / 2, w, h, 12); c.fillStyle = 'rgba(4,10,24,0.88)'; c.fill();
  c.strokeStyle = acc; c.lineWidth = 6; rr(c, -w / 2, -h / 2, w, h, 12); c.stroke();
  c.lineWidth = 2; rr(c, -w / 2 + 9, -h / 2 + 9, w - 18, h - 18, 7); c.stroke();
  lab(c, s, 0, size * 0.36, size, fam, acc, { align: 'center', sp });
  c.restore();
}

/** word-by-word captions: the current word sits on a cyan pill, the others are plain */
export function capWord(c: C, d: WordDraw) {
  const a = d.a; if (a <= 0.01) return;
  c.save(); c.globalAlpha *= a;
  c.font = font(HEAVY, d.size); c.letterSpacing = '1.6px'; c.textBaseline = 'alphabetic';
  if (d.state === 'on') {
    c.fillStyle = rgb(SIG, 0.22); rr(c, d.x - 20, d.y - d.size * 0.92, d.w + 40, d.size * 1.28, 22); c.fill();
    c.fillStyle = SIG; rr(c, d.x - 14, d.y - d.size * 0.86, d.w + 28, d.size * 1.16, 16); c.fill();
    c.fillStyle = INK;
  } else {
    c.fillStyle = d.state === 'past' ? BONE : rgb(BONE, 0.72);
    // a thin dark outline keeps the words legible over bright neon (a shadowBlur would cost far more)
    c.lineWidth = 9; c.lineJoin = 'round'; c.strokeStyle = 'rgba(2,6,18,0.78)'; c.strokeText(d.s, d.x, d.y);
  }
  c.fillText(d.s, d.x, d.y);
  c.restore();
}

/** a vertical dark scrim at the bottom of the frame (keeps the captions legible over bright neon) */
export function scrim(c: C, h = 230, a = 0.62) {
  const g = c.createLinearGradient(0, H - h, 0, H); g.addColorStop(0, 'rgba(4,7,18,0)'); g.addColorStop(1, `rgba(4,7,18,${a})`);
  c.fillStyle = g; c.fillRect(0, H - h, W, h);
}

/** a typed line: returns the characters shown */
export function typed(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, t: number, t0: number, dur: number, caret?: string, tracking = 0) {
  if (t < t0) return 0;
  const n = Math.min(s.length, Math.ceil(s.length * clamp((t - t0) / dur) - 1e-6));
  c.save(); c.font = font(fam, size); c.letterSpacing = `${tracking}px`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  const shown = s.slice(0, n); c.fillStyle = col; c.fillText(shown, x, y);
  if (caret && (n < s.length || Math.floor(t * 3) % 2 === 0)) { c.fillStyle = caret; c.fillRect(x + measure(shown, fam, size, tracking) + 6, y - size * 0.82, size * 0.12, size * 0.9); }
  c.restore();
  return n;
}
/** kinetic type: every glyph rises 0.3 em with a small overshoot while its alpha and its tracking settle (outBack / outExpo, staggered); an optional light sweep crosses the finished word.
 *  Returns the width of the word at rest. Hero strings only (the name, the claim, the payoff numerals). */
export function kin(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, t: number, t0: number,
  o: { stagger?: number; dur?: number; tr0?: number; tr1?: number; sweepAt?: number; a?: number; align?: 'left' | 'center' | 'right' } = {}) {
  const stagger = o.stagger ?? 0.03, dur = o.dur ?? 0.3, tr1 = o.tr1 ?? size * 0.01, tr0 = o.tr0 ?? size * 0.09;
  const T = t - t0;
  const tr = lerp(tr0, tr1, ease.outExpo(clamp(T / 0.6)));
  const wRest = measure(s, fam, size, tr1);
  const x0 = o.align === 'center' ? x - wRest / 2 : o.align === 'right' ? x - wRest : x;
  if (T < 0) return wRest;
  c.save(); c.font = font(fam, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.letterSpacing = '0px';
  const sw = o.sweepAt === undefined ? -1 : clamp((t - o.sweepAt) / 0.6);
  const n = s.length;
  for (let i = 0; i < n; i++) {
    const u = clamp((T - i * stagger) / dur); if (u <= 0) continue;
    const px = i === 0 ? 0 : measure(s.slice(0, i), fam, size, tr) + tr;
    const dy = (1 - ease.outBack(u, 1.4)) * size * 0.3;
    c.globalAlpha = (o.a ?? 1) * ease.outCubic(u);
    c.fillStyle = col; c.fillText(s[i]!, x0 + px, y + dy);
    if (sw > 0 && sw < 1) {
      const k = Math.exp(-Math.pow((i / Math.max(1, n - 1) - (sw * 1.3 - 0.15)) / 0.1, 2));
      if (k > 0.02) { c.globalAlpha = (o.a ?? 1) * 0.75 * k; c.fillStyle = '#FFFFFF'; c.fillText(s[i]!, x0 + px, y + dy); }
    }
  }
  c.restore();
  return wRest;
}
export const ago = (t: number, t0: number) => t - t0;
