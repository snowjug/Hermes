// Liquid-glass toolkit for the Liquid Glass Short (own code, not shared): an aurora wallpaper that loops exactly, a blurred
// copy of the backdrop (frost), and a glass pass that draws one SDF shape (a rounded box, optionally smooth-unioned with a
// droplet) as a lens: a squircle bezel profile gives a surface normal, Snell's law bends the backdrop sample (per colour
// channel for dispersion), Fresnel + a mirrored rim + two rim lights + a thin edge ring + a soft shadow finish it.
// One quad per shape (cost = glass area). The shading is supersampled with the engine's rotated-grid taps (SS_TAP), which the
// motion-blur sub-frames share, so 4 samples give 4x AA for free.
import * as THREE from 'three';
import { FSPass, W, H, SS_TAP, SS_TAP_GLSL, makeRT } from '@engine/gl';
import { GLSL_COMMON } from '@engine/glsl/common';

export type RGB = [number, number, number];

// ------------------------------------------------------------------------------------------------ aurora wallpaper
// Looks like curtains of light: three ribbons with a sharp lower edge and a long plume above, fine vertical rays, a deep indigo
// ground. Time only enters through uPh (radians over the clip), as sin/cos of whole multiples or as a circle in noise space, so
// the picture at the end of the clip equals the picture at the start.
const AURORA_GLSL = /* glsl */ `
uniform float uPh;       // 2*pi * t / loop length
uniform float uScroll;   // px the wallpaper is shifted up (parallax)
uniform float uMood;     // 0 cool .. 1 warm (the catch beat)
uniform float uGain;
uniform float uZoom;     // half of the camera's zoom: the sky follows the dolly (1 = the screen as it is)
vec2 lp(float a, float r) { return r * vec2(cos(uPh + a), sin(uPh + a)); }
// one curtain: returns its colour contribution
vec3 curtain(vec2 p, float y0, float amp, float k1, float k2, float seed, float wid, vec3 low, vec3 mid, vec3 top, float n1, float n2) {
  float x = p.x;
  float wob = 0.30 * sin(x * k1 + n1 * uPh + seed) + 0.16 * sin(x * k2 - n2 * uPh + seed * 2.3) + 0.62 * snoise(vec2(x * 1.25 + seed, 0.0) + lp(seed, 0.55));
  float yc = y0 + amp * wob;
  float t = (p.y - yc) / wid;                       // >0 below the centre line
  float lower = exp(-t * t * 4.2);
  float upper = exp(min(t, 0.0) * 1.35);
  float I = t > 0.0 ? lower : upper;
  // fine vertical rays, longer in the plume
  float rays = 0.60 + 0.40 * snoise(vec2(x * 46.0 + seed * 7.0, p.y * 1.6) + lp(seed * 3.0, 0.3));
  rays = mix(1.0, rays, smoothstep(0.1, -0.5, t));
  float body = I * (0.28 + 0.80 * rays);
  float h = clamp(-t, 0.0, 1.8);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.55, h));
  c = mix(c, top, smoothstep(0.45, 1.5, h));
  // a soft bright edge at the lower rim of the curtain
  float edge = exp(-pow((t - 0.05) * 6.0, 2.0));
  return c * body + low * edge * 0.26;
}
void main() {
  vec2 q = vec2(vUv.x, 1.0 - vUv.y);                          // y down, 0..1
  vec2 qz = (q - vec2(0.5, 0.45)) / uZoom + vec2(0.5, 0.45);   // the sky follows the camera's dolly; the screen-bound falloffs below keep using q
  vec2 p = vec2(qz.x, qz.y * 1.7778 + uScroll / 1080.0);          // width units
  vec3 cInk = C_INK, cInk2 = C_INK2;
  vec3 col = mix(cInk * 0.85, cInk2 * 1.15, smoothstep(0.0, 1.0, q.y));
  // a violet haze under everything
  col += C_SIGNAL * 0.10 * exp(-pow((q.x - 0.45 + 0.10 * sin(uPh)) * 1.6, 2.0) - pow((q.y - 0.55) * 1.5, 2.0));
  vec3 mint = C_ACID, vio = C_SIGNAL, pink = C_BLOOD, lpink = C_EMBER;
  vec3 mintW = mix(mint, C_EMBER * 0.9, uMood * 0.65), vioW = mix(vio, C_BLOOD, uMood * 0.55);
  vec3 a = curtain(p, 0.46, 0.17, 5.2, 11.0, 1.3, 0.38, mix(mintW, vioW, 0.35) * 0.9, vioW * 1.0, lpink * 0.8, 1.0, 2.0);
  vec3 b = curtain(p + vec2(0.0, -0.10), 1.02, 0.20, 4.1, 9.0, 4.1, 0.42, vio * 1.0, mix(pink, vio, 0.4) * 0.95, mint * 0.5, 1.0, 1.0);
  vec3 c = curtain(p + vec2(0.0, 0.18), 1.30, 0.22, 3.4, 8.0, 7.7, 0.46, mintW * 0.7, vioW * 0.85, pink * 0.7, 2.0, 1.0);
  col += (a * 0.64 + b * 0.66 + c * 0.44) * uGain;
  // bottom and top falloff so captions and tags sit on calm colour
  col *= 1.0 - 0.38 * smoothstep(0.74, 1.0, q.y);
  col *= 1.0 - 0.20 * smoothstep(0.14, 0.0, q.y);
  // soft bokeh dust, drifting once around the clip
  vec2 gp = vec2(qz.x * 9.0, p.y * 9.0 * 0.5625) + vec2(uPh * 0.0, 0.0);
  vec2 cell = floor(gp);
  float hh = hash12(cell);
  vec2 ctr = cell + 0.5 + 0.32 * vec2(sin(uPh + hh * 6.28), cos(uPh * 1.0 + hh * 9.0));
  float dd = length(gp - ctr);
  col += step(0.74, hh) * (1.0 - smoothstep(0.0, 0.10 + 0.07 * hash12(cell + 3.0), dd)) * 0.05 * mix(C_BONE, lpink, 0.5);
  fragColor = vec4(max(col, 0.0), 1.0);
}`;

