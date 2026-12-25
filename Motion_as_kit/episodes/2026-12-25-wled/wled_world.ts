// The WLED plate's world: a miniature winter house at night. Walls, roof, snow, fence and tree are lit per vertex by up to NL
// "virtual lights" sampled from the LED strips, so the LEDs' colour spills onto the scene cheaply. LEDs are instanced pixels with
// additive billboard glows; snow, stars and sky fireworks are billboards too. Everything is set from (time, strip colours).
import * as THREE from 'three';
import { clamp, mulberry32, TAU } from '@engine/util';
import type { RGB } from '@ep/wled_fx';

export type V3 = [number, number, number];
export const NL = 40;
export const srgbToLin = (c: number) => Math.pow(clamp(c, 0, 1), 2.2);

export interface Strip { name: string; pts: THREE.Vector3[]; off: number; nLights: number }
export interface Burst { t0: number; p: V3; col: RGB; n: number; v: number; seed: number }

const LIT_VERT = /* glsl */ `
uniform vec3 uBase; uniform vec3 uAmb; uniform vec3 uMoonDir; uniform vec3 uMoonCol; uniform float uFall;
uniform vec3 uLP[${NL}]; uniform vec3 uLC[${NL}];
varying vec3 vCol; varying float vDist; varying float vH;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vec3 c = uAmb + uMoonCol * max(0.0, dot(n, uMoonDir));
  for (int i = 0; i < ${NL}; i++) {
    vec3 d = uLP[i] - wp.xyz; float d2 = dot(d, d);
    float ndl = max(0.0, dot(n, d) * inversesqrt(d2 + 1e-4)) * 0.75 + 0.25;
    c += uLC[i] * ndl / (1.0 + d2 * uFall);
  }
  vCol = uBase * c; vH = wp.y;
  vec4 mv = viewMatrix * wp; vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const LIT_FRAG = /* glsl */ `
uniform vec3 uFog; uniform vec2 uFogR;
varying vec3 vCol; varying float vDist;
void main(){ gl_FragColor = vec4(mix(vCol, uFog, smoothstep(uFogR.x, uFogR.y, vDist)), 1.0); }`;

const GLOW_VERT = /* glsl */ `
attribute vec3 iPos; attribute vec3 iCol; attribute float iSize;
varying vec2 vUv; varying vec3 vCol;
void main(){
  vUv = position.xy * 2.0; vCol = iCol;
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  mv.xy += position.xy * iSize;
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FRAG = /* glsl */ `
uniform float uK;
varying vec2 vUv; varying vec3 vCol;
void main(){ float a = exp(-dot(vUv, vUv) * uK) - exp(-uK); gl_FragColor = vec4(vCol * max(a, 0.0), 1.0); }`;

/** A pool of camera-facing additive glows. */
export class Glows {
  geo = new THREE.InstancedBufferGeometry();
  pos: Float32Array; col: Float32Array; size: Float32Array;
  n = 0;
  mesh: THREE.Mesh;
  constructor(public cap: number, k = 5, depthTest = true) {
    const q = new THREE.PlaneGeometry(1, 1);
    this.geo.index = q.index;
    this.geo.setAttribute('position', q.getAttribute('position'));
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3); this.size = new Float32Array(cap);
    const a = (arr: Float32Array, s: number) => new THREE.InstancedBufferAttribute(arr, s).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('iPos', a(this.pos, 3));
    this.geo.setAttribute('iCol', a(this.col, 3));
    this.geo.setAttribute('iSize', a(this.size, 1));
    const mat = new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms: { uK: { value: k } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }
  reset() { this.n = 0; }
  add(x: number, y: number, z: number, r: number, g: number, b: number, size: number) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.size[i] = size;
  }
  commit() {
    this.geo.instanceCount = this.n;
    for (const k of ['iPos', 'iCol', 'iSize']) (this.geo.getAttribute(k) as THREE.InstancedBufferAttribute).needsUpdate = true;
  }
}

