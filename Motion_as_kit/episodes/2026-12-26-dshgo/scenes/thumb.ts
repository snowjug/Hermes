// Thumbnail A: a question about the viewer's own day, over the phone that just got the agent's question.
import * as THREE from 'three';
import type { Frame } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { HEX } from '@engine/palette';
import { Stage } from '@kit/_stage';
import { buildOffice, type Office } from '@ep/world';
import { onCurve } from '@ep/tubes';
import * as S from '@ep/screens';

type C = CanvasRenderingContext2D;

export function screenTex(w: number, h: number, draw: (x: C) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

export default class DshThumbA extends Stage {
  private office!: Office;
  private cam = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 200);
  private ms!: THREE.WebGLRenderTarget;

  override build() {
    const term = screenTex(1280, 765, (x) => S.terminal(x, 1280, 765, { typed: 1, ask: 1, wait: 1964, run: 0, declined: 0, blink: true }));
    const phone = screenTex(600, 1290, (x) => S.phone(x, 'card', { card: { command: 0, reason: 0 } }));
    const pc = screenTex(64, 64, () => {});
    this.office = buildOffice(this.ctx.renderer, term, phone, pc);
    this.ms = makeRT(W, H, { samples: 4 });
  }

  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const r = this.ctx.renderer, O = this.office;
    this.cam.position.set(5.2, 3.9, 10.3);
    this.cam.lookAt(4.65, 3.2, 0);
    this.cam.updateMatrixWorld();
    O.capsule.visible = true; onCurve(O.capsule, O.tube.curve, 0.91);
    O.back.visible = false; O.linkCaps.forEach((c) => (c.visible = false)); O.link.group.visible = false;
    (O.lamp.material as THREE.SpriteMaterial).opacity = 0.45;
    O.phoneGroup.rotation.y = -0.16;
    clearRT(r, this.ms, [0, 0, 0], 1);
    r.setRenderTarget(this.ms);
    r.render(O.scene, this.cam);
    this.ctx.comp.draw(r, this.ms.texture, out, { premult: false, mode: 'replace' });
  }

  override draw(c: C) {
    const g = c.createLinearGradient(0, 0, 1300, 0);
    g.addColorStop(0, 'rgba(12,7,4,0.92)'); g.addColorStop(0.62, 'rgba(12,7,4,0.7)'); g.addColorStop(1, 'rgba(12,7,4,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1920, 1080);
    c.save(); c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = 30; c.shadowOffsetY = 10;
    S.text(c, 'AGENT', 90, 480, 262, S.HEAVY, HEX.bone);
    S.text(c, 'WAITING?', 90, 730, 196, S.HEAVY, HEX.ember);
    c.restore();
    S.box(c, 90, 90, 440, 132, 26, HEX.signal);
    S.text(c, 'DSH Go', 310, 188, 96, S.HEAVY, '#1D1208', 'center');
    // the one button that answers it, under the question and clear of the phone
    c.save(); c.translate(990, 905); c.rotate(-0.06);
    c.shadowColor = 'rgba(0,0,0,0.65)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
    S.box(c, -270, -74, 540, 148, 74, '#9DB4F5');
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.strokeStyle = '#F4F7FF'; c.lineWidth = 6; S.rr(c, -270, -74, 540, 148, 74); c.stroke();
    S.text(c, 'Allow once', 0, 28, 82, S.BOLD, '#111A33', 'center');
    c.restore();
  }

  override post() {
    return { bloom: 0.2, bloomThreshold: 0.9, vignette: 0.24, grain: 0, halation: 0.05, ca: 0.2 };
  }
}
