// The Meshtastic Short (theme `transit`, see transit.ts and boards.ts): a metro-line diagram on warm paper. ONE idea: the hop limit.
// Every time below is a WORD of the voice snapped to the 152 bpm beat grid (nb() in build()); sfx_cues.py repeats the same rules.
//   0.0   the poster (= the last frame of the loop): the route bullet "3" (a coin), HOP LIMIT, DEFAULT, the line, a wound-up ticket on its first station
//   hook  "Three hops. By default, that's all your message gets.": the ticket flies station to station, one flight per beat, each station punches a cell (REPEAT -1),
//         the coin flips 3 -> 0; the fourth hop (no punch, no ripple: nobody repeats it) lands on the last station, the line beyond it goes dead and a STOP roundel lands
//   3.4   "That's Meshtastic. Free software that lets radios pass texts along ...": the ticket flies off, the camera pulls back, the name plate drops (letters on the word),
//         FREE / OPEN SOURCE / GPL-3.0, the stations grow radios, a speech bubble hops node to node, two no-signs stamp (no internet, no cell service)
//   9.7   "Every repeat lowers the hop limit by one": the bubble becomes a ticket with three cells; punches on the beats, REPEAT -1 each, the coin 3 -> 0
//   14.4  "Why not seven?": the coin flips to 7 (MAX 7), the dead line wakes up and ripples crowd; "The docs warn": a service notice quotes the docs word by word
//   20.7  "Their advice: really, three is fine.": the coin goes big, flips back to 3 and a sign says REALLY, 3 IS FINE.
//   22.3  "The catch": the coin flips red (a padlock), the default key AQ== on an ink ticket, the lock opens on "published", ANYONE CAN READ YOUR TEXTS
//   26.3  "Full video: how far it reaches. Subscribe ...": back to paper and orange, the big ticket and the subscribe card; the ticket slides out of the coin = frame 0 (the loop)
// The map, the ticket and the boards are an ILLUSTRATION (tagged); the station names are made up.
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { font, measure } from '@engine/type';
import { subscribe } from '@kit/_subscribe';
import { keys, type Key } from '@engine/util';
import {
  Transit, drawTicket, drawStation, drawRipples, drawConfetti, drawBubble, drawStop, drawNoSign, kinetic, chip, shadowEllipse, ring, smooth,
  INK, CARD, SIGNAL, EMBER, BLOOD, BLUE, ASH, DISP, HEAD, MONO,
  AX, STY, LINE_TOP, LINE_END, NAMES, TAU,
  clamp, ease, lerp, rr, obs as ob,
  type Cam, type TicketSt,
} from '@ep/transit';
import { wrapQuote, drawNotice, drawRoundelBar, drawPadlock, drawKeyPlate, drawBanner, drawCtaTicket, type QWord } from '@ep/boards';

type C = CanvasRenderingContext2D;
const BX = AX, BY = 440, BR = 232;           // the route bullet (screen px)
const RCX = 604;                              // the right column's left edge
const CAP_Y = 1452;
const ES = 4;                                 // the last real station (E)
const PLATE_H = 124;

interface Face { t: number; dur: number; face: string }
interface Hop { t0: number; t1: number; from: number; to: number; punch?: number; amp?: number; sine?: boolean }
interface GreyEv { t: number; d: number; kind: 'cut' | 'heal' }

export default class MeshShort extends Transit {
  T: Record<string, number> = {};
  bs: number[] = [];
  P = 0.3947;
  E = 31.7;
  hops: Hop[] = [];
  bubHops: Hop[] = [];
  punches: { t: number; k: number; st: number; seed: number; run: number }[] = [];
  faces: Face[] = [{ t: -99, dur: 0.01, face: '3' }];
  camKeys: { y: Key[]; z: Key[] } = { y: [], z: [] };
  pose: { x: Key[]; y: Key[]; s: Key[] } = { x: [], y: [], s: [] };
  veilKeys: Key[] = [];
  kicks: [number, number][] = [];
  shakes: number[] = [];
  jit: [number, number] = [0, 0];
  rings: number[] = [];
  hum: number[] = [];
  fastWin: [number, number, number][] = [];
  greyEv: GreyEv[] = [];
  stops: { t: number; t1: number }[] = [];
  qw: QWord[] = [];
  qLines = 3;
  keyChars: number[] = [];
  override capPlan = [[2, 2, 2, 3], [2, 2, 3, 3, 3, 3], [2, 3, 3, 2, 3, 2], [3, 3, 2, 3, 3, 2, 2, 2, 2], [2, 2, 3, 2, 2, 2], [2, 2, 2, 3, 2, 2]];

