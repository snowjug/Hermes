// Captions as LABEL TAPE: word-by-word chunks of one to three words (kit _caps.ts does the timing). A strip of white label tape feeds out to the right as the words are said, the words are
// heavy black caps and the KEYWORD of each chunk sits on a solid pill (thermal red, or proof green for PROOF / PROVE); the next chunk replaces it, the old strip is cut and drops away.
import { makeChunks, type CapChunk } from '@kit/_caps';
import type { Line } from '@engine/lyrics';
import { HEAVY, PRINT, BONE, RED, GREEN, clamp, ease, font, measure, rr, ob } from '@ep/look';

const SIZE = 54, GAP = 40, PADX = 44, STRIP_H = 92;
/** line 0 is typed on the paper: no caption chips for it; its slot carries the brand chip (the name of the thing, readable at phone size) until the first chip of line 1 */
const BRAND0 = 0.2, BRAND1 = 1.7;

/** how many words in each chunk, per script line (the sum is the line's word count), and the keyword of every chunk in order */
export const CAP_PLAN: number[][] = [
  [3, 3],
  [2, 3, 3, 1, 3],
  [3, 3, 1, 2, 3],
  [3, 2, 2, 3],
  [2, 2],
  [2, 2, 1, 1, 2, 2, 2, 2, 2],
  [2, 3, 3, 2],
  [3, 2, 2, 3],
];
export const CAP_KEYS: string[] = [
  'where', 'bounds',
  'function', 'item', 'list', 'look', 'check',
  'languages', 'index', 'crashes', 'program', 'runs',
  'caller', 'prove', 'index', 'range',
  'proof', 'build',
  'rattle', 'free', 'open-source', 'anthropic', 'preview', '23,000', 'stars', 'under', 'days',
  'catch', 'readme', 'dont', 'production',
  'where', 'bounds', 'check', 'proof',
];
/** the colour of each keyword's pill, in the same order as CAP_KEYS: r = thermal red (the problem: the missing check, the crash, the refusal, the catch), g = proof green, i = ink (neutral facts) */
const CAP_CLS: ('r' | 'g' | 'i')[] = [
  'r', 'r',                                          // where bounds
  'i', 'i', 'i', 'i', 'r',                           // function item list look check
  'i', 'r', 'r', 'i', 'r',                           // languages index crashes program runs
  'i', 'g', 'i', 'g',                                // caller prove index range
  'g', 'r',                                          // proof build
  'i', 'i', 'i', 'i', 'i', 'i', 'i', 'i', 'i',       // rattle free open-source anthropic preview 23,000 stars under days
  'r', 'i', 'r', 'r',                                // catch readme dont production
  'r', 'r', 'r', 'g',                                // where bounds check proof
];
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Strip { ch: CapChunk; kw: number; cls: 'r' | 'g' | 'i'; hard: boolean }

export class Tape {
  strips: Strip[];
  constructor(lines: Line[], to: number) {
    const chunks = makeChunks(lines, to, { fam: HEAVY, size: SIZE, maxW: 760, maxWords: 3, upper: true, plan: CAP_PLAN, gap: GAP, tracking: 2, hold: 0.3 });
    this.strips = chunks.map((ch, i) => {
      const want = key(CAP_KEYS[i] ?? '');
      let kw = ch.words.findIndex((w) => key(w.w) === want);
      if (kw < 0) { kw = 0; ch.texts.forEach((s, j) => { if (s.length > ch.texts[kw]!.length) kw = j; }); }
      return { ch, kw, cls: CAP_CLS[i] ?? 'r', hard: false };
    });
    // a chunk hands over to the next one when they follow each other closely: the old strip is replaced at the instant the new one starts (never two strips on top of each other)
    this.strips.forEach((s, i) => {
      const n = this.strips[i + 1];
      if (n && n.ch.start - 0.05 - s.ch.end < 0.3) { s.hard = true; s.ch.end = n.ch.start - 0.051; }
    });
  }

  /** the brand chip of the hook: ANTHROPIC'S on the white tape, RATTLE on a red pill (a label of ours, set in the caption style) */
  private brand(c: CanvasRenderingContext2D, t: number, cx: number, y: number) {
    const w1 = measure("ANTHROPIC'S", HEAVY, SIZE, 2), w2 = measure('RATTLE', HEAVY, SIZE, 2), tot = w1 + GAP + w2;
    const x0 = cx - tot / 2, xl = x0 - PADX, xr = x0 + tot + PADX * 0.8;
    const k = ob(clamp((t - (BRAND0 - 0.05)) / 0.16)), a = clamp((t - (BRAND0 - 0.05)) / 0.06);
    c.save();
    c.globalAlpha = a;
    c.translate(cx, y - 16); c.scale(0.92 + 0.08 * k, 0.92 + 0.08 * k); c.translate(-cx, -(y - 16));
    c.rotate(-0.006);
    c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 22; c.shadowOffsetY = 8;
    const g = c.createLinearGradient(0, y - 62, 0, y - 62 + STRIP_H);
    g.addColorStop(0, '#F6F3EB'); g.addColorStop(1, '#DAD6CA');
    c.fillStyle = g; rr(c, xl, y - 62, xr - xl, STRIP_H, 8); c.fill();
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 1.5; rr(c, xl + 0.75, y - 62 + 0.75, xr - xl - 1.5, STRIP_H - 1.5, 8); c.stroke();
    c.font = font(HEAVY, SIZE); c.letterSpacing = '2px'; c.textBaseline = 'alphabetic'; c.fillStyle = PRINT; c.fillText("ANTHROPIC'S", x0, y);
    const px = x0 + w1 + GAP, pw = w2 + 38 + 12, ph = 70;
    c.fillStyle = RED; rr(c, px - 19, y - 52, pw, ph, 17); c.fill();
    c.fillStyle = BONE; c.fillText('RATTLE', px, y);
    c.letterSpacing = '0px';
    c.restore();
  }

