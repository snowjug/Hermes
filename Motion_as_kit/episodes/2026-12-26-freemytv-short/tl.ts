// The Short's beat table: the one source of truth for the plate (scenes/main.ts) and the sound cue sheet (tools/dump_events.mjs
// writes data/events.json from it). DOM-free, erasable TypeScript only, so plain Node can import it.
export interface Wd { w: string; start: number; end: number }
export interface Ln { text: string; start: number; end: number; words: Wd[] }

export type PanelKind = 'stock' | 'help' | 'switch' | 'shelf' | 'picks' | 'proof' | 'menu' | 'back' | 'catch' | 'ask';
/** one state of the screen panel: `press` is the remote press that brings it in (none for the first and for the slide-in),
 *  `swap` the instant the content changes, `turn` whether the panel turns over */
export interface Panel { kind: PanelKind; press: number | null; swap: number; turn: boolean; key: 'home' | 'ok' }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** cut times land between two frames, so a sub-sampled frame never mixes two states */
export const snap = (t: number) => (Math.floor(t * 30) + 0.5) / 30;
/** flip timing around a swap: the panel turns away, then the new side turns in */
export const FLIP_OUT = 0.17, FLIP_IN = 0.25;

const io = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
/** the BEFORE | AFTER divider across the TV: 1 = at its right edge (all BEFORE), 0.5 = held in the middle, 0 = gone (all AFTER) */
export function splitAt(split: readonly number[], t: number) {
  const [a, b, c, d] = split as [number, number, number, number];
  return 1 - 0.5 * io((t - a) / (b - a)) - 0.5 * io((t - c) / (d - c));
}

export function beats(lines: Ln[], dur: number) {
  const at = (li: number, q: string, nth = 0): Wd => {
    const ws = lines[li]!.words.filter((w) => norm(w.w) === norm(q));
    const w = ws[nth];
    if (!w) throw new Error(`no word '${q}' (#${nth}) in line ${li}: ${lines[li]!.text}`);
    return w;
  };
  const L = (i: number) => lines[i]!.start;
  const E = (i: number) => lines[i]!.end;

  const hook = 0.12;                                   // the first Home press
  const flip = (kind: PanelKind, press: number, turn = true): Panel => ({ kind, press, swap: snap(press + 0.11), turn, key: 'home' });
  const D = dur;
  // the shared card clicks at sub0+0.9 and rings at sub0+1.45; it shows late so it does not read as the end
  const sub1 = D - 0.72, sub0 = sub1 - 1.6;
  const slide = snap(at(2, 'instead').start - 0.04);   // the old and new screens side by side
  const push = at(3, 'My').start;                       // into the glass shelf
  const ok = snap(at(6, 'brings').start + 0.06);        // OK on "Original"
  const panels: Panel[] = [
    { kind: 'stock', press: null, swap: -1, turn: false, key: 'home' },
    flip('help', snap(L(1) - 0.15)),
    flip('switch', snap(L(2) - 0.3)),
    { kind: 'shelf', press: null, swap: slide, turn: false, key: 'home' },
    flip('picks', snap(L(4) - 0.15)),
    flip('proof', snap(L(5) + 0.05)),
    flip('menu', snap(L(6) - 0.42)),
    // the old screen wipes back in place (no flip), so the chosen "Original" stays readable
    { kind: 'back', press: ok, swap: snap(at(6, 'old').start - 0.1), turn: false, key: 'ok' },
    flip('catch', snap(L(7) - 0.15), false),            // a smash cut
    flip('ask', snap(L(8) - 0.36)),
  ];
  const drop = at(2, 'that').start - 0.1;
  const picksSwap = panels[4]!.swap;
  const stars = at(5, '7,000').start - 0.08;
  return {
    D,
    hook,
    panels,
    // L1: the banner is already out of the screen at frame 0; the question's last words type in, the banner punches on "ad"
    typeYour: 0.24, typeGoogle: 0.5, typeTv: 0.76,
    punch: at(0, 'ad').start - 0.04,
    popEnd: Math.min(E(0) - 0.25, at(0, 'ad').start + 1.25),
    // the bottom Sponsored row lights as "home screen" is said
    mark: at(0, 'home').start,
    // L2: "Apps only mode" is underlined and "content" swiped as each is said
    appsOnly: at(1, 'Apps').start,
    content: at(1, 'content').start - 0.05,
    // L2: the banner's Sponsored chip flies into Google's words; "sponsored content" lights the wall
    chip: panels[1]!.swap - 0.14,
    hl0: at(1, 'sponsored').start - 0.06,
    // L3: cabinet up, the switch thrown, the old screen drops into the drawer, it shuts
    cab: snap(L(2) - 0.14),
    off: at(2, 'switches').start,
    drop,
    shut: drop + 0.4,
    // the BEFORE | AFTER divider (enters, holds, leaves), then the push into the shelf
    slide,
    split: [slide + 0.06, slide + 0.34, slide + 0.9, slide + 1.14],
    banners: at(3, 'apps').start - 0.02,
    push,
    free: at(3, 'Free').start,
    cabOut: push + 0.03,
    tiles: push + 0.12,
    glass: at(3, 'clean').start,
    // L5: picks from your apps (a free TMDB key); a sponsored row tries to get in and is refused as the words say it
    from: at(4, 'from').start,
    // the focus steps along the posters on "apps" and "have"
    step1: at(4, 'apps').start,
    step2: at(4, 'have').start,
    ghost: at(4, 'and').start - 0.1,
    cross: at(4, 'no').start - 0.02,
    zero: at(4, 'sponsored').start,
    // L6: licence ringed, stars stamped and ringed
    mit: at(5, 'source').start + 0.1,
    stars,
    starsRing: stars + 0.3,
    // L7: the focus moves to Original, OK, the old screen is back
    move: snap(L(6) - 0.12),
    ok,
    // L8: the two TVs, then "their home screen stays"
    lg: at(7, 'LG').start - 0.05,
    sams: at(7, 'Samsung').start - 0.05,
    stays: at(7, 'their').start - 0.05,
    // L9: the question, the subscribe card, then the headline rewinds into frame 0
    askAd: at(8, 'ad').start - 0.04,
    yours: at(8, 'yours').start - 0.35,
    sub0, sub1,
    erase: D - 0.46,
    // the remote steps away while the screen is the star (and behind the subscribe card), then comes back to be pressed
    away: [[panels[2]!.swap - 0.05, picksSwap - 0.65], [stars - 0.22, stars + 0.98], [sub0 - 0.16, sub1 + 0.08]] as [number, number][],
    // the screen comes forward: the glass shelf and the star count
    hero: [[push + 0.14, picksSwap - 0.55], [stars - 0.2, stars + 0.98]] as [number, number][],
  };
}
export type TL = ReturnType<typeof beats>;
