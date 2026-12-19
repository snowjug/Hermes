// THUMB: the thumbnail, rendered as a still after the end of the timeline. The Milky Way over Atacama on the night of the "born" date, a giant "YOUR BIRTH SKY",
// and a FREE chip. (1280x720 is cut from the 1920x1080 render.)
import type * as THREE from 'three';
import { skyFrame } from '@ep/sky';
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { BONE, GOLD, ICE, SANSW, MONOB, rgb, font, measure, glow, glint } from '@ep/zlook';
import StellariumVideo from './main';

type C = CanvasRenderingContext2D;
export default class Thumb extends StellariumVideo {
  /** the hook's sky, after the date has landed */
  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const { st } = this.hookState(this.e('born') + 0.5);
    st.yaw = 168; st.pitch = 32; st.fpx = 620; st.cen = [-250, -40];
    st.mwGain = 5.4; st.starGain = 1.3;
    this.fr = skyFrame(st);
    this.sky.render(this.ctx.renderer, out, this.fr);
  }
  override draw(c: C, _f: Frame) {
    // a dark wash on the left for the words
    const g = c.createLinearGradient(0, 0, 1250, 0);
    g.addColorStop(0, 'rgba(2,4,12,0.88)'); g.addColorStop(0.55, 'rgba(2,4,12,0.55)'); g.addColorStop(1, 'rgba(2,4,12,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1250, 1080);
    c.save(); c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(2,4,12,0.9)'; c.shadowBlur = 40;
    c.font = font(SANSW, 190); c.fillStyle = BONE; c.fillText('YOUR', 90, 430);
    c.font = font(SANSW, 250); c.fillStyle = GOLD; c.shadowColor = rgb(GOLD, 0.6); c.shadowBlur = 60;
    c.fillText('BIRTH', 82, 660);
    c.fillText('SKY', 82, 890);
    c.restore();
    glint(c, 1150, 640, 110, BONE, 0.9);
    glow(c, 1150, 640, 220, ICE, 0.18);
    // FREE
    c.save(); c.font = font(MONOB, 64); c.letterSpacing = '8px';
    const w = measure('FREE', MONOB, 64, 8) + 70;
    c.fillStyle = 'rgba(3,6,18,0.8)'; c.strokeStyle = GOLD; c.lineWidth = 6; c.beginPath(); c.roundRect(1520, 90, w, 100, 50); c.fill(); c.stroke();
    c.fillStyle = GOLD; c.fillText('FREE', 1555, 158);
    c.restore();
  }
  override top(_c: C, _f: Frame) {}
  override lines(_X: LineBatch, _f: Frame) {}
  override post(_f: Frame): PostOverrides { return { bloom: 0.75, bloomThreshold: 0.95, bloomKnee: 0.55, bloomRadius: 0.85, halation: 0.06, grain: 0.02, vignette: 0.45, ca: 0.4, flash: 0, zoom: 1, shake: [0, 0], fade: 0 }; }
}
