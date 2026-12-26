// A plain base for the 2026-12 plates: a background pass (shader or 3D), an optional middle layer (3D, extra shaders), one 2D layer
// for the art and captions, additive lines on top, then post. The plate only fills the hooks; everything is a pure function of time.
import * as THREE from 'three';
import { Scene, type Frame, type PostOverrides } from '../engine/scene';
import { clearRT, scaleContext2D, SCALE, W, H } from '../engine/gl';
import { LineBatch } from '../engine/lines';
import { LIN } from '../engine/palette';
import type { Line, Word } from '../engine/lyrics';
import { lineOf, wordOf } from './_vo';

export const keyOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Layer2D with a CPU-backed canvas (willReadFrequently): on a GPU-less machine Chrome would otherwise rasterise the 2D canvas through
 * SwiftShader and read it back for every upload, several times slower for text and many small shapes. Same API as Layer2D.
 */
export class CpuLayer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  constructor(public w = W, public h = H, scale = SCALE) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
    this.ctx = scaleContext2D(this.canvas.getContext('2d', { willReadFrequently: true })!, scale);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.flipY = true;
  }
  clear(color?: string) {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.filter = 'none';
    c.shadowBlur = 0;
    if (color) { c.fillStyle = color; c.fillRect(0, 0, this.w, this.h); }
    else c.clearRect(0, 0, this.w, this.h);
  }
  upload() { this.texture.needsUpdate = true; return this.texture; }
}

export abstract class Stage extends Scene {
  /** the 2D layer: art and captions, drawn in logical px */
  ui = new CpuLayer();
  /** additive glow lines in screen px, drawn last */
  fx = new LineBatch(30000);
  /** words of the script by key (see take) */
  w: Record<string, Word> = {};

  /** Look up words of the line that contains `q`: 'Codex' -> w.codex, or [key, word, nth] for a word that repeats. */
  take(q: string, specs: (string | [string, string, number?])[], nthLine = 0): Line {
    const l = lineOf(this.ctx.lyrics, q, nthLine);
    for (const s of specs) {
      const [k, wq, n] = typeof s === 'string' ? [keyOf(s), s, 0] : [s[0], s[1], s[2] ?? 0];
      const word = wordOf(l, wq, n), had = this.w[k];
      // a reused key silently moves every beat that reads it (M170); older plates do it on purpose, so warn (it shows in BROWSER LOG)
      if (had && had !== word) console.warn(`take: key '${k}' now means another word (${had.start.toFixed(2)}s -> ${word.start.toFixed(2)}s): use [key, word, nth]`);
      this.w[k] = word;
    }
    return l;
  }
  /** start / end of a taken word (+ d seconds) */
  s(k: string, d = 0) { const w = this.w[k]; if (!w) throw new Error(`word not taken: ${k}`); return w.start + d; }
  e(k: string, d = 0) { const w = this.w[k]; if (!w) throw new Error(`word not taken: ${k}`); return w.end + d; }
  /** start of the i-th script line */
  ls(i: number) { return this.ctx.lyrics.lines[i]!.start; }
  le(i: number) { return this.ctx.lyrics.lines[i]!.end; }

  abstract build(): void;
  override init() { this.build(); }

  /** Fill the whole target with the background. Default: the ink colour. */
  bg(_f: Frame, out: THREE.WebGLRenderTarget) { clearRT(this.ctx.renderer, out, LIN.ink); }
  /** 3D and extra GPU layers, over the background and under the 2D layer. */
  mid(_f: Frame, _out: THREE.WebGLRenderTarget) {}
  /** 2D art. */
  draw(_c: CanvasRenderingContext2D, _f: Frame) {}
  /** 2D on top of everything 2D: captions, tags. */
  top(_c: CanvasRenderingContext2D, _f: Frame) {}
  /** Additive lines in screen px (sparks, sonar rings, scan lines). */
  lines(_X: LineBatch, _f: Frame) {}
  /** Post overrides (bloom, grain, vignette, shake, zoom, fade, flash...). */
  post(_f: Frame): PostOverrides { return {}; }

  /** Render a three.js scene into `out` (after bg), keeping what is already there. */
  render3d(scene: THREE.Scene, camera: THREE.Camera, out: THREE.WebGLRenderTarget) {
    const r = this.ctx.renderer;
    r.setRenderTarget(out);
    r.render(scene, camera);
  }

  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    this.bg(f, out);
    this.mid(f, out);
    const U = this.ui;
    U.clear();
    const c = U.ctx;
    this.draw(c, f);
    this.top(c, f);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0;
    comp.draw(renderer, U.upload(), out);
    this.fx.clear();
    this.lines(this.fx, f);
    if (this.fx.count) this.fx.render(renderer, out);
    return { hud: 0, ...this.post(f) };
  }
}
