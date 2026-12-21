// tl.ts: the timeline of the Magnitude video that is NOT a plain word anchor, DOM-free so main.ts and a node script (tools/dump_events.mjs) share it:
// when the experts move (organise, cart roll-in, prefetch trips) and when the token pulses fire. The SFX cue sheet reads data/events.json.
export interface WordT { w: string; start: number; end: number }
export interface LineT { start: number; end: number; words: WordT[] }

const nm = (s: string) => s.toLowerCase().replace(/[^a-z0-9()%]/g, '');
export function wordAt(lines: LineT[], li: number, q: string, nth = 0, fb = 0.5, end = false): number {
  const l = lines[li]!;
  const n = nm(q);
  const w = l.words.filter((x) => nm(x.w) === n)[nth];
  if (w) return end ? w.end : w.start;
  return l.start + (l.end - l.start) * fb;
}

export const N_DESK = 36, N_CART = 96, N_FETCH = 4, TRIP_N = 6;

export interface Events {
  /** desk-tier books start to leave the wall; cart-tier books start to leave */
  org: number; orgCart: number;
  /** the cart rolls in between these two times */
  cartRoll: [number, number];
  /** the 5 % beat: token pulses on the wall */
  pulseA: number[];
  /** the prefetch beat: "fetches them before the card asks" and its token pulses (a trip arrives 0.12 s before each) */
  fetch: number; fetchTokens: number[];
  /** when each organised book lands: desk rank 0..35, cart rank 36..131 */
  deskLand: number[]; cartLand: number[];
}

export function events(lines: LineT[], bpm: number, beats: number[] = []): Events {
  const wt = (li: number, q: string, nth = 0, fb = 0.5) => wordAt(lines, li, q, nth, fb);
  const t5 = wt(3, '5%', 0, 0.62), tWake = wt(3, 'wake', 0, 0.78), tTok = wordAt(lines, 3, 'token', 0, 0.96, true);
  const beat = 60 / (bpm || 82);
  // the music's own grid (the beat lines of data/audio.json): a token lands on the off-beat 8th (half a beat after a beat line), the early arrivals follow in 3/4-beat steps
  const eighth = (t: number) => (beats.length ? beats.reduce((m, x) => (Math.abs(x - t + beat / 2) < Math.abs(m - t + beat / 2) ? x : m), beats[0]!) + beat / 2 : t);
  const pa: number[] = [];
  for (let t = eighth(Math.min(t5 - 0.05, tWake - 0.2)); t < tTok + 1.9; t += beat) pa.push(t);
  const org = wt(4, 'busiest', 0, 0.12) - 0.2;
  const orgCart = wt(4, 'next', 0, 0.42) - 0.15;
  const fetch = wt(4, 'fetches', 0, 0.8);
  const f0 = eighth(fetch + 0.6);
  const fetchTokens = Array.from({ length: N_FETCH }, (_, i) => f0 + i * 0.75 * beat);
  const deskLand = Array.from({ length: N_DESK }, (_, r) => org + r * 0.043 + 1.25);
  const cartLand = Array.from({ length: N_CART }, (_, r) => orgCart + r * 0.024 + 1.1);
  return { org, orgCart, cartRoll: [orgCart - 1.6, orgCart - 0.4], pulseA: pa.slice(0, 7), fetch, fetchTokens, deskLand, cartLand };
}
