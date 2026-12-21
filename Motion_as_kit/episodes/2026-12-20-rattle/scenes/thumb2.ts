// THUMB B: "PROVE IT FIRST": the list a b c, the pointer stopped by the gate, the unprovable goal 7 < 3, and the name "Rattle".
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import { F, font, fitSize } from '@engine/type';
import { CH, ChalkLayer, board, chalkLine, chalkPath, chalkRect, chalkCross, handText, type C } from '@ep/chalk';

export default class Thumb2 extends Stage {
  layer = new ChalkLayer();
  build() {}
  override draw(c: C, _f: Frame) {
    c.drawImage(board(), 0, 0, W, H);
    const cc = this.layer.begin();
    cc.save(); cc.textBaseline = 'alphabetic';
    const fam = F.archivo(75, 900);
    const s1 = fitSize('PROVE IT', fam, 1180, 420), s2 = fitSize('FIRST', fam, 1180, 500);
    cc.font = font(fam, s1); cc.fillStyle = CH.white; cc.fillText('PROVE IT', 100, 120 + s1 * 0.74);
    cc.font = font(fam, s2); cc.fillStyle = CH.mint; cc.fillText('FIRST', 100, 120 + s1 * 0.74 + 40 + s2 * 0.74);
    cc.restore();
    // the list and the stopped pointer
    const LX = 120, CW = 140, GAP = 18, CY = 790, CHh = 140;
    ['a', 'b', 'c'].forEach((l, i) => {
      const x = LX + i * (CW + GAP);
      chalkRect(cc, x, CY, CW, CHh, CH.white, { seed: 10 + i, w: 8 });
      handText(cc, l, x + CW / 2, CY + CHh * 0.74, 104, 'readable', CH.white, { align: 'c', w: 7 });
    });
    chalkPath(cc, [{ x: 640, y: 800 }, { x: 660, y: 840 }, { x: 680, y: 800 }], CH.yellow, { w: 10, seed: 3 });
    chalkLine(cc, 660, 836, 660, 770, CH.yellow, { w: 10, seed: 4 });
    chalkLine(cc, 740, 770, 740, 930, CH.mint, { w: 12, seed: 5 });
    chalkLine(cc, 776, 770, 776, 930, CH.mint, { w: 12, seed: 6 });
    chalkLine(cc, 724, 840, 794, 840, CH.mint, { w: 10, seed: 7 });
    handText(cc, '7 < 3 ?', 880, 870, 120, 'readable', CH.red, { w: 9 });
    chalkCross(cc, 1620, 830, 90, CH.red, { w: 14, seed: 8 });
    handText(cc, 'Rattle', 1290, 330, 250, 'script', CH.yellow, { w: 13 });
    c.drawImage(this.layer.end(0.8), 0, 0, W, H);
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.4, vignette: 0.4, grain: 0.03, ca: 0.3, flash: 0 }; }
}
