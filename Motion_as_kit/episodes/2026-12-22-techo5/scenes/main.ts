// TECHO5 video (theme `hearth`): a walnut shelf at night. BEFORE (cold blue): the Echo's sponsored screen, Amazon's own words about it.
// The word "again" floods the room amber: the same screen running TECHO5 (redrawn from the project's screenshots). One variable, `warm`,
// drives the whole colour script. Beats are keyed to the word times in data/lyrics.json.
//   0.0 hook (ads)  2.5 sponsored cards  5.9 the help page  9.7 the cloud  13.6 pivot (15.4 flood)  16.4 photos / weather / home
//   21.4 "say Alexa": your server, the lamp  24.2 TECHO5 + the swap  33.6 three steps  39.2 the trick  44.2 voice path  48.1 alarm / rollback
//   53.1 music / cameras / sunrise  59.2 the catch (brick)  67.0 models and limits  75.3 tablet app  80.9 before|after  84.7 subscribe
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import { ease, lerp, clamp, hash, TAU } from '@engine/util';
import { font, measure } from '@engine/type';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { Room, camAt, type CamKey, type RoomState, type V3 } from '@ep/room';
import { drawScreen, SW, SH, type ScreenState } from '@ep/screen';
import { type C, SANS, BOLD, BLACK, WIDE, rr, fill, text, softShadow, cloudShape, padlock, serverIcon } from '@ep/art';