  /** draw the strips alive at t, centred on cx with their text baseline at y */
  draw(c: CanvasRenderingContext2D, t: number, cx: number, y: number) {
    if (t >= BRAND0 - 0.05 && t < BRAND1) this.brand(c, t, cx, y);
    for (const s of this.strips) {
      const ch = s.ch, t0 = ch.start - 0.05, t1 = ch.end;
      if (ch.start < BRAND1) continue;
      if (t < t0 || t > t1 + (s.hard ? 0 : 0.16)) continue;
      const out = s.hard ? 0 : clamp((t - t1) / 0.14);                 // cut: the strip drops and thins out
      const k = ch.words.reduce((a, w, i) => (t >= w.start - 0.03 ? i : a), -1);
      if (k < 0 && t < ch.words[0]!.start - 0.03) continue;
      const kk = Math.max(0, k);
      const right = (i: number) => ch.xs[i]! + ch.ws[i]!;
      const grow = clamp((t - (ch.words[kk]!.start - 0.03)) / 0.1);
      const reach = (kk === 0 ? 0 : right(kk - 1)) + (right(kk) - (kk === 0 ? 0 : right(kk - 1))) * ease.outCubic(grow);
      const x0 = cx - ch.width / 2, xl = x0 - PADX, xr = x0 + reach + PADX * 0.8;
      c.save();
      c.globalAlpha = 1 - 0.85 * out;
      c.translate(0, ease.inCubic(out) * 16);
      c.rotate(-0.006 * (1 - out) + 0.02 * out); c.translate(0, 0);
      // the strip
      c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 22; c.shadowOffsetY = 8;
      const g = c.createLinearGradient(0, y - 62, 0, y - 62 + STRIP_H);
      g.addColorStop(0, '#F6F3EB'); g.addColorStop(1, '#DAD6CA');
      c.fillStyle = g; rr(c, xl, y - 62, xr - xl, STRIP_H, 8); c.fill();
      c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = 1.5; rr(c, xl + 0.75, y - 62 + 0.75, xr - xl - 1.5, STRIP_H - 1.5, 8); c.stroke();
      // the words (the strip's visible part is the clip: they appear as the tape feeds out)
      c.save(); c.beginPath(); c.rect(xl, y - 70, xr - xl, STRIP_H + 20); c.clip();
      for (let i = 0; i <= k; i++) {
        const w = ch.words[i]!, a = clamp((t - (w.start - 0.03)) / 0.06), age = t - w.start;
        const wx = x0 + ch.xs[i]!, ww = ch.ws[i]!, isKw = i === s.kw;
        const pop = age < 0.12 && age > -0.03 ? 1 + 0.07 * (1 - clamp((age + 0.03) / 0.15)) : 1;
        c.save(); c.globalAlpha *= a;
        c.translate(wx + ww / 2, y - 18); c.scale(pop, pop); c.translate(-(wx + ww / 2), -(y - 18));
        if (isKw) {
          const pk = ob(clamp((t - (w.start - 0.03)) / 0.16));
          const pw = ww + 38 + 2 * ch.texts[i]!.length, ph = 70;
          c.fillStyle = s.cls === 'g' ? GREEN : s.cls === 'i' ? PRINT : RED;
          c.save(); c.translate(wx - 19, y - 52 + ph / 2); c.scale(pk, 1); rr(c, 0, -ph / 2, pw, ph, 17); c.fill(); c.restore();
          c.font = font(HEAVY, SIZE); c.letterSpacing = '2px'; c.textBaseline = 'alphabetic'; c.fillStyle = BONE; c.fillText(ch.texts[i]!, wx, y);
        } else {
          c.font = font(HEAVY, SIZE); c.letterSpacing = '2px'; c.textBaseline = 'alphabetic'; c.fillStyle = PRINT; c.fillText(ch.texts[i]!, wx, y);
        }
        c.letterSpacing = '0px';
        c.restore();
      }
      c.restore();
      c.restore();
    }
  }
}
