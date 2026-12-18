// The Argus video's look (theme `vhs`): THE WALL. A dark control room whose back wall is a curved bank of 96 CRT-bezelled monitors, "the hundred-eyed
// giant" watching a PC. The camera dollies along the wall (real perspective: instanced three.js screens and bezels, light spilling on the wall, dust in
// the air) and zooms THROUGH a monitor into the project's real interface (hero panes: canvas textures laid exactly over one screen). A tape machine
// (rewind smear, tracking tear, chroma bleed, snow) filters the frame only at transitions, the rewind and the NO SIGNAL catch, so the UI stays crisp.
// Captions are tape subtitles: bold caps with a black outline, the spoken word in OSD yellow. Everything is a pure function of time.
import * as THREE from 'three';
import { FSPass, makeRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import type { Frame, PostOverrides } from '@engine/scene';
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, noise1, TAU, keys, type Key } from '@engine/util';
import { Stage, CpuLayer } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { rr, lab, txt, rgb, mix, pr, ob, punch, win } from '@kit/_ui';

export { clamp, ease, hash, lerp, noise1, TAU, keys, rr, lab, txt, rgb, mix, pr, ob, punch, win, font, measure, W, H };
export type { Key };
export const INK = '#05070A', ROOM = '#0A0F14', GRAPH = '#2A3540', ASH = '#8E9BA6', BONE = '#EEF2F5';
export const CYAN = '#46CFF4', BLUE = '#4CC2FF', PURPLE = '#9B8CFF', ORANGE = '#F4B446', GREEN = '#4FD18B', PINK = '#FF7AA8';
export const REC = '#FF3B30', OSD = '#FFD84A', AMBER = '#F4AA3C';
export const FIVE = [CYAN, PURPLE, ORANGE, GREEN, PINK];
export const DISP = F.archivo(75, 900), DISPW = F.archivo(125, 900), DISPN = F.archivo(62, 800), DISPM = F.archivo(100, 900);
export const MONO = F.mono(400), MONOM = F.mono(500), MONOB = F.mono(600), MONOX = F.mono(700);

// ------------------------------------------------------------------ the wall's geometry
export const COLS = 12, ROWS = 8;
export const TW = 1.6, TH = 0.9, PX = 1.78, PY = 1.0, RAD = 22;
export const CELL_W = 240, CELL_H = 135;
export const N_TILES = COLS * ROWS;
export const FOV = 40;

export interface Place { x: number; y: number; z: number; ry: number; right: THREE.Vector3; up: THREE.Vector3; n: THREE.Vector3 }
/** world placement of the tile at (col, row) (floats allowed); row 0 is the top row */
export function place(c: number, r: number): Place {
  const th = ((c - (COLS - 1) / 2) * PX) / RAD;
  return {
    x: RAD * Math.sin(th), y: ((ROWS - 1) / 2 - r) * PY, z: RAD * (1 - Math.cos(th)), ry: -th,
    right: new THREE.Vector3(Math.cos(th), 0, Math.sin(th)), up: new THREE.Vector3(0, 1, 0), n: new THREE.Vector3(-Math.sin(th), 0, Math.cos(th)),
  };
}

export interface Rig {
  /** the wall point looked at, in tile coordinates (col, row) */
  fx: number; fy: number;
  /** distance to the wall (world units); 1.53 fills 80 % of the frame width with one screen */
  d: number;
  /** offset of the look-at point along the wall (world units) */
  ox: number; oy: number;
  /** orbit away from the wall normal (radians) and roll */
  yaw: number; pitch: number; roll: number;
  fov: number;
}
export const HERO_D = 1.53;

export interface PaneDef {
  tile: [number, number];
  /** the song-time window in which the pane's content changes: outside it the pane is painted once, as it is at the window's edge */
  win: [number, number];
  /** draws the pane's content in its own 1920 x 1080 canvas */
  draw: (c: CanvasRenderingContext2D, t: number) => void;
}
export const PX_W = 1920, PX_H = 1080;

