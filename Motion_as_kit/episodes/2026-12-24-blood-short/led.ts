// The scoreboard's LED matrix: a 5x7 font (scaled 2x with EPX smoothing for hero words), a heavier 8x12 digit face for the
// numbers, and pre-rendered dot sprites / text blocks (cached by content, so every frame stays a pure function of time).
import { HEX } from '@engine/palette';
import { rgb, mix } from '@kit/_ui';

export const AMBER = HEX.signal, ORANGE = HEX.ember, RED = HEX.blood, GREEN = HEX.acid, BONE = HEX.bone, ASH = HEX.ash, INK = HEX.ink;

const F5: Record<string, string> = {
  A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.',
  C: '.###.|#...#|#....|#....|#....|#...#|.###.', D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
  E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....',
  G: '.###.|#...#|#....|#.###|#...#|#...#|.####', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
  I: '###|.#.|.#.|.#.|.#.|.#.|###', J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..',
  K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|##..#|##..#|#.#.#|#..##|#..##|#...#',
  O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.', P: '####.|#...#|#...#|####.|#....|#....|#....',
  Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  S: '.####|#....|#....|.###.|....#|....#|####.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
  U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.', V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
  W: '#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  '0': '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.', '1': '..#..|.##..|..#..|..#..|..#..|..#..|.###.',
  '2': '.###.|#...#|....#|...#.|..#..|.#...|#####', '3': '#####|...#.|..#..|...#.|....#|#...#|.###.',
  '4': '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.', '5': '#####|#....|####.|....#|....#|#...#|.###.',
  '6': '..##.|.#...|#....|####.|#...#|#...#|.###.', '7': '#####|....#|...#.|..#..|.#...|.#...|.#...',
  '8': '.###.|#...#|#...#|.###.|#...#|#...#|.###.', '9': '.###.|#...#|#...#|.####|....#|...#.|.##..',
  ' ': '...|...|...|...|...|...|...', '.': '..|..|..|..|..|##|##', ',': '..|..|..|..|.#|.#|#.', "'": '#|#|.|.|.|.|.',
  '?': '.###.|#...#|....#|...#.|..#..|.....|..#..', '-': '....|....|....|####|....|....|....', ':': '.|#|.|.|.|#|.',
  '~': '.....|.....|.#...|#.#.#|...#.|.....|.....',
  s: '.....|.....|.####|#....|.###.|....#|####.', '/': '....#|...#.|...#.|..#..|.#...|.#...|#....',
};

// 8x12 heavy digits (2-LED strokes) for the hero numbers
const BIG: Record<string, string> = {
  '0': '..XXXX..|.XXXXXX.|XXX..XXX|XX....XX|XX....XX|XX....XX|XX....XX|XX....XX|XX....XX|XXX..XXX|.XXXXXX.|..XXXX..',
  '1': '...XX...|..XXX...|.XXXX...|...XX...|...XX...|...XX...|...XX...|...XX...|...XX...|...XX...|.XXXXXX.|.XXXXXX.',
  '2': '.XXXXXX.|XXXXXXXX|XX....XX|......XX|......XX|.....XXX|...XXXX.|..XXXX..|.XXX....|XXX.....|XXXXXXXX|XXXXXXXX',
  '3': '.XXXXXX.|XXXXXXXX|......XX|......XX|.....XX.|..XXXXX.|..XXXXX.|......XX|......XX|......XX|XXXXXXXX|.XXXXXX.',
  '4': '....XXX.|...XXXX.|..XX.XX.|..XX.XX.|.XX..XX.|.XX..XX.|XX...XX.|XXXXXXXX|XXXXXXXX|.....XX.|.....XX.|.....XX.',
  '5': 'XXXXXXXX|XXXXXXXX|XX......|XX......|XXXXXXX.|XXXXXXXX|......XX|......XX|......XX|XX....XX|XXXXXXXX|.XXXXXX.',
  '6': '..XXXXX.|.XXXXXX.|XXX.....|XX......|XXXXXXX.|XXXXXXXX|XX....XX|XX....XX|XX....XX|XX....XX|XXXXXXXX|.XXXXXX.',
  '7': 'XXXXXXXX|XXXXXXXX|......XX|.....XX.|.....XX.|....XX..|....XX..|...XX...|...XX...|...XX...|...XX...|...XX...',
  '8': '.XXXXXX.|XXXXXXXX|XX....XX|XX....XX|.XXXXXX.|.XXXXXX.|XX....XX|XX....XX|XX....XX|XX....XX|XXXXXXXX|.XXXXXX.',
  '9': '.XXXXXX.|XXXXXXXX|XX....XX|XX....XX|XX....XX|XXXXXXXX|.XXXXXXX|......XX|......XX|.....XXX|.XXXXXX.|.XXXXX..',
  ',': '...|...|...|...|...|...|...|...|...|.XX|.XX|XX.',
  '.': '..|..|..|..|..|..|..|..|..|..|XX|XX',
};

