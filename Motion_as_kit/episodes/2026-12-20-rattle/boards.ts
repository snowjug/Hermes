// Boards 1-6 of the Rattle video (see main.ts for board 0). Every function is a pure function of t; word anchors come from Board.s(key).
import { W, H } from '@engine/gl';
import { subscribe } from '@kit/_subscribe';
import { pr, thousands } from '@kit/_ui';
import { font } from '@engine/type';
import {
  CH, MONO, MONOB, SERIF, SERIFI, chalkPath, chalkLine, chalkRect, chalkEllipse, chalkArrow, chalkCheck, chalkCross, chalkUnder, chalkFill, chalkBrace,
  handText, handWidth, monoText, codeRow, monoW, dust, tape, paperCard, printCard, ease, clamp, lerp, hash, TAU, type C, type Span, type Pt,
} from '@ep/chalk';

export type Props = ((u: C) => void)[];
export interface Board {
  s(k: string, d?: number): number;
  e(k: string, d?: number): number;
  L: number[];
  ss: number[];
  img: Record<string, HTMLImageElement>;
  tag(c: C, s: string, xr: number, y: number, col: string, a?: number): void;
  tEnd: number;
}
const sine = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u);
const k01 = (t: number, a: number, b: number, fn: (x: number) => number = ease.linear) => pr(t, a, b, fn);

/** a chalk chip: a hand-drawn rounded box with a label inside */
function chip(c: C, t: number, t0: number, x: number, y: number, w: number, h: number, label: string, col: string, size = 44, seed = 1) {
  const p = k01(t, t0, t0 + 0.45, ease.outCubic);
  if (p <= 0) return;
  chalkRect(c, x, y, w, h, col, { p, seed, w: 5 });
  handText(c, label, x + w / 2, y + h * 0.68, size, 'sans', col, { p: k01(t, t0 + 0.25, t0 + 0.8), align: 'c' });
}

// ------------------------------------------------------------------ board 1: the name, the chips, the README's reason
export function board1(S: Board, c: C, props: Props, t: number) {
  const s = S.s.bind(S);
  const tRat = s('rattle1'), tAnt = s('anthropic1'), tPre = s('preview1'), tFree = s('free1'), tRust = s('rustlike1'), tN = s('n230001'), tSt = s('stars1');
  // the name, hand-lettered in a flowing script
  const pn = k01(t, tRat - 0.1, tRat + 0.95, ease.inOutQuad);
  handText(c, 'Rattle', W / 2, 330, 300, 'script', CH.white, { p: pn, align: 'c', w: 10 });
  const wR = handWidth('Rattle', 300, 'script');
  chalkUnder(c, W / 2 - wR / 2 + 20, W / 2 + wR / 2 - 20, 372, CH.yellow, { p: k01(t, tRat + 0.85, tRat + 1.4), w: 7, seed: 3 });
  // Anthropic research preview (text only)
  handText(c, 'ANTHROPIC RESEARCH PREVIEW', W / 2, 452, 54, 'sans', CH.yellow, { p: k01(t, tAnt - 0.1, tPre + 0.35), align: 'c', w: 4.2 });
  // the chips
  chip(c, t, tFree - 0.15, 250, 520, 520, 92, 'FREE · APACHE-2.0', CH.mint, 44, 11);
  chip(c, t, tRust - 0.15, 810, 520, 300, 92, 'RUST-LIKE', CH.blue, 44, 12);
  if (t > tN - 0.2) {
    // the counter lands ON the spoken '23,000' (it used to finish 1.7 s later, on 'stars'), with a small pop and a puff of dust: motion critic M5
    const tLand = s('github1') + 0.1, pop = 1 + 0.06 * Math.sin(Math.PI * k01(t, tLand, tLand + 0.35)) * (t > tLand ? 1 : 0);
    c.save(); c.translate(1410, 566); c.scale(pop, pop); c.translate(-1410, -566);
    chip(c, t, tN - 0.2, 1150, 520, 520, 92, '', CH.yellow, 44, 13);
    const v = Math.round(23000 * k01(t, tN - 0.1, tLand, ease.outCubic));
    monoText(c, `★ ${thousands(v)}+ STARS`, 1410, 583, 40, CH.yellow, { align: 'center', p: 1, fam: MONOB });
    monoText(c, 'AS OF 20 DEC 2026', 1410, 652, 26, CH.ash, { align: 'center', p: k01(t, tSt - 0.3, tSt + 0.1) });
    c.restore();
    if (t > tLand) dust(c, t, tLand, 1410, 583, { n: 26, spread: 170, life: 1.0, seed: 41, r: 3 });
    // 'in under 3 days' in mint under the chip while the voice says it, gone before the README card slaps in
    handText(c, 'in under 3 days', 1410, 735, 42, 'readable', CH.mint, { align: 'c', p: k01(t, s('three1') - 0.1, s('days1') + 0.5), alpha: 1 - k01(t, s('why5') - 0.6, s('why5') - 0.3) });
  }
  // the README's reason, on a taped card
  const tW = s('why5'), tV = s('verification5'), tL = s('llms5'), tC = s('code5'), tCr = s('critical5');
  const slap = k01(t, tW - 0.55, tW - 0.2, ease.outBack);
  if (slap > 0.002) {
    props.push((u) => {
      paperCard(u, W / 2, 790, 1360, 200, -0.014, (g) => {
        g.fillStyle = CH.ink; g.font = font(SERIFI, 46); g.textBaseline = 'alphabetic';
        const a = k01(t, tW - 0.5, tW + 0.6);   // the quote types in as the card lands (it used to sit blank for 0.5 s with only its credit line: art director, stage 2b)
        const x0 = -640;
        // the highlighters sit under the measured words (the mint one used to start mid-'formal', the yellow one overshot by ~240 px)
        const xF = x0 + g.measureText('“We believe ').width, wF = g.measureText('formal verification of programs is a critical').width;
        const xW = x0 + g.measureText('… ').width, wW = g.measureText('when LLMs write most code.').width;
        // a mint highlighter under 'formal verification ... critical' as the words are said, before the yellow one under 'when LLMs write most code' (motion critic M4)
        g.save(); g.globalAlpha = 0.4 * clamp(a * 3); g.fillStyle = CH.mint;
        g.fillRect(xF - 6, -62, (wF + 12) * k01(t, tV - 0.1, tCr + 0.25, ease.inOutQuad), 50);
        g.restore();
        g.globalAlpha = clamp(a * 3);
        g.fillText('“We believe formal verification of programs is a critical technology …', x0, -22);
        g.globalAlpha = clamp(a * 3 - 1.2);
        // highlighter under the key phrase
        g.save(); g.globalAlpha = 0.5 * clamp(a * 3 - 1.2); g.fillStyle = CH.yellow;
        g.fillRect(xW - 6, 24, (wW + 12) * k01(t, tL - 0.3, tC + 0.5, ease.inOutQuad), 50);
        g.restore();
        g.globalAlpha = clamp(a * 3 - 1.2);
        g.fillStyle = CH.ink; g.fillText('… when LLMs write most code.”', x0, 66);
        g.globalAlpha = 0.8 * clamp(a * 3 - 1.2); g.font = font(MONO, 24); g.textAlign = 'right'; g.fillText("— the project's README (20 Dec 2026)", 640, 84); g.textAlign = 'left';
      }, { scale: 0.88 + 0.12 * slap, lift: slap });
    });
  }
  void tV;
}

