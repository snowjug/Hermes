// THUMB B (free CAD; only a Studio test variant, not the main thumbnail): FREE CAD on label tape across the top left, the PETG case big and low on the right with its reflection, the SOLIDCRAFT wordmark.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { LIN } from '@engine/palette';
import { Stage } from '@kit/_stage';
import { World } from '@ep/sc_world';
import { FINAL } from '@ep/sc_case';
import { BONE, DISPW, tape, embossed } from '@ep/sc_ui';

const D2R = Math.PI / 180;
export default class Thumb2 extends Stage {
  w!: World;
  build() {}
  override init() { this.w = new World(this.ctx.renderer, { ink2: LIN.ink2, ash: LIN.ash, acid: LIN.acid }); this.build(); }
  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const w = this.w, r = this.ctx.renderer;
    const st = FINAL(32); st.rim = 0; st.edge = 0.45;
    w.cs.set(st); w.cs.group.visible = true; w.shadow.visible = true;
    const az = 34 * D2R, el = 24 * D2R, d = 196, ly = 12;
    w.cam.position.set(d * Math.cos(el) * Math.sin(az), ly + d * Math.sin(el), d * Math.cos(el) * Math.cos(az));
    w.cam.fov = 30; w.cam.aspect = 16 / 9; w.cam.setViewOffset(1920, 1080, -330, -170, 1920, 1080); w.cam.updateProjectionMatrix(); w.cam.lookAt(0, ly, 0); w.cam.updateMatrixWorld();
    w.render(r, out, true);
  }
  override draw(c: CanvasRenderingContext2D, _f: Frame) {
    tape(c, 700, 230, 1240, 290, { k: 1, col: '#07080A' });
    embossed(c, 'FREE CAD', 700, 306, 196, DISPW, BONE, { sp: 3, align: 'center' });
    tape(c, 520, 990, 640, 100, { k: 1 }); embossed(c, 'SOLIDCRAFT', 520, 1020, 56, DISPW, BONE, { sp: 3, align: 'center' });
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.55, bloomThreshold: 0.8, halation: 0.3, vignette: 0.45, grain: 0.03, ca: 0.8 }; }
}
