// scrcpy video (theme `daylight`): a sunlit desk. The phone's screen and the window on the monitor are one canvas, so the
// mirroring is literal. Beats are keyed to the word times in data/lyrics.json:
//   hook: the screen flies into a window, "Dinner at 8?" lands on both | click + type | name | second virtual screen |
//   drag a file | record | camera | three steps (Build number, USB debugging, official GitHub, cable + Allow) | wireless |
//   the trick (frames out, clicks back) | README numbers | v5.2 + stars | the catch | subscribe
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import { ease, lerp, clamp, TAU } from '@engine/util';
import { F, font, measure } from '@engine/type';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { World, camAt, type CamKey, type V3, type WorldState } from '@ep/world';
import { type PhoneState, type DesktopState, WIN_PHONE, MSG_OUT, fr, shadow, tx, type C, INK, COBALT, TANG, MINT, RED, ASH, SLATE } from '@ep/screens';

const X = F.archivo(100, 900), B = F.archivo(100, 700), R = F.archivo(100, 500), WIDE = F.archivo(125, 900), M = F.mono(600);
const ob = (x: number) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x)));
const pr = (t: number, a: number, b: number, f: (x: number) => number = ease.linear) => f(clamp((t - a) / (b - a)));
const win = (t: number, a: number, b: number, fi = 0.18, fo = 0.18) => clamp((t - a) / fi) * clamp((b - t) / fo);
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** stepped values (typed letters, counters) read the frame's own time, so motion-blur sub-samples never print two values */
const snap = (t: number) => Math.round(t * 30) / 30;
const CAM_WIN = { x: 940, y: 120, w: 560, h: 700 };

export default class ScrcpyVideo extends Stage {
  world!: World;
  keys: CamKey[] = [];
  chunks: CapChunk[] = [];
  private T: Record<string, number> = {};
  private ms!: THREE.WebGLRenderTarget;
  private frameRT!: THREE.WebGLRenderTarget;
  private frameKey = -1;
  private lastUi = NaN;
  private lastWorld = NaN;

  build() {
    this.world = new World();
    const L = this.ctx.lyrics.lines;
    const at = (line: number, word: string, nth = 0) => {
      const ws = L[line]!.words.filter((w) => key(w.w) === key(word));
      if (!ws[nth]) throw new Error(`no word '${word}' in line ${line}`);
      return ws[nth]!.start;
    };
    const T = this.T;
    Object.assign(T, {
      phone0: at(0, 'phone,'), window: at(0, 'window'), computer: at(0, 'computer.'),
      click: at(1, 'Click'), mouse: at(1, 'mouse,'), type: at(1, 'type'), keyboard: at(1, 'keyboard,'), obeys: at(1, 'obeys.'),
      scrcpy: at(2, 'scrcpy.'), free: at(2, 'free,'), noapp: at(2, 'no'),
      open: at(3, 'open'), second: at(3, 'second,'), virtual: at(3, 'virtual'), own: at(3, 'phone.'),
      drag: at(4, 'Drag'), onto: at(4, 'onto'), lands: at(4, 'lands'), download: at(4, 'Download'),
      add: at(5, 'Add'), records: at(5, 'records'), videofile: at(5, 'video'),
      camera: at(6, 'camera,'), watch: at(6, 'watch'), monitor: at(6, 'monitor.'),
      setup: at(7, 'Setting'), three: at(7, 'three'),
      one: at(8, 'One:'), tap: at(8, 'tap'), build: at(8, 'Build'), seven: at(8, 'seven'), times: at(8, 'times,'), turn: at(8, 'turn'), usb: at(8, 'USB'), debugging: at(8, 'debugging.'),
      two: at(9, 'Two:'), official: at(9, 'official'), github: at(9, 'GitHub'), warns: at(9, 'warns'), fake: at(9, 'fake'), sites: at(9, 'sites'),
      thr: at(10, 'Three:'), plug: at(10, 'plug'), cable: at(10, 'cable,'), run: at(10, 'run'), allow: at(10, 'allow'), phone10: at(10, 'phone.'),
      want: at(11, 'Want'), wireless: at(11, 'wireless?'), command: at(11, 'command'), wifi: at(11, 'Wi-Fi,'), network: at(11, 'network.'),
      trick: at(12, 'trick:'), helper: at(12, 'helper'), streams: at(12, 'streams'), clicks: at(12, 'clicks'), back: at(12, 'back.'),
      lists: at(13, 'lists'), ms35: at(13, '35'), ms70: at(13, '70'), upto: at(13, 'up'), fps: at(13, '120'),
      version: at(14, 'Version'), v52: at(14, '5.2'), dec: at(14, 'December,'), stars: at(14, '158,000'), starsw: at(14, 'stars.'),
      catch: at(15, 'catch:'), android: at(15, 'Android'), catchusb: at(15, 'USB'), trust: at(15, 'trust.'), mostly: at(15, 'mostly'),
      sub: at(16, 'Subscribe'),
    });
    const end = this.ctx.audio.duration;
    const k = (t: number, p: V3, l: V3, stop = false): CamKey => ({ t, p, l, stop });
    const MON: [V3, V3] = [[2.0, 3.65, 9.0], [1.75, 3.05, -1.0]];
    const ALLOW: [V3, V3] = [[-2.35, 2.45, 7.3], [-2.55, 1.9, 0.5]];
    this.keys = [
      k(0, [-0.35, 4.1, 13.6], [-0.3, 2.55, 0]),
      k(T.computer! + 0.35, [0.15, 4.35, 14.2], [0.15, 2.5, 0]),
      k(T.click! + 0.3, [0.0, 4.4, 12.6], [0.0, 2.25, 0.1]),
      k(T.type! + 0.45, [-0.3, 4.6, 11.8], [-0.2, 1.9, 0.3], true),
      k(T.obeys! + 0.45, [-0.25, 4.55, 11.6], [-0.2, 1.9, 0.3], true),
      k(T.scrcpy! + 0.35, [-0.1, 3.9, 14.6], [-0.1, 3.2, 0], true),
      k(T.open! - 0.25, [-0.1, 3.9, 13.8], [-0.1, 3.15, 0], true),
      k(T.second! + 0.2, [-0.2, 3.8, 11.8], [-0.2, 2.65, -0.3], true),
      k(T.own! + 0.2, [-0.15, 3.8, 11.2], [-0.15, 2.65, -0.3], true),
      k(T.drag! + 0.35, [-0.35, 3.9, 12.6], [-0.35, 2.45, 0]),
      k(T.download! + 0.5, [-0.6, 3.7, 11.8], [-0.6, 2.3, 0.1], true),
      k(T.add! + 0.55, MON[0], MON[1]),
      k(T.camera! - 0.2, MON[0], MON[1], true),
      // pull wide as the feed opens: phone, the real mug and the matching feed share one frame
      k(T.camera! + 0.5, [0.6, 4.1, 13.0], [0.4, 2.6, -0.5], true),
      k(T.monitor! + 0.4, [0.6, 4.1, 13.0], [0.4, 2.6, -0.5], true),
      k(T.setup! + 0.4, [-0.2, 4.3, 13.8], [-0.2, 2.45, 0]),
      k(T.one! + 0.3, [-0.9, 2.7, 7.6], [-2.5, 1.95, 0.45], true),
      k(T.debugging! + 0.25, [-1.25, 2.65, 7.3], [-2.55, 1.95, 0.45], true),
      k(T.two! + 0.45, MON[0], MON[1], true),
      k(T.warns! - 0.25, [1.95, 3.6, 8.8], [1.7, 3.05, -1.0], true),
      k(T.warns! + 0.35, [1.25, 3.35, 6.6], [1.2, 3.22, -1.0], true),
      k(T.sites! + 0.5, [1.3, 3.35, 6.8], [1.2, 3.2, -1.0], true),
      k(T.thr! + 0.35, [-1.05, 3.4, 11.2], [-1.25, 1.85, 0.5], true),
      k(T.run! - 0.15, [-1.1, 3.4, 11.0], [-1.3, 1.85, 0.5], true),
      k(T.allow! - 0.5, ALLOW[0], ALLOW[1], true),
      k(T.allow! + 0.45, ALLOW[0], ALLOW[1], true),
      k(T.phone10! + 0.45, [-0.25, 4.1, 13.4], [-0.25, 2.4, 0], true),
      k(T.want! + 0.4, [-0.6, 4.7, 13.4], [-0.6, 2.35, 0.3]),
      k(T.network! + 0.3, [-0.2, 4.45, 12.6], [-0.35, 2.35, 0.2]),
      k(T.trick! + 0.55, [0.0, 4.0, 14.4], [-0.1, 2.75, 0]),
      k(T.back! + 0.3, [0.45, 3.95, 13.6], [0.1, 2.75, 0], true),
      k(T.lists! + 0.3, [-2.0, 3.85, 15.0], [-2.2, 2.65, -0.2], true),
      // a slow push on each card, so the numbers never sit on a still frame
      k(T.upto! + 0.6, [-1.9, 3.8, 13.9], [-2.15, 2.6, -0.2]),
      k(T.version! - 0.25, [-1.0, 4.1, 15.0], [-2.35, 2.65, -0.2]),
      k(T.stars! + 0.2, [-1.5, 3.9, 13.8], [-2.35, 2.6, -0.2]),
      k(T.catch! - 0.3, [-3.2, 3.6, 14.6], [-2.35, 2.65, -0.2]),
      k(T.catch! + 0.5, [-0.6, 3.9, 13.0], [-1.4, 2.4, 0.2], true),
      k(T.mostly!, [-0.2, 3.8, 12.2], [-1.2, 2.35, 0.2]),
      k(T.sub! + 0.7, [0.15, 4.6, 14.8], [0.15, 1.55, 0]),
      k(end, [0.9, 4.2, 13.8], [0.2, 1.65, 0]),
    ];
    this.chunks = makeChunks(L, end, { fam: B, size: 46, maxW: 1100, maxWords: 4, gap: 14, plan: L.map((l) => (l as { plan?: number[] }).plan ?? []), hold: 0.4 });
  }

