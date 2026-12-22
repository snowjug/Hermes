// The museum look: colours, fonts, and the textures of the gallery (plaster wall, light pool, gilded frame, paper, shadows).
// Everything is baked once from seeded noise; nothing depends on time.
import * as THREE from 'three';
import { F, font, measure } from '@engine/type';
import { hash, noise2, TAU } from '@engine/util';

export type C = CanvasRenderingContext2D;
export const INK = '#17121C', INK2 = '#241C2C', GRAPH = '#4A3F57', ASH = '#B6ABC4', BONE = '#F2ECDF', CREAM = '#F3EDDF';
export const BRASS = '#E8C15A', BRASSD = '#9C7A2E', CORAL = '#FF5A47', PINK = '#FF5C9A';
export const COBALT = '#1546D8', RED = '#E0342A', LAGOON = '#0C8E79', TXT = '#1B1524';

export const HEAD = F.archivo(100, 900);
export const COND = F.archivo(75, 900);
export const WIDE = F.archivo(125, 900);
export const BODY = F.archivo(100, 700);
export const MONO = F.mono(500);
export const MONOB = F.mono(700);
export const SERIF = F.serif(600);
export const SERIFI = F.serif(600, true);

export function canvas(w: number, h: number) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  return cv;
}
export const ctx2 = (cv: HTMLCanvasElement) => cv.getContext('2d')!;

export function texture(cv: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** size so that `s` is at most `maxW` wide */
export function fit(s: string, fam: string, size: number, maxW: number, sp = 0) {
  const w = measure(s, fam, size, sp);
  return w > maxW ? (size * maxW) / w : size;
}

export function str(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, o: { align?: CanvasTextAlign; sp?: number; a?: number } = {}) {
  const ga = c.globalAlpha;
  c.font = font(fam, size); c.fillStyle = col; c.textBaseline = 'alphabetic';
  const sp = o.sp ?? 0;
  c.letterSpacing = `${sp}px`;
  c.textAlign = o.align ?? 'left';
  if (o.a !== undefined) c.globalAlpha = ga * o.a;
  c.fillText(s, x + (o.align === 'center' ? sp / 2 : 0), y);
  c.letterSpacing = '0px'; c.textAlign = 'left'; c.globalAlpha = ga;
}

/** plum-black gallery plaster with a brass picture rail */
export function wallCanvas(w: number, h: number, seed: number, rail = -1) {
  const cv = canvas(w, h), c = ctx2(cv);
  c.fillStyle = '#1C1523'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    const x = hash(i, seed, 1) * w, y = hash(i, seed, 2) * h, r = 20 + 130 * hash(i, seed, 3) ** 2, light = hash(i, seed, 4) < 0.5;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, light ? 'rgba(96,74,112,0.085)' : 'rgba(6,3,10,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < (w * h) / 260; i++) {
    const x = hash(i, seed, 11) * w, y = hash(i, seed, 12) * h;
    c.fillStyle = hash(i, seed, 13) < 0.5 ? 'rgba(255,240,255,0.045)' : 'rgba(0,0,0,0.13)';
    c.fillRect(x, y, 1 + 1.6 * hash(i, seed, 14), 1 + 1.6 * hash(i, seed, 15));
  }
  if (rail >= 0) {
    const g = c.createLinearGradient(0, rail - 9, 0, rail + 9);
    g.addColorStop(0, '#4A3A1C'); g.addColorStop(0.45, '#C9A24A'); g.addColorStop(1, '#2A200F');
    c.fillStyle = g; c.fillRect(0, rail - 7, w, 14);
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, rail + 8, w, 10);
  }
  const v = c.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, 'rgba(0,0,0,0.30)'); v.addColorStop(0.3, 'rgba(0,0,0,0)'); v.addColorStop(0.75, 'rgba(0,0,0,0.12)'); v.addColorStop(1, 'rgba(0,0,0,0.5)');
  c.fillStyle = v; c.fillRect(0, 0, w, h);
  return cv;
}

/** a soft round light pool (white, alpha falls off like a Gaussian: no hard rim) */
export function poolCanvas(n = 512) {
  const cv = canvas(n, n), c = ctx2(cv), r = n / 2;
  const g = c.createRadialGradient(r, r, 0, r, r, r);
  const stops: [number, number][] = [[0, 1], [0.18, 0.86], [0.34, 0.62], [0.5, 0.38], [0.66, 0.19], [0.82, 0.07], [1, 0]];
  for (const [p, a] of stops) g.addColorStop(p, `rgba(255,255,255,${a})`);
  c.fillStyle = g; c.fillRect(0, 0, n, n);
  return cv;
}

/** a blurred dark rectangle: the frame's shadow on the wall */
export function shadowCanvas(w: number, h: number, blur: number) {
  const pad = blur * 3, cv = canvas(w + 2 * pad, h + 2 * pad), c = ctx2(cv);
  c.filter = `blur(${blur}px)`;
  c.fillStyle = '#000000';
  c.fillRect(pad, pad, w, h);
  return { cv, pad };
}