// ------------------------------------------------------------------ board 2: contract -> proofs -> bytes
export function board2(S: Board, c: C, props: Props, t: number) {
  const s = S.s.bind(S);
  const tF = s('function6'), tCo = s('contract6'), tCm = s('compiler6'), tPr = s('proofs6'), tVe = s('verified6'), tBa = s('backends6'), tEx = s('executables6'), tBy = s('bytes6');
  const Y = 200, BH = 480, BW = 440;
  const boxes = [{ cx: 300, t0: tF - 0.1, col: CH.yellow, n: '1', title: 'CONTRACT' }, { cx: 960, t0: tPr - 0.5, col: CH.mint, n: '2', title: 'PROOFS' }, { cx: 1620, t0: tEx - 0.4, col: CH.blue, n: '3', title: 'BYTES' }];
  boxes.forEach((b, i) => {
    const p = k01(t, b.t0, b.t0 + 0.55, ease.outCubic);
    chalkRect(c, b.cx - BW / 2, Y, BW, BH, b.col, { p, seed: 20 + i, w: 6 });
    handText(c, b.n, b.cx - BW / 2 + 54, Y + 96, 90, 'script', b.col, { p: k01(t, b.t0 + 0.25, b.t0 + 0.7), w: 6 });
    handText(c, b.title, b.cx + 30, Y + 90, 62, 'sans', b.col, { p: k01(t, b.t0 + 0.3, b.t0 + 0.95), align: 'c', w: 4.6 });
  });
  // 1: requires / ensures
  const c1 = k01(t, tCo - 0.1, tCo + 1.1);
  monoText(c, 'requires {', 300 - 170, Y + 200, 38, CH.yellow, { p: clamp(c1 * 3) });
  monoText(c, '  index < length', 300 - 170, Y + 252, 38, CH.yellow, { p: clamp(c1 * 3 - 1) });
  monoText(c, '}', 300 - 170, Y + 304, 38, CH.yellow, { p: clamp(c1 * 3 - 1.7) });
  monoText(c, 'ensures { ... }', 300 - 170, Y + 380, 38, CH.blue, { p: clamp(c1 * 3 - 2) });
  // 2: proof obligations over MIR (checkboxes ticking)
  const c2 = tPr;
  monoText(c, 'obligations over MIR', 960 - 170, Y + 170, 30, CH.ash, { p: k01(t, c2 - 0.2, c2 + 0.3) });
  ['index < length', 'no overflow', 'divisor ≠ 0'].forEach((l, i) => {
    const y = Y + 250 + i * 78, tt = c2 + 0.1 + i * 0.3;
    chalkRect(c, 960 - 190, y - 40, 52, 52, CH.ash, { p: k01(t, tt, tt + 0.3), seed: 60 + i, w: 4 });
    monoText(c, l, 960 - 120, y, 34, CH.white, { p: k01(t, tt + 0.1, tt + 0.5, ease.linear) });
    chalkCheck(c, 960 - 164, y - 14, 38, CH.mint, { p: k01(t, tVe - 0.2 + i * 0.28, tVe + 0.2 + i * 0.28, ease.outQuad), seed: 70 + i });
  });
  // 3: the executable's bytes (an ELF header)
  const c3 = k01(t, tEx - 0.1, tBy + 0.6);
  monoText(c, '7f 45 4c 46 02 01 01 00', 1620 - 192, Y + 220, 28, CH.white, { p: clamp(c3 * 2) });
  monoText(c, ' .  E  L  F', 1620 - 192, Y + 276, 28, CH.blue, { p: clamp(c3 * 2 - 1) });
  monoText(c, 'start of an ELF file:', 1620 - 190, Y + 360, 26, CH.ash, { p: k01(t, tBy - 0.1, tBy + 0.5) });
  monoText(c, 'x86-64 Linux executable', 1620 - 190, Y + 400, 26, CH.ash, { p: k01(t, tBy - 0.1, tBy + 0.5) });
  // arrows between the boxes, labelled
  chalkArrow(c, 300 + BW / 2 + 12, Y + BH / 2, 960 - BW / 2 - 12, Y + BH / 2, CH.yellow, { p: k01(t, tCm - 0.2, tCm + 0.6), w: 6, seed: 81 });
  handText(c, 'compiler', (300 + 960) / 2, Y + BH / 2 - 26, 40, 'readable', CH.yellow, { p: k01(t, tCm - 0.1, tCm + 0.5), align: 'c' });
  chalkArrow(c, 960 + BW / 2 + 12, Y + BH / 2, 1620 - BW / 2 - 12, Y + BH / 2, CH.mint, { p: k01(t, tVe - 0.2, tBa + 0.4), w: 6, seed: 82 });
  handText(c, 'verified', (960 + 1620) / 2, Y + BH / 2 - 66, 38, 'readable', CH.mint, { p: k01(t, tVe - 0.1, tVe + 0.4), align: 'c' });
  handText(c, 'backends', (960 + 1620) / 2, Y + BH / 2 - 24, 38, 'readable', CH.mint, { p: k01(t, tBa - 0.1, tBa + 0.4), align: 'c' });
  S.tag(c, "ILLUSTRATION: THE README'S PIPELINE, SIMPLIFIED", 1800, 140, CH.ash, k01(t, tF, tF + 0.5));
  // the trusted front end, in red under the first arrow (it is the README's own caveat)
  const tr = k01(t, tBa + 0.4, tBa + 1.2);
  if (tr > 0) {
    handText(c, 'front end: trusted', 630, 772, 46, 'readable', CH.red, { p: tr, align: 'c' });
    chalkArrow(c, 630, 742, 630, 706, CH.red, { p: tr, w: 4.5, seed: 83, head: 14 });
  }
}