export interface BM { w: number; h: number; on: Uint8Array }
const bms = new Map<string, BM>();

/** Glyph rows of a string side by side. big: the 8x12 digit face (2-column gaps); x2: 2x with EPX smoothing. */
export function bitmap(s: string, o: { big?: boolean; x2?: boolean } = {}): BM {
  const key = `${s}|${o.big ? 1 : 0}${o.x2 ? 1 : 0}`;
  const hit = bms.get(key);
  if (hit) return hit;
  const set = o.big ? BIG : F5, gap = o.big ? 2 : 1;
  const gl = [...s].map((ch) => {
    const g = set[ch] ?? set[ch.toUpperCase()];
    if (!g) throw new Error(`no LED glyph '${ch}'`);
    return g.split('|');
  });
  const h = gl[0]!.length;
  const w = gl.reduce((a, g) => a + g[0]!.length, 0) + gap * (gl.length - 1);
  let on = new Uint8Array(w * h), x = 0;
  for (const g of gl) {
    g.forEach((row, y) => [...row].forEach((c, i) => { if (c !== '.') on[y * w + x + i] = 1; }));
    x += g[0]!.length + gap;
  }
  let bm: BM = { w, h, on };
  if (o.x2) bm = epx(bm);
  bms.set(key, bm);
  return bm;
}

function epx(b: BM): BM {
  const { w, h, on } = b, out = new Uint8Array(w * h * 4);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : on[y * w + x]!);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
    const q = [p, p, p, p];
    if (C === A && C !== D && A !== B) q[0] = A;
    if (A === B && A !== C && B !== D) q[1] = B;
    if (D === C && D !== B && C !== A) q[2] = C;
    if (B === D && B !== A && D !== C) q[3] = D;
    const o = (i: number, j: number) => (2 * y + j) * (2 * w) + 2 * x + i;
    out[o(0, 0)] = q[0]!; out[o(1, 0)] = q[1]!; out[o(0, 1)] = q[2]!; out[o(1, 1)] = q[3]!;
  }
  return { w: w * 2, h: h * 2, on: out };
}

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

const sprites = new Map<string, HTMLCanvasElement>();
/** A lit LED (core, hot centre and a soft halo) for pitch p. The sprite is 2p wide: draw its centre on the cell centre. */
export function dot(col: string, p: number) {
  const key = `${col}|${p}`;
  let c = sprites.get(key);
  if (c) return c;
  const S = p * 2;
  const [cv, x] = canvas(S, S);
  const g = x.createRadialGradient(p, p, p * 0.3, p, p, p);
  g.addColorStop(0, rgb(col, 0.42)); g.addColorStop(0.5, rgb(col, 0.14)); g.addColorStop(1, rgb(col, 0));
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  x.fillStyle = col; x.beginPath(); x.arc(p, p, p * 0.43, 0, Math.PI * 2); x.fill();
  x.fillStyle = mix(col, '#FFFFFF', 0.45); x.beginPath(); x.arc(p - p * 0.07, p - p * 0.08, p * 0.18, 0, Math.PI * 2); x.fill();
  sprites.set(key, cv);
  return (c = cv);
}

