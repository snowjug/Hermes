// THUMB 2 (concept B, "the eye"): the wall of eyes dimmed and grey, one giant eye whose iris is a polar CPU chart with a red spike,
// the question "WHAT FROZE YOUR PC?" and the wordmark. Rendered as a still after the end of the timeline.
import type { Frame } from '@engine/scene';
import { W, H } from '@engine/gl';
import { Panopticon, eye, DISPM, DISPW, BONE, REC, OSD, measure, rr, type Rig, type PaneDef } from '@ep/look';
import { slam, wordmark, freeChip, chartEye } from '@ep/thumbkit';

export default class Thumb2 extends Panopticon {
  build() {}
  override rig(): Rig { return { fx: 5.5, fy: 3.5, d: 12, ox: 0, oy: 0, yaw: 0, pitch: 0, roll: 0, fov: 40 }; }
  override sway() { return 0; }
  override wallGain() { return 0.36; }
  override panes_(): PaneDef[] { return []; }
  // the wall is one cool grey-blue: the cyan eye, the red spike and the yellow question are the only saturated things on the picture
  override tile(c: CanvasRenderingContext2D, _i: number, _col: number, _row: number, w: number, h: number) {
    c.fillStyle = '#04070A'; c.fillRect(0, 0, w, h);
    eye(c, w / 2, h / 2, w * 0.36, 1, 0, 0, '#5F7A8C');
  }
  override top(c: CanvasRenderingContext2D, _f: Frame) {
    const g = c.createRadialGradient(W / 2, H * 0.42, 150, W / 2, H * 0.42, 1100); g.addColorStop(0, 'rgba(3,6,9,0.05)'); g.addColorStop(1, 'rgba(3,6,9,0.8)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    chartEye(c, W / 2, 392, 690, { spike: 0.25, look: [0.1, 0.1] });
    // a dark scrim under the headline
    const sg = c.createLinearGradient(0, 700, 0, H); sg.addColorStop(0, 'rgba(3,6,9,0)'); sg.addColorStop(1, 'rgba(3,6,9,0.9)'); c.fillStyle = sg; c.fillRect(0, 700, W, H - 700);
    slam(c, 'WHAT', 70, 890, 170, { fam: DISPM, sp: 1 });
    slam(c, 'FROZE', 70 + measure('WHAT', DISPM, 170, 1) + 64, 890, 170, { fam: DISPM, sp: 1 });
    slam(c, 'YOUR', 74, 1050, 170, { fam: DISPM, col: OSD, glow: REC, sp: 1 });
    slam(c, 'PC?', 74 + measure('YOUR', DISPM, 170, 1) + 70, 1050, 170, { fam: DISPM, col: OSD, glow: REC, sp: 1 });
    // the wordmark on a dark pill (it sits on the wall of eyes), the chip in the top-right corner (clear of the player's duration badge and of the yellow question)
    const wm = 84, wmW = wm * 1.08 + measure('ARGUS', DISPW, wm, 4) + 70;
    c.fillStyle = 'rgba(3,6,9,0.78)'; rr(c, 40, 34, wmW, 116, 22); c.fill();
    wordmark(c, 70, 128, wm);
    freeChip(c, 1700, 118, 70);
    void BONE;
  }
  override post(f: Frame) { return { ...super.post(f), flash: 0, bloom: 0.55, vignette: 0.4, grain: 0.02 }; }
}
