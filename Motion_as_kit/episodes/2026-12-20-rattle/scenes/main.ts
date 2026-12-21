// The Rattle video: a chalkboard lecture in seven boards (panels) that slide up like a lecture-hall board. Format T (transformation): one input
// (an accessor and the call at(7) on a list of three), BEFORE (run-time bounds check, a recreated ILLUSTRATION) and AFTER (the README's Vec::at).
//   board 0  the list, the crash, the eraser, the check line becomes a contract, the caller cannot prove 7 < 3 (constructed example) but can prove 2 < 3
//   board 1  the name, the legitimacy chips, the README's reason   board 2  contract -> proofs -> bytes   board 3  the trick: the check moves
//   board 4  three demos taped on (the one-line theorem, zlib, the ray-traced room) and the x86 model   board 5  the catch   board 6  the callback and the subscribe card
// Every number is the project's own (README, guide, threat model, example READMEs: run folder FACTS.md); recreated code is tagged ILLUSTRATION or FROM THE README.
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { pr, win } from '@kit/_ui';
import { F, font, measure } from '@engine/type';
import { board1, board2, board3, board4, board5, board6, type Board } from '@ep/boards';
import {
  CH, MONO, MONOB, ChalkLayer, board, loadImg, chalkPath, chalkLine, chalkRect, chalkEllipse, chalkArrow, chalkCheck, chalkCross, chalkUnder, chalkFill, chalkBrace,
  handText, handWidth, monoText, codeRow, monoW, dust, eraser, tape, paperCard, printCard, cardShadow, sweepPath, penSparks, ease, clamp, lerp, hash, TAU, type C, type Span, type Pt,
} from '@ep/chalk';

const SLIDE = 1.0;   // art director A3 / motion critic M1: a sine ease over 1.0 s peaks at 56 px/frame (3.5 px ghosts at 8 samples) and keeps the landing on the cued thud and the beat
const sine = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u);

export default class RattleVideo extends Stage implements Board {
  layers = [new ChalkLayer(), new ChalkLayer()];
  img: Record<string, HTMLImageElement> = {};
  L: number[] = [];
  ss: number[] = [];
  caps: CapChunk[] = [];
  get tEnd() { return this.ctx.end; }

  override async init() {
    const names = ['room', 'hall', 'desk', 'town'];
    const imgs = await Promise.all(names.map((n) => loadImg(`data/cut/${n}.jpg`)));
    names.forEach((n, i) => { this.img[n] = imgs[i]!; });
    this.build();
  }

