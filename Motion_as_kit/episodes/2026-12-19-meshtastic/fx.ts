// fx.ts: the dynamic light of the model, computed on the CPU and handed to the shaders as small maps.
// The renders run on a GPU-less machine (software GL), where every instruction of a fragment shader is paid for every pixel of every sub-frame.
// The LED pools and the wavefront rings are soft and smooth, so they live in a map over the plan (3x the terrain grid, 2 half-float channels:
// R = the radios' pools, G = the wavefront rings) that the terrain shader reads with one fetch. Distances are 3D (radio antenna to the top surface of each
// texel), so a ring climbs the stepped layers exactly as the shader version did; line-of-sight maps gate both.
import * as THREE from 'three';
import type { Terrain } from '@ep/terrain';

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
/** float -> IEEE half-float bits (values here are 0..4: tiny ones flush to zero, big ones clamp) */
function toHalf(x: number) {
  if (!(x > 0)) return 0;
  f32[0] = x > 8 ? 8 : x;
  const b = u32[0]!, s = (b >>> 16) & 0x8000, e = ((b >>> 23) & 0xff) - 112;
  if (e <= 0) return s;
  if (e >= 31) return s | 0x7bff;
  return s | ((e << 10) + (((b & 0x7fffff) + 0x1000) >>> 13));
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface FxState { glow: number; ringR: number; ringA: number; ringW: number; reach: number }
export interface FxNode { x: number; y: number; z: number }

/** bilinear sample of a byte map laid out like a GL texture over [0,1]^2 (texel centres at (i + 0.5) / n, clamped at the edge), the way the shaders read the baked maps */
function sampleBytes(map: Uint8Array, nx: number, nz: number, u: number, v: number) {
  const fx = Math.min(nx - 1, Math.max(0, u * nx - 0.5)), fz = Math.min(nz - 1, Math.max(0, v * nz - 0.5));
  const i = Math.floor(fx), j = Math.floor(fz), i1 = Math.min(nx - 1, i + 1), j1 = Math.min(nz - 1, j + 1), a = fx - i, b = fz - j;
  const m = (jj: number, ii: number) => map[jj * nx + ii]!;
  return ((m(j, i) * (1 - a) + m(j, i1) * a) * (1 - b) + (m(j1, i) * (1 - a) + m(j1, i1) * a) * b) / 255;
}

export class FxMap {
  readonly nx: number;
  readonly nz: number;
  readonly N: number;
  readonly tex: THREE.DataTexture;
  private data: Uint16Array;
  private pool: Float32Array[] = [];
  private box: [number, number, number, number][] = [];
  private dist: Float32Array[] = [];
  private vis: Float32Array[] = [];
  private binStart: Uint32Array[] = [];
  private binIdx: Uint32Array[] = [];
  private readonly BIN = 0.1;
  private poolAcc: Float32Array;
  private ringAcc: Float32Array;

  constructor(T: Terrain, nodes: FxNode[], vis: Uint8Array[], sx: number, sz: number, scale = 3, poolS2 = 0.9) {
    this.nx = T.nx * scale; this.nz = T.nz * scale; this.N = this.nx * this.nz;
    const { nx, nz, N } = this;
    const ht = new Float32Array(N);
    // (a few grid points on the model's rim hold NaN heights: those texels take the base slab's height)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const h = T.topY(((i + 0.5) / nx - 0.5) * sx, ((j + 0.5) / nz - 0.5) * sz); ht[j * nx + i] = Number.isFinite(h) ? h : T.layerH; }
    const rx = 2.6 * nx / sx, rz = 2.6 * nz / sz; // the pool is gone beyond ~2.6 units
    nodes.forEach((nd, k) => {
      const dist = new Float32Array(N), vv = new Float32Array(N), pool = new Float32Array(N);
      let maxD = 0;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const n = j * nx + i, u = (i + 0.5) / nx, v = (j + 0.5) / nz;
        const dx = (u - 0.5) * sx - nd.x, dz = (v - 0.5) * sz - nd.z, dy = ht[n]! - nd.y;
        const d2 = dx * dx + dy * dy + dz * dz;
        dist[n] = Math.sqrt(d2);
        vv[n] = sampleBytes(vis[k]!, T.nx, T.nz, u, v);
        pool[n] = Math.exp(-d2 / poolS2) * (0.25 + 0.75 * vv[n]!);
        if (dist[n]! > maxD) maxD = dist[n]!;
      }
      this.dist.push(dist); this.vis.push(vv); this.pool.push(pool);
      const ci = Math.round(((nd.x / sx) + 0.5) * nx - 0.5), cj = Math.round(((nd.z / sz) + 0.5) * nz - 0.5);
      this.box.push([Math.max(0, Math.floor(ci - rx)), Math.min(nx - 1, Math.ceil(ci + rx)), Math.max(0, Math.floor(cj - rz)), Math.min(nz - 1, Math.ceil(cj + rz))]);
      // texels binned by distance (counting sort): a ring only touches the few bins around its radius
      const nb = Math.ceil(maxD / this.BIN) + 2, start = new Uint32Array(nb + 1), idx = new Uint32Array(N);
      for (let n = 0; n < N; n++) start[Math.floor(dist[n]! / this.BIN) + 1]!++;
      for (let b = 0; b < nb; b++) start[b + 1]! += start[b]!;
      const fill = start.slice(0, nb);
      for (let n = 0; n < N; n++) idx[fill[Math.floor(dist[n]! / this.BIN)]!++] = n;
      this.binStart.push(start); this.binIdx.push(idx);
    });
    this.data = new Uint16Array(N * 2);
    this.poolAcc = new Float32Array(N);
    this.ringAcc = new Float32Array(N);
    this.tex = new THREE.DataTexture(this.data, nx, nz, THREE.RGFormat, THREE.HalfFloatType);
    this.tex.magFilter = THREE.LinearFilter; this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; this.tex.flipY = false;
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping;
    this.tex.needsUpdate = true;
  }

  /** fill the map for the radios' current state and upload it */
  update(state: FxState[]) {
    const { nx, N, poolAcc, ringAcc } = this;
    poolAcc.fill(0); ringAcc.fill(0);
    state.forEach((s, k) => {
      if (k >= this.pool.length) return;
      if (s.glow > 0.001) {
        const [i0, i1, j0, j1] = this.box[k]!, p = this.pool[k]!, g = s.glow;
        for (let j = j0; j <= j1; j++) for (let n = j * nx + i0, e = j * nx + i1; n <= e; n++) poolAcc[n]! += g * p[n]!;
      }
      if (s.ringA > 0.001) {
        const R = s.ringR, W = s.ringW, A = s.ringA, rw = s.reach;
        const lo = Math.max(R - W * 3, 0), hi = Math.min(R + W * 3.2, rw);
        if (hi <= lo) return;
        const d = this.dist[k]!, vv = this.vis[k]!, start = this.binStart[k]!, idx = this.binIdx[k]!;
        const b0 = Math.max(0, Math.floor(lo / this.BIN)), b1 = Math.min(start.length - 2, Math.floor(hi / this.BIN));
        for (let n = start[b0]!, e = start[b1 + 1]!; n < e; n++) {
          const t = idx[n]!, r = d[t]! - R;
          if (d[t]! > rw) continue;
          const q = r / W, front = Math.exp(-q * q);
          const trail = smooth(-W * 3, 0, r) * (1 - smooth(-0.5 * W, W, r)) * 0.10;
          const reach = 1 - smooth(rw * 0.55, rw, d[t]!);
          ringAcc[t]! += (front + trail) * A * vv[t]! * reach;
        }
      }
    });
    const data = this.data;
    for (let n = 0; n < N; n++) { data[n * 2] = toHalf(poolAcc[n]!); data[n * 2 + 1] = toHalf(ringAcc[n]!); }
    this.tex.needsUpdate = true;
  }
}

