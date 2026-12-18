// demo.ts: the rig that draws one glass demo: a GPU backdrop (soft colour blobs on a dark ground), a 2D "under" layer (grid, type, labels: everything the
// glass should BEND), the glass shapes (glass.ts), and a 2D "over" layer (crisp content that sits ON the glass: labels, icons, pointer). The result is one
// texture (1920 x 1080, linear HDR) that a card's art window, or the whole frame, shows.
// Everything is a pure function of the time: the 2D layers are painted at the frame-grid time (one paint per 1/30 s, shared by the motion-blur samples of a
// frame), the glass shapes and the backdrop use the exact sub-frame time, so the glass itself is motion-blurred.
import * as THREE from 'three';
import { FSPass, makeRT, type Compositor } from '@engine/gl';
import { hexToLinear } from '@engine/util';
import { CpuLayer } from '@kit/_stage';
import { GlassLayer, type GlassShape } from './glass';

export const DW = 1920, DH = 1080;

export interface Blob { x: number; y: number; r: number; col: string; k: number }
export interface Backdrop { base: string; base2?: string; blobs: Blob[]; vignette?: number }

export interface Demo {
  backdrop(t: number): Backdrop;
  paintUnder(c: CanvasRenderingContext2D, t: number): void;
  shapes(t: number): GlassShape[];
  paintOver?(c: CanvasRenderingContext2D, t: number): void;
}

const BG_FRAG = /* glsl */ `
uniform vec3 uBase; uniform vec3 uBase2; uniform vec2 uRes; uniform float uVig;
uniform vec4 uBlob[5]; uniform vec3 uBlobCol[5];
void main() {
  vec2 px = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  vec3 col = mix(uBase2, uBase, smoothstep(0.0, 1.0, vUv.y));
  for (int i = 0; i < 5; i++) {
    vec2 d = (px - uBlob[i].xy) / max(uBlob[i].z, 1.0);
    col += uBlobCol[i] * uBlob[i].w * exp(-dot(d, d) * 1.6);
  }
  vec2 q = vUv - 0.5;
  col *= 1.0 - uVig * dot(q, q) * 1.6;
  fragColor = vec4(col, 1.0);
}`;

export class DemoRig {
  glass: GlassLayer;
  private back: THREE.WebGLRenderTarget;
  private under: CpuLayer;
  private over: CpuLayer;
  private bg: FSPass;
  private cu = NaN; private co = NaN; private cd: Demo | null = null;
  private blobPos = Array.from({ length: 5 }, () => new THREE.Vector4());
  private blobCol = Array.from({ length: 5 }, () => new THREE.Vector3());

  /** w x h: the demo's own pixel size (its shapes and painters work in these px); default 1920 x 1080 */
  constructor(public w = DW, public h = DH) {
    this.glass = new GlassLayer(w, h, 10);
    this.back = makeRT(w, h, { depthBuffer: false });
    this.under = new CpuLayer(w, h, 1);
    this.over = new CpuLayer(w, h, 1);
    this.bg = new FSPass(BG_FRAG, {
      uBase: { value: new THREE.Vector3() }, uBase2: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2(w, h) }, uVig: { value: 0.5 },
      uBlob: { value: this.blobPos }, uBlobCol: { value: this.blobCol },
    });
  }

  /** the demo's picture at time t (a texture owned by the rig: use it before the next render call) */
  render(r: THREE.WebGLRenderer, comp: Compositor, demo: Demo, t: number): THREE.Texture {
    const bd = demo.backdrop(t);
    const u = this.bg.u;
    const set = (v: THREE.Vector3, hex: string) => { const c = hexToLinear(hex); v.set(c[0], c[1], c[2]); };
    set(u.uBase!.value as THREE.Vector3, bd.base); set(u.uBase2!.value as THREE.Vector3, bd.base2 ?? bd.base);
    u.uVig!.value = bd.vignette ?? 0.55;
    for (let i = 0; i < 5; i++) {
      const b = bd.blobs[i];
      if (b) { this.blobPos[i]!.set(b.x, b.y, b.r, b.k); set(this.blobCol[i]!, b.col); } else this.blobPos[i]!.set(0, 0, 1, 0);
    }
    this.bg.render(r, this.back);
    const tc = Math.round(t * 30) / 30;
    if (this.cd !== demo) { this.cd = demo; this.cu = NaN; this.co = NaN; }
    if (tc !== this.cu) {
      this.cu = tc;
      this.under.clear(); demo.paintUnder(this.under.ctx, tc); this.under.upload();
    }
    comp.draw(r, this.under.texture, this.back, { mode: 'normal' });
    this.glass.render(r, comp, this.back.texture, demo.shapes(t), this.glass.rt);
    if (demo.paintOver) {
      if (tc !== this.co) {
        this.co = tc;
        this.over.clear(); demo.paintOver(this.over.ctx, tc); this.over.upload();
      }
      comp.draw(r, this.over.texture, this.glass.rt, { mode: 'normal' });
    }
    return this.glass.rt.texture;
  }
}
