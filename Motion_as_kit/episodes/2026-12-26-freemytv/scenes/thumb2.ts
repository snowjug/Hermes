// Thumbnail B: one whole TV split down the middle, sponsored yellow against the clean glass screen: "ADS ABOVE YOUR APPS?"
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import * as S from '@ep/screens';

type C = CanvasRenderingContext2D;

export default class Thumb2 extends Stage {
  build() {}
  override draw(c: C, _f: Frame) {
    const bg = c.createRadialGradient(960, 700, 80, 960, 640, 1200);
    bg.addColorStop(0, '#26304f'); bg.addColorStop(1, '#070912');
    c.fillStyle = bg; c.fillRect(0, 0, 1920, 1080);
    const x = 250, y = 262, w = 1420, h = 800, k = w / S.SW;
    c.save(); c.shadowColor = 'rgba(111,211,255,0.4)'; c.shadowBlur = 100; c.fillStyle = '#050608'; c.beginPath(); c.roundRect(x - 22, y - 22, w + 44, h + 44, 28); c.fill(); c.restore();
    const half = (stock: boolean) => {
      c.save(); c.beginPath();
      if (stock) { c.moveTo(x, y); c.lineTo(x + w / 2 + 70, y); c.lineTo(x + w / 2 - 70, y + h); c.lineTo(x, y + h); }
      else { c.moveTo(x + w / 2 + 70, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h); c.lineTo(x + w / 2 - 70, y + h); }
      c.closePath(); c.clip();
      c.translate(x, y); c.scale(k, h / S.SH);
      if (stock) S.drawStock(c, 1.2); else S.drawFree(c, 1.2, { focus: 1 });
      c.restore();
    };
    half(true); half(false);
    c.save(); c.strokeStyle = '#ffffff'; c.lineWidth = 14; c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 24;
    c.beginPath(); c.moveTo(x + w / 2 + 74, y - 30); c.lineTo(x + w / 2 - 74, y + h + 30); c.stroke(); c.restore();
    // headline
    const w1 = S.txt(c, 'ADS ABOVE ', -4000, 0, 130, S.B9, '#000000');
    const w2 = S.txt(c, 'YOUR APPS?', -4000, 0, 130, S.B9, '#000000');
    const x0 = 960 - (w1 + w2) / 2;
    S.txt(c, 'ADS ABOVE ', x0, 184, 130, S.B9, '#ffd23f');
    S.txt(c, 'YOUR APPS?', x0 + w1, 184, 130, S.B9, '#f6f8ff');
    // the labels sit on the top bezel, clear of the menu tabs and status icons
    const label = (s: string, cx: number, fill: string, fg: string) => {
      c.fillStyle = fill; c.beginPath(); c.roundRect(cx - 140, 222, 280, 68, 34); c.fill();
      S.txt(c, s, cx, 271, 46, S.B9, fg, 'center', 2);
    };
    label('BEFORE', 520, '#ffd23f', '#1d1704');
    label('AFTER', 1460, '#6fd3ff', '#06111d');
    c.fillStyle = '#6fd3ff'; c.beginPath(); c.roundRect(70, 964, 430, 96, 48); c.fill();
    S.txt(c, 'Free My TV', 285, 1032, 62, S.B9, '#05111c', 'center');
    S.txt(c, 'ILLUSTRATION', 1850, 70, 28, S.B7, '#8f97b3', 'right', 2);
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.1, bloomThreshold: 0.95, vignette: 0.12, grain: 0.004, halation: 0.02, ca: 0.1 }; }
}
