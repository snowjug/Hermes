// THUMB B: "44 GB -> RTX 3060". The project's benchmark row as a library card: a 44 GB model on a 12 GB RTX 3060, over a close wall of books.
// Rendered as a still after the end of the timeline (the 1920x1080 frame is scaled to 1280x720).
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import { measure } from '@engine/type';
import { STAMP, type C } from '@ep/art';
import { WALL_CX } from '@ep/world';
import { card, stamp, tagLine, SANS, TYPE_INK } from '@ep/ui';
import { library, inked, brassArrow } from '@ep/thumbkit';

export default class Thumb2 extends Stage {
  build() {}
  override draw(c: C, _f: Frame) {
    library(c, { x: WALL_CX + 120, y: -30, z: -30, zoom: 1.95 }, { desk: false });
    c.fillStyle = 'rgba(5,9,8,0.3)'; c.fillRect(0, 0, W, H);
    const glow = c.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 1000);
    glow.addColorStop(0, 'rgba(255,190,100,0.3)'); glow.addColorStop(1, 'rgba(255,190,100,0)');
    c.fillStyle = glow; c.fillRect(0, 0, W, H);
    // two cards of the catalogue: one slid out behind the front one
    card(c, W / 2 + 34, 565, 1420, 860, 0.06, { ruled: false, lift: 1.2, tone: '#D4C49C' });
    card(c, W / 2, 540, 1420, 860, -0.024, { ruled: false, lift: 1.8 });
    // the type turns with the front card (coordinates relative to its centre)
    c.save(); c.translate(W / 2, 540); c.rotate(-0.024);
    const gb = SANS(900, 78);
    const wN = measure('44', gb, 540, -4), wG = measure('GB', gb, 245, 0), gap = 30, x0 = -(wN + gap + wG) / 2;
    inked(c, '44', x0, -15, 540, gb, TYPE_INK, { sw: 0, sp: -4 });
    inked(c, 'GB', x0 + wN + gap, -15, 245, gb, STAMP, { sw: 0 });
    brassArrow(c, [0, 22], [0, 52], [0, 96], 36, 84);
    stamp(c, 'RTX 3060', 0, 248, 180, -0.03, 9, 0, { col: '#1F3550' });
    c.restore();
    tagLine(c, 'THEIR OWN BENCHMARK · +32 GB RAM', 40, 1022, { size: 46 });
  }
  override post(_f: Frame): PostOverrides { return { bloom: 0.45, bloomThreshold: 0.93, halation: 0.25, grain: 0.04, vignette: 0.4, ca: 0.2, flash: 0 }; }
}
