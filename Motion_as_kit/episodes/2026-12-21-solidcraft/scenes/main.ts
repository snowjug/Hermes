// The SolidCraft video (theme `filament`): a maker's bench at night. The Pi 4 case of the project's own README demo, rebuilt as real 3D (an ILLUSTRATION), captions printed on label tape.
// ONE variable drives the case AND the timeline strip: the history playhead (stepsAt(t) = progress 0..1 of the nine steps). The hook only grows the height; the recipe REWINDS the history
// to an empty design and PLAYS it forward step by step; the trick changes `height` in the Parameters card and the history replays from the first step that uses it.
//   0.0  hook: the number 24 mm, 'to 32', the walls rise, the timeline ripples      7.5  the title lands on the drop      13.5  the repo card (licence + stars ringed)
//   20.7 rewind to an empty design, then Sketch / Extrude / Round / Shell / Standoff / Pattern / Ports / Vents / Text      35.7  timeline + named numbers      41.1  Parameters: height 24 -> 32, replay
//   46.5 wall 2 -> 3      51.9 breadth: assemblies, sheet metal, STEP/STL/3MF + Send to Slicer      65.1 the catch (label-tape tags)      79.5 payoff, subscribe
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { LIN } from '@engine/palette';
import { makeRT, clearRT } from '@engine/gl';
import { ease, lerp, clamp, noise1 } from '@engine/util';
import { measure } from '@engine/type';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { World, type V3 } from '@ep/sc_world';
import { P0, OW, OD, STAND, type CaseState } from '@ep/sc_case';
import { makeTimes, type Times } from '@ep/sc_tl';
import {
  HOT, TEAL, AQUA, BONE, ASH, GRAPH, DISPW, MONOB, MONOX, sm, pr, pop, win, illustrationTag, ILL_TEXT, tapeText, tape, embossed, chip, chipRow, dimLine, timelineStrip, paramsCard, repoCard, catchTag, catchTagW, hazardBar,
  makeTapeChunks, drawTapeCaps, STEPS,
} from '@ep/sc_ui';
import { lab, rgb } from '@kit/_ui';
import type { CapChunk } from '@kit/_caps';

type C = CanvasRenderingContext2D;
const D2R = Math.PI / 180;
const ILL_WALL = 'ILLUSTRATION . OUR EXAMPLE: WALL 2 TO 3 MM';
const ILL_OWN = 'ILLUSTRATION . OUR OWN 3D OF A README FEATURE';
/** the second at which the recipe's timeline strip has glided into the right column and trick() draws it from then on */
const HAND1 = 35.95;
/** the replay's first leg (the Enter at rep0): the 24 mm model collapses back to the sketch in this many seconds (0.42 s: the lid's flight spans ~4 frames, so 16 sub-samples smear it instead of showing a stack of copies) */
const REP_J = 0.42;
interface CamKey { t: number; az: number; el: number; d: number; l: V3; f: number; sx: number; sy?: number; stop?: boolean }

/** a C1 camera path through keys (Hermite on az, el, d, look-at, fov, lens shift; `stop` keys hold still) */
function splineCam(ks: CamKey[], t: number): number[] {
  const vec = (k: CamKey) => [k.az, k.el, k.d, k.l[0], k.l[1], k.l[2], k.f, k.sx, k.sy ?? 0];
  if (t <= ks[0]!.t) return vec(ks[0]!);
  if (t >= ks[ks.length - 1]!.t) return vec(ks[ks.length - 1]!);
  let i = 0; while (i < ks.length - 2 && t > ks[i + 1]!.t) i++;
  const a = ks[i]!, b = ks[i + 1]!, dt = b.t - a.t, u = (t - a.t) / dt;
  const va = vec(a), vb = vec(b);
  const tan = (k: number, c: number) => {
    const K = ks[k]!; if (K.stop) return 0;
    const p = ks[Math.max(0, k - 1)]!, n = ks[Math.min(ks.length - 1, k + 1)]!, span = n.t - p.t;
    return span > 1e-6 ? (vec(n)[c]! - vec(p)[c]!) / span : 0;
  };
  return va.map((v0, c) => {
    const v1 = vb[c]!, m0 = tan(i, c) * dt, m1 = tan(i + 1, c) * dt, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m1;
  });
}

const GLOW = (c: C, col: string, blur: number) => { c.shadowColor = col; c.shadowBlur = blur; };
const NOGLOW = (c: C) => { c.shadowBlur = 0; c.shadowColor = 'transparent'; };

export default class SolidCraftVideo extends Stage {
  w!: World;
  chunks: CapChunk[] = [];
  camKeys: CamKey[] = [];
  /** the nine step windows (seconds) of the first build */
  SW: [number, number][] = [];
  TL!: Times;
  rew0 = 0; rew1 = 21.9; rep0 = 0; rep1 = 0;
  /** the 3D pass is rendered once per frame and shared by the sub-frames unless something moves fast (RUNBOOK lessons: 3D costs most of the frame) */
  rt3d!: THREE.WebGLRenderTarget;
  cacheFrame = -1;
  camA = new THREE.PerspectiveCamera(30, 16 / 9, 5, 3000);
  camB = new THREE.PerspectiveCamera(30, 16 / 9, 5, 3000);

  build() {
    const k = (line: string, specs: (string | [string, string, number?])[]) => this.take(line, specs);
    k('Change one number', [['change0', 'Change'], 'one', 'number', ['n24', '24'], 'to', ['n32', '32'], ['and0', 'And'], 'whole', ['d3', '3D'], 'model', 'rebuilds', ['step0', 'step'], ['step0b', 'step', 1]]);
    k("That's SolidCraft", [['thats', "That's"], ['solidcrafts', "SolidCraft's"], 'own', 'demo', 'redrawn', 'free', ['opensource', 'open-source'], 'parametric', 'cad', 'honest', ['catch1', 'catch']]);
    k('GitHub repo is from', ['github', 'repo', 'october', 'over', ['n22k', '22,000'], 'stars', 'license', 'mit', 'apache', ['two2', '2']]);
    k('Rewind, and the demo', ['rewind', ['demo3', 'demo'], 'builds', 'raspberry', 'pi', 'case', 'sketch', 'rectangle', 'extrude', 'round', 'corners', 'shell', 'hollow']);
    k('Add a standoff', ['add', 'standoff', 'repeat', 'four', 'times', 'cut', 'ports', 'vents', 'even', 'engrave', 'name']);
    k('Every step lands', [['every5', 'Every'], ['step5', 'step'], 'lands', ['timeline5', 'timeline'], ['every5b', 'every', 1], 'dimension', 'named', ['number5', 'number']]);
    k('Change one, like', ['change', ['one6', 'one'], 'like', 'height', ['timeline6', 'timeline'], ['rebuilds6', 'rebuilds']]);
    k('Thicker walls', ['thicker', 'walls', 'site', 'says', ['one7', 'one'], ['number7', 'number'], ['rebuilds7', 'rebuilds'], 'feature']);
    k('It also lists', ['assemblies', 'joints', 'move', 'sheet', 'metal', 'unfolds', 'flat', 'pattern']);
    k('Export STEP', ['export', ['step9', 'STEP'], 'stl', ['mf3', '3MF'], 'desktop', 'slicer']);
    k('The catch', [['the10', 'The'], 'catch', ['projects', "project's"], 'docs', ['solid10', 'SolidCraft'], 'early']);
    k('Its disclaimer', ['disclaimer', 'results', 'wrong', 'qualified', 'person', 'check', 'rely']);
    k('And CNC', ['cnc', 'machining', 'plan']);
    k('Free, open source', [['free13', 'Free'], ['open13', 'open'], ['source13', 'source'], ['browser13', 'browser'], 'install', 'subscribe', 'tool', 'day']);
    const TL = makeTimes(this.ctx.lyrics.lines);
    this.TL = TL; this.SW = TL.SW; this.rew0 = TL.rew0; this.rew1 = TL.rew1; this.rep0 = TL.rep0; this.rep1 = TL.rep1;
    this.camKeys = this.cameraKeys();
  }

  override init() {
    this.w = new World(this.ctx.renderer, { ink2: LIN.ink2, ash: LIN.ash, acid: LIN.acid });
    this.rt3d = makeRT();
    this.build();
    this.chunks = makeTapeChunks(this.ctx.lyrics.lines, this.ctx.end);
  }

