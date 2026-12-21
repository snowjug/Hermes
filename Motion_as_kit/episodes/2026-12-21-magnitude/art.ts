// art.ts: the drawing kit of the Magnitude video (theme `stacks`): books, bookcases, the desk with its lamp, the cart, light and dust. Canvas2D only,
// no state: every function draws what it is told at the time it is told. Colours come from the theme (HEX) plus a small set of wood and brass tones.
import { HEX } from '@engine/palette';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { W, H, D, BOOKS, BOOK_COLORS, COLS, ROWS, CELL_W, CELL_H, PLANK, WALL_W, WALL_H, WALL_X, WALL_Y, DESK, LAMP, BULB, CART, proj, scaleAt, lightAt, shade, hex2, type Cam, type Lamp, type BookSpec } from './world';

export type C = CanvasRenderingContext2D;
export const WOOD = { dark: '#1A110C', mid: '#2A1B12', light: '#4A3020', edge: '#6B4A30' };
export const BRASS = { dim: '#8A6A2A', mid: '#C9973A', hot: '#F2C96A', hi: '#FFE9A8' };
export const PAPER = { cream: '#E9DDBF', warm: '#F4E7C4', shade: '#CDBE9A' };
export const MINT = HEX.acid, AMBER = HEX.signal, EMBER = HEX.ember, STAMP = HEX.blood, BONE = HEX.bone, INK = HEX.ink;
export const rgba = (hexc: string, a: number) => { const [r, g, b] = hex2(hexc); return `rgba(${r},${g},${b},${a})`; };

// ------------------------------------------------------------------------------------------------------------------ one book
export interface BookDraw {
  /** screen position of the bottom centre, and the size of the spine, px */
  x: number; y: number; w: number; h: number;
  b: BookSpec;
  light: number;          // 0..1.25
  rot?: number;           // radians about the bottom centre (a book in flight spins about its middle instead: rotMid)
  rotMid?: number;
  glow?: number;          // 0..1 awake glow
  out?: number;           // px the book is pulled out of its row (toward the viewer: it grows a little and gets a shadow)
  lift?: number;          // 0..1 a flying book: soft drop shadow
  warm?: number;
}
export function drawBook(c: C, o: BookDraw) {
  const { x, y, w, h, b } = o;
  if (w < 1.2 || h < 2) return;
  const base = BOOK_COLORS[b.hue]!;
  const L = o.light;
  c.save();
  c.translate(x, y);
  if (o.rotMid) { c.translate(0, -h / 2); c.rotate(o.rotMid); c.translate(0, h / 2); }
  c.rotate((o.rot ?? 0) + b.tilt);
  if (o.out) { const k = 1 + o.out * 0.0016; c.scale(k, k); c.translate(0, -o.out * 0.25); }
  if (o.lift) { c.fillStyle = `rgba(0,0,0,${0.35 * o.lift})`; c.fillRect(-w / 2 + w * 0.2, -h + h * 0.06, w, h); }
  const tiny = w < 6;
  c.fillStyle = shade(base, L * (0.85 + 0.3 * (o.glow ?? 0)), o.warm ?? 0.4);
  c.fillRect(-w / 2, -h, w, h);
  if (!tiny) {
    // volume: a lit top and left edge, a dark right edge, a soft vertical shade
    c.fillStyle = `rgba(255,236,190,${0.10 + 0.16 * Math.min(1, L)})`;
    c.fillRect(-w / 2, -h, w, Math.max(1.2, h * 0.035));
    c.fillRect(-w / 2, -h, Math.max(1, w * 0.07), h);
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.fillRect(w / 2 - w * 0.14, -h, w * 0.14, h);
    // gold bands and a label
    const gold = shade(BRASS.mid, L * 1.05, 0.6);
    const bh = Math.max(1.2, h * 0.022);
    if (b.bands >= 1) { c.fillStyle = gold; c.fillRect(-w / 2, -h * 0.84, w, bh); c.fillRect(-w / 2, -h * 0.80, w, bh * 0.5); }
    if (b.bands >= 2) { c.fillStyle = gold; c.fillRect(-w / 2, -h * 0.16, w, bh); c.fillRect(-w / 2, -h * 0.2, w, bh * 0.5); }
    if (b.label && w > 12) {
      c.fillStyle = shade(PAPER.cream, L * 0.95, 0.5); c.fillRect(-w * 0.34, -h * 0.66, w * 0.68, h * 0.22);
      c.fillStyle = 'rgba(30,20,10,0.55)'; c.fillRect(-w * 0.24, -h * 0.58, w * 0.48, Math.max(1, h * 0.018)); c.fillRect(-w * 0.24, -h * 0.53, w * 0.3, Math.max(1, h * 0.018));
    }
  }
  const g = o.glow ?? 0;
  if (g > 0.01) {
    // the awake book: it lights up from the inside (an additive wash on the spine plus a halo)
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = `rgba(255,205,110,${0.55 * g})`; c.fillRect(-w / 2, -h, w, h);
    const R = Math.max(w, h) * (0.9 + 0.5 * g);
    const rg = c.createRadialGradient(0, -h / 2, 0, 0, -h / 2, R);
    rg.addColorStop(0, `rgba(255,214,130,${0.55 * g})`); rg.addColorStop(1, 'rgba(255,170,60,0)');
    c.fillStyle = rg; c.fillRect(-R, -h / 2 - R, 2 * R, 2 * R);
    c.globalCompositeOperation = 'source-over';
  }
  c.restore();
}

