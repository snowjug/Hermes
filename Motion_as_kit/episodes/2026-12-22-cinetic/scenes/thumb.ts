// Thumbnail A: the ink splits from cobalt to coral around one changed word; the question carries the topic (click critic). Rendered by `render-node.mjs stills --only thumb`.
import * as THREE from 'three';
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { font } from '@engine/type';
import { Stage } from '@kit/_stage';
import { rr } from '@kit/_ui';
import { buildSplash, splashCanvas } from '@ep/ink';
import * as D from '@ep/draw';

type C = CanvasRenderingContext2D;

export default class Thumb extends Stage {
  paper!: THREE.CanvasTexture;
  art!: { a: HTMLCanvasElement; b: HTMLCanvasElement };
  build() {
    const s = buildSplash({ w: 1800, h: 1000, seed: 7, rx: 430, ry: 228, fingers: 36, drops: 170 });
    this.art = { a: splashCanvas(s, 'cobalt', 1500), b: splashCanvas(s, 'coral', 1500) };
    const t = new THREE.CanvasTexture(D.paperCanvas(W, H, D.PAPER));
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    this.paper = t;
  }
  override bg(_f: Frame, out: THREE.WebGLRenderTarget) { this.ctx.comp.draw(this.ctx.renderer, this.paper, out, { mode: 'replace' }); }
  override draw(c: C, _f: Frame) {
    // left half cobalt, right half coral: a diagonal cut through one splash
    const x = 60, y = 190, w = 1800, h = 1000;
    for (const [img, side] of [[this.art.a, -1], [this.art.b, 1]] as const) {
      c.save(); c.beginPath();
      if (side < 0) { c.moveTo(0, 0); c.lineTo(1100, 0); c.lineTo(820, H); c.lineTo(0, H); }
      else { c.moveTo(1100, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(820, H); }
      c.closePath(); c.clip();
      c.drawImage(img, x, y, w, h);
      c.restore();
    }
    // fit the two-colour question to 1780 px
    c.font = font(D.WIDE, 172);
    const gap = 52, size = Math.min(172, 172 * (1780 - gap) / (c.measureText('LAUNCH').width + c.measureText('VIDEO?').width));
    c.font = font(D.WIDE, size);
    const lw = c.measureText('LAUNCH').width, x0 = (W - lw - gap - c.measureText('VIDEO?').width) / 2;
    D.text(c, 'LAUNCH', x0, 236, size, D.WIDE, D.CORAL);
    D.text(c, 'VIDEO?', x0 + lw + gap, 236, size, D.WIDE, D.INK);
    D.text(c, 'jump', 960, 728, 262, D.HEAD, '#FFFFFF', { align: 'center' });
    // the line of code
    const cw = 1200, ch = 208, cx = (W - cw) / 2, cy = 824;
    D.card(c, cx, cy, cw, ch, { r: 34 });
    c.font = font(D.MONOB, 122);
    const pre = c.measureText('ink = ').width, val = c.measureText('"Coral"').width, tot = pre + val;
    rr(c, W / 2 - tot / 2 + pre - 12, cy + 34, val + 24, 140, 16); c.fillStyle = 'rgba(224,52,42,0.18)'; c.fill();
    D.code(c, [['ink', D.INK], [' = ', D.GREY], ['"Coral"', D.CORAL]], W / 2 - tot / 2, cy + 146, 122, 1e9, D.MONOB);
    D.pill(c, 'cinetic', 160, 990, 56, { fill: D.INK, fam: D.HEAD });
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.08, bloomThreshold: 1.0, halation: 0.04, grain: 0.015, vignette: 0.08, ca: 0.2 }; }
}
