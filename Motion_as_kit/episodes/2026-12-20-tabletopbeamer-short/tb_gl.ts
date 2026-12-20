// The two GPU passes of the Short's table: the arcane FOG FIELD (half resolution, in table space) and the TABLE pass (full resolution: the keystoned
// projected image = battlemap + fog with soft holes and a violet rim, the DLP pixel grid, the lens falloff, the table's own rim, the black room).
import * as THREE from 'three';
import { FSPass, makeRT } from '@engine/gl';
import { TW, TH, SCX, SCY, type Align, type Cam } from '@ep/tb_look';

const FOG_GLSL = /* glsl */ `
uniform vec2 uTab; uniform float uT1; uniform float uT2; uniform float uMix;
// r = how thick the fog is (0..1), g = the glowing veins (ridged noise), both of the same slowly churning field
vec3 fogAt(vec2 p, float t) {
  vec2 q = p / 700.0;
  vec2 w1 = vec2(snoise(vec3(q * 0.8, t * 0.10)), snoise(vec3(q * 0.8 + 7.3, t * 0.10 + 2.0)));
  vec2 qq = q + 0.6 * w1 + vec2(0.018, 0.026) * t;
  float base = smoothstep(-0.5, 0.62, fbm(vec3(qq * 1.3, t * 0.07), 4));              // soft billows
  float r1 = 1.0 - abs(snoise(vec3(qq * 1.9 + 3.0, t * 0.11)));
  float r2 = 1.0 - abs(snoise(vec3(qq * 3.6 + 11.0, t * 0.15 + 5.0)));
  float vein = pow(r1, 15.0) + 0.45 * pow(r2, 22.0);
  return vec3(base, vein, 0.0);
}
void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uTab;
  vec3 a = fogAt(p, uT1);
  if (uMix > 0.001) a = mix(a, fogAt(p, uT2), uMix);   // the loop: the last second melts into the field of the first frame
  fragColor = vec4(a, 1.0);
}`;