  build() {
    const E = this.E = this.ctx.end, bs = this.bs = this.ctx.audio.beats, P = this.P = bs[1]! - bs[0]!;
    // The voice is snapped to the beat grid, so every anchor below is a word time snapped to its nearest beat (nb): a new take moves the picture with it.
    // sfx_cues.py repeats these lines with the same names (keep them in step).
    const nb = (x: number) => bs.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
    this.take("That's Meshtastic", ['thats', 'meshtastic', 'free', 'software', 'lets', 'radios', 'pass', 'texts', 'along', 'internet', 'cell', 'service']);
    this.take('Every repeat', ['every', 'repeat', 'limit', 'zero', ['no2', 'no'], ['noone', 'one', 1], 'repeats']);
    this.take('Why not seven', ['why', 'seven', 'docs', 'unnecessarily', 'high', 'hop', 'counts', 'often', 'lead', 'to', 'network', 'issues', 'advice', 'really', 'three', 'is', 'fine']);
    this.take('The catch', ['catch', 'default', 'key', 'published', 'anyone', 'can', 'read', ['your4', 'your'], ['texts4', 'texts']]);
    this.take('Full video', ['full', 'video', 'subscribe', 'day']);
    const T = this.T;
    // ---- the hook, "Three hops. By default, that's all your message gets.": one flight per beat (0.30 s and a 0.095 s dwell): the landings on beats 1-3 punch,
    // the 4th landing is dead (nobody repeats it), the STOP lands on beat 5
    const fl = 0.30;
    T.h1 = bs[1]!; T.h2 = bs[2]!; T.h3 = bs[3]!; T.h4 = bs[4]!; T.stop1 = bs[5]!; T.fl = fl;
    T.title = nb(this.s('thats'));
    const hook: Hop[] = [
      { t0: T.h1! - fl, t1: T.h1!, from: 0, to: 1, punch: 0, amp: 100, sine: true }, { t0: T.h2! - fl, t1: T.h2!, from: 1, to: 2, punch: 1, amp: 100, sine: true },
      { t0: T.h3! - fl, t1: T.h3!, from: 2, to: 3, punch: 2, amp: 100, sine: true }, { t0: T.h4! - fl, t1: T.h4!, from: 3, to: 4, amp: 100, sine: true },
    ];
    // ---- "That's Meshtastic. Free software that lets radios pass texts along, with no internet or cell service."
    T.free = nb(this.s('free')); T.open = nb(this.s('software')); T.gpl = nb(this.s('lets')); T.radios = nb(this.s('radios'));
    T.bub0 = T.radios;   // the message is born with the radios
    const b1 = nb(this.s('pass'));
    this.bubHops = [0, 1, 2, 3, 4].map((i) => ({ t0: b1 + i * P - 0.3, t1: b1 + i * P, from: i, to: i + 1 }));   // past the last real station: the text is passed along
    T.noNet = nb(this.s('internet')); T.noCell = nb(this.s('cell'));
    T.plateOut = this.s('service', 0.01); T.bubBack = T.plateOut + 0.15;
    // ---- the mechanism, "Every repeat lowers the hop limit by one. At zero, no one repeats your message."
    T.coin = nb(this.s('every')); T.m1 = nb(this.s('repeat')); T.m2 = nb(this.s('limit')); T.m3 = nb(this.s('zero')); T.m4 = nb(this.s('no2')); T.stop2 = T.m4 + P;
    T.g0 = Math.max(T.bubBack + 0.3, T.coin - 0.4);   // the bubble is back on the first node at bubBack + 0.3 and grows into the ticket up to the coin
    const mech: Hop[] = [
      { t0: T.coin! + 0.13, t1: T.m1!, from: 0, to: 1, punch: 0 }, { t0: T.m2! - 0.46, t1: T.m2!, from: 1, to: 2, punch: 1 },
      { t0: T.m3! - 0.46, t1: T.m3!, from: 2, to: 3, punch: 2 }, { t0: T.m4! - 0.30, t1: T.m4!, from: 3, to: 4 },
    ];
    this.hops = [...hook, ...mech];
    for (const h of this.hops) if (h.punch !== undefined) this.punches.push({ t: h.t1, k: h.punch, st: h.to, seed: this.punches.length * 7 + 3, run: h.t1 < T.coin! - 0.5 ? 0 : 1 });
    // ---- "Why not seven? The docs warn ... Their advice: really, three is fine."
    T.why = nb(this.s('why')); T.seven = nb(this.s('seven')); T.docs = nb(this.s('docs')); T.boardOut = nb(this.s('advice')); T.real = nb(this.s('really', -0.1));
    // ---- "The catch: the default key is published, so anyone can read your texts."
    T.catch = nb(this.s('catch', -0.05)); T.keyIn = nb(this.s('default')); T.lockOpen = nb(this.s('published', 0.2));
    T.anyone = nb(this.s('anyone')); T.read = nb(this.s('read')); T.texts = nb(this.s('texts4'));
    this.keyChars = [this.s('default'), this.s('default', 0.2), this.s('key'), this.s('key', 0.14)];
    // ---- "Full video: how far it reaches. Subscribe for a new tool every day." and the loop: the ticket slides out of the coin on the last beat with a second left
    T.cta = nb(this.s('full')); T.reset = bs.filter((b) => b <= E - 1.05).pop()!; T.sub0 = this.s('subscribe') - 0.9; T.sub1 = this.e('day') + 0.1;
    // the coin: faces (a flip per change)
    this.faces.push({ t: T.h1! - 0.05, dur: 0.17, face: '2' }, { t: T.h2! - 0.05, dur: 0.17, face: '1' }, { t: T.h3! - 0.05, dur: 0.17, face: '0' });
    this.faces.push({ t: T.plateOut! + 0.02, dur: 0.01, face: '3' });
    this.faces.push({ t: T.m1! - 0.1, dur: 0.3, face: '2' }, { t: T.m2! - 0.1, dur: 0.3, face: '1' }, { t: T.m3! - 0.1, dur: 0.3, face: '0' });
    this.faces.push({ t: this.s('seven', -0.22), dur: 0.3, face: '7' });
    this.faces.push({ t: this.s('three', -0.19), dur: 0.22, face: '3' });
    this.faces.push({ t: T.catch! + 0.02, dur: 0.3, face: 'lock' });
    this.faces.push({ t: T.cta! - 0.05, dur: 0.3, face: '3' });
    this.faces.sort((a, b) => a.t - b.t);
    // the coin's place: the hero position, the middle of the frame for the sign; it rolls back as the padlock flips
    const ob12 = (u: number) => ease.outBack(u, 1.3);
    this.pose = {
      x: [[0, BX], [T.real! - 0.1, BX], [T.real! + 0.32, 480, ob12], [T.catch! + 0.02, 480], [T.catch! + 0.42, BX, ease.inOutCubic]],
      y: [[0, BY], [T.real! - 0.1, BY], [T.real! + 0.32, 650, ob12], [T.catch! + 0.02, 650], [T.catch! + 0.42, BY, ease.inOutCubic]],
      s: [[0, 1], [T.real! - 0.1, 1], [T.real! + 0.32, 1.25, ob12], [T.catch! + 0.02, 1.25], [T.catch! + 0.42, 1, ease.inOutCubic]],
    };
    // the line: goes dead beyond the last station, heals when the name plate lands, goes dead again for "no one repeats", wakes up for "why not seven"
    this.greyEv = [{ t: T.h4! + 0.15, d: 0.5, kind: 'cut' }, { t: T.title! + 0.45, d: 0.45, kind: 'heal' }, { t: T.m4! + 0.12, d: 0.45, kind: 'cut' }, { t: T.why! + 0.05, d: 0.55, kind: 'heal' }];
    this.stops = [{ t: T.stop1!, t1: T.title! + 0.3 }, { t: T.stop2!, t1: T.why! + 0.02 }];
    this.shakes = [T.anyone! - 0.1];   // the banner lands (it comes in over 0.22 s from T.anyone - 0.3)
    // ---- the camera (wy = the world y at the anchor; z = zoom)
    const wy: Key[] = [[0, STY[0]!], [hook[0]!.t0, STY[0]!], [T.h4! + 0.28, STY[ES]!, ease.inOutCubic], [T.title! - 0.02, STY[ES]!], [T.title! + 0.75, 1260, ease.inOutCubic], [T.plateOut!, 1260],
      [T.plateOut! + 0.62, STY[0]!, ease.inOutCubic]];
    const z: Key[] = [[0, 1.2], [T.stop1!, 1.2], [T.title! - 0.02, 1.27, ease.inOutQuad], [T.title! + 0.75, 1.0, ease.inOutCubic], [T.plateOut!, 1.0], [T.coin! + 0.45, 1.2, ease.inOutCubic]];
    mech.forEach((h, i) => {   // the camera follows each flight and arrives 0.3 s after the landing (or just before the next flight leaves)
      const next = mech[i + 1], end = Math.min(h.t1 + 0.3, next ? next.t0 + 0.05 : Infinity);
      wy.push([h.t0 + 0.05, STY[h.from]!], [end, STY[h.to]!, ease.inOutCubic]);
    });
    wy.push([T.why!, STY[ES]!], [T.why! + 0.6, 1560, ease.inOutCubic], [T.cta!, 1560], [T.cta! + 0.9, STY[0]!, ease.inOutCubic]);
    z.push([T.why!, 1.2], [T.why! + 0.6, 1.0, ease.inOutCubic], [T.cta!, 1.0], [T.cta! + 0.9, 1.2, ease.inOutCubic]);
    wy.sort((p, q) => p[0] - q[0]); z.sort((p, q) => p[0] - q[0]);
    this.camKeys.y = wy; this.camKeys.z = z;
    // the veil over the world while the boards speak: 0.70 (the map stays a faint spine), then almost gone for the end card
    this.veilKeys = [[0, 0], [T.why! + 0.5, 0], [T.docs! - 0.1, 0.70, ease.inOutCubic], [T.cta!, 0.70], [T.cta! + 0.7, 0.04, ease.inOutCubic], [T.sub1!, 0.04], [T.sub1! + 0.4, 0, ease.inOutCubic]];
    this.kicks = [[0.2, 1], [T.h1!, 1], [T.h2!, 1], [T.h3!, 1.3], [T.h4!, 0.8], [T.stop1!, 1.5], [bs[6]!, 0.6], [bs[7]!, 0.6], [T.title!, 1.2], [T.free!, 0.7], [T.open!, 0.7], [T.gpl!, 0.7], [T.radios!, 1],
      [T.noNet!, 1.2], [T.noCell!, 1.2], [T.m1!, 1], [T.m2!, 1], [T.m3!, 1.3], [T.m4!, 0.8], [T.stop2!, 1.5], [T.coin!, 1],
      [T.seven!, 1], [T.docs!, 1.2], [T.real!, 1.4], [T.catch!, 1.4], [T.lockOpen!, 1.2], [T.anyone!, 1.2], [T.reset!, 1.3],
      // the quote beat and the end card keep breathing on the beat (they were frozen for 3 s and 1.7 s); the last tail is gone before the part seams
      ...bs.filter((b) => b > T.docs! + 0.1 && b < T.boardOut! - 0.75).map((b): [number, number] => [b, 0.5]),
      ...bs.filter((b) => b > T.cta! + 1.0 && b < 29.5).map((b): [number, number] => [b, 0.6])];
    // ---- plate-level motion blur: [from, to, taps per engine sub-frame] where something moves fast (see Transit.tapped); elsewhere 4 taps.
    // The queue renders 2 engine samples per frame, so the taps are what makes a streak continuous (2 x 16 = 32 samples across the shutter).
    this.fastWin = [
      [0, T.stop1! + 0.45, 16],                // the hook: four flights, the pan, the STOP landing
      [T.title! - 0.05, T.title! + 0.6, 16],   // the ticket flies off, the coin stretches into the name plate
      [b1 - 0.4, b1 + 5 * P, 8],               // the message hops from node to node
      [T.plateOut! - 0.1, T.coin! + 0.1, 20],  // the plate becomes the coin again, the message flies back
      [T.coin! - 0.3, T.why! - 0.1, 16],       // the mechanism: hops, pans, flips, the STOP
      [T.why! - 0.2, T.why! + 1.0, 16],        // the ticket leaves, the 7 flips in, the camera zooms out
      [T.docs! - 0.3, T.docs! + 0.45, 20],     // the notice comes up
      [T.boardOut! - 0.05, T.real! + 0.5, 20], // the notice leaves, the sign comes in
      [T.catch! - 0.1, T.catch! + 0.6, 20],    // the padlock flips, the coin moves, the sign leaves
      [T.keyIn! - 0.15, T.keyIn! + 0.4, 20],   // the key plate rises
      [T.anyone! - 0.35, T.anyone! + 0.4, 16], // the banner slams in
      [T.cta! - 0.05, T.cta! + 0.7, 20],       // the plates leave, the coin flips back
      [T.sub0!, T.sub1!, 4],                   // the subscribe card
      [T.reset! - 0.4, this.E + 0.1, 12],      // the ticket slides out of the coin
    ];
    // ---- the quote on the notice
    const names = ['unnecessarily', 'high', 'hop', 'counts', 'often', 'lead', 'to', 'network', 'issues'];
    const shown = ['Unnecessarily', 'high', 'hop', 'counts', 'often', 'lead', 'to', 'network', 'issues.'];
    const words = names.map((k, i) => ({ s: shown[i]!, t: this.s(k), t1: this.e(k) }));
    const wq = wrapQuote(words, HEAD, 64, 560, 0);
    this.qw = wq.words; this.qLines = wq.lines;
    // "network issues": the 7 buzzes and three red rings leave it
    this.jit = [this.s('network', -0.02), this.e('issues', 0.25)];
    this.rings = [this.s('network'), this.s('issues'), this.e('issues', -0.12)];
    // a quiet orange hum ring from the 7 on every beat of the quote, which turns into the red rings on "network issues" (escalation)
    this.hum = bs.filter((b) => b > T.docs! + 0.1 && b < this.s('network') - 0.25);
    void E;
  }

