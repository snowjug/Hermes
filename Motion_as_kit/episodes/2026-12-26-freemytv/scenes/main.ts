// Free My TV video (theme `primetime`), FORMAT T: the same TV before (a stock Google TV home with sponsored content, ILLUSTRATION)
// and after (Free My TV's home), in a night living room. One continuous plate; a pure function of time.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H, SCALE } from '@engine/gl';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { Stage, CpuLayer } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { font, measure } from '@engine/type';
import * as S from '@ep/screens';
import { makeRoom, TVH, TVW, TVY, type Cam, type Room } from '@ep/room';

type C = CanvasRenderingContext2D;
const nk = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Shot extends Cam { t: number; dur: number; fn?: (x: number) => number }
interface Screen { col: string; k: number; lamp: number; sky: number }

export default class TVMain extends Stage {
  private room!: Room;
  private main!: CpuLayer;
  private alt!: CpuLayer;
  private A: Record<string, number> = {};
  private shots: Shot[] = [];
  private fast: [number, number][] = [];
  private chunks: CapChunk[] = [];
  private cacheRT!: THREE.WebGLRenderTarget;
  private ms!: THREE.WebGLRenderTarget;
  private cacheKey = -1;
  private painted = -1;
  private state: Screen = { col: '#ffd27a', k: 0, lamp: 1, sky: 0.2 };
  private slides: number[] = [];

  private wd(line: number, word: string, nth = 0) {
    const ws = this.ctx.lyrics.lines[line]!.words.filter((w) => nk(w.w) === nk(word));
    if (!ws[nth]) throw new Error(`no word '${word}' #${nth} in line ${line}: ${this.ctx.lyrics.lines[line]!.words.map((w) => w.w).join(' ')}`);
    return ws[nth]!.start;
  }

  build() {
    const L = this.ctx.lyrics.lines;
    const s = (i: number) => L[i]!.start;
    const e = (i: number) => L[i]!.end;
    const w = (i: number, q: string, n = 0) => this.wd(i, q, n);
    const A = this.A;
    Object.assign(A, {
      paid: w(0, 'paid'), tv0: w(0, 'TV'), ad: w(0, 'ad'), above: w(0, 'above'), apps0: w(0, 'apps'),
      banner: w(1, 'banner'), picks: w(1, 'picks'), apps: w(1, 'apps'), pushed: w(1, 'pushed'), down: w(1, 'down'),
      helpAt: s(2), says: w(2, 'says'), sponsored: w(2, 'sponsored'), content: w(2, 'content'),
      now: s(3), watch: w(3, 'watch'), same: w(3, 'same'), tv3: w(3, 'TV'),
      noBanner: s(4), banner4: w(4, 'banner'), rows: w(4, 'rows'), apps4: w(4, 'apps'), shelf: w(4, 'shelf'),
      nameAt: s(5), free5: w(5, 'free'), open5: w(5, 'open-source'), k7: w(5, '7,000'), stars: w(5, 'stars'),
      trickAt: s(6), trick: w(6, 'trick'), block: w(6, 'block'), switches: w(6, 'switches'), shows: w(6, 'shows'),
      emptyAt: s(7), trending: w(7, 'Trending'), only: w(7, 'only'), already: w(7, 'already'),
      pressDown: s(8), down2: w(8, 'down'),
      sunsetAt: s(9), sunset: w(9, 'sunset'),
      setupAt: s(10), android: w(10, 'Android'), ten: w(10, 'ten'),
      one: s(11), usb: w(11, 'USB'),
      two: s(12), install: w(12, 'install'), computer: w(12, 'computer'), wifi: w(12, 'Wi-Fi'),
      three: s(13), pick: w(13, 'pick'), home3: w(13, 'home'),
      nothing: s(14), uninst: w(14, 'uninstalled'), button: w(14, 'button'), back: w(14, 'back'),
      crashAt: s(15), crashes: w(15, 'crashes'), three2: w(15, 'three'), times: w(15, 'times'), switches2: w(15, 'switches'),
      catchAt: s(16), catchW: w(16, 'catch'), lg: w(16, 'LG'), samsung: w(16, 'Samsung'), stay: w(16, 'stay'),
      castAt: s(17), casting: w(17, 'casting'), stops: w(17, 'stops'),
      voiceAt: s(18), voice: w(18, 'voice'), fail: w(18, 'fail'), youtube: w(18, 'YouTube'),
      protAt: s(19), protect: w(19, 'Protect'),
      outroAt: s(20), billboard: w(20, 'billboard'), way: w(20, 'way'),
      sub: s(21), end: e(21), peek0: e(0), peek1: s(1),
    });

    this.room = makeRoom();
    this.main = new CpuLayer(S.SW, S.SH, SCALE);
    this.alt = new CpuLayer(S.SW, S.SH, SCALE * 0.5);
    this.room.setScreens(this.main.texture, this.alt.texture);
    this.ms = makeRT(W, H, { samples: 2 });
    this.cacheRT = makeRT(W, H);

    const P = {
      wide: { x: 0.2, y: 0.12, z: 0, d: 9.4, yaw: -0.12, pitch: 0.05 },
      // the hook keeps the TV's menus below the headline
      hook: { x: 0, y: 0.34, z: 0, d: 7.8, yaw: 0, pitch: 0 },
      close: { x: 0, y: 0.15, z: 0, d: 7.15, yaw: 0, pitch: 0 },
      banner: { x: -0.45, y: 0.72, z: 0, d: 5.45, yaw: -0.05, pitch: 0 },
      // the whole screen, so the banner can be seen pushing the rows down
      full: { x: 0, y: 0.2, z: 0, d: 6.6, yaw: 0.02, pitch: 0.01 },
      help: { x: -1.25, y: 0.05, z: 0, d: 8.3, yaw: 0.2, pitch: 0.02 },
      helpIn: { x: -1.5, y: 0.05, z: 0, d: 7.5, yaw: 0.2, pitch: 0.02 },
      same: { x: 0, y: 0.05, z: 0, d: 7.15, yaw: 0, pitch: 0 },
      title: { x: 0, y: 0.0, z: 0, d: 7.5, yaw: -0.14, pitch: 0.02 },
      orbit: { x: 0, y: 0.02, z: 0, d: 6.9, yaw: 0.12, pitch: 0.02 },
      layers: { x: -1.0, y: 0.1, z: 0.4, d: 10.4, yaw: 0.45, pitch: 0.09 },
      setup: { x: 0, y: 0.02, z: 0, d: 8.0, yaw: 0.07, pitch: 0.02 },
      laptop: { x: -1.0, y: -0.75, z: 0.9, d: 9.6, yaw: -0.2, pitch: 0.13 },
      wall: { x: -1.5, y: -0.05, z: 0, d: 10.6, yaw: 0.12, pitch: 0.05 },
      cards: { x: 0, y: 0.05, z: 0, d: 8.4, yaw: 0.0, pitch: 0.0 },
      cardsL: { x: 0.25, y: 0.05, z: 0, d: 8.0, yaw: 0.07, pitch: 0.0 },
      cardsR: { x: -0.25, y: 0.05, z: 0, d: 8.0, yaw: -0.07, pitch: 0.0 },
      end: { x: 0, y: 0.05, z: 0, d: 9.2, yaw: 0.14, pitch: 0.05 },
    };
    const at = (t: number, c: Cam, dur: number): Shot => ({ ...c, t, dur });
    this.shots = [
      at(0, P.wide, 0),
      // a push that moves from frame 0 (ease-out) and lands as the AD is named
      { ...at(A.ad! + 0.3, P.hook, A.ad! + 0.3), fn: ease.outQuad },
      at(A.banner! + 0.1, P.banner, 0.7),
      at(A.picks! + 0.45, P.full, 0.6),
      at(A.helpAt! + 0.6, P.help, 0.8),
      at(A.sponsored! + 0.2, P.helpIn, 1.8),
      at(A.watch! + 0.1, P.same, 0.8),
      at(A.tv3! + 0.7, P.close, 1.0),
      at(A.nameAt! + 0.3, P.title, 0.8),
      at(A.trickAt! - 0.2, P.orbit, A.trickAt! - A.nameAt! - 0.6),
      at(A.trickAt! + 0.8, P.layers, 1.0),
      at(A.emptyAt! + 0.45, P.close, 0.9),
      at(A.sunset! + 0.1, P.wall, 1.2),
      at(A.setupAt! + 0.45, P.setup, 0.9),
      at(A.one! + 0.3, P.close, 0.6),
      at(A.two! + 0.45, P.laptop, 0.9),
      at(A.three! + 0.3, P.close, 0.8),
      at(A.nothing! + 0.3, P.setup, 0.6),
      at(A.button! + 0.1, P.close, 0.6),
      at(A.catchAt! + 0.4, P.cards, 0.8),
      at(A.castAt! + 0.2, P.cardsL, 0.7),
      at(A.voiceAt! + 0.2, P.cardsR, 0.7),
      at(A.protAt! + 0.3, P.close, 0.6),
      at(A.outroAt! + 0.3, P.close, 0.5),
      at(A.sub! + 0.4, P.end, 0.9),
    ];
    // the TV's screens change with a short slide-and-fade, never a hard cut
    this.slides = [A.one! - 0.1, A.two! - 0.05, A.three! - 0.05, A.nothing! - 0.05, A.button! - 0.1, A.back! - 0.05, A.crashAt! - 0.05, A.protAt! - 0.05, A.outroAt! - 0.05];
    // sub-sampled motion blur only while the camera flies or something fast moves in 3D or in the overlay
    this.fast = this.shots.slice(2).filter((s) => s.dur > 0 && s.dur <= 1.3).map((sh): [number, number] => [sh.t - sh.dur - 0.02, sh.t + 0.02]);
    this.fast.push([A.same! - 0.42, A.same! - 0.13], [A.same! + 0.88, A.same! + 1.22], [A.trickAt! + 0.1, A.trickAt! + 1.4], [A.switches! - 0.3, A.switches! + 0.7], [A.castAt! - 0.2, A.castAt! + 0.2], [A.voiceAt! - 0.22, A.voiceAt! + 0.12]);
    this.chunks = makeChunks(L, this.ctx.audio.duration, { fam: S.B7, size: 50, maxW: 1120, maxWords: 4, gap: 16, hold: 0.5 });
  }