const TABLE_GLSL = /* glsl */ `
uniform sampler2D uMap; uniform sampler2D uFog;
uniform vec2 uRes; uniform vec2 uScr; uniform vec2 uTab; uniform vec4 uCam; uniform vec2 uDrift; uniform vec4 uAl;
uniform float uTime, uFogAmt, uTableOn, uGain, uRim, uSpill, uPix, uMapAmt;
uniform vec4 uHole[8]; uniform vec4 uSeg[4]; uniform vec2 uSegR[4];
float sdRound(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
void main() {
  vec2 sp = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  float s = uCam.x;
  vec2 w = (sp - uScr - uDrift) / s + uCam.yz;                 // table px under this screen px
  vec2 c0 = uTab * 0.5;
  vec2 d = w - c0 - uAl.zw;                                    // the projected image: rotated, keystoned and shifted against the table until the calibration snaps
  float cr = cos(uAl.y), sr = sin(uAl.y);
  d = vec2(cr * d.x + sr * d.y, -sr * d.x + cr * d.y);
  float ks = 1.0 + uAl.x * (d.y / uTab.y);
  vec2 q = vec2(d.x / ks, d.y) + c0;                           // image px
  vec2 qc = clamp(q, vec2(0.0), uTab);
  vec2 uv = vec2(qc.x / uTab.x, 1.0 - qc.y / uTab.y);

  vec3 col = texture(uMap, uv).rgb * uGain * uMapAmt;
  if (uFogAmt > 0.001) {
    vec4 f = texture(uFog, uv);
    float dn = f.r, vn = f.g;
    float clr = 0.0;                                           // how clear the fog is here: the union of the soft holes the plate opens
    for (int i = 0; i < 8; i++) { vec4 h = uHole[i]; if (h.z > 0.5) clr = max(clr, 1.0 - smoothstep(h.z - h.w, h.z + h.w, length(q - h.xy))); }
    for (int j = 0; j < 4; j++) {
      vec2 sr2 = uSegR[j];
      if (sr2.x > 0.5) {
        vec4 sg = uSeg[j]; vec2 pa = q - sg.xy, ba = sg.zw - sg.xy;
        float hh = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-3), 0.0, 1.0);
        clr = max(clr, 1.0 - smoothstep(sr2.x - sr2.y, sr2.x + sr2.y, length(pa - ba * hh)));
      }
    }
    float cl = smoothstep(0.30, 0.70, clr + (dn - 0.5) * 0.5 * (1.0 - abs(2.0 * clr - 1.0)));   // the edge of a hole churns with the fog
    float fogA = uFogAmt * (1.0 - cl) * 0.985;
    vec3 fogC = mix(vec3(0.004, 0.004, 0.032), C_BLOOD * 0.52, smoothstep(0.12, 0.72, dn));
    fogC = mix(fogC, C_SIGNAL * 0.42, smoothstep(0.55, 1.0, dn) * 0.75);
    fogC += (C_EMBER * 0.95 + C_ACID * 0.07) * vn * (0.22 + 0.78 * dn);
    // stars in the fog
    vec2 cell = floor(q / 10.0); float hh2 = hash12(cell);
    if (hh2 > 0.965) {
      vec2 cc = (vec2(hash12(cell + 3.1), hash12(cell + 7.7)) * 0.6 + 0.2) * 10.0;
      float dd = length(q - (cell * 10.0 + cc));
      float tw = 0.5 + 0.5 * sin(uTime * floor(5.0 + 12.0 * hh2) + hh2 * 40.0);
      fogC += C_EMBER * 2.4 * exp(-dd * dd / 2.6) * tw;
    }
    col = mix(col, fogC, fogA);
    // the rim of light where the fog parts: violet, a thin hot core and a wider aura
    float edge = clamp(1.0 - abs(2.0 * clr - 1.0), 0.0, 1.0);
    float rimM = (pow(edge, 3.0) * 1.0 + pow(edge, 10.0) * 0.8) * smoothstep(0.015, 0.2, clr) * (1.0 - smoothstep(0.88, 0.995, clr));
    col += (C_SIGNAL * 1.0 + C_EMBER * 0.9 * pow(edge, 6.0)) * rimM * uRim * (0.55 + 0.45 * dn);
  }
  col *= 1.0 + 0.05 * snoise(q * 0.013 + 7.0);                                          // the surface under the light is not a screen: it is uneven
  vec2 vq = (q / uTab - 0.5) * vec2(1.0, uTab.y / uTab.x);
  col *= 1.0 - 0.34 * dot(vq, vq) * 1.4;                       // the lens: the image falls off towards its corners
  col *= 1.0 - uPix * max(step(3.0, mod(FRAG_PX.x, 4.0)), step(3.0, mod(FRAG_PX.y, 4.0)));   // the DLP pixel grid

  float aa = 1.3 / s;
  vec2 inq = smoothstep(vec2(0.0), vec2(aa), q) * (1.0 - smoothstep(uTab - aa, uTab, q));
  float inImg = inq.x * inq.y;
  float sd = sdRound(w - c0, uTab * 0.5, 18.0);                // < 0 on the table, > 0 beyond its edge (the wooden rim, then the black room)
  float onTable = 1.0 - smoothstep(-0.7 / s, 0.7 / s, sd);
  vec3 outc = col * inImg * onTable;
  outc += col * inImg * (1.0 - onTable) * uSpill * 0.14;       // an image that overshoots the table lights the floor a little
  float band = smoothstep(0.0, 0.8 / s, sd) * (1.0 - smoothstep(32.0, 32.0 + 1.0 / s, sd));
  // the table's own frame: walnut, grain along the edge, lit by whatever light reaches it, a bevel that glints
  if (band > 0.002) {
    vec2 dd = w - c0;
    bool lr = abs(dd.x) * uTab.y > abs(dd.y) * uTab.x;
    vec2 gp = lr ? vec2(w.x * 0.13, w.y * 0.006) : vec2(w.y * 0.13, w.x * 0.006);
    float grain = 0.55 + 0.3 * snoise(gp);
    vec3 wood = mix(vec3(0.020, 0.010, 0.006), vec3(0.090, 0.046, 0.024), clamp(grain, 0.0, 1.0));
    float bevel = 1.0 - smoothstep(0.0, 32.0, sd);
    vec3 lightOn = mix(vec3(0.20, 0.34, 0.13), vec3(0.26, 0.19, 0.52), uFogAmt) + vec3(0.012, 0.010, 0.022);   // the rim is lit by the room's bounce: one soft tint, no streaks
    outc += wood * lightOn * (1.4 + 3.6 * bevel) * band;
  }
  outc += col * exp(-pow((sd - 0.4) * s / 1.4, 2.0)) * 0.55 * (0.4 + 0.6 * inImg);   // the lit edge of the bevel
  fragColor = vec4(outc * uTableOn, 1.0);
}`;