  // ------------------------------------------------------------------ the camera
  cam(t: number): Cam {
    let z = keys(t, this.camKeys.z);
    const wy = keys(t, this.camKeys.y);
    let k = 0;
    for (const [tk, s] of this.kicks) if (t >= tk && t < tk + 0.6) k = Math.max(k, s * Math.exp(-(t - tk) / 0.085));
    z *= 1 + 0.022 * k;
    let sx = 0;   // a short shake on the STOP landings
    for (const s of this.stops) { const a = t - s.t; if (a >= 0 && a < 0.5) sx += 7 * Math.exp(-a / 0.1) * Math.sin(a * 62); }
    const [shx, shy] = this.shake(t);
    // a slow drift with whole numbers of turns per loop: the last frame meets the first
    const E = this.E, dx = 5 * Math.sin((TAU * 3 * t) / E + 0.7), dy = 7 * Math.sin((TAU * 2 * t) / E + 1.9), dz = 0.006 * Math.sin((TAU * 4 * t) / E);
    return { ax: AX, ay: 930, wx: AX + sx + dx + shx, wy: wy + dy + shy, z: z * (1 + dz) };
  }
  /** the slam of the banner shakes the whole picture: 8 px, gone in a third of a second */
  shake(t: number): [number, number] {
    let x = 0, y = 0;
    for (const s of this.shakes) { const a = t - s; if (a >= 0 && a < 0.4) { const e = Math.exp(-a / 0.08); x += 8 * e * Math.sin(a * 62); y += 5 * e * Math.sin(a * 53 + 1); } }
    return [x, y];
  }
  run(t: number) { return t < this.T.coin! - 0.5 ? 0 : t < this.T.cta! ? 1 : 2; }

  // ------------------------------------------------------------------ the dead line
  /** the grey (dead) span of the line: [y0, y1] or null */
  grey(t: number): [number, number] | null {
    const e = STY[ES]!;
    let ev: GreyEv | null = null;
    for (const g of this.greyEv) if (g.t <= t) ev = g;
    if (!ev) return null;
    const u = ease.outCubic(clamp((t - ev.t) / ev.d)), L = LINE_END - e;
    if (ev.kind === 'cut') return [e, e + L * u];
    return u >= 1 ? null : [e + L * u, LINE_END];
  }