// ------------------------------------------------------------------------------------------------------------------ bookcases
/** the carcass of a bookcase on a card: back panel, rows of planks, posts, a cornice. (x0, y0) top-left in card px, cols x rows cells. */
export function drawCase(c: C, cam: Cam, d: number, lamps: Lamp[], x0: number, y0: number, wCard: number, rows: number, rowH: number, o: { dim?: number; cornice?: boolean } = {}) {
  const s = scaleAt(d, cam);
  const p0 = proj(x0, y0, d, cam);
  const w = wCard * s, rh = rowH * s;
  if (p0.x > W + 40 || p0.x + w < -40 || p0.y > H + 40 || p0.y + rows * rh < -40) return;
  const dim = o.dim ?? 1;
  // back panel
  const cx = x0 + wCard / 2, cy = y0 + (rows * rowH) / 2;
  const lm = lightAt(cx, cy, d, lamps) * dim;
  c.fillStyle = shade(WOOD.dark, 0.7 + lm * 0.9, 0.3);
  c.fillRect(p0.x, p0.y, w, rows * rh);
  // planks
  const pl = Math.max(2, PLANK * s);
  for (let r = 0; r < rows; r++) {
    const py = p0.y + (r + 1) * rh - pl;
    const ly = lightAt(cx, y0 + (r + 1) * rowH, d, lamps) * dim;
    c.fillStyle = shade(WOOD.mid, 0.8 + ly * 1.1, 0.5); c.fillRect(p0.x, py, w, pl);
    c.fillStyle = shade(WOOD.edge, 0.6 + ly * 1.2, 0.6); c.fillRect(p0.x, py, w, Math.max(1, pl * 0.22));
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(p0.x, py + pl, w, Math.max(1, 3 * s));     // shadow under the plank
  }
  // posts
  const post = Math.max(3, 22 * s);
  c.fillStyle = shade(WOOD.mid, 0.9 + lm, 0.4);
  c.fillRect(p0.x - post, p0.y - (o.cornice ? 26 * s : 0), post, rows * rh + (o.cornice ? 26 * s : 0));
  c.fillRect(p0.x + w, p0.y - (o.cornice ? 26 * s : 0), post, rows * rh + (o.cornice ? 26 * s : 0));
  if (o.cornice) {
    c.fillStyle = shade(WOOD.light, 0.9 + lm, 0.5); c.fillRect(p0.x - post * 1.6, p0.y - 38 * s, w + post * 3.2, 14 * s);
    c.fillStyle = shade(WOOD.edge, 0.9 + lm, 0.6); c.fillRect(p0.x - post * 1.6, p0.y - 38 * s, w + post * 3.2, Math.max(1, 3 * s));
  }
}

