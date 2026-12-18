// THUMB 2: the question. A giant pointer that moves by itself (a dashed trail, ghost pointers, sonar rings) and "WHO'S CLICKING?", with the
// name, the size and FREE as chips. Rendered as a still after the end of the timeline, like THUMB.
import type { Frame } from '@engine/scene';
import { font, measure } from '@engine/type';
import type { Key } from '@engine/util';
import { pointer } from '@kit/_ui';
import { Sonar, glass, chip, FOCUS, BONE, SIG, EMBER, MONOB, DISPW, TAU, rgb, type PaneDef } from '@ep/sonar';

export default class Thumb2 extends Sonar {
  build() {}
  override camPath(): Key[] { return [[0, FOCUS + 6.5]]; }
  override panes_(): PaneDef[] {
    const t0 = this.ctx.start;
    return [0, -12, -24, -36].map((y) => ({ y, win: [t0, t0 + 1] as [number, number], draw: (c: CanvasRenderingContext2D) => glass(c) }));
  }
  override top(c: CanvasRenderingContext2D, _f: Frame) {
    const tx = 1430, ty = 392;
    // the pointer's path: a dashed curve in from the lower left, with fading ghosts of the pointer on it
    const P = (u: number): [number, number] => {
      const x = (1 - u) * (1 - u) * 760 + 2 * (1 - u) * u * 1010 + u * u * tx, y = (1 - u) * (1 - u) * 880 + 2 * (1 - u) * u * 560 + u * u * ty;
      return [x, y];
    };
    c.save();
    c.lineCap = 'round'; c.setLineDash([2, 34]); c.lineWidth = 15; c.strokeStyle = SIG; c.shadowColor = SIG; c.shadowBlur = 26;
    c.beginPath();
    for (let i = 0; i <= 60; i++) { const [x, y] = P(0.05 + 0.9 * (i / 60)); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke(); c.setLineDash([]); c.shadowBlur = 0;
    for (const [u, a, s] of [[0.42, 0.18, 4.2], [0.62, 0.3, 5.4], [0.8, 0.5, 6.8]] as const) {
      const [x, y] = P(u); c.save(); c.globalAlpha = a; pointer(c, x - 6, y - 4, s, '#FFFFFF', '#06202B'); c.restore();
    }
    c.restore();
    // sonar rings around the click
    for (let i = 0; i < 4; i++) {
      const r = 110 + i * 120;
      c.strokeStyle = rgb(SIG, 0.62 - i * 0.12); c.lineWidth = 8 - i * 1.4;
      c.beginPath(); c.ellipse(tx + 8, ty + 24, r * 1.4, r * 0.58, 0, 0, TAU); c.stroke();
    }
    c.save(); c.shadowColor = SIG; c.shadowBlur = 48; pointer(c, tx, ty, 11, '#FFFFFF', '#06202B'); c.restore();
    // the question
    c.save(); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.shadowColor = 'rgba(3,9,15,0.95)'; c.shadowBlur = 46;
    c.font = font(DISPW, 232); c.fillStyle = BONE; c.fillText("WHO'S", 84, 246);
    c.shadowColor = SIG; c.shadowBlur = 64;
    c.font = font(DISPW, 232); c.fillStyle = SIG; c.fillText('CLICKING?', 84, 476);
    c.restore();
    // what it is
    const y = 940;
    chip(c, 'DESKDIVE', 232, y, { size: 58, line: rgb(BONE, 0.95), col: BONE, fill: 'rgba(3,9,15,0.78)', fam: MONOB });
    chip(c, '17 MB', 640, y, { size: 58, line: rgb(SIG, 1), col: SIG, fill: 'rgba(3,9,15,0.78)', fam: MONOB });
    chip(c, 'FREE', 940, y, { size: 58, line: rgb(EMBER, 1), col: EMBER, fill: 'rgba(3,9,15,0.78)', fam: MONOB });
    void measure;
  }
  override post(f: Frame) { return { ...super.post(f), flash: 0, bloom: 0.7, vignette: 0.5, grain: 0.02 }; }
}