export class Wallpaper {
  rt = makeRT(W / 2, H / 2, { depthBuffer: false, pxScale: 1 });
  pass = new FSPass(AURORA_GLSL, { uPh: { value: 0 }, uScroll: { value: 0 }, uMood: { value: 0 }, uGain: { value: 1 }, uZoom: { value: 1 } });
  render(renderer: THREE.WebGLRenderer, o: { ph: number; scroll?: number; mood?: number; gain?: number; zoom?: number }) {
    const u = this.pass.u;
    u.uPh!.value = o.ph; u.uScroll!.value = o.scroll ?? 0; u.uMood!.value = o.mood ?? 0; u.uGain!.value = o.gain ?? 1; u.uZoom!.value = o.zoom ?? 1;
    this.pass.render(renderer, this.rt);
    return this.rt.texture;
  }
}

// ------------------------------------------------------------------------------------------------ glass
export interface Drop { x: number; y: number; w: number; h: number; r?: number; k: number }
export interface GlassShape {
  /** centre and FULL size of the body (px, y down) and its corner radius (default: a capsule) */
  x: number; y: number; w: number; h: number; r?: number;
  /** a droplet smooth-unioned with the body: the gooey neck is the union with blend width k */
  drop?: Drop;
  /** bezel width and surface height (px), refractive index, dispersion (ior spread), centre magnification */
  bezel?: number; thick?: number; ior?: number; disp?: number; mag?: number;
  /** 0 clear .. 1 frosted .. 2 very frosted */
  frost?: number;
  tint?: RGB; tintA?: number;
  spec?: number; fres?: number; mirror?: number; gloss?: number;
  glow?: RGB; glowA?: number; glowX?: number; glowY?: number; glowR?: number;
  shadow?: number; shadowBlur?: number; shadowDx?: number; shadowDy?: number; shadowCol?: RGB;
  alpha?: number;
}

