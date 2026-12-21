// Captions and the caption slab of the Magnitude Short: the lower ~40 % of the frame is a black slab (the paper's reverse-type band). Word-by-word chunks of one to four words in
// heavy caps (kit _caps.ts does the timing), the KEYWORD of each chunk on a highlighter pill (swiped in from the left, as if drawn with a marker), the rest in cream; the next chunk
// replaces the old one. A small badge above the captions names the project (MAGNITUDE, licence, stars as of the date).
import { makeChunks, type CapChunk } from '@kit/_caps';
import type { Line } from '@engine/lyrics';
import { HEAD2, MONOM, INK, CREAM, YEL, RED, ORANGE, PANEL_H, FW, FH, SCX, CAP_Y, CAP_SIZE, CAP_MAXW, clamp, ease, measure, rr } from '@ep/look';
import { paperTex, capH, ink } from '@ep/art';

/** words per chunk for each script line (the sum is the line's word count) and the keyword of every chunk in order */
export const CAP_PLAN: number[][] = [[3, 2, 3, 2], [2, 3, 2], [2, 1, 2, 2, 2], [3, 3, 4, 2, 2, 3, 2, 4], [3, 2, 2, 4], [2, 2, 2, 4, 3], [3, 3]];
export const CAP_KEYS: string[] = [
  '44', 'model', '12', 'card',
  'big', 'card', 'here',
  'magnitude', 'free', 'open', '23000', 'stars',
  'project', '5', 'model', 'wakes', 'token', 'rest', 'ram', 'ssd',
  'benchmark', '77', 'second', 'rtx',
  'catch', 'those', 'their', 'slow', 'words',
  'you', 'yours',
];
/** the pill colour of each keyword (same order): y = highlighter, r = alarm red, o = orange (the moving number) */
const CAP_CLS: ('y' | 'r' | 'o')[] = [
  'o', 'y', 'o', 'y',
  'y', 'r', 'y',
  'y', 'y', 'y', 'y', 'y',
  'y', 'y', 'y', 'y', 'y', 'y', 'y', 'y',
  'y', 'o', 'y', 'y',
  'r', 'y', 'y', 'r', 'r',
  'y', 'y',
];
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const FAM = HEAD2;
const TRACK = 1.5;

interface Cap { ch: CapChunk; kw: number; cls: 'y' | 'r' | 'o'; dy?: number }

/** the keyword pill is rotated about the top edge of the canvas, which moves it ~18 px to the right: a pill on the LAST word of a chunk must still end before x 900 (the action rail of the phone starts at ~924) */
const PILL_SHIFT = 18, RIGHT_MAX = 896;
/** the chunks (by index) whose pill on the last word is fitted to RIGHT_MAX: 'GRAPHICS CARD.' 3.1-4.1 s, 'WHAT WOULD YOU' 26.5-26.9 s, 'RUN ON YOURS?' 26.9-28.5 s (7 more chunks end at x 902-937: see the report) */
const FIT_PILLS = new Set([3, 29, 30]);

export class Caps {
  chunks: Cap[];
  constructor(lines: Line[], to: number) {
    const raw = makeChunks(lines, to, { fam: FAM, size: CAP_SIZE, maxW: CAP_MAXW, maxWords: 4, upper: true, plan: CAP_PLAN, gap: 30, tracking: TRACK, hold: 0.28 });
    this.chunks = raw.map((ch, i) => {
      const want = key(CAP_KEYS[i] ?? '');
      let kw = ch.words.findIndex((w) => key(w.w) === want);
      if (kw < 0) { kw = 0; ch.texts.forEach((s, j) => { if (s.length > ch.texts[kw]!.length) kw = j; }); }
      return { ch, kw, cls: CAP_CLS[i] ?? 'y' };
    });
    // a pill on the last word sticks out by its padding (+ the rotation shift): these chunks (all inside the re-render window of round 2; the others that end right of x 896 are listed in
    // SHORT-REPORT 0c) are shrunk until the pill ends at x 896 (all the measures of a chunk scale together)
    this.chunks.forEach((s, i) => {
      const ch = s.ch;
      if (!FIT_PILLS.has(i) || s.kw !== ch.words.length - 1) return;
      const right = SCX + ch.width / 2 + ch.size * 0.2 + PILL_SHIFT;
      if (right <= RIGHT_MAX) return;
      const k = (RIGHT_MAX - SCX - PILL_SHIFT) / (ch.width / 2 + ch.size * 0.2);
      ch.size *= k; ch.width *= k; ch.xs = ch.xs.map((x) => x * k); ch.ws = ch.ws.map((w) => w * k);
    });
    // the outro: the voice ends at 27.75 s and the slab would stay empty to the end; it points to the full video instead (two lines: the keyword pill on the first), gone before the last frame
    let outro2: Cap | null = null;
    {
      const t1 = to - 0.72, t0 = t1 - 1.3;                       // the question is erased at t1 (the loop's first row is typed after it)
      const build = (texts: string[], size: number, start: number, step: number): CapChunk => {
        const k = size / CAP_SIZE, gap = 30 * k, ws = texts.map((s) => measure(s, FAM, CAP_SIZE, TRACK) * k), xs: number[] = [];
        let x = 0;
        ws.forEach((w) => { xs.push(x); x += w + gap; });
        const words = texts.map((s, i) => ({ w: s, start: start + step * i, end: start + step * i + 0.2, line: 99, index: i, gi: 999 + i }));
        return { words, texts, xs, ws, width: x - gap, start, end: t1, size };
      };
      const widthAt108 = (texts: string[]) => texts.reduce((a, s) => a + measure(s, FAM, CAP_SIZE, TRACK), 0) + 30 * (texts.length - 1);
      const l1 = ['FULL BREAKDOWN:'], l2 = ['LINK', 'IN', 'THE', 'DESCRIPTION'];
      const s1 = Math.min(CAP_SIZE, (RIGHT_MAX - SCX - PILL_SHIFT) / (widthAt108(l1) / (2 * CAP_SIZE) + 0.2));
      const s2 = Math.min(CAP_SIZE * 0.6, (CAP_SIZE * 2 * (RIGHT_MAX - SCX)) / widthAt108(l2));
      this.chunks.push({ ch: build(l1, s1, t0, 0), kw: 0, cls: 'y', dy: -120 });
      outro2 = { ch: build(l2, s2, t0 + 0.16, 0.06), kw: -1, cls: 'y', dy: -32 };   // both lines sit above y 1497 (the Shorts title / channel overlay starts there); the badge steps aside (slab())
    }
    // a chunk hands over to the next one at the instant the next starts when they follow each other closely
    this.chunks.forEach((s, i) => {
      const n = this.chunks[i + 1];
      if (n && n.ch.start - 0.05 - s.ch.end < 0.3) s.ch.end = n.ch.start - 0.051;
    });
    if (outro2) this.chunks.push(outro2);                        // (the second line of the outro does not shorten the first)
  }