// ------------------------------------------------------------------ board 3: the trick: the check moves
export function board3(S: Board, c: C, props: Props, t: number) {
  const s = S.s.bind(S);
  const tTr = s('trick7'), tDo = s('doesnt7'), tDis = s('disappear7'), tMv = s('moves7'), tRun = s('run7'), tPf = s('proof7'), tEv = s('every7'), tIn = s('input7');
  const tOv = s('overflow8'), tZe = s('zero8'), tBad = s('bad8a'), tBad2 = s('bad8b'), tOb = s('obligation8'), tPr8 = s('proof8');
  const a0 = S.ss[3]! + 0.4;
  // the two sides
  chalkLine(c, 960, 130, 960, 560, CH.dim, { w: 4, dash: [14, 16], p: k01(t, a0, a0 + 0.6), alpha: 0.9, seed: 90 });
  handText(c, 'BUILD TIME', 480, 150, 58, 'sans', CH.yellow, { p: k01(t, a0 + 0.1, a0 + 0.8), align: 'c', w: 4.4 });
  handText(c, 'RUN TIME', 1440, 150, 58, 'sans', CH.red, { p: k01(t, a0 + 0.2, a0 + 0.9), align: 'c', w: 4.4 });
  // the check token starts on the run-time side
  const illus = k01(t, a0, a0 + 0.4) * (1 - k01(t, tOv - 0.45, tOv - 0.1));   // the diagram is ours: tagged until just before the guide's own tag takes the same spot (fact check F5); never both at once
  if (illus > 0.002) S.tag(c, 'ILLUSTRATION: THE IDEA, NOT THE COMPILER', 1800, 540, CH.ash, illus);
  const move = k01(t, tMv - 0.1, tMv + 0.9, ease.inOutCubic);
  const dis = k01(t, tDo, tDis + 0.3, ease.inOutQuad);
  const tokX = lerp(1440, 480, move), tokY = 320 - Math.sin(move * Math.PI) * 160;   // art director B3: the one idea of the video gets a bigger token (r 96 -> 128) and a longer arc
  const born = k01(t, a0 + 0.3, a0 + 0.9, ease.outBack);
  const col = move > 0.5 ? CH.yellow : CH.red;
  // ghost of the run-time check (stays, dashed)
  if (move > 0) { chalkEllipse(c, 1440, 320, 128, 128, CH.red, { w: 4.5, alpha: 0.45, dash: [8, 12], seed: 2, p: 1 }); monoText(c, 'bounds check at run time: none', 1440, 488, 30, CH.red, { align: 'center', alpha: 0.9, p: k01(t, tMv + 0.7, tMv + 1.2, ease.linear) }); }
  if (born > 0) {
    const a = 1 - 0.6 * dis * (1 - clamp(move * 6));
    chalkEllipse(c, tokX, tokY, 128 * born, 128 * born, col, { w: 10, seed: 3, alpha: a });
    chalkCheck(c, tokX, tokY, 108 * born, col, { w: 17, seed: 4, alpha: a });
    if (move < 1) monoText(c, 'bounds check', tokX, tokY + 165, 40, col, { align: 'center', p: born, alpha: a });
    if (move > 0 && move < 1) chalkArrow(c, 1330, 270, 650, 270, CH.yellow, { p: k01(t, tMv - 0.1, tMv + 0.8), w: 5, seed: 8, bend: -120, alpha: 0.65 });
  }
  if (move >= 1) {
    const pk = k01(t, tMv + 0.8, tPf + 0.5);
    monoText(c, 'requires { index < length }', 480, 492, 38, CH.yellow, { align: 'center', p: pk });
    handText(c, 'a proof', 480, 552, 50, 'script', CH.mint, { align: 'center', p: k01(t, tPf - 0.1, tPf + 0.6), w: 4.4 });
  }
  // the number line (bottom left, it stays): a proof covers every input, a test tries some
  const nl = k01(t, tEv - 0.5, tEv + 0.3);
  if (nl > 0) {
    const y = 730, x0 = 110, x1 = 960;
    chalkLine(c, x0, y, x1, y, CH.ash, { w: 4, p: nl, seed: 40 });
    for (let i = 0; i <= 8; i++) { const x = lerp(x0 + 30, x1 - 90, i / 8); chalkLine(c, x, y - 14, x, y + 14, CH.ash, { w: 3.2, p: k01(t, tEv - 0.4 + i * 0.03, tEv - 0.1 + i * 0.03), seed: 41 + i }); }
    chalkArrow(c, x1 - 80, y, x1 + 20, y, CH.ash, { p: nl, w: 4, head: 16, seed: 44 });
    // the proof: a mint bracket over everything
    const bp = k01(t, tEv, tIn + 0.4, ease.inOutQuad);
    chalkPath(c, [{ x: x0 + 14, y: y - 66 }, { x: x0 + 14, y: y - 92 }, { x: x1 - 30, y: y - 92 }, { x: x1 - 30, y: y - 66 }], CH.mint, { w: 6, p: bp, seed: 45 });
    handText(c, 'proof: every input', (x0 + x1) / 2, y - 112, 44, 'readable', CH.mint, { p: k01(t, tEv + 0.1, tIn + 0.5), align: 'c' });
    // a test: a few dots
    [0.12, 0.31, 0.66].forEach((u, i) => {
      const x = lerp(x0 + 30, x1 - 90, u), tt = tIn + 0.35 + i * 0.12;
      c.save(); c.globalAlpha = k01(t, tt, tt + 0.2, ease.linear); c.fillStyle = CH.ash; c.beginPath(); c.arc(x, y + 50, 11, 0, TAU); c.fill(); c.restore();
    });
    handText(c, 'a test tries some', (x0 + x1) / 2, y + 112, 38, 'readable', CH.ash, { p: k01(t, tIn + 0.2, tIn + 0.8), align: 'c' });
  }
  // the four rules of the guide
  const rules: [string, string, number, string][] = [
    ['a + b', 'it doesn\'t overflow', tOv, CH.white], ['a / b', 'b isn\'t zero', tZe, CH.white], ['a[i]', 'i is in bounds', tBad, CH.white], ['n as u8', 'the number fits', tBad2, CH.white],
  ];
  const rp = k01(t, tOv - 0.45, tOv - 0.05, ease.linear);
  if (rp > 0) {
    handText(c, 'PROOF OBLIGATIONS', 1440, 616, 46, 'sans', CH.yellow, { p: k01(t, tPr8 - 0.35, tPr8 + 0.45), align: 'c', w: 4.2, alpha: 0.95 });
    rules.forEach(([code, rule, t0], i) => {
      const y = 682 + i * 58, p = k01(t, t0 - 0.1, t0 + 0.5);
      monoText(c, code, 1040, y + 14, 44, CH.white, { p: clamp(p * 1.6), fam: MONOB });
      chalkArrow(c, 1250, y, 1330, y, CH.ash, { p, w: 4, head: 14, seed: 100 + i });
      handText(c, rule, 1360, y + 14, 44, 'readable', CH.mint, { p: k01(t, t0 + 0.15, t0 + 0.7) });
    });
    S.tag(c, "FROM THE GUIDE: 'OPERATORS NEED PROOFS'", 1800, 540, CH.ash, k01(t, tOv, tOv + 0.4));
  }
}

