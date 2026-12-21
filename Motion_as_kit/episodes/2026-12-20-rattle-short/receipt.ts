// The tickets: what is printed on the paper, drawn into a canvas that holds the WINDOW of the ticket above the slot (paper-space px, 800 wide). Every row is drawn from the times of
// rcp_time.ts (a pure function of the word timings), so the sound and the plate agree. A row shows from the moment its paper is fed (the paper is printed as it leaves the slot: the head
// fires at p = L): thermal ink develops from grey to black in ~0.3 s. Stamps, marker rings and the digit that rolls are drawn over the rows, in paper space.
// Type sizes are for a phone: nothing is smaller than 24 px, what the viewer must read is 34 px and up.
import { strokeText, drawStrokeText } from '@engine/stroke';
import { star } from '@kit/_ui';
import { LAY, CODE, HEADLINE, type Times, type Row } from '@ep/rcp_time';
import {
  MONOM, MONOB, HEAVY, HEAVYN, PRINT, RED, BLOOD, GREEN, GRAPH, ASH, BONE,
  clamp, ease, hash, lerp, TAU, mulberry32, font, measure, rr, decay, ring,
} from '@ep/look';

type C = CanvasRenderingContext2D;
export interface Kick { t: number; k: number; p: number; amp: number }
const W = LAY.W, M = LAY.M;
const KEYWORDS = new Set(['pub', 'fn', 'requires', 'ensures', 'unsafe']);
const REQ = CODE[1]!.trim();
const REQ_SIZE = 30;
const CATCH_X = 72;                     // the catch lines start further in so that the marker ring round PRODUCTION keeps >= 40 px of paper to its left
/** the font size (<= cap) at which `s` is at most `maxW` px wide */
const fit = (s: string, f: string, cap: number, maxW: number) => Math.min(cap, (maxW / measure(s, f, 100)) * 100);
// the body of Vec::at, re-flowed for the screen (the same tokens as the README's one line)
const BODY = ['unsafe {', '  &*self.buffer', '    .as_ptr()', '    .add(index)', '}'];
const BODY_SIZE = 54, BODY_X = 80, BODY_LH = 62;
const CODE_SIZE = [32, 32, 23, 26];     // the signature and the contract are large, the ensures clause (not part of the story) is dimmed and small

// the ruler: eight cells (0..7), the pointer rides a rail above them; the gate stands in front of the list
const RX0 = 150, RCW = 76, GX = 104, PIN0 = 56, RTOP = 76, RCH = 88, GATE_DROP = 84;
const rcx = (i: number) => RX0 + RCW * (i + 0.5);

// ---- Code 39 for the footer barcode (a real one: it reads RATTLE)
const C39: Record<string, string> = {
  '*': 'nwnnwnwnn', R: 'wnnnnnwwn', A: 'wnnnnwnnw', T: 'nnnnwnwwn', L: 'nnwnnnnww', E: 'wnnnwwnnn',
};
function barcode(c: C, text: string, x: number, y: number, h: number, narrow: number, col: string) {
  let cx = x;
  for (const ch of `*${text}*`) {
    const pat = C39[ch]!;
    for (let i = 0; i < 9; i++) {
      const w = pat[i] === 'w' ? narrow * 2.6 : narrow;
      if (i % 2 === 0) { c.fillStyle = col; c.fillRect(cx, y, w, h); }
      cx += w;
    }
    cx += narrow;
  }
}
function barcodeWidth(text: string, narrow: number) {
  let w = 0;
  for (const ch of `*${text}*`) { for (const k of C39[ch]!) w += k === 'w' ? narrow * 2.6 : narrow; w += narrow; }
  return w - narrow;
}

/** a rubber stamp as a bitmap (2x), worn by a seeded speckle and a few scratches */
function makeStamp(w: number, h: number, text: string, col: string, size: number, sp = 6): HTMLCanvasElement {
  const S = 2, cv = document.createElement('canvas');
  cv.width = w * S; cv.height = h * S;
  const g = cv.getContext('2d')!;
  g.scale(S, S);
  g.fillStyle = col; g.strokeStyle = col; g.lineJoin = 'round';
  g.lineWidth = 9; rr(g, 8, 8, w - 16, h - 16, 18); g.stroke();
  g.lineWidth = 3; rr(g, 22, 22, w - 44, h - 44, 10); g.stroke();
  let fs = size;
  const room = w - 84;
  const tw = measure(text, HEAVY, fs, sp);
  if (tw > room) fs *= room / tw;
  g.font = font(HEAVY, fs); g.letterSpacing = `${sp}px`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText(text, w / 2 + sp / 2, h / 2 + fs * 0.35);
  // wear: speckle and scratches eat the ink (destination-out), patches of thin ink
  const rnd = mulberry32(text.length * 7919 + Math.round(w));
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 520; i++) {
    g.globalAlpha = 0.45 + 0.55 * rnd();
    const r = 0.6 + 2.6 * rnd() * rnd();
    g.beginPath(); g.arc(rnd() * w, rnd() * h, r, 0, TAU); g.fill();
  }
  for (let i = 0; i < 16; i++) {
    g.globalAlpha = 0.3 + 0.5 * rnd(); g.lineWidth = 0.8 + 1.6 * rnd();
    const x0 = rnd() * w, y0 = rnd() * h, a = rnd() * TAU, l = 20 + 70 * rnd();
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); g.stroke();
  }
  for (let i = 0; i < 7; i++) {
    g.globalAlpha = 0.12 + 0.14 * rnd();
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 30 + 80 * rnd(), 12 + 30 * rnd(), rnd() * TAU, 0, TAU); g.fill();
  }
  return cv;
}

