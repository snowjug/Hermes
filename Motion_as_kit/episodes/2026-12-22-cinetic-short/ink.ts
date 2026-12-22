// Ink for the Cinetic pair: a splash built once from noise (when the ink arrives, its shade, its colour class) and drawn by a tiny
// shader, so it can grow, change colour with a wave that travels through the print, and sit in a 3D camera for parallax.
// Recreated from the look of Cinetic's Jump example (examples/jump: "Cobalt" blue with tangerine drops, "Coral" red with violet
// drops, "Lagoon" turquoise with pink drops): an ILLUSTRATION, not the project's pixels.
import * as THREE from 'three';
import { clamp, hash, mulberry32, noise2, TAU } from '@engine/util';

export interface Ink { main: [string, string, string, string]; accent: [string, string, string, string] }
export const INKS: Record<'cobalt' | 'coral' | 'lagoon', Ink> = {
  cobalt: { main: ['#06135A', '#0A31C2', '#1D6BFF', '#A6E1FF'], accent: ['#B93806', '#FF5F0A', '#FF9A3D', '#FFE2B8'] },
  coral: { main: ['#4E0716', '#B01221', '#EE4326', '#FFC0A8'], accent: ['#250D57', '#5521B5', '#8462FF', '#E0D4FF'] },
  lagoon: { main: ['#02302B', '#056456', '#10A58A', '#BFF7E8'], accent: ['#730737', '#D51862', '#FF5C9A', '#FFD3E4'] },
};
export type InkName = keyof typeof INKS;
/** the mid tone of an ink (for type, pills and underlines) */
export const INK_MID: Record<InkName, string> = { cobalt: '#1546D8', coral: '#E0342A', lagoon: '#0C8E79' };

export interface SplashOpts { w: number; h: number; seed: number; rx: number; ry: number; fingers?: number; drops?: number; specks?: number }
export interface Splash { tex: THREE.DataTexture; w: number; h: number }

/** A value-noise grid sampled every `step` px and read back bilinearly (much cheaper than noise per pixel). */
function grid(w: number, h: number, step: number, f: (x: number, y: number) => number) {
  const gw = Math.ceil(w / step) + 2, gh = Math.ceil(h / step) + 2, g = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = f(i * step, j * step);
  return (x: number, y: number) => {
    const fx = x / step, fy = y / step, i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
    const a = g[j * gw + i]!, b = g[j * gw + i + 1]!, c = g[(j + 1) * gw + i]!, d = g[(j + 1) * gw + i + 1]!;
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  };
}

