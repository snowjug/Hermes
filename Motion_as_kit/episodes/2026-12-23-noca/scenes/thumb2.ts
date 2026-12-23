// Thumbnail B (statement): "8 AI AGENTS" over the wall, "1 TERMINAL" below. Rendered by `render-node.mjs stills --only thumb2`.
import * as THREE from 'three';
import { makeRT, clearRT, W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import * as U from '@ep/ui';
import { chip } from '@ep/panels';
import { Wall } from '@ep/world';

type C = CanvasRenderingContext2D;

export default class Thumb2 extends Stage {
  private wall!: Wall;
  private ms!: THREE.WebGLRenderTarget;
  build() { this.wall = new Wall(); this.ms = makeRT(W, H, { samples: 4 }); }
  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const r = this.ctx.renderer;
    clearRT(r, this.ms, [0, 0, 0], 0);
    r.setRenderTarget(this.ms);
    this.wall.update({ t: 33.4, power: new Array(8).fill(1), done: new Array(8).fill(0), dim: 0 });
    this.wall.look(new THREE.Vector3(0, 0.2, 13.4), new THREE.Vector3(0, -0.25, 0));
    r.render(this.wall.scene, this.wall.camera);
    this.ctx.comp.draw(r, this.ms.texture, out, { premult: false });
  }
  override draw(c: C, _f: Frame) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(5,6,12,0.96)'); g.addColorStop(0.26, 'rgba(5,6,12,0.55)'); g.addColorStop(0.45, 'rgba(5,6,12,0.0)'); g.addColorStop(0.7, 'rgba(5,6,12,0.4)'); g.addColorStop(1, 'rgba(5,6,12,0.96)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const a = '8 AI AGENTS';
    const s1 = Math.min(250, (250 * 1800) / U.tw(a, U.WIDE, 250));
    const w1 = U.tw(a, U.WIDE, s1), x1 = (W - w1) / 2;
    U.text(c, '8', x1, 270, s1, U.WIDE, U.CORAL);
    U.text(c, 'AI AGENTS', x1 + U.tw('8 ', U.WIDE, s1), 270, s1, U.WIDE, '#FFFFFF');
    const b = '1 TERMINAL';
    const s2 = 160;
    U.box(c, 60, 872, U.tw(b, U.WIDE, s2) + 80, 180, 30, U.CORAL);
    U.text(c, b, 100, 1018, s2, U.WIDE, '#FFFFFF');
    chip(c, 80, 368, 'NVIDIA NOCA', 50, 'rgba(9,11,20,0.92)', '#FFFFFF', { line: U.CORAL });
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.12, bloomThreshold: 0.95, vignette: 0.16, grain: 0.012, halation: 0.04, ca: 0.2 }; }
}
