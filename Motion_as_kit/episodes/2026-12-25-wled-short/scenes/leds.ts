// Addressable LEDs for the WLED Short, drawn in Canvas2D: 5050 packages with an additive glow, flex strips, dot-matrix
// signs and the strip effects. Every function is pure in its arguments, so frames and motion-blur sub-samples agree.
import { clamp, hash, noise2, TAU } from '@engine/util';

type C = CanvasRenderingContext2D;
export type RGB = [number, number, number];
/** colour and level (0..1) of one pixel */
export type Px = [RGB, number];
export type Fx = (i: number, n: number) => Px;

export const WHITE: RGB = [255, 250, 240];
export const AMBER: RGB = [255, 201, 60];
export const ORANGE: RGB = [255, 118, 12];
export const TEAL: RGB = [79, 214, 196];
export const RED: RGB = [255, 62, 72];

export const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export function hsv(h: number, s = 1, v = 1): RGB {
  h = ((h % 360) + 360) % 360;
  const f = (n: number) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return [f(5), f(3), f(1)];
}

const sprites = new Map<number, HTMLCanvasElement>();
function sprite(rgb: RGB) {
  const r = rgb[0] >> 4, g = rgb[1] >> 4, b = rgb[2] >> 4, key = (r << 8) | (g << 4) | b;
  let s = sprites.get(key);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = 96;
    const x = s.getContext('2d', { willReadFrequently: true })!;
    const col = (a: number) => `rgba(${r * 17},${g * 17},${b * 17},${a})`;
    const gr = x.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, col(0.8)); gr.addColorStop(0.2, col(0.45)); gr.addColorStop(0.5, col(0.13)); gr.addColorStop(1, col(0));
    x.fillStyle = gr; x.fillRect(0, 0, 96, 96);
    sprites.set(key, s);
  }
  return s;
}

/** an additive glow of radius r */
export function glow(c: C, x: number, y: number, r: number, rgb: RGB, a = 1) {
  if (a <= 0.01) return;
  const ga = c.globalAlpha, op = c.globalCompositeOperation;
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = ga * Math.min(1, a);
  c.drawImage(sprite(rgb), x - r, y - r, r * 2, r * 2);
  c.globalAlpha = ga;
  c.globalCompositeOperation = op;
}

export interface Led { x: number; y: number; s: number; c: RGB; on: number }

/** 5050 packages: dark body, the die in its colour with a white-hot core, then all glows on top (so no package covers a neighbour's light) */
export function leds(c: C, list: Led[], o: { pack?: string; off?: string; spread?: number; gain?: number } = {}) {
  c.fillStyle = o.pack ?? '#2B2338';
  c.beginPath();
  for (const l of list) c.roundRect(l.x - l.s / 2, l.y - l.s / 2, l.s, l.s, l.s * 0.22);
  c.fill();
  c.fillStyle = o.off ?? '#161020';
  c.beginPath();
  for (const l of list) { c.moveTo(l.x + l.s * 0.38, l.y); c.arc(l.x, l.y, l.s * 0.38, 0, TAU); }
  c.fill();
  for (const l of list) {
    if (l.on < 0.02) continue;
    c.fillStyle = css(l.c, clamp(l.on));
    c.beginPath(); c.arc(l.x, l.y, l.s * 0.38, 0, TAU); c.fill();
    c.fillStyle = `rgba(255,255,255,${0.9 * clamp(l.on)})`;
    c.beginPath(); c.arc(l.x, l.y, l.s * 0.2, 0, TAU); c.fill();
  }
  for (const l of list) glow(c, l.x, l.y, l.s * (o.spread ?? 2.4), l.c, l.on * (o.gain ?? 1));
}

/** the black flex board under a run of LEDs, with copper pads in the gaps */
export function flex(c: C, x0: number, x1: number, y: number, h: number) {
  c.fillStyle = '#1C1428';
  c.beginPath(); c.roundRect(x0, y - h / 2, x1 - x0, h, 8); c.fill();
  c.strokeStyle = '#55416A'; c.lineWidth = 2; c.stroke();
}

/** a horizontal strip of n LEDs centred on cx */
export function strip(c: C, cx: number, y: number, n: number, pitch: number, size: number, fx: Fx, o: { gain?: number; spread?: number } = {}) {
  const x0 = cx - ((n - 1) * pitch) / 2;
  flex(c, x0 - pitch * 0.62, x0 + (n - 1) * pitch + pitch * 0.62, y, size * 1.5);
  c.fillStyle = '#B98545';
  for (let i = 0; i < n - 1; i++) {
    const xm = x0 + i * pitch + pitch / 2;
    c.fillRect(xm - 3, y - size * 0.46, 6, size * 0.22);
    c.fillRect(xm - 3, y + size * 0.24, 6, size * 0.22);
  }
  leds(c, Array.from({ length: n }, (_, i) => { const [col, on] = fx(i, n); return { x: x0 + i * pitch, y, s: size, c: col, on }; }), o);
}

// ------------------------------------------------------------------------------------------------ effects
export const rainbow = (t: number): Fx => (i, n) => [hsv((i * 420) / n - t * 160), 1];

