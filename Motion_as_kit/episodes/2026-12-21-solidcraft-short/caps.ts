// Captions and the caption slab of the SolidCraft Short: the lower ~40 % of the frame is an ink slab. Word-by-word chunks of one to four words in heavy stencil caps (kit _caps.ts does the timing),
// the KEYWORD of each chunk on a hazard-yellow pill (alarm red for the catch), the rest in bone; the next chunk replaces the old one. A badge above the captions names the project (SOLIDCRAFT, licence, stars as of the date).
import { makeChunks, type CapChunk } from '@kit/_caps';
import type { Line } from '@engine/lyrics';
import { HEAVY, MONOB, INK, INK2, BONE, YEL, RED, PANEL_H, FW, FH, SCX, CAP_Y, CAP_SIZE, CAP_MAXW, clamp, ease, measure, rr } from '@ep/look';
import { capH, ink, plate } from '@ep/art';

/** words per chunk for each script line (the sum is the line's word count) and the keyword of every chunk in order */
export const CAP_PLAN: number[][] = [[3, 4, 3, 2], [2, 2, 2, 2, 2, 2], [4, 1, 1, 3, 3], [3, 2, 1, 3], [3, 3], [3, 4, 3, 2], [2, 3, 2, 3, 2, 3], [3, 2]];
export const CAP_KEYS: string[] = [
  'number', 'cad', 'whole', 'rebuilds',
  'solidcraft', 'source', 'runs', 'browser', '22000', 'stars',
  'demo', 'sketch', 'extrude', 'corners', 'hollow',
  'standoffs', 'ports', 'vents', 'name',
  'step', 'timeline',
  'height', '32', 'whole', 'rebuilds',
  'catch', 'docs', 'early', 'results', 'before', 'rely',
  'you', 'design',
];
/** the pill colour of each keyword: y = hazard yellow, r = alarm red (the catch) */
const CAP_CLS: ('y' | 'r')[] = [
  'y', 'y', 'y', 'y',
  'y', 'y', 'y', 'y', 'y', 'y',
  'y', 'y', 'y', 'y', 'y',
  'y', 'y', 'y', 'y',
  'y', 'y',
  'y', 'y', 'y', 'y',
  'r', 'y', 'r', 'y', 'y', 'y',
  'y', 'y',
];
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const FAM = HEAVY;
const TRACK = 1.5;
const PILL_SHIFT = 10, RIGHT_MAX = 896;

interface Cap { ch: CapChunk; kw: number; cls: 'y' | 'r' }

export class Caps {
  chunks: Cap[];
  /** `handover`: the instant the last caption must be gone by (the series line takes the place of its hold) */
  constructor(lines: Line[], to: number, handover?: number) {
    const raw = makeChunks(lines, to, { fam: FAM, size: CAP_SIZE, maxW: CAP_MAXW, maxWords: 4, upper: true, plan: CAP_PLAN, gap: 28, tracking: TRACK, hold: 0.3 });
    this.chunks = raw.map((ch, i) => {
      const want = key(CAP_KEYS[i] ?? '');
      let kw = ch.words.findIndex((w) => key(w.w) === want);
      if (kw < 0) { kw = 0; ch.texts.forEach((s, j) => { if (s.length > ch.texts[kw]!.length) kw = j; }); }
      return { ch, kw, cls: CAP_CLS[i] ?? 'y' };
    });
    // a pill on the last word sticks out by its padding: such chunks are shrunk until the pill ends before the action rail of the phone (x 896)
    this.chunks.forEach((s) => {
      const ch = s.ch;
      if (s.kw !== ch.words.length - 1) return;
      const right = SCX + ch.width / 2 + ch.size * 0.2 + PILL_SHIFT;
      if (right <= RIGHT_MAX) return;
      const k = (RIGHT_MAX - SCX - PILL_SHIFT) / (ch.width / 2 + ch.size * 0.2);
      ch.size *= k; ch.width *= k; ch.xs = ch.xs.map((x) => x * k); ch.ws = ch.ws.map((w) => w * k);
    });
    // a chunk hands over to the next one at the instant the next starts when they follow each other closely
    this.chunks.forEach((s, i) => {
      const n = this.chunks[i + 1];
      if (n && n.ch.start - 0.05 - s.ch.end < 0.3) s.ch.end = n.ch.start - 0.051;
    });
    const last = this.chunks[this.chunks.length - 1];
    if (last && handover !== undefined) last.ch.end = Math.min(last.ch.end, handover);
  }

