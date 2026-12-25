// The photo swarm: 640 photo cards (one InstancedMesh-style draw with a per-card atlas tile) that regroup for every
// beat, plus the 3D props (the home server, the phone, the map). Formations are pure functions of (card, time).
import * as THREE from 'three';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { HEX } from '@engine/palette';
import { ATLAS_COLS, ATLAS_ROWS, K, makeAtlas } from './atlas';

export const N = 640;
export const kindOf = (i: number) => i % 16;
export const varOf = (i: number) => Math.floor(i / 16) % 4;
export const tileOf = (i: number) => kindOf(i) * 4 + varOf(i);

/** one card's state in world units (card width = s; 1 world unit = about 122 px at z = 0 from the default camera); c = 1 crops the white border */
export interface P { x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number; t: number; c: number }
export type Form = (i: number, t: number) => P;

const P0 = (o: Partial<P> = {}): P => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, t: 1, c: 0, ...o });

export const CAM_Z = 14;
export const FOV = 35;
const PXU = 540 / (Math.tan((FOV / 2) * (Math.PI / 180)) * CAM_Z); // px per world unit at z = 0
/** world position of screen point (px, py) at depth z for the default camera */
export const atPx = (px: number, py: number, z = 0): [number, number] => {
  const k = (CAM_Z - z) / CAM_Z;
  return [((px - 960) / PXU) * k, ((540 - py) / PXU) * k];
};
export const uw = (px: number, z = 0) => (px / PXU) * ((CAM_Z - z) / CAM_Z);

// ------------------------------------------------------------------------------------------------ formations
/** a slowly turning cloud of photos; `dim` darkens it, `back` pushes it away */
export const cloud = (dim = 0.62, back = 0): Form => (i, t) => {
  const a = hash(i, 1) * TAU + t * 0.07 * (0.5 + hash(i, 2));
  const rad = 2.4 + 10 * Math.sqrt(hash(i, 3));
  const x = Math.cos(a) * rad * 1.3, y = Math.sin(a) * rad * 0.56 + (hash(i, 4) - 0.5) * 2.6;
  const z = -1.5 - 11 * hash(i, 5) + 0.6 * Math.sin(t * 0.5 + i) - back;
  return P0({ x, y, z, s: 0.95 + 0.6 * hash(i, 6), rz: (hash(i, 7) - 0.5) * 0.5 + 0.06 * Math.sin(t * 0.8 + i), ry: (hash(i, 8) - 0.5) * 0.8 + 0.1 * Math.sin(t * 0.6 + 2 * i), t: dim });
};

/** a calm, loose field of photos far behind a UI panel */
export const wall = (dim = 0.2, scroll = 0.12): Form => (i, t) => {
  const span = 16;
  const y = ((((hash(i, 102) * span + t * scroll * (0.6 + hash(i, 103))) % span) + span) % span) - span / 2;
  return P0({ x: (hash(i, 101) - 0.5) * 30, y, z: -7 - 6 * hash(i, 104), s: 0.85 + 0.6 * hash(i, 105), rz: (hash(i, 106) - 0.5) * 0.45, ry: (hash(i, 107) - 0.5) * 0.6, t: dim });
};

/** the chosen cards in a row in front; everyone else dim and far */
export const row = (set: number[], o: { y?: number; w?: number; gap?: number; dim?: number; base?: Form } = {}): Form => {
  const idx = new Map(set.map((c, j) => [c, j]));
  const n = set.length, w = o.w ?? 2.12, gap = o.gap ?? 2.34, base = o.base ?? cloud(0.2, 3);
  return (i, t) => {
    const j = idx.get(i);
    if (j === undefined) return base(i, t);
    return P0({ x: (j - (n - 1) / 2) * gap, y: (o.y ?? -1.0) + 0.06 * Math.sin(t * 1.6 + j), z: 0.4 + 0.02 * j, s: w, ry: 0.06 * Math.sin(t * 0.9 + j * 1.3), t: 1 });
  };
};

