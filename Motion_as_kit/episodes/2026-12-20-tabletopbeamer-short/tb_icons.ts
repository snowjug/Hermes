// The three single-line light icons of "the catch" (a projector on a ceiling mount, a Raspberry Pi board, a PC tower) as polylines, drawn on by the plate.
// Generic line drawings of the kinds of hardware the README lists; no logos, no brand marks.
import { TAU, type P } from '@ep/tb_look';
import type { LineBatch } from '@engine/lines';

export type Poly = P[];
const circ = (cx: number, cy: number, r: number, a0 = 0, a1 = TAU, n = 40): Poly => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(a0 + ((a1 - a0) * i) / n) * r, cy + Math.sin(a0 + ((a1 - a0) * i) / n) * r] as P);
const ln = (x0: number, y0: number, x1: number, y1: number): Poly => [[x0, y0], [x1, y1]];
/** a rounded rectangle as a closed polyline, starting at the top edge */
function rrect(x0: number, y0: number, x1: number, y1: number, r: number): Poly {
  const o: Poly = [], arc = (cx: number, cy: number, a: number) => { for (let i = 0; i <= 6; i++) { const t = a + (i / 6) * (Math.PI / 2); o.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } };
  arc(x1 - r, y0 + r, -Math.PI / 2); arc(x1 - r, y1 - r, 0); arc(x0 + r, y1 - r, Math.PI / 2); arc(x0 + r, y0 + r, Math.PI);
  o.push(o[0]!);
  return o;
}
const box = (x0: number, y0: number, x1: number, y1: number): Poly => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];

export interface Icon { polys: Poly[]; w: number; h: number }

/** a projector hanging from a ceiling mount, throwing a cone of light onto a rectangle below it */
export function projectorIcon(): Icon {
  const polys: Poly[] = [
    ln(-150, -122, 150, -122),
    ...Array.from({ length: 14 }, (_, i) => ln(-150 + i * 22, -122, -138 + i * 22, -136)),
    ln(0, -122, 0, -90), box(-36, -94, 36, -86),
    rrect(-118, -86, 118, -8, 16),
    circ(66, -8, 24, 0, Math.PI, 20), circ(66, -8, 12, 0, Math.PI, 14),
    ln(-96, -66, -44, -66), ln(-96, -48, -44, -48), ln(-96, -30, -44, -30),
    circ(-100, -66, 0.6, 0, TAU, 6),
    ln(48, 14, -20, 124), ln(84, 14, 152, 124), ln(-20, 124, 152, 124),
  ];
  return { polys, w: 320, h: 270 };
}
/** a single-board computer: the board, GPIO header, SoC, USB and network ports, mounting holes */
export function piIcon(): Icon {
  const polys: Poly[] = [
    rrect(-140, -92, 140, 92, 14),
    circ(-120, -72, 6, 0, TAU, 14), circ(-120, 72, 6, 0, TAU, 14), circ(118, -72, 6, 0, TAU, 14), circ(118, 72, 6, 0, TAU, 14),
    box(-110, -84, 56, -58), ln(-110, -71, 56, -71), ...Array.from({ length: 19 }, (_, i) => ln(-110 + (i + 1) * 8.3, -84, -110 + (i + 1) * 8.3, -58)),
    box(-40, -28, 28, 40), box(-26, -14, 14, 26),
    box(70, -52, 148, -16), box(70, -8, 148, 28), box(70, 36, 148, 80), ln(70, 52, 148, 52),
    box(-92, 80, -64, 98), box(-52, 80, -24, 98), box(-14, 84, 6, 98),
    box(-132, -8, -104, 40),
  ];
  return { polys, w: 300, h: 200 };
}
/** a desktop tower: drive bays, power button, mesh grille, front ports, feet */
export function pcIcon(): Icon {
  const polys: Poly[] = [
    rrect(-76, -132, 76, 132, 12),
    box(-50, -108, 50, -86), ln(-50, -97, 50, -97), box(-50, -78, 50, -56),
    circ(0, -20, 11, 0, TAU, 20), circ(0, -20, 4, Math.PI * 1.3, Math.PI * 2.7, 10), circ(32, -20, 2, 0, TAU, 8),
    ...[14, 26, 38, 50, 62, 74, 86].map((y) => ln(-50, y, 50, y)),
    box(-40, 108, -22, 116), box(-14, 108, 4, 116),
    box(-62, 132, -36, 142), box(36, 132, 62, 142),
  ];
  return { polys, w: 160, h: 290 };
}

const plen = (p: Poly) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1]); return s; };
/**
 * Draw an icon as additive light lines, drawn on from 0 to `p` (0..1) over its total length; the stroke at the pen glows brighter.
 * `map` places icon units on the screen; `core` is the HDR intensity of the line (a colour in linear RGB).
 */
export function drawIcon(X: LineBatch, ic: Icon, p: number, map: (x: number, y: number) => [number, number], width: number, core: [number, number, number], alpha = 1, penGlow = true) {
  if (p <= 0) return;
  const total = ic.polys.reduce((s, q) => s + plen(q), 0);
  let left = p * total;
  for (const poly of ic.polys) {
    if (left <= 0) break;
    for (let i = 1; i < poly.length; i++) {
      const a = poly[i - 1]!, b = poly[i]!, sl = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (sl <= 0) continue;
      const f = Math.min(1, left / sl);
      const [x0, y0] = map(a[0], a[1]), [x1, y1] = map(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
      X.seg2(x0, y0, x1, y1, width * 2.6, [core[0] * 0.22, core[1] * 0.22, core[2] * 0.22], alpha * 0.55);
      X.seg2(x0, y0, x1, y1, width, core, alpha);
      left -= sl;
      if (f < 1) { if (penGlow) { const [px, py] = [x1, y1]; X.seg2(px, py, px + 0.01, py, width * 5, [core[0] * 0.8, core[1] * 0.8, core[2] * 0.8], alpha); } return; }
    }
  }
}
