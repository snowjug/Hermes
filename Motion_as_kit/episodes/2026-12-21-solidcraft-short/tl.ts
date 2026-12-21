// The timeline of the SolidCraft Short as a PURE function of the word timings and the beat grid (no imports, no DOM): the plate (scenes/main.ts) and the cue sheet (sfx_cues.py, through
// tools/dump_events.mjs -> data/events.json) both read it, so every sound sits on the thing the plate draws.
//
// The Short is a WORK ORDER that is worked off panel by panel. Every panel swap is a CUT (a flood, a plate that drops, a hazard-stripe wipe, venetian slats); a cut changes at least a quarter of the picture
// within 0.3 s, so the pace rule (a new visual at least every 3.5 s, measured on a 48x84 grey copy) holds; `gaps` below lists the stretches between visuals.
//   hook      frame 0   the empty ink grid, the headline FREE CAD. / ONE NUMBER. is typed, the Pi 4 case assembles itself on the grid, the counter rolls 24 -> 32 mm and the case rises with it;
//                       it lands on "rebuilds" (flood to hazard yellow), REDRAW IT ALL is struck and NOT NEEDED stamped
//   name      "That's SolidCraft:" the name plate drops
//   github    "open source, MIT or Apache, over 22,000 stars": the project's page recreated, the licence and the stars ringed
//   ticket    "In its own demo:" the work-order ticket (a Raspberry Pi 4 case, the project's own demo)
//   build     "sketch, extrude, round the corners, shell it hollow. Add four standoffs, then ports, vents, even the name.": the eight steps 01..08 (the demo's own captions), one stamp each
//   timeline  "Every step lands on a timeline": nine feature tiles land one after another, the height parameter waits
//   dialog    "Change the height from 24 to 32": the Parameters dialog, the field is edited, OK
//   rebuild   "and the whole timeline rebuilds": the ripple runs along the timeline, the case rises to 32 mm and every feature follows
//   catch1    "The catch: its docs say it's early"      catch2  "so check results before you rely on them"
//   cta       "What would you design first?" is typed, the subscribe card, the last 0.9 s REWIND: the case un-builds into the empty grid of frame 0 (the loop)

export interface Wd { w: string; start: number; end: number }
export interface Ln { text: string; start: number; end: number; words: Wd[] }
export type SceneId = 'hook' | 'name' | 'github' | 'stars' | 'ticket' | 'build' | 'timeline' | 'dialog' | 'rebuild' | 'catch1' | 'catch2' | 'cta';
export type SchemeId = 'ink' | 'yellow' | 'bone' | 'steel';
/** `cam` = the camera preset of a build panel */
export interface SceneRef { scene: SceneId; scheme: SchemeId; cam?: number }
export type CutKind = 'flood' | 'press' | 'stripe' | 'slats' | 'dim';
export interface Cut { id: string; tb: number; td: number; kind: CutKind; from: SceneRef; to: SceneRef; x: number; y: number; seed: number; rim?: string }

/** the eight steps of the build, shortened from the captions of docs/screenshots/demo.mp4 (a step is on screen for 0.4-1.8 s: two words at most when the window is under a second) */
export const STEPS: { n: number; id: string; label: string; sub?: string }[] = [
  { n: 1, id: 'sketch', label: 'SKETCH' },
  { n: 2, id: 'extrude', label: 'EXTRUDE' },
  { n: 3, id: 'round', label: 'ROUND CORNERS' },
  { n: 4, id: 'shell', label: 'SHELL IT, OPEN ON TOP' },
  { n: 5, id: 'standoff', label: 'STANDOFFS' },
  { n: 6, id: 'ports', label: 'SIDE PORTS' },
  { n: 7, id: 'vents', label: 'VENT SLOTS' },
  { n: 8, id: 'name', label: 'ENGRAVE "Pi 4"' },
];
/** the nine feature tiles of the timeline (the history strip of the demo has more; these are the kinds of feature the Short builds) */
export const TILES = ['sketch', 'extrude', 'fillet', 'shell', 'standoff', 'pattern', 'ports', 'vents', 'text'] as const;
export const HEAD_ROWS = ['FREE CAD.', 'ONE NUMBER.'];
export const ASK_ROWS = ['WHAT WOULD YOU', 'DESIGN FIRST?'];

