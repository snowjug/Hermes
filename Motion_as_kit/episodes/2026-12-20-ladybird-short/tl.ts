// The Ladybird Short's TIMELINE: every beat boundary and every anchor of the picture, worked out from the word times (data/lyrics.json) and the music grid
// (data/audio.json). No DOM and no engine imports, so `node tools/dump_events.mjs` can run it too and sfx_cues.py reads exactly the times the plate uses
// (data/events.json). Needs Node >= 22.18 (type stripping) for the dump.
export interface Wd { w: string; start: number; end: number }
export interface Ln { text: string; start: number; end: number; words: Wd[] }
export type WipeKind = 'none' | 'planks' | 'rise' | 'flood' | 'blink' | 'iris' | 'tape';
export interface BeatSpec { id: string; t0: number; dur: number; wipe: WipeKind; flood: string }
export interface Hit { t: number; z: number; s: number; n: string }

const norm = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z0-9()]/g, '');

export function makeTimes(lines: Ln[], bs: number[], E: number) {
  const P = bs.length > 1 ? bs[1]! - bs[0]! : 0.5556;
  const word = (li: number, q: string, n = 0): Wd => {
    const l = lines[li];
    const w = l?.words.filter((x) => norm(x.w) === norm(q))[n];
    if (!w) throw new Error(`word not found: line ${li} "${q}" #${n}`);
    return w;
  };
  const s = (li: number, q: string, n = 0, d = 0) => word(li, q, n).start + d;
  const e = (li: number, q: string, n = 0, d = 0) => word(li, q, n).end + d;
  /** the first beat at or after t */
  const nbA = (t: number) => bs.find((b) => b >= t - 1e-6) ?? t;
  /** the first bar line (every 4th beat from the first) at or after t */
  const barA = (t: number) => bs.filter((_, i) => i % 4 === 0).find((b) => b >= t - 1e-6) ?? t;
  /** the beat nearest t */
  const nb = (t: number) => bs.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a), bs[0] ?? t);
  const T: Record<string, number> = {};
  const lead = 0.30;                                   // a wipe starts this long before the line's first word: it has landed when the voice does

  // ---- 1  HOOK: WHAT IF A WEBSITE TURNS HOSTILE? is typed as the voice says it; the poster inverts on 'turns'; the red band is poured behind HOSTILE?
  const hk = ['what', 'if', 'a', 'website', 'turns', 'hostile'].map((q) => word(0, q));
  const hkStart = hk.map((w, i) => (i === 0 ? -0.1 : w.start)), hkEnd = hk.map((w) => w.end);
  T.hostile = hk[5]!.start; T.scratch = T.hostile; T.turns = hk[4]!.start;   // `scratch` = the start of the last typed word (the band is poured before it)
  T.dropRooms = barA(s(2, 'sites') - 0.12);          // the music's drop at the twelve rooms: the grid slams in on the bar line

  // ---- the beats
  const b: BeatSpec[] = [];
  const add = (id: string, t0: number, dur: number, wipe: WipeKind, flood = '') => { b.push({ id, t0, dur, wipe, flood }); T[id] = t0; };
  add('hook', 0, 0, 'none');
  add('hook2', s(0, 'turns') - 0.14, 0.50, 'planks');
  add('card', e(0, 'hostile') + 0.10, 0.52, 'planks');
  add('docs', s(0, 'designed') - 0.15, 0.42, 'rise');
  add('stats', lines[1]!.start - 0.26, 0.42, 'tape');             // a swipe of hazard tape drags the orange slab in
  add('rooms', T.dropRooms - 0.34, 0.52, 'planks');
  add('lock', s(2, 'sandboxed') - 0.30, 0.30, 'blink', 'ink');
  add('alarm', lines[3]!.start, 0.34, 'flood', 'red');           // on the bar line 11.31: check_video samples the frame at k/2 + 0.23 s (ffmpeg fps=2 keeps the last frame of each slot): the red flood must not hold one (11.23, 11.73)
  add('close', barA(s(3, 'it') - 0.35), 0, 'none');              // a match cut on the bar line: the camera dives into the hostile room (the alarm beat zooms through its last 0.4 s) and it becomes the close-up
  add('pipe', lines[4]!.start - 0.08, 0.42, 'rise');
  add('seal', barA(s(4, 'into') - 0.35), 0.34, 'iris');          // the decoder cell has split off; its dark world opens from it (a circle), no black blink
  add('alpha', lines[5]!.start - lead, 0.40, 'flood', 'amber');
  add('some', s(5, 'some') - 0.14, 0.50, 'planks');
  add('nopro', s(5, 'makers') - 0.34, 0.50, 'rise');
  add('ask', lines[6]!.start - 0.36, 0.42, 'tape');               // the same tape, dragged back from the right
  add('ask2', lines[7]!.start - 0.36, 0.40, 'tape');              // and once more from the left: the second question (an easy, specific answer: which site?)
  const sub0 = Math.max(e(7, 'first') + 0.35, E - 3.15);
  add('end', sub0, 0.28, 'blink', 'ink');
  T.sub0 = sub0 + 0.30; T.sub1 = Math.min(E - 0.75, T.sub0 + 2.45); T.subK = Math.max(1, 2.45 / (T.sub1 - T.sub0));   // the kit's card plays at subK x so that it ends before the loop

  // ---- 2  the card (a browser window): the name types in on the second half of 'Ladybird', FREE stamps on 'free'
  T.url = T.card + 0.62; T.name = s(0, 'ladybird') + 0.20; T.free = s(0, 'free');
  // ---- 3  the docs quote: its lines slam in on 'designed' / 'for' / 'that', HOSTILE is marked on 'docs'
  T.q0 = s(0, 'designed'); T.q1 = s(0, 'for'); T.q2 = s(0, 'that'); T.q3 = s(0, 'its'); T.qDocs = s(0, 'docs'); T.qSay = s(0, 'say');
  // ---- 4  the stats slab: the licence is ringed on 'source', the star number rolls in and is ringed, NON-PROFIT is stamped on 'non-profit'
  T.cnt0 = T.stats + 0.10; T.cnt1 = T.cnt0 + 0.95;
  T.bsd = s(1, 'source'); T.nonprofit = s(1, 'nonprofit');
  T.ringLic = s(1, 'source', 0, 0.05); T.ringStar = Math.max(T.ringLic + 0.45, T.cnt1 + 0.05); T.npStamp = T.nonprofit - 0.02;     // ring, ring, then the stamp is the last event of the beat

  // ---- 5  the rooms: 12 slabs slam in on the bar line (diagonal wave from the top left); lights out, four walls and a padlock on every room on "sandboxed"
  T.roomsGo = T.dropRooms;
  const roomAt = (r: number, c: number) => T.roomsGo + (r * 1.0 + c * 0.8) * 0.07;
  T.lockGo = T.lock + 0.16;
  T.lockW0 = nbA(T.lockGo + 0.25); T.lockW1 = T.lockW0 + P;          // two more seal waves, on the beat grid (the rooms are never still)

  // ---- 6  an alarm, then one room turns hostile (it swells on 'takes', its room is named on 'room') and pushes at its wall, three times on the beat (reach / little / possible)
  T.wHostile = s(3, 'hostile', 0, -0.05); T.takes = s(3, 'takes'); T.renderer = s(3, 'room'); T.zoom0 = T.close - 0.40;
  const p0 = nbA(T.close + 0.42);
  const pushes = [p0, p0 + P, p0 + 2 * P];                              // the IMPACT of every push is on the beat (the wind-up starts 0.28 s before)
  T.possible = s(3, 'possible'); T.stampLP = pushes[2]! + 0.18;
  // ---- 7  the renderer room (a page with a photo in it), the decoder cell appears in it, splits off, then the cell is sealed
  T.sandboxed4 = s(4, 'sandboxed'); T.helper = s(4, 'helper'); T.decoding = s(4, 'decoding'); T.image = s(4, 'image');
  T.pipeRoom = T.pipe + 0.06; T.pipePhoto = s(4, 'image') - 0.06; T.pipeCell = s(4, 'decoding') - 0.08; T.pipeBits = s(4, 'decoding') + 0.22; T.split = s(4, 'split') - 0.06;
  // ---- 8  the catch: THE CATCH chip on 'The catch', ALPHA on the word 'alpha', the platforms chip on 'Linux'
  T.alphaWord = s(5, 'alpha'); T.alphaIn = T.alphaWord - 0.34; T.catchPop = T.alpha + 0.34; T.platforms = s(5, 'linux') - 0.10;
  T.wSome = s(5, 'some'); T.wont = s(5, "won't"); T.makers = s(5, 'makers'); T.no = s(5, 'no'); T.promises = s(5, 'promises'); T.security = s(5, 'security'); T.yet = s(5, 'yet');
  // the lines of the two plates, each lit while its word is said: [start, end] per line
  const span = (q: string): [number, number] => [s(5, q), e(5, q)];
  const marks = { some: [span('some'), span('sites'), span("won't"), span('work')], nopro: [span('no'), span('promises'), span('about'), span('security'), span('yet')] };
  // ---- 9  the question: a line of the poster per word
  T.would = s(6, 'would'); T.you = s(6, 'you'); T.try = s(6, 'try'); T.an = s(6, 'an'); T.alpha7 = s(6, 'alpha'); T.browser = s(6, 'browser');
  T.which = s(7, 'which'); T.site8 = s(7, 'site'); T.would8 = s(7, 'would'); T.open8 = s(7, 'open'); T.first = s(7, 'first');   // the second question: one poster line per phrase, then the cursor picks a site
  T.drop13 = barA(lines[6]!.start - 0.9);                                  // the music's drop under the question (bar 12): the picture answers it

  // ---- the impacts that kick the whole picture (time, zoom kick, shake px)
  const hits: Hit[] = [];
  const K = (t: number, z: number, sh: number, n: string) => hits.push({ t, z, s: sh, n });
  K(0.02, 0.02, 7, 'open');                                                // the opening hit of the mix (and the release of the loop's riser) has a picture partner
  K(T.hostile, 0.02, 6, 'HOSTILE'); K(T.card + 0.58, 0.014, 5, 'card slam'); K(T.name, 0.012, 4, 'name'); K(T.q0 + 0.05, 0.012, 4, 'quote');
  K(T.cnt1, 0.012, 3, 'counter'); K(T.stats + 0.32, 0.012, 3, 'stats'); K(T.npStamp + 0.13, 0.02, 8, 'non-profit stamp');
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) K(roomAt(r, c) + 0.1, 0.004, 1.5, 'room');
  K(T.lock + 0.56, 0.018, 5, 'locked'); K(T.lockW0, 0.01, 3, 'seal wave 1'); K(T.lockW1, 0.01, 3, 'seal wave 2');
  K(T.alarm + 0.05, 0.016, 5, 'alarm'); K(T.wHostile, 0.02, 6, 'hostile'); K(T.takes + 0.05, 0.016, 6, 'takes'); K(T.close + 0.01, 0.022, 8, 'dive');
  for (const [i, p] of pushes.entries()) K(p, 0.014, 5, `push ${i + 1}`);
  K(T.stampLP + 0.13, 0.022, 9, 'little stamp');
  K(T.split + 0.12, 0.014, 5, 'split'); K(T.seal + 0.55, 0.016, 6, 'seal');
  K(T.catchPop + 0.06, 0.012, 4, 'catch'); K(T.alphaWord + 0.04, 0.02, 7, 'ALPHA'); K(T.some + 0.34, 0.016, 6, 'row 1'); K(T.nopro + 0.38, 0.016, 6, 'row 2 flip'); K(T.drop13, 0.014, 5, 'bar 12');
  K(T.ask + 0.34, 0.012, 4, 'ask'); K(T.ask2 + 0.32, 0.012, 4, 'ask2'); K(T.first + 0.06, 0.012, 4, 'pick');
  hits.sort((x, y) => x.t - y.t);

  return { E, P, bs, T, beats: b, hits, pushes, roomAt, hk: { start: hkStart, end: hkEnd }, marks, nbA, nb, barA };
}

/** the picture's floods and blinks as [from, to, kind]: check_video.py samples a frame every 0.5 s and fails a flat-black or mostly-red one */
export function floodWindows(beats: BeatSpec[]) {
  return beats.filter((x) => x.wipe === 'flood' || x.wipe === 'blink').map((x) => ({ id: x.id, from: x.t0, to: x.t0 + Math.min(0.2, x.dur), kind: x.flood }));
}
