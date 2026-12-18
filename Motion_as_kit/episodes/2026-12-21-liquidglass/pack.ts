// pack.ts: the foil pack that tears open: a body and a torn-off top strip with matching jagged edges, holographic foil like the cards, and a flash of light.
import * as THREE from 'three';
import { GLSL_COMMON } from '@engine/glsl/common';
import { font, measure } from '@engine/type';
import { hash } from '@engine/util';
import { DISP, MONOB } from './demos';
import { tex } from './foil';

export const PW = 2.5, PH = 4.2, STRIP = 0.075;       // pack size (world units) and the strip's share of the height
const CW = 640, CH = Math.round(CW * PH / PW);          // canvas

function jag(x: number) { return 9 * Math.sin(x * 0.083) + 6 * Math.sin(x * 0.21 + 1.3) + 4 * Math.sin(x * 0.57 + 0.4) + 3 * (hash(Math.floor(x / 7), 3) - 0.5); }

/** the pack art, painted once: returns the body (below the torn line) and the strip (above it) with their foil masks */
export function paintPack() {
  const make = () => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; return c; };
  const full = make(), fm = make();
  const c = full.getContext('2d')!, m = fm.getContext('2d')!;
  // foil pouch ground
  const g = c.createLinearGradient(0, 0, CW, CH);
  g.addColorStop(0, '#34205A'); g.addColorStop(0.5, '#1E1238'); g.addColorStop(1, '#120B1F');
  c.fillStyle = g; c.fillRect(0, 0, CW, CH);
  m.fillStyle = 'rgb(120,120,120)'; m.fillRect(0, 0, CW, CH);
  // crimped bands at the top and bottom
  const band = 58;
  for (const y0 of [0, CH - band]) {
    for (let x = 0; x < CW; x += 6) { c.fillStyle = (x / 6) % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.18)'; c.fillRect(x, y0, 6, band); }
    m.fillStyle = 'rgb(255,255,255)'; m.fillRect(0, y0, CW, band);
  }
  // a big droplet
  const dx = CW / 2, dy = CH * 0.44;
  const drop = (cx: CanvasRenderingContext2D, fill: string | CanvasGradient) => {
    cx.fillStyle = fill; cx.beginPath(); cx.moveTo(dx, dy - 190); cx.bezierCurveTo(dx + 38, dy - 100, dx + 168, dy - 20, dx + 168, dy + 80); cx.bezierCurveTo(dx + 168, dy + 190, dx + 90, dy + 248, dx, dy + 248);
    cx.bezierCurveTo(dx - 90, dy + 248, dx - 168, dy + 190, dx - 168, dy + 80); cx.bezierCurveTo(dx - 168, dy - 20, dx - 38, dy - 100, dx, dy - 190); cx.closePath(); cx.fill();
  };
  const lg = c.createLinearGradient(dx - 150, dy - 160, dx + 150, dy + 240); lg.addColorStop(0, 'rgba(255,79,163,0.55)'); lg.addColorStop(1, 'rgba(63,224,208,0.45)');
  drop(c, lg); drop(m, 'rgb(255,255,255)');
  c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 5; c.beginPath(); c.arc(dx - 52, dy + 60, 92, Math.PI * 0.95, Math.PI * 1.45); c.stroke();
  // title
  c.textAlign = 'center'; m.textAlign = 'center';
  c.font = font(DISP, 92); c.fillStyle = '#FBF4E6'; c.fillText('LIQUID', CW / 2, CH * 0.745);
  c.fillText('GLASS', CW / 2, CH * 0.745 + 96);
  m.font = font(DISP, 92); m.fillStyle = '#fff'; m.fillText('LIQUID', CW / 2, CH * 0.745); m.fillText('GLASS', CW / 2, CH * 0.745 + 96);
  c.font = font(MONOB, 27); c.fillStyle = '#FFC857'; c.fillText('20 GLASS COMPONENTS', CW / 2, CH * 0.745 + 150);
  c.fillStyle = '#B8A9D9'; c.fillText('ONE VERB EACH', CW / 2, CH * 0.745 + 186);
  m.fillStyle = '#fff'; m.font = font(MONOB, 27); m.fillText('20 GLASS COMPONENTS', CW / 2, CH * 0.745 + 150);
  c.strokeStyle = '#FFC857'; c.lineWidth = 6; c.strokeRect(26, 26 + band, CW - 52, CH - 52 - 2 * band);
  m.strokeStyle = '#fff'; m.lineWidth = 12; m.strokeRect(26, 26 + band, CW - 52, CH - 52 - 2 * band);
  c.textAlign = 'left'; m.textAlign = 'left';
  // cut along the torn line: strip above, body below
  const yt = Math.round(CH * STRIP);
  const split = (src: HTMLCanvasElement, above: boolean) => {
    const o = make(), x = o.getContext('2d')!;
    x.save(); x.beginPath();
    if (above) { x.moveTo(0, 0); x.lineTo(CW, 0); for (let px = CW; px >= 0; px -= 4) x.lineTo(px, yt + jag(px)); }
    else { x.moveTo(0, CH); x.lineTo(CW, CH); for (let px = CW; px >= 0; px -= 4) x.lineTo(px, yt + jag(px)); }
    x.closePath(); x.clip(); x.drawImage(src, 0, 0); x.restore();
    return o;
  };
  return { body: split(full, false), bodyMask: split(fm, false), strip: split(full, true), stripMask: split(fm, true) };
}

