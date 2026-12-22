// TECHO5 Short (theme `wheatpaste`): a wall of pasted posters, one torn off per beat. 0 the ad wall + Amazon's words, 3.2 the swap,
// 6.4 same Echo Show 5, 9.1 your clock / photos / weather / home, 13.9 say Alexa, 17.1 licence, 20.6 stars, 23 the catch, 25.7 the choice;
// at 27.9 the first poster slaps back on, so the last frame equals the first (loop). Captions: keyword pills, bottom block.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import { font } from '@engine/type';
import { ease, clamp, lerp, hash, TAU } from '@engine/util';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { type C, BOLD, BLACK, WIDE, rr, fill, text, device, type Screen } from '@ep/screens';

const PAPER = '#F3EEE2', INK = '#121110', RED = '#FF4B1F', YEL = '#FFD21A', NAVY = '#1B2A4A', SKY = '#5AB4FF';
const ob = (x: number) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x)));
const pr = (t: number, a: number, b: number, f: (x: number) => number = ease.outCubic) => f(clamp((t - a) / (b - a)));
const TEAR = 0.42;
const SLAP = 0.42;

type Draw = (c: C, t: number) => void;
interface Poster { at: number; how: 'tear' | 'slap' | 'first'; draw: Draw; dir?: number }

export default class Techo5Short extends Stage {
  private posters: Poster[] = [];
  private chunks: CapChunk[] = [];
  private T: Record<string, number> = {};
  private loopAt = 27.3;
  private q = 25.3; // the closing question's start
  private grain!: HTMLCanvasElement;
  private snaps = new Map<number, HTMLCanvasElement>();
  private frameRT!: THREE.WebGLRenderTarget;
  private frameKey = -1;

