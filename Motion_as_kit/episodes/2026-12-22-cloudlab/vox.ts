// The Cloud Lab video's look (theme `voxel`): a voxel diorama in real 3D. The cloud is the project's own seed-18 cumulus: its scaffold,
// its eroded density volume and its light cache, dumped from the engine and drawn as chunky voxels (an ILLUSTRATION of the real data).
// Everything is a pure function of time. See scenes/main.ts for the beats.
import * as THREE from 'three';
import { FSPass, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import type { Frame, PostOverrides } from '@engine/scene';
import { F, font } from '@engine/type';
import { clamp, ease, lerp, hash, noise1, TAU, keys, type Key } from '@engine/util';
import { Stage } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { LineBatch } from '@engine/lines';
import { rr, lab, txt, rgb, mix, pr, ob, win, lin } from '@kit/_ui';
import { decodeVox, buildVoxMesh, voxMaterial, type Vox, type VoxPack, type Built } from '@ep/voxmesh';
import { pxText, pxWidth } from '@ep/pxfont';
import { Monitor } from '@ep/monitor';
import eroded from '@ep/vox/cumulus_eroded.json';
import scaffold from '@ep/vox/cumulus_scaffold.json';
import famCumulus from '@ep/vox/fam_cumulus.json';
import famCumulonimbus from '@ep/vox/fam_cumulonimbus.json';
import famCirrus from '@ep/vox/fam_cirrus.json';
import famLenticular from '@ep/vox/fam_lenticular.json';
import famMammatus from '@ep/vox/fam_mammatus.json';
import famStrato from '@ep/vox/fam_stratocumulus.json';
import famSuper from '@ep/vox/fam_supercell.json';
import famSea from '@ep/vox/fam_sea.json';

export { clamp, ease, lerp, hash, TAU, pr, ob, win, rr, lab, txt, rgb, mix, noise1, pxText, pxWidth, lin };
export const INK = '#241B3A', INK2 = '#33264F', GRAPH = '#6B5B95', ASH = '#C7B8E6', BONE = '#FFF4E6', CORAL = '#FF7B54', BUTTER = '#FFD166', ROSE = '#C9485B', MINT = '#6EE7D8';
export const MONO = F.mono(500), MONOB = F.mono(700), DISP = F.archivo(125, 900);

// ------------------------------------------------------------------------------------------------ the seven rigs (engine/library.mjs)
export interface Rig {
  id: string; name: string; brg: number; el: number;
  /** sky: zenith, horizon, below (display colours), sun colour, sky fill colour, accent for the HUD */
  zen: string; hor: string; bel: string; lit: string; amb: string; acc: string; glow: number;
}
export const RIGS: Rig[] = [
  // zen / hor / bel are sampled from the engine's own renders of each rig (seen from the authored camera); lit / amb from engine/library.mjs
  { id: 'alpine', name: 'HIGH ALTITUDE', brg: 73, el: 38, zen: '#26477a', hor: '#86a8c2', bel: '#5e84a6', lit: '#fff6ea', amb: '#9db8d4', acc: '#7BDFFF', glow: 0.5 },
  { id: 'silver', name: 'SILVER LINING', brg: -11, el: 12.4, zen: '#2c3748', hor: '#808b97', bel: '#424d5a', lit: '#f6f9ff', amb: '#8da0ba', acc: '#D5E3F5', glow: 1.0 },
  { id: 'dawn', name: 'PASTEL DAWN', brg: -54, el: 7, zen: '#566096', hor: '#c4a6a8', bel: '#917785', lit: '#ffb497', amb: '#b9afd2', acc: '#FF9EB5', glow: 0.8 },
  { id: 'gold', name: 'GOLDEN HOUR', brg: 56, el: 13, zen: '#27346e', hor: '#e9a68a', bel: '#6a6283', lit: '#ffb978', amb: '#8ea3c2', acc: '#FFD166', glow: 0.9 },
  { id: 'ember', name: 'AFTERGLOW', brg: -19, el: 2, zen: '#3d2230', hor: '#d67d48', bel: '#7a3a2e', lit: '#ff743d', amb: '#8f7aa4', acc: '#FF7B54', glow: 1.1 },
  { id: 'storm', name: 'STORM LIGHT', brg: 32, el: 9, zen: '#2b3346', hor: '#566078', bel: '#434d4f', lit: '#f5f2d8', amb: '#6e8794', acc: '#9fc7b8', glow: 0.7 },
  { id: 'moon', name: 'MOONLIGHT', brg: 21, el: 11.5, zen: '#0d1630', hor: '#2f4766', bel: '#14233f', lit: '#9ecbff', amb: '#4d6788', acc: '#9ecbff', glow: 0.55 },
];
const lin3 = (hex: string, s = 1): THREE.Vector3 => { const c = lin(hex, s); return new THREE.Vector3(c[0], c[1], c[2]); };
/** how much deeper the sky behind the cloud is, per rig (alpine silver dawn gold ember storm moon): the pale golden-hour voxels need a darker ground to stand out of */
export const HK = [1, 1, 0.77, 0.7, 0.72, 1, 1];
export const hkOf = (rs: { i: number; j: number; k: number }) => lerp(HK[rs.i]!, HK[rs.j]!, rs.k);
/** the sun direction (three.js space: the engine looks along +z, this scene along -z) */
export function sunDir(brg: number, el: number): THREE.Vector3 {
  const b = (brg * Math.PI) / 180, e = (el * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(b) * Math.cos(e), Math.sin(e), -Math.cos(b) * Math.cos(e));
}
/** the light state for a blend of two rigs (a -> b, k = 0..1): sky colours, sun direction, sun / ambient colours and the cache weights */
export interface RigState { sun: THREE.Vector3; key: THREE.Vector3; zen: THREE.Vector3; hor: THREE.Vector3; bel: THREE.Vector3; lit: THREE.Vector3; amb: THREE.Vector3; wa: THREE.Vector4; wb: THREE.Vector4; i: number; j: number; k: number; brg: number; el: number }
export function rigState(i: number, j: number, k: number, litK = 1.6): RigState {
  const A = RIGS[i]!, B = RIGS[j]!;
  const m = (a: string, b: string, s = 1) => lin3(a, s).lerp(lin3(b, s), k);
  const brg = lerp(A.brg, B.brg, k), el = lerp(A.el, B.el, k);
  const w = [0, 0, 0, 0, 0, 0, 0, 0]; w[i] = 1 - k; w[j] = (w[j] ?? 0) + k;
  const sun = sunDir(brg, el);
  // the diorama's key light: the engine's bearing mirrored to the camera side (the engine's suns stand behind the cloud, which would leave every visible face in shade), a little higher
  const key = new THREE.Vector3(sun.x, sun.y + 0.22, -sun.z * 0.6).normalize();
  return {
    sun, key, zen: m(A.zen, B.zen), hor: m(A.hor, B.hor), bel: m(A.bel, B.bel), lit: m(A.lit, B.lit, litK), amb: m(A.amb, B.amb, 0.95),
    wa: new THREE.Vector4(w[0], w[1], w[2], w[3]), wb: new THREE.Vector4(w[4], w[5], w[6], w[7]), i, j, k, brg, el,
  };
}

// ------------------------------------------------------------------------------------------------ sky
const SKY_GLSL = /* glsl */ `
uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uFwd; uniform float uTan; uniform float uAsp; uniform float uTime;
uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uBel; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uGlow; uniform float uPix; uniform float uClouds; uniform float uFlash; uniform float uStars; uniform float uHorK;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { return 0.55 * vn(p) + 0.3 * vn(p * 2.1 + 3.7) + 0.15 * vn(p * 4.3 + 9.1); }
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  vec3 d = normalize(uFwd + q.x * uAsp * uTan * uRight + q.y * uTan * uUp);
  float el = asin(clamp(d.y, -1.0, 1.0));
  float h = smoothstep(0.0, 0.42, el);
  // the horizon behind the cloud is deeper and more saturated than the engine's pastel, so the pale voxels stand out of it
  vec3 hor = uHor; float hl = dot(hor, vec3(0.2126, 0.7152, 0.0722)); hor = mix(vec3(hl), hor, 1.25) * 0.66 * uHorK;
  vec3 col = mix(hor, uZen, pow(h, 0.8));
  col = mix(col, uBel, smoothstep(0.0, -0.45, el));
  // the top of the frame always deepens toward the zenith colour, so a pale cloud keeps its contrast even when the camera looks down
  col = mix(col, uZen, smoothstep(0.30, 1.0, vUv.y) * 0.55);
  float az = atan(d.x, -d.z);
  // sun glow, and a square pixel sun
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(sd, 5.0) * 0.16 * uGlow + pow(sd, 40.0) * 0.55 * uGlow);
  vec3 sdv = uSunDir; float saz = atan(sdv.x, -sdv.z), sel = asin(clamp(sdv.y, -1.0, 1.0));
  vec2 da = vec2(mod(az - saz + 3.14159265, 6.2831853) - 3.14159265, el - sel);
  vec2 cell = floor(da / 0.018 + 0.5);
  float disc = step(max(abs(cell.x), abs(cell.y)), 3.0) * step(length(cell), 3.6);
  col = mix(col, uSunCol * 2.2 + vec3(0.25), disc * step(-0.05, sel) * 0.95 * smoothstep(0.02, 0.11, min(vUv.x, 1.0 - vUv.x)) * smoothstep(0.02, 0.11, min(vUv.y, 1.0 - vUv.y)));
  // pixel clouds: one faint layer, blocky in (azimuth, elevation)
  if (uClouds > 0.001) {
    float cs = 0.015;
    vec2 g = vec2(az + uTime * 0.004, el);
    vec2 c0 = floor(g / cs);
    float n0 = fb(c0 * 0.16 + 7.0), n1 = fb((c0 + vec2(0.0, 1.0)) * 0.16 + 7.0);
    float inC = step(0.62, n0) * smoothstep(0.04, 0.09, el) * (1.0 - smoothstep(0.3, 0.55, el)) * uClouds;
    float top = 1.0 - step(0.62, n1);
    vec3 cc = mix(uHor * 1.15 + 0.04, vec3(1.0, 0.96, 0.92), 0.45);
    cc = mix(cc * 0.8, cc * 1.12 + uSunCol * 0.06, top);
    col = mix(col, cc, inC * 0.38);
  }
  col += uFlash * 0.5;
  // stars (moonlight): sparse square pixels in the upper sky, each twinkling at its own pace
  if (uStars > 0.001) {
    vec2 sg = floor(vUv * vec2(210.0, 118.0));
    float hs = h2(sg + 17.0), tw = 0.55 + 0.45 * sin(uTime * (1.5 + 3.0 * h2(sg)) + hs * 40.0);
    col += uStars * step(0.9935, hs) * smoothstep(0.3, 0.75, vUv.y) * tw * vec3(0.9, 0.95, 1.0);
  }
  col += (h2(gl_FragCoord.xy + floor(uTime * 24.0)) - 0.5) * 0.004;
  fragColor = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------------------------------------ the diorama
/** a camera key: position, look-at target, vertical fov (deg), roll (rad); `stop` makes the camera come to rest there (otherwise the path flows through it) */
export interface CamKey { t: number; p: THREE.Vector3; l: THREE.Vector3; f: number; roll?: number; stop?: boolean }
export const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SHADOW_SPAN = 168;
/** the width of a family model on the platform (world units: the cumulus cloud is about 80) */
export const FAM_W = 30;

export interface Fam { id: string; name: string; pack: VoxPack }
export const FAMS: Fam[] = [
  { id: 'cumulus', name: 'CUMULUS', pack: famCumulus as unknown as VoxPack },
  { id: 'cumulonimbus', name: 'CUMULONIMBUS', pack: famCumulonimbus as unknown as VoxPack },
  { id: 'cirrus', name: 'CIRRUS', pack: famCirrus as unknown as VoxPack },
  { id: 'lenticular', name: 'LENTICULAR', pack: famLenticular as unknown as VoxPack },
  { id: 'mammatus', name: 'MAMMATUS', pack: famMammatus as unknown as VoxPack },
  { id: 'stratocumulus', name: 'STRATOCUMULUS', pack: famStrato as unknown as VoxPack },
  { id: 'supercell', name: 'SUPERCELL', pack: famSuper as unknown as VoxPack },
  { id: 'sea', name: 'SEA OF CLOUDS', pack: famSea as unknown as VoxPack },
];

/** pastel palette of the ellipsoids (linear) */
const OWN: string[] = ['#FF9E80', '#FFD166', '#6EE7D8', '#C7B8E6', '#FF8FB1', '#9AD1FF', '#B8F28B', '#FFB86B'];

export abstract class VoxLook extends Stage {
  three = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(40, W / H, 0.5, 900);
  sky!: FSPass;
  chunks: CapChunk[] = [];
  lb3!: LineBatch;
  // the data, as meshes (all in world units: one eroded voxel = 1)
  vEro!: Vox; vSca!: Vox;
  mEro!: Built; mSca!: Built; mPlat!: Built;
  meshEro!: THREE.Mesh; meshSca!: THREE.Mesh; meshPlat!: THREE.Mesh;
  fam: { built: Built; mesh: THREE.Mesh; f: Fam; scale: number }[] = [];
  shadowTex!: THREE.CanvasTexture; shadowCv!: HTMLCanvasElement; shadowMesh!: THREE.Mesh;
  monShadow!: THREE.Mesh; monGlow!: THREE.Mesh; famShadow: THREE.Mesh[] = [];
  /** the cloud's world position (its centre-bottom), the platform's top, the monitor's place */
  readonly CLOUD = V3(-22, 14, 0);
  readonly PLATE_Y = 0;
  readonly MON_AT = V3(34, 0, -6);
  /** the cloud meshes' resting position (the beat script lifts them for the "lift" input) */
  cloudBase = V3(0, 0, 0);
  monitor!: Monitor;
  /** every voxel material (the light state is pushed into all of them) */
  mats: THREE.ShaderMaterial[] = [];
  capY = 985;
  /** the beat script fills these every frame (set in prepare) */
  rs!: RigState;

  abstract shots(): CamKey[];
  /** compute everything that depends on time only (called at the start of every frame render) */
  abstract prepare(t: number): void;
  /** the lighting rig over time: a blend [from, to, k] */
  abstract rigAt(t: number): [number, number, number];

  override async init() {
    this.build();
    this.vEro = decodeVox(eroded as unknown as VoxPack);
    this.vSca = decodeVox(scaffold as unknown as VoxPack);
    const own = (i: number): [number, number, number] => { const c = lin(OWN[this.vSca.owner![i]! % OWN.length]!); return [c[0], c[1], c[2]]; };
    // the delays: a wave that climbs from the base (so clouds "grow" upward), with a little noise per voxel
    const dEro = (_i: number, x: number, y: number, z: number) => clamp(((y - 12) / 34) * 0.78 + hash(x, y, z) * 0.22, 0, 1);
    const dSca = (_i: number, x: number, y: number, z: number) => clamp(((y - 6) / 28) * 0.7 + hash(x, y, z, 5) * 0.3, 0, 1);
    this.mEro = buildVoxMesh(this.vEro, { size: 1, delay: dEro, lights: 7 });
    this.mSca = buildVoxMesh(this.vSca, { size: 80 / 56, delay: dSca, albedo: own, lights: 7 });
    this.meshEro = new THREE.Mesh(this.mEro.geo, voxMaterial(1)); this.meshSca = new THREE.Mesh(this.mSca.geo, voxMaterial(1));
    // both grids share the engine's uv box, so one offset puts the eroded cloud's body at CLOUD (centre x/z, lowest voxel at y)
    const off = V3(this.CLOUD.x - this.mEro.centre.x, this.CLOUD.y - this.mEro.min.y, this.CLOUD.z - this.mEro.centre.z);
    for (const m of [this.meshEro, this.meshSca]) { m.frustumCulled = false; m.position.copy(off); this.three.add(m); }
    this.cloudBase.copy(off);
    // platform: a slab of voxels, checkerboard top, striped edge
    const plat = this.platform();
    this.mPlat = buildVoxMesh(plat.vox, { size: 2, albedo: plat.albedo, lights: 1, ao: 1 });
    this.meshPlat = new THREE.Mesh(this.mPlat.geo, voxMaterial(4)); this.meshPlat.frustumCulled = false;
    this.meshPlat.position.set(0, this.PLATE_Y - 8, 0);
    this.three.add(this.meshPlat);
    this.monitor = new Monitor(this.three);
    this.monitor.group.position.copy(this.MON_AT); this.monitor.group.rotation.y = -0.2;
    // the family models
    for (const f of FAMS) {
      const v = decodeVox(f.pack);
      const built = buildVoxMesh(v, { size: 1, delay: (_i, x, y, z) => clamp((y / 28) * 0.7 + hash(x, y, z, 9) * 0.3, 0, 1), lights: 1, centre: 'bbox' });
      const mesh = new THREE.Mesh(built.geo, voxMaterial(1)); mesh.frustumCulled = false; mesh.visible = false; this.three.add(mesh);
      const w = Math.max(built.max.x - built.min.x, built.max.z - built.min.z, 1);
      this.fam.push({ built, mesh, f, scale: FAM_W / w });
    }
    // shadow decal on the platform
    this.shadowCv = document.createElement('canvas'); this.shadowCv.width = 256; this.shadowCv.height = 256;
    this.shadowTex = new THREE.CanvasTexture(this.shadowCv); this.shadowTex.minFilter = THREE.LinearFilter; this.shadowTex.generateMipmaps = false;
    this.shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(SHADOW_SPAN, SHADOW_SPAN), new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, color: 0x120a24, opacity: 0.55 }));
    this.shadowMesh.rotation.x = -Math.PI / 2; this.shadowMesh.position.set(this.CLOUD.x, this.PLATE_Y + 0.06, 0); this.shadowMesh.renderOrder = 2;
    this.three.add(this.shadowMesh);
    // soft contact shadows under the props and the glow of the screen on the floor (one radial gradient, scaled per prop)
    const gcv = document.createElement('canvas'); gcv.width = 128; gcv.height = 128;
    { const g = gcv.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
    const gtex = new THREE.CanvasTexture(gcv); gtex.minFilter = THREE.LinearFilter; gtex.generateMipmaps = false;
    const blob = (color: number, additive: boolean) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: gtex, transparent: true, depthWrite: false, color, opacity: 0, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.visible = false; this.three.add(m); return m;
    };
    this.monShadow = blob(0x120a24, false); this.monGlow = blob(0xffd9a8, true);
    this.famShadow = FAMS.map(() => blob(0x120a24, false));
    this.lb3 = new LineBatch(6000, { screen2D: false, worldWidth: false, depthTest: true, blend: 'add' });
    this.sky = new FSPass(SKY_GLSL, {
      uRight: { value: V3(1, 0, 0) }, uUp: { value: V3(0, 1, 0) }, uFwd: { value: V3(0, 0, -1) }, uTan: { value: 0.36 }, uAsp: { value: W / H }, uTime: { value: 0 },
      uZen: { value: V3(0, 0, 0) }, uHor: { value: V3(0, 0, 0) }, uBel: { value: V3(0, 0, 0) }, uSunDir: { value: V3(0, 1, 0) }, uSunCol: { value: V3(1, 1, 1) }, uGlow: { value: 1 }, uPix: { value: 1 }, uClouds: { value: 1 }, uFlash: { value: 0 }, uStars: { value: 0 }, uHorK: { value: 1 },
    });
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: MONOB, size: 10 * 6, maxW: 1640, maxWords: 4, upper: true, gap: 6 * 6 + 10, plan: this.capPlan() });
    await this.load();
  }
  /** async extra loading (images) */
  async load() {}
  capPlan(): number[][] { return []; }

  platform(): { vox: Vox; albedo: (i: number) => [number, number, number] } {
    const nx = 96, ny = 4, nz = 56, xs: number[] = [], ys: number[] = [], zs: number[] = [];
    const cols: [number, number, number][] = [];
    // the stripes round the slab are a quarter greyer than the palette (the colour script: one warm key, the machine layer in mint)
    const ds = (c: ArrayLike<number>, k: number): [number, number, number] => { const l = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; return [c[0]! + (l - c[0]!) * k, c[1]! + (l - c[1]!) * k, c[2]! + (l - c[2]!) * k]; };
    const A = lin('#5f4f9a'), B = lin('#6e5eac'), C = lin('#4a3a78'), D = ds(lin('#E5667F'), 0.25), E = ds(lin('#FFD166'), 0.25), G = lin('#6B5B95'), MN = lin('#7A86C4');
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) {
      const cx = x - (nx - 1) / 2, cz = z - (nz - 1) / 2, ex = (nx - 1) / 2, ez = (nz - 1) / 2;
      // round the corners a little
      const dx = Math.abs(cx) - (ex - 4), dz = Math.abs(cz) - (ez - 4);
      if (dx > 0 && dz > 0 && Math.hypot(dx, dz) > 4) continue;
      xs.push(x); ys.push(y); zs.push(z);
      let c = G;
      if (y === ny - 1) c = (x % 16 === 0 || z % 16 === 0) ? MN : ((x >> 2) + (z >> 2)) % 2 ? A : B;
      else if (y === ny - 2) c = D;
      else if (y === ny - 3) c = C;
      else c = E;
      if (y === ny - 1 && (Math.abs(cx) > ex - 1 || Math.abs(cz) > ez - 1)) c = E;
      cols.push([c[0], c[1], c[2]]);
    }
    const n = xs.length;
    const zeros = new Uint8Array(n);
    const vox: Vox = { grid: [nx, ny, nz], n, x: Uint8Array.from(xs), y: Uint8Array.from(ys), z: Uint8Array.from(zs), sun: [zeros], sky: [zeros], span: [1, 1, 1], center: 0 };
    return { vox, albedo: (i) => cols[i]! };
  }

  // ------------------------------------------------------------------ camera
  camK: CamKey[] = [];
  /** a smooth path through the keys: cubic Hermite with Catmull-Rom tangents (zero at `stop` keys and at the ends) */
  camAt(t: number): { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number } {
    const K = this.camK.length ? this.camK : (this.camK = this.shots());
    let i = 0;
    for (let k = 0; k < K.length - 1; k++) if (t >= K[k]!.t) i = k;
    const a = K[i]!, b = K[Math.min(K.length - 1, i + 1)]!;
    const dt = Math.max(1e-3, b.t - a.t), u = clamp((t - a.t) / dt);
    const tan = (k: number, get: (c: CamKey) => number[]): number[] => {
      const c = K[k]!;
      if (c.stop || k === 0 || k === K.length - 1) return [0, 0, 0, 0];
      const p = K[k - 1]!, n = K[k + 1]!, span = Math.max(1e-3, n.t - p.t), A = get(p), B = get(n);
      return A.map((_, j) => (B[j]! - A[j]!) / span);
    };
    const hm = (get: (c: CamKey) => number[]) => {
      const A = get(a), B = get(b), ma = tan(i, get), mb = tan(Math.min(K.length - 1, i + 1), get);
      const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
      return A.map((_, j) => h00 * A[j]! + h10 * dt * ma[j]! + h01 * B[j]! + h11 * dt * mb[j]!);
    };
    const P = hm((c) => [c.p.x, c.p.y, c.p.z, c.f]), L = hm((c) => [c.l.x, c.l.y, c.l.z, c.roll ?? 0]);
    const pos = V3(P[0]!, P[1]!, P[2]!), look = V3(L[0]!, L[1]!, L[2]!);
    // subtle handheld: a slow drift that never stops
    pos.x += 0.5 * noise1(t * 0.31, 1); pos.y += 0.35 * noise1(t * 0.27, 2); pos.z += 0.3 * noise1(t * 0.23, 3);
    look.x += 0.22 * noise1(t * 0.19, 4); look.y += 0.18 * noise1(t * 0.21, 5);
    return { pos, look, fov: P[3]!, roll: L[3]! + 0.004 * noise1(t * 0.3, 6) };
  }

  /** set the camera for time t and return its basis for the sky */
  setCam(t: number) {
    const c = this.camAt(t);
    this.cam.position.copy(c.pos); this.cam.fov = c.fov; this.cam.updateProjectionMatrix();
    this.cam.up.set(Math.sin(c.roll), Math.cos(c.roll), 0);
    this.cam.lookAt(c.look); this.cam.updateMatrixWorld(true);
    return c;
  }

  // ------------------------------------------------------------------ frame
  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    this.prepare(f.t);
    const t = f.t, c = this.setCam(t), [ra, rb, rk] = this.rigAt(t), rs = (this.rs = rigState(ra, rb, rk));
    const m = this.cam.matrixWorld.elements;
    const u = this.sky.u;
    (u.uRight!.value as THREE.Vector3).set(m[0]!, m[1]!, m[2]!); (u.uUp!.value as THREE.Vector3).set(m[4]!, m[5]!, m[6]!); (u.uFwd!.value as THREE.Vector3).set(-m[8]!, -m[9]!, -m[10]!);
    u.uTan!.value = Math.tan((c.fov * Math.PI) / 360); u.uTime!.value = t;
    (u.uZen!.value as THREE.Vector3).copy(rs.zen); (u.uHor!.value as THREE.Vector3).copy(rs.hor); (u.uBel!.value as THREE.Vector3).copy(rs.bel);
    (u.uSunDir!.value as THREE.Vector3).copy(rs.sun); (u.uSunCol!.value as THREE.Vector3).copy(rs.lit);
    u.uGlow!.value = lerp(RIGS[rs.i]!.glow, RIGS[rs.j]!.glow, rs.k); u.uClouds!.value = this.skyClouds(t); u.uFlash!.value = this.flash(t); u.uStars!.value = this.skyStars(t); u.uHorK!.value = hkOf(rs);
    this.sky.render(this.ctx.renderer, out);
  }
  skyClouds(_t: number) { return 0; }
  skyStars(_t: number) { return 0; }
  flash(_t: number) { return 0; }

  /** push the light state into every voxel material */
  lightMats(rs: RigState, fogK = 0.0035) {
    const mats = [this.meshEro, this.meshSca, this.meshPlat, ...this.fam.map((f) => f.mesh)].map((m) => m.material as THREE.ShaderMaterial);
    mats.push(this.monitor.frameMat);
    for (const mat of mats) {
      const u = mat.uniforms;
      (u.uSun!.value as THREE.Vector3).copy(rs.key); (u.uSunReal!.value as THREE.Vector3).copy(rs.sun); (u.uLit!.value as THREE.Vector3).copy(rs.lit); (u.uAmb!.value as THREE.Vector3).copy(rs.amb);
      (u.uShade!.value as THREE.Vector3).set(0.7, 0.64, 0.92);
      (u.uFogCol!.value as THREE.Vector3).copy(rs.hor).multiplyScalar(0.66 * hkOf(rs)); u.uFogK!.value = fogK;
    }
    for (const m of [this.meshEro, this.meshSca]) {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      (u.uWa!.value as THREE.Vector4).copy(rs.wa); (u.uWb!.value as THREE.Vector4).copy(rs.wb);
      u.uFogK!.value = fogK * 0.55;
    }
    // the floor fades into the haze toward the horizon, the cloud keeps its contrast
    (this.meshPlat.material as THREE.ShaderMaterial).uniforms.uFogK!.value = fogK * 2.2;
    // the family models, the platform and the monitor carry one light slot (gold / none): weight 1 on slot 0
    for (const m of [...this.fam.map((f) => f.mesh), this.meshPlat]) { const u = (m.material as THREE.ShaderMaterial).uniforms; (u.uWa!.value as THREE.Vector4).set(1, 0, 0, 0); (u.uWb!.value as THREE.Vector4).set(0, 0, 0, 0); }
  }

  /** contact shadows under the monitor and the family models, and the glow of the screen on the floor (monK, famK: 0..1 visibility) */
  placeProps(monK: number, famK: number[], glow: THREE.Vector3) {
    const y = this.PLATE_Y + 0.07, m = this.monitor.group, sc = m.scale.x, yaw = m.rotation.y;
    const put = (mesh: THREE.Mesh, x: number, z: number, w: number, d: number, op: number, rot = 0) => {
      mesh.visible = op > 0.01; mesh.rotation.order = 'YXZ'; mesh.rotation.set(-Math.PI / 2, rot, 0);
      mesh.position.set(x, y, z); mesh.scale.set(w, d, 1); (mesh.material as THREE.MeshBasicMaterial).opacity = op;
    };
    put(this.monShadow, m.position.x, m.position.z, 62 * sc, 26 * sc, 0.55 * clamp(monK * 2), yaw);
    const n = V3(Math.sin(yaw), 0, Math.cos(yaw));
    put(this.monGlow, m.position.x + n.x * 20 * sc, m.position.z + n.z * 20 * sc, 96 * sc, 46 * sc, 0.2 * clamp(monK * 2), yaw);
    (this.monGlow.material as THREE.MeshBasicMaterial).color.setRGB(glow.x, glow.y, glow.z);
    this.fam.forEach((f, i) => {
      const bw = (f.built.max.x - f.built.min.x) * f.scale, bd = (f.built.max.z - f.built.min.z) * f.scale;
      put(this.famShadow[i]!, f.mesh.position.x, f.mesh.position.z, bw * 1.45, bd * 1.45, 0.5 * clamp((famK[i] ?? 0) * 2));
    });
  }

  /** the pop-in CPU twin of the vertex shader, for the shadow */
  popOf(grow: number, delay: number, spread = 0.7, back = 2.2) {
    const k = clamp((grow - delay * spread) / Math.max(1 - spread, 0.02));
    return k <= 0 ? 0 : 1 + (1 + back) * Math.pow(k - 1, 3) + back * Math.pow(k - 1, 2);
  }
  /** project the cloud's voxels along the sun onto the platform (the decal is SHADOW_SPAN wide, centred on the cloud) */
  paintShadow(rs: RigState, set: Built, mesh: THREE.Mesh, grow: number, voxSize: number, spread = 0.7, alpha = 1) {
    const cv = this.shadowCv, c = cv.getContext('2d')!;
    c.clearRect(0, 0, 256, 256);
    if (alpha <= 0.01 || !mesh.visible) { this.shadowTex.needsUpdate = true; this.shadowMesh.visible = false; return; }
    this.shadowMesh.visible = true;
    const sd = rs.key, el = Math.max(sd.y, 0.32);  // low suns would throw shadows off the platform
    const kx = sd.x / el, kz = sd.z / el, k = 256 / SHADOW_SPAN;
    c.fillStyle = '#fff';
    const base = mesh.position, sc = mesh.scale.x, r = Math.max(0.9, voxSize * 0.75 * sc) * k;
    for (let i = 0; i < set.voxels; i++) {
      const pop = this.popOf(grow, set.dl[i]!, spread);
      if (pop < 0.25) continue;
      const hy = base.y + set.cy[i]! * sc - this.PLATE_Y;
      const x = base.x + set.cx[i]! * sc - kx * hy - this.shadowMesh.position.x, z = base.z + set.cz[i]! * sc - kz * hy;
      const px = (x + SHADOW_SPAN / 2) * k, pz = (z + SHADOW_SPAN / 2) * k, rr_ = r * Math.min(1, pop);
      c.fillRect(px - rr_, pz - rr_, rr_ * 2, rr_ * 2);
    }
    this.shadowTex.needsUpdate = true;
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.5 * alpha;
  }

  // ------------------------------------------------------------------ 3D lines
  wireBox(a: THREE.Vector3, b: THREE.Vector3, col: [number, number, number], alpha = 1, w = 2) {
    const P = (x: number, y: number, z: number) => [x ? b.x : a.x, y ? b.y : a.y, z ? b.z : a.z] as const;
    const E: [number, number, number, number, number, number][] = [
      [0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1],
    ];
    // the near-right vertical edge is left out: it would slice across the monitor
    E.forEach((e, k) => { if (k === 7) return; const p = P(e[0], e[1], e[2]), q = P(e[3], e[4], e[5]); this.lb3.seg(p[0], p[1], p[2], q[0], q[1], q[2], w, col[0], col[1], col[2], alpha); });
  }

  /** the 3D pass of a frame: lights, shadow, meshes, lines */
  render3(f: Frame, out: THREE.WebGLRenderTarget, st: { eroGrow: number; scaGrow: number; eroStyle?: number; ero?: Partial<Record<string, number>> }) {
    void st; void f; void out;
  }

  // ------------------------------------------------------------------ captions: the pixel font, the said word in butter yellow
  captions(c: CanvasRenderingContext2D, t: number, y = this.capY) {
    // the last caption holds a moment after the last word, then goes as the closing picture grows (the frame ends clean, like the first)
    const out = 1 - clamp((t - (this.ctx.end - 2.35)) / 0.3);
    if (out <= 0) return;
    const cell = 6, fade = this.capFade(t) * out;
    drawCaps(c, this.chunks, t, {
      cx: W / 2, y, rise: 12,
      before: (c, b) => {
        const g = c.createLinearGradient(0, b.y - 120, 0, b.y + 40);
        g.addColorStop(0, 'rgba(36,27,58,0)'); g.addColorStop(1, `rgba(36,27,58,${0.78 * b.a * out * (0.4 + 0.6 * this.capFade(t))})`);
        c.fillStyle = g; c.fillRect(0, b.y - 120, W, H - (b.y - 120));
      },
      word: (c, d) => {
        const top = d.y - 7 * cell, a = d.a * fade;
        c.globalAlpha = a;
        const on = d.state === 'on';
        const col = on ? BUTTER : d.state === 'past' ? BONE : 'rgba(255,244,230,0.62)';
        const lift = on ? -Math.sin(Math.min(1, d.age / 0.12) * Math.PI) * 0.6 : 0;
        pxText(c, d.s, d.x, top + lift * cell, cell, col, { shadow: 'rgba(20,12,40,0.95)', gap: 0.12 });
        if (on) { c.fillStyle = MINT; c.fillRect(d.x, d.y + 9, d.w * Math.min(1, d.k * 1.2 + 0.08), 5); }
        c.globalAlpha = 1;
      },
    });
  }
  /** a beat can quiet the captions (the light names are on the picture panel already) */
  capFade(_t: number) { return 1; }

  override post(f: Frame): PostOverrides {
    return { bloom: 0.5, bloomThreshold: 0.78, bloomKnee: 0.5, vignette: 0.32, grain: 0.022, halation: 0.1, ca: 0.45, ...this.postX(f) };
  }
  postX(_f: Frame): PostOverrides { return {}; }
}
