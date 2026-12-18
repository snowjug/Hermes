// THUMB 2 (concept B2, "ARROW MELTS"): the hook's pill with its droplet on a stretched neck between two giant words; the top of MELTS sits under the glass, so the letters visibly bend.
// The backdrop is kept dark around the type and the pill (white words >= 4.5:1), the click ripple rings the droplet.
import type { Frame, PostOverrides } from '@engine/scene';
import { font } from '@engine/type';
import { Stage } from '@kit/_stage';
import { pointer } from '@kit/_ui';
import { DemoRig, type Demo } from '@ep/demo';
import type { GlassShape } from '@ep/glass';
import { giant, BONE, GOLD, PINK, TEAL, VIOLET, BLOOD, MONOB, DISPN } from '@ep/demos';
import { ThumbAction, MELT_T } from '@ep/thumbparts';

const PILL = { cx: 820, cy: 631, s: 4.8 };

class ThumbDemo implements Demo {
  act = new ThumbAction(PILL.cx, PILL.cy, PILL.s);
  backdrop() {
    return {
      base: '#06030B', base2: '#160A2A', vignette: 0.7,
      blobs: [
        { x: 300, y: 260, r: 700, col: TEAL, k: 0.34 }, { x: 1500, y: 820, r: 700, col: PINK, k: 0.46 }, { x: 960, y: 560, r: 520, col: VIOLET, k: 0.4 },
        { x: 1700, y: 200, r: 560, col: GOLD, k: 0.12 }, { x: 240, y: 960, r: 520, col: BLOOD, k: 0.4 },
      ],
    };
  }
  paintUnder(c: CanvasRenderingContext2D) {
    c.save(); c.shadowColor = 'rgba(2,0,8,1)'; c.shadowBlur = 80; c.shadowOffsetY = 10;
    giant(c, 'ARROW', 160 + 750, 420, 1500, '#9CEBFF');
    giant(c, 'MELTS', 160 + 700, 925, 1400, BONE);
    c.restore();
  }
  shapes(): GlassShape[] { return this.act.shapes(MELT_T); }
  paintOver(c: CanvasRenderingContext2D) {
    this.act.paintOver(c, MELT_T);
    const g = this.act.geom(MELT_T);
    // the click ripple round the droplet
    c.save(); c.lineWidth = 8; c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.beginPath(); c.arc(g.dropX, PILL.cy, g.d / 2 + 30, 0, Math.PI * 2); c.stroke();
    c.restore();
    pointer(c, g.dropX + 96, PILL.cy - 40, 2.8, '#FFFFFF', '#0F0A18', 0);
  }
}

export default class Thumb2 extends Stage {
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
    c.shadowColor = 'rgba(2,0,8,0.9)'; c.shadowBlur = 24;
    c.font = font(MONOB, 72); c.letterSpacing = '10px'; c.fillStyle = BONE; c.fillText('LIQUID GLASS UI', 100, 118);
    c.letterSpacing = '0px';
    c.restore();
    c.save(); c.translate(1560, 480); c.rotate(0.06);
    c.fillStyle = GOLD; c.beginPath(); c.roundRect(0, 0, 310, 130, 32); c.fill();
    c.fillStyle = '#1B1328'; c.font = font(DISPN, 102); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('FREE', 155, 101);
    c.restore();
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.5, bloomThreshold: 0.8, bloomKnee: 0.5, vignette: 0.55, grain: 0.03, ca: 0.6, halation: 0.2 }; }
}
