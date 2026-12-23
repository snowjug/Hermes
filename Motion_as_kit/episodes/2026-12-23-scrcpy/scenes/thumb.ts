// Thumbnail plates (rendered after the end of the timeline): the same desk, one big question, the tool's name small in a corner.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import { F, font, measure } from '@engine/type';
import { TAU } from '@engine/util';
import { Stage } from '@kit/_stage';
import { World, type WorldState, type V3 } from '@ep/world';
import { WIN_PHONE, fr, tx, type C, INK, COBALT, TANG } from '@ep/screens';

const WIDE = F.archivo(125, 900), B = F.archivo(100, 800);

export default class Thumb extends Stage {
  protected variant = 1;
  private world!: World;
  private ms!: THREE.WebGLRenderTarget;

  build() { this.world = new World(); }

  private state(): WorldState {
    const chat = { k: 'chat' as const, typed: 0, sent: 1, reply: 1 };
    const w = { ...WIN_PHONE, x: 880, y: 60, w: 400, h: 866 };
    return {
      phone: this.variant === 1 ? { k: 'home' } : chat,
      // a pointer on the window's send button: the computer is in control
      desk: { mirror: { a: 1, win: w }, cursor: { x: w.x + 8 + (w.w - 16) * (478 / 540), y: w.y + 52 + (w.h - 60) * (1016 / 1170), press: 0.35 } },
      unplug: 0, video: 1, clicks: 0.9, stream: 0, back: 0, air: 0, hook: -1, drop: -1, typing: -1, mouse: [0, 0],
    };
  }

  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer: r, comp } = this.ctx;
    const [p, l]: V3[] = this.variant === 1 ? [[-1.2, 3.1, 9.4], [-1.05, 2.85, -0.2]] : [[-0.9, 3.0, 9.0], [-0.9, 2.95, -0.2]];
    this.world.cam.position.set(...p!); this.world.cam.lookAt(...l!); this.world.cam.updateMatrixWorld(true);
    this.world.apply(this.state(), 1.3);
    if (!this.ms) this.ms = makeRT(W, H, { samples: 4 });
    clearRT(r, this.ms, LIN.ink, 1);
    r.setRenderTarget(this.ms);
    r.render(this.world.scene, this.world.cam);
    comp.draw(r, this.ms.texture, out, { mode: 'replace', opacity: 1, premult: false });
    const U = this.ui; U.clear();
    this.art(U.ctx);
    comp.draw(r, U.upload(), out);
    return { hud: 0, ...this.post() };
  }

  private art(c: C) {
    const big = (s: string, x: number, y: number, size: number, bg: string, fg = '#FFFFFF', rot = 0) => {
      const w = measure(s, WIDE, size, 2) + size * 0.55;
      c.save(); c.translate(x, y); c.rotate(rot);
      c.shadowColor = 'rgba(20,10,0,0.35)'; c.shadowBlur = 36; c.shadowOffsetY = 16;
      fr(c, 0, -size * 0.93, w, size * 1.18, size * 0.16, bg);
      c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.font = font(WIDE, size); c.letterSpacing = '2px'; c.fillStyle = fg; c.textAlign = 'left'; c.fillText(s, size * 0.27, 0);
      c.letterSpacing = '0px'; c.restore();
      return w;
    };
    if (this.variant === 1) {
      big('PHONE', 60, 232, 190, INK);
      big('ON PC?', 60, 470, 190, COBALT);
    } else {
      big('TEXT FROM', 60, 190, 150, '#FFFFFF', INK);
      big('YOUR PC?', 60, 380, 150, TANG, INK);
    }
    // the name, the price and the platform, clear of the phone and of the duration badge (bottom right)
    const w = measure('scrcpy', WIDE, 72, 1);
    fr(c, 640, 918, w + 618, 112, 56, '#FFFFFF');
    c.font = font(WIDE, 72); c.fillStyle = INK; c.fillText('scrcpy', 680, 998);
    fr(c, 680 + w + 30, 938, 220, 72, 36, COBALT);
    tx(c, 'FREE', 680 + w + 140, 992, 46, B, '#FFFFFF', 'center', 3);
    fr(c, 680 + w + 262, 938, 296, 72, 36, INK);
    tx(c, 'ANDROID', 680 + w + 410, 992, 46, B, '#FFFFFF', 'center', 2);
    // a curved copy arrow from the phone into the window
    c.save(); c.strokeStyle = TANG; c.lineWidth = 26; c.lineCap = 'round';
    c.beginPath(); c.moveTo(590, 690); c.quadraticCurveTo(1000, 900, 1390, 735); c.stroke();
    c.fillStyle = TANG; c.translate(1390, 735); c.rotate(-0.4);
    c.beginPath(); c.moveTo(48, 0); c.lineTo(-18, -40); c.lineTo(-18, 40); c.closePath(); c.fill();
    c.restore();
    c.fillStyle = TANG; c.beginPath(); c.arc(590, 690, 22, 0, TAU); c.fill();
  }

  override post(): PostOverrides { return { bloom: 0.08, bloomThreshold: 1.1, halation: 0.02, ca: 0.3, grain: 0.012, vignette: 0.14 }; }
}
