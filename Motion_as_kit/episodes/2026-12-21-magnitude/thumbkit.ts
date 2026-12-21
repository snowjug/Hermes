// thumbkit.ts: the library backdrop and the type helpers of the two thumbnails (scenes/thumb.ts, scenes/thumb2.ts). A still of the plate's world (the wall at rest,
// the lamp-lit desk) drawn with the same kit as scenes/main.ts, so the thumbnail is the video's own look.
import { font } from '@engine/type';
import { W, H, D, N, ROWS, CELL_H, PLANK, WALL_W, WALL_X, WALL_Y, WALL_CX, BOOKS, wallSlot, proj, lightAt, BULB, DESK, CART, type Cam, type Lamp } from './world';
import {
  drawFar, drawCase, drawDecoBooks, drawDeskBack, drawOpenBook, drawLamp, drawLampLight, drawDust, drawBokeh, drawBook, BRASS, INK, type C,
} from './art';

export const lampsAt = (): Lamp[] => [
  { x: BULB.x, y: BULB.y, d: BULB.d, r: 720, k: 1.05 },
  { x: WALL_CX, y: -160, d: D.wall - 120, r: 1500, k: 0.42 },
  { x: CART.x, y: 120, d: D.cart - 120, r: 560, k: 0.22 },
];

/** the wall of 384 books at rest, the neighbouring bays, the desk with its open book, the lamp and its light, dust and bokeh */
export function library(c: C, cam: Cam, o: { desk?: boolean; t?: number } = {}) {
  const t = o.t ?? 4.2, lamps = lampsAt();
  c.fillStyle = INK; c.fillRect(0, 0, W, H);
  drawFar(c, cam, t, lamps);
  const rowH = CELL_H + PLANK;
  for (const dx of [-1, 1]) {
    const x0 = WALL_X + dx * (WALL_W + 70);
    drawCase(c, cam, D.wall, lamps, x0, WALL_Y, WALL_W, ROWS, rowH, { dim: 0.55 });
    drawDecoBooks(c, cam, D.wall, lamps, x0, WALL_Y, WALL_W, ROWS, rowH, 7 + dx, 0.55);
  }
  drawCase(c, cam, D.wall, lamps, WALL_X, WALL_Y, WALL_W, ROWS, rowH, { cornice: true });
  for (let i = 0; i < N; i++) {
    const b = BOOKS[i]!, p = wallSlot(i), q = proj(p.x, p.y, p.d, cam);
    const w = b.w * q.s, h = b.h * q.s;
    if (q.x < -90 || q.x > W + 90 || q.y < -40 || q.y - h > H + 40) continue;
    drawBook(c, { x: q.x, y: q.y, w, h, b, light: lightAt(p.x, p.y - 50, p.d, lamps), glow: 0 });
  }
  if (o.desk !== false) {
    drawDeskBack(c, cam, lamps, t);
    drawOpenBook(c, cam, lamps, DESK.hutchX - 330, 0, 0);
    drawLamp(c, cam, t, 0.5);
    drawLampLight(c, cam, 1.2);
    const bp = proj(BULB.x, BULB.y, BULB.d, cam);
    drawDust(c, cam, t, bp);
    drawBokeh(c, t, bp);
  }
}

/** heavy type with a dark outline and a soft shadow so it holds on any backdrop; (x, y) = left (or centre) of the baseline */
export function inked(c: C, s: string, x: number, y: number, size: number, fam: string, fill: string, o: { stroke?: string; sw?: number; glow?: string; align?: CanvasTextAlign; sp?: number; a?: number } = {}) {
  c.save();
  c.font = font(fam, size); c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
  if (o.sp) c.letterSpacing = `${o.sp}px`;
  if (o.a !== undefined) c.globalAlpha *= o.a;
  c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = size * 0.1; c.shadowOffsetY = size * 0.045;
  if (o.sw !== 0) { c.strokeStyle = o.stroke ?? 'rgba(8,10,8,0.94)'; c.lineWidth = size * (o.sw ?? 0.1); c.strokeText(s, x, y); }
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  if (o.glow) { c.shadowColor = o.glow; c.shadowBlur = size * 0.22; }
  c.fillStyle = fill; c.fillText(s, x, y);
  c.restore();
}

/** a thick brass arrow along a quadratic curve a -> (control) -> b, with a dark outline and a head at b */
export function brassArrow(c: C, a: [number, number], ctl: [number, number], b: [number, number], width: number, head: number) {
  const ang = Math.atan2(b[1] - ctl[1], b[0] - ctl[0]);
  const bx = b[0] - Math.cos(ang) * head * 0.7, by = b[1] - Math.sin(ang) * head * 0.7;
  const shaft = (w: number, st: string | CanvasGradient) => {
    c.strokeStyle = st; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(ctl[0], ctl[1], bx, by); c.stroke();
  };
  const headPath = (grow: number) => {
    const hw = head * 0.62 + grow;
    c.beginPath();
    c.moveTo(b[0] + Math.cos(ang) * grow, b[1] + Math.sin(ang) * grow);
    c.lineTo(bx - Math.cos(ang) * 0 + Math.cos(ang + Math.PI / 2) * hw, by + Math.sin(ang + Math.PI / 2) * hw);
    c.lineTo(bx + Math.cos(ang - Math.PI / 2) * hw, by + Math.sin(ang - Math.PI / 2) * hw);
    c.closePath();
  };
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = width * 0.7; c.shadowOffsetY = width * 0.25;
  shaft(width + 16, 'rgba(14,10,6,0.95)');
  c.fillStyle = 'rgba(14,10,6,0.95)'; headPath(8); c.fill();
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  const g = c.createLinearGradient(a[0], Math.min(a[1], b[1]), b[0], Math.max(a[1], b[1]));
  g.addColorStop(0, BRASS.hot); g.addColorStop(1, BRASS.mid);
  shaft(width, g);
  c.fillStyle = BRASS.hot; headPath(0); c.fill();
  c.restore();
}
