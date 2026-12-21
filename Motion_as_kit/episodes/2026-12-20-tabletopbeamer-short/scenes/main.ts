// The tabletop-fog Short, built as "the projector's-eye view" (theme `arcana`, see tb_look.ts): the frame is the picture a ceiling projector throws on a game
// table in a dark room: a lit rectangle on pure black, a battlemap under churning arcane fog, effects painted live by a cursor ring, templates in real
// inches, a physical castle with a black cutout, and the honest catch drawn as three light icons. Every beat is anchored to a spoken word (take).
//   0.0     the table is under fog, one glowing ring; the projection is misaligned until the alignment grid SNAPS to the table's edges on the first beat
//   0.2     "Fog of war": a soft circle of clear light opens and the forest shows; a miniature stands in it. "on a real table": the camera finds the table's edge, shadows, a die
//   2.4     "A free app and a projector hide the map until you reveal it": the GM's ring opens the fog along the road, the fog CLOSES on "hide" and parts again on "reveal"
//   6.0     "Paint fire, ice or water": three brushes, each landing on its word (strokes drawn live by the ring)
//   9.4     "a cone or a circle, measured in real inches": a cone, a 6 in radius circle, a 12 in ruler, the 1-inch grid
//   13.0    a castle model lands, the forest is projected over it (garish); "Black cutouts": a black rectangle is dragged out and the castle is clean
//   16.9    "The catch": the table goes dark; a ceiling projector, a Raspberry Pi and a PC draw on, one per word
//   21.0    the title in projected type, GPL-3.0, FREE OPEN SOURCE; the fog rolls back, the subscribe card, and the last frame is the first (loop)
// The scene is a pure function of time. Pictures are the channel's own illustration (tagged); no frame of the project's footage is used.
import * as THREE from 'three';
import { W, H, clearRT } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { Stage, CpuLayer } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { springStep, smoothstep } from '@engine/util';
import { sparks, lin } from '@kit/_ui';
import {
  TW, TH, SCX, SCY, INCH, CAPF, TITF, TAGF, NUMF, INK, INK2, ASH, BONE, VIOLET, LILAC, INDIGO, CYAN, FIRE, GOLD,
  clamp, ease, hash, lerp, TAU, noise1, keys, mix, rgb, rr, lab, measure, font, punch, win, ob,
  Path, sx, sy, shadowDir, imgToTable, L, prog, bump, type Cam, type Align, type Key, type P,
} from '@ep/tb_look';
import { TableGL, type Hole, type Seg, type TableState } from '@ep/tb_gl';
import { paintMap, paintCastle, paintMini, paintDie, ROAD, RIVER, BRIDGE, START, CASTLE, type Castle, type Mini } from '@ep/tb_map';
import { fire, ice, water, embers } from '@ep/tb_fx';
import { projectorIcon, piIcon, pcIcon, drawIcon } from '@ep/tb_icons';
import { Caps } from '@ep/tb_caps';

type C = CanvasRenderingContext2D;
type Cur = { x: number; y: number; r: number; col: string; a: number; press: number };

// ---- where things are (table px)
const FIRE_PATH = new Path([[104, 836], [166, 742], [252, 694], [346, 646]], 14);
const ICE_PATH = new Path([[376, 926], [466, 860], [560, 842], [660, 800]], 14);
const WATER_PATH = new Path([[236, 1034], [342, 1076], [470, 1056], [606, 990]], 14);
const ARCHER = { x: 150, y: 800 }, OGRE = { x: 580, y: 760 }, GOBLIN = { x: 470, y: 706 };   // minis; the ruler runs archer -> ogre (12 in = 432 px)
const DIE = { x: 706, y: 1098 };
const CUT = { x0: 410, y0: 90, x1: 810, y1: 506 };                                           // the black cutout around the castle
const MIS: Align = { k: 0.06, rot: 0.014, ox: -22, oy: 16 };                                  // the projection before calibration (the first and the last frame)
const CONE = { ang: -0.74, half: 0.46, len: 276 };                                            // from the archer
const CIRCLE_R = 6 * INCH;
const CAST_Z = [0, 18, 36, 56, 108];                                                          // heights of the castle's layers (px)
const GLOW_PAD = 80;

export default class TableTopShort extends Stage {
  E = 0;
  T: Record<string, number> = {};
  mapCv!: HTMLCanvasElement;
  mapTex!: THREE.CanvasTexture;
  table!: TableGL;
  fxA = new CpuLayer(W, H, 0.5);      // soft light: half resolution is plenty
  fxB = new CpuLayer(W, H, 0.75);     // effect bodies and the black cutout
  usedA = false;
  usedB = false;
  castle!: Castle;
  heroM!: Mini; archerM!: Mini; goblinM!: Mini; ogreM!: Mini;
  die!: { cv: HTMLCanvasElement; S: number; size: number };
  caps!: Caps;
  mapCrop!: HTMLCanvasElement;
  scratchA!: HTMLCanvasElement; scratchB!: HTMLCanvasElement; tint!: HTMLCanvasElement;
  uStart = 0; uBridge = 0; curT = 0;
  plan = [[3, 4, 3, 3, 4, 4], [2, 3, 4], [4, 3, 4], [2, 4, 3], [4, 3, 3, 3], [2, 2, 3, 2, 3], [3, 2, 2]];

  build() {
    const lyr = this.ctx.lyrics, au = this.ctx.audio;
    const E = (this.E = this.ctx.end);
    this.take('Your players', [['rv', 'reveal'], ['a1', 'a', 0], 'free', 'app', 'projector', 'put', 'fog', 'war', 'real', 'table']);
    this.take('Paint fire', [['p_paint', 'paint'], ['p_fire', 'fire'], ['p_ice', 'ice'], ['p_water', 'water'], ['p_straight', 'straight'], ['p_map', 'map']]);
    this.take('Drag out', [['d_drag', 'drag'], ['d_cone', 'cone'], ['d_circle', 'circle'], ['d_measured', 'measured'], ['d_real', 'real'], ['d_inches', 'inches']]);
    this.take('Black cutouts', [['c_black', 'black'], ['c_cutouts', 'cutouts'], ['c_keep', 'keep'], ['c_light', 'light'], ['c_off', 'off'], ['c_terrain', 'terrain']]);
    this.take('The catch', [['k_catch', 'catch'], ['k_need', 'need'], ['k_ceiling', 'ceiling'], ['k_projector', 'projector'], ['k_pi', 'pi'], ['k_pc', 'pc']]);
    this.take('TableTop Beamer', [['t_tabletop', 'tabletop'], ['t_beamer', 'beamer'], ['t_free', 'free'], ['t_open', 'open'], ['t_source', 'source'], ['t_video', 'video'], ['t_channel', 'channel']]);
    this.take('Subscribe for', [['s_sub', 'subscribe'], ['s_day', 'day']]);
    const s = (k: string, d = 0) => this.s(k, d), e = (k: string, d = 0) => this.e(k, d);
    const T = this.T;
    T.snap = au.beats[0] ?? 0.2;
    T.open0 = s('rv') - 0.12; T.open1 = e('rv') + 0.08;            // "what you REVEAL": the first circle of clear light opens (it has been growing slowly since frame 0)
    T.real = s('real'); T.table1 = e('table');
    T.app = s('a1'); T.projector = s('projector');
    T.hide = s('put'); T.closed = T.hide + 0.62; T.reveal = s('real'); T.revealEnd = e('table');   // "put fog of war": the fog closes again; "on a REAL TABLE": the big reveal
    T.fogOff = T.revealEnd + 0.95;
    T.paint = s('p_paint'); T.fire = s('p_fire'); T.ice = s('p_ice'); T.water = s('p_water'); T.straight = s('p_straight'); T.mapEnd = e('p_map');
    T.drag = s('d_drag'); T.cone = s('d_cone'); T.circle = s('d_circle'); T.measured = s('d_measured'); T.real2 = s('d_real'); T.inches = s('d_inches'); T.inchesEnd = e('d_inches');
    T.black = s('c_black'); T.cutouts = s('c_cutouts'); T.keep = s('c_keep'); T.off = s('c_off'); T.terrain = s('c_terrain'); T.terrainEnd = e('c_terrain');
    T.castleLand = T.black - 0.28; T.castleDrop = T.castleLand - 0.36;
    T.catch = s('k_catch'); T.need = s('k_need'); T.projLand = s('k_projector') + 0.3; T.piLand = s('k_pi') + 0.2;
    T.pcLand = au.downbeats.reduce((b, d) => (Math.abs(d - (s('k_pc') + 0.2)) < Math.abs(b - (s('k_pc') + 0.2)) ? d : b), au.downbeats[0] ?? 0);   // the third icon lands on the music's drop
    T.dark0 = T.terrainEnd - 0.1; T.dark1 = T.catch + 0.2;
    T.tt = s('t_tabletop'); T.bm = s('t_beamer'); T.free2 = s('t_free'); T.open2 = s('t_open'); T.video = s('t_video'); T.channel = s('t_channel');
    T.sub0 = s('s_sub') - 0.9; T.sub1 = e('s_day') - 0.05;
    T.fogBack = T.sub0 - 0.35;
    T.endCard = e('s_day');
    // the road parameters of the start and the bridge
    const nearest = (x: number, y: number) => { let b = 0, bd = 1e9; for (let i = 0; i <= 600; i++) { const q = ROAD.p(i / 600); const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; b = i / 600; } } return b; };
    this.uStart = nearest(START.x, START.y); this.uBridge = nearest(BRIDGE.x, BRIDGE.y);