  // ------------------------------------------------------------------ the ticket
  hopPos(h: Hop, t: number) {
    const u = clamp((t - h.t0) / (h.t1 - h.t0)), k = h.sine ? (1 - Math.cos(Math.PI * u)) / 2 : u * u * (3 - 2 * u), s = Math.sin(Math.PI * u), amp = h.amp ?? 48;
    return { x: AX + amp * s, y: lerp(STY[h.from]!, STY[h.to]!, k), lift: s, rot: 0.11 * s * (h.from % 2 ? -1 : 1), u };
  }
  ticketAt(t: number): TicketSt | null {
    const T = this.T, run = this.run(t), punched = [Infinity, Infinity, Infinity], pulse = [0, 0, 0];
    for (const p of this.punches) if (p.run === run) punched[p.k] = p.t;
    let x = AX, y = STY[0]!, rot = 0, sx = 1, sy = 1, lift = 0, grow = 1, cells = 1, bub = true;
    const mine = this.hops.filter((h) => (h.t1 < T.coin! - 0.5 ? 0 : 1) === run);
    let at = 0, tLand = -99;
    for (const h of mine) if (t >= h.t1) { at = h.to; tLand = h.t1; }
    y = STY[at]!;
    const hop = mine.find((h) => t >= h.t0 && t < h.t1);
    const coil = (u: number) => { sy = 1 - 0.12 * u; sx = 1 + 0.06 * u; y += 3 * u; };   // the spring is wound
    if (hop) {
      const p = this.hopPos(hop, t); x = p.x; y = p.y; lift = p.lift; rot = p.rot;
      const a = t - hop.t0;
      if (a < 0.1) { const r = 1 - a / 0.1; sy = 1 + 0.09 * r; sx = 1 - 0.05 * r; }   // and let go: it stretches into the flight
    } else {
      const age = t - tLand;
      if (age >= 0 && age < 0.7) { const r = ring(age, 0.08, 15); sy = 1 - 0.17 * r; sx = 1 + 0.1 * r; }
      const nh = mine.find((h) => h.t0 > t && h.t0 - t < 0.14 && h.t1 - h.t0 >= 0.25 && h.t0 > T.coin! - 0.5);
      if (nh && run === 1) coil(smooth((t - (nh.t0 - 0.14)) / 0.14));   // anticipation: it winds up before every mechanism flight
    }
    if (run === 0) {
      if (t < mine[0]!.t0) coil(1);   // wound at frame 0 (the loop ends on the same pose), let go into the first flight
      if (t >= T.title!) {   // after the hook the ticket flies off to the top right
        const ex = clamp((t - T.title!) / 0.45);
        if (ex >= 1) return null;
        const q = ex * ex;
        x = AX + 1100 * q; y = STY[ES]! - 1300 * q; rot = 0.9 * q; lift = 0.6 * Math.sin(Math.min(1, ex * 2) * Math.PI / 2);
      }
    } else if (run === 1) {
      const g0 = T.g0!, g1 = T.coin!;   // the mechanism: the bubble becomes a ticket at the first station
      if (t < g0) return null;
      grow = smooth((t - g0) / (g1 - g0)); cells = clamp((t - (g1 - 0.05)) / 0.3); bub = t >= g1 - 0.02;
      if (t < g1) y = STY[0]!;
      const ex = clamp((t - T.why!) / 0.45);   // and off again on "why not seven"
      if (t >= T.why!) { if (ex >= 1) return null; const q = ex * ex; x = AX - 1100 * q; y = STY[ES]! - 700 * q; rot = -0.9 * q; lift = 0.6 * Math.sin(Math.min(1, ex * 2) * Math.PI / 2); }
    } else {
      // the loop: the ticket slides out of the coin onto the first station and winds up for the first flight of frame 0
      const t0 = T.reset! - 0.32;
      if (t < t0) return null;
      if (t < T.reset!) { const u = clamp((t - t0) / 0.32); y = lerp(LINE_TOP, STY[0]!, u * u); }
      else { const age = t - T.reset!; y = STY[0]!; if (age < 0.7) { const r = ring(age, 0.08, 15); sy = 1 - 0.17 * r; sx = 1 + 0.1 * r; } }
      for (let k = 0; k < 2; k++) { const tb = T.reset! + k * this.P; if (t >= tb && t < tb + 0.35) pulse[k] = Math.pow(1 - (t - tb) / 0.35, 2); }
      if (t >= this.E - 0.38) { sy = 1; sx = 1; coil(smooth((t - (this.E - 0.38)) / 0.38)); }
    }
    return { x, y, rot, sx, sy, lift, punched, pulse, grow, cells, bub, t };
  }

  // ------------------------------------------------------------------ draw
  /** the paper at time t */
  paintBg(c: C, t: number) {
    const p = this.coinPose(t), T = this.T, red = t >= T.catch! + 0.2 && t < T.cta! + 0.05;
    this.paper(c, this.cam(t), 1, { x: p.x + 80 * Math.sin((TAU * 2 * t) / this.E), y: p.y, rgb: red ? '214,31,63' : '255,100,50', k: 1 - clamp(this.morphU(t) * 3) });   // the key light drifts two periods per loop (seam-safe): a world, not a printed plane
  }
  /** everything on the paper at time t: the world, the veil, the screen layer, the captions and the subscribe card */
  paintFg(c: C, t: number) {
    const cam = this.cam(t);
    // the veil: the world fades into the paper while the boards speak (drawn as the world's own alpha, so the paper's light and river stay)
    const veil = keys(t, this.veilKeys);
    if (veil < 0.997) {
      c.save(); c.globalAlpha = 1 - veil; this.camT(c, cam);
      this.world(c, t, cam);
      c.restore();
    }
    const [shx, shy] = this.shake(t);
    c.save(); c.translate(shx, shy);
    this.screen(c, t, cam);
    c.restore();
    this.captions(c, t, CAP_Y, 480);
    if (t >= this.T.sub0!) subscribe(c, t, this.T.sub0!, this.T.sub1!, { x: 470, y: 1110, s: 0.96, dark: false });
  }
  /** the taps (draws per engine sub-frame) of the paper and of the picture: where something moves fast (windows from build()) many, else 4 */
  tapPlan(t: number): [number, number] {
    let m = 4;
    for (const [a, b, k] of this.fastWin) if (t >= a && t < b) m = Math.max(m, k);
    if (m <= 4) return [1, m];
    const e = 1 / 60, c0 = this.cam(t - e), c1 = this.cam(t + e);
    const dCam = Math.abs(c1.wy * c1.z - c0.wy * c0.z) + 700 * Math.abs(c1.z - c0.z);   // px the paper moves in one frame
    return [dCam > 6 ? 6 : 1, m];
  }
  override draw(c: C, f: Frame) {
    const [mBg, mFg] = this.tapPlan(f.t);
    this.tapped(c, f, (cc, t) => this.paintBg(cc, t), (cc, t) => this.paintFg(cc, t), mBg, mFg);
  }
  override top(_c: C, _f: Frame) {}

  /** where the line starts: at the bottom edge of what hangs on it (the coin, which stretches into the name plate) */
  lineTopWorld(t: number, cam: Cam): number {
    const cp = this.coinPose(t), mu = this.morphU(t);
    const b = lerp(cp.y + cp.s * BR - 14, 215 + PLATE_H - 10, mu);
    return Math.max(LINE_TOP, cam.wy + (b - cam.ay) / cam.z);
  }

