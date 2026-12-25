// Thumbnail A: "WHERE'S THAT PHOTO?" (question headline, PLAYBOOK THU-2): one found photo popping out of a dim pile,
// the search box that found it; the tool's name small (the title carries it).
import type { Frame, PostOverrides } from '@engine/scene';
import { hash, TAU } from '@engine/util';
import { Stage } from '@kit/_stage';
import * as U from '@ep/ui';
import { K, print } from '@ep/atlas';

type C = CanvasRenderingContext2D;

export default class Thumb extends Stage {
  build() {}
  override draw(c: C, _f: Frame) {
    const g = c.createRadialGradient(1360, 560, 100, 960, 540, 1300);
    g.addColorStop(0, '#2a2452'); g.addColorStop(1, '#0c0a14');
    c.fillStyle = g; c.fillRect(0, 0, 1920, 1080);
    // the pile behind: solid prints, then darkened as one layer (a haystack, not grey mush)
    for (let i = 0; i < 70; i++) {
      c.save(); c.translate(hash(i, 3) * 2000 - 40, hash(i, 4) * 1160 - 40); c.rotate((hash(i, 5) - 0.5) * 0.7);
      print(c, (i % 16) === K.sign ? K.sunset : i % 16, (i >> 4) % 4, 0, 0, 230 + 90 * hash(i, 6), { shadow: 0 });
      c.restore();
    }
    c.fillStyle = 'rgba(12,10,20,0.76)'; c.fillRect(0, 0, 1920, 1080);
    U.scrim(c, 560, 520, 900, 620, 0.96);
    // the found photo, huge (clear of the headline)
    c.save(); c.translate(1490, 600); c.rotate(0.05);
    c.shadowColor = 'rgba(255,190,90,0.55)'; c.shadowBlur = 90;
    c.fillStyle = '#f7f2e8'; c.beginPath(); c.roundRect(-390, -293, 780, 586, 28); c.fill();
    c.shadowBlur = 0;
    print(c, K.dogsnow, 0, 0, 0, 780, { shadow: 0 });
    // found: the video's green check on the print's corner
    c.fillStyle = U.INK; c.beginPath(); c.arc(-372, -276, 72, 0, TAU); c.fill();
    c.fillStyle = U.GREEN; c.beginPath(); c.arc(-372, -276, 60, 0, TAU); c.fill();
    U.checkMark(c, -372, -274, 32, U.INK, 15);
    c.restore();
    U.text(c, "WHERE'S", 80, 385, 180, U.BLACK, U.BONE, 'left', -3);
    U.text(c, 'THAT', 80, 580, 180, U.BLACK, U.BONE, 'left', -3);
    U.text(c, 'PHOTO?', 80, 775, 180, U.BLACK, U.AMBER, 'left', -3);
    U.searchBar(c, 860, 36, 1010, 190, 'dog in the snow', 10, 0, 1);
    U.flower(c, 130, 118, 46);
    U.text(c, 'immich', 196, 144, 76, U.BOLD, U.BONE);
    U.box(c, 495, 66, 234, 114, 32, U.AMBER);
    U.text(c, '4.0', 612, 156, 92, U.BLACK, U.INK, 'center');
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.1, bloomThreshold: 0.98, vignette: 0.18, grain: 0.008, halation: 0.02, ca: 0.2 }; }
}