/** brushed gold leaf, repeated along the frame's sides */
export function goldCanvas() {
  const cv = canvas(512, 128), c = ctx2(cv);
  const g = c.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#B8903C'); g.addColorStop(0.3, '#F1D27A'); g.addColorStop(0.55, '#C99D45'); g.addColorStop(1, '#8E6A2A');
  c.fillStyle = g; c.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 1400; i++) {
    const y = hash(i, 71) * 128, x = hash(i, 72) * 512, l = 12 + 90 * hash(i, 73);
    c.fillStyle = hash(i, 74) < 0.5 ? `rgba(255,236,170,${0.08 + 0.16 * hash(i, 75)})` : `rgba(80,52,10,${0.08 + 0.18 * hash(i, 75)})`;
    c.fillRect(x, y, l, 0.6 + 1.4 * hash(i, 76));
    if (x + l > 512) c.fillRect(x - 512, y, l, 0.6 + 1.4 * hash(i, 76));
  }
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(40,24,4,${0.25 * hash(i, 81)})`;
    c.beginPath(); c.arc(hash(i, 82) * 512, hash(i, 83) * 128, 0.6 + 1.6 * hash(i, 84) ** 2, 0, TAU); c.fill();
  }
  // a row of small beads near the outer edge
  for (let x = 8; x < 512; x += 16) {
    const bg = c.createRadialGradient(x - 2, 30, 0, x, 32, 7);
    bg.addColorStop(0, '#FFF0B8'); bg.addColorStop(1, '#8A6525');
    c.fillStyle = bg; c.beginPath(); c.arc(x, 32, 5.2, 0, TAU); c.fill();
  }
  return cv;
}

/**
 * A moulded picture frame as real geometry: a profile of (inset, height) rings, four mitred sides, each face lit by its own
 * normal (a lamp above and slightly left), so the bevels read as the camera moves. Vertex colours carry the light.
 */
export function frameGeometry(w: number, h: number, profile: [number, number][]) {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const L = new THREE.Vector3(-0.35, 0.78, 0.52).normalize(), H = L.clone().add(new THREE.Vector3(0, 0, 1)).normalize();
  const n = new THREE.Vector3();
  const pmax = profile[profile.length - 1]![0];
  const side = (s: number, k: number) => {
    const [d0, z0] = profile[k]!, [d1, z1] = profile[k + 1]!;
    const W2 = w / 2, H2 = h / 2;
    let q: [number, number, number][];
    let len: number;
    const dd = d1 - d0, dz = z1 - z0;
    if (s === 0) { q = [[-W2 + d0, H2 - d0, z0], [W2 - d0, H2 - d0, z0], [W2 - d1, H2 - d1, z1], [-W2 + d1, H2 - d1, z1]]; n.set(0, dz, dd); len = w; }
    else if (s === 1) { q = [[W2 - d0, -H2 + d0, z0], [-W2 + d0, -H2 + d0, z0], [-W2 + d1, -H2 + d1, z1], [W2 - d1, -H2 + d1, z1]]; n.set(0, -dz, dd); len = w; }
    else if (s === 2) { q = [[-W2 + d0, -H2 + d0, z0], [-W2 + d0, H2 - d0, z0], [-W2 + d1, H2 - d1, z1], [-W2 + d1, -H2 + d1, z1]]; n.set(-dz, 0, dd); len = h; }
    else { q = [[W2 - d0, H2 - d0, z0], [W2 - d0, -H2 + d0, z0], [W2 - d1, -H2 + d1, z1], [W2 - d1, H2 - d1, z1]]; n.set(dz, 0, dd); len = h; }
    n.normalize();
    const diff = Math.max(0, n.dot(L)), spec = Math.pow(Math.max(0, n.dot(H)), 30);
    const b = 0.3 + 0.78 * diff + 0.75 * spec;
    const i0 = pos.length / 3;
    const us = [0, len / 512, (len - (d1 - d0)) / 512, (d1 - d0) / 512];
    const vs = [1 - d0 / pmax, 1 - d0 / pmax, 1 - d1 / pmax, 1 - d1 / pmax];
    q.forEach((p, j) => {
      pos.push(...p); uv.push(us[j]!, vs[j]!);
      const edge = j === 1 || j === 2 ? 0.93 : 1;
      col.push(b * edge, b * edge, b * edge);
    });
    idx.push(i0, i0 + 2, i0 + 1, i0, i0 + 3, i0 + 2);
  };
  for (let s = 0; s < 4; s++) for (let k = 0; k < profile.length - 1; k++) side(s, k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** a smooth value-noise wobble for edges */
export const wob = (x: number, seed: number) => noise2(x, 0.37, seed);