class Pane {
  hi = new CpuLayer(PX_W, PX_H, 1);
  lo = new CpuLayer(PX_W, PX_H, 0.45);
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  private cache: Record<'hi' | 'lo', number> = { hi: NaN, lo: NaN };
  constructor(public def: PaneDef, scene: THREE.Scene) {
    this.mat = new THREE.MeshBasicMaterial({ map: this.hi.texture, transparent: true, depthWrite: false, toneMapped: false });
    this.mat.color.setScalar(1.2);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH), this.mat);
    const p = place(def.tile[0], def.tile[1]);
    this.mesh.position.set(p.x + p.n.x * 0.01, p.y, p.z + p.n.z * 0.01);
    this.mesh.rotation.y = p.ry;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }
  paint(t: number, near: boolean) {
    const L = near ? this.hi : this.lo, key = near ? 'hi' : 'lo';
    // content time is snapped to the 30 fps frame grid: the motion-blur samples of one frame share one painted texture
    const tc = Math.round(Math.min(this.def.win[1], Math.max(this.def.win[0], t)) * 30) / 30;
    this.mat.map = L.texture;
    if (this.cache[key] === tc) return;
    this.cache[key] = tc;
    L.clear();
    this.def.draw(L.ctx, tc);
    L.upload();
  }
}

// ------------------------------------------------------------------ shaders
const ROOM_GLSL = /* glsl */ `
uniform float uTime; uniform vec2 uRes; uniform float uBreath; uniform float uWarm;
void main() {
  vec2 p = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float r = length(p);
  vec3 col = mix(C_INK2 * 0.9, C_INK * 0.35, smoothstep(0.0, 0.95, r));
  float n = fbm(vec2(p.x * 1.3 + uTime * 0.012, p.y * 1.1 - uTime * 0.008), 4);
  col += vec3(0.010, 0.026, 0.040) * (0.55 + 0.45 * n) * (0.7 + uBreath);
  col += vec3(0.05, 0.012, 0.01) * uWarm * exp(-r * 2.6);
  col *= 1.0 - 0.5 * dot(p, p);
  col += (hash12(gl_FragCoord.xy + floor(uTime * 24.0)) - 0.5) * 0.003;
  fragColor = vec4(col, 1.0);
}`;

const TAPE_GLSL = /* glsl */ `
uniform sampler2D src; uniform float uTime; uniform vec2 uRes;
uniform float uAmt; uniform float uGlitch; uniform float uTrack; uniform float uRew; uniform float uNoise; uniform float uBand; uniform float uSnow;
vec3 samp(vec2 uv) { return texture(src, uv).rgb; }
void main() {
  vec2 uv = vUv;
  float y = uv.y * uRes.y;
  float fr = floor(uTime * 30.0);
  float amt = uAmt;
  float lj = (hash12(vec2(floor(y / 2.0), fr)) - 0.5) * (0.0003 + 0.006 * uGlitch) * (0.3 + amt);
  float bandY = 1.0 - fract(uTime * 0.11 + uTrack * 0.37);
  float d = uv.y - bandY;
  float inBand = uBand * amt * smoothstep(-0.012, 0.0, d) * (1.0 - smoothstep(0.0, 0.06, d));
  float tear = (hash12(vec2(floor(y / 3.0), fr + 7.0)) - 0.5) * 0.06 * inBand;
  float rew = uRew * (hash12(vec2(floor(y / 12.0), fr)) - 0.45) * 0.010;
  uv.x += lj + tear + rew;
  float cb = (0.0006 + 0.007 * uGlitch) * (0.2 + amt);
  vec3 col = vec3(samp(uv + vec2(cb, 0.0)).r, samp(uv).g, samp(uv - vec2(cb * 1.7, 0.0)).b);
  vec3 sm = 0.25 * (samp(uv + vec2(0.003, 0.0)) + samp(uv + vec2(0.007, 0.0)) + samp(uv - vec2(0.003, 0.0)) + samp(uv - vec2(0.007, 0.0)));
  col = mix(col, sm, 0.34 * amt);
  col *= 1.0 - 0.06 * amt * (0.5 - 0.5 * sin(y * 3.14159));
  float n = hash12(vec2(gl_FragCoord.x * 0.5, y + fr * 17.0));
  col += (n - 0.5) * (0.012 + 0.07 * uNoise + 0.2 * inBand) * (0.3 + amt);
  col += step(0.9994, hash12(vec2(floor(gl_FragCoord.x / 2.0), floor(y / 2.0) + fr * 3.0))) * 0.4 * amt;
  col += inBand * 0.05 * step(0.5, hash12(vec2(floor(uv.x * 70.0), fr)));
  // snow: the picture dissolves into static
  float sn = hash12(vec2(floor(gl_FragCoord.x * 0.5), floor(gl_FragCoord.y * 0.5) + fr * 11.0));
  col = mix(col, vec3(sn * 0.55), clamp(uSnow, 0.0, 1.0));
  fragColor = vec4(col, 1.0);
}`;