  world(c: C, t: number, cam: Cam) {
    const T = this.T, run = this.run(t);
    // ---- the line: orange, with a dead (grey, dashed) span
    const g = this.grey(t), top = this.lineTopWorld(t, cam);
    c.save(); c.lineCap = 'butt'; c.strokeStyle = SIGNAL; c.lineWidth = 44;
    c.beginPath();
    if (!g) { c.moveTo(AX, top); c.lineTo(AX, LINE_END); }
    else { c.moveTo(AX, top); c.lineTo(AX, g[0]); if (g[1] < LINE_END) { c.moveTo(AX, g[1]); c.lineTo(AX, LINE_END); } }
    c.save(); c.translate(5, 8); c.strokeStyle = 'rgba(16,22,36,0.11)'; c.stroke(); c.restore();   // the ribbon of ink sits a little above the paper
    c.stroke();
    if (g && g[1] > g[0] + 1) {
      c.strokeStyle = ASH; c.lineWidth = 28; c.setLineDash([24, 20]); c.lineDashOffset = -t * 14;
      c.beginPath(); c.moveTo(AX, g[0]); c.lineTo(AX, g[1]); c.stroke(); c.setLineDash([]);
    }
    c.restore();
    // ---- stations (the radios grow on "radios", their arcs pulse on the beat and flash when the message lands)
    const P = this.P, ph = (((t - 0.2) / P) % 1 + 1) % 1, arcsOn = 1 - smooth((t - (T.plateOut! + 0.1)) / 0.3);
    const beat = (d: number) => 0.3 + 0.7 * Math.exp(-((((ph - d) % 1) + 1) % 1) / 0.28);
    for (let i = 0; i < STY.length; i++) {
      if (STY[i]! < top + 16) continue;   // above the line's start (hidden behind the coin or the plate)
      let pop = 0, visited = false, flash = 0;
      for (const p of this.punches) if (p.st === i && p.run === run && t >= p.t) { pop = Math.max(pop, Math.exp(-(t - p.t) / 0.1)); visited = !(run === 0 && t > T.title! + 0.3); }
      for (const h of this.bubHops) if (h.to === i && t >= h.t1 && t < T.coin!) { pop = Math.max(pop, Math.exp(-(t - h.t1) / 0.1)); flash = Math.max(flash, Math.exp(-(t - h.t1) / 0.22)); if (t < T.plateOut! + 0.2) visited = true; }
      // the end card: a pulse runs down the stations on every beat ("it passes along"), faded out before the last second of the loop
      if (t > T.cta! + 0.8) pop = Math.max(pop, 0.5 * clamp((29.7 - t) / 0.3) * Math.exp(-((((t - 0.2 - 0.07 * i) / P) % 1 + 1) % 1) * P / 0.11));
      const g2 = !!g && STY[i]! > g[0] + 1 && STY[i]! < g[1];
      const ant = i <= 5 ? ob(clamp((t - (T.radios! - 0.02 + 0.06 * i)) / 0.35)) * (1 - smooth((t - (T.docs! - 0.1)) / 0.4)) : 0;   // the antennas leave with the veil (under it they read as stray dots)
      // the mesh ticks on top to bottom once the name plate has landed (nothing but a glint moved for 0.75 s)
      { const sp = T.title! + 0.5 + 0.12 * i; if (t >= sp && t < sp + 0.4 && run === 0) pop = Math.max(pop, Math.exp(-(t - sp) / 0.1)); }
      drawStation(c, { x: AX, y: STY[i]!, fill: visited ? EMBER : CARD, ink: g2 ? ASH : INK, pop, antenna: ant, a: g2 ? 0.85 : 1, arcs: [arcsOn * Math.max(beat(0), flash), arcsOn * Math.max(beat(0.18), flash)] });
    }
    for (const p of this.punches) if (p.run === run) drawRipples(c, AX, STY[p.st]!, t - p.t);
    for (const h of this.bubHops) if (t < T.coin!) drawRipples(c, AX, STY[h.to]!, t - h.t1, SIGNAL, { max: 230, n: 3 });
    drawRipples(c, AX, STY[0]!, t - 0.2, SIGNAL, { max: 170, n: 2 });          // the origin transmits on the first downbeat of the loop ...
    drawRipples(c, AX, STY[0]!, t - T.bub0!, SIGNAL, { max: 150, n: 2 });      // ... when the bubble is born ...
    drawRipples(c, AX, STY[0]!, t - T.reset!, SIGNAL, { max: 170, n: 2 });     // ... and when the ticket is back on its first station
    for (let i = ES; i <= ES + 2; i++) drawRipples(c, AX, STY[i]!, t - T.seven! - 0.12 * (i - ES), SIGNAL, { max: 210, n: 3 });   // "why not seven?": every node repeats
    // ---- the speech bubble (beat 1), the ticket and its confetti (the bubble goes on top of the ticket that grows around it)
    const tk = this.ticketAt(t);
    if (t < T.g0!) this.bubble(c, t);
    if (tk) drawTicket(c, tk);
    if (t >= T.g0!) this.bubble(c, t);
    for (const p of this.punches) { const age = t - p.t; if (age > 0 && age < 1.3 && p.run === run) drawConfetti(c, AX + 20, STY[p.st]!, age, p.seed); }
    // ---- STOP roundels (on top of the ticket that lands beside them)
    for (const s of this.stops) {
      const a = t - s.t;
      if (a < 0 || t > s.t1 + 0.25) continue;
      const k = ob(clamp(a / 0.28), 1.8), out = ease.inCubic(clamp((t - s.t1) / 0.2));
      drawStop(c, AX, STY[ES]! + 150, 0.95 * k * (1 - out), { rot: -0.06 * Math.exp(-a * 5) * Math.cos(a * 30) });
    }
  }

  /** the message: a bubble that pops out at the first node, hops node to node (past the last real station), flies back and becomes the ticket */
  bubble(c: C, t: number) {
    const T = this.T;
    if (t < T.bub0! || t > T.coin! + 0.2) return;
    let x = AX, y = STY[0]!, lift = 0, s = 2.8, rot = 0;
    const born = ob(clamp((t - T.bub0!) / 0.3), 1.7);
    let at = 0;
    for (const h of this.bubHops) if (t >= h.t1) at = h.to;
    y = STY[at]!;
    const hop = this.bubHops.find((h) => t >= h.t0 && t < h.t1);
    if (hop) { const p = this.hopPos(hop, t); x = p.x - 10; y = p.y; lift = p.lift; rot = (hop.from % 2 ? -1 : 1) * 0.14 * p.lift; }
    else { y += 3 * Math.sin(t * 6.5); s *= 1 + 0.09 * Math.exp(-((((t - 0.2) / this.P) % 1) * this.P) / 0.1); }   // parked: it pulses on the beat
    if (t >= T.bubBack!) {   // back to the first node
      const u = clamp((t - T.bubBack!) / 0.3), k = u * u * (3 - 2 * u);
      y = lerp(STY[5]!, STY[0]!, k); x = AX; lift = Math.sin(Math.PI * u) * 0.5;
    }
    const g0 = T.g0!, g1 = T.coin!;   // and into the ticket's stub
    if (t >= g0) { const u = smooth((t - g0) / (g1 - g0)); x = lerp(AX, AX - 120, u); y = STY[0]! + lerp(0, -4, u); s = lerp(2.8, 1, u); }
    if (t < g0) shadowEllipse(c, x + 14, y + 34 + 16 * lift, 26 * s, 12, 0.24 * (1 - lift * 0.4));
    drawBubble(c, x, y - 28 * lift, s * born * (1 + 0.12 * lift), { rot });
  }

  // ------------------------------------------------------------------ the screen layer
  screen(c: C, t: number, cam: Cam) {
    this.coin(c, t);
    this.floats(c, t);
    this.lockup(c, t);
    this.plate(c, t);
    this.labels(c, t, cam);
    this.signs(c, t);
    this.advice(c, t);
    this.catchScene(c, t);
    this.cta(c, t);
    this.header(c, t);
  }

  /** the hook's countdown: a red -1 floats up from every punch into the empty right half (placed on the screen where the landing was, so the camera does not carry it into the headline) */
  floats(c: C, t: number) {
    for (const p of this.punches) {
      const age = t - p.t;
      if (p.run !== 0 || age < 0 || age > 0.8) continue;
      const [sx, sy] = this.toScreen(this.cam(p.t), AX + 300, STY[p.st]! - 34), u = age / 0.8, sc = 1 + 0.4 * Math.exp(-age / 0.07);
      c.save(); c.globalAlpha *= 1 - smooth((u - 0.15) / 0.4); c.translate(sx, sy - 80 * ease.outCubic(u)); c.scale(sc, sc);
      c.font = font(DISP, 92); c.fillStyle = BLOOD; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('\u22121', 0, 0); c.restore();
    }
  }

