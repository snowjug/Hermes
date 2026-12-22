// Thumbnail A: one Echo screen split on the diagonal, the ad screen (cold) against TECHO5's clock (warm), under a question about the viewer's own screen.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { clearRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import { font } from '@engine/type';
import { Stage } from '@kit/_stage';
import { drawScreen, SW } from '@ep/screen';
import { type C, BOLD, BLACK, WIDE, rr, fill, text } from '@ep/art';

export default class Thumb extends Stage {
  build() {}
  override bg(_f: Frame, out: THREE.WebGLRenderTarget) { clearRT(this.ctx.renderer, out, LIN.ink); }
  override draw(c: C) {
    const g = c.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, '#0D1630'); g.addColorStop(0.5, '#181016'); g.addColorStop(1, '#43260A');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // two screens side by side: the ads, and the same screen after
    const device = (x: number, y: number, w: number, warm: boolean, tilt: number) => {
      const h = w / 2;
      c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(tilt); c.translate(-w / 2, -h / 2);
      c.shadowColor = warm ? 'rgba(255,150,60,0.8)' : 'rgba(0,0,0,0.7)'; c.shadowBlur = warm ? 100 : 70; c.shadowOffsetY = 22;
      rr(c, -30, -30, w + 60, h + 60, 48); fill(c, '#08080B'); c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.save(); rr(c, 0, 0, w, h, 18); c.clip(); c.scale(w / SW, w / SW);
      if (warm) drawScreen(c, { k: 'clock', photo: 0, time: '6:17', weather: 0 }, 0);
      else drawScreen(c, { k: 'ads', card: 2, glow: 1 }, 0);
      c.restore();
      // the free screen a notch brighter and warmer, so the eye lands on the after state
      if (warm) { c.globalCompositeOperation = 'screen'; rr(c, 0, 0, w, h, 18); fill(c, 'rgba(255,190,120,0.13)'); c.globalCompositeOperation = 'source-over'; }
      c.restore();
    };
    device(52, 396, 880, false, -0.035);
    device(988, 396, 880, true, 0.035);
    c.save(); c.translate(960, 616); rr(c, -92, -92, 184, 184, 92); fill(c, '#FFFFFF');
    c.strokeStyle = '#14101A'; c.lineWidth = 26; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-42, 0); c.lineTo(42, 0); c.moveTo(8, -38); c.lineTo(46, 0); c.lineTo(8, 38); c.stroke(); c.restore();
    c.font = font(WIDE, 178); c.letterSpacing = '0px';
    const s1 = 'STILL SEEING ';
    const fs = 178 * Math.min(1, 1760 / (c.measureText(s1).width + c.measureText('ADS?').width + 40));
    c.font = font(WIDE, fs);
    const w1 = c.measureText(s1).width, w2 = c.measureText('ADS?').width;
    const tx = (W - w1 - w2) / 2;
    c.shadowColor = 'rgba(0,0,0,0.8)'; c.shadowBlur = 24; c.shadowOffsetY = 8;
    text(c, s1, tx, 236, fs, WIDE, '#FFFFFF');
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    rr(c, tx + w1 - 22, 236 - fs * 0.86, w2 + 44, fs * 1.07, 24); fill(c, '#FF3B30');
    text(c, 'ADS?', tx + w1, 236, fs, WIDE, '#FFFFFF');
    // centred: YouTube's duration badge covers the bottom-right corner
    c.save(); c.translate(960, 968); c.rotate(-0.035);
    rr(c, -475, -75, 950, 150, 75); fill(c, '#FFB547');
    text(c, 'FREE: TECHO5', 0, 38, 108, BLACK, '#1A1208', 'center', 1);
    c.restore();
    rr(c, 48, 1020, 222, 40, 20); fill(c, 'rgba(8,6,4,0.7)');
    text(c, 'ILLUSTRATION', 159, 1049, 24, BOLD, '#D9CCBC', 'center', 2);
  }
  override post(): PostOverrides { return { bloom: 0.25, vignette: 0.28, grain: 0.02, ca: 0.3, halation: 0.08 }; }
}