export interface Times {
  E: number; P: number;
  T: Record<string, number>;
  cuts: Cut[];
  /** the strike instant of each character of the hook headline rows, the question rows and the instants they are erased */
  head: number[][]; ask: number[][]; askGone: number[][];
  /** the instant each step's numeral stamps, and the window it stays */
  steps: { n: number; t0: number; t1: number }[];
  /** the landing instant of each timeline tile (the first time, "every step lands on a timeline") and of its ripple light (the rebuild) */
  tiles: number[]; ripple: number[];
  /** the instants that count as "a new visual" (cuts and the rewind), for the pace table */
  visuals: number[];
  gaps: [number, number, number][];
}

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function makeTimes(lines: Ln[], beats: number[], E: number): Times {
  const P = beats.length > 1 ? beats[1]! - beats[0]! : 0.612;
  const wd = (li: number, wi: number): Wd => {
    const l = lines[li], w = l?.words[wi];
    if (!l || !w) throw new Error(`no word ${li}.${wi}`);
    return w;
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
  const ref = (scene: SceneId, scheme: SchemeId, cam?: number): SceneRef => (cam === undefined ? { scene, scheme } : { scene, scheme, cam });

  // ---- B1 the hook (line 0): the headline types from frame 0, the case assembles, the counter rolls 24 -> 32 mm and lands on "rebuilds"
  const rowTimes = (text: string, t0: number, t1: number) => {
    const out: number[] = [], idx: number[] = [];
    for (let i = 0; i < text.length; i++) if (text[i] !== ' ') idx.push(i);
    const m = Math.max(1, idx.length - 1);
    let k = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === ' ') { out.push(t0 + ((t1 - t0) * Math.min(k, m)) / m - 0.001); continue; }
      out.push(t0 + ((t1 - t0) * k) / m); k++;
    }
    return out;
  };
  T.row0 = -0.30; T.row0e = -0.05;                                     // "FREE CAD." is typed in the last 0.30 s before frame 0 (main.ts shows that pre-roll at the end of the file): frame 0 shows it complete, and the loop closes without a pop
  T.row1 = Math.max(0.42, S(0, 1, -0.06)); T.row1e = Math.max(T.row1 + 0.5, En(0, 2, 0.02));        // "one number" is typed as it is said
  const head: number[][] = [rowTimes(HEAD_ROWS[0]!, T.row0, T.row0e), rowTimes(HEAD_ROWS[1]!, T.row1, T.row1e)];
  T.caseIn0 = 0.16; T.caseIn1 = 0.92;                                 // the Pi case assembles on the grid (a 0.75 s fast build); the sounds hang on these
  T.caseFwd0 = -0.05;                                                  // the forward assembly runs from here: frame 0 already shows the slab rising (k = 0.05 / 0.97)
  T.caseVis0 = -0.28;                                                  // the loop pre-roll: the slab grows out of the empty grid from here to frame 0 (the rewind shrinks it to nothing just before): no pop at the seam
  T.cnt0 = -0.22;                                                     // the counter "24 mm" pops in 0.22 s before the loop point (the pre-roll, t < 0) and is at rest on frame 0, so the wrap hands over to frame 0 without a jump (CT-S6)
  T.cntRoll0 = Math.max(1.24, S(0, 4));                               // it starts to roll at "this free CAD"
  T.land = Math.max(T.cntRoll0 + 0.9, nbar(S(0, 11, -0.2), 0.25));    // 32 lands on the bar line of the drop, just before "rebuilds"
  T.tag0 = Math.max(T.cnt0 + 0.2, S(0, 6));                           // the REDRAW IT ALL tag slides in on "CAD," (~1.45 s): it is read for ~0.9 s before the strike
  T.strike0 = T.land + 0.02; T.strike1 = T.strike0 + 0.16;            // the strike-through (NOT NEEDED needs ~1 s to be read: it lands 0.1 s earlier)
  T.notNeeded = nbt(T.strike1 + 0.05, 0.08);                          // the NOT NEEDED stamp
  const nameIn = Math.max(T.notNeeded + 0.45, S(1, 0, -0.1));
  cuts.push({ id: 'land', tb: T.land - 0.1, td: 0.28, kind: 'flood', from: ref('hook', 'ink'), to: ref('hook', 'yellow'), x: 330, y: 560, seed: 3, rim: 'bone' });

  // ---- B2 the proof (line 1): the name plate drops, the project's page is recreated and "and the web." of its tagline highlighted (the voice says "runs in your browser"), then the stars are counted up on a panel of their own (the line is 5.7 s long: three visuals)
  // the hazard-stripe wipes run 0.34 s on an inOutQuad (a band that moves 40-50 px between two sub-samples instead of 80-100): their middle stays where it was
  // a plate that drops (press) takes 0.32 s so that its settle can be seen (M16): it starts earlier and its contact (60 % of the cut, where the thud sits) stays on the instant the 0.26 s version had
  const PRESS_TD = 0.32;
  const pressTb = (tb: number, td: number) => tb + 0.6 * td - 0.6 * PRESS_TD;
  cuts.push({ id: 'name', tb: pressTb(nameIn, 0.26), td: PRESS_TD, kind: 'press', from: ref('hook', 'yellow'), to: ref('name', 'ink'), x: 540, y: 0, seed: 5 });
  T.nameStamp = nameIn + 0.26;                                        // SOLID is punched; CRAFT follows 0.18 s later
  T.nameCraft = T.nameStamp + 0.18;
  const ghIn = Math.max(T.nameStamp + 0.5, S(1, 2, -0.14));
  cuts.push({ id: 'gh', tb: ghIn - 0.02, td: 0.34, kind: 'stripe', from: ref('name', 'ink'), to: ref('github', 'bone'), x: 0, y: 0, seed: 7 });
  T.ghSettle = ghIn + 0.32;
  T.ghType0 = T.ghSettle - 0.05;                                      // the repository name is typed
  T.badge0 = Math.max(S(1, 2), T.ghSettle + 0.04);                    // the licence badge slams in on "open" (as soon as the stripe wipe has cleared the card)
  T.webHl0 = S(1, 4, -0.1); T.webHl1 = T.webHl0 + 0.5;                // "runs": the highlighter sweeps "and the web." (README F1: "... Linux and the web."; the site: "... and in a browser"); a click ripple opens it
  T.glint0 = S(1, 7, 0.14);                                           // "browser,": a glint crosses the licence badge
  const stIn = Math.max(T.webHl1 + 0.5, nbar(S(1, 8, -0.06), 0.2));   // the stars cut falls on the bar line 7.547 as "over" begins
  cuts.push({ id: 'stars', tb: stIn - 0.04, td: 0.28, kind: 'flood', from: ref('github', 'bone'), to: ref('stars', 'yellow'), x: 680, y: 460, seed: 8, rim: 'yellow' });   // M9: the yellow highlighter swells into the yellow star panel
  T.starsSettle = stIn + 0.26;
  T.starRoll0 = Math.max(T.starsSettle, S(1, 9, -0.04)); T.starRoll1 = Math.max(T.starRoll0 + 0.55, En(1, 9, -0.1));   // "22,000": the star count rolls up
  T.starRing0 = T.starRoll1 - 0.02; T.starRing1 = T.starRing0 + 0.5;
  T.starsDate = T.starsSettle + 0.25;                                 // "AS OF 21 DEC 2026" is up long before the ticket cut

  // ---- B3 the ticket (line 2, "In its own demo:"): the work order of the Pi 4 case. It is the only place that names the case (the voice never says Pi 4): it is up for ~1.5 s, from the beat after "stars."
  const tkIn = nbt(T.starRing1 + 0.18, 0.15);
  cuts.push({ id: 'ticket', tb: tkIn - 0.04, td: 0.34, kind: 'stripe', from: ref('stars', 'yellow'), to: ref('ticket', 'steel'), x: 0, y: 0, seed: 9 });
  T.tkSettle = tkIn + 0.3;
  T.tkStamp = nbt(Math.max(T.tkSettle + 0.1, S(2, 3, -0.05)), 0.08);   // the stamp THE PROJECT'S OWN DEMO lands on "demo:"

  // ---- B4 the build (line 2 from "sketch," and line 3): eight steps, each a stamp on its word
  const gridIn = Math.max(T.tkStamp + 0.3, S(2, 4, -0.34));
  cuts.push({ id: 'grid', tb: gridIn, td: 0.26, kind: 'flood', from: ref('ticket', 'steel'), to: ref('build', 'ink', 0), x: 480, y: 700, seed: 11, rim: 'yellow' });
  const st: number[] = [
    S(2, 4, 0.0),    // 01 sketch,
    S(2, 5, 0.0),    // 02 extrude,
    S(2, 6, 0.0),    // 03 round
    S(2, 9, 0.0),    // 04 shell
    S(3, 2, 0.0),    // 05 standoffs,
    S(3, 4, 0.0),    // 06 ports,
    S(3, 5, 0.0),    // 07 vents,
    S(3, 7, -0.05),  // 08 the name
  ];
  T.pen0 = gridIn + 0.14; T.pen1 = Math.max(T.pen0 + 0.3, st[0]! + 0.18);   // the sketch is drawn
  T.dim0 = T.pen1 - 0.02;                                                       // the dimension tags 95 and 66
  cuts.push({ id: 'ext', tb: pressTb(st[1]! - 0.12, 0.24), td: PRESS_TD, kind: 'press', from: ref('build', 'ink', 0), to: ref('build', 'yellow', 1), x: 540, y: 0, seed: 13 });
  T.extrude0 = st[1]! - 0.02; T.extrude1 = T.extrude0 + 0.34;
  T.edges0 = st[2]! - 0.1;                                                       // the four vertical edges light up, then round
  T.round0 = st[2]! + 0.04; T.round1 = T.round0 + 0.32;
  cuts.push({ id: 'shell', tb: st[3]! - 0.19, td: 0.34, kind: 'stripe', from: ref('build', 'yellow', 1), to: ref('build', 'steel', 2), x: 0, y: 0, seed: 15 });
  T.shell0 = st[3]! + 0.02; T.shell1 = T.shell0 + 0.5;
  cuts.push({ id: 'stand', tb: st[4]! - 0.14, td: 0.24, kind: 'slats', from: ref('build', 'steel', 2), to: ref('build', 'bone', 3), x: 0, y: 0, seed: 17 });
  T.stand0 = st[4]! + 0.02;                                                      // four standoffs rise, 90 ms apart
  cuts.push({ id: 'ports', tb: st[5]! - 0.14, td: 0.24, kind: 'flood', from: ref('build', 'bone', 3), to: ref('build', 'ink', 4), x: 300, y: 760, seed: 19, rim: 'yellow' });
  T.ports0 = st[5]! + 0.02; T.end0 = T.ports0 + 0.3;
  T.vents0 = st[6]! + 0.02;
  T.tilt0 = st[6]! - 0.14; T.tilt1 = st[6]! + 0.3;                              // 07: the camera tilts down onto the floor (no cut: ports, vents and the name share one panel)
  T.text0 = st[7]! + 0.0; T.text1 = Math.max(T.text0 + 0.4, S(3, 8, 0.25));       // "Pi 4" is engraved, left to right
  const steps = st.map((t0, i) => ({ n: i + 1, t0, t1: 0 }));

  // ---- B5 the timeline (line 4): nine tiles land
  const tlIn = nbar(Math.max(T.text1 + 0.35, S(4, 0, -0.1)), 0.12);
  steps.forEach((s, i) => { s.t1 = i + 1 < steps.length ? steps[i + 1]!.t0 : tlIn + 0.26; });      // the last numeral stays until the plate has landed over it
  cuts.push({ id: 'timeline', tb: pressTb(tlIn, 0.26), td: PRESS_TD, kind: 'press', from: ref('build', 'ink', 4), to: ref('timeline', 'steel'), x: 540, y: 0, seed: 23 });
  const tiles: number[] = [];
  const tl0 = tlIn + 0.3, tl1 = Math.max(tl0 + 1.0, En(4, 4, 0.0));
  for (let k = 0; k < TILES.length; k++) tiles.push(tl0 + ((tl1 - tl0) * k) / (TILES.length - 1));
  T.pill = Math.max(tiles[TILES.length - 1]! + 0.15, S(4, 5, 0.0));              // the pill `height = 24 mm` slides under the strip and waits

  // ---- B6 the one number (line 5): the dialog, the edit, OK; the ripple and the rise
  const dlIn = Math.max(T.pill + 0.5, S(5, 0, -0.12));
  cuts.push({ id: 'dialog', tb: dlIn - 0.02, td: 0.28, kind: 'flood', from: ref('timeline', 'steel'), to: ref('dialog', 'bone'), x: 270, y: 678, seed: 25, rim: 'yellow' });   // M9: the yellow pill height = 24 mm grows into the dialog, whose height row is the same yellow
  T.dlSettle = dlIn + 0.26;
  T.dlRow = Math.max(T.dlSettle + 0.1, S(5, 2, -0.05));                           // the height row is picked
  T.dlType0 = Math.max(T.dlRow + 0.3, S(5, 6, -0.08)); T.dlType1 = T.dlType0 + 0.22;   // 32 is typed
  T.dlOk = Math.max(T.dlType1 + 0.2, S(5, 6, 0.36));                              // OK is clicked on "32,": the red 32.0000 stays readable for > 0.5 s before the flood covers it
  const rbIn = Math.max(T.dlOk + 0.3, nbar(T.dlOk + 0.5, 0.4));                     // the drop (the bar line 22.241) falls into the flood, which starts 0.10 s earlier
  cuts.push({ id: 'rebuild', tb: rbIn - 0.10, td: 0.28, kind: 'flood', from: ref('dialog', 'bone'), to: ref('rebuild', 'yellow'), x: 801, y: 924, seed: 27, rim: 'ink' });   // from the OK button (centre 792, 916; the dialog is 3 % pushed by then)
  T.rb0 = rbIn + 0.3;                                                             // the ripple starts at the tile that uses `height` (the extrude)
  const ripple: number[] = [];
  const rEnd = Math.max(T.rb0 + 1.0, S(5, 11, 0.12));
  for (let k = 1; k < TILES.length; k++) ripple[k] = T.rb0 + ((rEnd - T.rb0) * (k - 1)) / (TILES.length - 2);
  ripple[0] = rEnd + 0.04;                                                        // the sketch tile (it uses board_w and board_d, not `height`) stays dark until the REBUILT stamp: the ripple starts at the extrude
  T.rbDone = rEnd;                                                                // the last tile lights as "rebuilds" is said
  T.rebuiltStamp = rEnd + 0.04;

  // ---- B7 the catch (line 6): two stencil warning plates, each with its source
  const c1In = Math.max(T.rebuiltStamp + 0.55, S(6, 0, -0.1));
  cuts.push({ id: 'catch1', tb: c1In - 0.03, td: 0.34, kind: 'stripe', from: ref('rebuild', 'yellow'), to: ref('catch1', 'ink'), x: 0, y: 0, seed: 29 });
  T.catchStamp = c1In + 0.25;                                                     // THE CATCH slams as the band clears it (it used to slam under the band: unseen)
  T.docs = S(6, 3, -0.05);                                                        // THE DOCS SAY:
  T.early0 = S(6, 5, -0.02); T.early1 = T.early0 + 0.3;                           // SOLIDCRAFT IS EARLY. is typed
  const c2In = Math.max(T.early1 + 0.45, S(6, 7, -0.14));
  cuts.push({ id: 'catch2', tb: pressTb(c2In, 0.26), td: PRESS_TD, kind: 'press', from: ref('catch1', 'ink'), to: ref('catch2', 'bone'), x: 540, y: 0, seed: 31 });
  T.dis = c2In + 0.12;                                                            // ITS DISCLAIMER SAYS: (the red plate is never blank for long)
  T.wrong0 = Math.max(T.dis + 0.1, S(6, 9, -0.04)); T.wrong1 = T.wrong0 + 0.34;   // RESULTS CAN BE WRONG.
  T.qual0 = Math.max(T.wrong1 + 0.1, S(6, 11, -0.1)); T.qual1 = T.qual0 + 0.55;   // A QUALIFIED PERSON MUST CHECK THEM.
  T.rely = S(6, 12); T.them = S(6, 14);                                           // the red plate pulses on "rely" and "them." (M21: its tail held 0.9 s with only the stripe moving)

  // ---- B8 the question (line 7), the subscribe card, the rewind
  const ctaIn = Math.max(T.qual1 + 0.5, S(7, 0, -0.12));
  cuts.push({ id: 'cta', tb: ctaIn, td: 0.26, kind: 'slats', from: ref('catch2', 'bone'), to: ref('cta', 'yellow'), x: 0, y: 0, seed: 33 });
  const rowT = (text: string, wi0: number, wi1: number) => rowTimes(text, S(7, wi0, -0.02), En(7, wi1, -0.02));
  T.ctaHit = nbar((S(7, 3) + En(7, 3)) / 2, 0.4);                                 // the bar line of the 'answer' drop (29.588): the picture hits with the music
  // "DESIGN" is struck in a tight burst whose last letter lands on the drop; "FIRST?" follows it
  const askRow1: number[] = [];
  {
    const a0 = S(7, 3, -0.04), a1 = T.ctaHit - 0.02, b0 = T.ctaHit + 0.04, b1 = En(7, 4, -0.02);
    let k = 0;
    for (const ch of ASK_ROWS[1]!) {
      if (ch === ' ') { askRow1.push(a1); continue; }
      askRow1.push(k < 6 ? a0 + ((a1 - a0) * k) / 5 : b0 + ((b1 - b0) * (k - 6)) / 5);
      k++;
    }
  }
  const ask: number[][] = [rowT(ASK_ROWS[0]!, 0, 2), askRow1];
  T.sub0 = Math.min(En(7, 4, -0.1), E - 2.0);                                     // the subscribe card (runs 1.3x faster than its kit timing: SUBK in main.ts)
  T.sub1 = T.sub0 + 2.3 / 1.3;
  cuts.push({ id: 'dim', tb: T.sub0 - 0.1, td: 0.2, kind: 'dim', from: ref('cta', 'yellow'), to: ref('cta', 'yellow'), x: 0, y: 0, seed: 1 });
  T.undim = Math.min(T.sub1 - 0.05, E - 0.9);
  // the rewind: the panel floods back to the ink grid, the question is backspaced away and the part un-builds in the reverse order of the build; the last 0.30 s are the first 0.30 s of the hook (its
  // pre-roll, main.ts), so the last frame is frame 0 minus one frame: the loop is a seam
  T.rew0 = Math.max(T.undim + 0.02, E - 1.0); T.rew1 = E - 0.30;
  T.shrink0 = T.rew1 - 0.167;                                                     // the last slab shrinks to nothing over 32.20-32.367 (inQuad): it no longer vanishes in one frame at the seam
  // the silent series line of the slab: "A NEW TOOL" on the beat after the question, "EVERY DAY" on its yellow pill on the next beat; out before the rewind flood (caps.ts drawSeries, a key for each part in sfx_cues.py)
  T.series0 = nbt(En(7, 4, 0.08), 0.15); T.seriesB = nbt(T.series0 + 0.55, 0.15); T.series1 = T.rew0 - 0.16;
  cuts.push({ id: 'rewind', tb: T.rew0 - 0.05, td: 0.26, kind: 'flood', from: ref('cta', 'yellow'), to: ref('cta', 'ink'), x: 482, y: 760, seed: 35, rim: 'yellow' });
  const nAsk = ASK_ROWS.reduce((a, r) => a + r.length, 0);
  T.askErase0 = T.rew0 - 0.05;
  let q = 0;
  const askGone: number[][] = ASK_ROWS.map((r) => r.split('').map(() => 0));
  for (let r = ASK_ROWS.length - 1; r >= 0; r--) for (let i = ASK_ROWS[r]!.length - 1; i >= 0; i--) askGone[r]![i] = T.askErase0 + (0.5 * q++) / Math.max(1, nAsk - 1);

  // ---- the pace table: every instant a quarter of the picture changes
  const visuals = cuts.filter((c) => c.kind !== 'dim').map((c) => c.tb + c.td * 0.5).sort((a, b) => a - b);
  const gaps: [number, number, number][] = [];
  let prev = 0;
  for (const v of visuals) { gaps.push([v - prev, prev, v]); prev = v; }
  gaps.push([E - prev, prev, E]);
  return { E, P, T, cuts, head, ask, askGone, steps, tiles, ripple, visuals, gaps };
}

export { clamp, norm };
