// The Short's timetable: every picture event is anchored to a spoken word (data/lyrics.json). DOM-free, so the plate and
// tools/dump_events.mjs (which writes data/events.json for the SFX sheet) use exactly the same times.
export interface LineT { start: number; end: number; words: { w: string; start: number; end: number }[] }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function makeTimes(lines: LineT[], E: number) {
  const w = (li: number, q: string, nth = 0) => {
    const r = lines[li]!.words.filter((x) => norm(x.w) === norm(q))[nth];
    if (!r) throw new Error(`word not found: line ${li} "${q}"`);
    return r.start;
  };
  const code = w(0, 'code'), change1 = w(1, 'Change'), one = w(1, 'one'), word = w(1, 'word'), blue = w(1, 'blue'), turns = w(1, 'turns');
  const change2 = w(2, 'Change'), and2 = w(2, 'and'), turq = w(2, 'turquoise'), pink = w(2, 'pink');
  const its = w(3, "It's"), cinetic = w(3, 'Cinetic'), free = w(3, 'free'), motion = w(3, 'motion'), forAgent = w(3, 'for');
  const give = w(4, 'Give'), and4 = w(4, 'and'), project = w(4, 'project'), script = w(4, 'script'), anim = w(4, 'animation'), music = w(4, 'music'), exp = w(4, 'export'), check = w(4, 'check');
  const mit = w(5, 'MIT'), over = w(5, 'over'), nine = w(5, '9,000'), stars = w(5, 'stars');
  const catchW = w(6, 'catch'), you = w(6, 'you'), and6 = w(6, 'and'), tools = w(6, 'tools'), python = w(6, 'Python'), ffmpeg = w(6, 'FFmpeg');
  const what = w(7, 'What');

  const T = {
    // hook
    type0: 0.3, type1: 1.05, ascii0: code + 0.02, ascii1: change1 - 0.06,
    // change 1: push in to the placard, edit the word, pull back, repaint (the typing ends ~0.3 s before the pull, so the
    // changed word holds sharp in close-up)
    dive1: change1 - 0.06, sel1: one, del1: one + 0.08, typ1: one + 0.18, typ1b: word + 0.2,
    pull1: blue - 0.06, wave1: turns + 0.04,
    // change 2
    dive2: change2 - 0.08, sel2: change2 + 0.2, del2: change2 + 0.3, typ2: change2 + 0.42, typ2b: change2 + 0.66,
    pull2: and2 - 0.1, wave2: turq - 0.02, burst: pink, orbit: pink - 0.06,
    // the name
    flood1: its - 0.24, name: cinetic, free, motion, agentCard: forAgent - 0.06, cmd: forAgent + 0.22,
    // the brief and the four helps
    slide1: give - 0.24, brief: give + 0.1, slide2: and4 - 0.06, project,
    st1: script - 0.22, st2: anim - 0.24, st3: music - 0.2, st4: exp - 0.24, chip: check + 0.04,
    // proof
    flood2: mit - 0.34, ringMit: mit + 0.16, pushStar: over - 0.04, ringStar: nine, count0: mit + 0.3, count1: mit + 0.85, stars,
    // the catch
    flood3: catchW - 0.24, stamp: catchW, you, slide3: and6 - 0.1, tools, python, ffmpeg,
  // the question, the card, the splash that closes the loop (all counted back from the end; the question has no burned-in
    // caption, the headline is it, so the card can rise while it is asked)
    flood4: what - 0.4, ask: what - 0.02, sub0: E - 2.92, sub1: E - 1.4, endFlood: E - 1.36, endSwap: E - 0.94, endFlood1: E - 0.46,
  };
  // droplet impacts relative to the hook splash: the splash that closes the loop lands at E - hookAge
  const hookAge = 0.45;

  // every new visual (for the pace table): the start of each change that repaints a quarter of the frame
  const visuals = [0, T.dive1, T.pull1, T.wave1, T.dive2, T.pull2, T.wave2, T.burst, T.flood1, T.agentCard, T.slide1, T.slide2, T.st1, T.st2, T.st3, T.st4,
    T.flood2, T.pushStar, T.stars, T.flood3, T.slide3, T.flood4, T.endFlood, E];
  return { E, T, hookAge, visuals };
}
export type Times = ReturnType<typeof makeTimes>;
