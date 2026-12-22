// Thumbnail B: the smart display on the shelf, lit cold by its own ad, with the one fact from Amazon's help page set huge.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import { font } from '@engine/type';
import { Stage } from '@kit/_stage';
import { Room } from '@ep/room';
import { type C, BOLD, BLACK, WIDE, rr, fill, text } from '@ep/art';

export default class Thumb2 extends Stage {
  room!: Room;
  ms!: THREE.WebGLRenderTarget;
  build() { this.room = new Room(); }
  override bg(_f: Frame, out: THREE.WebGLRenderTarget) {
    const r = this.ctx.renderer;
    if (!this.ms) this.ms = makeRT(W, H, { samples: 4 });
    this.room.cam.position.set(0.05, 1.3, 4.7); this.room.cam.lookAt(-1.68, 1.12, 0); this.room.cam.updateMatrixWorld(true);
    const st = { screen: { k: 'ads' as const, card: 2, glow: 1 }, warm: 0, lamp: 0, server: 0, tablet: 0, brick: 0, dim: 0 };
    this.room.setScreen(st.screen, 0);
    this.room.apply(st, 0);
    clearRT(r, this.ms, LIN.ink, 1);
    r.setRenderTarget(this.ms);
    r.render(this.room.scene, this.room.cam);
    this.ctx.comp.draw(r, this.ms.texture, out, { mode: 'replace', opacity: 1, premult: false });
  }
  override draw(c: C) {
    const g = c.createLinearGradient(0, 0, 1100, 0);
    g.addColorStop(0, 'rgba(6,8,18,0.94)'); g.addColorStop(0.6, 'rgba(6,8,18,0.66)'); g.addColorStop(1, 'rgba(6,8,18,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1100, H);
    const line = (s: string, y: number, size: number) => { c.shadowColor = 'rgba(0,0,0,0.75)'; c.shadowBlur = 22; text(c, s, 90, y, size, WIDE, '#FFFFFF'); c.shadowBlur = 0; };
    line('CAN’T', 388, 232);
    line('TURN IT', 620, 208);
    c.font = font(WIDE, 250); const w = c.measureText('OFF?').width;
    rr(c, 66, 682, w + 48, 262, 28); fill(c, '#FF3B30');
    text(c, 'OFF?', 90, 892, 250, WIDE, '#FFFFFF');
    rr(c, 84, 984, 520, 78, 39); fill(c, '#FFB547');
    text(c, 'ECHO SHOW ADS', 344, 1040, 42, BLACK, '#1A1208', 'center', 1);
    rr(c, 849, 1020, 222, 40, 20); fill(c, 'rgba(8,6,4,0.7)');
    text(c, 'ILLUSTRATION', 960, 1049, 24, BOLD, '#D9CCBC', 'center', 2);
  }
  override post(): PostOverrides { return { bloom: 0.45, vignette: 0.3, grain: 0.025, ca: 0.4, halation: 0.1 }; }
}