// ------------------------------------------------------------------ board 4: the demos (cards taped on) and the x86 model
export function board4(S: Board, c: C, props: Props, t: number) {
  const s = S.s.bind(S);
  const tC9 = s('compiler9'), tTh = s('theorem9'), tLn = s('line9');
  const tZ = s('zlib10'), tPre = s('preliminary10'), tDe = s('decompresses10'), tFa = s('faster10'), tLd = s('libdeflate10');
  const tRay = s('ray11'), tEq = s('equation11'), tRoom = s('room11'), tOut = s('output11');
  const tLx = s('linux12'), tDoom = s('doom12'), tMod = s('model12');
  const L = S.L;
  // card 1: the verified compiler (README of examples/exprc)
  const in1 = k01(t, tC9 - 0.6, tC9 - 0.2, ease.outBack), out1 = k01(t, tZ - 0.85, tZ - 0.1, sine);   // art director B1: leave the screen completely (no cull while paper is still visible), smoothly
  if (in1 > 0.002 && out1 < 0.999) props.push((u) => {
    paperCard(u, 660 - out1 * 1400, 440 + out1 * 120, 1160, 640, -0.02 - out1 * 0.12, (g) => {
      g.fillStyle = CH.ink; g.font = font(SERIF, 52); g.fillText('A verified compiler', -530, -240);
      g.font = font(MONO, 22); g.globalAlpha = 0.7; g.fillText("from the project's README (examples/exprc)", -530, -206); g.globalAlpha = 1;
      // terminal
      g.fillStyle = '#16211d'; g.beginPath(); g.roundRect(-530, -170, 1060, 220, 12); g.fill();
      const ty = k01(t, tC9 - 0.1, tC9 + 1.6, ease.linear);
      const lines: [string, string][] = [["$ echo '1 2 add 7 mul neg' | cli > program", CH.white], ['$ ./program', CH.white], ['-21', CH.mint]];
      lines.forEach(([l, col], i) => { g.save(); g.globalAlpha = 1; monoText(g, l, -506, -112 + i * 58, 34, col, { p: clamp(ty * 3 - i) }); g.restore(); });
      // the theorem
      g.fillStyle = CH.ink; g.font = font(MONO, 32);
      g.fillText('pub fn compile(expr: Expr) -> Vec<u8>', -530, 118);
      const hl = k01(t, tTh - 0.3, tLn + 0.1, ease.inOutQuad);
      g.fillStyle = 'rgba(244,200,78,0.62)'; g.fillRect(-536, 140, 1066 * hl, 48);
      g.fillStyle = CH.ink; g.fillText('    ensures { Prints result (twin.interpret expr) }', -530, 174);
      g.font = font(MONO, 26); g.globalAlpha = 0.9; g.fillText('ILLUSTRATION: README code, abridged', -530, 240);
    }, { scale: 0.9 + 0.1 * in1, lift: in1 });
  });
  if (in1 > 0.002 && out1 < 0.999 && t > tTh) {
    c.save(); c.globalAlpha = 1 - out1;
    handText(c, 'the whole theorem', 1570, 330, 56, 'script', CH.yellow, { p: k01(t, tTh, tTh + 0.9), align: 'c', w: 5 });
    chalkArrow(c, 1440, 372, 1290, 560, CH.yellow, { p: k01(t, tTh + 0.7, tLn + 0.1), w: 5, seed: 7, bend: -60 });
    handText(c, 'one line', 1570, 470, 52, 'readable', CH.white, { p: k01(t, tLn - 0.3, tLn + 0.3), align: 'c' });
    c.restore();
  }
  // card 2: zlib vs libdeflate (the project's own preliminary benchmark): each bar and its label appear with the word that names them, the 1.5x bar grows on the spoken '1.5' and counts up,
  // PRELIMINARY is highlighted when it is said, and the card breathes a little (motion critic M6)
  const tOF = s('onefive10');
  const in2 = k01(t, tZ - 0.4, tZ, ease.outBack), out2 = k01(t, tRay - 1.0, tRay - 0.1, sine);
  if (in2 > 0.002 && out2 < 0.999) props.push((u) => {
    paperCard(u, 960 + out2 * 1650, 440 + out2 * 60 + 9 * Math.sin(t * 1.3), 1300, 640, 0.018 + out2 * 0.1 + 0.009 * Math.sin(t * 1.0), (g) => {
      g.fillStyle = CH.ink; g.font = font(SERIF, 52); g.fillText('A verified zlib', -600, -240);
      g.save(); g.fillStyle = 'rgba(244,200,78,0.6)'; g.fillRect(163, -228, 160 * k01(t, tPre - 0.1, tPre + 0.45, ease.inOutQuad), 34); g.restore();
      // the held-out set of 42 files runs as 42 ticks while the benchmark is named, gone as the first bar starts (motion critic S2c-1: the card sat frozen for 2.3 s)
      const nF = Math.floor(43 * k01(t, tZ + 0.25, tDe - 0.15)), fF = 1 - k01(t, tDe - 0.15, tDe + 0.35);
      if (fF > 0) for (let i = 0; i < 42; i++) { g.save(); g.globalAlpha = fF; g.fillStyle = i < nF ? '#1F8A6B' : 'rgba(27,26,23,0.16)'; g.fillRect(-600 + i * 24, -178, 16, 22); g.restore(); }
      g.font = font(MONO, 24); g.globalAlpha = 0.75; g.fillText("decompression speed, whole files · the project's own PRELIMINARY benchmark", -600, -206); g.globalAlpha = 1;
      const bx = -600, bw = 800, grow1 = k01(t, tDe - 0.2, tDe + 0.6, ease.outCubic), grow2 = k01(t, tOF - 0.15, tOF + 1.0, ease.outCubic);
      g.font = font(MONOB, 34); g.fillStyle = CH.ink;
      g.fillText('libdeflate', bx, -110); g.fillStyle = '#8f8b7d'; g.fillRect(bx, -90, bw * (1 / 1.5) * grow1, 80);
      g.save(); g.globalAlpha = clamp(grow1 * 2); g.fillStyle = CH.ink; g.font = font(MONOB, 46); g.fillText('1.0×', bx + bw * (1 / 1.5) * grow1 + 16, -34); g.restore();
      g.fillStyle = CH.ink; g.fillText("Rattle's verified zlib", bx, 60); g.fillStyle = '#1F8A6B'; g.fillRect(bx, 80, bw * grow2, 80);
      const pulse = 1 + 0.12 * Math.sin(Math.PI * k01(t, tFa, tFa + 0.35));   // a small pulse on 'faster'
      g.save(); g.globalAlpha = clamp(grow2 * 2); g.fillStyle = CH.ink; g.font = font(MONOB, 58); g.translate(bx + bw * grow2 + 16, 140); g.scale(pulse, pulse);   // the payoff number at hero size (art director S2c-1)
      g.fillText(grow2 < 0.995 ? `${(1 + 0.5 * grow2).toFixed(1)}×` : 'about 1.5×', 0, 0); g.restore();
      g.font = font(MONO, 24); g.globalAlpha = 0.85; g.fillStyle = CH.ink;
      g.fillText('README: "about 1.5x as fast as libdeflate ... in our preliminary benchmark"', -600, 212);
      g.fillText('AMD EPYC 9R45 (Zen 5), held-out set of 42 public files; not a claim of the best zlib', -600, 244);
      g.globalAlpha = 0.95; g.fillText("ILLUSTRATION: bars redrawn from the README's ratio · raw deflate, warm process", -600, 276);
    }, { scale: 0.9 + 0.1 * in2, lift: in2 });
  });
  // card 3: the ray-traced room (README image), with the rendering equation in chalk
  const in3 = k01(t, tRay - 0.45, tRay - 0.05, ease.outBack), out3 = k01(t, tLx - 0.85, tLx - 0.05, sine);
  if (in3 > 0.002 && out3 < 0.999) {
    const zoom = 1 + 0.12 * k01(t, tRay, tOut + 1.5, ease.linear);   // the project's own image is the strongest picture of the video: bigger print, a longer push (art director B9)
    props.push((u) => {
      u.save(); u.globalAlpha = Math.min(1, in3 * 6);
      printCard(u, S.img.room!, 690 - out3 * 1500, 470 - out3 * 60, 1180, 720, -0.022 + out3 * 0.1, { scale: 0.88 + 0.12 * in3, lift: in3 * 1.5, zoom, border: 18 });
      u.restore();
      u.save(); u.translate(690 - out3 * 1500, 470 - out3 * 60); u.rotate(-0.022 + out3 * 0.1);
      u.fillStyle = CH.ink; u.font = font(MONO, 24); u.globalAlpha = 0.85 * in3;
      u.fillText("rendered by the project's verified ray tracer · README image", -560, 345);
      u.restore();
    });
    const ao = 1 - k01(t, tLx - 0.3, tLx - 0.08, sine);   // explicit alpha: the chalk helpers ignore c.globalAlpha, so the notes used to vanish in two frames (art director S2d-2, motion S2d-1)
    const eq = k01(t, tEq - 0.2, tEq + 1.3);
    monoText(c, 'L = Lₑ + ∫ f Lᵢ cos θ dω', 1600, 300, 36, CH.yellow, { align: 'center', p: eq, alpha: ao });
    handText(c, 'the rendering equation', 1600, 372, 46, 'script', CH.white, { p: k01(t, tEq + 0.1, tEq + 1.2), align: 'c', w: 4, alpha: ao });
    chalkArrow(c, 1520, 400, 1350, 480, CH.yellow, { p: k01(t, tEq + 0.9, tEq + 1.4), w: 4.5, seed: 9, bend: 40, alpha: ao });
    handText(c, '5.9 million shapes', 1600, 580, 48, 'readable', CH.mint, { p: k01(t, tRoom - 0.4, tOut + 0.1), align: 'c', alpha: ao });
    handText(c, '(the scene "room")', 1600, 636, 36, 'readable', CH.ash, { p: k01(t, tRoom - 0.1, tOut + 0.3), align: 'c', alpha: ao });
  }
  // the x86 model: a chip drawn in chalk, Linux boots, Doom draws 70 frames
  const in4 = k01(t, tLx - 0.4, tLx + 0.4, ease.outCubic);
  if (in4 > 0) {
    const cx = 540, cy = 450, sz = 380;   // art director B3: the x86 chip and its captions were small in a half-empty frame
    chalkRect(c, cx - sz / 2, cy - sz / 2, sz, sz, CH.blue, { p: in4, w: 8, seed: 30 });
    for (let i = 0; i < 6; i++) {
      const o = -sz / 2 + 48 + i * ((sz - 96) / 5), pp = k01(t, tLx - 0.2 + i * 0.05, tLx + 0.4 + i * 0.05);
      chalkLine(c, cx + o, cy - sz / 2, cx + o, cy - sz / 2 - 44, CH.blue, { w: 5.5, p: pp, seed: 31 + i });
      chalkLine(c, cx + o, cy + sz / 2, cx + o, cy + sz / 2 + 44, CH.blue, { w: 5.5, p: pp, seed: 41 + i });
      chalkLine(c, cx - sz / 2, cy + o, cx - sz / 2 - 44, cy + o, CH.blue, { w: 5.5, p: pp, seed: 51 + i });
      chalkLine(c, cx + sz / 2, cy + o, cx + sz / 2 + 44, cy + o, CH.blue, { w: 5.5, p: pp, seed: 61 + i });
    }
    handText(c, 'x86', cx, cy + 46, 150, 'sans', CH.blue, { p: k01(t, tLx - 0.1, tLx + 0.6), align: 'c', w: 7 });
    handText(c, 'a formal model', cx, cy + 140, 48, 'readable', CH.ash, { p: k01(t, tMod - 0.2, tMod + 0.5), align: 'c' });
    chalkArrow(c, 800, 340, 1040, 280, CH.white, { p: k01(t, tLx, tLx + 0.7), w: 5.5, seed: 71, bend: -30 });
    handText(c, 'Linux boots', 1070, 300, 80, 'readable', CH.white, { p: k01(t, tLx + 0.1, tLx + 0.9) });
    handText(c, 'to a shell, from reset', 1070, 364, 44, 'readable', CH.ash, { p: k01(t, tLx + 0.5, tLx + 1.1) });
    chalkArrow(c, 800, 540, 1040, 600, CH.white, { p: k01(t, tDoom - 0.2, tDoom + 0.5), w: 5.5, seed: 72, bend: 30 });
    handText(c, 'Doom runs', 1070, 620, 80, 'readable', CH.white, { p: k01(t, tDoom - 0.1, tDoom + 0.7) });
    handText(c, '70 frames, per the README', 1070, 684, 44, 'readable', CH.ash, { p: k01(t, tDoom + 0.4, tDoom + 1.0) });
    S.tag(c, 'FROM THE README (x86-model)', 1800, 140, CH.ash, in4);
  }
}

