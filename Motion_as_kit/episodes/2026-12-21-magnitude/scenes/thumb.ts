// THUMB A: "249 GB -> 32 GB ?". The wall of books (the model) under a giant 249 GB, a brass arrow and a library card that says 32 GB in a warm light; the amber question mark says
// nothing is shrunk (the model is spread over GPU, RAM and SSD), and the small print names whose numbers they are and the RAM the row used.
// Rendered as a still after the end of the timeline (the 1920x1080 frame is scaled to 1280x720).
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import { BRASS, PAPER, STAMP, type C } from '@ep/art';
import { card, tagLine, SANS, TYPE_INK } from '@ep/ui';
import { library, inked, brassArrow } from '@ep/thumbkit';

export default class Thumb extends Stage {
  build() {}
  override draw(c: C, _f: Frame) {
    library(c, { x: 200, y: 40, z: -140, zoom: 1.45 }, { desk: false });
    // the left of the frame goes dark under the type, the right keeps the spines
    const g = c.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(5,9,8,0.5)'); g.addColorStop(0.5, 'rgba(5,9,8,0.28)'); g.addColorStop(1, 'rgba(5,9,8,0.05)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the lamp of the video, out of frame: a warm key light on the card
    const key = c.createRadialGradient(1360, 745, 120, 1360, 745, 780);
    key.addColorStop(0, 'rgba(255,190,100,0.36)'); key.addColorStop(1, 'rgba(255,190,100,0)');
    c.fillStyle = key; c.fillRect(0, 0, W, H);
    const gb = SANS(900, 78);
    inked(c, '249', 70, 560, 600, gb, PAPER.warm, { sp: -6 });
    inked(c, 'GB', 1010, 560, 270, gb, BRASS.hot, { sp: 2 });
    brassArrow(c, [520, 640], [600, 900], [930, 830], 46, 120);
    card(c, 1360, 745, 800, 420, -0.045, { ruled: false, lift: 1.4 });
    c.save(); c.translate(1360, 745); c.rotate(-0.045);
    inked(c, '32', -320, 140, 390, gb, TYPE_INK, { sw: 0, sp: -4 });
    inked(c, 'GB', 80, 140, 195, gb, STAMP, { sw: 0 });
    c.restore();
    c.save(); c.translate(1735, 565); c.rotate(0.12);
    inked(c, '?', 0, 0, 300, gb, BRASS.hot, { align: 'center' });
    c.restore();
    tagLine(c, 'THEIR OWN BENCHMARK · +64 GB RAM', 40, 1022, { size: 46 });
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.5, bloomThreshold: 0.92, halation: 0.3, grain: 0.04, vignette: 0.35, ca: 0.2, flash: 0 }; }
}
