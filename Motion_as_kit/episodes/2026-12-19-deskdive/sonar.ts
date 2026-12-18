// The DeskDive video's look (theme `sonar`): a descent. The desktop is a stack of glass layers in a deep shaft and the camera sinks
// through them: real perspective (three.js planes with canvas textures), fog, marine snow, a water pass that darkens with depth,
// a depth gauge and a small sonar scope as the HUD, mono captions with the spoken word in sonar teal. Everything is a pure function of time.
import * as THREE from 'three';
import { FSPass, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import type { Frame, PostOverrides } from '@engine/scene';
import { F, font, measure } from '@engine/type';
import { clamp, ease, lerp, hash, noise1, TAU, keys, type Key } from '@engine/util';
import { Stage, CpuLayer } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { rr, lab, txt, rgb, mix, pr, ob, win } from '@kit/_ui';

export { clamp, ease, lerp, hash, TAU, pr, ob, win, rr, lab, txt, rgb, mix };
export const INK = '#03090F', INK2 = '#071A24', GRAPH = '#17414F', ASH = '#6B9DAA', BONE = '#DDF6F4', SIG = '#1BE0C6', EMBER = '#A8FFF1', DEEP = '#0B6E7A', AMBER = '#FFB347';
export const MONO = F.mono(400), MONOM = F.mono(500), MONOB = F.mono(600), MONOX = F.mono(700), DISP = F.archivo(100, 800), DISPW = F.archivo(125, 900), DISPN = F.archivo(75, 700);

export const PANE_W = 16, PANE_H = 9, FOCUS = 9.8;
export const PX_W = 1920, PX_H = 1080;

export interface PaneDef {
  /** world y of the pane */
  y: number;
  /** the song-time window in which the pane's content changes: outside it the pane is painted once, as it is at the window's edge */
  win: [number, number];
  /** draws the pane's content in its own 1920x1080 canvas (t = song time) */
  draw: (c: CanvasRenderingContext2D, t: number) => void;
  /** brightness multiplier of the pane's texture (1.45 for glass and instruments, about 1.0 where a bright screen is shown) */
  gain?: number;
  /** distance (world units) over which the pane dissolves as the lens passes through it (default 2.2) */
  lensR?: number;
}

/** a pane: a plane with a canvas texture; hi-res when the camera is near, lo-res (and cached outside its window) when it is far */
class Pane {
  hi = new CpuLayer(PX_W, PX_H, 1);
  lo = new CpuLayer(PX_W, PX_H, 0.4);
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  private cache: Record<'hi' | 'lo', number> = { hi: NaN, lo: NaN };
  constructor(public def: PaneDef, scene: THREE.Scene) {
    this.mat = new THREE.MeshBasicMaterial({ map: this.hi.texture, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.mat.color.setScalar(def.gain ?? 1.45);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(PANE_W, PANE_H), this.mat);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = def.y;
    scene.add(this.mesh);
  }
  paint(t: number, near: boolean) {
    const L = near ? this.hi : this.lo, key = near ? 'hi' : 'lo';
    // content time is snapped to the 30 fps frame grid: the motion-blur samples of one frame share one painted texture (4x fewer repaints)
    const tc = Math.round(Math.min(this.def.win[1], Math.max(this.def.win[0], t)) * 30) / 30;
    this.mat.map = L.texture;
    if (this.cache[key] === tc) return;
    this.cache[key] = tc;
    L.clear();
    this.def.draw(L.ctx, tc);
    L.upload();
  }
}

const WATER_GLSL = /* glsl */ `
uniform float uTime; uniform float uDepth; uniform vec2 uRes; uniform float uFlash;
void main() {
  vec2 q = vUv; vec2 p = (q - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float r = length(p);
  float d = clamp(uDepth, 0.0, 1.0);
  // surface light fades with depth; a cold glow far below in the middle of the shaft
  vec3 col = mix(C_INK2 * 1.7, C_INK * 0.55, smoothstep(0.0, 0.7, d));
  col += C_SIGNAL * 0.06 * exp(-r * 3.0) * (0.65 + 0.35 * sin(uTime * 0.6));
  // light shafts from above: slow diagonal bands that die with depth
  float ray = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float x = p.x * 1.4 + p.y * (0.5 + 0.2 * fi) + uTime * (0.012 + 0.006 * fi) + fi * 1.7;
    ray += pow(0.5 + 0.5 * sin(x * 6.0 + 2.0 * snoise(vec2(x * 1.3, uTime * 0.05 + fi))), 6.0);
  }
  col += C_EMBER * ray * 0.014 * (1.0 - smoothstep(0.0, 0.55, d)) * (0.6 + 0.8 * (0.5 - p.y));
  float n = fbm(vec2(p.x * 2.4 + uTime * 0.04, p.y * 1.7 - uTime * 0.025), 4);
  col += C_SIGNAL * (0.5 + 0.5 * n) * 0.025 * (1.0 - d * 0.6);
  col *= 1.0 - 0.5 * dot(p, p);
  col += uFlash * C_SIGNAL * 0.5;
  col += (hash12(gl_FragCoord.xy + floor(uTime * 24.0)) - 0.5) * 0.004;
  fragColor = vec4(col, 1.0);
}`;

export interface Beat { name: string; a: number; b: number }

export abstract class Sonar extends Stage {
  three = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 500);
  panes: Pane[] = [];
  paneDefs: PaneDef[] = [];
  water!: FSPass;
  snowMat!: THREE.ShaderMaterial;
  chunks: CapChunk[] = [];
  camKeys: Key[] = [];
  /** the depth (m-like units) shown on the gauge is the camera's distance below the first pane */
  gaugeMax = 150;
  capY = 985;

  /** the plate says where its panes are and what they show */
  abstract panes_(): PaneDef[];
  /** camera y keyframes (time, y) */
  abstract camPath(): Key[];
  override init() {
    this.three.fog = new THREE.FogExp2(new THREE.Color().setRGB(LIN.ink[0], LIN.ink[1], LIN.ink[2]), 0.04);
    this.build();
    this.paneDefs = this.panes_();
    for (const d of this.paneDefs) this.panes.push(new Pane(d, this.three));
    this.camKeys = this.camPath();
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: MONOM, size: 46, maxW: 1560, maxWords: 4, plan: this.capPlan() });
    this.makeSnow();
    this.water = new FSPass(WATER_GLSL, { uTime: { value: 0 }, uDepth: { value: 0 }, uRes: { value: [W, H] }, uFlash: { value: 0 } });
  }
  capPlan(): number[][] { return []; }

  makeSnow() {
    const n = 2600, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    const yMin = Math.min(...this.paneDefs.map((p) => p.y)) - 20;
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (hash(i, 1) - 0.5) * 36; pos[i * 3 + 1] = 16 + (yMin - 16) * hash(i, 2); pos[i * 3 + 2] = (hash(i, 3) - 0.5) * 24; seed[i] = hash(i, 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.snowMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: H }, uCol: { value: new THREE.Vector3(...LIN.ember) } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uScale; attribute float aSeed; varying float vA;
        void main() {
          vec3 p = position; p.x += sin(uTime * 0.31 + aSeed * 40.0) * 0.5; p.z += cos(uTime * 0.27 + aSeed * 30.0) * 0.5; p.y += sin(uTime * 0.2 + aSeed * 20.0) * 0.4;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          gl_PointSize = max(1.5, (0.05 + 0.08 * aSeed) * uScale * 1.7 / max(d, 0.5));
          vA = (0.25 + 0.75 * aSeed) * exp(-d * 0.04) * smoothstep(0.4, 1.8, d);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol; varying float vA;
        void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(uCol * a * vA * 1.8, a * vA); }`,
    });
    const snow = new THREE.Points(g, this.snowMat);
    snow.frustumCulled = false;
    snow.renderOrder = 5;
    this.three.add(snow);
  }

  camY(t: number) { return keys(t, this.camKeys); }
  /** 0..1 how deep the camera is (for the water colour) */
  depth01(t: number) { return clamp(-this.camY(t) / this.gaugeMax); }

  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    this.water.u.uTime!.value = f.t; this.water.u.uDepth!.value = this.depth01(f.t);
    this.water.u.uFlash!.value = this.flash(f.t) * 0.12;
    this.water.render(this.ctx.renderer, out);
  }
  /** a 0..1 pulse that peaks as the camera passes through a pane */
  flash(t: number) {
    const y = this.camY(t);
    let m = 0;
    for (const p of this.paneDefs) m = Math.max(m, Math.exp(-(((y - p.y) / 0.55) ** 2)));
    return m;
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, y = this.camY(t);
    const sway = (k: number) => noise1(t * 0.35 + k * 9.1, k) ;
    const [ox, oz] = this.camOff(t);
    this.cam.position.set(0.18 * sway(1) + ox, y, 0.1 * sway(2) + oz);
    const roll = 0.012 * sway(3) + this.rollAt(t);
    this.cam.up.set(Math.sin(roll), 0, -Math.cos(roll));
    this.cam.lookAt(this.cam.position.x + 0.012 * sway(4), y - 1, this.cam.position.z + 0.008 * sway(5));
    this.snowMat.uniforms.uTime!.value = t;
    this.panes.forEach((p, i) => {
      const d = Math.abs(y - p.def.y), above = p.def.y > y - 0.2;
      // 0..1: the plate decides when a pane exists at all (the hook hides everything below its own pane)
      const pv = this.paneVis(i, t);
      const vis = d < 34 && pv > 0.003 && !(above && d > 3);
      p.mesh.visible = vis;
      if (vis) p.paint(t, d < FOCUS + 4.5);
      // the panes below the one in focus show through it, faintly; a pane dissolves as the lens passes through it
      const base = d < FOCUS + 1.5 ? 1 : 1 - 0.68 * clamp((d - FOCUS - 1.5) / 12);
      const lens = clamp((d - 0.15) / (p.def.lensR ?? 2.2));
      p.mat.opacity = base * pv * lens * this.paneAlpha(t);
    });
    this.render3d(this.three, this.cam, out);
  }
  /** 0..1 visibility of pane i at time t (default: always) */
  paneVis(_i: number, _t: number): number { return 1; }
  rollAt(_t: number) { return 0; }
  /** sideways camera offset (world x, z): the camera trucks while it keeps looking straight down the shaft */
  camOff(_t: number): [number, number] { return [0, 0]; }
  /** 0..1 multiplier on every pane (the surfacing at the end fades the stack out) */
  paneAlpha(_t: number) { return 1; }

  // ------------------------------------------------------------------ HUD
  /** depth gauge on the left: a ruler with a marker; `mark` is a short label beside the marker */
  gauge(c: CanvasRenderingContext2D, t: number, mark: string, a = 1) {
    const x = 66, y0 = 330, y1 = 860, k = clamp(-this.camY(t) / this.gaugeMax);
    c.save(); c.globalAlpha *= a;
    c.strokeStyle = rgb(ASH, 0.55); c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke();
    for (let i = 0; i <= 20; i++) {
      const yy = lerp(y0, y1, i / 20), major = i % 4 === 0;
      c.strokeStyle = rgb(ASH, major ? 0.75 : 0.35); c.lineWidth = major ? 2 : 1.4;
      c.beginPath(); c.moveTo(x, yy); c.lineTo(x + (major ? 20 : 11), yy); c.stroke();
    }
    const my = lerp(y0, y1, k);
    c.fillStyle = SIG; c.shadowColor = SIG; c.shadowBlur = 18;
    c.beginPath(); c.moveTo(x - 3, my); c.lineTo(x - 24, my - 12); c.lineTo(x - 24, my + 12); c.closePath(); c.fill();
    c.fillRect(x - 3, my - 1.5, 36, 3);
    c.shadowBlur = 0;
    lab(c, 'DEPTH', x - 24, y0 - 20, 17, MONOM, rgb(ASH, 0.9), { sp: 3 });
    lab(c, mark, x + 44, my + 7, 20, MONOB, SIG, { sp: 2 });
    c.restore();
  }

  /** a small sonar scope: rings, a sweeping line and the blips of `blips` */
  scope(c: CanvasRenderingContext2D, t: number, cx: number, cy: number, r: number, blips: [number, number, number][] = [], a = 1) {
    c.save(); c.globalAlpha *= a;
    c.fillStyle = 'rgba(3,9,15,0.7)'; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
    c.strokeStyle = rgb(SIG, 0.55); c.lineWidth = 2;
    for (const k of [1, 0.66, 0.33]) { c.beginPath(); c.arc(cx, cy, r * k, 0, TAU); c.stroke(); }
    c.strokeStyle = rgb(SIG, 0.25); c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.moveTo(cx, cy - r); c.lineTo(cx, cy + r); c.stroke();
    const ang = (t * 1.3) % TAU;
    for (let i = 0; i < 26; i++) {
      const aa = ang - i * 0.035;
      c.strokeStyle = rgb(SIG, 0.5 * (1 - i / 26)); c.lineWidth = 3;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(aa) * r, cy + Math.sin(aa) * r); c.stroke();
    }
    for (const [bx, by, ph] of blips) {
      const ba = Math.atan2(by, bx), age = ((ang - ba) % TAU + TAU) % TAU;
      const f = Math.exp(-age * 0.9) * (0.4 + 0.6 * ph);
      c.fillStyle = rgb(EMBER, f); c.beginPath(); c.arc(cx + bx * r, cy + by * r, 5 + 3 * f, 0, TAU); c.fill();
    }
    c.strokeStyle = rgb(SIG, 0.9); c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke();
    c.restore();
  }

  /** the caption strip: mono, the spoken word in teal with a thin underline */
  captions(c: CanvasRenderingContext2D, t: number) {
    // one constant scrim under the captions (it used to breathe with every chunk)
    const sy = this.capY - 110, g = c.createLinearGradient(0, sy, 0, this.capY + 60);
    g.addColorStop(0, 'rgba(3,9,15,0)'); g.addColorStop(0.5, 'rgba(3,9,15,0.55)'); g.addColorStop(1, 'rgba(3,9,15,0.82)');
    c.fillStyle = g; c.fillRect(0, sy, W, 1080 - sy);
    drawCaps(c, this.chunks, t, {
      cx: W / 2, y: this.capY, rise: 14,
      word: (c, d) => {
        c.font = font(MONOM, d.size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        c.globalAlpha = d.a;
        if (d.state === 'on') {
          c.fillStyle = SIG; c.shadowColor = SIG; c.shadowBlur = 16;
          c.fillText(d.s, d.x, d.y); c.shadowBlur = 0;
          c.fillRect(d.x, d.y + 12, d.w * Math.min(1, d.k * 1.2 + 0.1), 3);
        } else {
          c.fillStyle = d.state === 'past' ? BONE : 'rgba(221,246,244,0.38)';
          c.fillText(d.s, d.x, d.y);
        }
        c.globalAlpha = 1;
      },
    });
  }

  /** a small tag top right: what kind of picture this is */
  badge(c: CanvasRenderingContext2D, s: string, a: number, col = AMBER) {
    if (a <= 0) return;
    c.save(); c.globalAlpha *= a;
    c.fillStyle = col; c.beginPath(); c.arc(W - 96 - 12, 92, 9, 0, TAU); c.fill();
    lab(c, s, W - 96 - 34, 102, 28, MONOM, rgb(BONE, 0.95), { align: 'right', sp: 2.4 });
    c.restore();
  }

  override post(f: Frame): PostOverrides {
    const fl = this.flash(f.t);
    return { bloom: 0.55, bloomThreshold: 0.62, bloomKnee: 0.5, vignette: 0.5, grain: 0.032, halation: 0.14, ca: 0.7, flash: fl * 0.07, ...this.postX(f) };
  }
  postX(_f: Frame): PostOverrides { return {}; }
}

// ------------------------------------------------------------------ glass pane pieces (pane space, 1920 x 1080)
/** the glass: tinted gradient, glowing border, corner brackets, a faint grid and a diagonal sheen */
export function glass(c: CanvasRenderingContext2D, o: { src?: string | string[]; a?: number; hot?: number; late?: boolean } = {}) {
  const a = o.a ?? 1, hot = o.hot ?? 0;
  c.save(); c.globalAlpha *= a;
  const g = c.createLinearGradient(0, 0, 0, PX_H);
  g.addColorStop(0, 'rgba(9,34,46,0.78)'); g.addColorStop(1, 'rgba(4,16,24,0.72)');
  c.fillStyle = g; c.fillRect(0, 0, PX_W, PX_H);
  c.strokeStyle = 'rgba(107,157,170,0.09)'; c.lineWidth = 1;
  c.beginPath();
  for (let x = 0; x <= PX_W; x += 60) { c.moveTo(x, 0); c.lineTo(x, PX_H); }
  for (let y = 0; y <= PX_H; y += 60) { c.moveTo(0, y); c.lineTo(PX_W, y); }
  c.stroke();
  const sh = c.createLinearGradient(0, 0, PX_W, PX_H);
  sh.addColorStop(0.3, 'rgba(255,255,255,0)'); sh.addColorStop(0.42, 'rgba(255,255,255,0.05)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)');
  c.fillStyle = sh; c.fillRect(0, 0, PX_W, PX_H);
  c.shadowColor = hot > 0 ? AMBER : SIG; c.shadowBlur = 26 + 20 * hot;
  c.strokeStyle = hot > 0 ? mix(SIG, AMBER, hot) : SIG; c.lineWidth = 5;
  c.strokeRect(10, 10, PX_W - 20, PX_H - 20);
  c.shadowBlur = 0;
  c.strokeStyle = EMBER; c.lineWidth = 7; c.lineCap = 'square';
  for (const [x, y, sx, sy] of [[10, 10, 1, 1], [PX_W - 10, 10, -1, 1], [10, PX_H - 10, 1, -1], [PX_W - 10, PX_H - 10, -1, -1]] as const) {
    c.beginPath(); c.moveTo(x + sx * 70, y); c.lineTo(x, y); c.lineTo(x, y + sy * 70); c.stroke();
  }
  if (o.src && !o.late) srcLines(c, o.src);
  c.restore();
}
/** the provenance lines at the bottom left of a pane: 24 px mono, one or two lines, above the captions; `strip` puts a dark band behind them */
export function srcLines(c: CanvasRenderingContext2D, src: string | string[], strip = false) {
  const lines = Array.isArray(src) ? src : [src];
  const sp = 1.6, size = 24, y1 = 910, y0 = y1 - (lines.length - 1) * 34;
  c.save();
  if (strip) { c.fillStyle = 'rgba(3,9,15,0.72)'; c.fillRect(0, y0 - 34, PX_W, lines.length * 34 + 22); }
  lines.forEach((s, i) => lab(c, s, 110, y0 + i * 34, size, MONO, rgb(BONE, 0.86), { sp }));
  c.restore();
}

/** an instrument panel: dark glass with a hairline border and corner ticks */
export function panel(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, o: { line?: string; fill?: string; glow?: string; r?: number; a?: number; lw?: number } = {}) {
  c.save();
  if (o.a !== undefined) c.globalAlpha *= o.a;
  c.shadowColor = o.glow ?? 'rgba(0,0,0,0.45)'; c.shadowBlur = o.glow ? 30 : 24; c.shadowOffsetY = o.glow ? 0 : 8;
  c.fillStyle = o.fill ?? 'rgba(5,20,28,0.88)';
  rr(c, x, y, w, h, o.r ?? 14); c.fill();
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.strokeStyle = o.line ?? rgb(SIG, 0.65); c.lineWidth = o.lw ?? 2.5;
  rr(c, x, y, w, h, o.r ?? 14); c.stroke();
  c.restore();
}

/** a chip: rounded mono label centred at (cx, cy) */
export function chip(c: CanvasRenderingContext2D, s: string, cx: number, cy: number, o: { size?: number; col?: string; fill?: string; line?: string; a?: number; s?: number; padX?: number; fam?: string; sp?: number } = {}) {
  const size = o.size ?? 30, fam = o.fam ?? MONOB, sp = o.sp ?? size * 0.1;
  c.save();
  c.font = font(fam, size); c.letterSpacing = `${sp}px`;
  const tw = c.measureText(s).width, padX = o.padX ?? size * 0.8, h = size * 1.9, w = tw + 2 * padX;
  c.translate(cx, cy); if (o.s !== undefined) c.scale(o.s, o.s);
  if (o.a !== undefined) c.globalAlpha *= o.a;
  if (o.fill) { c.fillStyle = o.fill; rr(c, -w / 2, -h / 2, w, h, h / 2); c.fill(); }
  c.strokeStyle = o.line ?? rgb(SIG, 0.8); c.lineWidth = 2.4;
  rr(c, -w / 2, -h / 2, w, h, h / 2); c.stroke();
  c.fillStyle = o.col ?? BONE; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText(s, sp / 2, size * 0.34);
  c.restore();
  return w;
}