  /** the camera pose at t, with a slow breathing on top so held shots never freeze */
  private camPose(t: number) {
    const c = camAt(this.keys, t);
    this.world.cam.position.set(c.p[0] + 0.06 * Math.sin(0.7 * t), c.p[1] + 0.035 * Math.sin(0.53 * t + 1.3), c.p[2]);
    this.world.cam.lookAt(...c.l);
    this.world.cam.updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------- state
  private phoneState(t: number): PhoneState {
    const T = this.T;
    const enter = (t0: number) => (t < t0 + 0.25 ? pr(t, t0, t0 + 0.25) : undefined);
    if (t < T.click! + 0.45) return { k: 'home', badge: 1, note: t >= T.phone0! ? pr(t, T.phone0!, T.phone0! + 0.35) : undefined };
    if (t < T.drag! + 0.2) {
      const typed = t < T.type! ? 0 : Math.floor(clamp((snap(t) - T.type!) / Math.max(0.4, T.obeys! - T.type! - 0.2)) * MSG_OUT.length);
      return { k: 'chat', typed, sent: pr(t, T.obeys!, T.obeys! + 0.3), reply: pr(t, T.free!, T.free! + 0.3), enter: enter(T.click! + 0.45) };
    }
    if (t < T.add! - 0.15) return { k: 'files', appear: pr(t, T.lands!, T.lands! + 0.4), enter: enter(T.drag! + 0.2) };
    if (t >= T.videofile! + 0.6 && t < T.camera! - 0.3) return { k: 'video', p: clamp((t - T.videofile!) / 6), enter: enter(T.videofile! + 0.6) };
    if (t < T.one! - 0.3) return { k: 'home', enter: enter(t < T.camera! - 0.3 ? T.add! - 0.15 : T.camera! - 0.3) };
    if (t < T.turn! - 0.05) {
      const span = Math.max(0.9, T.times! - T.tap!);
      const n = t < T.tap! ? 0 : Math.min(7, 1 + Math.floor(((snap(t) - T.tap!) / span) * 7));
      const ph = ((t - T.tap!) / (span / 7)) % 1;
      return { k: 'about', taps: n, press: t >= T.tap! && t < T.tap! + span ? 1 - ph : 0, done: pr(t, T.times! - 0.05, T.times! + 0.3), enter: enter(T.one! - 0.3) };
    }
    if (t < T.thr! - 0.2) return { k: 'dev', on: pr(t, T.usb!, T.usb! + 0.3), press: win(t, T.usb! - 0.05, T.usb! + 0.45, 0.05, 0.35), enter: enter(T.turn! - 0.05) };
    if (t < T.want! - 0.2) {
      if (t < T.run! + 0.2) return { k: 'home' };
      if (t < T.phone10! + 0.3) return { k: 'dialog', a: pr(t, T.run! + 0.2, T.run! + 0.55), press: pr(t, T.allow! + 0.05, T.allow! + 0.45) };
      return { k: 'home', enter: enter(T.phone10! + 0.3) };
    }
    if (t < T.trick! - 0.3) return { k: 'home' };
    if (t < T.catch! - 0.3) return { k: 'video', p: clamp((t - T.trick!) / 16), enter: enter(T.trick! - 0.3) };
    // the catch is acted out: the permission prompt comes up, and is allowed only on 'trust'
    if (t >= T.catchusb! + 0.6 && t < T.sub! - 0.4) return { k: 'dialog', under: 'dev', a: pr(t, T.catchusb! + 0.6, T.catchusb! + 0.95), press: pr(t, T.trust!, T.trust! + 0.4) };
    if (t < T.sub! - 0.4) return { k: 'dev', on: 1, press: 0, enter: enter(T.catch! - 0.3) };
    return { k: 'chat', typed: 0, sent: 1, reply: 1, enter: enter(T.sub! - 0.4) };
  }

  private deskState(t: number): DesktopState {
    const T = this.T;
    const d: DesktopState = {};
    // the window arrives as the hook's copy lands, closes while the cable is out, reopens after "tap allow"
    const a = t < 0.5 ? 0 : t < T.setup! + 0.2 ? pr(t, 0.5, 0.75) : t < T.phone10! + 0.35 ? 1 - pr(t, T.setup! + 0.2, T.setup! + 0.45) : pr(t, T.phone10! + 0.35, T.phone10! + 0.65);
    if (a > 0) d.mirror = { a, win: { ...WIN_PHONE } };
    if (t > 0.5 && t < T.scrcpy! - 0.2) {
      // the pointer goes to the notification, then rests near the send button while the keyboard types
      const note = { x: WIN_PHONE.x + WIN_PHONE.w / 2 + 40, y: WIN_PHONE.y + 52 + (WIN_PHONE.h - 60) * (151 / 1170) + 20 };
      const k1 = pr(t, T.click! - 0.55, T.click! + 0.2, ease.inOutCubic), k2 = pr(t, T.click! + 0.6, T.click! + 1.1, ease.inOutCubic);
      d.cursor = { x: lerp(lerp(1540, note.x, k1), 1420, k2), y: lerp(lerp(780, note.y, k1), 640, k2), press: clamp((t - T.click! - 0.25) / 0.35) };
    }
    if (t >= T.second! + 0.15 && t < T.drag! - 0.45) d.vd = { a: pr(t, T.second! + 0.15, T.second! + 0.45) * (1 - pr(t, T.drag! - 0.65, T.drag! - 0.45, ease.inCubic)), p: clamp((t - T.second!) / 5) };
    if (t >= T.drag! - 0.4 && t < T.add! - 0.15) {
      d.holiday = 1;
      const from = { x: 120, y: 130 }, to = { x: WIN_PHONE.x + WIN_PHONE.w / 2, y: WIN_PHONE.y + WIN_PHONE.h / 2 };
      const k = pr(t, T.drag! + 0.1, T.lands! - 0.75, ease.inOutCubic);
      const cx = lerp(from.x + 20, to.x, k), cy = lerp(from.y + 20, to.y, k) - 130 * Math.sin(Math.PI * k);
      d.cursor = { x: cx, y: cy, press: 0 };
      d.drag = { x: cx - 10, y: cy - 10, a: k > 0 && t < T.lands! - 0.75 ? 1 : 0 };
    }
    if (t >= T.add! - 0.15 && t < T.camera! - 0.3) {
      const lines: { s: string; n: number; col?: string; log?: boolean }[] = [{ s: 'scrcpy --record=file.mp4', n: Math.floor(pr(snap(t), T.add! + 0.1, T.records! - 0.1) * 24) }];
      if (t >= T.records! + 0.1) lines.push({ s: 'INFO: Recording started to mp4 file: file.mp4', n: 99, col: MINT, log: true });
      d.term = { a: pr(t, T.add! - 0.1, T.add! + 0.2), lines, x: 80, y: 520 };
      if (t >= T.videofile! - 0.1) d.mp4 = pr(t, T.videofile! - 0.1, T.videofile! + 0.3);
    }
    if (t >= T.camera! - 0.3 && t < T.setup! + 0.2) {
      d.mp4 = 1;
      if (d.mirror) {
        const grow = pr(t, T.camera! + 0.25, T.camera! + 0.65, ease.outBack), shrink = pr(t, T.setup! - 0.2, T.setup! + 0.15, ease.inOutCubic);
        const k = grow * (1 - shrink);
        d.mirror.win = { x: lerp(WIN_PHONE.x, CAM_WIN.x, k), y: lerp(WIN_PHONE.y, CAM_WIN.y, k), w: lerp(WIN_PHONE.w, CAM_WIN.w, k), h: lerp(WIN_PHONE.h, CAM_WIN.h, k) };
        if (t >= T.camera! + 0.25 && t < T.setup! - 0.2) { d.mirror.camera = true; d.mirror.title = 'My phone (camera)'; }
        const f = t - (T.camera! + 0.25);
        if (f >= 0 && f < 0.2) d.mirror.flash = 0.9 * (1 - f / 0.2);
      }
    }
    if (t >= T.two! - 0.2 && t < T.thr! - 0.25) {
      d.browser = { a: pr(t, T.two! - 0.15, T.two! + 0.25), scroll: 0, hl: win(t, T.warns! - 0.1, T.thr! - 0.3, 0.2, 0.2), url: pr(t, T.official!, T.official! + 0.6, ease.inOutCubic) };
      if (t >= T.fake! - 0.2) d.fake = { a: pr(t, T.fake! - 0.2, T.fake! + 0.15), strike: pr(t, T.sites!, T.sites! + 0.55) };
    }
    if (t >= T.thr! - 0.25 && t < T.want! - 0.2) {
      d.term = { a: 1 - pr(t, T.phone10! + 0.2, T.phone10! + 0.45), lines: [{ s: 'scrcpy', n: Math.floor(pr(snap(t), T.run! - 0.15, T.run! + 0.2) * 6) }], x: 80, y: 500 };
    }
    if (t >= T.want! - 0.2 && t < T.trick! - 0.3) {
      // the command is run while the cable is still in; only then is it pulled
      d.term = { a: pr(t, T.want! - 0.1, T.want! + 0.2), lines: [{ s: 'scrcpy --tcpip', n: Math.floor(pr(snap(t), T.want! + 0.3, T.command! - 0.1) * 14) }], x: 110, y: 560 };
      d.wifi = pr(t, T.command! + 0.2, T.command! + 0.5);
    }
    if (t >= T.clicks! - 0.4 && t < T.lists! - 0.1) {
      const bx = WIN_PHONE.x + WIN_PHONE.w * 0.86, by = WIN_PHONE.y + WIN_PHONE.h * 0.84;
      const k = pr(t, T.clicks! - 0.4, T.clicks!, ease.inOutCubic);
      d.cursor = { x: lerp(700, bx, k), y: lerp(720, by, k), press: clamp((t - T.clicks! - 0.05) / 0.35) };
    }
    return d;
  }

  private streamingAt(t: number) { const T = this.T; return t >= T.trick! - 0.1 && t < T.lists! + 0.2; }

  private worldState(t: number): WorldState {
    const T = this.T;
    // the cable is pulled for the setup, plugged back in step 3, and pulled again once wireless
    let unplug = 0;
    if (t >= T.setup! + 0.05 && t < T.cable!) unplug = pr(t, T.setup! + 0.05, T.setup! + 0.55);
    else if (t >= T.cable! && t < T.cable! + 0.5) unplug = 1 - pr(t, T.cable!, T.cable! + 0.5);
    else if (t >= T.wifi!) unplug = pr(t, T.wifi!, T.wifi! + 0.55);
    const linked = !(t >= T.setup! + 0.2 && t < T.phone10! + 0.3) && t < T.wifi!;
    const stream = this.streamingAt(t) ? win(t, T.trick!, T.lists! + 0.2, 0.3, 0.3) : 0;
    const back = this.streamingAt(t) ? win(t, T.clicks! - 0.15, T.lists! + 0.2, 0.25, 0.3) : 0;
    // the air pulses carry the wireless link, then fade under the cards
    const air = t >= T.wifi! + 0.3 ? pr(t, T.wifi! + 0.3, T.wifi! + 0.8) * (1 - clamp(stream * 1.5)) * (1 - 0.6 * pr(t, T.lists!, T.lists! + 0.6)) : 0;
    const typing = t >= T.type! && t < T.obeys! - 0.1 ? t - T.type! : -1;
    const ms = t < T.scrcpy! - 0.3 ? win(t, T.click! - 0.55, T.click! + 0.5, 0.35, 0.35) : win(t, T.drag! - 0.1, T.lands! - 0.6, 0.3, 0.3);
    let hop = 0;
    for (const h of [T.phone0!, T.times!, T.allow! + 0.2, T.lands!]) if (t > h && t < h + 0.32) hop = 0.08 * Math.sin((Math.PI * (t - h)) / 0.32);
    const wg = win(t, T.wireless! - 0.05, T.wireless! + 0.5, 0.05, 0.2);
    return {
      phone: this.phoneState(t), desk: this.deskState(t), unplug,
      video: linked ? 0.85 : 0, clicks: linked && t >= T.click! - 0.3 ? 0.9 : 0, stream, back, air,
      // the copy holds on the window until the window itself is opaque, so the screen never blinks
      hook: t < 0.75 ? Math.min(0.999, clamp(t / 0.55)) : -1,
      drop: t >= T.lands! - 0.75 && t < T.lands! ? (t - T.lands! + 0.75) / 0.75 : -1,
      typing, mouse: [-0.35 * ms, -0.2 * ms], hop, wiggle: wg > 0 ? wg * Math.sin((t - T.wireless!) * 34) : 0,
    };
  }

  // ---------------------------------------------------------------- render
  /** windows where the 2D layer, a screen or a prop moves fast: redraw every motion-blur sample there */
  private fastAt(t: number) {
    const T = this.T;
    const spans: [number, number][] = [
      [0, 0.85], [T.phone0!, T.phone0! + 0.4], [T.click! - 0.55, T.click! + 0.75], [T.scrcpy! - 0.35, T.scrcpy! + 0.7], [T.second! - 0.15, T.second! + 0.5],
      [T.drag!, T.lands! + 0.3], [T.camera! + 0.2, T.camera! + 0.75], [T.setup! - 0.25, T.setup! + 0.6], [T.fake! - 0.25, T.sites! + 0.6], [T.cable!, T.cable! + 0.55],
      [T.allow! + 0.25, T.phone10! + 0.7], [T.wireless! - 0.05, T.wireless! + 0.5], [T.wifi!, T.wifi! + 0.6], [T.lists! - 0.1, T.ms70! + 0.35],
      [T.version! - 0.2, T.version! + 0.4], [T.stars! - 0.35, T.stars! + 0.4], [T.catch! - 0.25, T.catch! + 0.35], [T.sub! - 0.3, T.sub! + 2.2],
    ];
    return spans.some(([a, b]) => t >= a && t <= b);
  }
  private camSpeed(keyN: number) {
    const pose = (t: number) => {
      this.camPose(t);
      return ([[-4, 0, 1], [0, 1, 0], [4, 0, 1], [-2, 5, -1], [4, 5, -1], [-3.3, 3, 0.5]] as V3[]).map((p) => this.world.proj(p));
    };
    const a = pose(keyN / 30), b = pose((keyN + 1) / 30);
    return Math.max(...a.map((p, i) => Math.hypot(p.x - b[i]!.x, p.y - b[i]!.y)));
  }

  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer: r, comp } = this.ctx;
    const keyN = Math.round(f.t * 30);
    const fast = this.fastAt(f.t);
    const moving = this.camSpeed(keyN) > 5;
    // 3D and camera follow every sub-sample while something moves; screens and overlay only when 2D things move fast
    const t = fast || moving ? f.t : keyN / 30;
    const t2 = fast ? f.t : keyN / 30;
    const calm = !fast && !moving;
    if (calm && this.frameKey === keyN) {
      comp.draw(r, this.frameRT.texture, out, { mode: 'replace', opacity: 1, premult: false });
      return { hud: 0, ...this.post({ ...f, t }) };
    }
    if (!this.frameRT) this.frameRT = makeRT(W, H);
    if (!this.ms) this.ms = makeRT(W, H, { samples: 2 });
    const dst = calm ? this.frameRT : out;
    this.camPose(t);
    if (t !== this.lastWorld) {
      this.lastWorld = t;
      const ws = this.worldState(t);
      if (t2 !== t) { ws.phone = this.phoneState(t2); ws.desk = this.deskState(t2); }
      this.world.apply(ws, t, t2);
      this.world.renderView(r, t);
      clearRT(r, this.ms, LIN.ink, 1);
      r.setRenderTarget(this.ms);
      r.render(this.world.scene, this.world.cam);
    }
    comp.draw(r, this.ms.texture, dst, { mode: 'replace', opacity: 1, premult: false });
    if (t2 !== this.lastUi) {
      this.lastUi = t2;
      const U = this.ui; U.clear();
      const c = U.ctx;
      this.overlay(c, t2);
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0;
      U.upload();
    }
    comp.draw(r, this.ui.texture, dst);
    if (calm) { this.frameKey = keyN; comp.draw(r, this.frameRT.texture, out, { mode: 'replace', opacity: 1, premult: false }); }
    return { hud: 0, ...this.post({ ...f, t }) };
  }

  // ---------------------------------------------------------------- 2D overlay
  /** a pill label; `a` 0..1 pops it in, a falling `a` lifts it away without growing */
  private pill(c: C, s: string, x: number, y: number, a: number, o: { size?: number; bg?: string; fg?: string; fam?: string; align?: 'center' | 'left'; out?: number } = {}) {
    if (a <= 0) return 0;
    const size = o.size ?? 34, fam = o.fam ?? X;
    const w = measure(s, fam, size, 1) + size * 1.5, h = size * 1.85;
    const ox = o.align === 'left' ? 0 : -w / 2;
    const leave = o.out ?? 0;
    c.save(); c.globalAlpha *= clamp(a * 1.8) * (1 - leave);
    c.translate(x, y - 18 * ease.inCubic(leave)); const k = 0.8 + 0.2 * ob(a); c.scale(k, k);
    shadow(c, ox, -h / 2, w, h, h / 2, 20, 0.26);
    fr(c, ox, -h / 2, w, h, h / 2, o.bg ?? INK);
    tx(c, s, ox + w / 2, size * 0.36, size, fam, o.fg ?? '#FFFFFF', 'center', 1);
    c.restore();
    return w;
  }
  /** shows a pill between t0 and t1 (pop in, lift out) */
  private tag(c: C, t: number, t0: number, t1: number, s: string, x: number, y: number, o: Parameters<ScrcpyVideo['pill']>[5] = {}) {
    if (t < t0 || t > t1) return;
    this.pill(c, s, x, y, pr(t, t0, t0 + 0.22), { ...o, out: pr(t, t1 - 0.18, t1) });
  }
  /** a command in big type, typed in from t0, above the captions */
  private cmd(c: C, t: number, t0: number, t1: number, s: string, typeDur = 0.6, x = 960, size = 40) {
    if (t < t0 || t > t1) return;
    const n = Math.ceil(s.length * pr(snap(t), t0 + 0.1, t0 + 0.1 + typeDur));
    const w = measure(s, M, size) + 120, h = 84;
    const a = pr(t, t0, t0 + 0.2), leave = pr(t, t1 - 0.18, t1);
    c.save(); c.globalAlpha *= clamp(a * 2) * (1 - leave); c.translate(x, 890 - 18 * ease.inCubic(leave) + (1 - ob(a)) * 24);
    shadow(c, -w / 2, -h / 2, w, h, 20, 22, 0.3);
    fr(c, -w / 2, -h / 2, w, h, 20, '#151A26');
    tx(c, '$', -w / 2 + 36, 14, size, M, MINT);
    tx(c, s.slice(0, n), -w / 2 + 80, 14, size, M, '#F1F4FA');
    if (n < s.length) { c.fillStyle = TANG; c.fillRect(-w / 2 + 82 + measure(s.slice(0, n), M, size), -22, 16, 40); }
    c.restore();
  }
  private card(c: C, x: number, y: number, w: number, h: number, a: number, fn: () => void, bg = 'rgba(255,255,255,0.97)') {
    if (a <= 0) return;
    c.save(); c.globalAlpha *= clamp(a * 1.6);
    const k = 0.88 + 0.12 * ob(a); c.translate(x + w / 2, y + h / 2); c.scale(k, k); c.translate(-(x + w / 2), -(y + h / 2));
    shadow(c, x, y, w, h, 34, 36, 0.24);
    fr(c, x, y, w, h, 34, bg);
    fn();
    c.restore();
  }
  private illus(c: C) {
    c.save();
    fr(c, 1686, 16, 210, 36, 18, 'rgba(255,255,255,0.86)');
    tx(c, 'ILLUSTRATION', 1791, 42, 24, M, 'rgba(58,65,80,0.95)', 'center', 2);
    c.restore();
  }
  private step(c: C, t: number, n: number, label: string, t0: number, t1: number, x: number, y: number) {
    if (t < t0 || t > t1) return;
    const a = pr(t, t0, t0 + 0.25), leave = pr(t, t1 - 0.18, t1);
    c.save(); c.globalAlpha = clamp(a * 1.8) * (1 - leave); c.translate(x, y - 18 * ease.inCubic(leave)); const k = 0.8 + 0.2 * ob(a); c.scale(k, k);
    const w = measure(label, X, 44, 1) + 170;
    shadow(c, 0, -52, w, 104, 52, 20, 0.26);
    fr(c, 0, -52, w, 104, 52, '#FFFFFF');
    c.fillStyle = [COBALT, TANG, MINT][n - 1]!; c.beginPath(); c.arc(56, 0, 40, 0, TAU); c.fill(); tx(c, String(n), 56, 17, 48, X, '#FFFFFF', 'center');
    tx(c, label, 118, 16, 44, X, INK, 'left', 1);
    c.restore();
  }

  private overlay(c: C, t: number) {
    const T = this.T;
    const w = this.world;
    this.camPose(t);
    this.illus(c);
    // hook headline: whole on frame 0, then it lifts away
    if (t < T.click! - 0.1) {
      const leave = pr(t, T.click! - 0.3, T.click! - 0.1);
      const s = 'YOUR PHONE, ON YOUR PC';
      const size = 92, wd = measure(s, WIDE, size, 1), k = Math.min(1, 1560 / (wd + 80));
      const settle = 1.035 - 0.035 * pr(t, 0, 0.5, ease.outCubic);
      c.save(); c.globalAlpha = 1 - leave; c.translate(855, 104 - 24 * ease.inCubic(leave)); c.scale(k * settle, k * settle);
      shadow(c, -wd / 2 - 40, -66, wd + 80, 132, 28, 24, 0.22);
      fr(c, -wd / 2 - 40, -66, wd + 80, 132, 28, '#FFFFFF');
      c.font = font(WIDE, size); c.letterSpacing = '1px'; c.textAlign = 'left'; c.fillStyle = INK;
      c.fillText('YOUR PHONE, ', -wd / 2, 32);
      c.fillStyle = COBALT; c.fillText('ON YOUR PC', -wd / 2 + measure('YOUR PHONE, ', WIDE, size, 1), 32);
      c.letterSpacing = '0px'; c.restore();
    }
    // on 'window' a ring pulses round the mirrored window
    if (t >= T.window! && t < T.window! + 0.5) {
      const u = ease.outCubic(pr(t, T.window!, T.window! + 0.5)), g = 10 + 34 * u;
      const q = [[WIN_PHONE.x - g, WIN_PHONE.y - g], [WIN_PHONE.x + WIN_PHONE.w + g, WIN_PHONE.y - g], [WIN_PHONE.x + WIN_PHONE.w + g, WIN_PHONE.y + WIN_PHONE.h + g], [WIN_PHONE.x - g, WIN_PHONE.y + WIN_PHONE.h + g]].map(([x, y]) => w.proj(w.monPoint(x!, y!, 0.02)));
      c.save(); c.globalAlpha = 1 - u; c.strokeStyle = TANG; c.lineWidth = 10; c.lineJoin = 'round';
      c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); c.stroke(); c.restore();
    }
    // click + type: labels sit on the things themselves
    if (t > T.click! - 0.1 && t < T.scrcpy! + 0.2) {
      const m = w.proj([3.0, 0.5, 1.6]), kb = w.proj([0.55, 0.3, 0.9]), ph = w.proj(w.phonePoint(0.5, -0.02));
      this.tag(c, t, T.click! - 0.05, T.scrcpy! - 0.1, 'MOUSE', m.x, m.y - 62, { size: 36, bg: t < T.type! ? COBALT : SLATE });
      this.tag(c, t, T.type! - 0.1, T.scrcpy! - 0.05, 'KEYBOARD', kb.x, Math.min(905, kb.y - 58), { size: 36, bg: t < T.obeys! ? COBALT : SLATE });
      this.tag(c, t, T.obeys! - 0.35, T.scrcpy! + 0.2, 'THE PHONE REACTS', ph.x, Math.max(80, ph.y - 48), { size: 36, bg: MINT });
    }
    // the name: big letters rise from behind a line
    if (t > T.scrcpy! - 0.35 && t < T.open! - 0.1) {
      const leave = pr(t, T.open! - 0.3, T.open! - 0.1);
      const s = 'scrcpy', size = 196;
      c.save(); c.globalAlpha = 1 - leave; c.translate(0, -30 * ease.inCubic(leave));
      c.font = font(WIDE, size); c.textAlign = 'left';
      const total = c.measureText(s).width;
      let x = 960 - total / 2;
      c.save(); c.beginPath(); c.rect(0, 0, W, 256); c.clip();
      for (let i = 0; i < s.length; i++) {
        const p = pr(t, T.scrcpy! - 0.2 + i * 0.045, T.scrcpy! + 0.15 + i * 0.045);
        const dy = (1 - ob(p)) * 220;
        c.lineWidth = 14; c.strokeStyle = '#FFFFFF'; c.lineJoin = 'round';
        c.strokeText(s[i]!, x, 196 + dy); c.fillStyle = INK; c.fillText(s[i]!, x, 196 + dy);
        x += c.measureText(s[i]!).width;
      }
      c.restore(); c.restore();
      this.tag(c, t, T.scrcpy! + 0.3, T.open! - 0.15, 'pronounced “screen copy”', 960, 272, { size: 36, bg: '#FFFFFF', fg: INK, fam: B });
      this.tag(c, t, T.free! - 0.05, T.open! - 0.15, 'FREE · WINDOWS · MAC · LINUX', 340, 386, { size: 32, bg: COBALT });
      this.tag(c, t, T.noapp! - 0.05, T.open! - 0.1, 'NO ROOT · NO APP ON THE PHONE', 340, 466, { size: 32, bg: INK });
    }
    // second virtual screen
    this.tag(c, t, T.second! - 0.1, T.drag! - 0.3, 'A SECOND, VIRTUAL SCREEN', 960, 92, { size: 46, bg: COBALT });
    this.tag(c, t, T.virtual!, T.drag! - 0.3, 'Android 10+', 1540, 92, { size: 34, bg: INK });
    this.cmd(c, t, T.open! - 0.1, T.drag! - 0.3, 'scrcpy --new-display --start-app=org.videolan.vlc', 1.0, 1240, 34);
    // drag and drop (left, above the phone: the file icon on the desktop stays visible)
    this.tag(c, t, T.drag! - 0.1, T.add! - 0.2, 'DRAG & DROP', 360, 130, { size: 52, bg: INK });
    this.tag(c, t, T.lands!, T.add! - 0.2, '→ /sdcard/Download', 360, 232, { size: 34, bg: MINT, fam: M });
    // record
    this.tag(c, t, T.add!, T.camera! - 0.35, 'RECORD IT TO YOUR PC', 960, 96, { size: 52, bg: RED });
    this.cmd(c, t, T.add!, T.camera! - 0.35, 'scrcpy --record=file.mp4');
    if (t > T.records! && t < T.camera! - 0.35) {
      const p = w.proj(w.monPoint(WIN_PHONE.x + WIN_PHONE.w + 24, 140, 0.1));
      const on = Math.floor(t * 2) % 2 === 0;
      const a = pr(t, T.records!, T.records! + 0.22), leave = pr(t, T.camera! - 0.53, T.camera! - 0.35);
      c.save(); c.globalAlpha = clamp(a * 2) * (1 - leave); c.translate(p.x, p.y); c.scale(0.8 + 0.2 * ob(a), 0.8 + 0.2 * ob(a));
      shadow(c, 0, -36, 190, 72, 36, 18, 0.3); fr(c, 0, -36, 190, 72, 36, '#14171D');
      c.fillStyle = on ? RED : '#8A2A24'; c.beginPath(); c.arc(40, 0, 16, 0, TAU); c.fill();
      tx(c, 'REC', 68, 14, 40, X, '#FFFFFF'); c.restore();
    }
    // camera
    this.tag(c, t, T.camera! - 0.25, T.setup! - 0.2, "THE PHONE'S CAMERA, LIVE", 960, 96, { size: 52, bg: COBALT });
    this.tag(c, t, T.watch!, T.setup! - 0.2, 'Android 12+', 960, 190, { size: 34, bg: INK });
    this.cmd(c, t, T.camera! - 0.3, T.setup! - 0.2, 'scrcpy --video-source=camera');
    // three steps: the whole plan is on the card at once
    if (t > T.setup! - 0.15 && t < T.one! - 0.45) {
      const a = pr(t, T.setup! - 0.15, T.setup! + 0.15), leave = pr(t, T.one! - 0.65, T.one! - 0.45, ease.inCubic);
      c.save(); c.translate(960, 520); c.scale(1 - 0.25 * leave, 1 - 0.25 * leave); c.translate(-960, -520); c.globalAlpha = 1 - leave;
      this.card(c, 410, 300, 1100, 440, a, () => {
        tx(c, '3 STEPS', 960, 436, 104, WIDE, INK, 'center', 2);
        ['Developer options', 'Official download', 'Plug in + allow'].forEach((s, i) => {
          const x = 640 + i * 320, b = pr(t, T.setup! + 0.05 + i * 0.18, T.setup! + 0.4 + i * 0.18);
          if (b <= 0) return;
          c.save(); c.translate(x, 570); c.scale(ob(b), ob(b));
          c.fillStyle = [COBALT, TANG, MINT][i]!; c.beginPath(); c.arc(0, 0, 62, 0, TAU); c.fill(); tx(c, String(i + 1), 0, 24, 68, X, '#FFFFFF', 'center');
          c.restore();
          c.save(); c.globalAlpha *= clamp(b * 1.5); tx(c, s, x, 690, 34, B, SLATE, 'center'); c.restore();
        });
      });
      c.restore();
    }
    // step 1
    this.step(c, t, 1, 'DEVELOPER OPTIONS', T.one! - 0.1, T.two! - 0.15, 1040, 240);
    this.tag(c, t, T.build! - 0.1, T.two! - 0.15, 'About phone → Build number × 7', 1040, 362, { size: 36, bg: INK, align: 'left' });
    this.tag(c, t, T.usb! + 0.15, T.two! - 0.15, 'USB debugging: ON', 1040, 460, { size: 40, bg: COBALT, align: 'left' });
    // the two limits of step 1: Samsung hides Build number elsewhere; Xiaomi needs one more switch
    this.tag(c, t, T.seven!, T.two! - 0.15, 'Samsung: About phone → Software information', 1040, 552, { size: 30, bg: '#FFFFFF', fg: INK, fam: B, align: 'left' });
    if (t > T.seven! + 0.2 && t < T.two! - 0.15) {
      const a = pr(t, T.seven! + 0.2, T.seven! + 0.45) * (1 - pr(t, T.two! - 0.33, T.two! - 0.15));
      this.card(c, 1040, 610, 700, 122, a, () => {
        tx(c, 'Xiaomi and others: also turn on', 1074, 660, 32, B, SLATE);
        tx(c, '“USB debugging (Security settings)”', 1074, 706, 32, X, INK);
      });
    }
    // step 2: the label makes way for the zoom on the warning
    this.step(c, t, 2, 'OFFICIAL GITHUB ONLY', T.two! + 0.35, T.warns! - 0.15, 120, 100);
    // step 3
    this.step(c, t, 3, 'PLUG IN, TAP ALLOW', T.thr! - 0.1, T.want! - 0.2, 1100, 130);
    this.tag(c, t, T.cable! + 0.3, T.phone10! + 0.3, 'First time? Allow, then run it again', 1100, 430, { size: 36, bg: '#FFFFFF', fg: INK, align: 'left' });
    this.tag(c, t, T.cable! + 0.6, T.phone10! + 0.3, 'Trust only your own computer', 1100, 522, { size: 36, bg: TANG, align: 'left' });
    this.cmd(c, t, T.run! - 0.2, T.allow! - 0.3, 'scrcpy', 0.3);
    // wireless: run the command first, then pull the cable
    this.cmd(c, t, T.want! + 0.25, T.trick! - 0.35, 'scrcpy --tcpip', Math.max(0.4, T.command! - T.want! - 0.6));
    this.tag(c, t, T.command! - 0.3, T.wifi! + 0.3, 'with the cable still in', 1420, 890, { size: 30, bg: '#FFFFFF', fg: INK, fam: B });
    this.tag(c, t, T.command! + 0.4, T.wifi! + 0.45, 'SAME NETWORK', 1180, 72, { size: 40, bg: INK });
    this.tag(c, t, T.wifi! + 0.45, T.trick! - 0.2, 'NO CABLE · SAME NETWORK', 960, 96, { size: 46, bg: COBALT });
    // how it works
    this.tag(c, t, T.trick! - 0.15, T.lists!, 'HOW IT WORKS', 960, 90, { size: 46, bg: INK });
    const hiMid = w.proj(w.arc(WIN_PHONE, true, 0.5)), loMid = w.proj(w.arc(WIN_PHONE, false, 0.5));
    this.tag(c, t, T.streams! - 0.1, T.lists!, 'SCREEN → VIDEO →', hiMid.x, Math.max(196, hiMid.y - 140), { size: 40, bg: TANG });
    this.tag(c, t, T.clicks! - 0.15, T.lists!, '← CLICKS + KEYS', loMid.x, Math.min(870, loMid.y + 100), { size: 40, bg: COBALT });
    if (t > T.helper! - 0.1 && t < T.lists!) {
      const p = w.proj(w.phonePoint(0.5, 0.14, 0.05));
      this.tag(c, t, T.helper! - 0.05, T.lists!, 'TINY HELPER', p.x, p.y, { size: 30, bg: INK });
      this.tag(c, t, T.helper! + 0.25, T.lists!, 'NOTHING STAYS INSTALLED', 1560, 205, { size: 32, bg: MINT });
    }
    // the README's numbers, left of the devices
    if (t > T.lists! - 0.1 && t < T.version! - 0.15) {
      const a = win(t, T.lists!, T.version! - 0.2, 0.25, 0.2);
      this.card(c, 60, 180, 620, 300, a, () => {
        tx(c, '35–70', 370, 346, 150, WIDE, COBALT, 'center');
        tx(c, 'ms of delay', 370, 430, 46, B, INK, 'center');
      });
      this.card(c, 60, 510, 620, 280, a * pr(t, T.upto! - 0.1, T.upto! + 0.25), () => {
        const k = 1 + 0.06 * Math.sin(Math.PI * pr(t, T.fps!, T.fps! + 0.35));
        c.save(); c.translate(370, 612); c.scale(k, k); tx(c, 'up to 120', 0, 34, 100, WIDE, TANG, 'center'); c.restore();
        tx(c, 'frames per second', 370, 714, 40, B, INK, 'center');
        tx(c, 'depending on the device', 370, 762, 30, R, SLATE, 'center');
      });
      this.pill(c, "The project's own figures (README)", 370, 850, a, { size: 30, bg: INK, fam: B });
    }
    // version and stars: the card grows as each fact lands
    if (t > T.version! - 0.2 && t < T.catch! - 0.05) {
      const a = win(t, T.version! - 0.15, T.catch! - 0.1, 0.25, 0.15);
      const g = (t0: number) => ob(pr(t, t0, t0 + 0.3));
      const h = 170 + 90 * g(T.v52!) + 130 * g(T.dec!) + 160 * g(T.stars! - 0.35) + 100 * g(T.starsw!);
      this.card(c, 60, 110, 660, h, a, () => {
        tx(c, 'scrcpy 5.2', 390, 236, 96, WIDE, INK, 'center');
        this.pill(c, 'Released 22 December 2026', 390, 312, pr(t, T.v52!, T.v52! + 0.3), { size: 34, bg: COBALT });
        const n1 = pr(t, T.dec!, T.dec! + 0.3);
        if (n1 > 0) { c.save(); c.globalAlpha *= clamp(n1 * 2); tx(c, 'New: opt-in desktop mode', 390, 392, 38, B, INK, 'center'); tx(c, 'for virtual displays', 390, 440, 38, B, INK, 'center'); c.restore(); }
        const s = pr(t, T.stars! - 0.35, T.stars! - 0.1);
        if (s > 0) {
          c.save(); c.globalAlpha *= s;
          const k = 0.7 + 0.3 * ob(pr(t, T.stars! - 0.35, T.stars! + 0.05));
          c.translate(390, 530); c.scale(k, k); tx(c, '★ 158,913', 0, 30, 100, X, TANG, 'center');
          c.restore();
          c.save(); c.globalAlpha *= s; tx(c, 'GitHub stars · 23 Dec 2026', 390, 622, 34, B, SLATE, 'center'); c.restore();
        }
        this.pill(c, 'Apache-2.0 licence', 390, 706, pr(t, T.starsw!, T.starsw! + 0.3), { size: 34, bg: MINT });
      });
    }
    // the catch: the card grows row by row, and holds until the question takes its place
    if (t > T.catch! - 0.3 && t < T.sub! + 1.05) {
      const a = win(t, T.catch! - 0.2, T.sub! + 1.0, 0.3, 0.2);
      const g = (t0: number) => ease.outCubic(pr(t, t0 - 0.15, t0 + 0.15));
      const h = 200 + 170 * (g(T.android!) + g(T.catchusb!) + g(T.mostly!)) + 20;
      this.card(c, 820, 130, 1000, h, a, () => {
        tx(c, 'THE CATCH', 900, 250, 80, WIDE, INK);
        const row = (i: number, t0: number, title: string, sub: string, colr: string) => {
          const b = pr(t, t0 - 0.1, t0 + 0.25); if (b <= 0) return;
          const y = 320 + i * 170;
          c.save(); c.globalAlpha *= clamp(b * 2); c.translate((1 - ease.outCubic(b)) * 60, 0);
          fr(c, 900, y, 860, 146, 24, '#F4F6FA'); fr(c, 900, y, 14, 146, 7, colr);
          tx(c, title, 950, y + 66, 46, X, INK); tx(c, sub, 950, y + 118, 34, R, SLATE);
          c.restore();
        };
        row(0, T.android!, 'Android only', 'No iPhone support', RED);
        row(1, T.catchusb!, 'USB debugging is powerful', 'Allow only computers you trust', TANG);
        row(2, T.mostly!, 'Mostly typed commands', 'Options are typed in a terminal', COBALT);
        // a tick lands on 'trust', with the Allow press on the phone
        const k = pr(t, T.trust!, T.trust! + 0.3);
        if (k > 0) {
          c.save(); c.translate(1700, 563); c.scale(ob(k), ob(k));
          c.fillStyle = MINT; c.beginPath(); c.arc(0, 0, 36, 0, TAU); c.fill();
          c.strokeStyle = '#FFFFFF'; c.lineWidth = 9; c.lineCap = 'round'; c.lineJoin = 'round';
          c.beginPath(); c.moveTo(-16, 2); c.lineTo(-4, 14); c.lineTo(18, -12); c.stroke();
          c.restore();
        }
      });
    }
    // subscribe: a small reminder on the numbers shot, and the end card with a question
    subscribe(c, t, T.ms70! + 0.2, T.ms70! + 2.7, { x: 1650, y: 1000, s: 0.55 });
    subscribe(c, t, T.sub! - 0.1, this.ctx.audio.duration + 1, { x: 960, y: 955, s: 1.0 });
    this.tag(c, t, T.sub! + 0.4, this.ctx.audio.duration + 1, 'scrcpy · free on GitHub', 262, 985, { size: 30, bg: INK, fam: B });
    this.tag(c, t, T.sub! + 0.8, this.ctx.audio.duration + 1, 'A new tool every day', 1660, 985, { size: 30, bg: COBALT, fam: B });
    this.tag(c, t, T.sub! + 1.1, this.ctx.audio.duration + 1, 'What would you try first? Tell me below', 960, 810, { size: 36, bg: '#FFFFFF', fg: INK });
    this.captions(c, t);
  }

  private captions(c: C, t: number) {
    const T = this.T;
    if (t >= T.sub! - 0.15) return; // the end card shows the line itself
    drawCaps(c, this.chunks, t, {
      cx: 960, y: 992, rise: 10,
      before: (g, box, ch) => {
        g.save(); g.globalAlpha = box.a;
        shadow(g, box.x - 26, box.y - ch.size * 0.98, box.w + 52, ch.size * 1.42, ch.size * 0.4, 16, 0.22, 4, '30,18,6');
        fr(g, box.x - 26, box.y - ch.size * 0.98, box.w + 52, ch.size * 1.42, ch.size * 0.4, 'rgba(255,255,255,0.95)');
        g.restore();
      },
      word: (g, d) => {
        g.save(); g.globalAlpha = d.a; g.font = font(B, d.size); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        if (d.state === 'on') { fr(g, d.x - 7, d.y - d.size * 0.86, d.w + 14, d.size * 1.14, 10, COBALT); g.fillStyle = '#FFFFFF'; }
        else g.fillStyle = d.state === 'past' ? INK : ASH;
        g.fillText(d.s, d.x, d.y);
        g.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const T = this.T;
    const punchAt = [0.55, T.second!, T.lands!, T.times!, T.phone10! + 0.4, T.catch!];
    let zoom = 1;
    for (const p of punchAt) if (f.t >= p && f.t < p + 0.6) zoom = 1 + 0.018 * Math.exp(-(f.t - p) * 9);
    return { bloom: 0.12, bloomThreshold: 1.05, halation: 0.04, ca: 0, grain: 0.022, vignette: 0.18, zoom };
  }
}
