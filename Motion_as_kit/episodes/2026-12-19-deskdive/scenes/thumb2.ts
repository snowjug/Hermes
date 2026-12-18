// THUMB 2: the question. A giant pointer that moves by itself (a dashed trail, two outline ghosts, sonar rings), "WHO'S CLICKING?" with an amber "?", the
// DeskDive lockup top right and one hero number (17 MB) bottom left. Rendered as a still after the end of the timeline, like THUMB.
import type { Frame } from '@engine/scene';
import { font, measure } from '@engine/type';
import type { Key } from '@engine/util';
import { pointer } from '@kit/_ui';
import * as S from '@ep/ddscreen';
import { Sonar, glass, FOCUS, BONE, SIG, AMBER, DISPW, TAU, rgb, type PaneDef } from '@ep/sonar';

export default class Thumb2 extends Sonar {
  build() {}
  override camPath(): Key[] { return [[0, FOCUS + 6.5]]; }
  override panes_(): PaneDef[] {
    const t0 = this.ctx.start;
    return [0, -12, -24, -36].map((y) => ({ y, win: [t0, t0 + 1] as [number, number], draw: (c: CanvasRenderingContext2D) => glass(c) }));
  }
  override top(c: CanvasRenderingContext2D, _f: Frame) {
    const tx = 1400, ty = 520;
    // the pointer's path: a dashed curve in from the lower right, with two outline ghosts of the pointer on it
    const P = (u: number): [number, number] => {
      const x = (1 - u) * (1 - u) * 1040 + 2 * (1 - u) * u * 1110 + u * u * tx, y = (1 - u) * (1 - u) * 880 + 2 * (1 - u) * u * 820 + u * u * ty;
      return [x, y];
    };
    c.save();
    c.lineCap = 'round'; c.setLineDash([2, 34]); c.lineWidth = 15; c.strokeStyle = SIG; c.shadowColor = SIG; c.shadowBlur = 26;
    c.beginPath();
    for (let i = 0; i <= 60; i++) { const [x, y] = P(0.05 + 0.9 * (i / 60)); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke(); c.setLineDash([]); c.shadowBlur = 0;
    for (const [u, s] of [[0.42, 5.0], [0.68, 6.4]] as const) {
      const [x, y] = P(u); pointer(c, x - 6, y - 4, s, 'rgba(255,255,255,0.10)', rgb(SIG, 0.9));
    }
    c.restore();
    // sonar rings around the click
    for (let i = 0; i < 4; i++) {
      const r = 90 + i * 100;
      c.strokeStyle = rgb(SIG, 0.62 - i * 0.12); c.lineWidth = 8 - i * 1.4;
      c.beginPath(); c.ellipse(tx + 8, ty + 24, r * 1.4, r * 0.58, 0, 0, TAU); c.stroke();
    }
    c.save(); c.shadowColor = SIG; c.shadowBlur = 48; pointer(c, tx, ty, 7.5, '#FFFFFF', '#06202B'); c.restore();
    // the question, with one warm accent
    c.save(); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.shadowColor = 'rgba(3,9,15,0.95)'; c.shadowBlur = 46;
    c.font = font(DISPW, 200); c.fillStyle = BONE; c.fillText("WHO'S", 84, 262);
    c.shadowColor = SIG; c.shadowBlur = 64;
    c.fillStyle = SIG; c.fillText('CLICKING', 84, 478);
    c.shadowColor = AMBER; c.fillStyle = AMBER; c.fillText('?', 84 + measure('CLICKING', DISPW, 200) + 6, 478);
    c.restore();
    // the tool and the number
    c.save(); c.shadowColor = 'rgba(3,9,15,0.9)'; c.shadowBlur = 30; S.logo(c, 1560, 128, 84, { ink: BONE }); c.restore();
    c.save(); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.shadowColor = SIG; c.shadowBlur = 52; c.font = font(DISPW, 270); c.fillStyle = BONE; c.fillText('17', 84, 1000);
    const w17 = measure('17', DISPW, 270);
    c.font = font(DISPW, 120); c.fillStyle = SIG; c.fillText('MB', 84 + w17 + 18, 1000);
    c.restore();
  }
  override post(f: Frame) { return { ...super.post(f), flash: 0, bloom: 0.7, vignette: 0.5, grain: 0.02 }; }
}
