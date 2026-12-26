// Thumbnail B: the computer asking y/n, huge, and the question "who says yes?" with the phone answering.
import * as THREE from 'three';
import type { Frame } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { HEX } from '@engine/palette';
import { Stage } from '@kit/_stage';
import { buildOffice, type Office } from '@ep/world';
import { onCurve } from '@ep/tubes';
import * as S from '@ep/screens';
import { screenTex } from './thumb';

type C = CanvasRenderingContext2D;

export default class DshThumbB extends Stage {
  private office!: Office;
  private cam = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 200);
  private ms!: THREE.WebGLRenderTarget;

  override build() {
    const term = screenTex(1280, 765, (x) => {
      x.fillStyle = '#100C09'; x.fillRect(0, 0, 1280, 765);
      S.text(x, 'Allow this', 80, 250, 150, S.MONOB, '#F6EAD6');
      S.text(x, 'command?', 80, 430, 150, S.MONOB, '#F6EAD6');
      S.text(x, '(y/n) █', 80, 640, 170, S.MONOB, HEX.signal);
    });
    const phone = screenTex(600, 1290, (x) => S.phone(x, 'home', {}));
    const pc = screenTex(64, 64, () => {});
    this.office = buildOffice(this.ctx.renderer, term, phone, pc);
    this.ms = makeRT(W, H, { samples: 4 });
  }

  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const r = this.ctx.renderer, O = this.office;
    this.cam.position.set(-6.4, 2.9, 8.6);
    this.cam.lookAt(-6.9, 3.0, -0.5);
    this.cam.updateMatrixWorld();
    O.capsule.visible = true; onCurve(O.capsule, O.tube.curve, 0.07);
    O.back.visible = false; O.linkCaps.forEach((c) => (c.visible = false)); O.link.group.visible = false;
    clearRT(r, this.ms, [0, 0, 0], 1);
    r.setRenderTarget(this.ms);
    r.render(O.scene, this.cam);
    this.ctx.comp.draw(r, this.ms.texture, out, { premult: false, mode: 'replace' });
  }

  override draw(c: C) {
    const g = c.createLinearGradient(1920, 0, 700, 0);
    g.addColorStop(0, 'rgba(12,7,4,0.95)'); g.addColorStop(0.6, 'rgba(12,7,4,0.75)'); g.addColorStop(1, 'rgba(12,7,4,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1920, 1080);
    c.save(); c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = 30; c.shadowOffsetY = 10;
    S.text(c, 'WHO SAYS', 1864, 400, 146, S.HEAVY, HEX.bone, 'right');
    S.text(c, 'YES?', 1864, 680, 290, S.HEAVY, HEX.acid, 'right');
    c.restore();
    S.box(c, 60, 50, 460, 136, 28, HEX.signal);
    S.text(c, 'DSH Go', 290, 150, 96, S.HEAVY, '#1D1208', 'center');
  }

  override post() {
    return { bloom: 0.2, bloomThreshold: 0.9, vignette: 0.24, grain: 0, halation: 0.05, ca: 0.2 };
  }
}