/** a run of plain, dim books on a case (decoration: no per-book state), seeded by `seed` */
export function drawDecoBooks(c: C, cam: Cam, d: number, lamps: Lamp[], x0: number, y0: number, wCard: number, rows: number, rowH: number, seed: number, dim = 0.6) {
  const s = scaleAt(d, cam);
  const p0 = proj(x0, y0, d, cam);
  if (p0.x > W + 40 || p0.x + wCard * s < -40) return;
  for (let r = 0; r < rows; r++) {
    const yb = p0.y + (r + 1) * rowH * s - PLANK * s;
    if (yb < -60 || yb - rowH * s > H + 60) continue;
    let x = 0;
    let k = 0;
    while (x < wCard - 20) {
      const wBook = 30 + hash(r, k, seed) * 20, hBook = 70 + hash(r, k, seed + 1) * 32;
      const hue = Math.floor(hash(r, k, seed + 2) * BOOK_COLORS.length);
      const bx = p0.x + (x + wBook / 2) * s;
      if (bx > -30 && bx < W + 30) {
        const l = lightAt(x0 + x, y0 + (r + 0.5) * rowH, d, lamps) * dim;
        c.fillStyle = shade(BOOK_COLORS[hue]!, l * 0.9 + 0.05, 0.4);
        c.fillRect(bx - wBook * s / 2, yb - hBook * s, wBook * s, hBook * s);
        if (wBook * s > 5) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(bx + wBook * s * 0.36, yb - hBook * s, wBook * s * 0.14, hBook * s); }
      }
      x += wBook + 1.5; k++;
    }
  }
}

// ------------------------------------------------------------------------------------------------------------------ the desk and its lamp
// (DESK, hutchSlot, LAMP, BULB live in world.ts so the book flights and the art agree)
export function drawDeskBack(c: C, cam: Cam, lamps: Lamp[], t: number) {
  const d = D.desk, s = scaleAt(d, cam);
  const top = proj(0, DESK.top, d, cam);
  const wDesk = 1700 * s;
  const x0 = top.x - wDesk / 2;
  // the desk top: a lit wood strip, then the front panel with drawers
  const lt = lightAt(0, DESK.top, d, lamps);
  const topH = 46 * s, frontH = 260 * s;
  const g = c.createLinearGradient(0, top.y, 0, top.y + topH);
  g.addColorStop(0, shade(WOOD.edge, Math.min(1.1, 0.5 + lt * 0.7), 0.7)); g.addColorStop(1, shade(WOOD.light, Math.min(1.0, 0.45 + lt * 0.55), 0.6));
  c.fillStyle = g; c.fillRect(x0, top.y, wDesk, topH);
  c.fillStyle = shade(WOOD.mid, Math.min(1.0, 0.55 + lt * 0.5), 0.5); c.fillRect(x0, top.y + topH, wDesk, frontH);
  c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(x0, top.y + topH, wDesk, Math.max(2, 5 * s));
  // drawers
  for (let k = -2; k <= 2; k++) {
    const dx = top.x + k * 300 * s - 130 * s, dy = top.y + topH + 36 * s;
    c.fillStyle = shade(WOOD.light, 0.55 + lt * 0.7, 0.5); c.fillRect(dx, dy, 260 * s, 190 * s);
    c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = Math.max(1, 3 * s); c.strokeRect(dx, dy, 260 * s, 190 * s);
    c.fillStyle = shade(BRASS.mid, 0.7 + lt, 0.6); c.beginPath(); c.arc(dx + 130 * s, dy + 24 * s, 11 * s, 0, TAU); c.fill();   // the pulls sit high on the drawer fronts, above the caption row
  }
  // the hutch (graphics memory): a small walnut shelf unit on the desk, lit by the lamp
  const hx = DESK.hutchX - (DESK.hutchCols * DESK.hutchCell) / 2 - 14, hw = DESK.hutchCols * DESK.hutchCell + 28;
  const hTop = DESK.top - DESK.hutchRows * DESK.hutchRow - 10;
  const hp = proj(hx, hTop, d - 8, cam), hs = scaleAt(d - 8, cam);
  const hl = Math.min(1.0, 0.62 + lightAt(DESK.hutchX, DESK.top - 200, d, lamps) * 0.5);
  const hh = (DESK.hutchRows * DESK.hutchRow + 10) * hs;
  c.fillStyle = shade(WOOD.dark, hl * 1.1, 0.5); c.fillRect(hp.x, hp.y, hw * hs, hh);                                   // back panel
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(hp.x, hp.y, hw * hs, hh * 0.08);
  c.fillStyle = shade(WOOD.mid, hl * 1.15, 0.5); c.fillRect(hp.x - 12 * hs, hp.y - 18 * hs, 14 * hs, hh + 18 * hs); c.fillRect(hp.x + (hw - 2) * hs, hp.y - 18 * hs, 14 * hs, hh + 18 * hs);   // sides
  c.fillStyle = shade(WOOD.light, hl * 1.1, 0.5); c.fillRect(hp.x - 18 * hs, hp.y - 30 * hs, (hw + 36) * hs, 16 * hs);                                       // crown
  c.fillStyle = shade(BRASS.mid, hl * 0.9, 0.6); c.fillRect(hp.x - 18 * hs, hp.y - 30 * hs, (hw + 36) * hs, Math.max(1.5, 3 * hs));
  for (let r = 0; r <= DESK.hutchRows; r++) {
    const py = proj(0, DESK.top - r * DESK.hutchRow - 12, d - 8, cam).y;
    c.fillStyle = shade(WOOD.light, hl * 1.15, 0.5); c.fillRect(hp.x - 10 * hs, py, (hw + 20) * hs, 12 * hs);
    c.fillStyle = shade(BRASS.dim, hl * 0.95, 0.6); c.fillRect(hp.x - 10 * hs, py, (hw + 20) * hs, Math.max(1.4, 2.6 * hs));
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(hp.x, py + 12 * hs, hw * hs, Math.max(1, 3 * hs));
  }
}