const PACK_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
void main() {
  vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const PACK_FRAG = /* glsl */ `
${GLSL_COMMON}
uniform sampler2D uFace; uniform sampler2D uMask; uniform float uTime; uniform float uAlpha; uniform float uSeed;
varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
void main() {
  vec4 f = texture2D(uFace, vUv);
  if (f.a < 0.01) discard;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 n = gl_FrontFacing ? vN : -vN;
  float fm = texture2D(uMask, vUv).r;
  float t = uTime + uSeed * 7.0;
  float ph = dot(vUv - 0.5, vec2(1.2, 1.0)) * 2.6 + n.x * 2.6 + n.y * 1.8 + t * 0.06 + 0.15 * snoise(vUv * 4.0 + t * 0.06);
  vec3 rainbow = 0.5 + 0.5 * cos(TAU * (ph + vec3(0.0, 0.33, 0.67)));
  vec3 gold = toLinear(vec3(1.0, 0.78, 0.34));
  vec3 foil = mix(gold, toLinear(rainbow), 0.55);
  float sw = dot(vUv - 0.5, normalize(vec2(0.8, 1.0))) * 1.5 - (n.x * 1.7 + n.y * 1.1 + 0.4 * sin(t * 0.5));
  float band = exp(-sw * sw * 20.0);
  foil *= 0.5 + 1.45 * band;
  vec2 gcell = floor(vUv * vec2(330.0, 560.0));
  float h = hash12(gcell + floor(t * 5.0 + n.x * 18.0));
  foil += step(0.9965, h) * (0.5 + 1.4 * band);
  vec3 col = mix(f.rgb, foil, clamp(fm, 0.0, 1.0) * 0.85);
  col += band * 0.06;
  gl_FragColor = vec4(col * f.a * uAlpha, f.a * uAlpha);
}`;

const GLOW_FRAG = /* glsl */ `
uniform float uK; varying vec2 vUv;
void main() {
  vec2 p = vUv - vec2(0.5, 0.5);
  float r = length(p) * 2.0;
  float core = exp(-r * r * 6.0 / max(0.05, uK * uK + 0.1));
  float ang = atan(p.y, p.x);
  float rays = pow(0.5 + 0.5 * sin(ang * 14.0 + uK * 3.0), 6.0) * exp(-r * 2.2) * 0.8;
  float a = (core + rays) * sin(3.14159 * clamp(uK, 0.0, 1.0));
  vec3 col = mix(vec3(1.0, 0.55, 0.8), vec3(1.0, 0.92, 0.7), core);
  gl_FragColor = vec4(col * a * 1.3, a);
}`;

export class FoilPack {
  body: THREE.Mesh; strip: THREE.Mesh; glow: THREE.Mesh;
  private mats: THREE.ShaderMaterial[] = [];
  constructor(scene: THREE.Scene) {
    const p = paintPack();
    const mk = (face: HTMLCanvasElement, mask: HTMLCanvasElement, h: number, seed: number) => {
      const m = new THREE.ShaderMaterial({
        vertexShader: PACK_VERT, fragmentShader: PACK_FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: true,
        uniforms: { uFace: { value: tex(face) }, uMask: { value: tex(mask, false) }, uTime: { value: 0 }, uAlpha: { value: 1 }, uSeed: { value: seed } },
      });
      m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
      this.mats.push(m);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PW, h), m);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    // both meshes use the full canvas on a full-size plane so their jagged edges match exactly; only the strip moves
    this.body = mk(p.body, p.bodyMask, PH, 1);
    this.strip = mk(p.strip, p.stripMask, PH, 2);
    const gm = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } },
    });
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gm);
    this.glow.frustumCulled = false; this.glow.renderOrder = 20;
    scene.add(this.glow);
    this.hide();
  }
  hide() { this.body.visible = false; this.strip.visible = false; this.glow.visible = false; }
  /** x, y, z, rz and scale place the pack; tear 0..1 peels the strip off; flash 0..1 is the burst of light at the opening */
  pose(t: number, o: { x: number; y: number; z: number; rz: number; ry?: number; s: number; tear: number; alpha: number; flash: number }) {
    const vis = o.alpha > 0.005;
    this.body.visible = vis; this.strip.visible = vis && o.alpha > 0.005;
    for (const m of this.mats) { m.uniforms.uTime!.value = t; m.uniforms.uAlpha!.value = o.alpha; }
    const place = (m: THREE.Mesh) => { m.position.set(o.x, o.y, o.z); m.rotation.set(0, o.ry ?? 0, o.rz, 'YXZ'); m.scale.setScalar(o.s); };
    place(this.body);
    place(this.strip);
    // the strip pivots about its left end at the top and flies up and away
    const k = Math.min(1, Math.max(0, o.tear)), e = 1 - Math.pow(1 - k, 3);
    if (k > 0) {
      const pivotX = -PW / 2 * o.s, pivotY = (PH / 2 - PH * STRIP * 0.5) * o.s;
      const ang = -1.25 * e, c = Math.cos(o.rz), s = Math.sin(o.rz);
      // rotate the strip mesh about the pivot (in the pack's local frame), then carry it away
      const m = this.strip;
      m.rotation.set(0, o.ry ?? 0, o.rz + ang, 'YXZ');
      const dx = -pivotX, dy = -pivotY + 0;
      const rx = dx * Math.cos(ang) - dy * Math.sin(ang), ry2 = dx * Math.sin(ang) + dy * Math.cos(ang);
      const lx = pivotX + rx, ly = pivotY + ry2 - 0;
      m.position.set(o.x + (lx * c - ly * s) - 0.9 * e, o.y + (lx * s + ly * c) + 1.4 * e, o.z + 0.2 * e);
      void m;
      this.mats[1]!.uniforms.uAlpha!.value = o.alpha * (1 - Math.max(0, (k - 0.55) / 0.45));
    }
    this.glow.visible = o.flash > 0.001;
    if (this.glow.visible) {
      this.glow.position.set(o.x, o.y + PH / 2 * o.s * 0.92, o.z + 0.3);
      this.glow.scale.setScalar(1.6 + 3.6 * o.flash);
      (this.glow.material as THREE.ShaderMaterial).uniforms.uK!.value = o.flash;
    }
  }
}
export { measure };
