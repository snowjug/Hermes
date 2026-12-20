// strata.ts: the Meshtastic video's look (theme `strata`). A laser-cut plywood topographic model on a night workbench: stacked birch layers with
// charred cut edges, a low warm key lamp with baked soft shadows and ambient occlusion, small radio nodes with status LEDs. A node's signal is a
// wavefront that runs over the REAL stepped surface (a shader ring measured in 3D, so it climbs every layer) and is blocked by ridges (a baked
// line-of-sight map per node). Everything is a pure function of time; the plate (scenes/main.ts) sets the camera, the node glows and the rings.
import * as THREE from 'three';
import { W, H, makeRT, clearRT } from '@engine/gl';
import { GLSL_COMMON } from '@engine/glsl/common';
import { LIN } from '@engine/palette';
import type { Frame, PostOverrides } from '@engine/scene';
import { F, font, measure } from '@engine/type';
import { clamp, ease, lerp, hash, noise1, TAU, hexToLinear } from '@engine/util';
import { Stage } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { rr, lab, txt, rgb, mix, pr, ob, win } from '@kit/_ui';
import { Terrain, packTexture, type Massif } from '@ep/terrain';
import { FxMap, MatLight, makeMatShadow } from '@ep/fx';

export { clamp, ease, lerp, hash, TAU, pr, ob, win, rr, lab, txt, rgb, mix };
// palette (sRGB hex) of the theme `strata`
export const INK = '#0B1115', INK2 = '#121B21', GRAPH = '#38474D', ASH = '#8E9FA3', BONE = '#F2E6CC', SIG = '#B8F53A', EMBER = '#F4FFB5', BLOOD = '#FF5A36', ACID = '#47D9FF';
export const BIRCH = '#E9D4A8', CHAR = '#1E130C';
export const NODE_SCALE = 1.35;
export const MONO = F.mono(400), MONOM = F.mono(500), MONOB = F.mono(600), DISPW = F.archivo(125, 900), DISP = F.archivo(100, 800), DISPN = F.archivo(75, 700), DISPM = F.archivo(87.5, 700);

export const SX = 24, SZ = 13.5, LAYERS = 16, LAYER_H = 0.16;
/** caption size of the hook (the first line); the rest of the video uses 46 */
export const HOOK_CAP = 62;
/** a camera move faster than this (px per frame on the model) gets real motion blur on the 3D: the scene is drawn at every sub-frame's own time */
export const MOVING_PX = 8;
const NMAX = 12;

/** the massifs of the model: [u, v] on the plan (0..1 across x, z), radii and amplitude */
export const MASSIFS: Massif[] = [
  { u: 0.64, v: 0.30, ru: 0.16, rv: 0.30, a: 1.0 },
  { u: 0.90, v: 0.20, ru: 0.12, rv: 0.28, a: 0.85 },
  { u: 0.30, v: 0.40, ru: 0.15, rv: 0.34, a: 0.85 },
  { u: 0.10, v: 0.80, ru: 0.13, rv: 0.22, a: 0.50 },
  { u: 0.52, v: 0.88, ru: 0.20, rv: 0.20, a: 0.55 },
  { u: 0.84, v: 0.82, ru: 0.12, rv: 0.20, a: 0.62 },
  { u: 0.06, v: 0.18, ru: 0.08, rv: 0.22, a: 0.65 },
];

export interface NodeSpec { id: string; u: number; v: number; role?: 'client' | 'router'; ant?: number; peak?: boolean }
export interface NodePos extends NodeSpec { x: number; y: number; z: number; top: number; ax: number; ay: number; az: number }
export interface CamPose { pos: [number, number, number]; look: [number, number, number]; fov?: number; roll?: number }
export interface Beat { name: string; a: number; b: number }

/** tileable value noise for the plywood grain texture */
function pnoise(x: number, y: number, px: number, py: number, seed: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const h = (a: number, b: number) => hash(((a % px) + px) % px, ((b % py) + py) % py, seed);
  const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}


