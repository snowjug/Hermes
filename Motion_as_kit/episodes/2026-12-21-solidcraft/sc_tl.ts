// The SolidCraft video's event timing: DOM-free, a pure function of the aligned lyrics. Imported by the plate (scenes/main.ts) AND by tools/dump_events.mjs, which writes
// data/events.json for sfx_cues.py, so a picture event and its sound can never drift apart. Times in seconds.
export interface LWord { w: string; start: number; end: number }
export interface LLine { text: string; start: number; end: number; words: LWord[] }
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const fold = (s: string) => s.toLowerCase().replace(/[\u2019]/g, "'");   // the engine's Lyrics.find: case-insensitive, punctuation kept

export function makeTimes(lines: LLine[]) {
  const line = (q: string) => { const l = lines.find((x) => fold(x.text).includes(fold(q))); if (!l) throw new Error(`line not found: ${q}`); return l; };
  const word = (q: string, w: string, nth = 0) => { const x = line(q).words.filter((y) => norm(y.w) === norm(w))[nth]; if (!x) throw new Error(`word not found: ${w} in ${q}`); return x; };
  const s = (q: string, w: string, d = 0, nth = 0) => word(q, w, nth).start + d;
  const e = (q: string, w: string, d = 0, nth = 0) => word(q, w, nth).end + d;
  const Q = ['Change one number', "That's SolidCraft", 'GitHub repo is from', 'Rewind, and the demo', 'Add a standoff', 'Every step lands', 'Change one, like', 'Thicker walls', 'It also lists', 'Export STEP', 'The catch', 'Its disclaimer', 'And CNC', 'Free, open source'];
  const SW: [number, number][] = [
    [s(Q[3]!, 'sketch', -0.05), e(Q[3]!, 'rectangle')], [s(Q[3]!, 'extrude'), e(Q[3]!, 'extrude', 0.35)], [s(Q[3]!, 'round'), e(Q[3]!, 'corners', 0.1)], [s(Q[3]!, 'shell'), e(Q[3]!, 'hollow', 0.5)],
    [s(Q[4]!, 'standoff', -0.1), s(Q[4]!, 'standoff', 0.5)], [s(Q[4]!, 'repeat'), e(Q[4]!, 'times', 0.15)], [s(Q[4]!, 'cut'), e(Q[4]!, 'ports', 0.5)], [s(Q[4]!, 'vents', -0.15), e(Q[4]!, 'vents', 0.45)], [s(Q[4]!, 'engrave'), e(Q[4]!, 'name')],
  ];
  const rep0 = s(Q[6]!, 'rebuilds');
  return {
    // hook
    n24: s(Q[0]!, '24'), n32: s(Q[0]!, '32'), number: s(Q[0]!, 'number'), rebuilds: s(Q[0]!, 'rebuilds'), rise0: s(Q[0]!, '32', 0.25), rise1: s(Q[0]!, '32', 2.35),
    // title and proof
    title0: s(Q[1]!, "SolidCraft's", -0.12), title1: s(Q[1]!, "SolidCraft's", 0.5), titleOut: 13.0,
    chipFree: s(Q[1]!, 'free', -0.05), chipOpen: s(Q[1]!, 'open-source', -0.05), chipCad: s(Q[1]!, 'parametric', -0.05), chipHonest: s(Q[1]!, 'honest', -0.1),
    repo0: s(Q[2]!, 'repo', -0.15), stars0: s(Q[2]!, '22,000', -0.1), ring0: s(Q[2]!, 'license', 0.05), ring1: s(Q[2]!, 'apache', 0.2), repoOut: 20.2,
    // the recipe: the history rewinds to an empty design, then plays forward
    rew0: s(Q[3]!, 'Rewind', 0.05), rew1: 21.9, SW,
    // the trick: the voice stops at 'rebuilds' and the replay runs wordless to 46.2
    strip0: 35.7, card0: s(Q[5]!, 'dimension', -0.1), change: s(Q[6]!, 'change'), type1: s(Q[6]!, 'height', 0.55), type2: s(Q[6]!, 'height', 0.85), rep0, rep1: rep0 + 2.36,
    first: rep0 + 0.45, uses: rep0 + 1.45,
    wallType: s(Q[7]!, 'thicker'), wall0: s(Q[7]!, 'number', 0.15), wallEnd: 50.7, cardOut: 51.2,
    // breadth
    g0: 51.95, collapse0: 51.35, motion: s(Q[8]!, 'move', -0.25), joints: s(Q[8]!, 'joints', -0.05), b0: s(Q[8]!, 'sheet', -0.35), unfolds: s(Q[8]!, 'unfolds', -0.15), flat: s(Q[8]!, 'flat', -0.1),
    p0: s(Q[9]!, 'Export', -0.15), chipStep: s(Q[9]!, 'STEP', -0.05), chipStl: s(Q[9]!, 'STL', -0.05), chipMf: s(Q[9]!, '3MF', -0.05), chipDesk: s(Q[9]!, 'desktop', -0.05), chipSlicer: s(Q[9]!, 'slicer', -0.2),
    p1: s(Q[10]!, 'catch', -0.7), subMid: 54.6,
    // the catch
    tag1: s(Q[10]!, 'docs', -0.1), tag2: s(Q[11]!, 'results', -0.15), tag3: s(Q[12]!, 'CNC', -0.15),
    // payoff
    endTitle: 79.5, endFree: s(Q[13]!, 'Free', -0.05), endOpen: s(Q[13]!, 'open', -0.05), endBrowser: s(Q[13]!, 'browser', -0.05), endInstall: s(Q[13]!, 'install', -0.1), sub: s(Q[13]!, 'Subscribe', -0.05), day: e(Q[13]!, 'day'),
  };
}
export type Times = ReturnType<typeof makeTimes>;
