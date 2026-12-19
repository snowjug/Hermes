// The DeskDive Short: a split-flap departure board (theme `flap`, see flap.ts). Every beat is anchored to a spoken word (take) and to the
// 124 bpm grid: a label, a number or a verdict LANDS (the last flap hits) on the beat nearest its word, and the lamp, the light bar, the
// camera kick and the sound (sfx_cues.py mirrors these times) all fire at that landing, not at the start of the roll.
//   0.0     the board boots: every cell rolls to blank; the hero row rolls onto "17 MB" on the first two beats (frame 0 is mid-roll)
//   hook    DESKDIVE / FREE / OPEN SOURCE flip in; an AI cursor flies in and clicks four step labels, one per beat ("Four steps ...")
//   rows    the project's own numbers (stamped under the board): <6 MS and 10-15 MS (ON TIME), GATE CONFIRM (the real HUD pill flips into
//           the hero panel: HELD FOR YOU), DEEPSEEK 1.4 S counted up on the hero, FIRST TOKEN -> DELAYED (heat, shake, impact)
//   end     FAST / SLOW / FULL / VIDEO on the hero, the board clears, the subscribe card, the board reboots into frame 0 (the loop)
// The board is an illustration (tagged); the numbers are the project's own (README, batch/deskdive/FACTS.md D3-D17).
import { W } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { F, font, measure } from '@engine/type';
import { subscribe } from '@kit/_subscribe';
import { noise1, keys, type Key } from '@engine/util';
import { sparks, pointer, lin } from '@kit/_ui';
import {
  Board, Flap, drawFlap, panelFlip, noiseCh, type CellStyle,
  INK, ASH, BONE, AMBER, GOLD, RED, GREEN, FLAPF, FLAPW, HEROF, MONOB, MONOM,
  clamp, ease, hash, TAU, ob, rr, lab, rgb, mix,
} from '@ep/flap';

type C = CanvasRenderingContext2D;
const COLS = 14, ROWS = 10;
/** the safe frame (phone UI: captions and numbers inside x 45..910, y 130..1480) */
const SX0 = 45, SW = 865, SCX = SX0 + SW / 2;
const HHY = 198, HHH = 190;                          // hero housing
const HCW = 110, HCH = 138, HGAP = 8, HUG = 14;      // hero cells: 5 number cells, a gap, 2 unit cells
const HX0 = SX0 + (SW - (7 * 110 + 6 * 8 + 14)) / 2, HCY = HHY + (HHH - HCH) / 2;
const BHY = 408, BPAD = 20, PITCH = 78, CH = 68, BX0 = 59, PXC = 60.2, CW = 56.8;
const BY0 = BHY + BPAD, BHH = ROWS * PITCH - (PITCH - CH) + 2 * BPAD;
const STY = 1232, STH = 108;                         // the source strip under the board
const CAP_Y = 1436;
const PNX = SX0 + 14, PNY = HHY + 12, PNW = SW - 28, PNH = HHH - 24;   // the hero panel (flips to the HUD pill)

interface Item { label: string; value: string; status: string; col: string; tLab: number; tAct: number; tVal: number; tSt: number }
interface Kick { t: number; z: number; f: number; s: number }
interface Glow { t: number; r0: number; r1: number; col: string; amp: number }
/** one visit of the AI cursor: it glides in, clicks (a click is a press + a ring) and glides out */
interface Gesture { tIn: number; tOut: number; kx: Key[]; ky: Key[]; clicks: number[] }

export default class DeskDiveShort extends Board {
  hero: Flap[] = [];
  cells: Flap[][] = [];
  items: Item[] = [];
  kicks: Kick[] = [];
  glows: Glow[] = [];
  heroCols: [number, string][] = [];
  heroT: number[] = [];
  heroPopT: number[] = [];
  act: [number, number][] = [];
  T: Record<string, number> = {};
  TL: number[] = [];
  TC: number[] = [];
  gestures: Gesture[] = [];
  heroSize = 128;
  E = 0;
  P = 0.4839;
  override capPlan = [[2, 1, 1, 3, 3, 3, 1, 2, 3, 1], [2, 2, 2, 2], [1, 3, 1, 2], [1, 2, 3, 2, 1], [2, 2, 1, 3, 1, 2, 1, 1], [2, 2, 2, 3], [3, 2, 2]];

