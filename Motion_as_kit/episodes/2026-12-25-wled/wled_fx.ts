// LED effects for the WLED plate: our own approximations of the documented WLED effects (Rainbow, Aurora, Fire 2012, Meteor,
// Chase, Twinkle, Fireworks ...). Pure functions of time: (led index, strip length, t) -> sRGB 0..1. Shown as ILLUSTRATION.
import { clamp, fract, mod, TAU } from '@engine/util';

export type RGB = [number, number, number];
export type Fx = (i: number, n: number, t: number) => RGB;

const h1 = (x: number) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const h2 = (x: number, y: number) => h1(x * 1.37 + y * 91.73);
/** smooth value noise 2D, 0..1 */
function vn(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function hsv(hue: number, s: number, v: number): RGB {
  const k = (n: number) => mod(n + hue * 6, 6);
  const f = (n: number) => v - v * s * Math.max(0, Math.min(k(n), 4 - k(n), 1));
  return [f(5), f(3), f(1)];
}
const scale = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const add = (a: RGB, b: RGB): RGB => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export const WARM: RGB = [1.0, 0.6, 0.22];
export const GOLD: RGB = [1.0, 0.72, 0.18];

function heat(x: number): RGB {
  const k = clamp(x);
  if (k < 0.33) return [k * 3, 0, 0];
  if (k < 0.66) return [1, (k - 0.33) * 2.1, 0];
  return [1, 0.7 + (k - 0.66) * 0.75, (k - 0.66) * 2.2];
}

export const FX: Record<string, Fx> = {
  off: () => [0, 0, 0],
  dim: () => [0.035, 0.03, 0.04],
  warm: (i) => scale(WARM, 0.85 + 0.15 * h1(i)),
  orange: (i) => (i < 30 ? [1, 0.42, 0.02] : [0.02, 0.012, 0.01]),
  rainbow: (i, n, t) => hsv(fract(i / Math.max(n, 1) - t * 0.22), 0.95, 1),
  colorloop: (_i, _n, t) => hsv(fract(t * 0.16), 0.9, 1),
  aurora: (i, n, t) => {
    let c: RGB = [0.0, 0.03, 0.07];
    const cols: RGB[] = [[0.1, 1.0, 0.45], [0.05, 0.75, 0.85], [0.55, 0.25, 1.0], [0.1, 0.9, 0.6]];
    for (let k = 0; k < 4; k++) {
      const centre = fract(h1(k * 7.3) + t * (0.045 + 0.022 * k) * (k % 2 ? 1 : -1));
      let d = Math.abs(i / n - centre); d = Math.min(d, 1 - d);
      const w = Math.exp(-(d * d) / 0.006) * (0.55 + 0.45 * Math.sin(t * 1.1 + k * 2.2));
      c = add(c, scale(cols[k]!, Math.max(0, w)));
    }
    return c;
  },
  fire: (i, n, t) => {
    const x = i / Math.max(n, 1);
    const v = vn(i * 0.23, t * 5.5) * 0.75 + vn(i * 0.67 + 17, t * 10.5) * 0.5 - 0.18 + 0.1 * Math.sin(x * TAU * 3 + t * 3);
    return heat(v);
  },
  meteor: (i, n, t) => {
    const len = Math.max(8, n * 0.32), period = n + len;
    const head = mod(t * n * 0.62, period);
    const d = head - i;
    if (d < 0 || d > len) return [0.0, 0.006, 0.02];
    const flick = h1(i * 13.1 + Math.floor(t * 20)) < 0.78 ? 1 : 0.3;
    const k = Math.pow(1 - d / len, 1.6) * (d < 1.5 ? 1 : flick);
    return d < 1.5 ? [0.85, 0.95, 1] : [0.15 * k, 0.7 * k, 1.0 * k];
  },
  chase: (i, _n, t) => {
    const p = mod(i - t * 11, 9);
    if (p < 3) return [1, 0.08, 0.1];
    if (p >= 4.5 && p < 7.5) return [0.05, 0.95, 0.3];
    return [0.05, 0.03, 0.02];
  },
  twinkle: (i, _n, t) => {
    const f = 0.45 + h1(i * 7.7) * 0.7, v = Math.pow(Math.max(0, Math.sin(TAU * (t * f * 0.55 + h1(i * 3.1)))), 5);
    const cols: RGB[] = [GOLD, WARM, [1, 0.9, 0.75], [1, 0.45, 0.2]];
    return add([0.05, 0.03, 0.01], scale(cols[Math.floor(h1(i * 5.5) * 4)]!, v));
  },
  xmas: (i, _n, t) => {
    const cols: RGB[] = [[1, 0.06, 0.08], [0.05, 0.95, 0.25], [1, 0.72, 0.15], [0.85, 0.92, 1]];
    const f = 0.5 + h1(i * 9.2) * 0.9, v = 0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(TAU * (t * f * 0.6 + h1(i * 1.9)))), 3);
    return scale(cols[i % 4]!, v);
  },
  // random colour blobs light up, then fade (the docs' "Fireworks")
  fireworks: (i, n, t) => {
    let c: RGB = [0.01, 0.006, 0.02];
    const K = Math.max(4, Math.round(n / 9));
    for (let k = 0; k < K; k++) {
      const per = 0.65 + h1(k * 3.7) * 0.5, off = h1(k * 11.3) * per;
      const ev = Math.floor((t + off) / per), age = (t + off) - ev * per;
      const centre = h2(ev, k) * n, spread = 1.6 + age * 8;
      const d = (i - centre) / spread;
      const w = Math.exp(-d * d) * Math.exp(-age * 1.9) * 1.5;
      if (w > 0.01) c = add(c, scale(hsv(h2(ev + 5, k * 3), 0.82, 1), w));
    }
    return c;
  },
};

/** The countdown overlay: the first p (0..1) of the strip lit, the leading LED brightest. */
export function countdownFill(i: number, n: number, p: number): RGB {
  const head = p * n;
  if (i < head - 1) return [1.0, 0.66, 0.14];
  if (i < head) return scale([1, 0.92, 0.7], 0.4 + 0.6 * (head - i));
  return [0.03, 0.025, 0.04];
}

/** Cross-fade two LED colours. */
export function mixRGB(a: RGB, b: RGB, k: number): RGB {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