export const meteor = (t: number, speed = 26): Fx => (i, n) => {
  // two meteors half a lap apart, each a white head and a long fading blue tail
  const lap = n + 8;
  let best: Px = [[70, 110, 220], 0.18];
  for (const off of [0, lap / 2]) {
    const d = ((t * speed + off) % lap) - i;
    if (d < -0.5) continue;
    const on = d < 1.2 ? 1 : clamp(Math.exp(-d / 7) * (0.9 + 0.1 * noise2(i * 1.7, t * 7, 3)));
    if (on > best[1]) best = [d < 1.2 ? WHITE : [96, 180, 255], on];
  }
  return best;
};

export const fire = (t: number): Fx => (i, n) => {
  const u = i / Math.max(1, n - 1);
  const h = clamp(1.05 - u * 0.9 + 0.55 * noise2(i * 0.5 - t * 6, t * 1.8, 11));
  if (h < 0.3) return [[150, 16, 0], h * 2];
  if (h < 0.6) return [[235, 52, 0], 0.85];
  if (h < 0.84) return [[255, 134, 12], 1];
  return [[255, 222, 92], 1];
};

/** 1D fireworks: a new burst every `every` s, seven sparks each, fading over about a second */
export function fireworks(t: number, seed = 5, every = 0.42): Fx {
  const bursts: { age: number; at: number; col: RGB; k: number }[] = [];
  const k1 = Math.floor(t / every);
  for (let k = k1 - 3; k <= k1; k++) {
    const age = t - (k * every + hash(k, seed, 1) * 0.1);
    if (age >= 0 && age <= 1.1) bursts.push({ age, k, at: 0.12 + 0.76 * hash(k, seed, 2), col: hsv(hash(k, seed, 3) * 360, 0.9) });
  }
  return (i, n) => {
    let r = 0, g = 0, b = 0, w = 0;
    for (const br of bursts) {
      for (let j = 0; j < 7; j++) {
        const v = ((j - 3) / 3) * n * 0.34 * (0.55 + 0.9 * hash(br.k, j, seed));
        const d = i - (br.at * n + v * br.age * (1 - 0.4 * br.age));
        if (d > 2 || d < -2) continue;
        const a = Math.exp(-d * d * 1.5) * Math.pow(1 - br.age / 1.1, 1.3);
        const col = br.age < 0.07 ? WHITE : br.col;
        r += col[0] * a; g += col[1] * a; b += col[2] * a; w += a;
      }
    }
    if (w < 0.03) return [[70, 46, 100], 0.06];
    return [[r / w, g / w, b / w], clamp(w * 1.5)];
  };
}

/** a range filling pixel by pixel (WLED's countdown overlay does this in the last minute), over a calmer base effect */
export const filling = (frac: number, col: RGB, base: Fx, baseLevel = 0.6): Fx => (i, n) => {
  const k = frac * n;
  if (i < Math.floor(k)) return [col, 1];
  if (i === Math.floor(k)) return [col, clamp(Math.max(0.35, k - i))];
  const [c, on] = base(i, n);
  return [c, on * baseLevel];
};

// ------------------------------------------------------------------------------------------------ dot matrix
const GLYPH: Record<string, string[]> = {
  '0': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['0', '0', '1', '0', '1', '0', '0'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
};

export const matrixCols = (s: string) => [...s].reduce((a, ch) => a + GLYPH[ch]![0]!.length + 1, -1);

/** a dot-matrix sign: unlit dots are faint, lit dots are round LEDs with a glow; `col`/`level` get the dot's column and row */
export function matrix(c: C, s: string, cx: number, cy: number, pitch: number, col: (x: number, y: number) => RGB, level: (x: number, y: number) => number = () => 1, off = 0.075) {
  const x0 = cx - ((matrixCols(s) - 1) * pitch) / 2, y0 = cy - 3 * pitch, r = pitch * 0.37;
  const lit: Led[] = [];
  c.fillStyle = `rgba(255,243,220,${off})`;
  c.beginPath();
  let ci = 0;
  for (const ch of s) {
    const g = GLYPH[ch]!;
    for (let x = 0; x < g[0]!.length; x++) {
      for (let y = 0; y < 7; y++) {
        const px = x0 + (ci + x) * pitch, py = y0 + y * pitch;
        if (g[y]![x] === '1') lit.push({ x: px, y: py, s: r * 2, c: col(ci + x, y), on: level(ci + x, y) });
        else { c.moveTo(px + r * 0.8, py); c.arc(px, py, r * 0.8, 0, TAU); }
      }
    }
    ci += g[0]!.length + 1;
  }
  c.fill();
  for (const l of lit) {
    c.fillStyle = css(l.c, clamp(l.on));
    c.beginPath(); c.arc(l.x, l.y, r, 0, TAU); c.fill();
    c.fillStyle = `rgba(255,255,255,${0.5 * clamp(l.on)})`;
    c.beginPath(); c.arc(l.x, l.y, r * 0.45, 0, TAU); c.fill();
  }
  for (const l of lit) glow(c, l.x, l.y, pitch * 1.25, l.c, 0.75 * l.on);
}