const GLASS_VERT = /* glsl */ `precision highp float;
in vec3 position;
uniform vec4 uBox; uniform vec2 uRes;
void main() {
  vec2 px = mix(uBox.xy, uBox.zw, position.xy * 0.5 + 0.5);
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
}`;

const GLASS_FRAG = /* glsl */ `precision highp float;
precision highp int;
out vec4 fragColor;
${GLSL_COMMON}
${SS_TAP_GLSL}
uniform sampler2D uBack; uniform sampler2D uFrostA; uniform sampler2D uFrostB;
uniform vec2 uRes;
uniform vec4 uA;      // body: cx, cy, hw, hh
uniform vec4 uB;      // droplet: cx, cy, hw, hh (hw <= 0: none)
uniform vec3 uR;      // body radius, droplet radius, union k
uniform vec4 uO1;     // bezel, thick, ior, disp
uniform vec4 uO2;     // mag, frost, spec, fres
uniform vec4 uTint;   // rgb, a
uniform vec4 uM;      // mirror, glowA, shadowA, shadowBlur
uniform vec4 uGl;     // glow rgb, glow radius
uniform vec4 uG2;     // glow x, glow y, shadow dx, shadow dy
uniform vec4 uSh;     // shadow rgb, gloss
uniform float uAlpha;

float gRBox(vec2 p, vec2 b, float r) {
  r = min(r, min(b.x, b.y));
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
float gField(vec2 p) {
  float a = gRBox(p - uA.xy, uA.zw, uR.x);
  if (uB.z <= 0.0) return a;
  float b = gRBox(p - uB.xy, uB.zw, uR.y);
  return uR.z > 0.5 ? smin(a, b, uR.z) : min(a, b);
}
vec2 gUv(vec2 P) { return vec2(P.x / uRes.x, 1.0 - P.y / uRes.y); }
vec3 gTap(vec2 P, float fr) {
  vec2 uv = gUv(P);
  vec3 s = texture(uBack, uv).rgb;
  if (fr <= 0.0) return s;
  s = mix(s, texture(uFrostA, uv).rgb, clamp(fr, 0.0, 1.0));
  if (fr > 1.0) s = mix(s, texture(uFrostB, uv).rgb, clamp(fr - 1.0, 0.0, 1.0));
  return s;
}
vec4 gShade(vec2 P) {
  float d = gField(P);
  float shA = 0.0;
  if (uM.z > 0.0) {
    float ds = gField(P - uG2.zw);
    shA = uM.z * (1.0 - smoothstep(-uM.w * 0.55, uM.w, ds));
  }
  float cov = 1.0 - smoothstep(-0.8, 0.8, d);
  if (cov <= 0.002) return vec4(uSh.rgb * shA, shA);
  vec2 C = uA.xy;
  float e = max(-d, 0.0);
  vec2 g = vec2(gField(P + vec2(1.0, 0.0)) - gField(P - vec2(1.0, 0.0)), gField(P + vec2(0.0, 1.0)) - gField(P - vec2(0.0, 1.0)));
  g = dot(g, g) > 1e-8 ? normalize(g) : vec2(0.0, -1.0);
  float B = max(uO1.x, 1.0), T = uO1.y;
  float x = clamp(e / B, 0.0, 1.0);
  float om = 1.0 - x, o4 = om * om * om * om;
  float hN = pow(max(1.0 - o4, 0.0), 0.25);
  float dhN = om * om * om * pow(max(1.0 - o4, 1e-3), -0.75);
  float h = T * hN;
  float slope = min((T / B) * dhN, 5.0);
  vec3 n = normalize(vec3(g * slope, 1.0));
  vec3 I = vec3(0.0, 0.0, -1.0);
  float gap = T * 0.5;
  float fr = uO2.y;
  vec3 col;
  {
    vec3 R0 = refract(I, n, 1.0 / (uO1.z - uO1.w)), R1 = refract(I, n, 1.0 / uO1.z), R2 = refract(I, n, 1.0 / (uO1.z + uO1.w));
    vec2 P0 = C + (P - C) / uO2.x;
    col.r = gTap(P0 + R0.xy / max(-R0.z, 0.1) * (h + gap), fr).r;
    col.g = gTap(P0 + R1.xy / max(-R1.z, 0.1) * (h + gap), fr).g;
    col.b = gTap(P0 + R2.xy / max(-R2.z, 0.1) * (h + gap), fr).b;
  }
  float frs = pow(1.0 - clamp(n.z, 0.0, 1.0), 1.8);
  float kt = 1.0 - 0.7 * uTint.a;                                   // tinted glass reflects less sky
  vec2 Ld = normalize(vec2(-0.6, -0.8));                            // the key light: top left
  float facing = dot(g, Ld);
  col = mix(col, uTint.rgb * (0.5 + 0.95 * luma(col)), uTint.a);
  // light from inside (a press lights the glass from its middle)
  if (uM.y > 0.0) {
    vec2 gq = (P - uG2.xy) / max(uGl.w, 1.0);
    col += uGl.rgb * uM.y * exp(-dot(gq, gq) * 2.4);
  }
  // the rim: what lies just outside, mirrored, then the sky, then the lights that follow the bezel
  if (uM.x > 0.0) {
    vec3 env = gTap(P + g * (14.0 + 0.8 * B * (1.0 - x)), 1.0);
    col = mix(col, env * 1.2 + vec3(0.03), clamp(frs * uM.x * 1.5 * kt, 0.0, 0.9));
  }
  col = mix(col, vec3(0.93, 0.96, 1.0), clamp(frs * uO2.w * 0.5 * kt, 0.0, 0.85));
  float rimMask = smoothstep(0.05, 0.6, slope) * (1.0 - smoothstep(0.0, 0.62, x));
  vec3 rimC = vec3(1.0, 0.97, 1.0);
  vec3 Lr = rimC * (pow(max(facing, 0.0), 2.0) * 0.8 + pow(max(-facing, 0.0), 3.0) * 0.32) * rimMask;
  Lr += rimC * exp(-e * e / 3.0) * (0.22 + 0.50 * max(facing, 0.0));                       // the thin edge line
  Lr += rimC * 0.02 * exp(-pow((e - B * 0.95) / 2.4, 2.0)) * (0.6 + 0.4 * facing);        // where the bezel meets the flat top
  col += Lr * uO2.z * uSh.w;
  vec3 H1 = normalize(normalize(vec3(-0.55, -0.72, 0.42)) + vec3(0.0, 0.0, 1.0));
  vec3 H2 = normalize(normalize(vec3(0.62, 0.70, 0.35)) + vec3(0.0, 0.0, 1.0));
  col += rimC * (pow(max(dot(n, H1), 0.0), 140.0) * 1.2 + pow(max(dot(n, H2), 0.0), 90.0) * 0.6) * uO2.z;
  col *= 1.0 - 0.22 * smoothstep(B * 0.9, 0.0, e) * (0.35 + 0.65 * clamp(0.5 - 0.5 * facing, 0.0, 1.0));
  col += uSh.w * 0.035 * smoothstep(0.55, -0.1, (P.y - (C.y - uA.w)) / (2.0 * uA.w)) * kt;
  vec3 rgb = col * cov + uSh.rgb * shA * (1.0 - cov);
  return vec4(rgb, cov + shA * (1.0 - cov));
}
void main() {
  vec2 P0 = vec2(gl_FragCoord.x, uRes.y * PX_SCALE - gl_FragCoord.y) / PX_SCALE;
  vec4 acc = vec4(0.0);
  for (int k = ssK0(); k < ssK1(); k++) acc += gShade(P0 + rgss(k) / PX_SCALE);
  acc *= ssWeight();
  fragColor = acc * uAlpha;
}`;

