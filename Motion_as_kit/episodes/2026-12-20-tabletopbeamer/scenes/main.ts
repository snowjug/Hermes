// TableTop Beamer video (theme `beam`): a game table in a dark room lit only by a ceiling projector. Real 3D (three.js): the table, an illustrative board, miniatures,
// the projector with its beam and dust, a USB camera and a Raspberry Pi on its mount, a PC, a monitor and a phone; everything the projector "draws" is made in
// tb_proj.ts and falls on whatever stands on the table. A pure function of time. The beats follow the voice (word times in data/lyrics.json):
//   0.3  hook: a fire burns in a room, the camera follows the light up to the ceiling projector and back, a token moves, the fire follows
//   7.6  the title; 14.8 the USB camera: test patterns, the outlines snap onto the printed rooms, 24 piece types, effects trigger by themselves
//  25.0  PC -> Raspberry Pi -> projector, the phone as the remote; 32.2 why DLP (a mirror per pixel, black = no light); 39.0 board games: photo, rooms, tap
//  44.8  v2.3 RPG mode: fog of war, brushes, inch templates, black cutouts; 55.0 the catch (hardware, 327 of 350 frames, hobby project); 72.9 try it; 79.6 close
// Every claim is a row of FACTS.md; every drawn thing is the channel's own ILLUSTRATION, tagged on screen (a corner tag the whole video).
import * as THREE from 'three';
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { clamp, ease, lerp, noise1, TAU } from '@engine/util';
import { Stage } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { font, measure } from '@engine/type';
import { paintBattlemap, ROOMS, hexPts, BW, BD } from '@ep/tb_art';
import { Projection, newState, type ProjState } from '@ep/tb_proj';
import { World } from '@ep/tb_world';
import {
  BONE, SIG, EMBER, MINT, ASH, INK, DISP, DISPW, MONO, MONOB, sm, pr, pop, win, plate, chip, callout, leader, bbox, lightText, dlpChip, tickBar, dashboard, terminal,
  illustrationTag, rr, lab, rgb,
} from '@ep/tb_ui';

type C = CanvasRenderingContext2D;
type V3 = [number, number, number];
interface CamKey { t: number; p: V3; l: V3; f: number; stop?: boolean }

/** a C1-continuous camera path through the keys (Hermite, finite-difference tangents; `stop` keys have zero velocity) */
function splineCam(ks: CamKey[], t: number) {
  if (t <= ks[0]!.t) return ks[0]!;
  if (t >= ks[ks.length - 1]!.t) return ks[ks.length - 1]!;
  let i = 0; while (i < ks.length - 2 && t > ks[i + 1]!.t) i++;
  const a = ks[i]!, b = ks[i + 1]!, dt = b.t - a.t, u = (t - a.t) / dt;
  const gv = (o: CamKey, c: 'p' | 'l' | 'f', ax: number) => (c === 'f' ? o.f : (o[c] as number[])[ax]!);
  const tan = (k: number, c: 'p' | 'l' | 'f', ax: number) => {
    const K = ks[k]!; if (K.stop) return 0;
    const p = ks[Math.max(0, k - 1)]!, n = ks[Math.min(ks.length - 1, k + 1)]!, span = n.t - p.t;
    return span > 1e-6 ? (gv(n, c, ax) - gv(p, c, ax)) / span : 0;
  };
  const h = (c: 'p' | 'l' | 'f', ax: number) => {
    const v0 = gv(a, c, ax), v1 = gv(b, c, ax), m0 = tan(i, c, ax) * dt, m1 = tan(i + 1, c, ax) * dt, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m1;
  };
  return { t, p: [h('p', 0), h('p', 1), h('p', 2)] as V3, l: [h('l', 0), h('l', 1), h('l', 2)] as V3, f: h('f', 0) };
}

const R = ROOMS;

export default class TableTopBeamer extends Stage {
  P!: Projection; Wd!: World;
  cam = new THREE.PerspectiveCamera(34, W / H, 0.1, 500);
  st: ProjState = newState();
  lastP = NaN;
  chunks: CapChunk[] = [];
  camKeys: CamKey[] = [];
  tmp = new THREE.Vector3();
  snapCam = new THREE.PerspectiveCamera(34, W / H, 0.1, 500);
  snapT = NaN; scrT = 0;

