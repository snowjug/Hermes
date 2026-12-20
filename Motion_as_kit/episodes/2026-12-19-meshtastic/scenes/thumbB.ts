// THUMB B: "NO SERVICE?": the phone that says it, next to the radio that does not care (a macro of the glowing radio, its wavefront behind).
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { font, measure } from '@engine/type';
import { BONE, BLOOD, DISPW, rgb, type CamPose } from '@ep/strata';
import { chip } from '@ep/ui';
import MeshtasticVideo, { N } from './main';

export default class ThumbB extends MeshtasticVideo {
  override camAt(): CamPose { return { pos: [-10.2, 2.1, 5.9], look: [-9.2, 1.5, 2.7], fov: 30 }; }
  override nodeState() {
    this.dim = 1;
    this.state.forEach((s, i) => { s.led = 1.3; s.glow = 0.6; s.ringA = 0; s.ringR = -5; if (i === N.YOU) { s.ringA = 1; s.ringR = 3.4; s.ringW = 0.26; s.reach = 14; } });
    this.antLift.fill(0);
  }
  override draw(c: CanvasRenderingContext2D, _f: Frame) {
    const sc = c.createLinearGradient(760, 0, 1250, 0); sc.addColorStop(0, 'rgba(4,8,10,0)'); sc.addColorStop(0.45, 'rgba(4,8,10,0.78)'); sc.addColorStop(1, 'rgba(4,8,10,0.88)');
    c.fillStyle = sc; c.fillRect(760, 0, 1160, 1080);
    this.phone(c, 470, 540, 1.32, -0.07, 'dead', 'dead', 0, 0, 1, 1);
    const w100 = measure('SERVICE?', DISPW, 100), sz = Math.min(250, (960 / w100) * 100);
    c.save(); c.textBaseline = 'alphabetic'; c.shadowColor = 'rgba(0,0,0,0.9)'; c.shadowBlur = 40;
    c.font = font(DISPW, sz); c.fillStyle = BONE; c.textAlign = 'left'; c.fillText('NO', 880, 400);
    c.fillStyle = BLOOD; c.shadowColor = rgb(BLOOD, 0.7); c.shadowBlur = 50; c.fillText('SERVICE?', 880, 400 + sz * 0.98);
    c.restore();
    chip(c, 'MESHTASTIC®', 1440, 960, { size: 56, col: BONE, fill: 'rgba(6,10,12,0.9)', line: rgb(BONE, 0.5), sp: 6, padX: 38 });
  }
  override top() {}
  override lines(_X: LineBatch) {}
  override post(_f: Frame): PostOverrides { return { bloom: 0.7, bloomThreshold: 0.85, vignette: 0.5, grain: 0.02, halation: 0.2 }; }
}