/** a rounded, bevelled slab w x d x h standing on y = 0 (core ExtrudeGeometry: the deep three/examples imports do not resolve from the episode folder) */
function roundedSlab(w: number, d: number, h: number, r: number, bev = 0.02) {
  const hw = w / 2 - bev, hd = d / 2 - bev, rr_ = Math.min(r, hw, hd);
  const sh = new THREE.Shape();
  sh.moveTo(-hw + rr_, -hd); sh.lineTo(hw - rr_, -hd); sh.quadraticCurveTo(hw, -hd, hw, -hd + rr_);
  sh.lineTo(hw, hd - rr_); sh.quadraticCurveTo(hw, hd, hw - rr_, hd); sh.lineTo(-hw + rr_, hd); sh.quadraticCurveTo(-hw, hd, -hw, hd - rr_);
  sh.lineTo(-hw, -hd + rr_); sh.quadraticCurveTo(-hw, -hd, -hw + rr_, -hd);
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, h - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.translate(0, bev, 0);
  return g;
}

const VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal; in float aLayer; in float aSide; in vec2 aUv;
uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
out vec3 vPos; out vec3 vN; out float vLayer; out float vSide; out vec2 vUv; out float vDepth;
void main() {
  vPos = position; vN = normal; vLayer = aLayer; vSide = aSide; vUv = aUv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

/** the terrain's two materials: the tops (flat, normal straight up, the per-layer grain direction and tint come in as vertex constants) and the cut walls */
const VERT_TOP = /* glsl */ `
precision highp float;
in vec3 position; in vec4 aGr; in float aTint;
uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
out vec3 vPos; out float vDepth; flat out vec4 vGr; flat out float vTint;
void main() {
  vPos = position; vGr = aGr; vTint = aTint;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const VERT_SIDE = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal; in float aLayer; in vec2 aUv;
uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
out vec3 vPos; out vec3 vN; flat out float vLayer; out vec2 vUv; out float vDepth;
void main() {
  vPos = position; vN = normal; vLayer = aLayer; vUv = aUv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

/**
 * The terrain's fragment shader. Software GL pays for every instruction of every pixel (and runs both sides of every `if`), so it is kept short:
 * the tops and the walls are separate shaders, and the dynamic light (the LED pools and the wavefront rings, see fx.ts) arrives as one map: R = pools, G = rings.
 */
function terrainFrag(kind: 'top' | 'side') {
  const top = kind === 'top';
  const head = /* glsl */ `
precision highp float; precision highp int;
${top ? 'in vec3 vPos; in float vDepth; flat in vec4 vGr; flat in float vTint;' : 'in vec3 vPos; in vec3 vN; flat in float vLayer; in vec2 vUv; in float vDepth;'}
out vec4 fragColor;
uniform sampler2D uLight; uniform sampler2D uGrain; uniform sampler2D uFx;
uniform vec2 uSize; uniform vec3 uL; uniform float uLayerH;
uniform vec3 uKey; uniform vec3 uFill; uniform vec3 uBirch; uniform vec3 uChar; uniform vec3 uLed; uniform vec3 uFogC; uniform float uFogD;
uniform float uDim;`;
  const surface = top ? `
void main() {
  vec2 uv = clamp(vPos.xz / uSize + 0.5, 0.0, 1.0);
  vec4 lt = texture(uLight, uv);
  float lamp = lt.r, ao = lt.g;
  vec2 g = vec2(vGr.x * vPos.x + vGr.y * vPos.z, vGr.x * vPos.z - vGr.y * vPos.x) * 0.115 + vGr.zw;
  vec3 gr = texture(uGrain, g).rgb;
  vec3 albedo = uBirch * (0.52 + 0.95 * gr.r);
  albedo = mix(albedo, albedo * vec3(0.60, 0.50, 0.40), 0.75 * gr.g);
  albedo *= vTint;
  vec3 col = albedo * uKey * uL.y * mix(0.10, 1.0, lamp) * 1.9;
  col += albedo * uFill * (0.25 + 0.75 * ao) * 1.25;
  // low raking light picks up the cut edges: pow(x, 24) as x^16 * x^8
  float hy = max(normalize(uL + normalize(vec3(0.0, 8.0, 9.0) - vPos)).y, 0.0);
  float h2 = hy * hy, h4 = h2 * h2, h8 = h4 * h4;
  col += uKey * 0.05 * (h8 * h8 * h8) * lamp;` : `
void main() {
  vec3 N = normalize(vN);
  vec2 uv = clamp((vPos.xz + N.xz * 0.08) / uSize + 0.5, 0.0, 1.0);
  vec4 lt = texture(uLight, uv);
  float lamp = lt.r, ao = lt.g;
  float t = fract(vPos.y / uLayerH + 0.0005);
  float plies = vPos.y / uLayerH * 3.0;
  float pl = abs(fract(plies) - 0.5) * 2.0;
  float w = fwidth(plies) * 1.5;
  float glue = smoothstep(1.0 - 0.10 - w, 1.0 - 0.02, pl);
  float cutTop = smoothstep(0.90, 0.985, t);
  float gr = texture(uGrain, vec2(vUv.x * 0.35, vPos.y * 1.3) + vLayer * 0.31).r;
  vec3 albedo = uChar * (0.8 + 0.7 * gr);
  albedo = mix(albedo, uBirch * vec3(0.30, 0.20, 0.12), 0.35 * glue + 0.25 * cutTop);
  vec3 col = albedo * uKey * max(dot(N, uL), 0.0) * mix(0.10, 1.0, lamp) * 1.9;
  col += albedo * uFill * (0.25 + 0.75 * ao) * (0.55 + 0.45 * N.y) * 1.25;
  float hy = max(dot(normalize(uL + normalize(vec3(0.0, 8.0, 9.0) - vPos)), N), 0.0);
  float h2 = hy * hy, h4 = h2 * h2, h8 = h4 * h4;
  col += uKey * 0.02 * (h8 * h8 * h8) * lamp;`;
  return `${head}${surface}
  // the dynamic light from the fx map: the radios' LED pools (R) and the wavefront rings (G)
  // the dim darkens the wood only: the LED pools and the wavefront stay full-bright, so the signal reads as light
  col *= uDim;
  vec2 fx = texture(uFx, uv).rg;
  col += (albedo * 0.7 + 0.3) * uLed * fx.r * 0.9;
  col += uLed * fx.g * ${top ? '1.7' : '1.2 * 0.55'} * (0.6 + 0.4 * ao);
  float fogf = 1.0 - exp(-vDepth * uFogD);
  col = mix(col, uFogC, fogf);
  fragColor = vec4(col, 1.0);
}`;
}

const TABLE_FRAG = /* glsl */ `
precision highp float; precision highp int;
in vec3 vPos; in float vDepth;
out vec4 fragColor;
uniform vec3 uFogC; uniform float uFogD; uniform vec3 uTableA; uniform vec3 uTableB; uniform vec3 uLed; uniform float uDim;
uniform sampler2D uTabS; uniform vec4 uTabSR; uniform sampler2D uTabL; uniform vec4 uTabLR;
void main() {
  vec2 p = vPos.xz;
  float r = length(p - vec2(-2.0, 0.0));
  vec3 col = mix(uTableA, uTableB, smoothstep(5.0, 46.0, r));
  // cutting-mat grid: 1 unit cells, a stronger line every 5
  vec2 gq = p - 0.5; vec2 aw = fwidth(gq) * 1.2;
  vec2 gl = 1.0 - smoothstep(vec2(0.0), aw * 1.6, abs(fract(gq) - 0.5) - (0.5 - aw * 1.2));
  float g1 = max(gl.x, gl.y);
  vec2 gq5 = p / 5.0 - 0.5; vec2 aw5 = fwidth(gq5) * 1.2;
  vec2 gl5 = 1.0 - smoothstep(vec2(0.0), aw5 * 1.6, abs(fract(gq5) - 0.5) - (0.5 - aw5 * 1.2));
  float g5 = max(gl5.x, gl5.y);
  col += vec3(0.11, 0.18, 0.18) * (g1 * 0.18 + g5 * 0.30) * smoothstep(60.0, 8.0, r);
  // contact + cast shadow of the model (baked, see makeMatShadow), then the radios' light on the mat (fx.ts MatLight)
  col *= texture(uTabS, clamp((p - uTabSR.xy) / uTabSR.zw + 0.5, 0.0, 1.0)).r;
  col *= uDim;
  col += uLed * texture(uTabL, clamp((p - uTabLR.xy) / uTabLR.zw + 0.5, 0.0, 1.0)).r;
  float fogf = 1.0 - exp(-vDepth * uFogD);
  col = mix(col, uFogC, fogf);
  fragColor = vec4(col, 1.0);
}`;

const NODE_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal;
uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix; uniform mat4 modelMatrix;
out vec3 vW; out vec3 vN; out float vDepth;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const NODE_FRAG = /* glsl */ `
precision highp float; precision highp int;
in vec3 vW; in vec3 vN; in float vDepth;
out vec4 fragColor;
${GLSL_COMMON}
uniform vec3 uCam; uniform vec3 uBase; uniform vec3 uEmis; uniform vec3 uL; uniform vec3 uKey; uniform vec3 uFill; uniform vec3 uFogC; uniform float uFogD; uniform float uDim; uniform float uRim;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  float ndl = max(dot(N, uL), 0.0);
  vec3 col = uBase * (uKey * ndl * 1.8 + uFill * (0.55 + 0.45 * N.y) * 1.3);
  col += pow(1.0 - max(dot(N, V), 0.0), 3.0) * uRim * 0.35;
  col *= uDim;
  col += uEmis;
  col = mix(col, uFogC, 1.0 - exp(-vDepth * uFogD));
  fragColor = vec4(col, 1.0);
}`;

export interface NodeState { glow: number; led: number; ringR: number; ringA: number; ringW: number; reach: number }

export abstract class Strata extends Stage {
  three = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(32, W / H, 0.1, 260);
  terrain!: Terrain;
  nodes: NodePos[] = [];
  state: NodeState[] = [];
  mat!: THREE.RawShaderMaterial;
  matSide!: THREE.RawShaderMaterial;
  tableMat!: THREE.RawShaderMaterial;
  nodeMats: THREE.RawShaderMaterial[] = [];
  chunks: CapChunk[] = [];
  dust!: THREE.Points;
  dim = 1;
  /** lamp direction (towards the lamp) */
  lampDir = new THREE.Vector3();
  /** the dynamic light of the model: LED pools and wavefront rings over the plan (one map for the terrain shader), the radios' glow on the mat */
  glowMap!: FxMap;
  matLight!: MatLight;
  /** the 3D scene is drawn into a 4x multisampled target (software GL shades once per pixel; the edges get their antialiasing from the coverage samples) */
  ms!: THREE.WebGLRenderTarget;
  camNow: CamPose = { pos: [0, 10, 14], look: [0, 0.5, 0] };
  capY = 985;
  /** per node: how far the antenna is lifted off its base (local units), for the 'attach the antenna' shot */
  antLift: number[] = [];

  /** the plate says where the radios stand */
  abstract nodeSpecs(): NodeSpec[];
  /** the camera at time t */
  abstract camAt(t: number): CamPose;
  /** per node glow / ring state at time t (fill `this.state[i]`) */
  abstract nodeState(t: number): void;
  capPlan(): number[][] { return []; }

  override init() {
    this.build();
    const T = (this.terrain = new Terrain({ nx: 240, nz: 136, sx: SX, sz: SZ, layers: LAYERS, layerH: LAYER_H, seed: 7, massifs: MASSIFS, ridges: 0.8, gamma: 1.25 }));
    // radios: stand on the highest top surface near the wanted spot (ridge nodes), or exactly there (valley nodes)
    this.nodes = this.nodeSpecs().map((s) => {
      let x = (s.u - 0.5) * SX, z = (s.v - 0.5) * SZ;
      if (s.peak) {
        let best = -1, bx = x, bz = z;
        for (let dz = -0.6; dz <= 0.6; dz += 0.1) for (let dx = -0.6; dx <= 0.6; dx += 0.1) {
          const q = T.gAt(x + dx, z + dz) - 0.02 * (dx * dx + dz * dz);
          if (q > best) { best = q; bx = x + dx; bz = z + dz; }
        }
        x = bx; z = bz;
      }
      const top = T.topY(x, z), ant = s.ant ?? 0.5;
      return { ...s, x, y: top, z, top, ax: x, ay: top + (0.29 + ant) * NODE_SCALE, az: z };
    });
    this.state = this.nodes.map(() => ({ glow: 0, led: 0, ringR: 0, ringA: 0, ringW: 0.28, reach: 40 }));
    const { geo } = T.build(2, 0.006);
    const light = T.bakeLight(Math.PI * 0.82, 0.36, 0.06, 8);
    const lightTex = packTexture(T.nx, T.nz, [0, 1, 2, 3].map((c) => { const a = new Uint8Array(T.nx * T.nz); for (let n = 0; n < a.length; n++) a[n] = light[n * 4 + c]!; return a; }));
    const antennas = this.nodes.map((n) => ({ x: n.ax, y: n.ay, z: n.az }));
    const vis = T.bakeVisibility(antennas);
    this.glowMap = new FxMap(T, antennas, vis, SX, SZ);
    this.matLight = new MatLight(antennas);
    const grain = this.makeGrain();
    this.lampDir.set(Math.cos(Math.PI * 0.82) * Math.cos(0.36), Math.sin(0.36), Math.sin(Math.PI * 0.82) * Math.cos(0.36)).normalize();
    const lv = (hex: string, s = 1) => new THREE.Vector3(...hexToLinear(hex).map((x) => x * s) as [number, number, number]);
    const common = {
      uL: { value: this.lampDir }, uKey: { value: lv('#FFDFB4', 1.0) }, uFill: { value: lv('#6C93AE', 0.55) }, uLed: { value: lv(SIG, 1.0) },
      uFogC: { value: lv(INK, 1.0) }, uFogD: { value: 0.008 }, uDim: { value: 1 },
    };
    // the tops and the cut walls are two materials of one mesh (geometry groups), sharing one uniform set
    const terrainU = {
      ...common, uLight: { value: lightTex }, uGrain: { value: grain }, uFx: { value: this.glowMap.tex },
      uSize: { value: new THREE.Vector2(SX, SZ) }, uLayerH: { value: LAYER_H }, uTime: { value: 0 },
      uBirch: { value: lv(BIRCH, 1.0) }, uChar: { value: lv(CHAR, 1.0) },
    };
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT_TOP, fragmentShader: terrainFrag('top'), side: THREE.DoubleSide, uniforms: terrainU });
    this.matSide = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT_SIDE, fragmentShader: terrainFrag('side'), side: THREE.DoubleSide, uniforms: terrainU });
    const mesh = new THREE.Mesh(geo, [this.mat, this.matSide]);
    mesh.frustumCulled = false;
    this.three.add(mesh);
    // the table: a big plane just under the model
    this.tableMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: TABLE_FRAG,
      uniforms: {
        ...common, uFogD: { value: 0.03 }, uTableA: { value: lv('#33464C', 1.0) }, uTableB: { value: lv('#0A1013', 1.0) },
        uTabS: { value: makeMatShadow(SX, SZ, this.lampDir, 48, 36, 12) }, uTabSR: { value: new THREE.Vector4(0, 0, 48, 36) },
        uTabL: { value: this.matLight.tex }, uTabLR: { value: new THREE.Vector4(this.matLight.cx, this.matLight.cz, this.matLight.w, this.matLight.h) },
      },
    });
    const tg = new THREE.PlaneGeometry(140, 90, 1, 1);
    tg.rotateX(-Math.PI / 2); tg.translate(0, -0.002, 0);
    // PlaneGeometry has uv/normal attributes only: give the raw shader what it asks for
    tg.setAttribute('aLayer', new THREE.Float32BufferAttribute(new Float32Array(4), 1));
    tg.setAttribute('aSide', new THREE.Float32BufferAttribute(new Float32Array(4), 1));
    tg.setAttribute('aUv', new THREE.Float32BufferAttribute(new Float32Array(8), 2));
    const table = new THREE.Mesh(tg, this.tableMat);
    table.frustumCulled = false;
    this.three.add(table);
    // radios
    for (const n of this.nodes) this.addNodeMeshes(n, common, lv);
    this.makeDust();
    // the hook (line 0) is read in a muted feed: its captions are bigger than the rest
    const lines = this.ctx.lyrics.lines, plan = this.capPlan();
    const capOpts = { fam: DISPM, maxW: 1500, maxWords: 4, upper: true, tracking: 1.6 };
    this.chunks = [
      ...makeChunks(lines.slice(0, 1), this.ctx.end, { ...capOpts, size: HOOK_CAP, plan: plan.slice(0, 1) }),
      ...makeChunks(lines.slice(1), this.ctx.end, { ...capOpts, size: 46, plan: plan.slice(1) }),
    ];
    this.chunks.forEach((ch, i) => { const n = this.chunks[i + 1]; if (n) ch.end = Math.min(ch.end, n.start - 0.07); });
  }

  /** a 512 x 512 tileable plywood grain: R tone, G streaks, B rings */
  makeGrain() {
    const S = 512, d = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      // fibres run along x: stretch the noise in x
      const f1 = pnoise(u * 3, v * 40, 3, 40, 11), f2 = pnoise(u * 6, v * 90, 6, 90, 12), f3 = pnoise(u * 2, v * 9, 2, 9, 13);
      const warp = (f3 - 0.5) * 0.6;
      const ring = 0.5 + 0.5 * Math.sin((v * 14 + warp * 3) * TAU);
      const tone = 0.55 * f1 + 0.30 * f2 + 0.15 * ring;
      const streak = Math.pow(Math.max(0, pnoise(u * 2, v * 60, 2, 60, 14) - 0.55) * 2.2, 1.4);
      const o = (y * S + x) * 4;
      d[o] = Math.round(tone * 255); d[o + 1] = Math.round(Math.min(1, streak) * 255); d[o + 2] = Math.round(ring * 255); d[o + 3] = 255;
    }
    const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  }

  addNodeMeshes(n: NodePos, common: Record<string, { value: unknown }>, lv: (h: string, s?: number) => THREE.Vector3) {
    const mkMat = (base: string, emis: THREE.Vector3, rim = 1) => {
      const m = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: NODE_VERT, fragmentShader: NODE_FRAG,
        uniforms: { uBase: { value: lv(base, 1.0) }, uEmis: { value: emis }, uCam: { value: new THREE.Vector3() }, uRim: { value: rim }, uL: common.uL!, uKey: common.uKey!, uFill: common.uFill!, uFogC: common.uFogC!, uFogD: common.uFogD!, uDim: common.uDim! },
      });
      this.nodeMats.push(m);
      return m;
    };
    const g = new THREE.Group();
    g.position.set(n.x, n.y, n.z);
    const ant = n.ant ?? 0.5;
    const dark = new THREE.Vector3(0, 0, 0);
    // body: a rounded enclosure with a slightly lighter lid, a small display on top, a status LED on the front edge, a rubber-duck antenna on an SMA base
    const body = new THREE.Mesh(roundedSlab(0.5, 0.34, 0.2, 0.06, 0.03), mkMat('#1B272D', dark, 1.4));
    const lid = new THREE.Mesh(roundedSlab(0.44, 0.28, 0.04, 0.04, 0.012), mkMat('#2C3B42', dark, 1.0));
    lid.position.y = 0.2;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.11), mkMat('#0B1B1D', new THREE.Vector3(...hexToLinear('#7FE8D0').map((x) => x * 0.55) as [number, number, number]), 0));
    screen.rotation.x = -Math.PI / 2; screen.position.set(0.07, 0.2262, 0.02);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.06, 12), mkMat('#6B7C84', dark, 1.6));
    base.position.set(-0.17, 0.26, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, ant, 12), mkMat('#0E1519', dark, 2.0));
    mast.position.set(-0.17, 0.29 + ant / 2, 0);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), mkMat('#0F1A1F', new THREE.Vector3(...hexToLinear(SIG).map((x) => x * 4) as [number, number, number]), 0));
    led.position.set(0.19, 0.205, 0.13);
    led.userData.isLed = true;
    g.add(body, lid, screen, base, mast, led);
    base.userData.ant = 'base'; mast.userData.ant = 'mast';
    // (the router role has no dish in the project's hardware: it is only a longer antenna, see `ant` in the node spec)
    g.rotation.y = (hash(n.u * 100, n.v * 100) - 0.5) * 1.6;
    g.scale.setScalar(NODE_SCALE);
    this.three.add(g);
    (n as NodePos & { group?: THREE.Group }).group = g;
  }

  makeDust() {
    const n = 380, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (hash(i, 1) - 0.5) * 34; pos[i * 3 + 1] = 0.4 + hash(i, 2) * 9; pos[i * 3 + 2] = (hash(i, 3) - 0.5) * 22; seed[i] = hash(i, 4); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: H }, uCol: { value: new THREE.Vector3(...hexToLinear('#FFD9A0')) } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uScale; attribute float aSeed; varying float vA;
        void main() {
          vec3 p = position; p.x += sin(uTime * 0.13 + aSeed * 40.0) * 0.9; p.z += cos(uTime * 0.11 + aSeed * 30.0) * 0.9; p.y += sin(uTime * 0.17 + aSeed * 20.0) * 0.5 + uTime * 0.02 * aSeed;
          p.y = mod(p.y, 9.0) + 0.3;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          gl_PointSize = max(1.2, (0.012 + 0.03 * aSeed) * uScale * 1.5 / max(d, 0.5));
          vA = (0.25 + 0.75 * aSeed) * smoothstep(0.5, 3.0, d) * exp(-d * 0.035);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol; varying float vA;
        void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(uCol * a * vA * 0.9, a * vA); }`,
    });
    this.dust = new THREE.Points(g, m);
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 5;
    this.three.add(this.dust);
  }

  // ------------------------------------------------------------------ camera and frame
  /** the 30 fps frame whose 3D picture is in `ms` (-1: none yet, or the last frame was drawn at a sub-frame's own time) */
  shot = -1;
  private camA = new THREE.PerspectiveCamera(32, W / H, 0.1, 260);
  private camB = new THREE.PerspectiveCamera(32, W / H, 0.1, 260);
  private speedKey = -1;
  private speedVal = 0;

  /** the camera at time t: the plate's path plus a small hand-held drift */
  poseCam(cam: THREE.PerspectiveCamera, t: number): CamPose {
    const c = this.camAt(t);
    const sw = (k: number) => noise1(t * 0.31 + k * 9.1, k);
    cam.fov = c.fov ?? 32;
    cam.position.set(c.pos[0] + 0.05 * sw(1), c.pos[1] + 0.04 * sw(2), c.pos[2] + 0.05 * sw(3));
    const roll = (c.roll ?? 0) + 0.004 * sw(4);
    cam.up.set(Math.sin(roll), Math.cos(roll), 0);
    cam.lookAt(c.look[0] + 0.03 * sw(5), c.look[1] + 0.02 * sw(6), c.look[2] + 0.03 * sw(7));
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    return c;
  }

  /** the median speed (px per frame) of points on the model's surface at frame `key` of the 30 fps grid */
  camSpeed(key: number) {
    if (key === this.speedKey) return this.speedVal;
    this.poseCam(this.camA, key / 30); this.poseCam(this.camB, (key + 1) / 30);
    const sp: number[] = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const p = new THREE.Vector3((i - 2) * 5, 1.0, (j - 1) * 3.2);
      const a = p.clone().project(this.camA), b = p.clone().project(this.camB);
      if (Math.abs(a.x) < 1.1 && Math.abs(a.y) < 1.1 && a.z < 1 && b.z < 1) sp.push(Math.hypot((a.x - b.x) * W / 2, (a.y - b.y) * H / 2));
    }
    sp.sort((x, y) => x - y);
    this.speedKey = key; this.speedVal = sp.length ? sp[sp.length >> 1]! : 0;
    return this.speedVal;
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    // The 3D scene is drawn once per frame (the 30 fps grid) into a multisampled target (software GL shades a pixel once and antialiases the edges by
    // coverage), and the frame's other motion-blur sub-frames reuse the picture: the 2D art on top still gets every sub-frame, and its labels read the
    // camera of this same frame. Only when the camera moves fast (more than MOVING_PX on screen per frame) is the 3D drawn at every sub-frame's own time.
    const key = Math.round(f.t * 30);
    const moving = this.camSpeed(key) > MOVING_PX;
    const t = moving ? f.t : key / 30;
    const c = this.poseCam(this.cam, t);
    this.camNow = c;
    this.nodeState(t);
    this.nodes.forEach((n, i) => {
      const g = (n as NodePos & { group?: THREE.Group }).group!, lift = this.antLift[i] ?? 0, ant = n.ant ?? 0.5;
      g.children.forEach((ch) => {
        if (ch.userData.ant === 'base') ch.position.y = 0.26 + lift;
        if (ch.userData.ant === 'mast') { ch.position.y = 0.29 + ant / 2 + lift; ch.rotation.z = lift > 0.001 ? 0.0 : 0; }
      });
    });
    const r = this.ctx.renderer;
    if (!this.ms) this.ms = makeRT(W, H, { samples: 4 });
    if (moving || key !== this.shot) {
      this.shot = moving ? -1 : key;
      this.nodes.forEach((n, i) => {
        const s = this.state[i]!;
        const g = (n as NodePos & { group?: THREE.Group }).group!;
        g.children.forEach((ch) => { if (ch.userData.isLed) { const m = (ch as THREE.Mesh).material as THREE.RawShaderMaterial; (m.uniforms.uEmis!.value as THREE.Vector3).set(...hexToLinear(SIG).map((x) => x * (0.25 + 4.5 * s.led)) as [number, number, number]); } });
      });
      // the dynamic light (pools, rings, the radios' glow on the mat) as maps for the shaders
      this.glowMap.update(this.state);
      this.matLight.update(this.state);
      for (const m of this.nodeMats) (m.uniforms.uCam!.value as THREE.Vector3).copy(this.cam.position);
      this.mat.uniforms.uDim!.value = this.dim; this.tableMat.uniforms.uDim!.value = this.dim;
      this.mat.uniforms.uTime!.value = t;
      (this.dust.material as THREE.ShaderMaterial).uniforms.uTime!.value = t;
      clearRT(r, this.ms, LIN.ink, 1);
      r.setRenderTarget(this.ms);
      r.render(this.three, this.cam);
    }
    this.ctx.comp.draw(r, this.ms.texture, out, { mode: 'replace', opacity: 1, premult: false });
  }

  /** world point to screen px (logical 1920x1080 or 1080x1920); vis < 0 = behind the camera */
  proj(x: number, y: number, z: number): { x: number; y: number; vis: number; d: number } {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.cam.matrixWorldInverse);
    const d = -v.z;
    v.applyMatrix4(this.cam.projectionMatrix);
    return { x: (v.x * 0.5 + 0.5) * W, y: (1 - (v.y * 0.5 + 0.5)) * H, vis: d > 0.05 ? 1 : -1, d };
  }
  nodePos(i: number) { const n = this.nodes[i]!; return { x: n.ax, y: n.ay, z: n.az }; }
}

