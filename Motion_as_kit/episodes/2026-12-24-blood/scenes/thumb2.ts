// Thumbnail B: two lap times from the same benchmark run and the same small edit (F23): check 0.08 s, build 9.5 s.
import type { Frame } from '@engine/scene';
import { Stage } from '@kit/_stage';
import * as U from '@ep/ui';

export default class BloodThumbB extends Stage {
  build() {}

  override draw(c: CanvasRenderingContext2D, _f: Frame) {
    U.wall(c, 3, U.PURPLE);
    U.box(c, 80, 150, 830, 700, 36, '#120E1F', U.PURPLE, 10);
    U.text(c, 'CHECK', 495, 320, 110, U.WIDE, U.PURPLE, 'center', 6);
    U.text(c, '0.08s', 495, 650, 270, U.BLACK, U.BONE, 'center');
    U.box(c, 1010, 150, 830, 700, 36, '#1F0E10', U.RED, 10);
    U.text(c, 'BUILD', 1425, 320, 110, U.WIDE, U.RED, 'center', 6);
    U.text(c, '9.5s', 1425, 650, 320, U.BLACK, U.BONE, 'center');
    U.text(c, 'BLOOD', 90, 1000, 120, U.WIDE, U.BONE, 'left', 6);
    U.text(c, 'same small edit', 690, 990, 64, U.BOLD, U.ASH);
  }

  override post() {
    return { bloom: 0.18, bloomThreshold: 0.92, vignette: 0.18, grain: 0, halation: 0.03, ca: 0.2 };
  }
}
