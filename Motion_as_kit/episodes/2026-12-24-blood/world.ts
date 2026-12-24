// The code city of the Blood video: a field of blocks (files of a huge codebase), one edited block, a pulse that travels
// only along the edit's dependents, and the same blocks lifting off to spell BLOOD. Pure functions of their arguments.
import * as THREE from 'three';
import { clamp, ease, hash, lerp } from '@engine/util';
import { HEX } from '@engine/palette';

export const COLS = 46, ROWS = 30, GAP = 0.46, SIZE = 0.34;
const N = COLS * ROWS;

export const cellX = (i: number) => (i - (COLS - 1) / 2) * GAP;
export const cellZ = (j: number) => (j - (ROWS - 1) / 2) * GAP;
const idx = (i: number, j: number) => j * COLS + i;

/** the edited block */
export const EDIT = { i: 20, j: 19 };

/** dependents of the edited block, as a small tree: [i, j, parent index (-1 = the edit), depth] */
export const DEPS: [number, number, number, number][] = [
  [21, 18, -1, 1], [22, 17, 0, 2], [24, 17, 1, 3], [23, 15, 1, 3], [26, 16, 2, 4], [25, 14, 3, 4],
  [18, 17, -1, 1], [16, 16, 6, 2], [15, 14, 7, 3], [22, 21, -1, 1], [25, 21, 9, 2], [27, 20, 10, 3],
];
/** the dependents that are tests (drawn taller, with a bone cap) */
export const TESTS = [4, 8, 11];
/** other tests the edit cannot reach (grey caps: skipped) */
export const SKIPPED: [number, number][] = [[26, 21], [15, 19], [18, 20]];

