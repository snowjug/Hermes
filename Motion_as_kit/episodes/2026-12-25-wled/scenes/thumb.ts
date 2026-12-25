// Thumbnail A: the house at the last seconds of the countdown: the roof strip half filled, huge LED-dot "00:03",
// and the question "LIGHTS AT MIDNIGHT?". WLED named small. Rendered at 1920x1080 and scaled to 1280x720.
import * as THREE from 'three';
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { measure } from '@engine/type';
import { Stage } from '@kit/_stage';
import { World, type V3 } from '@ep/wled_world';
import { FX, countdownFill, hsv, type RGB } from '@ep/wled_fx';
import { BONE, GOLD, INK, DISP, txt, card, dots } from '@ep/wled_ui';

export default class Thumb extends Stage {
  world!: World;
  cam = new THREE.PerspectiveCamera(33, W / H, 0.1, 300);
  override init() { this.world = new World(); }
  build() {}

  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    // the house on the left half, the words on the dark sky to the right
    const p: V3 = [2.75, 4.2, 23.8], l: V3 = [4.3, 4.5, 0];
    this.cam.position.set(...p); this.cam.lookAt(...l); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    const cols: Record<string, RGB[]> = {};
    for (const z of this.world.order) {
      const n = this.world.strips[z]!.pts.length;
      cols[z] = Array.from({ length: n }, (_, i): RGB =>
        z === 'roof' ? (i < n * 0.95 ? hsv(i / n, 0.95, 1) : countdownFill(i, n, 0.95)) : z === 'tree' ? FX.xmas!(i, n, 3.1) : z === 'fence' ? FX.rainbow!(i, n, 2.0) : z === 'windows' ? [1.0, 0.6, 0.2] : FX.warm!(i, n, 0));
    }
    // no tree: it competed with the house at thumbnail size
    for (const m of this.world.treeMeshes) m.visible = false;
    this.world.update(2.0, cols, {
      power: 1.0, windows: 0.95, snow: 0.45, spill: 0.8, moon: false, hide: ['tree'],
      // two big fireworks above the roof, clear of the digits: the payoff the video opens with
      bursts: [
        { t0: 1.4, p: [-3.2, 10.4, -10], col: [1, 0.3, 0.6], n: 140, v: 10, seed: 12 },
        { t0: 1.55, p: [2.8, 12.2, -12], col: [0.35, 1, 0.6], n: 140, v: 10, seed: 33 },
      ],
    });
    for (const m of this.world.farWindows) m.visible = false;
    this.render3d(this.world.scene, this.cam, out);
  }

  override draw(c: CanvasRenderingContext2D) {
    dots(c, '0:03', 1420, 150, 34, '#FFD27A', 1);
    c.shadowColor = 'rgba(0,0,0,0.8)'; c.shadowBlur = 30;
    txt(c, 'LIGHTS AT', 1440, 672, 124, DISP, BONE, 'center');
    // drawn twice: a deeper shadow under the gold, which had the least contrast at phone size
    txt(c, 'MIDNIGHT?', 1440, 828, 132, DISP, GOLD, 'center');
    txt(c, 'MIDNIGHT?', 1440, 828, 132, DISP, GOLD, 'center');
    c.shadowBlur = 0;
    const s = 'WLED';
    const w = measure(s, DISP, 108) + 72;
    card(c, 72, 64, w, 148, 74, 'rgba(255,194,71,0.96)');
    txt(c, s, 72 + w / 2, 176, 108, DISP, INK, 'center');
  }

  override post(): PostOverrides { return { bloom: 0.45, bloomThreshold: 0.9, halation: 0.12, ca: 0.3, grain: 0.015, vignette: 0.28 }; }
}
