// Thumbnail B (question headline, PLAYBOOK THU-2): need a launch video? with the splash and the tool's name.
import * as THREE from 'three';
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import { buildSplash, splashCanvas } from '@ep/ink';
import * as D from '@ep/draw';

type C = CanvasRenderingContext2D;

export default class Thumb2 extends Stage {
  night!: THREE.CanvasTexture;
  art!: HTMLCanvasElement;
  build() {
    const s = buildSplash({ w: 1800, h: 1000, seed: 7, rx: 430, ry: 228, fingers: 36, drops: 170 });
    this.art = splashCanvas(s, 'coral', 1400);
    const t = new THREE.CanvasTexture(D.paperCanvas(W, H, D.INK, true));
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    this.night = t;
  }
  override bg(_f: Frame, out: THREE.WebGLRenderTarget) { this.ctx.comp.draw(this.ctx.renderer, this.night, out, { mode: 'replace' }); }
  override draw(c: C, _f: Frame) {
    c.drawImage(this.art, 1010, 230, 1060, 589);
    D.text(c, 'jump', 1540, 563, 160, D.HEAD, '#FFFFFF', { align: 'center' });
    D.text(c, 'NEED A', 90, 320, 176, D.WIDE, D.PAPER);
    D.text(c, 'LAUNCH', 90, 530, 176, D.WIDE, D.TANGERINE);
    D.text(c, 'VIDEO?', 90, 740, 176, D.WIDE, D.PAPER);
    D.pill(c, 'your coding agent + cinetic', 470, 920, 54, { fill: D.COBALT, fam: D.HEAD, col: '#FFFFFF' });
    D.pill(c, 'free skill', 1690, 960, 48, { fill: D.PAPER, fam: D.HEAD, col: D.INK });
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.2, bloomThreshold: 0.95, halation: 0.12, grain: 0.02, vignette: 0.25, ca: 0.2 }; }
}
