// The actor: Google's GNM Head mesh (keyframes from tools/export_gnm.py). Morphs are linear blends of the model's own vertex positions
// (the model is linear before posing), the neck / head / eye turns use its skinning weights and joint hierarchy (standard LBS, as in
// gnm_common.py). Porcelain, clay, x-ray, the light and the plinth are ours: the released model has no texture.
import * as THREE from 'three';

export interface Meta {
  vertices: number; triangles: number; scale: number; regions: string[]; parents: number[];
  keys: { name: string; joints: number[][]; coef: number[]; ecoef: number[] }[];
  identity_names: string[];
}
export interface Key { name: string; pos: Float32Array; ao: Float32Array; joints: number[][]; coef: number[]; ecoef: number[] }
export interface Model { meta: Meta; tris: Uint16Array; region: Uint8Array; weights: Uint8Array; keys: Record<string, Key> }

export async function loadModel(base = '/data/gnm'): Promise<Model> {
  const meta = (await (await fetch(`${base}/meta.json`)).json()) as Meta;
  const mesh = await (await fetch(`${base}/mesh.bin`)).arrayBuffer();
  const data = await (await fetch(`${base}/keys.bin`)).arrayBuffer();
  const V = meta.vertices, T = meta.triangles;
  const tris = new Uint16Array(mesh, 0, T * 3);
  const region = new Uint8Array(mesh, T * 6, V);
  const weights = new Uint8Array(mesh, T * 6 + V, 4 * V);
  const keys: Record<string, Key> = {};
  let off = 0;
  for (const k of meta.keys) {
    const q = new Int16Array(data, off, V * 3);
    off += V * 6;
    const a = new Uint8Array(data, off, V);
    off += V + (V % 2);
    const pos = new Float32Array(V * 3), ao = new Float32Array(V);
    for (let i = 0; i < V * 3; i++) pos[i] = q[i]! / meta.scale;
    for (let i = 0; i < V; i++) ao[i] = a[i]! / 255;
    keys[k.name] = { name: k.name, pos, ao, joints: k.joints, coef: k.coef, ecoef: k.ecoef };
  }
  return { meta, tris: new Uint16Array(tris), region: new Uint8Array(region), weights: new Uint8Array(weights), keys };
}

/** sRGB hex -> linear rgb triplet */
const lin = (hex: string) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b] as const; };
const PALETTE: Record<string, readonly [number, number, number]> = {
  skin: lin('#E6D5C1'), lip: lin('#C4847A'), teeth: lin('#F4EEDF'), gums: lin('#B4616A'), tongue: lin('#C25D66'),
  sclera: lin('#EDE9E2'), iris: lin('#3F7486'), pupil: lin('#0A0A0D'), cornea: lin('#FFFFFF'), mouth: lin('#4E1C22'),
};

const VERT = /* glsl */ `
attribute float ao;
attribute float part;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vAo;
varying float vPart;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vC = color;
  vAo = ao;
  vPart = part;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** where the x-ray shows: above the scan front, or right of the split */
const ZONES = /* glsl */ `
uniform float uScan;
uniform float uSplit;
uniform float uStrip;
bool isXray(vec3 p) { return p.y > uScan || p.x > uSplit; }
float frontGlow(vec3 p) {
  float a = uScan < 1.0 ? smoothstep(0.006, 0.0, abs(p.y - uScan)) : 0.0;
  float b = uSplit < 1.0 ? smoothstep(0.003, 0.0, abs(p.x - uSplit)) : 0.0;
  return max(a, b);
}
`;

const LIGHT = ZONES + /* glsl */ `
uniform vec3 uRim;
uniform vec3 uBg;
uniform float uDemo;
uniform float uGlow;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vAo;
varying float vPart;
const vec3 L1 = normalize(vec3(-0.55, 0.62, 0.62));
const vec3 L2 = normalize(vec3(0.85, 0.12, 0.45));
const vec3 L3 = normalize(vec3(0.35, 0.45, -0.82));
const vec3 CLAY = vec3(0.34, 0.32, 0.30);
/** a soft studio box seen in a glaze: a rectangle around direction d, fading to its edges (a hard or narrow one breaks into
 *  crack-like lines on the curved mesh) */