  // ---------------------------------------------------------------- camera
  private camAt(t: number): Cam {
    const shots = this.shots;
    // a slow continuous push: each move starts from wherever the drift has taken the camera, so nothing ever jumps
    const drift = (c: Cam, s: number): Cam => { const k = clamp(s, 0, 9); return { ...c, d: c.d * (1 - 0.006 * k), yaw: c.yaw + 0.0025 * k }; };
    let c: Cam = shots[0]!, t0 = 0;
    for (let i = 1; i < shots.length; i++) {
      const sh = shots[i]!;
      const a = sh.t - sh.dur;
      if (t <= a) break;
      const from = drift(c, a - t0);
      const k = (sh.fn ?? ease.inOutCubic)(clamp((t - a) / Math.max(1e-3, sh.dur)));
      c = { x: lerp(from.x, sh.x, k), y: lerp(from.y, sh.y, k), z: lerp(from.z, sh.z, k), d: lerp(from.d, sh.d, k), yaw: lerp(from.yaw, sh.yaw, k), pitch: lerp(from.pitch, sh.pitch, k) };
      t0 = sh.t;
    }
    c = drift(c, t - t0);
    // additive push-ins that return to zero, so the held screens keep moving
    const A = this.A;
    const win = (a: number, b: number, r = 0.7) => ease.inOutCubic(clamp((t - a) / r)) * (1 - ease.inOutCubic(clamp((t - b + r) / r)));
    const reveal = ease.inOutCubic(clamp((t - A.noBanner!) / 2.4)) * (1 - ease.inOutCubic(clamp((t - A.nameAt! + 1.48) / 0.95)));
    const setup = win(A.setupAt! + 0.3, A.one! - 0.2, 1.6);
    const dev = win(A.one! + 0.2, A.two! - 0.2);
    const menu = win(A.three! + 0.2, A.nothing! - 0.9);
    const net = win(A.crashAt! + 0.25, A.catchAt! - 0.1);
    const d = c.d - 0.45 * reveal - 0.5 * setup - 1.4 * dev - 1.2 * menu - 1.4 * net;
    const y = c.y + 0.25 * dev + 0.1 * menu + 0.15 * net;
    const yaw = c.yaw - 0.08 * reveal - 0.14 * setup;
    return { x: c.x + 0.03 * Math.sin(t * 0.37), y: y + 0.018 * Math.sin(t * 0.53 + 1), z: c.z, d, yaw: yaw + 0.01 * Math.sin(t * 0.29 + 2), pitch: c.pitch };
  }

  // ---------------------------------------------------------------- what the TV shows
  private night(t: number) { return ease.inOutQuad(clamp((t - this.A.sunset! + 0.05) / 1.5)); }

  /** "your own apps pushed down": the banner lifts away and the rows rise, then it drops back and shoves them down */
  private lift(t: number) {
    const A = this.A;
    if (t < A.pushed! - 0.05) return ease.inOutCubic(clamp((t - A.apps! + 0.65) / 0.4));
    return 1 - ease.outBack(clamp((t - A.pushed! + 0.05) / 0.42));
  }

  private paintScreen(t: number): Screen {
    const c = this.main.ctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    // the TV's screens change by fading through dark, so two screens never sit on top of each other
    const cut = this.slides.find((s) => t >= s - 0.1 && t < s + 0.18);
    let st: Screen;
    if (cut === undefined) st = this.screenAt(c, t);
    else {
      const k = ease.outCubic(clamp((t - cut) / 0.18));
      c.fillStyle = '#0b0e14'; c.fillRect(0, 0, S.SW, S.SH);
      c.save();
      if (t >= cut) c.translate(70 * (1 - k), 0);
      st = this.screenAt(c, t);
      c.restore();
      c.fillStyle = `rgba(11,14,20,${t < cut ? clamp((t - cut + 0.1) / 0.1) : 1 - k})`;
      c.fillRect(0, 0, S.SW, S.SH);
    }
    c.restore();
    this.main.upload();
    return st;
  }