/** an elliptical halo around a title */
export const halo = (rx = 8.6, ry = 4.6, dim = 0.62, back = 0, far = 0.14): Form => (i, t) => {
  if (i % 3 !== 0) { const q = cloud(far, 4)(i, t); return q; }
  const a = (i / N) * TAU * 3 + t * 0.11 + hash(i, 11) * 0.3;
  const k = 1 + (hash(i, 12) - 0.5) * 0.22;
  return P0({ x: Math.cos(a) * rx * k, y: Math.sin(a) * ry * k, z: -2 - back + 1.4 * Math.sin(a * 2 + i), s: 0.9 + 0.4 * hash(i, 13), rz: a * 0.08, ry: 0.4 * Math.sin(a), t: dim });
};

/** photos circling a thing (the server) on a tilted ring, passing in front of and behind it; the rest a dim wall */
export const orbit = (center: [number, number, number], r = 2.3, per = 40, base: Form = wall(0.05)): Form => (i, t) => {
  if (i >= per) return base(i, t);
  const a = (i / per) * TAU + t * 0.45 + 0.12 * hash(i, 91), rr = r * (0.9 + 0.2 * hash(i, 92));
  return P0({
    x: center[0] + Math.cos(a) * rr, y: center[1] - 1.9 * Math.sin(a) - 0.2 + 0.25 * (hash(i, 93) - 0.5), z: center[2] + Math.sin(a) * rr * 0.8,
    s: 0.6 + 0.12 * hash(i, 94), rz: (hash(i, 95) - 0.5) * 0.35, ry: -0.5 * Math.cos(a), t: 0.5 + 0.25 * (Math.sin(a) + 1),
  });
};

const bez = (a: number[], b: number[], c: number[], u: number): [number, number, number] => {
  const v = 1 - u;
  return [v * v * a[0]! + 2 * v * u * b[0]! + u * u * c[0]!, v * v * a[1]! + 2 * v * u * b[1]! + u * u * c[1]!, v * v * a[2]! + 2 * v * u * b[2]! + u * u * c[2]!];
};

/**
 * Cards flow from a source (a spread around `from`) into a target and vanish inside it. Card i starts at t0 + its slot; with
 * `loop` the flow repeats every `loop` seconds (a steady stream). Only every `step`-th card flies.
 */
export const flow = (o: { from: [number, number, number]; to: [number, number, number]; via: [number, number, number]; t0: number; spread?: [number, number]; dur?: number; every?: number; step?: number; loop?: number; size?: number; base?: Form }): Form => {
  const step = o.step ?? 5, dur = o.dur ?? 1.15, base = o.base ?? wall(0.16);
  return (i, t) => {
    if (i % step !== 0) return base(i, t);
    const k = i / step;
    let start = o.t0 + k * (o.every ?? 0.05) + 0.2 * hash(i, 21);
    if (o.loop && t > start) start += Math.floor((t - start) / o.loop) * o.loop;
    const u = clamp((t - start) / dur);
    const sp = o.spread ?? [1.6, 1.2];
    const src: [number, number, number] = [o.from[0] + (hash(i, 22) - 0.5) * sp[0], o.from[1] + (hash(i, 23) - 0.5) * sp[1], o.from[2] + (hash(i, 24) - 0.5) * 0.8];
    const e = ease.inOutCubic(u);
    const [x, y, z] = bez(src, [o.via[0] + (hash(i, 25) - 0.5) * 2, o.via[1] + (hash(i, 26) - 0.5) * 1.6, o.via[2]], o.to, e);
    const vis = u >= 1 ? 0 : t < start ? 0 : clamp(u / 0.08) * (1 - clamp((u - 0.86) / 0.14));
    return P0({ x, y, z, s: (o.size ?? 0.75) * vis, rz: (hash(i, 27) - 0.5) * 1.2 * (1 - e), ry: 0.8 * Math.sin(u * 3 + i), t: 1 });
  };
};