// ------------------------------------------------------------------ camera rig
export interface CamKey { t: number; p: [number, number, number]; l: [number, number, number]; fov?: number; roll?: number }
/** a smooth camera path: cubic Hermite through the keys with finite-difference tangents (zero at both ends), so the move never stops in the middle unless two keys sit together */
export function camPath(ks: CamKey[]) {
  const comp = (k: CamKey): number[] => [...k.p, ...k.l, k.fov ?? 32, k.roll ?? 0];
  const V = ks.map(comp);
  // monotone (Fritsch-Butland) tangents per component: the camera never overshoots a key after a fast move
  const tang = (i: number) => {
    if (i <= 0 || i >= ks.length - 1) return new Array(9).fill(0);
    const h0 = ks[i]!.t - ks[i - 1]!.t, h1 = ks[i + 1]!.t - ks[i]!.t;
    return V[i]!.map((v, j) => {
      const s0 = (v - V[i - 1]![j]!) / h0, s1 = (V[i + 1]![j]! - v) / h1;
      if (s0 * s1 <= 0) return 0;
      const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
      return (w1 + w2) / (w1 / s0 + w2 / s1);
    });
  };
  const T = ks.map((_, i) => tang(i));
  return (t: number): CamPose => {
    let i = 0;
    while (i < ks.length - 2 && t >= ks[i + 1]!.t) i++;
    const a = ks[i]!, b = ks[Math.min(i + 1, ks.length - 1)]!;
    const dt = Math.max(1e-6, b.t - a.t), u = clamp((t - a.t) / dt);
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
    const o = V[i]!.map((v0, j) => h00 * v0 + h10 * dt * T[i]![j]! + h01 * V[Math.min(i + 1, ks.length - 1)]![j]! + h11 * dt * T[Math.min(i + 1, ks.length - 1)]![j]!);
    return { pos: [o[0]!, o[1]!, o[2]!], look: [o[3]!, o[4]!, o[5]!], fov: o[6]!, roll: o[7]! };
  };
}
