// The README demo's screen, put together from dd_ui's faithful parts: the Linux desktop (OS bar "DeskDive · Google Chrome"), the dark Chrome window,
// the Excalidraw page with the "Release plan" diagram that can be drawn on, DeskDive's click-target ring, the HUD pill in its real states, the cursor.
// Everything is in "U" (the GIF's pixels): the desktop is 821 x 513 U; screen() draws it at (x, y) with width w.
import { rr, rgb, clamp, lerp, ease } from '@ep/sonar';
import * as D from '@ep/ddui';

type C = CanvasRenderingContext2D;
export type Rect = D.Rect;
export const SW = D.SCREEN_W, SH = D.SCREEN_H;
/** where Chrome sits on the desktop (U), as in the demo */
export const CHROME: Rect = { x: 70, y: 60, w: 680, h: 420 };
export const PILL_X = SW / 2, PILL_Y = 19;

let probe: { content: Rect; lay: D.ExLayout } | null = null;
/** the Chrome content rect and the Excalidraw layout in U, measured once on a scratch canvas */
export function layout() {
  if (!probe) {
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 8;
    const hit = D.drawChromeWindow(cv.getContext('2d')!, CHROME.x, CHROME.y, CHROME.w, CHROME.h, {});
    probe = { content: hit.content, lay: D.layoutExcalidraw(hit.content) };
  }
  return probe;
}
export const boxes = () => layout().lay.boxes;
export const center = (r: Rect): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];

export interface ScreenOpts {
  /** demo time (s): the pill's clocks and Excalidraw's caret run on it */
  t: number;
  /** how much of the diagram is drawn 0..1 (the heading, ticks, Build, Test, Ship in that order) */
  draw?: number;
  select?: 'build' | 'test' | 'ship' | 'label' | null;
  menu?: number; menuHover?: string | null;
  /** the HUD pill: options for dd_ui.drawPill (s is the extra scale), null = none */
  pill?: (Omit<D.PillOpts, 's'> & { s?: number }) | null;
  /** dim everything but the pill 0..1 */
  dim?: number;
  /** cursor hot spot in U, its scale and press */
  cursor?: [number, number] | null; cursorScale?: number; press?: number; cursorKind?: D.CursorKind;
  /** DeskDive's target rings: [rect in U, appear 0..1, ping 0..1] */
  rings?: [Rect, number, number][];
  a?: number;
}

/** returns the pill's hit info (rects of the buttons in the caller's pixels) */
export function screen(c: C, x: number, y: number, w: number, o: ScreenOpts): D.PillHit | null {
  const k = w / SW;
  c.save(); c.translate(x, y); c.scale(k, k); c.globalAlpha *= o.a ?? 1;
  // the desktop
  c.save(); c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 60 / k; c.shadowOffsetY = 20 / k;
  c.fillStyle = D.DESK; rr(c, 0, 0, SW, SH, 9); c.fill(); c.restore();
  c.save(); rr(c, 0, 0, SW, SH, 9); c.clip();
  const g = c.createLinearGradient(0, 0, 0, SH); g.addColorStop(0, D.DESK); g.addColorStop(1, '#D6D0C1');
  c.fillStyle = g; c.fillRect(0, 0, SW, SH);
  const hit = D.drawChromeWindow(c, CHROME.x, CHROME.y, CHROME.w, CHROME.h, {});
  const lay = D.drawExcalidraw(c, hit.content, o.t, { draw0: 0, draw1: o.draw ?? 1, select: o.select ?? null, menu: o.menu ?? 0, menuHover: o.menuHover ?? null });
  if (probe === null) probe = { content: hit.content, lay };
  for (const [r, a, ping] of o.rings ?? []) D.drawRing(c, r, { a, ping });
  D.drawTopBar(c, 0, 0, SW, { r: 9 });
  if ((o.dim ?? 0) > 0) { c.fillStyle = `rgba(8,10,12,${0.66 * (o.dim ?? 0)})`; c.fillRect(0, 16, SW, SH - 16); }
  c.restore();
  let ph: D.PillHit | null = null;
  if (o.pill !== null) {
    const po = o.pill ?? { state: 'running' };
    ph = D.drawPill(c, PILL_X, PILL_Y, { t: o.t, ...po, s: po.s ?? 1 });
  }
  if (o.cursor) D.drawCursor(c, o.cursor[0], o.cursor[1], o.cursorKind ?? 'arrow', { s: o.cursorScale ?? 1, press: o.press ?? 0 });
  c.restore();
  return ph;
}
/** a U point on a screen drawn at (x, y, w) in the caller's pixels */
export const at = (x: number, y: number, w: number, p: [number, number]): [number, number] => [x + p[0] * (w / SW), y + p[1] * (w / SW)];

/** the mark + wordmark lockup centred on (cx, cy), `size` px tall mark, in the brand's colours; ink = the wordmark colour */
export function logo(c: C, cx: number, cy: number, size: number, o: { a?: number; ink?: string } = {}): number {
  c.save(); c.globalAlpha *= o.a ?? 1;
  const r = D.drawLockup(c, cx, cy, size, { ink: o.ink ?? '#FFFFFF' });
  c.restore();
  return r.w;
}
/** one light sweep across the lockup's wordmark (k = 0..1): a slanted band of white with a teal glow, drawn over the normal lockup at the same (cx, cy, size) */
export function logoSweep(c: C, cx: number, cy: number, size: number, k: number) {
  if (k <= 0 || k >= 1) return;
  const gap = 0.318 * size, ww = D.wordmarkWidth(size), total = size + gap + ww, xw = cx - total / 2 + size + gap, yy = cy + 0.027 * size;
  const bx = lerp(xw - 0.5 * size, xw + ww + 0.5 * size, ease.inOutCubic(k)), r = 0.8 * size, fade = Math.sin(Math.PI * clamp(k));
  const g = c.createLinearGradient(bx - r, yy - r, bx + r, yy + r);
  g.addColorStop(0, 'rgba(60,255,225,0)'); g.addColorStop(0.3, 'rgba(60,255,225,0.75)'); g.addColorStop(0.5, 'rgba(240,255,252,1)');
  g.addColorStop(0.7, 'rgba(60,255,225,0.75)'); g.addColorStop(1, 'rgba(60,255,225,0)');
  c.save(); c.globalAlpha *= Math.min(1, fade * 1.6);
  c.shadowColor = 'rgba(60,255,225,1)'; c.shadowBlur = 0.34 * size;
  D.drawWordmark(c, xw, yy, size, g as unknown as string);
  c.shadowBlur = 0; D.drawWordmark(c, xw, yy, size, g as unknown as string);
  c.restore();
}
export const BRAND = D.BRAND;
void rgb; void clamp; void lerp; void ease;