  /** draws the screen state for time `t` */
  private screenAt(c: C, t: number): Screen {
    const A = this.A;
    const n = this.night(t);
    let st: Screen = { col: '#bfe4ff', k: 0.85, lamp: 1, sky: 0.15 + 0.85 * n };
    if (t < A.tv3! + 0.45) {
      // the stock home from frame 0; the rings follow the voice. HOME is pressed: the old screen drops out of the TV
      const wipe = clamp((t - A.same! - 0.02) / 0.55);
      const win = (a: number, b: number) => clamp((t - a) / 0.2) * clamp((b - t) / 0.2);
      const stock = {
        hiBanner: Math.max(win(A.ad! - 0.1, A.apps0!), win(A.banner! - 0.15, A.picks!)),
        hiPicks: win(A.picks! - 0.1, A.apps! - 0.45),
        hiApps: Math.max(win(A.apps0! - 0.1, A.banner! - 0.3), clamp((t - A.apps! + 0.1) / 0.2) * clamp((A.helpAt! + 0.2 - t) / 0.3)),
        stamp: clamp((t - 0.5) / 0.35),
        stampA: 1 - clamp((t - A.banner! + 0.35) / 0.25),
        punch: 1 + 0.14 * Math.sin(Math.PI * clamp((t - A.ad!) / 0.3)),
        pulse: Math.sin(Math.PI * clamp((t - A.tv0! + 0.05) / 0.45)),
        lift: this.lift(t),
      };
      if (wipe <= 0) S.drawStock(c, t, stock);
      else {
        S.drawFree(c, t, { rise: clamp((t - A.same! - 0.1) / 0.5), focus: 0 });
        if (wipe < 1) {
          c.save(); c.translate(0, ease.inCubic(wipe) * (S.SH + 40));
          S.drawStock(c, t, stock);
          c.fillStyle = 'rgba(143,224,255,0.95)'; c.fillRect(0, -10, S.SW, 12);
          c.restore();
        }
      }
      st = { ...st, col: S.mixHex('#ffc65e', '#bfe4ff', ease.inOutCubic(wipe)), k: lerp(1.15, 0.9, wipe) };
    } else if (t >= A.one! - 0.1 && t < A.two! - 0.05) {
      const taps = clamp((t - A.one!) / Math.max(0.4, A.usb! - 1.1 - A.one!)) * 7;
      S.drawDev(c, t, taps, clamp((t - A.usb! + 0.1) / 0.25), clamp((t - A.usb! - 0.2) / 0.35));
      st = { ...st, col: '#8fb4ff', k: 0.6 };
    } else if (t >= A.two! - 0.05 && t < A.three! - 0.05) {
      S.drawInstall(c, t, this.termK(t));
      st = { ...st, col: '#8fb4ff', k: 0.6 };
    } else if (t >= A.three! - 0.05 && t < A.nothing! - 0.05) {
      // the highlight starts on Original (the screen in use) and moves to Free My TV as it is picked
      const sel = 1 - ease.inOutCubic(clamp((t - A.pick! + 0.05) / 0.3));
      const press = clamp((t - A.pick! - 0.25) / 0.5);
      S.drawMenu(c, t, sel, clamp((t - A.pick! - 0.5) / 0.3) * (1 - clamp((t - A.nothing! + 0.35) / 0.2)), press < 1 ? press : 0);
      st = { ...st, col: '#8fb4ff', k: 0.6 };
    } else if (t >= A.button! - 0.1 && t < A.back! - 0.05) {
      // one button back: the highlight moves to Original and it is pressed
      S.drawMenu(c, t, ease.inOutCubic(clamp((t - A.button! + 0.1) / 0.3)), 0, clamp((t - A.button! - 0.25) / 0.45) % 1);
      st = { ...st, col: '#8fb4ff', k: 0.75 };
    } else if (t >= A.back! - 0.05 && t < A.crashAt! - 0.05) {
      // the factory screen comes back up, the mirror of the drop on the Home press
      const up = ease.outCubic(clamp((t - A.back! + 0.05) / 0.45));
      if (up < 1) S.drawMenu(c, t, 1);
      c.save(); c.translate(0, S.SH * (1 - up)); S.drawStock(c, t); c.restore();
      st = { ...st, col: S.mixHex('#8fb4ff', '#ffc65e', up), k: 0.75 };
    } else if (t >= A.crashAt! - 0.05 && t < A.catchAt! - 0.05) {
      const n3 = (t >= A.crashes! ? 1 : 0) + (t >= A.three2! ? 1 : 0) + (t >= A.times! ? 1 : 0);
      S.drawCrash(c, t, n3, clamp((t - A.switches2!) / 0.3), [A.crashes!, A.three2!, A.times!]);
      st = { ...st, col: n3 > 0 && t < A.switches2! ? '#ff8a70' : '#8fb4ff', k: 0.65 };
    } else if (t >= A.protAt! - 0.05 && t < A.outroAt! - 0.05) {
      S.drawProtect(c, t, clamp((t - A.protAt! - 0.05) / 0.4), clamp((t - A.protect! - 0.6) / 1.2));
      st = { ...st, col: '#8fb4ff', k: 0.45 };
    } else if (t >= A.outroAt! - 0.05 && t < A.sub! + 0.2) {
      // before / after on the same screen: the divider sweeps to the after on "way out"
      const sweep = ease.inOutCubic(clamp((t - A.way! + 0.15) / 0.7));
      const x = lerp(lerp(S.SW, S.SW * 0.5, ease.outCubic(clamp((t - A.billboard! + 0.3) / 0.5))), -20, sweep);
      S.drawFree(c, t, { night: 1, focus: 1 });
      if (x > 0) {
        c.save(); c.beginPath(); c.rect(0, 0, x, S.SH); c.clip(); S.drawStock(c, t); c.restore();
        if (x < S.SW - 20) { c.fillStyle = '#ffffff'; c.fillRect(x - 5, 0, 10, S.SH); }
      }
      st = { ...st, col: S.mixHex('#ffc65e', '#6f93e0', sweep), k: 0.8 };
    } else {
      const drawer = clamp((t - A.down2! + 0.05) / 0.7) * (1 - clamp((t - A.sunset! + 0.6) / 0.5));
      const picks = clamp((t - A.trending!) / 0.55) + clamp((t - A.already! + 0.15) / 0.55);
      // the focus steps along the shelf one app at a time, and eases back instead of jumping
      const step = (f: number) => Math.floor(f) + ease.inOutCubic(f - Math.floor(f));
      const named = step(clamp((A.nameAt! - A.apps4!) * 1.6, 0, 4));
      const focus = t < A.nameAt! ? step(clamp((t - A.apps4!) * 1.6, 0, 4))
        : t < A.emptyAt! ? named * (1 - ease.inOutCubic(clamp((t - A.nameAt!) / 0.5)))
          : t < A.pressDown! ? step(clamp((t - A.only!) * 2.2, 0, 3))
            : 3 * (1 - ease.inOutCubic(clamp((t - A.pressDown!) / 0.4)));
      S.drawFree(c, t, {
        night: n, drawer, focus,
        picks: t >= A.emptyAt! - 0.1 && t < A.pressDown! ? picks : t >= A.pressDown! ? 2 : 0,
        hiShelf: clamp((t - A.shelf! + 0.1) / 0.2) * clamp((A.nameAt! - t) / 0.2),
        hiPicks: clamp((t - A.trending! + 0.1) / 0.2) * clamp((A.pressDown! - t) / 0.3),
        glint: clamp((t - A.shelf! + 0.15) / 0.9),
      });
      if (t >= A.nameAt! - 0.05 && t < A.trickAt! + 0.05) this.titleCard(c, t);
      if (t >= A.catchAt! - 0.1 && t < A.protAt!) { c.fillStyle = `rgba(6,8,14,${0.82 * clamp((t - A.catchAt! + 0.1) / 0.4)})`; c.fillRect(0, 0, S.SW, S.SH); }
      st = { ...st, col: n > 0.5 ? '#6f93e0' : '#bfe4ff', k: n > 0.5 ? 0.65 : 0.85, lamp: 1 - 0.25 * Math.sin(Math.PI * n) };
    }
    return st;
  }

