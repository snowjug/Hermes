// THUMB (concept A, "the spike"): a dimmed wall of monitors, one big CRT with thirty days of CPU history and a ringed red spike,
// "30 DAYS" slammed on the left, the Argus wordmark and a FREE chip. Rendered as a still after the end of the timeline.
import type { Frame } from '@engine/scene';
import { W, H } from '@engine/gl';
import { Panopticon, eye, FIVE, hash, DISPM, BONE, REC, type Rig, type PaneDef } from '@ep/look';
import { slam, wordmark, freeChip, spikeMonitor } from '@ep/thumbkit';

export default class Thumb extends Panopticon {
  build() {}
  override rig(): Rig { return { fx: 5.5, fy: 3.5, d: 10.5, ox: 0, oy: 0, yaw: 0, pitch: 0, roll: 0, fov: 40 }; }
  override sway() { return 0; }
  override wallGain() { return 0.42; }
  override panes_(): PaneDef[] { return []; }
  override tile(c: CanvasRenderingContext2D, i: number, _col: number, _row: number, w: number, h: number) {
    c.fillStyle = '#04070A'; c.fillRect(0, 0, w, h);
    eye(c, w / 2, h / 2, w * 0.36, 1, 0, 0, FIVE[Math.floor(hash(i, 3) * 5) % 5]!);
  }
  override top(c: CanvasRenderingContext2D, _f: Frame) {
    // a dark veil so the type and the monitor carry the picture
    const g = c.createRadialGradient(W * 0.62, H * 0.45, 100, W * 0.62, H * 0.45, 1100); g.addColorStop(0, 'rgba(3,6,9,0.2)'); g.addColorStop(1, 'rgba(3,6,9,0.78)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    spikeMonitor(c, 800, 215, 1030, 600);
    slam(c, '30', 70, 420, 470, { fam: DISPM, sp: -4 });
    slam(c, 'DAYS', 78, 640, 250, { fam: DISPM, sp: 2 });
    slam(c, 'OF HISTORY', 84, 722, 76, { fam: DISPM, col: BONE, glow: REC, sp: 6, out: 0.14 });
    wordmark(c, 84, 960, 118);
    freeChip(c, 1530, 900);
  }
  override post(f: Frame) { return { ...super.post(f), flash: 0, bloom: 0.55, vignette: 0.4, grain: 0.02 }; }
}
