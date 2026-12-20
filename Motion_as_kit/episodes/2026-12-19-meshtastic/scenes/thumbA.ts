// THUMB A: "354 KM / RECORD": the plywood model from a low three-quarter angle, the first radio's wavefront crossing the layers as a thin link, a giant odometer result.
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { font } from '@engine/type';
import { BONE, SIG, MONOB, DISPW, DISPM, rr, rgb, type CamPose } from '@ep/strata';
import { chip } from '@ep/ui';
import MeshtasticVideo, { N } from './main';

export default class ThumbA extends MeshtasticVideo {
  override camAt(): CamPose { return { pos: [-8.2, 3.0, 8.6], look: [-1.0, 1.3, -0.4], fov: 36 }; }
  override nodeState() {
    this.dim = 1;
    this.state.forEach((s, i) => { s.led = 1.2; s.glow = 0.6; s.ringA = 0; s.ringR = -5; if (i === N.YOU) { s.ringA = 1; s.ringR = 5.6; s.ringW = 0.14; s.reach = 16; } });
    this.antLift.fill(0);
  }
  override draw(c: CanvasRenderingContext2D, _f: Frame) {
    // dark scrim on the left so the numerals read at 168 px
    const g = c.createLinearGradient(0, 0, 1250, 0); g.addColorStop(0, 'rgba(4,8,10,0.86)'); g.addColorStop(0.7, 'rgba(4,8,10,0.5)'); g.addColorStop(1, 'rgba(4,8,10,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1350, 1080);
    c.save(); c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(0,0,0,0.9)'; c.shadowBlur = 50; c.font = font(DISPW, 470); c.fillStyle = BONE; c.fillText('354', 70, 560);
    c.shadowColor = rgb(SIG, 0.9); c.shadowBlur = 80; c.font = font(DISPW, 330); c.fillStyle = SIG; c.fillText('KM', 78, 880);
    c.restore();
    // the qualifier that keeps the number honest: it is the project's record, not a typical range
    rr(c, 1110, 735, 720, 190, 95); c.fillStyle = 'rgba(6,10,12,0.92)'; c.fill(); c.lineWidth = 8; c.strokeStyle = SIG; c.stroke();
    c.save(); c.shadowColor = rgb(SIG, 0.55); c.shadowBlur = 26; c.font = font(DISPM, 124); c.fillStyle = BONE; c.textAlign = 'center'; c.fillText('RECORD', 1470, 862); c.restore();
    chip(c, 'MESHTASTIC®', 1440, 150, { size: 62, col: BONE, fill: 'rgba(6,10,12,0.9)', line: rgb(BONE, 0.5), sp: 6, padX: 40 });
    void MONOB;
  }
  override top() {}
  override lines(_X: LineBatch) {}
  override post(_f: Frame): PostOverrides { return { bloom: 0.75, bloomThreshold: 0.85, vignette: 0.45, grain: 0.02, halation: 0.2 }; }
}
