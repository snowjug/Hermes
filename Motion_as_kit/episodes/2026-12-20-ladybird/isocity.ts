// isocity.ts: the Ladybird video's look (theme `isocity`). An isometric-ish night city on a floating baseplate: the documented processes as small
// buildings on plots, roads between them, sandbox domes, light streaks for messages, a camera that glides between hero shots.
// Everything is a pure function of time. The 3D is drawn ONCE per 30 fps frame into a 4x multisampled target (software GL shades a pixel once and
// antialiases edges by coverage); the other motion-blur sub-frames reuse the picture, unless the camera moves fast (then every sub-frame is drawn at
// its own time). The 2D art (labels, captions, cards) gets every sub-frame and reads the camera of the same frame.
import * as THREE from 'three';
import { W, H, makeRT, clearRT } from '@engine/gl';
import { LIN } from '@engine/palette';
import type { Frame, PostOverrides } from '@engine/scene';
import { clamp, ease, lerp, hash, noise1, TAU } from '@engine/util';
import { Stage } from '@kit/_stage';
import { buildPavilion, buildMonolith, PLOTS, ACC, MINT, RED, SIG, type Pav, type PlotSpec } from '@ep/pav';

export { clamp, ease, lerp, hash, TAU };
export * from '@ep/pav';

export interface CamPose { pos: [number, number, number]; look: [number, number, number]; fov?: number; roll?: number }
export interface CamKey { t: number; p: [number, number, number]; l: [number, number, number]; fov?: number; roll?: number }

/** the plate's half size */
export const PX = 26, PZ = 17;
/** roads: main east-west and north-south axes, and one spur per plot */
export const ROADS: [number, number, number, number][] = [
  [-18, 0, 18, 0], [0, -11, 0, 11],
  ...PLOTS.filter((p) => p.id !== 'hub').map((p): [number, number, number, number] => (Math.abs(p.z) < 8 ? [p.x, 0, p.x, p.z] : [0, p.z, p.x, p.z])),
];
export type Vec3 = [number, number, number];
/** the path of a message from the hub to a plot, as a polyline on the road surface */
export function routeTo(id: string, y = 0.26): Vec3[] {
  const p = PLOTS.find((q) => q.id === id)!;
  if (id === 'hub') return [[0, y, 0]];
  if (Math.abs(p.z) < 8) return [[0, y, 0], [p.x, y, 0], [p.x, y, p.z]];
  return [[0, y, 0], [0, y, p.z], [p.x, y, p.z]];
}
export function pathLen(pts: Vec3[]) { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]); return s; }
/** point at distance s along a polyline (and the unit direction there) */
export function pathAt(pts: Vec3[], s: number): { p: Vec3; d: Vec3 } {
  let rem = Math.max(0, s);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (rem <= L || i === pts.length - 1) {
      const u = L > 0 ? Math.min(1, rem / L) : 0;
      return { p: [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], d: L > 0 ? [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L] : [0, 0, 1] };
    }
    rem -= L;
  }
  return { p: pts[0] ?? [0, 0, 0], d: [0, 0, 1] };
}

/** a smooth camera path: monotone cubic Hermite through the keys (the camera never overshoots a key after a fast move) */
export function camPath(ks: CamKey[]) {
  const comp = (k: CamKey): number[] => [...k.p, ...k.l, k.fov ?? 30, k.roll ?? 0];
  const V = ks.map(comp);
  const tang = (i: number) => {
    if (i <= 0 || i >= ks.length - 1) return new Array(8).fill(0);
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
    const j = Math.min(i + 1, ks.length - 1);
    const a = ks[i]!, b = ks[j]!;
    const dt = Math.max(1e-6, b.t - a.t), u = clamp((t - a.t) / dt);
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
    const o = V[i]!.map((v0, k) => h00 * v0 + h10 * dt * T[i]![k]! + h01 * V[j]![k]! + h11 * dt * T[j]![k]!);
    return { pos: [o[0]!, o[1]!, o[2]!], look: [o[3]!, o[4]!, o[5]!], fov: o[6]!, roll: o[7]! };
  };
}