/** the radios' light on the cutting mat: a small map around the model, 0.05 exp(-d^2 / 6) per radio times its glow */
export class MatLight {
  readonly nx: number;
  readonly nz: number;
  readonly cx: number;
  readonly cz: number;
  readonly w: number;
  readonly h: number;
  readonly tex: THREE.DataTexture;
  private data: Uint16Array;
  private acc: Float32Array;
  private k: Float32Array[] = [];
  private box: [number, number, number, number][] = [];

  /** a map of w x h world units centred at (cx, cz), `res` texels per unit; the mat lies at y = matY */
  constructor(nodes: FxNode[], w = 48, h = 30, cx = 0, cz = 0, res = 6, matY = -0.002) {
    this.w = w; this.h = h; this.cx = cx; this.cz = cz;
    this.nx = Math.round(w * res); this.nz = Math.round(h * res);
    const { nx, nz } = this, N = nx * nz;
    const R = Math.sqrt(40);
    nodes.forEach((nd) => {
      const kk = new Float32Array(N);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const dx = cx + ((i + 0.5) / nx - 0.5) * w - nd.x, dz = cz + ((j + 0.5) / nz - 0.5) * h - nd.z, dy = matY - nd.y;
        const d2 = dx * dx + dy * dy + dz * dz;
        kk[j * nx + i] = d2 < 40 ? 0.05 * Math.exp(-d2 / 6) : 0;
      }
      this.k.push(kk);
      const ci = Math.round(((nd.x - cx) / w + 0.5) * nx - 0.5), cj = Math.round(((nd.z - cz) / h + 0.5) * nz - 0.5);
      this.box.push([Math.max(0, Math.floor(ci - R * res)), Math.min(nx - 1, Math.ceil(ci + R * res)), Math.max(0, Math.floor(cj - R * res)), Math.min(nz - 1, Math.ceil(cj + R * res))]);
    });
    this.data = new Uint16Array(N);
    this.acc = new Float32Array(N);
    this.tex = new THREE.DataTexture(this.data, nx, nz, THREE.RedFormat, THREE.HalfFloatType);
    this.tex.magFilter = THREE.LinearFilter; this.tex.minFilter = THREE.LinearFilter; this.tex.generateMipmaps = false; this.tex.flipY = false;
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping;
    this.tex.needsUpdate = true;
  }

  update(state: { glow: number }[]) {
    const { nx, acc, data } = this;
    acc.fill(0);
    state.forEach((s, k) => {
      if (k >= this.k.length || s.glow <= 0.001) return;
      const [i0, i1, j0, j1] = this.box[k]!, kk = this.k[k]!, g = s.glow;
      for (let j = j0; j <= j1; j++) for (let n = j * nx + i0, e = j * nx + i1; n <= e; n++) acc[n]! += g * kk[n]!;
    });
    for (let n = 0; n < acc.length; n++) data[n] = toHalf(acc[n]!);
    this.tex.needsUpdate = true;
  }
}