/** tessellated bilinear quad p0-p1-p2-p3 (counter-clockwise seen from the front) */
export function grid(p0: V3, p1: V3, p2: V3, p3: V3, nu: number, nv: number): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const L = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  for (let j = 0; j <= nv; j++) {
    const a = L(p0, p3, j / nv), b = L(p1, p2, j / nv);
    for (let i = 0; i <= nu; i++) pos.push(...L(a, b, i / nu));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 2, d = a + nu + 1;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function line(a: V3, b: V3, n: number): THREE.Vector3[] {
  return Array.from({ length: n }, (_, i) => { const k = (i + 0.5) / n; return v(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); });
}
function frame(cx: number, cy: number, w: number, h: number, z: number, step: number): THREE.Vector3[] {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  return [
    ...line([x0, y0, z], [x0, y1, z], Math.round(h / step)), ...line([x0, y1, z], [x1, y1, z], Math.round(w / step)),
    ...line([x1, y1, z], [x1, y0, z], Math.round(h / step)), ...line([x1, y0, z], [x0, y0, z], Math.round(w / step)),
  ];
}

export const TREE = { x: -8.4, z: 1.4, h: 5.0, r: 1.85 };

export class World {
  scene = new THREE.Scene();
  strips: Record<string, Strip> = {};
  order = ['roof', 'windows', 'fence', 'tree', 'door'];
  leds: THREE.InstancedMesh;
  glow: Glows; sky: Glows; snow: Glows; fw: Glows;
  winMat: THREE.MeshBasicMaterial[] = [];
  spillMat: THREE.MeshBasicMaterial[] = [];
  treeMeshes: THREE.Mesh[] = [];
  private small = new Uint8Array(1024);
  private sm4 = new THREE.Matrix4();
  farWindows: THREE.Mesh[] = [];
  shared = {
    uAmb: { value: new THREE.Vector3(0.018, 0.026, 0.06) }, uMoonDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
    uMoonCol: { value: new THREE.Vector3(0.09, 0.13, 0.24) }, uFall: { value: 1.6 },
    uFog: { value: new THREE.Vector3(0.008, 0.012, 0.032) }, uFogR: { value: new THREE.Vector2(34, 80) },
    uLP: { value: Array.from({ length: NL }, () => new THREE.Vector3(0, -100, 0)) },
    uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) },
  };
  total = 0;
  private col = new THREE.Color();
  private m4 = new THREE.Matrix4();

  lit(base: V3, side: THREE.Side = THREE.FrontSide) {
    return new THREE.ShaderMaterial({ vertexShader: LIT_VERT, fragmentShader: LIT_FRAG, side, uniforms: { ...this.shared, uBase: { value: new THREE.Vector3(...base) } } });
  }
  mesh(g: THREE.BufferGeometry, m: THREE.Material) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.scene.add(o); return o; }
  box(w: number, h: number, d: number, p: V3, m: THREE.Material, seg = 4) {
    const g = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w * seg)), Math.max(1, Math.round(h * seg)), Math.max(1, Math.round(d * seg)));
    g.translate(...p);
    return this.mesh(g, m);
  }

  constructor() {
    this.buildSky();
    this.buildGround();
    this.buildHouse();
    this.buildTree();
    this.buildFence();
    this.buildContact();
    this.buildStrips();
    const n = this.total;
    this.leds = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.062, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), n);
    this.leds.frustumCulled = false;
    let i = 0;
    for (const k of this.order) for (const p of this.strips[k]!.pts) {
      this.m4.makeTranslation(p.x, p.y, p.z); this.leds.setMatrixAt(i, this.m4); this.leds.setColorAt(i, this.col.setRGB(0, 0, 0)); i++;
    }
    this.scene.add(this.leds);
    this.glow = new Glows(n * 2 + 40, 4.2);
    this.sky = new Glows(420, 5, true);
    this.snow = new Glows(520, 3.2);
    this.fw = new Glows(8000, 4);
    this.scene.add(this.glow.mesh, this.sky.mesh, this.snow.mesh, this.fw.mesh);
  }

  private buildSky() {
    const g = new THREE.SphereGeometry(92, 32, 18);
    const top = new THREE.Color('#04060F'), mid = new THREE.Color('#0A1230'), hor = new THREE.Color('#1D2B55'), tmp = new THREE.Color();
    const p = g.getAttribute('position'), cols: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) / 92;
      if (h < 0.12) tmp.copy(hor); else if (h < 0.34) tmp.copy(hor).lerp(mid, (h - 0.12) / 0.22); else tmp.copy(mid).lerp(top, clamp((h - 0.34) / 0.5));
      cols.push(tmp.r, tmp.g, tmp.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false }));
    // far hills and a few distant houses
    const hill = new THREE.MeshBasicMaterial({ color: new THREE.Color('#0B1330') });
    for (const [x, z, sx, sy] of [[-30, -42, 22, 7], [8, -48, 30, 9], [36, -40, 20, 6]] as [number, number, number, number][]) {
      const s = new THREE.SphereGeometry(1, 24, 12); s.scale(sx, sy, 6); s.translate(x, -1.2, z); this.mesh(s, hill);
    }
    const far = new THREE.MeshBasicMaterial({ color: new THREE.Color('#111A38') });
    for (const [x, z, w] of [[-22, -26, 3], [-15, -31, 2.4], [17, -28, 3.2], [24, -33, 2.2]] as [number, number, number][]) {
      this.box(w, w * 0.55, w * 0.6, [x, w * 0.27, z], far, 1);
      const roof = new THREE.ConeGeometry(w * 0.72, w * 0.4, 4); roof.rotateY(Math.PI / 4); roof.translate(x, w * 0.75, z); this.mesh(roof, far);
      for (const dx of [-0.25, 0.22]) {
        const win = new THREE.PlaneGeometry(0.34, 0.3); win.translate(x + dx * w, w * 0.3, z + w * 0.31);
        this.farWindows.push(this.mesh(win, new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1.0, 0.55, 0.16) })));
      }
    }
  }

  private buildGround() {
    const g = new THREE.PlaneGeometry(80, 56, 150, 100);
    g.rotateX(-Math.PI / 2); g.translate(0, 0, -6);
    const p = g.getAttribute('position');
    const r = mulberry32(11);
    const bump = Array.from({ length: 24 }, () => [r() * 60 - 30, r() * 36 - 22, 0.6 + r() * 2.4, r() * 0.45] as const);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      let y = 0;
      for (const [bx, bz, br, bh] of bump) {
        if (Math.abs(bx) < 8 && bz > -6 && bz < 9) continue;
        const d2 = ((x - bx) ** 2 + (z - bz) ** 2) / (br * br); y += bh * Math.exp(-d2);
      }
      p.setY(i, y - 0.001);
    }
    g.computeVertexNormals();
    this.mesh(g, this.lit([0.52, 0.6, 0.78]));
    // the path to the door
    this.mesh(grid([-0.7, 0.006, 6.3], [0.7, 0.006, 6.3], [0.75, 0.006, 3.55], [-0.75, 0.006, 3.55], 6, 14), this.lit([0.22, 0.25, 0.34]));
  }

  private buildHouse() {
    const wall = this.lit([0.19, 0.21, 0.36]), side = this.lit([0.14, 0.16, 0.28]), snow = this.lit([0.62, 0.68, 0.86], THREE.DoubleSide), trim = this.lit([0.1, 0.08, 0.12]);
    this.mesh(grid([-5, 0, 3.5], [5, 0, 3.5], [5, 4.5, 3.5], [-5, 4.5, 3.5], 44, 20), wall);
    this.mesh(grid([5, 0, 3.5], [5, 0, -3.5], [5, 4.5, -3.5], [5, 4.5, 3.5], 20, 14), side);
    this.mesh(grid([-5, 0, -3.5], [-5, 0, 3.5], [-5, 4.5, 3.5], [-5, 4.5, -3.5], 20, 14), side);
    // gable triangle (tessellated as a quad collapsing at the ridge)
    this.mesh(grid([-5, 4.5, 3.5], [5, 4.5, 3.5], [0.001, 7.35, 3.5], [-0.001, 7.35, 3.5], 40, 14), wall);
    // roof slabs with snow, and the dark fascia the gable strips are mounted on
    this.mesh(grid([-5.6, 4.42, 3.8], [0, 7.66, 3.8], [0, 7.66, -3.9], [-5.6, 4.42, -3.9], 30, 30), snow);
    this.mesh(grid([0, 7.66, 3.8], [5.6, 4.42, 3.8], [5.6, 4.42, -3.9], [0, 7.66, -3.9], 30, 30), snow);
    for (const s of [-1, 1]) {
      const len = Math.hypot(5.6, 3.24), ang = Math.atan2(3.24, 5.6);
      const b = new THREE.BoxGeometry(len, 0.2, 0.16, 40, 1, 1); b.rotateZ(s * ang); b.translate(s * -2.8, 6.04, 3.72); this.mesh(b, trim);
    }
    this.box(10.4, 0.18, 0.14, [0, 4.46, 3.6], trim);
    this.box(0.95, 1.9, 0.95, [2.9, 6.3, -1.1], this.lit([0.24, 0.12, 0.12]));
    this.box(1.15, 0.22, 1.15, [2.9, 7.3, -1.1], snow);
    // door, windows
    this.box(1.3, 2.55, 0.08, [0, 1.28, 3.54], this.lit([0.2, 0.08, 0.05]));
    this.box(0.12, 0.12, 0.08, [0.42, 1.25, 3.6], new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1.4, 0.9, 0.3) }), 1);
    for (const x of [-2.7, 2.7]) {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.9, 0.52, 0.2) }); this.winMat.push(m);
      const g = new THREE.PlaneGeometry(2.0, 1.6); g.translate(x, 2.3, 3.52); this.mesh(g, m);
      this.box(0.08, 1.62, 0.06, [x, 2.3, 3.55], trim); this.box(2.02, 0.08, 0.06, [x, 2.3, 3.55], trim);
      this.box(2.2, 0.14, 0.22, [x, 1.42, 3.6], snow);
    }
    this.box(2.0, 0.12, 0.8, [0, 0.07, 3.95], this.lit([0.45, 0.5, 0.66]));
  }

  private buildTree() {
    const green = this.lit([0.05, 0.16, 0.1]), snowc = this.lit([0.5, 0.56, 0.74]);
    const { x, z, h, r } = TREE;
    this.treeMeshes.push(this.box(0.4, 0.7, 0.4, [x, 0.3, z], this.lit([0.16, 0.08, 0.05]), 3));
    for (const [y0, hh, rr0] of [[0.55, h * 0.48, r], [0.55 + h * 0.26, h * 0.42, r * 0.76], [0.55 + h * 0.5, h * 0.38, r * 0.52]] as [number, number, number][]) {
      const c = new THREE.ConeGeometry(rr0, hh, 28, 10, true); c.translate(x, y0 + hh / 2, z); this.treeMeshes.push(this.mesh(c, green));
    }
    const tip = new THREE.ConeGeometry(0.22, 0.45, 16, 3); tip.translate(x, h + 0.55, z); this.treeMeshes.push(this.mesh(tip, snowc));
  }

  private buildFence() {
    const wood = this.lit([0.3, 0.22, 0.2]);
    for (let x = -10; x <= 10.01; x += 0.8) {
      if (Math.abs(x) < 1.0) continue;
      this.box(0.14, 1.08, 0.12, [x, 0.54, 6.45], wood, 3);
      this.box(0.18, 0.08, 0.16, [x, 1.12, 6.45], this.lit([0.62, 0.68, 0.86]), 2);
    }
    for (const [a, b] of [[-10, -1.1], [1.1, 10]] as [number, number][]) {
      this.box(b - a, 0.1, 0.08, [(a + b) / 2, 0.92, 6.45], wood);
      this.box(b - a, 0.1, 0.08, [(a + b) / 2, 0.45, 6.45], wood);
    }
  }

  /** a soft-edged patch on the ground: contact shadow (normal) or warm spill (additive) */
  private decal(w: number, h: number, x: number, z: number, col: THREE.Color, opacity: number, round: boolean, add = false) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d')!;
    // on black, so the alphaMap (green channel) keeps the soft edge
    c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256);
    c.filter = 'blur(26px)'; c.fillStyle = '#fff';
    c.beginPath();
    if (round) c.arc(128, 128, 74, 0, TAU); else c.roundRect(52, 52, 152, 152, 40);
    c.fill();
    const tex = new THREE.CanvasTexture(cv);
    const m = new THREE.MeshBasicMaterial({ color: col, alphaMap: tex, transparent: true, opacity, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const g = new THREE.PlaneGeometry(w, h); g.rotateX(-Math.PI / 2); g.translate(x, 0.025, z);
    this.mesh(g, m);
    return m;
  }

  private buildContact() {
    const dark = new THREE.Color().setRGB(0.002, 0.004, 0.014);
    this.decal(15.5, 12, 0, 0.3, dark, 0.7, false);
    this.decal(6, 6, TREE.x, TREE.z, dark, 0.7, true);
    this.decal(27, 2.2, 0, 6.5, dark, 0.45, false);
    for (const x of [-2.7, 2.7]) this.spillMat.push(this.decal(4.2, 3.4, x, 5.0, new THREE.Color().setRGB(1.0, 0.5, 0.14), 0.07, true, true));
  }

  private buildStrips() {
    const roof = [
      ...line([-5.55, 4.52, 3.86], [0, 7.73, 3.86], 34), ...line([0, 7.73, 3.86], [5.55, 4.52, 3.86], 34),
      ...line([5.3, 4.36, 3.72], [-5.3, 4.36, 3.72], 56),
    ];
    const windows = [...frame(-2.7, 2.3, 2.22, 1.82, 3.62, 0.19), ...frame(2.7, 2.3, 2.22, 1.82, 3.62, 0.19)];
    const fence = [...line([-10, 1.0, 6.55], [-1.05, 1.0, 6.55], 48), ...line([1.05, 1.0, 6.55], [10, 1.0, 6.55], 48)];
    const tree: THREE.Vector3[] = [];
    const turns = 5.5, N = 118;
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1), y = 0.75 + k * (TREE.h - 0.55);
      // radius of the stacked cones at height y (plus a little so the strip sits on the needles)
      const rad = TREE.r * Math.max(0.1, 1 - (y - 0.55) / (TREE.h * 0.93)) + 0.12;
      const a = k * turns * TAU + 1.2;
      tree.push(v(TREE.x + Math.cos(a) * rad, y, TREE.z + Math.sin(a) * rad));
    }
    const door = [...line([-0.82, 0.1, 3.66], [-0.82, 2.72, 3.66], 9), ...line([-0.82, 2.72, 3.66], [0.82, 2.72, 3.66], 7), ...line([0.82, 2.72, 3.66], [0.82, 0.1, 3.66], 9)];
    const lights: Record<string, number> = { roof: 14, windows: 8, fence: 10, tree: 6, door: 2 };
    let off = 0;
    for (const [name, pts] of Object.entries({ roof, windows, fence, tree, door })) {
      this.strips[name] = { name, pts, off, nLights: lights[name]! };
      off += pts.length;
    }
    this.total = off;
  }

  /**
   * colours: per strip, one sRGB colour per LED. power: LED brightness (1 = normal). t: for snow and sky.
   * bursts: sky fireworks (scene dressing).
   */
  update(t: number, colours: Record<string, RGB[]>, o: { power?: number; windows?: number; snow?: number; bursts?: Burst[]; spill?: number; moon?: boolean; cam?: THREE.PerspectiveCamera; hide?: string[] } = {}) {
    const power = o.power ?? 1, spill = o.spill ?? 1;
    this.glow.reset();
    let li = 0, resized = false;
    for (const k of this.order) {
      const s = this.strips[k]!, cols = colours[k]!, n = s.pts.length, hidden = o.hide?.includes(k) ?? false;
      for (let i = 0; i < n; i++) {
        const c = cols[i]!, p = s.pts[i]!;
        const r = srgbToLin(c[0]) * power, g = srgbToLin(c[1]) * power, b = srgbToLin(c[2]) * power;
        this.leds.setColorAt(s.off + i, this.col.setRGB(Math.max(r * 2.4, 0.024), Math.max(g * 2.4, 0.03), Math.max(b * 2.4, 0.078)));
        const lum = 0.3 * r + 0.6 * g + 0.1 * b;
        // unlit LEDs shrink so they do not read as dark beads; hidden zones vanish
        const size = hidden ? 2 : r + g + b < 0.02 ? 1 : 0;
        if (this.small[s.off + i] !== size) {
          this.small[s.off + i] = size;
          const q = size === 2 ? 0 : size === 1 ? 0.55 : 1;
          this.sm4.makeScale(q, q, q).setPosition(p.x, p.y, p.z);
          this.leds.setMatrixAt(s.off + i, this.sm4);
          resized = true;
        }
        if (!hidden && (lum > 0.004 || r + g + b > 0.02)) this.glow.add(p.x, p.y, p.z + 0.03, r * 0.55, g * 0.55, b * 0.55, 0.52);
      }
      // virtual lights: the mean colour of each chunk of the strip
      const m = s.nLights, chunk = n / m;
      for (let j = 0; j < m; j++, li++) {
        let r = 0, g = 0, b = 0, x = 0, y = 0, z = 0, cnt = 0;
        for (let i = Math.floor(j * chunk); i < Math.floor((j + 1) * chunk); i++) {
          const c = cols[i]!, p = s.pts[i]!;
          r += srgbToLin(c[0]); g += srgbToLin(c[1]); b += srgbToLin(c[2]); x += p.x; y += p.y; z += p.z; cnt++;
        }
        const q = 1 / Math.max(1, cnt), gain = hidden ? 0 : power * spill * (k === 'fence' ? 0.9 : k === 'tree' ? 0.8 : 1.15);
        this.shared.uLP.value[li]!.set(x * q, y * q + (k === 'fence' ? 0.25 : 0), z * q + (k === 'tree' ? 0.3 : 0.55));
        this.shared.uLC.value[li]!.set(r * q * gain, g * q * gain, b * q * gain);
      }
    }
    if (resized) this.leds.instanceMatrix.needsUpdate = true;
    for (; li < NL; li++) this.shared.uLC.value[li]!.set(0, 0, 0);
    // warm light through the windows
    const w = o.windows ?? 1;
    for (const m of this.winMat) m.color.setRGB(0.92 * w, 0.52 * w, 0.2 * w);
    for (const m of this.spillMat) m.opacity = 0.07 * w;
    this.leds.instanceColor!.needsUpdate = true;
    this.glow.commit();
    this.skyUpdate(t, o.moon ?? true);
    this.snowUpdate(t, o.snow ?? 1, o.cam);
    this.fireworks(t, o.bursts ?? []);
  }

  private skyUpdate(t: number, moon: boolean) {
    const S = this.sky; S.reset();
    const r = mulberry32(5);
    for (let i = 0; i < 300; i++) {
      const a = r() * TAU, e = 0.08 + r() * r() * 1.2, R = 80;
      const tw = 0.6 + 0.4 * Math.sin(t * (0.8 + r() * 2) + r() * 9), big = r() < 0.06 ? 2.2 : 1;
      S.add(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R, 0.35 * tw * big, 0.4 * tw * big, 0.55 * tw * big, 0.34 * big);
    }
    // the moon
    if (moon) {
      S.add(36, 24, -55, 0.95, 0.9, 0.72, 4.2);
      S.add(36, 24, -55, 0.25, 0.28, 0.4, 12);
    }
    S.commit();
  }

  private snowUpdate(t: number, amt: number, cam?: THREE.PerspectiveCamera) {
    const S = this.snow; S.reset();
    const r = mulberry32(23);
    const n = Math.round(420 * amt);
    for (let i = 0; i < n; i++) {
      const x0 = r() * 34 - 17, z0 = r() * 20 - 6, y0 = r() * 13, sp = 0.45 + r() * 0.55, ph = r() * 9, sz = 0.05 + r() * 0.06;
      const y = ((((y0 - t * sp) % 13) + 13) % 13);
      const x = x0 + Math.sin(t * 0.6 + ph) * 0.35;
      const k = 0.16 + r() * 0.2;
      S.add(x, y, z0, k, k * 1.05, k * 1.2, sz);
    }
    // a few big soft flakes close to the lens, for depth (placed in the camera's frame)
    if (cam) {
      const fwd = cam.getWorldDirection(new THREE.Vector3()), right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      const tan = Math.tan((cam.fov * Math.PI) / 360), p = new THREE.Vector3();
      for (let i = 0; i < Math.round(16 * amt); i++) {
        const x0 = r() * 2 - 1, y0 = r() * 2.4, d = 3.5 + r() * 5, sp = 0.07 + r() * 0.11, ph = r() * 9, px = 14 + r() * 22;
        const sx = (x0 + Math.sin(t * 0.5 + ph) * 0.05) * tan * cam.aspect * d, sy = ((((y0 - t * sp) % 2.4) + 2.4) % 2.4 - 1.2) * tan * d;
        p.copy(cam.position).addScaledVector(fwd, d).addScaledVector(right, sx).addScaledVector(up, sy);
        S.add(p.x, p.y, p.z, 0.11, 0.12, 0.15, (px / 1080) * 2 * d * tan);
      }
    }
    S.commit();
  }

  /** scene fireworks: analytic ballistic sparks with short trails; each burst also tints the scene's ambient light */
  private fireworks(t: number, bursts: Burst[]) {
    const F = this.fw; F.reset();
    const amb = this.shared.uAmb.value.set(0.018, 0.026, 0.06);
    for (const b of bursts) {
      const age = t - b.t0;
      if (age >= 0 && age < 1.4) {
        const e = 0.075 * Math.exp(-3 * age);
        amb.x += srgbToLin(b.col[0]) * e; amb.y += srgbToLin(b.col[1]) * e; amb.z += srgbToLin(b.col[2]) * e;
      }
      // the rocket on the way up
      if (age < 0 && age > -0.55) {
        const k = 1 + age / 0.55;
        for (let j = 0; j < 6; j++) { const kk = k - j * 0.045; if (kk < 0) break; F.add(b.p[0], b.p[1] * (1 - (1 - kk) * (1 - kk)) + 1, b.p[2], 1.2 * (1 - j / 6), 0.8 * (1 - j / 6), 0.35 * (1 - j / 6), 0.3); }
      }
      if (age < 0 || age > 2.6) continue;
      const rnd = mulberry32(b.seed);
      const fade = Math.exp(-age * 1.15) * clamp((2.6 - age) / 0.5);
      for (let i = 0; i < b.n; i++) {
        const u = rnd() * 2 - 1, ph = rnd() * TAU, q = Math.sqrt(1 - u * u), sp = b.v * (0.75 + 0.25 * rnd()), tw = rnd();
        const dx = q * Math.cos(ph), dy = u, dz = q * Math.sin(ph) * 0.6;
        for (let k = 0; k < 4; k++) {
          const a = age - k * 0.055; if (a <= 0) break;
          const d = (sp * (1 - Math.exp(-2.1 * a))) / 1.55;
          const x = b.p[0] + dx * d, y = b.p[1] + dy * d - 0.9 * a * a, z = b.p[2] + dz * d;
          const sparkle = age > 1.0 ? 0.5 + 0.5 * Math.sin(age * 38 + tw * 40) : 1;
          const e = fade * (1 - k * 0.24) * sparkle * 2.6;
          F.add(x, y, z, srgbToLin(b.col[0]) * e, srgbToLin(b.col[1]) * e, srgbToLin(b.col[2]) * e, 0.5 - k * 0.075);
        }
      }
      if (age < 0.12) F.add(b.p[0], b.p[1], b.p[2], 1.1 * (1 - age / 0.12), 0.9 * (1 - age / 0.12), 0.7 * (1 - age / 0.12), 1.4);
    }
    F.commit();
  }
}
