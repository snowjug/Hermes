// thumbparts.ts: what the two thumbnail plates share: the hook's blue glass pill with its arrow droplet frozen in the middle of the melt (the best moment of the video).
import { ActionDemo, typeIn, arrowIcon, SANS } from '@ep/demos';

/** demo-local time at which the droplet is a quarter of the way into the pill (press 0.2, merged 1.4): its neck is stretched, the arrow still floats */
export const MELT_T = 0.78;

export class ThumbAction extends ActionDemo {
  constructor(cx: number, cy: number, s: number) {
    super({ cx, cy, s, T: { hover: 0, press: 0.2, merged: 1.4, pending: 99, success: 99 } });
  }
  /** the label and the arrow only: the thumbnail draws its own, bigger pointer */
  override paintOver(c: CanvasRenderingContext2D, t: number) {
    const g = this.geom(t), s = this.s, fs = 14.5 * s;
    c.save(); c.shadowColor = 'rgba(8,20,90,0.5)'; c.shadowBlur = 14;
    typeIn(c, 'Deploy to production', g.left + 24 * s * g.swell, this.cy + fs * 0.34, fs, SANS, '#FFFFFF', 9, 0);
    arrowIcon(c, g.dropX, this.cy, 9 * s, '#FFFFFF', 2.1 * s);
    c.restore();
  }
}