export function led(c: CanvasRenderingContext2D, col: string, x: number, y: number, p: number) {
  c.drawImage(dot(col, p), x - p, y - p);
}

const blocks = new Map<string, HTMLCanvasElement>();
function block(bm: BM, id: string, p: number, col: string) {
  const key = `${id}|${p}|${col}`;
  let cv = blocks.get(key);
  if (cv) return cv;
  const [c, x] = canvas(bm.w * p + p * 2, bm.h * p + p * 2);
  for (let y = 0; y < bm.h; y++) for (let i = 0; i < bm.w; i++) if (bm.on[y * bm.w + i]) led(x, col, p + i * p + p / 2, p + y * p + p / 2, p);
  blocks.set(key, c);
  return (cv = c);
}

export interface TextOpts { big?: boolean; x2?: boolean; a?: number; align?: 'left' | 'center' | 'right'; /** dim unlit cells behind the text */ ghost?: string; /** 0..1: the columns light left to right */ wipe?: number }
/** LED text with its top-left (or top-centre) at (x, y) and pitch p; returns the width. */
export function ledText(c: CanvasRenderingContext2D, s: string, x: number, y: number, p: number, col: string, o: TextOpts = {}) {
  const bm = bitmap(s, o), w = bm.w * p;
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  const prev = c.globalAlpha;
  if (o.a !== undefined) c.globalAlpha = prev * o.a;
  if (o.ghost) {
    c.fillStyle = o.ghost;
    c.beginPath();
    for (let j = 0; j < bm.h; j++) for (let i = 0; i < bm.w; i++) { const cx = x0 + i * p + p / 2, cy = y + j * p + p / 2; c.moveTo(cx + p * 0.36, cy); c.arc(cx, cy, p * 0.36, 0, Math.PI * 2); }
    c.fill();
  }
  c.save();
  if (o.wipe !== undefined && o.wipe < 1) { c.beginPath(); c.rect(x0 - p, y - p, (w + 2 * p) * o.wipe, bm.h * p + 2 * p); c.clip(); }
  c.drawImage(block(bm, `${s}|${o.big ? 1 : 0}${o.x2 ? 1 : 0}`, p, col), x0 - p, y - p);
  c.restore();
  c.globalAlpha = prev;
  return w;
}

export const textW = (s: string, p: number, o: { big?: boolean; x2?: boolean } = {}) => bitmap(s, o).w * p;

/** Odometer digits (8x12): digit k of `s` has rolled `off[k]` steps upward past its final value (off = 0 shows s). */
export function odometer(c: CanvasRenderingContext2D, s: string, x: number, y: number, p: number, col: string, off: number[]) {
  const step = 15;
  let x0 = x, k = 0;
  for (const ch of s) {
    const g = BIG[ch]!.split('|');
    const w = g[0]!.length;
    if (ch >= '0' && ch <= '9') {
      const rows = Math.round((off[k] ?? 0) * step), d = +ch;
      for (let r = 0; r < 12; r++) {
        const q = r + rows, idx = Math.floor(q / step), rr = q - idx * step;
        if (rr >= 12) continue;
        const gg = BIG[String((((d + idx) % 10) + 10) % 10)]!.split('|')[rr]!;
        for (let i = 0; i < 8; i++) if (gg[i] !== '.') led(c, col, x0 + i * p + p / 2, y + r * p + p / 2, p);
      }
      k++;
    } else g.forEach((row, r) => [...row].forEach((ch2, i) => { if (ch2 !== '.') led(c, col, x0 + i * p + p / 2, y + r * p + p / 2, p); }));
    x0 += (w + 2) * p;
  }
}
