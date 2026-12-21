// Captions for the Ladybird Short: word by word in heavy caps on the black band, two or three words per chunk (kit _caps.ts does the timing),
// the KEYWORD of each chunk on a solid pill that stamps on when the word is said (acid = the claim, orange = a number or the licence,
// red = the danger or the catch, amber = alpha). Future words are dim, said words bone.
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import type { Line } from '@engine/lyrics';
import { H75, INK, BONE, ASH, ACID, ORANGE, RED, AMBER, C, clamp, ease, ob, rr, font } from '@ep/look';

const SIZE = 100, GAP = 30;

/** words per chunk for each script line (each row sums to the line's word count: 17, 6, 9, 16, 11, 22, 6, 6) */
export const CAP_PLAN: number[][] = [
  [3, 2, 1, 1, 3, 2, 2, 3],
  [2, 3, 1],
  [2, 3, 2, 2],
  [4, 2, 3, 3, 3, 1],
  [3, 3, 3, 2],
  [2, 3, 2, 2, 2, 2, 3, 3, 3],
  [3, 3],
  [2, 2, 2],
];
/** the keyword of every chunk in order (letters and digits only) and the colour class of its pill */
const KEYS: [string, 'a' | 'o' | 'r' | 'y'][] = [
  ['what', 'a'], ['website', 'a'], ['hostile', 'r'], ['ladybird', 'a'], ['free', 'a'], ['designed', 'o'], ['that', 'o'], ['docs', 'a'],
  ['source', 'a'], ['backed', 'o'], ['nonprofit', 'o'],
  ['how', 'a'], ['sites', 'a'], ['different', 'o'], ['sandboxed', 'a'],
  ['hostile', 'r'], ['takes', 'r'], ['room', 'o'], ['reach', 'a'], ['little', 'a'], ['possible', 'a'],
  ['decoding', 'a'], ['split', 'o'], ['own', 'a'], ['sandboxed', 'a'],
  ['catch', 'y'], ['alpha', 'y'], ['linux', 'a'], ['macos', 'a'], ['sites', 'y'], ['wont', 'y'], ['makers', 'o'], ['promises', 'y'], ['security', 'o'],
  ['try', 'a'], ['browser', 'o'],
  ['site', 'a'], ['you', 'o'], ['first', 'a'],
];
const FILL = { a: ACID, o: ORANGE, r: RED, y: AMBER } as const;
const TEXT = { a: INK, o: INK, r: BONE, y: INK } as const;
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Info { kw: number; cls: 'a' | 'o' | 'r' | 'y' }

export class Caps {
  chunks: CapChunk[];
  info = new Map<CapChunk, Info>();
  private cur: Info = { kw: 0, cls: 'a' };
  /** `hide`: intervals in which no caption is drawn (e.g. the end card), as [from, to] */
  constructor(lines: Line[], to: number) {
    this.chunks = makeChunks(lines, to, { fam: H75, size: SIZE, maxW: 835, maxWords: 3, upper: true, plan: CAP_PLAN, gap: GAP, hold: 0.35 });
    this.chunks.forEach((ch, i) => {
      const [want, cls] = KEYS[i] ?? ['', 'a'];
      let kw = ch.words.findIndex((w) => key(w.w) === want);
      if (kw < 0) { kw = 0; ch.texts.forEach((s, j) => { if (s.length > ch.texts[kw]!.length) kw = j; }); }
      this.info.set(ch, { kw, cls });
      // a chunk hands over to the next at the instant it is drawn (start - lead): never two chunks on top of each other, never a blank frame between them
      const n = this.chunks[i + 1];
      if (n && n.start - 0.03 - ch.end < 0.4) ch.end = n.start - 0.03;
    });
  }

  /** draw the chunk alive at t, centred on cx with its baseline at y */
  draw(c: C, t: number, cx: number, y: number) {
    drawCaps(c, this.chunks, t, {
      cx, y, rise: 0, lead: 0.03,
      before: (_c, _box, ch) => { this.cur = this.info.get(ch) ?? this.cur; },
      word: (g, d) => {
        const isKw = d.index === this.cur.kw, on = d.state !== 'future';
        const slam = on && d.age < 0.14 ? 1 - clamp((d.age + 0.03) / 0.17) : 0;      // the word lands: a short drop and a size kick
        g.save();
        g.globalAlpha *= clamp(d.a * 4);                       // a hard cut between chunks: the kit's 0.05 s ramps leave 1-3 dim frames at every handover
        const mx = d.x + d.w / 2, my = y - d.size * 0.3;
        g.translate(mx, my + slam * -10); g.scale(isKw ? 1 : 1 + 0.07 * slam, 1 + 0.07 * slam); g.translate(-mx, -my);
        if (isKw && on) {
          // the pill and its word grow together from the centre (a word is never drawn outside its pill); the pill never grows wider than its rest width (it would cover the neighbouring word), its height overshoots instead
          const pk = ob(clamp((d.age + 0.03) / 0.16)), pw = d.w + 38, ph = d.size * 1.1, py = y - d.size * 0.84;
          g.save(); g.translate(mx, py + ph / 2); g.scale(Math.min(1, 0.7 + 0.3 * pk), 0.7 + 0.3 * pk); g.translate(-mx, -(py + ph / 2));
          g.fillStyle = FILL[this.cur.cls]; rr(g, d.x - 19, py, pw, ph, 8); g.fill();
          g.font = font(H75, d.size); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = TEXT[this.cur.cls]; g.fillText(d.s, d.x, y);
          g.restore();
        } else {
          g.font = font(H75, d.size); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
          g.fillStyle = on ? BONE : ASH;
          if (!on) g.globalAlpha *= 0.68;
          g.fillText(d.s, d.x, y);
        }
        g.restore();
      },
    });
  }
}
