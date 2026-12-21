// The proof beat: the project's GitHub page as a CLIPPING on a dark desk (text and shapes only: no logos; DATA: GitHub, 21 Dec 2026). The licence and the stars are ringed in red marker,
// a FREE sticker slaps on, the camera pushes in on the stars (the desk disappears). Everything is a pure function of time.
import { INK, INK2, CREAM, GRAPH, ASH, RED, YEL, ORANGE, HEAD, WIDE, MONOM, MONOB, FW, PANEL_H, clamp, ease, lerp, hash, ob, prog, snap30, font, measure, type Ctx } from '@ep/look';
import { ink, typedLine, strikeTimes, capH, fitW, hrule, stampSprite, putSprite, slam, splash, ringPts, pen, tape, shadow, deckle, polyPath, paperTex, greek, burst } from '@ep/art';
import { paper, type Env } from '@ep/pg_common';
import { star } from '@kit/_ui';

const CW = 800, CH = 692;            // the clipping
const CX = 482, CY = 592;            // its centre on the desk
const REPO = 'magnitudedev/magnitude';
const LIC = 'Apache-2.0 license';
const FOCUS: [number, number] = [482, 664];
const ZOOM = 0.36;

/** a faint pile of other clippings and a pool of light: the desk */
function desk(c: Ctx, t: number, zt: number) {
  paper(c, { paper: INK, ink: CREAM, soft: ASH, rule: CREAM, dark: true }, 4);
  c.save();
  c.translate(FOCUS[0], FOCUS[1]); c.scale(1 + 0.18 * zt, 1 + 0.18 * zt); c.translate(-FOCUS[0], -FOCUS[1]);
  const drift = (k: number) => [Math.sin(t * 0.5 + k) * 7, Math.cos(t * 0.4 + k * 2) * 5];
  const pile: [number, number, number, number, number, number][] = [[200, 330, 360, 300, -0.22, 1], [840, 520, 340, 400, 0.18, 2], [260, 960, 420, 280, 0.12, 3], [800, 1010, 330, 260, -0.2, 4]];
  pile.forEach(([x, y, w, h, r, k]) => {
    const [dx, dy] = drift(k);
    c.save(); c.translate(x + dx, y + dy); c.rotate(r);
    shadow(c, (cc) => polyPath(cc, deckle(-w / 2, -h / 2, w, h, k, 3, 16)), 8, 14, 10, 0.5, 4);
    c.fillStyle = '#2B2823'; polyPath(c, deckle(-w / 2, -h / 2, w, h, k, 3, 16)); c.fill();
    greek(c, -w / 2 + 26, -h / 2 + 34, w - 52, 6, ASH, k, 8, 14, 0.2);
    c.restore();
  });
  const g = c.createRadialGradient(CX, CY - 60, 80, CX, CY - 60, 700);
  g.addColorStop(0, 'rgba(255,238,200,0.16)'); g.addColorStop(1, 'rgba(255,238,200,0)');
  c.fillStyle = g; c.fillRect(0, 0, FW, PANEL_H);
  c.restore();
}

