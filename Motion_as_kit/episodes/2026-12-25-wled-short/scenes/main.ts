// WLED Short (theme `marquee`): the KINETIC style on a theatre-marquee stage. One hero card per beat (push, flip and one match
// cut), Nut acts out each sentence, captions build at the top, the bench names the tool. The payoff fires full-frame on "zero".
// Frame 0 and the last frame are the same picture, so it loops. All lights and screens are illustrations (tagged).
import type { Frame, PostOverrides } from '@engine/scene';
import { W, H } from '@engine/gl';
import { rgba } from '@engine/palette';
import { clamp, ease, lerp } from '@engine/util';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import * as K from '@kit/_kinetic';
import * as C from './cards';
import { bench, eio, house, nearBulbs, sign, skyFireworks, ST } from './kinlib';
import { glow, type RGB } from './leds';

type Ctx = CanvasRenderingContext2D;
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const PUSH = 0.4, DIST = 1060;
// fast moves are slow enough and eased at both ends so their motion blur reads as blur, not as stepped copies
const FLIP = 0.48;
/** beat indices that get an extra move of their own */
const CATCH = 7, ZERO = 11;
/** the bed's tempo (episode.json), beat 1 at 0.12 s */
const BPM = 90.91;
const sine = (u: number) => (1 - Math.cos(Math.PI * clamp(u))) / 2;
/** one continuous half turn 0..π centred on t0, the card edge-on at t0 */
const turn = (t: number, t0: number) => Math.PI * sine((t - t0) / FLIP + 0.5);
/** a time on a half frame, so no frame averages two layouts */
const half = (x: number) => (Math.floor(x * 30) + 0.5) / 30;

interface Beat {
  t0: number;
  enter: 'none' | 'push' | 'flip' | 'match';
  fill: string;
  line: string;
  accent: RGB;
  draw: (c: Ctx, t: number) => void;
}

export default class WledShort extends Stage {
  private T: C.Times = {};
  private caps: K.Phrase[] = [];
  private beats: Beat[] = [];
  private dur = 30;
  private chase = 1.2;

