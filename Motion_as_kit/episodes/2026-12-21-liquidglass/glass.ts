// glass.ts: a liquid-glass refraction kit (my own implementation, written from what the Liquid Glass UI docs describe and what its public demos look like).
//
// A glass object is an SDF shape (rounded box / capsule, optionally smooth-united with a circular droplet) over a BACKDROP TEXTURE. For every pixel
// inside the shape the kit builds a convex bezel height profile, takes the surface normal from the SDF gradient, refracts a vertical ray with Snell's
// law and samples the backdrop at the displaced position (red, green and blue at slightly different strengths: chromatic dispersion), then adds the body
// tint / white veil, an inner light, rim lights, a Fresnel sky and a mirror of what lies just outside the rim, and a soft shadow outside.
// Each shape is drawn as ONE quad over its bounding rect, so the cost follows the glass area, not the frame. Shapes are drawn in the order given; a later
// shape does not see an earlier one (every shape bends the same backdrop).
//
//   const layer = new GlassLayer(W, H);                         // W x H = the backdrop's size in logical px
//   layer.render(renderer, comp, backdropTexture, shapes, outRT);   // copies the backdrop into outRT, then draws the glass on it
//
// Shapes are plain numbers in logical px (origin top-left, y down). A Scene must be a pure function of time: build `shapes` from the time every frame.
import * as THREE from 'three';
import { FSPass, SS_TAP, SS_TAP_GLSL, SCALE, makeRT, type Compositor } from '@engine/gl';
import { GLSL_COMMON } from '@engine/glsl/common';

export type RGB = [number, number, number];

export interface GlassShape {
  /** centre and size of the (rounded) box, px */
  x: number; y: number; w: number; h: number;
  /** corner radius; default h / 2 (a capsule) */
  r?: number;
  /** a circular droplet smooth-united with the box; k = blend distance (px): 0..k px of gap makes a gooey neck */
  drop?: { x: number; y: number; r: number; k: number } | null;
  /** width of the curved rim (px), thickness of the glass (px; refraction strength), magnification of the middle, index of refraction, dispersion (0..0.2) */
  bezel?: number; thick?: number; mag?: number; ior?: number; disp?: number;
  /** body tint (linear rgb) and its strength 0..1 */
  tint?: RGB; tintA?: number;
  /** 0..1: blur of what is seen through the glass (frosted glass) */
  frost?: number;
  /** white veil 0..1 over the body */
  veil?: number;
  /** strength of the rim lights, of the Fresnel sky, of the mirror of the surroundings on the rim */
  spec?: number; fres?: number; mirror?: number;
  /** colour of the rim lights (linear) */
  rim?: RGB;
  /** light from inside (a press lights the glass from its middle): strength and colour */
  glow?: number; glowCol?: RGB;
  /** soft shadow outside: strength 0..1, offset down (px), blur (px) */
  shadow?: number; shadowY?: number; shadowBlur?: number;
  /** the shadow's colour (linear; default a deep plum, never pure black) */
  shadowCol?: RGB;
  /** overall opacity (fade in / out) */
  alpha?: number;
  /** where the lights come from: rim facing this direction (px space, y down) is lit; default top-left */
  light?: [number, number];
}