  build() {
    this.take('Ask a program', ['ask', 'program', 'item', 'seven', 'list', 'three']);
    this.take('In many languages', ['many', 'languages', 'finds', 'runs', 'crashes']);
    this.take('Now the same function', ['now', 'same', 'function', 'rattle']);
    this.take('No bounds check', ['bounds', 'check', 'all', 'build', ['wont', "won't"], 'pass', 'prove', 'index', 'range']);
    this.take('This is Rattle', [['rattle1', 'Rattle'], ['anthropic1', 'Anthropic'], ['research1', 'research'], ['preview1', 'preview'], ['free1', 'free'], ['rustlike1', 'Rust-like'], ['language1', 'language'], ['n230001', '23,000'], ['github1', 'GitHub'], ['stars1', 'stars'], ['three1', 'three'], ['days1', 'days']]);
    this.take('Its README says why', [['why5', 'why'], ['verification5', 'verification'], ['critical5', 'critical'], ['llms5', 'LLMs'], ['code5', 'code']]);
    this.take('A function can carry', [['function6', 'function'], ['contract6', 'contract'], ['compiler6', 'compiler'], ['proofs6', 'proofs'], ['verified6', 'verified'], ['backends6', 'backends'], ['executables6', "executable's"], ['bytes6', 'bytes']]);
    this.take("Here's the trick", [['trick7', 'trick'], ['doesnt7', "doesn't"], ['disappear7', 'disappear'], ['moves7', 'moves'], ['run7', 'run'], ['proof7', 'proof'], ['every7', 'every'], ['input7', 'input']]);
    this.take('Overflow, zero', [['overflow8', 'Overflow'], ['proof8', 'proof'], ['zero8', 'zero'], ['bad8a', 'bad', 0], ['bad8b', 'bad', 1], ['obligation8', 'obligation']]);
    this.take('A compiler whose', [['compiler9', 'compiler'], ['theorem9', 'theorem'], ['line9', 'line']]);
    this.take('A zlib that', [['zlib10', 'zlib'], ['preliminary10', 'preliminary'], ['decompresses10', 'decompresses'], ['onefive10', '1.5'], ['faster10', 'faster'], ['libdeflate10', 'libdeflate']]);
    this.take('A ray tracer', [['ray11', 'ray'], ['equation11', 'equation'], ['room11', 'room'], ['output11', 'output']]);
    this.take('Even Linux', [['linux12', 'Linux'], ['doom12', 'Doom'], ['model12', 'model']]);
    this.take('The catch', [['catch13', 'catch'], ['research13', 'research'], ['maintained13', 'maintained'], ['audited13', 'audited']]);
    this.take('Its proofs trust', [['proofs14', 'proofs'], ['tested14', 'tested'], ['proved14', 'proved'], ['x86_14', 'x86'], ['linux14', 'Linux'], ['front14', 'front'], ['end14', 'end']]);
    this.take('It needs', [['needs15', 'needs'], ['x8664_15', 'x86-64'], ['fourtosixhour15', 'four-to-six-hour'], ['readme15', 'README'], ['production15', 'production']]);
    this.take('So item seven', [['item16', 'item'], ['seven16', 'seven'], ['list16', 'list'], ['rattle16', 'Rattle'], ['says16', 'says'], ['prove16', 'prove'], ['first16', 'first']]);
    this.take("That's today's tool", [['subscribe17', 'Subscribe'], ['day17', 'day']]);
    this.L = this.ctx.lyrics.lines.map((l) => l.start);
    const L = this.L;
    // the board slides up 0.3 s before the line that starts the next board
    this.ss = [0, L[4]! - 0.3, L[6]! - 0.3, L[7]! - 0.3, L[9]! - 0.3, L[13]! - 0.3, L[16]! - 0.3];
    this.caps = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: F.archivo(100, 700), size: 56, maxW: 1500, maxWords: 4, upper: false });
  }

  // ------------------------------------------------------------------ the boards
  /** which panels are on screen at t and where (y offset) */
  panels(t: number): { i: number; off: number }[] {
    const out: { i: number; off: number }[] = [];
    for (let i = 0; i < this.ss.length; i++) {
      const a = this.ss[i]!, b = this.ss[i + 1] ?? Infinity;
      if (t < a - 0.01 || t > b + SLIDE) continue;
      let off = 0;
      if (i > 0 && t < a + SLIDE) off = H * (1 - sine(clamp((t - a) / SLIDE)));
      else if (i > 0) { const d = t - (a + SLIDE); off = d < 0.7 ? 12 * Math.exp(-d / 0.2) * Math.sin(d * 38) : 0; }   // a firmer landing wobble for the loudest sound of each slide (motion critic M14)
      if (t > b) off = -H * sine(clamp((t - b) / SLIDE));
      out.push({ i, off });
    }
    return out;
  }

  override draw(c: C, f: Frame) {
    const t = f.t, ps = this.panels(t);
    const tC = this.w['crashes'] ? this.s('crashes') : 1e9, dC = t - tC;
    c.save();
    for (const { i, off } of ps) {
      const L = this.layers[i % 2]!;
      const cc = L.begin();
      // every board keeps its OWN slow camera push (a global push reset to 1.0 in one frame at each slide start: art director A1); the boards from the second slide on push 3.5 % over 10 s,
      // and board 0 punches in on the crash
      const a0 = this.ss[i] ?? 0;
      let zi = 1 + 0.035 * ease.outQuad(clamp((t - a0) / 10));   // the same 3.5 % push on every board (motion critic M16)
      if (i === 0 && dC > 0) zi *= 1 + 0.045 * Math.exp(-dC / 0.13);
      c.save(); c.translate(W / 2, H / 2 + off); c.scale(zi, zi); c.translate(-W / 2, -H / 2);
      c.drawImage(board(), 0, 0, W, H);
      cc.save();
      const props: ((u: C) => void)[] = [];
      this.panel(i, cc, props, t);
      cc.restore();
      c.drawImage(L.end(), 0, 0, W, H);
      penSparks(c, t);   // art director A8: the chalk stick's tip glows where a stroke is being drawn and a few specks fall off it
      for (const p of props) p(c);
      c.restore();
    }
    // while a board slides: the leaving board dims and its tray casts a soft shadow on the arriving one (depth)
    const inc = ps.length > 1 ? ps[ps.length - 1]! : null;
    if (inc && inc.off > 0.5) {
      const seam = inc.off, u = 1 - seam / H;
      c.fillStyle = `rgba(6,12,10,${0.32 * u})`; c.fillRect(0, 0, W, seam);
      const sg = c.createLinearGradient(0, seam, 0, seam + 110);
      sg.addColorStop(0, `rgba(0,0,0,${0.55 * (1 - 0.4 * u)})`); sg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = sg; c.fillRect(0, seam, W, 110);
    }
    c.restore();
    // richer light and dust on every board (the lamp drifts, the dust is twice as visible, a few soft bokeh discs)
    const lk = 1;
    this.motes(c, t, lk);
    // the lamp: a soft pool of light over everything, drifting a little
    const lx = 160 * Math.sin(t * 0.11) * lk;
    const g = c.createRadialGradient(620 + lx, 90, 60, 760 + lx, 330, 1350);
    g.addColorStop(0, `rgba(255,244,214,${0.10 + 0.04 * lk})`); g.addColorStop(1, 'rgba(255,244,214,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }

  /** chalk dust floating in the light of the lamp: 54 motes, three depths, slow and deterministic; from the second slide on twice as visible plus a few soft bokeh discs (lk 0..1) */
  motes(c: C, t: number, lk = 0) {
    c.save();
    for (let i = 0; i < 54; i++) {
      const z = hash(i, 1), sp = 5 + 13 * z, x = ((hash(i, 2) * (W + 120) + t * sp * (0.35 + z)) % (W + 120)) - 60;
      const y = (((hash(i, 3) * (H + 120) - t * sp * 0.45 * (0.3 + z)) % (H + 120)) + (H + 120)) % (H + 120) - 60 + 14 * Math.sin(t * (0.25 + z * 0.4) + i);
      const lamp = Math.exp(-Math.hypot((x - 700) / 900, (y - 260) / 520) * 1.4);
      c.globalAlpha = (0.03 + 0.12 * z) * (0.35 + lamp) * (1 + lk);
      c.fillStyle = '#F6EFD8';
      c.beginPath(); c.arc(x, y, 1.2 + 3.6 * z, 0, TAU); c.fill();
    }
    if (lk > 0) {
      for (let j = 0; j < 10; j++) {
        const zz = hash(j + 100, 1), r = 14 + 20 * zz, sp = 10 + 22 * zz;
        const x = ((hash(j + 100, 2) * (W + 160) + t * sp) % (W + 160)) - 80, y = ((((hash(j + 100, 3) * (H + 160) - t * sp * 0.5) % (H + 160)) + (H + 160)) % (H + 160)) - 80;
        c.globalAlpha = (0.03 + 0.02 * zz) * lk; c.fillStyle = '#FFF3D2';
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      }
    }
    c.restore();
  }

  panel(i: number, c: C, props: ((u: C) => void)[], t: number) {
    switch (i) {
      case 0: return this.p0(c, props, t);
      case 1: return board1(this, c, props, t);
      case 2: return board2(this, c, props, t);
      case 3: return board3(this, c, props, t);
      case 4: return board4(this, c, props, t);
      case 5: return board5(this, c, props, t);
      case 6: return board6(this, c, props, t);
      default: return;
    }
  }

  // ------------------------------------------------------------------ board 0: BEFORE / AFTER
  p0(c: C, props: ((u: C) => void)[], t: number) {
    const s = (k: string, d = 0) => this.s(k, d), L = this.L;
    const tNow = s('now', -0.15), tRat = s('rattle');
    // ---- the list: the one input, it stays through the pivot
    const LX = 170, CW = 170, GAP = 20, CY = 150, CHh = 170, letters = ['a', 'b', 'c'];
    monoText(c, 'items', LX, CY - 24, 40, CH.ash, { p: pr(t, 0.05, 0.4, ease.linear) });
    const tTh = s('three');
    for (let i = 0; i < 3; i++) {
      const t0 = 0.18 + i * 0.2, x = LX + i * (CW + GAP);
      // each cell swells once as 'three' is said: an event in the quiet 2-7 s stretch (art director S2a-3)
      const cx = x + CW / 2, cy = CY + CHh / 2, pu = 1 + 0.07 * Math.sin(Math.PI * pr(t, tTh + i * 0.09, tTh + i * 0.09 + 0.34, sine));
      c.save(); c.translate(cx, cy); c.scale(pu, pu); c.translate(-cx, -cy);
      chalkRect(c, x, CY, CW, CHh, CH.white, { p: pr(t, t0, t0 + 0.4), seed: 10 + i, w: 6.5 });
      handText(c, letters[i]!, x + CW / 2, CY + CHh * 0.74, 118, 'readable', CH.white, { p: pr(t, t0 + 0.3, t0 + 0.75, ease.linear), align: 'c' });
      handText(c, String(i), x + CW / 2, CY + CHh + 58, 50, 'readable', CH.ash, { p: pr(t, t0 + 0.5, t0 + 0.85, ease.linear), align: 'c' });
      c.restore();
    }
    // ---- BEFORE label and the ILLUSTRATION tag (wiped by the eraser at the pivot)
    // ---- the right half: the pointer, cell 7, the crash (erased in the first pass)
    const R = (cc: C) => {
      const tS = s('seven'), tC = s('crashes'), tI = s('item');
      handText(cc, 'BEFORE', 1800, 112, 46, 'sans', CH.red, { align: 'r', p: pr(t, 0.2, 0.7, ease.linear) });
      // the hook: the call itself, huge, typed from frame 0, then it settles as a small label over the pointer's path
      // (sine instead of inOutCubic: 35 px/frame peak instead of 80, so 8 samples blur it smoothly; the colour cross-fades instead of flipping in one frame: art director A2)
      const hk = 0.55 + 0.45 * pr(t, 0.0, 0.5, ease.linear), hs = pr(t, 0.95, 1.8, sine);   // frame 0 already reads 'items' (motion critic M17)
      if (t < 2.2) {
        const hx = lerp(960, 1090, hs), hy = lerp(640, 76, hs), hz = lerp(200, 40, hs), kc = clamp((hs - 0.65) / 0.3);
        monoText(cc, 'items[7]', hx, hy, hz, CH.yellow, { p: hk, align: 'center', fam: MONOB, alpha: 1 - kc });
        if (kc > 0) monoText(cc, 'items[7]', hx, hy, hz, CH.ash, { p: hk, align: 'center', fam: MONOB, alpha: kc * (1 - 0.1 * hs) });
      } else monoText(cc, 'items[7]', 1090, 76, 40, CH.ash, { p: 1, align: 'center', fam: MONOB, alpha: 0.9 });
      // cell 7 and the dotted nothing between
      const x7 = 1130, y7 = CY;
      if (t > tI) {
        const pd = pr(t, tI + 0.25, tI + 0.75);
        for (let k = 0; k < 6; k++) { const kx = 910 + k * 38; if (pd * 6 > k) chalkLine(cc, kx, 235, kx + 3, 235, CH.ash, { w: 6, alpha: 0.55, seed: 50 + k }); }
        chalkRect(cc, x7, y7, CW, CHh, CH.ash, { p: pd, seed: 30, w: 5, alpha: 0.7, dash: [10, 12] });
        handText(cc, '?', x7 + CW / 2, y7 + CHh * 0.74, 100, 'readable', CH.ash, { p: pr(t, tI + 0.45, tI + 0.85, ease.linear), align: 'c', alpha: 0.7 });
      }
      if (t > tS - 0.05) handText(cc, '7', x7 + CW / 2, y7 + CHh + 58, 50, 'readable', CH.white, { p: pr(t, tS - 0.05, tS + 0.25, ease.linear), align: 'c' });
      // the failure shows up as soon as the pointer lands (the ugly result is on screen well before 5 s): the cell turns red, the message is typed
      if (t > tS + 0.1) {
        dust(cc, t, tS + 0.5, x7 + CW / 2, y7 + 6, { n: 24, spread: 110, life: 0.9, seed: 9, col: CH.red, r: 2.6 });   // the pointer lands: a puff (art director S2a-3)
        chalkRect(cc, x7, y7, CW, CHh, CH.red, { p: pr(t, tS + 0.1, tS + 0.5), seed: 33, w: 6, alpha: 0.95 });
        const mp = pr(t, tS + 0.5, tS + 1.55, ease.linear);
        monoText(cc, 'index out of bounds:', 900, 420, 42, CH.red, { p: clamp(mp * 2) });
        monoText(cc, 'the len is 3 but the index is 7', 900, 474, 42, CH.red, { p: clamp(mp * 2 - 1) });
      }
      // ... and then it crashes: the cross, the cracks that run across the slate, through the message and toward the code, the dust (and the shake, the flash and the camera punch,
      // see post() and draw(), and the boom in the cue sheet). Art director A4: the one event of the BEFORE half was small.
      if (t > tC - 0.05) {
        const k = clamp((t - tC) / 0.28), ix = x7 + 85, iy = y7 + 85;
        chalkCross(cc, x7 + CW / 2, y7 + CHh / 2, 200, CH.red, { p: k, seed: 7, w: 13 });
        const cracks: Pt[][] = [   // every crack stays inside the band the eraser clears (x 900-1790, y 40-510), so the wipe takes all of them
          [{ x: ix, y: iy }, { x: ix + 135, y: iy - 85 }, { x: ix + 265, y: iy - 30 }, { x: ix + 410, y: iy - 95 }, { x: ix + 545, y: iy - 75 }],
          [{ x: ix, y: iy }, { x: ix - 50, y: iy + 100 }, { x: ix + 25, y: iy + 215 }, { x: ix - 15, y: iy + 270 }],
          [{ x: ix, y: iy }, { x: ix + 215, y: iy + 105 }, { x: ix + 345, y: iy + 235 }, { x: ix + 425, y: iy + 273 }],
          [{ x: ix, y: iy }, { x: ix - 205, y: iy + 35 }, { x: ix - 315, y: iy + 95 }],
          [{ x: ix + 80, y: iy + 5 }, { x: ix + 270, y: iy + 60 }, { x: ix + 430, y: iy + 5 }, { x: ix + 560, y: iy + 90 }],
          [{ x: ix - 10, y: iy - 20 }, { x: ix - 90, y: iy - 100 }, { x: ix - 70, y: iy - 175 }],
        ];
        cracks.forEach((p, n) => chalkPath(cc, p, CH.red, { p: pr(t, tC + 0.03 * n, tC + 0.34 + 0.03 * n, ease.outQuad), seed: 20 + n, w: 5.5, amp: 3.0 }));
        dust(cc, t, tC, ix, iy, { n: 90, spread: 380, life: 1.9, seed: 5, col: CH.red, r: 3.4 });
      }
      // the pointer: rests on a, hops over to 7 on "seven"
      const x0 = LX + CW / 2, x1 = x7 + CW / 2, hop = pr(t, tS - 0.55, tS + 0.1, sine);
      if (t > 0.9 && t < tC + 0.05) {
        const peck = hop >= 1 && t < 5.97 ? 9 * Math.max(0, Math.sin((t - tS - 0.1) * 11)) : 0;   // the pointer pecks at cell 7 while the program waits (motion critic M3)
        const px = lerp(x0, x1, hop), py = 112 - Math.sin(hop * Math.PI) * 34 + peck;
        const ap = pr(t, 0.9, 1.2, ease.outCubic);
        chalkPath(cc, [{ x: px - 26, y: py - 40 }, { x: px, y: py }, { x: px + 26, y: py - 40 }], CH.yellow, { w: 8, p: ap, seed: 3 });
        chalkLine(cc, px, py - 4, px, py - 50, CH.yellow, { w: 8, p: ap, seed: 4 });
        if (hop > 0 && hop < 1) {
          const pts: Pt[] = []; for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push({ x: lerp(x0, x1, u), y: 112 - Math.sin(u * Math.PI) * 34 }); }
          chalkPath(cc, pts, CH.yellow, { w: 4, p: hop, seed: 6, alpha: 0.5, dash: [3, 15] });
        }
      }
    };
    // ---- the code: BEFORE rows, then the transformation
    this.code(c, props, t, R, tNow, tRat);
  }

  /** the function block of board 0 and everything that happens to it */
  code(c: C, props: ((u: C) => void)[], t: number, right: (c: C) => void, tNow: number, tRat: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const X = 160, Y0 = 512, LH = 58, SZ = 42, rowY = (r: number) => Y0 + r * LH;
    const tFin = s('finds'), tRun = s('runs'), tC = s('crashes');
    // ---- the eraser passes
    const passA = pr(t, tNow - 0.1, tNow + 0.62, sine);   // right -> left over the right half
    const passB = pr(t, tNow + 0.8, tRat + 0.05, sine);    // left -> right over the check row
    const edgeA = lerp(1800, 880, passA);
    const edgeB = lerp(120, 1760, passB);
    // right half (erased by pass A)
    c.save();
    if (passA > 0) { const P = new Path2D(); P.rect(0, 0, W, H); P.addPath(this.band(880, 1800, 20, 520, edgeA)); c.clip(P, 'evenodd'); }
    right(c);
    c.restore();
    // BEFORE rows
    const tyIn = s('languages', 0.1);
    const spans1: Span[] = [['pub fn at(&self, index: usize) -> &T', CH.white]];
    const ty = (a: number, d: number) => pr(t, a, a + d, ease.linear);
    // r1: the signature (its trailing brace moves down later)
    const brace = clamp((t - (tRat + 0.9)) / 0.3);
    codeRow(c, spans1, X, rowY(1), SZ, { p: ty(tyIn, 0.8) });
    if (t > tyIn + 0.7 && brace < 1) monoText(c, ' {', X + monoW(c, spans1[0]![0], SZ), rowY(1), SZ, CH.white, { alpha: 1 - brace });
    // r2: the check, red; erased by pass B; its place is taken by the requires row
    c.save();
    if (passB > 0) { const P = new Path2D(); P.rect(0, 0, W, H); P.addPath(this.band(X - 40, 1760, rowY(2) - 46, rowY(2) + 34, edgeB, 1)); c.clip(P, 'evenodd'); }
    const checkP = ty(tFin - 0.1, 0.9);
    codeRow(c, [['    if index >= self.len { panic!("index out of bounds") }', CH.red]], X, rowY(2), SZ, { p: checkP });
    if (t > tRun - 0.1) { chalkUnder(c, X + monoW(c, '    ', SZ), X + monoW(c, '    if index >= self.len { panic!("index out of bounds") }', SZ), rowY(2) + 14, CH.red, { p: pr(t, tRun - 0.1, tRun + 0.4), seed: 5, w: 4 }); }
    c.restore();
    // the program counter: a yellow chevron walks from the signature to the check on 'runs' and goes out at the crash (art director S2a-3)
    {
      const pcIn = pr(t, tRun - 0.5, tRun - 0.2, ease.linear), pcMv = pr(t, tRun - 0.35, tRun + 0.15, sine), pcOut = pr(t, tC + 0.02, tC + 0.12, ease.linear);
      if (pcIn > 0 && pcOut < 1) {
        const py = lerp(rowY(1), rowY(2), pcMv) - 12;
        chalkPath(c, [{ x: 92, y: py - 17 }, { x: 118, y: py }, { x: 92, y: py + 17 }], CH.yellow, { w: 8, seed: 44, alpha: pcIn * (1 - pcOut) * (0.8 + 0.2 * Math.sin((t - tRun) * 16)) });
      }
    }
    // r3/r4 -> r5/r6: the body and the closing brace slide down two rows once the new rows make room
    const slide = ease.inOutCubic(clamp((t - (tRat + 0.45)) / 0.55));
    codeRow(c, [['    unsafe { &*self.buffer.as_ptr().add(index) }', CH.white]], X, lerp(rowY(3), rowY(5), slide), SZ, { p: ty(tyIn + 0.7, 0.7) });
    codeRow(c, [['}', CH.white]], X, lerp(rowY(4), rowY(6), slide), SZ, { p: ty(tyIn + 1.3, 0.2) });
    // the label ILLUSTRATION (BEFORE) is replaced by FROM THE README (AFTER): the old one is gone before the new one starts (they used to overlap for 0.2 s)
    const pa = pr(t, tRat - 0.2, tRat + 0.15, ease.linear);   // the label stays until the eraser has cleared the illustrative row (fact checker N2)
    if (pa < 1) this.tag(c, 'ILLUSTRATION: TYPICAL BOUNDS CHECK', 1800, 526, CH.ash, (1 - pa) * pr(t, 1.9, 2.3, ease.linear));   // 642 px box starts right of the signature's brace and clears the message above (art director S2a-1)
    // ---- AFTER: the contract rows
    const tB = s('bounds'), tAll = s('all');
    if (t > tB - 0.5) {
      codeRow(c, [['#[total]', CH.ash]], X, rowY(0), SZ, { p: ty(tRat + 0.5, 0.35) });
      codeRow(c, [['    requires { index < length self.now }', CH.yellow]], X, rowY(2), SZ, { p: ty(tB - 0.25, 0.9) });
      if (t > tB + 0.55) {
        const x1 = X + monoW(c, '    requires { index < length self.now }', SZ);
        chalkRect(c, X + 20, rowY(2) - 42, x1 - X - 10, 58, CH.yellow, { p: pr(t, tB + 0.7, tB + 1.2), seed: 41, w: 3.5, alpha: 0.9 });
      }
      codeRow(c, [['    ensures { specs.IsAt self.now index result.now }', CH.blue]], X, rowY(3), SZ, { p: ty(tAll, 0.9) });
      codeRow(c, [['{', CH.white]], X, rowY(4), SZ, { p: ty(tRat + 0.9, 0.2) });
    }
    if (t > tRat + 0.2) this.tag(c, 'FROM THE README', 1800, 536, CH.ash, pr(t, tRat + 0.2, tRat + 0.6, ease.linear));
    // the eraser (a prop above the chalk)
    props.push((u: C) => this.eraserProp(u, t, tNow, tRat, edgeA, edgeB, passA, passB));
    // AFTER word, top right, written once the first eraser pass has cleared the right half
    handText(c, 'AFTER', 1800, 112, 46, 'sans', CH.mint, { align: 'r', p: pr(t, tNow + 0.8, tNow + 1.3, ease.linear) });
    // ---- the caller (right half, after the first pass)
    this.caller(c, t, tNow);
  }

  /** the caller area: at(&items, 7) cannot be proved (constructed example), at(&items, 2) can */
  caller(c: C, t: number, tNow: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const tAll = s('all'), tBu = s('build'), tWo = s('wont'), tPr = s('prove'), tRg = s('range');
    if (t < tAll - 0.2) return;
    monoText(c, 'caller:', 900, 150, 34, CH.ash, { p: pr(t, tAll - 0.2, tAll + 0.2, ease.linear) });
    const swap = pr(t, tPr - 0.1, tPr + 0.25, ease.linear), cp = pr(t, tAll - 0.05, tAll + 0.65, ease.linear);
    // at(&items, 7) -> at(&items, 2): the index changes in place
    const xa = 900 + monoW(c, 'at(&items, ', 46), xe = xa + monoW(c, '7', 46);
    monoText(c, 'at(&items, ', 900, 214, 46, CH.white, { p: clamp(cp / 0.72) });
    if (swap < 1) monoText(c, '7', xa, 214, 46, CH.white, { alpha: 1 - swap, p: clamp((cp - 0.72) / 0.14) });
    if (swap > 0) monoText(c, '2', xa, 214, 46, CH.mint, { alpha: swap });
    monoText(c, ')', xe, 214, 46, CH.white, { p: clamp((cp - 0.86) / 0.14) });
    // the goal the caller must prove
    monoText(c, 'must prove: index < length', 900, 268, 32, CH.ash, { p: pr(t, tAll + 0.3, tAll + 0.9, ease.linear) });
    if (swap < 1) {
      handText(c, '7 < 3 ?', 900, 380, 112, 'readable', CH.red, { p: pr(t, tBu - 0.1, tBu + 0.4, ease.linear), alpha: 1 - swap });
      if (t > tWo - 0.1) chalkCross(c, 1560, 340, 76, CH.red, { p: pr(t, tWo - 0.1, tWo + 0.25, ease.outQuad), alpha: 1 - swap, seed: 12 });
    }
    if (swap > 0) {
      handText(c, '2 < 3', 900, 380, 112, 'readable', CH.mint, { p: pr(t, tPr + 0.1, tPr + 0.5, ease.linear), alpha: swap });
      chalkCheck(c, 1500, 346, 78, CH.mint, { p: pr(t, tRg - 0.4, tRg - 0.05, ease.outQuad), seed: 15 });
      chalkFill(c, 1640, 318, 56, 56, CH.mint, { p: pr(t, tRg - 0.05, tRg + 0.5, ease.linear), seed: 31 });
    }
    this.tag(c, 'CONSTRUCTED EXAMPLE, NOT REAL COMPILER OUTPUT', 1800, 450, CH.ash, pr(t, tAll - 0.2, tAll + 0.2, ease.linear));   // with the caller block, not 0.8 s after it (fact checker N2)
  }

  /** a ragged band the eraser has cleared: left of the sweep edge (sweep towards +x) or right of it (sweep towards -x, edge in the right half) */
  band(x0: number, x1: number, y0: number, y1: number, edge: number, dir = -1): Path2D {
    const P = new Path2D(), n = 16;
    if (dir < 0) { P.moveTo(x1 + 40, y0); for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n); P.lineTo(edge + Math.sin(y * 0.06) * 12 + hash(i, 9) * 14, y); } P.lineTo(x1 + 40, y1); P.closePath(); }
    else { P.moveTo(x0, y0); for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n); P.lineTo(edge + Math.sin(y * 0.06) * 12 + hash(i, 9) * 14, y); } P.lineTo(x0, y1); P.closePath(); }
    return P;
  }

  eraserProp(u: C, t: number, tNow: number, tRat: number, edgeA: number, edgeB: number, passA: number, passB: number) {
    // pass A: in from the right edge, over the top right, out to the left of x=880; pass B: down to the check row and across to the right
    const enter = pr(t, tNow - 0.35, tNow - 0.1, ease.outCubic), exit = pr(t, tRat + 0.1, tRat + 0.55, ease.inCubic);
    if (enter <= 0 || exit >= 1) return;
    let x: number, y: number, ang: number;
    // pass A until tNow + 0.62, then the eraser flies to the start of pass B (switch on k, not on passB: it used to hover 0.18 s and teleport 790 px in one frame: motion critic M2)
    const k = pr(t, tNow + 0.62, tNow + 0.82, sine);
    if (k <= 0) {
      x = edgeA + 150 + (1 - enter) * 700; y = 290 + Math.sin(passA * Math.PI * 3) * 150; ang = -0.08 + Math.sin(passA * 9) * 0.04;   // the eraser really scans the band it clears (art director A5)
    } else {
      x = lerp(1030, edgeB + 140, clamp(k + passB)); y = lerp(290, 604, k); ang = lerp(-0.064, 0.05, k) + Math.sin(passB * 12) * 0.03;
    }
    x += exit * 600; y += exit * 60;
    // dust follows the leading edge
    dust(u, t, tNow + 0.05, edgeA, 260, { n: 70, spread: 220, life: 1.3, seed: 31, r: 3.2 });
    eraser(u, x, y, ang, 0.9);
  }

  /** a small boxed label (source tags and ILLUSTRATION tags) */
  tag(c: C, s: string, xr: number, y: number, col: string, a = 1) {
    if (a <= 0) return;
    c.save(); c.font = font(MONO, 30);
    const w = c.measureText(s).width + 30;
    // the chalk helpers take an ABSOLUTE alpha (c.globalAlpha is ignored), so the fade is passed in: the tags used to pop (art director, stage 2b)
    chalkRect(c, xr - w, y - 37, w, 53, col, { w: 3, seed: 2, alpha: 0.85 * a, amp: 0.7 });
    monoText(c, s, xr - w + 15, y, 30, col, { alpha: a });
    c.restore();
  }

  // ------------------------------------------------------------------ captions and the end card
  override top(c: C, f: Frame) {
    const t = f.t;
    // the small mid-video subscribe reminder: bottom right of board 3, while the four rules are on the board
    const tm = this.s('overflow8', 0.5);
    if (t >= tm && t < tm + 2.6) subscribe(c, t, tm, tm + 2.2, { x: 1690, y: 952, s: 0.36, dark: true });
    drawCaps(c, this.caps, t, {
      cx: W / 2, y: 976, rise: 10,
      word: (cx, d) => {
        // art director A7: a soft slate shadow lifts the words off the wooden tray when a board slides behind them, the future words are brighter, and the word being said is underlined in chalk
        cx.save();
        cx.font = font(F.archivo(100, 700), d.size);
        cx.shadowColor = 'rgba(8,16,13,0.8)'; cx.shadowBlur = 10; cx.shadowOffsetY = 2;
        cx.fillStyle = d.state === 'on' ? CH.yellow : d.state === 'past' ? CH.white : 'rgba(241,238,223,0.7)';
        cx.globalAlpha = d.a * (d.state === 'future' ? 0.7 : 1);
        cx.fillText(d.s, d.x, d.y);
        cx.restore();
        if (d.state === 'on') {
          cx.save(); cx.globalAlpha = d.a * 0.9; cx.fillStyle = CH.yellow;
          cx.fillRect(d.x, d.y + 12, d.w * clamp(d.age / 0.18), 3.5);
          cx.restore();
        }
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, tC = this.w['crashes'] ? this.s('crashes') : 1e9, d = t - tC;
    const shake = d > 0 && d < 0.8 ? 16 * Math.exp(-d / 0.2) : 0;
    const ca = 0.5 + (d > 0 && d < 0.8 ? 1.8 * Math.exp(-d / 0.15) : 0);
    return { bloom: 0.32, bloomThreshold: 0.9, halation: 0.18, grain: 0.045, vignette: 0.42, ca, shake: [shake * Math.sin(d * 90), shake * Math.cos(d * 70)], flash: d > 0 && d < 0.18 ? 0.40 * (1 - d / 0.18) : 0 };
  }
}