const GLYPHS: Record<string, string[]> = {
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  O: ['011110', '100001', '100001', '100001', '100001', '100001', '011110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
};
const WORD = ['B', 'L', 'O', 'O', 'D'];
export const LCELL = 0.3;

/** targets of the BLOOD letters: [x, y, letter index] */
function letterCells(): [number, number, number][] {
  const out: [number, number, number][] = [];
  const gap = 2.0;
  const total = WORD.reduce((a, g) => a + GLYPHS[g]![0]!.length, 0) + (WORD.length - 1) * gap;
  let x0 = -total / 2;
  WORD.forEach((g, gi) => {
    const wide = GLYPHS[g]![0]!.length;
    GLYPHS[g]!.forEach((row, ry) => {
      for (let rx = 0; rx < wide; rx++) if (row[rx] === '1') out.push([(x0 + rx + 0.5) * LCELL, (6 - ry) * LCELL, gi]);
    });
    x0 += wide + gap;
  });
  return out;
}

export interface CityState {
  t: number;
  /** 0..1 the edited block lights and rises */
  edit: number;
  /** time the pulse starts travelling along the dependents (Infinity = never) */
  pulseAt: number;
  /** 0..1 the arcs of the dependency graph */
  arcs: number;
  /** 0..1 a wave from the edit turns everything it cannot reach into a low, dim 'reused' field */
  cached: number;
  /** 0..1 the skipped tests rise with their grey caps */
  skipped?: number;
  /** time the letters start to form (Infinity = never) */
  wordAt: number;
  /** time the letters drop back into the city (Infinity or absent = never) */
  fallAt?: number;
  /** overall brightness */
  dim: number;
}

export class City {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 100);
  private mesh: THREE.InstancedMesh;
  private caps: THREE.Mesh[] = [];
  private skipCaps: THREE.Mesh[] = [];
  private arcsG: THREE.Mesh[] = [];
  private ring: THREE.Mesh;
  private letters = letterCells();
  private assign: number[] = [];
  private dep = new Map<number, number>();
  private skip = new Set<number>();
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  private cBase = new THREE.Color('#343E57');
  private cHi = new THREE.Color('#465273');
  private cRed = new THREE.Color(HEX.signal);
  private cPurple = new THREE.Color(HEX.acid);
  private cBone = new THREE.Color(HEX.bone);
  private cDim = new THREE.Color('#161A24');
  private cSkip = new THREE.Color('#5A6275');

  constructor() {
    const geo = new THREE.BoxGeometry(SIZE, 1, SIZE);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-6, 10, 6); this.scene.add(key);
    const rim = new THREE.DirectionalLight(new THREE.Color(HEX.acid), 0.9); rim.position.set(8, 3, -8); this.scene.add(rim);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    this.scene.fog = new THREE.Fog(new THREE.Color(HEX.ink), 14, 30);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color('#0A0C11') }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; this.scene.add(floor);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 48), new THREE.MeshBasicMaterial({ color: this.cRed, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2; this.scene.add(this.ring);
    DEPS.forEach(([i, j], k) => this.dep.set(idx(i, j), k));
    for (const k of TESTS) {
      const [i, j] = DEPS[k]!;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(SIZE * 1.04, 0.07, SIZE * 1.04), new THREE.MeshBasicMaterial({ color: this.cBone }));
      cap.position.set(cellX(i), 1, cellZ(j)); this.scene.add(cap); this.caps.push(cap);
    }
    DEPS.forEach(([i, j, p]) => {
      const a = p < 0 ? [EDIT.i, EDIT.j] : [DEPS[p]![0], DEPS[p]![1]];
      const pa = new THREE.Vector3(cellX(a[0]!), 0.75, cellZ(a[1]!)), pb = new THREE.Vector3(cellX(i), 0.75, cellZ(j));
      const mid = pa.clone().lerp(pb, 0.5); mid.y = 1.45 + 0.08 * pa.distanceTo(pb);
      const curve = new THREE.QuadraticBezierCurve3(pa, mid, pb);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.022, 6, false), new THREE.MeshBasicMaterial({ color: this.cPurple, transparent: true }));
      this.scene.add(tube); this.arcsG.push(tube);
    });
    for (const [i, j] of SKIPPED) {
      this.skip.add(idx(i, j));
      const cap = new THREE.Mesh(new THREE.BoxGeometry(SIZE * 1.04, 0.07, SIZE * 1.04), new THREE.MeshBasicMaterial({ color: new THREE.Color('#8A93A8') }));
      cap.position.set(cellX(i), 1, cellZ(j)); cap.visible = false; this.scene.add(cap); this.skipCaps.push(cap);
    }
    // give every letter cell a distinct block, spread over the whole field
    const order = [...Array(N).keys()].filter((n) => !this.dep.has(n) && !this.skip.has(n) && n !== idx(EDIT.i, EDIT.j)).sort((a, b) => hash(a, 7) - hash(b, 7));
    this.letters.forEach((_, k) => { this.assign[order[k]!] = k; });
  }

  /** screen position (logical px, 1920x1080) of the top of block (i, j) at height h */
  project(x: number, y: number, z: number): [number, number] {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return [(v.x + 1) * 960, (1 - v.y) * 540];
  }

  look(pos: [number, number, number], target: [number, number, number]) {
    this.camera.position.set(...pos);
    this.camera.lookAt(...target);
    this.camera.updateMatrixWorld();
  }

  update(s: CityState) {
    const t = s.t;
    const eI = idx(EDIT.i, EDIT.j);
    for (let n = 0; n < N; n++) {
      const i = n % COLS, j = Math.floor(n / COLS);
      let x = cellX(i), z = cellZ(j);
      // a calm breathing skyline
      let h = 0.12 + 0.55 * hash(n, 3) ** 2 + 0.035 * Math.sin(t * 1.7 + hash(n, 5) * 6.28 + (i + j) * 0.21);
      let y = 0, sx = 1, sz = 1;
      this.c.copy(this.cBase).lerp(this.cHi, hash(n, 9) * hash(n, 11));
      const k = this.dep.get(n);
      if (n === eI && s.edit > 0) {
        h = lerp(h, 1.35, ease.outBack(Math.min(1, s.edit)));
        this.c.lerp(this.cRed, clamp(s.edit * 3));
      } else if (k !== undefined) {
        const depth = DEPS[k]![3];
        const at = s.pulseAt + 0.11 * (depth - 1) + 0.02 * (k % 3);
        const on = clamp((t - at) / 0.16);
        if (on > 0) {
          h = lerp(h, TESTS.includes(k) ? 1.25 : 0.82, ease.outBack(on));
          this.c.lerp(this.cPurple, clamp(on * 1.5));
          this.c.lerp(this.cBone, 0.6 * clamp(1 - (t - at) / 0.22));
        }
      } else if (this.skip.has(n) && (s.skipped ?? 0) > 0) {
        h = lerp(h, 0.9, ease.outBack(Math.min(1, s.skipped!)));
        this.c.lerp(this.cSkip, clamp(s.skipped! * 1.5));
      } else if (s.cached > 0) {
        // the reuse wave: a bright ring runs out from the edit, leaving a low dim field behind it
        const d = Math.hypot(x - cellX(EDIT.i), z - cellZ(EDIT.j)), rr = s.cached * 15;
        const passed = clamp((rr - d) / 0.6), flash = s.cached < 1 ? clamp(1 - Math.abs(rr - d) / 0.7) : 0;
        this.c.lerp(this.cDim, 0.8 * passed).lerp(this.cBone, 0.5 * flash);
        h = lerp(h, h * 0.35, passed) + 0.15 * flash;
      }
      // the word: blocks lift off in a wave and become upright letters facing the camera
      if (t >= s.wordAt) {
        const li = this.assign[n];
        if (li !== undefined) {
          const [lx, ly, gi] = this.letters[li]!;
          const u = ease.inOutCubic(clamp((t - s.wordAt - 0.04 * gi - 0.1 * hash(n, 13)) / 0.66))
            * (1 - ease.inCubic(clamp((t - (s.fallAt ?? Infinity) - 0.02 * gi) / 0.3)));
          x = lerp(x, lx, u); z = lerp(z, 0.6, u);
          y = lerp(0, 1.55 + ly, u) + Math.sin(Math.PI * u) * 1.1;
          h = lerp(h, LCELL * 0.88, u);
          sx = lerp(1, (LCELL * 0.88) / SIZE, u); sz = lerp(1, 1.1, u);
          const col = gi === 0 ? this.cRed : this.cBone;
          this.c.lerp(col, clamp(u * 1.3)).multiplyScalar(1 + 0.3 * u);
        } else {
          const u = clamp((t - s.wordAt) / 0.7) * (1 - clamp((t - (s.fallAt ?? Infinity)) / 0.3));
          h = lerp(h, 0.06, u);
          this.c.lerp(this.cDim, 0.8 * u);
        }
      }
      this.c.multiplyScalar(s.dim);
      this.m.makeScale(sx, h, sz);
      this.m.setPosition(x, y, z);
      this.mesh.setMatrixAt(n, this.m);
      this.mesh.setColorAt(n, this.c);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    TESTS.forEach((k, q) => {
      const at = s.pulseAt + 0.11 * (DEPS[k]![3] - 1) + 0.02 * (k % 3);
      const on = clamp((t - at) / 0.16);
      const cap = this.caps[q]!;
      cap.visible = on > 0 && t < s.wordAt + 0.2;
      cap.position.y = lerp(0.6, 1.27, ease.outBack(on));
    });
    const ex = cellX(EDIT.i), ez = cellZ(EDIT.j);
    const ringK = clamp(s.edit);
    this.ring.visible = ringK > 0 && t < s.wordAt;
    this.ring.position.set(ex, 0.03, ez);
    const beat = (t * 1.6) % 1;
    this.ring.scale.setScalar(0.9 + 1.4 * beat);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = (1 - beat) * ringK * s.dim;
    this.arcsG.forEach((tube, k) => {
      const depth = DEPS[k]![3];
      const u = clamp(s.arcs * 4.5 - (depth - 1));
      tube.visible = u > 0 && t < s.wordAt;
      // 40 tube segments x 6 sides x 6 indices
      tube.geometry.setDrawRange(0, Math.round(40 * u) * 36);
      (tube.material as THREE.MeshBasicMaterial).opacity = 0.95 * s.dim;
    });
    this.skipCaps.forEach((cap, q) => {
      const k = clamp((s.skipped ?? 0) * 1.2 - 0.1 * q);
      cap.visible = k > 0 && t < s.wordAt;
      cap.position.y = lerp(0.2, 0.93, ease.outBack(k));
    });
  }
}
