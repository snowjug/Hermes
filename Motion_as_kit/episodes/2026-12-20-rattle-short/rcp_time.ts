// The timeline of the Rattle Short, as a PURE function of the word timings and the beat grid (no imports, no DOM): the plate (scenes/main.ts) and the cue sheet (sfx_cues.py, through
// tools/dump_events.mjs -> data/events.json) both read it, so every sound sits on the thing the plate draws.
//
// The printer prints TICKETS. A ticket is a receipt that a thermal printer feeds UPWARD out of its slot, row by row; at every beat of the story the ticket is TORN OFF (it is yanked up and away
// and the next one starts printing): that is the cut, a new panel every ~2-3 s. `p` is the distance from a ticket's leading edge, `L(t)` how much paper of the current ticket is out of the slot.
// A row of height h is fed during [f0, f1]; what is printed on it shows from `a` on. The ONE input of the whole piece is the call v.at(7) on a list of three items: in the BEFORE ticket
// (a typical run-time check: ILLUSTRATION) and in the AFTER ticket (the README's Vec::at: CONSTRUCTED EXAMPLE of the refusal), then v.at(2) goes through (the answer ticket).

export interface Wd { w: string; start: number; end: number }
export interface Ln { text: string; start: number; end: number; words: Wd[] }
export interface Row { id: string; k: number; y: number; h: number; f0: number; f1: number; a: number }
export interface Ticket { k: number; id: string; t0: number; rows: Row[]; len: number }
export interface Pose { yaw: number; pitch: number; roll: number; dolly: number }
export interface Shot { id: string; t0: number; t1: number; a: Pose; b: Pose }

/** layout constants shared with the drawing code (paper px) */
export const LAY = {
  W: 800, M: 36,
  leader: 40, head: 230, counter: 360, hl: 96, gap: 44, gapC: 36, gapD: 4,
  tag: 54, tag2: 86, pad: 20, code: 58, listL: 226, chk: 80, req: 80, input: 110, ruler: 262, rulerD: 272, panic: 256, goal: 228,
  reqL: 70, bodyL: 320, noteL: 200,
  heroName: 190, repo: 80, lic: 200, free: 76,
  heroWho: 180, whoSub: 110, whoNote: 86,
  starsHero: 300, starsSub: 90,
  dates: 130, cal: 200, under: 110,
  catchL: 108,
  ans1: 64, ans2: 64, ansRuler: 258, ansTot: 140, seal: 124, foot: 100,
};

export const HEADLINE = ['WHERE DID THE', 'BOUNDS CHECK GO?'];
/** the README's Vec::at as an excerpt for the first ticket (the attribute and the braces are left out; the body is the README's own line) */
export const CODE = [
  'pub fn at(&self, index: usize) -> &T',
  '  requires { index < length self.now }',
  '  ensures { specs.IsAt self.now index result.now }',
  '  unsafe { &*self.buffer.as_ptr().add(index) }',
];

