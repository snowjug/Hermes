// The timeline of the Magnitude Short as a PURE function of the word timings and the beat grid (no imports, no DOM): the plate (scenes/main.ts) and the cue sheet
// (sfx_cues.py, through tools/dump_events.mjs -> data/events.json) both read it, so every sound sits on the thing the plate draws.
//
// The Short is one front page that turns into a sequence of PAGES; every page swap is a CUT (a tear-off, a spin, a slide, an ink blot, a colour flood). A cut changes at least a quarter of the picture
// within 0.3 s, so the pace rule (a new visual at least every 3.5 s, measured on a 48x84 grey copy) holds; `gaps` below lists the stretches between cuts.
//   frame 0   the front page of THE DAILY TOKEN (an ILLUSTRATION: a fictional newspaper): the headline "A 4" is already struck, the caret blinks; typing goes on from 0.2 s
//   0.56      the red EXTRA stamp slams; the orange counter rolls 12 -> 44 GB; the project's benchmark machine tag (RTX 3060 12 GB + 32 GB RAM) comes in
//   flipT     "A 12 GB graphics card": the page turns into its night edition through an ink blot (same layout, inverted)
//   pain      "Too big for the card? Not here.": the pain headline is struck through in red marker and stamped STREAMED; the page is torn away
//   clip      the project's GitHub page as a clipping on a dark desk: licence and stars ringed in red marker, a FREE sticker (DATA: GitHub, 21 Dec 2026)
//   cells     "about 5 % wake up per token": a crossword-style grid of 384 cells, 19 light up per spoken beat; then the grid splits into CARD / RAM / SSD rows and the lit cells are fetched
//   receipt   the project's own benchmark as a till receipt, 77 tok/s rolling up on an orange flood
//   catch     THE CATCH: THEIR NUMBERS, SLOW SSD = SLOW WORDS
//   back      the front page returns, the subscribe card, the headline types "A 4" again: the last frame is the first frame (a loop)

export interface Wd { w: string; start: number; end: number }
export interface Ln { text: string; start: number; end: number; words: Wd[] }
export type PageId = 'front' | 'pain' | 'clip' | 'cells' | 'receipt' | 'machine' | 'catch';
export type SchemeId = 'light' | 'dark' | 'red' | 'orange';
export interface SceneRef { page: PageId; scheme: SchemeId }
export type CutKind = 'blot' | 'tear' | 'spin' | 'slide' | 'flood' | 'dim';
export interface Cut { id: string; tb: number; td: number; kind: CutKind; from: SceneRef; to: SceneRef; x: number; y: number; seed: number; rim?: string }

/** the headline of the front page, one line per row (each row is fitted to the column width) with the display words of line 0 that type it */
export const HEAD_ROWS: { text: string; words: number[] }[] = [
  { text: 'A 44 GB', words: [0, 1, 2] },
  { text: 'AI MODEL.', words: [3, 4] },
  { text: 'A 12 GB', words: [5, 6, 7] },
  { text: 'GRAPHICS CARD.', words: [8, 9] },
];
/** the pain page: three rows typed over the words of line 1 */
export const PAIN_ROWS: { text: string; words: number[] }[] = [
  { text: 'TOO BIG', words: [0, 1] },
  { text: 'FOR THE', words: [2, 3] },
  { text: 'CARD?', words: [4] },
];
/** the question of the last page, typed on the returning front page: two rows over the words of line 6 */
export const ASK_ROWS: { text: string; words: number[] }[] = [
  { text: 'WHAT WOULD YOU', words: [0, 1, 2] },
  { text: 'RUN ON YOURS?', words: [3, 4, 5] },
];
export const CELLS = { cols: 24, rows: 16, lit: 19 };
export const TIERS = { card: 2, ram: 4, ssd: 11 };            // rows per band when the grid splits: 2 + 4 + 11 = 17 rows (the SSD holds 259 cells = ten full rows and one of 19: the picture is NOT TO SCALE)

