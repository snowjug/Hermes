// The Short's beat table, the one source of truth for the plate (scenes/main.ts) and the sound cue sheet (tools/dump_events.mjs
// writes data/events.json from it). DOM-free, erasable TypeScript only, so plain Node can import it.
export interface Wd { w: string; start: number; end: number }
export interface Ln { text: string; start: number; end: number; words: Wd[] }

export type Scene = 'hook' | 'name' | 'ident' | 'expr' | 'smile' | 'wink' | 'pucker' | 'xray' | 'free' | 'catch' | 'bare' | 'browser' | 'ask';
/** a morph towards `key`, starting at t */
export interface Face { t: number; key: string; dur: number }
/** head pose keys: yaw, pitch, roll (placement per scene lives in the plate) */
export interface Cam { t: number; yaw: number; pitch: number; roll: number }
export interface Part { kind: Scene; t: number }
/** one hook drag: the cursor pulls slider `slider` from t for dur seconds */
export interface Drag { t: number; dur: number; slider: number; key: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** cut times land between two frames, so a sub-sampled frame never mixes two states */
export const snap = (t: number) => (Math.floor(t * 30) + 0.5) / 30;
export const WIPE = 0.2;

export function beats(lines: Ln[], D: number) {
  const at = (li: number, q: string, nth = 0): Wd => {
    const ws = lines[li]!.words.filter((w) => norm(w.w) === norm(q));
    const w = ws[nth];
    if (!w) throw new Error(`no word '${q}' (#${nth}) in line ${li}: ${lines[li]!.text}`);
    return w;
  };
  const L = (i: number) => lines[i]!.start;
  const cut = (t: number) => snap(t - 0.1);

  const parts: Part[] = [
    { kind: 'hook', t: 0 },
    { kind: 'name', t: cut(L(1)) },
    { kind: 'ident', t: cut(L(2)) },
    { kind: 'expr', t: cut(L(3)) },
    { kind: 'smile', t: snap(at(3, 'Smile').start - 0.06) },
    { kind: 'wink', t: snap(at(3, 'Wink').start - 0.06) },
    { kind: 'pucker', t: snap(at(3, 'Pucker').start - 0.06) },
    { kind: 'xray', t: cut(L(4)) },
    { kind: 'free', t: cut(L(5)) },
    { kind: 'catch', t: cut(L(6)) },
    { kind: 'bare', t: snap(at(6, 'No').start - 0.12) },
    { kind: 'browser', t: cut(L(7)) },
    { kind: 'ask', t: cut(L(8)) },
  ];
  const P = Object.fromEntries(parts.map((p) => [p.kind, p.t])) as Record<Scene, number>;

  // the hook: the cursor drags one slider at a time on the first face, each drag changing only that coefficient
  const d2 = Math.max(0.95, at(0, 'human').start - 0.25), d3 = Math.max(d2 + 0.6, at(0, 'reshape').start - 0.45);
  const drags: Drag[] = [
    { t: 0.2, dur: 0.45, slider: 0, key: 'hook1' },
    { t: d2, dur: 0.4, slider: 1, key: 'hook2' },
    { t: d3, dur: 0.4, slider: 2, key: 'hook3' },
    { t: Math.max(d3 + 0.55, at(0, 'reshape').start + 0.1), dur: 0.45, slider: 1, key: 'hook4' },
  ];

  const faces: Face[] = [
    { t: -1, key: 'id_a', dur: 0.01 },
    ...drags.map((d) => ({ t: d.t, key: d.key, dur: d.dur })),
    { t: P.name, key: 'id_f', dur: 0.45 },
    { t: at(1, 'all').start - 0.05, key: 'id_g', dur: 0.26 },
    { t: at(1, 'faces').start - 0.05, key: 'id_d', dur: 0.26 },
    { t: P.ident, key: 'id_h', dur: 0.32 },
    { t: at(2, 'controls').start - 0.05, key: 'id_a', dur: 0.32 },
    { t: at(2, 'who').start - 0.05, key: 'id_b', dur: 0.32 },
    { t: at(2, 'is').start - 0.05, key: 'id_c', dur: 0.32 },
    { t: at(3, '383').start, key: 'x_snarl', dur: 0.25 },
    { t: at(3, 'more').start, key: 'id_c', dur: 0.2 },
    { t: at(3, 'what').start, key: 'x_surprise', dur: 0.28 },
    { t: P.smile, key: 'x_happy', dur: 0.2 },
    { t: P.wink, key: 'x_wink', dur: 0.2 },
    { t: P.pucker, key: 'x_pucker', dur: 0.2 },
    { t: P.xray, key: 'id_c', dur: 0.35 },   // closed mouth: an open one shows its lit inside at this turn
    { t: at(4, 'tongue').start - 0.08, key: 'x_tongue', dur: 0.3 },
    { t: P.free, key: 'x_happy', dur: 0.4 },
    { t: at(5, 'commercial').start - 0.05, key: 'x_wink', dur: 0.22 },
    { t: P.catch, key: 'id_c', dur: 0.35 },
    // the demo starts with every slider at 0, then the cursor drags Head PC 1 and Head PC 2
    { t: P.browser, key: 'neutral', dur: 0.01 },
    { t: at(7, 'Drag').start + 0.12, key: 'demo1', dur: 0.75 },
    { t: at(7, 'yourself').start + 0.1, key: 'demo2', dur: 0.75 },
    { t: P.ask, key: 'id_d', dur: 0.3 },
    { t: at(8, 'face').start, key: 'id_f', dur: 0.3 },
    { t: at(8, 'make').start, key: 'id_h', dur: 0.3 },
    { t: at(8, 'first').start + 0.05, key: 'id_a', dur: 0.45 },
  ];

  // frame 0 (and the loop) faces nearly front, so porcelain and mesh split the face about 50/50 in the feed
  const HOOK = { yaw: -0.07, pitch: 0.02, roll: 0 };
  const cam: Cam[] = [
    { t: 0, ...HOOK },
    { t: at(0, 'reshape').end, yaw: 0.26, pitch: 0, roll: 0.02 },
    { t: P.name, yaw: 0.34, pitch: -0.02, roll: 0 },
    { t: P.ident, yaw: -0.22, pitch: 0.02, roll: 0 },
    { t: at(2, 'who').start, yaw: 0.06, pitch: 0, roll: 0 },
    { t: P.expr, yaw: 0.0, pitch: 0.02, roll: 0 },
    { t: P.wink, yaw: 0.14, pitch: 0, roll: -0.04 },
    { t: P.pucker + 0.3, yaw: -0.14, pitch: 0, roll: 0.03 },
    { t: P.xray, yaw: -0.62, pitch: 0.03, roll: 0 },
    { t: at(4, 'tongue').start, yaw: -0.05, pitch: 0.08, roll: 0 },
    { t: P.free, yaw: 0.2, pitch: 0, roll: 0.04 },
    { t: P.catch, yaw: -0.15, pitch: 0, roll: 0 },
    { t: P.bare, yaw: -0.85, pitch: 0, roll: 0 },
    { t: at(6, 'hair').end, yaw: -1.3, pitch: 0.02, roll: 0 },
    { t: P.browser, yaw: 0.12, pitch: 0, roll: 0 },
    { t: P.ask - 0.1, yaw: -0.12, pitch: 0, roll: 0 },
    { t: P.ask + 0.3, yaw: 0.2, pitch: 0, roll: 0 },
    { t: D, ...HOOK },
  ];

  const smile = at(3, 'Smile'), wink = at(3, 'Wink'), pucker = at(3, 'Pucker');
  return {
    D,
    parts,
    faces,
    drags,
    cam,
    w: {
      gave: at(0, 'gave').start, human: at(0, 'human').start, reshape: at(0, 'reshape').start,
      gnm: at(1, 'GNM').start, model: at(1, 'model').start, all: at(1, 'all').start, faces: at(1, 'faces').start,
      n253: at(2, '253').start, controls: at(2, 'controls').start,
      n383: at(3, '383').start, what: at(3, 'what').start,
      smile: smile.start, wink: wink.start, pucker: pucker.start,
      hollow: at(4, 'hollow').start, eyeballs: at(4, 'eyeballs').start, teeth: at(4, 'teeth').start, tongue: at(4, 'tongue').start,
      free: at(5, 'free').start, apache: at(5, 'Apache').start, commercial: at(5, 'commercial').start,
      catch: at(6, 'catch').start, shape: at(6, 'shape').start, colour: at(6, 'colour').start, hair: at(6, 'hair').start,
      drag: at(7, 'Drag').start, yourself: at(7, 'yourself').start, browser: at(7, 'browser').start,
      which: at(8, 'Which').start, first: at(8, 'first').start,
    },
    /** the x-ray front sweeps down the head */
    scan: [at(4, 'hollow').start - 0.25, at(4, 'eyeballs').start - 0.02] as const,
    /** the shared subscribe card: late enough not to read as an outro; clicks at sub0 + 0.9, rings at sub0 + 1.45, gone before the loop cut */
    sub: [P.ask + 0.35, D - 0.55] as const,
    /** from here the first frame shows again, so the last words run into the first */
    loop: snap(D - 0.2),
  };
}
export type TL = ReturnType<typeof beats>;