  build() {
    const L = this.ctx.lyrics.lines;
    const at = (line: number, word: string, nth = 0) => {
      const w = L[line]!.words.filter((x) => key(x.w) === key(word))[nth];
      if (!w) throw new Error(`no word '${word}' (#${nth}) in line ${line}`);
      return w.start;
    };
    this.dur = this.ctx.audio.duration;
    this.chase = Math.round(1.2 * this.dur) / this.dur; // whole cycles, so the bulbs loop
    const cut = (i: number) => half(L[i]!.start - 0.16);
    const zero = at(5, 'zero');
    const T: C.Times = {
      midnight: at(0, 'midnight'),
      c1: cut(1), wled: at(1, 'WLED'), esp32: at(1, 'ESP32'),
      c1b: half(at(1, "It's") - 0.3), free: at(1, 'free'), open: at(1, 'open'),
      c2: cut(2), power: at(2, 'power'), data: at(2, 'data'), ground: at(2, 'ground'),
      c2b: half(at(2, 'then') + 0.1), flash: at(2, 'flash'), browser: at(2, 'browser'),
      c3: cut(3), each: at(3, 'each'), color: at(3, 'color'),
      c3b: half(at(3, 'color') + 0.45), n200: at(3, '200'), fxw: at(3, 'effects'),
      c4: cut(4), catch: at(4, 'catch') + 0.2, volt: at(4, '5-volt'), full: at(4, 'full'), // the stamp lands after the push
      c4b: half(at(4, 'about') + 0.12), ma55: at(4, '55'), per: at(4, 'per'), // "all white" holds until the flip
      c4c: half(at(4, 'so') - 0.14), size: at(4, 'size'), supply: at(4, 'supply'),
      c5: half(L[5]!.start - 0.35), set: at(5, 'set'), countdown: at(5, 'countdown'), goal: at(5, 'goal'), and1: at(5, 'and'),
      zero, c5b: half(zero - 1.0), change: at(5, 'change'),
      c6: cut(6), yours: at(6, 'yours'),
    };
    T.loop = half(this.dur - 0.46);
    this.T = T;
    const card = (t0: number, enter: Beat['enter'], fill: string, line: string, accent: RGB, draw: (c: Ctx, t: number, T: C.Times) => void): Beat =>
      ({ t0, enter, fill, line, accent, draw: (c, t) => draw(c, t, T) });
    this.beats = [
      card(0, 'none', '#140B1D', '#3E2650', [255, 180, 60], C.hook),
      card(T.c1!, 'push', '#10303A', '#2D5B66', [40, 170, 160], C.board),
      card(T.c1b!, 'flip', '#141028', '#3A3266', [255, 225, 170], C.proof),
      card(T.c2!, 'push', '#21122E', '#4A2F63', [120, 60, 170], C.wiring),
      card(T.c2b!, 'flip', '#0F0C18', '#3A2F55', [190, 170, 255], C.browser),
      card(T.c3!, 'push', '#0C0712', '#33224A', [50, 40, 150], C.pixels),
      card(T.c3b!, 'match', '#190C24', '#3C2452', [255, 80, 170], C.effects),
      card(T.c4!, 'push', '#420B1F', '#8A1C3C', [190, 30, 60], C.catchWhite),
      card(T.c4b!, 'flip', '#2A0815', '#6A1630', [235, 235, 255], C.milliamps),
      card(T.c4c!, 'push', '#1F170C', '#5C4418', [255, 190, 50], C.supply),
      card(T.c5!, 'push', '#121016', '#35303F', [40, 120, 130], C.settings),
      card(T.c5b!, 'push', '#120A22', '#3E2A70', [140, 70, 220], C.zero),
      card(T.c6!, 'flip', '#2A1636', '#54336A', [255, 190, 60], C.question),
      { t0: T.loop, enter: 'push', fill: '#140B1D', line: '#3E2650', accent: [255, 180, 60], draw: (c) => C.hook(c, 0, T) },
    ];
    // the last line of the setup is split so "at zero" stays whole
    const L5 = L[5]!, yi = L5.words.findIndex((w) => key(w.w) === 'your');
    const part = (a: number, b?: number) => ({ ...L5, words: L5.words.slice(a, b) });
    const capLines = [...L.slice(0, 5), part(0, yi), part(yi, yi + 2), part(yi + 2), ...L.slice(6)];
    this.caps = K.phrases(capLines, ['LED', 'count', 'midnight', 'WLED', 'ESP32', 'free', 'open', 'power', 'data', 'flash', 'browser', 'addressable', 'color', '200', 'catch', '5-volt', 'white', '55', 'size', 'countdown', 'preset', 'zero', 'change', 'yours'], this.dur, { maxW: 800 });
    this.caps[this.caps.length - 1]!.end = T.loop + 0.1; // gone before the loop: frame 0 has no caption
    // phrases switch on half frames (drawPhrases picks one at start - 0.05), so no frame blends two captions
    this.caps.forEach((p, i) => {
      p.start = half(p.words[0]!.start - 0.05) + 0.05;
      if (i) this.caps[i - 1]!.end = p.start - 0.05;
    });
  }

