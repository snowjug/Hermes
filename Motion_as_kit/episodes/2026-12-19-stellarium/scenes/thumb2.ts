// THUMB2: the second concept. The Big Dipper after +100,000 years of its own proper motion (Hipparcos, linear), today's shape dotted behind it,
// a giant "+100,000 YEARS" and a FREE chip.
import type * as THREE from 'three';
import { skyFrame } from '@ep/sky';
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { BONE, GOLD, ICE, SANSW, MONOB, rgb, font, measure, glow } from '@ep/zlook';
import { dipperState, linesDipper } from '@ep/beat_dipper';
import type { Plate } from '@ep/plate';
import StellariumVideo from './main';

type C = CanvasRenderingContext2D;
export default class Thumb2 extends StellariumVideo {
  /** the instant the Dipper sits at +100,000 years (the end of the bend) */
  private tb() { return this.e('shape') + 0.2; }
  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const { st } = dipperState(this as unknown as Plate, this.tb());
    st.fpx = 1150; st.cen = [470, 20]; st.mwGain = 3.4; st.starGain = 1.3;
    this.fr = skyFrame(st);
    this.sky.render(this.ctx.renderer, out, this.fr);
  }
  override lines(X: LineBatch, _f: Frame) { linesDipper(this as unknown as Plate, X, this.tb()); }
  override draw(c: C, _f: Frame) {
    const g = c.createLinearGradient(0, 0, 1100, 0);
    g.addColorStop(0, 'rgba(2,4,12,0.9)'); g.addColorStop(0.6, 'rgba(2,4,12,0.55)'); g.addColorStop(1, 'rgba(2,4,12,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1100, 1080);
    c.save(); c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(2,4,12,0.9)'; c.shadowBlur = 40;
    c.font = font(SANSW, 178); c.fillStyle = GOLD; c.shadowColor = rgb(GOLD, 0.55); c.shadowBlur = 60;
    c.fillText('+100,000', 84, 520);
    c.font = font(SANSW, 178); c.fillStyle = BONE; c.shadowColor = 'rgba(2,4,12,0.9)'; c.shadowBlur = 40;
    c.fillText('YEARS', 84, 720);
    c.restore();
    glow(c, 1450, 520, 380, ICE, 0.08);
    c.save(); c.font = font(MONOB, 64); c.letterSpacing = '8px';
    const w = measure('FREE', MONOB, 64, 8) + 70;
    c.fillStyle = 'rgba(3,6,18,0.8)'; c.strokeStyle = GOLD; c.lineWidth = 6; c.beginPath(); c.roundRect(96, 900, w, 100, 50); c.fill(); c.stroke();
    c.fillStyle = GOLD; c.fillText('FREE', 131, 968);
    c.restore();
  }
  override top(_c: C, _f: Frame) {}
  override post(_f: Frame): PostOverrides { return { bloom: 0.75, bloomThreshold: 0.95, bloomKnee: 0.55, bloomRadius: 0.85, halation: 0.06, grain: 0.02, vignette: 0.45, ca: 0.4, flash: 0, zoom: 1, shake: [0, 0], fade: 0 }; }
}
