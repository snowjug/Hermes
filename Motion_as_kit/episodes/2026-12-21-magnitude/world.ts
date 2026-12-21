// world.ts: the library of the Magnitude video (theme `stacks`): a 2.5D world of flat cards at different depths seen by one camera.
// Everything here is a pure function of time (seeded hashes only). A "card" is a plane facing the camera at depth d; a world point (x, y) on it lands at
//   screen = (W/2 + (x - cam.x) * s, H/2 + (y - cam.y) * s),   s = FOCAL / (d - cam.z)
// so a camera move gives real parallax and a dolly gives real scale change, while every card is drawn as plain Canvas2D (cheap, sharp, motion-blur friendly).
import { W, H } from '@engine/gl';
import { clamp, ease, lerp, hash } from '@engine/util';

export { W, H, clamp, ease, lerp, hash };

export const FOCAL = 1000;
/** card depths (distance from the camera plane at cam.z = 0) */
export const D = { far: 3600, wall: 2100, cart: 1250, desk: 1000, cab: 1000, counter: 1000, fore: 520 };

export interface Cam { x: number; y: number; z: number; zoom: number }
export const scaleAt = (d: number, cam: Cam) => (cam.zoom * FOCAL) / Math.max(90, d - cam.z);
export function proj(x: number, y: number, d: number, cam: Cam) {
  const s = scaleAt(d, cam);
  return { x: W / 2 + (x - cam.x) * s, y: H / 2 + (y - cam.y) * s, s };
}

// ------------------------------------------------------------------------------------------------------------------ the model (the wall of experts)
export const COLS = 32, ROWS = 12, N = COLS * ROWS;               // 384 experts: the project's DeepSeek V4.1 Flash row says "384 experts"
export const CELL_W = 58, CELL_H = 112, PLANK = 16;
export const WALL_W = COLS * CELL_W, WALL_H = ROWS * (CELL_H + PLANK);
export const WALL_CX = -950;
export const WALL_X = WALL_CX - WALL_W / 2, WALL_Y = -WALL_H / 2 - 40;    // top-left of the wall on its card

export interface BookSpec { i: number; col: number; row: number; w: number; h: number; hue: number; label: boolean; bands: number; tilt: number; }
export const BOOK_COLORS = ['#1F4D3D', '#6B2A2F', '#1F3550', '#A8772C', '#2F6B6B', '#C9BC9A', '#8A4A2B', '#3B4A57', '#4B2F4F', '#5A6B2E', '#7A3B1F', '#27435A', '#7B6A3A', '#3E5E48'];
export const BOOKS: BookSpec[] = Array.from({ length: N }, (_, i) => {
  const row = Math.floor(i / COLS), col = i % COLS;
  return {
    i, col, row,
    w: 38 + Math.floor(hash(i, 1) * 15),
    h: 78 + Math.floor(hash(i, 2) * 30),
    hue: Math.floor(hash(i, 3) * BOOK_COLORS.length),
    label: hash(i, 4) > 0.55,
    bands: hash(i, 5) > 0.7 ? 2 : hash(i, 5) > 0.35 ? 1 : 0,
    tilt: hash(i, 6) > 0.93 ? (hash(i, 7) - 0.5) * 0.16 : 0,
  };
});
/** the slot (card coordinates of the book's bottom centre) of expert i on the wall */
export const wallSlot = (i: number) => {
  const b = BOOKS[i]!;
  return { x: WALL_X + (b.col + 0.5) * CELL_W, y: WALL_Y + (b.row + 1) * (CELL_H + PLANK) - PLANK, d: D.wall };
};

// ------------------------------------------------------------------------------------------------------------------ tokens: which experts wake up
/** a token pulse k wakes TOKEN_N experts (about 5 % of 384, the project's own figure); a different set each time, deterministic */
export const TOKEN_N = 19;
const orderCache = new Map<number, number[]>();
export function awakeSet(k: number): number[] {
  let o = orderCache.get(k);
  if (!o) {
    // pick TOKEN_N experts, spread over the wall: take the best hash in each of TOKEN_N horizontal stripes of the index space so the pattern looks like a scatter, not a clump
    const per = N / TOKEN_N;
    o = [];
    for (let s = 0; s < TOKEN_N; s++) {
      let best = -1, bv = -1;
      for (let j = Math.floor(s * per); j < Math.floor((s + 1) * per); j++) { const v = hash(j, k, 77); if (v > bv) { bv = v; best = j; } }
      o.push(best);
    }
    orderCache.set(k, o);
  }
  return o;
}
export const isAwakeIn = (i: number, k: number) => awakeSet(k).includes(i);