  // ------------------------------------------------------------------------------------------ cards
  private cards(c: Ctx, t: number) {
    const B = this.beats, T = this.T;
    for (let i = 0; i < B.length; i++) {
      const b = B[i]!, next = B[i + 1], last = i === B.length - 1;
      if (t < b.t0 - (b.enter === 'match' ? 0.05 : 0)) continue;
      if (next && t >= next.t0 + (next.enter === 'push' ? PUSH : next.enter === 'match' ? 0.3 : 0)) continue;
      let x = 0, y = 0, rot = 0, sx = 1, skew = 0, shade = 0, alpha = 1, content = 1, lag = 0;
      // arriving
      if (b.enter === 'push') {
        const a = eio((t - b.t0) / PUSH);
        x += (1 - a) * DIST - (last ? 0 : 18 * Math.sin(Math.PI * clamp((t - b.t0 - PUSH) / 0.18)));
        rot += (1 - a) * 0.05;
        if (!last) lag = (1 - eio((t - b.t0 - 0.08) / PUSH)) * 90; // the words trail the card by a beat
      } else if (b.enter === 'flip' && t < b.t0 + FLIP / 2) {
        const th = turn(t, b.t0) - Math.PI;
        sx *= Math.max(0, Math.cos(th)); skew = 0.08 * Math.sin(th); shade = 0.5 * Math.abs(Math.sin(th));
      } else if (b.enter === 'match') { // the face swaps under the flying pixels, then the words: two cards' text never overlaps
        alpha = eio((t - b.t0 + 0.05) / 0.2);
        content = eio((t - b.t0 - 0.05) / 0.18);
      }
      // leaving
      if (next?.enter === 'push') {
        const pre = ease.outQuad(clamp((t - next.t0 + 0.1) / 0.1)), o = eio((t - next.t0) / PUSH);
        x += 24 * pre * (1 - o) - o * DIST; rot -= o * 0.05;
      } else if (next?.enter === 'flip' && t > next.t0 - FLIP / 2) {
        const th = turn(t, next.t0);
        sx *= Math.max(0, Math.cos(th)); skew = 0.08 * Math.sin(th); shade = 0.5 * Math.sin(th);
      } else if (next?.enter === 'match') {
        content = 1 - eio((t - next.t0 + 0.1) / 0.12);
      }
      if (i === CATCH) { // the stamp shakes the catch card
        const s = t - T.catch! - 0.12;
        if (s > 0) { x += 9 * Math.exp(-18 * s) * Math.sin(s * 90); y += 6 * Math.exp(-18 * s) * Math.cos(s * 70); }
      }
      if (sx <= 0.02 || alpha <= 0.01) continue;
      // a slow push-in per card; the first one also punches in from 1.06, and the loop card holds 1.06 so the seam matches
      const end = next ? next.t0 : this.dur;
      let s = 1 + 0.035 * clamp((t - b.t0) / (end - b.t0));
      if (i === 0) s *= 1.06 - 0.06 * ease.outCubic(clamp(t / 0.5));
      // the catch card leans in between the stamp and "full"; the payoff card punches once on "zero"
      if (i === CATCH) s *= 1 + 0.025 * eio((t - T.catch! - 0.15) / (T.full! - T.catch! - 0.15));
      if (i === ZERO && t >= T.zero!) s *= 1 + 0.06 * Math.exp(-(t - T.zero!) * 6);
      if (last) s = 1.06;
      c.save();
      c.translate(ST.CX + x, ST.CY + y);
      c.rotate(rot);
      c.transform(sx, skew, 0, 1, 0, 0);
      c.scale(s, s);
      c.globalAlpha = alpha;
      sign(c, t, this.chase, b.fill, b.line, this.lit(t));
      c.beginPath(); c.roundRect(-ST.CW / 2 + 34, -ST.CH / 2 + 34, ST.CW - 68, ST.CH - 68, 22); c.clip();
      c.translate(lag, 0);
      c.globalAlpha = alpha * content;
      b.draw(c, t);
      c.globalAlpha = alpha;
      if (shade > 0) { c.translate(-lag, 0); c.fillStyle = `rgba(8,4,12,${shade})`; c.fillRect(-ST.CW / 2, -ST.CH / 2, ST.CW, ST.CH); }
      c.restore();
    }
    // the match cut: ten pixels fly from their card to the strip under the app
    if (t >= T.c3b! - 0.05 && t < T.c3b! + 0.3) {
      c.save(); c.translate(ST.CX, ST.CY);
      const s = lerp(1.035, 1, eio((t - T.c3b! + 0.05) / 0.35));
      c.scale(s, s);
      C.flyLeds(c, t, T);
      c.restore();
    }
  }

  /** the marquee bulbs are dimmed at the very start (so frame 0 reads as the card) and again at the end, so the loop matches */
  private lit(t: number) {
    return 0.6 + 0.4 * eio(Math.min(t, this.dur - t) / 0.5);
  }

  private accent(t: number): RGB {
    const B = this.beats, T = this.T;
    let i = 0;
    while (i + 1 < B.length && t >= B[i + 1]!.t0) i++;
    const cur = B[i]!.accent, prev = i ? B[i - 1]!.accent : cur;
    const k = eio((t - B[i]!.t0) / 0.25);
    let col: RGB = [lerp(prev[0], cur[0], k), lerp(prev[1], cur[1], k), lerp(prev[2], cur[2], k)];
    // at zero the whole house lights up pink (one steady change, never a flash)
    const w = eio((t - T.zero!) / 0.25);
    if (w > 0 && t < T.c6!) col = [lerp(col[0], 255, w), lerp(col[1], 165, w), lerp(col[2], 235, w)];
    return col;
  }

