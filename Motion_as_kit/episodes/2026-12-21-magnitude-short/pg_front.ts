// The front page of THE DAILY TOKEN (an ILLUSTRATION: a fictional newspaper) and the pain page. The front page is drawn in two inks (day / night edition) so the ink blot of the first cut
// can show the same layout in both.
import {
  INK, CREAM, CREAM2, GRAPH, ASH, RED, ORANGE, YEL, NEWSPAPER, HEAD, WIDE, SERIF, MONOM, MONOB, PX0, PX1, SCX, PANEL_H, FW,
  clamp, ease, lerp, hash, ob, prog, snap30, font, measure, rr, type Ctx, type Scheme,
} from '@ep/look';
import { ink, typedLine, capH, fitW, hrule, stampSprite, putSprite, slam, splash, ringPts, strikePts, pen, chip, greek, polyPath, rrPath } from '@ep/art';
import { HEAD_ROWS, PAIN_ROWS, ASK_ROWS } from '@ep/tl';
import { paper, folio, tagLine, shake, type Env } from '@ep/pg_common';

const COLW = PX1 - PX0;
const EXTRA_AT: [number, number] = [745, 400], EXTRA_S = 0.64;   // the centre and the final scale of the EXTRA stamp: in the empty area right of the first headline row (x 597-893, y 323-477), clear of the masthead, the date and the next row

interface RowL { text: string; size: number; y: number }
function stack(rows: { text: string }[], fam: string, top: number, avail: number, gap: number, max: number): RowL[] {
  const sz = rows.map((r) => fitW(r.text, fam, COLW, max));
  const tot = sz.reduce((a, s) => a + capH(fam, s), 0) + gap * (rows.length - 1), k = Math.min(1, avail / tot);
  let y = top;
  return rows.map((r, i) => { const size = sz[i]! * k, ch = capH(fam, size); y += ch; const o = { text: r.text, size, y }; y += gap; return o; });
}
let HL: RowL[] | null = null, PL: RowL[] | null = null;
const headRows = () => (HL ??= stack(HEAD_ROWS, HEAD, 330, 530, 28, 250));
const painRows = () => (PL ??= stack(PAIN_ROWS, HEAD, 236, 640, 38, 360));
let AL: RowL[] | null = null;
const askRows = () => (AL ??= stack(ASK_ROWS, HEAD, 330, 250, 26, 150));

