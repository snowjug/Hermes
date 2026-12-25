// Hacker News video (theme `blacklight`), FORMAT T: the same recreated front page, before (room light) and after (the UV torch
// shows the list's rules in invisible ink). One continuous plate over a desk of sheets; pure functions of time.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { clamp, ease, hash, lerp } from '@engine/util';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { font, measure } from '@engine/type';
import * as S from '@ep/sheets';
import * as G from '@ep/world';

type C = CanvasRenderingContext2D;
/** where the grey comment comes back under the torch (world units, scale) */
const SLIP2 = { x: 1.9, y: -1.35, s: 1.1 };

export default class HNMain extends Stage {
  private world!: G.World;
  private shots: G.Shot[] = [];
  private A: S.A = {};
  private chunks: CapChunk[] = [];
  private ms!: THREE.WebGLRenderTarget;
  private msFast!: THREE.WebGLRenderTarget;
  private cacheRT!: THREE.WebGLRenderTarget;
  private cacheKey = -1;
  private fast: [number, number][] = [];

  private wd(line: number, word: string, nth = 0) {
    const k = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    const ws = this.ctx.lyrics.lines[line]!.words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9]/g, '') === k);
    if (!ws[nth]) throw new Error(`no word '${word}' in line ${line}`);
    return ws[nth]!.start;
  }

  build() {
    const L = this.ctx.lyrics.lines;
    const s = (i: number) => L[i]!.start;
    const w = (i: number, q: string, n = 0) => this.wd(i, q, n);
    const A = this.A;
    Object.assign(A, {
      grey: w(0, 'grey'), popular: w(0, 'popular'), sinks: w(0, 'sinks'), never: w(0, 'never'), why: w(0, 'why'),
      behind: s(1), rules1: w(1, 'rules'), nobody: w(1, 'Hacker'), wrote: w(1, 'explains'),
      now: s(2), exact: w(2, 'exact'), switched: w(2, 'switched'), on: w(2, 'on'),
      nameAt: w(3, 'Undocumented') - 0.3, undoc: w(3, 'Undocumented'), free: w(3, 'free'), mit: w(3, 'MIT'), woolf: w(3, 'Woolf'), four: w(3, '4,000'), stars: w(3, 'stars'),
      sw1: s(4), change: w(4, 'Change'), latest: w(4, 'latest'), newest: w(4, 'newest'), first: w(4, 'first'),
      sw2: s(5), over: w(5, '/over?points=100'), small: w(5, 'small'), disappear: w(5, 'disappear'),
      sw3: s(6), pool: w(6, '/pool'), overlooked: w(6, 'overlooked'), second: w(6, 'second'),
      trick: s(7), karma: w(7, 'karma'), clocks: w(7, 'clocks'),
      k31: w(8, '31'), flag: w(8, 'flag'), k501: w(8, '501'), downvote: w(8, 'downvote'),
      hoursLine: s(9), hours2: w(9, '2'), hour1: w(9, '1'), vote: w(9, 'vote'),
      flameLine: s(10), comments: w(10, 'comments'), flame: w(10, 'flame-war'), down: w(10, 'down'),
      newAt: s(11), green: w(11, 'green'), black: w(11, 'black'), died: w(11, 'died'),
      xmasAt: s(12), christmas: w(12, 'Christmas'), red1: w(12, 'red'), red2: w(12, 'red', 1), green2: w(12, 'green'),
      catchAt: s(13), unofficial: w(13, 'unofficial'), change2: w(13, 'change'), guidelines: w(13, 'Guidelines'), faq: w(13, 'FAQ'),
      outroAt: s(14), read: w(14, 'read'), sub: w(14, 'Subscribe'),
    });
    A.lightsOff = A.behind! + 0.45;
    A.back3 = A.hoursLine! - 1.0;
    A.flameAt = A.flameLine! - 0.55;

    this.world = new G.World();
    this.ms = makeRT(W, H, { samples: 2 });
    this.msFast = makeRT(W, H, { samples: 0 });
    this.cacheRT = makeRT(W, H);

    const P = G.PLACE;
    this.shots = [
      [0, P.slip.x, P.slip.y + 0.8, 11.0, 0.14, -0.018, 0], // room above the page for the question
      [A.popular! - 0.05, 0, -0.35, 16.6, 0.2, 0.004, 0.7],
      [A.never! - 0.3, -0.6, -1.85, 13.6, 0.19, 0.006, 0.8], // onto the sunk story: "never says why"
      [A.behind!, 0.4, -0.4, 17.2, 0.24, 0.014, 0.6],
      [A.now!, 0, -0.4, 16.6, 0.13, -0.006, 0.55],
      [A.on! - 0.15, 0, 0.02, 18.4, 0.12, 0.0, 0.45],
      [A.nameAt!, P.repo.x, P.repo.y - 0.32, 10.6, 0.17, 0.016, 0.8],
      [A.free! - 0.1, 0.6, -9.3, 9.2, 0.17, 0.016, 0.5],
      [A.woolf! - 0.1, 0.1, -9.45, 9.6, 0.2, -0.004, 0.6],
      [A.sw1! + 0.2, P.thread.x, -0.45, 14.5, 0.13, -0.012, 0.8],
      [A.latest! + 0.7, P.thread.x, 1.6, 12.0, 0.13, -0.012, 0.6], // the address
      [A.newest! - 0.5, P.thread.x, -0.45, 14.5, 0.13, -0.012, 0.6],
      [A.sw2! - 0.1, 0, -0.35, 16.6, 0.16, 0.008, 1.0],
      [A.over! - 0.15, 0, 1.2, 13.0, 0.14, 0.004, 0.6],
      [A.small! - 0.2, 0, -0.35, 16.6, 0.16, 0.008, 0.6],
      [A.sw3! - 0.05, 0.8, -0.4, 17.8, 0.18, -0.008, 0.6],
      [A.trick! - 0.05, 5.4, 10.05, 21.2, 0.17, 0.0, 0.9],
      [A.k31! - 0.15, P.karma.x - 0.45, P.karma.y - 0.28, 12.5, 0.13, -0.012, 0.7],
      [A.hoursLine! - 0.1, P.clocks.x + 0.45, P.clocks.y - 0.28, 12.5, 0.13, 0.012, 0.9],
      [A.flameLine! + 0.2, 0, -0.35, 16.6, 0.18, -0.008, 0.8],
      [A.comments! - 0.2, -0.3, 0.2, 13.6, 0.16, -0.004, 0.5],
      [A.newAt! - 0.05, -0.35, 1.25, 13.8, 0.15, 0.012, 0.6],
      [A.green! - 0.3, -1.3, 2.2, 11.0, 0.14, 0.008, 0.6],
      [A.black! - 0.3, 0.1, 2.4, 12.6, 0.12, -0.004, 0.6],
      [A.died! - 0.3, -0.35, 1.25, 13.8, 0.15, 0.012, 0.7],
      [A.xmasAt! - 0.1, 0, 0.02, 18.4, 0.15, -0.006, 0.6],
      [A.catchAt! - 0.05, P.official.x, P.official.y - 0.42, 12.8, 0.14, 0.01, 1.0],
      [A.guidelines! - 0.5, 12.4, -9.9, 11.2, 0.16, -0.006, 0.6],
      [A.outroAt! - 0.7, 0, 0.02, 18.4, 0.12, 0.0, 0.8],
    ];

    this.chunks = makeChunks(L, this.ctx.audio.duration, { fam: S.B7, size: 50, maxW: 1100, maxWords: 4, gap: 16, hold: 0.45 });

    // motion blur only where things move fast: camera flights and the sheet animations
    this.fast = this.shots.slice(1).map((sh): [number, number] => [sh[0] - sh[6] / 2 - 0.02, sh[0] + sh[6] / 2 + 0.02]);
    this.fast.push([A.popular! - 0.45, A.popular! + 0.1], [A.sinks! - 0.1, A.sinks! + 0.75], [A.now!, A.on! + 0.4], [A.newest! - 0.2, A.newest! + 0.75]);
    this.fast.push([A.disappear! - 0.45, A.disappear! + 0.7], [A.sw3! - 0.1, A.sw3! + 0.55], [A.second! - 0.6, A.second! + 0.6], [A.flame! - 0.15, A.flame! + 1.15], [A.trick! - 0.55, A.trick! - 0.05]);
    this.fast.push([A.unofficial! - 0.05, A.unofficial! + 0.3], [A.outroAt! - 0.35, A.outroAt! + 0.45], [A.pool!, A.pool! + 0.4], [A.karma!, A.karma! + 0.35], [A.clocks!, A.clocks! + 0.35]);
    const [bin, bout] = this.slipBack();
    this.fast.push([bin, bin + 0.45], [bout, bout + 0.45]);
  }

  // ---------------------------------------------------------------- state
  private uv(t: number) {
    const A = this.A;
    let u = ease.inOutQuad(clamp((t - A.lightsOff!) / 0.45));
    // the lamp flickers once as it dies
    if (t > A.lightsOff! - 0.3 && t < A.lightsOff!) u = 0.55 * (hash(Math.round(t * 30), 7) > 0.5 ? 1 : 0);
    u *= 1 - ease.inOutQuad(clamp((t - A.christmas! + 0.35) / 0.55)) * (1 - ease.inOutQuad(clamp((t - A.catchAt! + 0.35) / 0.55)));
    return u;
  }
  private split(t: number) {
    const A = this.A;
    if (t < A.outroAt! - 0.5) return -1000;
    // the "before" wipes in from off screen as the camera lands, so no seam pops
    const k = ease.inOutCubic(clamp((t - A.outroAt! + 0.3) / 0.7));
    return lerp(-10, 0.1, k);
  }

  /** torch: where the light sits on the desk and how wide it is */
  private torchAt(t: number, cx: number, cy: number, wv: number): { x: number; y: number; r: number; prop: number; off: [number, number, number] } {
    const A = this.A;
    const wob: [number, number] = [0.25 * Math.sin(t * 1.7), 0.18 * Math.sin(t * 2.3 + 1)];
    const big = { x: cx + wob[0], y: cy + 0.3 + wob[1], r: wv * 0.66, prop: 0, off: [6.2, 3.4, 3.2] as [number, number, number] };
    const on = A.nobody! - 0.05;
    if (t < A.behind!) return big;
    if (t < A.now!) {
      // the torch clicks on in the dark, on the grey comment, then moves to where the page sweep starts
      const k = clamp((t - on) / 0.3);
      const go = ease.inOutQuad(clamp((t - A.now! + 0.35) / 0.35));
      const sx = SLIP2.x + 0.5 * wob[0], sy = SLIP2.y - 0.25 + 0.5 * wob[1];
      return { x: lerp(sx, -3.2, go), y: lerp(sy, 1.9, go), r: lerp(lerp(0.001, 5.0, ease.outBack(k)), 2.5, go), prop: k, off: [4.6, 2.9, 2.6] };
    }
    if (t < A.on! + 0.25) {
      // the sweep: left to right across the page, then the whole page lights
      const u = ease.inOutCubic(clamp((t - A.now! - 0.1) / Math.max(0.5, A.switched! - A.now! - 0.1)));
      const g = ease.inOutQuad(clamp((t - A.switched! + 0.05) / 0.45));
      const px = lerp(-3.2, 4.6, u), py = lerp(1.9, -1.4, u) + 0.6 * Math.sin(u * Math.PI * 2);
      return { x: lerp(px, 0, g), y: lerp(py, -0.2, g), r: lerp(2.9, 12.5, g), prop: 1 - g, off: [4.6, 2.9, 2.6] };
    }
    if (t < A.nameAt!) return { x: 0 + wob[0], y: -0.2 + wob[1], r: 12.5, prop: 0, off: [5, 3, 3] };
    return big;
  }

  private st(t: number): S.FrontState {
    const A = this.A;
    const k = (at: number, d = 0.4) => clamp((t - at) / d);
    const xm = t >= A.xmasAt! - 0.3 && t < A.catchAt!;
    // the reveal and the recap show the green name too, so its label has something to point at
    const ruled = (t >= A.lightsOff! && t < A.sw2! - 0.3) || t >= A.outroAt! - 0.75;
    return {
      xmas: xm ? ease.inOutQuad(k(A.red1! - 0.15, 0.35)) : 0,
      greenBy: ruled ? 1 : t >= A.newAt! - 0.3 && t < A.xmasAt! - 0.3 ? ease.outCubic(k(A.green! - 0.2, 0.3)) : 0, // highlight only: the name is always green
      blackBar: t >= A.newAt! - 0.3 && t < A.xmasAt! - 0.3 ? k(A.black! - 0.2, 0.5) : 0,
      poolIn: t >= A.sw3! - 0.3 && t < A.back3! ? k(A.second! - 0.05, 0.55) : 0,
      heat: t >= A.flameAt! && t < A.newAt! - 0.3 ? k(A.flame! - 0.1, 0.4) : 0,
      ranksFrom: t >= A.red2! - 0.1 ? 1 : 0, // the numbers turn on "red and green"
    };
  }

  private paint(t: number) {
    const A = this.A, wd = this.world;
    const tq = Math.round(t * 30) / 30;
    // redraw a sheet every frame only while something on it moves
    const key = (wins: [number, number][]) => {
      if (wins.some(([a, b]) => tq >= a && tq < b)) return `t${Math.round(tq * 30)}`;
      return `s${wins.filter(([, b]) => tq >= b).length}`;
    };
    const fw: [number, number][] = [
      [A.sinks! - 0.1, A.sinks! + 1.0], [A.sw2! - 0.35, A.sw2! - 0.25], [A.disappear! - 0.45, A.disappear! + 0.75], [A.sw3! - 0.35, A.sw3! + 0.25],
      [A.second! - 0.3, A.second! + 0.6], [A.back3!, A.back3! + 0.05], [A.flameAt!, A.flameAt! + 0.05], [A.flame! - 0.15, A.flame! + 1.2], [A.newAt! - 0.3, A.newAt! - 0.25],
      [A.green! - 0.25, A.green! + 0.2], [A.black! - 0.25, A.black! + 0.35], [A.xmasAt! - 0.3, A.xmasAt! - 0.25], [A.red1! - 0.2, A.red1! + 0.25], [A.red2! - 0.15, A.red2! + 0.05],
      [A.catchAt!, A.catchAt! + 0.05], [A.lightsOff!, A.lightsOff! + 0.05], [A.outroAt! - 0.77, A.outroAt! - 0.7],
    ];
    const iw: [number, number][] = [
      [A.now! - 0.27, A.now! - 0.2], [A.sw2! - 0.35, A.sw2! - 0.25], [A.sw2! + 0.5, A.sw2! + 0.95], [A.small!, A.small! + 0.4], [A.sw3! - 0.35, A.sw3! - 0.25],
      [A.second!, A.second! + 0.55], [A.trick! - 0.25, A.trick! - 0.15], [A.flameAt!, A.flameAt! + 0.05], [A.comments! - 0.1, A.comments! + 0.3], [A.flame! - 0.15, A.flame! + 1.2],
      [A.newAt! - 0.35, A.newAt! - 0.25], [A.green!, A.green! + 0.45], [A.black! - 0.25, A.black! + 0.35], [A.black! + 0.35, A.black! + 0.7], [A.xmasAt! - 0.25, A.xmasAt! - 0.15], [A.outroAt! - 0.77, A.outroAt! - 0.7],
    ];
    const st = this.st(tq);
    wd.paint('front', key(fw), key(iw), (c) => S.drawFront(c, wd.bgs.front, tq, A, st), (c) => S.frontInk(c, tq, A, st));
    wd.paint('slip', key([[0.2, 0.9]]), key([[A.lightsOff!, A.lightsOff! + 0.05]]), (c) => S.drawSlip(c, wd.bgs.slip, tq, A), (c) => S.slipInk(c, tq, A));
    wd.paint('thread', key([[A.change! - 0.15, A.latest! + 0.35], [A.newest! - 0.2, A.newest! + 0.75]]), key([[A.latest! - 0.3, A.latest! + 0.1], [A.newest! + 0.4, A.newest! + 0.95]]), (c) => S.drawThread(c, wd.bgs.thread, tq, A), (c) => S.threadInk(c, tq, A));
    wd.paint('repo', key([[A.mit! - 0.05, A.mit! + 0.4], [A.woolf! - 0.05, A.woolf! + 0.4], [A.four! - 0.15, A.stars! + 0.85]]), key([[A.free! - 0.05, A.free! + 0.35]]), (c) => S.drawRepo(c, wd.bgs.repo, tq, A), (c) => S.repoInk(c, tq, A));
    wd.paint('pool', key([[A.pool! + 0.2, A.pool! + 1.55], [A.second! - 0.6, A.second! + 0.05]]), key([[A.overlooked!, A.overlooked! + 0.35]]), (c) => S.drawPool(c, wd.bgs.pool, tq, A), (c) => S.poolInk(c, tq, A));
    wd.paint('karma', key([[A.k31! + 0.1, A.k31! + 0.75], [A.flag! - 0.05, A.flag! + 0.3], [A.k501! - 0.25, A.k501! + 0.5], [A.downvote! - 0.05, A.downvote! + 0.3]]), key([[A.karma! - 0.05, A.karma! + 0.3], [A.flag! + 0.2, A.flag! + 0.6]]), (c) => S.drawKarma(c, wd.bgs.karma, tq, A), (c) => S.karmaInk(c, tq, A));
    wd.paint('clocks', key([[A.hours2! - 0.3, A.hours2! + 1.15], [A.hour1! - 0.3, A.hour1! + 1.15]]), key([[A.clocks! - 0.05, A.clocks! + 0.3], [A.hour1! + 0.8, A.hour1! + 1.2]]), (c) => S.drawClocks(c, wd.bgs.clocks, tq, A), (c) => S.clocksInk(c, tq, A));
    wd.paint('official', key([[A.guidelines! - 0.05, A.guidelines! + 0.35], [A.faq! - 0.05, A.faq! + 0.35]]), key([[A.unofficial! - 0.05, A.unofficial! + 0.3], [A.change2!, A.change2! + 0.35]]), (c) => S.drawOfficial(c, wd.bgs.official, tq, A), (c) => S.officialInk(c, tq, A));
  }

  private stageWorld(t: number) {
    const A = this.A, wd = this.world;
    const [cx, cy, wv, tilt, roll] = G.camAt(this.shots, t, this.ctx.audio.duration);
    wd.look(cx, cy, wv, tilt, roll);
    const T = this.torchAt(t, cx, cy, wv);
    wd.light.uSpot.value.set(T.x, T.y);
    wd.light.uR.value = T.r;
    wd.light.uUV.value = this.uv(t);
    wd.light.uSplit.value = this.split(t);
    // Christmas light, fading out before the flight to the catch
    wd.light.uXmas.value = t >= A.christmas! - 0.3 ? ease.inOutQuad(clamp((t - A.christmas! + 0.1) / 0.4)) * clamp((A.catchAt! - 0.3 - t) / 0.3) : 0;
    wd.aimTorch([T.x, T.y], T.off, T.prop, T.r);
    this.slipAt(t);
    // the pool tray slides onto the page for switch three, pops as it is named, then leaves
    const pool = wd.sheets.pool.group;
    const inK = 0.5 - 0.5 * Math.cos(Math.PI * clamp((t - A.sw3! + 0.1) / 0.6)), outK = ease.inQuad(clamp((t - A.trick! + 0.55) / 0.5));
    const pop = ease.outBack(clamp((t - A.pool!) / 0.4)) * (1 - clamp((t - A.second! + 0.4) / 0.3));
    pool.position.set(G.PLACE.pool.x - 0.2 * pop + 3.2 * (1 - inK) + 2.4 * outK, G.PLACE.pool.y, 0.22);
    pool.scale.set(1 + 0.08 * pop, 1 + 0.08 * pop, 1);
    wd.fade('pool', inK * (1 - outK));
    // the page sits back while the grey comment is the question, and while the pool tray is up
    const [bin, bout] = this.slipBack();
    wd.dim('front', Math.max(
      0.65 * (1 - ease.inOutQuad(clamp((t - A.popular! + 0.4) / 0.45))),
      0.5 * clamp((t - bin) / 0.45) * (1 - clamp((t - bout) / 0.45)),
      0.35 * clamp(pop),
    ));
    // the overview: each card steps forward as it is named
    const kk = clamp(ease.outBack(clamp((t - A.karma!) / 0.35)), 0, 1.2) * (1 - clamp((t - A.clocks! + 0.05) / 0.3));
    const ck = clamp(ease.outBack(clamp((t - A.clocks!) / 0.35)), 0, 1.2) * (1 - clamp((t - A.k31! + 0.4) / 0.3));
    wd.sheets.karma.group.scale.set(1 + 0.12 * kk, 1 + 0.12 * kk, 1);
    wd.sheets.clocks.group.scale.set(1 + 0.12 * ck, 1 + 0.12 * ck, 1);
    wd.dim('karma', 0.45 * clamp(ck));
    wd.dim('clocks', 0.45 * clamp(kk));
    this.paint(t);
  }

  /** the comment slip: lands, slides off before the story sinks, and comes back under the torch with its answer */
  private slipAt(t: number) {
    const A = this.A, wd = this.world, slip = wd.sheets.slip.group;
    const land = 1 - ease.outCubic(clamp(t / 0.45));
    const out = ease.inCubic(clamp((t - A.popular! + 0.4) / 0.45));
    const [bin, bout] = this.slipBack();
    const back = ease.outCubic(clamp((t - bin) / 0.45)), leave = ease.inCubic(clamp((t - bout) / 0.45));
    if (t < bin) {
      slip.position.set(G.PLACE.slip.x + 0.35 * land + 13 * out, G.PLACE.slip.y + 0.2 * land, 0.09 + 0.6 * land);
      slip.rotation.z = G.PLACE.slip.rz - 0.05 * land - 0.06 * out;
      slip.scale.set(1, 1, 1);
      wd.fade('slip', out < 1 ? 1 : 0);
    } else {
      slip.position.set(SLIP2.x + 11 * (1 - back) + 12 * leave, SLIP2.y, 0.5);
      slip.rotation.z = -0.02 - 0.05 * (1 - back) - 0.05 * leave;
      slip.scale.set(SLIP2.s, SLIP2.s, 1);
      wd.fade('slip', leave < 1 ? 1 : 0);
    }
  }
  /** when the slip comes back (just before the torch clicks on) and when it leaves (for the page sweep) */
  private slipBack(): [number, number] { return [this.A.nobody! - 0.45, this.A.now! - 0.25]; }

  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    this.stageWorld(f.t);
    const r = this.ctx.renderer;
    // fast windows are sampled many times per frame, so multisampling there is wasted work
    const ms = this.fast.some(([a, b]) => f.t >= a && f.t < b) ? this.msFast : this.ms;
    clearRT(r, ms, [0, 0, 0], 1);
    r.setRenderTarget(ms);
    r.render(this.world.scene, this.world.camera);
    this.ctx.comp.draw(r, ms.texture, out, { mode: 'replace', premult: false });
  }

  // ---------------------------------------------------------------- 2D layer
  private head(c: C, s: string, x: number, y: number, size: number, col: string, t: number, t0: number, t1: number, o: { fill?: string; align?: 'center' | 'left' } = {}) {
    const a = clamp((t - t0) / 0.12) * clamp((t1 - t) / 0.18);
    if (a <= 0) return;
    const k = ease.outBack(clamp((t - t0) / 0.32));
    const w = measure(s, S.B8, size) + size * 0.8;
    c.save();
    c.globalAlpha = a;
    c.translate(x, y); c.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
    const x0 = o.align === 'left' ? 0 : -w / 2;
    c.fillStyle = o.fill ?? 'rgba(12,8,24,0.9)';
    c.beginPath(); c.roundRect(x0, -size * 0.95, w, size * 1.34, size * 0.24); c.fill();
    c.font = font(S.B8, size); c.fillStyle = col; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillText(s, x0 + size * 0.4, size * 0.06);
    c.restore();
  }

  private chip(c: C, s: string, x: number, y: number, col: string, fill: string, align: 'left' | 'right' = 'left', size = 28) {
    const w = measure(s, S.B7, size, 2) + size * 1.5;
    const x0 = align === 'right' ? x - w : x;
    c.save();
    c.fillStyle = fill; c.beginPath(); c.roundRect(x0, y - size * 1.02, w, size * 1.55, size * 0.78); c.fill();
    c.font = font(S.B7, size); c.letterSpacing = '2px'; c.fillStyle = col; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillText(s, x0 + size * 0.75, y);
    c.restore();
  }

  override draw(c: C, f: Frame) {
    const t = f.t, A = this.A;
    this.stageWorld(t);
    const end = this.ctx.audio.duration;
    // the name on screen from frame 0, and the recreated-art tag; it steps aside for headlines, the punch onto the sunk
    // story and the before / after labels
    const headUp = (t >= A.christmas! - 0.2 && t < A.catchAt! - 0.3) || (t >= A.on! - 0.1 && t < A.nameAt! - 0.2) || (t >= A.never! - 0.6 && t < A.behind! + 0.2);
    if (t < A.outroAt! - 0.25 && !headUp) this.chip(c, 'HACKER NEWS: THE HIDDEN RULES', 36, 62, '#F3EFE2', 'rgba(12,8,24,0.86)');
    this.chip(c, 'ILLUSTRATION', 1884, 62, '#C9BFEA', 'rgba(12,8,24,0.86)', 'right');

    // beat 1: the question (from frame 0, then again when the grey comment has gone)
    this.head(c, 'WHY IS IT GREY?', 960, 164, 84, '#B18CFF', t, -1, A.popular! - 0.35);
    this.head(c, 'WHY?', 1520, 420, 170, '#B18CFF', t, A.why! - 0.1, A.behind! + 0.25);
    // beat 2/3
    this.head(c, 'SAME PAGE. RULES ON.', 960, 96, 72, '#8DFFB5', t, A.on! - 0.05, A.nameAt! - 0.25);
    // switches: a badge in the free bottom-left corner, clear of the sheets' address bars
    const sw = (n: number, from: number, to: number) => this.head(c, `SWITCH ${n}/3`, 46, 1012, 46, '#FFC24A', t, from, to, { align: 'left' });
    sw(1, A.sw1! - 0.05, A.sw2! - 0.45); sw(2, A.sw2! - 0.05, A.sw3! - 0.35); sw(3, A.sw3! - 0.05, A.trick! - 0.45);
    // Christmas
    this.head(c, '25 DECEMBER (UTC)', 960, 96, 66, '#FFE9B0', t, A.christmas! - 0.1, A.catchAt! - 0.35, { fill: 'rgba(120,8,8,0.92)' });
    this.snow(c, t);

    // the before / after at the end
    const sp = this.split(t);
    if (sp > -500 && t < A.sub! - 0.5) {
      const [sx] = this.world.project(sp, 0);
      const a = clamp((t - A.outroAt! + 0.3) / 0.2) * clamp((A.sub! - 0.5 - t) / 0.3);
      c.save(); c.globalAlpha = a;
      c.fillStyle = '#F3EFE2'; c.fillRect(sx - 3, 0, 6, 1080);
      c.restore();
      this.head(c, 'BEFORE', 660, 96, 64, '#FFC24A', t, A.outroAt! - 0.1, A.sub! - 0.5);
      this.head(c, 'AFTER', 1260, 96, 64, '#8DFFB5', t, A.outroAt! + 0.2, A.sub! - 0.5);
    }

    // the subscribe card: a small reminder mid-way (while the filter is being typed), the big one at the end
    subscribe(c, t, A.sw2! + 1.2, A.sw2! + 3.6, { x: 1690, y: 932, s: 0.4, dark: true });
    if (t >= A.sub! - 0.4) {
      const k = clamp((t - A.sub! + 0.4) / 0.35);
      c.save(); c.globalAlpha = 0.93 * k; c.fillStyle = '#0A0716'; c.fillRect(0, 0, 1920, 1080); c.restore();
      this.head(c, 'A NEW TOOL EVERY DAY', 960, 300, 72, '#F3EFE2', t, A.sub! - 0.25, end + 1);
      c.save(); c.globalAlpha = k;
      this.chip(c, 'NOT AFFILIATED WITH HACKER NEWS OR Y COMBINATOR', 960 - (measure('NOT AFFILIATED WITH HACKER NEWS OR Y COMBINATOR', S.B7, 26, 2) + 39) / 2, 760, '#C9BFEA', 'rgba(20,14,40,0.95)', 'left', 26);
      c.restore();
    }
    subscribe(c, t, A.sub! - 0.2, end + 1, { x: 960, y: 580, s: 1.0, dark: true });
    this.scrim(c, t);
    this.captions(c, t);
  }

  /** a soft floor behind the captions where they would sit on page rows */
  private scrim(c: C, t: number) {
    const A = this.A;
    const win = (a: number, b: number) => clamp((t - a) / 0.3) * clamp((b - t) / 0.3);
    const a = Math.max(1 - clamp((t - A.popular! + 0.6) / 0.4), win(A.flameLine! + 0.2, A.xmasAt! - 0.4), win(A.latest! + 0.4, A.newest! - 0.2), win(A.over! - 0.5, A.small! - 0.1));
    if (a <= 0) return;
    const g = c.createLinearGradient(0, 890, 0, 1080);
    g.addColorStop(0, 'rgba(10,7,22,0)'); g.addColorStop(1, 'rgba(10,7,22,0.85)');
    c.save(); c.globalAlpha = a; c.fillStyle = g; c.fillRect(0, 890, 1920, 190); c.restore();
  }

  private snow(c: C, t: number) {
    const A = this.A;
    const a = clamp((t - A.christmas! + 0.1) / 0.5) * clamp((A.catchAt! - 0.15 - t) / 0.3);
    if (a <= 0) return;
    c.save();
    c.fillStyle = '#FFFFFF';
    for (let i = 0; i < 110; i++) {
      const sp = 60 + 120 * hash(i, 3);
      const y = ((hash(i, 4) * 1180 + (t - A.christmas!) * sp) % 1180) - 50;
      const x = hash(i, 5) * 1920 + 30 * Math.sin(t * (0.6 + hash(i, 6)) + i);
      c.globalAlpha = a * (0.35 + 0.55 * hash(i, 7));
      c.beginPath(); c.arc(x, y, 1.6 + 3.8 * hash(i, 8), 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  private captions(c: C, t: number) {
    drawCaps(c, this.chunks, t, {
      cx: 960, y: 1016, rise: 14,
      before: (ctx, b) => {
        ctx.save(); ctx.globalAlpha = 0.92 * b.a; ctx.fillStyle = '#0C0818';
        ctx.beginPath(); ctx.roundRect(b.x - 28, b.y - b.size * 1.0, b.w + 56, b.size * 1.4, b.size * 0.34); ctx.fill(); ctx.restore();
      },
      word: (ctx, d) => {
        ctx.save(); ctx.globalAlpha = d.a * (d.state === 'future' ? 0.55 : 1);
        ctx.font = font(S.B7, d.size); ctx.textBaseline = 'alphabetic';
        if (d.state === 'on') {
          ctx.fillStyle = '#B18CFF';
          ctx.beginPath(); ctx.roundRect(d.x - 8, d.y - d.size * 0.86, d.w + 16, d.size * 1.12, 12); ctx.fill();
          ctx.fillStyle = '#12091F';
        } else ctx.fillStyle = '#F3EFE2';
        ctx.fillText(d.s, d.x, d.y);
        ctx.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, A = this.A;
    const hit = (at: number, amp: number, hl = 0.09) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    const zoom = 1 + hit(A.grey!, 0.012) + hit(A.why!, 0.014) + hit(A.switched!, 0.022) + hit(A.disappear!, 0.014) + hit(A.flag!, 0.012) + hit(A.downvote!, 0.012) + hit(A.unofficial!, 0.018)
      + 0.035 * ease.inOutQuad(clamp((t - A.sub! - 0.9) / 3.8)); // a slow push holds the end card alive
    const sh = hit(A.unofficial! + 0.05, 6, 0.06);
    // after the reveal a deeper vignette gives the flat desk a pool of light in the middle
    const vignette = 0.22 + 0.18 * clamp((t - A.nameAt!) / 0.8);
    return { bloom: 0.26, bloomThreshold: 0.92, vignette, grain: 0.012, halation: 0.05, ca: 0.12, zoom, shake: [sh * Math.sin(t * 91), sh * Math.cos(t * 77)] };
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