  // ------------------------------------------------------------------------------------------ Nut
  /** arms, eyes and face at time t (they switch on words; actor() ramps the arms and eyes over 0.1 s) */
  private gesture(t: number) {
    const T = this.T;
    let armL = -0.6, armR = -0.6, mood: K.Mood = 'idle', look: [number, number] = [0.7, -0.8], tilt = 0;
    if (t < T.c1!) { armR = lerp(-0.6, 0.9, clamp(t / T.midnight!)); if (t >= T.midnight!) { armL = armR = 1.25; mood = t < T.midnight! + 0.35 ? 'wow' : 'happy'; } }
    else if (t < T.c1b!) { armL = t > T.wled! ? 1.0 : 0.4; look = [-0.9, -0.8]; mood = t > T.wled! + 0.25 ? 'happy' : 'idle'; }
    else if (t < T.c2!) { armR = 0.9; armL = t > T.free! ? 0.9 : -0.6; look = [0.9, -0.7]; mood = t > T.free! ? 'happy' : 'idle'; }
    else if (t < T.c2b!) { armL = t > T.power! ? 0.8 : -0.4; armR = t > T.data! ? 0.8 : -0.4; look = [lerp(-0.8, 0.8, clamp((t - T.power!) / 1.2)), -0.9]; }
    else if (t < T.c3!) { armL = 1.05; look = [-0.9, -0.8]; mood = t > T.browser! ? 'happy' : 'idle'; }
    else if (t < T.c3b!) { armR = 0.95; look = [lerp(-0.2, 1, clamp((t - T.each!) / 1.2)), -0.9]; mood = t > T.color! ? 'happy' : 'idle'; }
    else if (t < T.c4!) { const d = Math.sin(t * 9.4); armL = 0.7 + 0.6 * d; armR = 0.7 - 0.6 * d; tilt = 0.08 * d; mood = 'happy'; look = [0, -0.6]; }
    else if (t < T.c4c!) {
      mood = 'serious'; armL = armR = -0.9; look = [-0.8, -0.8];
      if (t > T.catch! && t < T.catch! + 0.9) tilt = 0.13 * Math.sin((t - T.catch!) * 20) * Math.exp(-(t - T.catch!) * 2.6);
      if (t > T.full! && t < T.full! + 0.6) mood = 'wow';
    } else if (t < T.c5!) { mood = 'serious'; armR = t > T.size! ? 1.0 : -0.3; look = [0.9, -0.8]; }
    else if (t < T.c5b!) { armL = t > T.goal! ? 1.2 : 1.0; look = [-0.9, -0.8]; mood = t > T.and1! + 0.2 ? 'happy' : 'idle'; }
    else if (t < T.c6!) {
      if (t >= T.zero!) { armL = armR = 1.3 + 0.1 * Math.sin(t * 15); mood = t < T.zero! + 0.5 ? 'wow' : 'happy'; look = [0, -0.4]; }
      else { look = [0, -1]; armL = armR = -0.2; }
    } else if (t < T.loop!) { armR = t > T.yours! ? 1.0 : 0.2; look = [0, 0]; mood = t > T.yours! ? 'happy' : 'idle'; }
    else { const k = clamp((t - T.loop!) / 0.3); armR = lerp(1.0, -0.6, k); look = [lerp(0, 0.7, k), lerp(0, -0.8, k)]; }
    return { armL, armR, mood, look, tilt };
  }