  // ------------------------------------------------------------------ the camera
  cameraKeys(): CamKey[] {
    const s = (k: string, d = 0) => this.s(k, d);
    const K = (t: number, az: number, el: number, d: number, l: V3, f = 30, sx = 0, stop = false, sy = 0): CamKey => ({ t, az: az * D2R, el: el * D2R, d, l, f, sx, sy, stop });
    return [
      K(0.0, 20, 23, 262, [0, 10, 0], 30, 335),                         // hook: the number on the left, the case right of centre; the camera starts wide and dollies in
      K(3.3, 34, 22, 244, [0, 11, 0], 30, 335),
      K(6.2, 42, 20, 236, [0, 12, 0], 30, 350),
      K(7.4, 52, 19, 262, [8, 11, 0], 30, 470),                          // the title lands: the case moves to the right third
      K(13.4, 62, 21, 252, [8, 11, 0], 30, 470),
      K(19.8, 72, 25, 248, [6, 11, 0], 30, 440),                         // proof card on the left
      K(s('rewind', 0.1), 76, 27, 246, [4, 11, 0], 30, 400),
      K(22.4, 30, 50, 250, [0, 0, 0], 30, 200),                          // the empty design: a high view
      K(s('sketch', -0.1), 14, 62, 236, [0, 0, 0], 30, 230),             // sketch: nearly top-down
      K(s('extrude', -0.1), 24, 50, 238, [0, 6, 0], 30, 230),
      K(s('round', 0.2), 36, 36, 232, [0, 8, 0], 30, 230),
      K(s('shell', 0.0), 40, 42, 226, [0, 7, 0], 30, 240),
      K(s('standoff', -0.2), 30, 52, 250, [0, 3, 0], 30, 240),          // inside the open shell
      K(s('cut', -0.1), 22, 28, 232, [-8, 9, 14], 30, 300),              // the side wall with the ports
      K(s('vents', -0.2), 8, 58, 238, [6, 4, 0], 30, 270),               // the vent slots read best from above
      K(s('engrave', -0.15), 72, 33, 232, [22, 4, 0], 30, 270),          // from the +X end, through the opening: 'Pi 4' reads upright (the motion critic: no 134 deg whip)
      K(35.2, 66, 31, 244, [8, 8, 0], 30, 100),                          // hold, then start the pull back
      K(35.9, 44, 30, 262, [0, 12, 0], 30, -350),                        // pull back: the case on the left, the Parameters card and the timeline in the right column
      K(s('rebuilds6', -0.2), 50, 28, 252, [0, 14, 0], 30, -350),
      K(s('rebuilds6', 1.2), 58, 27, 244, [0, 15, 0], 30, -350),
      K(48.4, 60, 36, 228, [0, 14, 0], 30, -350),                        // the wall beat: push in and up so the rim thickness reads
      K(51.3, 66, 25, 240, [0, 14, 0], 30, -300),
      K(52.2, 14, 27, 262, [0, 6, 0], 30, 290),                          // breadth: the object right of the label column
      K(55.4, -10, 26, 262, [0, 5, -6], 30, 290),
      K(58.9, 32, 24, 262, [0, 14, 0], 30, 300),
      K(64.8, 34, 22, 282, [0, 12, 0], 30, 470),                         // the catch: the case on the right, the tags on the left; it keeps drifting (no stop key)
      K(75.0, 40, 25, 268, [0, 14, 0], 30, 470),
      K(79.2, 44, 24, 296, [0, 13, 0], 30, 440),                         // payoff: the case in the right two thirds, the lockup and the subscribe card in the left column
      K(87.5, 52, 23, 284, [0, 13, 0], 30, 450),
    ];
  }
  poseCam(cam: THREE.PerspectiveCamera, t: number) {
    const v = splineCam(this.camKeys, t);
    const hs = 0.35;
    // the title idle (8.0-9.4, 'demo, redrawn:'): a quick 3.5 % push-in that eases back, added on top of the spline so that no key tangent changes
    const bump = t < 8.0 || t > 9.4 ? 0 : t < 8.4 ? ease.outCubic((t - 8.0) / 0.4) : 1 - ease.inOutCubic((t - 8.4) / 1.0);
    const az = v[0]! + hs * D2R * noise1(t * 0.23, 3), el = v[1]! + hs * D2R * noise1(t * 0.19, 4), d = v[2]! * (1 - 0.035 * bump);
    const lx = v[3]!, ly = v[4]!, lz = v[5]!;
    cam.position.set(lx + d * Math.cos(el) * Math.sin(az), ly + d * Math.sin(el), lz + d * Math.cos(el) * Math.cos(az));
    cam.fov = v[6]!; cam.aspect = 16 / 9;
    cam.setViewOffset(1920, 1080, -v[7]!, -v[8]!, 1920, 1080);
    cam.updateProjectionMatrix();
    cam.lookAt(lx, ly, lz); cam.updateMatrixWorld();
  }

  // ------------------------------------------------------------------ the history playhead: progress 0..1 of the nine steps at time t
  /** u = how far the playhead is (0 = the empty design, 1 = the end of the history) */
  playhead(t: number): number {
    const { rew0, rew1, rep0, rep1 } = this;
    if (t >= rew0 && t < rew1) {                                                                          // the rewind: the nine steps un-build at a readable pace (the block collapse takes 0.25 s, an ease-out: no stepped ghosts), then 0.16 s of empty mat
      const x = clamp((t - rew0) / (rew1 - rew0)), X = 0.86;
      return x < X ? lerp(1, 1 / 9, ease.inOutQuad(x / X)) : lerp(1 / 9, 0, (x - X) / (1 - X));
    }
    const j1 = rep0 + REP_J;
    if (t >= rep0 && t < j1) return lerp(1, 1 / 9, ease.inOutQuad(clamp((t - rep0) / (j1 - rep0))));
    if (t >= j1 && t < rep1) { const x = clamp((t - j1) / (rep1 - j1)); return lerp(1 / 9, 1, x + 0.2 * (ease.inOutQuad(x) - x)); }   // nearly linear: the nine tiles tick in even steps
    const c0 = this.TL.collapse0, c1 = this.TL.g0;                                                     // the exit: the case collapses to nothing, the gears rise from the same spot
    if (t >= c0 && t < c1) return lerp(1, 1 / 9, ease.inOutCubic(clamp((t - c0) / (c1 - c0))));
    return 1;
  }
  stepsAt(t: number): number[] {
    const p = new Array<number>(9).fill(1);
    const { rew0, rew1, rep0, rep1 } = this;
    if (t >= rew1 && t < this.SW[8]![1] + 0.01) { this.SW.forEach(([a, b], i) => { p[i] = clamp((t - a) / (b - a)); }); return p; }
    const ex = t >= this.TL.collapse0 && t < this.TL.g0 + 0.01, rp = t >= rep0 && t < rep1;
    if ((t >= rew0 && t < rew1) || rp || ex) { const u = this.playhead(t); for (let i = rp || ex ? 1 : 0; i < 9; i++) p[i] = clamp(u * 9 - i); }
    return p;
  }
  heightAt(t: number) {
    const a = this.s('n32', 0.25);
    if (t < a) return 24;
    if (t < this.rew1) return lerp(24, 32, ease.inOutCubic(clamp((t - a) / 2.1)));
    if (t < this.rep0 + REP_J) return 24;
    return 32;
  }
  wallAt(t: number) { return lerp(2, 3, ease.inOutCubic(clamp((t - this.s('number7', 0.15)) / 0.7))); }

  caseState(t: number): CaseState {
    const p = this.stepsAt(t);
    const so = [0, 1, 2, 3].map((i) => (i === 0 ? ease.outBack(p[4]!, 1.8) : ease.outBack(clamp(p[5]! * 1.9 - (i - 1) * 0.35), 1.8)));
    return {
      h: this.heightAt(t), wall: this.wallAt(t),
      ext: ease.outCubic(p[1]!), fil: sm(0, 1, p[2]!), shell: p[3]!, so,
      ports: clamp(p[6]! * 1.9), end: clamp(p[6]! * 1.9 - 0.9), vents: p[7]!, text: p[8]!,
    };
  }

  /** the three breadth vignettes: gears from g0, bracket from b0, the printed case from p0 to p1 */
  breadth() { const T = this.TL; return { g0: T.g0, b0: T.b0, p0: T.p0, p1: T.p1 }; }