/** a hand-drawn ring (wobbly, with an overshoot that crosses its own start) round a box, drawn to progress k (0..1); `n` > 2 squares it (a marker round a block of text) */
function markerRing(c: C, cx: number, cy: number, rx: number, ry: number, k: number, seed: number, col = RED, lw = 7, n = 2) {
  if (k <= 0) return;
  const pts = 110, a0 = -2.35 + (seed % 5) * 0.12, sweep = TAU * 1.13, e = 2 / n;
  const s1 = hash(seed, 1) * TAU, s2 = hash(seed, 2) * TAU;
  const m = Math.max(2, Math.floor(pts * clamp(k)));
  const stroke = (dx: number, dy: number, phase: number) => {
    c.beginPath();
    for (let i = 0; i <= m; i++) {
      const u = Math.min(1, i / pts), th = a0 + sweep * u;
      const wob = 1 + 0.025 * Math.sin(3 * th + s1 + phase) + 0.015 * Math.sin(5 * th + s2) + 0.035 * u;
      const cs = Math.cos(th), sn = Math.sin(th);
      const x = cx + Math.sign(cs) * Math.pow(Math.abs(cs), e) * rx * wob + dx, y = cy + Math.sign(sn) * Math.pow(Math.abs(sn), e) * ry * wob + dy;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  };
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col;
  c.globalAlpha *= 0.94; c.lineWidth = lw; stroke(0, 0, 0);
  // the marker's second stroke, thinner and a little off: a felt pen is never one even line
  c.globalAlpha *= 0.5; c.lineWidth = lw * 0.5; stroke(1.6, -1.2, 0.7);
  c.restore();
}
/** a hand-drawn wavy line from x0 to x1 */
function markerLine(c: C, x0: number, x1: number, y: number, k: number, seed: number, col = RED, lw = 6) {
  if (k <= 0) return;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  const n = 40, m = Math.max(2, Math.floor(n * clamp(k)));
  for (let i = 0; i <= m; i++) {
    const u = i / n, x = lerp(x0, x1, u), yy = y + 3.2 * Math.sin(u * 11 + seed) + 2 * Math.sin(u * 23 + seed * 2) - 6 * u;
    if (i === 0) c.moveTo(x, yy); else c.lineTo(x, yy);
  }
  c.stroke(); c.restore();
}

export class Receipt {
  kicks: Kick[] = [];
  private stamps: Record<string, HTMLCanvasElement> = {};
  private note: ReturnType<typeof strokeText> | null = null;
  constructor(private tm: Times) {
    this.stamps.moved = makeStamp(340, 112, 'MOVED', RED, 74);
    this.stamps.crash = makeStamp(480, 120, 'CRASHED', BLOOD, 80);
    this.stamps.refused = makeStamp(600, 112, 'BUILD REFUSED', BLOOD, 58, 4);
    this.stamps.proof = makeStamp(450, 150, 'PROOF', GREEN, 104);
    try {
      const probe = strokeText('no bounds check', 'felix', 100);
      this.note = strokeText('no bounds check', 'felix', Math.min(130, (100 * 640) / probe.width));
    } catch { this.note = null; }
    const T = tm.T, B = tm.byId;
    const kick = (t: number, id: string, dy: number, amp: number) => { const r = B[id]; if (r) this.kicks.push({ t, k: r.k, p: r.y + dy, amp }); };
    kick(T.moved!, 'counter', 262, 0.8); kick(T.crash!, 'panic', 90, 1.4); kick(T.refused!, 'goal', 150, 1.5); kick(T.proof!, 'seal', 90, 1.2);
    kick(T.gateHit!, 'rulD', 90, 0.7); kick(T.strike!, 'counter', 170, 0.35); kick(T.starsUp1!, 'starsHero', 150, 0.8); kick(T.boxProd!, 'c3b', 54, 1.1);
  }

  /** draw ticket k at time t (or, with `final`, as it is when it is torn off); the window is the `WIN_H` px of paper above the slot. Returns L (paper out of the slot, px). */
  draw(c: C, t: number, k: number, final = false): number {
    const tm = this.tm, tk = tm.tickets[k]!;
    const tt = final ? (tm.tickets[k + 1]?.t0 ?? tm.E) - 1e-3 : t;
    const L = final ? tk.len : tm.Lk(k, t);
    const WH = c.canvas.height / (c.canvas.width / W);          // the window height in paper px
    c.save();
    c.translate(0, WH - L);
    c.beginPath(); c.rect(-20, L - WH - 40, W + 40, WH + 40); c.clip();
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    for (const r of tk.rows) {
      if (r.y + r.h < L - WH - 20) continue;                    // out of the window (above)
      if (r.y > L) break;                                        // not out of the slot yet
      if (tt < r.a - 0.001 && r.a > -50) continue;               // not printed yet
      c.save(); c.translate(0, r.y);
      c.globalAlpha = 0.55 + 0.45 * clamp((tt - r.a) / 0.3);     // thermal ink develops from grey to black
      this.row(c, r, tt);
      c.restore();
    }
    this.overlays(c, tt, k);
    c.restore();
    return L;
  }

  // ------------------------------------------------------------------ rows
  private row(c: C, r: Row, t: number) {
    const id = r.id;
    switch (id) {
      case 'leader': case 'leader2': case 'padB': return;
      case 'head': case 'head2': return this.head(c);
      case 'counter': return this.counter(c, t, true);
      case 'counter2': return this.counter(c, t, false);
      case 'hl1': return this.headline(c, 0, t);
      case 'hl2': return this.headline(c, 1, t);
      case 'hlb1': return this.headline(c, 0, -1);        // the loop's headline rows: what the first frame shows (the blank line with its caret)
      case 'tagB': case 'tagL': return this.tag(c, r.h, ['FROM THE README']);
      case 'tagC': return this.tag(c, r.h, ['BEFORE · ILLUSTRATION']);
      case 'tagD': return this.tag(c, r.h, ['AFTER · CONSTRUCTED EXAMPLE', 'NOT REAL COMPILER OUTPUT']);
      case 'tagE': return this.tag(c, r.h, ['THE PROJECT · AS OF 20 DEC 2026']);
      case 'tagW': return this.tag(c, r.h, ['THE MAKER · FROM THE README']);
      case 'tagS': return this.tag(c, r.h, ['STARS · AS OF 20 DEC 2026']);
      case 'tagK': return this.tag(c, r.h, ['THE CLOCK · GITHUB DATES']);
      case 'tagF': return this.tag(c, r.h, ['THE CATCH · FROM THE README']);
      case 'tagG': return this.tag(c, r.h, ['NOW THE CALLER FIXES IT', 'CONSTRUCTED EXAMPLE']);
      case 'listL': return this.listDiagram(c, t);
      case 'reqL': return this.reqL(c);
      case 'bodyL': return this.bodyL(c);
      case 'noteL': return;
      case 'chkC': return this.checkLine(c);
      case 'reqD': return this.reqLine(c);
      case 'inC': case 'inD': return this.input(c, '7');
      case 'rulC': return this.ruler(c, t, 'C');
      case 'rulD': return this.ruler(c, t, 'D');
      case 'ansR': return this.ruler(c, t, 'A');
      case 'panic': return this.panic(c, t);
      case 'goal': return this.goal(c);
      case 'heroName': return this.heroName(c);
      case 'projRepo': return this.repoLine(c);
      case 'projLic': return this.licence(c);
      case 'freeBar': return this.freeBar(c);
      case 'heroWho': return this.heroWho(c);
      case 'whoSub': return this.whoSub(c, t);
      case 'whoNote': return this.tag(c, r.h, ['TOOL MAN IS NOT AFFILIATED', 'WITH ANTHROPIC']);
      case 'starsHero': return this.starsHero(c, t);
      case 'starsSub': return this.starsSub(c);
      case 'dates': return this.dates(c);
      case 'cal': return this.calendar(c, t);
      case 'under': return this.under(c, t);
      case 'c1': return this.catchLine(c, 'RESEARCH PREVIEW.');
      case 'c2': return this.catchLine(c, 'NOT MAINTAINED.');
      case 'c3a': return this.catchLine(c, 'DO NOT USE IN');
      case 'c3b': return this.catchLine(c, 'PRODUCTION.');
      case 'ans1': return this.ansLine(c, 'CALL', t, false);
      case 'ans2': return this.ansLine(c, 'NEED', t, true);
      case 'ansT': return this.totals(c);
      case 'foot': return this.foot(c);
      case 'seal': return;
      default:
    }
    if (id.startsWith('code')) return this.codeLine(c, +id.slice(4));
  }

  /** a black bar across the paper with white (reversed) text: the tags of the sections */
  private tag(c: C, h: number, lines: string[]) {
    c.fillStyle = PRINT; c.fillRect(0, 0, W, h);
    c.fillStyle = BONE; c.font = font(MONOB, 30); c.textAlign = 'center'; c.letterSpacing = '2px';
    if (lines.length === 1) c.fillText(lines[0]!, W / 2 + 1, h / 2 + 10);
    else lines.forEach((s, i) => c.fillText(s, W / 2 + 1, h / 2 + 10 + (i - (lines.length - 1) / 2) * 38));
    c.letterSpacing = '0px'; c.textAlign = 'left';
  }

  private head(c: C) {
    c.fillStyle = PRINT; c.font = font(MONOB, 92); c.textAlign = 'center'; c.letterSpacing = '16px';
    c.fillText('RATTLE', W / 2 + 8, 100);
    // the whole ticket is an illustration of one call (the counter's second half, Vec::at, is the README's): a reversed label says so
    c.fillRect(M, 118, W - 2 * M, 46);
    c.fillStyle = BONE; c.font = font(MONOB, 30); c.letterSpacing = '3px';
    c.fillText('ILLUSTRATION · CALL RECEIPT', W / 2 + 2, 150);
    c.letterSpacing = '0px'; c.textAlign = 'left';
    c.font = font(MONOM, 30); c.fillStyle = GRAPH; c.fillText('20 DEC 2026', M, 202); c.textAlign = 'right'; c.fillText('No. 0001', W - M, 202); c.textAlign = 'left';
    c.strokeStyle = PRINT; c.lineWidth = 3; c.setLineDash([10, 8]);
    c.beginPath(); c.moveTo(M, 218); c.lineTo(W - M, 218); c.stroke(); c.setLineDash([]);
  }

  /** the counter: RUN-TIME BOUNDS CHECKS, per call. A typical accessor has 1; the digit rolls to 0 (Vec::at, the README's) and the cost is struck through and stamped MOVED */
  private counter(c: C, t: number, first: boolean) {
    const T = this.tm.T;
    const bx = M, bw = W - 2 * M, H = LAY.counter;
    c.strokeStyle = PRINT; c.lineWidth = 5; c.strokeRect(bx, 12, bw, H - 24);
    c.lineWidth = 2; c.strokeRect(bx + 9, 21, bw - 18, H - 42);
    c.fillStyle = PRINT; c.font = font(MONOB, 42); c.letterSpacing = '1px';
    c.fillText('RUN-TIME', M + 34, 86); c.fillText('BOUNDS CHECKS', M + 34, 136);
    c.letterSpacing = '0px';
    const done = first && t >= T.roll1!;
    const swap = first ? clamp((t - T.roll1!) / 0.18) : 0;
    c.font = font(MONOM, 30);
    c.fillStyle = done ? GREEN : GRAPH;
    const dy = done ? (1 - ease.outCubic(swap)) * 8 : 0;
    c.fillText(done ? 'Vec::at (README)' : 'TYPICAL ACCESSOR', M + 34, 190 + dy);
    c.fillText('PER CALL', M + 34, 228 + dy);
    // the odometer: "1" (struck through) rolls up and out, "0" rolls in from below
    const ro = first ? ease.inOutCubic(clamp((t - T.roll0!) / Math.max(0.2, T.roll1! - T.roll0!))) : 0;
    const dx = 600, base = H - 34, step = H - 20;
    c.save(); c.beginPath(); c.rect(bx + 370, 26, bw - 370 - 12, H - 52); c.clip();
    c.font = font(HEAVYN, 380); c.textAlign = 'center';
    const stretch = 1 + 0.12 * Math.sin(Math.PI * ro);
    c.save(); c.translate(dx, base - ro * step); c.scale(1, stretch); c.fillStyle = PRINT; c.fillText('1', 0, 0);
    const sk = first ? clamp((t - T.strike!) / 0.14) : 0;
    if (sk > 0) {
      c.strokeStyle = RED; c.lineWidth = 15; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-110, -108); c.lineTo(-110 + 220 * sk, -108 - 68 * sk); c.stroke();
    }
    c.restore();
    c.save(); c.translate(dx, base + step - ro * step); c.scale(1, stretch);
    const pop = first && t > T.roll1! ? 1 + 0.1 * decay(t, T.roll1!, 0.1) : 1;
    c.scale(pop, pop);
    c.fillStyle = GREEN; c.fillText('0', 0, 0); c.restore();
    c.restore(); c.textAlign = 'left';
  }

  /** the headline, struck character by character as the voice says it (k: 0 = first line, 1 = second) */
  private headline(c: C, k: 0 | 1, t: number) {
    const tm = this.tm, text = HEADLINE[k]!, times = k === 0 ? tm.type1 : tm.type2;
    let n = 0;
    for (let i = 0; i < times.length; i++) if (t >= times[i]!) n = i + 1;
    const size = 72, adv = size * 0.6, y = 72;
    c.font = font(MONOB, size);
    for (let i = 0; i < Math.min(n, text.length); i++) {
      c.fillStyle = k === 1 && i < 12 ? RED : PRINT;
      const age = t - times[i]!;
      c.fillText(text[i]!, M + i * adv, y + (age < 0.07 ? (1 - age / 0.07) * -3 : 0));   // a freshly struck char sits a hair high
    }
    // the caret: solid while typing, then a slow blink until the next line starts (line 2 only after line 1 is complete)
    const last = times[times.length - 1]!, typing = n < text.length;
    const live = k === 0 ? t < tm.type2[0]! : t >= tm.type1[tm.type1.length - 1]! && t < tm.T.moved! + 0.3;
    if (live && (typing || Math.floor((t - last) * 5) % 2 === 0)) {
      c.fillStyle = PRINT; c.fillRect(M + n * adv + 3, 14, adv * 0.62, 64);
    }
  }

  private codeLine(c: C, k: number) {
    const s = CODE[k]!.trimStart(), size = CODE_SIZE[k]!, adv = size * 0.6, x0 = M + (k === 0 ? 0 : 30), y = 12 + size * 0.9;
    const re = /\S+|\s+/g;
    let col = 0, m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      const tok = m[0];
      if (/\S/.test(tok)) {
        c.fillStyle = k === 2 ? ASH : PRINT;
        c.font = font(KEYWORDS.has(tok) ? MONOB : MONOM, size); c.fillText(tok, x0 + col * adv, y);
      }
      col += tok.length;
    }
  }

  /** "reads one item from a list": three cells, the pointer slides to cell 1 and the item is picked (a diagram of ours: the label says so) */
  private listDiagram(c: C, t: number) {
    const T = this.tm.T;
    const cw = 96, ch = 84, x0 = 272, top = 62;
    c.fillStyle = GRAPH; c.font = font(MONOM, 30); c.fillText('LIST', M, top + 34); c.fillText('ILLUSTRATION', M, top + 70);
    const u = ease.inOutCubic(clamp((t - T.listPtr0!) / Math.max(0.15, T.listPtr1! - T.listPtr0!)));
    const picked = t >= T.listPtr1!;
    for (let i = 0; i < 3; i++) {
      const x = x0 + (cw + 8) * i, sel = i === 1 && picked;
      c.fillStyle = sel ? PRINT : 'rgba(21,22,26,0.07)'; c.fillRect(x, top, cw, ch);
      c.strokeStyle = PRINT; c.lineWidth = 4; c.strokeRect(x, top, cw, ch);
      c.fillStyle = sel ? BONE : PRINT; c.font = font(MONOB, 48); c.textAlign = 'center'; c.fillText('abc'[i]!, x + cw / 2, top + ch / 2 + 17);
      c.fillStyle = GRAPH; c.font = font(MONOM, 32); c.fillText(String(i), x + cw / 2, top + ch + 40); c.textAlign = 'left';
    }
    this.pin(c, lerp(x0 + cw / 2, x0 + (cw + 8) + cw / 2, u), '1', picked ? RED : GRAPH, 2, top);
    if (picked) {
      c.save(); c.globalAlpha *= clamp((t - T.listPtr1!) / 0.12);
      c.fillStyle = BLOOD; c.font = font(MONOB, 34); c.textAlign = 'right'; c.fillText('ONE ITEM', W - M, top + ch / 2 + 12); c.textAlign = 'left';
      c.restore();
    }
  }
  /** the contract (grey) of Vec::at, for the LOOK ticket */
  private reqL(c: C) {
    c.fillStyle = GRAPH; c.font = font(MONOM, 30); c.fillText(REQ, M, 48);
  }
  /** the body of Vec::at, large: this is the line that has no bounds check */
  private bodyL(c: C) {
    c.fillStyle = PRINT;
    BODY.forEach((s, i) => {
      const re = /\S+|\s+/g, adv = BODY_SIZE * 0.6;
      let col = 0, m: RegExpExecArray | null;
      while ((m = re.exec(s))) {
        const tok = m[0];
        if (/\S/.test(tok)) { c.font = font(KEYWORDS.has(tok) ? MONOB : MONOM, BODY_SIZE); c.fillText(tok, BODY_X + col * adv, 56 + i * BODY_LH); }
        col += tok.length;
      }
    });
  }

  private checkLine(c: C) {
    c.fillStyle = GRAPH; c.font = font(MONOM, 30); c.fillText('RUN-TIME CHECK', M, 34);
    c.fillStyle = PRINT; c.font = font(MONOB, 38); c.fillText('if index >= len { panic }', M, 72);
  }
  private reqLine(c: C) {
    c.fillStyle = GRAPH; c.font = font(MONOM, 30); c.fillText('PROOF NEEDED', M, 34);
    c.fillStyle = PRINT; c.font = font(MONOB, REQ_SIZE); c.textAlign = 'center'; c.fillText(REQ, W / 2, 72); c.textAlign = 'left';
  }

  /** the one input of both panels: the list [a, b, c] and the call v.at(7) */
  private input(c: C, idx: string) {
    c.font = font(MONOM, 30); c.fillStyle = GRAPH;
    c.fillText('LIST', M, 46); c.fillText('CALL', M, 98);
    c.font = font(MONOB, 44); c.fillStyle = PRINT;
    c.fillText('v = [ a, b, c ]', M + 112, 46);
    c.fillText('v.at(', M + 112, 98);
    const w0 = measure('v.at(', MONOB, 44);
    c.fillStyle = RED; c.fillText(idx, M + 112 + w0, 98);
    c.fillStyle = PRINT; c.fillText(')', M + 112 + w0 + measure(idx, MONOB, 44), 98);
    c.font = font(MONOM, 30); c.fillStyle = GRAPH; c.textAlign = 'right';
    c.fillText('INDEX 7 · LIST OF 3', W - M, 98);
    c.textAlign = 'left';
  }

  // ------------------------------------------------------------------ the intuition animation: a ruler of cells and an index pointer
  /** kind C: BEFORE (no check: the pointer runs off the end of the list), D: AFTER (the proof zone and the gate), A: the answer (index 2, proved) */
  private ruler(c: C, t: number, kind: 'C' | 'D' | 'A') {
    const T = this.tm.T;
    const top = RTOP, ch = RCH, pinY = 6;
    let shx = 0;
    if (kind === 'C') shx = 7 * ring(t, T.crash!, 0.07, 46);
    if (kind === 'D') shx = 4 * ring(t, T.gateHit!, 0.06, 50);
    c.save(); c.translate(shx, 0);
    // the rail the pointer rides on
    c.strokeStyle = ASH; c.lineWidth = 2; c.setLineDash([3, 6]); c.beginPath(); c.moveTo(24, pinY + 24); c.lineTo(774, pinY + 24); c.stroke(); c.setLineDash([]);
    // the cells
    for (let i = 0; i < 8; i++) {
      const x = RX0 + RCW * i;
      if (i < 3) {
        c.fillStyle = 'rgba(21,22,26,0.07)'; c.fillRect(x, top, RCW, ch);
        c.strokeStyle = PRINT; c.lineWidth = 4; c.strokeRect(x, top, RCW, ch);
        c.fillStyle = PRINT; c.font = font(MONOB, 44); c.textAlign = 'center';
        c.fillText('abc'[i]!, x + RCW / 2, top + ch / 2 + 15); c.textAlign = 'left';
      } else {
        c.save(); c.beginPath(); c.rect(x, top, RCW, ch); c.clip();
        c.strokeStyle = 'rgba(90,93,96,0.55)'; c.lineWidth = 2; c.beginPath();
        for (let d = -ch; d < RCW; d += 13) { c.moveTo(x + d, top + ch); c.lineTo(x + d + ch, top); }
        c.stroke(); c.restore();
        c.strokeStyle = GRAPH; c.lineWidth = 2; c.setLineDash([7, 6]); c.strokeRect(x + 1, top + 1, RCW - 2, ch - 2); c.setLineDash([]);
      }
    }
    // BEFORE: the crash flashes cell 7 and then the cell and the '!' keep pulsing on the beat
    let flagShake = 0;
    if (kind === 'C') {
      const f = decay(t, T.crash!, 0.16);
      if (f > 0.02) { c.fillStyle = `rgba(229,57,43,${0.8 * f})`; c.fillRect(RX0 + RCW * 7, top, RCW, ch); }
      if (t >= T.crash!) {
        const beat = 0.55 + 0.45 * Math.abs(Math.cos(Math.PI * (t - T.crash!) / 0.4));
        c.save(); c.globalAlpha *= beat;
        c.fillStyle = 'rgba(229,57,43,0.3)'; c.fillRect(RX0 + RCW * 7, top, RCW, ch);
        c.fillStyle = RED; c.font = font(HEAVYN, 76); c.textAlign = 'center'; c.fillText('!', rcx(7), top + ch / 2 + 28); c.textAlign = 'left';
        c.restore();
        flagShake = 7 * ring(t, T.crash!, 0.16, 38);
      }
    }
    // the numbers under the cells
    const ny = top + ch + 34;
    c.textAlign = 'center';
    for (let i = 0; i < 8; i++) {
      const seven = i === 7;
      c.fillStyle = seven ? BLOOD : GRAPH; c.font = font(seven ? MONOB : MONOM, 32);
      c.fillText(String(i), rcx(i), ny);
    }
    c.textAlign = 'left';
    const by = ny + 16;
    if (kind === 'C') {
      this.bracket(c, RX0, RX0 + RCW * 3, by, GRAPH, 'LIST OF 3', 30);
      // the pointer waits at the left, then runs to cell 7, past the end of the list
      const u = ease.inOutQuad(clamp((t - (T.ptrC1! - 0.85)) / 0.85));
      this.pin(c, lerp(PIN0, rcx(7), u) + flagShake, '7', RED, pinY, top);
    } else if (kind === 'D') {
      this.afterRuler(c, t, top, ch, by);
    } else {
      this.bracket(c, RX0, RX0 + RCW * 3, by, GREEN, 'index < 3', 30, true);
      this.gate(c, GX, top, ch, GREEN, GATE_DROP);
      const land = clamp((t - T.ptr2!) / 0.16), ok = t >= T.tick2!;
      this.pin(c, lerp(PIN0, rcx(2), ease.outCubic(land)), '2', ok ? GREEN : GRAPH, pinY, top);
      if (ok) this.tick(c, RX0 + RCW * 3 - 24, top + 24, 14, GREEN, clamp((t - T.tick2!) / 0.12));
    }
    c.restore();
  }

  /** the gate in front of the list: a bar that stands across the rail; `drop` lowers it into its slot (open) */
  private gate(c: C, x: number, top: number, ch: number, col: string, drop: number, shake = 0) {
    c.fillStyle = col;
    c.fillRect(x - 17 + shake, top - 12 + drop, 34, ch + 24); c.fillRect(x - 36 + shake, top - 26 + drop, 72, 16);
    c.fillStyle = ASH; c.fillRect(x - 36, top + ch + 14, 72, 5);               // the slot the gate drops into
  }

  /** the AFTER ruler: the proof zone (green), the gate in front of the list, the pointer stepping 0, 1, 2 through it (a tick each) and the pointer 7 stopped by it */
  private afterRuler(c: C, t: number, top: number, ch: number, by: number) {
    const T = this.tm.T;
    const z = ease.outCubic(clamp((t - T.zone!) / 0.32));
    this.bracket(c, RX0, RX0 + RCW * 3 * z + 0.01, by, GREEN, 'index < 3', 30, true, z);
    const sp = T.tickSp!, tgate = T.gateHit!;
    const tk = [T.tick0!, T.tick0! + sp, T.tick0! + 2 * sp], mv = [0.24, 0.18, 0.18];
    // the gate: dark and shut, green and dropped away for a proven index, red and shaking when it stops the 7
    let open = 0;
    for (let k = 0; k < 3; k++) open = Math.max(open, clamp((t - (tk[k]! - mv[k]! - 0.04)) / 0.05) * clamp((tk[k]! + 0.1 - t) / 0.08));
    const blocked = t >= tgate;
    const shake = blocked ? 8 * ring(t, tgate, 0.07, 50) : 0;
    this.gate(c, GX, top, ch, blocked ? RED : open > 0.1 ? GREEN : PRINT, open * GATE_DROP, shake);
    // pointer A: 0, 1, 2, each steps in, passes the gate and ticks
    const a0 = tk[0]! - mv[0]! - 0.3, aOut = tk[2]! + 0.2;
    if (t >= a0 && t < aOut + 0.16) {
      let k = 0; for (let j = 0; j < 3; j++) if (t >= tk[j]! - mv[j]!) k = j;
      const from = k === 0 ? PIN0 : rcx(k - 1), u = ease.outCubic(clamp((t - (tk[k]! - mv[k]!)) / mv[k]!));
      const arrived = t >= tk[k]!;
      c.save(); c.globalAlpha *= clamp((t - a0) / 0.15) * (1 - clamp((t - aOut) / 0.16));
      this.pin(c, t < tk[0]! - mv[0]! ? PIN0 : lerp(from, rcx(k), u), t < tk[0]! - mv[0]! ? '0' : String(k), arrived ? GREEN : GRAPH, 6, top);
      c.restore();
    }
    for (let k = 0; k < 3; k++) if (t >= tk[k]!) this.tick(c, RX0 + RCW * (k + 1) - 24, top + 24, 14, GREEN, clamp((t - tk[k]!) / 0.12));
    // pointer B: 7 runs at the gate and is stopped
    const s0 = Math.max(tgate - 0.6, tk[2]! + 0.1);
    if (t >= s0 - 0.12) {
      const stop = GX - 48, a = ease.inQuad(clamp((t - s0) / Math.max(0.2, tgate - s0)));
      let px = lerp(PIN0 - 30, stop, a);
      if (blocked) px = stop - 24 * Math.abs(ring(t, tgate, 0.09, 16));
      c.save(); c.globalAlpha *= clamp((t - (s0 - 0.12)) / 0.1);
      this.pin(c, Math.max(px, 46), '7', RED, 6, top);
      c.restore();
    }
    // the gate's own label (left of the gate): what it is before it acts, NO PROOF after it has stopped the 7; a halo in the paper's colour keeps it readable over the bar when the gate drops
    c.save(); c.textAlign = 'center'; c.lineJoin = 'round';
    const lab = (s: string, y: number) => { c.strokeStyle = BONE; c.lineWidth = 8; c.strokeText(s, 80, y); c.fillText(s, 80, y); };
    if (blocked) {
      c.globalAlpha *= clamp((t - tgate) / 0.06);
      c.fillStyle = BLOOD; c.font = font(MONOB, 34); lab('NO', top + ch + 56); lab('PROOF', top + ch + 92);
    } else {
      c.globalAlpha *= clamp((t - T.zone!) / 0.2);
      c.fillStyle = GRAPH; c.font = font(MONOM, 30); lab('PROOF', top + ch + 54); lab('GATE', top + ch + 88);
    }
    c.restore();
  }

  /** the index pointer: a flag on the rail above the cells with a pin that points down at the cell */
  private pin(c: C, x: number, label: string, col: string, y: number, top: number, sc = 1) {
    const w = 64 * sc, h = 46 * sc;
    c.save(); c.translate(x, y);
    c.fillStyle = col; rr(c, -w / 2, 0, w, h, 9); c.fill();
    c.beginPath(); c.moveTo(-13 * sc, h - 1); c.lineTo(13 * sc, h - 1); c.lineTo(0, top - y - 2); c.closePath(); c.fill();
    c.fillStyle = BONE; c.font = font(MONOB, 34 * sc); c.textAlign = 'center'; c.fillText(label, 0, h * 0.76); c.textAlign = 'left';
    c.restore();
  }
  private tick(c: C, x: number, y: number, r: number, col: string, k = 1) {
    if (k <= 0) return;
    c.save(); c.strokeStyle = col; c.lineWidth = 7.5; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x - r, y); c.lineTo(x - r * 0.3, y + r * 0.75 * Math.min(1, k * 2));
    if (k > 0.5) c.lineTo(x - r * 0.3 + r * 1.3 * (k - 0.5) * 2, y + r * 0.75 - r * 1.45 * (k - 0.5) * 2);
    c.stroke(); c.restore();
  }
  private bracket(c: C, xa: number, xb: number, y: number, col: string, label: string, size: number, bold = false, k = 1) {
    if (xb - xa < 1) return;
    c.save(); c.strokeStyle = col; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(xa + 2, y - 10); c.lineTo(xa + 2, y); c.lineTo(xb - 2, y); c.lineTo(xb - 2, y - 10); c.stroke();
    c.fillStyle = col; c.font = font(bold ? MONOB : MONOM, size); c.textAlign = 'center'; c.globalAlpha *= clamp(k * 1.5);
    c.fillText(label, (xa + xb) / 2, y + size + 6); c.textAlign = 'left';
    c.restore();
  }

  /** the crash message, typed by character from the crash on (one key every 14 ms) */
  private panic(c: C, t: number) {
    const T = this.tm.T;
    const lines = ["thread 'main' panicked:", 'index out of bounds:', 'the len is 3 but the index is 7'];
    let left = Math.max(0, Math.floor((t - T.panicType0!) / 0.014) + (t >= T.panicType0! ? 1 : 0));
    c.fillStyle = BLOOD; c.font = font(MONOB, 34);
    lines.forEach((s, i) => {
      const m = Math.min(left, s.length); left -= m;
      if (m > 0) c.fillText(s.slice(0, m), M, 34 + 42 * i);
    });
  }
  private goal(c: C) {
    c.font = font(MONOM, 30); c.fillStyle = GRAPH; c.fillText('goal', M, 62);
    c.font = font(MONOB, 76); c.fillStyle = RED; c.fillText('7 < 3', M + 100, 82);
    c.font = font(MONOB, 30); c.fillStyle = BLOOD; c.fillText('cannot be proved.', M + 364, 62);
  }

  // ------------------------------------------------------------------ the proof beat: licence, who, stars, created
  private heroName(c: C) {
    c.fillStyle = GRAPH; c.font = font(MONOM, 30); c.fillText('THE LANGUAGE', M, 44);
    c.fillStyle = PRINT; c.font = font(HEAVY, 128); c.letterSpacing = '8px'; c.fillText('RATTLE', M - 2, 172); c.letterSpacing = '0px';
  }
  private repoLine(c: C) {
    c.font = font(MONOM, 30); c.fillStyle = GRAPH; c.fillText('REPO', M, 52);
    c.font = font(MONOB, 38); c.fillStyle = PRINT; c.textAlign = 'right'; c.fillText('anthropics/rattle', W - M, 52); c.textAlign = 'left';
    c.fillStyle = ASH; const x1 = M + measure('REPO', MONOM, 30) + 14, wv = measure('anthropics/rattle', MONOB, 38);
    for (let x = x1; x < W - M - wv - 14; x += 11) c.fillRect(x, 47, 3, 3);
  }
  private licence(c: C) {
    c.fillStyle = GRAPH; c.font = font(MONOM, 30); c.fillText('LICENCE', M, 38);
    c.fillStyle = PRINT; c.font = font(HEAVYN, fit('Apache-2.0', HEAVYN, 140, 600)); c.textAlign = 'center'; c.fillText('Apache-2.0', W / 2, 172); c.textAlign = 'left';
  }
  private freeBar(c: C) {
    c.fillStyle = PRINT; c.fillRect(M, 6, W - 2 * M, 62);
    c.fillStyle = BONE; c.font = font(MONOB, 38); c.letterSpacing = '5px'; c.textAlign = 'center'; c.fillText('FREE · OPEN SOURCE', W / 2 + 2, 49);
    c.letterSpacing = '0px'; c.textAlign = 'left';
  }
  private heroWho(c: C) {
    c.fillStyle = GRAPH; c.font = font(MONOM, 30); c.fillText('FROM', M, 44);
    c.fillStyle = PRINT; c.font = font(HEAVY, fit('ANTHROPIC', HEAVY, 124, 650)); c.letterSpacing = '2px'; c.textAlign = 'center'; c.fillText('ANTHROPIC', W / 2 + 1, 150);
    c.letterSpacing = '0px'; c.textAlign = 'left';
  }
  private whoSub(c: C, t: number) {
    c.fillStyle = PRINT; c.font = font(MONOB, 60); c.fillText('RESEARCH PREVIEW', M, 66);
    const T = this.tm.T;
    markerLine(c, M, M + measure('RESEARCH PREVIEW', MONOB, 60), 86, ease.outQuad(clamp((t - T.underBy0!) / Math.max(0.3, T.underBy1! - T.underBy0!))), 4, RED, 7);
  }
  private starsHero(c: C, t: number) {
    const T = this.tm.T;
    star(c, M + 36, 40, 28, RED);
    c.fillStyle = GRAPH; c.font = font(MONOB, 36); c.letterSpacing = '4px'; c.fillText('GITHUB STARS', M + 84, 54); c.letterSpacing = '0px';
    const u = ease.outCubic(clamp((t - T.starsUp0!) / Math.max(0.2, T.starsUp1! - T.starsUp0!)));
    const s = Math.round(23563 * u).toLocaleString('en-US');
    const pop = t > T.starsUp1! ? 1 + 0.06 * decay(t, T.starsUp1!, 0.1) : 1;       // a small hit when the count lands
    c.save(); c.translate(W / 2, 236); c.scale(pop, pop);
    c.fillStyle = PRINT; c.font = font(HEAVYN, fit('23,563', HEAVYN, 200, 600)); c.textAlign = 'center'; c.fillText(s, 0, 0); c.textAlign = 'left';
    c.restore();
  }
  private starsSub(c: C) {
    c.fillStyle = GRAPH; c.font = font(MONOM, 32); c.textAlign = 'center'; c.fillText('THE COUNT AT 13:01 UTC', W / 2, 52); c.textAlign = 'left';
  }
  private dates(c: C) {
    c.fillStyle = PRINT; c.font = font(MONOB, 46); c.fillText('17 DEC 2026', M, 62); c.textAlign = 'right'; c.fillText('20 DEC 2026', W - M, 62); c.textAlign = 'left';
    c.fillStyle = GRAPH; c.font = font(MONOM, 30); c.fillText('CREATED', M, 106); c.textAlign = 'right'; c.fillText('STARS COUNTED', W - M, 106); c.textAlign = 'left';
  }
  /** four calendar days, 17 to 20 Dec: the repo was created on the 17th at 15:10 UTC and the stars were counted on the 20th at 13:01 UTC (a marker bar between the two moments) */
  private calendar(c: C, t: number) {
    const T = this.tm.T;
    const cw = 160, gap = 16, x0 = (W - (4 * cw + 3 * gap)) / 2, top = 34, ch = 120;
    for (let i = 0; i < 4; i++) {
      const x = x0 + (cw + gap) * i, end = i === 0 || i === 3;
      c.fillStyle = end ? PRINT : 'rgba(21,22,26,0.07)'; c.fillRect(x, top, cw, ch);
      c.strokeStyle = PRINT; c.lineWidth = 4; c.strokeRect(x, top, cw, ch);
      c.fillStyle = end ? BONE : PRINT; c.font = font(HEAVYN, 84); c.textAlign = 'center'; c.fillText(String(17 + i), x + cw / 2, top + ch / 2 + 30); c.textAlign = 'left';
    }
    const xa = x0 + cw * (15.17 / 24), xb = x0 + (cw + gap) * 3 + cw * (13.02 / 24);
    const k = ease.inOutCubic(clamp((t - T.span0!) / Math.max(0.2, T.span1! - T.span0!)));
    if (k > 0) {
      c.fillStyle = RED; c.beginPath(); c.arc(xa, top + ch + 26, 11, 0, TAU); c.fill();
      markerLine(c, xa, lerp(xa, xb, k), top + ch + 26, 1, 6, RED, 10);
      if (k > 0.98) { c.beginPath(); c.arc(xb, top + ch + 26, 11, 0, TAU); c.fill(); }
      if (k > 0.55) {
        // the span in words, set on the bar like a dimension line: the repo was created 2 days 21 hours before the stars were counted
        const mid = (xa + xb) / 2, wl = measure('2 D 21 H', MONOB, 32) + 28;
        c.save(); c.globalAlpha *= clamp((k - 0.55) / 0.25);
        c.fillStyle = BONE; rr(c, mid - wl / 2, top + ch + 26 - 23, wl, 46, 9); c.fill();
        c.fillStyle = BLOOD; c.font = font(MONOB, 32); c.textAlign = 'center'; c.fillText('2 D 21 H', mid, top + ch + 26 + 11); c.textAlign = 'left';
        c.restore();
      }
    }
  }
  private under(c: C, t: number) {
    const T = this.tm.T;
    const k = clamp((t - (T.span1! - 0.2)) / 0.14);
    if (k <= 0) return;
    c.save(); c.globalAlpha *= k;
    c.fillStyle = RED; c.font = font(HEAVY, 84); c.textAlign = 'center'; c.fillText('UNDER 3 DAYS', W / 2, 88); c.textAlign = 'left';
    c.restore();
  }

  private catchLine(c: C, s: string) {
    c.font = font(MONOB, 62); c.fillStyle = PRINT; c.fillText(s, CATCH_X, 78);
  }

  private ansLine(c: C, label: string, t: number, proved: boolean) {
    const T = this.tm.T;
    c.font = font(MONOM, 30); c.fillStyle = GRAPH; c.fillText(label, M, 42);
    c.font = font(MONOB, 48); c.fillStyle = PRINT;
    if (!proved) {
      c.fillText('v.at(', M + 120, 46); const w0 = measure('v.at(', MONOB, 48);
      c.fillStyle = GREEN; c.fillText('2', M + 120 + w0, 46); c.fillStyle = PRINT; c.fillText(')', M + 120 + w0 + measure('2', MONOB, 48), 46);
    } else {
      c.fillText('2 < 3', M + 120, 46);
      if (t >= T.tick2!) {
        const k = clamp((t - T.tick2!) / 0.2), wp = measure('PROVED', MONOB, 40);
        c.fillStyle = GREEN; c.font = font(MONOB, 40); c.globalAlpha *= clamp(k * 2);
        c.fillText('PROVED', W - M - wp - 4, 44);
        this.tick(c, W - M - wp - 44, 28, 15, GREEN, k);
      }
    }
  }
  private totals(c: C) {
    const line = (yb: number, label: string, val: string, col: string) => {
      c.font = font(MONOB, 34); c.fillStyle = PRINT; c.fillText(label, M, yb - 8);
      const x1 = M + measure(label, MONOB, 34) + 14;
      c.fillStyle = ASH; for (let x = x1; x < W - M - 62; x += 11) c.fillRect(x, yb - 12, 3, 3);
      c.font = font(HEAVYN, 80); c.fillStyle = col; c.textAlign = 'right'; c.fillText(val, W - M, yb); c.textAlign = 'left';
    };
    line(60, 'RUN-TIME BOUNDS CHECKS', '0', GREEN);
    line(130, 'PROOFS FROM THE CALLER', '1', PRINT);
  }
  private foot(c: C) {
    c.fillStyle = PRINT; c.font = font(MONOB, 30); c.textAlign = 'center'; c.letterSpacing = '8px';
    c.fillText('THANK YOU', W / 2 + 4, 34); c.letterSpacing = '0px'; c.textAlign = 'left';
    const bw = barcodeWidth('RATTLE', 3.4);
    barcode(c, 'RATTLE', (W - bw) / 2, 44, 30, 3.4, PRINT);
  }

  // ------------------------------------------------------------------ over the rows: stamps and marker, in paper space
  private overlays(c: C, t: number, k: number) {
    const T = this.tm.T, B = this.tm.byId;
    const own = (id: string) => { const r = B[id]; return r && r.k === k ? r : undefined; };
    const stamp = (key: string, cx: number, cy: number, rot: number, t0: number) => {
      const age = t - t0;
      if (age < 0) return;
      const img = this.stamps[key]!, w = img.width / 2, h = img.height / 2;
      const kk = clamp(age / 0.11);
      let s = 1 + 0.55 * Math.pow(1 - kk, 2);
      if (age > 0.11) s *= 1 - 0.035 * decay(t, t0 + 0.11, 0.07);
      c.save(); c.translate(cx, cy); c.rotate(rot + 0.06 * (1 - kk)); c.scale(s, s);
      c.globalAlpha = clamp(age / 0.05) * 0.93;
      c.drawImage(img, -w / 2, -h / 2, w, h);
      if (age > 0.11 && age < 0.45) { c.globalAlpha = 0.2 * (1 - (age - 0.11) / 0.34); c.scale(1.035, 1.035); c.drawImage(img, -w / 2, -h / 2, w, h); }
      c.restore();
    };
    let r: Row | undefined;
    if ((r = own('counter'))) stamp('moved', 238, r.y + 300, -0.12, T.moved!);
    // LOOK: a red marker box round the body and "no bounds check" written under it in marker
    if ((r = own('bodyL')) && t >= T.lookBr0!) {
      const bw = 15 * BODY_SIZE * 0.6;
      markerRing(c, BODY_X + bw / 2 + 12, r.y + 166, bw / 2 + 40, 164, ease.inOutQuad(clamp((t - T.lookBr0!) / Math.max(0.2, T.lookBr1! - T.lookBr0!))), 3, RED, 8, 4);
    }
    if ((r = own('noteL')) && this.note && t >= T.noCheck0!) {
      const len = this.note.total * ease.outQuad(clamp((t - T.noCheck0!) / Math.max(0.3, T.noCheck1! - T.noCheck0!)));
      c.save(); c.translate((W - this.note.width) / 2, r.y + 124); c.strokeStyle = RED; c.lineWidth = 8; c.lineCap = 'round'; c.lineJoin = 'round';
      drawStrokeText(c, this.note, len); c.restore();
    }
    if ((r = own('panic'))) stamp('crash', 440, r.y + 194, 0.02, T.crash!);
    if ((r = own('reqD')) && t >= T.ringReq!) markerRing(c, W / 2, r.y + 66, measure(REQ, MONOB, REQ_SIZE) / 2 + 22, 26, ease.inOutQuad(clamp((t - T.ringReq!) / 0.55)), 11, RED, 7, 3);
    if ((r = own('goal'))) stamp('refused', 400, r.y + 140, -0.035, T.refused!);
    if ((r = own('projLic')) && t >= T.ringLic!) {
      const wv = measure('Apache-2.0', HEAVYN, fit('Apache-2.0', HEAVYN, 140, 600));
      markerRing(c, W / 2, r.y + 124, wv / 2 + 26, 74, ease.inOutQuad(clamp((t - T.ringLic!) / 0.7)), 21, RED, 8, 3);
    }
    if ((r = own('starsHero')) && t >= T.ringStars!) {
      const wv = measure('23,563', HEAVYN, fit('23,563', HEAVYN, 200, 600));
      markerRing(c, W / 2, r.y + 160, wv / 2 + 26, 92, ease.inOutQuad(clamp((t - T.ringStars!) / 0.5)), 5, RED, 8, 3);
    }
    if ((r = own('c3b')) && t >= T.boxProd!) {
      const wP = measure('PRODUCTION.', MONOB, 62);
      markerRing(c, CATCH_X + wP / 2, r.y + 54, wP / 2 + 30, 54, ease.inOutQuad(clamp((t - T.boxProd!) / 0.45)), 8, RED, 8, 3);
    }
    if ((r = own('seal'))) stamp('proof', 410, r.y + 66, -0.07, T.proof!);
  }
}