const VERT = /* glsl */ `
precision highp float;
in vec3 position;
uniform vec4 uRect;
uniform vec2 uRes;
out vec2 vPx;
void main() {
  vPx = mix(uRect.xy, uRect.zw, position.xy);
  gl_Position = vec4(vPx.x / uRes.x * 2.0 - 1.0, 1.0 - vPx.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vPx;
out vec4 fragColor;
${GLSL_COMMON}
${SS_TAP_GLSL}
uniform sampler2D uBack;
uniform sampler2D uBlurA;
uniform sampler2D uBlurB;
uniform vec2 uRes;
uniform vec4 uBox;   // cx cy hx hy
uniform vec4 uDrop;  // cx cy r on
uniform vec4 uA;     // corner radius, k, bezel, thickness
uniform vec4 uB;     // magnification, ior, dispersion, frost
uniform vec4 uC;     // spec, fresnel, mirror, glow
uniform vec4 uD;     // shadow, shadow offset y, shadow blur, alpha
uniform vec4 uE;     // tint rgb, tint strength
uniform vec4 uF;     // rim rgb, veil
uniform vec3 uGlowCol;
uniform vec3 uShadowCol;
uniform vec2 uLight;

float sdRBox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float sdf(vec2 p) {
  float d = sdRBox(p - uBox.xy, uBox.zw, min(uA.x, min(uBox.z, uBox.w)));
  if (uDrop.w > 0.5) d = smin(d, length(p - uDrop.xy) - uDrop.z, max(uA.y, 0.001));
  return d;
}
vec2 grad(vec2 p) {
  const vec2 e = vec2(0.75, 0.0);
  return normalize(vec2(sdf(p + e.xy) - sdf(p - e.xy), sdf(p + e.yx) - sdf(p - e.yx)) + 1e-5);
}
vec2 toUv(vec2 px) { return vec2(px.x / uRes.x, 1.0 - px.y / uRes.y); }
vec3 backAt(vec2 px, float frost) {
  vec2 uv = toUv(px);
  vec3 s = texture(uBack, uv).rgb;
  if (frost <= 0.001) return s;
  vec2 o = vec2(mix(3.0, 26.0, frost)) / uRes;
  vec3 a = texture(uBlurA, uv).rgb;
  vec3 b = (texture(uBlurB, uv + vec2(o.x, o.y)).rgb + texture(uBlurB, uv + vec2(-o.x, o.y)).rgb + texture(uBlurB, uv + vec2(o.x, -o.y)).rgb + texture(uBlurB, uv + vec2(-o.x, -o.y)).rgb + 2.0 * texture(uBlurB, uv).rgb) / 6.0;
  return mix(s, mix(a, b, smoothstep(0.25, 0.8, frost)), smoothstep(0.0, 0.3, frost));
}

vec4 shade(vec2 p) {
  float d = sdf(p);
  float cov = 1.0 - smoothstep(-0.7, 0.7, d);
  float sh = 0.0;
  if (uD.x > 0.0) {
    float ds = sdf(p - vec2(0.0, uD.y));
    sh = uD.x * (1.0 - smoothstep(-uD.z * 0.5, uD.z, ds)) * (1.0 - cov);
  }
  if (cov <= 0.002) return vec4(uShadowCol * sh, sh);

  float e = max(-d, 0.0);
  float B = max(uA.z, 1.0), T = uA.w;
  float x = clamp(e / B, 0.0, 1.0);
  float u = 1.0 - x, u2 = u * u, u4 = u2 * u2;
  float hgt = pow(max(1.0 - u4, 1e-4), 0.25);                           // convex squircle bezel: 0 at the edge, 1 on the flat top
  float dh = u2 * u * pow(max(1.0 - u4, 3e-3), -0.75);                  // its slope
  float slope = min(dh, 7.0) * T / B;
  vec2 g = grad(p);                                                     // outward
  vec3 n = normalize(vec3(g * slope, 1.0));
  vec3 rf = refract(vec3(0.0, 0.0, -1.0), n, 1.0 / uB.y);
  vec2 off = rf.xy / max(-rf.z, 0.25) * (T * hgt + T * 0.2);
  vec2 c = uBox.xy;
  vec2 q = c + (p - c) / uB.x;
  float frost = uB.w;
  vec3 col;
  if (uB.z > 0.001 && frost < 0.05) col = vec3(backAt(q + off * (1.0 - uB.z), 0.0).r, backAt(q + off, 0.0).g, backAt(q + off * (1.0 + uB.z), 0.0).b);
  else col = backAt(q + off, frost);

  col = mix(col, uE.rgb, uE.a);
  col = mix(col, vec3(1.0), uF.w);
  float gl = uC.w;
  if (gl > 0.0) {
    vec2 gp = (p - c) / uBox.zw * vec2(0.8, 1.35);
    col += uGlowCol * gl * exp(-dot(gp, gp) * 1.5);
  }
  float facing = dot(g, normalize(uLight));
  float rimMask = smoothstep(0.03, 0.42, slope);
  vec3 L = uF.rgb * (pow(max(facing, 0.0), 2.0) * 0.95 + pow(max(-facing, 0.0), 3.0) * 0.40) * rimMask;
  L += uF.rgb * exp(-e * e / 3.2) * (0.20 + 0.50 * max(facing, 0.0));                                  // the thin edge line
  L += uF.rgb * 0.08 * exp(-pow((e - B * 0.95) / 2.4, 2.0)) * (0.6 + 0.4 * facing);                   // where the bezel meets the flat top
  col += L * uC.x;
  float kt = 1.0 - 0.7 * uE.a;                                                                          // tinted glass reflects less sky
  float fr = pow(1.0 - n.z, 1.8);
  vec3 mir = backAt(p + g * (B * 0.8 + 16.0), 0.0);
  col = mix(col, mir * 1.2 + 0.04, sat(fr * uC.z * 1.5 * kt));
  col = mix(col, vec3(0.95, 0.97, 1.0), sat(fr * uC.y * kt));
  col *= 1.0 - 0.20 * smoothstep(B * 0.9, 0.0, e) * (0.35 + 0.65 * sat(0.5 - 0.5 * facing));
  col += vec3(1.0) * 0.03 * sat(0.5 + (c.y - p.y) / (uBox.w * 2.0)) * uC.x * kt;
  return vec4(col * cov + uShadowCol * sh, cov + sh);
}

void main() {
  vec4 acc = vec4(0.0);
  for (int k = ssK0(); k < ssK1(); k++) acc += shade(vPx + rgss(k));
  acc *= ssWeight();
  fragColor = acc * uD.w;
}`;