  // ------------------------------------------------------------------ 3D
  /** screen px per frame the camera moves (max over a few probe points of the part) */
  camSpeed(t: number): number {
    this.poseCam(this.camA, t - 1 / 60); this.poseCam(this.camB, t + 1 / 60);
    let m = 0;
    for (const q of [[0, 12, 0], [47, 0, 33], [-47, 0, -33], [47, 32, -33]] as V3[]) {
      const a = new THREE.Vector3(...q).project(this.camA), b = new THREE.Vector3(...q).project(this.camB);
      m = Math.max(m, Math.hypot((b.x - a.x) * 960, (b.y - a.y) * 540));
    }
    return m * 0.5;
  }
  /** true while the picture's 3D changes fast enough that every sub-frame needs its own render (motion blur) */
  fast3d(t: number): boolean {
    const B = this.breadth();
    if (t >= B.g0 - 0.1 && t < B.p1 + 0.1) return true;
    if (t >= this.TL.collapse0 - 0.05 && t < B.g0) return true;
    if (t >= this.rew0 - 0.1 && t < this.rew1 + 0.1) return true;
    if (this.SW.some(([a, b]) => t >= a - 0.05 && t <= b + 0.1)) return true;
    if (t >= this.rep0 - 0.1 && t < this.rep1 + 0.3) return true;
    const w0 = this.s('number7', 0.1); if (t >= w0 - 0.1 && t < w0 + 0.9) return true;
    if (t < 0.95) return true;                                                  // the hook's rim scan
    return this.camSpeed(t) > 2.5;
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const w = this.w, r = this.ctx.renderer;
    const frameIdx = Math.round(f.t * 30), fast = this.fast3d(f.t);
    const t = fast ? f.t : frameIdx / 30;
    this.poseCam(w.cam, t);
    if (!fast && this.cacheFrame === frameIdx) { this.ctx.comp.draw(r, this.rt3d.texture, out, { mode: 'replace', premult: false }); return; }
    const st = this.caseState(t), p = this.stepsAt(t);
    // the scan line of a rebuild: the hook rise, every build step start, the replay
    const fade = 1 - pr(t, 5.6, 6.6);
    const rise = this.heightAt(t) > 24.05 && t < this.rew0 ? 1 : 0;
    const stepPulse = Math.max(0, ...this.SW.map(([a]) => (t >= a && t < a + 0.5 ? 1 - (t - a) / 0.5 : 0)));
    const inReplay = t >= this.rep0 && t < this.rep1 + 0.4;
    const T = this.TL;
    const scan = 0.9 * (1 - pr(t, 0, 0.9, ease.linear));                                   // hook: the rim scans the case as the bench wakes
    const wallPulse = win(t, T.wall0 - 0.1, 50.7, 0.15, 0.4);                              // the wall thickens: the rim lights while it rebuilds
    const catchOn = t >= 65.2 && t < 79.4, cph = ((((t - 65.2) % 2.4) + 2.4) % 2.4) / 2.4;
    const tagP = [T.tag1, T.tag2, T.tag3].reduce((m, tt) => Math.max(m, t >= tt && t < tt + 0.6 ? 1 - (t - tt) / 0.6 : 0), 0);
    const catchPulse = catchOn ? Math.max(0.7 * Math.pow(1 - cph, 2), 0.9 * tagP) : 0;     // the catch: an inspection pulse every 2.4 s and one on every tag
    const proofPulse = t >= 7.5 && t < 20.4 ? 0.5 * Math.pow(1 - ((((t - 7.5) % 2.4) + 2.4) % 2.4) / 2.4, 2.2) : 0;   // the title and the proof panels: the rim breathes on every bar of the music
    const titlePulse = 0.5 * win(t, 8.62, 9.3, 0.04, 0.5);                                 // 'redrawn:' (8.66): one more beat inside the 2.4 s bar, so the title never idles for 1.7 s
    const moneyShot = 0.9 * win(t, 35.16, 35.9, 0.05, 0.6);                                // the finished part, before the pull-back: the hook's rim scan once more (the money shot of the nine-step build)
    const namedPulse = win(t, 40.2, 40.9, 0.05, 0.5);                                      // 'named number': the rim lights once as the height row lands
    const stamp = win(t, T.day + 0.05, T.day + 0.85, 0.03, 0.6);                           // the closing stamp (86.15): the part's rim lights once with it, like the hook's scan
    st.rim = Math.max(rise * 0.95 * fade, stepPulse * 0.8, inReplay ? 0.9 : 0, scan, 0.9 * wallPulse, catchPulse, proofPulse, titlePulse, moneyShot, 0.7 * namedPulse, 0.8 * stamp);
    st.edge = Math.max(rise * fade, stepPulse * 0.7, inReplay ? 0.8 : 0, scan * 0.9, 0.8 * wallPulse, catchPulse * 0.9, 0.8 * proofPulse, 0.8 * titlePulse, 0.8 * moneyShot, 0.6 * namedPulse, 0.7 * stamp);
    // the bench goes quiet under the honest catch (55 % light) and is re-lit by the payoff hit at 79.5
    const quiet = 1 - 0.45 * pr(t, 65.1, 66.0, ease.inOutCubic) * (1 - pr(t, 79.46, 79.62, ease.linear));
    w.key.intensity = 2.7 * quiet; w.rim.intensity = 2.0 * quiet; w.sky.intensity = 0.75 * quiet;
    w.cs.mat.emissiveIntensity = 0.28 * quiet; w.cs.capMat.emissiveIntensity = 0.28 * quiet;
    const B = this.breadth();
    w.cs.group.visible = (p[1]! > 0.002 || t < this.rew0 + 0.4) && !(t >= B.g0 && t < B.p0);
    w.cs.set(st);
    w.cs.cutLook('ports', st.ports); w.cs.cutLook('end', st.end); w.cs.cutLook('vents', st.vents);
    // the breadth vignettes: gears (assemble, then a motion study), a bracket (unfold), the case (print)
    const sT = (k: string, d = 0) => this.s(k, d);
    const tm = T.motion - 0.1, tau = t - tm, om = 2.2;
    const th = tau < 0 ? 0 : tau < 0.8 ? (tau * tau) / (2 * 0.8) * om : om * (tau - 0.4);
    w.gears.update(t >= B.g0 - 0.07 && t < B.b0 ? Math.max(0, t - B.g0) : -1, th);              // the plate is there 0.07 s early, still the case's slab (the slab went translucent for one frame between two opaque teal objects)
    const uf = ease.inOutCubic(clamp((t - sT('unfolds', -0.15)) / 1.1));
    w.bracket.update(t >= B.b0 && t < B.p0 ? t - B.b0 : -1, 90 * (1 - uf), pr(t, sT('flat', -0.1), sT('flat', 0.35)) * (1 - pr(t, B.p0 - 0.35, B.p0, ease.linear)));
    const glint = win(t, 56.98, 57.3, 0.08, 0.12);                                          // the flange passes the key light's mirror angle at about 57.1: a rougher sheet for 0.3 s (it blew out to pure white with a bloom halo for 3 frames)
    w.bracket.mat.roughness = 0.36 + 0.3 * glint; w.bracket.mat.envMapIntensity = 1.4 - 0.5 * glint;
    // each vignette shrinks away in the 0.25 s before the next one grows in (a hand-over through a small scale instead of a pop)
    const leave = (tEnd: number) => 1 - 0.8 * pr(t, tEnd - 0.25, tEnd - 0.02, ease.inCubic);
    if (t >= B.g0 && t < B.b0) w.gears.group.scale.multiplyScalar(leave(B.b0));
    if (t >= B.b0 && t < B.p0) w.bracket.group.scale.multiplyScalar(leave(B.p0));
    const printOn = t >= B.p0 && t < B.p1;
    w.print.update(t - B.p0, clamp((t - B.p0 - 0.25) / (B.p1 - B.p0 - 0.6)) * st.h, printOn, pr(t, B.p1 - 0.25, B.p1, ease.linear));   // the last 0.25 s: the nozzle lifts out of the frame in a straight 95 mm and the glow cools (it vanished in one frame)
    const inV = t >= B.g0 && t < B.p0;
    w.shadow.scale.set(inV ? 150 : OW * 1.9, 1, inV ? 100 : OD * 1.9);
    w.shadow.visible = w.cs.group.visible || inV;
    if (fast) { w.render(r, out, !printOn); return; }
    clearRT(r, this.rt3d, LIN.ink);
    w.render(r, this.rt3d, true);
    this.cacheFrame = frameIdx;
    this.ctx.comp.draw(r, this.rt3d.texture, out, { mode: 'replace', premult: false });
  }