const BONE = '#F4EBDD', ASH = '#A99787', INK = '#1A1410', AMBER = '#FF9A3C', EMBER = '#FFCF8F', COLD = '#63B8FF', RED = '#E5523B', GREEN = '#5FD38A';
const ob = (x: number) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x)));
const pr = (t: number, a: number, b: number, f: (x: number) => number = ease.outCubic) => f(clamp((t - a) / (b - a)));
const win = (t: number, a: number, b: number, fi = 0.2, fo = 0.2) => clamp((t - a) / fi) * clamp((b - t) / fo);
const mix = (a: string, b: string, k: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), clamp(k)).getHexString()}`;

export default class Techo5Video extends Stage {
  room!: Room;
  ms!: THREE.WebGLRenderTarget;
  keys: CamKey[] = [];
  chunks: CapChunk[] = [];
  private lastRoom = '';
  private lastUi = NaN;
  private frameRT!: THREE.WebGLRenderTarget;
  private frameKey = -1;
  private T: Record<string, number> = {};

  build() {
    this.room = new Room();
    const L = this.ctx.lyrics.lines;
    const at = (line: number, word: string, nth = 0) => {
      const k = word.toLowerCase().replace(/[^a-z0-9]/g, '');
      const ws = L[line]!.words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9]/g, '') === k);
      if (!ws[nth]) throw new Error(`no word '${word}' in line ${line}`);
      return ws[nth]!.start;
    };
    const T = this.T;
    Object.assign(T, {
      echo: at(0, 'Echo'), ads: at(0, 'ads.'), movies: at(1, 'Movies,'), shows: at(1, 'shows,'), products: at(1, 'products,'), marked: at(1, 'marked'), sponsored: at(1, 'Sponsored.'),
      amazon: at(2, 'Amazon'), cant: at(2, "can't"), off: at(2, 'off.'), but: at(2, 'But'), remove: at(2, 'remove'), system: at(2, 'system.'),
      right: at(3, 'Right'), recording: at(3, 'recording'), goes: at(3, 'goes'), cloud: at(3, 'cloud.'),
      now: at(4, 'Now'), again: at(4, 'without'),
      photos: at(5, 'photos'), clock: at(5, 'clock,'), weather: at(5, 'weather,'), smart: at(5, 'smart'), swipe2: at(5, 'swipe'),
      say: at(6, 'Say'), alexa: at(6, 'Alexa,'), server: at(6, 'server'), answers: at(6, 'answers.'),
      name: at(7, 'TECHO5:'), free: at(7, 'free,'), swaps: at(7, 'swaps'), small: at(7, 'small'), linux: at(7, 'Linux,'), over: at(7, 'over'), stars: at(7, 'stars.'),
      four: at(8, 'Four'), unlock: at(8, 'unlock'), download: at(8, 'download'), run: at(8, 'run'), add: at(8, 'add'), assistant: at(8, 'Assistant.'),
      trick: at(9, 'trick:'), block: at(9, 'block'), ads2: at(9, 'ads.'), replaces: at(9, 'replaces'), shows2: at(9, 'shows'),
      voice: at(10, 'voice'), home: at(10, 'Home'), not: at(10, 'not'), amazon2: at(10, 'Amazon.'),
      alarms: at(11, 'Alarms'), down: at(11, 'down.'), bad: at(11, 'bad'), rolls: at(11, 'rolls'), back: at(11, 'back.'),
      plays: at(12, 'plays'), airplay: at(12, 'AirPlay'), music: at(12, 'Music'), cameras: at(12, 'cameras,'), wakes: at(12, 'wakes'), sunrise: at(12, 'sunrise.'),
      catch: at(13, 'catch:'), boot: at(13, 'bootloader'), wipes: at(13, 'wipes'), turn: at(13, 'turn'), brick: at(13, 'brick,'), voids: at(13, 'voids'), warranty: at(13, 'warranty.'),
      fits: at(14, 'fits'), models: at(14, 'models,'), show5: at(14, '5'), show8: at(14, '8.'), no: at(14, 'No'), skills: at(14, 'skills'), shopping: at(14, 'shopping,'), hear: at(14, 'hear'),
      rather: at(15, 'Rather'), flash: at(15, 'flash'), app: at(15, 'app'), tablets: at(15, 'tablets.'),
      same1: at(16, 'Same'), same2: at(16, 'Same', 1), your: at(16, 'Your'), house: at(16, 'house.'),
      subscribe: at(17, 'Subscribe'),
    });
    T.flash0 = T.ads! + 0.42; // hook flash-forward to the free screen
    const end = this.ctx.audio.duration ?? 92.6;
    const k = (t: number, p: V3, l: V3, stop = false): CamKey => ({ t, p, l, stop });
    // the flip: tight on the ad screen, pull back into the room, flood it amber on "without", push back into the screen
    const match: V3[] = [[0, 1.34, 3.06], [0, 0.8615, 0.4164]]; // the 3D screen fills the frame exactly here
    this.keys = [
      k(0, [0.3, 2.1, 7.6], [0, 1.3, 0]),
      k(1.6, [0.2, 1.8, 6.0], [0, 1.15, 0], true),
      k(2.25, [0.2, 1.8, 6.0], [0, 1.15, 0], true),
      k(T.movies! + 0.5, [0.08, 1.14, 4.4], [0, 1.02, 0.3]),
      k(T.sponsored! + 0.5, [-0.04, 1.08, 4.18], [0, 1.0, 0.3]),
      k(T.amazon! + 0.65, [1.3, 1.6, 6.8], [1.3, 1.28, 0]),
      k(T.off! + 0.6, [1.26, 1.56, 6.6], [1.26, 1.26, 0]),
      k(T.system! + 0.1, [0.3, 1.6, 6.2], [0.2, 1.2, 0]),
      k(T.recording! - 0.2, [1.05, 2.15, 8.3], [1.05, 1.82, 0]),
      k(T.now! - 0.45, [0.95, 2.08, 8.0], [0.95, 1.78, 0]),
      k(T.now! + 0.6, [0.02, 1.1, 3.9], [0, 0.94, 0.35]),
      k(T.again! - 0.22, [0, 1.95, 9.2], [0, 1.32, 0], true),
      k(T.again! + 0.55, [0, 1.95, 9.2], [0, 1.32, 0], true),
      k(T.photos! - 0.1, match[0]!, match[1]!, true),
      k(T.say! - 0.25, [0.1, 2.3, 10.3], [0.1, 1.28, 0], true),
      k(T.name! - 0.35, [0.1, 2.16, 9.8], [0.1, 1.26, 0]),
      k(T.name! + 0.45, [-1.8, 1.75, 8.45], [-1.8, 1.36, 0]),
      k(T.four! - 0.35, [-1.8, 1.68, 7.9], [-1.8, 1.32, 0], true),
      k(T.trick! - 0.4, [-1.8, 1.68, 7.9], [-1.8, 1.32, 0], true),
      k(T.trick! + 0.2, [-0.3, 2.0, 8.8], [-0.3, 1.82, 0]),
      k(T.voice! - 0.3, [-0.3, 1.93, 8.4], [-0.3, 1.78, 0]),
      k(T.voice! + 0.4, [1.45, 2.0, 8.7], [1.45, 1.38, 0]),
      k(T.alarms! - 0.35, [1.4, 1.95, 8.35], [1.4, 1.36, 0], true),
      k(T.wakes! - 0.14, [0.7, 1.75, 7.2], [0, 1.1, 0], true),
      k(T.catch! - 0.25, [0, 1.5, 6.9], [0, 1.2, 0], true),
      k(T.brick! - 0.2, [0, 1.32, 5.8], [0, 1.06, 0]),
      k(T.fits! - 0.3, [0.12, 1.36, 6.0], [0, 1.06, 0], true),
      k(T.rather! - 0.1, [-1.75, 1.75, 8.6], [-1.75, 1.2, 0], true),
      k(T.same1! - 0.45, [-1.68, 1.68, 8.2], [-1.68, 1.17, 0]),
      // "your house": the after screen grows to fill the frame, then the camera pulls back into the room
      k(T.house! - 0.1, match[0]!, match[1]!, true),
      k(T.house! + 0.7, [-0.7, 2.35, 10.9], [-0.7, 1.45, 0]),
      k(end, [-0.7, 2.15, 9.3], [-0.7, 1.35, 0]),
    ];
    this.chunks = makeChunks(L, end, { fam: BOLD, size: 52, maxW: 1300, maxWords: 4, gap: 14, plan: L.map((l) => (l as { plan?: number[] }).plan ?? []), hold: 0.55 });
  }

  // ---------------------------------------------------------------- modes and state
  private mode(t: number): 'room' | 'ui' | 'steps' | 'split' | 'demo' | 'lineup' | 'ba' {
    const T = this.T;
    if (t >= T.photos! - 0.1 && t < T.say! - 0.22) return 'ui';
    if (t >= T.four! - 0.2 && t < T.trick! - 0.22) return 'steps';
    if (t >= T.alarms! - 0.2 && t < T.plays! - 0.16) return 'split';
    if (t >= T.plays! - 0.16 && t < T.wakes! - 0.12) return 'demo';
    if (t >= T.fits! - 0.14 && t < T.rather! - 0.12) return 'lineup';
    if (t >= T.same1! - 0.12 && t < T.house! - 0.1) return 'ba';
    return 'room';
  }

  /** windows where something in the 2D layer moves fast: redraw every motion-blur sample there, once per frame elsewhere */
  private fastAt(t: number) {
    const T = this.T;
    const at = (x: number, a: number, b: number): [number, number] => [x + a, x + b];
    // every 2D or object animation that moves more than a few px per frame (camera moves are detected on their own)
    const spans: [number, number][] = [
      [0.8, 1.35], at(T.flash0!, -0.05, 0.6), at(T.shows!, -0.1, 0.4), at(T.products!, -0.07, 0.43), at(T.off!, -0.05, 0.5),
      at(T.amazon!, 0, 0.65), at(T.remove!, -0.08, 0.14), at(T.system!, 0.05, 0.7), at(T.again!, -0.05, 0.6), at(T.photos!, -0.15, 0.55),
      at(T.weather!, -0.27, 0.23), at(T.smart!, -0.27, 0.23), at(T.swipe2!, -0.2, 0.3), at(T.say!, -0.25, 0.4), at(T.answers!, 0, 0.35),
      at(T.name!, -0.12, 0.55), at(T.swaps!, 0.7, 1.5), at(T.four!, -0.25, 0.45), at(T.trick!, -0.6, 0.1), at(T.replaces!, 0.4, 1.4), at(T.voice!, -0.45, 0.2),
      at(T.alarms!, -0.25, 0.25), at(T.plays!, -0.2, 0.35), at(T.cameras!, -0.5, 0.1), at(T.wakes!, -0.15, 0.2), at(T.boot!, -0.05, 0.4),
      at(T.brick!, -0.05, 0.5), at(T.warranty!, -0.1, 0.12), at(T.fits!, -0.26, 0.35), at(T.no!, -0.37, 0.02), at(T.flash!, -0.25, 0.6),
      at(T.same1!, -0.15, 0.25), at(T.house!, -0.62, -0.1),
    ];
    return spans.some(([a, b]) => t >= a && t <= b);
  }

  private screenState(t: number): ScreenState {
    const T = this.T;
    if (t < T.again!) {
      if (t >= T.flash0! && t < T.flash0! + 0.54) return { k: 'clock', photo: 0, time: '6:17' };
      let card = -1; // frame 0 is the brightest card; the first swipe brings in the movie
      const swipe = (a: number) => pr(t, a, a + 0.46, ease.inOutQuad); // eased once here: the screen draws it linearly
      card += swipe(0.83) + swipe(T.shows! - 0.08) + swipe(T.products! - 0.05) + swipe(T.off!) + swipe(T.recording! + 0.6);
      const sw = t < 1.6 ? 0.85 : T.off!;
      const touch = t >= sw - 0.05 && t < sw + 0.55 ? (t - sw + 0.05) / 0.6 : undefined;
      const glow = win(t, T.marked! - 0.05, T.sponsored! + 0.75, 0.12, 0.3);
      return { k: 'ads', card, glow, touch };
    }
    if (t < T.say! - 0.22) return this.uiState(t);
    if (t < T.answers!) return t < T.alexa! ? { k: 'clock', photo: 0, time: '6:18' } : { k: 'listen', level: win(t, T.alexa!, T.server!, 0.15, 0.3), heard: '"Living room lights"', time: '6:18' };
    if (t < T.name! - 0.1) return { k: 'answer', p: pr(t, T.answers!, T.answers! + 0.5) };
    if (t < T.trick! - 0.22) return { k: 'clock', photo: Math.max(0, t - T.name!) * 0.12, time: '6:19' };
    if (t < T.alarms! - 0.2) return t < T.voice! ? { k: 'clock', photo: 1, chips: pr(t, T.replaces! + 0.6, T.replaces! + 1.4), time: '6:19' } : { k: 'listen', level: win(t, T.voice!, T.amazon2!, 0.2, 0.4), time: '6:19' };
    if (t >= T.wakes! - 0.12 && t < T.catch! - 0.2) return { k: 'sunrise', p: this.sunAt(t), time: '6:20' };
    if (t < T.wipes! - 0.02) return { k: 'clock', photo: 2, time: '6:21' };
    if (t < T.fits! - 0.14) return { k: 'wipe', p: pr(t, T.wipes!, T.brick! - 0.15, ease.inOutCubic) };
    if (t < T.same1! - 0.12) return { k: 'clock', photo: 0, time: '6:21', chips: 0 };
    // the end card's photo cross-fades once so it never sits frozen
    return { k: 'clock', photo: 0.0 + pr(t, T.house!, T.house! + 1.2) + pr(t, 89.8, 91), time: '6:21', chips: pr(t, T.house! + 0.4, T.house! + 1.4) };
  }

  private sunAt(t: number) {
    return pr(t, this.T.wakes! - 0.05, this.T.catch! - 0.3, ease.inOutCubic);
  }

  /** the big "after" demo (lines 5) shown full screen */
  private uiState(t: number): ScreenState {
    const T = this.T;
    if (t < T.weather! - 0.05) return { k: 'clock', photo: pr(t, T.photos! + 0.1, T.photos! + 0.55) + pr(t, T.clock! - 0.05, T.clock! + 0.4), weather: pr(t, T.photos!, T.photos! + 0.5), time: '6:17' };
    if (t < T.smart! - 0.05) return { k: 'weather', p: pr(t, T.weather! - 0.05, T.weather! + 1.1, ease.linear) };
    if (t < T.swipe2! + 0.02) return { k: 'home', p: pr(t, T.smart! - 0.05, T.smart! + 0.9, ease.linear) };
    return { k: 'clock', photo: 2, time: '6:17', chips: pr(t, T.swipe2! + 0.05, T.swipe2! + 0.7) };
  }

  private warmAt(t: number) {
    const T = this.T;
    if (t >= T.same1! - 0.12 && t < T.house!) return 1;
    if (t >= T.again!) return pr(t, T.again!, T.again! + 0.3, ease.inOutCubic);
    // two teasers before the flip: the hook's flash-forward and "you can remove it"
    const ff = win(t, T.flash0!, T.flash0! + 0.54, 0.035, 0.05);
    const hope = 0.45 * win(t, T.remove! - 0.05, T.system! + 0.55, 0.2, 0.4);
    return Math.max(ff, hope);
  }

  private roomState(t: number): RoomState {
    const T = this.T;
    const catching = t >= T.catch! - 0.2 && t < T.fits! - 0.14;
    const brick = t >= T.brick! - 0.02 && t < T.fits! - 0.14 ? 1 : 0;
    const on = pr(t, T.again!, T.again! + 0.15); // the lamp clicks on with the flood
    let lamp = 0.65 * on;
    if (t >= T.say! - 0.22 && t < T.name! - 0.1) lamp = 0.08 + 0.92 * pr(t, T.answers! - 0.02, T.answers! + 0.15);
    else if (t >= T.name! - 0.1 && t < T.name! + 0.6) lamp = 1 - 0.35 * pr(t, T.name! - 0.1, T.name! + 0.6);
    // the lamp breathes a little on the end card so the room stays alive
    if (t >= T.house! - 0.05) lamp = (0.65 + 0.31 * pr(t, T.house! - 0.05, T.house! + 0.25)) * (1 + 0.04 * Math.sin(TAU * 0.4 * t));
    const title = win(t, T.name! - 0.1, T.four! - 0.2, 0.3, 0.2);
    const server = (t >= T.say! - 0.3 && t < T.name! - 0.1 ? pr(t, T.say! - 0.2, T.say! + 0.35, ease.linear) : 0)
      + (t >= T.voice! - 0.4 && t < T.alarms! - 0.2 ? pr(t, T.voice! - 0.4, T.voice! + 0.15, ease.linear) : 0);
    const tablet = t >= T.rather! - 0.12 && t < T.same1! - 0.12 ? pr(t, T.flash! - 0.2, T.flash! + 0.55, ease.linear) : 0;
    let hop = 0;
    for (const h of [T.answers!, T.brick!]) if (t > h && t < h + 0.35) hop = 0.1 * Math.sin((Math.PI * (t - h)) / 0.35);
    let dim = catching ? 0.35 * win(t, T.catch! - 0.2, T.fits!, 0.4, 0.3) : t >= T.four! - 0.2 && t < T.trick! - 0.22 ? 0.75 * (1 - pr(t, T.trick! - 0.5, T.trick! - 0.22)) : 0;
    // the sunrise plays in the room: dark first, then the screen's light and the wall glow climb from red to gold
    let glow: number | undefined, tint: string | undefined;
    if (t >= T.wakes! - 0.12 && t < T.catch! - 0.2) {
      const p = this.sunAt(t);
      dim = 0.95 - 0.55 * p; lamp = 0;
      glow = 0.3 + 1.0 * p;
      tint = mix('#C02A16', '#FFC56A', p);
    }
    // the flood: the screen's and the wall's light surge amber for a beat
    if (t >= T.again! && t < T.again! + 1) glow = 1 + 0.9 * this.warmAt(t) * (1 - pr(t, T.again! + 0.25, T.again! + 1, ease.linear));
    // the sunrise and catch shots are tight: the props at the edges would be cut in half
    const tight = t >= T.wakes! - 0.12 && t < T.fits! - 0.14;
    return { screen: this.screenState(t), warm: this.warmAt(t), lamp: clamp(lamp), shade: clamp(lamp) * (1 - 0.82 * title), server, tablet, brick, dim, glow, tint, hop, noLamp: t < T.now! || tight, noMug: t < T.now! || tight, noPlant: t < 5.6 || tight };
  }

  // ---------------------------------------------------------------- render (3D cached per frame, 2D redrawn per frame unless fast)
  private camSpeed(key: number) {
    const pose = (t: number) => {
      const c = camAt(this.keys, t);
      this.room.cam.position.set(...c.p); this.room.cam.lookAt(...c.l); this.room.cam.updateMatrixWorld(true);
      return [[-3, 0, 0], [0, 1, 0.4], [3, 0, 0], [-1.3, 1.6, 0.3], [1.3, 0.2, 0.5]].map((p) => this.room.proj(p as [number, number, number]));
    };
    const a = pose(key / 30), b = pose((key + 1) / 30);
    return Math.max(...a.map((p, i) => Math.hypot(p.x - b[i]!.x, p.y - b[i]!.y)));
  }

  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer: r, comp } = this.ctx;
    const key = Math.round(f.t * 30);
    const fast = this.fastAt(f.t);
    const mode = this.mode(f.t);
    const has3d = mode === 'room' || mode === 'steps';
    const moving = has3d && this.camSpeed(key) > 6;
    const t = fast ? f.t : key / 30;
    // a calm frame is composed once (3D + 2D) and only copied for each motion-blur sample: full-screen passes are the cost here
    const calm = !fast && !moving;
    if (calm && this.frameKey === key) {
      comp.draw(r, this.frameRT.texture, out, { mode: 'replace', opacity: 1, premult: false });
      return { hud: 0, ...this.post({ ...f, t }) };
    }
    if (!this.frameRT) this.frameRT = makeRT(W, H);
    const dst = calm ? this.frameRT : out;
    if (has3d) {
      const t3 = moving || fast ? f.t : key / 30;
      const c = camAt(this.keys, t3);
      this.room.cam.position.set(...c.p); this.room.cam.lookAt(...c.l); this.room.cam.updateMatrixWorld(true);
      const rs = this.roomState(t3);
      const sig = `${t3.toFixed(5)}`;
      if (!this.ms) this.ms = makeRT(W, H, { samples: 4 });
      if (sig !== this.lastRoom) {
        this.lastRoom = sig;
        this.room.setScreen(rs.screen, t3);
        this.room.apply(rs, t3);
        clearRT(r, this.ms, LIN.ink, 1);
        r.setRenderTarget(this.ms);
        r.render(this.room.scene, this.room.cam);
      }
      comp.draw(r, this.ms.texture, dst, { mode: 'replace', opacity: 1, premult: false });
    } else {
      clearRT(r, dst, LIN.ink);
    }
    if (t !== this.lastUi) {
      this.lastUi = t;
      const U = this.ui; U.clear();
      const c = U.ctx;
      // overlays that follow the 3D need the camera at this time
      const cp = camAt(this.keys, t);
      this.room.cam.position.set(...cp.p); this.room.cam.lookAt(...cp.l); this.room.cam.updateMatrixWorld(true);
      this.overlay(c, t, mode);
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0;
      U.upload();
    }
    comp.draw(r, this.ui.texture, dst);
    if (calm) { this.frameKey = key; comp.draw(r, this.frameRT.texture, out, { mode: 'replace', opacity: 1, premult: false }); }
    return { hud: 0, ...this.post({ ...f, t }) };
  }

  // ---------------------------------------------------------------- 2D helpers
  private label(c: C, s: string, x: number, y: number, a: number, o: { size?: number; bg?: string; fg?: string; rot?: number; align?: 'center' | 'left' | 'right'; clamp?: boolean } = {}) {
    if (a <= 0) return;
    const size = o.size ?? 34;
    c.save(); c.globalAlpha *= clamp(a);
    const w = measure(s, BOLD, size, 2) + size * 1.4, h = size * 1.9;
    const ox = o.align === 'left' ? 0 : o.align === 'right' ? -w : -w / 2;
    if (o.clamp) x = Math.min(Math.max(x, 48 - ox), W - 48 - w - ox);
    c.translate(x, y); c.rotate(o.rot ?? 0); const k = 0.85 + 0.15 * ob(a); c.scale(k, k);
    softShadow(c, ox, -h / 2, w, h, 12, 6, 0.12);
    rr(c, ox, -h / 2, w, h, 12); fill(c, o.bg ?? BONE);
    text(c, s, ox + w / 2, size * 0.35, size, BOLD, o.fg ?? INK, 'center', 2);
    c.restore();
  }

  /** each letter gives a small springy jump in turn from `t0`; the word is readable before that */
  private bounceText(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, t: number, t0: number, sp = 2) {
    c.save(); c.font = font(fam, size); c.letterSpacing = `${sp}px`;
    let cx = x - c.measureText(s).width / 2;
    c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    [...s].forEach((ch, i) => {
      const cw = c.measureText(ch).width;
      const p = clamp((t - t0 - i * 0.03) / 0.3);
      const up = p > 0 && p < 1 ? Math.sin(Math.PI * p) : 0;
      c.save(); c.translate(cx + cw / 2, y - up * size * 0.17); c.scale(1 + 0.07 * up, 1 + 0.07 * up); c.fillText(ch, 0, 0); c.restore();
      cx += cw;
    });
    c.letterSpacing = '0px'; c.restore();
  }

  private bigScreen(c: C, st: ScreenState, t: number, x: number, y: number, w: number, o: { bezel?: boolean; glow?: string; a?: number; clipR?: number } = {}) {
    const h = w / 2, k = w / SW;
    c.save(); c.globalAlpha *= o.a ?? 1;
    if (o.glow) {
      const g = c.createRadialGradient(x + w / 2, y + h / 2, w * 0.2, x + w / 2, y + h / 2, w * 0.85);
      g.addColorStop(0, o.glow); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    if (o.bezel !== false) {
      softShadow(c, x - 34, y - 34, w + 68, h + 68, 44, 18, 0.18);
      rr(c, x - 34, y - 34, w + 68, h + 68, 44); fill(c, '#0A0A0D');
      c.strokeStyle = '#3C3835'; c.lineWidth = 3; rr(c, x - 34, y - 34, w + 68, h + 68, 44); c.stroke();
    }
    c.save(); rr(c, x, y, w, h, o.clipR ?? 14); c.clip(); c.translate(x, y); c.scale(k, k); drawScreen(c, st, t); c.restore();
    c.restore();
  }

  private backdrop(c: C, warm: number) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, warm > 0.5 ? '#20150E' : '#0C1220'); g.addColorStop(1, warm > 0.5 ? '#120C08' : '#070A12');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }

  // ---------------------------------------------------------------- the beats
  private overlay(c: C, t: number, mode: string) {
    const T = this.T;
    if (mode === 'ui') this.uiBeat(c, t);
    if (mode === 'room') this.roomBeats(c, t);
    if (mode === 'steps') this.stepsBeat(c, t);
    if (mode === 'split') this.splitBeat(c, t);
    if (mode === 'demo') this.demoBeat(c, t);
    if (mode === 'lineup') this.lineupBeat(c, t);
    if (mode === 'ba') this.baBeat(c, t);
    this.captions(c, t);
    // tags: every recreated screen is an illustration (kept to the last frame)
    {
      const src = 'ILLUSTRATION';
      c.save(); c.font = font(BOLD, 24); c.letterSpacing = '3px'; const w = c.measureText(src).width + 36; c.letterSpacing = '0px';
      rr(c, W - 48 - w, 34, w, 46, 23); fill(c, 'rgba(10,8,6,0.66)');
      text(c, src, W - 48 - w + 18, 65, 24, BOLD, '#D9CCBC', 'left', 3);
      c.restore();
    }
    if (t >= T.subscribe!) {
      subscribe(c, t, T.subscribe!, this.ctx.audio.duration ?? 92.6, { x: 960, y: 232, s: 1.05 });
      const a = pr(t, T.subscribe! + 0.3, T.subscribe! + 0.8);
      this.label(c, 'TECHO5  ·  github.com/HuskerMinion/techo5', 960, 930, a, { size: 32, bg: 'rgba(20,14,10,0.9)', fg: EMBER });
      this.label(c, 'not affiliated with Amazon', 960, 1006, pr(t, T.subscribe! + 0.6, T.subscribe! + 1.1), { size: 24, bg: 'rgba(20,14,10,0.75)', fg: ASH });
    }
  }

  private roomBeats(c: C, t: number) {
    const T = this.T;
    // ---- hook
    if (t < 2.55) {
      // the headline clears before the flash-forward shows the same screen without ads
      const out = 1 - pr(t, T.flash0! - 0.16, T.flash0!, ease.inCubic);
      c.save(); c.globalAlpha = out;
      const words: [string, number][] = [['YOUR', 0.02], ['ECHO', T.echo!], ['SHOW', T.echo! + 0.3]];
      c.font = font(WIDE, 108); c.letterSpacing = '2px';
      const ws = words.map(([s]) => c.measureText(s).width);
      c.letterSpacing = '0px';
      let x = (W - (ws.reduce((a, b) => a + b, 0) + 2 * 36)) / 2;
      words.forEach(([s, at], i) => {
        const on = i === 0 ? 1 : 0.62 + 0.38 * pr(t, at - 0.08, at + 0.1);
        this.bounceText(c, s, x + ws[i]! / 2, 150, 108, WIDE, `rgba(244,235,221,${on})`, t, at - 0.05);
        x += ws[i]! + 36;
      });
      const h = ob(pr(t, T.ads! - 0.14, T.ads! + 0.18, ease.linear));
      c.save(); c.translate(W / 2, 300); c.scale(0.94 + 0.06 * h, 0.94 + 0.06 * h);
      this.bounceText(c, 'HAS ADS.', 0, 0, 150, BLACK, h > 0 ? '#FFFFFF' : 'rgba(255,255,255,0.72)', t, T.ads! - 0.2, 4);
      c.restore();
      if (t > T.ads!) { const s = 1 + 0.6 * (1 - pr(t, T.ads!, T.ads! + 0.16)); this.label(c, 'SPONSORED', W / 2 + 672, 246, pr(t, T.ads!, T.ads! + 0.08) * (1 - pr(t, T.flash0! - 0.1, T.flash0!)), { size: 40 * s, bg: RED, fg: '#FFFFFF', rot: -0.12 }); }
      c.restore();
    }
    // the name from frame 0; it turns into the promise when the screen flashes clean
    this.label(c, 'TECHO5 · free · for Echo Show 5 and 8, 1st + 2nd gen', 960, 1000, 1 - pr(t, T.flash0! - 0.12, T.flash0!), { size: 42, bg: AMBER });
    this.label(c, 'WITH TECHO5', 960, 1000, win(t, T.flash0!, T.flash0! + 0.54, 0.07, 0.04), { size: 46, bg: AMBER });
    // ---- movies, shows, products
    if (t >= T.movies! - 0.1 && t < T.amazon!) {
      const fadeOut = 1 - pr(t, T.amazon! - 0.3, T.amazon!);
      c.save(); c.globalAlpha = fadeOut;
      (['MOVIES', 'SHOWS', 'PRODUCTS'] as const).forEach((s, i) => {
        const at = [T.movies!, T.shows!, T.products!][i]!;
        this.label(c, s, 560 + i * 400, 118, pr(t, at - 0.04, at + 0.16, ease.linear), { size: 44, rot: [-0.04, 0.02, 0.05][i]! });
      });
      c.restore();
    }
    // ---- the help page quote, stamped and thrown away when the fix is promised
    if (t >= T.amazon! && t < T.system! + 0.7) {
      const off = pr(t, T.system! + 0.1, T.system! + 0.65, ease.inCubic);
      const a = pr(t, T.amazon! + 0.05, T.amazon! + 0.55) * (1 - off);
      const x = 1060 + (1 - pr(t, T.amazon! + 0.05, T.amazon! + 0.6)) * 160 + off * 420, y = 150 + off * 760;
      c.save(); c.globalAlpha = a; c.translate(x + 395, y + 320); c.rotate(0.018 + off * 0.4); c.translate(-(x + 395), -(y + 320));
      softShadow(c, x, y, 790, 640, 10, 16, 0.18);
      rr(c, x, y, 790, 640, 10); fill(c, '#F6F0E6');
      text(c, "AMAZON'S OWN HELP PAGE", x + 48, y + 66, 30, BOLD, '#8C5B2A', 'left', 4);
      c.fillStyle = '#D9CBB5'; c.fillRect(x + 48, y + 88, 694, 3);
      ['"The Echo Show displays recommendations', 'for new movies, shows, products, and more.', 'These ads are marked with Sponsored at', 'the bottom of the screen.'].forEach((s, i) => text(c, s, x + 48, y + 140 + i * 40, 30, SANS, '#8A7C6B'));
      const hi = pr(t, T.cant! - 0.05, T.off! + 0.25, ease.inOutCubic);
      c.fillStyle = 'rgba(255,184,70,0.85)';
      c.font = font(BLACK, 56);
      ["You can't turn off", 'these ads,'].forEach((s, i) => {
        const w = c.measureText(s).width, k = clamp(hi * 2 - i);
        c.fillStyle = 'rgba(255,184,70,0.85)'; c.fillRect(x + 40, y + 312 + i * 68, (w + 16) * k, 64);
        text(c, s, x + 48, y + 362 + i * 68, 56, BLACK, '#160F08');
        c.font = font(BLACK, 56);
      });
      ['but you can skip an ad by swiping from', 'right to the left on the screen."'].forEach((s, i) => text(c, s, x + 48, y + 490 + i * 40, 30, SANS, '#8A7C6B'));
      text(c, 'amazon.com, Customer Service help  ·  read 22 Dec 2026', x + 48, y + 608, 22, SANS, '#7A6A57');
      const st = pr(t, T.remove! - 0.06, T.remove! + 0.12, ease.inCubic);
      if (st > 0) {
        // below the highlighted sentence, which stays readable
        c.save(); c.translate(x + 420, y + 516); c.rotate(-0.16); const k = 2.2 - 1.2 * st; c.scale(k, k); c.globalAlpha *= clamp(st * 1.6);
        rr(c, -360, -80, 720, 160, 22); fill(c, 'rgba(246,240,230,0.88)'); c.strokeStyle = RED; c.lineWidth = 14; rr(c, -360, -80, 720, 160, 22); c.stroke();
        text(c, 'REMOVE IT', 0, 36, 104, BLACK, RED, 'center', 4);
        c.restore();
      }
      c.restore();
    }
    // ---- the cloud
    if (t >= T.right! - 0.1 && t < T.now! - 0.3) {
      const a = 1 - pr(t, T.now! - 0.65, T.now! - 0.3);
      c.save(); c.globalAlpha = a;
      const cx = 1420, cy = 300;
      const grow = ob(pr(t, T.right! - 0.1, T.right! + 0.4, ease.linear));
      // the cloud swallows the recording: one pulse on 'cloud'
      const gulp = 1 + 0.15 * win(t, T.cloud! - 0.02, T.cloud! + 0.45, 0.16, 0.28);
      c.save(); c.translate(cx, cy); c.scale(grow * gulp, grow * gulp); c.fillStyle = 'rgba(150,190,255,0.16)'; cloudShape(c, 0, 0, 190); c.fill(); c.strokeStyle = COLD; c.lineWidth = 5; cloudShape(c, 0, 0, 190); c.stroke(); c.restore();
      this.label(c, "AMAZON'S CLOUD", cx, cy + 150, pr(t, T.right!, T.right! + 0.3, ease.linear), { size: 36, bg: '#0F1B33', fg: '#BFD8FF' });
      const src = this.room.proj([0, 1.72, 0.2]);
      const k = pr(t, T.goes! - 0.3, T.cloud! + 0.1, ease.inOutCubic);
      const qx = (src.x + cx) / 2 - 80, qy = Math.min(src.y, cy) - 220;
      const pt = (u: number) => ({ x: (1 - u) * (1 - u) * src.x + 2 * (1 - u) * u * qx + u * u * (cx - 30), y: (1 - u) * (1 - u) * src.y + 2 * (1 - u) * u * qy + u * u * (cy + 10) });
      c.strokeStyle = 'rgba(99,184,255,0.55)'; c.lineWidth = 4; c.setLineDash([10, 14]); c.lineDashOffset = -t * 80; c.beginPath();
      for (let i = 0; i <= 30; i++) { const p = pt((i / 30) * pr(t, T.recording!, T.goes!)); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }
      c.stroke(); c.setLineDash([]);
      const chip = pt(k);
      const wob = pr(t, T.recording! - 0.05, T.recording! + 0.2);
      c.save(); c.translate(chip.x, chip.y); c.scale(wob, wob);
      rr(c, -150, -46, 300, 92, 46); fill(c, '#E9F2FF');
      for (let i = 0; i < 16; i++) { const h = 10 + 40 * Math.abs(Math.sin(i * 1.7 + t * 11)) * Math.sin((Math.PI * (i + 1)) / 17); c.fillStyle = '#2E6FD6'; c.fillRect(-112 + i * 11, -h / 2, 6, h); }
      c.fillStyle = RED; c.beginPath(); c.arc(100, 0, 12, 0, TAU); c.fill();
      c.restore();
      this.label(c, 'amazon.com: "…is sent to Amazon\'s cloud"', 96, 150, pr(t, T.recording! + 0.4, T.recording! + 0.9), { size: 30, align: 'left', bg: 'rgba(12,18,34,0.92)', fg: '#D6E4FF' });
      c.restore();
    }
    // ---- the pivot: "now watch ... without Amazon"
    if (t >= T.now! - 0.05 && t < T.again!) {
      const a = pr(t, T.now!, T.now! + 0.2) * (1 - pr(t, T.again! - 0.2, T.again!));
      this.label(c, 'THE EXACT SAME SCREEN', 960, 150, a, { size: 40, bg: '#0F1B33', fg: '#FFFFFF' });
    }
    if (t >= T.again! && t < T.photos!) this.label(c, 'AFTER: NO AMAZON', 960, 150, pr(t, T.again!, T.again! + 0.18, ease.linear) * (1 - pr(t, T.photos! - 0.25, T.photos! - 0.08)), { size: 48, bg: AMBER });
    // ---- the sunrise, in the room
    if (t >= T.wakes! - 0.12 && t < T.catch! - 0.2) this.label(c, 'A SUNRISE BEFORE THE ALARM', 960, 110, pr(t, T.wakes!, T.wakes! + 0.3, ease.linear) * (1 - pr(t, T.catch! - 0.4, T.catch! - 0.2)), { size: 44, bg: AMBER });
    // ---- say Alexa: your server answers
    if (t >= T.say! - 0.22 && t < T.name! - 0.1) {
      const out = 1 - pr(t, T.name! - 0.2, T.name!);
      c.save(); c.globalAlpha = out;
      const dev = this.room.proj([0, 1.8, 0.2]), srv = this.room.proj([2.75, 0.55, 0.2]), lampP = this.room.proj([-4.3, 3.2, -1.6]);
      const b = ob(pr(t, T.alexa! - 0.12, T.alexa! + 0.2, ease.linear));
      if (b > 0) {
        c.save(); c.translate(dev.x - 250, dev.y - 150); c.scale(b, b);
        rr(c, -250, -62, 500, 124, 40); fill(c, BONE); c.beginPath(); c.moveTo(150, 58); c.lineTo(215, 116); c.lineTo(214, 52); c.closePath(); c.fill();
        text(c, '"Alexa..."', 0, 24, 66, BLACK, INK, 'center');
        c.restore();
      }
      const k = pr(t, T.alexa! + 0.25, T.server! + 0.15, ease.inOutCubic);
      if (k > 0) {
        const p0 = { x: dev.x + 40, y: dev.y - 10 }, p1 = { x: srv.x, y: srv.y - 30 }, qx = (p0.x + p1.x) / 2, qy = p0.y - 190;
        const pt = (u: number) => ({ x: (1 - u) ** 2 * p0.x + 2 * (1 - u) * u * qx + u * u * p1.x, y: (1 - u) ** 2 * p0.y + 2 * (1 - u) * u * qy + u * u * p1.y });
        c.strokeStyle = 'rgba(255,184,90,0.9)'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath();
        for (let i = 0; i <= 30; i++) { const p = pt((i / 30) * k); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }
        c.stroke();
        for (let d = 0; d < 5; d++) { const u = ((t * 1.7 + d / 5) % 1) * k; const p = pt(u); c.fillStyle = '#FFE7C2'; c.beginPath(); c.arc(p.x, p.y, 9, 0, TAU); c.fill(); }
      }
      // the server is named as it answers; the lamp tag comes with the light
      const a = pr(t, T.server!, T.server! + 0.25, ease.linear);
      if (a > 0) this.label(c, 'YOUR OWN SERVER ANSWERS', srv.x + 20, srv.y + 150, a, { size: 34, bg: AMBER, fg: INK, clamp: true });
      const lit = pr(t, T.answers! - 0.02, T.answers! + 0.13, ease.linear);
      if (lit > 0) this.label(c, 'LIGHTS ON', lampP.x + 200, Math.max(110, lampP.y - 10), lit, { size: 34, bg: BONE, align: 'left', clamp: true });
      c.restore();
    }
    // ---- the name, the swap, the stars
    if (t >= T.name! - 0.3 && t < T.four! - 0.2) {
      const out = 1 - pr(t, T.four! - 0.45, T.four! - 0.2);
      c.save(); c.globalAlpha = out;
      const g = c.createLinearGradient(0, 0, 1100, 0); g.addColorStop(0, 'rgba(12,8,5,0.82)'); g.addColorStop(0.7, 'rgba(12,8,5,0.6)'); g.addColorStop(1, 'rgba(12,8,5,0)');
      c.globalAlpha = out * pr(t, T.name! - 0.3, T.name!); c.fillStyle = g; c.fillRect(0, 0, 1100, H); c.globalAlpha = out;
      // the name rises letter by letter out of a slot
      c.save(); c.beginPath(); c.rect(90, 100, 1240, 232); c.clip();
      c.font = font(WIDE, 210);
      let x = 112;
      [...'TECHO5'].forEach((ch, i) => {
        const a = pr(t, T.name! - 0.1 + i * 0.05, T.name! + 0.26 + i * 0.05, ease.linear);
        const w = c.measureText(ch).width;
        if (a > 0) text(c, ch, x, 300 + (1 - ease.outBack(a)) * 240, 210, WIDE, i === 5 ? AMBER : BONE);
        c.font = font(WIDE, 210); x += w + 2;
      });
      c.restore();
      this.label(c, 'FREE', 120, 388, pr(t, T.free! - 0.05, T.free! + 0.2, ease.linear), { size: 38, align: 'left', bg: AMBER });
      this.label(c, 'OPEN SOURCE', 300, 388, pr(t, T.free! + 0.45, T.free! + 0.7, ease.linear), { size: 38, align: 'left' });
      this.label(c, 'MIT LICENCE', 684, 388, pr(t, T.free! + 0.9, T.free! + 1.15, ease.linear), { size: 38, align: 'left', bg: '#2A211A', fg: EMBER });
      // the swap: Amazon's system struck out (after it has been read), a small Linux swaps in on the same spot
      const strike = pr(t, T.swaps! + 0.15, T.swaps! + 0.45);
      const out2 = pr(t, T.swaps! + 0.75, T.swaps! + 1.0, ease.inCubic);
      const in2 = pr(t, T.swaps! + 0.95, T.swaps! + 1.35, ease.outBack), in3 = pr(t, T.swaps! + 1.05, T.swaps! + 1.45, ease.outBack);
      const block = (s: string, sub: string, x0: number, y: number, col: string, fg: string, a: number) => {
        if (a <= 0) return;
        c.save(); c.globalAlpha *= clamp(a);
        rr(c, x0, y, 640, 108, 20); fill(c, col);
        text(c, s, x0 + 34, y + 68, 46, BLACK, fg);
        text(c, sub, x0 + 612, y + 66, 26, SANS, fg, 'right');
        c.restore();
      };
      const a0 = pr(t, T.swaps! - 0.5, T.swaps! - 0.15);
      block('Alexa', "Amazon's assistant", 112, 462 + 40 * out2, '#1B2A4A', '#D6E4FF', a0 * (1 - out2));
      block('Fire OS', 'Android', 112, 588 + 40 * out2, '#1B2A4A', '#D6E4FF', a0 * (1 - out2));
      if (strike > 0 && out2 < 1) {
        c.strokeStyle = RED; c.lineWidth = 7; c.lineCap = 'round'; c.globalAlpha = 0.65 * out * (1 - out2);
        for (const y of [516, 642]) { c.beginPath(); c.moveTo(124, y + 40 * out2); c.lineTo(124 + 616 * strike, y - 6 + 40 * out2); c.stroke(); }
        c.globalAlpha = out;
      }
      block('One program', 'runs the whole device', 112, 462 + 60 * (1 - in2), AMBER, INK, 1.5 * in2);
      block('Alpine Linux', 'instead of Fire OS', 112, 588 + 60 * (1 - in3), BONE, INK, 1.5 * in3);
      // stars (the count lands early enough to be read)
      const s = pr(t, T.over!, T.stars! - 0.35, ease.outCubic);
      if (t > T.over! - 0.1) {
        const a = pr(t, T.over! - 0.1, T.over! + 0.2);
        c.save(); c.globalAlpha *= a;
        rr(c, 112, 732, 640, 130, 20); fill(c, 'rgba(24,17,12,0.94)'); c.strokeStyle = 'rgba(255,207,143,0.45)'; c.lineWidth = 3; rr(c, 112, 732, 640, 130, 20); c.stroke();
        c.save(); c.translate(180, 798); c.scale(1 + 0.25 * (1 - pr(t, T.stars!, T.stars! + 0.3)) * (t > T.stars! ? 1 : 0), 1 + 0.25 * (1 - pr(t, T.stars!, T.stars! + 0.3)) * (t > T.stars! ? 1 : 0));
        c.fillStyle = '#FFC54A'; c.beginPath(); for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? 16 : 38; c.lineTo(Math.cos(an) * rad, Math.sin(an) * rad); } c.closePath(); c.fill(); c.restore();
        text(c, Math.round(1600 + 253 * s).toLocaleString('en-US'), 236, 822, 72, BLACK, BONE);
        text(c, 'GitHub stars', 468, 794, 30, BOLD, EMBER);
        text(c, 'as of 22 Dec 2026', 468, 836, 26, SANS, ASH);
        c.restore();
        this.label(c, 'github.com/HuskerMinion/techo5', 112, 910, pr(t, T.over! + 0.4, T.over! + 0.8), { size: 28, align: 'left', bg: 'rgba(24,17,12,0.9)', fg: EMBER });
      }
      c.restore();
    }
    // ---- the trick: not blocked, replaced
    if (t >= T.trick! - 0.22 && t < T.voice! - 0.4) {
      const out = 1 - pr(t, T.voice! - 0.7, T.voice! - 0.45);
      c.save(); c.globalAlpha = out;
      this.label(c, 'THE TRICK', 160, 150, pr(t, T.trick! - 0.15, T.trick! + 0.15, ease.linear), { size: 44, align: 'left', bg: AMBER });
      const blockA = pr(t, T.block! - 0.25, T.block!, ease.linear) * (1 - pr(t, T.replaces! - 0.3, T.replaces!));
      if (blockA > 0) {
        c.save(); c.globalAlpha *= blockA; c.translate(960, 360); c.scale(1.38, 1.38);
        // ad cards hammering on a shield that only hides them
        for (let i = 0; i < 6; i++) {
          const ph = (t * 1.6 + i * 0.19) % 1;
          const x = lerp(i % 2 ? 430 : -430, i % 2 ? 205 : -205, ease.inQuad(clamp(ph * 1.6))) + (ph > 0.62 ? (i % 2 ? 1 : -1) * (ph - 0.62) * 300 : 0);
          const y = -70 + i * 36 + (ph > 0.62 ? (ph - 0.62) * 260 : 0);
          c.save(); c.translate(x, y); c.rotate((i % 2 ? 0.2 : -0.2) * (ph > 0.62 ? 3 * (ph - 0.62) : 0.2));
          rr(c, -80, -34, 160, 68, 12); fill(c, ['#B0246A', '#1AA38C', '#FF6A00', '#FFB31E'][i % 4]!); text(c, 'AD', 0, 14, 36, BLACK, '#FFFFFF', 'center'); c.restore();
        }
        c.fillStyle = 'rgba(99,184,255,0.22)'; c.strokeStyle = COLD; c.lineWidth = 6;
        c.beginPath(); c.moveTo(0, -130); c.quadraticCurveTo(110, -110, 110, -100); c.lineTo(100, 30); c.quadraticCurveTo(60, 110, 0, 140); c.quadraticCurveTo(-60, 110, -100, 30); c.lineTo(-110, -100); c.quadraticCurveTo(-110, -110, 0, -130); c.closePath(); c.fill(); c.stroke();
        text(c, 'AD BLOCKER', 0, 16, 30, BLACK, '#FFFFFF', 'center', 2);
        const x = pr(t, T.ads2! - 0.05, T.ads2! + 0.2);
        c.strokeStyle = RED; c.lineWidth = 22; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-150, -120); c.lineTo(-150 + 300 * x, -120 + 240 * x); c.stroke();
        c.restore();
      }
      // the old system sits long enough to be read, then flies off as TECHO5 takes its place
      const sa = pr(t, T.replaces! - 0.15, T.replaces! + 0.05, ease.linear);
      const r = pr(t, T.replaces! + 0.45, T.replaces! + 1.1, ease.inOutCubic);
      if (sa > 0) {
        const dev = this.room.proj([0, 1.8, 0.2]);
        const slab = (x: number, y: number, col: string, s: string, sub: string, fg: string, a: number) => {
          c.save(); c.globalAlpha *= a; c.translate(x, y); rr(c, -230, -52, 460, 104, 18); fill(c, col); text(c, s, 0, 0, 40, BLACK, fg, 'center'); text(c, sub, 0, 38, 30, SANS, fg, 'center'); c.restore();
        };
        slab(dev.x - r * 640, dev.y - 130 - r * 90, '#1B2A4A', 'Fire OS + Alexa', 'the system that shows the ads', '#D6E4FF', sa * (1 - pr(t, T.replaces! + 0.8, T.replaces! + 1.1)));
        const inx = pr(t, T.replaces! + 0.8, T.replaces! + 1.35, ease.outBack);
        slab(dev.x + (1 - inx) * 700, dev.y - 130, AMBER, 'TECHO5', 'Linux + one program', INK, pr(t, T.replaces! + 0.8, T.replaces! + 0.95));
      }
      this.label(c, 'NOT HIDDEN. REPLACED.', 960, 150, pr(t, T.replaces! + 0.3, T.replaces! + 0.5, ease.linear), { size: 52, bg: BONE });
      c.restore();
    }
    // ---- where your voice goes
    if (t >= T.voice! - 0.4 && t < T.alarms! - 0.2) {
      const out = 1 - pr(t, T.alarms! - 0.45, T.alarms! - 0.2);
      c.save(); c.globalAlpha = out;
      const dev = this.room.proj([0.6, 1.8, 0.2]), srv = this.room.proj([2.75, 0.62, 0.2]);
      const k = pr(t, T.voice!, T.home! + 0.2, ease.inOutCubic);
      const p0 = { x: dev.x, y: dev.y - 6 }, p1 = { x: srv.x, y: srv.y - 34 }, qx = (p0.x + p1.x) / 2, qy = p0.y - 210;
      const pt = (u: number) => ({ x: (1 - u) ** 2 * p0.x + 2 * (1 - u) * u * qx + u * u * p1.x, y: (1 - u) ** 2 * p0.y + 2 * (1 - u) * u * qy + u * u * p1.y });
      c.strokeStyle = AMBER; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath();
      for (let i = 0; i <= 30; i++) { const p = pt((i / 30) * k); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }
      c.stroke();
      for (let d = 0; k > 0.02 && d < 6; d++) { const p = pt(((t * 1.3 + d / 6) % 1) * k); c.fillStyle = '#FFE7C2'; c.beginPath(); c.arc(p.x, p.y, 10, 0, TAU); c.fill(); }
      // Amazon's cloud and the struck path go under the label
      const na = pr(t, T.not! - 0.35, T.not!);
      if (na > 0) {
        c.save(); c.globalAlpha *= na; const cx = 1660, cy = 215;
        c.strokeStyle = 'rgba(99,184,255,0.7)'; c.lineWidth = 5; c.setLineDash([10, 14]); c.beginPath(); c.moveTo(p0.x + 40, p0.y - 40); c.quadraticCurveTo(1000, 90, cx - 170, cy); c.stroke(); c.setLineDash([]);
        c.fillStyle = 'rgba(150,190,255,0.14)'; cloudShape(c, cx, cy, 120); c.fill(); c.strokeStyle = COLD; c.lineWidth = 4; cloudShape(c, cx, cy, 120); c.stroke();
        text(c, 'AMAZON', cx, cy + 14, 40, BLACK, '#BFD8FF', 'center', 2);
        const x = pr(t, T.amazon2! - 0.05, T.amazon2! + 0.18);
        c.strokeStyle = RED; c.lineWidth = 20; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx - 100, cy - 90); c.lineTo(cx - 100 + 200 * x, cy - 90 + 180 * x); c.stroke();
        if (x >= 1) { c.beginPath(); const y2 = pr(t, T.amazon2! + 0.14, T.amazon2! + 0.3); c.moveTo(cx + 100, cy - 90); c.lineTo(cx + 100 - 200 * y2, cy - 90 + 180 * y2); c.stroke(); }
        c.restore();
      }
      if (k > 0.45) { const mid = pt(0.5); c.save(); c.translate(mid.x, mid.y - 14); c.fillStyle = BONE; c.beginPath(); c.arc(0, 0, 44, 0, TAU); c.fill(); padlock(c, 0, -6, 34, 0, '#1A1410', BONE); c.restore(); this.label(c, 'ENCRYPTED, TO YOUR OWN HOME ASSISTANT', mid.x, mid.y - 110, pr(t, T.home!, T.home! + 0.3, ease.linear), { size: 30 }); }
      c.restore();
    }
    // ---- the catch
    if (t >= T.catch! - 0.2 && t < T.fits! - 0.14) {
      const s = ob(pr(t, T.catch! - 0.02, T.catch! + 0.22, ease.linear));
      if (s > 0) {
        c.save(); c.translate(336, 190); c.rotate(-0.06); c.scale(s, s);
        rr(c, -276, -80, 552, 160, 16); fill(c, AMBER); c.strokeStyle = INK; c.lineWidth = 8; rr(c, -260, -64, 520, 128, 10); c.stroke();
        text(c, 'THE CATCH', 0, 25, 68, BLACK, INK, 'center', 3);
        c.restore();
      }
      this.label(c, 'THE UNLOCK: A BOOTLOADER EXPLOIT', 1872, 160, pr(t, T.boot! - 0.05, T.boot! + 0.2, ease.linear), { size: 36, bg: '#2A1A14', fg: '#FFD9BD', align: 'right' });
      this.label(c, 'WIPES THE DEVICE', 1380, 262, pr(t, T.wipes! - 0.05, T.wipes! + 0.2, ease.linear), { size: 40, bg: BONE });
      this.label(c, 'CAN BRICK IT', 1420, 368, pr(t, T.brick! - 0.05, T.brick! + 0.2, ease.linear), { size: 46, bg: RED, fg: '#FFF' });
      this.label(c, 'AN UPDATE CAN BLOCK THE UNLOCK', 1420, 464, pr(t, T.brick! + 0.45, T.brick! + 0.7, ease.linear), { size: 34, bg: '#2A1A14', fg: '#FFD9BD' });
      // the lock the unlock breaks
      const lk = pr(t, T.boot! - 0.3, T.boot!, ease.linear) * (1 - pr(t, T.wipes! - 0.25, T.wipes!));
      if (lk > 0) {
        c.save(); c.globalAlpha *= lk; c.translate(880, 176); const k = 0.8 + 0.2 * ob(lk); c.scale(k, k);
        const sh = t > T.boot! && t < T.boot! + 0.35 ? 8 * Math.sin(t * 90) : 0;
        c.fillStyle = 'rgba(20,12,8,0.85)'; c.beginPath(); c.arc(sh, 40, 118, 0, TAU); c.fill();
        padlock(c, sh, 0, 118, pr(t, T.boot! + 0.25, T.boot! + 0.6, ease.outBack), AMBER, '#1A1410');
        c.restore();
      }
      // dust on the brick
      if (t > T.brick!) {
        const base = this.room.proj([0, 0.08, 0.85]);
        for (let i = 0; i < 90; i++) {
          const age = t - T.brick! - 0.008 * (i % 5);
          if (age < 0 || age > 0.8) continue;
          const dir = i % 2 ? 1 : -1;
          c.fillStyle = `rgba(150,120,96,${0.5 * (1 - age / 0.8)})`;
          c.beginPath(); c.arc(base.x + dir * (170 + 330 * hash(i, 61, 1)) * ease.outCubic(age / 0.8), base.y + 14 - 110 * hash(i, 61, 2) * age, 3 + 11 * hash(i, 61, 3) * (0.3 + age), 0, TAU); c.fill();
        }
      }
      // warranty: void
      if (t > T.voids! - 0.2) {
        const a = pr(t, T.voids! - 0.2, T.voids! + 0.1);
        c.save(); c.globalAlpha *= a; c.translate(360, 640); c.rotate(-0.05);
        rr(c, -230, -150, 460, 300, 12); fill(c, '#F3ECDD'); c.strokeStyle = '#9C7B45'; c.lineWidth = 6; rr(c, -212, -132, 424, 264, 8); c.stroke();
        text(c, 'WARRANTY', 0, -62, 48, BLACK, '#4A3820', 'center', 6);
        c.fillStyle = '#C9B894'; for (let i = 0; i < 4; i++) c.fillRect(-160, -26 + i * 30, 320 - (i % 2) * 80, 9);
        const v = pr(t, T.warranty! - 0.08, T.warranty! + 0.1);
        if (v > 0) { c.save(); c.translate(20, 60); c.rotate(-0.28); const k = 1 + 1.4 * (1 - v); c.scale(k, k); c.globalAlpha *= v; c.strokeStyle = RED; c.lineWidth = 12; rr(c, -150, -55, 300, 110, 14); c.stroke(); text(c, 'VOID', 0, 30, 92, BLACK, RED, 'center', 8); c.restore(); }
        c.restore();
      }
    }
    // ---- the tablet app: no unlock
    if (t >= T.rather! - 0.12 && t < T.same1! - 0.12) {
      const out = 1 - pr(t, T.same1! - 0.35, T.same1! - 0.12);
      c.save(); c.globalAlpha = out;
      this.label(c, 'NOT READY TO FLASH?', 160, 150, pr(t, T.rather! - 0.05, T.rather! + 0.25, ease.linear), { size: 46, align: 'left', bg: BONE });
      const tb = this.room.proj([-3.55, 1.75, 0.6]);
      this.label(c, 'TECHO5 PANEL', tb.x, tb.y - 110, pr(t, T.app! - 0.4, T.app! - 0.15, ease.linear), { size: 44, bg: AMBER });
      this.label(c, 'an Android app · no unlock', tb.x, tb.y - 36, pr(t, T.app! - 0.3, T.app! - 0.05, ease.linear), { size: 32, bg: '#2A211A', fg: EMBER });
      this.label(c, 'a few models tested', tb.x, tb.y + 495, pr(t, T.app! - 0.4, T.app! - 0.15, ease.linear), { size: 30, bg: 'rgba(20,14,10,0.9)', fg: BONE, clamp: true });
      c.restore();
    }
  }

  private uiBeat(c: C, t: number) {
    const T = this.T;
    const warm = this.warmAt(t);
    this.backdrop(c, warm);
    // first frame matches the 3D screen (full bleed), then it steps back into a framed screen
    const z = pr(t, T.photos! - 0.05, T.photos! + 0.5, ease.inOutCubic);
    const w = lerp(1920, 1580, z), x = (W - w) / 2, y = lerp(60, 96, z);
    const st = this.uiState(t);
    // swipes between the screens
    const sw = [T.weather! - 0.05, T.smart! - 0.05, T.swipe2! + 0.02].find((s) => t >= s - 0.2 && t < s + 0.26);
    if (sw !== undefined) {
      const k = pr(t, sw - 0.2, sw + 0.26, ease.inOutQuad);
      this.bigScreen(c, this.uiState(sw - 0.21), t, x, y, w, { glow: 'rgba(255,154,60,0.22)' });
      c.save(); rr(c, x, y, w, w / 2, 14); c.clip();
      this.bigScreen(c, this.uiState(sw + 0.27), t, x + w * (1 - k), y, w, { bezel: false });
      c.restore();
    } else this.bigScreen(c, st, t, x, y, w, { glow: 'rgba(255,154,60,0.22)', bezel: z > 0.02, clipR: z > 0.02 ? 14 : 0 });
    const chips: [string, number, number][] = [['YOUR PHOTOS', T.photos!, T.weather! - 0.2], ['THE WEATHER', T.weather!, T.smart! - 0.2], ['YOUR SMART HOME', T.smart!, T.swipe2!], ['A SWIPE AWAY', T.swipe2!, T.say!]];
    for (const [s, a0, a1] of chips) if (t >= a0 - 0.05 && t < a1) this.label(c, s, 960, 60, pr(t, a0 - 0.05, a0 + 0.2, ease.linear), { size: 40, bg: AMBER });
  }

  private stepsBeat(c: C, t: number) {
    const T = this.T;
    // the cards drop out before the room comes back
    const leave = (i: number) => pr(t, T.trick! - 0.56 + i * 0.04, T.trick! - 0.34 + i * 0.04, ease.inCubic);
    const stay = 1 - pr(t, T.trick! - 0.56, T.trick! - 0.24);
    c.fillStyle = `rgba(12,8,5,${0.55 * stay})`; c.fillRect(0, 0, W, H);
    // a slow push over the whole beat keeps the frame alive
    const z = 1 + 0.045 * (0.5 - 0.5 * Math.cos(Math.PI * pr(t, T.four! - 0.2, T.trick! - 0.22, ease.linear)));
    c.save(); c.translate(960, 540); c.scale(z, z); c.translate(-960, -540);
    this.label(c, 'FOUR STEPS', 960, 150, pr(t, T.four! - 0.15, T.four! + 0.15, ease.linear) * stay, { size: 50, bg: AMBER });
    const cards: [number, string[]][] = [[T.unlock!, ['Unlock the', 'Echo']], [T.download!, ['Download', 'one file']], [T.run!, ['Run the', 'installer']], [T.add!, ['Add to Home', 'Assistant']]];
    const W4 = 420, H4 = 580;
    cards.forEach(([at, title], i) => {
      // all four are there from "Four"; each lights up as it is said, the earlier ones step back
      const enter = ob(pr(t, T.four! - 0.18 + i * 0.07, T.four! + 0.12 + i * 0.07, ease.linear));
      if (enter <= 0) return;
      const lit = pr(t, at - 0.12, at + 0.12);
      const dim = i < 3 ? pr(t, cards[i + 1]![0] - 0.15, cards[i + 1]![0] + 0.05) : 0;
      const x = 75 + i * (W4 + 30), y = 260 + (1 - enter) * 120 - 16 * lit * (1 - dim) + 4 * Math.sin(TAU * 0.8 * t) * lit * (1 - dim) + 900 * leave(i);
      c.save(); c.globalAlpha = clamp(enter * 2);
      softShadow(c, x, y, W4, H4, 30, 16, 0.16);
      rr(c, x, y, W4, H4, 30); fill(c, '#F4EBDD');
      c.fillStyle = AMBER; c.beginPath(); c.arc(x + 72, y + 74, 42, 0, TAU); c.fill(); text(c, String(i + 1), x + 72, y + 92, 50, BLACK, INK, 'center');
      title.forEach((s, k) => text(c, s, x + W4 / 2, y + 176 + k * 48, 42, BLACK, INK, 'center'));
      const foot = (a: string, b: string, col = '#6E3A22') => { text(c, a, x + W4 / 2, y + 516, 27, BOLD, col, 'center'); text(c, b, x + W4 / 2, y + 552, 27, SANS, col, 'center'); };
      if (i === 0) {
        padlock(c, x + W4 / 2, y + 336, 130, pr(t, at + 0.15, at + 0.55, ease.outBack), '#8C3B22', '#F4EBDD');
        foot('the hard part: a bootloader', 'exploit. It wipes the Echo');
      }
      if (i === 1) {
        // a file dropping into a tray
        const drop = pr(t, at - 0.05, at + 0.45, ease.outBack);
        const fx = x + W4 / 2 - 70, fy = y + 256 + drop * 26;
        c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + 100, fy); c.lineTo(fx + 140, fy + 40); c.lineTo(fx + 140, fy + 170); c.lineTo(fx, fy + 170); c.closePath(); fill(c, '#FFFFFF'); c.strokeStyle = '#8C7A62'; c.lineWidth = 4; c.stroke();
        c.beginPath(); c.moveTo(fx + 100, fy); c.lineTo(fx + 100, fy + 40); c.lineTo(fx + 140, fy + 40); c.stroke();
        rr(c, fx + 20, fy + 96, 100, 46, 10); fill(c, '#0A8FD0'); text(c, 'ZIP', fx + 70, fy + 130, 32, BLACK, '#FFFFFF', 'center', 2);
        c.strokeStyle = '#8C3B22'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 90, y + 450); c.lineTo(x + 90, y + 468); c.lineTo(x + W4 - 90, y + 468); c.lineTo(x + W4 - 90, y + 450); c.stroke();
        foot('one LineageOS zip', '(for the drivers)');
      }
      if (i === 2) {
        rr(c, x + 24, y + 256, W4 - 48, 220, 16); fill(c, '#17120F');
        // the installer's real step lines (techo5lib.step prints "== name")
        const cmd = ['$ python3 tools/\\', '    install-show.py ...', '== backup', '== the release'];
        const chars = Math.floor(Math.max(0, t - at + 0.1) * 45);
        let used = 0, cx = x + 40, cy = y + 304;
        c.font = font('Plex-500', 24);
        cmd.forEach((s, k) => {
          const n2 = Math.max(0, Math.min(s.length, chars - used)); used += s.length + 3;
          if (n2 <= 0) return;
          text(c, s.slice(0, n2), x + 40, y + 304 + k * 44, 24, 'Plex-500', k >= 2 ? '#8CE2A8' : '#F1E4D2');
          c.font = font('Plex-500', 24); cx = x + 42 + c.measureText(s.slice(0, n2)).width; cy = y + 304 + k * 44;
        });
        if (chars > 0 && Math.floor(t * 2.6) % 2 === 0) { c.fillStyle = '#F1E4D2'; c.fillRect(cx, cy - 20, 12, 25); }
        foot('one command', "from the quick start", '#6E5A47');
      }
      if (i === 3) {
        rr(c, x + 30, y + 256, W4 - 60, 220, 18); fill(c, '#FFFFFF'); c.strokeStyle = '#D7C9B4'; c.lineWidth = 3; rr(c, x + 30, y + 256, W4 - 60, 220, 18); c.stroke();
        text(c, 'Discovered', x + 56, y + 300, 24, BOLD, '#0A7FB8');
        text(c, 'Echo Show 5', x + 56, y + 352, 38, BLACK, '#1F2933');
        text(c, 'ESPHome', x + 56, y + 390, 26, SANS, '#6B7580');
        const press = t > T.assistant! && t < T.assistant! + 0.2 ? 1 : 0;
        rr(c, x + W4 - 186, y + 402 + press * 3, 136, 56, 28); fill(c, t > T.assistant! + 0.2 ? '#2FAE62' : '#0A8FD0');
        text(c, t > T.assistant! + 0.2 ? 'Added' : 'Add', x + W4 - 118, y + 440 + press * 3, 28, BOLD, '#FFFFFF', 'center');
        // a ring bursts from the button as the device is added
        const ring = pr(t, T.assistant! + 0.2, T.assistant! + 0.55, ease.outCubic);
        if (ring > 0 && ring < 1) { c.strokeStyle = `rgba(47,174,98,${1 - ring})`; c.lineWidth = 7; c.beginPath(); c.arc(x + W4 - 118, y + 430, 40 + 80 * ring, 0, TAU); c.stroke(); }
        foot('needs your own', 'Home Assistant server');
      }
      // not yet said: veiled; said and passed: stepped back
      const veil = Math.max(0.55 * (1 - lit), 0.34 * dim);
      if (veil > 0.01) { rr(c, x, y, W4, H4, 30); fill(c, `rgba(26,18,12,${veil})`); }
      c.restore();
    });
    c.restore();
  }

  private splitBeat(c: C, t: number) {
    const T = this.T;
    this.backdrop(c, 1);
    const lg = c.createRadialGradient(960, 420, 40, 960, 420, 900);
    lg.addColorStop(0, 'rgba(255,176,92,0.18)'); lg.addColorStop(1, 'rgba(255,176,92,0)');
    c.fillStyle = lg; c.fillRect(0, 0, W, H);
    // the panel rises into the warm light, the server just after it
    const e = pr(t, T.alarms! - 0.2, T.alarms! + 0.15, ease.outBack), e2 = pr(t, T.alarms! - 0.12, T.alarms! + 0.23, ease.outBack);
    // left: the alarm keeps ringing when the server is down; it moves aside when the update slots arrive
    const ring = Math.sin(t * 38) * (t > T.alarms! + 0.4 && t < T.bad! ? 6 : 0);
    const side = pr(t, T.bad! - 0.6, T.bad! - 0.1, ease.inOutCubic);
    const ax = lerp(550, 92, side), mid = ax + 410;
    c.save(); c.translate(mid, 455 + 90 * (1 - e)); c.scale(0.9 + 0.1 * e, 0.9 + 0.1 * e); c.translate(-mid, -455);
    this.bigScreen(c, { k: 'alarm', time: '6:20', press: 0 }, t, ax + ring, 250, 820);
    c.restore();
    const off = pr(t, T.down! - 0.25, T.down! + 0.1);
    c.save(); c.translate(0, 90 * (1 - e2)); c.globalAlpha = clamp(e2);
    serverIcon(c, mid, 800, 250, '#2A2F38', off > 0.5 ? '#3A2222' : GREEN, t);
    if (off > 0.5) { c.strokeStyle = RED; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(mid - 152, 748); c.lineTo(mid - 62, 848); c.moveTo(mid - 62, 748); c.lineTo(mid - 152, 848); c.stroke(); }
    this.label(c, off > 0.5 ? 'server: down' : 'your server', mid, 900, 1, { size: 28, bg: '#2A211A', fg: off > 0.5 ? '#FF9C8A' : EMBER });
    c.restore();
    this.label(c, 'ALARMS STILL RING', mid, 170, pr(t, T.alarms! + 0.05, T.alarms! + 0.35, ease.linear), { size: 42, bg: AMBER });
    // right: two slots; a bad update falls back
    const a = pr(t, T.bad! - 0.5, T.bad! - 0.15);
    c.save(); c.globalAlpha = a;
    this.label(c, 'UPDATE FAILS TO START? IT ROLLS BACK', 1420, 170, pr(t, T.bad! - 0.1, T.bad! + 0.2, ease.linear), { size: 33, bg: BONE });
    const slot = (x: number, name: string, ver: string, state: 'ok' | 'new' | 'bad', lit: number) => {
      rr(c, x, 330, 360, 430, 28); fill(c, state === 'bad' ? '#3A1712' : '#241B14');
      c.strokeStyle = lit > 0.5 ? GREEN : state === 'bad' ? RED : '#5C4A3C'; c.lineWidth = lit > 0.5 ? 9 : 4; rr(c, x, 330, 360, 430, 28); c.stroke();
      text(c, name, x + 180, 404, 46, BLACK, BONE, 'center');
      text(c, ver, x + 180, 452, 28, SANS, ASH, 'center');
    };
    const boot = pr(t, T.rolls! - 0.35, T.rolls!);
    const failed = t > T.rolls! - 0.05;
    const back = pr(t, T.rolls! + 0.05, T.rolls! + 0.45);
    slot(1036, 'SLOT A', 'the one that works', 'ok', back);
    slot(1440, 'SLOT B', 'the new release', failed ? 'bad' : 'new', 0);
    const prog = pr(t, T.bad! - 0.1, T.rolls! - 0.05, ease.linear);
    rr(c, 1480, 500, 280, 26, 13); fill(c, '#3A2E24'); rr(c, 1480, 500, Math.max(26, 280 * prog), 26, 13); fill(c, failed ? RED : AMBER);
    if (failed) { c.strokeStyle = RED; c.lineWidth = 18; c.lineCap = 'round'; const k = ob(pr(t, T.rolls!, T.rolls! + 0.2, ease.linear)); c.save(); c.translate(1620, 620); c.scale(k, k); c.beginPath(); c.moveTo(-60, -60); c.lineTo(60, 60); c.moveTo(60, -60); c.lineTo(-60, 60); c.stroke(); c.restore(); text(c, "didn't come up right", 1620, 724, 28, SANS, '#FFB4A4', 'center'); }
    else text(c, 'installing', 1620, 580, 30, SANS, EMBER, 'center');
    if (boot > 0 && back > 0) {
      const k = back;
      c.strokeStyle = GREEN; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(1620, 790); c.quadraticCurveTo(1418, 900, lerp(1620, 1216, k), lerp(790, 800, k)); c.stroke();
      if (k > 0.9) { c.fillStyle = GREEN; c.beginPath(); c.moveTo(1216, 776); c.lineTo(1180, 818); c.lineTo(1236, 826); c.closePath(); c.fill(); }
      this.label(c, 'back to A, by itself', 1420, 912, k, { size: 32, bg: '#123322', fg: '#B9F2CF' });
    }
    c.restore();
  }

  private demoBeat(c: C, t: number) {
    const T = this.T;
    this.backdrop(c, 1);
    const seg = t < T.cameras! - 0.45 ? 0 : 1;
    const music = (): ScreenState => ({ k: 'music', p: pr(t, T.plays!, T.cameras!, ease.linear) });
    const st: ScreenState = seg === 0 ? music() : { k: 'cameras', p: pr(t, T.cameras! - 0.45, T.wakes! - 0.12, ease.linear) };
    const t0 = seg === 0 ? T.plays! - 0.16 : T.cameras! - 0.45;
    const k = pr(t, t0, t0 + 0.5, ease.inOutQuad);
    const glow = 'rgba(255,154,60,0.2)';
    if (seg === 0) {
      // the first screen settles in from the right (never from black)
      const s = 0.9 + 0.1 * pr(t, t0, t0 + 0.4, ease.outBack);
      c.save(); c.translate(960 + (1 - k) * 220, 500); c.scale(s, s); c.translate(-960, -500); c.globalAlpha = clamp(0.7 + k);
      this.bigScreen(c, st, t, 260, 150, 1400, { glow });
      c.restore();
    } else {
      // push: the music screen leaves as the cameras come in
      if (k < 1) { c.save(); c.translate(-k * 1660, 0); this.bigScreen(c, music(), t, 260, 150, 1400, { glow }); c.restore(); }
      c.save(); c.translate((1 - k) * 1660, 0); this.bigScreen(c, st, t, 260, 150, 1400, { glow }); c.restore();
    }
    if (seg === 0) {
      this.label(c, 'AirPlay 2', 760, 72, pr(t, T.airplay! - 0.05, T.airplay! + 0.2, ease.linear), { size: 40, bg: BONE });
      this.label(c, 'Music Assistant', 1150, 72, pr(t, T.music! - 0.05, T.music! + 0.2, ease.linear), { size: 40, bg: AMBER });
    }
    if (seg === 1) this.label(c, 'YOUR CAMERAS', 960, 72, pr(t, T.cameras! - 0.35, T.cameras! - 0.05, ease.linear), { size: 44, bg: BONE });
  }

  private lineupBeat(c: C, t: number) {
    const T = this.T;
    this.backdrop(c, 1);
    // a warm pool of light on a wooden shelf
    const lg = c.createRadialGradient(960, 420, 40, 960, 420, 900);
    lg.addColorStop(0, 'rgba(255,176,92,0.22)'); lg.addColorStop(1, 'rgba(255,176,92,0)');
    c.fillStyle = lg; c.fillRect(0, 0, W, H);
    const up = pr(t, T.no! - 0.35, T.no!, ease.inOutCubic);
    this.label(c, 'ONLY SOME MODELS', 960, 160 - 40 * up, pr(t, T.fits! - 0.1, T.fits! + 0.2, ease.linear), { size: 54, bg: BONE });
    c.save();
    const sc = 1.07 - 0.07 * up;
    c.translate(960, 560); c.scale(sc, sc); c.translate(-960, -560 - up * 130);
    const shelf = 628;
    c.fillStyle = '#6B4427'; c.fillRect(60, shelf, 1800, 18); c.fillStyle = '#A87248'; c.fillRect(60, shelf, 1800, 4);
    // the Shows light first: they are what the voice names
    const devs: [string, string, number, number, number][] = [['Echo Show 5', '1ST + 2ND GEN ONLY', 330, 380, T.models!], ['Echo Show 8', '1ST + 2ND GEN ONLY', 850, 470, T.models! + 0.15], ['Echo Spot', '1ST GEN', 1340, 250, T.show8! + 0.3], ['Echo Dot', '2ND TO 5TH GEN', 1680, 230, T.show8! + 0.45]];
    devs.forEach(([name, gen, x, w, at], i) => {
      const a = ob(pr(t, T.fits! - 0.24 + i * 0.07, T.fits! + 0.1 + i * 0.07, ease.linear));
      if (a <= 0) return;
      const hl = pr(t, at - 0.05, at + 0.2);
      const named = i < 2 ? win(t, [T.show5!, T.show8!][i]! - 0.05, [T.show5!, T.show8!][i]! + 0.45, 0.12, 0.25) : 0;
      c.save(); c.translate(x, shelf); const k = a * (1 + 0.06 * hl * (1 - pr(t, at + 0.2, at + 0.6)) + 0.05 * named); c.scale(k, k); c.globalAlpha = i < 2 ? 1 : 0.62 + 0.38 * hl;
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(0, 2, w * 0.54, 13, 0, 0, TAU); c.fill();
      if (i < 2) {
        const h = w * 0.6;
        c.fillStyle = '#211C19'; c.beginPath(); c.moveTo(-w * 0.36, 0); c.lineTo(-w * 0.28, -34); c.lineTo(w * 0.28, -34); c.lineTo(w * 0.36, 0); c.closePath(); c.fill();
        rr(c, -w / 2, -h - 26, w, h, 26); fill(c, '#15120F');
        c.strokeStyle = 'rgba(255,214,160,0.45)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-w / 2 + 24, -h - 24); c.lineTo(w / 2 - 24, -h - 24); c.stroke();
        const iw = w - 40, ih = iw / 2;
        c.save(); rr(c, -iw / 2, -h - 26 + (h - ih) / 2, iw, ih, 10); c.clip(); c.translate(-iw / 2, -h - 26 + (h - ih) / 2); c.scale(iw / SW, iw / SW); drawScreen(c, { k: 'clock', photo: i, time: '6:21' }, t); c.restore();
      } else if (i === 2) {
        // a ball with a round screen on a small foot
        const r = w / 2;
        c.fillStyle = '#211C19'; c.beginPath(); c.ellipse(0, -8, r * 0.55, 12, 0, 0, TAU); c.fill();
        c.save(); c.beginPath(); c.rect(-r - 4, -2 * r - 40, 2 * r + 8, 2 * r + 24); c.clip();
        const g = c.createRadialGradient(-r * 0.35, -r - 50, 10, 0, -r - 12, r * 1.2); g.addColorStop(0, '#4A423C'); g.addColorStop(1, '#171412');
        c.fillStyle = g; c.beginPath(); c.arc(0, -r - 10, r, 0, TAU); c.fill(); c.restore();
        c.save(); c.beginPath(); c.arc(0, -r - 14, r - 30, 0, TAU); c.clip(); c.fillStyle = vgradLocal(c, -2 * r, 0); c.fillRect(-r, -2 * r - 20, 2 * r, 2 * r + 20); text(c, '6:21', 0, -r + 6, 58, BLACK, '#FFF', 'center'); c.restore();
        c.strokeStyle = 'rgba(255,214,160,0.35)'; c.lineWidth = 3; c.beginPath(); c.arc(0, -r - 10, r - 3, Math.PI * 1.15, Math.PI * 1.75); c.stroke();
      } else {
        // a fabric sphere with a light ring at its flat base
        const r = w / 2;
        c.save(); c.beginPath(); c.rect(-r - 4, -2 * r - 10, 2 * r + 8, 2 * r - 4); c.clip();
        const g = c.createRadialGradient(-r * 0.3, -r - 36, 8, 0, -r + 8, r * 1.2); g.addColorStop(0, '#5B5550'); g.addColorStop(1, '#1D1A18');
        c.fillStyle = g; c.beginPath(); c.arc(0, -r + 8, r, 0, TAU); c.fill();
        for (let y = -2 * r; y < 0; y += 9) { c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-r, y); c.lineTo(r, y); c.stroke(); }
        c.restore();
        rr(c, -r * 0.82, -18, r * 1.64, 16, 8); fill(c, '#0F0D0C');
        rr(c, -r * 0.72, -15, r * 1.44, 8, 4); fill(c, hl > 0.5 ? '#4FB0F8' : '#2C4A66');
      }
      c.restore();
      this.label(c, name, x, shelf + 52, clamp(a), { size: 38, bg: hl > 0.5 ? AMBER : BONE });
      text(c, gen, x, shelf + 122, 30, BOLD, `rgba(244,235,221,${0.92 * clamp(a)})`, 'center', 1);
    });
    this.label(c, 'NOT THE NEWER 3RD GEN OR LATER', 590, shelf + 170, pr(t, T.show8! + 0.2, T.show8! + 0.45, ease.linear), { size: 30, bg: RED, fg: '#FFFFFF' });
    c.restore();
    // what you give up, and what you need
    const items: [string, string, number, number][] = [['NO ALEXA', 'SKILLS', T.skills!, 270], ['NO', 'SHOPPING', T.shopping!, 730], ["\u201CWON'T MATCH ALEXA", 'AT ITS BEST\u201D', T.hear!, 1190], ['NEEDS YOUR OWN', 'HOME ASSISTANT', T.hear! + 0.3, 1650]];
    items.forEach(([s1, s2, at, x], i) => {
      const a = ob(pr(t, at - 0.3, at + 0.1, ease.linear));
      if (a <= 0) return;
      c.save(); c.translate(x, 832); c.scale(a, a);
      const col = i === 3 ? AMBER : RED;
      rr(c, -222, -112, 444, 228, 24); fill(c, '#2A1A14'); c.strokeStyle = col; c.lineWidth = 4; rr(c, -222, -112, 444, 228, 24); c.stroke();
      if (i < 2) { c.strokeStyle = RED; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(-26, -88); c.lineTo(26, -40); c.moveTo(26, -88); c.lineTo(-26, -40); c.stroke(); }
      else if (i === 2) { for (let k = 0; k < 11; k++) { const h = 8 + 34 * Math.abs(Math.sin(k * 1.3 + t * 8)) * (k < 7 ? 1 : 0.25); c.fillStyle = k < 7 ? AMBER : '#6E5A47'; c.fillRect(-90 + k * 17, -66 - h / 2, 9, h); } }
      else { c.strokeStyle = AMBER; c.lineWidth = 9; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-34, -52); c.lineTo(-34, -74); c.lineTo(0, -100); c.lineTo(34, -74); c.lineTo(34, -52); c.closePath(); c.stroke(); }
      const px = i === 2 ? 32 : 36; // the author's quote is the longest line
      text(c, s1, 0, 14, px, BLACK, BONE, 'center', 1);
      text(c, s2, 0, 58, px, BLACK, BONE, 'center', 1);
      if (i === 2) text(c, "the author's own words", 0, 96, 22, SANS, ASH, 'center');
      c.restore();
    });
  }

  private baBeat(c: C, t: number) {
    const T = this.T;
    // same screen, same wake word: before and after side by side; "your house": the after screen grows to fill the frame
    const split = W / 2 - pr(t, T.house! - 0.55, T.house! - 0.15, ease.inOutQuad) * W / 2;
    const grow = pr(t, T.house! - 0.5, T.house! - 0.1, ease.inOutCubic);
    const fade = 1 - clamp(grow * 2.5);
    this.backdrop(c, 1);
    if (split > 4 && fade > 0) {
      c.save(); c.globalAlpha = fade; c.beginPath(); c.rect(0, 0, split, H); c.clip();
      c.fillStyle = '#0A1020'; c.fillRect(0, 0, split, H);
      this.bigScreen(c, { k: 'ads', card: 2 }, t, split - 890, 300, 820, { glow: 'rgba(63,120,255,0.24)' });
      this.label(c, 'BEFORE', split - 480, 200, pr(t, T.same1! - 0.05, T.same1! + 0.2, ease.linear), { size: 50, bg: COLD });
      this.label(c, '"Alexa" → Amazon', split - 480, 820, pr(t, T.same2! - 0.05, T.same2! + 0.2, ease.linear), { size: 36, bg: '#0F1B33', fg: '#BFD8FF' });
      c.restore();
      c.save(); c.globalAlpha = fade; c.fillStyle = BONE; c.fillRect(split - 4, 0, 8, H); c.restore();
    }
    const ax = lerp(split + 70, 0, grow), ay = lerp(300, 60, grow), aw = lerp(820, W, grow);
    this.bigScreen(c, { k: 'clock', photo: 0, time: '6:21' }, t, ax, ay, aw, { glow: 'rgba(255,154,60,0.24)', bezel: grow < 0.98, clipR: grow < 0.98 ? 14 : 0 });
    this.label(c, 'AFTER', ax + 410, 200, pr(t, T.same1! - 0.05, T.same1! + 0.2, ease.linear) * fade, { size: 50, bg: AMBER });
    this.label(c, '"Alexa" → your server', ax + 410, 820, pr(t, T.same2! - 0.05, T.same2! + 0.2, ease.linear) * fade, { size: 36, bg: '#2A211A', fg: EMBER });
    this.label(c, 'SAME SCREEN · SAME WAKE WORD', 960, 78, pr(t, T.same1!, T.same1! + 0.3, ease.linear) * (1 - pr(t, T.house! - 0.55, T.house! - 0.35)), { size: 42, bg: BONE });
  }

  // ---------------------------------------------------------------- captions: cream labels, the spoken word underlined in amber
  private captions(c: C, t: number) {
    const T = this.T;
    // the hook shows its own type; no line's caption lingers into the four steps
    if (t < T.movies! - 0.1 || t >= T.subscribe! - 0.08 || (t >= T.four! - 0.2 && t < T.four!)) return;
    drawCaps(c, this.chunks, t, {
      cx: W / 2, y: 1012, rise: 14,
      before: (ctx, box) => {
        ctx.save(); ctx.globalAlpha = box.a;
        softShadow(ctx, box.x - 30, box.y - box.size * 0.98, box.w + 60, box.size * 1.42, 14, 6, 0.12);
        ctx.fillStyle = 'rgba(244,235,221,0.97)'; ctx.beginPath(); ctx.roundRect(box.x - 30, box.y - box.size * 0.98, box.w + 60, box.size * 1.42, 14); ctx.fill();
        ctx.restore();
      },
      word: (ctx, d) => {
        ctx.save(); ctx.globalAlpha = d.a;
        if (d.state === 'on') { ctx.fillStyle = AMBER; ctx.fillRect(d.x - 3, d.y + d.size * 0.12, d.w + 6, d.size * 0.2); }
        ctx.font = font(BOLD, d.size); ctx.fillStyle = d.state === 'future' ? '#8A7C6C' : INK; ctx.textBaseline = 'alphabetic'; ctx.fillText(d.s, d.x, d.y);
        ctx.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const T = this.T;
    const t = f.t;
    const hit = (at: number, amp: number, hl = 0.09) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    // a touch of white only: the flash adds in linear light and greys the frame quickly
    const flash = hit(T.again!, 0.03, 0.08) + hit(T.ads!, 0.025, 0.06) + hit(T.flash0!, 0.035, 0.05);
    const zoom = 1 + hit(T.again!, 0.04) + hit(T.ads!, 0.018) + hit(T.remove!, 0.02) + hit(T.brick!, 0.05) + hit(T.catch!, 0.02) + hit(T.answers!, 0.015) + hit(T.name!, 0.015);
    const sh = hit(T.brick!, 14, 0.07) + hit(T.remove!, 6, 0.06);
    const shake: [number, number] = [sh * Math.sin(t * 91), sh * Math.cos(t * 77)];
    return { bloom: 0.5, bloomThreshold: 0.9, vignette: 0.34, grain: 0.035, halation: 0.14, ca: 0.6, flash, zoom, shake };
  }
}

/** the round screen's purple evening gradient */
function vgradLocal(c: CanvasRenderingContext2D, y0: number, y1: number) {
  const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#5A3A7E'); g.addColorStop(1, '#1E1630');
  return g;
}