const BLUR_FRAG = /* glsl */ `
uniform sampler2D src; uniform vec2 texel;
void main() {
  vec3 a = texture(src, vUv + texel * vec2(-2, -2)).rgb, b = texture(src, vUv + texel * vec2(0, -2)).rgb, c = texture(src, vUv + texel * vec2(2, -2)).rgb;
  vec3 d = texture(src, vUv + texel * vec2(-1, -1)).rgb, e = texture(src, vUv + texel * vec2(1, -1)).rgb;
  vec3 f = texture(src, vUv + texel * vec2(-2, 0)).rgb, g = texture(src, vUv).rgb, h = texture(src, vUv + texel * vec2(2, 0)).rgb;
  vec3 i = texture(src, vUv + texel * vec2(-1, 1)).rgb, j = texture(src, vUv + texel * vec2(1, 1)).rgb;
  vec3 k = texture(src, vUv + texel * vec2(-2, 2)).rgb, l = texture(src, vUv + texel * vec2(0, 2)).rgb, m = texture(src, vUv + texel * vec2(2, 2)).rgb;
  fragColor = vec4((d + e + i + j) * 0.125 + (a + b + g + f) * 0.03125 + (b + c + h + g) * 0.03125 + (f + g + l + k) * 0.03125 + (g + h + m + l) * 0.03125, 1.0);
}`;

let quadGeom: THREE.BufferGeometry | null = null;
function quad() {
  if (!quadGeom) {
    quadGeom = new THREE.BufferGeometry();
    quadGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
    quadGeom.setIndex([0, 1, 2, 2, 1, 3]);
  }
  return quadGeom;
}

const V4 = () => new THREE.Vector4();