// ---------------------------------------------------------------------------- shaders
const GROUND_VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
// the plate's surface: a radial gradient, a fine grid, the road network, the plots with their coloured edge and contact shadow; all analytic (sharp at any zoom)
const GROUND_FRAG = /* glsl */ `
precision highp float;
varying vec3 vW;
uniform vec4 uPads[13]; uniform vec4 uPadCol[13]; uniform vec4 uRoads[14];
uniform float uReveal; uniform float uDim; uniform float uTime; uniform vec3 uCamPos;
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
void main() {
  vec2 p = vW.xz;
  float r = length(p / vec2(30.0, 20.0));
  vec3 col = mix(vec3(0.020, 0.034, 0.075), vec3(0.006, 0.011, 0.030), smoothstep(0.05, 1.0, r));
  // fine grid: a hairline every 2 units, stronger every 10
  vec2 gp = p * 0.5; vec2 gw = fwidth(gp) * 1.2;
  vec2 gl = 1.0 - smoothstep(vec2(0.0), gw * 1.5 + 0.0001, abs(fract(gp - 0.5) - 0.5));
  float grid = max(gl.x, gl.y);
  vec2 gp5 = p * 0.1; vec2 gw5 = fwidth(gp5) * 1.2;
  vec2 gl5 = 1.0 - smoothstep(vec2(0.0), gw5 * 1.5 + 0.0001, abs(fract(gp5 - 0.5) - 0.5));
  float grid5 = max(gl5.x, gl5.y);
  col += vec3(0.018, 0.045, 0.085) * (grid * 0.55 + grid5 * 0.7);
  // reveal radius from the hub (the city is drawn in as it grows)
  float rv = smoothstep(uReveal + 1.5, uReveal - 0.5, length(p));
  // roads
  float road = 0.0, mid = 0.0;
  for (int i = 0; i < 14; i++) {
    vec4 s = uRoads[i];
    if (s.x == s.z && s.y == s.w) continue;
    float d = sdSeg(p, s.xy, s.zw);
    road = max(road, 1.0 - smoothstep(0.88, 0.96, d));
    float dash = step(0.5, fract((dot(p - s.xy, normalize(s.zw - s.xy)) - uTime * 0.0) * 0.8));
    mid = max(mid, (1.0 - smoothstep(0.04, 0.09, d)) * dash);
  }
  col = mix(col, vec3(0.040, 0.056, 0.104), road * rv);
  // road edges (cyan hairlines) and a brighter dashed centre line
  float ed = 1000.0;
  for (int i = 0; i < 14; i++) { vec4 s = uRoads[i]; if (s.x == s.z && s.y == s.w) continue; ed = min(ed, abs(sdSeg(p, s.xy, s.zw) - 0.92)); }
  col += vec3(0.03, 0.11, 0.2) * (1.0 - smoothstep(0.0, 0.05, ed)) * rv * 0.8;
  col += vec3(0.10, 0.24, 0.40) * mid * rv * 0.6;
  // plots: pad tint, a coloured edge, and a contact shadow around the footprint
  for (int i = 0; i < 13; i++) {
    vec4 q = uPads[i]; vec4 c = uPadCol[i];
    if (q.z <= 0.0) continue;
    float d = sdBox(p - q.xy, q.zw) - 0.35;
    float inside = 1.0 - smoothstep(-0.03, 0.03, d);
    float edge = 1.0 - smoothstep(0.0, 0.07, abs(d + 0.04));
    float sh = exp(-max(d, 0.0) * 1.1) * (1.0 - inside) * 0.55;
    col *= 1.0 - sh * rv;
    col = mix(col, c.rgb * 0.10 + vec3(0.010, 0.018, 0.04), inside * c.a * 0.9);
    col += c.rgb * edge * c.a * 0.9;
    col += c.rgb * inside * c.a * 0.03;
  }
  col *= uDim;
  float dc = length(vW - uCamPos);
  col = mix(col, vec3(0.006, 0.010, 0.022), 1.0 - exp(-dc * 0.0045));
  gl_FragColor = vec4(col, 1.0);
}`;
const DOME_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying float vY;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = position.y; gl_Position = projectionMatrix * mv; }`;
const DOME_FRAG = /* glsl */ `
precision highp float;
varying vec3 vN; varying vec3 vV; varying float vY;
uniform vec3 uColor; uniform float uAlpha; uniform float uTime;
void main() {
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
  float scan = 0.5 + 0.5 * sin(vY * 12.0 - uTime * 1.6);
  float a = uAlpha * (0.06 + 0.94 * f) + uAlpha * 0.05 * scan;
  gl_FragColor = vec4(uColor * a * 2.4, a);
}`;

export interface PacketDraw { p: Vec3; d: Vec3; len: number; size: number; col: string; k?: number }

export abstract class IsoCity extends Stage {
  three = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 400);
  camNow: CamPose = { pos: [0, 10, 20], look: [0, 0, 0], fov: 30 };
  /** world time of the 3D picture in this frame (the 30 fps grid, or the sub-frame's own time while the camera moves fast) */
  tw = 0;
  pav: Record<string, Pav> = {};
  domes: Record<string, { m: THREE.Mesh; mat: THREE.ShaderMaterial; ring: THREE.Mesh; ringHot: { mat: THREE.MeshBasicMaterial; base: THREE.Color } }> = {};
  mono: { g: THREE.Group; side: THREE.MeshLambertMaterial; name: string; x: number; h: number }[] = [];
  groundMat!: THREE.ShaderMaterial;
  slabRim: THREE.MeshBasicMaterial[] = [];
  dust!: THREE.Points;
  packetMesh!: THREE.InstancedMesh;
  private pktTmp = new THREE.Object3D();
  private pktCol = new THREE.Color();
  hostile!: THREE.Group;
  hostileMat!: THREE.MeshBasicMaterial;
  scaffold!: THREE.LineSegments;
  scaffoldMat!: THREE.LineBasicMaterial;
  ambient!: THREE.AmbientLight;
  keyL!: THREE.DirectionalLight;
  rimL!: THREE.DirectionalLight;
  hemi!: THREE.HemisphereLight;
  ms: THREE.WebGLRenderTarget | null = null;
  shot = -1;
  private camA = new THREE.PerspectiveCamera(30, W / H, 0.1, 400);
  private camB = new THREE.PerspectiveCamera(30, W / H, 0.1, 400);
  private speedKey = -1;
  private speedVal = 0;
  /** a camera move faster than this (px per frame on the plate) gets real motion blur on the 3D */
  movingPx = 7;
  /** global dim of the world (the catch beat darkens the city) */
  dim = 1;

  abstract camAt(t: number): CamPose;
  /** set every building / dome / packet / hostile state for world time t (called once per drawn 3D picture) */
  abstract worldState(t: number): void;

  override bg(_f: Frame, out: THREE.WebGLRenderTarget) { clearRT(this.ctx.renderer, out, LIN.ink); }

  build() {
    this.buildWorld();
    this.buildExtras();
    this.take_();
  }
  /** subclasses take their words here (called after the world is built) */
  take_() {}

  // ------------------------------------------------------------------ the world
  buildWorld() {
    const S = this.three;
    S.fog = new THREE.FogExp2(new THREE.Color('#060A14'), 0.0075);
    // lights: a cool key from the front left, a warm rim from the back right, a little ambient
    this.ambient = new THREE.AmbientLight(new THREE.Color('#6F86C8'), 0.9); S.add(this.ambient);
    this.hemi = new THREE.HemisphereLight(new THREE.Color('#7FA8FF'), new THREE.Color('#20112B'), 0.8); S.add(this.hemi);
    this.keyL = new THREE.DirectionalLight(new THREE.Color('#BFD4FF'), 2.6); this.keyL.position.set(-14, 22, 16); S.add(this.keyL);
    this.rimL = new THREE.DirectionalLight(new THREE.Color('#FF9C66'), 1.3); this.rimL.position.set(16, 8, -18); S.add(this.rimL);

    // the baseplate: a thick slab with a lit edge, the ground shader on top, a soft underglow
    const slab = new THREE.Mesh(new THREE.BoxGeometry(PX * 2 + 0.6, 1.6, PZ * 2 + 0.6), new THREE.MeshLambertMaterial({ color: new THREE.Color('#0A1226') }));
    slab.position.y = -0.82; S.add(slab);
    for (const [w, d, x, z] of [[PX * 2 + 0.6, 0.12, 0, PZ + 0.3], [PX * 2 + 0.6, 0.12, 0, -PZ - 0.3], [0.12, PZ * 2 + 0.6, PX + 0.3, 0], [0.12, PZ * 2 + 0.6, -PX - 0.3, 0]] as [number, number, number, number][]) {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(SIG).multiplyScalar(1.4) }); this.slabRim.push(m);
      const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), m); r.position.set(x, 0.0, z); S.add(r);
    }
    const pads = new Float32Array(13 * 4), padc = new Float32Array(13 * 4), roads = new Float32Array(14 * 4);
    PLOTS.forEach((p, i) => { pads.set([p.x, p.z, p.w / 2 + 0.55, p.d / 2 + 0.55], i * 4); const c = new THREE.Color(ACC[p.id]!); padc.set([c.r, c.g, c.b, 0], i * 4); });
    ROADS.forEach((r, i) => { if (i < 14) roads.set(r, i * 4); });
    const u4 = (a: Float32Array) => Array.from({ length: a.length / 4 }, (_, i) => new THREE.Vector4(a[i * 4]!, a[i * 4 + 1]!, a[i * 4 + 2]!, a[i * 4 + 3]!));
    this.groundMat = new THREE.ShaderMaterial({
      vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG,
      uniforms: { uPads: { value: u4(pads) }, uPadCol: { value: u4(padc) }, uRoads: { value: u4(roads) }, uReveal: { value: 0 }, uDim: { value: 1 }, uTime: { value: 0 }, uCamPos: { value: new THREE.Vector3() } },
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(PX * 2, PZ * 2, 1, 1), this.groundMat); ground.rotation.x = -Math.PI / 2; ground.position.y = 0.002; S.add(ground);
    const gc = document.createElement('canvas'); gc.width = 512; gc.height = 512;
    const g2 = gc.getContext('2d')!; const gg = g2.createRadialGradient(256, 256, 10, 256, 256, 256);
    gg.addColorStop(0, 'rgba(70,150,255,0.55)'); gg.addColorStop(0.45, 'rgba(40,80,200,0.18)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
    g2.fillStyle = gg; g2.fillRect(0, 0, 512, 512);
    const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
    const under = new THREE.Mesh(new THREE.PlaneGeometry(110, 74), new THREE.MeshBasicMaterial({ map: gt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
    under.rotation.x = -Math.PI / 2; under.position.y = -2.6; S.add(under);

    // the pavilions (hidden until the plate raises them), their sandbox domes
    for (const spec of PLOTS) {
      const P = buildPavilion(spec);
      P.body.scale.set(1, 0.001, 1); P.root.visible = false;
      S.add(P.root); this.pav[spec.id] = P;
      if (spec.id !== 'hub' && spec.id !== 'ui') this.addDome(P);
    }
    // the three engines of the hook
    for (const [x, h, w, nm, seed, hex] of [[-10.5, 11, 3.6, 'CHROMIUM', 3, '#7FD4FF'], [0, 11, 3.6, 'GECKO', 5, '#FFB347'], [10.5, 11, 3.6, 'WEBKIT', 7, '#B488FF']] as [number, number, number, string, number, string][]) {
      const m = buildMonolith(x, -12.5, w, h, seed, hex); S.add(m.g); this.mono.push({ g: m.g, side: m.side, name: nm, x, h });
    }
  }

  addDome(P: Pav) {
    const R = P.domeR;
    const mat = new THREE.ShaderMaterial({
      vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(MINT) }, uAlpha: { value: 0 }, uTime: { value: 0 } },
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 16, 0, TAU, 0, Math.PI / 2), mat);
    m.scale.set(R, R * 0.9, R); m.position.set(P.spec.x, 0, P.spec.z); m.visible = false; m.renderOrder = 4; this.three.add(m);
    const rm = new THREE.MeshBasicMaterial({ color: new THREE.Color(MINT).multiplyScalar(2.2), transparent: true, opacity: 0, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 6, 64), rm); ring.rotation.x = Math.PI / 2; ring.position.set(P.spec.x, 0.06, P.spec.z); ring.visible = false; this.three.add(ring);
    this.domes[P.spec.id] = { m, mat, ring, ringHot: { mat: rm, base: new THREE.Color(MINT) } };
  }

  buildExtras() {
    const S = this.three;
    // light streaks (messages): one instanced box each, drawn with a bright flat colour so the bloom catches them
    this.packetMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 96);
    this.packetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.packetMesh.frustumCulled = false; this.packetMesh.count = 0;
    this.packetMesh.setColorAt(0, new THREE.Color(1, 1, 1));
    S.add(this.packetMesh);
    // the hostile page: a red core with spikes (a mark of "a page that took a renderer over")
    this.hostile = new THREE.Group();
    this.hostileMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(2.2) });
    this.hostile.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), this.hostileMat));
    for (let i = 0; i < 10; i++) {
      const a = hash(i, 1) * TAU, b = (hash(i, 2) - 0.5) * 2.2;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 6), this.hostileMat);
      sp.position.set(Math.cos(a) * Math.cos(b) * 0.55, Math.sin(b) * 0.55, Math.sin(a) * Math.cos(b) * 0.55);
      sp.lookAt(sp.position.clone().multiplyScalar(2)); sp.rotateX(Math.PI / 2);
      this.hostile.add(sp);
    }
    this.hostile.visible = false; S.add(this.hostile);
    // the scaffold used while a crashed building is rebuilt
    this.scaffoldMat = new THREE.LineBasicMaterial({ color: new THREE.Color(SIG).multiplyScalar(2.0), transparent: true, opacity: 0 });
    this.scaffold = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), this.scaffoldMat);
    this.scaffold.visible = false; S.add(this.scaffold);
    // a little dust in the air
    const n = 300, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (hash(i, 1) - 0.5) * 60; pos[i * 3 + 1] = 0.5 + hash(i, 2) * 14; pos[i * 3 + 2] = (hash(i, 3) - 0.5) * 40; seed[i] = hash(i, 4); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const dm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: H }, uCol: { value: new THREE.Color('#7FB4FF') } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uScale; attribute float aSeed; varying float vA;
        void main() {
          vec3 p = position; p.x += sin(uTime * 0.11 + aSeed * 40.0) * 1.2; p.z += cos(uTime * 0.09 + aSeed * 30.0) * 1.2; p.y += sin(uTime * 0.15 + aSeed * 20.0) * 0.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z;
          gl_PointSize = max(1.4, (0.02 + 0.04 * aSeed) * uScale * 1.5 / max(d, 0.5));
          vA = (0.25 + 0.75 * aSeed) * smoothstep(1.0, 6.0, d) * exp(-d * 0.02);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol; varying float vA;
        void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(uCol * a * vA * 1.1, a * vA); }`,
    });
    this.dust = new THREE.Points(g, dm); this.dust.frustumCulled = false; this.dust.renderOrder = 6; S.add(this.dust);
  }

  // ------------------------------------------------------------------ per-frame helpers for the plate
  setPav(id: string, o: { rise?: number; lit?: number; hot?: number; pad?: number }) {
    const P = this.pav[id]!;
    if (o.rise !== undefined) {
      const r = o.rise; P.root.visible = r > 0.001;
      P.body.scale.set(1, Math.max(0.001, r), 1);
    }
    if (o.lit !== undefined) for (const m of P.glow) m.emissiveIntensity = o.lit;
    if (o.hot !== undefined) for (const h of P.hot) h.mat.color.copy(h.base).multiplyScalar(h.k * o.hot);
    if (o.pad !== undefined) {
      const i = PLOTS.findIndex((p) => p.id === id);
      const v = (this.groundMat.uniforms.uPadCol!.value as THREE.Vector4[])[i]!; v.w = o.pad;
    }
  }
  setDome(id: string, a: number, hot = 1) {
    const d = this.domes[id]; if (!d) return;
    d.m.visible = a > 0.002; d.ring.visible = a > 0.002;
    d.mat.uniforms.uAlpha!.value = a;
    d.ringHot.mat.opacity = Math.min(1, a * 3.2); d.ringHot.mat.color.copy(d.ringHot.base).multiplyScalar(2.2 * hot);
  }
  /** the motion of the spinning and bobbing parts at time t */
  animatePavs(t: number) {
    for (const P of Object.values(this.pav)) {
      if (!P.root.visible) continue;
      for (const s of P.spin) { const a = s.phase + t * s.speed; if (s.axis === 'y') s.o.rotation.y = a; else if (s.axis === 'x') s.o.rotation.x = a; else s.o.rotation.z = a; }
      for (const b of P.bob) b.o.position.y = b.y0 + Math.sin(t * b.speed + b.phase) * b.amp;
    }
  }
  setPackets(items: PacketDraw[]) {
    const n = Math.min(items.length, 96), tmp = this.pktTmp, c = this.pktCol;
    for (let i = 0; i < n; i++) {
      const it = items[i]!;
      tmp.position.set(it.p[0], it.p[1], it.p[2]);
      tmp.rotation.set(0, Math.atan2(it.d[0], it.d[2]), 0);
      tmp.scale.set(it.size, it.size, it.len);
      tmp.updateMatrix(); this.packetMesh.setMatrixAt(i, tmp.matrix);
      c.set(it.col).multiplyScalar(it.k ?? 2.6); this.packetMesh.setColorAt(i, c);
    }
    this.packetMesh.count = n;
    this.packetMesh.instanceMatrix.needsUpdate = true;
    if (this.packetMesh.instanceColor) this.packetMesh.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------------ camera and frame
  poseCam(cam: THREE.PerspectiveCamera, t: number): CamPose {
    const c = this.camAt(t);
    // a slow handheld drift that scales with the distance (0.011 of it, a period of ~11 s: about 0.2 px per frame, far below the 7 px/frame limit that switches the 3D to per-sub-frame drawing)
    const sw = (k: number) => noise1(t * 0.09 + k * 9.1, k);
    const dist = Math.hypot(c.pos[0] - c.look[0], c.pos[1] - c.look[1], c.pos[2] - c.look[2]), A = 0.011 * dist;
    cam.fov = c.fov ?? 30;
    cam.position.set(c.pos[0] + A * sw(1), c.pos[1] + 0.6 * A * sw(2), c.pos[2] + A * sw(3));
    const roll = (c.roll ?? 0) + 0.003 * sw(4);
    cam.up.set(Math.sin(roll), Math.cos(roll), 0);
    cam.lookAt(c.look[0] + 0.4 * A * sw(5), c.look[1] + 0.3 * A * sw(6), c.look[2] + 0.4 * A * sw(7));
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    return c;
  }
  /** median speed (px per frame) of points on the plate at frame `key` of the 30 fps grid */
  camSpeed(key: number) {
    if (key === this.speedKey) return this.speedVal;
    this.poseCam(this.camA, key / 30); this.poseCam(this.camB, (key + 1) / 30);
    const sp: number[] = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const p = new THREE.Vector3((i - 2) * 8, 1.5, (j - 1) * 5);
      const a = p.clone().project(this.camA), b = p.clone().project(this.camB);
      if (Math.abs(a.x) < 1.1 && Math.abs(a.y) < 1.1 && a.z < 1 && b.z < 1) sp.push(Math.hypot((a.x - b.x) * W / 2, (a.y - b.y) * H / 2));
    }
    sp.sort((x, y) => x - y);
    this.speedKey = key; this.speedVal = sp.length ? sp[sp.length >> 1]! : 0;
    return this.speedVal;
  }
  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const key = Math.round(f.t * 30);
    const moving = this.camSpeed(key) > this.movingPx;
    const t = moving ? f.t : key / 30;
    this.tw = t;
    this.camNow = this.poseCam(this.cam, t);
    const r = this.ctx.renderer;
    if (!this.ms) this.ms = makeRT(W, H, { samples: 4 });
    if (moving || key !== this.shot) {
      this.shot = moving ? -1 : key;
      this.groundMat.uniforms.uTime!.value = t; (this.groundMat.uniforms.uCamPos!.value as THREE.Vector3).copy(this.cam.position);
      for (const d of Object.values(this.domes)) d.mat.uniforms.uTime!.value = t;
      (this.dust.material as THREE.ShaderMaterial).uniforms.uTime!.value = t;
      this.worldState(t);
      this.animatePavs(t);
      clearRT(r, this.ms, LIN.ink, 1);
      r.setRenderTarget(this.ms);
      r.render(this.three, this.cam);
    }
    this.ctx.comp.draw(r, this.ms.texture, out, { mode: 'replace', opacity: 1, premult: false });
  }
  /** world point to screen px (logical W x H); vis < 0 = behind the camera */
  proj(x: number, y: number, z: number): { x: number; y: number; vis: number; d: number } {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.cam.matrixWorldInverse);
    const d = -v.z;
    v.applyMatrix4(this.cam.projectionMatrix);
    return { x: (v.x * 0.5 + 0.5) * W, y: (1 - (v.y * 0.5 + 0.5)) * H, vis: d > 0.05 ? 1 : -1, d };
  }
  anchorOf(id: string, dy = 0) { const P = this.pav[id]!; return this.proj(P.anchor.x, P.anchor.y + dy, P.anchor.z); }

  override post(_f: Frame): PostOverrides { return { bloom: 0.8, bloomThreshold: 0.8, vignette: 0.42, grain: 0.035, halation: 0.18, ca: 0.9 }; }
}
export type { PlotSpec };