  // ---- the route bullet
  coinPose(t: number) {
    const x = keys(t, this.pose.x), y = keys(t, this.pose.y), s = keys(t, this.pose.s);
    return { x, y, s, spin: 0, present: true, sy: 1 };
  }
  /** 0 = the route bullet, 1 = the name plate: the disc stretches into the bar on "That's Meshtastic" and back into a disc after the signs */
  morphU(t: number) {
    const T = this.T, d = 0.34;
    if (t < T.title!) return 0;
    if (t < T.title! + d) return ease.inOutCubic((t - T.title!) / d);
    if (t < T.plateOut!) return 1;
    if (t < T.plateOut! + d) return 1 - ease.inOutCubic((t - T.plateOut!) / d);
    return 0;
  }
  numeral(c: C, face: string) {
    const size = 430;
    c.font = font(DISP, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    const m = c.measureText(face), asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
    c.fillStyle = CARD; c.fillText(face, 0, (asc - desc) / 2);
  }
  faceDraw(c: C, face: string, r: number, t: number, shade = 0) {
    const lock = face === 'lock';
    c.fillStyle = lock ? BLOOD : SIGNAL; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    const vol = c.createRadialGradient(-r * 0.34, -r * 0.42, r * 0.08, 0, 0, r);   // the key light from the upper left gives the disc volume
    vol.addColorStop(0, 'rgba(255,244,230,0.22)'); vol.addColorStop(0.55, 'rgba(255,244,230,0)'); vol.addColorStop(1, 'rgba(16,22,36,0.22)');
    c.fillStyle = vol; c.beginPath(); c.arc(0, 0, r - 8, 0, TAU); c.fill();
    c.lineWidth = 13; c.strokeStyle = INK; c.beginPath(); c.arc(0, 0, r - 6.5, 0, TAU); c.stroke();
    c.lineWidth = 6; c.strokeStyle = 'rgba(255,251,241,0.38)'; c.beginPath(); c.arc(0, 0, r - 22, Math.PI * 0.95, Math.PI * 1.55); c.stroke();
    if (lock) drawPadlock(c, ob(clamp((t - this.T.lockOpen!) / 0.3), 1.6));
    else if (/^\d$/.test(face)) this.numeral(c, face);
    if (shade > 0) { c.fillStyle = `rgba(16,22,36,${shade})`; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); }
  }
  coin(c: C, t: number) {
    const fs = this.faces, p = this.coinPose(t), mu = this.morphU(t);
    let i = 0; for (let j = 0; j < fs.length; j++) if (fs[j]!.t <= t) i = j;
    const cur = fs[i]!, prev = fs[Math.max(0, i - 1)]!;
    const u = clamp((t - cur.t) / cur.dur), a = i === 0 || u >= 1 ? Math.PI : Math.PI * ease.outBack(u, 1.35);
    const showNew = i === 0 || a >= Math.PI / 2, still = i === 0 || cur.dur < 0.05;
    if (mu > 0.001) {   // the match cut: the disc stretches into the name plate (and back)
      const x0 = lerp(p.x - BR * p.s, 70, mu), x1 = lerp(p.x + BR * p.s, 890, mu), y0 = lerp(p.y - BR * p.s, 215, mu), y1 = lerp(p.y + BR * p.s, 215 + PLATE_H, mu);
      const r = lerp(BR * p.s, 22, mu), lw = lerp(13, 8, mu), w = x1 - x0, h = y1 - y0;
      c.save();
      shadowEllipse(c, p.x + 14, p.y + BR * 0.92 + 12, BR * 0.86 * (1 - mu), 26 * (1 - mu), 0.3 * (1 - mu));
      c.fillStyle = 'rgba(16,22,36,0.10)'; rr(c, x0 + 6, y0 + 14, w, h, r); c.fill();
      c.fillStyle = 'rgba(16,22,36,0.14)'; rr(c, x0 + 3, y0 + 7, w, h, r); c.fill();
      c.fillStyle = SIGNAL; rr(c, x0, y0, w, h, r); c.fill();
      c.lineWidth = lw; c.strokeStyle = INK; rr(c, x0 + lw / 2, y0 + lw / 2, w - lw, h - lw, Math.max(2, r - lw / 2)); c.stroke();
      const gl = clamp(1 - mu * 2.4);   // the disc's gloss stays on the stretching shape until the plate is a bar
      if (gl > 0.02) {
        c.save(); c.translate((x0 + x1) / 2, (y0 + y1) / 2); c.scale(w / (2 * BR * p.s), h / (2 * BR * p.s));
        c.lineWidth = 6; c.strokeStyle = `rgba(255,251,241,${0.38 * gl})`; c.beginPath(); c.arc(0, 0, (BR - 22) * p.s, Math.PI * 0.95, Math.PI * 1.55); c.stroke(); c.restore();
      }
      const face = showNew ? cur.face : prev.face, na = clamp(1 - mu * 2.2);
      if (na > 0.02 && /^\d$/.test(face)) { c.globalAlpha = na; c.translate((x0 + x1) / 2, (y0 + y1) / 2); c.scale(1 - 0.4 * mu, 1 - 0.4 * mu); this.numeral(c, face); }
      c.restore();
      return;
    }
    // the quiet orange hum rings (one per beat of the quote), then "network issues": red rings leave the coin, which shakes
    for (const t0 of this.hum) {
      const q = t - t0; if (q < 0 || q > 0.9) continue;
      const k = ease.outCubic(q / 0.9);
      c.save(); c.globalAlpha = (1 - k) * 0.42; c.strokeStyle = SIGNAL; c.lineWidth = 2 + 8 * (1 - k);
      c.beginPath(); c.arc(p.x, p.y, BR * p.s + 8 + 120 * k, 0, TAU); c.stroke(); c.restore();
    }
    for (const t0 of this.rings) {
      const q = t - t0; if (q < 0 || q > 0.6) continue;
      const k = ease.outCubic(q / 0.6);
      c.save(); c.globalAlpha = (1 - k) * 0.85; c.strokeStyle = BLOOD; c.lineWidth = 3 + 11 * (1 - k);
      c.beginPath(); c.arc(p.x, p.y, BR * p.s + 10 + 130 * k, 0, TAU); c.stroke(); c.restore();
    }
    const [jx, jy] = this.jitter(t);
    const sy = still ? 1 : Math.max(0.02, Math.abs(Math.cos(a)));
    const lift = still ? 0 : Math.sin(Math.min(a, Math.PI)) * 22;
    let k = 0; for (const [tk, s] of this.kicks) if (t >= tk && t < tk + 0.6) k = Math.max(k, s * Math.exp(-(t - tk) / 0.09));
    const bob = 4 * Math.sin((TAU * 40 * t) / this.E);
    const sc = p.s * (1 + 0.035 * k), cy = p.y + bob + jy;
    shadowEllipse(c, p.x + jx + 14, cy + BR * 0.92 * p.s + 12 + lift * 0.8, BR * 0.86 * p.s, 26 * p.s, 0.3 * clamp(1 + (p.y - BY) / 600, 0, 1));
    if (!still && sy < 0.97) {   // the coin has an edge: while it turns it shows its rim (a stack of ink discs), not a flat squash
      const th = 30 * Math.sqrt(1 - sy * sy); c.save(); c.translate(p.x + jx, cy - lift); c.fillStyle = INK;
      for (let q = 1; q <= 6; q++) { c.beginPath(); c.ellipse(0, (q / 6) * th, (BR - 3) * sc, (BR - 3) * sc * sy, 0, 0, TAU); c.fill(); }
      c.restore();
    }
    c.save(); c.translate(p.x + jx, cy - lift); c.scale(sc, sc * sy);
    this.faceDraw(c, showNew ? cur.face : prev.face, BR, t, 0.22 * (1 - sy));
    // an enamel glint sweeps the new face after every flip (the name plate has one, the coin did not)
    const gs = (t - cur.t - cur.dur - 0.02) / 0.5;
    if (i > 0 && cur.dur >= 0.05 && gs > 0 && gs < 1) {
      c.save(); c.beginPath(); c.arc(0, 0, BR - 8, 0, TAU); c.clip();
      const bx = -BR - 60 + (2 * BR + 120) * ease.inOutCubic(gs); c.fillStyle = 'rgba(255,255,255,0.28)';
      c.beginPath(); c.moveTo(bx, -BR); c.lineTo(bx + 56, -BR); c.lineTo(bx - 30, BR); c.lineTo(bx - 86, BR); c.closePath(); c.fill(); c.restore();
    }
    c.restore();
  }
  /** the 7 on "network issues": the coin buzzes (4 px at 24 Hz) while the trouble is spoken */
  jitter(t: number): [number, number] {
    const a = this.jit;
    if (t < a[0] || t > a[1]) return [0, 0];
    const env = Math.min(1, (t - a[0]) / 0.05) * Math.min(1, (a[1] - t) / 0.12);
    return [4 * env * Math.sin(TAU * 24 * t), 3 * env * Math.sin(TAU * 24 * t + 1.3)];
  }

