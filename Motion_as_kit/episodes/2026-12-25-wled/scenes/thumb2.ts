// Thumbnail B: a close, colourful roof corner and strip, words "CAN IT COUNT DOWN?" with a 10-9-8 trail. WLED named small.
import * as THREE from 'three';
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { measure } from '@engine/type';
import { Stage } from '@kit/_stage';
import { World, type V3 } from '@ep/wled_world';
import { FX, type RGB } from '@ep/wled_fx';
import { BONE, GOLD, INK, DISP, txt, card } from '@ep/wled_ui';

export default class Thumb2 extends Stage {
  world!: World;
  cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 300);
  override init() { this.world = new World(); }
  build() {}

  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    // the house to the right, the words on the dark sky to the left
    const p: V3 = [-9.0, 4.8, 19.5], l: V3 = [-5.2, 4.9, 0.5];
    this.cam.position.set(...p); this.cam.lookAt(...l); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    const cols: Record<string, RGB[]> = {};
    for (const z of this.world.order) {
      const n = this.world.strips[z]!.pts.length;
      cols[z] = Array.from({ length: n }, (_, i): RGB => (z === 'windows' ? [1.0, 0.6, 0.2] : z === 'tree' ? [0.02, 0.02, 0.03] : FX.rainbow!(i, n, 0.4)));
    }
    this.world.update(5.0, cols, { power: 1.0, windows: 0.95, snow: 0.45, spill: 0.8, moon: false });
    this.render3d(this.world.scene, this.cam, out);
  }

  override draw(c: CanvasRenderingContext2D) {
    c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = 34;
    txt(c, 'CAN IT', 90, 440, 170, DISP, BONE);
    txt(c, 'COUNT', 90, 630, 170, DISP, BONE);
    txt(c, 'DOWN?', 90, 830, 180, DISP, GOLD);
    c.shadowBlur = 0;
    const s = 'WLED';
    const w = measure(s, DISP, 80) + 60;
    card(c, 90, 90, w, 112, 56, 'rgba(255,194,71,0.96)');
    txt(c, s, 90 + w / 2, 176, 80, DISP, INK, 'center');
  }

  override post(): PostOverrides { return { bloom: 0.45, bloomThreshold: 0.9, halation: 0.12, ca: 0.3, grain: 0.015, vignette: 0.28 }; }
}