/** radius (in ellipse units) of the splash edge for every angle: a core plus pointed fingers */
function edge(rnd: () => number, base: number, n: number, lmin: number, lmax: number, seed: number) {
  const N = 4096, lut = new Float32Array(N);
  const fing: { a: number; L: number; w: number; e: number }[] = [];
  for (let i = 0; i < n; i++) {
    let a = rnd() * TAU - Math.PI;
    if (rnd() < 0.55) a = (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 1.5;
    const long = rnd() < 0.14;
    fing.push({ a, L: (long ? lmax : lmin + (lmax - lmin) * 0.55 * rnd()) * (0.75 + 0.5 * rnd()), w: long ? 0.014 + 0.022 * rnd() : 0.018 + 0.075 * rnd(), e: long ? 0.6 + 0.6 * rnd() : 1.1 + 1.6 * rnd() });
  }
  for (let i = 0; i < N; i++) {
    const th = (i / N) * TAU - Math.PI;
    let r = base + 0.07 * noise2(th * 5.3, 0.7, seed) + 0.045 * noise2(th * 17.1, 1.9, seed) + 0.025 * noise2(th * 47, 3.1, seed);
    let reach = 0, extra = 0;
    for (const f of fing) {
      const d = Math.abs(((((th - f.a + Math.PI) % TAU) + TAU) % TAU) - Math.PI);
      if (d < f.w * 2.4) { const v = f.L * Math.pow(Math.max(0, 1 - d / (f.w * 2.4)), f.e + 1.2); extra += v; if (v > reach) reach = v; }
    }
    lut[i] = r + reach + 0.18 * (extra - reach);
  }
  return lut;
}

export function buildSplash(o: SplashOpts): Splash {
  const { w, h, seed } = o, cx = w / 2, cy = h / 2, rx = o.rx, ry = o.ry;
  const rnd = mulberry32(seed * 7919 + 13);
  const front = edge(rnd, 0.92, o.fingers ?? 34, 0.12, 0.85, seed);
  const back = edge(rnd, 0.9, Math.round((o.fingers ?? 34) * 0.7), 0.35, 1.05, seed + 41);
  // keep every finger inside the texture (a clipped finger prints as a straight cut once the splash is drawn small): compress, tips stay pointed
  for (const [lut, base] of [[front, 0.92], [back, 0.9]] as const) {
    for (let i = 0; i < lut.length; i++) {
      const th = (i / lut.length) * TAU - Math.PI;
      const lim = Math.min((w / 2 - 44) / (rx * Math.max(0.05, Math.abs(Math.cos(th)))), (h / 2 - 44) / (ry * Math.max(0.05, Math.abs(Math.sin(th)))));
      const v = lut[i]!;
      if (v > base && lim > base) lut[i] = base + (lim - base) * Math.tanh((v - base) / (lim - base));
    }
  }
  const wx = grid(w, h, 4, (x, y) => 15 * noise2(x / 74, y / 74, seed + 3) + 5 * noise2(x / 19, y / 19, seed + 5));
  const wy = grid(w, h, 4, (x, y) => 15 * noise2(x / 74, y / 74, seed + 11) + 5 * noise2(x / 19, y / 19, seed + 13));
  const data = new Uint8Array(w * h * 4);
  const N = front.length;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = i + wx(i, j), y = j + wy(i, j);
      const u = (x - cx) / rx, v = (y - cy) / ry;
      const r = Math.sqrt(u * u + v * v);
      if (r > 2.6) continue;
      const th = Math.atan2(v, u);
      const k = (((th + Math.PI) / TAU) * N) | 0, idx = k >= N ? N - 1 : k < 0 ? 0 : k;
      const c = Math.cos(th), s = Math.sin(th), scale = Math.sqrt(rx * rx * c * c + ry * ry * s * s);
      const Rf = front[idx]!, Rb = back[idx]!;
      const af = clamp(((Rf - r) * scale) / 1.6 + 0.5), ab = clamp(((Rb - r) * scale) / 1.6 + 0.5);
      if (af <= 0 && ab <= 0) continue;
      const main = af >= 0.5 || ab <= af;
      const R = main ? Rf : Rb;
      const st = noise2(th * 23, r * 2.3, seed + 17) + 0.55 * noise2(th * 71, r * 4.1, seed + 19);
      const shade = clamp(0.36 + 0.34 * st + 0.42 * (r / Math.max(0.2, R) - 0.45));
      const arr = clamp(r / 2.05 + 0.05 * st + (main ? 0 : 0.03));
      const p = (j * w + i) * 4;
      data[p] = Math.round(arr * 255);
      data[p + 1] = Math.round(shade * 255);
      data[p + 2] = main ? 0 : 255;
      data[p + 3] = Math.round((main ? af : ab) * 255);
    }
  }
  // drops flung past the fingers, elongated along the throw, plus fine specks
  const dot = (px: number, py: number, rad: number, ang: number, el: number, cls: number, arr: number, shade: number) => {
    const R = Math.ceil(rad * el + 2), ca = Math.cos(ang), sa = Math.sin(ang);
    for (let j = Math.max(0, Math.floor(py - R)); j < Math.min(h, Math.ceil(py + R)); j++) {
      for (let i = Math.max(0, Math.floor(px - R)); i < Math.min(w, Math.ceil(px + R)); i++) {
        const dx = i - px, dy = j - py, a = dx * ca + dy * sa, b = -dx * sa + dy * ca;
        const q = Math.sqrt((a / el) * (a / el) + b * b);
        const cov = clamp((rad - q) / 1.4 + 0.5);
        if (cov <= 0) continue;
        const p = (j * w + i) * 4;
        if (cov * 255 <= data[p + 3]!) continue;
        data[p] = Math.round(arr * 255); data[p + 1] = Math.round(shade * 255); data[p + 2] = cls ? 255 : 0; data[p + 3] = Math.round(cov * 255);
      }
    }
  };
  for (let d = 0; d < (o.drops ?? 150); d++) {
    let th = rnd() * TAU - Math.PI;
    if (rnd() < 0.6) th = (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 1.8;
    const idx = Math.min(N - 1, Math.max(0, (((th + Math.PI) / TAU) * N) | 0));
    const base = Math.max(front[idx]!, back[idx]!);
    const r0 = base * (0.9 + 0.1 * rnd()) + 0.04 + rnd() * rnd() * 0.75;
    const px = cx + Math.cos(th) * r0 * rx, py = cy + Math.sin(th) * r0 * ry;
    if (px < 4 || px > w - 4 || py < 4 || py > h - 4) continue;
    const rad = 1.6 + rnd() ** 3 * 13;
    const ang = Math.atan2(Math.sin(th) * ry, Math.cos(th) * rx);
    dot(px, py, rad, ang, 1 + rnd() * 2.4, rnd() < 0.55 ? 1 : 0, clamp(r0 / 2.05 + 0.08), 0.25 + 0.6 * rnd());
  }
  for (let d = 0; d < (o.specks ?? 420); d++) {
    const th = rnd() * TAU, r0 = 1.1 + rnd() * 1.1;
    const px = cx + Math.cos(th) * r0 * rx * (0.9 + 0.3 * rnd()), py = cy + Math.sin(th) * r0 * ry * (0.9 + 0.3 * rnd());
    if (px < 2 || px > w - 2 || py < 2 || py > h - 2) continue;
    dot(px, py, 0.6 + rnd() * 1.3, 0, 1, rnd() < 0.45 ? 1 : 0, clamp(0.55 + 0.4 * rnd()), 0.3 + 0.4 * rnd());
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return { tex, w, h };
}

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */ `
uniform sampler2D map;
uniform float prog, wave, alpha, rimK;
uniform vec2 aspect;
uniform vec3 pa[8];
uniform vec3 pb[8];
varying vec2 vUv;
vec3 ramp4(vec3 c0, vec3 c1, vec3 c2, vec3 c3, float s) {
  float x = clamp(s, 0.0, 1.0) * 3.0;
  return x < 1.0 ? mix(c0, c1, x) : (x < 2.0 ? mix(c1, c2, x - 1.0) : mix(c2, c3, x - 2.0));
}
void main() {
  vec4 d = texture2D(map, vUv);
  float a = d.a * clamp((prog - d.r) * 46.0 + 0.5, 0.0, 1.0) * alpha;
  if (a < 0.003) discard;
  bool acc = d.b > 0.5;
  vec3 col = acc ? ramp4(pa[4], pa[5], pa[6], pa[7], d.g) : ramp4(pa[0], pa[1], pa[2], pa[3], d.g);
  if (wave > 0.0) {
    vec3 cb = acc ? ramp4(pb[4], pb[5], pb[6], pb[7], d.g) : ramp4(pb[0], pb[1], pb[2], pb[3], d.g);
    float dist = length((vUv - 0.5) * aspect) + (d.g - 0.5) * 0.06;
    col = mix(col, cb, clamp((wave - dist) * 55.0 + 0.5, 0.0, 1.0));
    float rim = exp(-pow((dist - wave) / 0.016, 2.0));
    col += vec3(0.55, 0.55, 0.55) * rim * rimK * step(wave, 1.25);
  }
  gl_FragColor = vec4(col * a, a);
}`;

const palVec = (ink: Ink) => [...ink.main, ...ink.accent].map((h) => new THREE.Color(h)).map((c) => new THREE.Vector3(c.r, c.g, c.b));

export class InkMesh {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private names: [InkName, InkName];
  constructor(public splash: Splash, a: InkName = 'cobalt', b: InkName = 'coral', size = 1) {
    this.names = [a, b];
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, depthTest: false,
      uniforms: { map: { value: splash.tex }, prog: { value: 1 }, wave: { value: 0 }, alpha: { value: 1 }, rimK: { value: 1 }, aspect: { value: new THREE.Vector2(1, splash.h / splash.w) }, pa: { value: palVec(INKS[a]) }, pb: { value: palVec(INKS[b]) } },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(splash.w * size, splash.h * size), mat);
    this.mesh.frustumCulled = false;
  }
  /** grow 0..1 (1 = fully landed, > 1 = all drops), colour wave radius in uv units (0 = none; ~0.62 covers the splash), alpha */
  set(prog: number, wave = 0, alpha = 1) {
    const u = this.mesh.material.uniforms;
    u.prog!.value = prog; u.wave!.value = wave; u.alpha!.value = alpha;
    this.mesh.visible = alpha > 0.001 && prog > 0.001;
  }
  inks(a: InkName, b: InkName = a) {
    if (this.names[0] !== a || this.names[1] !== b) {
      this.names = [a, b];
      this.mesh.material.uniforms.pa!.value = palVec(INKS[a]);
      this.mesh.material.uniforms.pb!.value = palVec(INKS[b]);
    }
  }
}