  lockup(c: C, t: number) {
    const T = this.T, x = RCX;
    const wave = (i: number) => { const a = t - (0.2 + i * 0.04); return a > 0 && a < 0.55 ? -15 * Math.sin(Math.PI * Math.min(1, a / 0.55)) * Math.exp(-a * 2.6) : 0; };
    const hl = { stag: 0.04, dur: 0.32, rise: 120, over: 1.4 }, size = 80;
    // HOP LIMIT: the poster (hook), the mechanism and the advice, and the poster again
    kinetic(c, 'HOP', x, 372, size, DISP, INK, t, -9, { ...hl, out: T.title!, outDur: 0.16, dy: (i) => wave(i) });
    kinetic(c, 'LIMIT', x, 464, size, DISP, INK, t, -9, { ...hl, out: T.title! + 0.04, outDur: 0.16, dy: (i) => wave(i + 3) });
    kinetic(c, 'HOP', x, 372, size, DISP, INK, t, T.coin! - 0.42, { ...hl, out: T.real! - 0.24, outDur: 0.16 });
    kinetic(c, 'LIMIT', x, 464, size, DISP, INK, t, T.coin! - 0.36, { ...hl, out: T.real! - 0.2, outDur: 0.16 });
    kinetic(c, 'HOP', x, 372, size, DISP, INK, t, T.cta! + 0.2, hl);
    kinetic(c, 'LIMIT', x, 464, size, DISP, INK, t, T.cta! + 0.26, hl);
    // THE CATCH (64 px: it stays out of the right-hand UI strip)
    kinetic(c, 'THE', x, 372, 64, DISP, BLOOD, t, T.catch! + 0.02, { ...hl, out: T.cta! + 0.06, outDur: 0.16 });
    kinetic(c, 'CATCH', x, 444, 64, DISP, BLOOD, t, this.s('catch', -0.02), { ...hl, out: T.cta! + 0.09, outDur: 0.16 });
    // the tag under it: DEFAULT on the poster (it goes with the first hop: it never sits beside a 2, 1 or 0), a REPEAT -1 chip stamped on every punch,
    // MAX 7, then DEFAULT again
    const tag = (s: string, o: { fill?: string; col?: string; size?: number; sp?: number; sc?: number; a?: number; y?: number; x?: number; align?: 'left' | 'right' }) =>
      chip(c, s, o.x ?? x, o.y ?? 540, { size: o.size ?? 38, fill: o.fill ?? EMBER, line: INK, align: o.align ?? 'left', col: o.col ?? INK, sp: o.sp ?? 1, sc: o.sc, a: o.a });
    if (t < 0.5) tag('DEFAULT', { size: 36, sp: 3, a: 1 - clamp((t - (T.h1! - T.fl! + 0.02)) / 0.14) });
    const minus = (p: { t: number }, end: number, fade: number) => {
      const a = t - p.t;
      if (a < 0 || t >= end) return;
      const k = ob(clamp(a / 0.22), 1.9);
      tag('REPEAT \u22121', { y: 540 - 8 * (1 - k), sc: k, a: 1 - clamp((t - (end - fade)) / fade) * (fade > 0 ? 1 : 0) });
    };
    const hookP = this.punches.filter((p) => p.run === 0), mech = this.punches.filter((p) => p.run === 1);
    for (const p of hookP) { const next = hookP.find((q) => q.t > p.t); minus(p, next ? next.t : T.title! + 0.15, next ? 0 : 0.15); }
    for (const p of mech) { const next = mech.find((q) => q.t > p.t); minus(p, next ? next.t : T.why! - 0.05, 0); }
    if (t >= T.seven! + 0.05 && t < T.real! - 0.22) { const k = ob(clamp((t - (T.seven! + 0.05)) / 0.25), 1.9); tag('MAX 7', { size: 40, sp: 2, sc: k }); }
    if (t >= T.real! + 0.2 && t < T.catch! + 0.1) { const k = ob(clamp((t - (T.real! + 0.2)) / 0.25), 1.9); tag('MAX 7', { size: 40, sp: 2, sc: k, x: 890, y: 430, align: 'right' }); }
    if (t >= T.cta! + 0.3) {
      const q = t - (T.cta! + 0.3), k = ob(clamp(q / 0.22), 1.9), tb = T.cta! + this.P, pop = t > tb ? 1 + 0.18 * Math.exp(-(t - tb) / 0.1) : 1;
      tag('DEFAULT', { size: 36, sp: 3, sc: k * pop });
    }
  }

  // ---- the name plate's text and its chips (the plate itself is the stretched coin, see coin())
  plate(c: C, t: number) {
    const T = this.T, h = PLATE_H, x0 = 70, w = 820, y0 = 215;
    const tn = Math.max(this.s('meshtastic', -0.05), T.title! + 0.2);
    if (t < tn - 0.02 || t > T.plateOut! + 0.1) return;
    const outK = ease.inCubic(clamp((t - (T.plateOut! - 0.06)) / 0.16)), o = 1 - outK;
    // the name as plain text with the registered mark (the project's trademark policy: the mark on the first prominent use)
    const nameW = measure('MESHTASTIC', DISP, 80), nx = x0 + w / 2 - (nameW + 4 + 30) / 2;
    kinetic(c, 'MESHTASTIC', nx, y0 + h / 2 + 28, 80, DISP, CARD, t, tn, { align: 'left', stag: 0.04, dur: 0.28, rise: 110, over: 1.3, out: T.plateOut! - 0.08, outDur: 0.14 });
    kinetic(c, '\u00AE', nx + nameW + 4, y0 + h / 2 - 4, 34, DISP, CARD, t, tn + 0.5, { align: 'left', dur: 0.22, rise: 40, over: 2, out: T.plateOut! - 0.08, outDur: 0.14 });
    const sw = clamp((t - (tn + 0.6)) / 0.6);   // a glint crosses the plate once the name has landed
    if (sw > 0 && sw < 1 && o > 0.5) {
      c.save(); rr(c, x0, y0, w, h, 22); c.clip(); c.fillStyle = 'rgba(255,255,255,0.34)';
      const bx = x0 - 120 + (w + 240) * ease.inOutQuad(sw);
      c.beginPath(); c.moveTo(bx, y0); c.lineTo(bx + 64, y0); c.lineTo(bx + 14, y0 + h); c.lineTo(bx - 50, y0 + h); c.closePath(); c.fill(); c.restore();
    }
    // the chips stack in the right column, flush with the plate's right edge: the claims (free, open source, GPL-3.0) as three tags
    const sz = 46, sp = 2, ys = [440, 530, 620];
    const at = (t0: number) => clamp((t - t0) / 0.25);
    const ck = (s: string, t0: number, y: number, fill: string, col: string) => { const k = at(t0); if (k > 0) chip(c, s, 890, y, { size: sz, fill, line: INK, align: 'right', col, sp, sc: ob(k, 1.9) * (0.4 + 0.6 * o), a: o }); };
    ck('FREE SOFTWARE', T.free!, ys[0]!, EMBER, INK); ck('OPEN SOURCE', T.open!, ys[1]!, INK, CARD); ck('GPL-3.0', T.gpl!, ys[2]!, CARD, INK);
  }