/** a date-ordered grid that scrolls up like the web timeline (x0 = left edge of the grid in px) */
export const timeline = (scrollAt: (t: number) => number, o: { cols?: number; x0?: number; w?: number; dim?: number } = {}): Form => (i, t) => {
  const cols = o.cols ?? 8, cw = o.w ?? 1.52, gx = cw * 1.04, gy = cw * 0.79;
  if (i >= cols * 30) return { ...wall(0.05)(i, t), s: 0 }; // behind the app's flat page only the grid is shown
  const col = i % cols, r = Math.floor(i / cols);
  const [x0] = atPx(o.x0 ?? 390, 540);
  const [, yTop] = atPx(960, 290);
  const y = yTop - r * gy - 0.44 * Math.floor(r / 4) + scrollAt(t);
  return P0({ x: x0 + cw / 2 + col * gx, y, z: 0, s: cw, t: o.dim ?? 1, c: 1 });
};

/** four loose piles of the four people, the rest a dim wall */
export const people = (centers: [number, number][]): Form => (i, t) => {
  const kind = kindOf(i), who = [K.grandma, K.dad, K.mom, K.kid].indexOf(kind);
  if (who < 0) return wall(0.07)(i, t);
  const k = Math.floor(i / 16); // 0..39 within the kind
  if (k >= 14) return wall(0.07)(i, t);
  const [cx, cy] = atPx(centers[who]![0], centers[who]![1]);
  const a = hash(i, 31) * TAU, r = Math.sqrt(hash(i, 32)) * 1.05;
  return P0({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.7 + 0.04 * Math.sin(t * 1.3 + k), z: -0.4 + k * 0.05, s: 1.25, rz: (hash(i, 33) - 0.5) * 0.5, t: k === 13 ? 1 : 0.92 });
};

/** cards fly onto the pins of a tilted map */
export const onPins = (pins: [number, number, number][], per = 18): Form => (i, t) => {
  if (i >= pins.length * per) return wall(0.07)(i, t);
  const p = pins[i % pins.length]!, k = Math.floor(i / pins.length);
  const a = hash(i, 41) * TAU, r = Math.sqrt(hash(i, 42)) * 0.42;
  return P0({ x: p[0] + Math.cos(a) * r, y: p[1] + 0.34 + k * 0.012 + Math.sin(a) * r * 0.3, z: p[2] + 0.2 + k * 0.02, s: 0.62, rz: (hash(i, 43) - 0.5) * 0.4, t: 1 });
};

/** a few stacks of photos (family accounts, or the 3-2-1 copies) */
export const stacks = (at: [number, number][], per: number, size = 1.7, base: Form = wall(0.12)): Form => (i, t) => {
  if (i >= at.length * per) return base(i, t);
  const s = i % at.length, k = Math.floor(i / at.length);
  const [cx, cy] = atPx(at[s]![0], at[s]![1]);
  return P0({ x: cx + (hash(i, 51) - 0.5) * 0.3, y: cy + k * 0.022 + 0.03 * Math.sin(t * 1.4 + s), z: -0.3 + k * 0.03, s: size, rz: (hash(i, 52) - 0.5) * 0.22, t: k === per - 1 ? 1 : 0.8 });
};

/** a spiral into the centre */
export const vortex = (t0: number): Form => (i, t) => {
  const q = cloud(0.8, 0)(i, t);
  const u = ease.inOutCubic(clamp((t - t0) / 1.6));
  const a = Math.atan2(q.y, q.x) + u * 2.2 + Math.max(0, t - t0) * 0.5, r = Math.hypot(q.x, q.y) * (1 - 0.72 * u);
  return P0({ ...q, x: Math.cos(a) * r, y: Math.sin(a) * r, z: q.z * (1 - 0.6 * u), s: q.s * (1 - 0.35 * u), t: lerp(0.62, 0.9, u) });
};

/** interpolate two card states */
export function mixP(a: P, b: P, u: number, arc: number): P {
  if (u <= 0) return a;
  if (u >= 1) return b;
  return {
    x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u) + Math.sin(Math.PI * u) * arc,
    rx: lerp(a.rx, b.rx, u), ry: lerp(a.ry, b.ry, u) + Math.sin(Math.PI * u) * 0.6, rz: lerp(a.rz, b.rz, u),
    s: lerp(a.s, b.s, u), t: lerp(a.t, b.t, u), c: lerp(a.c, b.c, u),
  };
}