  // ------------------------------------------------------------------ 2D: everything on the glass
  scr(p: V3): [number, number] { const q = this.w.scr(p); return [q[0], q[1]]; }

  override draw(c: C, f: Frame) {
    const t = f.t;
    const p = this.stepsAt(t), h = this.heightAt(t);
    this.provenance(c, t);
    this.rimGlow(c, t);
    if (t < 7.6) this.hook(c, t, h);
    if (t >= 6.9 && t < 21.0) this.titleAndProof(c, t);
    if (t >= this.rew0 - 0.1 && t < HAND1) this.recipe(c, t, p);
    if (t >= 35.5 && t < 52.5) this.trick(c, t, p);
    if (t >= 51.9 && t < 65.4) this.breadthBeat(c, t);
    if (t >= 64.8 && t < 79.6) this.catchBeat(c, t);
    if (t >= 79.4) this.endBeat(c, t);
  }

  /** the part's top rim as a 4 px orange outline with a glow (the 3D rim line is a 1 px hairline that does not read on a phone): lit by one-off pulses: the money shot of the finished build (35.2), 'named number' (40.2), 'source,' (80.38) and 'try' (81.46) on the end card (it held 2.1 s without a picture event) and the closing stamp (86.15) */
  rimGlow(c: C, t: number) {
    const endP = (t0: number) => 0.55 * win(t, t0, t0 + 0.5, 0.04, 0.4);
    const k = Math.max(0.9 * win(t, 35.16, 35.9, 0.05, 0.6), 0.7 * win(t, 40.2, 40.9, 0.05, 0.5), endP(this.s('source13', 0)), endP(this.s('browser13', -0.72)), 0.8 * win(t, this.TL.day + 0.05, this.TL.day + 0.85, 0.03, 0.6));
    if (k < 0.02) return;
    const y = this.heightAt(t) + 0.05, r = P0.r + P0.wall, hw = OW / 2, hd = OD / 2;
    const pts: [number, number][] = [];
    for (const [cx, cz, a0] of [[hw - r, hd - r, 0], [-(hw - r), hd - r, 0.5], [-(hw - r), -(hd - r), 1], [hw - r, -(hd - r), 1.5]] as const) {
      for (let i = 0; i <= 6; i++) { const a = (a0 + i / 12) * Math.PI; pts.push(this.scr([cx + r * Math.cos(a), y, cz + r * Math.sin(a)])); }
    }
    c.save(); c.globalAlpha *= k; c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = HOT; GLOW(c, rgb(HOT, 0.9), 16);
    c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.stroke(); NOGLOW(c); c.restore();
  }

  /** the tag that says what the picture is, per beat: the demo's own steps, our example (the wall), our own 3D of a README feature (the vignettes) */
  provenance(c: C, t: number) {
    const segs: [number, number, string][] = [[0, 46.4, ILL_TEXT], [46.4, 51.85, ILL_WALL], [51.85, 64.9, ILL_OWN], [64.9, 999, ILL_TEXT]];
    // one tag at a time: the old one is gone 0.02 s before the beat changes and the new one is in 0.02 s after it (the old +-0.1 s overlap drew both at half alpha and garbled the text for 5 frames)
    for (const [a, b, txt] of segs) illustrationTag(c, (a <= 0 ? 1 : pr(t, a + 0.02, a + 0.12, ease.linear)) * (b >= 999 ? 1 : 1 - pr(t, b - 0.12, b - 0.02, ease.linear)), txt);
  }

  hook(c: C, t: number, h: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const a = 1 - pr(t, 6.35, 6.9, ease.linear);                                          // the hook leaves before the title prints (the VO line ends at 6.5)
    if (a < 0.01) return;
    c.save(); c.globalAlpha *= a;
    // the name from frame 0, the same lockup as on the thumbnail; the big title lockup takes over at the drop
    tape(c, 1560, 104, 560, 96, { k: 1 }); embossed(c, 'SOLIDCRAFT', 1560, 132, 54, DISPW, BONE, { sp: 3, align: 'center' });
    lab(c, 'FREE . OPEN-SOURCE CAD', 1560, 196, 26, MONOB, rgb(AQUA, 0.95), { align: 'center', sp: 3 });
    // the bench wakes: an orange scan band rises through the case in the first 1.2 s (the catch's inspection band is the same device; the hairline rim scan alone never read on a phone)
    if (t < 1.25) {
      const hb = this.heightAt(t);
      let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const yy of [0, hb]) { const q = this.scr([sx * OW / 2, yy, sz * OD / 2]); bx0 = Math.min(bx0, q[0]); bx1 = Math.max(bx1, q[0]); by0 = Math.min(by0, q[1]); by1 = Math.max(by1, q[1]); }
      bx0 -= 40; bx1 += 40;
      const kk = clamp((t - 0.05) / 1.1), y = lerp(by1 + 12, by0 - 12, ease.inOutCubic(kk));
      c.save(); c.globalAlpha *= 0.6 * Math.sin(Math.PI * kk); c.beginPath(); c.rect(bx0, by0 - 40, bx1 - bx0, by1 - by0 + 120); c.clip();
      const g = c.createLinearGradient(0, y, 0, y + 80); g.addColorStop(0, 'rgba(255,122,31,0.6)'); g.addColorStop(1, 'rgba(255,122,31,0)');
      c.fillStyle = g; c.fillRect(bx0, y, bx1 - bx0, 80); c.fillStyle = HOT; c.fillRect(bx0, y - 3, bx1 - bx0, 3); c.restore();
    }
    const since = (t0: number) => (t >= t0 ? Math.pow(0.5, (t - t0) / 0.1) : 0);
    const nPunch = 1 + 0.12 * since(0.02) + 0.09 * since(s('number', 0.05)) + 0.11 * since(s('n24', 0)) + 0.1 * since(s('n32', 0.7));
    // the number is 24 from frame 0 (the demo's value, the thumbnail's), punches on the first beat, then counts 24 -> 32 on the word
    const shown = t < s('n32', 0) ? 24 : Math.min(32, Math.round(24 + 8 * ease.outCubic(clamp((t - s('n32', 0)) / 0.7))));
    const breathe = t > 1.4 && t < s('n32', 0) ? 6 * Math.sin((t - 1.4) * 4) : 0;
    lab(c, 'HEIGHT', 152, 336, 30, MONOB, rgb(ASH, 0.95), { sp: 6 });
    c.save(); c.translate(150, 580); c.scale(nPunch, nPunch);
    GLOW(c, rgb(HOT, 0.8), 20 + breathe);
    c.font = `900 300px "${DISPW}"`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = HOT; c.fillText(String(shown), 0, 0);
    NOGLOW(c);
    c.restore();
    const nw = measure(String(shown), DISPW, 300, 0) * nPunch;
    lab(c, 'MM', 150 + nw + 14, 580, 58, MONOX, rgb(BONE, 0.92), { sp: 4 });
    // the slider under the number: its handle idles at 24 and slides to 32 with the count (the picture of 'one number'); it jogs once on 'number' so the eye is sent to the control before the value changes
    const sk = pr(t, 0.5, 1.0), sx = (v: number) => 156 + ((v - 24) / 8) * 400, sy = 660, hv = clamp((h - 24) / 8);
    const jk = hv < 0.01 ? Math.pow(Math.sin(Math.PI * clamp((t - s('number', 0.0)) / 0.6)), 2) : 0, jog = 1.3 * jk;
    if (sk > 0.01) {
      c.save(); c.globalAlpha *= sk;
      c.strokeStyle = rgb(GRAPH, 1); c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx(24), sy); c.lineTo(sx(32), sy); c.stroke();
      c.strokeStyle = HOT; c.lineWidth = 5; c.beginPath(); c.moveTo(sx(24), sy); c.lineTo(sx(24 + hv * 8 + jog), sy); c.stroke();
      for (let v = 24; v <= 32; v++) { c.strokeStyle = rgb(ASH, 0.8); c.lineWidth = 2; c.beginPath(); c.moveTo(sx(v), sy + 10); c.lineTo(sx(v), sy + (v % 4 === 0 ? 24 : 18)); c.stroke(); }
      lab(c, '24', sx(24), sy + 52, 24, MONOB, rgb(ASH, 0.95), { align: 'center', sp: 1 }); lab(c, '32', sx(32), sy + 52, 24, MONOB, rgb(BONE, 0.95), { align: 'center', sp: 1 });
      const hx = sx(24 + hv * 8 + jog) + (hv < 0.01 && jk < 0.01 ? 2.5 * Math.sin(t * 5) : 0);
      GLOW(c, rgb(HOT, 0.9), 16 + 14 * jk); c.fillStyle = HOT; c.beginPath(); c.arc(hx, sy, 14 + 3 * jk, 0, Math.PI * 2); c.fill(); NOGLOW(c);
      c.fillStyle = '#10131A'; c.beginPath(); c.arc(hx, sy, 5, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    // the dimension line on the case: from the bench to the rim, offset to the right of the +X end wall, with its two extension lines
    const off = 12, a0 = this.scr([OW / 2 + off, 0.2, OD / 2 + off]), b0 = this.scr([OW / 2 + off, h, OD / 2 + off]);
    const dk = pr(t, 0.3, 0.9);
    if (dk > 0.01) {
      const ea = this.scr([OW / 2, 0.2, OD / 2]), eb = this.scr([OW / 2, h, OD / 2]);
      c.save(); c.globalAlpha *= dk * 0.55; c.strokeStyle = HOT; c.lineWidth = 1.6; c.setLineDash([6, 5]);
      c.beginPath(); c.moveTo(ea[0], ea[1]); c.lineTo(a0[0], a0[1]); c.moveTo(eb[0], eb[1]); c.lineTo(b0[0], b0[1]); c.stroke(); c.restore();
    }
    dimLine(c, a0, b0, `${Math.round(h)} mm`, { k: dk, size: 26, col: HOT, off: [56, 0] });
    c.restore();
    // the timeline strip, small: the tiles light in a wave over 'rebuilds, step by step'
    const r0 = s('rebuilds', 0.2), rip = (i: number) => clamp(1 - Math.abs((t - (r0 + i * 0.15)) * 2.6));
    timelineStrip(c, 960, 846, { size: 56, shown: (i) => pr(t, 0.35 + i * 0.07, 0.7 + i * 0.07, ease.linear), lit: (i) => rip(i), a: 1 - pr(t, 6.35, 6.9, ease.linear) });
  }