/** the open reading book on the desk: two pages, the right one turns when `turn` runs 0 -> 1 */
export function drawOpenBook(c: C, cam: Cam, lamps: Lamp[], x: number, turn: number, flare = 0) {
  const d = D.desk - 12, s = scaleAt(d, cam);
  const p = proj(x, DESK.top - 4, d, cam);
  const w = 250 * s, h = 58 * s;
  const l = lightAt(x, DESK.top, d, lamps);
  c.save(); c.translate(p.x, p.y);
  c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(0, 4 * s, w * 1.02, 12 * s, 0, 0, TAU); c.fill();
  // cover and pages
  c.fillStyle = shade('#3B2A1E', 0.8 + l, 0.5); c.beginPath(); c.moveTo(-w, 4 * s); c.lineTo(-w * 0.98, -h * 0.2); c.lineTo(w * 0.98, -h * 0.2); c.lineTo(w, 4 * s); c.closePath(); c.fill();
  c.fillStyle = shade(PAPER.warm, Math.min(1.0, 0.6 + l * 0.32 + flare * 0.3), 0.3);
  c.beginPath(); c.moveTo(-w * 0.94, 0); c.quadraticCurveTo(-w * 0.5, -h * 1.05, 0, -h * 0.5); c.lineTo(0, 0); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(w * 0.94, 0); c.quadraticCurveTo(w * 0.5, -h * 1.05, 0, -h * 0.5); c.lineTo(0, 0); c.closePath(); c.fill();
  c.fillStyle = 'rgba(60,40,20,0.18)'; for (let k = 0; k < 4; k++) { c.fillRect(-w * 0.82, -h * (0.2 + 0.13 * k), w * 0.65, Math.max(1, 2 * s)); c.fillRect(w * 0.2, -h * (0.2 + 0.13 * k), w * 0.62, Math.max(1, 2 * s)); }
  if (turn > 0 && turn < 1) {
    // the turning page: a quad folding over the spine
    const a = turn * Math.PI, px = Math.cos(a) * w * 0.94, py = -Math.sin(a) * h * 1.15;
    c.fillStyle = shade(PAPER.cream, 0.9 + l, 0.4); c.beginPath(); c.moveTo(0, 0); c.lineTo(px, py * 0.6 - 2 * s); c.lineTo(px, py * 0.6 + 14 * s); c.lineTo(0, 0); c.closePath(); c.fill();
  }
  c.restore();
}