/**
 * The model's contact shadow and the lamp's cast shadow on the cutting mat, baked into a byte map (the multiplier of the mat's colour): a box of
 * sx x sz units on the origin, the lamp direction `lamp` (towards the lamp). The map covers w x h units around the origin at `res` texels per unit.
 */
export function makeMatShadow(sx: number, sz: number, lamp: THREE.Vector3, w = 48, h = 36, res = 12) {
  const nx = Math.round(w * res), nz = Math.round(h * res), data = new Uint8Array(nx * nz);
  const sdb = (px: number, pz: number) => {
    const dx = Math.abs(px) - sx / 2, dz = Math.abs(pz) - sz / 2;
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
  };
  const k = 1.6 / Math.max(lamp.y, 0.15), offx = -lamp.x * k, offz = -lamp.z * k;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = ((i + 0.5) / nx - 0.5) * w, z = ((j + 0.5) / nz - 0.5) * h;
    const d0 = sdb(x, z), d1 = sdb(x - offx, z - offz);
    const cs = Math.exp(-Math.max(d0, 0) * 2.6);
    const cst = Math.exp(-Math.max(d1, 0) * 0.9) * (1 - smooth(-0.8, 0.4, d0));
    data[j * nx + i] = Math.round(Math.min(1, Math.max(0, 1 - 0.80 * cs * 0.65 - 0.55 * cst)) * 255);
  }
  const tex = new THREE.DataTexture(data, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.flipY = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