// ------------------------------------------------------------------------------------------------------------------ tiers: where a hot expert lives
/** hotness rank of an expert (0 = busiest): hash order, deterministic */
export const RANK: number[] = (() => { const idx = Array.from({ length: N }, (_, i) => i); idx.sort((a, b) => hash(a, 91) - hash(b, 91)); const r = new Array(N); idx.forEach((v, k) => { r[v] = k; }); return r; })();
/** how many experts the desk (graphics memory) and the cart (RAM) hold in the picture: the 32 GB card and 64 GB of RAM against a 249 GB model are about 13 % and 26 % */
export const N_DESK = 36, N_CART = 96;
export const tierOf = (i: number): 'desk' | 'cart' | 'wall' => (RANK[i]! < N_DESK ? 'desk' : RANK[i]! < N_DESK + N_CART ? 'cart' : 'wall');

export interface P3 { x: number; y: number; d: number }
/** the desk (graphics memory): a small hutch of 12 x 4 slots on the desk, card coordinates of the book's bottom centre */
export const DESK = { top: 312, hutchX: 430, hutchRows: 4, hutchCols: 12, hutchCell: 32, hutchRow: 78 };
export const hutchSlot = (r: number): P3 => { const c = r % DESK.hutchCols, row = Math.floor(r / DESK.hutchCols); return { x: DESK.hutchX + (c - (DESK.hutchCols - 1) / 2) * DESK.hutchCell, y: DESK.top - 14 - row * DESK.hutchRow, d: D.desk - 8 }; };
export const LAMP = { x: DESK.hutchX + 330, y: DESK.top, d: D.desk - 30 };
/** the bulb of the lamp (card coordinates), for the glow */
export const BULB = { x: LAMP.x - 52, y: DESK.top - 232, d: D.desk - 30 };
/** the cart (RAM): 4 shelves of 24 */
export const CART = { x: 20, top: 262, shelf: 96, cell: 31, cols: 24 };
export const cartSlotXY = (r: number): P3 => { const c = r % CART.cols, row = Math.floor(r / CART.cols); return { x: CART.x + (c - (CART.cols - 1) / 2) * CART.cell, y: CART.top + 30 - row * CART.shelf, d: D.cart - 6 }; };
/** a book is drawn at a size factor of its wall size: smaller on the cart, medium on the desk */
export const K_WALL = 1, K_CART = 0.62, K_DESK = 0.6;
export const kOf = (tier: 'desk' | 'cart' | 'wall') => (tier === 'desk' ? K_DESK : tier === 'cart' ? K_CART : K_WALL);
export const slotOf = (i: number): P3 => {
  const t = tierOf(i);
  if (t === 'desk') return hutchSlot(RANK[i]!);
  if (t === 'cart') return cartSlotXY(RANK[i]! - N_DESK);
  return wallSlot(i);
};

// ------------------------------------------------------------------------------------------------------------------ light
export interface Lamp { x: number; y: number; d: number; r: number; k: number }
/** brightness of the lit world at a card point (0.14 ambient .. 1): lamps are cards' points with a radius in card px */
export function lightAt(x: number, y: number, d: number, lamps: Lamp[]) {
  let l = 0.16;
  for (const p of lamps) {
    const dx = (x - p.x), dy = (y - p.y), dd = (d - p.d) * 0.45;
    const q = Math.hypot(dx, dy, dd) / p.r;
    l += p.k / (1 + q * q * 2.2);
  }
  return Math.min(1.25, l);
}

export const hex2 = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as [number, number, number]; };
/** a colour times a light level, as an rgb() string (cached by rounding the level) */
const shadeCache = new Map<string, string>();
export function shade(hexc: string, l: number, warm = 0) {
  const q = Math.round(clamp(l, 0, 1.4) * 40) / 40, key = `${hexc}|${q}|${warm}`;
  let s = shadeCache.get(key);
  if (!s) {
    const [r, g, b] = hex2(hexc);
    const k = q;
    s = `rgb(${Math.min(255, Math.round(r * k * (1 + 0.18 * warm)))},${Math.min(255, Math.round(g * k * (1 + 0.04 * warm)))},${Math.min(255, Math.round(b * k * (1 - 0.22 * warm)))})`;
    shadeCache.set(key, s);
  }
  return s;
}