/** a banker's lamp: brass base and stem, a green glass shade. Returns nothing; the light itself is drawn by drawLampLight. */
export function drawLamp(c: C, cam: Cam, t: number, pulse = 0) {
  const d = LAMP.d, s = scaleAt(d, cam);
  const p = proj(LAMP.x, LAMP.y, d, cam);
  c.save(); c.translate(p.x, p.y); c.scale(-s, s);
  // base
  c.fillStyle = shade(BRASS.dim, 0.85, 0.6); c.beginPath(); c.ellipse(0, -4, 62, 14, 0, 0, TAU); c.fill();
  c.fillStyle = shade(BRASS.mid, 0.9, 0.6); c.fillRect(-52, -26, 104, 22);
  c.fillStyle = BRASS.hi; c.globalAlpha = 0.3; c.fillRect(-52, -26, 104, 4); c.globalAlpha = 1;
  // stem
  c.fillStyle = shade(BRASS.mid, 0.9, 0.6); c.fillRect(-7, -190, 14, 170);
  c.fillStyle = BRASS.hi; c.globalAlpha = 0.35; c.fillRect(-7, -190, 4, 170); c.globalAlpha = 1;
  // the shade: a green glass half dome that glows from inside
  const sx = 40, sy = -250;
  c.save(); c.translate(sx, sy); c.rotate(-0.1);
  const gr = c.createLinearGradient(0, -70, 0, 20);
  gr.addColorStop(0, '#2C8F63'); gr.addColorStop(0.55, '#1C6A49'); gr.addColorStop(1, '#0F3F2C');
  c.fillStyle = gr; c.beginPath(); c.moveTo(-96, 18); c.quadraticCurveTo(-90, -72, 0, -76); c.quadraticCurveTo(90, -72, 96, 18); c.closePath(); c.fill();
  c.globalCompositeOperation = 'lighter';
  const ig = c.createRadialGradient(0, 14, 4, 0, 14, 110);
  ig.addColorStop(0, `rgba(255,230,160,${0.85 + 0.15 * pulse})`); ig.addColorStop(1, 'rgba(255,200,100,0)');
  c.fillStyle = ig; c.fillRect(-110, -80, 220, 120);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = shade(BRASS.hot, 1.2, 0.6); c.fillRect(-98, 14, 196, 8);
  c.restore();
  // the pull chain
  c.strokeStyle = BRASS.hot; c.lineWidth = 2; c.beginPath(); c.moveTo(70, -224); c.lineTo(72, -190); c.stroke(); c.fillStyle = BRASS.hot; c.beginPath(); c.arc(72, -186, 4, 0, TAU); c.fill();
  c.restore();
}

/** the light of the lamp: a warm cone down onto the desk and a big soft pool, additive. k = overall strength (a pulse on every token). */
export function drawLampLight(c: C, cam: Cam, k = 1) {
  const d = BULB.d, p = proj(BULB.x, BULB.y, d, cam), s = p.s;
  c.save(); c.globalCompositeOperation = 'lighter';
  // the cone
  const g = c.createLinearGradient(0, p.y, 0, p.y + 520 * s);
  g.addColorStop(0, `rgba(255,214,140,${0.22 * k})`); g.addColorStop(1, 'rgba(255,190,100,0)');
  c.fillStyle = g; c.beginPath(); c.moveTo(p.x - 70 * s, p.y); c.lineTo(p.x + 70 * s, p.y); c.lineTo(p.x + 380 * s, p.y + 560 * s); c.lineTo(p.x - 560 * s, p.y + 560 * s); c.closePath(); c.fill();
  // the pool
  const R = 900 * s;
  const rg = c.createRadialGradient(p.x, p.y + 160 * s, 10 * s, p.x, p.y + 160 * s, R);
  rg.addColorStop(0, `rgba(255,206,120,${0.2 * k})`); rg.addColorStop(0.45, `rgba(255,170,80,${0.07 * k})`); rg.addColorStop(1, 'rgba(255,150,60,0)');
  c.fillStyle = rg; c.fillRect(p.x - R, p.y + 160 * s - R, 2 * R, 2 * R);
  c.restore();
}