/** Droplets flying out of an impact, in 3D (for parallax): a pure function of time. */
export class Droplets {
  mesh: THREE.InstancedMesh;
  private parts: { d: THREE.Vector3; z: number; v: number; r: number; spin: number; cls: number }[] = [];
  private tmp = new THREE.Object3D();
  size = 0.78;
  constructor(n: number, seed: number, spread = 1) {
    const rnd = mulberry32(seed);
    for (let i = 0; i < n; i++) {
      let th = rnd() * TAU;
      if (rnd() < 0.5) th = (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 1.6;
      this.parts.push({ d: new THREE.Vector3(Math.cos(th) * spread * 1.35, Math.sin(th) * spread * 0.8, 0), z: (rnd() - 0.45) * 900, v: 380 + rnd() * 760, r: 2.5 + rnd() ** 2 * 15, spin: rnd(), cls: rnd() < 0.5 ? 1 : 0 });
    }
    const geo = new THREE.CircleGeometry(1, 18);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, c.set('#1D6BFF'));
  }
  private colKey = '';
  inks(name: InkName) {
    if (this.colKey === name) return;
    this.colKey = name;
    const k = INKS[name], c = new THREE.Color();
    this.parts.forEach((p, i) => this.mesh.setColorAt(i, c.set(p.cls ? k.accent[1 + (i % 2)]! : k.main[1 + (i % 2)]!)));
    this.mesh.instanceColor!.needsUpdate = true;
  }
  /** t = seconds since the impact (negative: hidden); settle = how far they have drifted out (1 = rest) */
  set(t: number, alpha = 1, ox = 0, oy = 0) {
    this.mesh.visible = t > 0 && alpha > 0.001;
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
    if (!this.mesh.visible) return;
    const o = this.tmp;
    this.parts.forEach((p, i) => {
      const k = 1 - Math.exp(-t * 3.1), drift = t * 12;
      const x = ox + p.d.x * p.v * k + p.d.x * drift, y = oy + p.d.y * p.v * k + p.d.y * drift - t * t * 5;
      const speed = 3.1 * p.v * Math.exp(-t * 3.1);
      const stretch = 1 + Math.min(1.7, speed / 520);
      o.position.set(x, y, p.z * k);
      o.rotation.set(0, 0, Math.atan2(p.d.y, p.d.x));
      const s = this.size * p.r * clamp(t * 9) * (1 + 0.15 * Math.sin((t * 2 + p.spin * 6) * 1.7));
      o.scale.set(s * stretch, s / Math.sqrt(stretch), 1);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** The splash coloured into a 2D canvas (for posters and windows drawn with the 2D layer). */
export function splashCanvas(s: Splash, ink: InkName, outW: number) {
  const k = outW / s.w, W2 = Math.round(outW), H2 = Math.round(s.h * k);
  const cv = document.createElement('canvas'); cv.width = W2; cv.height = H2;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(W2, H2), out = img.data, src = s.tex.image.data as Uint8Array;
  const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const ramps = [INKS[ink].main.map(hex), INKS[ink].accent.map(hex)];
  for (let y = 0; y < H2; y++) {
    const sj = Math.min(s.h - 1, Math.floor((H2 - 1 - y) / k));
    for (let x = 0; x < W2; x++) {
      const si = Math.min(s.w - 1, Math.floor(x / k)), p = (sj * s.w + si) * 4, a = src[p + 3]!;
      if (!a) continue;
      const ramp = ramps[src[p + 2]! > 127 ? 1 : 0]!, q = (src[p + 1]! / 255) * 3, i0 = Math.min(2, Math.floor(q)), f = q - i0, o = (y * W2 + x) * 4;
      for (let n = 0; n < 3; n++) out[o + n] = ramp[i0]![n]! + (ramp[i0 + 1]![n]! - ramp[i0]![n]!) * f;
      out[o + 3] = a;
    }
  }
  c.putImageData(img, 0, 0);
  return cv;
}

/** A splash outline (radius per angle, 1 = core) as a 2D path: a cheap, crisp ink flood for wipes. */
export function blobPath(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, seed: number, rot = 0) {
  const n = 220;
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const th = (i / n) * TAU;
    let r = 1 + 0.09 * noise2(Math.cos(th) * 3.1, Math.sin(th) * 3.1, seed) + 0.05 * noise2(Math.cos(th) * 9, Math.sin(th) * 9, seed + 1);
    r += 0.55 * Math.pow(Math.max(0, noise2(Math.cos(th) * 7.3, Math.sin(th) * 7.3, seed + 2)), 2.2) + 0.25 * Math.pow(Math.max(0, noise2(Math.cos(th) * 17, Math.sin(th) * 17, seed + 3)), 2);
    const x = cx + Math.cos(th + rot) * r * rx, y = cy + Math.sin(th + rot) * r * ry;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.closePath();
}

/** deterministic jitter in [-1, 1] for hand-made things (tilts, offsets) */
export const jit = (...k: number[]) => hash(...k) * 2 - 1;