const BLUR_DOWN = /* glsl */ `uniform sampler2D src; uniform vec2 texel;
void main() {
  vec3 c = texture(src, vUv + texel * vec2(-1.0, -1.0)).rgb + texture(src, vUv + texel * vec2(1.0, -1.0)).rgb
         + texture(src, vUv + texel * vec2(-1.0, 1.0)).rgb + texture(src, vUv + texel * vec2(1.0, 1.0)).rgb;
  fragColor = vec4(c * 0.25, 1.0);
}`;
const BLUR_1D = /* glsl */ `uniform sampler2D src; uniform vec2 dir;
void main() {
  vec3 c = texture(src, vUv).rgb * 0.2270270270;
  c += (texture(src, vUv + dir * 1.3846153846).rgb + texture(src, vUv - dir * 1.3846153846).rgb) * 0.3162162162;
  c += (texture(src, vUv + dir * 3.2307692308).rgb + texture(src, vUv - dir * 3.2307692308).rgb) * 0.0702702703;
  fragColor = vec4(c, 1.0);
}`;

export class GlassKit {
  private a1 = makeRT(W / 4, H / 4, { depthBuffer: false, pxScale: 1 });
  private a2 = makeRT(W / 4, H / 4, { depthBuffer: false, pxScale: 1 });
  private b1 = makeRT(W / 16, H / 16, { depthBuffer: false, pxScale: 1 });
  private b2 = makeRT(W / 16, H / 16, { depthBuffer: false, pxScale: 1 });
  private down = new FSPass(BLUR_DOWN, { src: { value: null }, texel: { value: new THREE.Vector2() } });
  private blur = new FSPass(BLUR_1D, { src: { value: null }, dir: { value: new THREE.Vector2() } });
  private mat: THREE.RawShaderMaterial;
  private mesh: THREE.Mesh;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  frostA = this.a1.texture;
  frostB = this.b1.texture;