// ------------------------------------------------------------------------------------------------------------------ the cart (RAM)
// (CART and cartSlotXY live in world.ts)
export function drawCart(c: C, cam: Cam, lamps: Lamp[], dx = 0) {
  const d = D.cart, s = scaleAt(d, cam);
  const wCard = CART.cols * CART.cell + 70, w = wCard * s;
  const bx = proj(CART.x + dx, 0, d, cam).x, x0 = bx - w / 2;
  if (x0 > W + 50 || x0 + w < -80) return;
  const l = Math.min(1.0, 0.62 + lightAt(CART.x, CART.top, d, lamps) * 0.55);
  const yBot = proj(0, CART.top + 30 + 14, d, cam).y;
  const yTop = proj(0, CART.top + 30 + 14 - (3 * CART.shelf + 120), d, cam).y;
  // back panel, two posts, a crown, four planks
  c.fillStyle = shade(WOOD.dark, l * 1.05, 0.4); c.fillRect(x0, yTop, w, yBot - yTop);
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(x0, yTop, w, (yBot - yTop) * 0.07);
  const post = 22 * s;
  c.fillStyle = shade(WOOD.mid, l * 1.15, 0.5); c.fillRect(x0 - post * 0.5, yTop - 14 * s, post, yBot - yTop + 14 * s); c.fillRect(x0 + w - post * 0.5, yTop - 14 * s, post, yBot - yTop + 14 * s);
  c.fillStyle = shade(WOOD.light, l * 1.1, 0.5); c.fillRect(x0 - post, yTop - 26 * s, w + post * 2, 16 * s);
  c.fillStyle = shade(BRASS.mid, l * 0.9, 0.6); c.fillRect(x0 - post, yTop - 26 * s, w + post * 2, Math.max(1.5, 3 * s));
  for (let r = 0; r < 4; r++) {
    const py = proj(0, CART.top + 30 + 2 - r * CART.shelf, d, cam).y;
    c.fillStyle = shade(WOOD.light, l * 1.15, 0.5); c.fillRect(x0 - post * 0.5, py, w + post, 14 * s);
    c.fillStyle = shade(BRASS.dim, l * 0.95, 0.6); c.fillRect(x0 - post * 0.5, py, w + post, Math.max(1.4, 2.6 * s));
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x0, py + 14 * s, w, Math.max(1, 3 * s));
  }
  // the handle (brass tube) and two wheels: it hangs off the right post, below the crown (it used to rise above the cart and read as a stray stick between the cards)
  c.strokeStyle = shade(BRASS.mid, l, 0.6); c.lineWidth = Math.max(2.5, 8 * s); c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x0 + w, yTop + 30 * s); c.lineTo(x0 + w + 60 * s, yTop + 46 * s); c.lineTo(x0 + w + 60 * s, yTop + 150 * s); c.stroke();
  for (const wx of [x0 + 40 * s, x0 + w - 40 * s]) {
    c.fillStyle = '#0A0A09'; c.beginPath(); c.arc(wx, yBot + 30 * s, 30 * s, 0, TAU); c.fill();
    c.fillStyle = shade(BRASS.dim, l, 0.6); c.beginPath(); c.arc(wx, yBot + 30 * s, 11 * s, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,225,170,0.18)'; c.lineWidth = Math.max(1, 2 * s); c.beginPath(); c.arc(wx, yBot + 30 * s, 24 * s, Math.PI * 1.1, Math.PI * 1.7); c.stroke();
  }
}

