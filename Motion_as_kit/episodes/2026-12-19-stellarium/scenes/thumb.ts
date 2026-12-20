// THUMB: the thumbnail, rendered as a still after the end of the timeline. The Milky Way over Atacama on the night of the "born" date, a giant "YOUR BIRTH SKY",
// and a FREE chip. (1280x720 is cut from the 1920x1080 render.)
import type * as THREE from 'three';
import { skyFrame } from '@ep/sky';
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { BONE, GOLD, ICE, SANSW, MONOB, MONOM, rgb, font, measure, glow, glint } from '@ep/zlook';
import StellariumVideo from './main';

type C = CanvasRenderingContext2D;
export default class Thumb extends StellariumVideo {
  /** the hook's sky, after the date has landed */
  override mid(_f: Frame, out: THREE.WebGLRenderTarget) {
    const { st } = this.hookState(this.e('born') + 0.5);
    st.yaw = 168; st.pitch = 32; st.fpx = 700; st.cen = [-250, -110];
    st.mwGain = 7.0; st.starGain = 1.5;
    this.fr = skyFrame(st);
    this.sky.render(this.ctx.renderer, out, this.fr);
  }
  override draw(c: C, _f: Frame) {
    // an ice-blue glow along the band (the gold type sits on a blue field), then a dark wash on the left for the words
    glow(c, 1180, 300, 460, ICE, 0.28); glow(c, 1500, 720, 380, ICE, 0.26);
    const g = c.createLinearGradient(0, 0, 1100, 0);
    g.addColorStop(0, 'rgba(2,4,12,0.86)'); g.addColorStop(0.55, 'rgba(2,4,12,0.5)'); g.addColorStop(1, 'rgba(2,4,12,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1100, 1080);
    c.save(); c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(2,4,12,0.9)'; c.shadowBlur = 40;
    c.font = font(SANSW, 205); c.fillStyle = BONE; c.fillText('YOUR', 90, 470);
    c.font = font(SANSW, 270); c.fillStyle = GOLD; c.shadowColor = rgb(GOLD, 0.6); c.shadowBlur = 60;
    c.fillText('BIRTH', 82, 725);
    c.fillText('SKY', 82, 985);
    c.restore();
    glint(c, 1230, 700, 55, BONE, 0.9);
    glow(c, 1180, 700, 220, ICE, 0.18);
  }
  /** drawn after the post pass, so the small type keeps its true colour: the FREE chip, the tool tag and the hook's own date readout */
  override top(c: C, _f: Frame) {
    c.save(); c.textBaseline = 'alphabetic';
    c.font = font(MONOB, 92); c.letterSpacing = '9px';
    const w = measure('FREE', MONOB, 92, 9) + 84;
    c.shadowColor = rgb(GOLD, 0.5); c.shadowBlur = 30;
    c.fillStyle = GOLD; c.beginPath(); c.roundRect(90, 90, w, 140, 70); c.fill();
    c.shadowBlur = 0; c.fillStyle = '#05070F'; c.fillText('FREE', 132, 190);
    c.restore();
    c.save(); c.fillStyle = GOLD; c.shadowColor = rgb(GOLD, 0.7); c.shadowBlur = 16; c.beginPath();
    c.moveTo(483, 128); c.quadraticCurveTo(483, 159, 514, 159); c.quadraticCurveTo(483, 159, 483, 190); c.quadraticCurveTo(483, 159, 452, 159); c.quadraticCurveTo(483, 159, 483, 128); c.fill();
    c.restore();
    c.save(); c.textBaseline = 'alphabetic'; c.shadowColor = 'rgba(2,4,12,0.85)'; c.shadowBlur = 14;
    c.font = font(MONOB, 54); c.letterSpacing = '10px'; c.fillStyle = BONE; c.fillText('STELLARIUM', 519, 178);
    c.textAlign = 'right'; c.font = font(MONOB, 96); c.letterSpacing = '4px'; c.fillText('14 JUL 1998', 1839, 185);
    c.shadowBlur = 0; c.fillStyle = GOLD; c.fillRect(1160, 213, 683, 5);
    c.font = font(MONOM, 30); c.letterSpacing = '6px'; c.fillStyle = rgb(BONE, 0.62); c.fillText('ATACAMA DESERT, CHILE', 1843, 262);
    c.restore();
  }
  override lines(_X: LineBatch, _f: Frame) {}
  override post(_f: Frame): PostOverrides { return { bloom: 0.75, bloomThreshold: 0.95, bloomKnee: 0.55, bloomRadius: 0.85, halation: 0.06, grain: 0.02, vignette: 0.45, ca: 0.4, flash: 0, zoom: 1, shake: [0, 0], fade: 0 }; }
}
