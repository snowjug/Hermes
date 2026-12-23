// scrcpy Short (theme `sticker`): die-cut stickers slapped onto flat colour floods. Beats are keyed to data/lyrics.json.
// Colour script: pink = the hook and the question, cream = the demos, plum = record / how / setup, hot orange = the catch.
//   hook: "ANSWER TEXTS" from your PC, the phone stays put (peels off) | the phone's screen flies into a window on a monitor |
//   the window grows, click = tap | it stays for typing (the phone on a charger, Sam replies), a dragged file and a recording |
//   NO ROOT / NO APP | how it works (frames out, taps back), runs on | the name | the repository page: 158,913 stars,
//   Apache-2.0 | USB debugging | official GitHub only | plug in, tap Allow, run | the catch | the question + subscribe, then
//   the first picture peels back on (loop). Every beat pushes in or pulls out while the flood behind drifts the other way.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import { font } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk, type WordDraw } from '@kit/_caps';
import { pointer, thousands } from '@kit/_ui';
import {
  type C, type Pose, type Sprite, type Pattern, type WordSprites, rr, text, widthOf, card, letters, wordSprites, staggered, put, within, slap, exit, bob,
  flood, rays, peel, yawed, confetti, impactLines, LAND, PINK, LIME, PLUM, PLUM2, CREAM, WHITE, HOT, SUN, GREY, ASH,
} from '@ep/sticker';
import * as A from '@ep/art';
const { HEAVY, WIDE, BOLD, MED, MONO } = A;

/** words per caption chunk, per script line, and the keyword (word index) of each chunk */
const PLAN = [[2, 3, 2], [3, 2, 2, 3, 3], [3, 2, 3, 3], [2, 3, 3], [3, 1, 3], [3, 3, 2, 2], [2, 2, 3, 2, 2, 2, 3], [2, 2], [3, 3]];
const KEYS = [[1, 3, 6], [1, 3, 5, 9, 12], [0, 4, 6, 8], [1, 4, 7], [1, 3, 6], [2, 5, 7, 9], [0, 3, 4, 8, 9, 11, 14], [1, 2], [2, 3]];
const STARS = 158913;
const CAP_Y = 1442, CAP_X = 482, HEAD_Y = 250;

interface Beat { at: number; draw: (c: C, t: number) => void; pill: [string, string]; tag?: boolean; push?: boolean; amp?: number }
interface Rect { x: number; y: number; w: number; h: number; bar: number }
const snap = (t: number) => (Math.floor(t * 30) + 0.5) / 30;
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const pr = (t: number, a: number, b: number, f: (x: number) => number = ease.outCubic) => f(clamp((t - a) / (b - a)));
const bez = (p0: [number, number], p1: [number, number], p2: [number, number], k: number): [number, number] => {
  const m = 1 - k;
  return [m * m * p0[0] + 2 * m * k * p1[0] + k * k * p2[0], m * m * p0[1] + 2 * m * k * p1[1] + k * k * p2[1]];
};
const mix = (a: Rect, b: Rect, k: number): Rect => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k), bar: lerp(a.bar, b.bar, k) });

/** the window on the PC, shot by shot: it is one object that moves between them */
const WIN_MON: Rect = { x: 352, y: 404, w: 236, h: 438, bar: 44 };
const WIN_BIG: Rect = { x: 318, y: 338, w: 540, h: 866, bar: 66 };
const WIN_TYPE: Rect = { x: 60, y: 338, w: 548, h: 566, bar: 62 };
const WIN_DRAG: Rect = { x: 330, y: 350, w: 530, h: 850, bar: 62 };
const WIN_REC: Rect = { x: 200, y: 362, w: 450, h: 718, bar: 60 };
const MON = { x: 470, y: 630 }, PHONE_L = { x: 180, y: 1118, rot: -0.06 }, CHARGE = { x: 768, y: 560 };

export default class ScrcpyShort extends Stage {
  private T: Record<string, number> = {};
  private beats: Beat[] = [];
  private chunks: CapChunk[] = [];
  private cur: CapChunk | null = null;
  private fast: [number, number][] = [];
  private dur = 32.13;
  private last = 32.07;
  private frameRT?: THREE.WebGLRenderTarget;
  private frameKey = -1;
  private sp!: Record<string, Sprite>;
  private ws!: Record<string, WordSprites>;
  private base!: DOMMatrix;
  private fz = 1.06;
  private noFlood = false;
  private hideTag = false;

  build() {
    const L = this.ctx.lyrics.lines;
    const at = (line: number, word: string, nth = 0) => {
      const ws = L[line]!.words.filter((w) => key(w.w) === key(word));
      if (!ws[nth]) throw new Error(`no word '${word}' in line ${line}`);
      return ws[nth]!.start;
    };
    this.dur = this.ctx.audio.duration;
    this.last = (Math.floor(this.dur * 30) - 1) / 30;
    const T = this.T;
    Object.assign(T, {
      without: at(0, 'without'),
      free: at(1, 'free'), screen1: at(1, 'screen'), window: at(1, 'window'), pc: at(1, 'PC.'),
      type: at(2, 'Type'), keyboard: at(2, 'keyboard,'), drag: at(2, 'drag'), files: at(2, 'files'), record: at(2, 'record'), screen: at(2, 'screen.'),
      noroot: at(3, 'No'), noapp: at(3, 'no', 1),
      it4: at(4, 'It'), windows: at(4, 'Windows,'), mac: at(4, 'Mac'), linux: at(4, 'Linux.'),
      its5: at(5, "It's"), scrcpy: at(5, 'scrcpy,'), and5: at(5, 'and'), stars158: at(5, '158,000'), github5: at(5, 'GitHub'), stars: at(5, 'stars.'),
      turn: at(6, 'Turn'), debugging: at(6, 'debugging,'), get: at(6, 'get'), official: at(6, 'official'), github6: at(6, 'GitHub'), plug: at(6, 'plug'), and6: at(6, 'and'), run: at(6, 'run'),
      the: at(7, 'The'), catch: at(7, 'catch:'),
      what: at(8, 'What'), would: at(8, 'would'), you: at(8, 'you'), use: at(8, 'use'), it8: at(8, 'it'), for: at(8, 'for?'),
    });
    // cuts sit on half-frames so no frame averages two pictures
    Object.assign(T, {
      peel1a: snap(2.26), peel1b: snap(2.72), bW: snap(T.window! - 0.04), b3: snap(T.type! - 0.06), b3b: snap(T.drag! + 0.02),
      b3c: snap(T.record! - 0.04), b4: snap(T.noroot! - 0.08), b45: snap(L[3]!.end + 0.06), b5: snap(T.its5! - 0.06), b6: snap(T.and5! - 0.04),
      b6b: snap(T.stars! - 0.08), b7: snap(T.turn! - 0.06), b7b: snap(T.get! - 0.05), b7c: snap(T.plug! - 0.17), b8: snap(T.the! - 0.05), b9: snap(T.what! - 0.06),
      loopa: snap(this.dur - 0.95), loopb: snap(this.dur - 0.45),
    });
    // step 3, in order: cable in, scrcpy typed and entered, THEN the permission prompt, Allow, run again (F17, F39), window.
    // Quick enough that the window stays on screen for about 0.8 s before the catch.
    const dTap = T.and6! + 0.35;
    Object.assign(T, { dPlug: T.b7c! + 0.06, dType: T.b7c! + 0.07, dEnter: T.b7c! + 0.2, dDlg: snap(T.b7c! + 0.23), dTap, dRerun: dTap + 0.07, dOpen: dTap + 0.14 });
    // the ANDROID ONLY card slaps in just after THE CATCH and lands here
    T.only = T.catch! + 0.15 + LAND;
    this.sprites();
    const lime: [string, string] = [LIME, PLUM], pink: [string, string] = [PINK, WHITE];
    this.beats = [
      { at: 0, draw: (c, t) => this.hook(c, t), pill: lime, tag: true },
      { at: T.peel1a!, draw: (c, t) => this.mirror(c, t), pill: lime, tag: true },
      { at: T.bW!, draw: (c, t) => this.onPc(c, t), pill: pink, tag: true },
      { at: T.b3!, draw: (c, t) => this.typing(c, t), pill: pink, tag: true },
      { at: T.b3b!, draw: (c, t) => this.drag(c, t), pill: pink, tag: true },
      { at: T.b3c!, draw: (c, t) => this.record(c, t), pill: lime, tag: true },
      { at: T.b4!, draw: (c, t) => this.noRoot(c, t), pill: pink },
      { at: T.b45!, draw: (c, t) => this.how(c, t), pill: lime, tag: true },
      { at: T.b5!, draw: (c, t) => this.name(c, t), pill: pink },
      // the proof card is one object across these two shots: push in, then pull back, so it never jumps (a small camera
      // move, since the card itself pushes in)
      { at: T.b6!, draw: (c, t) => this.proof(c, t), pill: pink, tag: true, push: true, amp: 0.015 },
      { at: T.b6b!, draw: (c, t) => this.starred(c, t), pill: pink, tag: true, push: false, amp: 0.015 },
      { at: T.b7!, draw: (c, t) => this.usb(c, t), pill: lime, tag: true },
      { at: T.b7b!, draw: (c, t) => this.officialOnly(c, t), pill: lime },
      { at: T.b7c!, draw: (c, t) => this.run(c, t), pill: lime, tag: true },
      { at: T.b8!, draw: (c, t) => this.catchCard(c, t), pill: lime },
      { at: T.b9!, draw: (c, t) => this.question(c, t), pill: lime },
    ];
    // sub-sampled (motion blurred) stretches: slaps, flights and window moves. The peels stay crisp on purpose.
    const sl = (t0: number): [number, number] => [t0 - 0.02, t0 + 0.3];
    const mv = (a: number, b: number): [number, number] => [a, b];
    this.fast = [
      sl(T.without! - 0.09), mv(T.peel1b!, T.peel1b! + 0.25), sl(T.free! - LAND), mv(T.free!, T.screen1! + 0.1), mv(T.bW!, T.bW! + 0.3), sl(T.pc! - 0.06),
      mv(T.b3!, T.b3! + 0.34), mv(T.b3b!, T.files! + 0.3), mv(T.b3c!, T.b3c! + 0.3), sl(T.b3c! + 0.2), sl(T.screen! - LAND), mv(T.noroot! - 0.18, T.noroot! + 0.4),
      mv(T.noapp! - 0.18, T.noapp! + 0.4), mv(T.b45!, T.b5!), mv(T.scrcpy! - 0.12, T.scrcpy! + 0.4), sl(T.scrcpy! + 0.42 - LAND), mv(T.b6!, T.b6! + 0.4),
      sl(T.stars158! - 0.08), mv(T.stars158! + 0.66, T.stars158! + 1.2), mv(T.b6b!, T.b6b! + 0.35), sl(T.stars! + 0.02), sl(T.b7!), sl(T.b7b!), sl(T.b7b! + 0.14), sl(T.official! - LAND), sl(T.github6!),
      sl(T.b7c!), mv(T.b7c!, T.dPlug! + 0.1), sl(T.dDlg!), sl(T.dDlg! + 0.09), mv(T.dTap! - 0.36, T.dOpen! + 0.3), sl(T.the! - 0.04), sl(T.catch! - LAND), sl(T.catch! + 0.15), sl(T.catch! + 0.35),
      mv(T.only! + 0.72, T.only! + 1.17), mv(T.b9!, T.b9! + 0.4), sl(T.use!), sl(T.for! + 0.14), mv(T.you!, T.you! + 0.4),
    ];
    this.chunks = makeChunks(L, this.dur, { fam: HEAVY, size: 86, maxW: 780, maxWords: 3, gap: 34, plan: PLAN, hold: 0.4 });
  }