export interface Beat { at: number; form: Form; dur?: number; stagger?: number; arc?: number }

// ------------------------------------------------------------------------------------------------ three
const VERT = /* glsl */ `
attribute vec3 iPos; attribute vec4 iQuat; attribute float iScale; attribute float iTile; attribute float iTint; attribute float iCrop;
uniform float uCols; uniform float uRows;
varying vec2 vUv; varying float vTint; varying float vDist;
vec3 rotq(vec3 v, vec4 q) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p = rotq(position * iScale, iQuat) + iPos;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float col = mod(iTile, uCols), row = floor((iTile + 0.5) / uCols);
  // cropping insets the tile past its baked white border (8 px of 256 x 192)
  vec2 inset = iCrop * vec2(8.5 / 256.0, 8.5 / 192.0);
  vec2 st = inset + uv * (1.0 - 2.0 * inset);
  vUv = vec2((col + st.x) / uCols, 1.0 - (row + 1.0 - st.y) / uRows);
  vTint = iTint; vDist = -mv.z;
}`;
const FRAG = /* glsl */ `
uniform sampler2D map; uniform vec3 uFog; uniform vec2 uRange;
varying vec2 vUv; varying float vTint; varying float vDist;
void main() {
  // depth of field by mip bias; dimmed background cards also lose their colour, so the foreground stands out
  vec3 tex = texture2D(map, vUv, clamp((vDist - 16.0) * 0.3, 0.0, 2.2)).rgb;
  float lum = dot(tex, vec3(0.299, 0.587, 0.114));
  vec3 col = mix(lum * vec3(0.66, 0.70, 1.18), tex, smoothstep(0.3, 0.95, vTint)) * vTint;
  float f = smoothstep(uRange.x, uRange.y, vDist);
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
}`;