// ------------------------------------------------------------------ board 5: the catch
export function board5(S: Board, c: C, props: Props, t: number) {
  const s = S.s.bind(S);
  const tCa = s('catch13'), tRe = s('research13'), tMa = s('maintained13'), tAu = s('audited13');
  const tPf = s('proofs14'), tTe = s('tested14'), tPv = s('proved14'), tFr = s('front14'), tEn = s('end14'), tX86 = s('x86_14'), tLin = s('linux14');
  const tNe = s('needs15'), tX = s('x8664_15'), tHr = s('fourtosixhour15'), tRd = s('readme15'), tPd = s('production15');
  const RED = CH.red;
  handText(c, 'THE CATCH', 190, 190, 110, 'sans', RED, { p: k01(t, tCa - 0.1, tCa + 0.8), w: 8 });
  chalkUnder(c, 190, 800, 214, RED, { p: k01(t, tCa + 0.6, tCa + 1.2), w: 6, seed: 4 });
  // the README's three warnings, boxed (they dim once the chain of trust starts, so the chain carries the board: art director B2)
  const dimW = 1 - 0.45 * k01(t, tPf - 0.45, tPf - 0.1);
  [['RESEARCH PREVIEW', tRe, 150, 470], ['NOT MAINTAINED', tMa, 670, 430], ['NOT SECURITY AUDITED', tAu, 1150, 570]].forEach(([l, tt, x, w], i) => {
    const x0 = (x as number), t0 = (tt as number) - 0.25, ww = (w as number);
    chalkRect(c, x0, 270, ww, 88, RED, { p: k01(t, t0, t0 + 0.45), w: 5, seed: 40 + i, alpha: dimW });
    handText(c, l as string, x0 + ww / 2, 330, 42, 'sans', CH.white, { p: k01(t, t0 + 0.2, t0 + 0.75), align: 'c', alpha: dimW });
  });
  S.tag(c, "THE README'S FIRST LINES", 1800, 140, CH.ash, k01(t, tCa, tCa + 0.5));
  // the chain of trust: what is proved (mint) and what is only trusted or tested (red)
  const cy = 496, links: [string, string, string, number][] = [
    ['source', 'Rattle code', CH.white, tPf - 0.3], ['front end', 'TRUSTED', RED, tFr - 0.45], ['AnTT checker', 'TRUSTED', RED, tPf + 0.3], ['backends', 'PROVED', CH.mint, tPf + 0.9], ['x86 + Linux model', 'TESTED, NOT PROVED', RED, tTe - 0.2],
  ];
  const xs = [275, 585, 895, 1205, 1555], ws = [250, 250, 250, 250, 330];
  // the front end is named last: until then its slot is an empty dashed outline that breathes (it used to read as a gap with a stray arrow, then nothing moved for 3 s)
  const ghost = k01(t, tPf - 0.3, tPf + 0.2) * (1 - k01(t, tFr - 0.45, tFr - 0.15));
  if (ghost > 0.002) chalkRect(c, xs[1]! - ws[1]! / 2, cy - 70, ws[1]!, 140, CH.ash, { p: 1, w: 4, seed: 85, alpha: ghost * (0.4 + 0.2 * Math.sin((t - tPf) * 7)), dash: [12, 14] });
  links.forEach(([name, sub, col, t0], i) => {
    const x = xs[i]!, w = ws[i]!, p = k01(t, t0, t0 + 0.5);
    chalkRect(c, x - w / 2, cy - 70, w, 140, col, { p, w: 5, seed: 80 + i });
    handText(c, name, x, cy - 6, name.length > 12 ? 34 : name.length > 9 ? 36 : 42, 'sans', CH.white, { p: k01(t, t0 + 0.2, t0 + 0.7), align: 'c' });
    handText(c, sub, x, cy + 44, sub.length > 12 ? 32 : 36, 'readable', col, { p: k01(t, t0 + 0.4, t0 + 0.9), align: 'c' });
    if (i > 0) chalkArrow(c, xs[i - 1]! + ws[i - 1]! / 2 + 6, cy, x - w / 2 - 6, cy, CH.ash, { p: k01(t, i === 1 ? tPf - 0.3 : t0 - 0.1, i === 1 ? tPf + 0.2 : t0 + 0.4), w: 4, head: 14, seed: 90 + i });
  });
  // emphasis beats on the words (motion critic M7): red chalk under NOT PROVED, x86 and Linux as they are said
  chalkUnder(c, 1450, 1665, 562, RED, { p: k01(t, tPv - 0.35, tPv + 0.15), w: 4, seed: 6 });
  chalkUnder(c, 1410, 1468, 506, RED, { p: k01(t, tX86 - 0.1, tX86 + 0.4), w: 4, seed: 7 });
  chalkUnder(c, 1532, 1632, 506, RED, { p: k01(t, tLin - 0.1, tLin + 0.4), w: 4, seed: 8 });
  S.tag(c, "ILLUSTRATION, SIMPLIFIED: THE THREAT MODEL LISTS MORE", 1800, 636, CH.ash, k01(t, tPf, tPf + 0.5));
  // the practical limits and the README's verdict
  chip(c, t, tX - 0.2, 190, 676, 430, 84, 'x86-64 LINUX ONLY', CH.blue, 38, 50);
  chip(c, t, tHr - 0.3, 650, 676, 780, 84, '4-6 H · 12 CORES · 32 GiB RAM', CH.blue, 38, 51);
  const q = k01(t, tRd - 0.2, tPd + 0.6);
  if (q > 0) {
    handText(c, '“Please do not use either for production use cases.”', 960, 840, 64, 'readable', RED, { p: k01(t, tRd - 0.1, tPd + 0.4), align: 'c', w: 4.6 });
    monoText(c, "— the project's README", 1790, 890, 28, CH.ash, { align: 'right', p: k01(t, tPd, tPd + 0.5) });
  }
}