  /** "Free My TV" letter by letter over the dimmed screen, the glass shelf still lit; free, open source, MIT, 7,000 stars */
  private titleCard(c: C, t: number) {
    const A = this.A;
    const a = clamp((t - A.nameAt! + 0.05) / 0.25) * clamp((A.trickAt! + 0.02 - t) / 0.25);
    if (a <= 0) return;
    c.save();
    const g = c.createLinearGradient(0, 0, 0, S.SH);
    g.addColorStop(0, `rgba(9,12,24,${0.94 * a})`); g.addColorStop(0.745, `rgba(9,12,24,${0.92 * a})`); g.addColorStop(0.775, 'rgba(9,12,24,0)');
    c.fillStyle = g; c.fillRect(0, 0, S.SW, S.SH);
    const name = 'Free My TV', sp = -6;
    c.font = font(S.B9, 220); c.letterSpacing = '0px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const ws = [...name].map((ch) => c.measureText(ch).width + sp);
    let x = 960 - (ws.reduce((p, q) => p + q, 0) - sp) / 2;
    [...name].forEach((ch, i) => {
      const q = clamp((t - A.nameAt! - 0.05 - i * 0.035) / 0.42);
      const out = ease.inCubic(clamp((t - A.trickAt! + 0.3 - i * 0.004) / 0.2));
      if (q > 0) { c.globalAlpha = clamp(q * 3) * (1 - out); c.fillStyle = '#eef3fa'; c.fillText(ch, x, 310 + 46 * (1 - ease.outBack(q)) - 60 * out); }
      x += ws[i]!;
    });
    c.globalAlpha = a;
    const chip = (label: string, cx: number, at: number, fill: string, fg: string) => {
      const q = ease.outBack(clamp((t - at) / 0.35));
      if (q <= 0) return;
      const w = measure(label, S.B9, 54, 1) + 80;
      c.save(); c.translate(cx, 440); c.scale(q, q);
      c.fillStyle = fill; S.rr(c, -w / 2, -52, w, 100, 50); c.fill(); S.txt(c, label, 0, 17, 54, S.B9, fg, 'center', 1);
      c.restore();
    };
    chip('FREE', 520, A.free5!, '#6fd3ff', '#07101c');
    chip('OPEN SOURCE', 960, A.open5!, '#eef3fa', '#0b0e1a');
    chip('MIT', 1420, A.open5! + 0.3, '#ffb35c', '#241202');
    // the star figure arrives whole as "7,000" is said (never a partial count), with a burst
    const q7 = ease.outBack(clamp((t - A.k7! + 0.2) / 0.35));
    if (q7 > 0) {
      const txt = '7,000+';
      const nw = measure(txt, S.B9, 110, -2), lw = measure('GitHub stars', S.B5, 52);
      const x0 = 960 - (130 + nw + 34 + lw) / 2;
      c.save(); c.translate(960, 630); c.scale(q7, q7); c.translate(-960, -630);
      this.star(c, x0 + 56, 618, 58, '#ffd23f');
      S.txt(c, txt, x0 + 130, 648, 110, S.B9, '#eef3fa', 'left', -2);
      S.txt(c, 'GitHub stars', x0 + 130 + nw + 34, 644, 52, S.B5, '#9aa3b8');
      c.restore();
      const b = (t - A.k7! - 0.1) / 0.55;
      if (b > 0 && b < 1) {
        c.strokeStyle = `rgba(255,210,63,${1 - b})`; c.lineWidth = 8; c.lineCap = 'round';
        for (let i = 0; i < 12; i++) {
          const an = (i * TAU) / 12, r0 = 78 + 90 * ease.outCubic(b), r1 = r0 + 36 * (1 - b);
          c.beginPath(); c.moveTo(x0 + 56 + Math.cos(an) * r0, 618 + Math.sin(an) * r0); c.lineTo(x0 + 56 + Math.cos(an) * r1, 618 + Math.sin(an) * r1); c.stroke();
        }
      }
    }
    const url = 'github.com/simbasjungles/free-my-tv', uw = measure(url, S.MONO, 44) + 60;
    c.fillStyle = 'rgba(9,12,24,0.95)'; S.rr(c, 960 - uw / 2, 722, uw, 62, 31); c.fill();
    S.txt(c, url, 960, 764, 44, S.MONO, '#aab3cc', 'center');
    c.restore();
  }

  private star(c: C, x: number, y: number, r: number, col: string) {
    c.save(); c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.44 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
    c.closePath(); c.fill(); c.restore();
  }

