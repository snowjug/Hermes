// THUMB A, "NOT A PHOTO": the golden cumulus, one half the project's own render and the other half the voxel version drawn from its data, met in a
// stepped pixel dissolve through the middle of the cloud. Big pixel type in the empty sky, the tool name and a FREE chip bottom left.
import { W, H } from '@engine/gl';
import type { Frame } from '@engine/scene';
import { clamp, ease, hash } from '@engine/util';
import ThumbBase from '@ep/thumbbase';
import { pxPanel, pxText, pxWidth, BONE, INK, BUTTER, CORAL } from '@ep/ui';

export default class Thumb extends ThumbBase {
  override top(c: CanvasRenderingContext2D, _f: Frame) {
    const img = this.heroImg;
    const b = 80, cols = Math.ceil(W / b), rows = Math.ceil(H / b);
    if (img) {
      c.save();
      c.beginPath();
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const u = clamp((x * b + b / 2 - 720) / 420);
        if (hash(x, y, 9) < ease.inOutQuad(u) * 1.06) c.rect(x * b, y * b, b, b);
      }
      c.clip();
      c.drawImage(img, 0, 0, W, H);
      c.restore();
    }
    // dusk over the top: a cool counter-colour to the warm cloud, and the headline's ground
    const d = c.createLinearGradient(0, 0, 0, H * 0.62);
    d.addColorStop(0, 'rgba(26,22,84,0.45)'); d.addColorStop(1, 'rgba(26,22,84,0)');
    c.fillStyle = d; c.fillRect(0, 0, W, H * 0.62);
    // the sky behind the type is a little deeper
    const g = c.createLinearGradient(0, 0, W * 0.55, 0);
    g.addColorStop(0, 'rgba(18,12,38,0.55)'); g.addColorStop(1, 'rgba(18,12,38,0)');
    c.fillStyle = g; c.fillRect(0, 0, W * 0.55, H * 0.6);
    const sh = 'rgba(20,12,40,0.95)';
    // both lines end at x = 640, clear of the plume of voxels that starts near 660
    pxText(c, 'NOT A', 60, 52, 20, BONE, { shadow: sh, shadowK: 1.0, gap: 0.06 });
    pxText(c, 'PHOTO', 60, 52 + 7 * 20 + 26, 20, BUTTER, { shadow: sh, shadowK: 1.0, gap: 0.06 });
    // the name and the price
    const cell = 11, pw = pxWidth('CLOUD LAB', cell) + 56, ph = 7 * cell + 40, py = H - ph - 56;
    pxPanel(c, 60, py, pw, ph, { fill: 'rgba(30,20,54,0.94)', line: BUTTER, g: 6 });
    pxText(c, 'CLOUD LAB', 60 + 28, py + 20, cell, BONE, { shadow: sh, shadowK: 0.7 });
    const fw = pxWidth('FREE', cell) + 56, fx = 60 + pw + 24;
    pxPanel(c, fx, py, fw, ph, { fill: CORAL, line: CORAL, g: 6, shadow: null });
    pxText(c, 'FREE', fx + 28, py + 20, cell, INK, {});
  }
}