  titleAndProof(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    // ---- the title lockup, printed on tape at the drop (7.5): the tape grows from its left end and the letters are revealed by the tape's own edge
    const tIn = pr(t, s('solidcrafts', -0.12), s('solidcrafts', 0.5), ease.outCubic), tOut = pr(t, 13.0, 13.45, ease.inCubic);
    if (tIn > 0.01 && tOut < 0.99) {
      c.save(); c.globalAlpha *= 1 - tOut;
      const y0 = 430 - tOut * 90, TW = 900, x0 = 540, fs = Math.min(116, ((TW - 110) / measure('SOLIDCRAFT', DISPW, 100, 3)) * 100);
      tape(c, x0 - (TW / 2) * (1 - tIn), y0, TW, 180, { k: tIn });
      if (tIn > 0.3) { c.save(); c.beginPath(); c.rect(x0 - TW / 2, y0 - 100, TW * tIn, 200); c.clip(); embossed(c, 'SOLIDCRAFT', x0, y0 + fs * 0.36, fs, DISPW, BONE, { sp: 3, align: 'center' }); c.restore(); }
      chipRow(c, [['FREE', 'free'], ['OPEN SOURCE', 'opensource'], ['PARAMETRIC CAD', 'parametric']].map(([txt, key]) => ({ s: txt!, k: pop(t, s(key!, -0.05), 0.32) })), x0, y0 + 142, { size: 30, fill: 'rgba(10,12,16,0.9)', line: rgb(TEAL, 0.9), col: AQUA });
      // the tease for the catch at 65 s, in the colours of its tags
      const hk = pop(t, s('honest', -0.1), 0.34);
      if (hk > 0.01) chip(c, '+ AN HONEST CATCH', x0, y0 + 222, { size: 30, k: hk, fill: 'rgba(10,12,16,0.92)', line: HOT, col: HOT });
      c.restore();
    }
    // ---- the repo card at 13.5: 'from October' lights the date, the star count rolls up to the word '22,000' (an em dash until it starts), the licence is ringed
    const rk = pr(t, s('repo', -0.15), s('repo', 0.45), ease.outCubic), rOut = pr(t, 20.2, 20.7, ease.inCubic);
    if (rk > 0.01 && rOut < 0.99) {
      const roll = clamp((t - 16.0) / (s('stars', 0.0) - 16.0));
      const stars = roll > 0 ? Math.round(22403 * ease.outCubic(roll)) : 0;
      const ring = pr(t, s('license', 0.05), s('apache', 0.2), ease.outCubic);
      const oct = pr(t, s('october', -0.05), s('october', 0.35), ease.outCubic);
      repoCard(c, 120 - rOut * 160, 250 + (1 - rk) * 50, { k: rk, stars, live: pop(t, 16.0, 0.35), ring, oct, a: 1 - rOut, t });
      illustrationTag(c, rk * (1 - rOut), 'ILLUSTRATION . RECREATED REPO CARD', 56, 126);
    }
  }

  recipe(c: C, t: number, p: number[]) {
    const s = (k: string, d = 0) => this.s(k, d);
    const { rew0, rew1 } = this;
    const stripA = pr(t, rew0 - 0.1, rew0 + 0.3);
    // the playhead while rewinding; the tiles come back one by one while the history plays
    const u = this.playhead(t);
    const shown = (i: number) => (t < rew1 ? clamp((u * 9 - i + 0.4) / 0.4) : pr(t, this.SW[i]![0] - 0.05, this.SW[i]![0] + 0.25, ease.linear));
    const lit = (i: number) => { if (t < rew1) return 0.5; const [a, b] = this.SW[i]!; return t < a ? 0 : t < b + 0.35 ? 1 : 0.4; };
    let cur = -1;
    if (t < rew1) cur = Math.max(-1, Math.min(8, Math.ceil(u * 9) - 1)); else this.SW.forEach(([a], i) => { if (t >= a) cur = i; });
    // 35.3-35.95: the ONE strip glides from the bottom centre into the right column where the idea beat uses it (no fade and re-pop); trick() takes over at HAND1 with the same pose and alpha
    const hand = ease.inOutCubic(clamp((t - 35.3) / (HAND1 - 35.3)));
    timelineStrip(c, lerp(960, 1510, hand), lerp(846, 760, hand), { size: lerp(56, 60, hand), shown, lit, cur, curA: 1 - pr(t, 35.3, 35.6, ease.linear), a: stripA * (1 - 0.38 * hand) });
    // ---- the rewind: a tag, then the empty design (with its own life: a shock ring, the origin triad, the dashed footprint and the four corner dots of the sketch to come)
    const rtag = pr(t, rew0, rew0 + 0.3) * (1 - pr(t, s('sketch', -0.75), s('sketch', -0.45)));
    if (rtag > 0.01) {
      tape(c, 500, 440, 780, 130, { k: rtag });
      // two texts that never overlap: the old one is un-printed just before the hit, the new one prints on it (0.1 s: it is complete at 22.0, the end of the re-rendered part)
      tapeText(c, 'REWIND THE HISTORY', 500, 474, 58, rtag * (1 - pr(t, rew1 - 0.12, rew1 - 0.01, ease.inCubic)), { col: HOT, sp: 2, align: 'center' });
      tapeText(c, 'AN EMPTY DESIGN', 500, 474, 58, rtag * pr(t, rew1, rew1 + 0.1), { col: BONE, sp: 2, align: 'center' });
      if (t >= rew1) lab(c, 'THE README DEMO STARTS FROM AN EMPTY DESIGN', 500, 552, 26, MONOB, rgb(ASH, 0.98) as string, { align: 'center', sp: 1.4 });
    }
    if (t >= rew1 && t < s('sketch', 0.4)) this.emptyDesign(c, t);
    // ---- the step label (left), one at a time
    if (t >= s('sketch', -0.1)) {
      const NOTES = ['95 x 66 mm', 'EXTRUDE TO HEIGHT: 24 mm', 'ROUND THE CORNERS', 'SHELL IT, OPEN ON TOP', 'A STANDOFF WITH AN M2.5 HOLE', 'PATTERN IT ON 58 x 49 mm', 'CUT THE SIDE PORTS + OPEN THE END', 'VENT SLOTS IN THE FLOOR', 'ENGRAVE "Pi 4" IN THE FLOOR'];
      let i = 0; this.SW.forEach(([a], k) => { if (t >= a - 0.1) i = k; });
      const a0 = this.SW[i]![0] - 0.1, ka = pr(t, a0, a0 + 0.3), kEnd = 1 - pr(t, 35.0, 35.6, ease.linear);
      if (ka > 0.01 && kEnd > 0.01) {
        c.save(); c.globalAlpha *= kEnd;
        const x = 140 - (1 - ka) * 70;
        lab(c, `STEP ${String(i + 1).padStart(2, '0')} OF 09`, x + 6, 300, 28, MONOB, rgb(ASH, 0.95 * ka), { sp: 4 });
        const tw = measure(STEPS[i]!.label, DISPW, 58, 3) + 76;
        tape(c, x + tw / 2, 372, tw, 98, { k: ka });
        tapeText(c, STEPS[i]!.label, x + 36, 402, 58, ka, { sp: 3 });
        lab(c, NOTES[i]!, x + 6, 456, 28, MONOB, rgb(HOT, 0.97 * ka), { sp: 1.2 });
        c.restore();
      }
    }
    this.sketchOverlay(c, t, p);
  }

