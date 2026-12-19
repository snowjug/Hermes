// Pixel UI helpers for the Cloud Lab video (chunky panels, chips, segmented bars). Colour comes from the voxel palette.
import { pxText, pxWidth, type PxOpts } from '@ep/pxfont';
import { BONE, INK, INK2, BUTTER, CORAL, MINT, ASH, GRAPH, ROSE, rgb } from '@ep/vox';

/** a rect with its four corner cells removed (pixel-art corners) */
export function notch(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, n: number) {
  c.fillRect(x + n, y, w - 2 * n, h); c.fillRect(x, y + n, w, h - 2 * n);
}
export interface PanelOpts { fill?: string; line?: string; shadow?: string | null; a?: number; g?: number }
/** a chunky pixel panel: hard drop shadow, a one-cell border, notched corners */
export function pxPanel(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, o: PanelOpts = {}) {
  const g = o.g ?? 6;
  c.save();
  if (o.a !== undefined) c.globalAlpha *= o.a;
  if (o.shadow !== null) { c.fillStyle = o.shadow ?? 'rgba(20,12,40,0.5)'; notch(c, x + g, y + g, w, h, g); }
  c.fillStyle = o.line ?? BONE; notch(c, x, y, w, h, g);
  // an opaque dark base first, so a translucent fill never shows the border colour through
  c.fillStyle = INK; notch(c, x + g / 2, y + g / 2, w - g, h - g, g / 2);
  c.fillStyle = o.fill ?? INK; notch(c, x + g / 2, y + g / 2, w - g, h - g, g / 2);
  c.restore();
}
/** label + value readout in a panel; returns the panel width */
export function readout(c: CanvasRenderingContext2D, label: string, value: string, x: number, y: number, o: { cell?: number; lcell?: number; col?: string; fill?: string; line?: string; a?: number; align?: 'left' | 'right' | 'center'; padX?: number; sub?: string; punch?: number; per?: PxOpts['per'] } = {}) {
  const cell = o.cell ?? 7, lc = o.lcell ?? 4, padX = o.padX ?? 20;
  const w = Math.max(pxWidth(value, cell), pxWidth(label, lc, 2), o.sub ? pxWidth(o.sub, lc, 2) : 0) + 2 * padX, h = 7 * cell + 7 * lc + (o.sub ? 7 * lc + 18 : 0) + 46;
  const x0 = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
  c.save();
  if (o.a !== undefined) c.globalAlpha *= o.a;
  if (o.punch && o.punch !== 1) { c.translate(x0 + w / 2, y + h / 2); c.scale(o.punch, o.punch); c.translate(-(x0 + w / 2), -(y + h / 2)); }
  pxPanel(c, x0, y, w, h, { fill: o.fill ?? INK, line: o.line ?? GRAPH });
  pxText(c, label, x0 + padX, y + 18, lc, ASH, { tracking: 2 });
  pxText(c, value, x0 + padX, y + 18 + 7 * lc + 10, cell, o.col ?? BONE, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.7, per: o.per });
  if (o.sub) pxText(c, o.sub, x0 + padX, y + 18 + 7 * lc + 10 + 7 * cell + 12, lc, ASH, { tracking: 2 });
  c.restore();
  return { w, h };
}
export function pxBar(c: CanvasRenderingContext2D, x: number, y: number, n: number, cell: number, v: number, col: string, bg = 'rgba(255,244,230,0.18)') {
  for (let i = 0; i < n; i++) { c.fillStyle = i < Math.round(v * n) ? col : bg; c.fillRect(x + i * (cell + 3), y, cell, cell * 1.6); }
}
/** a tag: text in a small panel (source tags, ILLUSTRATION tags). cell 4 = 28 px text */
export function pxTag(c: CanvasRenderingContext2D, s: string, x: number, y: number, o: { cell?: number; col?: string; fill?: string; line?: string; a?: number; align?: 'left' | 'right' | 'center' } = {}) {
  const cell = o.cell ?? 4, w = pxWidth(s, cell, 1) + 2 * 12, h = 7 * cell + 2 * 9;
  const x0 = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
  c.save();
  if (o.a !== undefined) c.globalAlpha *= o.a;
  pxPanel(c, x0, y, w, h, { fill: o.fill ?? 'rgba(36,27,58,0.92)', line: o.line ?? ASH, g: 3, shadow: null });
  pxText(c, s, x0 + 12, y + 9, cell, o.col ?? BONE, { tracking: 1 });
  c.restore();
  return w;
}
export { pxText, pxWidth, BONE, INK, INK2, BUTTER, CORAL, MINT, ASH, GRAPH, ROSE, rgb };