float softbox(vec3 R, vec3 d, float w, float h) {
  vec3 b = normalize(d);
  vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), b));
  vec3 u = cross(b, t);
  return step(0.0, dot(R, b)) * smoothstep(w, 0.0, abs(dot(R, t))) * smoothstep(h, 0.0, abs(dot(R, u)));
}
vec3 shade(vec3 base, float gloss, float shin, float glaze) {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndv = max(dot(N, V), 0.0);
  float ao = mix(0.14, 1.0, pow(vAo, 1.6));
  float d1 = clamp((dot(N, L1) + 0.3) / 1.3, 0.0, 1.0);
  float d2 = clamp((dot(N, L2) + 0.2) / 1.2, 0.0, 1.0);
  // warm key, soft cool fill, a little light bleeding through at the terminator (porcelain)
  vec3 key = vec3(1.0, 0.93, 0.84) * pow(d1, 1.4) * 1.0;
  vec3 fill = vec3(0.62, 0.72, 0.95) * d2 * 0.17;
  float term = smoothstep(-0.25, 0.15, dot(N, L1)) * (1.0 - smoothstep(0.15, 0.6, dot(N, L1)));
  vec3 sss = vec3(0.62, 0.22, 0.12) * term * 0.16 * glaze;
  vec3 amb = mix(uBg * 0.55 + 0.08, vec3(0.85, 0.88, 0.95), N.y * 0.5 + 0.5) * 0.22;
  vec3 col = base * (key * mix(0.55, 1.0, ao) + fill * ao + amb * ao) + base * sss * ao;
  float spec = pow(max(dot(N, normalize(L1 + V)), 0.0), shin) * gloss + pow(max(dot(N, normalize(L2 + V)), 0.0), shin * 0.5) * gloss * 0.25;
  col += vec3(1.0, 0.95, 0.9) * spec * ao;
  vec3 R = reflect(-V, N);
  col += vec3(1.0, 0.97, 0.94) * softbox(R, vec3(-0.75, 0.32, 0.55), 0.35, 0.7) * 0.07 * glaze * ao;
  float rim = pow(1.0 - ndv, 2.6) * clamp(dot(N, L3) * 0.7 + 0.45, 0.0, 1.0);
  col += uRim * rim * 0.85 * ao;
  // contact shade where the bust meets the plinth
  col *= mix(0.5, 1.0, smoothstep(0.098, 0.145, vW.y));
  return col;
}
`;

const SKIN_FRAG = LIGHT + /* glsl */ `
void main() {
  if (isXray(vW)) discard;
  float clay = step(uStrip, vW.y);
  vec3 base = mix(vC, CLAY, clay);
  // the project page demo draws the skin in #329CED
  if (uDemo > 0.0) base = mix(base, vec3(0.032, 0.332, 0.846), uDemo);
  float lip = step(0.5, vPart) * step(vPart, 1.5) * (1.0 - clay);
  vec3 col = shade(base, mix(mix(0.16, 0.3, lip), 0.04, clay), mix(36.0, 24.0, lip), 1.0 - clay);
  col += vec3(0.35, 1.0, 0.82) * frontGlow(vW) * 2.2;
  if (uStrip < 1.0) col += vec3(1.0) * smoothstep(0.004, 0.0, abs(vW.y - uStrip)) * 0.6;
  gl_FragColor = vec4(col, 1.0);
}`;

const INNER_FRAG = LIGHT + /* glsl */ `
void main() {
  float clay = step(uStrip, vW.y) * (isXray(vW) ? 0.0 : 1.0);
  vec3 base = mix(vC, CLAY, clay);
  float teeth = step(1.5, vPart) * step(vPart, 2.5);
  float eye = step(4.5, vPart) * step(vPart, 7.5);
  float g = max(teeth, eye) * (1.0 - clay);
  // the browser beat takes the project page demo's own vertex colours (linear: #84C4F4, #1E5E8E, #142438, #236DA6)
  if (uDemo > 0.0) {
    vec3 d = vPart > 6.5 && vPart < 7.5 ? vec3(0.007, 0.018, 0.040) : vPart > 5.5 && vPart < 6.5 ? vec3(0.013, 0.112, 0.270)
      : teeth > 0.5 || (vPart > 4.5 && vPart < 5.5) ? vec3(0.231, 0.552, 0.905) : vec3(0.017, 0.153, 0.381);
    base = mix(base, d, uDemo);
  }
  vec3 col = shade(base, mix(mix(0.12, 0.45, g), 0.04, clay), mix(18.0, 60.0, g), 1.0 - clay);
  col += base * uGlow * 0.55;
  // inside the x-ray, eyeballs, teeth and gums take the scan's teal cast (the tongue stays vivid)
  if (isXray(vW)) {
    float tongue = step(3.5, vPart) * step(vPart, 4.5);
    col = mix(col, col * vec3(0.55, 0.8, 0.85), 0.45 * (1.0 - tongue));
    col += vec3(0.2, 0.55, 0.5) * pow(1.0 - max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0), 3.0) * 0.2;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const XRAY_FRAG = LIGHT + /* glsl */ `
void main() {
  if (!isXray(vW)) discard;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float f = pow(1.0 - abs(dot(N, V)), 1.7);
  vec3 col = mix(vec3(0.10, 0.16, 0.24), vec3(0.45, 0.95, 0.85), f) * (0.35 + 1.1 * f);
  float edge = frontGlow(vW);
  col += vec3(0.35, 1.0, 0.82) * edge * 2.2;
  float a = (0.09 + 0.62 * f + edge) * smoothstep(0.09, 0.15, vW.y);
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}`;

/** the mesh itself: teal lines in the x-ray, dark lines on raw clay */
const WIRE_FRAG = ZONES + /* glsl */ `
uniform float uWire;
varying vec3 vW;
void main() {
  float foot = smoothstep(0.09, 0.15, vW.y);
  if (isXray(vW)) gl_FragColor = vec4(0.45, 0.95, 0.85, uWire * foot);
  else if (vW.y > uStrip) gl_FragColor = vec4(0.04, 0.04, 0.05, 0.22 * foot);
  else discard;
}`;

/** the backdrop's wipe front, shared with the plinth so both change colour together: 1 where the new colour has arrived.
 *  p is in 1080x1920 screen pixels, y down; mode 0 is a soft ring from the head, 1 a sweep from the left, 2 down, 3 up */
export const WIPE_GLSL = /* glsl */ `
float wipeMask(vec2 p, int mode, float prog, vec2 centre) {
  if (prog >= 1.0) return 1.0;
  if (mode == 0) { float d = length(p - centre), r = prog * 2340.0 - 40.0; return smoothstep(r + 40.0, r - 40.0, d); }
  if (mode == 1) { float e = prog * 1300.0 - 110.0 + p.y * 0.05; return smoothstep(e + 2.0, e - 2.0, p.x); }
  if (mode == 2) { float e = prog * 2000.0 - 40.0; return smoothstep(e + 2.0, e - 2.0, p.y); }
  float e = 1960.0 - prog * 2000.0;
  return smoothstep(e - 2.0, e + 2.0, p.y);
}
`;

/** the sculptor's plinth in a deeper shade of the backdrop: a soft shadow under the bust and a turntable ring that turns with it */
const PLINTH_FRAG = WIPE_GLSL + /* glsl */ `
uniform vec3 uFrom;
uniform vec3 uTo;
uniform int uMode;
uniform float uProg;
uniform vec2 uCentre;
uniform vec2 uRes;
uniform vec3 uRim;
uniform float uTurn;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec2 p = vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y) * vec2(1080.0, 1920.0);
  vec3 bg = mix(uFrom, uTo, wipeMask(p, uMode, uProg, uCentre));
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float d = clamp(dot(N, normalize(vec3(-0.55, 0.62, 0.62))) * 0.75 + 0.25, 0.0, 1.0);
  vec3 col = bg * 0.34 + bg * d * 0.62;
  float top = smoothstep(0.8, 0.95, N.y);
  float ex = vW.x / 0.118, ez = (vW.z - 0.02) / 0.078;
  float shadow = exp(-(ex * ex * ex * ex + ez * ez * ez * ez));
  col = mix(col, (bg * 1.12 + 0.012) * (1.0 - 0.55 * shadow), top);
  vec2 q = vec2(vW.x / 0.142, (vW.z - 0.028) / 0.1);
  float rr = length(q);
  float a = atan(q.y, q.x) + uTurn * 2.5;
  float tick = top * step(0.84, rr) * step(rr, 0.95) * step(0.84, fract(a * 36.0 / 6.2832));
  col += (bg * 0.6 + 0.08) * tick;
  col += uRim * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.16 * (1.0 - top);
  col *= mix(0.45, 1.0, smoothstep(-0.06, 0.09, vW.y));
  gl_FragColor = vec4(col, 1.0);
}`;

const CORNEA_FRAG = LIGHT + /* glsl */ `
void main() {
  if (vW.y > uStrip && !isXray(vW)) discard;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float s = pow(max(dot(N, normalize(L1 + V)), 0.0), 220.0) * 1.6 + pow(max(dot(N, normalize(vec3(0.3, 0.1, 1.0) + V)), 0.0), 500.0) * 0.8;
  float f = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  gl_FragColor = vec4(vec3(1.0, 0.98, 0.95) * s + uRim * f * 0.12, clamp(s + f * 0.12, 0.0, 1.0));
}`;

export interface Pose {
  from: string; to: string; mix: number;
  /** head turn (radians): yaw, pitch, roll; eye gaze yaw / pitch */
  yaw: number; pitch: number; roll: number; eyeYaw: number; eyePitch: number;
}

type M3 = [number, number, number, number, number, number, number, number, number];
const mul = (a: M3, b: M3): M3 => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
];
const apply = (m: M3, x: number, y: number, z: number): [number, number, number] => [
  m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z,
];
/** yaw about +y, then pitch about +x, then roll about +z */
function rot(yaw: number, pitch: number, roll: number): M3 {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
  const Ry: M3 = [cy, 0, sy, 0, 1, 0, -sy, 0, cy];
  const Rx: M3 = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const Rz: M3 = [cz, -sz, 0, sz, cz, 0, 0, 0, 1];
  return mul(mul(Ry, Rx), Rz);
}