export class World {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 100);
  private geo = new THREE.InstancedBufferGeometry();
  private pos = new Float32Array(N * 3);
  private quat = new Float32Array(N * 4);
  private scale = new Float32Array(N);
  private tint = new Float32Array(N);
  private tile = new Float32Array(N);
  private crop = new Float32Array(N);
  private states: P[] = new Array(N);
  private order: number[] = new Array(N);
  private attrs: THREE.InstancedBufferAttribute[] = [];
  /** card 0 stays hidden until then (the hook draws it big in 2D first) */
  hideFirstUntil = 0;
  private e = new THREE.Euler();
  private q = new THREE.Quaternion();
  server = new THREE.Group();
  private glow!: THREE.Mesh;
  private leds: THREE.Mesh[] = [];
  phone = new THREE.Group();
  phoneCanvas = document.createElement('canvas');
  private phoneTex!: THREE.CanvasTexture;
  map = new THREE.Group();
  mapCanvas = document.createElement('canvas');
  private mapTex!: THREE.CanvasTexture;

  constructor() {
    const atlas = new THREE.CanvasTexture(makeAtlas());
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    atlas.magFilter = THREE.LinearFilter;
    atlas.anisotropy = 1;
    const base = new THREE.PlaneGeometry(1, 0.75);
    this.geo.index = base.index;
    this.geo.setAttribute('position', base.getAttribute('position'));
    this.geo.setAttribute('uv', base.getAttribute('uv'));
    const add = (name: string, arr: Float32Array, n: number) => {
      const a = new THREE.InstancedBufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, a); this.attrs.push(a);
    };
    add('iPos', this.pos, 3); add('iQuat', this.quat, 4); add('iScale', this.scale, 1); add('iTint', this.tint, 1); add('iTile', this.tile, 1); add('iCrop', this.crop, 1);
    this.geo.instanceCount = N;
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
      uniforms: {
        map: { value: atlas }, uCols: { value: ATLAS_COLS }, uRows: { value: ATLAS_ROWS },
        uFog: { value: new THREE.Color(HEX.ink) }, uRange: { value: new THREE.Vector2(17, 30) },
      },
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(-4, 6, 8); this.scene.add(key);
    const warm = new THREE.DirectionalLight(new THREE.Color(HEX.ember), 1.1); warm.position.set(7, -1, 4); this.scene.add(warm);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    this.buildServer();
    this.buildPhone();
    this.buildMap();
    this.camera.position.set(0, 0, CAM_Z);
    this.camera.lookAt(0, 0, 0);
  }

  private rounded(w: number, h: number, d: number, r: number, mat: THREE.Material) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 8 });
    g.translate(0, 0, -d / 2);
    return new THREE.Mesh(g, mat);
  }

  /** a small home server: a dark metal box with drive bays, a lit edge, vents, a warm glow and a contact shadow */
  private buildServer() {
    const body = new THREE.MeshLambertMaterial({ color: new THREE.Color('#57518a') });
    const box = this.rounded(2.6, 3.0, 1.2, 0.22, body);
    this.server.add(box);
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 256;
    const gc = glowCanvas.getContext('2d')!;
    const grd = gc.createRadialGradient(128, 128, 8, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.45, 'rgba(255,255,255,0.28)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    gc.fillStyle = grd; gc.fillRect(0, 0, 256, 256);
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(HEX.ember), transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.glow.position.set(0, 0, -0.9);
    this.server.add(this.glow);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.9), new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color('#000000'), transparent: true, opacity: 0.65, depthWrite: false }));
    shadow.position.set(0, -1.78, 0.2);
    this.server.add(shadow);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.07, 0.06), new THREE.MeshBasicMaterial({ color: new THREE.Color(HEX.ember) }));
    edge.position.set(0, 1.4, 0.66);
    this.server.add(edge);
    // a lit rim down the left side, so the box reads as a solid
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.6, 0.06), new THREE.MeshBasicMaterial({ color: new THREE.Color('#b9b2ff') }));
    rim.position.set(-1.22, 0, 0.66);
    this.server.add(rim);
    const bay = new THREE.MeshLambertMaterial({ color: new THREE.Color('#22203a') });
    for (let k = 0; k < 4; k++) {
      const b = this.rounded(2.05, 0.46, 0.08, 0.08, bay); b.position.set(0, 0.92 - k * 0.6, 0.64); this.server.add(b);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(HEX.acid) }));
      led.position.set(0.82, 0.92 - k * 0.6, 0.74); this.server.add(led); this.leds.push(led);
      for (let v = 0; v < 6; v++) {
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color('#5c5690') }));
        slit.position.set(-0.78 + v * 0.16, 0.92 - k * 0.6, 0.7); this.server.add(slit);
      }
    }
    const foot = new THREE.MeshLambertMaterial({ color: new THREE.Color('#3a3660') });
    for (const dx of [-0.9, 0.9]) { const f = this.rounded(0.4, 0.18, 0.9, 0.05, foot); f.position.set(dx, -1.62, 0); this.server.add(f); }
    this.server.visible = false;
    this.scene.add(this.server);
  }

  private buildPhone() {
    this.phoneCanvas.width = 600; this.phoneCanvas.height = 1240;
    this.phoneTex = new THREE.CanvasTexture(this.phoneCanvas);
    this.phoneTex.colorSpace = THREE.SRGBColorSpace;
    this.phoneTex.minFilter = THREE.LinearFilter; this.phoneTex.generateMipmaps = false;
    const frame = this.rounded(2.56, 5.2, 0.18, 0.34, new THREE.MeshLambertMaterial({ color: new THREE.Color('#57536e') }));
    this.phone.add(frame);
    // the screen: a rounded plane with the UI canvas
    const sw = 2.4, sh = 4.96, r = 0.26;
    const s = new THREE.Shape();
    s.moveTo(-sw / 2 + r, -sh / 2); s.lineTo(sw / 2 - r, -sh / 2); s.quadraticCurveTo(sw / 2, -sh / 2, sw / 2, -sh / 2 + r); s.lineTo(sw / 2, sh / 2 - r);
    s.quadraticCurveTo(sw / 2, sh / 2, sw / 2 - r, sh / 2); s.lineTo(-sw / 2 + r, sh / 2); s.quadraticCurveTo(-sw / 2, sh / 2, -sw / 2, sh / 2 - r); s.lineTo(-sw / 2, -sh / 2 + r); s.quadraticCurveTo(-sw / 2, -sh / 2, -sw / 2 + r, -sh / 2);
    const g = new THREE.ShapeGeometry(s, 10);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / sw + 0.5, uv.getY(i) / sh + 0.5);
    const screen = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.phoneTex, toneMapped: false }));
    screen.position.z = 0.135;
    this.phone.add(screen);
    this.phone.visible = false;
    this.scene.add(this.phone);
  }

  private buildMap() {
    this.mapCanvas.width = 1400; this.mapCanvas.height = 900;
    this.mapTex = new THREE.CanvasTexture(this.mapCanvas);
    this.mapTex.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.MeshBasicMaterial({ map: this.mapTex }));
    this.map.add(plane);
    this.map.visible = false;
    this.scene.add(this.map);
  }

  /** call after drawing into phoneCanvas / mapCanvas */
  touchPhone() { this.phoneTex.needsUpdate = true; }
  touchMap() { this.mapTex.needsUpdate = true; }

  blinkLeds(t: number, busy: number) {
    this.leds.forEach((l, k) => {
      const on = busy > 0 ? (hash(Math.floor(t * 9) + k * 7, 3) > 0.45 ? 1 : 0.25) : 0.75;
      (l.material as THREE.MeshBasicMaterial).color.set(HEX.acid).multiplyScalar(on);
    });
    // the warm glow breathes, brighter while photos are landing
    (this.glow.material as THREE.MeshBasicMaterial).opacity = busy > 0 ? 0.3 + 0.12 * Math.sin(t * 7) : 0.2 + 0.05 * Math.sin(t * 2.2);
  }

  /** place every card for time t from the beat list (the current beat blends in from the previous one) */
  update(t: number, beats: Beat[]) {
    let b = beats.length - 1;
    while (b > 0 && t < beats[b]!.at) b--;
    const cur = beats[b]!, prev = b > 0 ? beats[b - 1]! : null;
    const dur = cur.dur ?? 0.8, st = cur.stagger ?? 0.3;
    const blending = prev !== null && t < cur.at + dur + st;
    for (let i = 0; i < N; i++) {
      let p = cur.form(i, t);
      if (blending) {
        const u = ease.inOutQuad(clamp((t - cur.at - st * hash(i, 61)) / dur));
        if (u < 1) p = mixP(prev!.form(i, t), p, u, (cur.arc ?? 1.2) * (hash(i, 62) - 0.3));
      }
      this.states[i] = p;
      this.order[i] = i;
    }
    // nearest first: the depth test then skips most of the overdraw (the picture is the same)
    this.order.sort((a, c) => this.states[c]!.z - this.states[a]!.z || a - c);
    for (let k = 0; k < N; k++) {
      const i = this.order[k]!, p = this.states[i]!;
      this.pos[k * 3] = p.x; this.pos[k * 3 + 1] = p.y; this.pos[k * 3 + 2] = p.z;
      this.e.set(p.rx, p.ry, p.rz); this.q.setFromEuler(this.e);
      this.quat[k * 4] = this.q.x; this.quat[k * 4 + 1] = this.q.y; this.quat[k * 4 + 2] = this.q.z; this.quat[k * 4 + 3] = this.q.w;
      this.scale[k] = i === 0 && t < this.hideFirstUntil ? 0 : Math.max(0, p.s);
      this.tint[k] = p.t;
      this.tile[k] = tileOf(i);
      this.crop[k] = p.c;
    }
    for (const a of this.attrs) a.needsUpdate = true;
  }

  /** screen position (logical px) of a world point */
  project(x: number, y: number, z: number): [number, number] {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return [(v.x + 1) * 960, (1 - v.y) * 540];
  }

  look(pos: [number, number, number], target: [number, number, number] = [0, 0, 0]) {
    this.camera.position.set(...pos);
    this.camera.lookAt(...target);
    this.camera.updateMatrixWorld();
  }
}
