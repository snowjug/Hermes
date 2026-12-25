// Thumbnail B: "HIDDEN RULES": the same page before (paper) and after (UV torch, glowing rules), split down the middle.
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import * as S from '@ep/sheets';

type C = CanvasRenderingContext2D;

export default class Thumb2 extends Stage {
  build() {}
  override draw(c: C, _f: Frame) {
    c.fillStyle = '#F3EFE2'; c.fillRect(0, 0, 960, 1080);
    const g = c.createRadialGradient(1440, 700, 60, 1440, 640, 900);
    g.addColorStop(0, '#5b3fb0'); g.addColorStop(1, '#140a2e');
    c.fillStyle = g; c.fillRect(960, 0, 960, 1080);
    const rows = [['Why our build got 10x slower', '412 points | 506 comments'], ['Notes on a very small compiler', '12 points | 1 comment'], ['Ask HN: What did you learn?', '256 points | 140 comments']];
    rows.forEach(([a, b], i) => {
      const y = 660 + i * 135;
      S.txt(c, a!, 70, y, 56, S.B5, '#1C1B22'); S.txt(c, b!, 72, y + 52, 34, S.B3, '#7C7983');
      S.txt(c, a!, 1030, y, 56, S.B5, '#efe9ff'); S.txt(c, b!, 1032, y + 52, 34, S.B3, '#b9a8ee');
    });
    S.ink(c, 'flame-war detector', 1890, 712, 38, S.PINK, 1, 'right');
    S.ink(c, '/pool: second chance', 1890, 847, 38, S.AMBER, 1, 'right');
    S.ink(c, 'flag: 31 karma', 1890, 982, 38, S.GLOW, 1, 'right');
    // the orange bar across both halves
    c.fillStyle = '#FF6600'; c.fillRect(0, 0, 1920, 200);
    S.txt(c, 'Hacker News', 70, 138, 100, S.B8, '#14100c');
    c.fillStyle = '#F3EFE2'; c.fillRect(954, 200, 12, 880);
    // headline on a dark band
    c.fillStyle = '#0d0920'; c.fillRect(0, 230, 1920, 300);
    S.txt(c, 'HIDDEN RULES', 960, 455, 214, S.B8, '#F3EFE2', 'center', -4);
    S.txt(c, 'BEFORE', 70, 596, 46, S.B8, '#B45B00');
    S.txt(c, 'AFTER', 1850, 596, 46, S.B8, '#8DFFB5', 'right');
    S.txt(c, 'ILLUSTRATION', 936, 1062, 28, S.B7, '#8a8577', 'right', 2);
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.1, bloomThreshold: 0.97, vignette: 0.12, grain: 0.006, halation: 0.01, ca: 0.1 }; }
}