const freeSprite = () => stampSprite('free', 230, 230, (c) => {
  burst(c, 115, 115, 108, 18, RED, 3);
  c.strokeStyle = CREAM; c.lineWidth = 4; c.beginPath(); c.arc(115, 115, 82, 0, Math.PI * 2); c.stroke();
  const size = fitW('FREE', WIDE, 120, 70);
  c.fillStyle = CREAM; c.font = font(WIDE, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText('FREE', 115, 115 + capH(WIDE, size) / 2);
}, 4);

export function drawClip(c: Ctx, e: Env) {
  const { tm, t, tIn } = e, T = tm.T;
  const zt = prog(t, T.zoom, T.zoom + T.zoomD, ease.outCubic);
  desk(c, t, zt);
  c.save();
  // the camera: a push on the stars, idle drift otherwise
  const s = 1 + ZOOM * zt;
  c.translate(FOCUS[0], FOCUS[1]); c.scale(s, s); c.translate(-FOCUS[0], -FOCUS[1]);
  c.translate(Math.sin(t * 0.8) * 5, Math.cos(t * 0.6) * 4);
  // the clipping spins in from the centre of the desk
  const u = clamp((t - tIn) / 0.5), spin = ease.outCubic(u);
  const sc = lerp(0.05, 1, ease.outBack(u, 1.1)), rot = -0.03 + (1 - spin) * -5.6 + 0.012 * Math.sin(t * 0.9);
  c.save();
  c.translate(CX, CY + (1 - spin) * 50); c.rotate(rot); c.scale(sc, sc);
  const outline = deckle(-CW / 2, -CH / 2, CW, CH, 4, 3.5, 13);
  shadow(c, (cc) => polyPath(cc, outline), 16, 28, 24, 0.55, 7);
  shadow(c, (cc) => polyPath(cc, outline), 5, 8, 5, 0.5, 4);
  c.save(); polyPath(c, outline); c.clip();
  c.drawImage(paperTex(CW, CH, CREAM, 6, false), -CW / 2, -CH / 2);
  // everything is centred, so the push on the stars keeps all of it inside the safe area
  const Y0 = -CH / 2, RULE = 'rgba(20,19,17,0.45)';
  ink(c, 'github.com/', 0, Y0 + 84, 30, MONOM, GRAPH, { align: 'center', track: 0.5 });
  const rs = strikeTimes(REPO, T.repoType0, T.repoType0 + 0.75);
  typedLine(c, REPO, 0, Y0 + 150, 44, MONOB, INK, rs, t, { align: 'center', caret: t < T.repoType0 + 1.3 ? RED : null, seed: 5, slug: null, pop: 0.08 });
  hrule(c, -CW / 2 + 60, CW / 2 - 60, Y0 + 190, 2, RULE);
  // the licence: typed, then ringed in red marker over "open source"
  const ls = strikeTimes(LIC, T.clipSettle + 0.1, T.clipSettle + 0.6);
  typedLine(c, LIC, 0, Y0 + 262, 44, MONOB, INK, ls, t, { align: 'center', seed: 7, slug: null, pop: 0.08 });
  const lw = measure(LIC, MONOB, 44);
  pen(c, ringPts(0, Y0 + 247, lw / 2 + 32, 46, 3), clamp((t - T.ringLic0) / (T.ringLic1 - T.ringLic0)), 11, RED, 0.9);
  hrule(c, -CW / 2 + 60, CW / 2 - 60, Y0 + 320, 2, RULE);
  // the stars: a star, the number rolling up, the word (a centred group, 560 px)
  const k = ease.outCubic(clamp((snap30(t) - T.starRoll0) / (T.starRoll1 - T.starRoll0))), n = Math.round(23458 * k);
  const NSZ = 92, nw = measure('23,458', WIDE, NSZ), sw = measure('stars', MONOB, 44), gw = 66 + 20 + nw + 20 + sw, gx = -gw / 2, by = Y0 + 450;
  // the row stays hidden until the camera starts to push in (2 s of a grey placeholder read as an unloaded value), then it pops in with the roll
  const sa = clamp((t - (T.zoom - 0.12)) / 0.14);
  c.save(); c.globalAlpha *= sa;
  star(c, gx + 33, by - 30, 33, ORANGE);
  if (n > 0) ink(c, n.toLocaleString('en-US'), gx + 86, by, NSZ, WIDE, INK, { bleed: 2 });
  else ink(c, '—,—', gx + 86, by, NSZ, WIDE, 'rgba(20,19,17,0.16)');
  ink(c, 'stars', gx + 86 + nw + 20, by, 44, MONOB, INK);
  c.restore();
  pen(c, ringPts(0, by - 32, gw / 2 + 40, 78, 8), clamp((t - T.ringStars0) / (T.ringStars1 - T.ringStars0)), 11, RED, 0.9);
  ink(c, 'as of 21 Dec 2026', 0, Y0 + 548, 32, MONOM, GRAPH, { align: 'center' });
  hrule(c, -CW / 2 + 60, CW / 2 - 60, CH / 2 - 128, 2, RULE);
  ink(c, 'DATA: GitHub, 21 Dec 2026', 0, CH / 2 - 92, 28, MONOB, RED, { align: 'center', track: 0.4 });
  ink(c, 'Not affiliated with Magnitude', 0, CH / 2 - 58, 28, MONOM, INK, { align: 'center', a: 0.92 });
  ink(c, 'AI Inc. or any model named.', 0, CH / 2 - 28, 28, MONOM, INK, { align: 'center', a: 0.92 });
  c.restore();
  // the tape that holds it
  tape(c, -CW / 2 + 74, -CH / 2 + 6, 150, 46, -0.6); tape(c, CW / 2 - 74, -CH / 2 + 6, 150, 46, 0.6);
  c.restore();
  c.restore();
  // the FREE sticker slaps on the top right corner, clear of the repo name (screen space: it peels away as the camera pushes in)
  const sl = slam(t, T.free - 0.09, 2.0, 0.09), away = 1 - clamp((t - T.zoom) / 0.14);
  if (sl.on && away > 0) {
    putSprite(c, freeSprite(), 850, 250, 0.2, sl.s * 0.9 * (0.7 + 0.3 * away), away, sl.lift);
    splash(c, 850, 250, sl.age - 0.09, RED, 16, 150, 8);
  }
}

export { INK2, YEL, hash, HEAD, capH };