  constructor() {
    const v4 = () => ({ value: new THREE.Vector4() });
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: GLASS_VERT,
      fragmentShader: GLASS_FRAG,
      uniforms: {
        uBack: { value: null }, uFrostA: { value: this.a1.texture }, uFrostB: { value: this.b1.texture },
        uRes: { value: new THREE.Vector2(W, H) }, uBox: v4(),
        uA: v4(), uB: v4(), uR: { value: new THREE.Vector3() }, uO1: v4(), uO2: v4(), uTint: v4(), uM: v4(), uGl: v4(), uG2: v4(), uSh: v4(),
        uAlpha: { value: 1 }, ssTap: SS_TAP,
      },
      depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  /** Blur the backdrop twice (about 20 px and 70 px) for frosted glass and for the mirrored rim. */
  frost(renderer: THREE.WebGLRenderer, back: THREE.Texture) {
    const d = this.down.u, b = this.blur.u;
    d.src!.value = back; (d.texel!.value as THREE.Vector2).set(1 / W, 1 / H);
    this.down.render(renderer, this.a1);
    for (let i = 0; i < 2; i++) {
      b.src!.value = this.a1.texture; (b.dir!.value as THREE.Vector2).set(2 / this.a1.width, 0); this.blur.render(renderer, this.a2);
      b.src!.value = this.a2.texture; (b.dir!.value as THREE.Vector2).set(0, 2 / this.a1.height); this.blur.render(renderer, this.a1);
    }
    d.src!.value = this.a1.texture; (d.texel!.value as THREE.Vector2).set(1 / this.a1.width, 1 / this.a1.height);
    this.down.render(renderer, this.b1);
    for (let i = 0; i < 2; i++) {
      b.src!.value = this.b1.texture; (b.dir!.value as THREE.Vector2).set(1.6 / this.b1.width, 0); this.blur.render(renderer, this.b2);
      b.src!.value = this.b2.texture; (b.dir!.value as THREE.Vector2).set(0, 1.6 / this.b1.height); this.blur.render(renderer, this.b1);
    }
  }

  /** Draw the shapes (in order) over `out`, which must already hold the backdrop; `back` is the backdrop texture they refract. */
  draw(renderer: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget, back: THREE.Texture, shapes: GlassShape[]) {
    const u = this.mat.uniforms;
    u.uBack!.value = back;
    renderer.setRenderTarget(out);
    for (const s of shapes) {
      const a = s.alpha ?? 1;
      if (a <= 0.002 || s.w <= 1 || s.h <= 1) continue;
      const hw = s.w / 2, hh = s.h / 2;
      let x0 = s.x - hw, x1 = s.x + hw, y0 = s.y - hh, y1 = s.y + hh;
      if (s.drop) {
        const dw = s.drop.w / 2, dh = s.drop.h / 2;
        x0 = Math.min(x0, s.drop.x - dw - s.drop.k * 0.3); x1 = Math.max(x1, s.drop.x + dw + s.drop.k * 0.3);
        y0 = Math.min(y0, s.drop.y - dh - s.drop.k * 0.3); y1 = Math.max(y1, s.drop.y + dh + s.drop.k * 0.3);
      }
      const sb = s.shadow ? (s.shadowBlur ?? 40) * 1.25 : 0, sdx = s.shadowDx ?? 0, sdy = s.shadowDy ?? 22;
      const m = 6;
      const bx0 = x0 - m - Math.max(0, sb - sdx), bx1 = x1 + m + Math.max(0, sb + sdx), by0 = y0 - m - Math.max(0, sb - sdy), by1 = y1 + m + Math.max(0, sb + sdy);
      (u.uBox!.value as THREE.Vector4).set(Math.max(0, bx0), Math.max(0, by0), Math.min(W, bx1), Math.min(H, by1));
      if (u.uBox!.value.z <= u.uBox!.value.x || u.uBox!.value.w <= u.uBox!.value.y) continue;
      (u.uA!.value as THREE.Vector4).set(s.x, s.y, hw, hh);
      const dr = s.drop;
      (u.uB!.value as THREE.Vector4).set(dr ? dr.x : 0, dr ? dr.y : 0, dr ? dr.w / 2 : 0, dr ? dr.h / 2 : 0);
      (u.uR!.value as THREE.Vector3).set(s.r ?? Math.min(hw, hh), dr ? dr.r ?? Math.min(dr.w, dr.h) / 2 : 0, dr ? dr.k : 0);
      (u.uO1!.value as THREE.Vector4).set(s.bezel ?? Math.min(hw, hh) * 0.55, s.thick ?? 40, s.ior ?? 1.5, s.disp ?? 0.05);
      (u.uO2!.value as THREE.Vector4).set(s.mag ?? 1, s.frost ?? 0, s.spec ?? 1, s.fres ?? 1);
      const t = s.tint ?? [0, 0, 0];
      (u.uTint!.value as THREE.Vector4).set(t[0], t[1], t[2], s.tintA ?? 0);
      (u.uM!.value as THREE.Vector4).set(s.mirror ?? 0.6, s.glowA ?? 0, s.shadow ?? 0, s.shadowBlur ?? 40);
      const gl = s.glow ?? [1, 1, 1];
      (u.uGl!.value as THREE.Vector4).set(gl[0], gl[1], gl[2], s.glowR ?? Math.max(hw, hh));
      (u.uG2!.value as THREE.Vector4).set(s.glowX ?? s.x, s.glowY ?? s.y, sdx, sdy);
      const sc = s.shadowCol ?? [0.01, 0.008, 0.05];
      (u.uSh!.value as THREE.Vector4).set(sc[0], sc[1], sc[2], s.gloss ?? 1);
      u.uAlpha!.value = a;
      renderer.render(this.scene, this.cam);
    }
  }
}