  /** 21.9-23.7: the history is empty. The bench is not: a shock ring runs out from the origin, the triad grows, the dashed footprint of the part-to-be and its four corner dots appear */
  emptyDesign(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const u = t - this.rew1, tEnd = s('sketch', 0.4), out = 1 - pr(t, tEnd - 0.4, tEnd, ease.linear);
    const hw = OW / 2, hd = OD / 2;
    c.save(); c.globalAlpha *= out;
    // the shock ring on the mat
    const rr0 = 20 + 520 * ease.outCubic(clamp(u / 0.8)), ra = 0.55 * (1 - clamp(u / 0.8));
    if (ra > 0.01) {
      const pts = Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * Math.PI * 2; return this.scr([rr0 * Math.cos(a), 0.06, rr0 * Math.sin(a)]); });
      c.save(); c.globalAlpha *= ra; c.strokeStyle = HOT; c.lineWidth = 4; c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.stroke(); c.restore();
    }
    // the origin triad
    const tk = ease.outCubic(clamp((u - 0.15) / 0.6)), L = 38 * tk;
    if (tk > 0.01) {
      const o = this.scr([0, 0.1, 0]);
      for (const [col, v, lbl] of [[HOT, [L, 0.1, 0], 'X'], [AQUA, [0, L + 0.1, 0], 'Z'], [BONE, [0, 0.1, -L], 'Y']] as [string, V3, string][]) {
        const q = this.scr(v);
        c.strokeStyle = col; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(o[0], o[1]); c.lineTo(q[0], q[1]); c.stroke();
        if (tk > 0.7) lab(c, lbl, q[0] + (q[0] - o[0]) * 0.18, q[1] + (q[1] - o[1]) * 0.18 + 8, 26, MONOB, col, { align: 'center', sp: 0 });
      }
    }
    // the dashed footprint and its corner dots
    const fk = ease.outCubic(clamp((u - 0.5) / 0.7));
    if (fk > 0.01) {
      const corners: V3[] = [[-hw, 0.08, hd], [hw, 0.08, hd], [hw, 0.08, -hd], [-hw, 0.08, -hd]];
      const P = corners.map((q) => this.scr(q));
      c.save(); c.globalAlpha *= 0.55 * fk; c.strokeStyle = HOT; c.lineWidth = 2.5; c.setLineDash([10, 8]);
      c.beginPath(); P.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.stroke(); c.restore();
      P.forEach((q, i) => { const dk = pop(u, 0.9 + i * 0.16, 0.3); if (dk > 0.01) { c.fillStyle = HOT; c.beginPath(); c.arc(q[0], q[1], 8 * dk, 0, Math.PI * 2); c.fill(); } });
    }
    c.restore();
  }

  sketchOverlay(c: C, t: number, p: number[]) {
    const s = (k: string, d = 0) => this.s(k, d);
    const hw = OW / 2, hd = OD / 2, k0 = p[0]!;
    if (t >= this.rew1 && k0 > 0.001 && p[1]! < 0.35) {
      const a = 1 - pr(p[1]!, 0.0, 0.35, ease.linear);
      const pts: V3[] = [[-hw, 0.08, hd], [hw, 0.08, hd], [hw, 0.08, -hd], [-hw, 0.08, -hd], [-hw, 0.08, hd]];
      const P = pts.map((q) => this.scr(q));
      c.save(); c.globalAlpha *= a; c.strokeStyle = HOT; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round'; GLOW(c, rgb(HOT, 0.7), 14);
      c.beginPath(); c.moveTo(P[0]![0], P[0]![1]);
      const total = 4 * clamp(k0 * 1.15);
      for (let i = 0; i < 4; i++) { const u = clamp(total - i); if (u <= 0) break; c.lineTo(lerp(P[i]![0], P[i + 1]![0], u), lerp(P[i]![1], P[i + 1]![1], u)); }
      c.stroke(); NOGLOW(c);
      c.fillStyle = HOT; for (let i = 0; i < 4; i++) if (total > i) { c.beginPath(); c.arc(P[i]![0], P[i]![1], 7, 0, Math.PI * 2); c.fill(); }
      c.restore();
      if (k0 > 0.8) {
        dimLine(c, this.scr([-hw, 0.1, hd + 9]), this.scr([hw, 0.1, hd + 9]), '95 mm', { k: pr(k0, 0.8, 1), size: 26, a });
        dimLine(c, this.scr([hw + 9, 0.1, hd]), this.scr([hw + 9, 0.1, -hd]), '66 mm', { k: pr(k0, 0.85, 1), size: 26, a });
      }
    }
    // the standoff pattern: 58 x 49 mm between the hole centres
    const tp0 = s('repeat', 0.15), tp1 = this.SW[5]![1] + 0.3;
    if (t >= tp0 && t < tp1) {
      const a = win(t, tp0, tp1, 0.2, 0.35), y = P0.floor + 5.5;
      dimLine(c, this.scr([STAND[0]![0], y, hd + 6]), this.scr([STAND[1]![0], y, hd + 6]), '58 mm', { k: pr(t, tp0, tp0 + 0.4), size: 24, a });
      dimLine(c, this.scr([hw + 6, y, STAND[1]![1]]), this.scr([hw + 6, y, STAND[3]![1]]), '49 mm', { k: pr(t, tp0 + 0.1, tp0 + 0.5), size: 24, a });
    }
    // the extrude height while it grows
    if (t >= this.rew1 && p[1]! > 0.02 && p[1]! < 1) {
      const hh = 24 * ease.outCubic(p[1]!), a = win(p[1]!, 0.02, 1, 0.15, 0.3);
      dimLine(c, this.scr([hw + 10, 0.1, hd + 10]), this.scr([hw + 10, hh, hd + 10]), `${Math.round(hh)} mm`, { k: 1, size: 26, a });
    }
  }

  trick(c: C, t: number, p: number[]) {
    const s = (k: string, d = 0) => this.s(k, d);
    const a = pr(t, 35.6, 36.2) * (1 - pr(t, 51.1, 51.6, ease.linear));
    if (a < 0.01) return;
    const { rep0, rep1 } = this, T = this.TL;
    // ---- the timeline strip, big (y 760: above the caption band); quiet until the value is typed; the wall ripple ends on the drop (the last tile lights at 50.7)
    const wallRip = (i: number) => { const t0 = 48.95 + i * 0.215; return clamp(1 - Math.abs(t - t0) * 3.0) * (t > 48.8 && t < 51.0 ? 1 : 0); };
    const tlRip = (i: number) => clamp(1 - Math.abs(t - (s('timeline5', 0) + i * 0.11)) * 3.2);   // 'timeline' (37.21): a wave runs along the strip, so the word has a picture event
    const lit = (i: number) => {
      if (t >= rep0 && t < rep1) { const q = p[i]!; return i === 0 ? 0.4 : q < 0.01 ? 0 : q < 1 ? 1 : 0.7; }
      return Math.max(0.42, wallRip(i), tlRip(i));
    };
    const u = this.playhead(t);
    const cur = t >= rep0 && t < rep1 ? Math.max(1, Math.min(8, Math.ceil(u * 9) - 1)) : -1;
    const SZ = 60, SY = 760, SX = 1510;
    if (t >= HAND1) timelineStrip(c, SX, SY, { size: SZ, shown: () => 1, lit, cur, labels: t > s('timeline5', 0.0) && !(t >= rep0 - 0.02 && t < rep0 + 0.5), a: (1 - pr(t, 51.1, 51.6, ease.linear)) * (0.62 + 0.38 * pr(t, 42.7, 43.4)) });   // from recipe(): the same strip, arrived; no step label while the model collapses (two labels in one frame merged into 'FILLETSHELL')
    // ---- the Parameters card (700 x 445 at the right): the height row flashes when the card appears; the value is typed between 'like height' and 'and the'; Enter applies it at 'rebuilds'
    const ck = pr(t, s('dimension', -0.1), s('dimension', 0.5), ease.outCubic), cOut = pr(t, 51.1, 51.6, ease.inCubic);
    const heightVal = t < s('height', 0.55) ? 24 : t < s('height', 0.85) ? 3 : 32;
    const editH = t >= s('change', 0.0) && t < rep0 + 0.2 ? pr(t, s('change', 0.0), s('change', 0.3), ease.outCubic) : 0;
    const wallEdit = t >= s('thicker', 0.0) && t < 50.8 ? pr(t, s('thicker', 0.0), s('thicker', 0.3), ease.outCubic) : 0;
    const wallVal = t < s('number7', 0.1) ? 2 : 3;
    // the four named rows flash one after the other on 'named number' (39.92-40.25): the height row (the one the video is about) lands last, on 'number'
    const rowFlash = (i: number) => win(t, 39.40 + i * 0.25, 39.90 + i * 0.25, 0.06, 0.4);
    if (ck > 0.01 && cOut < 0.99) {
      paramsCard(c, 1160 + cOut * 700, 112, { k: ck, val: heightVal, edit: editH, wall: wallVal, wedit: wallEdit, fl: [0, 1, 2, 3].map((i) => (i === 3 ? Math.max(rowFlash(3), win(t, T.card0 + 0.15, T.card0 + 0.8, 0.1, 0.4)) : rowFlash(i))), t, a: 1 - cOut });
      illustrationTag(c, ck * (1 - cOut), 'ILLUSTRATION . RECREATED PARAMETERS DIALOG', 1860 + cOut * 700, 76, true);
    }
    // the height dimension stays on the case from the moment the card is named: the cause (the number) and the effect (the walls) share one picture
    const dk = pr(t, T.card0 + 0.1, T.card0 + 0.6) * (1 - pr(t, 50.8, 51.2, ease.linear));
    if (dk > 0.01) {
      const hv = lerp(24, 32, ease.outCubic(clamp((t - rep0 - REP_J - 0.04) / 0.5)));
      // it stands off the left-most vertical edge of the case, in the free margin: the right column is full
      let lo: [number, number] = [1e9, 0], hi: [number, number] = [0, 0];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const b = this.scr([sx * OW / 2, 0.2, sz * OD / 2]);
        if (b[0] < lo[0]) { lo = b; hi = this.scr([sx * OW / 2, hv, sz * OD / 2]); }
      }
      const da: [number, number] = [lo[0] - 70, lo[1]], db: [number, number] = [hi[0] - 70, hi[1]];
      c.save(); c.globalAlpha *= dk * 0.6; c.strokeStyle = HOT; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(lo[0] - 10, lo[1]); c.lineTo(da[0] - 12, da[1]); c.moveTo(hi[0] - 10, hi[1]); c.lineTo(db[0] - 12, db[1]); c.stroke(); c.restore();
      dimLine(c, da, db, `${Math.round(hv)} mm`, { k: dk, size: 26, col: HOT, a: 0.95 });
    }
    // the Enter key that applies it
    const ek = win(t, rep0 - 0.16, rep0 + 0.32, 0.08, 0.22);
    if (ek > 0.01) {
      const press = t >= rep0 - 0.07 && t < rep0 + 0.06 ? 0.93 : 1;
      c.save(); c.translate(1710, 586); c.scale(press * ek, press * ek);
      chip(c, 'ENTER', 0, 0, { size: 30, k: 1, fill: 'rgba(24,27,34,0.96)', line: rgb(BONE, 0.9), col: BONE });
      c.restore();
    }
    // ---- 'the first step that uses it' is on screen only (the voice stops at 'rebuilds' and the replay runs wordless): the callout sits above the strip
    const ak = win(t, T.first - 0.1, T.uses + 0.6, 0.25, 0.3);
    if (ak > 0.01) {
      const x0 = SX - (9 * SZ + 8 * SZ * 0.34) / 2, tx = x0 + 1 * (SZ + SZ * 0.34) + SZ / 2;
      c.save(); c.globalAlpha *= ak; c.strokeStyle = HOT; c.lineWidth = 3;
      c.beginPath(); c.moveTo(tx, SY - SZ / 2 - 8); c.lineTo(tx, SY - SZ / 2 - 52); c.stroke();
      chip(c, 'FIRST STEP THAT USES HEIGHT', tx + 176, SY - SZ / 2 - 82, { size: 28, fill: 'rgba(10,12,16,0.92)', line: HOT, col: HOT });
      c.restore();
    }
    // ---- 'Thicker walls? The site says...': a chip names the change (our example), the rim lights while the wall grows, a REBUILT check pops on the drop at 50.7
    const wk = pop(t, s('walls', -0.05), 0.35) * (1 - pr(t, 50.5, 50.66, ease.linear)), rk2 = pop(t, 50.66, 0.35) * (1 - pr(t, 51.0, 51.3, ease.linear));
    if (wk > 0.01 || rk2 > 0.01) {
      const rp = this.scr([OW / 2 - 1.5, this.heightAt(t), 0]), cx = rp[0] - 140 - 175, cy = rp[1] - 110;
      c.save(); c.strokeStyle = HOT; c.lineWidth = 3; c.globalAlpha *= Math.max(clamp(wk), clamp(rk2)); c.beginPath(); c.moveTo(rp[0], rp[1]); c.lineTo(rp[0] - 140, cy); c.stroke(); c.restore();
      if (wk > 0.01) chip(c, 'WALL 2 TO 3 MM', cx, cy, { size: 30, k: wk, fill: 'rgba(10,12,16,0.92)', line: HOT, col: HOT });
      if (rk2 > 0.01) {
        chip(c, 'REBUILT', cx, cy, { size: 30, k: rk2, fill: 'rgba(10,36,28,0.95)', line: rgb(TEAL, 1), col: AQUA });
        c.save(); c.translate(cx - 98, cy); c.scale(rk2, rk2); c.strokeStyle = AQUA; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-9, 1); c.lineTo(-2, 9); c.lineTo(11, -9); c.stroke(); c.restore();
      }
    }
  }

  breadthBeat(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const B = this.breadth();
    const label = (title: string, t0: number, t1: number, chips: [string, number][]) => {
      const k = pop(t, t0, 0.35), out = 1 - pr(t, t1 - 0.25, t1, ease.linear);
      if (k <= 0.01 || out <= 0.01) return;
      c.save(); c.globalAlpha *= out;
      const tw = measure(title, DISPW, 64, 3) + 80;
      tape(c, 140 + tw / 2, 372, tw, 104, { k: clamp(k) });
      tapeText(c, title, 176, 404, 64, clamp(k), { sp: 3 });
      chips.forEach(([txt, tc], i) => { const kk = pop(t, tc, 0.32); if (kk > 0.01) chip(c, txt, 140 + 20 + measure(txt, MONOB, 30, 3) / 2 + 26, 466 + i * 70, { size: 30, k: kk, fill: 'rgba(10,12,16,0.9)', line: rgb(TEAL, 0.9), col: AQUA }); });
      c.restore();
    };
    label('ASSEMBLIES', B.g0 + 0.3, B.b0, [['JOINTS', s('joints', -0.05)], ['MOTION STUDIES', this.TL.motion]]);
    label('SHEET METAL', B.b0 + 0.25, B.p0, [['UNFOLDS', s('unfolds', -0.05)], ['FLAT PATTERN > DXF', s('flat', -0.05)]]);
    label('EXPORT', B.p0 + 0.2, B.p1 + 0.2, [['STEP', s('step9', -0.05)], ['STL', s('stl', -0.05)], ['3MF', s('mf3', -0.05)], ['DESKTOP: SEND TO SLICER', s('desktop', -0.05)]]);
    // the small subscribe reminder at 62 % of the runtime, in the quiet top-right corner (readable: 0.7)
    const m0 = 54.6; if (t >= m0 && t < m0 + 2.6) subscribe(c, t, m0, m0 + 2.2, { x: 1560, y: 190, s: 0.7, dark: true });
  }

  catchBeat(c: C, t: number) {
    const T = this.TL;
    const CL = 130;                                                                          // the left edge shared by the title tape and the three tags (their hazard bars line up)
    const a = pr(t, 64.9, 65.4) * (1 - pr(t, 79.30, 79.46, ease.linear));                  // the tags stay at full strength until 4 frames before the hit and are gone when the FREE chip pops (no text on text)
    if (a < 0.01) return;
    c.save(); c.globalAlpha *= a;
    // the title: a label tape with the hazard bar slams in on 'The catch' (65.1); it owns the empty left third until the first tag lands
    const tk = pop(t, 65.0, 0.3);
    if (tk > 0.01) {
      const w = 440, h = 84, e = 0.85 + 0.15 * ease.outBack(clamp(tk), 1.6);
      c.save(); c.globalAlpha *= clamp(tk * 3); c.translate(CL + w / 2, 222); c.rotate(-0.02); c.scale(e, e);
      tape(c, 0, 0, w, h, { col: '#0B0C0F', k: 0.4 + 0.6 * clamp(tk * 1.3) });
      hazardBar(c, w, h, (t * 60) % 26);
      embossed(c, 'THE CATCH', -w / 2 + 56, 17, 46, DISPW, HOT, { sp: 5 });
      c.restore();
    }
    // the inspection scan: an orange band sweeps down through the part every 2.4 s (the hook's scan language, 3 px: it reads on a phone), in step with the rim pulse of mid(); it follows the part's own projected box
    const cph = ((((t - 65.2) % 2.4) + 2.4) % 2.4) / 2.4;
    if (t >= 65.2 && cph < 0.7) {
      const hh = this.heightAt(t);
      let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const yy of [0, hh]) { const q = this.scr([sx * OW / 2, yy, sz * OD / 2]); bx0 = Math.min(bx0, q[0]); bx1 = Math.max(bx1, q[0]); by0 = Math.min(by0, q[1]); by1 = Math.max(by1, q[1]); }
      bx0 -= 40; bx1 += 40;
      const kk = cph / 0.7, y = lerp(by0 - 10, by1 + 10, kk);
      c.save(); c.globalAlpha *= 0.55 * Math.sin(Math.PI * kk); c.beginPath(); c.rect(bx0, by0 - 90, bx1 - bx0, by1 - by0 + 190); c.clip();
      const g = c.createLinearGradient(0, y - 70, 0, y + 6); g.addColorStop(0, 'rgba(255,122,31,0)'); g.addColorStop(1, 'rgba(255,122,31,0.6)');
      c.fillStyle = g; c.fillRect(bx0, y - 70, bx1 - bx0, 76); c.fillStyle = HOT; c.fillRect(bx0, y + 4, bx1 - bx0, 3); c.restore();
    }
    // each tag slams in (0.25 s, the overshoot peaks 0.15 s in) with its source word; the stamp's sound and the white-hot impact flash land at tag + 0.12 s
    const imp = (t0: number) => (t >= t0 + 0.12 ? Math.pow(0.5, (t - t0 - 0.12) / 0.07) : 0);
    const tg = (title: string, source: string, y: number, t0: number, rot: number, ph: number) =>
      catchTag(c, CL + catchTagW(title, source) / 2, y, title, source, { k: pop(t, t0, 0.25), rot, t, ph, hit: imp(t0) });
    tg('SOLIDCRAFT IS EARLY.', "THE PROJECT'S OWN DOCS", 360, T.tag1, -0.025, 0);
    tg('RESULTS CAN BE WRONG.', 'DISCLAIMER: A QUALIFIED PERSON MUST CHECK', 530, T.tag2, 0.02, 1.7);
    tg('CNC: STILL JUST A PLAN.', 'ITS ROADMAP: A PLANNED WORKSPACE', 700, T.tag3, -0.015, 3.1);
    c.restore();
  }

  endBeat(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const k = pr(t, 79.46, 80.16, ease.outCubic);                                          // the tape starts with its FREE chip (79.46), after the catch tags are gone (79.46): no text on text
    if (k > 0.01) {
      // the left column: the lockup fitted to its tape, the chips measured, the subscribe card below; the case owns the right two thirds
      const y0 = 330, x0 = 540, TW = 840, fs = Math.min(112, ((TW - 110) / measure('SOLIDCRAFT', DISPW, 100, 3)) * 100);
      // the closing stamp (86.15): the lockup is stamped once more, a 2.5 % pop about its centre over 0.25 s
      const sp = 1 + 0.025 * Math.sin(Math.PI * clamp((t - (this.TL.day + 0.05)) / 0.25));
      c.save(); c.translate(x0, y0); c.scale(sp, sp); c.translate(-x0, -y0);
      tape(c, x0 - (TW / 2) * (1 - k), y0, TW, 170, { k });
      tapeText(c, 'SOLIDCRAFT', x0, y0 + fs * 0.4, fs, k, { sp: 3, align: 'center' });
      c.restore();
      const teal = { size: 28, fill: 'rgba(10,12,16,0.9)', line: rgb(TEAL, 0.9), col: AQUA };
      chipRow(c, [{ s: 'FREE', k: pop(t, s('free13', -0.05), 0.32) }, { s: 'OPEN SOURCE', k: pop(t, s('open13', -0.05), 0.32) }], x0, y0 + 140, teal);
      chipRow(c, [{ s: 'IN YOUR BROWSER', k: pop(t, s('browser13', -0.05), 0.32) }, { s: 'NO INSTALL', k: pop(t, this.TL.endInstall, 0.32) }], x0, y0 + 205, teal);
      // the desktop apps (the README's list) on their own quiet row, so 'no install' cannot read as a claim about them
      chipRow(c, [{ s: 'OR DESKTOP APP: WINDOWS . MACOS . LINUX', k: pop(t, this.TL.endInstall + 0.45, 0.32) }], x0, y0 + 262, { size: 26, fill: 'rgba(10,12,16,0.82)', line: rgb(GRAPH, 1), col: BONE });
    }
    const t0 = s('subscribe', -0.05);
    if (t >= t0) subscribe(c, t, t0, t0 + 3.6, { x: 540, y: 742, s: 0.95, dark: true });
  }

  override top(c: C, f: Frame) {
    drawTapeCaps(c, this.chunks, f.t, 960, 984);
  }

  override post(f: Frame): PostOverrides {
    const t = f.t;
    const hit = (t0: number, k = 0.03) => (t >= t0 ? k * Math.pow(0.5, (t - t0) / 0.09) : 0);
    const z = 1 + hit(7.5) + hit(21.9, 0.02) + hit(29.1, 0.02) + hit(41.1, 0.025) + hit(50.7, 0.02) + hit(this.s('rebuilds', 0.0), 0.02) + hit(79.5, 0.025) + hit(this.TL.day + 0.05, 0.025);
    const fhit = (t0: number, k: number) => (t >= t0 ? k * Math.pow(0.5, (t - t0) / 0.05) : 0);
    const fl = fhit(7.5, 0.022) + fhit(41.1, 0.02) + fhit(this.s('rebuilds', 0.0), 0.012) + fhit(50.7, 0.012) + fhit(79.5, 0.02) + fhit(this.TL.day + 0.05, 0.012);
    // a three-frame two-pixel shake on the big hits (the closing stamp too, 1.6 px)
    const shk = (t0: number, a: number) => { const d = t - t0; return d >= 0 && d < 0.14 ? a * (1 - d / 0.14) * Math.sin(d * 150) : 0; };
    const sx = shk(7.5, 2.4) + shk(21.9, 1.6) + shk(50.7, 1.6) + shk(79.5, 2.6) + shk(this.TL.day + 0.05, 1.6);
    return { bloom: 0.5, bloomThreshold: 0.8, halation: 0.32, vignette: 0.42, grain: 0.05, ca: 1.0, zoom: z, flash: fl, shake: [sx, 0.5 * sx] };
  }
}