  override init() {
    this.P = new Projection(paintBattlemap());
    this.Wd = new World(this.P);
    this.build();
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: DISP, size: 50, maxW: 1500, maxWords: 4 });
    this.chunks = this.chunks.filter((ch) => ch.start > 2.0);   // the first sentence is the big hook headline (draw()), not a caption
  }

  build() {
    const k = (line: string, specs: (string | [string, string, number?])[]) => this.take(line, specs);
    k('That fire', ['that', 'fire', ['isnt', "isn't"], ['real0', 'real'], 'ceiling', 'projector', 'free', 'app', ['move1', 'move', 0], ['move2', 'move', 1], 'token']);
    k("It's called", ['called', ['tt1', 'TableTop', 0], ['tt2', 'tabletop', 1], 'Beamer', ['free1', 'free'], ['opensource', 'open-source'], 'projection', 'mapping', ['real1', 'real'], ['board1', 'board'], 'games', 'RPGs']);
    k('On Nemesis', ['nemesis', 'usb', 'camera', 'above', ['table2', 'table'], 'lines', 'everything', 'up', 'itself', 'recognizes', ['n24', '24'], 'kinds', 'pieces', 'so', ['effects2', 'effects'], 'trigger', 'own']);
    k('Your PC', ['pc', 'renders', ['effects3', 'effects'], 'streams', 'raspberry', 'pi', 'feeds', ['projector3', 'projector'], 'phone', 'remote']);
    k('Why does it need', ['dlp', ['projector4', 'projector'], 'black', 'pixels', 'send', 'almost', 'light', 'only', ['effects4', 'effects'], 'glow']);
    k('For board games', ['upload', 'photo', 'draw', 'rooms', 'then', 'tap', 'one', 'fill', 'snow', 'heat', 'alarm']);
    k('Version 2.3', ['version', ['v23', '2.3'], 'rpg', 'mode', 'fog', 'war', 'brushes', ['fire6', 'fire'], 'ice', 'water', 'rulers', 'inches', 'cutouts', 'keep', ['light6', 'light'], 'terrain']);
    k('Now the catch', ['catch', 'you', 'need', ['ceiling7', 'ceiling'], 'shortthrow', ['dlp7', 'DLP'], ['projector7', 'projector'], ['raspberry7', 'Raspberry'], ['pi7', 'Pi'], ['pc7', 'PC'], ['camera7', 'camera'], 'optional', 'perfect', 'test', 'counter', 'correctly', ['n327', '327'], ['n350', '350'], 'frames', 'author', 'hobby', 'bugs']);
    k('Download a release', ['download', 'release', 'run', 'script', 'opens', 'dashboard', 'first', ['start2', 'start', 1], 'minutes']);
    k("That's TableTop", [['tt9', 'TableTop'], ['beamer9', 'Beamer'], ['free9', 'free'], ['open9', 'open'], 'source', 'subscribe', 'day']);
    this.camKeys = this.camPath();
  }

  // ------------------------------------------------------------------ camera
  camPath(): CamKey[] {
    const s = (k: string, d = 0) => this.s(k, d);
    const ks: CamKey[] = [
      { t: 0.0, p: [-2.6, 7.6, 12.6], l: [-0.6, 0.0, -2.0], f: 34 },
      // "That fire isn't real." (held to 1.7 s), then the camera follows the light up: a wide frame with the lamp, the whole beam and the fire at its foot (2.6 s, "ceiling"),
      // then the lens (3.34 s, "projector,"), and back down (the first sentence of the hook ends 0.36 s earlier than the draft: these keys are word times - 0.36)
      { t: 1.74, p: [-0.8, 8.4, 11.8], l: [-0.3, 0.3, -2.0], f: 34 },
      { t: 2.6, p: [12.0, 17.5, 40.0], l: [0.0, 17.5, -2.0], f: 58 },
      { t: 3.34, p: [11.0, 28.0, 31.0], l: [0.0, 36.0, 0.0], f: 38 },
      { t: 4.04, p: [9.6, 26.0, 29.0], l: [0.0, 33.0, 0.0], f: 38 },
      { t: 4.94, p: [2.2, 11.5, 13.0], l: [-0.3, 0.6, -2.2], f: 35 },
      { t: 5.64, p: [-0.2, 8.2, 11.4], l: [-0.3, 0.2, -2.4], f: 33 },
      { t: 7.7, p: [2.0, 7.4, 10.0], l: [0.2, 0.2, -2.6], f: 32 },
      // the title: pull back and up to the establishing shot
      { t: 10.8, p: [15, 19, 38], l: [-4, 6, 0], f: 40 },
      { t: 12.8, p: [13, 17, 34], l: [-4, 5, 0], f: 40 },
      { t: 14.0, p: [12, 16, 31], l: [-2, 4, 0], f: 40 },
      // the USB camera, then down above the table (`stop` keys hold the pose: no spline drift; the move down takes 0.8 s so the blur stays clean)
      { t: s('usb', -0.5), p: [20, 30, 18], l: [10.5, 38.4, 5.4], f: 28, stop: true },
      { t: s('above', 0.0), p: [19.2, 29.7, 17.4], l: [10.6, 38.3, 5.4], f: 29, stop: true },
      { t: s('lines', 0.45), p: [0.5, 35, 19], l: [0, 0, 0], f: 40 },
      { t: s('recognizes'), p: [-1, 29, 22], l: [8, 1, 1], f: 38 },
      { t: s('own') + 0.2, p: [-5, 23, 24], l: [8, 1, 1], f: 38 },
      // the stream: pull far back to see the PC, the Pi, the projector
      { t: s('pc', 0.2), p: [-14, 26, 74], l: [-14, 21, -3], f: 44 },
      { t: s('streams', 0.5), p: [-16, 28, 68], l: [-17, 24, -3], f: 44 },
      { t: s('feeds', 0.5), p: [-3, 33, 64], l: [-6, 26, -2], f: 44 },
      { t: s('phone', -0.15), p: [18, 10, 36], l: [14, 5, 11], f: 34 },
      { t: s('remote', 0.9), p: [16.5, 8.5, 32], l: [13, 4, 8], f: 33, stop: true },
      // DLP: up to the lens, then down into the table
      { t: s('dlp', -0.4), p: [8, 28, 16], l: [0, 39, 0], f: 40 },
      { t: s('dlp', 1.2), p: [2, 33, 9], l: [0, 40, 0], f: 36 },
      { t: s('black', 0.4), p: [1, 33, 8], l: [0, 40, 0], f: 36 },
      { t: s('only', 0.0), p: [2, 12, 14], l: [0, 0.5, -2], f: 34 },
      { t: s('glow', 0.5), p: [3, 8.4, 11], l: [0.5, 0.2, -2], f: 32 },
      // board games: above the board
      { t: s('upload', -0.1), p: [-2, 36, 17], l: [6, 0, 0], f: 40 },
      { t: s('alarm', 0.4), p: [0, 31, 17], l: [7, 0, 0], f: 40 },
      // RPG: straight down onto the mat
      { t: s('rpg', 0.2), p: [0, 33, 10], l: [0, 0, 0.5], f: 44 },
      { t: s('terrain', 0.6), p: [1, 32, 11], l: [1.5, 0, -0.5], f: 42 },
      // the catch: ONE steady wide room shot while the checklist names the projector, the Pi and the PC (numbered rings do the pointing), a whip to the USB camera,
      // then down onto the board for the counter; `stop` keys hold the poses (no spline overshoot)
      { t: s('catch', 0.0), p: [18, 27, 72], l: [-7, 24, 0], f: 44, stop: true },
      { t: s('camera7', 0.05), p: [9, 25, 58], l: [-6, 23.5, 0], f: 43, stop: true },
      { t: s('camera7', 0.65), p: [20, 30, 18], l: [10.5, 38.4, 5.4], f: 28, stop: true },
      { t: s('perfect', 0.3), p: [19.2, 29.7, 17.4], l: [10.6, 38.3, 5.4], f: 29, stop: true },
      { t: s('test', -0.15), p: [9, 28, 26], l: [2, 10, 0], f: 38 },
      { t: s('test', 0.45), p: [1, 36, 20], l: [0, 0, 0], f: 40, stop: true },
      { t: s('frames', 0.45), p: [-0.5, 33, 17.5], l: [0, 0, 0], f: 40, stop: true },
      { t: s('author', 0.5), p: [18, 27, 68], l: [0, 17, 0], f: 40 },
      // try it: the monitor (the dashboard opens)
      { t: s('download', 0.0), p: [10, 22, 76], l: [-8, 14, 0], f: 40 },
      { t: s('opens', -0.4), p: [-24, 15, 6], l: [-33, 9, -26], f: 40 },
      { t: s('start2', 0.15), p: [-26, 14, -2], l: [-34, 9, -26], f: 38, stop: true },
      // the close
      { t: s('tt9', -0.2), p: [20, 26, 70], l: [-2, 17, 0], f: 40 },
      { t: this.ctx.end, p: [14, 24, 62], l: [0, 16, 0], f: 40 },
    ];
    ks.sort((a, b) => a.t - b.t);
    return ks.filter((k, i) => i === 0 || k.t > ks[i - 1]!.t + 0.05);
  }

  // ------------------------------------------------------------------ the projector's picture at (snapped) time t
  state(t: number): ProjState {
    const S = this.st = newState(), s = (k: string, d = 0) => this.s(k, d);
    S.t = t; S.mode = 0; S.stars = 1;
    const fl = (x: number, z: number, r: number, k: number, ph = 0) => { if (k > 0.01) S.fires.push([x, z, r, k * (0.88 + 0.12 * Math.sin(t * 9 + ph))]); };
    const A = R[5]!, B = R[2]!, Rm7 = R[7]!;
    // hook: fire in room A, jumps to room B when the token lands
    const tM0 = s('move2', -0.35), tLand = s('token', 0.55);
    // the fire leaves room A as the token is lifted, travels with it (a flame under the token and a short trail of embers) and ignites in room B when it lands
    const fa = (1 - pr(t, tM0 - 0.05, tM0 + 0.45, ease.outCubic)) * (t < tLand + 1 ? 1 : 0);
    const fb = pr(t, tLand, tLand + 0.7, ease.outCubic) * (1 - pr(t, s('lines', -0.85), s('lines', -0.55)));
    fl(A.x - 0.4, A.z, 1.9, fa);
    fl(B.x, B.z, 1.9, fb * (1 + 0.5 * Math.exp(-(t - tLand) * 3.5)), 1);
    const fly = pr(t, tM0 - 0.05, tM0 + 0.25) * (1 - pr(t, tLand - 0.15, tLand + 0.05));
    if (fly > 0.01) {
      for (let i = 0; i < 4; i++) {
        const uu = ease.inOutCubic(clamp((t - tM0 - i * 0.07) / (tLand - tM0)));
        fl(lerp(A.x + 2.3, B.x - 0.3, uu) * 1.1, lerp(A.z + 0.3, B.z + 0.2, uu) * 1.1, i ? 0.62 - 0.1 * i : 0.95, fly * (i ? 0.55 - 0.13 * i : 0.8 + 0.2 * Math.sin(uu * Math.PI)), 11 + i);
      }
    }
    // the title: more life on the board (snow, heat)
    const titleK = win(t, s('free1', -0.3), s('nemesis', 0.1), 0.6, 0.5);
    S.roomFx[0]![0] = titleK * pr(t, s('opensource'), s('opensource', 0.6)); S.roomFx[7]![1] = titleK * pr(t, s('projection'), s('projection', 0.6));
    // auto calibration: effects clear, test dots, a scan line, outlines that are misaligned and snap (see lineWork)
    S.dots = pr(t, s('lines', -0.55), s('lines', 0.2), ease.linear) * (1 - pr(t, s('everything', 0.35), s('up', 0.35), ease.linear));
    S.scan = t > s('lines', 0.0) && t < s('up', 0.5) ? -12 + 24 * pr(t, s('lines', 0.0), s('up', 0.45), ease.inOutQuad) : NaN;
    // recognition and triggers
    const tAlarm = s('effects2', 0.0), tFire7 = s('trigger', -0.1);
    S.roomFx[6]![2] = pr(t, tAlarm, tAlarm + 0.3) * (1 - pr(t, s('pc', 0.4), s('pc', 0.9)));
    fl(Rm7.x, Rm7.z, 1.8, pr(t, tFire7, tFire7 + 0.5) * (1 - pr(t, s('phone', -0.4), s('phone', 0.2))), 2);
    // stream: a calm board, a tap on the phone lights a room
    const tTap = s('remote', 0.15);
    fl(R[3]!.x, R[3]!.z, 1.8, pr(t, tTap, tTap + 0.45) * (1 - pr(t, s('dlp', 0.4), s('dlp', 1.0))), 9);
    // DLP: only the effects glow
    const glowK = pr(t, s('only', -0.2), s('only', 0.6)) * (1 - pr(t, s('upload', -0.4), s('upload', 0.0)));
    fl(R[5]!.x, R[5]!.z, 2.0, glowK, 3); fl(R[2]!.x, R[2]!.z, 1.7, glowK, 4);
    // board games: outlines are drawn (see lineWork), then snow / heat / alarm on tap
    const offB = 1 - pr(t, s('version', 0.1), s('version', 0.6));
    S.roomFx[1]![0] = pr(t, s('snow', 0.0), s('snow', 0.5)) * offB; S.roomFx[3]![1] = pr(t, s('heat', 0.0), s('heat', 0.5)) * offB; S.roomFx[7]![2] = pr(t, s('alarm', 0.0), s('alarm', 0.3)) * offB;
    // the RPG mat: map, fog of war with reveals, brushes (see paintBrush), cutout
    const tMat = s('v23', 0.9);
    if (t >= tMat && t < s('catch', 0.2)) {
      S.mode = 1; S.stars = 0;
      S.mapAmt = 0.82 * pr(t, tMat + 0.35, tMat + 1.2) * (1 - pr(t, s('catch', -0.15), s('catch', 0.2)));
      const fogOn = pr(t, s('fog', -0.1), s('fog', 0.45)), reveal = pr(t, s('war', 0.0), s('war', 0.8));
      const mA = this.rpgMini(0, s('war', 0.0)), mB = this.rpgMini(2, s('war', 0.0)); // painted reveals: they stay where they were opened
      S.reveals = [[mB[0], mB[1], lerp(0.2, 4.4, ease.outCubic(reveal)), 1], [mA[0], mA[1], lerp(0.2, 3.1, ease.outCubic(reveal)), 0.8]];
      S.fogAmt = fogOn * (1 - pr(t, s('brushes', 0.1), s('brushes', 0.7)));
      const cutK = pr(t, s('keep', -0.1), s('light6', 0.2), ease.inOutCubic);
      if (cutK > 0.001) S.cuts = [[5.6, -7.4, 5.6 + 6.8 * cutK, -1.0]];
    }
    // the catch: the lamp is dimmer, the board is calm
    const dim = pr(t, s('catch', -0.2), s('catch', 0.5)) * (1 - pr(t, s('download', -0.2), s('download', 0.6)));
    if (t >= s('catch', 0.1)) { fl(R[5]!.x, R[5]!.z, 1.7, 0.6 * (1 - pr(t, s('tt9', -0.3), s('tt9', 0.1))), 5); S.stars = 1; }
    S.gain = 1 - 0.3 * dim;
    // the close: two fires, then the lamp goes out
    const closeK = pr(t, s('tt9', -0.1), s('tt9', 0.5)), end = this.ctx.end;
    fl(R[5]!.x, R[5]!.z, 1.9, closeK * (1 - pr(t, end - 1.6, end - 0.4)), 7); fl(R[2]!.x, R[2]!.z, 1.8, closeK * (1 - pr(t, end - 1.9, end - 0.7)), 8);
    S.gain *= 1 - 0.95 * pr(t, end - 1.7, end - 0.2, ease.inOutQuad);
    return S;
  }

  /** where the RPG miniatures stand on the mat */
  rpgMini(i: number, t: number): [number, number] {
    const base: [number, number][] = [[-10.5, 4.6], [-7.2, 7.4], [-3.6, 0.6], [3.2, 4.2], [6.6, 8.4]];
    const b = base[i]!;
    if (i === 2) { const u = pr(t, this.s('war', 0.1), this.s('brushes', 0.2), ease.inOutCubic); return [lerp(b[0], b[0] + 5.5, u), lerp(b[1], b[1] - 2.2, u)]; }
    if (i === 0) { const u = pr(t, this.s('war', 0.4), this.s('brushes', 0.4), ease.inOutCubic); return [lerp(b[0], b[0] + 3.4, u), lerp(b[1], b[1] - 4.0, u)]; }
    return b;
  }

  /** the brush strokes (masks: r fire, g ice, b water) */
  brushes(): { ch: 0 | 1 | 2; pts: [number, number][]; t0: number; t1: number }[] {
    return [
      { ch: 0, pts: [[-14, 6.5], [-11.5, 3.6], [-9, 4.4], [-6.5, 2.2]], t0: this.s('fire6', -0.05), t1: this.s('fire6', 0.5) },
      { ch: 1, pts: [[-5, -8.4], [-2.5, -6.0], [0.5, -7.0], [3.2, -9.6]], t0: this.s('ice', -0.05), t1: this.s('ice', 0.5) },
      { ch: 2, pts: [[0, 9.2], [3, 6.8], [6.2, 8.2], [9.5, 6.0]], t0: this.s('water', -0.05), t1: this.s('water', 0.5) },
    ];
  }
  strokePoint(pts: [number, number][], p: number): [number, number] {
    const n = pts.length - 1, f = clamp(p) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
    return [lerp(pts[i]![0], pts[i + 1]![0], u), lerp(pts[i]![1], pts[i + 1]![1], u)];
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, r = this.ctx.renderer, w = this.Wd;
    const tp = Math.round(t * 30) / 30;
    if (tp !== this.lastP) {
      this.lastP = tp;
      const s = this.state(tp);
      this.P.paintBrush((c) => this.paintBrush(c, tp));
      this.P.paintLines((c) => this.lineWork(c, tp));
      this.P.render(r, s);
      this.paintScreens(tp);
    }
    this.poseCam(this.cam, t);
    this.moveThings(t);
    w.tick(t, this.cam);
    r.setRenderTarget(out);
    r.render(w.scene, this.cam);
  }

  /** the camera pose at time t (mid() uses it for every sub-sample; scr() for the frame's own time inside the whips) */
  poseCam(cam: THREE.PerspectiveCamera, t: number) {
    const k = splineCam(this.camKeys, t);
    const dist = Math.hypot(k.p[0] - k.l[0], k.p[1] - k.l[1], k.p[2] - k.l[2]);
    const hs = Math.min(0.02 * dist, 0.5); // a breath of handheld drift
    cam.position.set(k.p[0] + hs * noise1(t * 0.31, 1), k.p[1] + hs * noise1(t * 0.27, 2), k.p[2] + hs * noise1(t * 0.23, 3));
    cam.fov = k.f; cam.updateProjectionMatrix();
    // steep (nearly top-down) views would roll wildly with an up vector of +y: blend to "up = away from the viewer" as the view turns vertical
    const horiz = Math.hypot(k.l[0] - k.p[0], k.l[2] - k.p[2]), elev = Math.atan2(k.p[1] - k.l[1], horiz), uw = sm(0.9, 1.35, elev);
    cam.up.set(0, 1 - uw, -uw).normalize();
    cam.lookAt(k.l[0] + hs * 0.5 * noise1(t * 0.29, 4), k.l[1] + hs * 0.5 * noise1(t * 0.19, 5), k.l[2]);
    cam.updateMatrixWorld();
  }

  // ------------------------------------------------------------------ the 3D set changes over time
  moveThings(t: number) {
    const w = this.Wd, s = (k: string, d = 0) => this.s(k, d), end = this.ctx.end;
    const A = R[5]!, B = R[2]!;
    // the hook: the token is lifted from room A and put down in room B
    const t0 = s('move2', -0.35), t1 = s('token', 0.55);
    const u = ease.inOutCubic(clamp((t - t0) / (t1 - t0)));
    const x = lerp(A.x + 2.3, B.x - 0.3, u), z = lerp(A.z + 0.3, B.z + 0.2, u);
    const lift = Math.sin(u * Math.PI) * 3.2;
    w.token.position.set(x, 0.34 + lift, z); w.token.rotation.y = u * 2.4;
    const tokSh = w.shadows[w.shadows.length - 1]!;
    tokSh.position.set(x, 0.365, z); tokSh.scale.setScalar(1 + lift * 0.25); (tokSh.material as THREE.MeshBasicMaterial).opacity = 1 - clamp(lift / 5) * 0.6;
    const rpg = t >= s('v23', 0.9) && t < s('catch', 0.3);
    // fire lights on the figures
    const fa = 1 - pr(t, t0 - 0.05, t0 + 0.45, ease.outCubic), fb = pr(t, t1, t1 + 0.7), fly = pr(t, t0 - 0.05, t0 + 0.25) * (1 - pr(t, t1 - 0.15, t1 + 0.05));
    // the first light follows the token while it is in the air (the fire travels with it)
    w.fireLights[0]!.position.set(fly > 0.01 ? x : A.x - 0.4, fly > 0.01 ? 1.2 + lift : 1.6, fly > 0.01 ? z : A.z);
    w.fireLights[0]!.intensity = (26 * fa + 20 * fly) * (0.85 + 0.15 * Math.sin(t * 11)) * (t < t1 + 1 ? 1 : 0);
    const fbAfter = t < s('lines', -0.85) ? fb : t > s('tt9', -0.1) ? 1 : t > s('opens') ? 0.7 : 0.35;
    w.fireLights[1]!.position.set(B.x, 1.6, B.z); w.fireLights[1]!.intensity = 26 * fbAfter * (0.85 + 0.15 * Math.sin(t * 13 + 1)) * (rpg ? 0 : 1) * (t > s('lines', -0.85) && t < s('own', 0.3) ? 0 : 1);
    w.fireLights[2]!.position.set(R[7]!.x, 1.6, R[7]!.z); w.fireLights[2]!.intensity = 22 * pr(t, s('trigger', -0.1), s('trigger', 0.5)) * (1 - pr(t, s('phone', -0.4), s('phone', 0.2))) * (t > s('upload', -0.4) ? 0 : 1) * (0.85 + 0.15 * Math.sin(t * 12));
    // the miniatures: board layout, one walks into room 6 during the recognition, the RPG layout on the mat
    const boardPos: [number, number][] = [[-5.2, 2.1], [1.4, 3.3], [-11.2, 3.0], [8.0, 2.6], [3.9, -4.2]];
    const walk = pr(t, s('kinds', -0.2), s('so', 0.3), ease.inOutCubic);
    w.minis.forEach((m, i) => {
      let px: number, pz: number, py = 0.34;
      if (rpg) { const p = this.rpgMini(i, t); px = p[0]; pz = p[1]; py = 0.5; }
      else if (i === 1) { px = lerp(boardPos[1]![0], R[6]!.x + 0.4, walk); pz = lerp(boardPos[1]![1], R[6]!.z + 0.9, walk); }
      else { px = boardPos[i]![0]; pz = boardPos[i]![1]; }
      m.position.set(px, py, pz);
      const pop0 = rpg ? pop(t, s('v23', 1.0) + i * 0.08, 0.35) : 1;
      m.scale.setScalar(Math.max(0.001, pop0) * (i === 2 || i === 0 ? 1.05 : 1));
      const bl = w.shadows[i]; if (bl) { bl.position.set(px, py + 0.025, pz); bl.visible = !rpg || pop0 > 0.5; }
    });
    const cr = w.creature; cr.position.set(rpg ? 5.0 : -0.2, rpg ? 0.5 : 0.34, rpg ? -8.6 : -2.8);
    const crOut = rpg ? 1 - pr(t, s('light6', 0.15), s('light6', 0.4), ease.inOutCubic) : 1; // shrinks away instead of vanishing
    cr.visible = crOut > 0.001; cr.scale.setScalar(Math.max(0.001, crOut));
    // the mat slides in over the board and out again after the RPG part
    const matIn = pr(t, s('v23', 0.55), s('v23', 1.15), ease.inOutCubic), matOut = pr(t, s('catch', -0.15), s('catch', 0.45), ease.inOutCubic);
    w.mat.visible = t > s('v23', 0.5) && t < s('catch', 0.5);
    w.mat.position.set(-48 * (1 - matIn) + 48 * matOut, 0.42, 0);
    w.board.visible = !(t > s('v23', 1.1) && t < s('catch', 0.0));
    w.token.visible = !rpg; tokSh.visible = !rpg;
    // the castle (RPG): a pop at "cutouts"
    const cs = pop(t, s('cutouts', 0.0), 0.5);
    w.castle.visible = rpg && cs > 0.001; w.castle.scale.setScalar(Math.max(0.001, cs) * 1.2); w.castle.position.y = 0.5 - (1 - clamp(cs)) * 1.5;
    // the damage cubes drop into room 7
    w.cubes.children.forEach((c, i) => {
      const t00 = s('kinds', 0.4) + i * 0.25, k = clamp((t - t00) / 0.28), gone = pr(t, s('upload', -0.65), s('upload', -0.4), ease.inOutCubic);
      c.visible = t > t00 && gone < 0.999; c.scale.setScalar(Math.max(0.001, 1 - gone)); c.position.y = 0.57 + (1 - ease.inQuad(k)) * 3.2; c.position.x = R[7]!.x - 1.4 + i * 0.8; c.position.z = R[7]!.z + 0.2 + (i % 2) * 0.7;
    });
    // PC, monitor, stream, phone
    const farK = t > 14.0;
    w.pc.visible = farK; w.monitor.visible = farK; w.stream.visible = t > 24.0; w.phone.visible = t > 24.0;
    // the PC's mint LED strip is a hairline that grows as the camera pushes in on the try-it beat and would strike through the chips: it goes dark as that beat starts
    const ledK = 1 - pr(t, s('download', -0.65), s('download', -0.4), ease.linear);
    w.pcLed.visible = ledK > 0.01; (w.pcLed.material as THREE.MeshBasicMaterial).color.setHex(0x34e7a9).multiplyScalar(ledK);
    w.streamMat.uniforms.uInt!.value = win(t, s('streams', -0.2), s('projector3', 0.9), 0.4, 0.6);
    // the try-it beat (the PC is dark while the viewer starts the app): a brighter light on the PC until the dashboard has opened, then back to the old level
    w.pcLight.intensity = 55 * win(t, s('pc', -0.4), s('remote', 0.2), 0.5, 0.6) + 40 * win(t, s('pc7', -0.5), s('pc7', 1.4), 0.4, 0.5) + (40 + 125 * (1 - pr(t, s('opens', 0.5), s('opens', 1.0), ease.linear))) * win(t, s('download', -0.4), s('tt9', 0.0), 0.5, 0.5);
    w.pcLight.position.set(-28, 22, -2);
    // the camera's field of view, and the beam
    const frHook = win(t, s('usb', 0.0), s('recognizes', -0.3), 0.4, 0.6) * (0.55 + 0.35 * pr(t, s('above', -0.1), s('lines', -0.3), ease.linear)) * (1 - 0.6 * win(t, s('lines', 0.0), s('up', 1.0), 0.3, 0.5));
    w.camFrustumMat.opacity = frHook + 0.4 * win(t, s('camera7', 0.6), s('optional', 1.4), 0.4, 0.6);
    w.piLight.intensity = 10 + 24 * (win(t, s('raspberry', -0.3), s('raspberry', 1.2), 0.3, 0.5) + win(t, s('raspberry7', -0.3), s('raspberry7', 1.8), 0.3, 0.5));
    // the hook follows the light up the beam and back: the shaft glows and its dust is thick while the camera is inside it
    const hookBeam = win(t, 1.85, 4.85, 0.5, 0.5), dlpCardK = win(t, s('dlp', -0.6), s('only', 0.0), 0.35, 0.5);
    const beamI = 1.0 + 0.9 * hookBeam + 0.9 * pr(t, s('feeds', 0.0), s('feeds', 0.2)) * (1 - pr(t, s('feeds', 0.2), s('feeds', 1.0)));
    w.dustMat.uniforms.uInt!.value = 1.0 + 1.5 * hookBeam;
    for (const m of [w.beamMat, w.beamCoreMat]) (m.uniforms.uCol!.value as THREE.Vector3).set(1, 0.92 - 0.34 * hookBeam, 0.8 - 0.56 * hookBeam);
    const beamK = (1 - 0.3 * pr(t, s('catch', -0.2), s('catch', 0.5)) * (1 - pr(t, s('download', -0.2), s('download', 0.6)))) * (1 - 0.9 * pr(t, end - 1.7, end - 0.2));
    w.beamMat.uniforms.uInt!.value = beamI * beamK; w.beamCoreMat.uniforms.uInt!.value = (0.7 + 1.1 * hookBeam) * beamK * (1 - 0.8 * dlpCardK);
    // the castle: a little room light once the cutout has taken the projector's light off it
    w.ambient.intensity = 0.5 + 0.45 * win(t, s('download', -0.4), s('opens', 0.5), 0.5, 0.6); // a little room light while the viewer starts the app (the PC and the monitor were a black slab)
    w.castleLight.intensity = 26 * pr(t, s('cutouts', 0.1), s('cutouts', 0.7)) * (rpg ? 1 : 0);
    const dlpCard = win(t, s('dlp', -0.6), s('only', 0.0), 0.35, 0.5);
    const off = (1 - 0.8 * pr(t, end - 1.7, end - 0.2)) * (1 - 0.88 * dlpCard);
    (w.lensGlow.material as THREE.MeshBasicMaterial).color.setRGB(7 * off, 6.3 * off, 5.2 * off);
    // "only the effects glow": the room goes dark, the board's own print almost disappears
    const dark = pr(t, s('only', -0.3), s('only', 0.5)) * (1 - pr(t, s('upload', -0.4), s('upload', 0.1)));
    w.ambient.intensity = w.ambient.intensity * (1 - 0.8 * dark); w.rim.intensity = 1.1 * (1 - 0.7 * dark);
    (w.board.material as THREE.MeshStandardMaterial[])[2]!.emissiveIntensity = 0.55 * (1 - 0.85 * dark);
    // software GL shades every light of the scene in every lit pixel, on or off: a light that is off is hidden instead (the same picture, fewer lights per pixel)
    for (const l of [...w.fireLights, w.pcLight, w.castleLight]) l.visible = l.intensity > 0;
  }

  /** the PC monitor and the phone: canvases, painted once per frame while they are on screen */
  paintScreens(t: number) {
    const w = this.Wd, s = (k: string, d = 0) => this.s(k, d);
    if (t > 24 && t < 32.5) {
      const c = w.phoneCv.getContext('2d')!; const tap = t > s('remote', 0.1) ? 0 : -1;
      dashboard(c, 512, 1024, t, { tap, press: pr(t, s('remote', 0.1), s('remote', 0.3)) * (1 - pr(t, s('remote', 0.3), s('remote', 0.6))), portrait: true }); w.phoneTex.needsUpdate = true;
    }
    if (t > 24 && t < 80.5) {
      (w.monitorScr.material as THREE.MeshBasicMaterial).map = w.monitorTex;
      const c = w.monitorCv.getContext('2d')!; c.save(); c.fillStyle = '#080a0f'; c.fillRect(0, 0, 1020, 680);
      // while the viewer starts the app the screen is dark; the dashboard comes up on "opens"
      const dark = t > s('download', -0.3) && t < s('opens', -0.05), boot = t >= s('opens', -0.05) && t < s('opens', 0.4) ? pr(t, s('opens', -0.05), s('opens', 0.4), ease.linear) : 1;
      if (dark) {
        c.restore(); // a dark screen while the viewer starts the app (the terminal card is the only terminal), but a live one: a faint glow, a window outline and a blinking prompt caret (never a black rectangle)
        const g2 = c.createLinearGradient(0, 0, 0, 680); g2.addColorStop(0, '#16303f'); g2.addColorStop(1, '#0b141d'); c.fillStyle = g2; c.fillRect(0, 0, 1020, 680);
        c.strokeStyle = 'rgba(52,231,169,0.4)'; c.lineWidth = 3; rr(c, 40, 60, 940, 560, 18); c.stroke();
        if (Math.floor(t * 2.4) % 2 === 0) { c.fillStyle = 'rgba(52,231,169,0.9)'; c.fillRect(74, 108, 24, 44); }
      } else {
        if (boot < 1) { // the idle screen fades out under the dashboard: the screen never drops below the idle level, so it cannot blink to black on "opens"
          c.save(); c.globalAlpha = 1 - boot;
          const g3 = c.createLinearGradient(0, 0, 0, 680); g3.addColorStop(0, '#16303f'); g3.addColorStop(1, '#0b141d'); c.fillStyle = g3; c.fillRect(0, 0, 1020, 680);
          c.strokeStyle = 'rgba(52,231,169,0.4)'; c.lineWidth = 3; rr(c, 40, 60, 940, 560, 18); c.stroke();
          c.restore();
        }
        c.globalAlpha = boot;
        c.save(); c.translate(24, 90); const sc = 640 / BW; c.scale(sc, sc);
        c.fillStyle = '#0d141c'; c.fillRect(0, 0, BW, BD);
        R.forEach((Rm, i) => {
          const pts = hexPts(Rm.x + BW / 2, Rm.z + BD / 2, Rm.r * 0.95); c.beginPath(); pts.forEach(([x, z], k) => (k ? c.lineTo(x, z) : c.moveTo(x, z))); c.closePath();
          const fire = (i === 2 || i === 7) ? 1 : 0; c.fillStyle = fire ? `rgba(255,120,30,${0.5 + 0.16 * Math.sin(t * 9 + i * 1.7)})` : '#101a24'; c.fill(); c.strokeStyle = MINT; c.lineWidth = 0.1; c.stroke();
        });
        c.restore();
        c.translate(690, 20); dashboard(c, 310, 640, t, { portrait: true, tap: 0, press: 0 }); c.restore();
        c.save(); c.globalAlpha = boot; lab(c, 'DASHBOARD  .  http://localhost:4173/', 24, 60, 24, MONO, ASH, { sp: 1.0 }); c.restore();
      }
      w.monitorTex.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------------ table-space line work: outlines, templates, rulers (inches)
  lineWork(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const glow = (path: () => void, col: string, lw: number, a: number) => {
      c.lineJoin = 'round'; c.lineCap = 'round';
      c.strokeStyle = col; c.globalAlpha = 0.16 * a; c.lineWidth = lw * 5; path(); c.stroke();
      c.globalAlpha = 0.34 * a; c.lineWidth = lw * 2.4; path(); c.stroke();
      c.globalAlpha = a; c.lineWidth = lw; path(); c.stroke();
      c.globalAlpha = 1;
    };
    // calibration outlines: rotated, scaled and offset, then snapping onto the printed rooms
    const tOn = s('lines', 0.2), tSnap = s('up', 0.1);
    const prog = pr(t, tOn, tSnap, ease.outCubic), mis = 1 - prog, jolt = Math.exp(-Math.max(0, t - tSnap) * 7) * Math.sin(Math.max(0, t - tSnap) * 40) * 0.05;
    const aOut = win(t, tOn, s('own', 0.5), 0.25, 1.0) * (0.55 + 0.45 * pr(t, tSnap - 0.1, tSnap + 0.06));
    if (aOut > 0.01) {
      c.save(); c.translate(1.5 * mis, -0.9 * mis); c.rotate(0.085 * mis + jolt); const sc = 1 + 0.07 * mis; c.scale(sc, sc);
      R.forEach((Rm) => { const pts = hexPts(Rm.x, Rm.z, Rm.r * 0.98); glow(() => { c.beginPath(); pts.forEach(([x, z], k) => (k ? c.lineTo(x, z) : c.moveTo(x, z))); c.closePath(); }, MINT, 0.075, aOut); });
      c.restore();
    }
    // board games: draw the rooms (a cursor traces each hexagon in turn)
    const d0 = s('draw', -0.05), d1 = s('then', 0.0);
    if (t > d0 && t < s('version', 0.7)) {
      const k = (t - d0) / (d1 - d0), n = R.length, keep = 1 - pr(t, s('alarm', 0.6), s('version', 0.6));
      R.forEach((Rm, i) => {
        const p = clamp(k * n - i); if (p <= 0) return;
        const pts = hexPts(Rm.x, Rm.z, Rm.r * 0.98), segs = 6, upto = p * segs;
        glow(() => { c.beginPath(); for (let j = 0; j <= Math.min(segs, Math.ceil(upto)); j++) { const q = pts[j % 6]!, q0 = pts[(j - 1 + 6) % 6]!; if (j === 0) { c.moveTo(q[0], q[1]); continue; } const f = Math.min(1, upto - (j - 1)); c.lineTo(lerp(q0[0], q[0], f), lerp(q0[1], q[1], f)); } }, MINT, 0.075, 0.95 * keep);
        if (p < 1) { const j = Math.floor(upto), q0 = pts[j % 6]!, q1 = pts[(j + 1) % 6]!, f = upto - j; c.fillStyle = MINT; c.globalAlpha = keep; c.beginPath(); c.arc(lerp(q0[0], q1[0], f), lerp(q0[1], q1[1], f), 0.2, 0, TAU); c.fill(); c.globalAlpha = 1; }
      });
    }
    // RPG templates: radius, cone, ruler (cyan), with inch labels
    const CY = '#27F1FF';
    if (t >= s('rulers', -0.1) && t < s('catch', 0.2)) {
      const k = pr(t, s('rulers', -0.05), s('rulers', 0.5)), kc = pr(t, s('inches', -0.1), s('inches', 0.45)), kr = pr(t, s('inches', 0.2), s('inches', 0.7));
      const out = 1 - pr(t, s('catch', -0.2), s('catch', 0.1));
      const m2 = this.rpgMini(2, t), m3 = this.rpgMini(3, t), m0 = this.rpgMini(0, t);
      const tx = (str: string, x: number, z: number, size: number, col: string, a = 1, ang = 0) => {
        c.save(); c.translate(x, z); c.rotate(ang); c.scale(size / 30, size / 30); c.globalAlpha = a; c.font = font(MONOB, 30); c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = 'rgba(0,0,0,0.55)'; const wd = measure(str, MONOB, 30) + 18; c.fillRect(-wd / 2, -22, wd, 44); c.fillStyle = col; c.fillText(str, 0, 2); c.restore();
      };
      if (k > 0) {
        const rad = 6 * ease.outBack(k, 1.4);
        c.save(); c.globalAlpha = out; c.fillStyle = 'rgba(39,241,255,0.10)'; c.beginPath(); c.arc(m2[0], m2[1], rad, 0, TAU); c.fill(); c.restore();
        glow(() => { c.beginPath(); c.arc(m2[0], m2[1], rad, 0, TAU); }, CY, 0.09, out);
        glow(() => { c.beginPath(); c.moveTo(m2[0], m2[1]); c.lineTo(m2[0] + rad * 0.7071, m2[1] + rad * 0.7071); }, CY, 0.07, out * 0.9);
        tx('6 in', m2[0] - rad * 0.5, m2[1] - rad * 0.55, 1.5, BONE, out * k);
      }
      if (kc > 0) {
        const L = 9 * ease.outCubic(kc), a0 = -0.75, hw = 0.5, px = m3[0], pz = m3[1];
        c.save(); c.globalAlpha = out; c.fillStyle = 'rgba(39,241,255,0.12)'; c.beginPath(); c.moveTo(px, pz); c.arc(px, pz, L, a0 - hw, a0 + hw); c.closePath(); c.fill(); c.restore();
        glow(() => { c.beginPath(); c.moveTo(px, pz); c.lineTo(px + Math.cos(a0 - hw) * L, pz + Math.sin(a0 - hw) * L); c.arc(px, pz, L, a0 - hw, a0 + hw); c.lineTo(px, pz); }, CY, 0.09, out);
        tx('9 in', px + Math.cos(a0) * L * 0.6, pz + Math.sin(a0) * L * 0.6, 1.5, BONE, out * kc);
      }
      if (kr > 0) {
        const ax = m0[0], az = m0[1], bx = lerp(m0[0], m3[0], ease.outCubic(kr)), bz = lerp(m0[1], m3[1], ease.outCubic(kr)), dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
        glow(() => { c.beginPath(); c.moveTo(ax, az); c.lineTo(bx, bz); }, '#FFFFFF', 0.06, 0.9 * out);
        c.save(); c.translate(ax, az); c.rotate(ang); c.strokeStyle = BONE; c.globalAlpha = 0.9 * out; c.lineWidth = 0.05;
        for (let q = 0; q <= len; q += 1) { c.beginPath(); c.moveTo(q, -0.22 * (q % 5 === 0 ? 1.8 : 1)); c.lineTo(q, 0.22 * (q % 5 === 0 ? 1.8 : 1)); c.stroke(); } c.restore();
        tx(`${Math.round(len)} in`, (ax + bx) / 2, (az + bz) / 2 - 1.3, 1.5, BONE, out * kr, 0);
      }
    }
  }

  paintBrush(c: CanvasRenderingContext2D, t: number) {
    if (this.st.mode !== 1) return;
    c.lineCap = 'round'; c.lineJoin = 'round'; c.globalCompositeOperation = 'lighter';
    const col = ['rgba(255,0,0,1)', 'rgba(0,255,0,1)', 'rgba(0,0,255,1)'];
    for (const b of this.brushes()) {
      const p = pr(t, b.t0, b.t1, ease.inOutQuad); if (p <= 0) continue;
      c.strokeStyle = col[b.ch]!; c.lineWidth = 1.5;
      c.beginPath(); const n = 28; for (let i = 0; i <= n; i++) { const q = this.strokePoint(b.pts, (i / n) * p); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.stroke();
    }
  }

  // ------------------------------------------------------------------ screen helpers
  scr(x: number, y: number, z: number): [number, number, boolean] {
    this.tmp.set(x, y, z).project(this.snapPose());
    return [(this.tmp.x * 0.5 + 0.5) * W, (1 - (this.tmp.y * 0.5 + 0.5)) * H, this.tmp.z < 1 && Math.abs(this.tmp.x) < 1.2 && Math.abs(this.tmp.y) < 1.2];
  }

  /** a label that follows a 3D point is drawn once per motion-blur sub-sample and would print stepped copies inside a fast whip: there (the two pull-backs) it uses the camera of its frame's own time, so it stays ONE crisp label while the 3D blurs under it */
  snapPose() {
    const t = this.scrT;
    if (!((t > 24.3 && t < 25.6) || (t > 29.3 && t < 30.6))) return this.cam;
    const tp = Math.round(t * 30) / 30;
    if (tp !== this.snapT) { this.poseCam(this.snapCam, tp); this.snapT = tp; }
    return this.snapCam;
  }

  // ------------------------------------------------------------------ the 2D overlay
  override draw(c: C, f: Frame) {
    const t = f.t, s = (k: string, d = 0) => this.s(k, d), A = this.Wd.anchors, ph = t;
    this.scrT = t;
    // a dark wash from the left edge under the type; its top and bottom edges are feathered (a hard edge reads as a floating rectangle across the picture)
    const scrim = (a: number, y0 = 150, h = 720) => {
      const g = c.createLinearGradient(0, 0, 1250, 0); g.addColorStop(0, `rgba(6,7,11,${0.78 * a})`); g.addColorStop(1, 'rgba(6,7,11,0)'); c.fillStyle = g;
      const a0 = c.globalAlpha;
      for (let y = 0; y < h; y += 6) { const m = Math.min(6, h - y), yc = y + m / 2; c.globalAlpha = a0 * sm(0, 90, yc) * sm(0, 150, h - yc); c.fillRect(0, y0 + y, 1300, m); }
      c.globalAlpha = a0;
    };
    // ---------- the hook headline (0.28 - 2.3): the thumbnail's own type for the first sentence, so a muted autoplay reads it (its caption chunk is skipped)
    {
      const a = 1 - pr(t, this.e('real0', 0.05), this.e('real0', 0.4), ease.inCubic);
      if (a > 0.01 && t < 2.6) {
        c.save(); c.globalAlpha = a; scrim(1, 40, 560);
        lightText(c, 'THAT FIRE', 112, 260, 168, DISPW, { k: pr(t, s('that', -0.05), s('fire', 0.2), ease.linear), sp: -2, glow: 30 });
        lightText(c, "ISN'T REAL.", 112, 440, 168, DISPW, { k: pr(t, s('isnt', -0.05), s('real0', 0.15), ease.linear), col: EMBER, halo: 'rgba(255,107,31,0.95)', sp: -2, glow: 34 });
        c.restore();
      }
    }
    // ---------- title (7.6 - 14.8)
    {
      const a = 1 - pr(t, s('nemesis', -0.4), s('nemesis', 0.1), ease.inCubic);
      if (a > 0.01 && t > s('tt1') - 0.2) {
        c.save(); c.globalAlpha = a; scrim(1);
        lightText(c, 'TABLETOP', 112, 330, 168, DISPW, { k: pr(t, s('tt1'), s('tt1', 0.7), ease.linear), sp: -2, sw: pr(t, s('tt1', 0.8), s('tt1', 1.4), ease.linear) });
        lightText(c, 'BEAMER', 112, 500, 168, DISPW, { k: pr(t, s('beamer'), s('beamer', 0.7), ease.linear), col: EMBER, halo: 'rgba(255,107,31,0.9)', sp: -2, sw: pr(t, s('beamer', 0.8), s('beamer', 1.4), ease.linear) });
        const chips: [string, number][] = [['FREE', s('free1')], ['OPEN SOURCE', s('opensource')], ['PROJECTION MAPPING', s('projection')], ['BOARD GAMES', s('board1')], ['TABLETOP RPGs', s('tt2')], ['NEEDS A CEILING PROJECTOR', s('tt2', 0.3)]];
        const xs = [112, 112, 112];
        chips.forEach(([txtS, tt], i) => {
          const row = i < 3 ? 0 : i < 5 ? 1 : 2, wd = measure(txtS, MONOB, 34, 3.4) + 51, cx = xs[row]! + wd / 2; xs[row]! += wd + 14;
          const k = pop(t, tt - 0.05, 0.3); if (k > 0.001) chip(c, txtS, cx, 592 + row * 82, { size: 34, k, line: i === 0 || i === 5 ? EMBER : MINT, col: i === 0 || i === 5 ? (i === 0 ? EMBER : BONE) : BONE, fill: 'rgba(8,10,15,0.84)' });
        });
        c.restore();
      }
    }
    // ---------- the close (80.1 - end)
    {
      const tClose = s('tt9', -0.05), a = win(t, tClose, this.ctx.end + 5, 0.3, 0.3);
      if (a > 0.01) {
        c.save(); c.globalAlpha = a; scrim(1, 150, 760);
        lightText(c, 'TABLETOP', 112, 330, 168, DISPW, { k: pr(t, s('tt9'), s('tt9', 0.7), ease.linear), sp: -2, sw: pr(t, s('tt9', 0.8), s('tt9', 1.4), ease.linear) });
        lightText(c, 'BEAMER', 112, 500, 168, DISPW, { k: pr(t, s('beamer9'), s('beamer9', 0.7), ease.linear), col: EMBER, halo: 'rgba(255,107,31,0.9)', sp: -2, sw: pr(t, s('beamer9', 0.8), s('beamer9', 1.4), ease.linear) });
        const items: [string, number][] = [['FREE', s('free9')], ['OPEN SOURCE', s('open9')], ['GPL-3.0', s('source', 0.3)]];
        let x = 112;
        items.forEach(([txtS, tt], i) => { const wd = measure(txtS, MONOB, 34, 3.4) + 51, k = pop(t, tt - 0.05, 0.3); if (k > 0.001) chip(c, txtS, x + wd / 2, 592, { size: 34, k, line: i === 0 ? EMBER : MINT, col: i === 0 ? EMBER : BONE }); x += wd + 24; });
        const k2 = pr(t, s('source', 0.5), s('source', 1.0)); if (k2 > 0) { lab(c, 'github.com/McFredward/TableTop-Beamer', 116, 690, 31, MONO, rgb(ASH, 0.95 * k2), { sp: 1 }); lab(c, 'BY MCFREDWARD . v2.3.0 . 18 DEC 2026', 116, 734, 26, MONO, rgb(ASH, 0.9 * k2), { sp: 1.0 }); }
        c.restore();
      }
    }
    // ---------- the hook: where the token trick comes from (README demo: Nemesis board + the optional camera)
    {
      const aD = win(t, s('move1', -0.3), s('token', 1.3), 0.3, 0.4);
      if (aD > 0.01) { c.save(); c.globalAlpha = aD; this.topChip(c, 'README DEMO: NEMESIS BOARD + CAMERA', { line: EMBER, col: BONE }); c.restore(); }
      // the camera "sees" the token land: mint corner ticks around it
      const tL = s('token', 0.55), kd = pr(t, tL - 0.05, tL + 0.3) * (1 - pr(t, tL + 0.75, tL + 1.15));
      if (kd > 0.01 && t < s('lines', -0.8)) {
        const p = this.Wd.token.position, [sx, sy] = this.scr(p.x, p.y + 0.7, p.z), [sx2, sy2] = this.scr(p.x + 1.1, p.y + 1.8, p.z), [sx3, sy3] = this.scr(p.x - 1.1, p.y - 0.4, p.z);
        bbox(c, sx - Math.abs(sx2 - sx3) / 2, sy - Math.abs(sy3 - sy2) / 2, Math.abs(sx2 - sx3), Math.abs(sy3 - sy2), '', kd);
      }
    }
    // ---------- 14.8 the camera
    {
      const a = win(t, s('nemesis', -0.15), s('above', 0.2), 0.3, 0.4);
      if (a > 0.01) { c.save(); c.globalAlpha = a; this.topChip(c, 'CAMERA FEATURES: NEMESIS BOARDS (README)', { line: MINT, col: BONE }); c.restore(); }
      const u = pop(t, s('usb', -0.1), 0.4) * (1 - pr(t, s('above', -0.1), s('above', 0.1)));
      if (u > 0.01) { const [ax, ay] = this.scr(A.camera!.x, A.camera!.y, A.camera!.z); callout(c, ax, ay, ax + 240, ay - 330, 'USB CAMERA', { sub: '4K OR HIGHER . OPTIONAL', k: u, t: ph }); }
      const cal = win(t, s('lines', -0.15), s('everything', 1.05), 0.25, 0.4);
      if (cal > 0.01) { c.save(); c.globalAlpha = cal; this.topChip(c, 'AUTO CALIBRATION', { line: MINT, col: MINT }); c.restore(); }
      const snapK = pop(t, s('up', 0.05), 0.4) * (1 - pr(t, s('itself', 0.5), s('itself', 1.0)));
      if (snapK > 0.01) { c.save(); c.globalAlpha = snapK; this.topChip(c, 'SAVED AS "AUTOCALIBRATED"', { line: MINT, fill: 'rgba(8,40,32,0.96)', col: MINT, k: snapK, row: 1 }); c.restore(); }
      // 24 piece types
      const k24 = pop(t, s('n24', -0.05), 0.45), aOut = 1 - pr(t, s('so', 0.9), s('own', 0.5));
      if (k24 > 0.001 && aOut > 0.01) {
        c.save(); c.globalAlpha = aOut; c.translate(1460, 330); c.scale(k24, k24);
        const g = c.createRadialGradient(0, 0, 10, 0, 0, 330); g.addColorStop(0, 'rgba(6,7,11,0.55)'); g.addColorStop(1, 'rgba(6,7,11,0)'); c.fillStyle = g; c.fillRect(-340, -260, 680, 560);
        lightText(c, '24', 0, 120, 280, DISPW, { align: 'center', k: 1, col: BONE, halo: 'rgba(52,231,169,0.9)' });
        lab(c, 'PIECE TYPES', 0, 180, 36, MONOB, MINT, { align: 'center', sp: 5 });
        for (let i = 0; i < 24; i++) { const gx = -158 + (i % 8) * 42, gy = 216 + Math.floor(i / 8) * 42, on = pr(t, s('n24', 0.05) + i * 0.065, s('n24', 0.2) + i * 0.065); c.strokeStyle = 'rgba(52,231,169,0.35)'; c.lineWidth = 2; c.strokeRect(gx, gy, 32, 32); c.fillStyle = MINT; c.globalAlpha = aOut * on * 0.85; c.fillRect(gx + 4, gy + 4, 24, 24); c.globalAlpha = aOut; }
        c.restore();
      }
      // detection boxes over the pieces (they end before the pull-back whip that starts at 'own' + 0.2: a label that follows a 3D point is drawn once per motion-blur sub-frame, so inside a whip it prints stepped copies of itself)
      const bA = win(t, s('kinds', -0.1), s('own', 0.15), 0.2, 0.25);
      if (bA > 0.01) {
        const W3 = this.Wd, items: { v: THREE.Object3D; lab: string; dy: number; w: number; h: number }[] = [];
        W3.minis.forEach((m) => items.push({ v: m, lab: 'MINIATURE', dy: 1.0, w: 1.7, h: 2.4 }));
        items.push({ v: W3.creature, lab: 'MINIATURE', dy: 1.2, w: 2.0, h: 2.6 }); items.push({ v: W3.token, lab: 'TOKEN', dy: 0.9, w: 1.4, h: 1.6 });
        c.save(); c.globalAlpha = bA;
        this.topChip(c, 'DETECTED: MINIATURE . TOKEN . DAMAGE CUBE', { line: MINT, col: BONE, size: 30, k: pop(t, s('kinds', -0.1), 0.3) });
        items.forEach((it, i) => {
          const p = it.v.position, [sx, sy, vis] = this.scr(p.x, p.y + it.dy, p.z), [sx2, sy2] = this.scr(p.x + it.w * 0.5, p.y + it.dy + it.h * 0.5, p.z), [sx3, sy3] = this.scr(p.x - it.w * 0.5, p.y + it.dy - it.h * 0.5, p.z);
          if (!vis) return; const ww = Math.max(40, Math.abs(sx2 - sx3)), hh = Math.max(46, Math.abs(sy3 - sy2));
          bbox(c, sx - ww / 2, sy - hh / 2, ww, hh, '', pr(t, s('kinds', -0.1) + i * 0.1, s('kinds', 0.3) + i * 0.1), { size: 22 });
        });
        W3.cubes.children.forEach((cb, i) => { if (!cb.visible || cb.position.y > 1.2) return; const [sx, sy] = this.scr(cb.position.x, cb.position.y, cb.position.z); bbox(c, sx - 30, sy - 28, 60, 56, '', pr(t, s('kinds', 0.9) + i * 0.1, s('kinds', 1.3) + i * 0.1), { size: 20 }); });
        c.restore();
      }
      // effects trigger on their own (the two trigger labels are anchored to rooms; inside the pull-back whip that starts at 'own' + 0.2 they ride it with the frame's own camera, see snapPose())
      const tr = win(t, s('effects2', 0.0), s('own', 0.55), 0.3, 0.25);
      if (tr > 0.01) {
        c.save(); c.globalAlpha = tr;
        const [ax, ay] = this.scr(R[6]!.x, 0.6, R[6]!.z), [bx, by] = this.scr(R[7]!.x, 0.6, R[7]!.z);
        callout(c, ax, ay, ax - 480, ay + 140, 'PIECE IN ROOM > ALARM', { sub: 'EXAMPLE TRIGGER', k: pr(t, s('effects2', 0), s('effects2', 0.4)), t: ph, size: 30, col: '#FF5A4A' });
        callout(c, bx, by, bx + 70, by + 150, 'CUBES > FIRE', { sub: 'EXAMPLE TRIGGER', k: pr(t, s('trigger', -0.05), s('trigger', 0.35)), t: ph, size: 30, col: EMBER });
        c.restore();
      }
    }
    // ---------- 25.0 the PC, the Pi, the projector, the phone
    {
      const inK = win(t, s('pc', -0.3), s('remote', 0.8), 0.3, 0.4);
      if (inK > 0.01) {
        c.save();
        const gone = 1 - pr(t, s('feeds', 0.55), s('feeds', 0.85)); // the callouts and the stream label are anchored to 3D points: inside the whip that starts at 'feeds' + 0.5 they ride it with the frame's own camera (snapPose()) and end as it settles
        // a callout whose anchor leaves the frame is cut by callout() in one frame: it fades with the anchor's distance to the edge instead, and the whole callout (ring, leader, plate) fades together
        const edge = (yy: number) => (t > 29.3 ? sm(-80, 70, yy) : 1), co = (a: number, fn: () => void) => { if (a > 0.003) { c.save(); c.globalAlpha *= a; fn(); c.restore(); } };
        let [x, y] = this.scr(A.pc!.x, A.pc!.y, A.pc!.z);
        co(gone * edge(y), () => callout(c, x, y, x - 420, y - 170, 'YOUR PC', { sub: 'RENDERS THE EFFECTS', k: pop(t, s('pc', 0.0), 0.4), t: ph }));
        [x, y] = this.scr(A.pi!.x, A.pi!.y, A.pi!.z);
        co(gone * edge(y), () => callout(c, x, y, x - 660, y - 150, 'RASPBERRY PI', { sub: '4 / 5 OR A LINUX MINI PC (README)', k: pop(t, s('raspberry', -0.05), 0.4), t: ph }));
        [x, y] = this.scr(A.lens!.x, A.lens!.y, A.lens!.z);
        co((1 - pr(t, s('projector3', 0.7), s('projector3', 0.95))) * edge(y), () => callout(c, x, y, x + 150, y + 170, 'PROJECTOR', { sub: 'CEILING-MOUNTED', k: pop(t, s('projector3', -0.1), 0.4), t: ph }));
        const sa = win(t, s('streams', -0.1), s('feeds', 0.85), 0.3, 0.25);
        if (sa > 0.01) {
          const [mx, my] = this.scr(-22, 27, 0), lx = mx + 270, eK = sm(260, 520, lx); // the pan carries the label off the left edge: it fades out before its left end can be clipped
          if (eK > 0.01) { c.globalAlpha = sa * eK; chip(c, 'LIVE VIDEO STREAM', lx, my + 30, { size: 34, line: MINT, col: MINT }); lab(c, '1080p . 30 fps . H.264 OR VP9 (README)', lx, my + 94, 28, MONO, rgb(ASH, 0.97), { align: 'center', sp: 0.3 }); c.globalAlpha = 1; }
        }
        [x, y] = this.scr(A.phone!.x, A.phone!.y + 2, A.phone!.z);
        callout(c, x, y, x - 800, y - 260, 'ANY PHONE, TABLET OR LAPTOP', { sub: 'ON YOUR NETWORK . ALL SYNCED LIVE', k: pop(t, s('phone', -0.05), 0.4) * (1 - pr(t, s('dlp', -0.8), s('dlp', -0.3))), t: ph });
        c.restore();
      }
    }
    // ---------- 32.2 DLP: a mirror per pixel
    {
      const a = win(t, s('dlp', -0.05), s('only', 0.0), 0.25, 0.5);
      if (a > 0.01) {
        c.save(); c.globalAlpha = a; c.translate(960, 440); const sc = lerp(0.82, 1, ease.outCubic(pr(t, s('dlp', -0.05), s('dlp', 0.6)))); c.scale(sc, sc); c.translate(-960, -440);
        plate(c, 330, 130, 1260, 700, { r: 22, fill: 'rgba(5,6,9,0.97)', line: 'rgba(255,214,150,0.6)', lw: 2.5 });
        const pat = (u: number, v: number) => { const x = (u - 0.5) * 2.571, y = v - 0.5, d = Math.max(Math.abs(x) * 0.866 + Math.abs(y) * 0.5, Math.abs(y)) - 0.40 * 0.866; const ring = Math.abs(d) < 0.055; const dot = Math.hypot(x, y) < 0.13; return ring || dot ? 1 : 0; };
        dlpChip(c, 420, 212, 1080, 420, 54, 21, pat, pr(t, s('dlp', 0.5), s('black', 1.2), ease.linear), t);
        lab(c, 'DLP CHIP: ONE TINY MIRROR PER PIXEL', 960, 166, 34, MONOB, BONE, { align: 'center', sp: 3 });
        chip(c, 'LIT: MIRROR AIMS AT THE LENS', 650, 705, { size: 30, col: EMBER, line: EMBER, k: pop(t, s('dlp', 1.0), 0.3) });
        chip(c, 'BLACK: MIRROR TILTS AWAY', 1290, 705, { size: 30, col: ASH, line: ASH, k: pop(t, s('black', 0.0), 0.3) });
        lab(c, 'README: "DLP MIRRORS DEFLECT LIGHT AWAY ON BLACK PIXELS"', 960, 792, 28, MONO, rgb(ASH, 0.97), { align: 'center', sp: 0.2 });
        c.restore();
      }
    }
    // ---------- 39.0 board games: the photo, the rooms, the tap
    {
      const aP = win(t, s('upload', -0.1), s('draw', 0.8), 0.25, 0.3);
      if (aP > 0.01) {
        const k = ease.outBack(clamp((t - s('upload', -0.1)) / 0.5), 1.4), fl = t >= s('photo', 0) ? Math.exp(-(t - s('photo', 0)) * 9) : 0;
        c.save(); c.globalAlpha = aP; c.translate(1450, 360); c.rotate(0.07 - 0.04 * k); c.scale(0.5 + 0.5 * k, 0.5 + 0.5 * k);
        c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 30; c.fillStyle = '#F2EEE6'; c.fillRect(-270, -200, 540, 400); c.shadowBlur = 0;
        c.fillStyle = '#0c141c'; c.fillRect(-248, -180, 496, 330);
        R.forEach((Rm) => { const pts = hexPts(Rm.x, Rm.z, Rm.r * 0.9); c.beginPath(); pts.forEach(([x, z], j) => (j ? c.lineTo(x * 15, z * 15 - 15) : c.moveTo(x * 15, z * 15 - 15))); c.closePath(); c.strokeStyle = '#3b6b86'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#122030'; c.fill(); });
        lab(c, 'YOUR BOARD, AS A PHOTO OR SCAN', 0, 188, 28, MONOB, '#222', { align: 'center', sp: 0.2 });
        if (fl > 0.02) { c.fillStyle = `rgba(255,255,255,${fl * 0.8})`; c.fillRect(-270, -200, 540, 400); }
        c.restore();
      }
      const aD = win(t, s('draw', -0.05), s('tap', 0.9), 0.25, 0.4);
      if (aD > 0.01) { c.save(); c.globalAlpha = aD; this.topChip(c, 'DRAW THE ROOMS . GROUP THEM', { line: MINT, col: MINT }); c.restore(); }
      const aU = win(t, s('tap', -0.15), s('version', 0.2), 0.35, 0.5);
      if (aU > 0.01) {
        c.save(); c.globalAlpha = aU; const px = 1370, py = 130, pw = 430, ph2 = 860, k = ease.outCubic(pr(t, s('tap', -0.15), s('tap', 0.35)));
        c.translate(px + pw / 2, py + ph2 / 2); c.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k); c.translate(-(px + pw / 2), -(py + ph2 / 2));
        c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = 40; rr(c, px - 12, py - 12, pw + 24, ph2 + 24, 44); c.fillStyle = '#16191f'; c.fill(); c.shadowBlur = 0;
        c.save(); rr(c, px, py, pw, ph2, 34); c.clip(); c.translate(px, py); c.scale(pw / 400, pw / 400);
        const sn = pr(t, s('snow', -0.2), s('snow', 0.1)), he = pr(t, s('heat', -0.2), s('heat', 0.1)), al = pr(t, s('alarm', -0.2), s('alarm', 0.1));
        const tapIdx = t < s('snow', 0.5) ? 1 : t < s('heat', 0.5) ? 2 : t < s('alarm', 0.9) ? 3 : -1, tt = t < s('snow', 0.5) ? s('snow', -0.15) : t < s('heat', 0.5) ? s('heat', -0.15) : s('alarm', -0.15);
        dashboard(c, 400, 800, t, { tap: sn + he + al > 0 ? tapIdx : -1, press: pr(t, tt, tt + 0.12) * (1 - pr(t, tt + 0.12, tt + 0.4)), portrait: true, room: tapIdx === 1 ? 'room 002' : tapIdx === 2 ? 'room 004' : 'room 008' });
        c.restore(); c.restore();
      }
    }
    // ---------- 44.8 RPG mode
    {
      const aV = win(t, s('version', -0.05), s('fog', -0.2), 0.3, 0.4);
      if (aV > 0.01) {
        c.save(); c.globalAlpha = aV; const k = pop(t, s('version', 0.0), 0.5); c.translate(300, 470);
        const g = c.createLinearGradient(-300, 0, 700, 0); g.addColorStop(0, 'rgba(6,7,11,0.82)'); g.addColorStop(0.55, 'rgba(6,7,11,0.55)'); g.addColorStop(1, 'rgba(6,7,11,0)'); c.fillStyle = g;
        { const a1 = c.globalAlpha * clamp(k); for (let y = 0; y < 400; y += 6) { const m = Math.min(6, 400 - y); c.globalAlpha = a1 * sm(0, 70, y + m / 2) * sm(0, 70, 400 - y - m / 2); c.fillRect(-300, -190 + y, 1000, m); } c.globalAlpha = aV; } // feathered top, bottom and right edges (a hard edge reads as a band across the map), drawn unscaled so the slices stay on whole pixels
        c.scale(k, k);
        lightText(c, 'v2.3.0', -180, 40, 160, DISPW, { k: 1, col: BONE, halo: 'rgba(255,107,31,0.9)', sp: -2 });
        lab(c, 'RELEASED 18 DEC 2026', -176, 94, 34, MONOB, EMBER, { sp: 3 }); lab(c, 'TABLETOP RPG & WARGAME MODE (CHANGELOG)', -176, 140, 26, MONO, rgb(BONE, 0.95), { sp: 0.8 });
        c.restore();
      }
      const aF = win(t, s('fog', -0.05), s('brushes', 1.0), 0.2, 0.3);
      if (aF > 0.01) { c.save(); c.globalAlpha = aF; this.topChip(c, 'FOG OF WAR', { line: '#8B5CFF', col: BONE, k: pop(t, s('fog', -0.05), 0.35), fill: 'rgba(50,20,120,0.7)', size: 36 }); c.restore(); }
      for (const b of this.brushes()) {
        const a = win(t, b.t0 - 0.1, b.t1 + 1.1, 0.15, 0.5); if (a < 0.02) continue;
        const p = pr(t, b.t0, b.t1, ease.inOutQuad), [qx, qz] = this.strokePoint(b.pts, p), [sx, sy] = this.scr(qx, 0.5, qz);
        const names = ['FIRE', 'ICE', 'WATER'], cols = [SIG, '#9FE4FF', '#56B4FF'];
        c.save(); c.globalAlpha = a; c.strokeStyle = cols[b.ch]!; c.lineWidth = 3; c.beginPath(); c.arc(sx, sy, 26, 0, TAU); c.stroke();
        chip(c, names[b.ch]! + ' BRUSH', sx + 150, sy - 56, { size: 30, line: cols[b.ch]!, col: BONE, k: pop(t, b.t0 - 0.05, 0.3) }); c.restore();
      }
      const aC = win(t, s('cutouts', -0.05), s('terrain', 0.9), 0.25, 0.5);
      if (aC > 0.01) {
        c.save(); c.globalAlpha = aC; const [x, y] = this.scr(9.0, 2.2, -4.2);
        callout(c, x, y, x - 840, y - 230, 'BLACK CUTOUT', { sub: 'THE PROJECTOR DRAWS PURE BLACK OVER TERRAIN', k: pop(t, s('keep', -0.1), 0.4), t: ph, col: '#27F1FF' }); c.restore();
      }
    }
    // ---------- 55.0 the catch
    {
      const kC = pop(t, s('catch', -0.05), 0.5, 2.4), hold = pr(t, s('catch', 0.9), s('catch', 1.5), ease.inOutCubic);
      if (kC > 0.001 && t < s('download', 0.5)) {
        const size = lerp(190, 60, hold), x = lerp(960, 112, hold), y = lerp(560, 168, hold);
        c.save(); c.globalAlpha = 1 - pr(t, s('download', -0.3), s('download', 0.3));
        if (hold < 1) { c.fillStyle = `rgba(6,7,11,${0.55 * (1 - hold)})`; c.fillRect(0, 0, W, H); }
        lightText(c, 'THE CATCH', x, y, size * kC, DISPW, { align: hold > 0.5 ? 'left' : 'center', k: 1, col: BONE, halo: 'rgba(255,107,31,0.95)', sp: -1, glow: 34 * (1 - hold) + 10 });
        c.restore();
      }
      const rows: [string, string, number][] = [['CEILING SHORT-THROW DLP PROJECTOR', '1', s('ceiling7', -0.05)], ['RASPBERRY PI 4 OR 5 (OR A MINI PC)', '2', s('raspberry7', -0.05)], ['A 64-BIT WINDOWS OR LINUX PC', '3', s('pc7', -0.05)]];
      const aL = win(t, s('ceiling7', -0.15), s('camera7', 0.5), 0.2, 0.3), aTg = win(t, s('ceiling7', -0.15), s('camera7', 0.3), 0.2, 0.25);
      if (aL > 0.01) {
        c.save(); c.globalAlpha = aL;
        rows.forEach(([txtS, n, tt], i) => {
          const k = pop(t, tt, 0.35), y = 230 + i * 92; if (k < 0.001) return;
          c.save(); c.globalAlpha *= clamp(k * 2);
          plate(c, 112, y, 930, 74, { r: 14, fill: 'rgba(7,9,14,0.88)', line: MINT, lw: 2 }); c.fillStyle = MINT; rr(c, 112, y, 66, 74, [14, 0, 0, 14]); c.fill();
          lab(c, n, 145, y + 52, 40, DISPW, INK, { align: 'center', sp: 0 }); lab(c, txtS, 198, y + 51, 34, MONOB, BONE, { sp: 0.3 }); c.restore();
        });
        { const kg = pop(t, s('pc7', 0.25), 0.35), gTxt = 'GPU RECOMMENDED FOR CAMERA AI'; if (kg > 0.001) chip(c, gTxt, 112 + (measure(gTxt, MONOB, 30, 3) + 45) / 2, 230 + 3 * 92 + 40, { size: 30, line: ASH, col: BONE, fill: 'rgba(7,9,14,0.88)', k: kg }); } // left edge on the 112 px margin of the rows above
        // the same numbers on the things themselves: a ring, a disc with the row's number and the name
        const tag = (n: string, name: string, tt: number, [x, y]: number[], dx: number, dy: number, side: 1 | -1) => {
          const k = pop(t, tt + 0.1, 0.4) * aTg; if (k < 0.001) return;
          const px = x + dx, py = Math.max(y + dy, 130), tw = measure(name, MONOB, 32, 2.2);
          leader(c, px, py, x, y, k, { t: ph, ring: 28 });
          c.save(); c.globalAlpha = clamp(k * 2);
          const x0 = side > 0 ? px + 6 : px - 6 - tw - 54;
          plate(c, x0, py - 28, tw + 54, 56, { r: 28, fill: 'rgba(7,9,14,0.9)', line: MINT, lw: 2 });
          lab(c, name, x0 + (side > 0 ? 44 : 20), py + 11, 32, MONOB, BONE, { sp: 2.2 });
          c.translate(px, py); c.scale(k, k); c.fillStyle = MINT; c.beginPath(); c.arc(0, 0, 26, 0, TAU); c.fill(); lab(c, n, 0, 14, 36, DISPW, INK, { align: 'center', sp: 0 });
          c.restore();
        };
        tag('1', 'SHORT-THROW DLP PROJECTOR', rows[0]![2], this.scr(A.projector!.x, A.projector!.y, A.projector!.z), 80, -50, 1);
        tag('2', 'PI', rows[1]![2], this.scr(A.pi!.x, A.pi!.y, A.pi!.z), -80, -50, -1);   // short, so its plate stays clear of the THE CATCH title at the left
        tag('3', 'PC', rows[2]![2], this.scr(A.pc!.x, A.pc!.y, A.pc!.z), -80, -50, -1);
        c.restore();
      }
      const aO = win(t, s('camera7', 0.55), s('optional', 1.5), 0.3, 0.5);
      if (aO > 0.01) { const [ax, ay] = this.scr(A.camera!.x, A.camera!.y, A.camera!.z); callout(c, ax, ay, ax + 220, ay - 360, 'USB CAMERA: OPTIONAL', { sub: 'NOT PERFECT: SEE THE TEST', k: pop(t, s('camera7', 0.6), 0.4) * aO, t: ph, col: EMBER }); }
      const aS = win(t, s('test', 0.0), s('author', 0.0), 0.4, 0.3);
      if (aS > 0.01) {
        c.save(); c.globalAlpha = aS; const k = ease.outCubic(pr(t, s('test', 0.0), s('test', 0.55))); c.translate(0, (1 - k) * 40);
        plate(c, 960, 190, 880, 610, { r: 22, fill: 'rgba(6,8,12,0.9)', line: 'rgba(52,231,169,0.7)', lw: 2.5 });
        lab(c, 'README: ONE TEST RECORDING, ROUND COUNTER', 1000, 252, 28, MONOB, MINT, { sp: 0.6 });
        // the count runs on the frame-snapped time (sub-frame samples would print different digits): it starts on "counter" and lands on "327" as it is spoken (about 1.3 s, one ease)
        const tf = Math.round(t * 30) / 30, n = Math.round(327 * pr(tf, s('counter', 0.0), s('n327', 0.1))), shown = tf < s('counter', 0.0) ? 0 : n;
        lightText(c, String(shown), 1000, 470, 190, DISPW, { k: 1, col: BONE, halo: 'rgba(52,231,169,0.8)', glow: 18 });
        // "OF 350 / FRAMES" stacked at a fixed x so it never leaves the card
        const kk = pop(t, s('n350', -0.05), 0.35), ofCol = rgb(BONE, 0.95 * Math.max(kk, 0.3));
        lab(c, 'OF 350', 1490, 412, 50, DISPW, ofCol, { sp: 2 }); lab(c, 'FRAMES', 1490, 470, 50, DISPW, ofCol, { sp: 2 });
        tickBar(c, 1000, 540, 800, 70, 350, 327, pr(tf, s('counter', 0.0), s('n350', 0.0), ease.linear));
        // before the count starts a soft cursor scans the track, so the proof card is never a still frame
        const scan = 1 - pr(tf, s('counter', 0.0), s('counter', 0.2));
        if (scan > 0.01) { const u = ((((tf - s('test', 0.4)) * 0.7) % 1) + 1) % 1, cx0 = 960 + u * 760, cg = c.createLinearGradient(cx0, 0, cx0 + 120, 0); cg.addColorStop(0, 'rgba(244,239,228,0)'); cg.addColorStop(0.5, 'rgba(244,239,228,1)'); cg.addColorStop(1, 'rgba(244,239,228,0)'); c.save(); c.globalAlpha *= 0.34 * scan; c.fillStyle = cg; c.fillRect(cx0, 540, 120, 70); c.restore(); }
        lab(c, 'ORDER ILLUSTRATIVE', 1800, 528, 22, MONO, rgb(ASH, 0.9), { align: 'right', sp: 0.8 });
        lab(c, 'MINT: READ CORRECTLY . RED: NOT READ CORRECTLY', 1000, 656, 26, MONO, rgb(ASH, 0.95), { sp: 0.4 });
        const kp = pop(t, s('n350', 0.5), 0.4); if (kp > 0.001) chip(c, '= 93.4 % (OUR ARITHMETIC)', 1330, 702, { size: 28, line: MINT, col: MINT, fill: 'rgba(52,231,169,0.16)', k: kp });
        lab(c, 'SOURCE: README, KNOWN ISSUES', 1000, 772, 28, MONO, rgb(BONE, 0.95), { sp: 0.6 });
        c.restore();
      }
      const aH = win(t, s('author', 0.2), s('download', 0.5), 0.3, 0.4); // starts after the 327 card has left (they used to overlap for 0.3 s)
      if (aH > 0.01) {
        c.save(); c.globalAlpha = aH;
        plate(c, 300, 738, 1320, 160, { r: 18, fill: 'rgba(6,8,12,0.9)', line: 'rgba(255,199,104,0.7)', lw: 2.5 });
        lab(c, '"This is a hobby project, not a polished commercial product."', 960, 802, 33, MONOB, BONE, { align: 'center', sp: 0.3 }); lab(c, 'README: "AI was used heavily during development. There will be bugs."', 960, 852, 28, MONO, rgb(ASH, 0.95), { align: 'center', sp: 0.4 });
        const ks = pop(t, s('hobby', -0.05), 0.5, 2.4); if (ks > 0.001) { c.save(); c.translate(1296, 640); c.rotate(-0.08); c.scale(ks, ks); c.strokeStyle = SIG; c.lineWidth = 6; rr(c, -350, -50, 700, 100, 12); c.stroke(); lab(c, 'HOBBY PROJECT', 0, 22, 52, DISPW, SIG, { align: 'center', sp: 3 }); c.restore(); }   // the frame is wider than the lettering (about 624 px): the old 460 px box ran through the letters
        const kb = pop(t, s('bugs', -0.05), 0.5, 2.4); if (kb > 0.001) { c.save(); c.translate(1560, 880); c.rotate(0.1); c.scale(kb, kb); c.fillStyle = SIG; rr(c, -110, -42, 220, 84, 10); c.fill(); lab(c, 'BUGS', 0, 18, 50, DISPW, INK, { align: 'center', sp: 4 }); c.restore(); }
        c.restore();
      }
    }
    // ---------- 72.9 try it
    {
      const aT = win(t, s('download', -0.05), s('opens', 0.1), 0.3, 0.45);
      if (aT > 0.01) {
        c.save(); c.globalAlpha = aT;
        terminal(c, 112, 200, 700, 200, [{ s: '$ ./start.sh', t0: s('run', 0.0), dur: 0.5 }], t, { title: 'LINUX' });
        chip(c, 'WINDOWS: DOUBLE-CLICK start.bat', 112 + 394, 650, { size: 34, line: EMBER, col: BONE, k: pop(t, s('script', -0.4), 0.25, 1.1, 0.6), a: clamp((t - s('script', -0.4)) / 0.08) });
        chip(c, 'DOWNLOAD A RELEASE FROM GITHUB', 494, 470, { size: 34, line: MINT, col: BONE, k: pop(t, s('download', 0.0), 0.25, 1.1, 0.6), a: clamp((t - s('download', 0.0)) / 0.08) });
        chip(c, 'RUN ITS START SCRIPT', 376, 560, { size: 34, line: MINT, col: BONE, k: pop(t, s('run', 0.0), 0.25, 1.1, 0.6), a: clamp((t - s('run', 0.0)) / 0.08) });
        c.restore();
      }
      const aM = win(t, s('opens', -0.1), s('tt9', -0.3), 0.3, 0.45), aC = win(t, s('opens', -0.1), s('minutes', 0.1), 0.3, 0.3);
      if (aM > 0.01) {
        const [x, y] = this.scr(A.monitor!.x, A.monitor!.y, A.monitor!.z);
        c.save(); c.globalAlpha = aC;
        callout(c, x, y, x + 300, y - 380, 'DASHBOARD OPENS', { sub: 'IN YOUR BROWSER . LOCALHOST:4173', k: pop(t, s('dashboard', -0.05), 0.4), t: ph });
        c.globalAlpha = aM;
        chip(c, 'FIRST START ~2-5 MIN . AFTER THAT < 30 S', 600, 878, { size: 30, line: ASH, col: BONE, k: pop(t, s('first', -0.05), 0.25, 1.1, 0.6), a: clamp((t - s('first', -0.05)) / 0.08) });
        c.restore();
      }
    }
    // ---------- the subscribe cards
    {
      const t0 = s('light6', -0.05);
      const mk = win(t, t0, t0 + 1.6, 0.25, 0.3);
      if (mk > 0.01) { c.save(); const g = c.createRadialGradient(1600, 760, 40, 1600, 760, 330); g.addColorStop(0, `rgba(6,7,11,${0.66 * mk})`); g.addColorStop(1, 'rgba(6,7,11,0)'); c.fillStyle = g; c.fillRect(1250, 430, 670, 650); c.restore(); }   // a soft dark corner under the small reminder: the corner is quiet, the busy map does not eat the pill
      if (t >= t0 && t < t0 + 1.6) subscribe(c, t, t0, t0 + 1.55, { x: 1600, y: 760, s: 0.42, dark: true });
      const e0 = s('subscribe', 0.0); if (t >= e0) subscribe(c, t, e0, e0 + 3.6, { x: 1340, y: 640, s: 0.95, dark: true });
    }
  }

  override top(c: C, f: Frame) {
    illustrationTag(c, 0.85);
    this.captions(c, f.t);
  }

  /** a chip in the top band: left edge on the 112 px margin (row 1 = the line below) */
  topChip(c: C, txt: string, o: { line?: string; col?: string; fill?: string; k?: number; size?: number; row?: number }) {
    const size = o.size ?? 34, w = measure(txt, MONOB, size, size * 0.1) + size * 1.5;
    chip(c, txt, 112 + w / 2, 170 + (o.row ?? 0) * 78, { size, line: o.line, col: o.col, fill: o.fill, k: o.k });
  }

  captions(c: C, t: number) {
    const y = 1000;
    // a deep scrim under the captions: the painted map (46-55 s) is bright, so there the scrim is deeper still and the words still to come are brighter (outside that window the gradient is exactly the old one)
    const mapK = pr(t, 46.2, 47.2) * (1 - pr(t, 54.4, 55.0));
    const g = c.createLinearGradient(0, y - 150, 0, H); g.addColorStop(0, 'rgba(6,7,11,0)'); g.addColorStop(1, 'rgba(6,7,11,0.92)');
    if (mapK > 0.001) { g.addColorStop(0.3, `rgba(6,7,11,${(0.372 + 0.18 * mapK).toFixed(3)})`); g.addColorStop(0.5, `rgba(6,7,11,${(0.62 + 0.28 * mapK).toFixed(3)})`); } else g.addColorStop(0.5, 'rgba(6,7,11,0.62)');
    c.fillStyle = g; c.fillRect(0, y - 150, W, H - (y - 150));
    drawCaps(c, this.chunks, t, {
      cx: W / 2, y, rise: 12,
      word: (c, d) => {
        c.font = font(DISP, d.size); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.globalAlpha = d.a;
        c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = 9; c.shadowOffsetY = 2; c.fillStyle = 'rgba(0,0,0,0.9)'; c.fillText(d.s, d.x, d.y); // the dark under-shadow
        c.shadowOffsetY = 0;
        if (d.state === 'on') { c.fillStyle = EMBER; c.shadowColor = SIG; c.shadowBlur = 20; c.fillText(d.s, d.x, d.y); c.shadowBlur = 0; }
        else { c.shadowBlur = 0; c.fillStyle = d.state === 'past' ? BONE : `rgba(244,239,228,${(0.55 + 0.17 * mapK).toFixed(3)})`; c.fillText(d.s, d.x, d.y); }
        c.globalAlpha = 1;
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, s = (k: string, d = 0) => this.s(k, d);
    const hit = (t0: number, amp: number, k = 9) => (t >= t0 && t < t0 + 1 ? amp * Math.exp(-(t - t0) * k) : 0);
    const slam = hit(s('tt1'), 0.04) + hit(s('catch'), 0.05, 8) + hit(s('n24'), 0.025) + hit(s('hobby'), 0.03);
    return { bloom: 0.85, bloomThreshold: 0.8, bloomKnee: 0.6, bloomRadius: 0.85, halation: 0.35, vignette: 0.5, grain: 0.05, ca: 1.0, exposure: 1.0, zoom: 1 + slam, fade: Math.max(0.5 * (1 - pr(t, 0, 0.2, ease.linear)), pr(t, this.ctx.end - 0.9, this.ctx.end - 0.05, ease.linear)) };
  }
}
