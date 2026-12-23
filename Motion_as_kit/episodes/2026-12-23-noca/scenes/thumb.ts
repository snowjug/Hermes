// Thumbnail A (question, PLAYBOOK THU-2): the wall of eight agent monitors under a huge "TRUST IT?" and a giant coral cursor.
// Rendered by `render-node.mjs stills --only thumb`.
import * as THREE from 'three';
import { makeRT, clearRT, W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import * as U from '@ep/ui';
import { chip, shadow } from '@ep/panels';
import { Wall } from '@ep/world';

type C = CanvasRenderingContext2D;

export default class Thumb extends Stage {
  private wall!: Wall;
  private ms!: THREE.WebGLRenderTarget;
  build() { this.wall = new Wall(); this.ms = makeRT(W, H, { samples: 4 }); }
  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const r = this.ctx.renderer;
    clearRT(r, this.ms, [0, 0, 0], 0);
    r.setRenderTarget(this.ms);
    this.wall.update({ t: 20.3, power: new Array(8).fill(1), done: new Array(8).fill(0), dim: 0 });
    this.wall.look(new THREE.Vector3(-0.5, -0.45, 17.6), new THREE.Vector3(0.03, -0.9, 0));
    r.render(this.wall.scene, this.wall.camera);
    this.ctx.comp.draw(r, this.ms.texture, out, { premult: false });
  }
  override draw(c: C, _f: Frame) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(5,6,12,0.2)'); g.addColorStop(0.45, 'rgba(5,6,12,0.05)'); g.addColorStop(0.74, 'rgba(5,6,12,0.55)'); g.addColorStop(1, 'rgba(5,6,12,0.92)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the thing it is about to click (the click ring spreads under the lettering, so the word stays clean)
    shadow(c, 1000, 250, 790, 190, 34, 2);
    U.box(c, 1000, 250, 790, 190, 34, '#E5484D', '#FFFFFF', 7);
    U.ripple(c, 1742, 418, 0.16, '#FFFFFF', 20, 110, 0.5);
    U.text(c, 'DELETE ALL', 1370, 377, 80, U.WIDE, '#FFFFFF', 'center', 2);
    // the headline, fitted to the frame
    const a = 'TRUST', b = 'IT?';
    let size = 330;
    const gap = 70;
    size = Math.min(size, (size * 1800) / (U.tw(a, U.WIDE, size) + gap + U.tw(b, U.WIDE, size)));
    const wa = U.tw(a, U.WIDE, size), x0 = (W - wa - gap - U.tw(b, U.WIDE, size)) / 2, y = 1000;
    U.box(c, x0 - 40, y - size * 0.86, wa + gap + U.tw(b, U.WIDE, size) + 80, size * 1.02, 34, 'rgba(9,11,20,0.3)');
    U.text(c, a, x0, y, size, U.WIDE, '#FFFFFF');
    U.text(c, b, x0 + wa + gap, y, size, U.WIDE, U.CORAL);
    // a giant agent cursor about to click
    U.cursorArrow(c, 1742, 418, 4.5, 0, U.CORAL, '#FFFFFF');
    chip(c, 62, 84, 'NVIDIA NOCA', 62, 'rgba(9,11,20,0.92)', '#FFFFFF', { line: U.CORAL });
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.12, bloomThreshold: 0.95, vignette: 0.16, grain: 0.012, halation: 0.04, ca: 0.2 }; }
}