export class Head {
  group = new THREE.Group();
  /** posed vertex positions of the last update (metres) */
  pos: Float32Array;
  private bind: Float32Array;
  private nrm: Float32Array;
  private aoA: Float32Array;
  private attrs: { position: THREE.BufferAttribute; normal: THREE.BufferAttribute; ao: THREE.BufferAttribute };
  uniforms = {
    uRim: { value: new THREE.Color('#ffffff') }, uBg: { value: new THREE.Color('#000000') }, uDemo: { value: 0 }, uTurn: { value: 0 },
    uScan: { value: 10 }, uSplit: { value: 10 }, uStrip: { value: 10 }, uGlow: { value: 0 }, uWire: { value: 0.11 },
    uFrom: { value: new THREE.Color() }, uTo: { value: new THREE.Color() }, uMode: { value: 0 }, uProg: { value: 1 },
    uCentre: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1080, 1920) },
  };
  private meshes: Record<'skin' | 'inner' | 'xray' | 'wire' | 'cornea', THREE.Mesh>;
  plinth: THREE.Mesh;
  /** vertex indices of a region, for the labels */
  private sets: Record<string, number[]> = {};

  constructor(private M: Model) {
    const V = M.meta.vertices;
    this.pos = new Float32Array(V * 3);
    this.bind = new Float32Array(V * 3);
    this.nrm = new Float32Array(V * 3);
    this.aoA = new Float32Array(V);
    const color = new Float32Array(V * 3), part = new Float32Array(V);
    for (let i = 0; i < V; i++) {
      const name = M.meta.regions[M.region[i]!]!;
      color.set(PALETTE[name]!, i * 3);
      part[i] = M.region[i]!;
      (this.sets[name] ??= []).push(i);
    }
    this.attrs = {
      position: new THREE.BufferAttribute(this.pos, 3), normal: new THREE.BufferAttribute(this.nrm, 3), ao: new THREE.BufferAttribute(this.aoA, 1),
    };
    this.attrs.position.setUsage(THREE.DynamicDrawUsage);
    this.attrs.normal.setUsage(THREE.DynamicDrawUsage);
    this.attrs.ao.setUsage(THREE.DynamicDrawUsage);
    const colorAttr = new THREE.BufferAttribute(color, 3), partAttr = new THREE.BufferAttribute(part, 1);
    const split: Record<'skin' | 'inner' | 'cornea', number[]> = { skin: [], inner: [], cornea: [] };
    const skin = new Set(['skin', 'lip', 'mouth']);
    for (let t = 0; t < M.meta.triangles; t++) {
      const a = M.tris[t * 3]!, b = M.tris[t * 3 + 1]!, c = M.tris[t * 3 + 2]!;
      const names = [a, b, c].map((v) => M.meta.regions[M.region[v]!]!);
      const g = names.every((n) => n === 'cornea') ? 'cornea' : names.every((n) => skin.has(n)) ? 'skin' : 'inner';
      split[g].push(a, b, c);
    }
    const geo = (idx: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', this.attrs.position);
      g.setAttribute('normal', this.attrs.normal);
      g.setAttribute('ao', this.attrs.ao);
      g.setAttribute('color', colorAttr);
      g.setAttribute('part', partAttr);
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
      return g;
    };
    const mat = (frag: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: this.uniforms, vertexColors: true, ...extra });
    const skinGeo = geo(split.skin);
    this.meshes = {
      inner: new THREE.Mesh(geo(split.inner), mat(INNER_FRAG)),
      // pushed back a hair so the wireframe on raw clay draws cleanly over it
      skin: new THREE.Mesh(skinGeo, mat(SKIN_FRAG, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })),
      xray: new THREE.Mesh(skinGeo, mat(XRAY_FRAG, { transparent: true, depthWrite: false })),
      wire: new THREE.Mesh(skinGeo, mat(WIRE_FRAG, { transparent: true, depthWrite: false, wireframe: true })),
      cornea: new THREE.Mesh(geo(split.cornea), mat(CORNEA_FRAG, { transparent: true, depthWrite: false })),
    };
    const order = { inner: 0, skin: 1, xray: 2, wire: 3, cornea: 4 } as const;
    for (const [k, m] of Object.entries(this.meshes)) {
      m.renderOrder = order[k as keyof typeof order];
      m.frustumCulled = false;
      this.group.add(m);
    }
    // a round plinth whose top sits inside the bust's lower edge, so the cut edge of the mesh never shows
    this.plinth = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.02, 1, 96),
      new THREE.ShaderMaterial({ vertexShader: VERT.replace('vC = color;', 'vC = vec3(0.0);'), fragmentShader: PLINTH_FRAG, uniforms: this.uniforms }));
    this.plinth.scale.set(0.142, 0.5, 0.1);
    this.plinth.position.set(0, 0.1 - 0.25, 0.028);
    this.group.add(this.plinth);
  }

  update(p: Pose) {
    const M = this.M, V = M.meta.vertices;
    const A = M.keys[p.from]!, B = M.keys[p.to]!, m = p.mix;
    for (let i = 0; i < V * 3; i++) this.bind[i] = A.pos[i]! + (B.pos[i]! - A.pos[i]!) * m;
    for (let i = 0; i < V; i++) this.aoA[i] = A.ao[i]! + (B.ao[i]! - A.ao[i]!) * m;
    const J = A.joints.map((j, k) => j.map((v, c) => v + (B.joints[k]![c]! - v) * m));
    // forward kinematics: neck (root) -> head -> eyes; the head turn is shared between neck and head like a real neck
    const local: M3[] = [
      rot(p.yaw * 0.4, p.pitch * 0.45, p.roll * 0.4),
      rot(p.yaw * 0.6, p.pitch * 0.55, p.roll * 0.6),
      rot(p.eyeYaw, p.eyePitch, 0),
      rot(p.eyeYaw, p.eyePitch, 0),
    ];
    const R: M3[] = [], T: number[][] = [];
    for (let k = 0; k < 4; k++) {
      const pa = M.meta.parents[k]!;
      if (pa < 0) { R[k] = local[k]!; T[k] = J[k]!.slice(); continue; }
      R[k] = mul(R[pa]!, local[k]!);
      const d = apply(R[pa]!, J[k]![0]! - J[pa]![0]!, J[k]![1]! - J[pa]![1]!, J[k]![2]! - J[pa]![2]!);
      T[k] = [T[pa]![0]! + d[0], T[pa]![1]! + d[1], T[pa]![2]! + d[2]];
    }
    const t0 = R.map((r, k) => { const d = apply(r, J[k]![0]!, J[k]![1]!, J[k]![2]!); return [T[k]![0]! - d[0], T[k]![1]! - d[1], T[k]![2]! - d[2]]; });
    const W = M.weights, pos = this.pos, b = this.bind;
    // weights are stored joint by joint: W[k * V + i]
    for (let i = 0; i < V; i++) {
      const x = b[i * 3]!, y = b[i * 3 + 1]!, z = b[i * 3 + 2]!;
      let ox = 0, oy = 0, oz = 0, sum = 0;
      for (let k = 0; k < 4; k++) {
        const w = W[k * V + i]!;
        if (!w) continue;
        const r = R[k]!, t = t0[k]!;
        ox += w * (r[0] * x + r[1] * y + r[2] * z + t[0]!);
        oy += w * (r[3] * x + r[4] * y + r[5] * z + t[1]!);
        oz += w * (r[6] * x + r[7] * y + r[8] * z + t[2]!);
        sum += w;
      }
      pos[i * 3] = ox / sum; pos[i * 3 + 1] = oy / sum; pos[i * 3 + 2] = oz / sum;
    }
    this.normals();
    this.attrs.position.needsUpdate = true;
    this.attrs.normal.needsUpdate = true;
    this.attrs.ao.needsUpdate = true;
  }

  private normals() {
    const n = this.nrm, p = this.pos, I = this.M.tris;
    n.fill(0);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t]! * 3, b = I[t + 1]! * 3, c = I[t + 2]! * 3;
      const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!;
      const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      n[a] += x; n[a + 1] += y; n[a + 2] += z;
      n[b] += x; n[b + 1] += y; n[b + 2] += z;
      n[c] += x; n[c + 1] += y; n[c + 2] += z;
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1;
      n[i] = n[i]! / l; n[i + 1] = n[i + 1]! / l; n[i + 2] = n[i + 2]! / l;
    }
  }

  /** x-ray front (world height, x-ray above it), x-ray split (world x, x-ray right of it), raw-clay strip (clay above it); 10 = off */
  mode(scan: number, split: number, strip: number) {
    this.uniforms.uScan.value = scan;
    this.uniforms.uSplit.value = split;
    this.uniforms.uStrip.value = strip;
    const xr = scan < 1 || split < 1;
    this.meshes.xray.visible = xr;
    this.meshes.wire.visible = xr || strip < 1;
  }

  /** centre of a region (e.g. 'teeth', 'tongue', 'iris') as posed; side picks one half of the face before the head turns */
  centre(region: string, side = 0): THREE.Vector3 {
    const s = this.sets[region]!, p = this.pos;
    let x = 0, y = 0, z = 0, n = 0;
    for (const i of s) {
      if (side && this.bind[i * 3]! * side < 0) continue;
      x += p[i * 3]!; y += p[i * 3 + 1]!; z += p[i * 3 + 2]!; n++;
    }
    return new THREE.Vector3(x / n, y / n, z / n);
  }
}
