// terrain.ts: the geometry of the strata world, all on the CPU and deterministic.
//   a seeded heightfield  ->  K contour layers (marching squares, smoothed)  ->  a stacked, laser-cut mesh (tops + cut walls)
//   plus the baked light: a soft key-lamp shadow map and ambient occlusion over the quantised heights, and line-of-sight maps per node.
// Coordinates: x right, z towards the viewer (z grows downwards on the plan), y up. The model is centred on the origin.
import * as THREE from 'three';

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
export function hash(...xs: number[]) {
  let h = 2166136261 >>> 0;
  for (const x of xs) {
    h ^= Math.floor(x * 1000003) | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function noise2(x: number, y: number, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = fade(x - ix), fy = fade(y - iy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy) * 2 - 1;
}
export function fbm2(x: number, y: number, oct = 4, seed = 0) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f, y * f, seed + i * 7); f *= 2; a *= 0.5; }
  return s;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface Massif { u: number; v: number; ru: number; rv: number; a: number; p?: number }
export interface TerrainOpts {
  nx: number; nz: number;
  /** footprint of the model in world units */
  sx: number; sz: number;
  layers: number; layerH: number;
  seed: number;
  massifs: Massif[];
  /** strength of the ridged noise that carves the ranges (0..1) */
  ridges?: number;
  /** contrast curve on the normalised height (>1 = broader lowlands, sharper peaks) */
  gamma?: number;
}

type P2 = [number, number];

export class Terrain {
  readonly nx: number; readonly nz: number; readonly sx: number; readonly sz: number; readonly K: number; readonly layerH: number;
  /** continuous height in layer units: 1 = the base slab, K = the highest layer; one value per grid vertex */
  g: Float32Array;
  /** the layer index (1..K) of the top surface at each vertex */
  q: Uint8Array;
  readonly cx: number; readonly cz: number;
  constructor(public o: TerrainOpts) {
    this.nx = o.nx; this.nz = o.nz; this.sx = o.sx; this.sz = o.sz; this.K = o.layers; this.layerH = o.layerH;
    this.cx = o.sx / (o.nx - 1); this.cz = o.sz / (o.nz - 1);
    this.g = new Float32Array(o.nx * o.nz);
    this.q = new Uint8Array(o.nx * o.nz);
    this.fill();
  }

  private height01(u: number, v: number) {
    const o = this.o;
    const wu = u + 0.05 * fbm2(u * 3.1, v * 3.1, 3, o.seed + 1), wv = v + 0.05 * fbm2(u * 3.1 + 9, v * 3.1 + 4, 3, o.seed + 2);
    let m = 0;
    for (const s of o.massifs) {
      const d = ((wu - s.u) / s.ru) ** 2 + ((wv - s.v) / s.rv) ** 2;
      m += s.a * Math.exp(-d * (s.p ?? 1));
    }
    // ridged multifractal: sharp crests that follow the massifs, valleys in between
    let r = 0, amp = 0.5, f = 1;
    for (let i = 0; i < 4; i++) { const n = 1 - Math.abs(noise2(wu * 3.0 * f, wv * 3.0 * f * 1.2, o.seed + 20 + i)); r += amp * n * n; f *= 2.0; amp *= 0.5; }
    const base = 0.05 + 0.12 * (0.5 + 0.5 * fbm2(wu * 2.2, wv * 2.2, 3, o.seed + 5));
    const h = base + Math.min(1, m) * (0.55 + (o.ridges ?? 0.6) * 0.6 * r);
    return Math.min(1, Math.max(0, h));
  }

