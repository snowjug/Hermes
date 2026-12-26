// Thumbnail A: "PAID FOR THIS?" (the first spoken line as a question, PLAYBOOK THU-2): the whole TV below the headline, showing the
// sponsored banner and the viewer's apps, one AD stamp on the banner; the tool's name small (the title carries it).
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import * as S from '@ep/screens';

type C = CanvasRenderingContext2D;

export default class Thumb extends Stage {
  build() {}
  override draw(c: C, _f: Frame) {
    const bg = c.createRadialGradient(960, 640, 80, 960, 600, 1200);
    bg.addColorStop(0, '#5c3b10'); bg.addColorStop(0.55, '#1b1630'); bg.addColorStop(1, '#080a14');
    c.fillStyle = bg; c.fillRect(0, 0, 1920, 1080);
    // the TV, straight on: only the banner and "Your apps" (screen rows 100..748, above the next row's label)
    const x = 97, y = 333, w = 1725, h = 582, crop = 100, k = w / S.SW;
    c.save(); c.shadowColor = 'rgba(255,190,60,0.7)'; c.shadowBlur = 110;
    c.fillStyle = '#050608'; c.beginPath(); c.roundRect(x - 18, y - 18, w + 36, h + 36, 30); c.fill(); c.restore();
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, 14); c.clip();
    c.translate(x, y - crop * k); c.scale(k, k); S.drawStock(c, 1.2);
    c.restore();
    // one stamp, on the banner, clear of the "Sponsored" tag
    c.save(); c.translate(1440, 518); c.rotate(-0.18);
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
    c.fillStyle = '#ff4a3a'; c.beginPath(); c.roundRect(-245, -156, 490, 312, 46); c.fill();
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.lineWidth = 14; c.strokeStyle = '#ffffff'; c.beginPath(); c.roundRect(-222, -133, 444, 266, 32); c.stroke();
    S.txt(c, 'AD', 0, 92, 258, S.B9, '#ffffff', 'center', 4);
    c.restore();
    // headline across the top
    const a = 'PAID FOR ', b = 'THIS?';
    const w1 = S.txt(c, a, -4000, 0, 200, S.B9, '#000000'), w2 = S.txt(c, b, -4000, 0, 200, S.B9, '#000000');
    const x0 = 960 - (w1 + w2) / 2;
    c.save(); c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = 30; c.shadowOffsetY = 8;
    S.txt(c, a, x0, 270, 200, S.B9, '#f6f8ff'); S.txt(c, b, x0 + w1, 270, 200, S.B9, '#ffd23f');
    c.restore();
    c.fillStyle = '#6fd3ff'; c.beginPath(); c.roundRect(78, 966, 420, 92, 46); c.fill();
    S.txt(c, 'Free My TV', 288, 1032, 60, S.B9, '#05111c', 'center');
    S.txt(c, 'ILLUSTRATION', 1856, 52, 26, S.B7, '#8f97b3', 'right', 2);
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.12, bloomThreshold: 0.95, vignette: 0.16, grain: 0.004, halation: 0.02, ca: 0.1 }; }
}