  /** the stock screen as a second layer: it wipes up over the new home, then slides out: switched off, not uninstalled.
 *  The mesh follows `t` (it can be motion-blurred); its picture is repainted once per frame (`paintT`). */
  private layerAt(t: number, paintT?: number) {
    const A = this.A, m = this.room.layer, mat = m.material as THREE.MeshBasicMaterial;
    const k = ease.inOutQuad(clamp((t - A.switches! + 0.25) / 1.1));
    const gone = clamp((t - A.emptyAt! + 0.1) / 0.4);
    const vis = t >= A.trickAt! && gone < 1;
    m.visible = vis;
    if (!vis) return;
    m.position.set(lerp(0, -4.8, k), TVY + lerp(0, -0.55, k), lerp(0.05, 1.5, k));
    m.rotation.y = lerp(0, 0.34, k);
    const s = lerp(1, 0.7, k) * (1 - 0.25 * gone);
    m.scale.set(s, s, 1);
    mat.opacity = 1 - gone;
    if (paintT === undefined) return;
    const c = this.alt.ctx;
    // the layer canvas is already scaled: an identity transform draws it at full size
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, S.SW, S.SH);
    c.translate(0, (1 - ease.outCubic(clamp((paintT - A.trickAt!) / 0.4))) * S.SH);
    S.drawStock(c, paintT);
    const dim = clamp((paintT - A.switches! - 0.2) / 0.5);
    c.fillStyle = `rgba(7,8,14,${0.62 * dim})`; c.fillRect(0, 0, S.SW, S.SH);
    c.lineWidth = 26; c.strokeStyle = 'rgba(255,210,63,0.85)'; c.strokeRect(13, 13, S.SW - 26, S.SH - 26);
    if (dim > 0.05) {
      c.globalAlpha = dim;
      c.fillStyle = '#ff6a55'; S.rr(c, 560, 420, 800, 240, 60); c.fill();
      S.txt(c, 'OFF', 960, 590, 170, S.B9, '#1d0503', 'center', 4);
    }
    c.restore();
    this.alt.upload();
  }

  // ---------------------------------------------------------------- 3D background
  private stageWorld(t: number) {
    const key = Math.round(t * 30);
    const repaint = this.painted !== key;
    if (repaint) {
      this.painted = key;
      this.state = this.paintScreen(key / 30);
    }
    this.layerAt(t, repaint ? key / 30 : undefined);
    const st = this.state;
    this.room.sky(st.sky);
    this.room.light(st.col, st.k, st.lamp);
    this.room.setLaptop(clamp((t - this.A.two! - 0.2) / Math.max(1, this.A.wifi! - this.A.two!)));
    this.room.laptop.visible = t >= this.A.two! - 0.5 && t < this.A.three! - 0.05;
    this.room.look(this.camAt(t));
  }

  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    this.stageWorld(f.t);
    const r = this.ctx.renderer;
    clearRT(r, this.ms, [0.0035, 0.0045, 0.01], 1);
    r.setRenderTarget(this.ms);
    r.render(this.room.scene, this.room.camera);
    this.ctx.comp.draw(r, this.ms.texture, out, { mode: 'replace', premult: false });
  }

  // ---------------------------------------------------------------- 2D overlays
  private pill(c: C, s: string, x: number, y: number, size: number, fill: string, col: string, t: number, t0: number, t1: number, o: { align?: 'left' | 'center' | 'right'; strike?: number } = {}) {
    const a = clamp((t - t0) / 0.1) * clamp((t1 - t) / 0.18);
    if (a <= 0) return 0;
    const k = ease.outBack(clamp((t - t0) / 0.34));
    const w = measure(s, S.B9, size, 1) + size * 1.2;
    const h = size * 1.62;
    const cx = o.align === 'left' ? x + w / 2 : o.align === 'right' ? x - w / 2 : x;
    c.save();
    c.globalAlpha = a; c.translate(cx, y); c.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
    c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 18; c.shadowOffsetY = 6;
    c.fillStyle = fill; S.rr(c, -w / 2, -h / 2, w, h, h / 2); c.fill();
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    S.txt(c, s, 0, size * 0.36, size, S.B9, col, 'center', 1);
    if (o.strike !== undefined && o.strike > 0) {
      c.strokeStyle = '#ff6a55'; c.lineWidth = size * 0.16; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-w / 2 + size * 0.4, 6); c.lineTo(-w / 2 + size * 0.4 + (w - size * 0.8) * clamp(o.strike), -6); c.stroke();
    }
    c.restore();
    return w;
  }

  /** Google's help page on Apps only mode, quoted word for word (F21) */
  private helpCard(c: C, t: number) {
    const A = this.A;
    // opaque almost at once and leaving by sliding out, so its text never double-exposes with the screen behind
    const a = clamp((t - A.helpAt! - 0.05) / 0.07), out = clamp((t - A.now! + 0.3) / 0.3);
    if (a <= 0 || out >= 1) return;
    const k = ease.outBack(clamp((t - A.helpAt! - 0.05) / 0.5));
    c.save();
    c.globalAlpha = a;
    c.translate(470 - 520 * (1 - k) - 900 * ease.inQuad(out), 500); c.rotate(-0.035 + 0.02 * (1 - k) - 0.02 * out);
    const z = 1 + 0.1 * ease.inOutCubic(clamp((t - A.sponsored! + 0.9) / 1.6));
    c.scale(z, z);
    c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 46; c.shadowOffsetY = 22;
    c.fillStyle = '#f7f8fb'; S.rr(c, -390, -320, 780, 640, 30); c.fill();
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    S.txt(c, 'Google TV Help', -340, -248, 40, S.B7, '#2a63d6');
    S.txt(c, 'What happens when Apps only mode is on', -340, -194, 30, S.B5, '#4d5363');
    c.fillStyle = '#e3e6ee'; c.fillRect(-340, -164, 680, 3);
    const grey = `rgba(77,83,99,${1 - 0.55 * clamp((t - A.sponsored! + 0.05) / 0.45)})`;
    S.txt(c, "In Apps only mode, you don't get", -340, -108, 36, S.B5, grey);
    S.txt(c, 'personalized recommendations on', -340, -62, 36, S.B5, grey);
    S.txt(c, 'your home screen. […]', -340, -16, 36, S.B5, grey);
    // marker under the words that matter
    const m = ease.inOutQuad(clamp((t - A.sponsored! + 0.05) / 0.45));
    c.fillStyle = 'rgba(255,210,63,0.88)';
    S.rr(c, -350, 66, (measure('sponsored content', S.B9, 62) + 20) * m, 76, 10); c.fill();
    S.txt(c, "You'll also find", -340, 48, 46, S.B9, '#12141c');
    S.txt(c, 'sponsored content', -340, 126, 62, S.B9, '#12141c');
    S.txt(c, 'and teasers for popular', -340, 194, 46, S.B9, '#12141c');
    S.txt(c, 'movies and shows.', -340, 248, 46, S.B9, '#12141c');
    S.txt(c, 'support.google.com/googletv/answer/10070784', 340, 298, 26, S.MONO, '#6b7180', 'right');
    c.restore();
  }

  /** the catch: LG and Samsung get an app, their home stays; casting stops on Chromecast; voice search and YouTube Music */
  private catchCards(c: C, t: number) {
    const A = this.A;
    if (t < A.catchAt! - 0.1 || t > A.protAt! + 0.25) return;
    const out = ease.inCubic(clamp((t - A.castAt! + 0.2) / 0.25));
    // both TVs arrive blank as "the catch" is said; each name, its home grid (still locked in place) and chip follow
    const tvIcon = (x: number, y: number, label: string, at: number) => {
      const k = ease.outBack(clamp((t - A.catchW! - 0.15) / 0.45));
      if (k <= 0) return;
      const a = clamp((t - at + 0.1) / 0.3);
      c.save(); c.translate(x, y + 4 * Math.sin(t * 1.7 + x)); c.scale(k, k);
      c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
      c.fillStyle = '#eef3fa'; S.rr(c, -300, -190, 600, 340, 30); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.fillStyle = '#171b2a'; S.rr(c, -276, -166, 552, 292, 16); c.fill();
      c.save(); c.globalAlpha *= a;
      S.txt(c, label, 0, -72, 84, S.B9, '#eef3fa', 'center', 2);
      for (let i = 0; i < 5; i++) { c.fillStyle = ['#3d5a8a', '#8a5a3d', '#3d8a5a', '#6a3d8a', '#8a3d4d'][i]!; S.rr(c, -196 + i * 68, -46, 58, 40, 8); c.fill(); }
      // a small padlock: their own home screen stays where it is
      c.strokeStyle = '#ffd23f'; c.lineWidth = 7; c.beginPath(); c.arc(170, -34, 13, Math.PI, 0); c.stroke();
      c.fillStyle = '#ffd23f'; S.rr(c, 151, -34, 38, 30, 6); c.fill();
      c.fillStyle = '#6fd3ff'; S.rr(c, -170, 24, 340, 84, 42); c.fill(); S.txt(c, 'just an app', 0, 82, 48, S.B9, '#06111d', 'center');
      c.restore();
      c.fillStyle = '#eef3fa'; c.fillRect(-40, 150, 80, 40); c.fillRect(-130, 186, 260, 18);
      c.restore();
    };
    if (out < 1) {
      c.save(); c.globalAlpha = 1 - out;
      tvIcon(590 - 700 * out, 470, 'LG', A.lg!);
      tvIcon(1330 + 700 * out, 470, 'Samsung', A.samsung!);
      this.pill(c, 'their own home screen stays', 960, 760, 50, '#ffb35c', '#241202', t, A.lg!, A.castAt! - 0.1);
      c.restore();
    }
    const castOut = ease.inCubic(clamp((t - A.voiceAt! + 0.25) / 0.25));
    if (t >= A.castAt! + 0.05 && castOut < 1) {
      const k = ease.outBack(clamp((t - A.castAt! - 0.05) / 0.4));
      c.save(); c.translate(960 - 900 * castOut, 490); c.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); c.globalAlpha = clamp((t - A.castAt! - 0.05) / 0.12) * (1 - castOut);
      c.fillStyle = '#eef3fa'; S.rr(c, -560, -220, 230, 440, 44); c.fill(); c.fillStyle = '#171b2a'; S.rr(c, -542, -196, 194, 390, 26); c.fill();
      this.castGlyph(c, -445, 0, 66, '#eef3fa');
      c.fillStyle = '#eef3fa'; S.rr(c, 190, -170, 480, 280, 24); c.fill(); c.fillStyle = '#171b2a'; S.rr(c, 208, -152, 444, 244, 14); c.fill();
      this.castGlyph(c, 430, -30, 52, '#59607a');
      c.fillStyle = '#eef3fa'; c.fillRect(398, 110, 64, 36); c.fillRect(320, 142, 220, 16);
      // the casting arcs that stop at a cross
      for (let i = 0; i < 6; i++) {
        const p = ((t * 0.9 + i / 6) % 1);
        const x = lerp(-300, -30, p);
        c.globalAlpha = 0.9 * (1 - p) * (1 - castOut); c.strokeStyle = '#6fd3ff'; c.lineWidth = 12; c.beginPath(); c.arc(x - 60, 0, 70, -0.7, 0.7); c.stroke();
      }
      c.globalAlpha = 1 - castOut;
      const x = ease.outBack(clamp((t - A.stops! + 0.05) / 0.35));
      if (x > 0) {
        c.save(); c.translate(60, 0); c.scale(x, x);
        c.strokeStyle = '#ff6a55'; c.lineWidth = 34; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-70, -70); c.lineTo(70, 70); c.moveTo(70, -70); c.lineTo(-70, 70); c.stroke(); c.restore();
      }
      c.restore();
      this.pill(c, 'Chromecast: no casting until Original + restart', 960, 800, 44, '#ff6a55', '#220604', t, A.castAt! + 0.1, A.voiceAt! - 0.1);
      this.pill(c, 'other Google TV devices may do the same', 960, 884, 34, '#151b2e', '#eef3fa', t, A.casting! - 0.1, A.voiceAt! - 0.1);
    }
    if (t >= A.voiceAt!) {
      // voice search: the README's own quoted reply; then YouTube Music
      const k = ease.outBack(clamp((t - A.voiceAt!) / 0.4));
      c.save(); c.translate(960, 470); c.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); c.globalAlpha = clamp((t - A.voiceAt!) / 0.12) * clamp((A.protAt! - t) / 0.2);
      for (let i = 0; i < 3; i++) { const p = (t * 0.9 + i / 3) % 1; c.strokeStyle = `rgba(238,243,250,${0.55 * (1 - p)})`; c.lineWidth = 8; c.beginPath(); c.arc(-470, -20, 156 + 90 * p, 0, TAU); c.stroke(); }
      c.fillStyle = '#eef3fa'; c.beginPath(); c.arc(-470, -20, 150, 0, TAU); c.fill();
      c.fillStyle = '#171b2a'; S.rr(c, -512, -120, 84, 150, 42); c.fill();
      c.strokeStyle = '#171b2a'; c.lineWidth = 16; c.lineCap = 'round';
      c.beginPath(); c.arc(-470, -30, 80, 0.15, Math.PI - 0.15); c.stroke(); c.beginPath(); c.moveTo(-470, 50); c.lineTo(-470, 90); c.stroke();
      // the request as a waveform, then the TV's reply
      c.fillStyle = '#6fd3ff';
      for (let i = 0; i < 17; i++) { const h = 14 + 52 * Math.abs(Math.sin(t * 7 + i * 1.3) * Math.sin(t * 3.1 + i * 0.7)); S.rr(c, -230 + i * 46, 130 - h / 2, 18, h, 9); c.fill(); }
      const q = ease.outBack(clamp((t - A.fail! + 0.25) / 0.4));
      if (q > 0) {
        c.save(); c.translate(170, -30); c.scale(q, q);
        c.fillStyle = '#f7f8fb'; S.rr(c, -440, -110, 880, 200, 56); c.fill();
        c.beginPath(); c.moveTo(-440, 10); c.lineTo(-520, 60); c.lineTo(-420, 56); c.closePath(); c.fill();
        S.txt(c, '“Sorry, I don\u2019t understand”', 0, 18, 58, S.B9, '#171b2a', 'center');
        c.restore();
      }
      c.restore();
      this.pill(c, 'voice search for shows can fail', 960, 735, 48, '#ff6a55', '#220604', t, A.voice! - 0.1, A.protAt! - 0.05);
      this.pill(c, 'YouTube Music: switched off', 960, 835, 48, '#ffb35c', '#241202', t, A.youtube! - 0.1, A.protAt! - 0.05);
    }
  }
  private castGlyph(c: C, x: number, y: number, r: number, col: string) {
    c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = r * 0.16; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - r, y - r * 0.55); c.lineTo(x - r, y - r * 0.8); c.lineTo(x + r, y - r * 0.8); c.lineTo(x + r, y + r * 0.8); c.lineTo(x + r * 0.3, y + r * 0.8); c.stroke();
    for (const k of [0.95, 0.62]) { c.beginPath(); c.arc(x - r, y + r * 0.8, r * k, -Math.PI / 2, 0); c.stroke(); }
    c.beginPath(); c.arc(x - r, y + r * 0.8, r * 0.18, 0, TAU); c.fill();
    c.restore();
  }

  /** the computer on the same Wi-Fi sends the app to the TV */
  private wifiArc(c: C, t: number) {
    const A = this.A;
    const a = clamp((t - A.computer! + 0.1) / 0.25) * clamp((A.three! - 0.15 - t) / 0.25);
    if (a <= 0) return;
    const lap = this.room.laptop;
    const from = this.room.project(lap.position.x + 0.1, lap.position.y + 0.5, lap.position.z - 0.3);
    const to = this.room.project(-2.15, TVY - 0.45, 0.1);
    const mx = (from[0] + to[0]) / 2 + 60, my = Math.min(from[1], to[1]) - 220;
    c.save(); c.globalAlpha = a;
    for (let i = 0; i < 12; i++) {
      const p = ((t * 0.55 + i / 12) % 1);
      const x = (1 - p) * (1 - p) * from[0] + 2 * (1 - p) * p * mx + p * p * to[0];
      const y = (1 - p) * (1 - p) * from[1] + 2 * (1 - p) * p * my + p * p * to[1];
      c.fillStyle = '#6fd3ff'; c.beginPath(); c.arc(x, y, 9 + 5 * Math.sin(Math.PI * p), 0, TAU); c.fill();
    }
    c.restore();
    this.pill(c, 'same Wi-Fi', mx - 170, my + 40, 40, '#eef3fa', '#0b0e1a', t, A.computer!, A.three! - 0.15);
  }

  /** terminal progress on the laptop, shared with the TV's "Allow USB debugging?" prompt */
  private termK(t: number) { return clamp((t - this.A.two! - 0.5) / Math.max(1, this.A.wifi! - this.A.two! - 0.9)); }

  /** the laptop's commands, set large enough to read (the 3D screen is too small for it) */
  private terminal(c: C, t: number) {
    const A = this.A;
    const a = clamp((t - A.two! - 0.3) / 0.2) * clamp((A.three! - 0.1 - t) / 0.2);
    if (a <= 0) return;
    const k = this.termK(t);
    const e = ease.outCubic(clamp((t - A.two! - 0.3) / 0.45));
    c.save(); c.globalAlpha = a; c.translate(1096 + 120 * (1 - e), 690);
    c.fillStyle = 'rgba(10,13,20,0.95)'; S.rr(c, 0, 0, 790, 250, 26); c.fill();
    ['#ff6a55', '#ffd23f', '#4be38a'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(36 + i * 32, 34, 9, 0, TAU); c.fill(); });
    S.txt(c, 'your computer', 760, 42, 28, S.B5, '#8a93a8', 'right');
    const l1 = '$ adb connect 192.168.1.50:5555', l2 = '$ adb install -r FreeMyTV.apk';
    S.txt(c, l1.slice(0, Math.round(clamp(k / 0.4) * l1.length)), 36, 110, 38, S.MONO, '#eef3fa');
    if (k > 0.45) S.txt(c, l2.slice(0, Math.round(clamp((k - 0.45) / 0.4) * l2.length)), 36, 166, 38, S.MONO, '#eef3fa');
    if (k >= 0.95) S.txt(c, 'Success', 36, 222, 38, S.MONO, '#4be38a');
    c.restore();
  }

  /** the remote's Home button, held up at the corner as it is pressed */
  private homeRemote(c: C, t: number, t0: number) {
    const inK = ease.outCubic(clamp((t - t0 + 0.4) / 0.25)), outK = ease.inCubic(clamp((t - t0 - 0.9) / 0.3));
    if (t < t0 - 0.4 || outK >= 1) return;
    const press = clamp((t - t0) / 0.08) * clamp((t0 + 0.22 - t) / 0.1);
    c.save(); c.translate(1822, 722 + 430 * (1 - inK) + 430 * outK); c.rotate(-0.07);
    c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
    c.fillStyle = '#1d2130'; S.rr(c, -82, -20, 164, 520, 72); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 3; S.rr(c, -82, -20, 164, 520, 72); c.stroke();
    c.save(); c.translate(0, 68); c.scale(1 - 0.12 * press, 1 - 0.12 * press);
    c.fillStyle = '#eef3fa'; c.beginPath(); c.arc(0, 0, 54, 0, TAU); c.fill();
    c.strokeStyle = '#0b0e1a'; c.lineWidth = 8; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-24, 1); c.lineTo(0, -21); c.lineTo(24, 1); c.moveTo(-17, -5); c.lineTo(-17, 19); c.lineTo(17, 19); c.lineTo(17, -5); c.stroke();
    c.restore();
    S.txt(c, 'HOME', 0, 170, 32, S.B9, '#eef3fa', 'center', 3);
    if (t > t0 && t < t0 + 0.4) { const k = (t - t0) / 0.4; c.strokeStyle = `rgba(111,211,255,${1 - k})`; c.lineWidth = 8; c.beginPath(); c.arc(0, 68, 58 + 80 * k, 0, TAU); c.stroke(); }
    c.restore();
  }

  /** a key phrase set as type, not another pill: letters rise out of a dark plate one after another and settle */
  private kinetic(c: C, s: string, cx: number, y: number, size: number, col: string, t: number, t0: number, t1: number) {
    if (t < t0 || t > t1) return;
    const out = ease.inCubic(clamp((t - t1 + 0.2) / 0.2)), a = clamp((t - t0) / 0.12) * (1 - out);
    c.save();
    c.font = font(S.B9, size); c.letterSpacing = '0px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const sp = size * 0.015 + size * 0.09 * (1 - ease.outCubic(clamp((t - t0) / 0.6)));
    const ws = [...s].map((ch) => c.measureText(ch).width + sp);
    const total = ws.reduce((p, q) => p + q, 0) - sp;
    const x0 = cx - total / 2, px = x0 - size * 0.42, pw = total + size * 0.84;
    c.globalAlpha = 0.9 * a; c.fillStyle = '#080a14'; S.rr(c, px, y - size * 1.02, pw, size * 1.36, size * 0.3); c.fill();
    S.rr(c, px, y - size * 1.02, pw, size * 1.36, size * 0.3); c.clip();
    let x = x0;
    const stagger = Math.min(0.028, 0.3 / s.length);
    [...s].forEach((ch, i) => {
      const q = clamp((t - t0 - i * stagger) / 0.36);
      if (q > 0) { c.globalAlpha = a * clamp(q * 3); c.fillStyle = col; c.fillText(ch, x, y + size * 0.9 * (1 - ease.outBack(q)) - size * 0.25 * out); }
      x += ws[i]!;
    });
    c.restore();
  }

  override draw(c: C, f: Frame) {
    const t = f.t, A = this.A;
    this.stageWorld(t);
    const tag = (s: string, x: number, align: 'left' | 'right', col: string, a = 1) => {
      if (a <= 0) return;
      const w = measure(s, S.B7, 28, 2) + 44;
      const x0 = align === 'right' ? x - w : x;
      c.save(); c.globalAlpha = a;
      c.fillStyle = 'rgba(8,10,20,0.82)'; S.rr(c, x0, 20, w, 50, 25); c.fill();
      S.txt(c, s, x0 + 22, 54, 28, S.B7, col, 'left', 2);
      c.restore();
    };
    const fade = (a: number, b: number) => clamp((t - a) / 0.2) * clamp((b - t) / 0.2);
    // the name from frame 0, and the recreated-art tag (the after screens credit their source for their first seconds)
    tag('FREE MY TV', 40, 'left', '#eef3fa', Math.max(clamp((A.nameAt! - t) / 0.2), fade(A.trickAt! - 0.05, A.sub! - 0.1)));
    // the two right-hand tags take turns, so one is gone before the other appears
    const ca = A.tv3! + 0.45, cb = A.tv3! + 3.6, done = clamp((A.sub! - 0.1 - t) / 0.2);
    tag('ILLUSTRATION', 1880, 'right', '#aab3cc', Math.min(done, 1 - clamp((t - ca + 0.2) / 0.2) * clamp((cb + 0.2 - t) / 0.2)));
    tag('ILLUSTRATION · AFTER THE PROJECT\u2019S SCREENSHOTS', 1880, 'right', '#aab3cc', Math.min(done, fade(ca, cb)));

    // hook: the headline is complete from frame 0 (the thumbnail's words) and settles; it leaves as the banner is named
    if (t < A.ad! + 0.05) {
      const full = 'PAID FOR THIS?';
      const a = clamp((A.ad! + 0.05 - t) / 0.3);
      const settle = 1 + 0.06 * (1 - ease.outCubic(clamp(t / 0.3)));
      c.save(); c.globalAlpha = a; c.translate(960, 86); c.scale(settle, settle);
      c.font = font(S.B9, 100); c.letterSpacing = '2px';
      const w = measure(full, S.B9, 100, 2), head = measure('PAID FOR ', S.B9, 100, 2);
      c.fillStyle = 'rgba(8,10,20,0.9)'; S.rr(c, -w / 2 - 42, -64, w + 84, 128, 30); c.fill();
      c.textAlign = 'left'; c.fillStyle = '#eef3fa'; c.fillText('PAID FOR ', -w / 2, 35);
      c.fillStyle = '#ffd23f'; c.fillText('THIS?', -w / 2 + head, 35);
      // a marker stroke under THIS? as the word "paid" lands
      const u = ease.outCubic(clamp((t - A.paid!) / 0.35));
      if (u > 0) { c.fillRect(-w / 2 + head, 46, (w - head) * u, 9); }
      c.letterSpacing = '0px';
      c.restore();
    }
    this.pill(c, 'there\u2019s a free fix', 960, 84, 52, '#6fd3ff', '#06111d', t, A.apps0! - 0.35, A.banner! - 0.18);
    // beat 2: pointers on the screen highlights, pinned to the TV so they move with it
    const onTv = (u: number, v: number) => this.room.project(-TVW / 2 + (u / S.SW) * TVW, TVY + TVH / 2 - (v / S.SH) * TVH, 0.03);
    const banner = onTv(1450, 330), picks = onTv(1500, 800), pushed = onTv(1440, 930);
    this.pill(c, 'sponsored banner', banner[0], banner[1], 48, '#ffd23f', '#1d1704', t, A.banner! - 0.1, A.picks! - 0.05);
    this.pill(c, 'sponsored picks', picks[0], picks[1], 48, '#ffd23f', '#1d1704', t, A.picks! + 0.05, A.apps! - 0.35);
    this.pill(c, 'your apps, pushed down  ▼', pushed[0], pushed[1], 48, '#eef3fa', '#0b0e1a', t, A.pushed!, A.helpAt! + 0.6);
    this.helpCard(c, t);
    // the reveal
    this.homeRemote(c, t, A.same!);
    this.kinetic(c, 'SAME TV', 960, 150, 84, '#6fd3ff', t, A.same! - 0.1, A.noBanner! - 0.05);
    this.pill(c, 'BANNER', 770, 122, 46, '#eef3fa', '#0b0e1a', t, A.banner4! - 0.25, A.apps4! - 0.1, { strike: (t - A.banner4!) / 0.25 });
    this.pill(c, 'SPONSORED ROWS', 1190, 122, 46, '#eef3fa', '#0b0e1a', t, A.rows! - 0.45, A.apps4! - 0.1, { strike: (t - A.rows!) / 0.25 });
    // the trick
    this.pill(c, 'blocks ads', 430, 130, 50, '#eef3fa', '#0b0e1a', t, A.block! - 0.25, A.switches! + 0.35, { strike: (t - A.block! - 0.05) / 0.3 });
    this.pill(c, 'switched off · not uninstalled', 430, 880, 46, '#ff6a55', '#220604', t, A.switches! + 0.4, A.emptyAt! - 0.05);
    // features
    this.pill(c, 'only from your apps', 1010, 120, 52, '#6fd3ff', '#06111d', t, A.trending!, A.pressDown! - 0.1);
    this.pill(c, 'picks need a free TMDB key', 960, 215, 38, '#151b2e', '#eef3fa', t, A.trending! + 0.3, A.pressDown! - 0.1);
    this.pill(c, 'press down ▼', 960, 120, 56, '#eef3fa', '#0b0e1a', t, A.down2! - 0.15, A.sunsetAt! + 0.1);
    this.kinetic(c, 'DARK AT SUNSET', 960, 160, 80, '#ffb35c', t, A.sunset! - 0.1, A.setupAt! - 0.1);
    // setup
    this.pill(c, 'Google TV · Android TV 8+', 1000, 122, 48, '#eef3fa', '#0b0e1a', t, A.android! - 0.35, A.one! - 0.05);
    this.minutes(c, t);
    const step = (n: number, from: number, to: number) => this.pill(c, `STEP ${n} / 3`, 56, 1000, 40, '#6fd3ff', '#06111d', t, from, to, { align: 'left' });
    step(1, A.one! - 0.05, A.two! - 0.05); step(2, A.two! - 0.05, A.three! - 0.05); step(3, A.three! - 0.05, A.nothing! - 0.05);
    this.wifiArc(c, t);
    this.terminal(c, t);
    const noRoot = (from: number, to: number) => this.pill(c, 'no root · nothing uninstalled', 1860, 122, 32, '#4be38a', '#052412', t, from, to, { align: 'right' });
    noRoot(A.one! - 0.05, A.two! - 0.1); noRoot(A.three!, A.nothing! - 0.1);
    this.kinetic(c, 'NOTHING UNINSTALLED', 960, 100, 76, '#4be38a', t, A.uninst! - 0.35, A.button! + 1.0);
    this.pill(c, 'one button back', 960, 760, 58, '#eef3fa', '#0b0e1a', t, A.button! - 0.05, A.crashAt! - 0.1);
    this.pill(c, 'keep USB debugging on for it', 960, 862, 36, '#ffb35c', '#241202', t, A.button! + 0.5, A.crashAt! - 0.1);
    // the catch, counted so the end is in sight (the number changes as each new card arrives)
    const catchN = t < A.castAt! + 0.05 ? 1 : t < A.voiceAt! ? 2 : t < A.protAt! - 0.05 ? 3 : 4;
    this.kinetic(c, `THE CATCH ${catchN}/4`, 960, 180, 72, '#ff6a55', t, A.catchW! - 0.1, A.outroAt! - 0.15);
    this.catchCards(c, t);
    // before / after: the labels sit under the TV, clear of its tiles
    this.pill(c, 'BEFORE', 340, 1014, 46, '#ffd23f', '#1d1704', t, A.outroAt! + 0.05, A.way! + 0.2, { align: 'center' });
    this.pill(c, 'AFTER', 1580, 1014, 46, '#6fd3ff', '#06111d', t, A.billboard! - 0.1, A.sub! - 0.1, { align: 'center' });

    // the small reminder mid-way, the big subscribe card at the end
    subscribe(c, t, A.setupAt! + 0.3, A.setupAt! + 2.8, { x: 1590, y: 165, s: 0.65, dark: true });
    const grow = 1 + 0.04 * ease.inOutQuad(clamp((t - A.sub!) / 4.5));
    if (t >= A.sub! - 0.25) {
      const k = clamp((t - A.sub! + 0.25) / 0.4);
      c.save(); c.globalAlpha = 0.975 * k; c.fillStyle = '#080a14'; c.fillRect(0, 0, 1920, 1080); c.restore();
      const glow = c.createRadialGradient(960, 520, 60, 960, 520, 660);
      glow.addColorStop(0, `rgba(111,211,255,${(0.13 + 0.05 * Math.sin(t * 2.4)) * k})`); glow.addColorStop(1, 'rgba(111,211,255,0)');
      c.fillStyle = glow; c.fillRect(0, 0, 1920, 1080);
    }
    // the end card grows slowly, so it never sits still
    c.save(); c.translate(960, 540); c.scale(grow, grow); c.translate(-960, -540);
    if (t >= A.sub! - 0.25) {
      const k = clamp((t - A.sub! + 0.25) / 0.4);
      this.pill(c, 'A NEW TOOL EVERY DAY', 960, 270, 62, '#eef3fa', '#0b0e1a', t, A.sub! - 0.1, 1e9);
      // the plate arrives before the text, so the link never sits on the tiles
      c.save(); c.globalAlpha = clamp(k * 2.5);
      c.fillStyle = 'rgba(8,10,20,0.97)'; S.rr(c, 430, 746, 1060, 126, 36); c.fill();
      c.globalAlpha = clamp(k * 2.5 - 0.4);
      S.txt(c, 'Free My TV · free, MIT · github.com/simbasjungles/free-my-tv', 960, 797, 36, S.B5, '#d3d9e6', 'center');
      S.txt(c, 'Not affiliated with Google, LG or Samsung', 960, 848, 34, S.B5, '#aab3c7', 'center');
      c.restore();
    }
    subscribe(c, t, A.sub!, this.ctx.audio.duration + 1, { x: 960, y: 520, s: 1.0, dark: true });
    c.restore();
    this.dust(c, t);
    this.captions(c, t);
  }

  /** "about ten minutes": a big ring that fills as it is said */
  private minutes(c: C, t: number) {
    const A = this.A;
    const a = clamp((t - A.ten! + 0.45) / 0.15) * clamp((A.one! - 0.05 - t) / 0.2);
    if (a <= 0) return;
    const p = ease.inOutCubic(clamp((t - A.ten! + 0.2) / 1.1));
    const k = ease.outBack(clamp((t - A.ten! + 0.45) / 0.4));
    c.save(); c.globalAlpha = a; c.translate(960, 560); c.scale(k, k);
    c.fillStyle = 'rgba(8,10,20,0.82)'; c.beginPath(); c.arc(0, 0, 215, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,179,92,0.25)'; c.lineWidth = 30; c.beginPath(); c.arc(0, 0, 170, 0, TAU); c.stroke();
    c.strokeStyle = '#ffb35c'; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 170, -Math.PI / 2, -Math.PI / 2 + TAU * p); c.stroke();
    S.txt(c, '10', 0, 30, 130, S.B9, '#eef3fa', 'center');
    S.txt(c, 'MINUTES', 0, 88, 40, S.B7, '#ffb35c', 'center', 4);
    c.restore();
    this.pill(c, 'about 10 min · README', 960, 930, 46, '#ffb35c', '#241202', t, A.ten! - 0.35, A.one! - 0.05);
  }

  private dust(c: C, t: number) {
    c.save();
    for (let i = 0; i < 46; i++) {
      const x = (hash(i, 3) * 1920 + t * (6 + 10 * hash(i, 4))) % 1920;
      const y = (hash(i, 5) * 1080 + 30 * Math.sin(t * 0.4 + i) - t * (3 + 5 * hash(i, 6)) + 10800) % 1080;
      c.globalAlpha = 0.05 + 0.08 * hash(i, 7);
      c.fillStyle = '#ffe2b8'; c.beginPath(); c.arc(x, y, 1.2 + 2 * hash(i, 8), 0, TAU); c.fill();
    }
    c.restore();
  }

  private captions(c: C, t: number) {
    drawCaps(c, this.chunks, t, {
      cx: 960, y: 1018, rise: 12,
      before: (ctx, b) => {
        ctx.save(); ctx.globalAlpha = 0.86 * b.a; ctx.fillStyle = '#05070d';
        ctx.beginPath(); ctx.roundRect(b.x - 26, b.y - b.size * 0.98, b.w + 52, b.size * 1.36, b.size * 0.22); ctx.fill(); ctx.restore();
      },
      word: (ctx, d) => {
        ctx.save(); ctx.globalAlpha = d.a * (d.state === 'future' ? 0.58 : 1);
        ctx.font = font(S.B7, d.size); ctx.textBaseline = 'alphabetic';
        if (d.state === 'on') {
          ctx.fillStyle = '#6fd3ff';
          ctx.beginPath(); ctx.roundRect(d.x - 7, d.y - d.size * 0.84, d.w + 14, d.size * 1.08, 10); ctx.fill();
          ctx.fillStyle = '#06111d';
        } else ctx.fillStyle = '#f4f6fb';
        ctx.fillText(d.s, d.x, d.y);
        ctx.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, A = this.A;
    const hit = (at: number, amp: number, hl = 0.09) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    const zoom = 1 + hit(A.tv0!, 0.012) + hit(A.ad!, 0.018) + hit(A.sponsored!, 0.012) + hit(A.same!, 0.014) + hit(A.tv3!, 0.016) + hit(A.k7! + 0.15, 0.012) + hit(A.stops!, 0.012) + hit(A.way!, 0.016);
    const sh = hit(A.pushed! + 0.2, 7, 0.07) + hit(A.crashes!, 7, 0.07) + hit(A.three2!, 7, 0.07) + hit(A.times!, 7, 0.07);
    return { bloom: 0.2, bloomThreshold: 0.93, vignette: 0.3, grain: 0.01, halation: 0.06, ca: 0.1, zoom, shake: [sh * Math.sin(t * 91), sh * Math.cos(t * 77)] };
  }

  /** calm frames: one sharp render per frame, reused for every sub-sample (the machine is shared) */
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    if (this.fast.some(([a, b]) => f.t >= a && f.t < b)) return super.render(f, out);
    const key = Math.round(f.t * 30), g = { ...f, t: key / 30 };
    if (this.cacheKey !== key) { super.render(g, this.cacheRT); this.cacheKey = key; }
    this.ctx.comp.draw(this.ctx.renderer, this.cacheRT.texture, out, { mode: 'replace', premult: false });
    return { hud: 0, ...this.post(g) };
  }
}
export { TVH, TVW };