export class GlassLayer {
  /** the output (when no target is given to render) */
  rt: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private meshes: THREE.Mesh[] = [];
  private b1: THREE.WebGLRenderTarget;
  private b2: THREE.WebGLRenderTarget;
  private b3: THREE.WebGLRenderTarget;
  private down: FSPass;
  private black: THREE.Texture;

  /** w x h: the backdrop's size in logical px (the shapes' coordinate system) */
  constructor(public w: number, public h: number, public maxShapes = 8, opts: { out?: boolean } = {}) {
    this.rt = makeRT(w, h, { depthBuffer: false });
    this.b1 = makeRT(Math.ceil(w / 2), Math.ceil(h / 2), { depthBuffer: false });
    this.b2 = makeRT(Math.ceil(w / 4), Math.ceil(h / 4), { depthBuffer: false });
    this.b3 = makeRT(Math.ceil(w / 8), Math.ceil(h / 8), { depthBuffer: false });
    this.down = new FSPass(BLUR_FRAG, { src: { value: null }, texel: { value: new THREE.Vector2() } });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    this.black.needsUpdate = true;
    void opts;
    for (let i = 0; i < maxShapes; i++) {
      const mat = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
        uniforms: {
          uRect: { value: V4() }, uRes: { value: new THREE.Vector2(w, h) }, uBack: { value: null }, uBlurA: { value: null }, uBlurB: { value: null },
          uBox: { value: V4() }, uDrop: { value: V4() }, uA: { value: V4() }, uB: { value: V4() }, uC: { value: V4() }, uD: { value: V4() }, uE: { value: V4() }, uF: { value: V4() },
          uGlowCol: { value: new THREE.Vector3() }, uShadowCol: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector2(-0.55, -0.83) }, ssTap: SS_TAP,
        },
        transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      });
      const m = new THREE.Mesh(quad(), mat);
      m.frustumCulled = false; m.renderOrder = i; m.visible = false;
      this.scene.add(m); this.meshes.push(m);
    }
  }

  /** blurred copies of the backdrop for frosted glass (1/4 and 1/8 size) */
  private blur(r: THREE.WebGLRenderer, comp: Compositor, back: THREE.Texture, px: [number, number]) {
    void comp;
    const u = this.down.u;
    u.src!.value = back; (u.texel!.value as THREE.Vector2).set(1 / px[0], 1 / px[1]); this.down.render(r, this.b1);
    u.src!.value = this.b1.texture; (u.texel!.value as THREE.Vector2).set(1 / this.b1.width, 1 / this.b1.height); this.down.render(r, this.b2);
    u.src!.value = this.b2.texture; (u.texel!.value as THREE.Vector2).set(1 / this.b2.width, 1 / this.b2.height); this.down.render(r, this.b3);
  }

  /**
   * Copy `back` into `out` (default: this.rt), then draw the glass shapes on it. `backPx` = the backdrop texture's size in device px
   * (default w x h times the output scale). `out` must not be the texture `back` comes from.
   */
  render(r: THREE.WebGLRenderer, comp: Compositor, back: THREE.Texture, shapes: GlassShape[], out: THREE.WebGLRenderTarget = this.rt, backPx: [number, number] = [this.w * SCALE, this.h * SCALE]) {
    const needBlur = shapes.some((s) => (s.frost ?? 0) > 0.001 && (s.alpha ?? 1) > 0.001);
    if (needBlur) this.blur(r, comp, back, backPx);
    comp.draw(r, back, out, { mode: 'replace', premult: false });
    let used = 0;
    for (const s of shapes) {
      if (used >= this.maxShapes) break;
      if ((s.alpha ?? 1) <= 0.002 || s.w < 1 || s.h < 1) continue;
      this.setup(this.meshes[used]!, s, back);
      used++;
    }
    for (let i = used; i < this.meshes.length; i++) this.meshes[i]!.visible = false;
    if (!used) return;
    r.setRenderTarget(out);
    r.render(this.scene, this.cam);
  }

  private setup(m: THREE.Mesh, s: GlassShape, back: THREE.Texture) {
    const u = (m.material as THREE.RawShaderMaterial).uniforms;
    const minD = Math.min(s.w, s.h);
    const bezel = s.bezel ?? minD * 0.34, thick = s.thick ?? bezel * 1.5;
    const shadow = s.shadow ?? 0.32, shadowY = s.shadowY ?? minD * 0.2, shadowBlur = s.shadowBlur ?? minD * 0.55;
    const tint = s.tint ?? [0, 0, 0], rim = s.rim ?? [1, 1, 1], glowCol = s.glowCol ?? [1, 1, 1];
    u.uBack!.value = back; u.uBlurA!.value = this.b2.texture; u.uBlurB!.value = this.b3.texture;
    (u.uBox!.value as THREE.Vector4).set(s.x, s.y, s.w / 2, s.h / 2);
    const dp = s.drop;
    (u.uDrop!.value as THREE.Vector4).set(dp ? dp.x : 0, dp ? dp.y : 0, dp ? dp.r : 0, dp ? 1 : 0);
    (u.uA!.value as THREE.Vector4).set(s.r ?? minD / 2, dp ? dp.k : 0, bezel, thick);
    (u.uB!.value as THREE.Vector4).set(s.mag ?? 1, s.ior ?? 1.5, s.disp ?? 0.07, s.frost ?? 0);
    (u.uC!.value as THREE.Vector4).set(s.spec ?? 1, s.fres ?? 0.3, s.mirror ?? 0.4, s.glow ?? 0);
    (u.uD!.value as THREE.Vector4).set(shadow, shadowY, shadowBlur, s.alpha ?? 1);
    (u.uE!.value as THREE.Vector4).set(tint[0], tint[1], tint[2], s.tintA ?? 0);
    (u.uF!.value as THREE.Vector4).set(rim[0], rim[1], rim[2], s.veil ?? 0);
    (u.uGlowCol!.value as THREE.Vector3).set(glowCol[0], glowCol[1], glowCol[2]);
    const sc = s.shadowCol ?? [0.012, 0.004, 0.03];
    (u.uShadowCol!.value as THREE.Vector3).set(sc[0], sc[1], sc[2]);
    (u.uLight!.value as THREE.Vector2).set(s.light?.[0] ?? -0.55, s.light?.[1] ?? -0.83);
    // the quad: the box (and the droplet), plus room for the shadow
    let x0 = s.x - s.w / 2, x1 = s.x + s.w / 2, y0 = s.y - s.h / 2, y1 = s.y + s.h / 2;
    if (dp) { x0 = Math.min(x0, dp.x - dp.r); x1 = Math.max(x1, dp.x + dp.r); y0 = Math.min(y0, dp.y - dp.r); y1 = Math.max(y1, dp.y + dp.r); }
    const pad = shadow > 0 ? shadowBlur * 1.15 + Math.abs(shadowY) + 6 : 6;
    (u.uRect!.value as THREE.Vector4).set(x0 - pad, y0 - pad, x1 + pad, y1 + pad);
    m.visible = true;
  }

  dispose() { this.rt.dispose(); this.b1.dispose(); this.b2.dispose(); this.b3.dispose(); for (const m of this.meshes) (m.material as THREE.Material).dispose(); }
}

// ------------------------------------------------------------------ motion helpers shared by the widgets
/** a damped spring response (0 -> 1 with overshoot) of the time since `t0`; `f` = frequency (Hz), `z` = damping ratio */
export function spring(t: number, t0: number, f = 3.2, z = 0.42) {
  const tt = t - t0;
  if (tt <= 0) return 0;
  const w = Math.PI * 2 * f, wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * tt) * (Math.cos(wd * tt) + (z * w / wd) * Math.sin(wd * tt));
}
/** smooth 0..1 */
export const sstep = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export const mixN = (a: number, b: number, k: number) => a + (b - a) * k;
