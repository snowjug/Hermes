// THUMB C: "RECORD / 354 KM" with the pain next to it: the dead phone at the right, the radios' lime rings crossing the plywood behind it.
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { font, measure } from '@engine/type';
import { BONE, SIG, DISPW, DISPM, rr, rgb, type CamPose } from '@ep/strata';
import { chip } from '@ep/ui';
import MeshtasticVideo, { N } from './main';

export default class ThumbC extends MeshtasticVideo {
  override camAt(): CamPose { return { pos: [-8.2, 3.0, 8.6], look: [-1.0, 1.3, -0.4], fov: 36 }; }
  override nodeState() {
    this.dim = 1;
    // three crisp rings, on radios in the right half of the frame, so the arcs run behind the phone and never behind the numerals
    const rings: Record<number, number> = { [N.M]: 2.2, [N.S]: 4.4, [N.C]: 6.6 };
    this.state.forEach((s, i) => { s.led = 1.4; s.glow = 0.6; s.ringA = 0; s.ringR = -5; if (rings[i] !== undefined) { s.ringA = 1; s.ringR = rings[i]!; s.ringW = 0.22; s.reach = 16; } });
    this.antLift.fill(0);
  }
  override draw(c: CanvasRenderingContext2D, _f: Frame) {
    // dark scrim on the left (and the bottom third) so the numerals read at 168 px
    const g = c.createLinearGradient(0, 0, 1250, 0); g.addColorStop(0, 'rgba(4,8,10,0.9)'); g.addColorStop(0.7, 'rgba(4,8,10,0.55)'); g.addColorStop(1, 'rgba(4,8,10,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1350, 1080);
    const bg = c.createRadialGradient(260, 1010, 0, 260, 1010, 1050); bg.addColorStop(0, 'rgba(4,8,10,0.7)'); bg.addColorStop(0.55, 'rgba(4,8,10,0.32)'); bg.addColorStop(1, 'rgba(4,8,10,0)');
    c.fillStyle = bg; c.fillRect(0, 600, 1500, 480);
    this.phone(c, 1585, 560, 1.12, -0.07, 'dead', 'dead', 0, 0, 1, 1);
    c.save(); c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(0,0,0,0.9)'; c.shadowBlur = 50; c.font = font(DISPW, 470); c.fillStyle = BONE; c.fillText('354', 70, 590);
    c.shadowColor = rgb(SIG, 0.9); c.shadowBlur = 80; c.font = font(DISPW, 330); c.fillStyle = SIG; c.fillText('KM', 78, 900);
    c.restore();
    // the qualifier that keeps the number honest, as a tag above it: it is the project's record, not a typical range
    const rw = measure('RECORD', DISPM, 150) + 90;
    rr(c, 70, 56, rw, 160, 28); c.fillStyle = 'rgba(6,10,12,0.92)'; c.fill(); c.lineWidth = 10; c.strokeStyle = SIG; c.stroke();
    c.save(); c.shadowColor = rgb(SIG, 0.5); c.shadowBlur = 24; c.font = font(DISPM, 150); c.fillStyle = BONE; c.textAlign = 'center'; c.fillText('RECORD', 70 + rw / 2, 178); c.restore();
    chip(c, 'MESHTASTIC®', 1550, 100, { size: 62, col: BONE, fill: 'rgba(6,10,12,0.9)', line: rgb(BONE, 0.5), sp: 6, padX: 40 });
  }
  override top() {}
  override lines(_X: LineBatch) {}
  override post(_f: Frame): PostOverrides { return { bloom: 0.9, bloomThreshold: 0.85, vignette: 0.45, grain: 0.02, halation: 0.2 }; }
}