// ------------------------------------------------------------------------------------------------------------------ the far wall: a tall arched window and dim shelves
export function drawFar(c: C, cam: Cam, t: number, lamps: Lamp[]) {
  const d = D.far, s = scaleAt(d, cam);
  // ground: deep green-black
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0B1814'); g.addColorStop(0.6, '#08110E'); g.addColorStop(1, '#050B09');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // the arched window: cool moonlight, the one cold colour of the room
  const wc = proj(-1100, -300, d, cam);
  const ww = 360 * s * 1.9, wh = 800 * s * 1.9;
  c.save(); c.translate(wc.x, wc.y);
  const mg = c.createLinearGradient(0, -wh / 2, 0, wh / 2);
  mg.addColorStop(0, '#2E4A63'); mg.addColorStop(1, '#162A3A');
  c.fillStyle = mg; c.beginPath(); c.moveTo(-ww / 2, wh / 2); c.lineTo(-ww / 2, -wh / 2 + ww / 2); c.arc(0, -wh / 2 + ww / 2, ww / 2, Math.PI, 0); c.lineTo(ww / 2, wh / 2); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(10,18,16,0.9)'; c.lineWidth = Math.max(2, 9 * s); c.beginPath(); c.moveTo(0, -wh / 2); c.lineTo(0, wh / 2); c.moveTo(-ww / 2, -wh * 0.1); c.lineTo(ww / 2, -wh * 0.1); c.moveTo(-ww / 2, wh * 0.22); c.lineTo(ww / 2, wh * 0.22); c.stroke();
  c.globalCompositeOperation = 'lighter';
  const wg = c.createRadialGradient(0, -wh * 0.1, 10, 0, -wh * 0.1, wh * 0.9);
  wg.addColorStop(0, 'rgba(90,140,190,0.22)'); wg.addColorStop(1, 'rgba(60,100,150,0)');
  c.fillStyle = wg; c.fillRect(-wh, -wh * 1.1, wh * 2, wh * 2);
  c.restore();
}

// ------------------------------------------------------------------------------------------------------------------ atmosphere
/** dust motes drifting through the room; brighter where the lamp is. Parallax by depth layer. */
export function drawDust(c: C, cam: Cam, t: number, bulb: { x: number; y: number }, n = 70) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const z = hash(i, 11), sp = 4 + 12 * z;
    const px = (hash(i, 12) * (W + 300) + t * sp * (0.3 + z) - cam.x * (0.1 + 0.5 * z)) % (W + 300);
    const x = (px + (W + 300)) % (W + 300) - 150;
    const y = ((hash(i, 13) * (H + 300) - t * sp * 0.55 * (0.3 + z) - cam.y * 0.2) % (H + 300) + (H + 300)) % (H + 300) - 150 + 16 * Math.sin(t * (0.3 + z * 0.4) + i);
    const near = Math.exp(-Math.hypot((x - bulb.x) / 760, (y - bulb.y) / 520) * 1.35);
    const a = (0.025 + 0.15 * z) * (0.25 + near * 1.6);
    const r = 1.2 + 2.6 * z;
    c.fillStyle = `rgba(255,224,160,${Math.min(0.5, a)})`;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  c.restore();
}
/** a few large out-of-focus discs in front of the camera */
export function drawBokeh(c: C, t: number, bulb: { x: number; y: number }) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const x = (hash(i, 21) * W * 1.2 + t * (6 + 5 * hash(i, 22)) * (i % 2 ? 1 : -1) + W * 2) % (W * 1.2) - W * 0.1;
    const y = hash(i, 23) * H * 0.9 + 12 * Math.sin(t * 0.3 + i);
    const r = 60 + 90 * hash(i, 24);
    const near = Math.exp(-Math.hypot((x - bulb.x) / 900, (y - bulb.y) / 600) * 1.1);
    const g = c.createRadialGradient(x, y, r * 0.2, x, y, r);
    g.addColorStop(0, `rgba(255,214,140,${0.03 + 0.06 * near})`); g.addColorStop(0.8, `rgba(255,190,100,${0.015 + 0.03 * near})`); g.addColorStop(1, 'rgba(255,190,100,0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  c.restore();
}