const BEZEL_TEX = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#1A2128'); g.addColorStop(0.5, '#0B1015'); g.addColorStop(1, '#06090C');
  x.fillStyle = g; x.beginPath(); x.roundRect(0, 0, 256, 160, 12); x.fill();
  x.strokeStyle = 'rgba(160,190,210,0.22)'; x.lineWidth = 2; x.beginPath(); x.roundRect(1.5, 1.5, 253, 157, 11); x.stroke();
  x.strokeStyle = 'rgba(0,0,0,0.9)'; x.lineWidth = 6; x.beginPath(); x.roundRect(12, 12, 232, 136, 5); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

export interface TapeFx { amt: number; glitch: number; track: number; rew: number; noise: number; band: number; snow: number }

export abstract class Panopticon extends Stage {
  three = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(FOV, W / H, 0.05, 300);
  atlas = new CpuLayer(COLS * CELL_W, ROWS * CELL_H, 1);
  panes: Pane[] = [];
  chunks: CapChunk[] = [];
  protected rt = makeRT();
  protected tapePass = new FSPass(TAPE_GLSL, { src: { value: null }, uTime: { value: 0 }, uRes: { value: [W, H] }, uAmt: { value: 0 }, uGlitch: { value: 0 }, uTrack: { value: 0 }, uRew: { value: 0 }, uNoise: { value: 0 }, uBand: { value: 1 }, uSnow: { value: 0 } });
  protected room = new FSPass(ROOM_GLSL, { uTime: { value: 0 }, uRes: { value: [W, H] }, uBreath: { value: 0 }, uWarm: { value: 0 } });
  protected screens!: THREE.InstancedMesh;
  protected spill!: THREE.Mesh;
  protected dust!: THREE.Points;
  private atlasT = NaN;
  /** the glow of every screen (x4, 8 bit), one texel per tile, row 0 = the bottom row of the wall */
  private glowMap = new Uint8Array(COLS * ROWS * 4);
  private glowTex = (() => {
    const t = new THREE.DataTexture(this.glowMap, COLS, ROWS, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  })();

  // ---- the plate fills these in
  /** paints the tile i (col, row) into a w x h cell (0,0 top-left) */
  abstract tile(c: CanvasRenderingContext2D, i: number, col: number, row: number, w: number, h: number, t: number): void;
  /** the hero panes (one per feature) */
  abstract panes_(): PaneDef[];
  /** the camera at time t */
  abstract rig(t: number): Rig;
  /** the light a tile throws on the wall (linear rgb, 0 = dark) */
  glow(_i: number, _col: number, _row: number, _t: number): [number, number, number] { return [0, 0, 0]; }
  /** tape machine settings at t */
  tapeFx(_t: number): TapeFx { return { amt: 0, glitch: 0, track: 0, rew: 0, noise: 0, band: 1, snow: 0 }; }
  capPlan(): number[][] { return []; }
  /** 0..1 how much each pane is visible (1 when the camera is close to its tile) */
  paneOpacity(_i: number, _t: number): number { return 1; }
  /** extra brightness of the whole wall (1 = normal) */
  wallGain(_t: number): number { return 1; }

  override init() {
    this.build();
    // the wall is minified up to 3x in the wide shots: mip-map it, or the 12 px labels and the lids shimmer
    this.atlas.texture.generateMipmaps = true;
    this.atlas.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.buildWall();
    const defs = this.panes_();
    for (const d of defs) this.panes.push(new Pane(d, this.three));
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: DISP, size: 60, maxW: 1560, maxWords: 4, upper: true, plan: this.capPlan(), gap: 22 });
    this.makeDust();
  }

  private buildWall() {
    const geo = new THREE.PlaneGeometry(TW, TH);
    const tile = new Float32Array(N_TILES * 4);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      tile.set([c / COLS, 1 - (r + 1) / ROWS, 1 / COLS, 1 / ROWS], i * 4);
    }
    geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tile, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.atlas.texture }, uGain: { value: 1.2 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aTile; varying vec2 vUv; varying vec2 vLoc; varying float vSeed;
        void main() { vLoc = uv; vUv = aTile.xy + uv * aTile.zw; vSeed = fract(sin(dot(aTile.xy, vec2(12.9898, 78.233))) * 43758.5453); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform float uGain; uniform float uTime; varying vec2 vUv; varying vec2 vLoc; varying float vSeed;
        void main() {
          vec4 t = texture2D(map, vUv);
          // the scanlines fade out when they get too fine for the screen's size on the frame (moire in the wide shots)
          float aa = clamp((0.8 - fwidth(vLoc.y * 135.0)) / 0.47, 0.0, 1.0);
          float sl = 0.9 + 0.1 * aa * sin(vLoc.y * 135.0 * 3.14159);
          vec2 q = vLoc - 0.5; float vg = 1.0 - 0.7 * dot(q, q);
          // a soft refresh band rolls down every screen, each with its own phase
          float ph = fract(uTime * (0.16 + 0.07 * vSeed) + vSeed * 7.0);
          float b1 = (1.0 - vLoc.y - ph) * 7.0, b2 = b1 + 7.0;
          float band = exp(-b1 * b1) + exp(-b2 * b2);
          gl_FragColor = vec4(t.rgb * uGain * sl * vg * (1.0 + 0.22 * band), 1.0);
        }`,
    });
    this.screens = new THREE.InstancedMesh(geo, mat, N_TILES);
    const bez = new THREE.InstancedMesh(new THREE.PlaneGeometry(TW + 0.2, TH + 0.2), new THREE.MeshBasicMaterial({ map: BEZEL_TEX, toneMapped: false }), N_TILES);
    // the light the wall throws into the room: ONE soft plane behind it that reads a 12 x 8 map of the screens' glow (linear filtering: a smooth, coloured haze that is
    // strongest next to the lit screens and falls off with the distance from the wall; 96 overlapping additive quads cost seconds per frame in software GL)
    this.spill = new THREE.Mesh(new THREE.PlaneGeometry(40, 18), new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
      uniforms: { map: { value: this.glowTex }, uK: { value: 0.05 }, uHalf: { value: new THREE.Vector2((COLS * PX) / 2, (ROWS * PY) / 2) } },
      vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform float uK; uniform vec2 uHalf; varying vec2 vP;
        void main() {
          vec2 q = clamp(vP, -uHalf, uHalf);
          float d = length(vP - q);
          vec2 uv = (q + uHalf) / (2.0 * uHalf);
          vec3 g = texture2D(map, uv).rgb * 0.36;
          g += texture2D(map, clamp(uv + vec2(0.085, 0.0), 0.0, 1.0)).rgb * 0.16;
          g += texture2D(map, clamp(uv - vec2(0.085, 0.0), 0.0, 1.0)).rgb * 0.16;
          g += texture2D(map, clamp(uv + vec2(0.0, 0.125), 0.0, 1.0)).rgb * 0.16;
          g += texture2D(map, clamp(uv - vec2(0.0, 0.125), 0.0, 1.0)).rgb * 0.16;
          float a = 0.7 * exp(-d / 0.9) + 0.3 * exp(-d / 3.6);
          gl_FragColor = vec4(g * (uK * a), 1.0);
        }`,
    }));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, pl = place(c, r);
      q.setFromEuler(e.set(0, pl.ry, 0));
      m.compose(p.set(pl.x, pl.y, pl.z), q, s); this.screens.setMatrixAt(i, m);
      m.compose(p.set(pl.x - pl.n.x * 0.006, pl.y, pl.z - pl.n.z * 0.006), q, s); bez.setMatrixAt(i, m);
    }
    this.spill.position.set(0, 0, -0.4);
    this.screens.frustumCulled = false; bez.frustumCulled = false; this.spill.frustumCulled = false;
    this.screens.renderOrder = 2; bez.renderOrder = 1; this.spill.renderOrder = 0;
    this.three.add(bez, this.screens, this.spill);
  }

  private makeDust() {
    const n = 900, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (hash(i, 1) - 0.5) * 34; pos[i * 3 + 1] = (hash(i, 2) - 0.5) * 11; pos[i * 3 + 2] = -1 + 10 * hash(i, 3); seed[i] = hash(i, 4); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: H }, uCol: { value: new THREE.Vector3(0.55, 0.8, 1.0) } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uScale; attribute float aSeed; varying float vA;
        void main() {
          vec3 p = position; p.x += sin(uTime * 0.21 + aSeed * 40.0) * 0.5; p.y += sin(uTime * 0.17 + aSeed * 30.0) * 0.35 + uTime * 0.02 * (aSeed - 0.3); p.z += cos(uTime * 0.19 + aSeed * 20.0) * 0.4;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          gl_PointSize = max(1.2, (0.012 + 0.03 * aSeed) * uScale / max(d, 0.4));
          vA = (0.2 + 0.8 * aSeed) * smoothstep(0.25, 1.4, d) * exp(-d * 0.05);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol; varying float vA;
        void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(uCol * a * vA * 0.5, a * vA); }`,
    });
    this.dust = new THREE.Points(g, mat);
    this.dust.frustumCulled = false; this.dust.renderOrder = 8;
    this.three.add(this.dust);
  }

  // ------------------------------------------------------------------ camera
  /** world camera for a rig */
  protected applyRig(rg: Rig, t: number, sway: number) {
    const f = place(rg.fx, rg.fy);
    const tx = f.x + f.right.x * rg.ox, ty = f.y + rg.oy, tz = f.z + f.right.z * rg.ox;
    const cy = Math.cos(rg.pitch), vx = Math.sin(rg.yaw) * cy, vy = Math.sin(rg.pitch), vz = Math.cos(rg.yaw) * cy;
    const wx = f.right.x * vx + f.n.x * vz, wy = vy, wz = f.right.z * vx + f.n.z * vz;
    const s1 = noise1(t * 0.31, 1) * sway, s2 = noise1(t * 0.27 + 5, 2) * sway, s3 = noise1(t * 0.23 + 9, 3) * sway;
    this.cam.fov = rg.fov;
    this.cam.position.set(tx + wx * rg.d + s1 * 0.16, ty + wy * rg.d + s2 * 0.1, tz + wz * rg.d + s3 * 0.1);
    this.cam.up.set(Math.sin(rg.roll + s1 * 0.006), Math.cos(rg.roll + s1 * 0.006), 0);
    this.cam.lookAt(tx + s2 * 0.04, ty + s3 * 0.03, tz);
    this.cam.updateProjectionMatrix();
  }
  /** how far (in screen widths) the camera is from a pane: 0 when its screen fills the frame */
  protected camDist(pane: Pane) {
    const p = pane.mesh.position;
    return this.cam.position.distanceTo(p);
  }

  // ------------------------------------------------------------------ rendering
  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    this.room.u.uTime!.value = f.t;
    this.room.render(this.ctx.renderer, out);
  }

  protected paintAtlas(t: number) {
    const tc = Math.round(t * 30) / 30;
    if (tc === this.atlasT) return;
    this.atlasT = tc;
    const L = this.atlas, c = L.ctx;
    L.clear('#000');
    for (let r = 0; r < ROWS; r++) for (let col = 0; col < COLS; col++) {
      c.save(); c.translate(col * CELL_W, r * CELL_H); c.beginPath(); c.rect(0, 0, CELL_W, CELL_H); c.clip();
      this.tile(c, r * COLS + col, col, r, CELL_W, CELL_H, tc);
      c.restore();
    }
    L.upload();
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, r = this.ctx.renderer;
    this.applyRig(this.rig(t), t, this.sway(t));
    this.paintAtlas(t);
    const tc = Math.round(t * 30) / 30;
    // the light the wall throws into the room: every screen's glow goes into the 12 x 8 map that the one soft plane behind the wall reads
    for (let rw = 0; rw < ROWS; rw++) for (let cl = 0; cl < COLS; cl++) {
      const g = this.glow(rw * COLS + cl, cl, rw, tc), o = ((ROWS - 1 - rw) * COLS + cl) * 4;
      this.glowMap[o] = Math.min(255, Math.round(g[0] * 1020)); this.glowMap[o + 1] = Math.min(255, Math.round(g[1] * 1020)); this.glowMap[o + 2] = Math.min(255, Math.round(g[2] * 1020)); this.glowMap[o + 3] = 255;
    }
    this.glowTex.needsUpdate = true;
    (this.screens.material as THREE.ShaderMaterial).uniforms.uGain!.value = 1.2 * this.wallGain(t);
    (this.screens.material as THREE.ShaderMaterial).uniforms.uTime!.value = t;
    (this.dust.material as THREE.ShaderMaterial).uniforms.uTime!.value = t;
    this.panes.forEach((p, i) => {
      const op = this.paneOpacity(i, t);
      p.mesh.visible = op > 0.003;
      if (!p.mesh.visible) return;
      const near = this.camDist(p) < 5.5;
      p.paint(t, near);
      p.mat.opacity = op;
    });
    r.setRenderTarget(out);
    r.clearDepth();
    r.render(this.three, this.cam);
  }

  sway(_t: number) { return 1; }

  /** screen px of the point (u, v) in [0,1]^2 of the pane on a tile (u right, v down); valid after mid() has placed the camera */
  paneToScreen(tile: [number, number], u: number, v: number): [number, number] {
    const p = place(tile[0], tile[1]);
    const q = new THREE.Vector3(p.x + p.right.x * (u - 0.5) * TW + p.n.x * 0.01, p.y + (0.5 - v) * TH, p.z + p.right.z * (u - 0.5) * TW + p.n.z * 0.01).project(this.cam);
    return [(q.x * 0.5 + 0.5) * W, (0.5 - q.y * 0.5) * H];
  }

  override render(f: Frame, out: THREE.WebGLRenderTarget) {
    const { renderer, comp } = this.ctx;
    this.bg(f, this.rt);
    this.mid(f, this.rt);
    const U = this.ui;
    U.clear();
    const c = U.ctx;
    this.draw(c, f);
    this.top(c, f);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0;
    comp.draw(renderer, U.upload(), this.rt);
    const u = this.tapePass.u, t = f.t, fx = this.tapeFx(t);
    // between the channel changes the tape machine is idle: a plain copy instead of the 7-tap filter (about 2 M pixels a sample in software GL)
    if (fx.amt < 0.004 && fx.glitch < 0.004 && fx.noise < 0.004 && fx.snow < 0.004 && fx.rew < 0.004) comp.draw(renderer, this.rt.texture, out, { mode: 'replace', premult: false });
    else {
      u.src!.value = this.rt.texture; u.uTime!.value = t; u.uAmt!.value = fx.amt; u.uGlitch!.value = fx.glitch; u.uTrack!.value = fx.track;
      u.uRew!.value = fx.rew; u.uNoise!.value = fx.noise; u.uBand!.value = fx.band; u.uSnow!.value = fx.snow;
      this.tapePass.render(renderer, out);
    }
    this.fx.clear();
    this.lines(this.fx, f);
    if (this.fx.count) this.fx.render(renderer, out);
    return { hud: 0, ...this.post(f) };
  }

  override post(f: Frame): PostOverrides {
    return { bloom: 0.42, bloomThreshold: 0.78, bloomKnee: 0.5, vignette: 0.42, grain: 0.03, halation: 0.1, ca: 0.55, ...this.postX(f) };
  }
  postX(_f: Frame): PostOverrides { return {}; }

  // ------------------------------------------------------------------ 2D pieces shared by the plates
  /** tape subtitles: bold caps, black outline, the spoken word in OSD yellow */
  captions(c: CanvasRenderingContext2D, t: number, y = 1004) {
    drawCaps(c, this.chunks, t, {
      cx: W / 2, y, rise: 10,
      before: (c, b) => {
        const g = c.createLinearGradient(0, b.y - 120, 0, b.y + 50);
        g.addColorStop(0, 'rgba(3,6,9,0)'); g.addColorStop(1, `rgba(3,6,9,${0.72 * b.a})`);
        c.fillStyle = g; c.fillRect(0, b.y - 120, W, 180);
      },
      word: (c, d) => {
        c.font = font(DISP, d.size); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.globalAlpha = d.a;
        const on = d.state === 'on';
        const pop = on ? 1 + 0.07 * Math.pow(0.5, d.age / 0.09) : 1;
        c.save(); c.translate(d.x + d.w / 2, d.y); c.scale(pop, pop); c.translate(-(d.x + d.w / 2), -d.y);
        c.lineJoin = 'round'; c.lineWidth = d.size * 0.17; c.strokeStyle = '#000'; c.strokeText(d.s, d.x, d.y);
        if (on) { c.shadowColor = OSD; c.shadowBlur = 14; }
        c.fillStyle = on ? OSD : d.state === 'past' ? BONE : 'rgba(238,242,245,0.5)';
        c.fillText(d.s, d.x, d.y);
        c.restore();
        c.globalAlpha = 1;
      },
    });
  }

  /** a source line above the captions: an optional ILLUSTRATION pill and a mono text, on a solid plate so it never sits on UI text */
  srcTag(c: CanvasRenderingContext2D, s: string, a: number, illus = false, y = 934) {
    if (a <= 0.01) return;
    c.save(); c.globalAlpha *= a;
    const size = 23, sp = 2.2;
    c.font = font(MONOM, size); c.letterSpacing = `${sp}px`;
    const tw = c.measureText(s).width, pill = illus ? 232 : 0, gap = illus ? 18 : 0, total = tw + pill + gap, pad = 22;
    let x = W / 2 - total / 2;
    c.fillStyle = 'rgba(3,6,9,0.88)'; rr(c, x - pad, y - 31, total + 2 * pad, 46, 23); c.fill();
    c.strokeStyle = 'rgba(160,190,210,0.2)'; c.lineWidth = 2; rr(c, x - pad, y - 31, total + 2 * pad, 46, 23); c.stroke();
    if (illus) {
      c.fillStyle = 'rgba(244,170,60,0.18)'; rr(c, x, y - 26, pill, 36, 18); c.fill();
      c.strokeStyle = 'rgba(244,170,60,0.9)'; c.lineWidth = 2; rr(c, x, y - 26, pill, 36, 18); c.stroke();
      c.fillStyle = AMBER; c.textAlign = 'center'; c.fillText('ILLUSTRATION', x + pill / 2 + sp / 2, y + 1);
      x += pill + gap;
    }
    c.textAlign = 'left'; c.fillStyle = 'rgba(205,218,226,0.97)'; c.fillText(s, x, y + 1);
    c.letterSpacing = '0px'; c.restore();
  }
}

/** an eye: lids, iris, pupil with a highlight; open 0..1, the iris looks at (lx, ly) in -1..1 */
export function eye(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, open = 1, lx = 0, ly = 0, iris = CYAN, lid = 'rgba(238,242,245,0.9)') {
  if (open <= 0.02) { c.save(); c.strokeStyle = lid; c.lineWidth = Math.max(1.5, r * 0.07); c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.stroke(); c.restore(); return; }
  c.save(); c.translate(cx, cy);
  const hgt = r * 0.56 * clamp(open);
  c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -hgt * 2, r, 0); c.quadraticCurveTo(0, hgt * 2, -r, 0); c.closePath();
  c.fillStyle = '#0A0E12'; c.fill();
  c.save(); c.clip();
  const ix = lx * r * 0.3, iy = ly * hgt * 0.35, ir = Math.min(r * 0.4, hgt * 1.15);
  const g = c.createRadialGradient(ix, iy, ir * 0.15, ix, iy, ir);
  g.addColorStop(0, '#fff'); g.addColorStop(0.25, iris); g.addColorStop(1, iris);
  c.fillStyle = g; c.beginPath(); c.arc(ix, iy, ir, 0, TAU); c.fill();
  c.fillStyle = '#000'; c.beginPath(); c.arc(ix + lx * r * 0.03, iy, ir * 0.46, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(ix - ir * 0.28, iy - ir * 0.3, ir * 0.14, 0, TAU); c.fill();
  c.restore();
  c.strokeStyle = lid; c.lineWidth = Math.max(1.5, r * 0.07); c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -hgt * 2, r, 0); c.quadraticCurveTo(0, hgt * 2, -r, 0); c.closePath(); c.stroke();
  c.restore();
}

/** OSD text: plain mono with a black outline, as a recorder burns it in */
export function osd(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, col = BONE, align: CanvasTextAlign = 'left', fam = MONOB) {
  c.save();
  c.font = font(fam, size); c.textAlign = align; c.textBaseline = 'alphabetic';
  c.lineJoin = 'round'; c.lineWidth = Math.max(3, size * 0.16); c.strokeStyle = '#000'; c.strokeText(s, x, y);
  c.fillStyle = col; c.fillText(s, x, y);
  c.restore();
}