  build() {
    const E = this.E = this.ctx.end;
    const bs = this.ctx.audio.beats;
    const P = this.P = bs[1]! - bs[0]!;
    this.take('About 17 megabytes', ['17', 'megabytes', 'deskdive', 'free', 'ai', 'four', ['delayed0', 'delayed']]);
    this.take('Capturing your screen', ['capturing', 'six', ['on1', 'on']]);
    this.take('ten to fifteen', [['clicks2', 'clicks'], 'fifteen', ['on2', 'on']]);
    this.take('Destructive clicks', ['destructive', ['clicks3', 'clicks'], 'wait', 'confirm', 'held']);
    this.take('DeepSeek starts', ['deepseek', 'answering', ['four2', 'four'], 'delayed']);
    this.take('Fast hands', ['fast', 'slow', 'full', 'video', 'channel']);
    this.take('Subscribe for', ['subscribe', 'new', 'every', 'day']);
    const s = (k: string, d = 0) => this.s(k, d), e = (k: string, d = 0) => this.e(k, d);
    /** the beat nearest t, never more than `early` s before it (sfx_cues.py: nb) */
    const nbi = (t: number, early = 0.16) => {
      let b = 0;
      for (let i = 1; i < bs.length; i++) if (Math.abs(bs[i]! - t) < Math.abs(bs[b]! - t)) b = i;
      return bs[b]! < t - early ? b + 1 : b;
    };
    const nb = (t: number, early = 0.16) => bs[nbi(t, early)]!;

    // ---- the landings (every one is on a beat)
    const T = this.T;
    T.h17 = nb(s('17')); T.hMB = nb(s('megabytes')); T.lt = bs[4]!;
    const iN = nbi(s('deskdive', 0.05), 0.1);
    T.nameA = bs[iN]!; T.name = bs[iN + 1]!;               // the hero says DESK on the beat of "Desk"; DIVE and the row label land one beat later
    T.free = nb(s('free'), 0.2); T.open = bs[nbi(s('free'), 0.2) + 1]!;
    const iL = nbi(s('delayed0'));                         // the last step label lands on the word "delayed" of the hook
    this.TL = [3, 2, 1, 0].map((k) => bs[iL - k]!);
    this.TC = this.TL.map((t) => t - P);
    T.curIn = Math.min(s('ai') - 0.1, this.TC[0]! - 0.9);
    T.cap = nb(s('capturing')); T.stamp = bs[nbi(s('capturing')) + 1]!; T.capVal = nb(s('six'), 0.16); T.capSt = nb(s('on1'));
    T.clkAct = nb(s('clicks2')); T.clkVal = nb(s('fifteen')); T.clkSt = nb(s('on2'));
    T.gateAct = nb(s('destructive')); T.pill = nb(s('wait')); T.gateVal = nb(s('confirm')); T.gateSt = nb(s('held'));
    T.dsAct = nb(s('deepseek')); T.pillBack = T.dsAct; T.dsTok = nb(s('answering'));
    T.swEnd = nb(s('four2')); T.swStart = T.swEnd - 1.4; T.swPrime = T.gateSt + 0.2;
    T.dsSt = nb(s('delayed'));
    T.fast = nb(s('fast')); T.slow = nb(s('slow')); T.full = nb(s('full')); T.video = bs[nbi(s('full')) + 1]!; T.back = bs[nbi(s('full')) + 2]!;
    T.sub0 = s('subscribe') - 0.9; T.sub1 = e('day') - 0.05;   // the card is gone before the board reboots
    T.br0 = nb(s('subscribe')); T.br1 = nb(s('new')); T.br2 = nb(s('every'));   // the brand rows flap in on "Subscribe" / "new tool" / "every day"
    this.heroSize = Math.min(130, ((HCW - 16) / (measure('W', HEROF, 100) / 100)));

    // ---- the cells: before frame 0 (and after the reboot) every cell shows seeded noise; the boot rolls them all to blank
    this.cells = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => new Flap(r * 40 + c, 0.065).init(noiseCh(r, c))));
    this.cells.forEach((row, r) => row.forEach((f, c) => {
      f.land(0.5 + r * 0.06 + c * 0.012 + hash(r, c, 5) * 0.15, ' ', { n: 5 + Math.floor(hash(r, c, 6) * 3), fd: 0.07 });   // no roll starts before frame 0: frame 0 is the last frame of the loop
      f.land(T.full - 0.1 + r * 0.045 + c * 0.011 + hash(r, c, 8) * 0.1, ' ', { n: 4, fd: 0.05 });   // the board is clear before the subscribe card comes in
      f.land(E - 1.15 + r * 0.035 + c * 0.008 + hash(r, c, 7) * 0.2, noiseCh(r, c), { n: 5, fd: 0.07 });
    }));
    /** text into a row, the last character landing at tLast (a wave from the left) */
    const put = (row: number, text: string, c0: number, tLast: number, stg = 0.03, o: { n?: number; fd?: number } = {}) =>
      [...text].forEach((ch, i) => this.cells[row]![c0 + i]!.land(tLast - (text.length - 1 - i) * stg, ch, o));

    this.items = [
      { label: 'DESKDIVE', value: 'FREE', status: 'OPEN SOURCE', col: GREEN, tLab: T.name, tAct: T.name, tVal: T.free, tSt: T.open },
      { label: 'CAPTURE', value: '<6 MS', status: 'ON TIME', col: GREEN, tLab: this.TL[0]!, tAct: T.cap, tVal: T.capVal, tSt: T.capSt },
      { label: 'CLICK', value: '10-15 MS', status: 'ON TIME', col: GREEN, tLab: this.TL[1]!, tAct: T.clkAct, tVal: T.clkVal, tSt: T.clkSt },
      { label: 'GATE', value: 'CONFIRM', status: 'HELD FOR YOU', col: AMBER, tLab: this.TL[2]!, tAct: T.gateAct, tVal: T.gateVal, tSt: T.gateSt },
      { label: 'DEEPSEEK', value: '1.4 S', status: 'DELAYED', col: RED, tLab: this.TL[3]!, tAct: T.dsAct, tVal: T.swEnd, tSt: T.dsSt },
    ];
    this.items.forEach((it, k) => {
      const rA = 2 * k, rB = 2 * k + 1;
      put(rA, it.label, 0, it.tLab, 0.03);
      put(rA, it.value, COLS - it.value.length, it.tVal, 0.04);
      if (k === 4) {
        put(rB, 'FIRST TOKEN', 2, T.dsTok, 0.03);
        put(rB, 'DELAYED    ', 2, it.tSt, 0.045, { n: 6, fd: 0.14 });   // the delay crawls
      } else put(rB, it.status, 2, it.tSt, 0.025);
      this.glows.push({ t: it.tLab, r0: rA, r1: rA, col: BONE, amp: 0.16 });
      if (k >= 1) this.glows.push({ t: it.tAct, r0: rA, r1: rB, col: AMBER, amp: 0.16 });   // the item the voice moves on to
      this.glows.push({ t: it.tVal, r0: rA, r1: rA, col: it.col, amp: 0.2 });
      this.glows.push({ t: it.tSt, r0: rA, r1: rB, col: it.col, amp: 0.34 });
    });
    this.glows.push({ t: T.fast, r0: 2, r1: 5, col: GREEN, amp: 0.3 }, { t: T.slow, r0: 8, r1: 9, col: RED, amp: 0.34 });
    // the lamp test: five lamps blink in sixteenths up to the downbeat the name lands on, each with a light bar along its row
    for (let k = 0; k < 5; k++) this.glows.push({ t: T.lt - (4 - k) * P / 4, r0: 2 * k + 1, r1: 2 * k + 1, col: AMBER, amp: 0.28 });
    // the first label re-flips as a ping a beat before its number lands, so the board never holds still for a second
    put(2, 'CAPTURE', 0, T.capVal - P, 0.03, { n: 2, fd: 0.05 });
    // the end card's brand rows flap onto the rows above the subscribe card; the reboot rolls them away with everything else
    const brand = (row: number, text: string, tl: number) => put(row, text, Math.floor((COLS - text.length) / 2), tl, 0.03);
    brand(0, 'TOOL MAN', T.br0!); brand(1, 'NEW TOOL', T.br1!); brand(2, 'EVERY DAY', T.br2!);

    // ---- which rows are lit (the spotlight): the active item (it moves on with the AI cursor's click), the labels as the cursor clicks them, everything after the verdict
    const as = [T.name - 0.25, T.cap - 0.25, T.clkAct - P - 0.15, T.gateAct - P - 0.15, T.dsAct - 0.25];
    this.act = as.map((a0, k) => [a0, (as[k + 1] ?? T.fast) - 0.05] as [number, number]);
    this.act[0] = [T.name - 0.25, T.open + 1.3];

    // ---- the hero row: the headline. 5 number cells + 2 unit cells.
    this.hero = [0, 1, 2, 3, 4, 5, 6].map((i) => new Flap(100 + i, 0.09).init(i === 3 ? '1' : i === 4 ? '7' : noiseCh(i, 99, 1)));   // the 17 is on screen at frame 0 and stays through the loop
    const H = (num: string, unit = '') => [...num.padStart(5), ...unit.padEnd(2)];
    let cur = H('17', 'MB');
    this.hero[5]!.land(T.hMB - 0.06, 'M', { n: 8, fd: 0.12 }); this.hero[6]!.land(T.hMB, 'B', { n: 8, fd: 0.12 });
    [0, 1, 2].forEach((i) => this.hero[i]!.land(0.75 + i * 0.12, ' ', { n: 6, fd: 0.1 }));
    const setHero = (t: number, to: string[], o: { stg?: number; n?: number; fd?: number } = {}) => {
      const ch = to.map((_, i) => i).filter((i) => to[i] !== cur[i]);
      ch.forEach((i, j) => this.hero[i]!.land(t - (ch.length - 1 - j) * (o.stg ?? 0.04), to[i]!, { n: o.n ?? 6, fd: o.fd ?? 0.085 }));
      cur = to;
    };
    setHero(T.nameA, H('DESK'), { stg: 0.02, n: 4, fd: 0.055 });        // the hero spells the name on the beats of "Desk" ...
    setHero(T.name, H('DIVE'), { stg: 0.01, n: 3, fd: 0.045 });         // ... and "Dive" (each word must stay readable for 0.3 s: beats are 0.48 s apart, so quick rolls) ...
    setHero(T.free, H('FREE'), { stg: 0.01, n: 3, fd: 0.045 });
    setHero(T.open, H('17', 'MB'), { stg: 0.01, n: 3, fd: 0.045 });     // ... and goes back to the number
    setHero(T.capVal, H('<6', 'MS'));
    setHero(T.clkVal, H('10-15', 'MS'));
    setHero(T.swPrime, H('0.0', 'S'));
    for (let i = 1; i <= 14; i++) {                          // the stopwatch: 0.0 -> 1.4 in real time, ending on the beat
      const t = T.swStart + i * 0.1;
      this.hero[4]!.land(t, String(i % 10), { n: 1, fd: 0.07 });
      if (i === 10) this.hero[2]!.land(t, '1', { n: 1, fd: 0.07 });
    }
    cur = H('1.4', 'S');
    setHero(T.fast, H('FAST'), { stg: 0.03, n: 4, fd: 0.05 });          // FAST snaps ...
    setHero(T.slow, H('SLOW'), { stg: 0.03, n: 3, fd: 0.14 });          // ... SLOW crawls (each state must stay readable: beats are 0.48 s apart)
    setHero(T.full, H('VIDEO'), { stg: 0.02, n: 3, fd: 0.06 });         // VIDEO stays up for a whole beat pair, then the number comes back
    setHero(T.back, H('17', 'MB'), { stg: 0.01, n: 3, fd: 0.05 });
    this.hero.forEach((f, i) => { if (i !== 3 && i !== 4) f.land(E - 0.75 + i * 0.05, noiseCh(i, 99, 1), { n: 4, fd: 0.08 }); });
    this.heroCols = [[T.nameA, AMBER], [T.open, BONE], [T.capSt, GREEN], [T.clkVal, BONE], [T.clkSt, GREEN], [T.swPrime, AMBER], [T.dsSt, RED], [T.fast, GREEN], [T.slow, RED], [T.full, AMBER], [T.back, BONE]];

    // ---- the AI cursor: it visits the board three times. Hook: in from the right, one click per step label (a click on a beat, the label lands on the next one).
    // CLICK: it clicks the label, then fires three quick clicks under the number ("ten to fifteen milliseconds"); GATE: it clicks the label and leaves
    const rowY = (k: number) => BY0 + 2 * k * PITCH + CH / 2, lx = BX0 + 2.6 * PXC;
    {
      const kx: Key[] = [[T.curIn, 930], [this.TC[0]! - 0.1, lx, ease.inOutCubic]];
      const ky: Key[] = [[T.curIn, 600], [this.TC[0]! - 0.1, rowY(1), ease.inOutCubic]];
      for (let k = 0; k < 3; k++) {
        kx.push([this.TC[k]! + 0.14, lx + 4 * k], [this.TC[k + 1]! - 0.06, lx + 4 * (k + 1), ease.inOutCubic]);
        ky.push([this.TC[k]! + 0.14, rowY(k + 1)], [this.TC[k + 1]! - 0.06, rowY(k + 2), ease.inOutCubic]);
      }
      kx.push([this.TC[3]! + 0.4, lx + 12], [this.TC[3]! + 1.1, 960, ease.inCubic]);
      ky.push([this.TC[3]! + 0.4, rowY(4)], [this.TC[3]! + 1.1, rowY(4) + 120, ease.inCubic]);
      this.gestures.push({ tIn: T.curIn, tOut: this.TC[3]! + 1.1, kx, ky, clicks: [...this.TC] });
    }
    {
      const c0 = T.clkAct - P, c1 = T.clkVal, g0 = T.gateAct - P, vy = rowY(2) + 52, vx = 800;
      const kx: Key[] = [[c0 - 0.75, 930], [c0 - 0.05, lx, ease.inOutCubic], [c0 + 0.14, lx], [c1 - 0.3, vx, ease.inOutCubic], [c1 + P + 0.2, vx], [g0 - 0.05, lx, ease.inOutCubic], [g0 + 0.14, lx], [g0 + 0.8, 960, ease.inCubic]];
      const ky: Key[] = [[c0 - 0.75, rowY(2) - 150], [c0 - 0.05, rowY(2), ease.inOutCubic], [c0 + 0.14, rowY(2)], [c1 - 0.3, vy, ease.inOutCubic], [c1 + P + 0.2, vy], [g0 - 0.05, rowY(3), ease.inOutCubic], [g0 + 0.14, rowY(3)], [g0 + 0.8, rowY(3) + 120, ease.inCubic]];
      this.gestures.push({ tIn: c0 - 0.75, tOut: g0 + 0.8, kx, ky, clicks: [c0, c1, c1 + P / 2, c1 + P, g0] });
      T.clk0 = c0; T.gate0 = g0;
    }

    // ---- camera kicks (zoom, flash, shake) at the landings
    const K = (t: number, z: number, f = 0, sh = 0) => this.kicks.push({ t, z, f, s: sh });
    K(0.04, 0.035, 0.02); K(T.hMB, 0.012, 0.03); K(T.nameA, 0.01, 0.02); K(T.name, 0.01, 0.02);
    this.TL.forEach((t) => K(t, 0.006, 0.012));
    this.items.forEach((it, k) => { if (k === 4) K(it.tSt, 0.028, 0.05, 9); else K(it.tSt, 0.009, 0.02); });
    K(T.stamp, 0.022, 0.03, 3); K(T.pill, 0.01, 0.02); K(T.pillBack, 0.008, 0.015);
    K(T.fast, 0.008, 0.02); K(T.slow, 0.012, 0.02, 3); K(T.full, 0.006, 0.01); K(T.back, 0.01, 0.025); K(T.cap, 0.014, 0.01);
    // the hero housing pops on every change and glints on the downbeats in between (the biggest object never sits still); three heartbeats on the beats before DELAYED (the one lull of the piece)
    this.heroPopT = [T.hMB, T.nameA, T.name, T.free, T.open, T.capVal, T.clkVal, T.swEnd, T.fast, T.slow, T.full, T.back, bs[45]!, bs[46]!, bs[47]!];
    this.heroT = [0.04, T.lt - P, T.lt - P / 2, ...this.heroPopT, T.video, bs[8]!, bs[12]!, bs[18]!, bs[19]!];
  }

  // ------------------------------------------------------------------ camera, heat
  /** 0..1 while the delay builds (the red heat, the creeping push, the shaking model rows) */
  heatBuild(t: number) { return ease.inQuad(clamp((t - (this.T.dsSt! - 1.5)) / 1.5)) * (t < this.T.dsSt! ? 1 : 0); }
  override heat(t: number) {
    const d = this.T.dsSt!;
    return t < d ? 0.35 * this.heatBuild(t) : Math.pow(0.5, (t - d) / 0.4);
  }
  override drift(t: number): [number, number] { const w = TAU / this.E; return [2.5 * Math.sin(5 * w * t), 2 * Math.sin(4 * w * t + 1)]; }
  /** the board turns a little in perspective (a slow drift, a nudge on every landing and a jolt on DELAYED); every slow motion has a whole number of periods per loop, so the last frame meets the first */
  override tilt(t: number) {
    const w = TAU / this.E;
    let pitch = 0.04 * Math.sin(3 * w * t + 2), yaw = 0.1 * Math.sin(2 * w * t + 0.6), roll = 0.006 * Math.sin(5 * w * t), sc = 0.985;
    for (const k of this.kicks) {
      const d = t - k.t;
      if (d <= 0 || d > 1.2) continue;
      const e = Math.pow(0.5, d / 0.1) * Math.cos(d * 22);
      pitch += 1.2 * k.z * e; roll += 0.0006 * k.s * e;
      sc += k.z * Math.pow(0.5, d / 0.09);   // the punch-in is the board's, not the frame's: the captions stay put
    }
    return { yaw, pitch, roll, sc };
  }
  override postX(f: Frame): PostOverrides {
    const t = f.t;
    let zoom = 1 + 0.018 * (1 - Math.cos((TAU * t) / this.E)) + 0.012 * this.heatBuild(t), flash = 0;
    const [dx, dy] = this.drift(t);
    let sx = dx, sy = dy;
    for (const k of this.kicks) {
      const d = t - k.t;
      if (d <= 0 || d > 1.2) continue;
      flash += k.f * Math.pow(0.5, d / 0.07);
      if (k.s) { const a = k.s * Math.pow(0.5, d / 0.12); sx += a * noise1(t * 60, 3); sy += a * noise1(t * 57, 4); }
    }
    zoom += 0.003 * Math.pow(0.5, (f.barPhase * 4 * this.P) / 0.1);
    return { zoom, shake: [sx, sy], flash };
  }
  override housings(): [number, number, number, number][] { return [[SX0, HHY, SW, HHH], [SX0, BHY, SW, BHH], [SX0, STY, SW, STH]]; }

  // ------------------------------------------------------------------ the board
  override draw(c: C, f: Frame) {
    const t = f.t;
    this.housing(c);
    this.header(c, t);
    this.heroPanel(c, t, f);
    // the HUD pill is the project's real interface, recreated from the README demo: say so while it is up (a tab on the pill's lower edge, in the board's own plane so it tilts with the housing)
    const pa = clamp((t - (this.T.pill! - 0.1)) / 0.15) * clamp((this.T.pillBack! - 0.05 - t) / 0.15);
    if (pa > 0) this.chip(c, 'HUD RECREATED FROM README DEMO', SX0 + SW - 12, HHY + HHH - 4, { col: INK, fill: AMBER, line: GOLD, a: pa, size: 24 });
    this.rows(c, t, f);
    this.drawGlows(c, t);
    this.strip(c, t);
    this.cursor(c, t);
    this.sheen(c, t);
    this.captureFx(c, t);
  }
  /** a soft reflection on the glass over the housings; it slides across as the board turns */
  sheen(c: C, t: number) {
    const bx = SX0 + SW * (0.5 + 4.5 * this.tilt(t).yaw);
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const [y, h] of [[HHY, HHH], [BHY, BHH]] as [number, number][]) {
      c.save(); c.beginPath(); c.roundRect(SX0 + 3, y + 3, SW - 6, h - 6, 20); c.clip();
      const lg = c.createLinearGradient(bx - 170, y, bx + 170, y + h * 0.5);
      lg.addColorStop(0, 'rgba(255,236,200,0)'); lg.addColorStop(0.5, 'rgba(255,236,200,0.055)'); lg.addColorStop(1, 'rgba(255,236,200,0)');
      c.fillStyle = lg; c.fillRect(SX0, y, SW, h);
      c.restore();
    }
    c.restore();
  }

  housing(c: C) {
    const frame = (x: number, y: number, w: number, h: number) => {
      c.save();
      for (let i = 3; i >= 1; i--) { c.fillStyle = `rgba(0,0,0,${0.16 / i})`; rr(c, x - i * 5, y - i * 3 + 12, w + i * 10, h + i * 8, 24 + i * 4); c.fill(); }
      const g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, '#2C2D32'); g.addColorStop(0.06, '#18191C'); g.addColorStop(1, '#0E0F11');
      c.fillStyle = g; rr(c, x, y, w, h, 22); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.10)'; c.lineWidth = 2; rr(c, x + 1, y + 1, w - 2, h - 2, 22); c.stroke();
      c.fillStyle = '#3B3D43';
      for (const [rx, ry] of [[x + 14, y + 14], [x + w - 14, y + 14], [x + 14, y + h - 14], [x + w - 14, y + h - 14]]) { c.beginPath(); c.arc(rx!, ry!, 4.5, 0, TAU); c.fill(); }
      c.restore();
    };
    frame(SX0, HHY, SW, HHH);
    frame(SX0, BHY, SW, BHH);
  }

  header(c: C, t: number) {
    c.save(); c.globalAlpha = clamp((t + 0.4) / 0.3);
    lab(c, 'DEPARTURES', SX0 + 4, 176, 32, MONOB, AMBER, { sp: 10 });
    this.chip(c, 'ILLUSTRATION', SX0 + SW, 158, { col: BONE, line: rgb(AMBER, 0.9), a: 0.92 });
    c.restore();
  }

  /** an outlined mono chip, its right edge at x, vertically centred on y (28 px text) */
  chip(c: C, s: string, x: number, y: number, o: { col?: string; line?: string; fill?: string; a?: number; size?: number } = {}) {
    const size = o.size ?? 28, sp = size >= 28 ? 2 : 1.5, w = measure(s, MONOB, size, sp) + 32, h = size >= 28 ? 44 : size + 14;
    c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
    rr(c, x - w, y - h / 2, w, h, 12);
    if (o.fill) { c.fillStyle = o.fill; c.fill(); }
    c.lineWidth = 2.5; c.strokeStyle = o.line ?? BONE; c.stroke();
    lab(c, s, x - w + 16, y + size * 0.34, size, MONOB, o.col ?? BONE, { sp });
    c.restore();
  }

  // ---- the hero row and the HUD pill that takes its place for the gate
  heroColour(t: number, i: number): string {
    if (i >= 5 && (t < this.T.capVal! || t >= this.T.back!)) return AMBER;
    let col = BONE, prev = BONE, tc = -9;
    for (const [tk, ck] of this.heroCols) { if (t >= tk) { prev = col; col = ck; tc = tk; } else break; }
    const k = clamp((t - tc) / 0.15);
    return k >= 1 ? col : mix(prev, col, k);
  }
  heroCells(c: C, t: number) {
    const st: CellStyle = { w: HCW, h: HCH, size: this.heroSize, fam: HEROF, col: BONE, r: 12, thud: 0.04 };
    const hb = this.heatBuild(t);
    const jx = 1.6 * hb * noise1(t * 20, 41), jy = 1.2 * hb * noise1(t * 20 + 7, 42);
    let pop = 0;
    for (const tl of this.heroPopT) if (t >= tl) pop = Math.max(pop, Math.exp(-(t - tl) / 0.09));   // the headline pops a little every time it changes
    c.save(); c.translate(SCX, HHY + HHH / 2); c.scale(1 + 0.03 * pop, 1 + 0.03 * pop); c.translate(-SCX, -(HHY + HHH / 2));
    this.hero.forEach((f, i) => drawFlap(c, f, t, HX0 + i * (HCW + HGAP) + (i >= 5 ? HUG : 0) + jx, HCY + jy, st, this.heroColour(t, i)));
    c.restore();
  }
  heroPanel(c: C, t: number, f: Frame) {
    const a = () => this.heroCells(c, t), b = () => this.pill(c, t, f);
    if (t < (this.T.pill! + this.T.pillBack!) / 2) panelFlip(c, t, this.T.pill!, 0.36, PNX, PNY, PNW, PNH, a, b);
    else panelFlip(c, t, this.T.pillBack!, 0.36, PNX, PNY, PNW, PNH, b, a);
    this.heroGlint(c, t);
  }
  /** a band of light sweeps over the hero housing whenever the headline changes */
  heroGlint(c: C, t: number) {
    c.save(); c.globalCompositeOperation = 'lighter';
    c.beginPath(); c.roundRect(SX0 + 4, HHY + 4, SW - 8, HHH - 8, 18); c.clip();
    for (const tl of this.heroT) {
      const age = t - tl;
      if (age < 0 || age > 0.5) continue;
      const k = age / 0.5, x = SX0 - 80 + (SW + 160) * ease.outCubic(k);
      const lg = c.createLinearGradient(x - 90, HHY, x + 90, HHY + HHH);
      lg.addColorStop(0, 'rgba(255,236,190,0)'); lg.addColorStop(0.5, `rgba(255,236,190,${0.22 * (1 - k)})`); lg.addColorStop(1, 'rgba(255,236,190,0)');
      c.fillStyle = lg; c.fillRect(SX0, HHY, SW, HHH);
    }
    c.restore();
  }
  /** "capturing your screen": viewfinder corners close in on the whole board and a shutter flash goes off on the beat */
  captureFx(c: C, t: number) {
    const tc = this.T.cap!, a = t - (tc - 0.32);
    if (a < 0 || a > 1.1) return;
    const k = ease.outCubic(clamp(a / 0.32)), pad = 56 * (1 - k);
    const x0 = SX0 - 10 - pad, y0 = HHY - 10 - pad, x1 = SX0 + SW + 10 + pad, y1 = STY + STH + 10 + pad, L = 56;
    const hot = t >= tc ? Math.pow(clamp(1 - (t - tc) / 0.15), 2) : 0;   // the shutter fires: the corners and the hero housing go white-hot for a moment
    c.save();
    c.globalAlpha = a < 0.32 ? clamp(a / 0.08) : clamp(1 - (a - 0.5) / 0.6);
    c.strokeStyle = mix(BONE, '#FFFFFF', hot); c.lineWidth = 6 + 3 * hot; c.lineCap = 'square';
    if (hot > 0.02) { c.shadowColor = 'rgba(255,248,235,0.9)'; c.shadowBlur = 26 * hot; }
    const corner = (x: number, y: number, dx: number, dy: number) => { c.beginPath(); c.moveTo(x + dx * L, y); c.lineTo(x, y); c.lineTo(x, y + dy * L); c.stroke(); };
    corner(x0, y0, 1, 1); corner(x1, y0, -1, 1); corner(x0, y1, 1, -1); corner(x1, y1, -1, -1);
    c.restore();
    if (hot > 0.02) {
      c.save(); c.strokeStyle = `rgba(255,248,235,${0.7 * hot})`; c.lineWidth = 6; rr(c, SX0 + 3, HHY + 3, SW - 6, HHH - 6, 20); c.stroke(); c.restore();
    }
    const fl = t >= tc ? Math.pow(clamp(1 - (t - tc) / 0.22), 2) : 0;
    if (fl > 0.01) { c.fillStyle = `rgba(255,248,235,${0.12 * fl})`; rr(c, SX0, HHY, SW, STY + STH - HHY, 22); c.fill(); }
  }
  /** the real DeskDive HUD in its Confirm state (README demo): dark pill, amber dot, Confirm / Cancel / Stop, "Auto-cancels in 9s" */
  pill(c: C, t: number, f: Frame) {
    const x = PNX + 4, y = PNY + 2, w = PNW - 8, h = PNH - 4;
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#17181B'); g.addColorStop(1, '#0B0C0E');
    c.fillStyle = g; rr(c, x, y, w, h, 40); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 2; rr(c, x + 1, y + 1, w - 2, h - 2, 40); c.stroke();
    const cy = y + h / 2, pulse = 0.5 + 0.5 * Math.cos(TAU * f.beatPhase);
    // the amber dot
    c.save(); c.shadowColor = AMBER; c.shadowBlur = 16 + 10 * pulse; c.fillStyle = AMBER;
    c.beginPath(); c.arc(x + 44, cy, 13, 0, TAU); c.fill(); c.restore();
    // text: "Confirm action?" + the countdown, then what is waiting
    const n = Math.max(0, 10 - Math.floor(Math.max(0, t - this.T.pill!) / 1.0)), tn = this.T.pill! + (10 - n);   // the demo's countdown starts at 10
    const flip = clamp((t - tn) / 0.14);
    const bold = F.archivo(100, 700), med = F.archivo(100, 500);
    const tx = x + 82;
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.font = font(bold, 32); c.fillStyle = '#FFFFFF'; c.fillText('Confirm action?', tx, cy - 8);
    const w1 = measure('Confirm action?', bold, 32), pre = 'Auto-cancels in ';
    c.font = font(med, 24); c.fillStyle = '#FF7A45';
    const x2 = tx + w1 + 16;
    c.fillText(pre, x2, cy - 10);
    const xd = x2 + measure(pre, med, 24);
    c.save(); c.translate(xd, cy - 10 - 8); c.scale(1, n === 10 ? 1 : Math.max(0.08, ease.outCubic(flip))); c.translate(-xd, -(cy - 10 - 8));
    c.fillText(`${n}s`, xd, cy - 10); c.restore();
    c.font = font(med, 28); c.fillStyle = '#A9A9B1'; c.fillText('Delete all drawings on this canvas', tx, cy + 38);
    // the buttons: Confirm (white), Cancel (dark), Stop (red); Confirm breathes: it is waiting for you
    const bx = x + w - 30;
    const btn = (label: string, bw: number, bh: number, bx0: number, by0: number, fill: string, col: string, glow = 0) => {
      c.save(); if (glow) { c.shadowColor = 'rgba(255,255,255,0.8)'; c.shadowBlur = glow; }
      c.fillStyle = fill; rr(c, bx0, by0, bw, bh, bh / 2); c.fill(); c.restore();
      c.font = font(bold, 26); c.fillStyle = col; c.textAlign = 'center'; c.fillText(label, bx0 + bw / 2, by0 + bh / 2 + 9); c.textAlign = 'left';
    };
    btn('Confirm', 176, 52, bx - 176, cy - 62, '#F4F4F4', '#111111', 10 + 14 * pulse);
    btn('Stop', 88, 46, bx - 88, cy + 8, '#E5412D', '#FFFFFF');
    btn('Cancel', 112, 46, bx - 88 - 10 - 112, cy + 8, '#2E2F34', '#FFFFFF');
  }

  // ---- the board rows
  rowLit(r: number, t: number): number {
    const k = r >> 1, T = this.T;
    const w = (a: number, b: number) => clamp((t - a) / 0.25) * clamp((b - t) / 0.35);
    let m = w(this.act[k]![0], this.act[k]![1]);
    if (k >= 1 && (r & 1) === 0) m = Math.max(m, w(this.TC[k - 1]! - 0.15, this.TC[k - 1]! + 1.1));
    m = Math.max(m, clamp((t - (T.dsSt! + 0.6)) / 0.5) * clamp((T.full! - 0.1 - t) / 0.4));
    if (r <= 2) m = Math.max(m, clamp((t - (T.br0! - 0.25)) / 0.25) * clamp((this.E - 1.6 - t) / 0.4));   // the brand rows of the end card are lit
    return m;
  }
  cellCol(it: Item, k: number, isB: boolean, col: number, t: number): string {
    const T = this.T;
    if (t >= T.full!) return k === 0 && !isB && t >= T.back! ? AMBER : BONE;   // the end card: TOOL MAN in amber, the other brand rows in bone
    if (isB) return k === 4 ? (t >= T.dsSt! - 1.4 ? RED : t >= T.dsTok! - 0.6 ? AMBER : BONE) : t >= it.tSt - 0.6 ? it.col : BONE;
    if (col >= COLS - it.value.length) return t >= it.tSt + 0.05 ? it.col : BONE;
    return BONE;
  }
  /** 1 while the board shows its noise (the boot at frame 0 and the reboot into it): dimmer, so the hero stays the focus */
  noiseK(t: number) { return clamp((1.9 - t) / 0.6) + clamp((t - (this.E - 1.6)) / 0.8); }
  rows(c: C, t: number, f: Frame) {
    const st: CellStyle = { w: CW, h: CH, size: 60, fam: FLAPF, col: BONE, r: 7, thud: 0.03 };
    const pulse = 0.5 + 0.5 * Math.cos(TAU * f.beatPhase), hb = this.heatBuild(t);
    for (let r = 0; r < ROWS; r++) {
      const y = BY0 + r * PITCH, k = r >> 1, it = this.items[k]!, isB = (r & 1) === 1;
      c.fillStyle = 'rgba(0,0,0,0.45)'; rr(c, SX0 + 8, y - 5, SW - 16, CH + 10, 12); c.fill();
      const jx = k === 4 ? 1.5 * hb * noise1(t * 20, r) : 0, jy = k === 4 ? 1.2 * hb * noise1(t * 20 + 7, r) : 0;
      for (let col = 0; col < COLS; col++) {
        if (isB && col === 0) continue;
        drawFlap(c, this.cells[r]![col]!, t, BX0 + col * PXC + jx, y + jy, st, this.cellCol(it, k, isB, col, t));
      }
      const base = 0.5 - 0.16 * clamp((t - it.tSt) / 0.3) * (1 - clamp((t - (this.E - 1.3)) / 0.8));   // a row whose verdict has landed dims less: its colour stays at strength (and the reboot gives the 0.5 back, so the loop seam does not step)
      const a = (base + 0.22 * this.noiseK(t)) * (1 - this.rowLit(r, t));
      if (a > 0.01) { c.fillStyle = `rgba(10,10,12,${a})`; rr(c, SX0 + 8, y - 5, SW - 16, CH + 10, 12); c.fill(); }
      if (isB) this.lamp(c, t, BX0, y + jy, it, pulse, k);
    }
  }
  lamp(c: C, t: number, x: number, y: number, it: Item, pulse: number, k: number) {
    const T = this.T;
    // the lamp test before the name: the five lamps blink once in sequence (amber, in sixteenths), the last one peaking on the downbeat the name lands on
    const tt = t - (T.lt! - (4 - k) * this.P / 4 - 0.08), test = tt > 0 && tt < 0.16 ? Math.sin(Math.PI * tt / 0.16) : 0;
    const real = ob(clamp((t - it.tSt) / 0.14)) * (1 - clamp((t - T.full!) / 0.5));
    const on = real > 0.05 ? real : test, col = real > 0.05 ? it.col : AMBER;
    c.save();
    c.fillStyle = '#0B0B0D'; rr(c, x, y, CW, CH, 7); c.fill();
    const cx = x + CW / 2, cy = y + CH / 2, r = 19 * (0.82 + 0.18 * Math.min(1.25, on));
    if (on > 0.01) {
      const ign = real > 0.05 ? 1 + 1.4 * Math.pow(0.5, Math.max(0, t - it.tSt) / 0.12) : 1;   // ignition flare
      c.shadowColor = col; c.shadowBlur = 34 * on * (0.55 + 0.45 * pulse) * ign;
    }
    c.fillStyle = on > 0.01 ? mix('#222226', col, Math.min(1, on)) : '#1c1c1f';
    c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
    c.shadowBlur = 0;
    if (on > 0.3) { c.fillStyle = `rgba(255,255,255,${0.5 * on})`; c.beginPath(); c.arc(cx - 6, cy - 7, 5, 0, TAU); c.fill(); }
    if (on > 0.05) {   // the lamp's light spills over the housing
      c.globalCompositeOperation = 'lighter';
      const rg = c.createRadialGradient(cx, cy, 6, cx, cy, 120);
      rg.addColorStop(0, rgb(col, 0.22 * on * (0.7 + 0.3 * pulse))); rg.addColorStop(1, rgb(col, 0));
      c.fillStyle = rg; c.fillRect(cx - 120, cy - 120, 240, 240);
    }
    c.restore();
  }
  /** a light bar sweeping across the rows of an item when something lands (row-local, never the whole frame) */
  drawGlows(c: C, t: number) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const g of this.glows) {
      const age = t - g.t;
      if (age < 0 || age > 0.55) continue;
      const k = age / 0.55, y0 = BY0 + g.r0 * PITCH - 6, h = (g.r1 - g.r0) * PITCH + CH + 12, p = SX0 + 8 + (SW - 16) * ease.outCubic(k);
      const lg = c.createLinearGradient(p - 240, 0, p + 240, 0);
      lg.addColorStop(0, rgb(g.col, 0)); lg.addColorStop(0.5, rgb(g.col, g.amp * (1 - k))); lg.addColorStop(1, rgb(g.col, 0));
      c.fillStyle = lg; rr(c, SX0 + 8, y0, SW - 16, h, 12); c.fill();
      c.fillStyle = rgb(g.col, g.amp * 0.3 * (1 - k)); rr(c, SX0 + 8, y0, SW - 16, h, 12); c.fill();
    }
    c.restore();
  }

  // ---- the source strip under the board: the size footnote + URL, the stamp "the project's own numbers", the DeepSeek disclosure
  /** `amb`: how much of the amber the stamp frame shows (full on the slam, toned down afterwards so the caption plates own the lower third) */
  stripFace(c: C, k: number, amb = 1) {
    const x = SX0, y = STY, w = SW, h = STH, cx = SCX;
    const line = (s: string, by: number, size: number, col: string, sp: number) => {   // one line of mono text, shrunk when it would not fit the plate
      const wd = measure(s, MONOM, size, sp), z = wd > 800 ? (size * 800) / wd : size;
      lab(c, s, cx, by, z, MONOM, col, { align: 'center', sp });
    };
    c.fillStyle = '#111214'; rr(c, x, y, w, h, 16); c.fill();
    if (k === 1 || k === 2) {
      c.strokeStyle = rgb(AMBER, 0.4 + 0.6 * amb); c.lineWidth = 5; rr(c, x + 2, y + 2, w - 4, h - 4, 14); c.stroke();
      c.lineWidth = 1.5; rr(c, x + 11, y + 11, w - 22, h - 22, 8); c.stroke();
      lab(c, "THE PROJECT'S OWN NUMBERS", cx, y + 46, 38, MONOB, mix(BONE, AMBER, amb), { align: 'center', sp: 2 });
      line(k === 1 ? 'i9-14900KF + RTX 4090 · P50 WHERE STATED' : 'DEEPSEEK 1ST TOKEN: API TEST, MEDIAN OF 5', y + 90, 32, BONE, 1);
    } else {   // the size footnote (the project's figure is for the Linux x86_64 binary) and the URL
      c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 2; rr(c, x + 1, y + 1, w - 2, h - 2, 16); c.stroke();
      line('ABOUT 17 MB = V0.3.0 LINUX BINARY (README)', y + 46, 32, rgb(BONE, 0.92), 1);
      line('GITHUB.COM/LYMVISTA/DESKDIVE', y + 90, 32, rgb(ASH, 1), 3);
    }
  }
  strip(c: C, t: number) {
    const T = this.T, x = SX0, y = STY, w = SW, h = STH;
    const a = clamp((t + 0.4) / 0.3);
    const amb = (t0: number) => 1 - 0.9 * clamp((t - t0 - 0.4) / 0.8);   // the amber frame is full for the slam / the flip, then 0.8 s later it calms down
    c.save(); c.globalAlpha = a;
    if (t < T.dsAct! - 0.4) {
      const age = t - (T.stamp! - 0.16);
      if (age < 0) this.stripFace(c, 0);
      else {
        const sc = 1 + 0.5 * (1 - ease.outExpo(clamp(age / 0.16)));
        c.translate(SCX, y + h / 2); c.rotate(-0.012 * (1 - clamp(age / 0.5))); c.scale(sc, sc); c.translate(-SCX, -(y + h / 2));
        c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = 24 * (sc - 0.9);
        this.stripFace(c, 1, amb(T.stamp!));
      }
    } else if (t < T.back! - 0.4) panelFlip(c, t, T.dsAct!, 0.3, x, y, w, h, () => this.stripFace(c, 1, 0), () => this.stripFace(c, 2, amb(T.dsAct!)));
    else panelFlip(c, t, T.back!, 0.3, x, y, w, h, () => this.stripFace(c, 2, 0), () => this.stripFace(c, 0));   // back to the opening face when the 17 MB comes back: the last frame is frame 0
    c.restore();
  }

  // ---- the AI cursor: it visits the board three times (see build())
  cursor(c: C, t: number) {
    const g = this.gestures.find((q) => t >= q.tIn && t <= q.tOut);
    if (!g) return;
    const x = keys(t, g.kx), y = keys(t, g.ky);
    const a = clamp((t - g.tIn) / 0.25) * clamp((g.tOut - t) / 0.25);
    let press = 0;
    c.save(); c.globalAlpha = a;
    for (const tc of g.clicks) {
      press = Math.max(press, clamp(1 - Math.abs(t - tc - 0.03) / 0.09));
      const age = t - tc;
      if (age > 0 && age < 0.4) {
        const k = age / 0.4, px = keys(tc, g.kx), py = keys(tc, g.ky);
        c.strokeStyle = rgb(AMBER, 0.85 * (1 - k)); c.lineWidth = 6 * (1 - k) + 1.5; c.beginPath(); c.arc(px, py, 10 + 46 * ease.outCubic(k), 0, TAU); c.stroke();
      }
    }
    pointer(c, x, y, 1.4, '#FFFFFF', '#111111', press);
    // the badge: this cursor belongs to the AI
    const bw = 70, bh = 42, bx = x + 38, by = y + 62;
    c.fillStyle = AMBER; rr(c, bx, by, bw, bh, 12); c.fill();
    c.font = font(FLAPW, 30); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('AI', bx + bw / 2, by + 31); c.textAlign = 'left';
    c.restore();
  }

  // ------------------------------------------------------------------ on top: captions, chips, subscribe
  override top(c: C, f: Frame) {
    const t = f.t, T = this.T;
    this.captions(c, t, SCX, CAP_Y);
    if (t >= T.sub0!) subscribe(c, t, T.sub0!, T.sub1!, { x: SCX, y: 790, s: 1.0, dark: true });
  }

  override lines(X: LineBatch, f: Frame) {
    const T = this.T;
    sparks(X, f.t, T.stamp!, SCX, STY + STH / 2, lin(GOLD, 1), { n: 46, spread: 0.55, fall: 520, seed: 3 });
    sparks(X, f.t, T.dsSt!, SCX, BY0 + 9 * PITCH + CH / 2, lin(RED, 1), { n: 56, spread: 0.8, fall: 260, seed: 5 });
  }
}
void W; void GOLD; void ASH;