export interface Times {
  E: number; P: number;
  tickets: Ticket[];
  rows: Row[];
  byId: Record<string, Row>;
  /** a named time, seconds */
  T: Record<string, number>;
  /** typed headline: [time each char of line 1 / line 2 is struck] */
  type1: number[]; type2: number[];
  shots: Shot[];
  /** the tear-offs (the cuts) and the floods of colour (the slams) */
  tears: number[];
  floods: { t: number; kind: 'red' | 'dark' | 'green' }[];
  /** sounds the cue sheet needs: every row feed */
  feeds: { t0: number; t1: number; h: number; id: string; k: number }[];
  /** index of the ticket that is in the slot at time t */
  ticketAt: (t: number) => number;
  /** the length of paper of the ticket in the slot that is out at time t */
  L: (t: number) => number;
  /** the paper out of the slot of ticket k at time t */
  Lk: (k: number, t: number) => number;
}

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sstep = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export function makeTimes(lines: Ln[], beats: number[], E: number): Times {
  const P = beats.length > 1 ? beats[1]! - beats[0]! : 0.4;
  const wd = (li: number, wi: number): Wd => {
    const l = lines[li], w = l?.words[wi];
    if (!l || !w) throw new Error(`no word ${li}.${wi}`);
    return w;
  };
  const S = (li: number, wi: number, d = 0) => wd(li, wi).start + d;
  const En = (li: number, wi: number, d = 0) => wd(li, wi).end + d;
  /** the nearest beat when one is within `tol` of t, else t itself (a hit stays on its word when no beat is that close) */
  const nbt = (t: number, tol = 0.08) => {
    let b = beats[0] ?? t;
    for (const x of beats) if (Math.abs(x - t) < Math.abs(b - t)) b = x;
    return Math.abs(b - t) <= tol ? b : t;
  };
  const T: Record<string, number> = {};

  // ---- the tear-offs: the start of every ticket after the first (on a beat when one is within 0.15 s of the word it follows)
  const tr: number[] = [];
  T.moved = 0;   // set below (the hook), the first tear waits for it
  // ---- tickets and rows
  const tickets: Ticket[] = [];
  const rows: Row[] = [];
  const byId: Record<string, Row> = {};
  let cur!: Ticket, y = 0, tp = -1e9;
  const begin = (id: string, t0: number) => { cur = { k: tickets.length, id, t0, rows: [], len: 0 }; tickets.push(cur); y = 0; tp = t0 + 0.03; };
  const pre = (id: string, h: number) => { const r = { id, k: cur.k, y, h, f0: -100, f1: -100, a: -100 }; push(r); y += h; };
  const push = (r: Row) => { cur.rows.push(r); rows.push(r); byId[r.id] = r; cur.len = y + r.h; };
  /** a row fed from `at` (not before the previous row is fed) over `dur`; its print shows from `a` (default: from the start of the feed) */
  const row = (id: string, h: number, at: number, dur: number, a?: number): Row => {
    const f0 = Math.max(at, tp + 0.012), f1 = f0 + dur;
    const r = { id, k: cur.k, y, h, f0, f1, a: a ?? f0 };
    push(r); y += h; tp = f1;
    return r;
  };

  // ---- ticket 0: the hook (L0): a receipt is already out at frame 0 (the counter box clear of the printer's lip, the two headline rows blank), so 'WHERE DID THE' is readable the moment its
  //      first key is struck; the headline is typed as the voice says it, the counter rolls 1 -> 0 and is stamped MOVED. The loop's last ticket ends with the same blank rows, so frame 0 = the last frame.
  begin('hook', -1e9);
  pre('leader', LAY.leader); pre('head', LAY.head); pre('counter', LAY.counter);
  const h0 = S(0, 0);
  pre('hl1', LAY.hl); pre('hl2', LAY.hl); pre('gap0', LAY.gap);
  const typeWord = (li: number, wi: number, n: number, out: number[]) => {
    const w = wd(li, wi), d = Math.max(0.12, w.end - w.start) * 0.92;
    for (let i = 0; i < n; i++) out.push(w.start + (d * i) / Math.max(1, n));
  };
  const type1: number[] = [], type2: number[] = [];
  typeWord(0, 0, 5, type1); type1.push(S(0, 1) - 0.02); typeWord(0, 1, 3, type1); type1.push(S(0, 2) - 0.02); typeWord(0, 2, 3, type1);
  typeWord(0, 3, 6, type2); type2.push(S(0, 4) - 0.02); typeWord(0, 4, 5, type2); type2.push(S(0, 5) - 0.02); typeWord(0, 5, 3, type2);
  T.hook0 = h0;                                  // the first key
  T.strike = S(0, 3, 0.05);                      // the red marker strikes the 1 ("bounds")
  T.roll0 = S(0, 4, 0.02);                       // the counter rolls 1 -> 0 over "check"
  T.roll1 = Math.max(T.roll0 + 0.42, En(0, 4, 0.12));
  T.moved = nbt(Math.max(T.roll1 + 0.1, S(0, 5, 0.05)), 0.12);   // the MOVED stamp lands on a beat when one is that close, else on the word

  // ---- ticket 1: the code (L1): FROM THE README, four printed lines, then the list: "reads one item from a list" (the pointer picks item 1)
  tr[1] = nbt(Math.max(T.moved + 0.55, S(1, 0) + 0.35), 0.15);
  begin('code', tr[1]!);
  const tagB = row('tagB', LAY.tag, tr[1]! + 0.04, 0.14);
  row('padB', LAY.pad, tagB.f1 + 0.01, 0.04);
  const codeStart = tp + 0.02, codeStep = 0.1;
  for (let k = 0; k < CODE.length; k++) row(`code${k}`, LAY.code, codeStart + codeStep * k, 0.07);
  row('gapB', LAY.gap, tp + 0.02, 0.06);
  const listL = row('listL', LAY.listL, Math.max(S(1, 3, -0.1), tp + 0.02), 0.22);
  T.listPtr0 = Math.max(S(1, 3, 0.0), listL.f1 + 0.02);   // the pointer slides to item 1 over "one item"
  T.listPtr1 = Math.max(S(1, 4, 0.08), T.listPtr0 + 0.25);

  // ---- ticket 2: LOOK: the body of the function, large, ringed in red marker, "no bounds check" written under it
  tr[2] = nbt(S(1, 8, -0.1), 0.15);
  begin('look', tr[2]!);
  const tagL = row('tagL', LAY.tag, tr[2]! + 0.04, 0.14);
  row('reqL', LAY.reqL, tagL.f1 + 0.02, 0.1);
  row('bodyL', LAY.bodyL, tp + 0.04, 0.12);
  T.lookBr0 = S(1, 9, -0.05);                   // the red ring round the body is drawn over "no bounds"
  T.lookBr1 = En(1, 10, 0.05);
  const noteL = row('noteL', LAY.noteL, Math.max(S(1, 9), tp + 0.02), 0.14);
  T.noCheck0 = Math.max(S(1, 10), noteL.f1);    // "no bounds check" is written in marker over "bounds check"
  T.noCheck1 = En(1, 11, 0.1);
  row('gapL', LAY.gap, noteL.f1 + 0.02, 0.06);

  // ---- ticket 3: BEFORE (L2): a typical run-time check, the SAME input (ILLUSTRATION): the pointer runs past the end of the list, CRASH
  tr[3] = nbt(S(2, 0), 0.15);
  begin('before', tr[3]!);
  const tagC = row('tagC', LAY.tag, tr[3]! + 0.04, 0.14);
  row('chkC', LAY.chk, tagC.f1 + 0.02, 0.1);
  const inC = row('inC', LAY.input, tp + 0.02, 0.14);                  // the first content rows are printed right after the tag: no stub ticket
  const rulC = row('rulC', LAY.ruler, inC.f1 + 0.02, 0.24);
  T.ptrC0 = rulC.f1 + 0.02;
  T.crash = nbt(S(2, 6, 0.0), 0.1);             // the pointer reaches the end of the list on "crashes": the stamp lands here
  T.ptrC1 = T.crash - 0.12;
  T.panicType0 = T.crash + 0.1;                 // the crash message is typed by character from here (14 ms per char)
  row('panic', LAY.panic, Math.max(T.crash - 0.32, rulC.f1 + 0.02), 0.24);   // blank paper first: the message is typed onto it
  row('gapC', LAY.gapC, tp + 0.01, 0.06);

  // ---- ticket 4: AFTER (L3): the README's Vec::at, the SAME input (CONSTRUCTED EXAMPLE): the caller has to prove 7 < 3
  //   "Here, each caller must prove the index is in range."  the contract is ringed on "each caller", the proof zone slides in on "must", the pointer ticks 0, 1, 2 through the gate
  //   on "prove the index is" and the 7 is stopped by the gate on "range"; "No proof, no build." -> BUILD REFUSED
  tr[4] = nbt(S(3, 0), 0.15);
  begin('after', tr[4]!);
  const tagD = row('tagD', LAY.tag2, tr[4]! + 0.03, 0.12);
  const reqD = row('reqD', LAY.req, tagD.f1 + 0.015, 0.08);
  T.ringReq = S(3, 1);
  const inD = row('inD', LAY.input, reqD.f1 + 0.015, 0.1);
  const rulD = row('rulD', LAY.rulerD, inD.f1 + 0.015, 0.2);   // the ruler is out early: the mechanism gets ~1.6 s of the sentence
  T.zone = rulD.f1 + 0.06;                       // the green bracket "index < 3" slides in
  T.tickSp = 0.3;
  T.tick0 = T.zone + 0.3;
  T.gateHit = nbt(S(3, 9, -0.05), 0.12);
  row('goal', LAY.goal, rulD.f1 + 0.02, 0.36, Math.max(T.gateHit + 0.1, S(4, 0) - 0.05));   // fed right after the ruler as BLANK paper (its text prints later): the ruler's labels stay clear of the printer's lip while the mechanism plays
  T.noProof = S(4, 0);
  T.refused = nbt(S(4, 3, 0.02), 0.1);          // BUILD REFUSED lands on "build"
  row('gapD', LAY.gapD, tp + 0.02, 0.08);

  // ---- tickets 5-8: the proof beat (L5): licence, who, stars (counted up), created: text and shapes only, no logo
  tr[5] = nbt(S(5, 0), 0.15);
  begin('licence', tr[5]!);
  const tagE = row('tagE', LAY.tag, tr[5]! + 0.04, 0.14);
  row('heroName', LAY.heroName, tagE.f1 + 0.02, 0.2);                                   // "Rattle,"
  row('projRepo', LAY.repo, tp + 0.04, 0.12);
  const lic = row('projLic', LAY.lic, tp + 0.02, 0.2);                                  // Apache-2.0 is out before "free,": the ring waits for "open-source"
  T.ringLic = Math.max(S(5, 4, -0.05), lic.f1);                                         // the red ring round Apache-2.0 is drawn over "open-source"
  const freeB = row('freeBar', LAY.free, lic.f1 + 0.02, 0.14, T.ringLic + 0.02);        // the bar is fed as blank paper (Apache-2.0 clear of the lip) and prints as the ring is drawn
  row('gapE', LAY.gap, freeB.f1 + 0.02, 0.06);

  tr[6] = nbt(S(5, 5, -0.03), 0.15);
  begin('who', tr[6]!);
  const tagW = row('tagW', LAY.tag, tr[6]! + 0.04, 0.14);
  row('heroWho', LAY.heroWho, tagW.f1 + 0.02, 0.2);                                     // "Anthropic"
  row('whoNote', LAY.whoNote, tp + 0.03, 0.12);                                         // the disclaimer right under it: readable for over a second
  row('whoSub', LAY.whoSub, tp + 0.03, 0.14);                                           // "research preview." (underlined while it is spoken)
  T.underBy0 = S(5, 6, 0.0);
  T.underBy1 = En(5, 7, 0.0);
  row('gapW', LAY.gap, tp + 0.02, 0.06);

  tr[7] = nbt(S(5, 8, -0.08), 0.15);
  begin('stars', tr[7]!);
  const tagS = row('tagS', LAY.tag, tr[7]! + 0.04, 0.14);
  row('starsHero', LAY.starsHero, tagS.f1 + 0.02, 0.26);                               // the count box is out before "Over": fed fast, so the digits are on the paper when they start to roll
  T.starsUp0 = Math.max(S(5, 9), tp - 0.04);    // the count rolls up over "23,000"
  T.starsUp1 = En(5, 9, 0.05);
  T.ringStars = T.starsUp1 + 0.02;              // and the ring closes round it on "GitHub stars"
  row('starsSub', LAY.starsSub, tp + 0.03, 0.12);                                       // right after the hero: the digits sit well above the printer's lip while they roll
  row('gapS', LAY.gap, tp + 0.02, 0.06);

  tr[8] = nbt(S(5, 12, -0.1), 0.15);
  begin('created', tr[8]!);
  const tagK = row('tagK', LAY.tag, tr[8]! + 0.03, 0.09);
  row('dates', LAY.dates, tagK.f1 + 0.01, 0.1);
  const cal = row('cal', LAY.cal, tp + 0.01, 0.14);
  T.span0 = cal.f1 + 0.02;                      // the marker draws the span between the two moments over "under three days"
  T.span1 = Math.max(S(5, 15, 0.06), T.span0 + 0.3);
  row('under', LAY.under, T.span0 + 0.04, 0.12);
  row('gapK', LAY.gap, tp + 0.01, 0.06);

  // ---- ticket 9: the catch (L6)
  tr[9] = nbt(S(6, 0), 0.15);
  begin('catch', tr[9]!);
  const tagF = row('tagF', LAY.tag, tr[9]! + 0.04, 0.14);
  row('c1', LAY.catchL, tagF.f1 + 0.02, 0.12);
  row('c2', LAY.catchL, tp + 0.03, 0.12);
  row('c3a', LAY.catchL, Math.max(S(6, 4, -0.1), tp + 0.03), 0.12);
  row('c3b', LAY.catchL, tp + 0.03, 0.12);
  T.boxProd = S(6, 9, -0.05);                   // the red ring round PRODUCTION (and a red slam)
  row('gapF', LAY.gap, tp + 0.02, 0.06);

  // ---- ticket 10: the answer (L7): the same call fixed, v.at(2): 2 < 3 is proved, the build passes, the PROOF stamp
  tr[10] = nbt(S(7, 0), 0.15);
  begin('answer', tr[10]!);
  const tagG = row('tagG', LAY.tag2, tr[10]! + 0.04, 0.12);
  row('ans1', LAY.ans1, tagG.f1 + 0.015, 0.1);
  row('ans2', LAY.ans2, tp + 0.015, 0.1);
  const ansR = row('ansR', LAY.ansRuler, tp + 0.015, 0.2);                             // the ruler is out right after the two lines: no stub ticket while the question is asked
  T.ptr2 = Math.max(ansR.f1 + 0.02, S(7, 5, -0.1));
  T.tick2 = T.ptr2 + 0.28;                       // the pointer lands on cell 2 and ticks green
  const ansT = row('ansT', LAY.ansTot, ansR.f1 + 0.02, 0.2, Math.max(S(7, 7, -0.12), T.tick2 + 0.1));   // blank paper first (the ruler's bracket label stays clear of the lip), the tally prints just before the stamp
  const seal = row('seal', LAY.seal, ansT.f1 + 0.02, 0.2);                             // a clear stretch of paper for the stamp
  T.proof = nbt(S(7, 9, 0.0), 0.1);             // PROOF lands on "proof"
  row('foot', LAY.foot, Math.max(T.proof + 0.08, seal.f1 + 0.04), 0.2);                // the footer is printed under the stamp: the stamped paper rises with it

  // ---- ticket 11: the loop: the printer starts a new receipt; its rows are the rows of ticket 0 (the blank headline rows included): frame 0 is the last frame of the loop
  tr[11] = nbt(T.proof + 0.6, 0.15);
  begin('loop', tr[11]!);
  {
    const room = E - 0.12 - (tr[11]! + 0.3);
    let t2 = tr[11]! + 0.3;
    const add = (id: string, h: number, dur: number) => { const f0 = t2; const r = { id, k: cur.k, y, h, f0, f1: f0 + dur, a: f0 }; push(r); y += h; t2 = f0 + dur + 0.03; };
    add('leader2', LAY.leader, Math.min(0.24, room * 0.17)); add('head2', LAY.head, Math.min(0.3, room * 0.22)); add('counter2', LAY.counter, Math.min(0.36, room * 0.26));
    add('hlb1', LAY.hl, Math.min(0.1, room * 0.07)); add('hlb2', LAY.hl, Math.min(0.1, room * 0.07)); add('gapb', LAY.gap, Math.min(0.08, room * 0.05));
  }
  T.sub0 = tr[11]! + 0.1;                       // the end card rises in the cleared panel as the torn receipt leaves
  T.sub1 = E - 0.42;                            // and drops away (0.35 s) just before the loop
  for (let k = 1; k <= 11; k++) T[`tr${k}`] = tr[k]!;
  const tears = tr.slice(1);

  // ---- the floods: the whole picture slams to a colour on the big beats (a crash, a gate, a refusal, the catch, a proof)
  const floods: Times['floods'] = [{ t: T.crash!, kind: 'red' }, { t: T.gateHit! + 0.04, kind: 'dark' }, { t: T.refused!, kind: 'red' }, { t: T.boxProd!, kind: 'red' }, { t: T.proof!, kind: 'green' }];

  // ---- the shots: the camera CUTS to a new pose on every tear and every slam, and drifts inside a shot
  const cutDefs: [string, number, Pose, Pose][] = [
    ['hook', 0, { yaw: -0.02, pitch: 0.12, roll: 0, dolly: 2300 }, { yaw: 0.03, pitch: 0.125, roll: 0.004, dolly: 2210 }],
    ['code', tr[1]!, { yaw: 0.10, pitch: 0.09, roll: -0.014, dolly: 2240 }, { yaw: 0.07, pitch: 0.095, roll: -0.01, dolly: 2190 }],
    ['look', tr[2]!, { yaw: -0.06, pitch: 0.08, roll: 0.012, dolly: 2160 }, { yaw: -0.04, pitch: 0.085, roll: 0.006, dolly: 2110 }],
    ['before', tr[3]!, { yaw: -0.09, pitch: 0.105, roll: 0.018, dolly: 2260 }, { yaw: -0.06, pitch: 0.10, roll: 0.012, dolly: 2210 }],
    ['crash', T.crash! - 0.02, { yaw: 0.03, pitch: 0.095, roll: -0.01, dolly: 2120 }, { yaw: 0.0, pitch: 0.10, roll: 0.0, dolly: 2170 }],
    ['after', tr[4]!, { yaw: 0.085, pitch: 0.135, roll: -0.012, dolly: 2240 }, { yaw: 0.06, pitch: 0.13, roll: -0.008, dolly: 2190 }],
    ['gate', T.gateHit! - 0.02, { yaw: -0.06, pitch: 0.10, roll: 0.01, dolly: 2130 }, { yaw: -0.03, pitch: 0.10, roll: 0.006, dolly: 2180 }],
    ['refused', T.refused! - 0.03, { yaw: 0.0, pitch: 0.10, roll: 0, dolly: 2090 }, { yaw: 0.01, pitch: 0.10, roll: 0.004, dolly: 2130 }],
    ['licence', tr[5]!, { yaw: 0.04, pitch: 0.115, roll: -0.012, dolly: 2240 }, { yaw: 0.025, pitch: 0.11, roll: -0.008, dolly: 2190 }],
    ['who', tr[6]!, { yaw: -0.04, pitch: 0.095, roll: 0.012, dolly: 2230 }, { yaw: -0.025, pitch: 0.095, roll: 0.008, dolly: 2180 }],
    ['stars', tr[7]!, { yaw: 0.0, pitch: 0.10, roll: 0.0, dolly: 2160 }, { yaw: 0.03, pitch: 0.10, roll: -0.006, dolly: 2210 }],
    ['created', tr[8]!, { yaw: -0.07, pitch: 0.11, roll: 0.012, dolly: 2220 }, { yaw: -0.04, pitch: 0.105, roll: 0.006, dolly: 2180 }],
    ['catch', tr[9]!, { yaw: 0.09, pitch: 0.12, roll: -0.016, dolly: 2240 }, { yaw: 0.06, pitch: 0.115, roll: -0.012, dolly: 2190 }],
    ['answer', tr[10]!, { yaw: -0.06, pitch: 0.11, roll: 0.01, dolly: 2330 }, { yaw: -0.02, pitch: 0.105, roll: 0.0, dolly: 2260 }],
    ['proof', T.proof! - 0.03, { yaw: 0.01, pitch: 0.095, roll: 0, dolly: 2230 }, { yaw: 0.02, pitch: 0.10, roll: 0.004, dolly: 2250 }],
    ['loop', tr[11]!, { yaw: 0.0, pitch: 0.10, roll: 0, dolly: 2290 }, { yaw: -0.02, pitch: 0.12, roll: 0, dolly: 2300 }],
  ];
  const shots: Shot[] = cutDefs.map(([id, t0, a, b], i) => ({ id, t0, t1: cutDefs[i + 1]?.[1] ?? E, a, b }));
  T.cuts = shots.length;
  shots.forEach((s, i) => { T[`cut${i}`] = s.t0; });

  const feeds = rows.filter((r) => r.f0 > -50).map((r) => ({ t0: r.f0, t1: r.f1, h: r.h, id: r.id, k: r.k }));

  const ticketAt = (t: number): number => {
    let k = 0;
    for (const tk of tickets) if (t >= tk.t0) k = tk.k;
    return k;
  };
  const Lk = (k: number, t: number): number => {
    let s = 0;
    for (const r of tickets[k]!.rows) s += r.h * (r.f1 <= r.f0 ? (t >= r.f1 ? 1 : 0) : sstep((t - r.f0) / (r.f1 - r.f0)));
    return s;
  };
  const L = (t: number): number => Lk(ticketAt(t), t);

  return { E, P, tickets, rows, byId, T, type1, type2, shots, tears, floods, feeds, ticketAt, L, Lk };
}
