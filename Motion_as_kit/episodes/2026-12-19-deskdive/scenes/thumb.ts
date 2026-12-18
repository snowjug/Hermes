// THUMB: the thumbnail, rendered as a still after the end of the timeline. The shaft seen from above with a few glass layers, a giant
// "17 MB", the name, a FREE chip and a pointer clicking in the middle of sonar rings.
import { W } from '@engine/gl';
import type { Frame } from '@engine/scene';
import { font, measure } from '@engine/type';
import type { Key } from '@engine/util';
import { pointer } from '@kit/_ui';
import { Sonar, glass, chip, FOCUS, BONE, SIG, EMBER, MONOB, DISPW, TAU, rgb, type PaneDef } from '@ep/sonar';

export default class Thumb extends Sonar {
  build() {}
  override camPath(): Key[] { return [[0, FOCUS + 6.5]]; }
  override panes_(): PaneDef[] {
    const t0 = this.ctx.start;
    return [0, -12, -24, -36].map((y) => ({ y, win: [t0, t0 + 1] as [number, number], draw: (c: CanvasRenderingContext2D) => glass(c) }));
  }
  override top(c: CanvasRenderingContext2D, _f: Frame) {
    // sonar rings around the pointer
    const px = 1560, py = 560;
    for (let i = 0; i < 4; i++) {
      const r = 90 + i * 100;
      c.strokeStyle = rgb(SIG, 0.5 - i * 0.1); c.lineWidth = 6 - i;
      c.beginPath(); c.ellipse(px, py + 10, r * 1.45, r * 0.6, 0, 0, TAU); c.stroke();
    }
    pointer(c, px, py, 3.2, '#FFFFFF', '#06202B');
    // the name and the number
    c.save(); c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(3,9,15,0.95)'; c.shadowBlur = 40;
    c.font = font(DISPW, 150); c.fillStyle = BONE; c.fillText('DESKDIVE', 96, 250);
    c.shadowColor = SIG; c.shadowBlur = 70;
    c.font = font(DISPW, 560); c.fillStyle = BONE;
    c.fillText('17', 70, 800);
    const w17 = measure('17', DISPW, 560);
    c.font = font(DISPW, 250); c.fillStyle = SIG; c.fillText('MB', 70 + w17 + 24, 800);
    c.restore();
    chip(c, 'FREE', 250, 940, { size: 56, line: rgb(EMBER, 1), col: EMBER, fill: 'rgba(3,9,15,0.75)', fam: MONOB });
    chip(c, 'AI AGENT', 660, 940, { size: 56, line: rgb(SIG, 1), col: SIG, fill: 'rgba(3,9,15,0.75)', fam: MONOB });
    void W;
  }
  override post(f: Frame) { return { ...super.post(f), flash: 0, bloom: 0.7, vignette: 0.5, grain: 0.02 }; }
}
