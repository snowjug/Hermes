// Burned-in word-by-word captions for the 2026-12 plates: the script's lines are cut into chunks of two or three words that
// replace each other, and every word knows whether it is still to come, being said or said. Each look draws its own words
// (a pill, a flap, an outline, pen on a label...) through the `word` callback; this module only does the timing and layout.
import type { Line, Word } from '../engine/lyrics';
import { measure } from '../engine/type';
import { clamp, ease } from '../engine/util';

export interface CapChunk { words: Word[]; texts: string[]; xs: number[]; ws: number[]; width: number; start: number; end: number; size: number }
export interface CapOpts {
  fam: string;
  size: number;
  /** widest a chunk may be before it is shrunk (px) */
  maxW: number;
  maxWords?: number;
  /** space between words (px, at `size`) */
  gap?: number;
  tracking?: number;
  upper?: boolean;
  /** words per chunk for each line, e.g. [[3,3,2],[4]]: a line without a matching plan is cut greedily */
  plan?: number[][];
  /** how long a chunk stays after its last word when nothing replaces it (s) */
  hold?: number;
}

/** Cut lines into caption chunks (only lines that start inside [from, to)). */
export function makeChunks(lines: Line[], to: number, o: CapOpts): CapChunk[] {
  const out: CapChunk[] = [];
  const upper = o.upper ?? false, tr = o.tracking ?? 0;
  const gap = o.gap ?? measure(' ', o.fam, o.size) + 18;
  const maxWords = o.maxWords ?? 3;
  const push = (cur: Word[]) => {
    const texts = cur.map((w) => (upper ? w.w.toUpperCase() : w.w));
    const wd = texts.map((s) => measure(s, o.fam, o.size, tr));
    const total = wd.reduce((a, b) => a + b, 0) + gap * (texts.length - 1);
    const size = total > o.maxW ? o.size * (o.maxW / total) : o.size;
    const k = size / o.size;
    const xs: number[] = [], ws: number[] = []; let x = 0;
    wd.forEach((w) => { xs.push(x); ws.push(w * k); x += w * k + gap * k; });
    out.push({ words: cur, texts, xs, ws, width: total * k, start: cur[0]!.start, end: cur[cur.length - 1]!.end, size });
  };
  lines.forEach((l, li) => {
    const pl = o.plan?.[li];
    if (pl && pl.reduce((a, b) => a + b, 0) === l.words.length) {
      let i = 0;
      for (const n of pl) { push(l.words.slice(i, i + n)); i += n; }
      return;
    }
    let cur: Word[] = [];
    const flush = () => { if (cur.length) push(cur); cur = []; };
    for (const w of l.words) {
      const trial = [...cur, w].map((x) => (upper ? x.w.toUpperCase() : x.w));
      const tw = trial.reduce((a, s) => a + measure(s, o.fam, o.size, tr), 0) + gap * (trial.length - 1);
      if (cur.length && (cur.length >= maxWords || tw > o.maxW * 1.04)) flush();
      cur.push(w);
      if (/[.?!]$/.test(w.w)) flush();
      else if (/[,:;]$/.test(w.w) && cur.length >= 2) flush();
    }
    flush();
    // no one-word orphans at the end of a sentence: fold them into the chunk before when it still fits
    for (let i = out.length - 1; i > 0; i--) {
      const a = out[i - 1]!, b = out[i]!;
      if (b.words.length === 1 && a.words[0]!.line === b.words[0]!.line && a.words.length < maxWords + 1 && /[.?!]$/.test(b.words[0]!.w) && !/[.?!]$/.test(a.words[a.words.length - 1]!.w)) {
        const words = [...a.words, ...b.words];
        const texts = words.map((x) => (upper ? x.w.toUpperCase() : x.w));
        const wd = texts.map((t) => measure(t, o.fam, o.size, tr));
        const total = wd.reduce((p, q) => p + q, 0) + gap * (texts.length - 1);
        if (total <= o.maxW) { out.splice(i - 1, 2); push(words); const m = out.pop()!; out.splice(i - 1, 0, m); }
      }
    }
  });
  const hold = o.hold ?? 0.7;
  out.forEach((c, i) => { const n = out[i + 1]; c.end = n ? Math.min(n.start - 0.07, c.end + hold) : Math.min(to + 0.05, c.end + hold + 0.5); });
  return out;
}

export type WordState = 'future' | 'on' | 'past';
export interface WordDraw {
  /** the word's text (upper-cased if the chunk was made with upper) */
  s: string;
  /** left edge and baseline (px) and the font size of the chunk */
  x: number; y: number; size: number; w: number;
  state: WordState;
  /** seconds since the word started (negative before) and 0..1 progress through it */
  age: number; k: number;
  /** chunk alpha (fades in and out) */
  a: number;
  index: number; count: number;
}

/**
 * Draw the active chunk(s) at time t, centred on cx with the baseline at y. `word` draws one word; `before` runs once per chunk
 * (for a plate, a band or a frame behind the words) with the chunk's box.
 */
export function drawCaps(ctx: CanvasRenderingContext2D, chunks: CapChunk[], t: number, o: {
  cx: number; y: number; rise?: number; lead?: number;
  word: (ctx: CanvasRenderingContext2D, d: WordDraw) => void;
  before?: (ctx: CanvasRenderingContext2D, box: { x: number; y: number; w: number; size: number; a: number }, chunk: CapChunk) => void;
}) {
  const lead = o.lead ?? 0.04;
  for (const ch of chunks) {
    if (t < ch.start - lead || t > ch.end) continue;
    const a = clamp((t - ch.start + lead) / 0.05) * clamp((ch.end - t) / 0.04);
    const rise = (1 - ease.outCubic(clamp((t - ch.start + lead) / 0.14))) * (o.rise ?? 16);
    const x0 = o.cx - ch.width / 2, y = o.y + rise;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    o.before?.(ctx, { x: x0, y, w: ch.width, size: ch.size, a }, ch);
    ch.words.forEach((w, i) => {
      const next = ch.words[i + 1]?.start ?? ch.end;
      const on = t >= w.start - 0.03 && t < next - 0.03;
      const state: WordState = on ? 'on' : t >= w.start - 0.03 ? 'past' : 'future';
      o.word(ctx, { s: ch.texts[i]!, x: x0 + ch.xs[i]!, y, size: ch.size, w: ch.ws[i]!, state, age: t - w.start, k: clamp((t - w.start) / Math.max(0.05, w.end - w.start)), a, index: i, count: ch.words.length });
    });
    ctx.restore();
  }
}
