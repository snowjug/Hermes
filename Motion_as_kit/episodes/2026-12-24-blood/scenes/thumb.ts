// Thumbnail A: the project's own tagline as a question over the lit code city. <= 4 words (name tag + two words).
import * as THREE from 'three';
import type { Frame } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { Stage } from '@kit/_stage';
import { City } from '@ep/world';
import * as U from '@ep/ui';

export default class BloodThumbA extends Stage {
  private city!: City;
  private ms!: THREE.WebGLRenderTarget;

  build() {
    this.city = new City();
    this.ms = makeRT(W, H, { samples: 4 });
  }

  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const r = this.ctx.renderer;
    clearRT(r, this.ms, [0, 0, 0], 0);
    r.setRenderTarget(this.ms);
    this.city.look([-1.7, 6.2, 10.0], [-3.6, 0.2, 0.6]);
    this.city.update({ t: 30, edit: 1, pulseAt: 20, arcs: 1, cached: 1, wordAt: Infinity, dim: 1 });
    r.render(this.city.scene, this.city.camera);
    this.ctx.comp.draw(r, this.ms.texture, out, { premult: false });
  }

  override draw(c: CanvasRenderingContext2D) {
    const g = c.createLinearGradient(0, 0, 1400, 0);
    g.addColorStop(0, 'rgba(7,9,13,0.96)'); g.addColorStop(0.55, 'rgba(7,9,13,0.72)'); g.addColorStop(1, 'rgba(7,9,13,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1920, 1080);
    U.text(c, 'STUPIDLY', 90, 500, 250, U.BLACK, U.BONE);
    U.text(c, 'FAST?', 90, 780, 300, U.BLACK, U.PURPLE);
    U.box(c, 90, 80, 560, 140, 24, U.RED);
    U.text(c, 'BLOOD', 370, 182, 104, U.WIDE, '#FFFFFF', 'center', 4);
  }

  override post() {
    return { bloom: 0.25, bloomThreshold: 0.92, vignette: 0.2, grain: 0, halation: 0.04, ca: 0.2 };
  }
}
