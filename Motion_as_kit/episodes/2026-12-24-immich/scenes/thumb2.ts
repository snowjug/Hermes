// Thumbnail B: "WHO HAS YOUR PHOTOS?": the photos pulled out of a cloud into a home server.
import type { Frame, PostOverrides } from '@engine/scene';
import { hash } from '@engine/util';
import { Stage } from '@kit/_stage';
import * as U from '@ep/ui';
import { K, print } from '@ep/atlas';

type C = CanvasRenderingContext2D;

export default class Thumb2 extends Stage {
  build() {}
  override draw(c: C, _f: Frame) {
    const g = c.createLinearGradient(0, 0, 1920, 1080);
    g.addColorStop(0, '#1b1636'); g.addColorStop(1, '#0c0a14');
    c.fillStyle = g; c.fillRect(0, 0, 1920, 1080);
    U.text(c, 'WHO HAS', 960, 230, 190, U.BLACK, U.BONE, 'center', -2);
    U.text(c, 'YOUR PHOTOS?', 960, 430, 190, U.BLACK, U.AMBER, 'center', -2);
    U.cloudGlyph(c, 430, 760, 3.0, '#9D99BB', 'rgba(60,54,92,0.9)');
    U.text(c, '?', 430, 830, 220, U.BLACK, '#f7f2e8', 'center');
    // the server on the right
    c.fillStyle = '#38345a'; c.beginPath(); c.roundRect(1340, 560, 420, 440, 40); c.fill();
    for (let k = 0; k < 4; k++) {
      c.fillStyle = '#1d1a30'; c.beginPath(); c.roundRect(1380, 600 + k * 95, 340, 72, 16); c.fill();
      c.fillStyle = '#5ee6a8'; c.beginPath(); c.arc(1676, 636 + k * 95, 15, 0, Math.PI * 2); c.fill();
    }
    // photos flying across
    const path: [number, number, number, number][] = [[700, 720, -0.2, K.dogsnow], [900, 640, 0.12, K.grandma], [1110, 700, -0.08, K.cake], [1270, 790, 0.18, K.tree]];
    path.forEach(([x, y, r, k], i) => { c.save(); c.translate(x, y); c.rotate(r); print(c, k, i % 4, 0, 0, 300 - i * 16); c.restore(); });
    for (let i = 0; i < 24; i++) { c.fillStyle = 'rgba(255,210,120,0.55)'; c.beginPath(); c.arc(hash(i, 7) * 1920, hash(i, 8) * 1080, 2 + 3 * hash(i, 9), 0, Math.PI * 2); c.fill(); }
    U.flower(c, 130, 960, 44);
    U.text(c, 'immich', 192, 986, 72, U.BOLD, U.BONE);
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.1, bloomThreshold: 0.98, vignette: 0.16, grain: 0.008, halation: 0.02, ca: 0.2 }; }
}
