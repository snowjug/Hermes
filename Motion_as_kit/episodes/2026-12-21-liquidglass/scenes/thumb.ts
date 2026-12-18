// THUMB (concept A, "BENDS LIGHT"): two giant words and the blue glass pill with its melting arrow droplet over the end of the second word, which it bends.
// Rendered as a still after the end of the timeline (stills --only thumb), resized to 1280 x 720.
import type { Frame, PostOverrides } from '@engine/scene';
import { font } from '@engine/type';
import { Stage } from '@kit/_stage';
import { pointer } from '@kit/_ui';
import { DemoRig, type Demo } from '@ep/demo';
import type { GlassShape } from '@ep/glass';
import { giant, BONE, GOLD, PINK, TEAL, VIOLET, BLOOD, MONOB, DISPN } from '@ep/demos';
import { ThumbAction, MELT_T } from '@ep/thumbparts';

const PILL = { cx: 1150, cy: 885, s: 4.4 };

class ThumbDemo implements Demo {
  act = new ThumbAction(PILL.cx, PILL.cy, PILL.s);
  backdrop() {
    return {
      base: '#07030D', base2: '#1A0C30', vignette: 0.7,
      blobs: [
        { x: 1560, y: 300, r: 700, col: PINK, k: 0.62 }, { x: 300, y: 900, r: 640, col: GOLD, k: 0.5 }, { x: 1150, y: 1060, r: 600, col: TEAL, k: 0.55 },
        { x: 520, y: 200, r: 600, col: VIOLET, k: 0.5 }, { x: 1800, y: 920, r: 480, col: BLOOD, k: 0.4 },
      ],
    };
  }
  paintUnder(c: CanvasRenderingContext2D) {
    c.save(); c.shadowColor = 'rgba(4,1,12,0.85)'; c.shadowBlur = 36; c.shadowOffsetY = 10;
    giant(c, 'BENDS', 110 + 520, 468, 1040, BONE);
    giant(c, 'LIGHT', 110 + 750, 852, 1500, BONE);
    c.restore();
  }
  shapes(): GlassShape[] { return this.act.shapes(MELT_T); }
  paintOver(c: CanvasRenderingContext2D) {
    this.act.paintOver(c, MELT_T);
    const g = this.act.geom(MELT_T);
    pointer(c, g.dropX + 30, PILL.cy + 30, 3.2, '#FFFFFF', '#0F0A18', 0);
  }
}

export default class Thumb extends Stage {
  rig!: DemoRig;
  demo = new ThumbDemo();
  build() { this.rig = new DemoRig(); }
  override bg() {}
  override mid(_f: Frame, out: import('three').WebGLRenderTarget) {
    const r = this.ctx.renderer, comp = this.ctx.comp;
    comp.draw(r, this.rig.render(r, comp, this.demo, 0), out, { mode: 'replace', premult: false });
  }
  override top(c: CanvasRenderingContext2D) {
    c.save(); c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(8,3,20,0.7)'; c.shadowBlur = 24;
    c.font = font(MONOB, 46); c.letterSpacing = '9px'; c.fillStyle = BONE; c.fillText('LIQUID GLASS UI', 116, 150);
    c.letterSpacing = '0px';
    c.restore();
    // a FREE chip
    c.save(); c.translate(1560, 66); c.rotate(0.04);
    c.fillStyle = GOLD; c.beginPath(); c.roundRect(0, 0, 290, 128, 30); c.fill();
    c.fillStyle = '#1B1328'; c.font = font(DISPN, 100); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('FREE', 145, 100);
    c.restore();
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.5, bloomThreshold: 0.8, bloomKnee: 0.5, vignette: 0.4, grain: 0.03, ca: 0.6, halation: 0.2 }; }
}