  private sprites() {
    const m = document.createElement('canvas').getContext('2d')!;
    const fit = (s: string, size: number, maxW: number) => size * Math.min(1, maxW / widthOf(m, s, size, WIDE));
    const head = (s: string, col: string, size: number, maxW = 760) => letters([{ s, fam: WIDE, size: fit(s, size, maxW), col }]);
    const panel = (w: number, h: number, col: string, rim: string) => card(w, h, 46, (c) => {
      c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h);
      c.strokeStyle = rim; c.lineWidth = 14; rr(c, -w / 2 + 22, -h / 2 + 22, w - 44, h - 44, 30); c.stroke();
    }, { border: 16, gloss: 0.22 });
    this.sp = {
      phoneHero: A.phoneSprite(380, 680), phoneM: A.phoneSprite(230, 430), phoneHow: A.phoneSprite(230, 450), phoneRun: A.phoneSprite(300, 580),
      mon: A.monitorSprite(800, 500, 90), monHow: A.monitorSprite(540, 360, 60),
      kbd: A.keyboardSprite(820, 320), photo: A.fileSprite('jpg', 'photo.jpg'), mp4: A.fileSprite('mp4', 'file.mp4'), dock: A.dockSprite(),
      free: A.diskSprite(128, LIME, (c) => { text(c, 'FREE', 0, 14, 78, WIDE, PLUM, 'center'); text(c, 'OPEN SOURCE', 0, 58, 26, HEAVY, PLUM, 'center'); }),
      phonePc: head('PHONE → PC', PLUM, 96), inWindow: head('IN A WINDOW', PLUM, 96),
      clickTap: letters([{ s: 'CLICK', fam: WIDE, size: 58, col: PINK }, { s: '= TAP', fam: WIDE, size: 58, col: PLUM }], { gap: 22 }),
      yourKbd: head('REAL KEYBOARD', PINK, 72), staysPut: A.chipSprite('stays put', PLUM, LIME, 250, 82, 44),
      dragDrop: head('DRAG & DROP', PLUM, 96), rec: head('REC', '#FF2E4D', 150),
      cmd: card(660, 92, 26, (c) => { c.fillStyle = PLUM2; c.fillRect(-330, -46, 660, 92); text(c, '$ scrcpy --record=file.mp4', 0, 12, 34, MONO, CREAM, 'center'); }, { border: 10, gloss: 0 }),
      noRootCard: panel(720, 250, PLUM2, LIME), noAppCard: panel(660, 250, LIME, PLUM),
      howTitle: head('HOW IT WORKS', PLUM, 72), runsOn: head('RUNS ON', PINK, 96),
      win: A.chipSprite('WINDOWS', LIME, PLUM, 520, 140, 84), mac: A.chipSprite('MAC', CREAM, PLUM, 520, 140, 84), linux: A.chipSprite('LINUX', PINK, WHITE, 520, 140, 84),
      what: A.diskSprite(150, PLUM, (c) => text(c, '?', 0, 66, 190, WIDE, LIME, 'center')),
      called: head("IT'S CALLED", PLUM, 72),
      sayIt: A.chipSprite('say it: screen copy', PLUM, CREAM, 640, 110, 52),
      ghCard: card(820, 960, 40, (c) => this.ghFace(c), { border: 14, gloss: 0 }),
      star: A.starSprite(160, LIME, (c) => { text(c, '158k+', 0, 12, 74, WIDE, PLUM, 'center'); text(c, 'STARS', 0, 62, 40, HEAVY, PLUM, 'center'); }),
      settings: card(800, 560, 40, (c) => { c.fillStyle = WHITE; c.fillRect(-400, -280, 800, 560); c.fillStyle = '#F1ECF8'; c.fillRect(-400, -280, 800, 120); }, { border: 14, gloss: 0 }),
      step1: this.step('1'), step2: this.step('2'), step3: this.step('3'),
      usbTitle: head('USB DEBUGGING', PLUM, 72, 640),
      officialT: letters([{ s: 'OFFICIAL', fam: WIDE, size: 72, col: PINK }, { s: 'GITHUB ONLY', fam: WIDE, size: fit('GITHUB ONLY', 72, 620), col: PLUM }], { gap: 40, gloss: 0.1 }),
      url: card(810, 130, 65, (c) => { c.fillStyle = WHITE; c.fillRect(-405, -65, 810, 130); c.fillStyle = LIME; c.beginPath(); c.arc(-340, 0, 36, 0, TAU); c.fill(); c.strokeStyle = PLUM; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(-356, 1); c.lineTo(-343, 14); c.lineTo(-322, -12); c.stroke(); text(c, 'github.com/Genymobile/scrcpy', 40, 13, 37, MONO, PLUM, 'center'); }, { border: 12 }),
      fake: A.chipSprite('random download sites', PINK, WHITE, 710, 116, 50),
      plugTitle: head('PLUG IN, RUN', PLUM, 72, 640),
      allowCard: card(440, 400, 46, (c) => {
        c.fillStyle = WHITE; c.fillRect(-220, -200, 440, 400);
        text(c, 'Allow USB', 0, -108, 56, HEAVY, PLUM, 'center');
        text(c, 'debugging?', 0, -44, 56, HEAVY, PLUM, 'center');
        // the computer's key, masked: dots, never an invented fingerprint
        text(c, 'RSA key:', -170, 30, 34, BOLD, GREY);
        c.fillStyle = GREY;
        for (let i = 0; i < 8; i++) { c.beginPath(); c.arc(-4 + i * 23 + Math.floor(i / 2) * 9, 18, 7, 0, TAU); c.fill(); }
        c.fillStyle = '#EDE8F4'; rr(c, -190, 72, 170, 84, 42); c.fill();
        text(c, 'Cancel', -105, 127, 40, BOLD, GREY, 'center');
        c.fillStyle = LIME; rr(c, 20, 72, 170, 84, 42); c.fill();
        text(c, 'Allow', 105, 129, 46, HEAVY, PLUM, 'center');
      }, { border: 14, gloss: 0 }),
      firstTime: A.chipSprite('first time:', PLUM, CREAM, 316, 84, 46), tapAllow: A.chipSprite('tap Allow', LIME, PLUM, 300, 84, 50),
      term: card(460, 230, 28, (c) => { c.fillStyle = PLUM2; c.fillRect(-230, -115, 460, 230); [PINK, SUN, LIME].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(-196 + i * 34, -80, 11, 0, TAU); c.fill(); }); }, { border: 12, gloss: 0 }),
      warn: A.warnSprite(360),
      theCatch: head('THE CATCH', PLUM, 112),
      andCard: card(800, 210, 44, WHITE, { border: 16 }),
      qCard: card(820, 540, 56, (c) => { c.fillStyle = WHITE; c.fillRect(-410, -270, 820, 540); }, { border: 14, gloss: 0 }),
      chip1: A.chipSprite('reply from your desk?', LIME, PLUM, 560, 96, 44), chip2: A.chipSprite('record a demo?', CREAM, PLUM, 440, 96, 44),
    };
    this.ws = {
      noRoot: wordSprites('NO ROOT', WIDE, fit('NO ROOT', 118, 610), CREAM, { bare: true }),
      noApp: wordSprites('NO APP', WIDE, fit('NO APP', 128, 550), PLUM, { bare: true }),
      scrcpy: wordSprites('scrcpy', WIDE, fit('scrcpy', 250, 750), PINK, { border: 28, edge: PLUM }),
      android: wordSprites('ANDROID ONLY', WIDE, fit('ANDROID ONLY', 100, 710), PLUM, { bare: true }),
    };
  }

  private step(n: string) { return A.diskSprite(60, PLUM2, (c) => text(c, n, 0, 25, 72, WIDE, CREAM, 'center')); }

  /** the flood ignores the camera (it drifts the other way) */
  private fl(c: C, col: string, pat: Pattern, t: number) {
    if (this.noFlood) return;
    c.save(); c.setTransform(this.base); flood(c, col, pat, t, this.fz); c.restore();
  }

  private burst(c: C, x: number, y: number, t: number, col: string, a = 1) {
    if (this.noFlood) return;
    c.save(); c.setTransform(this.base); rays(c, x, y, t, a, col); c.restore();
  }

  private fit(c: C, s: string, fam: string, max: number, maxW: number) { return max * Math.min(1, maxW / widthOf(c, s, max, fam)); }

  /** a headline: slapped in without ever crossing the frame edge, lifted off before the cut at `until` */
  private head(c: C, sp: Sprite, t: number, t0: number, x: number, y: number, rot: number, until = 99, seed = 4, from = 1.25) {
    put(c, sp, exit(t, until, slap(t, t0, bob(t, seed, { x, y, rot }, 0.35), { from, w: sp.w })));
  }

  private tag(c: C, s: string, t: number, t0: number, x: number, y: number, size: number, col: string, ink: string, rot: number) {
    A.label(c, s, slap(t, t0, { x, y, rot }, { from: 1.2, tilt: 0.1 }), size, col, ink);
  }

  private ripple(c: C, x: number, y: number, age: number, col: string) {
    if (age < 0 || age > 0.45) return;
    const k = age / 0.45;
    c.save(); c.strokeStyle = col; c.lineWidth = 12 * (1 - k) + 2; c.globalAlpha *= 1 - k * k;
    c.beginPath(); c.arc(x, y, 14 + 70 * ease.outCubic(k), 0, TAU); c.stroke(); c.restore();
  }

  private chatAt(draft = '', sent = 0, caret = false, reply = 0): A.ChatState { return { draft, sent, caret, reply }; }

  private window(c: C, r: Rect, body: (x: number, y: number, w: number, h: number) => void, title = 'Android phone') {
    A.pcWindow(c, r.x, r.y, r.w, r.h, title, body, r.bar);
  }

  /** a phone at pose p, turned by yaw; `fn` draws its screen (on the context it is given) */
  private phone(c: C, id: string, sp: Sprite, w: number, h: number, p: Pose, yaw: number, fn: (g: C, x: number, y: number, sw: number, sh: number) => void, sweep = -1) {
    yawed(c, id, w / 2 + 14, h / 2 + 14, p.x, p.y, yaw, (g) => {
      const q: Pose = { x: 0, y: 0, rot: p.rot, sc: p.sc, a: p.a, lift: p.lift };
      put(g, sp, q);
      within(g, q, () => A.screen(g, A.screenBox(w, h), (x, y, sw, sh) => fn(g, x, y, sw, sh)));
    }, sweep);
  }

  // ------------------------------------------------------------------ 0: hook (complete from the first frame)
  /** die-cut lettering, laid out where the whole line sits */
  private lettering(c: C, s: string, cx: number, y: number, size: number, fill: string) {
    c.save(); c.font = font(WIDE, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    const x = cx - c.measureText(s).width / 2;
    c.strokeStyle = 'rgba(20,16,25,0.22)'; c.lineWidth = size * 0.2; c.strokeText(s, x + 6, y + 12);
    c.strokeStyle = WHITE; c.strokeText(s, x, y);
    c.fillStyle = fill; c.fillText(s, x, y);
    c.restore();
  }

  private hook(c: C, t: number) {
    const T = this.T;
    this.fl(c, PINK, 'dots', t);
    const size = this.fit(c, 'ANSWER', WIDE, 170, 780);
    this.lettering(c, 'ANSWER', 470, 292, size, PLUM);
    this.lettering(c, 'TEXTS', 470, 448, size, PLUM);
    // the lime band: "from your PC", then it flips to the promise
    const f = pr(t, T.without! - 0.09, T.without! + 0.07, ease.linear), second = f >= 0.5;
    const s = second ? 'PHONE STAYS PUT' : 'FROM YOUR PC', bs = this.fit(c, 'PHONE STAYS PUT', WIDE, 68, 670);
    c.save(); c.translate(470, 556); c.rotate(-0.025); c.scale(1, Math.max(0.04, Math.abs(Math.cos(Math.PI * f))));
    c.fillStyle = 'rgba(20,16,25,0.22)'; rr(c, -372, -44, 744, 108, 28); c.fill();
    c.fillStyle = WHITE; rr(c, -382, -60, 764, 120, 34); c.fill();
    c.fillStyle = LIME; rr(c, -370, -48, 740, 96, 26); c.fill();
    const n = second ? Math.ceil(s.length * pr(t, T.without! + 0.02, T.without! + 0.28, ease.linear)) : s.length;
    const x = -widthOf(c, s, bs, WIDE) / 2;
    text(c, s.slice(0, n), x, bs * 0.36, bs, WIDE, PLUM);
    if (n < s.length) { c.fillStyle = PLUM; c.fillRect(x + widthOf(c, s.slice(0, n), bs, WIDE) + 6, -bs * 0.4, 8, bs * 0.8); }
    c.restore();
    // the PC it is answered from, behind the phone
    const mon = bob(t, 2, { x: 694, y: 866, sc: 0.5, rot: 0.04 }, 0.5);
    put(c, this.sp.mon!, mon);
    within(c, mon, () => {
      A.desktop(c, A.monitorScreen(800, 500), t);
      A.pcWindow(c, 30, -214, 250, 396, 'Android phone', (x0, y0, w, h) => A.chatScreen(c, x0, y0, w, h, this.chatAt()), 44);
    });
    // the phone, buzzing
    const bursts: [number, number][] = [[-0.4, 0.42], [0.74, 1.14], [1.5, 1.9]];
    let env = 0, from = -0.4;
    for (const [a, b] of bursts) { const e = clamp((t - a) / 0.04) * clamp((b - t) / 0.06); if (e > env) env = e; if (t >= a) from = a; }
    const cx = 402, cy = 990;
    const ph = bob(t, 1, { x: cx + env * 10 * Math.sin(t * TAU * 13.7), y: cy + env * 4 * Math.cos(t * TAU * 11), rot: -0.05 + env * 0.014 * Math.sin(t * TAU * 12.3) }, 0.6);
    if (env > 0) {
      c.save(); c.strokeStyle = WHITE; c.lineCap = 'round';
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
        const k = (t * 3.4 + i / 3) % 1;
        c.globalAlpha = env * (1 - (k + 1) % 1); c.lineWidth = 16 - 8 * ((k + 1) % 1);
        const r = 226 + 90 * ((k + 1) % 1);
        c.beginPath(); c.arc(cx, cy, r, side < 0 ? Math.PI - 0.55 : -0.55, side < 0 ? Math.PI + 0.55 : 0.55); c.stroke();
      }
      c.restore();
    }
    const yaw = 0.2 * Math.sin(t * 1.3 - 0.45);
    this.phone(c, 'hero', this.sp.phoneHero!, 380, 680, ph, yaw, (g, x0, y0, w, h) => A.lockScreen(g, x0, y0, w, h, clamp((t - from) / 0.28)), t > 1.55 && t < 2.15 ? (t - 1.55) / 0.6 : -1);
  }

  // ------------------------------------------------------------------ 1: the screen goes into a window
  private monitor(c: C, t: number, p: Pose) {
    put(c, this.sp.mon!, p);
    within(c, p, () => A.desktop(c, A.monitorScreen(800, 500), t));
  }

  private mirror(c: C, t: number) {
    const T = this.T;
    this.fl(c, CREAM, 'dots', t);
    const land = T.screen1!;
    this.monitor(c, t, bob(t, 2, { x: MON.x, y: MON.y }, 0.25));
    if (t >= land) {
      const s = 1 + 0.08 * Math.sin(Math.PI * clamp((t - land) / 0.24));
      c.save(); c.translate(470, 623); c.scale(s, s); c.translate(-470, -623);
      this.window(c, WIN_MON, (x, y, w, h) => A.chatScreen(c, x, y, w, h, this.chatAt()));
      c.restore();
    }
    const ph = bob(t, 3, PHONE_L, 0.5);
    this.phone(c, 'left', this.sp.phoneM!, 230, 430, ph, 0.22 - 0.08 * Math.sin(t * 1.4), (g, x, y, w, h) => A.chatScreen(g, x, y + 20, w, h - 20, this.chatAt()));
    // a copy of the screen lifts off the phone and lands in the PC's window
    const fly = pr(t, T.free!, land, ease.inOutQuad);
    if (fly > 0 && fly < 1) {
      const p0: [number, number] = [PHONE_L.x, PHONE_L.y], p2: [number, number] = [WIN_MON.x + WIN_MON.w / 2, WIN_MON.y + WIN_MON.h / 2], p1: [number, number] = [70, 560];
      c.save(); c.setLineDash([4, 22]); c.lineCap = 'round'; c.lineWidth = 12; c.strokeStyle = PINK; c.beginPath();
      for (let i = 0; i <= 30; i++) { const [px, py] = bez(p0, p1, p2, (i / 30) * fly); if (i) c.lineTo(px, py); else c.moveTo(px, py); }
      c.stroke(); c.restore();
      const [fx, fy] = bez(p0, p1, p2, fly), ww = lerp(208, WIN_MON.w, fly), hh = lerp(408, WIN_MON.h, fly);
      c.save(); c.translate(fx, fy); c.rotate(0.16 * Math.sin(Math.PI * fly) - 0.06 * (1 - fly));
      c.fillStyle = 'rgba(0,0,0,0.22)'; rr(c, -ww / 2 + 18, -hh / 2 + 36, ww, hh, 30); c.fill();
      c.fillStyle = WHITE; rr(c, -ww / 2 - 10, -hh / 2 - 10, ww + 20, hh + 20, 36); c.fill();
      c.save(); rr(c, -ww / 2, -hh / 2, ww, hh, 28); c.clip(); A.chatScreen(c, -ww / 2, -hh / 2, ww, hh, this.chatAt()); c.restore();
      c.restore();
    }
    impactLines(c, t, land, 470, 623, 140, 235, PINK);
    this.head(c, this.sp.phonePc!, t, T.peel1b! - 0.08, 470, HEAD_Y, -0.02, T.bW!);
    put(c, this.sp.free!, exit(t, T.bW!, slap(t, T.free! - LAND, bob(t, 5, { x: 750, y: 1112, rot: 0.16 }), { tilt: 0.4, w: 284 })));
  }

  // ------------------------------------------------------------------ 2: the window grows; click = tap
  private onPc(c: C, t: number) {
    const T = this.T, cut = T.bW!;
    this.fl(c, CREAM, 'dots', t);
    const k = pr(t, cut, cut + 0.26, ease.inOutCubic);
    if (k < 1) this.monitor(c, t, { x: MON.x - 90 * k, y: MON.y, sc: 1 - 0.3 * k, a: 1 - k });
    const clickAt = T.pc! + 0.04, open = t >= clickAt + 0.08;
    const r = mix(WIN_MON, WIN_BIG, k);
    this.window(c, r, (x, y, w, h) => A.chatScreen(c, x, y, w, h, this.chatAt('', 0, open && Math.floor(t * 4) % 2 === 0)));
    // the mouse glides to the message box and clicks
    const tx = WIN_BIG.x + 190, ty = WIN_BIG.y + WIN_BIG.h - 80;
    const g = pr(t, cut + 0.16, clickAt - 0.04, ease.inOutCubic);
    if (g > 0) {
      const mx = lerp(800, tx, g), my = lerp(720, ty, g) - 70 * Math.sin(Math.PI * g);
      if (t >= clickAt) this.ripple(c, tx, ty, t - clickAt, PINK);
      if (t >= T.pc! + 0.42) this.ripple(c, tx, ty, t - T.pc! - 0.42, PINK);
      pointer(c, mx, my, 1.7, WHITE, PLUM, (t >= clickAt - 0.03 && t < clickAt + 0.12) || (t >= T.pc! + 0.4 && t < T.pc! + 0.54) ? 1 : 0);
    }
    const ph = bob(t, 3, PHONE_L, 0.5);
    this.phone(c, 'left', this.sp.phoneM!, 230, 430, ph, 0.22 - 0.08 * Math.sin(t * 1.4), (g, x, y, w, h) => {
      A.chatScreen(g, x, y + 20, w, h - 20, this.chatAt('', 0, open));
      if (t >= clickAt + 0.06) this.ripple(g, x + w * 0.42, y + h - 30, t - clickAt - 0.06, PINK);
    });
    this.head(c, this.sp.inWindow!, t, cut + 0.01, 470, HEAD_Y, 0.022, T.b3!);
    put(c, this.sp.clickTap!, exit(t, T.b3!, slap(t, T.pc! - 0.06, bob(t, 6, { x: 172, y: 740, rot: -0.07 }, 0.5), { from: 1.3, w: this.sp.clickTap!.w })));
  }

  // ------------------------------------------------------------------ 3a: the real keyboard; the phone stays on its charger
  private charger(c: C, t: number, p: Pose, st: A.ChatState, k = 1) {
    // the stand, and its cable off to the right
    const dx = p.x - CHARGE.x, dy = p.y - CHARGE.y;
    c.save(); c.globalAlpha *= k; c.lineCap = 'round';
    for (const [lw, col] of [[30, WHITE], [16, PLUM2]] as const) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(CHARGE.x + 118 + dx, 800 + dy); c.bezierCurveTo(960 + dx, 800 + dy, 940 + dx, 900 + dy, 1140 + dx, 880 + dy); c.stroke(); }
    c.restore();
    const dock = slap(t, this.T.b3! + 0.16, { x: CHARGE.x + dx, y: 792 + dy }, { from: 1.3, w: this.sp.dock!.w });
    put(c, this.sp.dock!, { ...dock, a: (dock.a ?? 1) * k });
    this.phone(c, 'charge', this.sp.phoneM!, 230, 430, p, -0.2, (g, x, y, w, h) => A.chatScreen(g, x, y + 18, w, h - 18, st));
  }

  private typing(c: C, t: number) {
    const T = this.T, cut = T.b3!, msg = 'On my way!';
    this.fl(c, CREAM, 'dots', t);
    const k = pr(t, cut, cut + 0.3, ease.inOutCubic);
    const t0 = T.type! + 0.1, t1 = T.keyboard! - 0.03, send = T.keyboard! + 0.06;
    const n = Math.floor(msg.length * pr(t, t0, t1, ease.linear) + 1e-6);
    const sent = pr(t, send, send + 0.16, ease.linear), reply = pr(t, send + 0.16, send + 0.34, ease.linear);
    const st = this.chatAt(t >= send ? '' : msg.slice(0, n), sent, t < send, reply);
    const r = mix(WIN_BIG, WIN_TYPE, k);
    this.window(c, r, (x, y, w, h) => A.chatScreen(c, x, y, w, h, st));
    // the phone flies over to the charger, away from the PC
    const p: Pose = { x: lerp(PHONE_L.x, CHARGE.x, k), y: lerp(PHONE_L.y, CHARGE.y, k) - 220 * Math.sin(Math.PI * k), rot: lerp(PHONE_L.rot, 0.04, k), sc: lerp(1, 0.86, k) };
    this.charger(c, t, bob(t, 8, p, 0.3), st, clamp(k * 2));
    put(c, this.sp.staysPut!, slap(t, T.type! + 0.34, bob(t, 9, { x: 768, y: 882, rot: -0.05 }, 0.5), { from: 1.4, w: 270 }));
    const kp = slap(t, cut + 0.04, bob(t, 9, { x: 470, y: 1110, rot: -0.012 }, 0.25), { from: 1.25, tilt: -0.08, w: this.sp.kbd!.w });
    put(c, this.sp.kbd!, kp);
    const lit = new Map<string, number>();
    for (let i = 0; i < msg.length; i++) {
      const ti = t0 + ((t1 - t0) * (i + 1)) / msg.length, age = t - ti;
      if (age >= 0 && age < 0.16) lit.set(msg[i]!.toUpperCase(), Math.max(lit.get(msg[i]!.toUpperCase()) ?? 0, 1 - age / 0.16));
    }
    if (t >= send - 0.04 && t < send + 0.18) lit.set('\n', 1);
    within(c, kp, () => A.keys(c, 820, 320, lit));
    this.head(c, this.sp.yourKbd!, t, T.type! - 0.04, 470, HEAD_Y, -0.022, T.b3b!);
  }

  // ------------------------------------------------------------------ 3b: drag a file over
  private drag(c: C, t: number) {
    const T = this.T, cut = T.b3b!;
    this.fl(c, CREAM, 'dots', t);
    const k = pr(t, cut, cut + 0.24, ease.inOutCubic);
    if (k < 1) {
      // the charger and the keyboard leave the way they came
      this.charger(c, t, { x: CHARGE.x + 500 * k, y: CHARGE.y, rot: 0.04, sc: 0.86 }, this.chatAt('', 1, false, 1), 1 - k);
      const kp = { x: 470 - 1100 * k, y: 1110, rot: -0.012 - 0.1 * k };
      put(c, this.sp.kbd!, kp);
      within(c, kp, () => A.keys(c, 820, 320, new Map()));
      put(c, this.sp.staysPut!, { x: 768 + 500 * k, y: 882, rot: -0.05 });
    }
    this.window(c, mix(WIN_TYPE, WIN_DRAG, k), (x, y, w, h) => A.homeScreen(c, x, y, w, h));
    const grab = T.drag! + 0.08, drop = T.files! + 0.14;
    const m = pr(t, grab, drop, ease.inOutCubic);
    const [fx, fy] = bez([172, 1090], [110, 560], [596, 760], m);
    const gone = pr(t, drop, drop + 0.14, ease.inQuad);
    if (gone < 1) put(c, this.sp.photo!, slap(t, cut + 0.02, { x: fx, y: fy, rot: -0.16 + 0.3 * m, sc: 1 - 0.8 * gone, lift: t >= grab ? 0.6 * (1 - gone) : 0, a: 1 - gone * gone }, { from: 1.2, w: 236 }));
    if (t < drop + 0.3) pointer(c, fx + 46 * (1 - gone), fy - 74 * (1 - gone), 1.7, WHITE, PLUM, t >= grab && t < drop ? 1 : 0);
    impactLines(c, t, drop, 596, 780, 150, 180, WHITE);
    this.ripple(c, 596, 760, t - drop, WHITE);
    this.head(c, this.sp.dragDrop!, t, cut + 0.03, 470, HEAD_Y, -0.03, T.b3c!);
    this.tag(c, 'saved ✓', t, drop + 0.02, 176, 768, 46, PLUM, LIME, -0.06);
  }

  // ------------------------------------------------------------------ 3c: record
  private record(c: C, t: number) {
    const T = this.T, cut = T.b3c!;
    this.fl(c, PLUM, 'dots', t);
    const k = pr(t, cut, cut + 0.24, ease.inOutCubic);
    this.window(c, mix(WIN_DRAG, WIN_REC, k), (x, y, w, h) => A.gameScreen(c, x, y, w, h, t));
    const rp = slap(t, T.record! - 0.08, bob(t, 12, { x: 510, y: HEAD_Y - 4, rot: -0.04 }, 0.4), { from: 1.3, w: this.sp.rec!.w + 180 });
    put(c, this.sp.rec!, rp);
    const blink = Math.floor(t * 4) % 2 === 0, dx = -this.sp.rec!.w / 2 - 52;
    within(c, rp, () => {
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(dx + 6, 14, 62, 0, TAU); c.fill();
      c.fillStyle = WHITE; c.beginPath(); c.arc(dx, 2, 62, 0, TAU); c.fill(); c.fillStyle = blink ? '#FF2E4D' : '#B31230'; c.beginPath(); c.arc(dx, 2, 44, 0, TAU); c.fill();
    });
    // how it is recorded: the real command
    put(c, this.sp.cmd!, slap(t, cut + 0.2, bob(t, 14, { x: 470, y: 1180, rot: 0.012 }, 0.4), { from: 1.2, w: this.sp.cmd!.w }));
    put(c, this.sp.mp4!, slap(t, T.screen! - LAND, bob(t, 13, { x: 778, y: 850, rot: 0.12 }), { from: 1.25, tilt: 0.35, w: 236 }));
    impactLines(c, t, T.screen!, 778, 850, 130, 160, LIME);
  }

  // ------------------------------------------------------------------ 4: no root, no app
  private noRoot(c: C, t: number) {
    const T = this.T;
    this.fl(c, CREAM, 'stripes', t);
    const a = slap(t, T.noroot! - LAND, bob(t, 14, { x: 470, y: 540, rot: -0.07 }, 0.5), { from: 1.3, tilt: -0.2, w: this.sp.noRootCard!.w });
    put(c, this.sp.noRootCard!, a);
    staggered(c, this.ws.noRoot!, t, T.noroot! - 0.1, a, 0.035);
    impactLines(c, t, T.noroot!, 470, 540, 380, 160, PINK);
    const b = slap(t, T.noapp! - LAND, bob(t, 15, { x: 470, y: 900, rot: 0.06 }, 0.5), { from: 1.3, tilt: 0.22, w: this.sp.noAppCard!.w });
    put(c, this.sp.noAppCard!, b);
    staggered(c, this.ws.noApp!, t, T.noapp! - 0.1, b, 0.035);
    impactLines(c, t, T.noapp!, 470, 900, 350, 160, PINK);
    this.tag(c, 'nothing left installed', t, T.noapp! - 0.04, 470, 1140, 52, PLUM, CREAM, -0.02);
  }

  // ------------------------------------------------------------------ 4b: how it works (one idea at a time), where it runs
  /** one video frame on its way: a small copy of the phone's screen */
  private videoFrame(c: C, x: number, y: number, s: number, rot: number) {
    c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
    c.fillStyle = 'rgba(0,0,0,0.3)'; rr(c, -66, -102, 150, 228, 22); c.fill();
    c.fillStyle = WHITE; rr(c, -80, -118, 160, 236, 24); c.fill();
    c.save(); rr(c, -68, -106, 136, 212, 14); c.clip();
    A.chatScreen(c, -68, -106, 136, 212, this.chatAt());
    c.restore(); c.restore();
  }

  private how(c: C, t: number) {
    const T = this.T, t0 = T.b45!;
    this.fl(c, PLUM, 'grid', t);
    const ph = bob(t, 16, { x: 208, y: 610, rot: -0.03 }, 0.5);
    const mon = bob(t, 17, { x: 610, y: 1010 }, 0.25);
    const win = { x: 670, y: 1002 };
    const sweep = pr(t, t0 + 0.2, t0 + 0.8, ease.linear);
    this.phone(c, 'how', this.sp.phoneHow!, 230, 450, slap(t, t0, ph, { from: 1.3, w: 260 }), 0.3, (g, x, y, w, h) => {
      A.chatScreen(g, x, y + 20, w, h - 20, this.chatAt());
      // the helper the phone runs while you mirror it (it is not installed)
      const by = y + h * 0.66, s = 1 + 0.04 * Math.sin((t - t0) * 7);
      g.save(); g.translate(x + w / 2, by); g.scale(s, s);
      g.fillStyle = LIME; rr(g, -w * 0.44, -50, w * 0.88, 100, 30); g.fill();
      text(g, 'temporary', 0, -8, 30, HEAVY, PLUM, 'center');
      text(g, 'helper', 0, 30, 30, HEAVY, PLUM, 'center');
      g.restore();
    }, sweep < 1 ? sweep : -1);
    const m = slap(t, t0 + 0.04, mon, { from: 1.2, w: this.sp.monHow!.w });
    yawed(c, 'mon', 290, 270, m.x, m.y, -0.24, (g) => {
      const q: Pose = { x: 0, y: 0, sc: m.sc, rot: m.rot, a: m.a, lift: m.lift };
      put(g, this.sp.monHow!, q);
      within(g, q, () => {
        A.desktop(g, A.monitorScreen(540, 360), t);
        A.pcWindow(g, 10, -156, 170, 306, '', (x, y, w, h) => A.chatScreen(g, x, y, w, h, this.chatAt()), 30);
      });
    });
    // the screen streams to the PC as video frames
    const p0: [number, number] = [330, 560], p1: [number, number] = [820, 360], p2: [number, number] = [win.x, win.y];
    const dim = pr(t, T.windows! - 0.2, T.windows! - 0.02);
    if (t < T.windows! - 0.02) {
      c.save(); c.setLineDash([3, 22]); c.lineCap = 'round'; c.lineWidth = 10; c.strokeStyle = 'rgba(183,245,0,0.8)';
      c.beginPath(); c.moveTo(...p0); c.quadraticCurveTo(...p1, ...p2); c.stroke(); c.restore();
    }
    for (let i = 0; i < 6; i++) {
      const born = t0 - 0.35 + i * 0.5, k = (t - born) / 1.1;
      if (k < 0 || k > 1) continue;
      const [px, py] = bez(p0, p1, p2, ease.inOutQuad(k));
      c.save(); c.globalAlpha = clamp(k / 0.1) * clamp((1 - k) / 0.12);
      this.videoFrame(c, px, py, lerp(0.95, 0.72, k), 0.22 * Math.sin(k * 4 + i));
      c.restore();
    }
    // then a click travels back to the phone
    const click = T.it4! - 0.42, back = clamp((t - click - 0.04) / 0.45);
    if (t >= click - 0.3) {
      const g = pr(t, click - 0.3, click, ease.inOutCubic);
      this.ripple(c, win.x, win.y + 80, t - click, PINK);
      pointer(c, lerp(840, win.x, g), lerp(1180, win.y + 80, g), 1.5, WHITE, PLUM, t >= click - 0.03 && t < click + 0.12 ? 1 : 0);
    }
    if (back > 0 && back < 1) {
      const [px, py] = bez([win.x, win.y + 80], [180, 1240], [208, 800], ease.inOutQuad(back));
      c.fillStyle = WHITE; c.beginPath(); c.arc(px, py, 36, 0, TAU); c.fill();
      c.fillStyle = PINK; c.beginPath(); c.arc(px, py, 25, 0, TAU); c.fill();
    }
    this.ripple(c, 208, 794, t - click - 0.5, PINK);
    this.tag(c, 'screen → video', t, t0 + 0.16, 660, 362, 46, LIME, PLUM, 0.04);
    this.tag(c, 'taps go back', t, click + 0.02, 262, 1100, 46, PINK, WHITE, -0.05);
    // then the diagram and its tags go, leaving only the systems on the plain grid
    if (dim > 0) { c.save(); c.globalAlpha *= dim; this.fl(c, PLUM, 'grid', t); c.restore(); }
    this.hideTag = dim >= 0.99;
    this.head(c, this.sp.howTitle!, t, t0 + 0.01, 470, HEAD_Y, -0.02, T.windows! - 0.2);
    this.head(c, this.sp.runsOn!, t, T.windows! - 0.24, 470, HEAD_Y, 0.02, T.b5!);
    const chips: [string, number, number, number][] = [['win', T.windows!, 600, -0.035], ['mac', T.mac!, 780, 0.025], ['linux', T.linux!, 960, -0.02]];
    for (const [id, at, y, rot] of chips) {
      put(c, this.sp[id]!, slap(t, at - LAND, bob(t, y / 100, { x: 470, y, rot }, 0.5), { from: 1.4, w: this.sp[id]!.w }));
      impactLines(c, t, at, 470, y, 270, 80, WHITE);
    }
  }

  // ------------------------------------------------------------------ 5: the name
  private name(c: C, t: number) {
    const T = this.T;
    this.fl(c, CREAM, 'dots', t);
    this.burst(c, 470, 700, t, PINK, 1.3);
    // a lime splash behind the name
    const d = pr(t, T.b5!, T.b5! + 0.3, ease.outBack);
    c.fillStyle = LIME; c.beginPath(); c.arc(470, 710, 340 * d, 0, TAU); c.fill();
    this.head(c, this.sp.called!, t, T.its5! - 0.1, 470, 296, -0.025);
    // a question mark waits where the name lands
    if (t < T.scrcpy! - 0.1) put(c, this.sp.what!, slap(t, T.b5!, bob(t, 22, { x: 470, y: 700, rot: 0.1 * Math.sin((t - T.b5!) * 9) }, 1.2), { from: 1.3, w: 330 }));
    confetti(c, t, T.scrcpy!, 470, 700, 3, 34);
    staggered(c, this.ws.scrcpy!, t, T.scrcpy! - 0.1, bob(t, 23, { x: 470, y: 700, rot: -0.035 }, 0.6), 0.04);
    impactLines(c, t, T.scrcpy! + 0.1, 470, 700, 410, 150, PLUM);
    put(c, this.sp.sayIt!, slap(t, T.scrcpy! + 0.42 - LAND, bob(t, 24, { x: 470, y: 1010, rot: 0.025 }, 0.5), { from: 1.3, w: this.sp.sayIt!.w }));
  }

  // ------------------------------------------------------------------ 6: proof
  /** the repository page, recreated: text and shapes only */
  private ghFace(c: C) {
    const w = 820, h = 960, x = -w / 2, y = -h / 2;
    c.fillStyle = WHITE; c.fillRect(x, y, w, h);
    c.fillStyle = '#F2EFF7'; c.fillRect(x, y, w, 118);
    [PINK, SUN, LIME].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x + 42 + i * 34, y + 60, 11, 0, TAU); c.fill(); });
    c.fillStyle = WHITE; rr(c, x + 150, y + 30, w - 180, 62, 31); c.fill();
    text(c, 'github.com/Genymobile/scrcpy', x + 150 + (w - 180) / 2, y + 71, 31, MONO, PLUM, 'center');
    text(c, 'Genymobile / scrcpy', x + 44, y + 200, 56, HEAVY, '#1F4FD1');
    const pw = widthOf(c, 'Public', 30, BOLD) + 34, px = x + 44 + widthOf(c, 'Genymobile / scrcpy', 56, HEAVY) + 24;
    c.strokeStyle = ASH; c.lineWidth = 3; rr(c, px, y + 162, pw, 48, 24); c.stroke();
    text(c, 'Public', px + pw / 2, y + 196, 30, BOLD, GREY, 'center');
    text(c, 'Display and control your Android device', x + 44, y + 266, 34, MED, PLUM2);
    c.fillStyle = '#E8E3EF'; c.fillRect(x + 44, y + 300, w - 88, 4);
    c.fillRect(x + 44, y + 596, w - 88, 4);
    c.fillRect(x + 44, y + 752, w - 88, 4);
    text(c, 'GitHub stars, 23 Dec 2026', 0, y + 552, 40, BOLD, GREY, 'center');
    A.scales(c, x + 100, y + 672, 76, PLUM);
    text(c, 'Apache-2.0 license', x + 172, y + 694, 58, HEAVY, PLUM);
    // release
    c.fillStyle = PLUM; c.beginPath(); c.moveTo(x + 68, y + 810); c.lineTo(x + 108, y + 810); c.lineTo(x + 138, y + 840); c.lineTo(x + 108, y + 870); c.lineTo(x + 68, y + 870); c.closePath(); c.fill();
    c.fillStyle = WHITE; c.beginPath(); c.arc(x + 86, y + 840, 9, 0, TAU); c.fill();
    text(c, 'v5.2, released 22 Dec 2026', x + 172, y + 856, 42, HEAVY, PLUM);
    text(c, 'free and open source', x + 172, y + 912, 32, MED, GREY);
  }

  /** the real count only (no count-up: every digit on screen is the true figure), punched on the spoken "158,000" */
  private bigStars(c: C, t: number) {
    const T = this.T, at = T.stars158! - 0.04;
    const s = thousands(STARS), size = 126, w = widthOf(c, s, size, WIDE), sw = 92, gap = 20;
    const x = -(w + sw + gap) / 2, y = -960 / 2 + 432;
    const sc = 1 + 0.1 * Math.sin(Math.PI * clamp((t - at) / 0.26));
    c.save(); c.translate(0, y); c.scale(sc, sc); c.translate(0, -y);
    // the star spins once more while the number is read
    const spin = pr(t, at + 0.72, at + 1.22, ease.inOutCubic);
    c.save(); c.translate(x + sw / 2, y); c.rotate(spin * TAU * 0.4); const ss = 1 + 0.3 * Math.sin(Math.PI * spin); c.scale(ss, ss);
    c.fillStyle = SUN; c.strokeStyle = PLUM; c.lineWidth = 7; c.lineJoin = 'round';
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 22 : 52; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); c.restore();
    text(c, s, x + sw + gap, y + 48, size, WIDE, PLUM);
    c.restore();
    impactLines(c, t, at + 0.1, 0, y, (w + sw + gap) * 0.43, 70, PINK);
  }

  private repo(c: C, t: number, p: Pose) {
    const T = this.T;
    put(c, this.sp.ghCard!, p);
    within(c, p, () => {
      this.bigStars(c, t);
      // the licence row, from the scales to the end of the words
      const l = -410 + 30, r = -410 + 172 + widthOf(c, 'Apache-2.0 license', 58, HEAVY);
      A.ring(c, (l + r) / 2, -480 + 674, (r - l) / 2 + 22, 86, pr(t, T.github5!, T.github5! + 0.34, ease.inOutCubic), PINK, 13);
    });
  }

  private proof(c: C, t: number) {
    const T = this.T, cut = T.b6!;
    this.fl(c, CREAM, 'plus', t);
    const p = bob(t, 26, { x: 478, y: 752, rot: -0.012 }, 0.35);
    // the page flips in, then pushes in on the star count while it is read
    const flip = pr(t, cut, cut + 0.36, (x) => ease.outBack(x, 1.1));
    const z = lerp(0.97, 1.04, pr(t, T.stars158!, T.b6b! - 0.05, ease.inOutQuad));
    if (flip < 1) yawed(c, 'page', 430, 500, p.x, p.y, 1.25 * (1 - flip), (g) => this.repo(g, t, { x: 0, y: 0, rot: p.rot, sc: z }));
    else {
      c.save(); c.translate(470, 704); c.scale(z, z); c.translate(-470, -704);
      this.repo(c, t, p);
      c.restore();
    }
  }

  private starred(c: C, t: number) {
    const T = this.T, cut = T.b6b!;
    this.fl(c, CREAM, 'plus', t);
    const d = pr(t, cut, cut + 0.3, ease.outBack);
    this.burst(c, 470, 305, t, PINK, 1.2);
    c.fillStyle = LIME; c.beginPath(); c.arc(470, 305, 228 * d, 0, TAU); c.fill();
    const k = pr(t, cut, cut + 0.2, ease.inOutCubic);
    confetti(c, t, T.stars!, 470, 305, 7, 40);
    // from where the push left it (scale 1.04 around the count), down and smaller under the badge
    this.repo(c, t, bob(t, 26, { x: lerp(470 + 8 * 1.04, 470, k), y: lerp(704 + 48 * 1.04, 874, k), rot: -0.012, sc: lerp(1.04, 0.79, k) }, 0.35));
    put(c, this.sp.star!, slap(t, T.stars! + 0.02, bob(t, 27, { x: 470, y: 305, rot: 0.14 }, 0.8), { from: 1.22, tilt: 0.5, w: 396 }));
  }

  // ------------------------------------------------------------------ 7: set it up
  private usb(c: C, t: number) {
    const T = this.T, cut = T.b7!;
    this.fl(c, PLUM, 'dots', t);
    const on = pr(t, T.debugging! - 0.02, T.debugging! + 0.16, ease.inOutCubic);
    const p = slap(t, cut, bob(t, 28, { x: 470, y: 728, rot: 0.01 }, 0.35), { from: 1.18, tilt: -0.05, w: this.sp.settings!.w });
    put(c, this.sp.settings!, p);
    within(c, p, () => {
      text(c, '‹  Developer options', -356, -202, 52, HEAVY, PLUM);
      // the hint: how the menu gets there
      c.fillStyle = '#F1ECF8'; rr(c, -368, -140, 736, 150, 30); c.fill();
      text(c, 'About phone:', 0, -80, 48, HEAVY, PLUM, 'center');
      text(c, 'tap Build number 7×', 0, -18, 48, HEAVY, PLUM, 'center');
      c.fillStyle = '#E8E3EF'; c.fillRect(-368, 36, 736, 4);
      text(c, 'USB', -356, 130, 76, HEAVY, PLUM);
      text(c, 'debugging', -356, 212, 76, HEAVY, PLUM);
      const tx = 116, ty = 96, tw = 248, th = 136;
      c.fillStyle = on > 0.5 ? '#35C759' : '#CFC8DB'; rr(c, tx, ty, tw, th, th / 2); c.fill();
      const kx = lerp(tx + th / 2, tx + tw - th / 2, on);
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.arc(kx + 3, ty + th / 2 + 7, th / 2 - 12, 0, TAU); c.fill();
      c.fillStyle = WHITE; c.beginPath(); c.arc(kx, ty + th / 2, th / 2 - 12, 0, TAU); c.fill();
      text(c, on > 0.5 ? 'ON' : 'OFF', tx + tw / 2, ty + th + 40, 40, HEAVY, on > 0.5 ? '#1F9D45' : ASH, 'center');
      const tap = T.debugging! - 0.04;
      this.ripple(c, tx + th / 2 + 10, ty + th / 2, t - tap, PINK);
      const k = pr(t, cut + 0.1, tap, ease.inOutCubic), away = pr(t, tap + 0.14, tap + 0.45, ease.inOutCubic);
      pointer(c, lerp(330, tx + th / 2 + 24, k) + 110 * away, lerp(320, ty + th / 2 + 8, k) - 150 * away, 1.7, WHITE, PLUM, t >= tap && t < tap + 0.12 ? 1 : 0);
    });
    put(c, this.sp.step1!, slap(t, cut + 0.03, bob(t, 29, { x: 118, y: HEAD_Y, rot: -0.1 }, 0.5), { from: 1.4, w: 150 }));
    this.head(c, this.sp.usbTitle!, t, cut + 0.01, 550, HEAD_Y, -0.02, T.b7b!, 4, 1.06);
    this.tag(c, 'turn it on', t, T.debugging! - 0.02, 470, 1160, 62, LIME, PLUM, -0.03);
  }

  private officialOnly(c: C, t: number) {
    const T = this.T, cut = T.b7b!;
    this.fl(c, PLUM, 'stripes', t);
    put(c, this.sp.step2!, slap(t, cut + 0.03, bob(t, 33, { x: 118, y: HEAD_Y + 10, rot: -0.1 }, 0.5), { from: 1.4, w: 150 }));
    this.head(c, this.sp.officialT!, t, cut + 0.01, 550, HEAD_Y + 10, -0.02, T.b7c!, 30, 1.06);
    const u = slap(t, cut + 0.14, bob(t, 31, { x: 470, y: 530, rot: 0.015 }, 0.5), { from: 1.2, w: this.sp.url!.w });
    put(c, this.sp.url!, u);
    // a marker line under the real address
    const mk = pr(t, cut + 0.5, cut + 0.9, ease.inOutCubic);
    if (mk > 0) within(c, u, () => { c.strokeStyle = PINK; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(-270, 40); c.quadraticCurveTo(-270 + 310 * mk, 58, -270 + 620 * mk, 40); c.stroke(); });
    this.tag(c, 'the project warns:', t, cut + 0.12, 470, 700, 48, LIME, PLUM, -0.02);
    this.tag(c, 'fake sites use its name', t, cut + 0.2, 470, 806, 56, CREAM, PLUM, 0.015);
    const f = slap(t, T.official! - LAND, bob(t, 32, { x: 462, y: 1026, rot: -0.04 }, 0.5), { from: 1.25, w: this.sp.fake!.w });
    put(c, this.sp.fake!, f);
    // the red cross on the random sites
    const x = pr(t, T.github6!, T.github6! + 0.18, ease.linear);
    if (x > 0) within(c, f, () => {
      c.translate(352, -30); const s = ease.outBack(x); c.scale(s * 0.9, s * 0.9);
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(4, 8, 56, 0, TAU); c.fill();
      c.fillStyle = WHITE; c.beginPath(); c.arc(0, 0, 58, 0, TAU); c.fill();
      c.fillStyle = '#E4002B'; c.beginPath(); c.arc(0, 0, 46, 0, TAU); c.fill();
      c.strokeStyle = WHITE; c.lineWidth = 14; c.lineCap = 'round'; c.beginPath(); c.moveTo(-18, -18); c.lineTo(18, 18); c.moveTo(18, -18); c.lineTo(-18, 18); c.stroke();
    });
  }

  private run(c: C, t: number) {
    const T = this.T, cut = T.b7c!;
    this.fl(c, PLUM, 'dots', t);
    const ph = bob(t, 34, { x: 262, y: 704 }, 0.3);
    // plug in, run scrcpy; the first time the phone then asks "Allow USB debugging?" (scrcpy reports "unauthorized"), tap
    // Allow, run it again: only then the window opens (F17, F39)
    const tap = T.dTap!, open = T.dOpen!, dlg = T.dDlg!;
    const plugK = pr(t, cut, T.dPlug!, ease.linear);
    // the cable pushes up into the port from just below (it stays clear of the captions)
    const px = lerp(ph.x - 100, ph.x, ease.outCubic(plugK)), py = lerp(ph.y + 412, ph.y + 302, ease.outCubic(plugK));
    c.save(); c.lineCap = 'round';
    for (const [lw, col] of [[42, WHITE], [24, PLUM2]] as const) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(px, py + 80); c.bezierCurveTo(px, py + 230, px - 170, py + 150, -80, py + 230); c.stroke(); }
    c.restore();
    const dim = 0.55 * pr(t, dlg, dlg + 0.1, ease.linear) * (1 - pr(t, tap + 0.1, tap + 0.22, ease.linear));
    put(c, this.sp.phoneRun!, ph);
    within(c, ph, () => A.screen(c, A.screenBox(300, 580), (x, y, w, h) => {
      A.homeScreen(c, x, y, w, h);
      if (dim > 0) { c.fillStyle = `rgba(10,6,16,${dim})`; c.fillRect(x, y, w, h); }
    }));
    c.save(); c.fillStyle = WHITE; rr(c, px - 40, py - 2, 80, 90, 18); c.fill(); c.fillStyle = PLUM2; rr(c, px - 32, py + 6, 64, 74, 14); c.fill(); c.fillStyle = ASH; c.fillRect(px - 20, py - 14, 40, 18); c.restore();
    if (plugK >= 1) impactLines(c, t, T.dPlug!, ph.x, ph.y + 300, 60, 26, PINK);
    // the terminal: the command, the first-time answer, the second run
    const term = slap(t, cut, bob(t, 35, { x: 650, y: 1146, rot: 0.02 }, 0.4), { from: 1.2, w: this.sp.term!.w });
    put(c, this.sp.term!, term);
    within(c, term, () => {
      const tq = Math.round(t * 30) / 30, cmd = 'scrcpy', n = Math.floor(cmd.length * pr(tq, T.dType!, T.dEnter! - 0.03, ease.linear) + 1e-6);
      const line = (s: string, y: number, col: string) => text(c, s, -200, y, 46, MONO, col);
      line('$ ' + cmd.slice(0, n), -14, CREAM);
      if (t >= T.dEnter!) text(c, '↵', 150, -10, 54, HEAVY, LIME, 'center');
      else if (Math.floor(t * 4) % 2 === 0) { c.fillStyle = LIME; c.fillRect(-200 + widthOf(c, '$ ' + cmd.slice(0, n), 46, MONO) + 6, -50, 22, 42); }
      if (t >= dlg) line('unauthorized', 40, PINK);
      if (t >= T.dRerun!) { line('$ scrcpy', 94, CREAM); text(c, '↵', 150, 98, 54, HEAVY, LIME, 'center'); }
    });
    // the window opens, after Allow and the second run
    const wk = pr(t, open, open + 0.15, ease.linear);
    if (wk > 0) {
      const s = ease.outBack(wk);
      c.save(); c.translate(652, 575); c.scale(0.3 + 0.7 * s, 0.3 + 0.7 * s); c.globalAlpha = clamp(wk * 3);
      A.pcWindow(c, -150, -225, 300, 450, 'Android phone', (x, y, w, h) => A.homeScreen(c, x, y, w, h), 46);
      c.restore();
      impactLines(c, t, open + 0.08, 652, 575, 175, 260, PINK);
    }
    // the permission prompt, lifted off the phone so it can be read
    const away = pr(t, tap + 0.08, tap + 0.17, ease.inQuad);
    if (t >= dlg && away < 1) {
      const p = slap(t, dlg, bob(t, 43, { x: 300, y: 702, rot: -0.02 }, 0.3), { from: 1.2, w: this.sp.allowCard!.w });
      const prompt: Pose = { ...p, sc: (p.sc ?? 1) * (1 - 0.25 * away), a: (p.a ?? 1) * (1 - away) };
      put(c, this.sp.allowCard!, prompt);
      within(c, prompt, () => {
        const press = t >= tap && t < tap + 0.14 ? 1 : 0;
        if (t >= tap) {
          c.fillStyle = '#86B800'; rr(c, 20 + 4 * press, 72 + 3 * press, 170 - 8 * press, 84 - 6 * press, 40); c.fill();
          text(c, 'Allow', 105, 129, 46, HEAVY, PLUM, 'center');
          this.ripple(c, 105, 114, t - tap, PINK);
        }
        // a finger touch moving onto Allow
        if (t >= tap - 0.36) {
          const k = pr(t, tap - 0.36, tap - 0.03, ease.inOutCubic), fx = lerp(184, 118, k), fy = lerp(182, 122, k), r = 36 - 7 * press;
          c.fillStyle = 'rgba(20,16,25,0.16)'; c.beginPath(); c.arc(fx + 5, fy + 9, r, 0, TAU); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.arc(fx, fy, r, 0, TAU); c.fill();
          c.strokeStyle = PINK; c.lineWidth = 7; c.beginPath(); c.arc(fx, fy, r - 4, 0, TAU); c.stroke();
        }
      });
    }
    // "first time: tap Allow" comes with the prompt and points at the button; it sits below where the window opens
    if (t >= dlg + 0.2 && t < tap + 0.08) {
      c.save(); c.strokeStyle = LIME; c.lineWidth = 12; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(590, 834); c.quadraticCurveTo(560, 780, 500, 812); c.stroke();
      c.beginPath(); c.moveTo(513, 787); c.lineTo(500, 812); c.lineTo(529, 815); c.stroke();
      c.restore();
    }
    put(c, this.sp.firstTime!, slap(t, dlg + 2 / 30, bob(t, 44, { x: 704, y: 878, rot: -0.04 }, 0.4), { from: 1.3, w: this.sp.firstTime!.w }));
    put(c, this.sp.tapAllow!, slap(t, dlg + 3 / 30, bob(t, 45, { x: 712, y: 966, rot: 0.03 }, 0.4), { from: 1.3, w: this.sp.tapAllow!.w }));
    put(c, this.sp.step3!, slap(t, cut, bob(t, 36, { x: 118, y: HEAD_Y, rot: -0.1 }, 0.5), { from: 1.4, w: 150 }));
    this.head(c, this.sp.plugTitle!, t, cut, 550, HEAD_Y, -0.02, T.b8!, 4, 1.06);
  }

  // ------------------------------------------------------------------ 8: the catch
  private catchCard(c: C, t: number) {
    const T = this.T;
    this.fl(c, HOT, 'plus', t);
    // the warning shakes once more so the hold never goes still
    const w = clamp((t - T.only! - 0.72) / 0.45), wob = 0.14 * Math.sin(w * TAU * 2) * (1 - w);
    put(c, this.sp.warn!, slap(t, T.the! - 0.08, bob(t, 37, { x: 470, y: 420, rot: -0.03 + wob }, 0.6), { from: 1.6, tilt: -0.25, w: this.sp.warn!.w }));
    // ANDROID ONLY first, then the one thing to watch out for (the title stays on top while the card drops in)
    const a = slap(t, T.only! - LAND, bob(t, 39, { x: 470, y: 920, rot: 0.02 }, 0.5), { from: 1.12, tilt: 0.14, w: this.sp.andCard!.w });
    put(c, this.sp.andCard!, a);
    staggered(c, this.ws.android!, t, T.only! - LAND + 0.06, a, 0.028);
    impactLines(c, t, T.only!, 470, 920, 420, 126, WHITE);
    this.head(c, this.sp.theCatch!, t, T.catch! - LAND, 470, 712, -0.03, 99, 38);
    this.tag(c, 'only allow your own PC', t, T.catch! + 0.35, 470, 1160, 58, PLUM, CREAM, -0.015);
  }

  // ------------------------------------------------------------------ 9: the question, the subscribe card
  private question(c: C, t: number) {
    const T = this.T, cut = T.b9!;
    this.fl(c, PINK, 'dots', t);
    this.burst(c, 470, 520, t, WHITE, 1);
    const p = bob(t, 40, { x: 470, y: 505, rot: -0.02 }, 0.45);
    const face = (g: C, q: Pose) => {
      put(g, this.sp.qCard!, q);
      within(g, q, () => {
        const rows: [string, number][][] = [[['WHAT', T.what!], ['WOULD', T.would!]], [['YOU', T.you!], ['USE', T.use!], ['IT', T.it8!]], [['FOR?', T.for!]]];
        rows.forEach((row, j) => {
          const gap = 30, full = (size: number) => row.reduce((a, [s]) => a + widthOf(g, s, size, WIDE), gap * (row.length - 1));
          const base = j === 2 ? 188 : 112, size = base * Math.min(1, 730 / full(base));
          const ws = row.map(([s]) => widthOf(g, s, size, WIDE));
          let x = -full(size) / 2;
          const y = [-106, 34, 224][j]!;
          row.forEach(([s, ts], i) => {
            const k = pr(Math.round(t * 30) / 30, ts - 0.05, ts + 0.14, ease.linear), sc = k > 0 && k < 1 ? 1 + 0.06 * Math.sin(Math.PI * k) : 1;
            g.save(); g.translate(x + ws[i]! / 2, y - size * 0.36); g.scale(sc, sc); g.translate(-(x + ws[i]! / 2), -(y - size * 0.36));
            text(g, s, x, y, size, WIDE, k <= 0 ? '#DCD5E8' : j === 2 ? PINK : PLUM);
            g.restore();
            x += ws[i]! + gap;
          });
        });
      });
    };
    const flip = pr(t, cut, cut + 0.34, (x) => ease.outBack(x, 1.1));
    if (flip < 1) yawed(c, 'card', 430, 290, p.x, p.y, -1.2 * (1 - flip), (g) => face(g, { x: 0, y: 0, rot: p.rot }));
    else face(c, p);
    put(c, this.sp.chip1!, slap(t, T.use!, bob(t, 41, { x: 352, y: 888, rot: -0.05 }, 0.9), { from: 1.35, w: this.sp.chip1!.w }));
    put(c, this.sp.chip2!, slap(t, T.for! + 0.14, bob(t, 42, { x: 590, y: 1006, rot: 0.05 }, 0.9), { from: 1.35, w: this.sp.chip2!.w }));
    subscribe(c, t, T.you!, 99, { x: 470, y: 1180, s: 0.92 });
  }

  // ------------------------------------------------------------------ the edit
  private index(t: number) {
    let i = 0;
    this.beats.forEach((b, j) => { if (t >= b.at) i = j; });
    return i;
  }

  /** one beat, seen by a camera that pushes in on even beats and pulls out on odd ones (so it never jumps at a cut) */
  private scene(c: C, i: number, t: number) {
    const b = this.beats[i]!, end = this.beats[i + 1]?.at ?? this.dur;
    const e = 0.5 - 0.5 * Math.cos(Math.PI * clamp((t - b.at) / (end - b.at)));
    const s = 1 + (b.amp ?? 0.045) * ((b.push ?? i % 2 === 0) ? e : 1 - e);
    this.fz = 1.06 - (s - 1);
    this.hideTag = false;
    c.save(); c.translate(470, 760); c.scale(s, s); c.translate(-470, -760);
    b.draw(c, t);
    c.restore();
    if (b.tag && !this.noFlood && !this.hideTag) A.illus(c);
  }

  /** the old stickers again, for the faint print on the back of a peeling flap (no flood) */
  private ghost(c: C, i: number, t: number) {
    this.noFlood = true;
    this.scene(c, i, t);
    this.noFlood = false;
  }

  private captions(c: C, t: number) {
    // captions step on whole frames, so a word that lights up mid-frame never ghosts
    t = Math.round(t * 30) / 30;
    if (t >= this.T.b9!) return; // the question card already shows the words
    drawCaps(c, this.chunks, t, { cx: CAP_X, y: CAP_Y, rise: 22, before: (_c, _b, chunk) => { this.cur = chunk; }, word: (ctx, d) => this.word(ctx, d, this.beats[this.index(t)]!.pill) });
  }

  private word(c: C, d: WordDraw, pill: [string, string]) {
    const w = this.cur!.words[d.index]!;
    const said = d.state !== 'future', isKey = said && KEYS[w.line]!.includes(w.index);
    const pop = d.state === 'on' ? 1 + 0.14 * Math.pow(1 - clamp(d.age / 0.18), 2) : 1;
    const mx = d.x + d.w / 2, my = d.y - d.size * 0.34;
    c.save();
    c.globalAlpha = d.a;
    c.translate(mx, my); c.scale(pop, pop); if (isKey) c.rotate(-0.03); c.translate(-mx, -my);
    c.font = font(HEAVY, d.size); c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    if (isKey) {
      const px = d.x - 13, py = d.y - d.size * 0.86, pw = d.w + 26, ph = d.size * 1.13;
      c.fillStyle = 'rgba(20,16,25,0.34)'; rr(c, px - 1, py + 6, pw + 16, ph + 16, 28); c.fill();
      c.fillStyle = WHITE; rr(c, px - 8, py - 8, pw + 16, ph + 16, 30); c.fill();
      c.fillStyle = pill[0]; rr(c, px, py, pw, ph, 22); c.fill();
      c.fillStyle = pill[1]; c.fillText(d.s, d.x, d.y);
    } else {
      c.strokeStyle = 'rgba(20,16,25,0.35)'; c.lineWidth = d.size * 0.2; c.strokeText(d.s, d.x + 4, d.y + 8);
      c.strokeStyle = PLUM; c.lineWidth = d.size * 0.2; c.strokeText(d.s, d.x, d.y);
      c.fillStyle = said ? WHITE : '#CFC6DD'; c.fillText(d.s, d.x, d.y);
    }
    c.restore();
  }

  override draw(c: C, f: Frame) {
    const t = f.t, T = this.T;
    this.base = c.getTransform();
    if (t < T.loopa!) {
      if (t >= T.peel1a! && t < T.peel1b!) {
        peel(c, (t - T.peel1a!) / (T.peel1b! - T.peel1a!), () => this.scene(c, 0, t), () => this.scene(c, 1, t), [W, 0], [0, H], () => this.ghost(c, 0, t));
      } else this.scene(c, this.index(t), t);
      this.captions(c, t);
      return;
    }
    // the first picture peels back on over the question: its clock runs up to 0 (frame by frame, so the buzz stays crisp
    // and the last frame is exactly frame 0)
    const t0 = Math.min(0, Math.round(t * 30) / 30 - this.last);
    const q = this.beats.length - 1;
    peel(c, (t - T.loopa!) / (T.loopb! - T.loopa!), () => this.scene(c, q, t), () => this.scene(c, 0, t0), [0, H], [W, 0], () => this.ghost(c, q, t));
  }

  private fastAt(t: number) { return this.fast.some(([a, b]) => t >= a && t <= b); }

  /** outside the fast stretches every sub-frame of a frame is the same picture: draw it once and reuse it */
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer: r, comp } = this.ctx;
    const fast = this.fastAt(f.t);
    const k = Math.round(f.t * 30);
    const t = fast ? f.t : k / 30;
    if (!this.frameRT) this.frameRT = makeRT(W, H);
    if (fast || this.frameKey !== k) {
      const dst = fast ? out : this.frameRT;
      clearRT(r, dst, LIN.ink);
      const U = this.ui; U.clear();
      this.draw(U.ctx, { ...f, t });
      comp.draw(r, U.upload(), dst);
      if (!fast) this.frameKey = k;
    }
    if (!fast) comp.draw(r, this.frameRT.texture, out, { mode: 'replace', opacity: 1, premult: false });
    return { hud: 0, ...this.post({ ...f, t }) };
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, T = this.T;
    const hit = (at: number, amp: number, hl = 0.07) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    let zoom = 1;
    for (const at of [T.b4!, T.b45!, T.b5!, T.b7!, T.b7b!, T.b7c!, T.b8!, T.b9!]) if (at < T.loopa!) zoom += hit(at, 0.018);
    zoom += hit(T.noroot!, 0.028) + hit(T.noapp!, 0.028) + hit(T.scrcpy! + 0.1, 0.03) + hit(T.only!, 0.032);
    const s = hit(T.noroot!, 14, 0.06) + hit(T.noapp!, 14, 0.06) + hit(T.scrcpy! + 0.1, 10, 0.06) + hit(T.the! + 0.08, 18, 0.07) + hit(T.only!, 16, 0.07);
    return { bloom: 0, halation: 0, ca: 0, grain: 0.012, vignette: 0.14, zoom, shake: [s * Math.sin(t * 91), s * Math.cos(t * 77)] };
  }
}