  // ---- station names (the mechanism)
  labels(c: C, t: number, cam: Cam) {
    const T = this.T;
    // beat 2 (radios, 5.9-8 s): the nodes get their names while their antennas grow, then the prohibition signs take the column; beat 3: the mechanism
    const b2 = t >= T.radios! + 0.1 && t < T.noNet! - 0.05;
    if (!b2 && (t < T.coin! - 0.2 || t > T.why! - 0.02)) return;
    const times = b2 ? [0, 0, T.radios! + 0.2, T.radios! + 0.35, T.radios! + 0.5] : [T.coin! + 0.05, T.m1!, T.m2!, T.m3!, T.m4!], out = b2 ? T.noNet! - 0.15 : T.why! - 0.2;
    for (let i = 0; i <= ES; i++) {
      const [, y] = this.toScreen(cam, AX, STY[i]!);
      if (y < 700 || y > 1400) continue;
      const a = clamp((y - 700) / 60) * clamp((1360 - y) / 40);   // fades in and out at the edges of the free area instead of popping
      kinetic(c, NAMES[i]!, 568, y + 16, 44, HEAD, INK, t, times[i]! - 0.02, { stag: 0.025, dur: 0.28, rise: 54, over: 1.3, out, outDur: 0.14, a });
    }
  }

  // ---- the two prohibition signs (beat 1)
  signs(c: C, t: number) {
    const T = this.T, out = clamp((t - (T.plateOut! + 0.10)) / 0.2);   // (the signs may overlap the morph: the cell-service sign had 0.15 s of reading time)
    const sgn = (t0: number, kind: 'wifi' | 'bars', y: number) => {
      const a = t - t0; if (a < 0 || out >= 1) return;
      const k = ob(clamp(a / 0.26), 2.0), sl = ease.outCubic(clamp((a - 0.12) / 0.2));
      drawNoSign(c, 690, y, kind, 1.5 * k * (1 - out), { slash: sl });   // 1.5x: the right column was empty and the message a speck next to the name plate
    };
    sgn(T.noNet!, 'wifi', 850); sgn(T.noCell!, 'bars', 1090);
  }

  // ---- the service notice and the roundel bar (advice)
  advice(c: C, t: number) {
    const T = this.T;
    if (t >= T.docs! - 0.2 && t < T.boardOut! + 0.5) {
      const inK = ob(clamp((t - (T.docs! - 0.2)) / 0.4), 1.4), outK = ease.inCubic(clamp((t - T.boardOut!) / 0.4));
      const w = 820, h = 92 + 34 + this.qLines * 82 + 56, push = 1 + 0.04 * clamp((t - T.docs!) / (T.boardOut! - T.docs!));   // a slow push-in on the quote
      // the board breathes and ticks on every word of the quote (it is 0 again before the part seam at 20 s, and `push` stays as it was: it would pop there)
      const env = clamp((t - (T.docs! + 0.3)) / 0.3) * clamp((T.boardOut! - 0.45 - t) / 0.3); let tick = 0; for (const q of this.qw) if (t >= q.t) tick = Math.max(tick, Math.exp(-(t - q.t) / 0.07));
      c.save(); c.translate(70 + w / 2, 770 + h / 2); c.scale(push, push); c.translate(-(70 + w / 2), -(770 + h / 2));
      drawNotice(c, { x: 70 - outK * 1100, y: 770 + (1 - inK) * 800 + env * (5 * Math.sin((t - T.docs!) * 3.1) - 4 * tick), w, h, rot: -0.012 + 0.03 * outK, t, qw: this.qw, size: 64, lineH: 82, indent: 0 });
      c.restore();
    }
    if (t >= T.real! - 0.02 && t < T.catch! + 0.5) {
      // in from the right, out to the left (the notice left the same way)
      drawRoundelBar(c, { cx: 480, cy: 1160, w: 820, h: 270, t, tIn: T.real!, tReally: this.s('really', -0.02), tThree: this.s('three', -0.02), tIsFine: this.s('is', -0.02), tOut: T.catch! + 0.1, tFine: this.s('fine') });
    }
  }

  // ---- the catch: the key on an ink ticket, the banner
  catchScene(c: C, t: number) {
    const T = this.T;
    if (t < T.keyIn! - 0.2 || t > T.cta! + 0.7) return;
    const exitK = ease.inCubic(clamp((t - (T.cta! + 0.1)) / 0.34));
    // the key plate came up from below and leaves to the left, the banner slammed in from the left and leaves to the right: neither crosses the caption
    c.save(); c.translate(-exitK * 1100, 0);
    drawKeyPlate(c, { x: 480, y: 725, w: 820, h: 300, t, tIn: T.keyIn! - 0.08, chars: this.keyChars });
    c.restore();
    drawBanner(c, { x: 480, y: 1050, w: 820, h: 266, t, tIn: T.anyone! - 0.3, tAnyone: this.s('anyone'), tCan: this.s('can'), tRead: this.s('read'), tYour: this.s('your4'), tTexts: this.s('texts4'), tOut: T.cta! + 0.1 });
  }

  // ---- the end card: the full video as a big punched ticket (the subscribe card sits under it)
  cta(c: C, t: number) {
    const T = this.T;
    if (t < T.cta! + 0.1 || t > T.sub1! + 0.5) return;
    drawCtaTicket(c, { x: 480, y: 800, w: 820, h: 180, t, tIn: T.cta! + 0.3, tOut: T.sub1! });
  }

  header(c: C, t: number) {
    const plate = clamp(this.morphU(t) * 3);
    c.save();
    c.globalAlpha = 1 - plate;
    c.font = font(HEAD, 34); c.letterSpacing = '5.5px'; c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillText('MESHTASTIC\u00AE', 70, 172);
    c.letterSpacing = '0px';
    c.restore();
    chip(c, 'ILLUSTRATION', 890, 160, { size: 28, col: INK, line: INK, sp: 2 });
  }

  override capHi(t: number) {
    const T = this.T;
    if (t >= T.docs! - 0.1 && t < T.real! - 0.1) return { hi: BLUE, on: CARD, line: BLUE };
    if (t >= T.catch! - 0.05 && t < T.cta! - 0.05) return { hi: BLOOD, on: CARD, line: BLOOD };
    return { hi: EMBER, on: INK, line: SIGNAL };
  }

  override lines(_X: LineBatch, _f: Frame) {}
  override postX(_f: Frame): PostOverrides { return { exposure: 1.045 }; }
}
void [MONO];