  private fill() {
    const { nx, nz, K } = this;
    const raw = new Float32Array(nx * nz);
    let mn = 1e9, mx = -1e9;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const h = this.height01(i / (nx - 1), j / (nz - 1));
      raw[j * nx + i] = h; mn = Math.min(mn, h); mx = Math.max(mx, h);
    }
    const gamma = this.o.gamma ?? 1;
    for (let n = 0; n < raw.length; n++) {
      // the lowest ground is the base slab (layer 1), the highest peak reaches layer K; floor(g) is the layer of the top surface
      const gv = 1 + Math.pow((raw[n]! - mn) / (mx - mn), gamma) * (K - 1) * 0.9995;
      this.g[n] = gv;
      this.q[n] = Math.floor(gv);
    }
  }

  /** world x/z of grid vertex (i, j) */
  wx(i: number) { return -this.sx / 2 + i * this.cx; }
  wz(j: number) { return -this.sz / 2 + j * this.cz; }

  /** bilinear continuous height (layer units) at world x, z */
  gAt(x: number, z: number) {
    const fi = (x + this.sx / 2) / this.cx, fj = (z + this.sz / 2) / this.cz;
    const i = Math.min(this.nx - 2, Math.max(0, Math.floor(fi))), j = Math.min(this.nz - 2, Math.max(0, Math.floor(fj)));
    const a = Math.min(1, Math.max(0, fi - i)), b = Math.min(1, Math.max(0, fj - j));
    const g = this.g, nx = this.nx;
    return lerp(lerp(g[j * nx + i]!, g[j * nx + i + 1]!, a), lerp(g[(j + 1) * nx + i]!, g[(j + 1) * nx + i + 1]!, a), b);
  }
  /** world y of the top surface at x, z: the quantised height (the model is made of flat layers) */
  topY(x: number, z: number) { return Math.floor(Math.max(1, this.gAt(x, z)) + 1e-4) * this.layerH; }

  // ------------------------------------------------------------------ contours
  /** closed loops of the contour g = level, in world (x, z); the field is padded with "nothing" so loops close at the edge of the slab */
  contourLoops(level: number): P2[][] {
    const { nx, nz, g } = this;
    const W = nx + 2, H = nz + 2;
    const val = (i: number, j: number) => (i < 1 || j < 1 || i > nx || j > nz ? -1000 : g[(j - 1) * nx + (i - 1)]!);
    // crossing points are keyed by the edge they sit on
    const pts = new Map<number, P2>();
    const edgeKey = (i: number, j: number, horiz: boolean) => (j * W + i) * 2 + (horiz ? 0 : 1);
    const cross = (i0: number, j0: number, i1: number, j1: number) => {
      const horiz = j0 === j1;
      const key = horiz ? edgeKey(Math.min(i0, i1), j0, true) : edgeKey(i0, Math.min(j0, j1), false);
      if (!pts.has(key)) {
        const a = val(i0, j0), b = val(i1, j1);
        const t = b === a ? 0.5 : Math.min(1, Math.max(0, (level - a) / (b - a)));
        const x = i0 + (i1 - i0) * t - 1, y = j0 + (j1 - j0) * t - 1;
        pts.set(key, [this.wx(0) + x * this.cx, this.wz(0) + y * this.cz]);
      }
      return key;
    };
    const adj = new Map<number, number[]>();
    const link = (a: number, b: number) => {
      (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
      (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
    };
    for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = val(i, j) >= level, b = val(i + 1, j) >= level, c = val(i + 1, j + 1) >= level, d = val(i, j + 1) >= level;
      const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const top = () => cross(i, j, i + 1, j), right = () => cross(i + 1, j, i + 1, j + 1), bottom = () => cross(i, j + 1, i + 1, j + 1), left = () => cross(i, j, i, j + 1);
      switch (code) {
        case 1: case 14: link(left(), top()); break;
        case 2: case 13: link(top(), right()); break;
        case 3: case 12: link(left(), right()); break;
        case 4: case 11: link(right(), bottom()); break;
        case 6: case 9: link(top(), bottom()); break;
        case 7: case 8: link(left(), bottom()); break;
        case 5: case 10: {
          const centre = (val(i, j) + val(i + 1, j) + val(i + 1, j + 1) + val(i, j + 1)) / 4 >= level;
          if ((code === 5) === centre) { link(left(), bottom()); link(top(), right()); } else { link(left(), top()); link(right(), bottom()); }
          break;
        }
      }
    }
    // chain the segments into loops
    const loops: P2[][] = [], seen = new Set<number>();
    for (const start of adj.keys()) {
      if (seen.has(start)) continue;
      const loop: P2[] = [];
      let prev = -1, cur = start;
      for (let guard = 0; guard < 400000; guard++) {
        seen.add(cur);
        loop.push(pts.get(cur)!);
        const nb = adj.get(cur)!;
        const next = nb[0] !== prev ? nb[0]! : nb[1] ?? nb[0]!;
        if (next === start) break;
        prev = cur; cur = next;
        if (seen.has(cur)) break;
      }
      if (loop.length >= 4) loops.push(loop);
    }
    return loops;
  }

  // ------------------------------------------------------------------ meshing
  /** the stacked model: one BufferGeometry with every layer's top face and cut wall */
  build(smoothing = 1, tol = 0.004): { geo: THREE.BufferGeometry; loopsPerLayer: number[]; tris: number } {
    const pos: number[] = [], nor: number[] = [], lay: number[] = [], side: number[] = [], wuv: number[] = [], idx: number[] = [];
    // the tops and the cut walls are drawn by two materials (two small shaders instead of one with both branches): their triangles go in separate index lists
    const idxSide: number[] = [], gr: number[] = [], tint: number[] = [];
    const f32 = Math.fround, fract = (x: number) => x - Math.floor(x);
    // the shader's hash11 (Hoskins), in float32, so every layer keeps the grain direction and tint it always had
    const hash11 = (p: number) => { p = fract(f32(f32(p) * f32(0.1031))); p = f32(p * f32(p + f32(33.33))); p = f32(p * f32(p + p)); return fract(p); };
    const loopsPerLayer: number[] = new Array(this.K).fill(0);
    const chaikin = (l: P2[]) => {
      const out: P2[] = [];
      for (let i = 0; i < l.length; i++) {
        const a = l[i]!, b = l[(i + 1) % l.length]!;
        out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      return out;
    };
    const simplify = (l: P2[], eps: number) => {
      // Ramer-Douglas-Peucker on a closed loop: split at the two farthest points
      if (l.length < 8) return l;
      let ia = 0, ib = 0, best = -1;
      for (let i = 0; i < l.length; i += Math.max(1, (l.length / 64) | 0)) {
        const d = (l[i]![0] - l[0]![0]) ** 2 + (l[i]![1] - l[0]![1]) ** 2;
        if (d > best) { best = d; ib = i; }
      }
      const rdp = (a: number, b: number, out: P2[]) => {
        // points strictly between a and b (indices on the loop, a < b)
        const A = l[a]!, B = l[b]!;
        let dm = 0, im = -1;
        const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1e-9;
        for (let i = a + 1; i < b; i++) {
          const d = Math.abs((l[i]![0] - A[0]) * dz - (l[i]![1] - A[1]) * dx) / L;
          if (d > dm) { dm = d; im = i; }
        }
        if (im >= 0 && dm > eps) { rdp(a, im, out); out.push(l[im]!); rdp(im, b, out); }
      };
      const out: P2[] = [l[ia]!];
      rdp(ia, ib, out); out.push(l[ib]!);
      const l2 = l.slice(ib).concat(l.slice(0, ia + 1));
      const sub = (arr: P2[]) => {
        const res: P2[] = [];
        const r2 = (a: number, b: number) => {
          const A = arr[a]!, B = arr[b]!;
          let dm = 0, im = -1;
          const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1e-9;
          for (let i = a + 1; i < b; i++) { const d = Math.abs((arr[i]![0] - A[0]) * dz - (arr[i]![1] - A[1]) * dx) / L; if (d > dm) { dm = d; im = i; } }
          if (im >= 0 && dm > eps) { r2(a, im); res.push(arr[im]!); r2(im, b); }
        };
        r2(0, arr.length - 1);
        return res;
      };
      const second = sub(l2);
      return out.concat(second);
    };
    const area = (l: P2[]) => { let s = 0; for (let i = 0; i < l.length; i++) { const a = l[i]!, b = l[(i + 1) % l.length]!; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
    const inside = (p: P2, l: P2[]) => {
      let c = false;
      for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
        const a = l[i]!, b = l[j]!;
        if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
      }
      return c;
    };
    const H = this.layerH;
    // the highest layer first: the early depth test then skips the shading of every hidden layer below it (the model is seen from above)
    for (let k = this.K; k >= 1; k--) {
      let loops = this.contourLoops(k).map((l) => simplify(chaikin(l), tol)).filter((l) => l.length >= 3);
      for (let s = 1; s < smoothing; s++) loops = loops.map(chaikin).map((l) => simplify(l, tol));
      loopsPerLayer[k - 1] = loops.length;
      if (!loops.length) continue;
      // depth of nesting decides outer boundary (even) or hole (odd)
      const A = loops.map((l) => Math.abs(area(l)));
      const depth = loops.map((l, i) => loops.reduce((n, m, j) => (j !== i && A[j]! > A[i]! && inside(l[0]!, m) ? n + 1 : n), 0));
      const y0 = (k - 1) * H, y1 = k * H;
      loops.forEach((l, i) => {
        if (depth[i]! % 2) return;
        // holes of this outer: odd-depth loops directly inside it
        const holes = loops.filter((m, j) => depth[j]! === depth[i]! + 1 && inside(m[0]!, l) && A[j]! < A[i]!);
        const all = [l, ...holes];
        const v2 = all.map((p) => p.map((q) => new THREE.Vector2(q[0], q[1])));
        const flat: THREE.Vector2[] = v2.flat();
        const tris = THREE.ShapeUtils.triangulateShape(v2[0]!, v2.slice(1));
        const base = pos.length / 3;
        for (const p of flat) {
          pos.push(p.x, y1, p.y); nor.push(0, 1, 0); lay.push(k); side.push(0); wuv.push(p.x, p.y);
          const ga = hash11(k * 3.17) * 6.2831;
          gr.push(Math.cos(ga), Math.sin(ga), hash11(k * 1.7), hash11(k * 5.3)); tint.push(0.90 + 0.18 * hash11(k * 9.1));
        }
        for (const t of tris) idx.push(base + t[0]!, base + t[1]!, base + t[2]!);
      });
      // walls: every loop edge, normal away from the higher ground
      for (const l of loops) {
        let run = 0;
        for (let a = 0; a < l.length; a++) {
          const p = l[a]!, q = l[(a + 1) % l.length]!;
          const dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz);
          if (len < 1e-6) continue;
          let nxv = dz / len, nzv = -dx / len;
          const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, e = this.cx * 0.6;
          if (this.gAt(mx + nxv * e, mz + nzv * e) > this.gAt(mx - nxv * e, mz - nzv * e)) { nxv = -nxv; nzv = -nzv; }
          const b = pos.length / 3;
          pos.push(p[0], y0, p[1], q[0], y0, q[1], q[0], y1, q[1], p[0], y1, p[1]);
          for (let n = 0; n < 4; n++) { nor.push(nxv, 0, nzv); lay.push(k); side.push(1); gr.push(0, 0, 0, 0); tint.push(1); }
          wuv.push(run, 0, run + len, 0, run + len, 1, run, 1);
          run += len;
          idxSide.push(b, b + 1, b + 2, b, b + 2, b + 3);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('aLayer', new THREE.Float32BufferAttribute(lay, 1));
    geo.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
    geo.setAttribute('aUv', new THREE.Float32BufferAttribute(wuv, 2));
    geo.setAttribute('aGr', new THREE.Float32BufferAttribute(gr, 4));
    geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 1));
    const nTop = idx.length;
    geo.setIndex(idx.concat(idxSide));
    geo.addGroup(0, nTop, 0);
    geo.addGroup(nTop, idxSide.length, 1);
    return { geo, loopsPerLayer, tris: (nTop + idxSide.length) / 3 };
  }

  // ------------------------------------------------------------------ baked light
  /** terrain height (world y) of every texel of the nx x nz grid, from the quantised layers */
  heights(): Float32Array {
    const h = new Float32Array(this.nx * this.nz);
    for (let n = 0; n < h.length; n++) h[n] = this.q[n]! * this.layerH;
    return h;
  }
  private hy(h: Float32Array, x: number, z: number) {
    const fi = (x + this.sx / 2) / this.cx, fj = (z + this.sz / 2) / this.cz;
    if (fi < 0 || fj < 0 || fi > this.nx - 1 || fj > this.nz - 1) return -1;
    const i = Math.min(this.nx - 1, Math.round(fi)), j = Math.min(this.nz - 1, Math.round(fj));
    return h[j * this.nx + i]!;
  }
  /**
   * RGBA8 map over the grid: R = fraction of the key lamp that reaches the top surface (soft shadow), G = ambient occlusion, B/A = 255.
   * The lamp is a disc light at azimuth `az` (rad, 0 = +x, pi/2 = +z) and elevation `el`, `soft` = angular radius (rad).
   */
  bakeLight(az: number, el: number, soft: number, rays = 9): Uint8Array {
    const { nx, nz } = this;
    const h = this.heights();
    const out = new Uint8Array(nx * nz * 4);
    const steps = 56, maxD = 9;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = this.wx(i), z = this.wz(j), y = h[j * nx + i]! + 0.02;
      let lit = 0;
      for (let r = 0; r < rays; r++) {
        const a = az + (r === 0 ? 0 : Math.cos(r * 2.4) * soft * 1.15), e = el + (r === 0 ? 0 : Math.sin(r * 2.4) * soft * 0.8);
        const dx = Math.cos(a) * Math.cos(e), dz = Math.sin(a) * Math.cos(e), dy = Math.sin(e);
        let blocked = false;
        for (let s = 1; s <= steps; s++) {
          const t = (s / steps) ** 1.4 * maxD;
          const px = x + dx * t, pz = z + dz * t, py = y + dy * t;
          if (px < -this.sx / 2 || px > this.sx / 2 || pz < -this.sz / 2 || pz > this.sz / 2) break;
          if (this.hy(h, px, pz) > py) { blocked = true; break; }
        }
        if (!blocked) lit++;
      }
      // ambient occlusion: how much higher ground stands around the texel (8 directions, 4 distances)
      let occ = 0, cnt = 0;
      for (let d = 0; d < 8; d++) {
        const a = (d / 8) * Math.PI * 2;
        for (let s = 1; s <= 4; s++) {
          const t = s * 0.28;
          const hh = this.hy(h, x + Math.cos(a) * t, z + Math.sin(a) * t);
          if (hh < 0) continue;
          occ += Math.min(1, Math.max(0, (hh - y) / (t * 1.6 + 0.12))) * (1 / s);
          cnt += 1 / s;
        }
      }
      const ao = 1 - 0.85 * (cnt ? occ / cnt : 0);
      const o = (j * nx + i) * 4;
      out[o] = Math.round((lit / rays) * 255); out[o + 1] = Math.round(Math.min(1, Math.max(0, ao)) * 255); out[o + 2] = 255; out[o + 3] = 255;
    }
    // one 3x3 box blur of the shadow and the occlusion channels
    const src = out.slice();
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (let c = 0; c < 2; c++) {
      let sum = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        sum += src[(jj * nx + ii) * 4 + c]!; n++;
      }
      out[(j * nx + i) * 4 + c] = Math.round(sum / n);
    }
    return out;
  }

  /** line-of-sight maps: for each node (x, y, z of its antenna) the share of the sight line that is clear to every texel; 0..255, one byte per texel */
  bakeVisibility(nodes: { x: number; y: number; z: number }[]): Uint8Array[] {
    const { nx, nz } = this;
    const h = this.heights();
    return nodes.map((nd) => {
      const out = new Uint8Array(nx * nz);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const x = this.wx(i), z = this.wz(j), y = h[j * nx + i]! + 0.04;
        const dx = x - nd.x, dz = z - nd.z, dist = Math.hypot(dx, dz);
        const steps = Math.max(2, Math.min(80, Math.ceil(dist / (this.cx * 0.7))));
        let clear = 1;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const py = nd.y + (y - nd.y) * t;
          const ground = this.hy(h, nd.x + dx * t, nd.z + dz * t);
          // soft: how far the ground is above the sight line (0.35 u = fully blocked)
          const above = ground - py;
          if (above > 0) clear = Math.min(clear, Math.max(0, 1 - above / 0.35));
          if (clear <= 0) break;
        }
        out[j * nx + i] = Math.round(clear * 255);
      }
      return out;
    });
  }
}

/** pack up to 4 byte maps into one RGBA8 DataTexture over the terrain grid */
export function packTexture(nx: number, nz: number, maps: (Uint8Array | null)[]): THREE.DataTexture {
  const d = new Uint8Array(nx * nz * 4);
  for (let n = 0; n < nx * nz; n++) for (let c = 0; c < 4; c++) d[n * 4 + c] = maps[c] ? maps[c]![n]! : 0;
  const t = new THREE.DataTexture(d, nx, nz, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true;
  return t;
}