const extraSprite = () => stampSprite('extra', 440, 176, (c) => {
  c.strokeStyle = RED; c.fillStyle = RED;
  c.lineWidth = 9; c.beginPath(); c.roundRect(8, 8, 424, 160, 16); c.stroke();
  c.lineWidth = 3.5; c.beginPath(); c.roundRect(23, 23, 394, 130, 10); c.stroke();
  const size = fitW('EXTRA', WIDE, 340, 130);
  c.font = font(WIDE, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText('EXTRA', 220, 88 + capH(WIDE, size) / 2);
}, 3);

const streamedSprite = () => stampSprite('streamed', 640, 200, (c) => {
  c.strokeStyle = INK; c.fillStyle = INK;
  c.lineWidth = 10; c.beginPath(); c.roundRect(8, 8, 624, 184, 18); c.stroke();
  c.lineWidth = 4; c.beginPath(); c.roundRect(26, 26, 588, 148, 10); c.stroke();
  const size = fitW('STREAMED', WIDE, 540, 150);
  c.font = font(WIDE, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText('STREAMED', 320, 100 + capH(WIDE, size) / 2);
}, 9);

/** the front page; S = the ink (day: black on cream, night: cream on black) */
export function drawFront(c: Ctx, e: Env) {
  const { tm, t, S } = e, T = tm.T;
  // the return visit (the last seconds): the page is blank again and types its first row ("A 44 GB"), so that the last frame equals frame 0
  const ret = t >= T.backIn;
  paper(c, S, S.dark ? 2 : 1, PANEL_H, true);
  const [sx, sy] = shake(ret ? -9 : t, [T.extra], 7);
  c.save(); c.translate(sx, sy);
  // the folio hairline (the tag and the date are drawn last, over the stamp)
  folio(c, S, '', '', 150, 'line');
  // the nameplate: narrow (452 px + tracking = ink to x ~530), so that it ends left of the EXTRA stamp (its left edge is at x ~553-560 on the nameplate's line)
  const mSize = fitW(NEWSPAPER, SERIF, 452, 130);
  ink(c, NEWSPAPER, PX0, 262, mSize, SERIF, S.ink, { track: 2, bleed: 1.2 });
  hrule(c, PX0, PX1, 286, 5, S.rule); hrule(c, PX0, PX1, 298, 2, S.rule);
  // the headline: four rows typed letter by letter; the caret follows the last struck letter
  const rows = headRows();
  let active = 0;
  const times = ret ? tm.head.map((row, i) => row.map((_, k) => (i === 0 && k < tm.seam.length ? tm.seam[k]! : 1e9))) : tm.head;
  rows.forEach((r, i) => { if (times[i]!.some((x) => x <= t)) active = i; });
  rows.forEach((r, i) => {
    typedLine(c, r.text, PX0, r.y, r.size, HEAD, S.ink, times[i]!, t, {
      track: 0, caret: i === active && !(ret && t < tm.T.seamType0! - 0.05) ? RED : null, caretUntil: t + 1, seed: 3 + i, caretSteady: ret && t > tm.seam[tm.seam.length - 1]! + 0.1,
      colorOf: (_k, ch) => (/[0-9]/.test(ch) ? ORANGE : S.ink),
    });
  });
  // the returning page asks its question in the headline, then backspaces it away
  if (ret) {
    const q = askRows();
    let qa = 0;
    q.forEach((r, i) => { if (tm.ask[i]!.some((x) => x <= t)) qa = i; });
    q.forEach((r, i) => {
      typedLine(c, r.text, PX0, r.y, r.size, HEAD, S.ink, tm.ask[i]!, t, { track: 0, caret: i === qa && t < T.seamType0! - 0.05 ? RED : null, caretUntil: t + 1, seed: 17 + i, until: tm.askGone[i]!, colorOf: (k) => (i === 1 && k >= 7 ? RED : S.ink) });
    });
  }
  // the counter: the model's size rolls 12 -> 44 GB while the gauge fills; the card's limit (12 GB) is a black tick, what does not fit is red
  const tv = ret ? 0 : t;                                       // the return visit shows the state of frame 0
  const tf = snap30(tv), k = ease.outCubic(clamp((tf - T.roll0) / (T.roll1 - T.roll0))), v = Math.round(lerp(12, 44, k));
  const landed = clamp((tv - T.roll1) / 0.3);
  const NX = PX0, NY = 1028;                                    // (no "MODEL SIZE" label any more: the counter, the gauge and the verdict say it; the group sits 24 px higher)
  const pun = 1 + 0.1 * (tv > T.roll1 ? Math.pow(0.5, (tv - T.roll1) / 0.09) : 0);
  c.save();
  c.translate(NX, NY); c.scale(pun, pun);
  ink(c, String(v), 7, 7, 132, WIDE, S.ink, { bleed: 3 });
  ink(c, String(v), 0, 0, 132, WIDE, ORANGE, { bleed: 3 });
  c.restore();
  const nw = measure('44', WIDE, 132) + 22;
  ink(c, 'GB', NX + nw, NY, 54, HEAD, S.ink, { track: 1 });
  const gx0 = 372, gx1 = PX1, gy0 = 982, gh = 46, gw = gx1 - gx0, kx = gx0 + (gw * 12) / 44;
  c.fillStyle = S.dark ? 'rgba(243,236,220,0.12)' : 'rgba(20,19,17,0.1)'; rr(c, gx0, gy0, gw, gh, 6); c.fill();
  const fillW = (gw * v) / 44;
  c.save(); rrPath(c, gx0, gy0, gw, gh, 6); c.clip();
  c.fillStyle = ORANGE; c.fillRect(gx0, gy0, Math.min(fillW, kx - gx0), gh);
  if (fillW > kx - gx0) {
    c.fillStyle = RED; c.fillRect(kx, gy0, fillW - (kx - gx0), gh);
    c.strokeStyle = 'rgba(243,236,220,0.5)'; c.lineWidth = 5;
    c.beginPath(); c.rect(kx, gy0, fillW - (kx - gx0), gh); c.clip();
    c.beginPath(); for (let x = kx - gh; x < gx1; x += 22) { c.moveTo(x, gy0 + gh); c.lineTo(x + gh, gy0); } c.stroke();
  }
  c.restore();
  c.lineWidth = 3.5; c.strokeStyle = S.ink; rrPath(c, gx0, gy0, gw, gh, 6); c.stroke();
  c.fillStyle = S.ink; c.fillRect(kx - 2.5, gy0 - 14, 5, gh + 28);
  // the card's label above the bar, right of the tick; the verdict is stamped inside the red zone of the bar (cream on ink, so that the hatching does not eat it)
  ink(c, '12 GB CARD', kx + 12, gy0 - 20, 40, MONOB, S.ink, { track: 1 });
  if (landed > 0) {
    const vy = gy0 + gh / 2 + 13;
    ink(c, 'DOES NOT FIT', gx1 - 16, vy, 36, MONOB, INK, { align: 'right', track: 1.2, a: landed, bleed: 8 });
    ink(c, 'DOES NOT FIT', gx1 - 16, vy, 36, MONOB, CREAM, { align: 'right', track: 1.2, a: landed });
  }
  // the project's benchmark machine: the tag the first 2 s must carry
  const tg = prog(tv, T.tagIn, T.tagIn + 0.22, ob);
  ink(c, "THE PROJECT'S BENCHMARK MACHINE:", PX0, 1076, 34, MONOM, S.soft, { track: 0.6, a: clamp((tv - T.tagIn) / 0.12) });
  if (tv >= T.tagIn) chip(c, 'RTX 3060 12 GB + 32 GB RAM', PX0 + 345 * tg, 1130, 40, HEAD, { fg: INK, bg: YEL, rot: -0.012, sc: tg, track: 1.2, padX: 22 });
  // the EXTRA stamp slams beside the first headline row
  const sl = slam(tv, T.extra - 0.11, 2.4 / EXTRA_S, 0.11);
  if (sl.on) {
    putSprite(c, extraSprite(), EXTRA_AT[0], EXTRA_AT[1], -0.15, sl.s * EXTRA_S, 1, sl.lift);
    splash(c, EXTRA_AT[0], EXTRA_AT[1], sl.age - 0.11, RED, 20, 160, 4);
  }
  // the folio: the tag of the fictional paper, the date (over the stamp, so that the tag is always legible)
  folio(c, S, 'ILLUSTRATION: A FICTIONAL NEWSPAPER', '21 DEC 2026', 150, 'text');
  c.restore();
}

/** the pain page: "TOO BIG FOR THE CARD?" typed, struck through in red marker, stamped STREAMED (an ILLUSTRATION of the usual pain) */
export function drawPain(c: Ctx, e: Env) {
  const { tm, t, S } = e, T = tm.T;
  paper(c, S, 5, PANEL_H, true);
  const [sx, sy] = shake(t, [T.streamed], 10);
  c.save(); c.translate(sx, sy);
  folio(c, S, 'ILLUSTRATION: THE USUAL PAIN', NEWSPAPER);
  const rows = painRows();
  const struck = clamp((t - T.strike0) / 0.3);
  let active = 0;
  rows.forEach((r, i) => { if (tm.pain[i]!.some((x) => x <= t)) active = i; });
  rows.forEach((r, i) => {
    typedLine(c, r.text, PX0, r.y, r.size, HEAD, S.ink, tm.pain[i]!, t, { caret: i === active && t < T.strike0 ? RED : null, caretUntil: T.strike0, seed: 9 + i, alpha: 1 - 0.48 * struck });
  });
  // the red marker: one scribbled strike per row, drawn one after the other
  const p = clamp((t - T.strike0) / (T.strike1 - T.strike0));
  rows.forEach((r, i) => {
    const q = clamp(p * rows.length - i);
    if (q <= 0) return;
    const ym = r.y - capH(HEAD, r.size) * 0.52, tilt = (i - 1) * 7;
    pen(c, strikePts(PX0 - 24, ym + tilt, PX1 + 6, ym - tilt, 2, 5 + i), q, 30, RED, 0.92);
  });
  // STREAMED: the stamp slams under the strikes
  const sl = slam(t, T.streamed - 0.11, 2.2, 0.11);
  if (sl.on) {
    putSprite(c, streamedSprite(), 500, 960, -0.07, sl.s, 1, sl.lift);
    splash(c, 500, 960, sl.age - 0.11, INK, 24, 230, 6);
  }
  // the lower page: columns of grey text bars, so it reads as a newspaper page
  greek(c, PX0, 1052, 270, 3, S.ink, 3, 8, 12, 0.3); greek(c, PX0 + 300, 1052, 270, 3, S.ink, 5, 8, 12, 0.3); greek(c, PX0 + 600, 1052, 260, 3, S.ink, 7, 8, 12, 0.3);
  tagLine(c, S, 'ILLUSTRATION: OUR HEADLINE, NOT A QUOTE', 1160);
  c.restore();
}

export { ringPts, polyPath, ASH, GRAPH, CREAM, CREAM2, hash, lerp, MONOB, FW, PANEL_H, SCX };