  build() {
    const L = this.ctx.lyrics.lines;
    const at = (line: number, word: string, nth = 0) => {
      const k = word.toLowerCase().replace(/[^a-z0-9]/g, '');
      const ws = L[line]!.words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9]/g, '') === k);
      if (!ws[nth]) throw new Error(`no word '${word}' in line ${line}`);
      return ws[nth]!.start;
    };
    const T = this.T;
    Object.assign(T, {
      cant: at(0, "can't"), turn: at(0, 'turn'), off: at(0, 'off'), show: at(0, 'Show'), ads: at(0, 'ads.'), free: at(1, 'free'), project: at(1, 'project'), replaces: at(1, 'replaces'), whole: at(1, 'whole'), system: at(1, 'system.'),
      same: at(2, 'Same'), show2: at(2, 'Show'), now2: at(2, 'now'), linux: at(2, 'Linux.'), clock: at(3, 'clock.'), photos: at(3, 'photos.'), weather: at(3, 'weather.'), home: at(3, 'home.'),
      say: at(4, 'Say'), alexa: at(4, 'Alexa,'), ha: at(4, 'Home'), answers: at(4, 'answers.'),
      plays: at(5, 'plays'), airplay: at(5, 'AirPlay,'), cameras: at(5, 'cameras,'), wakes: at(5, 'wakes'), sunrise: at(5, 'sunrise.'),
      catch: at(6, 'catch:'), unlock: at(6, 'unlock'), voids: at(6, 'voids'), warranty: at(6, 'warranty'), brick: at(6, 'brick'),
      so: at(7, 'So'), risk: at(7, 'risk'), keep: at(7, 'keep'),
    });
    const line = (i: number) => L[i]!.start;
    const dur = this.ctx.audio.duration ?? 28.01;
    this.loopAt = dur - 0.74;
    this.q = line(7);
    this.posters = [
      { at: 0, how: 'first', draw: (c, t) => this.p0(c, t) },
      { at: line(1) - 0.2, how: 'tear', dir: 1, draw: (c, t) => this.p1(c, t) },
      { at: T.system! - 0.1, how: 'slap', dir: -1, draw: (c, t) => this.p1b(c, t) },
      { at: line(2) + 0.05, how: 'tear', dir: -1, draw: (c, t) => this.p2(c, t) },
      { at: line(3) - 0.02, how: 'tear', dir: 1, draw: (c, t) => this.p3(c, t, 0) },
      { at: T.photos! - 0.34, how: 'slap', dir: 1, draw: (c, t) => this.p3(c, t, 1) },
      { at: T.weather! - 0.34, how: 'slap', dir: -1, draw: (c, t) => this.p3(c, t, 2) },
      { at: T.home! - 0.6, how: 'slap', dir: 1, draw: (c, t) => this.p3(c, t, 3) },
      { at: line(4) - 0.2, how: 'tear', dir: -1, draw: (c, t) => this.p4(c, t) },
      { at: line(5) - 0.2, how: 'tear', dir: 1, draw: (c, t) => this.p3(c, t, 4) },
      { at: T.cameras! - 0.45, how: 'slap', dir: -1, draw: (c, t) => this.p3(c, t, 5) },
      { at: T.wakes! - 0.2, how: 'slap', dir: 1, draw: (c, t) => this.p3(c, t, 6) },
      { at: line(6) - 0.2, how: 'tear', dir: -1, draw: (c, t) => this.p6(c, t) },
      { at: T.voids! + 0.05, how: 'slap', dir: 1, draw: (c, t) => this.p6b(c, t) },
      { at: line(7) + 0.1, how: 'tear', dir: 1, draw: (c, t) => this.p7(c, t) },
    ];
    this.grain = this.bakeGrain();
    // words per caption chunk, line by line (lyrics.json carries no plan)
    const plan = [[3, 3, 3], [3, 2, 2], [4, 3], [2, 2, 2, 3], [2, 3, 2, 1], [3, 3, 3, 3], [2, 2, 2, 2, 2, 2, 2], [3, 2, 2, 2]];
    this.chunks = makeChunks(L, dur, { fam: BLACK, size: 80, maxW: 830, maxWords: 3, gap: 44, plan, hold: 0.4 });
  }

  private bakeGrain() {
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920;
    const c = cv.getContext('2d', { willReadFrequently: true })!;
    for (let i = 0; i < 9000; i++) { c.fillStyle = hash(i, 1, 5) > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)'; c.fillRect(1080 * hash(i, 2, 5), 1920 * hash(i, 3, 5), 1 + 3 * hash(i, 4, 5), 1 + 2 * hash(i, 5, 5)); }
    for (let k = 0; k < 9; k++) {
      const x = 1080 * hash(k, 7, 5), y = 1920 * hash(k, 8, 5), len = 300 + 700 * hash(k, 9, 5), an = hash(k, 10, 5) * TAU;
      const g = c.createLinearGradient(x, y, x + Math.cos(an + 1.57) * 9, y + Math.sin(an + 1.57) * 9);
      g.addColorStop(0, 'rgba(255,255,255,0.045)'); g.addColorStop(1, 'rgba(0,0,0,0.035)');
      c.strokeStyle = g; c.lineWidth = 9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(an) * len, y + Math.sin(an) * len); c.stroke();
    }
    return cv;
  }

  // ---------------------------------------------------------------- shared pieces
  private paper(c: C, col: string) { c.fillStyle = col; c.fillRect(0, 0, W, H); }
  /** the size at which `s` fits `maxW` px (never larger than `size`) */
  private fit(c: C, s: string, size: number, fam: string, maxW = 830, sp = 0) {
    c.font = font(fam, size); c.letterSpacing = `${sp}px`; const w = c.measureText(s).width; c.letterSpacing = '0px';
    return w > maxW ? (size * maxW) / w : size;
  }
  private head(c: C, s: string, y: number, size: number, fam: string, col: string, sp = 0) {
    text(c, s, 470, y, this.fit(c, s, size, fam, 830, sp), fam, col, 'center', sp);
  }
  private band(c: C, s: string, cx: number, y: number, size: number, bg: string, fg: string, a: number, rot = -0.02, fam = WIDE) {
    if (a <= 0) return;
    size = this.fit(c, s, size, fam, 790);
    c.save(); c.translate(cx, y); c.rotate(rot); const k = 0.8 + 0.2 * ob(a); c.scale(k, k); c.globalAlpha *= clamp(a * 3);
    c.font = font(fam, size); const w = c.measureText(s).width + size * 0.7;
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(-w / 2 + 10, -size * 0.82 + 14, w, size * 1.16);
    c.fillStyle = bg; c.fillRect(-w / 2, -size * 0.82, w, size * 1.16);
    text(c, s, 0, size * 0.04 + size * 0.02, size, fam, fg, 'center');
    c.restore();
  }
  private stamp(c: C, s: string, x: number, y: number, size: number, col: string, a: number, rot: number) {
    if (a <= 0) return;
    c.save(); c.translate(x, y); c.rotate(rot); const k = 1 + 0.4 * (1 - a); c.scale(k, k); c.globalAlpha *= clamp(a * 1.5);
    c.font = font(BLACK, size); const w = c.measureText(s).width + size;
    c.strokeStyle = col; c.lineWidth = size * 0.14; rr(c, -w / 2, -size * 0.92, w, size * 1.36, size * 0.22); c.stroke();
    text(c, s, 0, size * 0.14, size, BLACK, col, 'center', 3);
    c.restore();
  }

  // ---------------------------------------------------------------- posters
  private p0(c: C, t: number) {
    const T = this.T;
    this.paper(c, '#1E2BB8');
    c.save(); c.globalAlpha = 0.14; c.translate(W / 2, H / 2); c.rotate(-0.32);
    for (let r = -12; r < 13; r++) for (let k = -3; k < 4; k++) text(c, 'SPONSORED', k * 420 + (r % 2) * 210 + ((t * 40) % 420), r * 96, 52, BLACK, '#FFFFFF', 'center', 4);
    c.restore();
    this.head(c, 'ECHO SHOW ADS?', 268, 104, WIDE, PAPER);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(70, 332, 812, 300);
    c.fillStyle = RED; c.fillRect(56, 316, 812, 300);
    // the whole quote is there from the first frame; each word turns solid and is marked as the voice says it
    const quote: [string, number][][] = [[['“YOU', 0], ['CAN’T', 0]], [['TURN', T.turn!], ['OFF', T.off!]], [['THESE', T.show!], ['ADS…”', T.ads!]]];
    c.font = font(BLACK, 92);
    const sp = c.measureText(' ').width;
    quote.forEach((row, i) => {
      c.font = font(BLACK, 92);
      const widths = row.map(([s]) => c.measureText(s).width);
      let x = 462 - (widths.reduce((a, b) => a + b, 0) + sp * (row.length - 1)) / 2;
      const y = 404 + i * 96;
      row.forEach(([s, at], k) => {
        const mark = at === 0 ? pr(t, k ? T.cant! - 0.04 : 0.1, k ? T.cant! + 0.2 : 0.36) : pr(t, at - 0.04, at + 0.2);
        if (mark > 0) { c.fillStyle = YEL; c.fillRect(x - 4, y + 10, (widths[k]! + 8) * mark, 12); }
        text(c, s, x, y, 92, BLACK, '#FFF6E8');
        x += widths[k]! + sp;
      });
    });
    text(c, 'Amazon’s help page, about the Echo Show', 462, 668, 34, BOLD, '#DCE3FF', 'center');
    const card = Math.floor(t / 0.9) + pr(t % 0.9, 0.68, 0.9, ease.inOutCubic);
    device(c, 468, 948, 790, { k: 'ads', card: card % 4 }, { tilt: -0.025 });
    this.stamp(c, 'SPONSORED', 700, 830, 46, '#FFFFFF', pr(t, 0.5, 0.66, ease.linear), 0.2);
  }

  private p1(c: C, t: number) {
    const T = this.T;
    this.paper(c, PAPER);
    c.fillStyle = RED; c.fillRect(0, 100, W, 12);
    c.font = font(WIDE, 130); const w1 = c.measureText('TECHO').width, w2 = c.measureText('5').width;
    const pop = 1 + 0.08 * (1 - pr(t, T.free! - 0.1, T.free! + 0.2));
    c.save(); c.translate(470, 310); c.scale(pop, pop); text(c, 'TECHO', -(w1 + w2) / 2, 0, 130, WIDE, INK); text(c, '5', (w1 - w2) / 2, 0, 130, WIDE, RED); c.restore();
    // its GitHub page: the licence and the stars, ringed
    c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(86, 338, 790, 232);
    c.fillStyle = '#FFFFFF'; c.fillRect(70, 322, 790, 232);
    text(c, 'HuskerMinion / techo5', 465, 402, 56, 'Plex-600', INK, 'center');
    text(c, 'MIT License', 270, 488, 50, BLACK, INK, 'center');
    text(c, '★ 1,853', 660, 488, 50, BLACK, INK, 'center');
    text(c, 'GitHub stars as of 22 Dec 2026', 465, 536, 28, BOLD, '#6E675E', 'center');
    const ring = (x: number, y: number, rx: number, ry: number, a: number) => {
      if (a <= 0) return;
      c.strokeStyle = RED; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.ellipse(x, y, rx, ry, -0.04, -2.6, -2.6 + a * TAU * 1.04); c.stroke();
    };
    ring(270, 472, 196, 44, pr(t, T.free! - 0.05, T.free! + 0.35, ease.inOutCubic));
    ring(660, 472, 124, 40, pr(t, T.project! - 0.05, T.project! + 0.35, ease.inOutCubic));
    // the old system is ripped out, Linux is slapped on in place
    const out = pr(t, T.replaces! - 0.15, T.replaces! + 0.25, ease.inCubic);
    const slab = (x: number, y: number, col: string, a: string, b: string, fg: string, rot: number, k = 1) => {
      c.save(); c.globalAlpha *= clamp(k); c.translate(x, y); c.rotate(rot); const z = 1 + 0.3 * (1 - k); c.scale(z, z);
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(-370 + 10, -90 + 14, 740, 180); c.fillStyle = col; c.fillRect(-370, -90, 740, 180);
      text(c, a, 0, 6, 76, BLACK, fg, 'center'); text(c, b, 0, 62, 36, BOLD, fg, 'center'); c.restore();
    };
    if (out < 1) {
      slab(470 - out * 1100, 710 + out * 160, NAVY, 'Fire OS', 'Amazon’s Android system', '#D6E4FF', -0.02 - out * 0.5);
      slab(470 + out * 1100, 920 + out * 190, NAVY, 'Alexa', 'Amazon’s cloud assistant', '#D6E4FF', 0.02 + out * 0.5);
    }
    const in1 = pr(t, T.replaces! + 0.1, T.replaces! + 0.32), in2 = pr(t, T.replaces! + 0.18, T.replaces! + 0.4);
    if (in1 > 0) slab(470, 710, RED, 'Alpine Linux', 'a small open system', '#FFF6EE', -0.025, in1);
    if (in2 > 0) slab(470, 920, YEL, 'One program', 'runs the whole device', INK, 0.02, in2);
  }

  private p1b(c: C, t: number) {
    const T = this.T;
    this.paper(c, YEL);
    for (let i = 0; i < 7; i++) { c.fillStyle = 'rgba(0,0,0,0.06)'; c.fillRect(0, 190 + i * 190, W, 44); }
    const k = (a: number) => 1 + 0.12 * (1 - pr(t, a - 0.08, a + 0.2));
    const big = (s: string, y: number, size: number, col: string, at: number) => { c.save(); c.translate(470, y); c.scale(k(at), k(at)); text(c, s, 0, 0, this.fit(c, s, size, WIDE, 780), WIDE, col, 'center'); c.restore(); };
    big('THE WHOLE', 330, 130, INK, T.whole!);
    big('SYSTEM,', 480, 140, INK, T.system!);
    big('REPLACED.', 640, 150, RED, 6.5); // on the music's drop
    device(c, 470, 940, 800, { k: 'clock', photo: 0 }, { tilt: -0.025 });
  }

  private p2(c: C, t: number) {
    const T = this.T;
    this.paper(c, '#171310');
    const g = c.createRadialGradient(470, 780, 100, 470, 780, 760); g.addColorStop(0, 'rgba(255,154,60,0.34)'); g.addColorStop(1, 'rgba(255,154,60,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    this.band(c, 'SAME ECHO SHOW 5', 470, 320, 74, YEL, INK, pr(t, T.same! - 0.1, T.same! + 0.2, ease.linear), -0.025);
    // a slow push into the screen, and a hop as the voice says 'Show'
    const z = 0.9 + 0.1 * pr(t, T.same!, T.same! + 2.4, ease.inOutQuad);
    const hop = t > T.show2! && t < T.show2! + 0.35 ? 26 * Math.sin((Math.PI * (t - T.show2!)) / 0.35) : 0;
    device(c, 470, 720 - hop, 850 * z, { k: 'clock', photo: 0 });
    this.stamp(c, 'NOW ALPINE LINUX', 470, 1080, 66, RED, pr(t, T.now2! - 0.03, T.now2! + 0.17, ease.linear), -0.06);
    text(c, 'Echo Show 5 and 8: 1st + 2nd gen only', 470, 1194, 42, BOLD, '#F3EEE2', 'center');
  }

  private p3(c: C, t: number, k: number) {
    const T = this.T;
    const cfg: [string, string, string, string, number, Screen][] = [
      [YEL, 'YOUR', 'CLOCK.', INK, T.clock!, { k: 'clock', photo: 0 }],
      [PAPER, 'YOUR', 'PHOTOS.', RED, T.photos!, { k: 'photo' }],
      [SKY, 'YOUR', 'WEATHER.', INK, T.weather!, { k: 'weather' }],
      ['#FF5E1F', 'YOUR SMART', 'HOME.', '#FFF6EE', T.home!, { k: 'home', p: pr(t, T.home! - 0.55, T.home! + 0.35, ease.linear) }],
      [PAPER, 'IT PLAYS', 'AIRPLAY.', RED, T.airplay!, { k: 'music', p: pr(t, T.plays!, T.plays! + 2, ease.linear) }],
      [SKY, 'IT SHOWS YOUR', 'CAMERAS.', INK, T.cameras!, { k: 'cameras', p: pr(t, T.cameras! - 0.45, T.cameras! + 1.1, ease.linear) }],
      ['#E8702A', 'WAKES YOU WITH', 'A SUNRISE.', '#FFF6EE', T.sunrise!, { k: 'sunrise', p: pr(t, T.wakes! - 0.2, T.sunrise! + 0.7, ease.inOutCubic) }],
    ];
    const [bg, a, b, fg, at, scr] = cfg[k]!;
    this.paper(c, bg);
    for (let i = 0; i < 7; i++) { c.fillStyle = 'rgba(0,0,0,0.06)'; c.fillRect(0, 150 + i * 190, W, 44); }
    this.head(c, a, 270, 86, BLACK, fg, 6);
    const s = 1 + 0.12 * (1 - pr(t, at - 0.1, at + 0.2));
    const size = this.fit(c, b, b.length > 7 ? 168 : 190, WIDE, 810);
    c.save(); c.translate(470, 450); c.scale(s, s); text(c, b, 0, 0, size, WIDE, fg, 'center'); c.restore();
    device(c, 470, 850, 850, scr, { tilt: (k % 2 ? 0.028 : -0.028) * (1 + 0.6 * (1 - pr(t, at - 0.3, at + 0.3))) });
  }

  private p4(c: C, t: number) {
    const T = this.T;
    this.paper(c, '#24160C');
    const bub = ob(pr(t, T.say! - 0.05, T.say! + 0.3, ease.linear));
    c.save(); c.translate(470, 327); c.scale(bub, bub);
    rr(c, -330, -112, 660, 224, 70); fill(c, PAPER);
    c.beginPath(); c.moveTo(40, 108); c.lineTo(100, 180); c.lineTo(150, 96); c.closePath(); c.fill();
    text(c, '“Alexa…”', 0, 36, 110, BLACK, INK, 'center');
    c.restore();
    device(c, 470, 640, 560, { k: 'clock', photo: -1 });
    for (let i = 0; i < 26; i++) {
      const x = 270 + i * 16, lv = pr(t, T.alexa!, T.alexa! + 0.2) * (1 - pr(t, T.answers! + 0.3, T.answers! + 0.8));
      const h = 8 + lv * 40 * Math.abs(Math.sin(i * 0.8 + t * 10)) * Math.sin((Math.PI * (i + 0.5)) / 26);
      rr(c, x, 744 - h / 2, 9, h, 4); fill(c, i % 2 ? '#FFB547' : '#FF8A3D');
    }
    // your own home: the answer comes from inside it
    const house = pr(t, T.ha! - 0.45, T.ha! - 0.05);
    c.save(); c.globalAlpha = house;
    const lit = pr(t, T.answers! - 0.27, T.answers! - 0.05);
    c.beginPath(); c.moveTo(150, 930); c.lineTo(470, 824); c.lineTo(790, 930); c.lineTo(790, 1128); c.lineTo(150, 1128); c.closePath();
    fill(c, lit > 0.5 ? '#FFCF6A' : '#3A2A1C'); c.strokeStyle = PAPER; c.lineWidth = 10; c.stroke();
    rr(c, 250, 964, 440, 120, 24); fill(c, '#1E2230');
    for (let i = 0; i < 3; i++) { c.fillStyle = hash(i, Math.floor(t * 7), 3) > 0.3 ? '#39E58C' : '#0E3A24'; c.beginPath(); c.arc(292 + i * 30, 1024, 10, 0, TAU); c.fill(); }
    text(c, 'YOUR HOME', 540, 1016, 38, BLACK, PAPER, 'center');
    text(c, 'ASSISTANT', 540, 1058, 38, BLACK, '#FFB547', 'center');
    c.restore();
    const flow = pr(t, T.ha! - 0.25, T.ha! + 0.25, ease.inOutCubic);
    if (flow > 0) {
      c.strokeStyle = '#FFB547'; c.lineWidth = 8; c.setLineDash([4, 22]); c.lineCap = 'round'; c.lineDashOffset = -t * 120;
      c.beginPath(); c.moveTo(470, 816); c.lineTo(470, 816 + 140 * flow); c.stroke(); c.setLineDash([]);
    }
    this.stamp(c, 'LIGHTS ON', 470, 1196, 62, YEL, pr(t, T.answers! - 0.25, T.answers! - 0.07, ease.linear), -0.05);
  }

  private brick(c: C, cx: number, cy: number, w: number) {
    const h = w * 0.42;
    c.save(); c.translate(cx, cy);
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-w / 2 + 18, -h / 2 + 26, w, h);
    c.fillStyle = '#8E3A26'; c.fillRect(-w / 2, -h / 2, w, h);
    for (let i = 0; i < 700; i++) { c.fillStyle = hash(i, 3, 9) > 0.45 ? 'rgba(30,8,4,0.4)' : 'rgba(255,180,140,0.16)'; c.beginPath(); c.arc(-w / 2 + w * hash(i, 1, 9), -h / 2 + h * hash(i, 2, 9), 1.5 + 6 * hash(i, 4, 9) ** 2, 0, TAU); c.fill(); }
    c.fillStyle = '#A4503A'; c.beginPath(); c.moveTo(-w / 2, -h / 2); c.lineTo(-w / 2 + 60, -h / 2 - 66); c.lineTo(w / 2 + 60, -h / 2 - 66); c.lineTo(w / 2, -h / 2); c.closePath(); c.fill();
    for (let k = 0; k < 3; k++) { c.fillStyle = '#4A1B0F'; c.beginPath(); c.ellipse(-w / 2 + w * (0.22 + k * 0.3) + 30, -h / 2 - 33, w * 0.07, 20, 0, 0, TAU); c.fill(); }
    c.fillStyle = '#6E2C1C'; c.beginPath(); c.moveTo(w / 2, -h / 2); c.lineTo(w / 2 + 60, -h / 2 - 66); c.lineTo(w / 2 + 60, h / 2 - 66); c.lineTo(w / 2, h / 2); c.closePath(); c.fill();
    c.restore();
  }

  private stripes(c: C, y: number, t: number) {
    c.save(); c.beginPath(); c.rect(0, y, W, 96); c.clip(); c.fillStyle = YEL; c.fillRect(0, y, W, 96); c.fillStyle = INK;
    for (let x = -200; x < W + 200; x += 130) { c.beginPath(); const o = (t * 90) % 130; c.moveTo(x + o, y + 96); c.lineTo(x + o + 66, y + 96); c.lineTo(x + o + 162, y); c.lineTo(x + o + 96, y); c.closePath(); c.fill(); }
    c.restore();
  }

  private p6(c: C, t: number) {
    const T = this.T;
    this.paper(c, '#141210');
    this.stripes(c, 24, t);
    this.band(c, 'THE CATCH', 470, 388, 124, RED, '#FFF6EE', pr(t, T.catch! - 0.1, T.catch! + 0.2, ease.linear), -0.02);
    device(c, 470, 690, 660, { k: 'clock', photo: 0 }, { tilt: 0.02 });
    this.band(c, 'UNLOCK IT FIRST', 470, 990, 72, PAPER, INK, pr(t, T.unlock! - 0.05, T.unlock! + 0.25, ease.linear), 0.02);
    text(c, 'a bootloader exploit wipes it', 470, 1078, 48, BOLD, '#D9CCBC', 'center');
    text(c, 'updates can block the unlock', 470, 1144, 48, BOLD, '#FFC9A8', 'center');
  }

  private p6b(c: C, t: number) {
    const T = this.T;
    this.paper(c, '#2A0F0A');
    this.stripes(c, 24, t);
    this.band(c, 'VOIDS WARRANTY', 470, 388, 92, PAPER, INK, pr(t, T.voids! - 0.1, T.voids! + 0.15, ease.linear), -0.02);
    // the brick lands on 'can', early enough to be seen
    const b0 = T.brick! - 0.2;
    const sh = t > b0 && t < b0 + 0.3 ? 14 * Math.sin(t * 80) * (1 - (t - b0) / 0.3) : 0;
    if (t < b0 - 0.03) device(c, 470, 650, 560, { k: 'clock', photo: 0 }, { tilt: 0.02 });
    else this.brick(c, 440 + sh, 680, 560);
    this.band(c, 'CAN BRICK IT', 470, 930, 92, RED, '#FFF6EE', pr(t, b0 - 0.02, b0 + 0.23, ease.linear), -0.035);
    text(c, 'No Alexa skills or shopping', 470, 1100, 48, BOLD, '#F3EEE2', 'center');
  }

  private p7(c: C, t: number) {
    const T = this.T;
    c.fillStyle = '#C9571E'; c.fillRect(0, 0, W, 700);
    c.fillStyle = '#1E2BB8'; c.fillRect(0, 700, W, H - 700);
    const a = 1 + 0.07 * (1 - pr(t, T.risk! - 0.05, T.risk! + 0.3)) * (t > T.risk! - 0.05 ? 1 : 0);
    const b = 1 + 0.07 * (1 - pr(t, T.keep! - 0.05, T.keep! + 0.3)) * (t > T.keep! - 0.05 ? 1 : 0);
    this.head(c, 'RISK IT?', 300, 124, WIDE, PAPER);
    device(c, 470, 500, 500 * a, { k: 'clock', photo: 0 }, { tilt: -0.02 });
    c.fillStyle = PAPER; c.fillRect(0, 694, W, 12);
    this.head(c, 'KEEP THE ADS?', 826, 104, WIDE, PAPER);
    device(c, 470, 1010, 470 * b, { k: 'ads', card: 1 }, { tilt: 0.02 });
  }

  // ---------------------------------------------------------------- tearing
  private snapshot(i: number) {
    let cv = this.snaps.get(i);
    if (!cv) {
      cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext('2d', { willReadFrequently: true })!;
      this.pushed(c, i, this.posters[i + 1]!.at - 0.001);
      this.snaps.set(i, cv);
    }
    return cv;
  }

  private tearPath(seed: number) {
    const pts: [number, number][] = [];
    const x0 = 300 + 480 * hash(seed, 1, 2), x1 = 300 + 480 * hash(seed, 3, 2);
    for (let k = 0; k <= 40; k++) { const u = k / 40; pts.push([lerp(x0, x1, u) + 70 * (hash(k, seed, 4) - 0.5) + 130 * Math.sin(u * 3.2 + seed), u * (H + 80) - 40]); }
    return pts;
  }

  /** the old poster, ripped in two along a ragged line, the halves falling away (the new one is already underneath) */
  private tearAway(c: C, i: number, k: number) {
    const img = this.snapshot(i);
    const pts = this.tearPath(i + 7);
    const e = ease.inCubic(k);
    for (const side of [-1, 1]) {
      c.save();
      const dir = this.posters[i + 1]!.dir ?? 1;
      c.translate(side * (60 * Math.min(1, k * 4) + 900 * e), 300 * e * (side === dir ? 1 : 0.4));
      c.translate(W / 2, H); c.rotate(side * 0.34 * e); c.translate(-W / 2, -H);
      const path = new Path2D();
      if (side < 0) { path.moveTo(-60, -60); for (const [x, y] of pts) path.lineTo(x, y); path.lineTo(-60, H + 60); }
      else { path.moveTo(W + 60, -60); for (const [x, y] of pts) path.lineTo(x, y); path.lineTo(W + 60, H + 60); }
      path.closePath();
      c.save(); c.clip(path); c.drawImage(img, 0, 0); c.restore();
      // the paper's torn white edge
      c.strokeStyle = '#FBF8F0'; c.lineWidth = 16; c.lineJoin = 'round'; c.beginPath();
      pts.forEach(([x, y], n) => { const ox = x + side * (4 + 6 * hash(n, i, 8)); if (n) c.lineTo(ox, y); else c.moveTo(ox, y); });
      c.stroke();
      c.restore();
    }
  }

  /** a slow push on every poster once it has landed; the first one (and its loop copy) stays put */
  private pushed(c: C, i: number, t: number) {
    const P = this.posters[i]!;
    const z = i === 0 ? 1 : 1 + 0.035 * clamp((t - P.at) / 2);
    c.save(); c.translate(540, 850); c.scale(z, z); c.translate(-540, -850);
    P.draw(c, t);
    c.restore();
  }

  private wall(c: C, t: number) {
    const loopAt = this.loopAt, loopK = pr(t, loopAt, loopAt + 0.5, ease.inOutQuad);
    let i = this.posters.length - 1;
    while (i > 0 && t < this.posters[i]!.at) i--;
    const P = this.posters[i]!;
    const since = t - P.at;
    if (i > 0 && P.how === 'tear' && since < TEAR) {
      this.pushed(c, i, t);
      this.tearAway(c, i - 1, since / TEAR);
    } else if (i > 0 && P.how === 'slap' && since < SLAP) {
      c.drawImage(this.snapshot(i - 1), 0, 0);
      const k = pr(t, P.at, P.at + SLAP, ease.inOutQuad), dir = P.dir ?? 1;
      c.save(); c.translate(dir * (1 - k) * 1200, 0); c.translate(W / 2, H / 2); c.rotate(dir * (1 - k) * 0.12); c.translate(-W / 2, -H / 2);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-18 * dir, 14, W, H);
      this.pushed(c, i, t); c.restore();
    } else this.pushed(c, i, t);
    // the subscribe card sits under the loop poster, which slides over it
    if (t >= this.q + 0.2) subscribe(c, t, this.q + 0.2, this.loopAt + 0.2, { x: 470, y: 1250, s: 0.66, dark: false });
    if (t > loopAt) {
      c.save(); c.translate(0, -(1 - loopK) * (H + 40));
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, 30, W, H);
      this.p0(c, 0); this.badge(c); c.restore();
    }
  }

  /** tool badge: name and licence (on the first poster too, so the loop has no pop); the dated star count is on the proof card */
  private badge(c: C) {
    c.save(); rr(c, 40, 1262, 600, 70, 35); fill(c, 'rgba(14,12,10,0.86)');
    text(c, 'TECHO5  ·  free  ·  MIT licence', 340, 1309, 34, BOLD, PAPER, 'center');
    c.restore();
  }

  override draw(c: C, f: Frame) {
    const t = f.t;
    this.wall(c, t);
    c.drawImage(this.grain, 0, 0);
    const looping = t > this.loopAt;
    // the catch needs the badge's space
    if (t < this.T.catch! - 0.3 && !looping) this.badge(c);
    if (!looping || t < this.loopAt + 0.1) this.captions(c, t);
    // tags
    c.save(); rr(c, 40, 132, 250, 52, 26); fill(c, 'rgba(14,12,10,0.78)'); text(c, 'ILLUSTRATION', 165, 169, 28, BOLD, PAPER, 'center', 2); c.restore();
  }

  private captions(c: C, t: number) {
    const KEY = new Set(["can't", 'ads', 'free', 'replaces', 'system', 'linux', 'clock', 'photos', 'weather', 'home', 'alexa', 'answers', 'airplay', 'cameras', 'sunrise', 'catch', 'warranty', 'brick', 'risk']);
    drawCaps(c, this.chunks, t, {
      cx: 470, y: 1446, rise: 22,
      word: (ctx, d) => {
        // the pill marks a spoken key word; 'Home Assistant' stays whole
        const key = d.state !== 'future' && d.s !== 'Home' && KEY.has(d.s.toLowerCase().replace(/[^a-z0-9',]/g, '').replace(/,$/, ''));
        ctx.save(); ctx.globalAlpha = d.a * (d.state === 'future' ? 0.62 : 1);
        const pop = d.state === 'on' ? 1 + 0.07 * (1 - clamp(d.age / 0.18)) : 1;
        ctx.translate(d.x + d.w / 2, d.y - d.size * 0.34); ctx.scale(pop, pop); ctx.translate(-(d.x + d.w / 2), -(d.y - d.size * 0.34));
        ctx.font = font(BLACK, d.size); ctx.textBaseline = 'alphabetic';
        if (key) {
          ctx.fillStyle = d.state === 'on' ? RED : YEL; ctx.beginPath(); ctx.roundRect(d.x - 12, d.y - d.size * 0.9, d.w + 24, d.size * 1.18, 16); ctx.fill();
          ctx.fillStyle = d.state === 'on' ? '#FFFFFF' : INK; ctx.fillText(d.s, d.x, d.y);
        } else {
          ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = d.size * 0.2; ctx.strokeText(d.s, d.x, d.y);
          ctx.fillStyle = '#FFFFFF'; ctx.fillText(d.s, d.x, d.y);
        }
        ctx.restore();
      },
    });
  }

  private fastAt(t: number) {
    if (t > this.loopAt && t < this.loopAt + 0.55) return true;
    // the hook's ad cards swiping by, and the old system being ripped out
    if (t < this.posters[1]!.at && t % 0.9 > 0.66) return true;
    if (t > this.T.replaces! - 0.2 && t < this.T.replaces! + 0.5) return true;
    return this.posters.some((p, i) => i > 0 && t >= p.at - 0.02 && t <= p.at + (p.how === 'tear' ? TEAR : SLAP));
  }

  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer: r, comp } = this.ctx;
    const key = Math.round(f.t * 30);
    const fast = this.fastAt(f.t);
    const t = fast ? f.t : key / 30;
    if (!fast && this.frameKey === key) { comp.draw(r, this.frameRT.texture, out, { mode: 'replace', opacity: 1, premult: false }); return { hud: 0, ...this.post({ ...f, t }) }; }
    if (!this.frameRT) this.frameRT = makeRT(W, H);
    const dst = fast ? out : this.frameRT;
    clearRT(r, dst, LIN.ink);
    const U = this.ui; U.clear();
    const c = U.ctx;
    this.draw(c, { ...f, t });
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    comp.draw(r, U.upload(), dst);
    if (!fast) { this.frameKey = key; comp.draw(r, this.frameRT.texture, out, { mode: 'replace', opacity: 1, premult: false }); }
    return { hud: 0, ...this.post({ ...f, t }) };
  }

  override post(f: Frame): PostOverrides {
    const t = f.t;
    const hit = (at: number, amp: number, hl = 0.08) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    const zoom = 1 + hit(this.T.ads!, 0.025) + hit(this.T.linux!, 0.02) + hit(this.T.brick!, 0.05) + hit(this.T.answers!, 0.018);
    const s = hit(this.T.brick!, 16, 0.07);
    return { bloom: 0.18, bloomThreshold: 0.95, vignette: 0.18, grain: 0.02, halation: 0.05, ca: 0.4, zoom, shake: [s * Math.sin(t * 91), s * Math.cos(t * 77)] };
  }
}