  /** the slab: black paper, the red rule at the top, the badge */
  slab(c: CanvasRenderingContext2D, t: number) {
    c.save();
    c.drawImage(paperTex(FW, FH - PANEL_H, INK, 11, true), 0, PANEL_H);
    c.fillStyle = RED; c.fillRect(0, PANEL_H, FW, 10);
    c.fillStyle = CREAM; c.globalAlpha = 0.9; c.fillRect(0, PANEL_H + 10, FW, 2.5); c.globalAlpha = 1;
    // the badge: name, licence, stars with their date; it steps aside for the two-line outro (28.25-29.71 s) and is back well before the last frame (the loop)
    c.globalAlpha = 1 - clamp((t - 28.25) / 0.12) * (1 - clamp((t - 29.59) / 0.12));
    const bx = 52, by = PANEL_H + 38, bw = 520, bh = 96;
    c.fillStyle = 'rgba(243,236,220,0.08)'; rr(c, bx, by, bw, bh, 10); c.fill();
    c.strokeStyle = 'rgba(243,236,220,0.5)'; c.lineWidth = 2; rr(c, bx + 1, by + 1, bw - 2, bh - 2, 10); c.stroke();
    c.fillStyle = RED; rr(c, bx, by, 10, bh, [10, 0, 0, 10]); c.fill();
    ink(c, 'MAGNITUDE', bx + 28, by + 41, 38, HEAD2, CREAM, { track: 2 });
    const w1 = measure('MAGNITUDE', HEAD2, 38, 2);
    ink(c, 'Apache-2.0', bx + 28 + w1 + 22, by + 40, 30, MONOM, YEL);
    ink(c, '23k stars as of 21 Dec 2026', bx + 28, by + 80, 28, MONOM, CREAM, { a: 0.88 });
    c.restore();
  }
}

/** the captions: the active chunk(s) at time t, centred on x 482 with the baseline at CAP_Y */
export function drawChunks(c: CanvasRenderingContext2D, caps: Caps, t: number) {
  for (const cap of caps.chunks) {
    const ch = cap.ch;
    if (t < ch.start - 0.04 || t > ch.end) continue;
    const a = clamp((t - ch.start + 0.04) / 0.05) * clamp((ch.end - t) / 0.04);
    const rise = (1 - ease.outCubic(clamp((t - ch.start + 0.04) / 0.14))) * 22;
    const x0 = SCX - ch.width / 2, y = CAP_Y + (cap.dy ?? 0) + rise, size = ch.size, ch0 = capH(FAM, size);
    for (let i = 0; i < ch.words.length; i++) {
      const w = ch.words[i]!, age = t - w.start;
      if (age < -0.03) continue;
      const wx = x0 + ch.xs[i]!, ww = ch.ws[i]!;
      const isKw = i === cap.kw;
      c.save();
      c.globalAlpha = a * clamp((age + 0.03) / 0.05);
      const pop = age < 0.14 ? 1 + 0.085 * (1 - clamp((age + 0.03) / 0.17)) : 1;
      c.translate(wx + ww / 2, y - ch0 / 2); c.scale(pop, pop); c.translate(-(wx + ww / 2), -(y - ch0 / 2));
      if (isKw) {
        const pk = ease.outCubic(clamp((age + 0.03) / 0.16)), padX = size * 0.2, ph = ch0 * 1.5, py = y - ch0 - (ph - ch0) / 2 + ch0 * 0.06;
        const fill = cap.cls === 'r' ? RED : cap.cls === 'o' ? ORANGE : YEL, txt = cap.cls === 'r' ? CREAM : INK;
        c.save();
        c.translate(wx - padX, 0); c.rotate(-0.012); c.scale(pk, 1);
        c.fillStyle = 'rgba(0,0,0,0.35)'; rr(c, 4, py + 6, ww + padX * 2, ph, size * 0.1); c.fill();      // the pill's own shadow on the slab
        c.fillStyle = fill; rr(c, 0, py, ww + padX * 2, ph, size * 0.1); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.22)'; rr(c, 6, py + 5, ww + padX * 2 - 12, ph * 0.18, size * 0.05); c.fill();
        c.restore();
        ink(c, ch.texts[i]!, wx, y, size, FAM, txt, { track: TRACK, bleed: size * 0.012 });
      } else {
        ink(c, ch.texts[i]!, wx, y, size, FAM, CREAM, { track: TRACK, bleed: size * 0.012 });
      }
      c.restore();
    }
  }
}

