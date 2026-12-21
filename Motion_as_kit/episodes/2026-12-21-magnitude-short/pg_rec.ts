// The benchmark receipt (the project's own numbers, a till receipt that prints in), the speed page (77 tok/s on an orange flood), THE CATCH (THEIR NUMBERS + the small print about open issues) and
// SLOW SSD = SLOW WORDS (red). All text pages are typed letter by letter; every number is the project's (FACTS.md D5, F2, F3, F4), attributed.
import {
  INK, INK2, CREAM, CREAM2, GRAPH, ASH, RED, BLOOD, ORANGE, YEL, BLUE, NEWSPAPER, HEAD, WIDE, SERIF, MONOM, MONOB, PX0, PX1, SCX, PANEL_H, FW,
  clamp, ease, lerp, ob, prog, snap30, font, measure, rr, type Ctx,
} from '@ep/look';
import { ink, typedLine, strikeTimes, capH, fitW, hrule, stampSprite, putSprite, slam, splash, ringPts, pen, chip, shadow, polyPath, deckle, paperTex, greek, rrPath, tape } from '@ep/art';
import { paper, folio, tagLine, shake, type Env } from '@ep/pg_common';

// ------------------------------------------------------------------ the receipt
const RW = 740, RH = 936;
const benchSprite = () => stampSprite('bench', 640, 210, (c) => {
  c.strokeStyle = RED; c.fillStyle = RED;
  c.lineWidth = 9; c.beginPath(); c.roundRect(8, 8, 624, 194, 16); c.stroke();
  c.lineWidth = 3.5; c.beginPath(); c.roundRect(24, 24, 592, 162, 10); c.stroke();
  const size = fitW('ITS OWN BENCHMARK', HEAD, 540, 100);
  c.font = font(HEAD, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText('ITS OWN BENCHMARK', 320, 92 + capH(HEAD, size) / 2 - 8);
  c.font = font(MONOB, 32); c.fillText('v0.3.20 · READ 21 DEC 2026', 320, 152);
}, 11);

function serrated(c: Ctx, w: number, h: number) {
  c.beginPath(); c.moveTo(-w / 2, 0);
  for (let x = -w / 2; x < w / 2; x += 18) { c.lineTo(x + 9, 9); c.lineTo(x + 18, 0); }
  c.lineTo(w / 2, h);
  for (let x = w / 2; x > -w / 2; x -= 18) { c.lineTo(x - 9, h - 9); c.lineTo(x - 18, h); }
  c.closePath();
}
function dashed(c: Ctx, x0: number, x1: number, y: number, col: string) {
  c.save(); c.strokeStyle = col; c.lineWidth = 2.5; c.setLineDash([12, 8]); c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke(); c.restore();
}

export function drawReceipt(c: Ctx, e: Env) {
  const { tm, t, tIn } = e, T = tm.T;
  const D = { paper: INK, ink: CREAM, soft: ASH, rule: CREAM, dark: true };
  paper(c, D, 6);
  const g = c.createRadialGradient(SCX, 560, 60, SCX, 560, 720);
  g.addColorStop(0, 'rgba(255,238,200,0.14)'); g.addColorStop(1, 'rgba(255,238,200,0)');
  c.fillStyle = g; c.fillRect(0, 0, FW, PANEL_H);
  const [sx, sy] = shake(t, [T.bench], 8);
  const settle = Math.max(0, 1 - ease.outCubic(clamp((t - tIn) / 0.5)));
  const RH2 = 860;
  c.save();
  c.translate(SCX + sx, 150 + settle * 40 + sy); c.rotate(-0.011 + 0.004 * Math.sin(t * 0.8) + settle * 0.02);
  const sh = (cc: Ctx) => { cc.save(); serrated(cc, RW, RH2); cc.restore(); };
  shadow(c, sh, 14, 26, 22, 0.6, 6); shadow(c, sh, 4, 7, 5, 0.5, 3);
  c.save(); serrated(c, RW, RH2); c.clip();
  c.drawImage(paperTex(RW + 40, RH2 + 40, CREAM, 8, false), -RW / 2 - 20, -20);
  const L = -RW / 2 + 40, R = RW / 2 - 40, t0 = tIn + 0.2;
  ink(c, NEWSPAPER, 0, 76, 58, SERIF, INK, { align: 'center', track: 2, bleed: 1 });
  ink(c, 'BENCHMARK DESK', 0, 118, 28, MONOM, GRAPH, { align: 'center', track: 2 });
  dashed(c, L, R, 146, GRAPH);
  const row = (s: string, y: number, size: number, fam: string, col: string, a0: number, dur = 0.4) => typedLine(c, s, L, y, size, fam, col, strikeTimes(s, a0, a0 + dur), t, { slug: null, pop: 0.07, seed: Math.round(y) });
  ink(c, 'MODEL', L, 204, 28, MONOM, GRAPH, { track: 2 });
  row('QWEN 4 35B A3B', 268, 62, MONOB, INK, t0, 0.3);
  row('44 GB ON DISK · NVFP4', 322, 36, MONOB, INK, t0 + 0.26, 0.3);
  dashed(c, L, R, 372, GRAPH);
  ink(c, 'DECODE SPEED', L, 430, 28, MONOM, GRAPH, { track: 2 });
  // the number is not printed yet: the printer is still on it (a placeholder, never the number itself: the 77 arrives with the orange flood)
  ink(c, '--', L + 8, 580, 180, WIDE, 'rgba(20,19,17,0.12)', {});
  ink(c, 'TOK/S', R, 580, 60, MONOB, 'rgba(20,19,17,0.35)', { align: 'right' });
  if (Math.floor(t * 4) % 2 === 0 && t > t0 + 0.5) ink(c, '...', L + 8, 572, 90, MONOB, GRAPH);
  dashed(c, L, R, 640, GRAPH);
  ink(c, 'ONE STREAM · 4K-TOKEN CODING PROMPT', L, 690, 28, MONOM, GRAPH, { track: 0.2 });
  ink(c, 'ITS DEFAULT SETTINGS', L, 728, 28, MONOM, GRAPH, { track: 0.6 });
  c.restore();
  tape(c, -RW / 2 + 70, 8, 140, 44, -0.5); tape(c, RW / 2 - 70, 8, 140, 44, 0.5);
  // the stamp slams on the lower part of the receipt
  const sl = slam(t, T.bench - 0.11, 2.3, 0.11);
  if (sl.on) { putSprite(c, benchSprite(), 18, 545, -0.1, sl.s * 0.86, 1, sl.lift); splash(c, 18, 545, sl.age - 0.11, RED, 24, 210, 12); }
  c.restore();
  tagLine(c, D, 'DATA: magnitude.dev/benchmarks, 21 Dec 2026', 1122);
  tagLine(c, D, 'ILLUSTRATION: OUR RECEIPT, THEIR NUMBERS', 1160);
}

// ------------------------------------------------------------------ 77 tok/s on orange
export function drawSpeed(c: Ctx, e: Env) {
  const { tm, t, S } = e, T = tm.T;
  paper(c, S, 9);
  const k = ease.outCubic(clamp((snap30(t) - T.roll77a) / (T.roll77b - T.roll77a))), v = Math.round(77 * k);
  const pun = 1 + 0.07 * (t > T.roll77b ? Math.pow(0.5, (t - T.roll77b) / 0.09) : 0);
  const [sx, sy] = shake(t, [T.roll77b], 9);
  c.save(); c.translate(sx, sy);
  folio(c, S, 'DECODE SPEED', 'MEASURED ON v0.3.20');
  const size = fitW('77', WIDE, 780, 560), ch = capH(WIDE, size);
  c.save(); c.translate(SCX, 250 + ch); c.scale(pun, pun);
  ink(c, String(v).padStart(2, '0'), 12, 12, size, WIDE, 'rgba(243,236,220,0.9)', { align: 'center', bleed: 4 });
  ink(c, String(v).padStart(2, '0'), 0, 0, size, WIDE, INK, { align: 'center', bleed: 4 });
  c.restore();
  const ty = 250 + ch + 150;
  typedLine(c, 'TOK/S', SCX, ty, 140, HEAD, INK, strikeTimes('TOK/S', T.roll77a + 0.1, T.roll77a + 0.5), t, { align: 'center', seed: 31 });
  // the machine next to the number (the benchmark row's machine, FACTS D5); typed in a quick burst right after TOK/S, so that the whole line is there ~0.8 s before the tear to the machine page
  const att = 'RTX 3060 + 32 GB RAM · ITS OWN BENCHMARK', as = fitW(att, MONOB, 810, 50);
  typedLine(c, att, SCX, ty + 120, as, MONOB, INK, strikeTimes(att, T.roll77a + 0.2, T.roll77a + 0.55), t, { align: 'center', seed: 33, slug: null, pop: 0.07 });
  c.restore();
  tagLine(c, S, 'DATA: magnitude.dev/benchmarks, 21 Dec 2026', 1122, PX0, INK);
  tagLine(c, S, 'ILLUSTRATION: OUR DESIGN, THEIR NUMBERS', 1160, PX0, INK);
}

// ------------------------------------------------------------------ the benchmark machine, drawn as three little parts (an ILLUSTRATION)
function gpuDraw(c: Ctx, x: number, y: number, w: number, h: number, t: number) {
  const bw = w - 74;
  c.save();
  shadow(c, (cc) => rrPath(cc, x, y + 8, bw, h - 38, 22), 8, 14, 10, 0.4, 4);
  c.fillStyle = INK; rrPath(c, x, y + 8, bw, h - 38, 22); c.fill();
  c.fillStyle = RED; c.fillRect(x + 26, y + 8, bw - 52, 9);
  const fan = (fx: number, fy: number, r: number, rot: number) => {
    c.save(); c.translate(fx, fy);
    c.fillStyle = '#2B2823'; c.beginPath(); c.arc(0, 0, r + 8, 0, Math.PI * 2); c.fill();
    c.strokeStyle = CREAM; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
    c.rotate(rot); c.fillStyle = CREAM;
    for (let i = 0; i < 9; i++) { c.rotate((Math.PI * 2) / 9); c.beginPath(); c.moveTo(r * 0.2, 0); c.quadraticCurveTo(r * 0.7, -r * 0.5, r * 0.94, -r * 0.1); c.quadraticCurveTo(r * 0.55, -r * 0.18, r * 0.2, 0); c.fill(); }
    c.fillStyle = ORANGE; c.beginPath(); c.arc(0, 0, r * 0.2, 0, Math.PI * 2); c.fill();
    c.restore();
  };
  fan(x + bw * 0.27, y + 8 + (h - 38) * 0.54, (h - 38) * 0.36, t * 6);
  fan(x + bw * 0.7, y + 8 + (h - 38) * 0.54, (h - 38) * 0.36, -t * 6 + 1);
  c.fillStyle = '#2B2823'; c.fillRect(x + bw - 4, y + 22, 78, h - 66);           // the bracket
  c.fillStyle = ASH; for (let i = 0; i < 4; i++) c.fillRect(x + bw + 12 + i * 15, y + 34, 7, h - 90);
  c.fillStyle = YEL; for (let i = 0; i < 24; i++) c.fillRect(x + 40 + i * ((bw - 80) / 24), y + h - 34, 12, 26);   // the gold fingers
  c.restore();
}
function ramDraw(c: Ctx, x: number, y: number, w: number, h: number) {
  c.save();
  shadow(c, (cc) => rrPath(cc, x, y, w, h - 22, 8), 7, 12, 8, 0.4, 4);
  c.fillStyle = BLUE; rrPath(c, x, y, w, h - 22, 8); c.fill();
  c.fillStyle = INK;
  for (let i = 0; i < 8; i++) c.fillRect(x + 36 + i * ((w - 72) / 8), y + 18, (w - 72) / 8 - 14, h - 62);
  c.fillStyle = YEL; for (let i = 0; i < 40; i++) { if (i > 17 && i < 21) continue; c.fillRect(x + 10 + i * ((w - 20) / 40), y + h - 22, 8, 22); }
  c.restore();
}
function ssdDraw(c: Ctx, x: number, y: number, w: number, h: number) {
  c.save();
  shadow(c, (cc) => rrPath(cc, x + 40, y, w - 40, h, 10), 7, 12, 8, 0.4, 4);
  c.fillStyle = '#34312B'; rrPath(c, x + 40, y, w - 40, h, 10); c.fill();
  c.fillStyle = INK; c.fillRect(x + 90, y + 14, 150, h - 28); c.fillRect(x + 270, y + 14, 150, h - 28); c.fillRect(x + 450, y + 14, 150, h - 28);
  c.fillStyle = ORANGE; c.fillRect(x + w - 130, y + 18, 90, 20);
  c.fillStyle = YEL; for (let i = 0; i < 14; i++) c.fillRect(x + i * 3.2, y + 12, 2.2, h - 24);
  c.fillStyle = CREAM; c.beginPath(); c.arc(x + w - 24, y + h / 2, 8, 0, Math.PI * 2); c.fill();
  c.restore();
}

export function drawMachine(c: Ctx, e: Env) {
  const { tm, t, S } = e, T = tm.T;
  paper(c, S, 14);
  folio(c, S, "THE PROJECT'S BENCHMARK MACHINE", 'ILLUSTRATION');
  const W0 = PX1 - PX0, items: { label: string; col: string; at: number; draw: (x: number) => void; y: number; lh: number }[] = [
    { label: 'RTX 3060 · 12 GB', col: INK, at: T.machine0, y: 252, lh: 250, draw: (x) => gpuDraw(c, x, 268, W0, 232, t) },
    { label: '+ 32 GB RAM', col: INK, at: T.machine0 + 0.3, y: 610, lh: 140, draw: (x) => ramDraw(c, x, 632, W0, 118) },
    { label: '+ PCIe 4.0 SSD', col: INK, at: T.machine0 + 0.6, y: 872, lh: 120, draw: (x) => ssdDraw(c, x, 894, W0, 96) },
  ];
  items.forEach((it, i) => {
    const k = prog(t, it.at - 0.05, it.at + 0.32, ease.outBack), dir = i % 2 ? 1 : -1;
    if (k <= 0) return;
    c.save();
    c.globalAlpha = clamp(k * 2);
    c.translate(dir * (1 - k) * 900, 0);
    it.draw(PX0);
    c.restore();
    const size = fitW(it.label, HEAD, W0, 100);
    typedLine(c, it.label, PX0, it.y, size, HEAD, i === 0 ? INK : INK, strikeTimes(it.label, it.at, it.at + 0.34), t, { seed: 71 + i, colorOf: (q, ch) => (/[0-9]/.test(ch) && it.label.indexOf('GB') > q ? ORANGE : INK) });
  });
  // the card is ringed in red marker as "RTX" is said
  pen(c, ringPts(PX0 + 245, 238, 288, 62, 12), clamp((t - T.machineRing0) / (T.machineRing1 - T.machineRing0)), 11, RED, 0.92);
  tagLine(c, S, 'DATA: magnitude.dev/benchmarks, 21 Dec 2026', 1122);
  tagLine(c, S, 'ILLUSTRATION: OUR DRAWINGS OF THE PARTS', 1160);
}

// ------------------------------------------------------------------ the catch
const notRunSprite = () => stampSprite('notrun', 700, 290, (c) => {
  c.strokeStyle = RED; c.fillStyle = RED;
  c.lineWidth = 10; c.beginPath(); c.roundRect(8, 8, 684, 274, 18); c.stroke();
  c.lineWidth = 4; c.beginPath(); c.roundRect(26, 26, 648, 238, 10); c.stroke();
  const s1 = fitW('WE DID NOT RUN IT', HEAD, 590, 120);
  c.font = font(HEAD, s1); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText('WE DID NOT RUN IT', 350, 96 + capH(HEAD, s1) / 2 - 10);
  c.font = font(MONOB, 40); c.fillText('OUR CHANNEL ONLY', 350, 178); c.fillText('READ THE NUMBERS', 350, 226);   // 40 px, two lines (one line at 40 px would be 790 px wide)
}, 13);

export function drawCatch(c: Ctx, e: Env) {
  const { tm, t, S } = e, T = tm.T;
  paper(c, S, 10);
  const [sx, sy] = shake(t, [T.notrun], 9);
  c.save(); c.translate(sx, sy);
  folio(c, S, 'ILLUSTRATION: OUR PAGE', NEWSPAPER);
  // the banner: a red label, THE CATCH
  const ba = clamp((t - (T.catchWord - 0.08)) / 0.12), bk = ob(clamp((t - (T.catchWord - 0.08)) / 0.22));
  if (ba > 0) {
    c.save(); c.translate(52, 236); c.rotate(-0.02); c.globalAlpha = ba; c.scale(0.9 + 0.1 * bk, 0.9 + 0.1 * bk);
    shadow(c, (cc) => rrPath(cc, 0, -62, 520, 118, 8), 6, 10, 6, 0.5, 3);
    c.fillStyle = RED; rrPath(c, 0, -62, 520, 118, 8); c.fill();
    typedLine(c, 'THE CATCH', 36, 36, 92, HEAD, CREAM, strikeTimes('THE CATCH', T.catchWord, T.catchWord + 0.42), t, { slug: null, seed: 41 });
    c.restore();
  }
  // THEIR NUMBERS: two rows, NUMBERS on a highlighter swipe
  const size = fitW('NUMBERS', HEAD, PX1 - PX0, 240), ch = capH(HEAD, size), y1 = 330 + ch, y2 = y1 + ch + 36;
  typedLine(c, 'THEIR', PX0, y1, size, HEAD, CREAM, strikeTimes('THEIR', T.their, T.their + 0.22), t, { seed: 43 });
  const sw = ease.outCubic(clamp((t - (T.their + 0.22)) / 0.2));
  if (sw > 0) { c.save(); c.fillStyle = YEL; c.translate(PX0 - 14, y2 - ch - 14); c.rotate(-0.006); rr(c, 0, 0, (PX1 - PX0 + 28) * sw, ch + 40, 10); c.fill(); c.restore(); }
  typedLine(c, 'NUMBERS', PX0, y2, size, HEAD, INK, strikeTimes('NUMBERS', T.their + 0.24, T.their + 0.62), t, { seed: 47, slug: null });
  // the honest note: the channel did not run it
  const sl = slam(t, T.notrun - 0.11, 2.2, 0.11);
  if (sl.on) { putSprite(c, notRunSprite(), 482, y2 + 220, -0.05, sl.s, 1, sl.lift); splash(c, 482, y2 + 220, sl.age - 0.11, RED, 22, 240, 14); }
  c.restore();
  tagLine(c, S, 'ILLUSTRATION: OUR HEADLINES, THEIR NUMBERS', 1160, PX0, CREAM);
}

export function drawSlow(c: Ctx, e: Env) {
  const { tm, t, S } = e, T = tm.T;
  paper(c, S, 12);
  folio(c, S, 'ILLUSTRATION: OUR PAGE', NEWSPAPER);
  const rows = ['SLOW SSD', '=', 'SLOW WORDS'];
  const s1 = fitW(rows[0]!, HEAD, PX1 - PX0, 230), s3 = fitW(rows[2]!, HEAD, PX1 - PX0, 230);
  const c1 = capH(HEAD, s1), c3 = capH(HEAD, s3), y1 = 214 + c1, ys = y1 + 128, y3 = ys + 36 + c3;
  typedLine(c, rows[0]!, PX0, y1, s1, HEAD, CREAM, strikeTimes(rows[0]!, T.slow0, T.slow0 + 0.5), t, { seed: 61, colorOf: (k) => (k >= 5 ? YEL : CREAM) });
  typedLine(c, '=', SCX, ys + 18, 230, WIDE, INK, [T.slow0 + 0.62], t, { align: 'center', seed: 62, slug: null });
  // the second SLOW is typed at the speed of the voice, WORDS slowly: one letter at a time (80 ms apart)
  const tw = [0, 1, 2, 3].map((k) => T.words0 + 0.07 * k), ww = [0, 1, 2, 3, 4].map((k) => T.words0 + 0.2 + 0.08 * k);
  typedLine(c, rows[2]!, PX0, y3, s3, HEAD, CREAM, [...tw, T.words0 + 0.18, ...ww], t, { seed: 63, colorOf: (k) => (k >= 5 ? YEL : CREAM) });
  // a bar that crawls: the drive reading, slowly
  const by = y3 + 40, p = clamp((t - (T.words0 + 0.1)) / 1.7);
  c.save(); c.fillStyle = 'rgba(20,19,17,0.35)'; rr(c, PX0, by, PX1 - PX0, 26, 8); c.fill();
  c.fillStyle = INK; rr(c, PX0, by, (PX1 - PX0) * 0.55 * ease.outQuad(p), 26, 8); c.fill();
  c.restore();
  // the small print: ONE block of 8 words at 44 px (the project's own tracker, FACTS F4 / fact checker F2: open issues report speeds below the app's estimate), typed in 0.25 s so that it is readable
  // for the rest of the page; the 28 px DATA line stays as the source
  const fy = by + 62, fa = clamp((t - T.fine) / 0.15);
  if (fa > 0) {
    c.save(); c.globalAlpha = fa;
    c.fillStyle = 'rgba(20,19,17,0.82)'; rr(c, PX0, fy, PX1 - PX0, 212, 10); c.fill();
    c.strokeStyle = 'rgba(243,236,220,0.7)'; c.lineWidth = 2.5; rr(c, PX0, fy, PX1 - PX0, 212, 10); c.stroke();
    chip(c, 'FINE PRINT', PX0 + 120, fy, 30, MONOB, { fg: INK, bg: YEL, track: 1.5, padX: 18, rot: -0.01 });
    c.restore();
    const l1 = 'OPEN ISSUES REPORT SPEEDS', l2 = "BELOW THE APP'S ESTIMATE.";
    typedLine(c, l1, PX0 + 24, fy + 82, 44, MONOB, CREAM, strikeTimes(l1, T.fine, T.fine + 0.12), t, { slug: null, pop: 0.06, seed: 51 });
    typedLine(c, l2, PX0 + 24, fy + 140, 44, MONOB, CREAM, strikeTimes(l2, T.fine + 0.12, T.fine + 0.25), t, { slug: null, pop: 0.06, seed: 53 });
    ink(c, 'DATA: GitHub issues, 21 Dec 2026', PX0 + 24, fy + 186, 28, MONOM, YEL, { a: fa, track: 0.3 });
  }
  c.fillStyle = INK; c.fillRect(0, 1112, FW, PANEL_H - 1112);                // a dark footer: the red stays under half of the frame
  tagLine(c, { ...S, ink: CREAM }, 'ILLUSTRATION: OUR HEADLINE', 1160, PX0, CREAM);
}

export { INK2, CREAM2, BLOOD, ORANGE, SERIF, polyPath, deckle, greek, lerp, ASH, PANEL_H, FW };