    // ---- paint everything once
    this.mapCv = paintMap(1.5, [...FIRE_PATH.pts.filter((_, i) => i % 12 === 0), ...ICE_PATH.pts.filter((_, i) => i % 12 === 0), ...WATER_PATH.pts.filter((_, i) => i % 12 === 0)]);
    this.mapTex = new THREE.CanvasTexture(this.mapCv);
    this.mapTex.colorSpace = THREE.SRGBColorSpace; this.mapTex.flipY = true; this.mapTex.anisotropy = 4; this.mapTex.needsUpdate = true;
    this.table = new TableGL(this.mapTex, W, H);
    this.castle = paintCastle(2);
    this.heroM = paintMini('hero'); this.archerM = paintMini('archer'); this.goblinM = paintMini('goblin'); this.ogreM = paintMini('ogre');
    this.die = paintDie();
    // the map under the castle, brightened, for the garish projection
    {
      const mc = document.createElement('canvas'); const S = 1.5; mc.width = 480 * S; mc.height = 480 * S;
      const x = mc.getContext('2d')!;
      x.fillStyle = '#10101a'; x.fillRect(0, 0, mc.width, mc.height);
      x.filter = 'saturate(1.9) brightness(1.5) contrast(1.08)';
      x.drawImage(this.mapCv, (CASTLE.x - 240) * S, (CASTLE.y - 240) * S, 480 * S, 480 * S, 0, 0, 480 * S, 480 * S);
      this.mapCrop = mc;
    }
    const mk = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
    this.scratchA = mk(780); this.scratchB = mk(780); this.tint = mk(290);
    this.caps = new Caps(lyr.lines, e('s_day') + 0.25, this.plan);
  }

  // ---------------------------------------------------------------- time -> state
  /** the camera: zoom and centre keyed to the beats, a slow drift (whole turns per loop) for parallax */
  cam(t: number): Cam {
    const T = this.T, E = this.E, cxT = TW / 2, cyT = TH / 2;
    const K: [number, number, number, number, ((x: number) => number)?][] = [
      [0, 1.0, cxT, cyT],
      [T.snap + 0.8, 1.0, cxT, cyT, ease.inOutCubic],
      [T.open0 + 0.1, 1.035, 350, 612, ease.inOutCubic],
      [T.open1 + 0.45, 1.0, cxT, cyT, ease.inOutCubic],
      [T.app + 1.4, 1.05, 400, 600, ease.inOutCubic],
      [T.hide + 0.3, 1.05, 410, 600, ease.inOutCubic],
      [T.closed + 0.45, 1.0, cxT, cyT, ease.inOutCubic],
      [T.revealEnd + 0.2, 1.05, 430, 600, ease.inOutCubic],
      [T.paint + 0.3, 1.12, 380, 860, ease.inOutCubic],
      [T.mapEnd - 0.1, 1.15, 384, 856, ease.inOutQuad],
      [T.drag + 0.05, 1.0, 400, 650, ease.inOutCubic],
      [T.inchesEnd, 1.04, 404, 640, ease.inOutQuad],
      [T.black + 0.15, 1.38, CASTLE.x, CASTLE.y + 40, ease.inOutCubic],
      [T.keep + 0.9, 1.44, CASTLE.x, CASTLE.y + 44, ease.inOutQuad],
      [T.dark0 + 0.5, 1.3, CASTLE.x - 20, CASTLE.y + 90, ease.inOutQuad],
      [T.dark1 + 0.1, 1.0, cxT, cyT, ease.inOutCubic],
      [E, 1.0, cxT, cyT],
    ];
    const kk = (i: number): Key[] => K.map((k) => [k[0], k[i] as number, k[4]] as Key);
    const w = TAU / E;
    return {
      s: keys(t, kk(1)), cx: keys(t, kk(2)), cy: keys(t, kk(3)),
      dx: 9.1 * Math.sin(2 * w * t + 1) + 4.2 * Math.sin(5 * w * t), dy: 7.7 * Math.sin(3 * w * t + 2) + 3.1 * Math.sin(7 * w * t + 0.5),
    };
  }
  align(t: number): Align {
    const T = this.T, E = this.E;
    const sc = (o: number): Align => ({ k: MIS.k * o, rot: MIS.rot * o, ox: MIS.ox * o, oy: MIS.oy * o });
    if (t < T.snap) return sc(1 - 0.9 * ease.inOutCubic(t / T.snap));                       // the grid converges on the table's edges ...
    const d = t - T.snap;
    if (d < 0.6) return sc(0.1 * Math.exp(-d / 0.09) * Math.cos(d * 34));                   // ... and SNAPS on the first beat (a small settle)
    const b = prog(t, E - 1.4, E - 0.15, ease.inOutCubic);                                  // the loop: it slips off again in the last second
    return sc(b);
  }
  /** where the GM's ring is along the road at t (0..1) */
  ringU(t: number): number {
    const T = this.T, u0 = this.uStart, ub = this.uBridge;
    if (t < T.app) return u0;
    if (t < T.hide) return u0 + (ub - u0) * ease.inOutCubic((t - T.app) / (T.hide - T.app));
    if (t < T.reveal) return ub;
    return ub + (1 - ub) * ease.inOutCubic(clamp((t - T.reveal) / 0.8));
  }
  /** the hero walks behind the ring */
  heroU(t: number): number { return this.ringU(Math.max(0, t - 0.3)); }
  heroPos(t: number) {
    if (t >= this.T.fogBack - 0.3 || t < 0) return { x: START.x, y: START.y, a: -0.7, moving: 0 };
    const u = this.heroU(t), p = ROAD.p(u), p2 = ROAD.p(Math.min(1, u + 0.01));
    const moving = Math.abs(this.heroU(t + 0.05) - this.heroU(t - 0.05)) > 0.002 ? 1 : 0;
    return { x: p.x, y: p.y, a: moving ? Math.atan2(p2.y - p.y, p2.x - p.x) : -0.7, moving };
  }

  /** the fog's holes (the projector's soft circles of clear light) */
  fogState(t: number): { fogAmt: number; holes: Hole[]; segs: Seg[]; rim: number } {
    const T = this.T;
    const none = { fogAmt: 0, holes: [] as Hole[], segs: [] as Seg[], rim: 0 };
    if (t > T.fogOff && t < T.fogBack) return none;
    const hp = this.heroPos(t), holes: Hole[] = [], segs: Seg[] = [];
    let rim = 1;
    if (t >= T.fogBack) {   // the fog is back for the end card and the loop: one small window around the hero (the first frame) opens in the last second
      const w = prog(t, this.E - 1.1, this.E - 0.45, ease.outBack);
      if (w > 0) holes.push({ x: START.x, y: START.y, r: 44 * w, soft: 20 });
      return { fogAmt: 1, holes, segs, rim };
    }
    const close = ease.inOutCubic(clamp((t - T.hide) / (T.closed - T.hide)));
    const closeFast = ease.inOutCubic(clamp((t - T.hide) / 0.4));
    const open = t < T.open0 ? 0.45 * ease.outQuad(clamp(t / T.open0)) : 0.45 + 0.55 * ease.outBack(clamp((t - T.open0) / (T.open1 - T.open0)), 1.05);   // slow growth, then the burst on "reveal"
    const keep = t < T.reveal ? 1 - close : 0;                      // what remains of the first opening after the fog closes
    holes.push({ x: hp.x, y: hp.y, r: 44, soft: 20 });                // the hero's window (the first frame: one small glowing hole)
    const rA = (44 + 206 * open) * keep;
    if (rA > 46) holes.push({ x: START.x, y: START.y, r: rA, soft: clamp(rA * 0.2, 20, 54) });
    const ru = this.ringU(t), rp = ROAD.p(ru), s0 = ROAD.p(this.uStart);
    if (t >= T.app && t < T.reveal) {
      const g = ease.outCubic(clamp((t - T.app) / 0.5)) * (t < T.hide ? 1 : 1 - closeFast);
      if (118 * g > 46) segs.push({ ax: s0.x, ay: s0.y, bx: rp.x, by: rp.y, r: 118 * g, soft: 40 });
      if (150 * g > 46) holes.push({ x: rp.x, y: rp.y, r: 150 * g, soft: 40 });
    }
    if (t >= T.reveal) {
      const g = ease.outBack(clamp((t - T.reveal) / 0.55), 1.2), big = ease.inQuad(clamp((t - (T.revealEnd - 0.05)) / 0.7));
      const bp = ROAD.p(this.uBridge);
      segs.push({ ax: bp.x, ay: bp.y, bx: rp.x, by: rp.y, r: 150 * g, soft: 44 });
      holes.push({ x: rp.x, y: rp.y, r: 44 + (300 - 44) * g + 1300 * big, soft: 48 + 300 * big });
    }
    rim = 1 + 0.8 * bump(t, T.open0 - 0.02, T.open1 + 0.3, 0.08, 0.4) + 0.9 * bump(t, T.hide - 0.05, T.closed + 0.1, 0.1, 0.4) + 1.0 * bump(t, T.reveal - 0.02, T.revealEnd + 0.4, 0.08, 0.5);
    return { fogAmt: 1, holes, segs, rim };
  }
  /** table light and projected map presence */
  tableOn(t: number): number {
    const T = this.T;
    if (t < T.dark0) return 1;
    if (t < T.dark1) return 1 - ease.inOutCubic((t - T.dark0) / (T.dark1 - T.dark0));
    if (t < T.fogBack) return 0;
    return ease.outCubic(clamp((t - T.fogBack) / 0.7));
  }

  // ---------------------------------------------------------------- the GPU background: the table
  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, E = this.E, T = this.T;
    const fs = this.fogState(t);
    const w = smoothstep(E - 1.0, E, t);
    const st: TableState = {
      cam: this.cam(t), align: this.align(t), time: (TAU * t) / E, fogAmt: fs.fogAmt, mapAmt: 1, tableOn: this.tableOn(t), gain: 1.0, rim: fs.rim, spill: 1, pix: 0.07,
      holes: fs.holes, segs: fs.segs,
    };
    void T;
    if (st.tableOn <= 0.002) { clearRT(this.ctx.renderer, out, [0, 0, 0]); return; }   // the catch and the title: the room is black, nothing to shade
    this.table.render(this.ctx.renderer, out, st, [t, t - E, w]);
  }

  // ---------------------------------------------------------------- projected light layers (under the physical things): bodies (normal blend) and glows (additive)
  /** table space -> the layer's pixels: the ground's transform, drift included */
  world(c: C, cam: Cam, fn: () => void) {
    c.save(); c.translate(SCX + cam.dx, SCY + cam.dy); c.scale(cam.s, cam.s); c.translate(-cam.cx, -cam.cy); fn(); c.restore();
  }
  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, T = this.T, cam = this.cam(t);
    const { renderer, comp } = this.ctx;
    const B = this.fxB.ctx, A = this.fxA.ctx;
    let a = false, b = false;
    const on = this.tableOn(t);
    if (on > 0.01 && t > T.paint - 0.5 && t < T.castleDrop) {
      this.fxB.clear(); this.fxA.clear();
      this.world(B, cam, () => this.world(A, cam, () => { if (this.effects(B, A, t, on)) a = b = true; }));
    }
    if (on > 0.01 && t > T.drag - 0.6 && t < T.dark1 + 0.2) {
      if (!a && !b) { this.fxB.clear(); this.fxA.clear(); }
      this.world(A, cam, () => { if (this.templatesGlow(A, t)) a = true; });
      this.world(B, cam, () => { if (this.cutoutBlack(B, t, on)) b = true; });
    }
    if (b) comp.draw(renderer, this.fxB.upload(), out);
    if (a) comp.draw(renderer, this.fxA.upload(), out, { mode: 'add', premult: true, opacity: 1.0 });
  }

  /** the three brushes: each stroke is drawn by the ring and lands on its word; they fade as the templates take over */
  effects(B: C, A: C, t: number, on: number): boolean {
    const T = this.T;
    const fade = 1 - prog(t, T.mapEnd + 0.12, T.drag + 0.12, ease.inOutCubic);
    const gone = clamp((T.castleDrop - t) / 0.4);
    const k = fade * gone * on;
    const pf = prog(t, T.fire - 0.46, T.fire + 0.2, ease.inOutQuad), pi = prog(t, T.ice - 0.42, T.ice + 0.18, ease.inOutQuad), pw = prog(t, T.water - 0.3, T.water + 0.24, ease.inOutQuad);
    const kf = k * (0.45 + 0.55 * prog(t, T.fire - 0.3, T.fire + 0.08)), ki = k * (0.45 + 0.55 * prog(t, T.ice - 0.3, T.ice + 0.08)), kw = k * (0.45 + 0.55 * prog(t, T.water - 0.3, T.water + 0.08));
    fire(B, A, FIRE_PATH, pf, t, kf, 1);
    ice(B, A, ICE_PATH, pi, t, ki, 2);
    water(B, A, WATER_PATH, pw, t, kw, 3);
    return k > 0.01 && (pf > 0 || pi > 0 || pw > 0);
  }
  /** the 1-inch grid, the cone and the circle as light (additive), the grid fades in under the ruler */
  /** the templates, the grid and their labels dissolve after "inches." (the castle takes over); the "12 in" label is the proof of the claim, so it holds for about a second */
  tOut(t: number) { return 1 - prog(t, this.T.inchesEnd + 0.45, this.T.inchesEnd + 0.8, ease.inOutCubic); }
  templatesGlow(A: C, t: number): boolean {
    const T = this.T, to = this.tOut(t);
    if (to <= 0.002) return false;
    const g = prog(t, T.measured - 0.05, T.inches + 0.25, ease.inOutCubic) * to;
    if (g > 0.01) {
      A.strokeStyle = `rgba(39,241,255,${(0.16 * g).toFixed(3)})`; A.lineWidth = 1;
      A.beginPath();
      for (let x = 0; x <= TW; x += INCH) { A.moveTo(x, 0); A.lineTo(x, TH); }
      for (let y = 0; y <= TH; y += INCH) { A.moveTo(0, y); A.lineTo(TW, y); }
      A.stroke();
      A.strokeStyle = `rgba(39,241,255,${(0.14 * g).toFixed(3)})`; A.lineWidth = 2; A.beginPath();
      for (let x = 0; x <= TW; x += 6 * INCH) { A.moveTo(x, 0); A.lineTo(x, TH); }
      for (let y = 0; y <= TH; y += 6 * INCH) { A.moveTo(0, y); A.lineTo(TW, y); }
      A.stroke();
    }
    const pc = this.coneP(t), pr2 = this.circleP(t);
    if (pc > 0) {
      A.save(); A.translate(ARCHER.x, ARCHER.y);
      const Lc = CONE.len * pc, gr = A.createRadialGradient(0, 0, 0, 0, 0, Lc);
      gr.addColorStop(0, `rgba(39,241,255,${(0.34 * to).toFixed(3)})`); gr.addColorStop(1, `rgba(39,241,255,${(0.10 * to).toFixed(3)})`);
      A.fillStyle = gr; A.beginPath(); A.moveTo(0, 0); A.arc(0, 0, Lc, CONE.ang - CONE.half, CONE.ang + CONE.half); A.closePath(); A.fill();
      A.restore();
    }
    if (pr2 > 0) {
      const r = CIRCLE_R * pr2, gr = A.createRadialGradient(OGRE.x, OGRE.y, 0, OGRE.x, OGRE.y, r);
      gr.addColorStop(0, `rgba(39,241,255,${(0.12 * to).toFixed(3)})`); gr.addColorStop(0.85, `rgba(39,241,255,${(0.12 * to).toFixed(3)})`); gr.addColorStop(1, `rgba(39,241,255,${(0.2 * to).toFixed(3)})`);
      A.fillStyle = gr; A.beginPath(); A.arc(OGRE.x, OGRE.y, r, 0, TAU); A.fill();
    }
    return g > 0.01 || pc > 0 || pr2 > 0;
  }
  coneP(t: number) { return prog(t, this.T.drag + 0.05, this.T.cone + 0.1, ease.outBack); }
  circleP(t: number) { return prog(t, this.T.cone + 0.62, this.T.circle + 0.12, ease.outBack); }
  /** how far the black cutout has been dragged (0..1) */
  cutP(t: number) { return prog(t, this.T.cutouts - 0.02, this.T.keep + 0.4, ease.inOutCubic); }
  cutoutBlack(B: C, t: number, on = 1): boolean {
    const p = this.cutP(t);
    if (p <= 0) return false;
    const x1 = CUT.x0 + (CUT.x1 - CUT.x0) * p, y1 = CUT.y0 + (CUT.y1 - CUT.y0) * p;
    B.globalAlpha = on;   // the slab goes dark with the table's light (it used to stay at full strength and vanish in one frame)
    B.fillStyle = '#1a1826'; B.fillRect(CUT.x0, CUT.y0, x1 - CUT.x0, y1 - CUT.y0);
    B.globalAlpha = 1;
    return true;
  }

  // ---------------------------------------------------------------- physical things: shadows first, then the objects lit by the projection
  /** a drop from the camera: z (px above the table), alpha, squash */
  fall(t: number, tl: number, dur = 0.34, z0 = 150) {
    const u = clamp((t - (tl - dur)) / dur);
    const z = z0 * (1 - u * u), sq = t > tl ? 1 - 0.05 * Math.exp(-(t - tl) / 0.07) * Math.cos((t - tl) * 36) : 1;
    return { z: u >= 1 ? 0 : z, a: clamp(u * 3), sq, landed: t >= tl };
  }
  drawMini(c: C, cam: Cam, m: Mini, x: number, y: number, o: { z?: number; rot?: number; a?: number; lightK?: number; sq?: number; tintC?: string } = {}) {
    const z = o.z ?? 0, a = o.a ?? 1, ga = c.globalAlpha;   // ga = the group alpha draw() set (the table's light, the subscribe card): it is multiplied in, never overwritten
    if (a <= 0.01) return;
    const [dx, dy] = shadowDir(x, y), r = m.r;
    // the contact shadow: soft, offset away from the projector and wider as the mini is lifted
    const off = 7 + z * 0.35, X = sx(cam, x + dx * off), Y = sy(cam, y + dy * off), rr1 = r * cam.s * (1.12 + z * 0.004);
    c.save(); c.globalAlpha = ga * a * clamp(0.62 - z * 0.003, 0.15, 0.62);
    const g = c.createRadialGradient(X, Y, rr1 * 0.2, X, Y, rr1 * 1.35);
    g.addColorStop(0, 'rgba(0,0,8,0.95)'); g.addColorStop(0.6, 'rgba(0,0,8,0.6)'); g.addColorStop(1, 'rgba(0,0,8,0)');
    c.fillStyle = g; c.beginPath(); c.arc(X, Y, rr1 * 1.35, 0, TAU); c.fill(); c.restore();
    // the sprite, tinted by the light that falls on it (violet in fog, warm green in the map)
    const zz = z + 14, P = sx(cam, x, zz), Q = sy(cam, y, zz), sc = cam.s * (1 + z * 0.0011) * (o.sq ?? 1), sz = m.size * sc;
    const lk = o.lightK ?? 0.3;
    c.save(); c.translate(P, Q); c.rotate(o.rot ?? 0); c.globalAlpha = ga * a;
    if (o.tintC && lk > 0.01) {
      const tc = this.tint.getContext('2d')!, n = Math.ceil(m.size * m.S);
      tc.clearRect(0, 0, 290, 290); tc.globalCompositeOperation = 'source-over'; tc.drawImage(m.cv, 0, 0, n, n);
      tc.globalCompositeOperation = 'source-atop'; tc.fillStyle = o.tintC; tc.globalAlpha = lk; tc.fillRect(0, 0, n, n); tc.globalAlpha = 1;
      c.drawImage(this.tint, 0, 0, n, n, -sz / 2, -sz / 2, sz, sz);
    } else c.drawImage(m.cv, 0, 0, m.cv.width, m.cv.height, -sz / 2, -sz / 2, sz, sz);
    c.restore();
  }
  /** the colour of the light on the table at (x, y): fog violet or the map's warm green, for tinting the things that stand there */
  lightAt(t: number, x: number, y: number): string {
    const fs = this.fogState(t);
    if (fs.fogAmt <= 0) return 'rgba(120,200,80,1)';
    let clr = 0;
    for (const h of fs.holes) clr = Math.max(clr, 1 - smoothstep(h.r - h.soft, h.r + h.soft, Math.hypot(x - h.x, y - h.y)));
    for (const g of fs.segs) {
      const pax = x - g.ax, pay = y - g.ay, bax = g.bx - g.ax, bay = g.by - g.ay, hh = clamp((pax * bax + pay * bay) / Math.max(1, bax * bax + bay * bay));
      clr = Math.max(clr, 1 - smoothstep(g.r - g.soft, g.r + g.soft, Math.hypot(pax - bax * hh, pay - bay * hh)));
    }
    return mix('#7C54F0', '#8CD060', clr);
  }
  override draw(c: C, f: Frame) {
    const t = f.t, T = this.T, cam = this.cam(t), on = this.tableOn(t);
    if (on < 0.003) return;
    c.save(); c.globalAlpha = on * (1 - 0.8 * prog(t, T.sub0 - 0.05, T.sub0 + 0.3, ease.inOutCubic) * (1 - prog(t, T.sub1 + 0.05, T.sub1 + 0.6, ease.inOutCubic)));   // the minis step back while the subscribe card is up (no ghosts through it)
    const hp = this.heroPos(t);
    const lamp = (x: number, y: number) => this.lightAt(t, x, y);
    this.drawDie(c, cam, t);
    this.drawMini(c, cam, this.archerM, ARCHER.x, ARCHER.y, { rot: 0.5, tintC: lamp(ARCHER.x, ARCHER.y), lightK: 0.32 });
    this.drawMini(c, cam, this.ogreM, OGRE.x, OGRE.y, { rot: -0.3, tintC: lamp(OGRE.x, OGRE.y), lightK: 0.3 });
    this.drawMini(c, cam, this.goblinM, GOBLIN.x, GOBLIN.y, { rot: 2.4, tintC: lamp(GOBLIN.x, GOBLIN.y), lightK: 0.3 });
    this.drawMini(c, cam, this.heroM, hp.x, hp.y, { z: hp.moving * 7, rot: hp.a + Math.PI / 2, tintC: lamp(hp.x, hp.y), lightK: 0.3 });
    if (t > T.castleDrop - 0.05 && t < T.dark1 + 0.1) this.drawCastle(c, cam, t);
    c.restore();
  }
  drawDie(c: C, cam: Cam, t: number) {
    const d = this.die, [dx, dy] = shadowDir(DIE.x, DIE.y);
    const X = sx(cam, DIE.x + dx * 6), Y = sy(cam, DIE.y + dy * 6);
    c.save();
    const g = c.createRadialGradient(X, Y, 3, X, Y, 26 * cam.s); g.addColorStop(0, 'rgba(0,0,8,0.7)'); g.addColorStop(1, 'rgba(0,0,8,0)');
    c.fillStyle = g; c.beginPath(); c.arc(X, Y, 26 * cam.s, 0, TAU); c.fill();
    const sz = d.size * cam.s;
    c.translate(sx(cam, DIE.x, 10), sy(cam, DIE.y, 10)); c.rotate(0.6);
    c.drawImage(d.cv, -sz / 2, -sz / 2, sz, sz);
    c.restore();
    void t;
  }
  drawCastle(c: C, cam: Cam, t: number) {
    const T = this.T, cs = this.castle, S = cs.S, ga = c.globalAlpha;   // ga = the group alpha draw() set (the table's light): multiplied in, so the castle fades with the light instead of popping off
    const fl = this.fall(t, T.castleLand, 0.36, 260);
    if (fl.a <= 0.01) return;
    const dropZ = fl.z;
    // the room is dark: the falling model is only seen where the projector lights it, so nothing of it hangs outside the table's rim
    c.save(); c.beginPath(); c.rect(sx(cam, 0), sy(cam, 0), sx(cam, TW) - sx(cam, 0), sy(cam, TH) - sy(cam, 0)); c.clip();
    // 1. the contact shadow on the table (sharper and closer as it lands)
    const [dx, dy] = shadowDir(CASTLE.x, CASTLE.y);
    const so = 26 + dropZ * 0.55, gx = sx(cam, CASTLE.x), gy = sy(cam, CASTLE.y);
    c.save(); c.globalAlpha = ga * fl.a * clamp(0.9 - dropZ * 0.004, 0.3, 0.9);
    const ssc = cam.s * (1 + dropZ * 0.0016);
    c.drawImage(cs.shadow, gx + dx * so * cam.s - cs.ox * ssc, gy + dy * so * cam.s - cs.oy * ssc, cs.size * ssc, cs.size * ssc);
    c.restore();
    // 2. the layers, composed in a scratch at their own heights (parallax = depth), clean and then with the forest projected over them
    const N = this.scratchA.width, half = N / 2;
    const A = this.scratchA.getContext('2d')!, G = this.scratchB.getContext('2d')!;
    A.setTransform(1, 0, 0, 1, 0, 0); A.globalCompositeOperation = 'source-over'; A.clearRect(0, 0, N, N);
    const layer = (cv: HTMLCanvasElement, z: number, dark = 1) => {
      const zz = z + dropZ, ex = sx(cam, CASTLE.x, zz) - gx, ey = sy(cam, CASTLE.y, zz) - gy, sc = cam.s * (1 + (cam.s - 1) * z * 0.0016) * (1 + dropZ * 0.0011);
      if (dark < 1) A.globalAlpha = dark;
      A.drawImage(cv, half + ex - cs.ox * sc, half + ey - cs.oy * sc, cs.size * sc, cs.size * sc);
      A.globalAlpha = 1;
    };
    layer(cs.base, CAST_Z[0]!); layer(cs.side, CAST_Z[1]!, 0.95); layer(cs.side, CAST_Z[2]!, 0.95); layer(cs.walls, CAST_Z[3]!); layer(cs.roofs, CAST_Z[4]!);
    // the forest projected over the model: the map under it, multiplied (the roofs turn green and gold), cut to the model's shape
    G.setTransform(1, 0, 0, 1, 0, 0); G.globalCompositeOperation = 'source-over'; G.clearRect(0, 0, N, N);
    G.drawImage(this.scratchA, 0, 0);
    G.globalCompositeOperation = 'multiply';
    const k = cam.s * 480 / this.mapCrop.width * 1.5 / 1.5;
    void k;
    G.drawImage(this.mapCrop, half - 240 * cam.s, half - 240 * cam.s, 480 * cam.s, 480 * cam.s);
    G.globalCompositeOperation = 'destination-in'; G.drawImage(this.scratchA, 0, 0);
    G.globalCompositeOperation = 'source-over';
    // 3. paint: garish outside the cutout, clean inside (the cutout grows from its top left corner)
    const p = this.cutP(t);
    const rx0 = sx(cam, CUT.x0), ry0 = sy(cam, CUT.y0), rx1 = sx(cam, CUT.x0 + (CUT.x1 - CUT.x0) * p), ry1 = sy(cam, CUT.y0 + (CUT.y1 - CUT.y0) * p);
    c.save(); c.globalAlpha = ga * fl.a;
    c.translate(gx, gy);
    c.save(); c.beginPath(); c.rect(-gx, -gy, W, H); c.rect(rx0 - gx, ry0 - gy, rx1 - rx0, ry1 - ry0); c.clip('evenodd');
    c.drawImage(this.scratchB, -half, -half);
    c.restore();
    c.save(); c.beginPath(); c.rect(rx0 - gx, ry0 - gy, rx1 - rx0, ry1 - ry0); c.clip();
    c.drawImage(this.scratchA, -half, -half);
    c.restore();
    c.restore();
    // 4. a pennant on the keep, waving (a physical paper flag at the top of the model)
    this.pennant(c, cam, t, ga * fl.a, dropZ);
    c.restore();
  }
  pennant(c: C, cam: Cam, t: number, a: number, dropZ: number) {
    const z = 150 + dropZ, X = sx(cam, CASTLE.x + 0, z), Y = sy(cam, CASTLE.y - 18, z), s = cam.s;
    c.save(); c.globalAlpha = a; c.translate(X, Y); c.scale(s, s);
    c.strokeStyle = '#d8d2e4'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -4); c.stroke();
    const w = 8, w2 = 2;   // a paper flag on a physical model does not wave (the projected light is what moves)
    c.fillStyle = '#7C54F0'; c.beginPath(); c.moveTo(0, -3); c.quadraticCurveTo(14, -3 + w2 * 0.2, 30 + w * 0.15, -2 + w2 * 0.4); c.quadraticCurveTo(16, 4 + w * 0.12, 0, 5); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(10,5,40,0.6)'; c.lineWidth = 1; c.stroke();
    c.restore();
  }

  // ---------------------------------------------------------------- glowing lines (additive, HDR): the alignment grid, the ring, templates, the cutout, the icons
  override lines(X: LineBatch, f: Frame) {
    const t = f.t, T = this.T, cam = this.cam(t), on = this.tableOn(t);
    const P2 = (x: number, y: number): [number, number] => [sx(cam, x), sy(cam, y)];
    this.alignGrid(X, t, cam);
    if (on > 0.02) {
      this.ring(X, t, cam, on);
      this.templatesLines(X, t, cam, on);
      this.cutoutLines(X, t, cam, on);
      embers(X, FIRE_PATH, prog(t, T.fire - 0.46, T.fire + 0.2, ease.inOutQuad), t, clamp(1 - prog(t, T.mapEnd + 0.3, T.drag, ease.inOutCubic)) * on, P2, cam.s, 1);
    }
    this.projectorTease(X, t);
    this.iconsLines(X, t);
    this.titleLines(X, t);
    if (on > 0.02) this.accents(X, t, cam, on);
    void f;
  }
  /** on the word "projector": the ceiling projector is drawn once, small, above the table (the set-up of the catch's icon) and fades again */
  projectorTease(X: LineBatch, t: number) {
    const T = this.T, t0 = T.projector - 0.1;
    if (t < t0 || t > T.projector + 1.1) return;
    const p = prog(t, t0, t0 + 0.55, ease.inOutCubic), out = 1 - prog(t, T.projector + 0.75, T.projector + 1.1, ease.inOutCubic);
    drawIcon(X, projectorIcon(), p, (x, y) => [482 + x * 0.62, 262 + y * 0.62], 2.8, L(CYAN, 1.5), 0.9 * out);
  }
  /** a ring of light that spreads (or closes in) from a point of the table */
  shock(X: LineBatch, cam: Cam, x: number, y: number, tb: number, dur: number, r0: number, r1: number, col: [number, number, number], k = 1) {
    const u = (this.curT - tb) / dur;
    if (u < 0 || u > 1) return;
    const e = ease.outCubic(u), r = lerp(r0, r1, e) * cam.s, a = Math.pow(1 - u, 1.6) * k, cx = sx(cam, x), cy = sy(cam, y), n = 72;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
      X.seg2(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, 1.4 + 3.2 * (1 - u), col, a);
    }
  }
  /** the beats' small bursts: shock rings, sparks, a glint that runs round the table's edge on "real table" */
  accents(X: LineBatch, t: number, cam: Cam, on: number) {
    const T = this.T;
    this.curT = t;
    const P2 = (x: number, y: number): [number, number] => [sx(cam, x), sy(cam, y)];
    const hp = this.heroPos(t), lil = L(LILAC, 1.5), vio = L(VIOLET, 1.7);
    this.shock(X, cam, START.x, START.y, T.open0 + 0.02, 0.85, 52, 470, lil, 0.55 * on);
    this.shock(X, cam, hp.x, hp.y, T.hide + 0.02, 0.6, 330, 40, vio, 0.7 * on);
    const rp = ROAD.p(this.ringU(t));
    this.shock(X, cam, rp.x, rp.y, T.reveal + 0.02, 0.9, 50, 620, lil, 0.6 * on);
    const [sx0, sy0] = P2(START.x, START.y);
    sparks(X, t, T.open0 + 0.05, sx0, sy0, lin(LILAC, 1.5), { n: 44, seed: 3, spread: 0.55, fall: 0, boost: 1.6 });
    const [rx, ry] = P2(rp.x, rp.y);
    sparks(X, t, T.reveal + 0.05, rx, ry, lin(LILAC, 1.5), { n: 52, seed: 5, spread: 0.7, fall: 0, boost: 1.6 });
    for (const [tb, pth, col, seed] of [[T.fire, FIRE_PATH, L(FIRE, 1.4), 11], [T.ice, ICE_PATH, L('#BFF3FF', 1.3), 12], [T.water, WATER_PATH, L('#5CA8FF', 1.4), 13]] as [number, Path, [number, number, number], number][]) {
      const e = pth.p(1);
      this.shock(X, cam, e.x, e.y, tb, 0.5, 14, 150, col, 0.8 * on);
      const [ex, ey] = P2(e.x, e.y);
      sparks(X, t, tb, ex, ey, col, { n: 26, seed, spread: 0.45, fall: 120, boost: 1.4 });
    }
    this.shock(X, cam, CASTLE.x, CASTLE.y + 20, T.castleLand, 0.55, 60, 360, L('#D8D4E8', 1.0), 0.5 * on);
    // the glint: a bright spot runs round the table's edge (the edge of a real thing catching the light), with a fading trail
    const g0 = T.real - 0.1, gu = (t - g0) / 1.05;
    if (gu > 0 && gu < 1.12) {
      const per = 2 * (TW + TH), edge = (s: number): P => { s = ((s % per) + per) % per; if (s < TW) return [s, 0]; s -= TW; if (s < TH) return [TW, s]; s -= TH; if (s < TW) return [TW - s, TH]; s -= TW; return [0, TH - s]; };
      const head = ease.inOutQuad(clamp(gu)) * per * 0.5;     // half way round, from each of two sides
      for (const dir of [1, -1]) {
        const col = L('#E8DEFF', 1.7);
        for (let i = 0; i < 40; i++) {
          const s0 = dir * (head - i * 14), s1 = dir * (head - (i + 1) * 14), p0 = edge(s0), p1 = edge(s1), k = Math.pow(1 - i / 40, 2) * (1 - clamp((gu - 1) / 0.12));
          const [ax, ay] = P2(p0[0], p0[1]), [bx, by] = P2(p1[0], p1[1]);
          X.seg2(ax, ay, bx, by, 4 * (1 - i / 60), col, k * 0.9 * on);
        }
      }
    }
  }
  /** the projector's alignment grid: thin teal lines on the image's border, four corner handles; it flicks in and SNAPS to the table's edges on the first beat */
  alignGrid(X: LineBatch, t: number, cam: Cam) {
    const T = this.T, E = this.E;
    const al = this.align(t);
    let a = 0.5;
    if (t >= T.snap) a = (0.5 + 0.5 * bump(t, T.snap, T.snap + 0.6, 0.02, 0.55)) * (1 - prog(t, T.snap + 0.85, T.snap + 1.45, ease.inOutCubic));
    if (t >= E - 1.4) a = 0.5 * prog(t, E - 1.4, E - 0.15, ease.inOutCubic);
    else if (t > T.snap + 1.45) a = 0;
    if (a <= 0.01) return;
    const hot = t >= T.snap ? Math.exp(-(t - T.snap) / 0.09) : 0;
    const col = L(CYAN, 1.15 + 1.6 * hot);
    const Q = (qx: number, qy: number): [number, number] => { const [wx, wy] = imgToTable(al, qx, qy); return [sx(cam, wx), sy(cam, wy)]; };
    const line = (a0: P, b0: P, w = 1.5, k = 1) => { const [x0, y0] = Q(a0[0], a0[1]), [x1, y1] = Q(b0[0], b0[1]); X.seg2(x0, y0, x1, y1, w * cam.s, [col[0] * k, col[1] * k, col[2] * k], a); };
    const nC = 6, nR = 9;
    for (let i = 0; i <= nC; i++) { const edge = i === 0 || i === nC; line([(i * TW) / nC, 0], [(i * TW) / nC, TH], edge ? 2.4 : 1.0, edge ? 1 : 0.4); }
    for (let j = 0; j <= nR; j++) { const edge = j === 0 || j === nR; line([0, (j * TH) / nR], [TW, (j * TH) / nR], edge ? 2.4 : 1.0, edge ? 1 : 0.4); }
    // four corner handles: a square with a cross, and the mid-edge ticks
    for (const [qx, qy, dx, dy] of [[0, 0, 1, 1], [TW, 0, -1, 1], [0, TH, 1, -1], [TW, TH, -1, -1]] as number[][]) {
      const h = 15;
      const c0 = Q(qx!, qy!);
      const corner = (ox: number, oy: number): [number, number] => [c0[0] + ox * h * cam.s * dx!, c0[1] + oy * h * cam.s * dy!];
      const pts: [number, number][] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1), corner(-1, -1)];
      for (let i = 1; i < pts.length; i++) X.seg2(pts[i - 1]![0], pts[i - 1]![1], pts[i]![0], pts[i]![1], 2.6, [col[0] * 1.2, col[1] * 1.2, col[2] * 1.2], a);
      X.seg2(c0[0] - 22 * cam.s, c0[1], c0[0] + 22 * cam.s, c0[1], 1.6, col, a * 0.9); X.seg2(c0[0], c0[1] - 22 * cam.s, c0[0], c0[1] + 22 * cam.s, 1.6, col, a * 0.9);
    }
  }
  /** the GM's cursor rings: where, how big a brush it is, and what it does (colour); a hand-over between two rings is a dissolve, never a jump */
  cursors(t: number): Cur[] {
    const T = this.T, out: Cur[] = [];
    if (t >= T.fogBack) return t > this.E - 1.3 ? [{ x: START.x, y: START.y, r: 74, col: CYAN, a: prog(t, this.E - 1.3, this.E - 0.55, ease.inOutCubic), press: 0 }] : out;   // the loop: the first frame's ring comes back
    if (t < T.reveal + 0.9) {
      const q = ROAD.p(this.ringU(t));
      const closing = t >= T.hide && t < T.reveal;
      const r = t < T.app ? 74 : closing ? lerp(110, 74, ease.inOutCubic(clamp((t - T.hide) / (T.closed - T.hide)))) : 110;
      const press = bump(t, T.open0 - 0.04, T.open0 + 0.16, 0.03, 0.15) + bump(t, T.hide - 0.04, T.hide + 0.16, 0.03, 0.15) + bump(t, T.reveal - 0.04, T.reveal + 0.16, 0.03, 0.15);
      out.push({ x: q.x, y: q.y, r, col: closing ? VIOLET : CYAN, a: 1 - prog(t, T.reveal + 0.6, T.reveal + 0.9, ease.inOutCubic), press });
    }
    if (t < T.drag - 0.2) { out.push(...this.brushRings(t)); return out; }
    const tp = this.templatePointer(t);
    if (tp) out.push(tp);
    return out;
  }
  /** the three strokes (fire, ice, water): the window in which the ring paints each one */
  strokes(): { p: Path; a0: number; a1: number; col: string }[] {
    const T = this.T;
    return [
      { p: FIRE_PATH, a0: T.fire - 0.46, a1: T.fire + 0.2, col: FIRE },
      { p: ICE_PATH, a0: T.ice - 0.42, a1: T.ice + 0.18, col: '#9EEBFF' },
      { p: WATER_PATH, a0: T.water - 0.3, a1: T.water + 0.24, col: '#5CA8FF' },
    ];
  }
  /** one ring per stroke: it appears at the stroke's start (snapping in from a wider ring), paints it, and dissolves after its end (no travel between strokes) */
  brushRings(t: number): Cur[] {
    const out: Cur[] = [];
    for (const st of this.strokes()) {
      const sIn = st.a0 - 0.1, sOut = st.a1 + 0.12;
      if (t < sIn || t > sOut) continue;
      const u = clamp((t - sIn) / 0.1), a = u * clamp((sOut - t) / 0.12);
      const q = st.p.p(t <= st.a0 ? 0 : t >= st.a1 ? 1 : prog(t, st.a0, st.a1, ease.inOutQuad));
      out.push({ x: q.x, y: q.y, r: lerp(54, 30, ease.outCubic(u)), col: st.col, a, press: t >= st.a0 && t <= st.a1 ? 1 : 0 });
    }
    return out;
  }
  templatePointer(t: number) {
    const T = this.T;
    const tipC = { x: ARCHER.x + Math.cos(CONE.ang) * CONE.len, y: ARCHER.y + Math.sin(CONE.ang) * CONE.len };
    const tipR = { x: OGRE.x + CIRCLE_R * Math.cos(0.4), y: OGRE.y + CIRCLE_R * Math.sin(0.4) };
    const k: { t: number; x: number; y: number; a: number; e?: (x: number) => number }[] = [
      { t: T.drag - 0.2, x: ARCHER.x + 6, y: ARCHER.y - 4, a: 0 },
      { t: T.drag + 0.05, x: ARCHER.x + 6, y: ARCHER.y - 4, a: 1 },
      { t: T.cone + 0.1, x: tipC.x, y: tipC.y, a: 1, e: ease.outCubic },
      { t: T.cone + 0.52, x: OGRE.x, y: OGRE.y, a: 1, e: ease.inOutCubic },
      { t: T.circle + 0.12, x: tipR.x, y: tipR.y, a: 1, e: ease.outCubic },
      { t: T.measured - 0.05, x: tipR.x, y: tipR.y, a: 0.8 },
      { t: T.measured + 0.05, x: ARCHER.x + 12, y: ARCHER.y + 2, a: 1, e: ease.inOutCubic },
      { t: T.real2 + 0.02, x: OGRE.x - 14, y: OGRE.y - 2, a: 1, e: ease.outCubic },
      { t: T.inches + 0.2, x: OGRE.x - 14, y: OGRE.y - 2, a: 0 },
    ];
    if (t < k[0]!.t || t > k[k.length - 1]!.t) return t >= T.black - 0.05 ? this.cutPointer(t) : null;
    let i = 1; while (i < k.length - 1 && t > k[i]!.t) i++;
    const a = k[i - 1]!, b = k[i]!, u = (b.e ?? ease.inOutCubic)(clamp((t - a.t) / Math.max(1e-3, b.t - a.t)));
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), r: 22, col: CYAN, a: lerp(a.a, b.a, u), press: 0 };
  }
  cutPointer(t: number) {
    const T = this.T, p = this.cutP(t);
    const a = clamp((t - (T.black - 0.05)) / 0.1) * clamp((T.keep + 0.9 - t) / 0.2);
    if (a <= 0) return null;
    return { x: CUT.x0 + (CUT.x1 - CUT.x0) * p, y: CUT.y0 + (CUT.y1 - CUT.y0) * p, r: 20, col: CYAN, a, press: bump(t, T.cutouts - 0.04, T.cutouts + 0.2, 0.03, 0.2) };
  }
  ring(X: LineBatch, t: number, cam: Cam, on: number) {
    for (const cu of this.cursors(t)) this.ringAt(X, cu, cam, on);
  }
  ringAt(X: LineBatch, cu: Cur, cam: Cam, on: number) {
    if (cu.a <= 0.02) return;
    const [x, y] = [sx(cam, cu.x), sy(cam, cu.y)], r = cu.r * cam.s * (1 - 0.08 * cu.press);
    const col = L(cu.col, 1.35 + 1.0 * cu.press), a = cu.a * on;
    const n = 56;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
      X.seg2(x + Math.cos(a0) * r, y + Math.sin(a0) * r, x + Math.cos(a1) * r, y + Math.sin(a1) * r, 2.6, col, a);
      X.seg2(x + Math.cos(a0) * (r + 6), y + Math.sin(a0) * (r + 6), x + Math.cos(a1) * (r + 6), y + Math.sin(a1) * (r + 6), 1.2, [col[0] * 0.5, col[1] * 0.5, col[2] * 0.5], a * 0.7);
    }
    for (let i = 0; i < 4; i++) { const an = (i * TAU) / 4 + 0.78; X.seg2(x + Math.cos(an) * (r - 7), y + Math.sin(an) * (r - 7), x + Math.cos(an) * (r + 3), y + Math.sin(an) * (r + 3), 2.2, col, a); }
    X.seg2(x - 7, y, x + 7, y, 1.8, col, a * 0.9); X.seg2(x, y - 7, x, y + 7, 1.8, col, a * 0.9);
    if (cu.press > 0.05) { const rr2 = r * (1.1 + 0.5 * (1 - cu.press)); for (let i = 0; i < n; i++) { const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU; X.seg2(x + Math.cos(a0) * rr2, y + Math.sin(a0) * rr2, x + Math.cos(a1) * rr2, y + Math.sin(a1) * rr2, 1.6, col, a * cu.press * 0.8); } }
  }
  templatesLines(X: LineBatch, t: number, cam: Cam, on: number) {
    const T = this.T;
    if (t < T.drag - 0.1 || t > T.inchesEnd + 0.9) return;
    const out = this.tOut(t);
    const col = L(CYAN, 1.45), a = on * out;
    const P2 = (x: number, y: number): [number, number] => [sx(cam, x), sy(cam, y)];
    const pc = this.coneP(t);
    if (pc > 0.01) {
      const Lc = CONE.len * pc, [ax, ay] = P2(ARCHER.x, ARCHER.y);
      const e1: P = [ARCHER.x + Math.cos(CONE.ang - CONE.half) * Lc, ARCHER.y + Math.sin(CONE.ang - CONE.half) * Lc], e2: P = [ARCHER.x + Math.cos(CONE.ang + CONE.half) * Lc, ARCHER.y + Math.sin(CONE.ang + CONE.half) * Lc];
      const [x1, y1] = P2(e1[0], e1[1]), [x2, y2] = P2(e2[0], e2[1]);
      X.seg2(ax, ay, x1, y1, 3, col, a); X.seg2(ax, ay, x2, y2, 3, col, a);
      const n = 24;
      for (let i = 0; i < n; i++) {
        const a0 = CONE.ang - CONE.half + (i / n) * 2 * CONE.half, a1 = CONE.ang - CONE.half + ((i + 1) / n) * 2 * CONE.half;
        const [p0x, p0y] = P2(ARCHER.x + Math.cos(a0) * Lc, ARCHER.y + Math.sin(a0) * Lc), [p1x, p1y] = P2(ARCHER.x + Math.cos(a1) * Lc, ARCHER.y + Math.sin(a1) * Lc);
        X.seg2(p0x, p0y, p1x, p1y, 3, col, a);
      }
    }
    const pr2 = this.circleP(t);
    if (pr2 > 0.01) {
      const r = CIRCLE_R * pr2, n = 72;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
        const [p0x, p0y] = P2(OGRE.x + Math.cos(a0) * r, OGRE.y + Math.sin(a0) * r), [p1x, p1y] = P2(OGRE.x + Math.cos(a1) * r, OGRE.y + Math.sin(a1) * r);
        X.seg2(p0x, p0y, p1x, p1y, 3.2, col, a);
        X.seg2(p0x, p0y, p1x, p1y, 9, [col[0] * 0.18, col[1] * 0.18, col[2] * 0.18], a * 0.6);
      }
      // the radius line, with a tick at its end (the "6 in" label sits on it)
      const ang = 0.4, [cx0, cy0] = P2(OGRE.x + 30 * Math.cos(ang), OGRE.y + 30 * Math.sin(ang)), [cx1, cy1] = P2(OGRE.x + r * Math.cos(ang), OGRE.y + r * Math.sin(ang));
      X.seg2(cx0, cy0, cx1, cy1, 2, col, a * 0.9);
      for (let i = 1; i <= Math.floor(r / INCH); i++) { const [tx0, ty0] = P2(OGRE.x + i * INCH * Math.cos(ang) - Math.sin(ang) * 6, OGRE.y + i * INCH * Math.sin(ang) + Math.cos(ang) * 6), [tx1, ty1] = P2(OGRE.x + i * INCH * Math.cos(ang) + Math.sin(ang) * 6, OGRE.y + i * INCH * Math.sin(ang) - Math.cos(ang) * 6); X.seg2(tx0, ty0, tx1, ty1, 1.6, col, a * 0.8); }
    }
    // the ruler between the two minis: it snaps on "real", its ticks pop in along it
    const pR = prog(t, T.measured + 0.05, T.real2 + 0.02, ease.inOutCubic);
    if (pR > 0.01) {
      const dx = OGRE.x - ARCHER.x, dy = OGRE.y - ARCHER.y, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const m0 = 0, m1 = len, end = m0 + (m1 - m0) * pR;
      const [x0, y0] = P2(ARCHER.x + ux * m0, ARCHER.y + uy * m0), [x1, y1] = P2(ARCHER.x + ux * end, ARCHER.y + uy * end);
      const snap = bump(t, T.real2, T.real2 + 0.3, 0.02, 0.25);
      const c2 = L('#BFF8FF', 1.7 + 1.5 * snap);
      X.seg2(x0, y0, x1, y1, 3, c2, a); X.seg2(x0, y0, x1, y1, 9, [c2[0] * 0.14, c2[1] * 0.14, c2[2] * 0.14], a * 0.6);
      const nt = Math.floor((end - m0) / INCH);
      for (let i = 0; i <= nt; i++) {
        const sdist = m0 + i * INCH, major = (Math.round((sdist + 6) / INCH) % 6 === 0) ;
        const pop = clamp((t - (T.real2 - 0.12 + i * 0.012)) / 0.12), hl = (major ? 14 : 8) * pop;
        const [ax0, ay0] = P2(ARCHER.x + ux * sdist - uy * hl, ARCHER.y + uy * sdist + ux * hl), [ax1, ay1] = P2(ARCHER.x + ux * sdist + uy * hl, ARCHER.y + uy * sdist - ux * hl);
        X.seg2(ax0, ay0, ax1, ay1, major ? 2.6 : 1.7, c2, a * (0.5 + 0.5 * pop));
      }
      // end caps at both minis
      for (const [px, py] of [[ARCHER.x + ux * m0, ARCHER.y + uy * m0], [ARCHER.x + ux * end, ARCHER.y + uy * end]] as number[][]) {
        const [qa, qb] = P2(px! - uy * 12, py! + ux * 12), [qc, qd] = P2(px! + uy * 12, py! - ux * 12); X.seg2(qa, qb, qc, qd, 2.6, c2, a * pR);
      }
    }
  }
  cutoutLines(X: LineBatch, t: number, cam: Cam, on: number) {
    const T = this.T, p = this.cutP(t);
    if (p <= 0 || t > T.dark1) return;
    const out = 1 - prog(t, T.dark0, T.dark0 + 0.3), a = on * out;
    const hot = bump(t, T.off - 0.05, T.off + 0.3, 0.05, 0.35);
    const col = L(CYAN, 1.4 + 1.4 * hot);
    const x1 = CUT.x0 + (CUT.x1 - CUT.x0) * p, y1 = CUT.y0 + (CUT.y1 - CUT.y0) * p;
    const R: P[] = [[CUT.x0, CUT.y0], [x1, CUT.y0], [x1, y1], [CUT.x0, y1], [CUT.x0, CUT.y0]];
    for (let i = 1; i < R.length; i++) {
      const [ax, ay] = [sx(cam, R[i - 1]![0]), sy(cam, R[i - 1]![1])], [bx, by] = [sx(cam, R[i]![0]), sy(cam, R[i]![1])];
      X.seg2(ax, ay, bx, by, 3 * cam.s ** 0.5, col, a); X.seg2(ax, ay, bx, by, 10, [col[0] * 0.16, col[1] * 0.16, col[2] * 0.16], a * 0.6);
    }
    for (const [hx, hy] of [[CUT.x0, CUT.y0], [x1, CUT.y0], [CUT.x0, y1], [x1, y1]] as number[][]) {
      const X0 = sx(cam, hx!), Y0 = sy(cam, hy!), h = 9;
      const sq: P[] = [[X0 - h, Y0 - h], [X0 + h, Y0 - h], [X0 + h, Y0 + h], [X0 - h, Y0 + h], [X0 - h, Y0 - h]];
      for (let i = 1; i < sq.length; i++) X.seg2(sq[i - 1]![0], sq[i - 1]![1], sq[i]![0], sq[i]![1], 2.4, col, a);
    }
  }
  iconsLines(X: LineBatch, t: number) {
    const T = this.T;
    if (t < T.catch + 0.1 || t > T.tt + 0.2) return;
    const out = 1 - prog(t, T.tt - 0.15, T.tt + 0.12, ease.inOutCubic);             // the stack holds until the title's first letter, then hands over
    const K = 1.2;                                                                    // the icons' scale (x1.2: the frame is not left empty)
    const ics = [
      { ic: projectorIcon(), cx: 270, cy: 380, tl: T.projLand, d: 1.5 },
      { ic: piIcon(), cx: 270, cy: 735, tl: T.piLand, d: 1.3 },
      { ic: pcIcon(), cx: 270, cy: 1100, tl: T.pcLand, d: 0.92 },
    ];
    const col = L(CYAN, 1.7);
    ics.forEach((o, i) => {
      const p = prog(t, o.tl - o.d, o.tl, ease.inOutCubic);
      const sc = K * (1.0 + 0.012 * Math.sin(t * 1.6 + i));
      drawIcon(X, o.ic, p, (x, y) => [o.cx + x * sc, o.cy + y * sc], 3.6, col, out);
      // a landing glint: the icon flashes once when its stroke completes
      const hot = t >= o.tl ? Math.exp(-(t - o.tl) / 0.12) : 0;
      if (hot > 0.02) drawIcon(X, o.ic, 1, (x, y) => [o.cx + x * sc, o.cy + y * sc], 3.6, [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7], hot * out, false);
    });
    // the links between them: dashes that flow up (the PC streams the picture to the Pi, the Pi drives the projector)
    const link = (y0: number, y1: number, tOn: number, tp: number) => {
      const p = prog(t, tOn, tOn + 0.5, ease.inOutCubic);
      if (p <= 0) return;
      const n = Math.floor((y1 - y0) / 18);
      for (let i = 0; i < n * p; i++) {
        const ph = ((i * 18 + t * 40) % 18) / 18, yy = y1 - i * 18 - ph * 18;
        if (yy < y0 || yy > y1) continue;
        X.seg2(270, yy, 270, yy - 9, 2.4, [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8], 0.7 * out);
      }
      // once the PC has landed one bright pulse runs up each link (the picture goes to the Pi, the Pi drives the projector): something moves in the hold before the title
      const pp = prog(t, tp, tp + 0.5, ease.linear);
      if (pp > 0 && pp < 1) { const yy = y1 - pp * (y1 - y0); X.seg2(270, yy, 270, yy - 30, 5.5, [col[0] * 1.5, col[1] * 1.5, col[2] * 1.5], 0.95 * out); }
    };
    link(548, 620, T.piLand - 0.3, T.pcLand + 0.45); link(862, 934, T.pcLand - 0.3, T.pcLand + 0.05);
  }
  titleLines(X: LineBatch, t: number) {
    const T = this.T;
    if (t < T.tt - 0.3 || t > T.fogBack + 0.3) return;
    const out = 1 - prog(t, T.fogBack - 0.1, T.fogBack + 0.35, ease.inCubic);
    // the projection frame: the lit rectangle (the table) is outlined, as in the first frame
    const a = 0.34 * prog(t, T.tt - 0.3, T.tt + 0.2) * out, col = L(CYAN, 1.4);
    const x0 = SCX - TW / 2, x1 = SCX + TW / 2, y0 = SCY - TH / 2, y1 = SCY + TH / 2;
    for (const [ax, ay, bx, by] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]] as number[][]) X.seg2(ax!, ay!, bx!, by!, 1.6, col, a);
    for (const [hx, hy, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as number[][]) {
      X.seg2(hx!, hy!, hx! + 34 * dx!, hy!, 3, col, a * 2); X.seg2(hx!, hy!, hx!, hy! + 34 * dy!, 3, col, a * 2);
    }
    // a light bar sweeps over each title line as it lands (a wide core: thin fast light steps at 4 samples), and again, slower, once the title is complete
    // (the stretch before the play mark: the type is never still)
    type Bar = [number, number, number, number, number, (x: number) => number, boolean];
    for (const [tl, y, dur, core, k0, ez, env] of [
      [T.tt + 0.12, 590, 0.6, 7, 3.0, ease.outCubic, false], [T.bm + 0.06, 726, 0.6, 7, 3.0, ease.outCubic, false],
      [T.open2 + 0.15, 590, 1.1, 8, 1.6, ease.inOutCubic, true], [T.open2 + 0.35, 726, 1.1, 8, 1.6, ease.inOutCubic, true],
    ] as Bar[]) {
      const k = (t - tl) / dur;
      if (k < 0 || k > 1) continue;
      const xx = 60 + (SCX * 2 - 120) * ez(k), c2 = L('#E8DEFF', k0), al = env ? Math.sin(Math.PI * k) : 1 - k;
      X.seg2(xx, y - 112, xx, y + 20, core, c2, al); X.seg2(xx, y - 112, xx, y + 20, 22, [c2[0] * 0.12, c2[1] * 0.12, c2[2] * 0.12], al * 0.7);
    }
  }

  // ---------------------------------------------------------------- the 2D layer on top: labels, the title, captions, the tag, the subscribe card
  override top(c: C, f: Frame) {
    const t = f.t, T = this.T, cam = this.cam(t), on = this.tableOn(t);
    // a soft black band under the captions (black = no light: it also hides the table where the camera is close)
    const bg = c.createLinearGradient(0, 1290, 0, 1470);
    bg.addColorStop(0, 'rgba(2,2,7,0)'); bg.addColorStop(0.4, 'rgba(2,2,7,0.78)'); bg.addColorStop(1, 'rgba(2,2,7,0.94)');
    c.fillStyle = bg; c.fillRect(0, 1290, W, 630);
    this.labels(c, t, cam, on);
    this.catchTitle(c, t);
    this.title(c, t);
    this.needed(c, t);
    this.specs(c, t);
    this.caps.draw(c, t + 0.2 * Math.max(0, 1 - t / 0.45), 482, 1460);   // the first caption is up from frame 0 (a lead that melts away by 0.45 s)
    this.tag(c, t);
    this.idPill(c, t);
    if (t >= T.sub0) subscribe(c, t, T.sub0, T.sub1, { x: 482, y: 820, s: 0.95, dark: true });
  }
  /** the name and the audience while the hook plays (the voice says the name only at 21 s): a second pill under the ILLUSTRATION pill */
  idPill(c: C, t: number) {
    const T = this.T, a = prog(t, -0.2, 0.15, ease.outCubic) * (1 - prog(t, T.projector - 0.4, T.projector - 0.1, ease.inOutCubic)); // already up on frame 0: the auto-poster carries the name
    if (a <= 0.01) return;
    const s = 'TABLETOP BEAMER \u00B7 RPG MODE', size = 40, sp = 2.4;
    c.save(); c.font = font(TAGF, size); const w = measure(s, TAGF, size, sp);
    const x = 482 - (w + 56) / 2, y = 214 + 8 * (1 - a);   // under the alignment grid's top line (y ~200) and clear of the ILLUSTRATION pill above
    c.globalAlpha = a * 0.95;
    rr(c, x, y, w + 56, 62, 31); c.fillStyle = 'rgba(22,10,70,0.84)'; c.fill();
    c.lineWidth = 2.4; c.strokeStyle = 'rgba(139,92,255,0.95)'; c.stroke();
    lab(c, s, x + 28, y + 44, size, TAGF, BONE, { sp });
    c.restore();
  }
  /** "ILLUSTRATION . NOT THE PROJECT'S FOOTAGE": top of the frame, inside the safe area (y >= 120) and clear of the table's top edge */
  tag(c: C, t: number) {
    const s = "ILLUSTRATION \u00B7 NOT THE PROJECT'S FOOTAGE", size = 28, sp = 2.2;
    c.save(); c.font = font(TAGF, size); const w = measure(s, TAGF, size, sp);
    const x = 482 - (w + 44) / 2, y = 122;
    c.globalAlpha = 0.92;
    rr(c, x, y, w + 44, 44, 22); c.fillStyle = 'rgba(2,2,12,0.72)'; c.fill();
    c.lineWidth = 2.4; c.strokeStyle = 'rgba(39,241,255,0.9)'; c.stroke();
    lab(c, s, x + 22, y + 31, size, TAGF, BONE, { sp });
    c.restore();
    void t;
  }
  /** projected labels: "6 in", "12 in", "CUTOUT" */
  labels(c: C, t: number, cam: Cam, on: number) {
    const T = this.T;
    const to = this.tOut(t);
    const pill = (s: string, X: number, Y: number, k0: number, col = CYAN, size = 44, hold = to) => {
      const k = k0 * hold;
      if (k <= 0.01) return;
      c.save(); c.globalAlpha = clamp(k) * on; c.translate(X, Y); const sc = 0.8 + 0.2 * ob(k); c.scale(sc, sc);
      c.font = font(NUMF, size); const w = measure(s, NUMF, size, 1.5) + 30, h = size + 22;
      rr(c, -w / 2, -h / 2, w, h, h / 2); c.fillStyle = 'rgba(3,6,18,0.82)'; c.fill(); c.lineWidth = 2.4; c.strokeStyle = col; c.stroke();
      lab(c, s, 0, size * 0.36, size, NUMF, BONE, { align: 'center', sp: 1.5 });
      c.restore();
    };
    if (t > T.circle - 0.1 && t < T.inchesEnd + 0.9) {
      const pr2 = this.circleP(t), ang = 0.4, rmid = CIRCLE_R * pr2 * 0.55;
      pill('6 in', sx(cam, OGRE.x + rmid * Math.cos(ang)), sy(cam, OGRE.y + rmid * Math.sin(ang)) - 4, prog(t, T.circle + 0.1, T.circle + 0.3), CYAN, 52);
    }
    if (t > T.inches - 0.1 && t < T.inchesEnd + 0.9) {
      pill('12 in', sx(cam, (ARCHER.x + OGRE.x) / 2), sy(cam, (ARCHER.y + OGRE.y) / 2) - 62, prog(t, T.inches, T.inches + 0.16, ease.outBack), '#BFF8FF', 56);
    }
    if (t > T.measured + 0.25 && t < T.inchesEnd + 0.9) {   // the README: real inches need a one-time calibration of the table size (a footnote: smaller, lower and a beat later than the two numbers that carry the claim)
      pill('ONE-TIME TABLE CALIBRATION', 482, sy(cam, (ARCHER.y + OGRE.y) / 2) + 148, prog(t, T.measured + 0.3, T.measured + 0.55, ease.outBack), '#BFF8FF', 34);
    }
    if (t > T.cutouts - 0.1 && t < T.dark0 + 0.35) {
      const p = this.cutP(t), x0 = sx(cam, CUT.x0), y0 = sy(cam, CUT.y0);
      pill('CUTOUT', x0 + 118, y0 - 46, prog(t, T.cutouts - 0.02, T.cutouts + 0.15, ease.outBack) * (1 - prog(t, T.dark0, T.dark0 + 0.3)), CYAN, 44, 1);
      void p;
    }
  }
  /** the small NEEDED tag of the catch */
  needed(c: C, t: number) {
    const T = this.T;
    if (t < T.need - 0.05 || t > T.tt + 0.2) return;
    const k = prog(t, T.need, T.need + 0.2, ease.outBack), out = 1 - prog(t, T.tt - 0.30, T.tt - 0.05, ease.inOutCubic);
    c.save(); c.globalAlpha = clamp(k) * out; c.translate(700, 252); c.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k);
    const s = 'NEEDED', size = 44; c.font = font(TAGF, size); const w = measure(s, TAGF, size, 3) + 46;
    rr(c, -w / 2, -35, w, 70, 35); c.fillStyle = 'rgba(3,6,18,0.8)'; c.fill(); c.lineWidth = 3; c.strokeStyle = CYAN; c.stroke();
    lab(c, s, 0, 15, size, TAGF, CYAN, { align: 'center', sp: 3 });
    c.restore();
  }
  /** the README's own words for the three requirements, beside their icons (the voice says only "a ceiling projector, a Raspberry Pi, and a PC") */
  specs(c: C, t: number) {
    const T = this.T;
    if (t < T.projLand - 0.4 || t > T.tt + 0.2) return;
    const out = 1 - prog(t, T.tt - 0.30, T.tt - 0.05, ease.inOutCubic);   // the pills leave 0.15 s before the line art (they used to read as grey-black text while the icons dissolved)
    const rows: [string, string, number, number][] = [
      ['SHORT-THROW', 'DLP PROJECTOR', 380, T.projLand],
      ['PI 4/5', 'OR MINI PC', 735, T.piLand],
      ['64-BIT LINUX', 'OR WINDOWS', 1100, T.pcLand - 0.25],   // the README requirement is the longest read: its pill is up 0.25 s earlier
    ];
    const z1 = 42, z2 = 38, wOf = (s1: string, s2: string) => { c.save(); c.font = font(TAGF, z1); const a = measure(s1, TAGF, z1, 2.4); c.font = font(TAGF, z2); const b = measure(s2, TAGF, z2, 2.4); c.restore(); return Math.max(a, b) + 52; };
    const x0 = Math.min(500, 892 - Math.max(...rows.map(([s1, s2]) => wOf(s1, s2))));   // one left edge for the three pills, inside x 40..900
    for (const [s1, s2, cy, tl] of rows) {
      const k = prog(t, tl - 0.15, tl + 0.15, ease.outBack);
      if (k <= 0.01) continue;
      const w = wOf(s1, s2), h = 124;
      c.save(); c.globalAlpha = clamp(k) * out; c.translate(x0, cy); c.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k);
      rr(c, 0, -h / 2, w, h, 30); c.fillStyle = 'rgba(3,6,18,0.82)'; c.fill(); c.lineWidth = 3; c.strokeStyle = CYAN; c.stroke();
      lab(c, s1, 26, -6, z1, TAGF, BONE, { sp: 2.4 });
      lab(c, s2, 26, 40, z2, TAGF, CYAN, { sp: 2.4 });
      c.restore();
    }
  }
  /** projected kinetic type: a line dropped in letter by letter (a violet glow, a chromatic fringe that closes up, a settle punch); `out` fades the whole line */
  kinetic(c: C, t: number, out: number, s: string, cx: number, y: number, size: number, tl: number) {
      const tr = size * 0.04, chars = [...s];
      if (t < tl - 0.05 || out <= 0.002) return;
      c.save(); c.globalAlpha = out;
      c.font = font(TITF, size); c.letterSpacing = `${tr}px`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
      const w = measure(s, TITF, size, tr), x0 = cx - w / 2;
      const settle = punch(t, tl + 0.42, 0.025, 0.1);
      c.translate(cx, y - size * 0.35); c.scale(settle, settle); c.translate(-cx, -(y - size * 0.35));
      chars.forEach((ch, i) => {
        if (ch === ' ') return;
        const p = clamp((t - (tl + i * 0.034)) / 0.26);
        if (p <= 0) return;
        const e = ease.outBack(p, 1.9), xi = x0 + measure(s.slice(0, i), TITF, size, tr), yy = y + (1 - e) * 34, sp = 7 * (1 - p) + 2.6;
        c.save(); c.globalAlpha = out * clamp(p * 3);
        c.strokeStyle = 'rgba(139,92,255,0.28)'; c.lineWidth = 16; c.strokeText(ch, xi, yy);
        c.strokeStyle = 'rgba(201,182,255,0.4)'; c.lineWidth = 7; c.strokeText(ch, xi, yy);
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = 'rgba(255,40,110,0.55)'; c.fillText(ch, xi - sp, yy); c.fillStyle = 'rgba(0,160,255,0.65)'; c.fillText(ch, xi + sp, yy);
        c.globalCompositeOperation = 'source-over';
        const g = c.createLinearGradient(0, yy - size * 0.8, 0, yy);
        g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#D9CCFF');
        c.fillStyle = g; c.fillText(ch, xi, yy);
        c.restore();
      });
      c.restore();
  }
  /** "THE CATCH": the story's pivot as a projected hero line in the dark room the table has just left; it is gone as the second icon starts to draw */
  catchTitle(c: C, t: number) {
    const T = this.T, t0 = T.catch - 0.05, t1 = T.piLand - 1.3;
    if (t < t0 || t > t1 + 0.1) return;
    const w = measure('THE CATCH', TITF, 124, 124 * 0.04), sz = Math.min(124, (124 * 780) / w);
    this.kinetic(c, t, 1 - prog(t, t1 - 0.25, t1 + 0.05, ease.inCubic), 'THE CATCH', 482, 800, sz, t0 + 0.05);
  }
  /** the title in projected type: TABLETOP / BEAMER, the GPL-3.0 chip and FREE . OPEN SOURCE */
  title(c: C, t: number) {
    const T = this.T;
    if (t < T.tt - 0.1 || t > T.fogBack + 0.2) return;
    const out = 1 - prog(t, T.fogBack - 0.1, T.fogBack + 0.35, ease.inCubic);
    const line = (s: string, cx: number, y: number, size: number, tl: number) => this.kinetic(c, t, out, s, cx, y, size, tl);
    const fit = (s: string, size: number, maxW = 740) => { const w = measure(s, TITF, size, size * 0.04); return w > maxW ? (size * maxW) / w : size; };
    const tsz = Math.min(fit('TABLETOP', 124), fit('BEAMER', 124));
    // a slow push-in over the whole beat: the letters, chips and play mark grow a little (the frame stays put: parallax)
    const push = 1 + 0.035 * prog(t, T.tt + 0.4, T.fogBack, (x) => x);
    c.save(); c.translate(482, 760); c.scale(push, push); c.translate(-482, -760);
    line('TABLETOP', 482, 590, tsz, T.tt + 0.12);
    line('BEAMER', 482, 726, tsz, T.bm + 0.06);
    const chip = (s: string, cx: number, cy: number, tl: number, col: string, size: number) => {
      const k = prog(t, tl, tl + 0.18, ease.outBack);
      if (k <= 0) return;
      c.save(); c.globalAlpha = clamp(k) * out; c.translate(cx, cy); c.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
      c.font = font(TAGF, size); const w = measure(s, TAGF, size, 4) + 56, h = size + 30;
      rr(c, -w / 2, -h / 2, w, h, h / 2); c.fillStyle = 'rgba(3,6,18,0.78)'; c.fill(); c.lineWidth = 2.8; c.strokeStyle = col; c.stroke();
      lab(c, s, 0, size * 0.36, size, TAGF, BONE, { align: 'center', sp: 4 });
      c.restore();
    };
    chip('GPL-3.0', 482, 846, T.free2, CYAN, 46);
    chip('FREE \u00B7 OPEN SOURCE', 482, 946, T.open2 - 0.05, VIOLET, 44);
    // the credit: whose work this is (the voice does not say it)
    const kc = prog(t, T.tt + 0.35, T.tt + 0.75, ease.outCubic);
    if (kc > 0.01) { c.save(); c.globalAlpha = kc * out; lab(c, 'BY McFREDWARD \u00B7 ON GITHUB', 482, 452, 36, TAGF, ASH, { align: 'center', sp: 4 }); c.restore(); }
    // "Full video on the channel": a play mark that pulses on "video"
    const kv = prog(t, T.video - 0.1, T.video + 0.2, ease.outBack);
    if (kv > 0) {
      c.save(); c.globalAlpha = clamp(kv) * out; c.translate(482, 1090); const sc = (0.7 + 0.3 * kv) * punch(t, T.video, 0.14, 0.12);
      c.scale(sc, sc);
      rr(c, -84, -52, 168, 104, 28); c.fillStyle = 'rgba(3,6,18,0.78)'; c.fill(); c.lineWidth = 3; c.strokeStyle = CYAN; c.stroke();
      c.fillStyle = BONE; c.beginPath(); c.moveTo(-18, -26); c.lineTo(32, 0); c.lineTo(-18, 26); c.closePath(); c.fill();
      c.restore();
    }
    c.restore();
  }

  // ---------------------------------------------------------------- post: bloom + halation (violet), a little lens colour, the first beat's kick
  override post(f: Frame): PostOverrides {
    const t = f.t, T = this.T;
    let zoom = 1, flash = 0;
    const kick = (t0: number, z: number, fl: number) => { const d = t - t0; if (d > 0 && d < 0.6) { zoom += z * Math.pow(0.5, d / 0.07); flash += fl * Math.pow(0.5, d / 0.05); } };
    kick(T.snap, 0.012, 0.008); kick(T.open0 + 0.02, 0.012, 0.01); kick(T.hide, 0.012, 0.006); kick(T.reveal, 0.014, 0.01); kick(T.fire, 0.01, 0.008); kick(T.ice, 0.008, 0.006); kick(T.water, 0.008, 0.006);
    kick(T.castleLand, 0.016, 0.006); kick(T.projector + 0.45, 0.008, 0.008);
    kick(T.projLand, 0.008, 0); kick(T.piLand, 0.008, 0); kick(T.pcLand, 0.016, 0);   // the catch: each icon lands with a small kick of the whole frame (zoom only: a flash would lift the black room to grey for a frame)
    return { bloom: 0.5, bloomThreshold: 0.82, bloomKnee: 0.5, bloomRadius: 0.7, halation: 0.32, ca: 0.9, grain: 0.05, vignette: 0.5, exposure: 1.0, zoom, flash };
  }
}
void RIVER; void hash; void noise1; void springStep; void INK; void INK2; void ASH; void LILAC; void INDIGO; void GOLD; void win; void rgb; void imgToTable; void CAST_Z; void GLOW_PAD;