  private actor(t: number): K.NutPose {
    const T = this.T, FL = ST.FLOOR;
    // bounce locked to the bed's beat; the time stays positive because the kit's bounce explodes on a negative one
    const bounce = K.bounce(t + 60 / BPM - 0.12, BPM);
    const hops: [number, number, number, number, number][] = [
      // long moves stay low (under the card's words); only the celebrations jump
      [T.midnight!, T.midnight! + 0.42, 180, 180, 60],
      [T.c1! + 0.04, T.c1! + 0.46, 180, 802, 70],
      [T.c1b! + 0.04, T.c1b! + 0.44, 802, 178, 60],
      [T.c2! + 0.05, T.c2! + 0.4, 178, 500, 60],
      [T.c2b! + 0.05, T.c2b! + 0.42, 500, 818, 60],
      [T.c3! + 0.05, T.c3! + 0.46, 818, 158, 70],
      [T.c3b! + 0.02, T.c3b! + 0.34, 158, 500, 50],
      [T.c4! + 0.05, T.c4! + 0.45, 500, 802, 70],
      [T.c4c! + 0.05, T.c4c! + 0.46, 802, 180, 55],
      [T.c5! + 0.05, T.c5! + 0.46, 180, 818, 60],
      [T.c5b! + 0.05, T.c5b! + 0.4, 818, 500, 60],
      [T.zero!, T.zero! + 0.46, 500, 500, 34],
      [T.c6! + 0.05, T.c6! + 0.46, 500, 180, 70],
    ];
    let p: Partial<K.NutPose> = { x: 180, y: FL, ...bounce };
    for (const [a0, a1, a, b, h] of hops) {
      const t0 = half(a0), t1 = half(a1); // take-off and landing between frames, so no frame blends two poses
      if (t < t0 - 0.1) break;
      p = K.hop(t, t0, t1, [a, FL], [b, FL], h);
      if (t > t1 + 0.22) p = { x: b, y: FL, ...bounce };
    }
    if (t >= T.loop!) p = { x: 180, y: FL, ...bounce };
    const g = this.gesture(t);
    let armL = 0, armR = 0, lx = 0, ly = 0;
    for (let k = 0; k < 5; k++) {
      const q = this.gesture(Math.max(0, t - k * 0.025));
      armL += q.armL / 5; armR += q.armR / 5; lx += q.look[0] / 5; ly += q.look[1] / 5;
    }
    return { ...(p as K.NutPose), armL, armR, mood: g.mood, look: [lx, ly], tilt: (p.tilt ?? 0) + g.tilt, s: 1.04 };
  }

  // ------------------------------------------------------------------------------------------ frame
  override draw(c: Ctx, f: Frame) {
    const t = f.t, T = this.T;
    const k = (Math.PI * 2 * t) / this.dur;
    const sway: [number, number] = [6 * Math.sin(k * 3), 4 * Math.sin(k * 4)];
    const accent = this.accent(t);
    c.save();
    c.fillStyle = rgba('ink'); c.fillRect(0, 0, W, H);
    c.translate(sway[0] * 0.5, sway[1] * 0.5);
    house(c, t, this.dur, accent, this.chase, this.lit(t));
    c.restore();
    c.save();
    c.translate(sway[0], sway[1]);
    this.cards(c, t);
    // the hook's show spills over the whole frame and fades before the first push; the payoff's fills it again
    if (t >= T.midnight! && t < T.c1! + 0.2) skyFireworks(c, t - T.midnight!, 1 - eio((t - T.c1! + 0.1) / 0.3));
    if (t >= T.zero! && t < T.c6! + 0.3) skyFireworks(c, t - T.zero!, 1 - eio((t - T.c6!) / 0.3));
    bench(c, t, { teaser: 'free firmware', name: 'WLED', licence: 'EUPL-1.2', reveal: T.wled!, reset: T.loop!, next: { text: 'next: the midnight setup', from: T.c4! + 0.15, to: T.c5! } });
    const nut = this.actor(t);
    K.nut(c, t, nut);
    glow(c, nut.x, nut.y - 90, 170, accent, 0.2); // the lights spill onto Nut
    for (const b of this.beats) if (b.enter === 'push') nearBulbs(c, (t - b.t0 + 0.06) / (PUSH + 0.16), b.t0);
    c.restore();
    // full white: one soft glare over the frame
    const g = t - T.full!;
    if (g >= 0 && g < 0.45) {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.fillStyle = `rgba(255,250,240,${0.18 * clamp(g / 0.05) * clamp(1 - (g - 0.05) / 0.4)})`;
      c.fillRect(0, 0, W, H);
      c.restore();
    }
    // the subscribe card once the question has been asked, a bit faster than usual, gone before the loop push
    const s0 = Math.max(30.0, this.le(6) + 0.05);
    if (t >= s0) subscribe(c, s0 + (t - s0) * 1.5, s0, s0 + (T.loop! - 0.3 - s0) * 1.5, { x: ST.CX, y: 1065, s: 0.9 });
    K.drawPhrases(c, t, this.caps, { cx: ST.CX });
  }

  override post(_f: Frame): PostOverrides {
    return { bloom: 0.3, bloomThreshold: 0.85, vignette: 0.24, grain: 0.022, ca: 0, halation: 0.08 };
  }
}