export interface Hole { x: number; y: number; r: number; soft: number }
export interface Seg { ax: number; ay: number; bx: number; by: number; r: number; soft: number }
export interface TableState {
  cam: Cam; align: Align; time: number;
  fogAmt: number; mapAmt: number; tableOn: number; gain: number; rim: number; spill: number; pix: number;
  holes: Hole[]; segs: Seg[];
}

export class TableGL {
  fogRT = makeRT(Math.round(TW * 0.5), Math.round(TH * 0.5), { depthBuffer: false, pxScale: 1 });
  private fogPass = new FSPass(FOG_GLSL, { uTab: { value: [TW, TH] }, uT1: { value: 0 }, uT2: { value: 0 }, uMix: { value: 0 } });
  private pass: FSPass;
  constructor(mapTex: THREE.Texture, W: number, H: number) {
    this.pass = new FSPass(TABLE_GLSL, {
      uMap: { value: mapTex }, uFog: { value: this.fogRT.texture },
      uRes: { value: [W, H] }, uScr: { value: [SCX, SCY] }, uTab: { value: [TW, TH] }, uCam: { value: [1, TW / 2, TH / 2, 0] }, uDrift: { value: [0, 0] }, uAl: { value: [0, 0, 0, 0] },
      uTime: { value: 0 }, uFogAmt: { value: 1 }, uTableOn: { value: 1 }, uGain: { value: 1 }, uRim: { value: 1 }, uSpill: { value: 1 }, uPix: { value: 0.1 }, uMapAmt: { value: 1 },
      uHole: { value: new Array(32).fill(0) }, uSeg: { value: new Array(16).fill(0) }, uSegR: { value: new Array(8).fill(0) },
    });
  }
  /** t1 / t2: the fog's two clocks (the loop seam), mix: how much of the second */
  render(r: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget, st: TableState, fogT: [number, number, number]) {
    if (st.fogAmt > 0.001) {
      const u = this.fogPass.u;
      u.uT1!.value = fogT[0]; u.uT2!.value = fogT[1]; u.uMix!.value = fogT[2];
      this.fogPass.render(r, this.fogRT);
    }
    const u = this.pass.u;
    u.uCam!.value = [st.cam.s, st.cam.cx, st.cam.cy, 0];
    u.uDrift!.value = [st.cam.dx, st.cam.dy];
    u.uAl!.value = [st.align.k, st.align.rot, st.align.ox, st.align.oy];
    u.uTime!.value = st.time; u.uFogAmt!.value = st.fogAmt; u.uMapAmt!.value = st.mapAmt; u.uTableOn!.value = st.tableOn; u.uGain!.value = st.gain;
    u.uRim!.value = st.rim; u.uSpill!.value = st.spill; u.uPix!.value = st.pix;
    const h = u.uHole!.value as number[], sg = u.uSeg!.value as number[], sr = u.uSegR!.value as number[];
    for (let i = 0; i < 8; i++) { const o = st.holes[i]; h[i * 4] = o ? o.x : 0; h[i * 4 + 1] = o ? o.y : 0; h[i * 4 + 2] = o ? o.r : 0; h[i * 4 + 3] = o ? o.soft : 1; }
    for (let i = 0; i < 4; i++) {
      const o = st.segs[i];
      sg[i * 4] = o ? o.ax : 0; sg[i * 4 + 1] = o ? o.ay : 0; sg[i * 4 + 2] = o ? o.bx : 0; sg[i * 4 + 3] = o ? o.by : 0;
      sr[i * 2] = o ? o.r : 0; sr[i * 2 + 1] = o ? o.soft : 1;
    }
    this.pass.render(r, out);
  }
}
