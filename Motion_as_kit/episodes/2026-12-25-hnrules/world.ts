// The desk: paper sheets (canvas textures: print + invisible ink), a UV torch that sweeps them, and a camera that flies
// between them. Pure functions of time.
import * as THREE from 'three';
import { clamp, ease, lerp } from '@engine/util';
import * as S from '@ep/sheets';

const V = /* glsl */ `
varying vec2 vUv; varying vec2 vW;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xy;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

// shared light: a warm room lamp or, when the lamp is off, a UV torch. The invisible ink only shows under the torch.
const LIGHT = /* glsl */ `
uniform vec2 uSpot; uniform float uR; uniform float uUV; uniform float uSplit; uniform float uXmas;
float uvAmount(vec2 p) { return uSplit > -500.0 ? smoothstep(uSplit - 0.08, uSplit + 0.08, p.x) : uUV; }
float beam(vec2 p) { return 1.0 - smoothstep(uR * 0.6, uR, length((p - uSpot) * vec2(1.0, 1.12))); }
`;

const F_SHEET = /* glsl */ `
uniform sampler2D uBase; uniform sampler2D uInk; uniform float uAspect; uniform float uCorner; uniform float uFade; uniform float uDim;
varying vec2 vUv; varying vec2 vW;
${LIGHT}
void main() {
  // rounded corners
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0); vec2 d = abs(q) - (vec2(uAspect, 1.0) * 0.5 - uCorner);
  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uCorner;
  float a = 1.0 - smoothstep(-0.004, 0.0015, sd);
  if (a <= 0.0) discard;
  vec4 b = texture2D(uBase, vUv);
  vec4 k = texture2D(uInk, vUv);
  float uvk = uvAmount(vW), bm = beam(vW);
  vec3 warm = b.rgb * (vec3(1.0, 0.95, 0.88) * (0.93 + 0.07 * beam(vW)));
  warm = mix(warm, warm * vec3(1.04, 0.93, 0.86) + vec3(0.012, 0.004, 0.0), uXmas);
  vec3 dark = b.rgb * vec3(0.1, 0.085, 0.2);
  vec3 lit = b.rgb * vec3(0.54, 0.47, 0.86) + vec3(0.014, 0.004, 0.05);
  vec3 col = mix(warm, mix(dark, lit, bm), uvk);
  float reveal = clamp(bm * 1.25, 0.0, 1.0) * uvk;
  col = mix(col, k.rgb * 1.08, k.a * reveal);
  float ring = smoothstep(uR * 1.02, uR * 0.82, length((vW - uSpot) * vec2(1.0, 1.12))) * smoothstep(uR * 0.55, uR * 0.9, length((vW - uSpot) * vec2(1.0, 1.12)));
  col += vec3(0.16, 0.07, 0.42) * 0.22 * ring * uvk;
  gl_FragColor = vec4(col * (1.0 - uDim), a * uFade);
}`;

const F_DESK = /* glsl */ `
varying vec2 vUv; varying vec2 vW;
${LIGHT}
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vW;
  float grain = n(vec2(p.x * 0.35, p.y * 9.0)) * 0.6 + n(vec2(p.x * 1.4, p.y * 23.0)) * 0.4;
  float plank = step(0.985, fract(p.y / 3.1));
  vec3 wood = mix(vec3(0.030, 0.016, 0.040), vec3(0.060, 0.030, 0.058), grain) * (1.0 - plank * 0.55);
  float uvk = uvAmount(p), bm = beam(p);
  float lamp = 1.0 - smoothstep(2.0, 16.0, length(p - uSpot - vec2(-4.0, 3.0)));
  vec3 warm = wood * (0.95 + 1.25 * lamp) + vec3(0.012, 0.006, 0.0) * lamp;
  warm = mix(warm, warm * vec3(1.45, 0.55, 0.5) + vec3(0.004, 0.02, 0.008) * lamp, uXmas);
  vec3 uv = wood * 0.35 + vec3(0.028, 0.006, 0.09) * bm + wood * bm * 0.55;
  gl_FragColor = vec4(mix(warm, uv, uvk), 1.0);
}`;

const F_SHADOW = /* glsl */ `
uniform vec2 uHalf; uniform float uPad; uniform float uAlpha;
varying vec2 vUv; varying vec2 vW;
void main() {
  vec2 q = (vUv - 0.5) * (uHalf + uPad) * 2.0; vec2 d = abs(q) - uHalf + 0.25;
  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.25;
  gl_FragColor = vec4(0.0, 0.0, 0.0, uAlpha * (1.0 - smoothstep(-0.35, uPad * 0.85, sd)));
}`;

const F_CONE = /* glsl */ `
uniform float uA; varying vec2 vUv; varying vec2 vW;
void main() { float a = pow(vUv.y, 1.6) * uA; gl_FragColor = vec4(vec3(0.34, 0.16, 0.95) * a, a); }`;

export interface SheetObj { mesh: THREE.Mesh; shadow: THREE.Mesh; base: HTMLCanvasElement; ink: HTMLCanvasElement; bt: THREE.CanvasTexture; it: THREE.CanvasTexture; key: string; ikey: string; group: THREE.Group; w: number; h: number }

export const PLACE = {
  front: { x: 0, y: 0, w: 12.8, h: 7.9, px: [2560, 1580], rz: 0 },
  slip: { x: -1.3, y: 1.15, w: 7.2, h: 2.48, px: [1800, 620], rz: -0.025 },
  thread: { x: 15.6, y: 0, w: 11, h: 7.0, px: [2200, 1400], rz: 0.012 },
  repo: { x: 0.3, y: -9.3, w: 8, h: 5.2, px: [1600, 1040], rz: -0.018 },
  pool: { x: 7.3, y: -0.45, w: 4.6, h: 5.44, px: [1100, 1300], rz: 0.045 },
  karma: { x: 0, y: 9.7, w: 9, h: 6, px: [1800, 1200], rz: -0.012 },
  clocks: { x: 10.8, y: 9.7, w: 9, h: 6, px: [1800, 1200], rz: 0.015 },
  official: { x: 11.6, y: -9.6, w: 10, h: 5.5, px: [2000, 1100], rz: 0.008 },
} as const;
export type SheetName = keyof typeof PLACE;

export class World {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 200);
  sheets = {} as Record<SheetName, SheetObj>;
  light = { uSpot: { value: new THREE.Vector2(0, 0) }, uR: { value: 20 }, uUV: { value: 0 }, uSplit: { value: -1000 }, uXmas: { value: 0 } };
  torch = new THREE.Group();
  private cone!: THREE.Mesh;
  private coneA = { value: 0.3 };
  private lens!: THREE.Mesh;
  bgs = {} as Record<SheetName, HTMLCanvasElement>;

  constructor() {
    const tex = (cv: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      return t;
    };
    let z = 0;
    for (const name of Object.keys(PLACE) as SheetName[]) {
      const P = PLACE[name];
      const [pw, ph] = P.px;
      const base = document.createElement('canvas'); base.width = pw; base.height = ph;
      const ink = document.createElement('canvas'); ink.width = pw; ink.height = ph;
      this.bgs[name] = S.paper(pw, ph, pw + ph, name === 'slip' ? '#FBF8F0' : S.PAPER);
      const bt = tex(base), it = tex(ink);
      const mat = new THREE.ShaderMaterial({
        vertexShader: V, fragmentShader: F_SHEET, transparent: true,
        uniforms: { ...this.light, uBase: { value: bt }, uInk: { value: it }, uAspect: { value: P.w / P.h }, uCorner: { value: 0.012 }, uFade: { value: 1 }, uDim: { value: 0 } },
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(P.w, P.h), mat);
      const pad = name === 'slip' ? 0.4 : 0.55;
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(P.w + pad * 2, P.h + pad * 2), new THREE.ShaderMaterial({
        vertexShader: V, fragmentShader: F_SHADOW, transparent: true, depthWrite: false,
        uniforms: { uHalf: { value: new THREE.Vector2(P.w / 2, P.h / 2) }, uPad: { value: pad }, uAlpha: { value: name === 'slip' ? 0.65 : 0.55 } },
      }));
      shadow.position.set(0.16, -0.24, -0.012);
      const group = new THREE.Group();
      group.add(shadow, mesh);
      z += 0.004;
      group.position.set(P.x, P.y, name === 'slip' ? 0.09 : name === 'pool' ? 0.22 : z);
      group.rotation.z = P.rz;
      this.scene.add(group);
      this.sheets[name] = { mesh, shadow, base, ink, bt, it, key: '', ikey: '', group, w: P.w, h: P.h };
    }
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F_DESK, uniforms: { ...this.light } }));
    desk.position.set(7, 0, -0.06);
    this.scene.add(desk);
    this.buildTorch();
    this.scene.add(new THREE.AmbientLight(0xbba8ff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-3, 5, 8); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9b6bff, 1.4); rim.position.set(6, -2, 3); this.scene.add(rim);
  }

  /** darken one sheet so something above it is the focus */
  dim(name: SheetName, k: number) { (this.sheets[name].mesh.material as THREE.ShaderMaterial).uniforms.uDim!.value = k; }

  /** fade a sheet and its shadow (instead of whipping it off the desk) */
  fade(name: SheetName, a: number) {
    const s = this.sheets[name];
    (s.mesh.material as THREE.ShaderMaterial).uniforms.uFade!.value = a;
    const sm = s.shadow.material as THREE.ShaderMaterial;
    sm.uniforms.uAlpha!.value = (name === 'slip' ? 0.65 : 0.55) * a;
    s.group.visible = a > 0.005;
  }

  /** a UV torch: knurled metal body, wider head, glowing lens and a faint cone */
  private buildTorch() {
    const metal = new THREE.MeshStandardMaterial({ color: new THREE.Color('#3b3550'), metalness: 0.85, roughness: 0.32 });
    const band = new THREE.MeshStandardMaterial({ color: new THREE.Color('#8f7cff'), metalness: 0.6, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 2.1, 28), metal);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.36, 0.55, 28), metal);
    head.position.y = 1.3;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.515, 0.515, 0.08, 28), band);
    ring.position.y = 1.52;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 28), band);
    tail.position.y = -1.1;
    this.lens = new THREE.Mesh(new THREE.CircleGeometry(0.43, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.7, 2.4), side: THREE.DoubleSide }));
    this.lens.position.y = 1.575; this.lens.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.018, 8, 36), metal);
      g.rotation.x = Math.PI / 2; g.position.y = -0.55 + i * 0.12;
      this.torch.add(g);
    }
    this.torch.add(body, head, ring, tail, this.lens);
    // the cone: unit height along +y from the lens, scaled each frame to reach the spot
    const cg = new THREE.CylinderGeometry(1, 0.06, 1, 40, 1, true);
    cg.translate(0, 0.5, 0);
    const uvs = cg.getAttribute('uv') as THREE.BufferAttribute, pos = cg.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < uvs.count; i++) uvs.setY(i, 1 - pos.getY(i));
    this.cone = new THREE.Mesh(cg, new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: F_CONE, uniforms: { uA: this.coneA }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.scene.add(this.torch, this.cone);
  }

  /** hold the torch above and beside the spot, pointing at it; alpha 0 hides it */
  aimTorch(spot: [number, number], off: [number, number, number], a: number, spread: number) {
    this.torch.visible = a > 0.01; this.cone.visible = a > 0.01;
    if (a <= 0.01) return;
    const from = new THREE.Vector3(spot[0] + off[0], spot[1] + off[1], off[2]);
    const to = new THREE.Vector3(spot[0], spot[1], 0);
    const dir = to.clone().sub(from);
    const len = dir.length();
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.torch.position.copy(from); this.torch.quaternion.copy(q);
    const tip = from.clone().addScaledVector(dir, 1.6);
    this.cone.position.copy(tip); this.cone.quaternion.copy(q);
    this.cone.scale.set(spread * 0.55, len - 1.6, spread * 0.55);
    this.coneA.value = 0.16 * a;
  }

  /** redraw a sheet's print / ink canvas when its key changes */
  paint(name: SheetName, key: string, ikey: string, base: (c: CanvasRenderingContext2D) => void, ink: (c: CanvasRenderingContext2D) => void) {
    const s = this.sheets[name];
    if (s.key !== key) { base(s.base.getContext('2d')!); s.bt.needsUpdate = true; s.key = key; }
    if (s.ikey !== ikey) { ink(s.ink.getContext('2d')!); s.it.needsUpdate = true; s.ikey = ikey; }
  }

  /** look at (x, y) on the desk so that `wv` world units span the frame's width, tilted by `tilt` and rolled by `roll` */
  look(x: number, y: number, wv: number, tilt: number, roll: number) {
    const d = wv / (16 / 9) / 2 / Math.tan((15 * Math.PI) / 180);
    this.camera.position.set(x, y - d * Math.sin(tilt), d * Math.cos(tilt));
    this.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    this.camera.lookAt(x, y, 0);
    this.camera.updateMatrixWorld();
  }

  project(x: number, y: number, z = 0): [number, number] {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return [(v.x + 1) * 960, (1 - v.y) * 540];
  }
}

/** camera segments: [start time, x, y, width, tilt, roll, flight seconds before the start] */
export type Shot = [number, number, number, number, number, number, number];

export function camAt(shots: Shot[], t: number, dur: number): [number, number, number, number, number] {
  let i = 0;
  while (i + 1 < shots.length && t >= shots[i + 1]![0] - shots[i + 1]![6] / 2) i++;
  const hold = (k: number, tt: number): [number, number, number, number, number] => {
    const [a, x, y, w, tilt, roll] = shots[k]!;
    const b = k + 1 < shots.length ? shots[k + 1]![0] : dur;
    // a slow push that never stops
    const u = clamp((tt - a) / Math.max(1, b - a));
    return [x + 0.12 * Math.sin(tt * 0.6 + k), y + 0.06 * Math.sin(tt * 0.47 + 2 * k), w * (1.02 - 0.05 * u), tilt, roll + 0.004 * Math.sin(tt * 0.31 + k)];
  };
  const cur = hold(i, t);
  const [a, , , , , , f] = shots[i]!;
  if (i === 0 || t >= a + f / 2) return cur;
  // sine ease: the lowest peak speed, so a flight does not step under motion blur
  const k = 0.5 - 0.5 * Math.cos(Math.PI * clamp((t - (a - f / 2)) / f));
  const prev = hold(i - 1, t);
  const dist = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
  const lift = Math.sin(Math.PI * k) * Math.min(5, dist * 0.22);
  return [lerp(prev[0], cur[0], k), lerp(prev[1], cur[1], k), lerp(prev[2], cur[2], k) + lift, lerp(prev[3], cur[3], k), lerp(prev[4], cur[4], k)];
}