  /** the slab: ink, the badge (name, licence, stars with their date) */
  slab(c: CanvasRenderingContext2D) {
    c.save();
    c.fillStyle = INK; c.fillRect(0, PANEL_H, FW, FH - PANEL_H);
    const bx = 52, by = PANEL_H + 34, bw = 626, bh = 104;
    plate(c, bx, by, bw, bh, { fill: INK2, line: BONE, lw: 3, spot: null, sx: 0, sy: 0 });
    c.fillStyle = YEL; c.fillRect(bx, by, 14, bh);
    ink(c, 'SOLIDCRAFT', bx + 38, by + 48, 44, HEAVY, BONE, { track: 2 });
    const w1 = measure('SOLIDCRAFT', HEAVY, 44, 2);
    ink(c, 'MIT OR APACHE-2.0', bx + 38 + w1 + 24, by + 46, 28, MONOB, YEL);
    ink(c, '22K+ STARS \u00B7 21 DEC 2026', bx + 38, by + 88, 28, MONOB, BONE, { a: 0.92 });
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
    const x0 = SCX - ch.width / 2, y = CAP_Y + rise, size = ch.size, ch0 = capH(FAM, size);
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
        const fill = cap.cls === 'r' ? RED : YEL, txt = cap.cls === 'r' ? BONE : INK;
        c.save();
        c.translate(wx - padX, 0); c.scale(pk, 1);
        c.fillStyle = BONE; c.globalAlpha *= 0.14; rr(c, 6, py + 7, ww + padX * 2, ph, 3); c.fill(); c.globalAlpha /= 0.14;
        c.fillStyle = fill; rr(c, 0, py, ww + padX * 2, ph, 3); c.fill();
        c.restore();
        ink(c, ch.texts[i]!, wx, y, size, FAM, txt, { track: TRACK });
      } else {
        ink(c, ch.texts[i]!, wx, y, size, FAM, BONE, { track: TRACK });
      }
      c.restore();
    }
  }
}

/** the channel's silent series line, in the slab after the question: "A NEW TOOL" on one beat, "EVERY DAY" on a yellow pill on the next; the words pop like the captions' (out at t1) */
export function drawSeries(c: CanvasRenderingContext2D, t: number, t0: number, tB: number, t1: number) {
  if (t < t0 - 0.04 || t > t1) return;
  const words = ['A', 'NEW', 'TOOL', 'EVERY', 'DAY'], PILL = 3, REF = 100;
  const wr = words.map((s) => measure(s, FAM, REF, (TRACK * REF) / CAP_SIZE));
  const xr: number[] = [0];
  for (let i = 1; i < words.length; i++) xr.push(xr[i - 1]! + wr[i - 1]! + REF * (i === PILL ? 0.36 : 0.27));
  const wvRef = xr[4]! + wr[4]! + REF * 0.2;                                  // the text and the overhang of the pill on its right
  const size = Math.min(CAP_SIZE, (REF * 808) / wvRef), u = size / REF, padX = size * 0.2, ch0 = capH(FAM, size);
  const x0 = SCX - (wvRef * u) / 2, fade = clamp((t1 - t) / 0.04);          // the pill ends at x 886 at the most: inside the phone's action rail (x 896)
  const grp = (tg: number) => ({ a: clamp((t - tg + 0.04) / 0.05) * fade, rise: (1 - ease.outCubic(clamp((t - tg + 0.04) / 0.14))) * 22 });
  if (t >= tB - 0.04) {
    const g = grp(tB), pk = ease.outCubic(clamp((t - tB + 0.03) / 0.16));
    const px = x0 + xr[PILL]! * u - padX, pw = (xr[4]! + wr[4]! - xr[PILL]!) * u + padX * 2, ph = ch0 * 1.5, py = CAP_Y + g.rise - ch0 - (ph - ch0) / 2 + ch0 * 0.06;
    c.save();
    c.translate(px, 0); c.scale(pk, 1);
    c.globalAlpha = g.a * 0.14; c.fillStyle = BONE; rr(c, 6, py + 7, pw, ph, 3); c.fill();
    c.globalAlpha = g.a; c.fillStyle = YEL; rr(c, 0, py, pw, ph, 3); c.fill();
    c.restore();
  }
  for (let i = 0; i < words.length; i++) {
    const tg = i < PILL ? t0 : tB, age = t - (tg + 0.04 * (i < PILL ? i : i - PILL));
    if (age < -0.03) continue;
    const g = grp(tg), wx = x0 + xr[i]! * u, ww = wr[i]! * u, y = CAP_Y + g.rise;
    c.save();
    c.globalAlpha = g.a * clamp((age + 0.03) / 0.05);
    const pop = age < 0.14 ? 1 + 0.085 * (1 - clamp((age + 0.03) / 0.17)) : 1;
    c.translate(wx + ww / 2, y - ch0 / 2); c.scale(pop, pop); c.translate(-(wx + ww / 2), -(y - ch0 / 2));
    ink(c, words[i]!, wx, y, size, FAM, i >= PILL ? INK : BONE, { track: (TRACK * size) / CAP_SIZE });
    c.restore();
  }
}
