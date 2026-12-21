// THUMB A: the thumbnail, rendered as a still after the end of the timeline (1280x720 is cut from the 1920x1080 render).
// Chalk on slate: a giant "NO BOUNDS CHECK", the struck-out red check line becoming the yellow contract, and the name "Rattle".
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import { F, font, fitSize } from '@engine/type';
import { CH, MONOB, ChalkLayer, board, chalkLine, chalkArrow, handText, monoText, monoW, type C } from '@ep/chalk';

export default class Thumb extends Stage {
  layer = new ChalkLayer();
  build() {}
  override draw(c: C, _f: Frame) {
    c.drawImage(board(), 0, 0, W, H);
    const cc = this.layer.begin();
    cc.save(); cc.textBaseline = 'alphabetic'; cc.fillStyle = CH.white;
    const fam = F.archivo(75, 900);
    const s1 = fitSize('NO BOUNDS', fam, 1150, 420), s2 = fitSize('CHECK', fam, 1150, 480);
    cc.font = font(fam, s1); cc.fillText('NO BOUNDS', 100, 120 + s1 * 0.74);
    cc.font = font(fam, s2); cc.fillStyle = CH.yellow; cc.fillText('CHECK', 100, 120 + s1 * 0.74 + 40 + s2 * 0.74);
    cc.restore();
    // the struck-out run-time check becomes the contract
    const code = 'if index >= len { panic }', y = 900, x = 110;
    monoText(cc, code, x, y, 48, CH.red, { fam: MONOB });
    const w = monoW(cc, code, 48, MONOB);
    chalkLine(cc, x - 16, y - 18, x + w + 16, y - 12, CH.red, { w: 12, seed: 2 });
    chalkArrow(cc, x + w + 36, y - 16, x + w + 150, y - 16, CH.white, { w: 8, seed: 3, head: 22 });
    monoText(cc, 'requires { index < len }', x + w + 176, y, 48, CH.mint, { fam: MONOB });
    // the name
    handText(cc, 'Rattle', 1290, 330, 250, 'script', CH.white, { w: 13 });
    c.drawImage(this.layer.end(0.8), 0, 0, W, H);
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.4, vignette: 0.4, grain: 0.03, ca: 0.3, flash: 0 }; }
}