// ------------------------------------------------------------------ board 6: the callback and the subscribe card
export function board6(S: Board, c: C, props: Props, t: number) {
  const s = S.s.bind(S);
  const tIt = s('item16'), tSe = s('seven16'), tLi = s('list16'), tRa = s('rattle16'), tSa = s('says16'), tPr = s('prove16'), tFi = s('first16');
  const tSub = s('subscribe17');
  const LX = 170, CW = 170, GAP = 20, CY = 150, CHh = 170, letters = ['a', 'b', 'c'];
  const a0 = S.ss[6]! + 0.3;
  for (let i = 0; i < 3; i++) {
    const x = LX + i * (CW + GAP), t0 = a0 + i * 0.15;
    chalkRect(c, x, CY, CW, CHh, CH.white, { p: k01(t, t0, t0 + 0.4), seed: 10 + i, w: 6.5 });
    handText(c, letters[i]!, x + CW / 2, CY + CHh * 0.74, 118, 'readable', CH.white, { p: k01(t, t0 + 0.25, t0 + 0.7), align: 'c' });
    handText(c, String(i), x + CW / 2, CY + CHh + 58, 50, 'readable', CH.ash, { p: k01(t, t0 + 0.4, t0 + 0.8), align: 'c' });
  }
  // the dotted cell 7 and the pointer, as at the start, but now a gate stops it
  const x7 = 1130;
  // where to look: the repository, on a taped card beside the subscribe pill (art director B5: the only pointer to the tool was the smallest text of the piece)
  const srcA = k01(t, tFi + 0.9, tFi + 1.5, ease.outBack);
  if (srcA > 0.002) props.push((u) => {
    paperCard(u, 1585, 818, 500, 124, 0.014, (g) => {   // 1585 +- 250 keeps the tape inside the frame after the board's 3.5 % camera push
      g.fillStyle = CH.ink; g.font = font(SERIF, 36); g.textAlign = 'center'; g.fillText('github.com/anthropics/rattle', 0, -2);
      g.font = font(MONO, 22); g.globalAlpha = 0.75; g.fillText('SOURCE · READ 20 DEC 2026', 0, 34); g.textAlign = 'left';
    }, { scale: 0.9 + 0.1 * srcA, lift: srcA });
  });
  chalkRect(c, x7, CY, CW, CHh, CH.ash, { p: k01(t, tSe - 0.3, tSe + 0.2), seed: 30, w: 5, alpha: 0.7, dash: [10, 12] });
  handText(c, '7', x7 + CW / 2, CY + CHh + 58, 50, 'readable', CH.white, { p: k01(t, tSe - 0.1, tSe + 0.25), align: 'c' });
  const hop = k01(t, tSe - 0.3, tSe + 0.4, ease.inOutCubic), gateX = 940;
  const px = lerp(LX + CW / 2, gateX - 60, hop), py = 112 - Math.sin(hop * Math.PI) * 50;
  chalkPath(c, [{ x: px - 26, y: py - 40 }, { x: px, y: py }, { x: px + 26, y: py - 40 }], CH.yellow, { w: 8, p: k01(t, a0 + 0.3, a0 + 0.6), seed: 3 });
  chalkLine(c, px, py - 4, px, py - 70, CH.yellow, { w: 8, p: k01(t, a0 + 0.3, a0 + 0.6), seed: 4 });
  // the gate: two posts and a bar (the proof), in mint once the sentence says prove
  const gp = k01(t, tRa - 0.2, tPr + 0.4, ease.outCubic);
  chalkLine(c, gateX, 120, gateX, 330, CH.mint, { w: 9, p: gp, seed: 61 });
  chalkLine(c, gateX + 34, 120, gateX + 34, 330, CH.mint, { w: 9, p: gp, seed: 62 });
  chalkLine(c, gateX - 20, 205, gateX + 54, 205, CH.mint, { w: 8, p: k01(t, tPr - 0.1, tPr + 0.4), seed: 63 });
  handText(c, '7 < 3 ?', 1000, 478, 100, 'readable', CH.red, { p: k01(t, tSa - 0.1, tSa + 0.5), align: 'l' });
  handText(c, 'prove it first', 480, 612, 150, 'script', CH.mint, { p: k01(t, tPr - 0.1, tFi + 0.8, ease.inOutQuad), w: 8, align: 'l' });   // 22 px lower: the f's ascender touched the 7 of '7 < 3 ?'
  // the QED square
  chalkFill(c, 1620, 640, 90, 90, CH.mint, { p: k01(t, tFi + 0.5, tFi + 1.3), seed: 5 });
  S.tag(c, 'CONSTRUCTED EXAMPLE, NOT REAL COMPILER OUTPUT', 1840, 104, CH.ash, k01(t, tRa, tRa + 0.4));   // x 1800 -> 1840 and y 118 -> 104: its left end poked into the gate's right post and its bottom edge crowded cell 7 (motion S2e-1, art S2e-1)
  // the subscribe card (kit): rises over the board for the sign-off
  props.push((u) => { subscribe(u, t, tSub - 1.0, S.tEnd + 5, { x: W / 2, y: 800, s: 0.78, dark: true }); });
}
