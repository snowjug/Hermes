// Thumbnail A: "WHY IS IT GREY?" (a question about the viewer's own screen, PLAYBOOK THU-2): a black comment above a greyed one
// on a dark desk (the answer stays in the video); the site's name in its orange bar.
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import * as S from '@ep/sheets';

type C = CanvasRenderingContext2D;

export default class Thumb extends Stage {
  build() {}
  override draw(c: C, _f: Frame) {
    const bg = c.createRadialGradient(1420, 600, 80, 960, 540, 1300);
    bg.addColorStop(0, '#3b2470'); bg.addColorStop(0.55, '#1b1036'); bg.addColorStop(1, '#0a0716');
    c.fillStyle = bg; c.fillRect(0, 0, 1920, 1080);
    // the site's bar
    c.fillStyle = '#FF6600'; c.beginPath(); c.roundRect(70, 60, 600, 116, 18); c.fill();
    S.txt(c, 'Hacker News', 110, 142, 72, S.B8, '#14100c');
    const card = (y: number, rot: number, who: string, text: string, col: string, meta: string, glow: boolean) => {
      c.save(); c.translate(1440, y); c.rotate(rot);
      c.shadowColor = glow ? 'rgba(177,140,255,0.95)' : 'rgba(0,0,0,0.55)'; c.shadowBlur = glow ? 70 : 50; c.shadowOffsetY = glow ? 0 : 26;
      c.fillStyle = glow ? '#EDE9F6' : '#FFFFFF'; c.beginPath(); c.roundRect(-410, -170, 820, 340, 30); c.fill();
      if (glow) { c.lineWidth = 12; c.strokeStyle = '#B18CFF'; c.stroke(); }
      c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.fillStyle = meta;
      c.beginPath(); c.moveTo(-340, -106); c.lineTo(-318, -68); c.lineTo(-362, -68); c.closePath(); c.fill();
      S.txt(c, who, -292, -70, 48, S.B5, meta);
      S.txt(c, text, -360, 82, 98, S.B7, col);
      c.restore();
    };
    card(350, -0.025, 'quiet_fox7  3 hours ago', 'Great write-up.', '#14131a', '#6d6a76', false);
    card(760, 0.03, 'tern_ops  2 hours ago', 'Not convinced.', '#c3bfcb', '#c3bfcb', true);
    // headline
    S.txt(c, 'ILLUSTRATION', 76, 1036, 28, S.B7, '#9c93bd', 'left', 2);
    S.txt(c, 'WHY IS', 76, 560, 192, S.B8, '#F3EFE2', 'left', -4);
    S.txt(c, 'IT GREY?', 76, 778, 192, S.B8, '#B18CFF', 'left', -4);
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.14, bloomThreshold: 0.95, vignette: 0.18, grain: 0.006, halation: 0.02, ca: 0.15 }; }
}
