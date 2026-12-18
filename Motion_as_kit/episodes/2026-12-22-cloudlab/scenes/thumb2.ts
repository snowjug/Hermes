// THUMB B, "2,867,200 NUMBERS": the density view of the voxel cloud (the project's own volume, cold indigo where thin to butter where thick) close up on the
// right, the count in giant pixel type above it, the project's own render in a small frame as the answer.
import { W, H } from '@engine/gl';
import type { Frame } from '@engine/scene';
import ThumbBase from '@ep/thumbbase';
import { V3, type CamKey } from '@ep/vox';
import { pxPanel, pxText, pxWidth, BONE, INK, BUTTER, CORAL, MINT } from '@ep/ui';

export default class Thumb2 extends ThumbBase {
  override shots(): CamKey[] {
    return [{ t: 0, p: V3(-22, 31, 56), l: V3(-33, 29.5, 0), f: 40.5, stop: true, roll: 0 }];
  }
  override prepare(t: number) {
    super.prepare(t);
    this.st.densK = 1;
  }
  override top(c: CanvasRenderingContext2D, _f: Frame) {
    const sh = 'rgba(20,12,40,0.95)';
    // the left of the frame is a little deeper, so the type stands out of the sky
    const g = c.createLinearGradient(0, 0, W * 0.62, 0);
    g.addColorStop(0, 'rgba(18,12,38,0.62)'); g.addColorStop(1, 'rgba(18,12,38,0)');
    c.fillStyle = g; c.fillRect(0, 0, W * 0.62, H);
    const cell = 19, x = 64;
    pxText(c, '2,867,200', x, 56, cell, BUTTER, { shadow: sh, shadowK: 1.0, gap: 0.06 });
    pxText(c, 'NUMBERS', x, 56 + 7 * cell + 26, cell, BONE, { shadow: sh, shadowK: 1.0, gap: 0.06 });
    // the answer: the engine's own render, framed
    const img = this.heroImg;
    if (img) {
      const iw = 520, ih = 292, ix = W - iw - 64, iy = 64;
      pxPanel(c, ix - 10, iy - 10, iw + 20, ih + 20, { fill: INK, line: MINT, g: 8 });
      c.drawImage(img, ix, iy, iw, ih);
    }
    const nc = 9, pw = pxWidth('CLOUD LAB', nc) + 56, ph = 7 * nc + 40, py = H - ph - 64;
    pxPanel(c, 64, py, pw, ph, { fill: 'rgba(30,20,54,0.94)', line: BUTTER, g: 6 });
    pxText(c, 'CLOUD LAB', 64 + 28, py + 20, nc, BONE, { shadow: sh, shadowK: 0.7 });
    const fw = pxWidth('FREE', nc) + 56;
    pxPanel(c, 64 + pw + 28, py, fw, ph, { fill: CORAL, line: CORAL, g: 6, shadow: null });
    pxText(c, 'FREE', 64 + pw + 28 + 28, py + 20, nc, INK, {});
  }
}