export interface Times {
  E: number; P: number;
  T: Record<string, number>;
  cuts: Cut[];
  /** the strike instant of every character of each headline row (front page) and of the pain rows */
  head: number[][]; pain: number[][]; seam: number[]; ask: number[][]; askGone: number[][];
  /** the 19 cells (indices of the 24 x 16 grid) that light up for each token, and the instant each set starts */
  sets: number[][]; setT: number[];
  /** the instants that count as "a new visual" (cuts + the zoom punch), for the pace table */
  visuals: number[];
  /** the stretches between visuals: [length, from, to] (start and end of the Short included) */
  gaps: [number, number, number][];
}

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** the same stateless hash as engine/util.ts hash(), so the plate and the node dump agree */
function hash(...xs: number[]) {
  let h = 2166136261 >>> 0;
  for (const x of xs) { h ^= Math.floor(x * 1000003) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return (h >>> 0) / 4294967296;
}

export function makeTimes(lines: Ln[], beats: number[], E: number): Times {
  const P = beats.length > 1 ? beats[1]! - beats[0]! : 0.36;
  const wd = (li: number, wi: number): Wd => {
    const l = lines[li], w = l?.words[wi];
    if (!l || !w) throw new Error(`no word ${li}.${wi}`);
    return w;
  };
  /** a word of line li by its letters (the nth repeat) */
  const W = (li: number, q: string, nth = 0): Wd => {
    const hits = (lines[li]?.words ?? []).filter((w) => norm(w.w) === norm(q));
    if (nth >= hits.length) throw new Error(`no word ${nth} '${q}' in line ${li}`);
    return hits[nth]!;
  };
  const S = (li: number, wi: number, d = 0) => wd(li, wi).start + d;
  const En = (li: number, wi: number, d = 0) => wd(li, wi).end + d;
  const nbt = (t: number, tol = 0.1) => {
    let b = beats[0] ?? t;
    for (const x of beats) if (Math.abs(x - t) < Math.abs(b - t)) b = x;
    return Math.abs(b - t) <= tol ? b : t;
  };
  /** the bar line (every 4th beat) nearest to t when one is within `tol` of it, else t: the cuts that lift the music start on its bar lines */
  const nbar = (t: number, tol = 0.25) => {
    let b = beats[0] ?? t;
    for (let i = 0; i < beats.length; i += 4) if (Math.abs(beats[i]! - t) < Math.abs(b - t)) b = beats[i]!;
    return Math.abs(b - t) <= tol ? b : t;
  };
  const T: Record<string, number> = {};
  const cuts: Cut[] = [];
  const FRONT_L: SceneRef = { page: 'front', scheme: 'light' }, FRONT_D: SceneRef = { page: 'front', scheme: 'dark' };

  // ---- B0: the front page (line 0). The first row of the headline ("A 44 GB") is already struck at frame 0 (the loop's last frame shows the same row).
  T.extra = nbt(0.56, 0.05);                                   // the EXTRA stamp's contact (a beat)
  T.roll0 = 0.04; T.roll1 = Math.max(1.4, En(0, 1, 0.5));     // the counter rolls 12 -> 44 GB while "forty-four" and "gigabyte" are said (it starts 0.04 s into the piece: no still second across the loop)
  T.tagIn = Math.max(0.9, Math.min(1.5, S(0, 2, -0.1)));       // the benchmark machine's tag (always before 2 s)
  const sent2 = S(0, 5);                                      // the second sentence: "A twelve gigabyte graphics card."
  T.flipT = Math.max(2.0, sent2 - 0.12);                     // the ink blot starts (the page's night edition)
  cuts.push({ id: 'flip', tb: T.flipT, td: 0.34, kind: 'blot', from: FRONT_L, to: FRONT_D, x: 330, y: 960, seed: 3, rim: 'ink' });

  /** the strike instant of each character of a row whose space-separated parts are spoken as the display words `words` of line `li` (a space takes the next letter's instant) */
  const rowTimes = (li: number, text: string, words: number[], lead: number) => {
    const out: number[] = [], parts = text.split(' ');
    parts.forEach((part, p) => {
      const w = wd(li, words[Math.min(p, words.length - 1)]!), span = Math.max(0.12, (w.end - w.start) * 0.92);
      for (let k = 0; k < part.length; k++) out.push(w.start - lead + (span * k) / Math.max(1, part.length));
      if (p < parts.length - 1) out.push(-1e9);
    });
    for (let i = out.length - 1; i >= 0; i--) if (out[i] === -1e9) out[i] = i + 1 < out.length ? out[i + 1]! : 1e9;
    return out;
  };
  const head: number[][] = HEAD_ROWS.map((row) => rowTimes(0, row.text, row.words, 0.02));
  // the loop seam: the whole first row ("A 44 GB", 7 characters) is struck before frame 0 (the loop's last frame shows the same row)
  for (let i = 0; i < HEAD_ROWS[0]!.text.length; i++) head[0]![i] = -1;
  // the headline's last character, for the caret
  T.headDone = Math.max(...head.map((r) => Math.max(...r.filter((x) => x < 1e8))));

  // ---- B1: the pain headline (line 1)
  const L1 = 1;
  const painIn = S(L1, 0) - 0.16;
  cuts.push({ id: 'pain', tb: painIn, td: 0.4, kind: 'tear', from: FRONT_D, to: { page: 'pain', scheme: 'light' }, x: 540, y: 300, seed: 5 });
  T.pain0 = painIn + 0.4;
  const pain: number[][] = PAIN_ROWS.map((row) => rowTimes(L1, row.text, row.words, 0.03));
  T.strike0 = S(L1, 5, -0.2);                                 // the end of "card?": the red marker strikes the headline, one fast scribble per row
  T.strike1 = T.strike0 + 0.36;
  T.streamed = nbt(Math.max(T.strike1 + 0.02, S(L1, 5, 0.1)), 0.1);   // "Not here.": the STREAMED stamp (on a beat when one is near)

  // ---- B2: the proof beat (line 2): the project's GitHub page as a clipping
  const L2 = 2;
  const clipIn = nbar(S(L2, 0) - 0.18);
  cuts.push({ id: 'clip', tb: clipIn, td: 0.5, kind: 'spin', from: { page: 'pain', scheme: 'light' }, to: { page: 'clip', scheme: 'dark' }, x: 482, y: 560, seed: 7 });
  T.clipSettle = clipIn + 0.5;
  T.repoType0 = S(L2, 1, -0.02);                              // "Magnitude:" types the repo name on the clipping
  T.free = nbt(S(L2, 2, 0.0), 0.1);                           // "free,": the FREE sticker
  T.ringLic0 = S(L2, 3, -0.05); T.ringLic1 = T.ringLic0 + 0.62;   // "open source,": the licence is ringed
  T.zoom = S(L2, 5, -0.12); T.zoomD = 0.26;                   // "over": the camera pushes in on the stars (the desk disappears)
  T.starRoll0 = T.zoom + 0.05; T.starRoll1 = Math.max(T.starRoll0 + 0.55, En(L2, 6, 0.1));
  T.ringStars0 = Math.max(T.starRoll1 - 0.1, S(L2, 7, -0.05)); T.ringStars1 = T.ringStars0 + 0.6;

  // ---- B3 / B4: the grid (line 3). The grid page is one 'cells' page in three inks: light (about 5 %), dark (wakes up), light again (the tiers)
  const L3 = 3;
  const gridIn = nbar(S(L3, 0) - 0.15);
  cuts.push({ id: 'grid', tb: gridIn, td: 0.46, kind: 'slide', from: { page: 'clip', scheme: 'dark' }, to: { page: 'cells', scheme: 'light' }, x: 540, y: 600, seed: 11 });
  T.gridSettle = gridIn + 0.46;
  const wakes = S(L3, 10);
  cuts.push({ id: 'night', tb: wakes - 0.2, td: 0.32, kind: 'blot', from: { page: 'cells', scheme: 'light' }, to: { page: 'cells', scheme: 'dark' }, x: 482, y: 640, seed: 13, rim: 'yellow' });
  const rest = S(L3, 14);                                     // "The rest waits in RAM and on your SSD."
  cuts.push({ id: 'tiers', tb: nbar(rest - 0.3, 0.12), td: 0.34, kind: 'blot', from: { page: 'cells', scheme: 'dark' }, to: { page: 'cells', scheme: 'light' }, x: 482, y: 660, seed: 17, rim: 'ink' });
  T.split0 = rest + 0.06; T.split1 = T.split0 + 0.8;          // the cells move into the three rows
  T.cardTag = Math.max(T.split0 + 0.35, S(L3, 15));           // CARD, RAM, SSD labels
  T.ramTag = Math.max(T.cardTag + 0.2, S(L3, 18, -0.05));
  T.ssdTag = Math.max(T.ramTag + 0.2, S(L3, 22, -0.1));
  // the tokens: a new set of 19 cells for each spoken beat of "only about 5 % of a big model wakes up per token"
  const setAnch = [S(L3, 2, 0.0), S(L3, 4, 0.0), S(L3, 5, 0.26), S(L3, 6, 0.0), S(L3, 10, 0.0), S(L3, 13, 0.0)];
  const nSets = setAnch.length + 3;                           // three more for the fetch cycles of the tiers
  const sets: number[][] = [];
  for (let k = 0; k < nSets; k++) {
    const n = CELLS.cols * CELLS.rows, rank = [...Array(n).keys()].map((i) => ({ i, h: hash(i, k, 77) })).sort((a, b) => a.h - b.h);
    sets.push(rank.slice(0, CELLS.lit).map((r) => r.i));
  }
  const setT = [...setAnch];
  // the fetch cycles: the lit cells of RAM / SSD are fetched up to the card row just before the voice reaches each tier
  const fetchA = T.split1 + 0.05;
  const tFetch = [fetchA, fetchA + 0.56, fetchA + 1.12];
  setT.push(...tFetch);
  T.fetch0 = tFetch[0]!; T.fetch1 = tFetch[1]!; T.fetch2 = tFetch[2]!;

  // ---- B5: the receipt (line 4)
  const L4 = 4;
  const recIn = nbar(S(L4, 0) - 0.16);
  cuts.push({ id: 'receipt', tb: recIn, td: 0.42, kind: 'slide', from: { page: 'cells', scheme: 'light' }, to: { page: 'receipt', scheme: 'dark' }, x: 540, y: 240, seed: 19 });
  T.recSettle = recIn + 0.42;
  T.bench = nbt(S(L4, 2, 0.0), 0.1);                          // "benchmark:": the stamp ITS OWN BENCHMARK
  const seventy = S(L4, 3);                                   // "seventy-seven"
  cuts.push({ id: 'speed', tb: nbar(seventy - 0.16, 0.1), td: 0.3, kind: 'flood', from: { page: 'receipt', scheme: 'dark' }, to: { page: 'receipt', scheme: 'orange' }, x: 482, y: 620, seed: 23, rim: 'orange' });
  T.roll77a = seventy - 0.05; T.roll77b = Math.max(T.roll77a + 0.5, En(L4, 3, -0.12));   // the 77 lands on the end of the spoken word and is held ~0.6 s before the tear to the machine
  const onAn = S(L4, 7);                                      // "on an RTX 3060": the benchmark machine, drawn as three little parts
  cuts.push({ id: 'machine', tb: nbar(onAn - 0.14), td: 0.42, kind: 'tear', from: { page: 'receipt', scheme: 'orange' }, to: { page: 'machine', scheme: 'light' }, x: 540, y: 300, seed: 27 });
  T.machine0 = nbar(onAn - 0.14) + 0.3;                       // the card, the RAM and the SSD slide in one after the other
  T.machineRing0 = Math.max(S(L4, 9, -0.05), T.machine0 + 0.35); T.machineRing1 = T.machineRing0 + 0.6;   // "RTX": the card is ringed

  // ---- B6: the catch (line 5)
  const L5 = 5;
  const catchIn = S(L5, 0) - 0.16;
  cuts.push({ id: 'catch', tb: catchIn, td: 0.36, kind: 'slide', from: { page: 'machine', scheme: 'light' }, to: { page: 'catch', scheme: 'dark' }, x: 540, y: 600, seed: 29 });
  T.catchSettle = catchIn + 0.36;
  T.catchWord = S(L5, 1, -0.04);                              // "catch:"
  T.their = S(L5, 4, -0.03);                                  // "their numbers": THEIR NUMBERS
  T.notrun = nbt(S(L5, 4, 0.05), 0.1);                        // the stamp WE DID NOT RUN IT lands on "their" (the channel did not install or run Magnitude)
  const slow = S(L5, 8);
  cuts.push({ id: 'slow', tb: slow - 0.02, td: 0.3, kind: 'flood', from: { page: 'catch', scheme: 'dark' }, to: { page: 'catch', scheme: 'red' }, x: 482, y: 640, seed: 31, rim: 'red' });
  T.slow0 = slow + 0.16; T.words0 = S(L5, 11, -0.22); T.fine = slow + 0.18;   // SLOW SSD is typed as the red reaches the top of the page; WORDS is done by ~25.9; the 8-word small print is typed in 0.25 s and read to the tear

  // ---- B7: the question (line 6): the front page returns, the subscribe card, the headline starts to type again (the loop)
  const L6 = 6;
  const backIn = S(L6, 0) - 0.1;                              // the tear starts just before "What" (SLOW WORDS is held ~0.5 s first)
  cuts.push({ id: 'back', tb: backIn, td: 0.4, kind: 'tear', from: { page: 'catch', scheme: 'red' }, to: FRONT_L, x: 540, y: 300, seed: 37 });
  T.backIn = backIn; T.backSettle = backIn + 0.4;
  T.sub0 = Math.min(En(L6, 5, -0.25), E - 2.05);              // the subscribe card (runs 1.3x faster than its kit timing: SUBK in main.ts)
  T.sub1 = T.sub0 + 2.3 / 1.3;
  cuts.push({ id: 'dim', tb: T.sub0 - 0.1, td: 0.2, kind: 'dim', from: FRONT_L, to: FRONT_L, x: 0, y: 0, seed: 1 });
  T.undim = Math.min(T.sub1 - 0.05, E - 0.75);
  T.seamType0 = E - 0.62;                                     // "A 44 GB" is struck again: the last frame is the first frame

  // ---- the pace table: every instant a quarter of the picture changes
  const visuals = [...cuts.filter((c) => c.kind !== 'dim').map((c) => c.tb + c.td * 0.5), T.zoom + T.zoomD * 0.5, T.sub0, T.undim].sort((a, b) => a - b);
  const gaps: [number, number, number][] = [];
  let prev = 0;
  for (const v of visuals) { gaps.push([v - prev, prev, v]); prev = v; }
  gaps.push([E - prev, prev, E]);
  // the return visit of the front page: the headline is blank again and types only its first row ("A 44 GB", one instant per letter 75 ms apart, a space takes the next letter's instant;
  // the last letter lands 0.32 s before E, so that the last frame equals frame 0)
  const seam: number[] = [];
  { const row0 = HEAD_ROWS[0]!.text; let n = 0; for (const ch of row0) { seam.push(T.seamType0! + 0.075 * n); if (ch !== ' ') n++; } }
  const ask = ASK_ROWS.map((row) => rowTimes(L6, row.text, row.words, 0.02));
  // the question is erased again by backspacing, last letter first (30 ms a letter), so that the page is blank for the loop's first row
  const nAsk = ASK_ROWS.reduce((a, r) => a + r.text.length, 0);
  T.askErase0 = T.seamType0! - 0.1 - 0.03 * nAsk;
  let q = 0;
  const askGone: number[][] = ASK_ROWS.map((row) => row.text.split('').map(() => 0));
  for (let r = ASK_ROWS.length - 1; r >= 0; r--) for (let i = ASK_ROWS[r]!.text.length - 1; i >= 0; i--) askGone[r]![i] = T.askErase0! + 0.03 * q++;
  return { E, P, T, cuts, head, pain, seam, ask, askGone, sets, setT, visuals, gaps };
}
