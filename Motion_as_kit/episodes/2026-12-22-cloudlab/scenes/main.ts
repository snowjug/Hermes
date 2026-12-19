// The Cloud Lab video: a voxel diorama built from the project's own data (see vox.ts). Beat by beat, anchored to the voice (take() keys).
//   0.0  hook: the real cloud, a counter rolling up; on "numbers" the picture pixelates and dissolves into the voxel cloud
//   4.4  the camera pulls back: the diorama (platform, the real-render monitor); the title
//   8.5  "eight kinds of cloud": a row of eight voxel models (their real density volumes), seven suns, a seed
//  13.0  the lights: one cloud in seven rigs (the engine's own bearing / elevation, sky and sun colours), the monitor shows the real renders
//  27.1  five stages: scaffold (225 ellipsoids) / erosion (160 x 112 x 160) / light cache (96 x 72 x 96) / ray march / finish
//  62.1  motion inputs; 72.6 the catch; 82.6 try it; 89.8 outro + subscribe
import * as THREE from 'three';
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { clamp, ease, lerp, hash, noise1, TAU, keys, type Key } from '@engine/util';
import { subscribe } from '@kit/_subscribe';
import { lin } from '@kit/_ui';
import { thousands, pointer } from '@kit/_ui';
import { F, font } from '@engine/type';
import { VoxLook, RIGS, FAMS, V3, rigState, type CamKey } from '@ep/vox';
import { pxPanel, readout, pxBar, pxTag, pxText, pxWidth, BONE, INK, INK2, BUTTER, CORAL, MINT, ASH, GRAPH, ROSE, rgb } from '@ep/ui';
import { MON_W, MON_H } from '@ep/monitor';

const IMGS = import.meta.glob('../img/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const imgUrl = (name: string) => IMGS[`../img/${name}.jpg`];
type C = CanvasRenderingContext2D;
const RIG_IDS = RIGS.map((r) => r.id);
/** the engine's own motion frames (batch/cloudlab/assets/jobs_motion_c.json: wind 24, lift 1.2, shear 2, swirl 1, 0.2 s apart), played through the motion beat; mv_0 is the first picture */
const MV = ['mv_0', ...Array.from({ length: 20 }, (_, i) => `mvC_${String(i + 1).padStart(2, '0')}`)];
const TEXKEYS = ['hero', ...RIG_IDS.map((i) => `v_light_${i}_1280`), 'p5_ellipsoids_a1', 'p5_ellipsoids_a05', 'p1_distance', 'p6_voxels', 'p2_erosion', 'p3_shadows', 'p4_reveal', ...MV,
  'v_fam_cumulus_gold_960', 'v_fam_cumulonimbus_dawn_960', 'v_fam_cirrus_alpine_960', 'v_fam_lenticular_moon_960', 'v_fam_mammatus_gold_960', 'v_fam_stratocumulus_silver_960', 'v_fam_supercell_storm_960', 'v_fam_sea_ember_960'];
const FAM_IMG = ['v_fam_cumulus_gold_960', 'v_fam_cumulonimbus_dawn_960', 'v_fam_cirrus_alpine_960', 'v_fam_lenticular_moon_960', 'v_fam_mammatus_gold_960', 'v_fam_stratocumulus_silver_960', 'v_fam_supercell_storm_960', 'v_fam_sea_ember_960'];
const M = 64;
/** the eight family models: two rows of four on the platform (x, z) */
const FAM_POS: [number, number][] = [[-60, -56], [-20, -56], [20, -56], [60, -56], [-60, 14], [-20, 14], [20, 14], [60, 14]];
/** the family models lean a little toward the colour of their own render (the card above each one): a 45 % tint on the clay, in FAMS order */
const FAM_TINT: [number, number, number][] = [[1.0, 0.94, 0.82], [1.0, 0.8, 0.88], [0.78, 0.92, 1.12], [0.74, 0.8, 1.08], [1.1, 0.94, 0.7], [0.9, 0.95, 1.02], [0.76, 0.9, 0.86], [1.14, 0.8, 0.66]];
/** the picture panel of the lights and motion beats (16:9) */
const PANEL = { x: 1016, y: 210, w: 840, h: 473 };
/** the engine inputs the monitor's motion frames were rendered with (batch/cloudlab/assets/jobs_*.json), and the label under them */
const MOT = { wind: 24, shear: 2, lift: 1.2, swirl: 1.0 };
const MOT_TAG = 'ENGINE STILLS, 0.2 SECONDS APART';

interface St {
  heroA: number; heroBlk: number; heroDis: number; heroPush: number;
  eroGrow: number; scaGrow: number; mixCol: number; heat: number;
  fam: number[]; orbs: number[]; famAll: number;
  drift: [number, number]; swirl: number; wind: number;
  mon: { a: string; b: string; mix: number; pix: number; reveal: number; crop: number; bright: number; flash: number; rot: number; scan: number };
  monScale: number;
  heroB: number;
  stage: number;
  counter: number;
  /** the picture panel of the lights and motion beats (0..1) and the density view of stage 2 */
  panel: number; densK: number;
}

export default class CloudVideo extends VoxLook {
  st!: St;
  heroImg?: HTMLImageElement;
  tex: Record<string, THREE.Texture> = {};
  monSeq: [number, string][] = [];
  pxc = document.createElement('canvas');

  build() {
    this.take('This cloud', ['cloud', 'isnt', 'photo', 'almost', 'three', 'million', 'numbers', 'free', 'opensource', 'tool', 'called', ['cloudlab', 'cloud', 1], 'lab', 'draws', 'browser']);
    this.take('Eight kinds of cloud', ['eight', 'seven', 'seed', 'number']);
    this.take('Keep the seed', ['keep', ['seed2', 'seed'], 'change', ['lightA', 'light', 0], 'high', 'altitude', 'silver', 'lining', 'pastel', 'dawn', 'golden', 'hour', 'afterglow', 'storm', ['lightB', 'light', 1], 'moonlight', 'shape', 'stays', 'put']);
    this.take('So how do three million', [['three3', 'three'], ['million3', 'million'], ['numbers3', 'numbers'], 'become', 'stages']);
    this.take('One, scaffold', ['scaffold', ['seed4', 'seed'], 'drops', '225', 'ellipsoids', 'blends', 'coarse', ['grid4', 'grid']]);
    this.take('Two, erosion', ['erosion', 'noise', 'carves', ['three5', 'three'], ['million5', 'million'], 'cells', ['stores5', 'stores'], 'dense']);
    this.take('Three, light', [['three6', 'three'], ['light6', 'light'], 'smaller', ['grid6', 'grid'], 'stores', 'sun', 'reaches', 'spot']);
    this.take('Four, the ray march', ['four', 'ray', 'march', 'every', 'pixel', 'sends', ['ray7', 'ray', 1], 'through', ['volume7', 'volume'], 'adds', ['light7', 'light']]);
    this.take('Five, the finish', ['five', 'finish', ['light8', 'light'], 'shafts', 'bloom', 'grain', 'thats', 'picture']);
    this.take('It moves, too', ['moves', 'too', 'wind', 'shear', 'lift', 'swirl', 'bend', ['clouds9', 'clouds'], ['readme9', 'readme'], 'upfront', 'fluid', 'solver', 'warp']);
    this.take('Now the catch', ['catch', 'needs', 'webgl', ['two10', '2'], 'image', 'opaque', 'sky', 'included', 'background', ['layer10', 'layer'], ['readme10', 'readme'], 'realtime', 'frame', 'rate']);
    this.take('Open the live demo', ['open', 'demo', 'copy', 'engine', 'folder', 'serve', 'http', 'call', 'functions', ['build11', 'build'], 'step']);
    this.take("That's Cloud Lab", [['thats12', 'thats'], ['cloud12', 'cloud'], ['lab12', 'lab'], ['sky12', 'sky'], ['photo12', 'photo'], ['folder12', 'folder'], ['copy12', 'copy'], 'subscribe', ['tool12', 'tool'], 'day']);
    const T = (k: string, d = 0) => this.s(k, d);
    // the monitor's programme: [time, texture]; the swap happens behind a pixel mosaic
    this.monSeq = [
      [0, 'idle'], [T('free', -0.2), 'hero'],
      [T('high', 0), 'v_light_alpine_1280'], [T('silver', 0), 'v_light_silver_1280'], [T('pastel', 0), 'v_light_dawn_1280'], [T('golden', 0), 'v_light_gold_1280'],
      [T('afterglow', 0), 'v_light_ember_1280'], [T('storm', 0), 'v_light_storm_1280'], [T('moonlight', 0), 'v_light_moon_1280'], [T('stays', 0), 'v_light_gold_1280'],
      [this.ls(4) - 0.1, 'p5_ellipsoids_a1'], [T('blends', 0), 'p1_distance'], [this.ls(5) - 0.1, 'p6_voxels'], [T('carves', 0), 'p2_erosion'],
      [this.ls(6) - 0.1, 'p3_shadows'], [this.ls(7) - 0.1, 'p4_reveal'], [T('finish', 0), 'v_light_gold_1280'],
    ];
    this.capY = 1000;
  }

  /** the caption cards cut on phrases (word counts per card, one list per spoken line; [] = the chunker's own cut): never "CLOUD | LAB", "THREE | MILLION", "NO | FRAME RATE" */
  override capPlan(): number[][] {
    return [[5, 5, 5, 3, 5], [], [], [3, 5, 3], [2, 4, 2, 3, 4], [2, 4, 4, 3, 6], [2, 4, 3, 3], [4, 5, 3, 5], [], [3, 5, 3, 4, 3, 5], [3, 4, 4, 2, 4, 3, 5, 5], [4, 5, 4, 5, 3], [3, 6, 6, 7]];
  }
  /** the seven light names are on the picture panel already (big, in the card): the captions step out of the way while they are said */
  override capFade(t: number) {
    const a = this.s('high') - 0.3, b = this.s('moonlight') + 0.9;
    return 1 - clamp((t - a) / 0.25) * (1 - clamp((t - b) / 0.25));
  }

  /** one faint layer of pixel clouds far behind the diorama: the sky is never an empty gradient (less under storm light) */
  override skyClouds(t: number) {
    const [ra, rb, rk] = this.rigAt(t), amt = [0.45, 0.4, 0.45, 0.45, 0.4, 0.22, 0.3];
    return lerp(amt[ra]!, amt[rb]!, rk);
  }
  /** a light of its own: stars under the moon, two lightning flashes in the storm */
  override skyStars(t: number) {
    const [ra, rb, rk] = this.rigAt(t), amt = [0, 0, 0.1, 0, 0.15, 0, 1];
    return lerp(amt[ra]!, amt[rb]!, rk);
  }
  override flash(t: number) {
    const s0 = this.s('storm'), pk = (t0: number, a: number) => (t > t0 ? a * Math.pow(0.5, (t - t0) / 0.06) : 0);
    // two flashes in the lights beat, and one on each catch card as it thumps in
    return pk(s0 + 0.05, 1) + pk(s0 + 0.3, 0.7) + pk(this.s('catch', -0.08), 0.6) + pk(this.s('webgl') - 0.1, 0.4) + pk(this.s('opaque') - 0.15, 0.4) + pk(this.s('realtime') - 0.15, 0.5);
  }

  async load() {
    const loader = new THREE.TextureLoader();
    await Promise.all(TEXKEYS.map(async (k) => {
      const u = imgUrl(k);
      if (!u) return;
      const t = await loader.loadAsync(u);
      t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
      this.tex[k] = t;
    }));
    this.heroImg = this.tex['hero']?.image as HTMLImageElement | undefined;
    // the terminal of the "try it" beat is a canvas texture on the monitor's screen
    this.termCv.width = 1280; this.termCv.height = 720;
    const tt = new THREE.CanvasTexture(this.termCv); tt.colorSpace = THREE.SRGBColorSpace; tt.minFilter = THREE.LinearFilter; tt.magFilter = THREE.LinearFilter; tt.generateMipmaps = false;
    this.tex['term'] = tt;
    // occupancy of the eroded cloud (grid cells) for the ray and beam tests
    const v = this.vEro, [nx, ny, nz] = v.grid;
    this.occ = new Uint8Array(nx * ny * nz);
    for (let i = 0; i < v.n; i++) this.occ[(v.z[i]! * ny + v.y[i]!) * nx + v.x[i]!] = 1;
    // the range of the cloud's voxels along the erosion front's direction (world units)
    const dir = this.swDir, org = this.swOrg, off = this.meshEro.position;
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < this.mEro.voxels; i++) { const a = (this.mEro.cx[i]! + off.x - org.x) * dir.x + (this.mEro.cy[i]! + off.y - org.y) * dir.y + (this.mEro.cz[i]! + off.z - org.z) * dir.z; if (a < lo) lo = a; if (a > hi) hi = a; }
    this.swRange = [lo, hi];
  }
  termCv = document.createElement('canvas');
  /** the erosion front: its direction, origin (the cloud's centre) and the extent of the voxels along it */
  swDir = V3(1, 0.3, 0.25).normalize();
  swOrg = V3(-22, 28, 0);
  swRange: [number, number] = [-45, 45];
  occ!: Uint8Array;
  shadowT = NaN;
  /** distance along a world ray (origin o, unit direction d) to the first voxel of the eroded cloud, or `len` */
  rayHit(o: THREE.Vector3, d: THREE.Vector3, len: number): number {
    const off = this.meshEro.position, [nx, ny, nz] = this.vEro.grid;
    for (let r = 0; r < len; r += 0.9) {
      const gx = Math.floor(o.x + d.x * r - off.x + nx / 2), gy = Math.floor(o.y + d.y * r - off.y), gz = Math.floor(nz / 2 - (o.z + d.z * r - off.z));
      if (gx < 0 || gy < 0 || gz < 0 || gx >= nx || gy >= ny || gz >= nz) continue;
      if (this.occ[(gz * ny + gy) * nx + gx]) return r;
    }
    return len;
  }

  // ------------------------------------------------------------------ the light
  /** the drop of the music (14.845 s) = the middle of the first rig change: the hook's punch comes back here and the first rig's card lands big */
  dropT(): number { return this.s('high') + 0.115; }
  rigSched(): [number, number][] {
    // [time the new rig is fully "arrived", rig]; the change runs from 0.12 s before to 0.38 s after, so its midpoint is 0.13 s later. The word times are nudged so the midpoints
    // fall on the eighth-note grid of the music (132 bpm, downbeat 0.3 s): the first one is the drop
    return [
      [0, 3], [this.s('high'), 0], [this.s('silver', -0.09), 1], [this.s('pastel', -0.11), 2], [this.s('golden', 0.07), 3], [this.s('afterglow', -0.06), 4], [this.s('storm', 0.04), 5], [this.s('moonlight', 0.08), 6], [this.s('stays', -0.05), 3],
      [this.s('catch', -0.2), 5], [this.ls(11) - 0.2, 3],
    ];
  }
  rigAt(t: number): [number, number, number] {
    const sched = this.rigSched();
    let i = 0;
    for (let k = 1; k < sched.length; k++) if (t >= sched[k]![0] - 0.12) i = k;
    if (i === 0) return [3, 3, 0];
    const k = ease.inOutCubic(clamp((t - (sched[i]![0] - 0.12)) / 0.5));
    return [sched[i - 1]![1], sched[i]![1], k];
  }
  /** when the rig showing at t arrived (the middle of its change): the name's letters ease in from there */
  rigT(t: number): number {
    const sched = this.rigSched();
    let i = 0;
    for (let k = 1; k < sched.length; k++) if (t >= sched[k]![0] - 0.12) i = k;
    return sched[i]![0] + 0.13;
  }

  // ------------------------------------------------------------------ the camera
  /** the lights / motion framing: an orbit around the cloud that keeps it in the left half (the picture panel owns the right) */
  orbKey(t: number, deg: number, R = 108, dx = -6): CamKey {
    const a = (deg * Math.PI) / 180, cx = -22, cy = 27, off = 34;
    return { t, p: V3(cx + R * Math.sin(a), 42, R * Math.cos(a)), l: V3(cx + off * Math.cos(a) + dx, cy, -off * Math.sin(a)), f: 38, stop: false, roll: 0 };
  }
  override shots(): CamKey[] {
    const L = (i: number) => this.ls(i), s = (k: string, d = 0) => this.s(k, d), nm = s('numbers');
    const K = (t: number, p: [number, number, number], l: [number, number, number], f = 38, stop = false, roll = 0): CamKey => ({ t, p: V3(...p), l: V3(...l), f, stop, roll });
    return [
      // hook: the 3D is covered by the picture until the dissolve; the camera has already pushed in, so the voxel cloud lands at the picture's size
      K(0, [-22, 31, 66], [-22, 30.3, 0], 40.5, true),
      K(nm + 0.5, [-22, 31.3, 57.5], [-22, 30.3, 0], 40.5),
      K(nm + 1.5, [-22, 31.4, 57.5], [-22, 30.3, 0], 40.5, true),
      // the pull-back to the diorama (the families), drifting on toward the lights orbit
      K(L(1) + 0.7, [2, 78, 150], [0, 4, -20], 40),
      this.orbKey(s('keep') + 0.9, -10),
      this.orbKey(s('silver'), 0),
      this.orbKey(s('golden'), 8),
      this.orbKey(s('moonlight') - 0.3, 16),
      this.orbKey(this.le(2) + 0.3, 22, 108, -3),
      // the five stages
      K(L(3) + 1.5, [8, 46, 96], [1, 26, 0], 38),
      K(L(4) + 0.3, [-20, 38, 100], [-2, 26, 0], 38),
      K(L(5) + 0.3, [2, 40, 92], [2, 26, 0], 37),
      K(L(6) + 0.3, [-46, 34, 92], [-6, 26, 0], 38),
      K(L(7) + 0.4, [-63.8, 34.8, 84.9], [14, 24, -8], 40),
      K(L(8) + 0.2, [30, 36, 98], [16, 24, -2], 36),
      // "picture" covers the frame; the camera slips to the motion framing underneath
      this.orbKey(s('thats') + 0.6, -22),
      this.orbKey(s('swirl') + 1.0, -8),
      // the catch: the cards own the left 45 %, the storm-lit cloud sits in the right 55 % inside the margins (the camera is far enough back for its 80-unit width), a slow 6 % push
      K(L(10), [-50, 36, 126], [-54, 26, 0], 38, true),
      K(s('open') - 0.5, [-47, 36, 118], [-51, 26, 0], 38, true),
      // try it: the camera comes to the monitor, the terminal is on its screen, a slow push through the beat
      K(s('copy') + 0.3, [34, 23, 61], [34, 22, -6], 36, true),
      K(L(12) - 0.5, [34, 23, 58], [34, 22, -6], 35, true),
      K(L(12) + 2.6, [6, 44, 150], [10, 34, -4], 38),
      K(this.ctx.end, [-2, 48, 164], [8, 38, -4], 38),
    ];
  }

  // ------------------------------------------------------------------ the state of every frame
  prepare(t: number) {
    const s = (k: string, d = 0) => this.s(k, d), L = (i: number) => this.ls(i);
    const nm = s('numbers');
    // hero: pixelates and dissolves on "numbers"
    const heroA = t < nm + 1.6 ? 1 : 0;
    const steps = [[0, 1], [0.1, 4], [0.22, 8], [0.36, 16], [0.5, 32]] as const;
    let blk = 1; for (const [d, b] of steps) if (t >= nm + d) blk = b;
    const dis = clamp((t - (nm + 0.55)) / 1.0);
    const le2 = this.le(2), sweepEnd = s('cells') + 0.5;
    const eroGrow = keys(t, [[0, 0], [nm + 0.1, 0], [nm + 1.4, 1, ease.outCubic], [L(1), 1], [L(1) + 0.7, 0, ease.inCubic], [this.le(1) + 0.05, 0], [L(2) + 1.3, 1, ease.outCubic], [L(4) - 0.1, 1], [L(4) + 0.7, 0, ease.inCubic], [L(5), 0], [L(5) + 0.05, 1], [s('demo') + 0.2, 1], [s('copy'), 0, ease.inCubic], [L(12) + 0.1, 0], [L(12) + 1.0, 1, ease.outCubic]]);
    const scaGrow = keys(t, [[0, 0], [L(4) - 0.05, 0], [L(4) + 3.1, 1, ease.outCubic], [sweepEnd, 1], [sweepEnd + 0.01, 0]]);
    const mixCol = keys(t, [[0, 1], [s('blends'), 1], [s('blends') + 1.1, 0]]);
    const heat = keys(t, [[0, 0], [s('smaller') - 0.3, 0], [s('smaller') + 0.4, 1, ease.outCubic], [L(7) - 0.4, 1], [L(7) + 0.3, 0]]);
    const fam = FAMS.map((_, i) => keys(t, [[0, 0], [s('eight') + 0.18 * i, 0], [s('eight') + 0.18 * i + 0.8, 1, ease.outCubic], [this.le(1) - 0.2, 1], [this.le(1) + 0.2, 0, ease.inOutCubic]]));
    const orbs = RIGS.map((_, i) => keys(t, [[0, 0], [s('seven') + 0.14 * i, 0], [s('seven') + 0.14 * i + 0.5, 1, ease.outBack], [this.le(1) + 0.1, 1], [this.le(1) + 0.5, 0, ease.inCubic]]));
    // the four inputs, each one a visible motion of the voxel cloud within 0.3 s of its word: wind sways it, shear leans the top, lift bobs it, swirl turns it
    const upf = s('upfront');
    const ramp = (k: string, d = 0.6) => keys(t, [[0, 0], [s(k) - 0.1, 0], [s(k) + d, 1, ease.outCubic], [upf, 1], [upf + 1, 0]]);
    const wind = ramp('wind'), shear = ramp('shear'), bob = ramp('lift'), swirl = ramp('swirl', 1.2);
    // the picture panel (right half): the lights beat, then the motion beat
    const panelL = clamp((t - (s('keep') + 0.05)) / 0.5) * (1 - clamp((t - (le2 + 0.1)) / 0.4));
    const panelM = clamp((t - (s('moves') + 0.86)) / 0.04) * (1 - clamp((t - (upf - 0.35)) / 0.4));
    // the monitor
    const mon = this.monState(t);
    const heroB = t < s('picture') ? 0 : 1;
    this.st = {
      heroA, heroBlk: blk, heroDis: dis, heroPush: 1 + 0.09 * clamp(t / (nm + 1.2)),
      eroGrow, scaGrow, mixCol, heat, fam, orbs, famAll: 1, drift: [shear, bob], swirl, wind,
      mon,
      monScale: keys(t, [[0, 0], [s('free') - 0.3, 0], [s('free') + 0.25, 1, ease.outBack], [L(1) + 0.1, 1], [L(1) + 0.6, 0, ease.inCubic], [le2 + 0.1, 0], [le2 + 0.7, 1, ease.outBack], [s('thats') + 0.5, 1], [s('thats') + 0.6, 0], [s('open') - 0.4, 0], [s('open') + 0.2, 1, ease.outBack]]),
      heroB,
      stage: t < L(4) ? 0 : t < L(5) ? 1 : t < L(6) ? 2 : t < L(7) ? 3 : t < L(8) ? 4 : t < L(9) ? 5 : 0,
      counter: 0,
      panel: Math.max(panelL, panelM),
      densK: keys(t, [[0, 0], [s('dense') - 0.1, 0], [s('dense') + 0.4, 1, ease.outCubic], [s('dense') + 1.8, 1], [s('dense') + 2.6, 0, ease.inOutCubic]]),
    };
    const st = this.st;
    st.counter = Math.round(2867200 * ease.inOutQuad(clamp((t - 0.08) / (s('million') + 0.1 - 0.08))));
    // stage 2 counts up from the scaffold's cells to the density volume's, landing on "cells"
    if (t >= L(5) - 0.1 && t < L(7)) st.counter = Math.round(lerp(1003520, 2867200, ease.outCubic(clamp((t - s('noise')) / (s('cells') - s('noise') + 0.2)))));
  }

  /** what the monitor shows at time t: a texture programme with pixel-mosaic swaps, the mosaic ray-march reveal, the motion frames */
  monState(t: number) {
    const s = (k: string, d = 0) => this.s(k, d), L = (i: number) => this.ls(i);
    let i = 0; for (let k = 0; k < this.monSeq.length; k++) if (t >= this.monSeq[k]![0]) i = k;
    let a = this.monSeq[i]![1], b = a, mix = 0;
    const nxt = this.monSeq[i + 1];
    let pix = 1;
    const dn = nxt ? nxt[0] - t : 9, dp = t - this.monSeq[i]![0];
    if (dn < 0.2) pix = Math.max(pix, 1 + 47 * Math.pow(1 - dn / 0.2, 2));
    if (dp < 0.26 && i > 0) pix = Math.max(pix, 1 + 47 * Math.pow(1 - dp / 0.26, 2));
    let reveal = t < s('free') - 0.4 ? 0 : clamp((t - (s('free') - 0.35)) / 1.1);
    let rot = -0.2, flash = 0, crop = 1;
    // stage 1: the ellipsoid rings assemble (the project's own pass 5, two frames cross-faded)
    if (t >= L(4) && t < s('blends')) { a = 'p5_ellipsoids_a05'; b = 'p5_ellipsoids_a1'; mix = ease.inOutCubic(clamp((t - L(4) - 0.5) / 3.2)); pix = i > 0 && t - L(4) < 0.3 ? pix : 1; }
    // stage 4: the monitor turns toward the cloud and becomes the pixel grid the rays go through: 16 x 9 blocks arrive in random order
    const r0 = s('every') - 0.5, r1 = s('adds') + 0.9;
    rot = keys(t, [[0, -0.2], [L(7) - 0.2, -0.2], [L(7) + 0.7, -1.05, ease.inOutCubic], [s('light8'), -1.05], [s('thats') - 0.4, -0.3, ease.inOutCubic], [s('thats') + 0.5, -0.3], [s('open') - 0.4, 0]]);
    if (t >= r0 && t < s('thats')) {
      a = b = 'v_light_gold_1280'; mix = 0; reveal = clamp((t - (s('every') + 0.1)) / (r1 - s('every') - 0.1));
      pix = 60;
      const steps: [number, number][] = [[s('finish', -0.05), 30], [s('light8'), 15], [s('shafts'), 8], [s('bloom'), 4], [s('grain'), 2], [s('thats') - 0.3, 1]];
      for (const [tt, p] of steps) if (t >= tt) pix = p;
      if (t >= s('finish') - 0.05) reveal = 1;
      if (t >= s('grain') && t < s('thats')) flash = 0.08;
    }
    if (t >= s('thats') && t < s('moves') + 0.9) { a = b = 'v_light_gold_1280'; pix = 1; reveal = 1; }
    // the motion beat: the engine's own frames, played through (the monitor is hidden, the picture panel shows them)
    const m0 = s('moves') + 0.9, m1 = s('upfront');
    if (t >= m0 && t < m1) {
      const u = clamp((t - m0) / (m1 - m0)) * (MV.length - 1), k = Math.min(MV.length - 2, Math.floor(u));
      a = MV[k]!; b = MV[k + 1]!; mix = u - k; pix = 1; reveal = 1;
    }
    // try it: the terminal is the monitor's picture (drawn into a canvas texture); the end: the real cloud again
    let scan = 0.035;
    if (t >= s('open') - 0.4 && t < this.ls(12) + 0.3) { a = b = 'term'; mix = 0; pix = 1; reveal = 1; scan = 0; }
    else if (t >= this.ls(12) + 0.3) {
      a = b = 'hero'; mix = 0; reveal = 1;
      const dp2 = t - (this.ls(12) + 0.3);
      pix = dp2 < 0.26 ? 1 + 47 * Math.pow(1 - dp2 / 0.26, 2) : 1;
    }
    // the terminal's screen glows for a moment as each line of the README's code pops in, and flares as each command is entered (the enter key: +0.40, decaying in 0.09 s)
    let glow = 0, enter = 0;
    if (a === 'term') for (const tt of [s('call') - 0.1, s('call') + 0.02, s('call') + 0.25, s('call') + 0.55, s('functions') - 0.05, s('functions') + 0.3]) if (t > tt) glow = Math.max(glow, Math.pow(0.5, (t - tt) / 0.07));
    if (a === 'term') for (const tt of [s('folder') + 0.3, s('http') + 0.5]) if (t > tt) enter = Math.max(enter, Math.pow(0.5, (t - tt) / 0.09));
    return { a, b, mix, pix, reveal, crop, bright: 1.15 + 0.15 * glow + 0.4 * enter, flash, rot, scan };
  }

  // ------------------------------------------------------------------ 3D
  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, st = this.st, rs = this.rs;
    this.setCam(t);
    this.lightMats(rs, 0.0018);
    const E = this.meshEro.material as THREE.ShaderMaterial, S = this.meshSca.material as THREE.ShaderMaterial;
    E.uniforms.uGrow!.value = st.eroGrow; this.meshEro.visible = st.eroGrow > 0.002;
    S.uniforms.uGrow!.value = st.scaGrow; this.meshSca.visible = st.scaGrow > 0.002;
    S.uniforms.uMixCol!.value = st.mixCol; E.uniforms.uHeat!.value = st.heat;
    // the four inputs move the cloud: shear leans the top, wind sways it, lift raises and bobs it, swirl turns it
    for (const m of [E, S]) { m.uniforms.uTime!.value = t; (m.uniforms.uDrift!.value as THREE.Vector3).set(st.drift[0] * 10, 0.22 + st.drift[1] * 1.2, st.wind * 5); }
    const sw = st.swirl * 0.5 * Math.sin(t * 0.9), lift = st.drift[1] * 3 * (0.5 + 0.5 * Math.sin(t * 1.2));
    // the catch: the storm-lit cloud turns slowly on its base, so the ten seconds of cards are not a still life
    const cat = 0.07 * Math.sin(0.5 * (t - this.s('catch'))) * clamp((t - (this.s('catch') - 0.2)) / 0.6) * (1 - clamp((t - (this.s('open') - 0.5)) / 0.6));
    for (const m of [this.meshEro, this.meshSca]) { m.rotation.y = sw + cat; m.position.y = this.cloudBase.y + lift; }
    // the erosion front (stage 2): the coarse blocks are carved into the fine voxels along a travelling edge
    const e0 = this.s('erosion') + 0.2, e1 = this.s('cells') + 0.4, swOn = t >= this.ls(5) - 0.2 && t < e1 + 0.4;
    const front = lerp(this.swRange[0] - 4, this.swRange[1] + 4, ease.inOutCubic(clamp((t - e0) / (e1 - e0))));
    for (const [m, mode] of [[E, 1], [S, 2]] as const) {
      const u = m.uniforms; u.uSweep!.value = swOn ? mode : 0; u.uSwFront!.value = front; u.uSwW!.value = 4;
      (u.uSwOrg!.value as THREE.Vector3).copy(this.swOrg); (u.uSwDir!.value as THREE.Vector3).copy(this.swDir);
      u.uDensK!.value = mode === 1 ? st.densK : 0;
      u.uFlash!.value = this.flash(t) * 0.45;
    }
    // family models: two rows of four on the platform; on the way out they shrink as whole models (no voxel collapse), the cards having gone first
    const famExit = t > this.le(1) - 0.3;
    this.fam.forEach((f, i) => {
      const g = st.fam[i]!;
      f.mesh.visible = g > 0.002;
      f.mesh.scale.setScalar(f.scale * (famExit ? Math.max(0.001, g) : 1));
      f.mesh.position.set(FAM_POS[i]![0], 0, FAM_POS[i]![1]);
      const u = (f.mesh.material as THREE.ShaderMaterial).uniforms; u.uGrow!.value = famExit ? 1 : g; u.uTime!.value = t;
      (u.uTint!.value as THREE.Vector3).set(...FAM_TINT[i]!); u.uTintK!.value = 0.45;
    });
    // the shadow of whichever cloud is showing: painted once per frame time (the sub-frames of a frame share it)
    const tc = Math.round(t * 30) / 30;
    if (tc !== this.shadowT) {
      this.shadowT = tc;
      const keep = this.st; this.prepare(tc); const sc = this.st; this.st = keep;
      const [ra, rb, rk] = this.rigAt(tc), rsc = rigState(ra, rb, rk);
      const grow = Math.max(sc.eroGrow, sc.scaGrow), useSca = sc.scaGrow > sc.eroGrow;
      this.paintShadow(rsc, useSca ? this.mSca : this.mEro, useSca ? this.meshSca : this.meshEro, grow, useSca ? 80 / 56 : 1, 0.7, clamp(grow * 3));
    }
    // the monitor
    const mon = this.monitor, mm = st.mon;
    if (mm.a === 'term' || mm.b === 'term') { this.drawTerm(t); this.tex['term']!.needsUpdate = true; }
    mon.mat.uniforms.uA!.value = this.tex[mm.a] ?? mon.blank; mon.mat.uniforms.uB!.value = this.tex[mm.b] ?? mon.blank;
    mon.mat.uniforms.uMix!.value = mm.mix; mon.mat.uniforms.uPix!.value = mm.pix; mon.mat.uniforms.uReveal!.value = mm.reveal; mon.mat.uniforms.uCrop!.value = mm.crop;
    mon.mat.uniforms.uBright!.value = mm.bright; mon.mat.uniforms.uTime!.value = t; mon.mat.uniforms.uFlash!.value = mm.flash; mon.mat.uniforms.uScan!.value = mm.scan;
    mon.group.rotation.y = mm.rot;
    mon.group.scale.setScalar(Math.max(0.001, st.monScale)); mon.group.visible = st.monScale > 0.01;
    this.placeProps(st.monScale, st.fam, rs.lit);
    this.lb3.clear();
    this.fx3d(t);
    // the target is reused: its depth buffer still holds the previous render
    this.ctx.renderer.setRenderTarget(out); this.ctx.renderer.clearDepth();
    if (!this.covered(t)) {
      this.render3d(this.three, this.cam, out);
      if (this.lb3.count) this.lb3.render(this.ctx.renderer, out, this.cam);
    }
  }

  /** true while a real picture fills the whole frame (nothing of the 3D is visible: skip it) */
  covered(t: number) {
    const nm = this.s('numbers');
    if (t < nm + 0.5) return true;
    if (t > this.s('thats') + 0.12 && t < this.s('moves') - 0.05) return true;
    if (t > this.ctx.end - 1.3) return true;
    return false;
  }
  /** 3D line work: the volume's box, the sun beams of stage 3, the rays of stage 4 */
  fx3d(t: number) {
    const L = (i: number) => this.ls(i), s = (k: string, d = 0) => this.s(k, d), lb = this.lb3, rs = this.rs, off = this.meshEro.position;
    const mint = lin('#6EE7D8', 2.2), butter = lin('#FFD166', 2.6), coral = lin('#FF7B54', 2.4);
    // the volume box around the cloud (stages 1-3)
    const boxA = clamp((t - (L(4) - 0.3)) / 0.5) * (1 - clamp((t - (L(7) + 0.1)) / 0.5));
    if (boxA > 0.01) {
      const a = V3(off.x - 40, off.y, off.z - 40), b = V3(off.x + 40, off.y + 56, off.z + 40);
      const pulse = t > this.s('cells') ? Math.pow(0.5, (t - this.s('cells')) / 0.18) : 0;
      this.wireBox(a, b, mint as [number, number, number], (0.65 + 0.9 * pulse) * boxA, 1.8 + 1.6 * pulse);
    }
    // stage 3: the sun's rays cross the volume and stop where the cloud is dense
    const bA = clamp((t - (s('smaller') - 0.2)) / 0.5) * (1 - clamp((t - (L(7) + 0.1)) / 0.4));
    if (bA > 0.01) {
      const d = rs.sun.clone().negate(), up = Math.abs(d.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0);
      const u = new THREE.Vector3().crossVectors(d, up).normalize(), v = new THREE.Vector3().crossVectors(d, u).normalize();
      const C = V3(off.x, off.y + 28, off.z);
      const N = 9;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const a = (i / (N - 1) - 0.5) * 78, b = (j / (N - 1) - 0.5) * 60;
        const o = C.clone().addScaledVector(d, -78).addScaledVector(u, a).addScaledVector(v, b);
        const len = this.rayHit(o, d, 170);
        const k = (i * 9 + j);
        // three dashes travel along each beam
        for (let q = 0; q < 3; q++) {
          const p0 = ((t * 34 + k * 7.3 + q * 55) % 170), p1 = Math.min(p0 + 16, len);
          if (p0 >= len) continue;
          const A = o.clone().addScaledVector(d, p0), B = o.clone().addScaledVector(d, p1);
          lb.seg(A.x, A.y, A.z, B.x, B.y, B.z, 1.8, butter[0], butter[1], butter[2], 0.6 * bA * clamp(p0 / 12));
        }
        if (len < 170) { const P = o.clone().addScaledVector(d, len); lb.seg(P.x, P.y, P.z, P.x + d.x * 1.2, P.y + d.y * 1.2, P.z + d.z * 1.2, 3.5, coral[0], coral[1], coral[2], 0.7 * bA * (0.5 + 0.5 * Math.sin(t * 6 + k))); }
      }
    }
    // stage 4: one ray per block of the screen, from an eye behind the monitor, through the screen, into the cloud
    const rA = clamp((t - (L(7) + 0.4)) / 0.5) * (1 - clamp((t - (s('thats') - 0.1)) / 0.3));
    if (rA > 0.01) {
      const mon = this.monitor, st = this.st.mon;
      mon.group.updateMatrixWorld(true);
      const C = mon.screen.getWorldPosition(new THREE.Vector3()), n = V3(0, 0, 1).applyQuaternion(mon.group.getWorldQuaternion(new THREE.Quaternion())).normalize();
      const E = C.clone().addScaledVector(n, -26);
      const cols = 16, rows = 9;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const lx = ((i + 0.5) / cols - 0.5) * MON_W, ly = ((j + 0.5) / rows - 0.5) * MON_H;
        const P = mon.screen.localToWorld(V3(lx, -ly, 0.2));
        const d = P.clone().sub(E).normalize();
        const hit = this.rayHit(P, d, 150);
        // the block has "arrived" when its random number is below the reveal; once the finish starts the rays recede
        const h = (i * 0.7548776662 + (rows - 1 - j) * 0.569840291) % 1, arrived = st.reveal >= 0.999 ? 1 : (h < st.reveal ? 1 : 0), fresh = arrived && Math.abs(h - st.reveal) < 0.07 ? 1 : 0;
        const a = (0.16 + 0.45 * arrived + 0.5 * fresh) * rA * (1 - 0.4 * clamp((t - s('finish')) / 0.6));
        lb.seg(E.x, E.y, E.z, P.x, P.y, P.z, 1.7, butter[0] * 0.5, butter[1] * 0.5, butter[2] * 0.5, 0.18 * rA);
        const Q = P.clone().addScaledVector(d, hit);
        lb.seg(P.x, P.y, P.z, Q.x, Q.y, Q.z, 1.8 + 1.2 * fresh, mint[0], mint[1], mint[2], a);
        if (hit < 150 && arrived) lb.seg(Q.x, Q.y, Q.z, Q.x + d.x, Q.y + d.y, Q.z + d.z, 3.2, butter[0], butter[1], butter[2], 0.8 * rA);
      }
    }
  }

  // ------------------------------------------------------------------ 2D
  proj(v: THREE.Vector3) { const p = v.clone().project(this.cam); return { x: (p.x * 0.5 + 0.5) * W, y: (-p.y * 0.5 + 0.5) * H, z: p.z }; }

  override top(c: C, f: Frame) {
    const t = f.t;
    this.hero(c, t);
    this.hero2(c, t);
    this.heroEnd(c, t);
    this.sparkles(c, t);
    this.hudHook(c, t);
    this.hudTitle(c, t);
    this.hudFamilies(c, t);
    this.hudPanel(c, t);
    this.hudLights(c, t);
    this.hudStages(c, t);
    this.hudNumerals(c, t);
    this.hudMoves(c, t);
    this.hudCatch(c, t);
    this.hudTry(c, t);
    this.captions(c, t);
    this.tags(c, t);
    const s = (k: string) => this.s(k);
    subscribe(c, t, s('subscribe') - 0.1, Math.min(s('subscribe') + 3.3, this.ctx.end - 2.45), { x: W - M - 258, y: 882, s: 0.6, dark: true });
    // the channel's small mid-video reminder: top-left, the one quiet corner after the picture has landed and the four sliders have settled (the bell chime falls in the pause after "clouds.")
    const m0 = s('swirl') - 0.3;
    subscribe(c, t, m0, m0 + 2.5, { x: M + 181, y: 100, s: 0.42, dark: true });
  }

  /** a few pixel sparkles drifting up: the air is never still */
  sparkles(c: C, t: number) {
    // none over a real picture (the growing / shrinking full-frame render) or on the terminal; they ramp out and in (0.2 s) around those, and come back with the outro
    const gaps: [number, number][] = [[this.s('thats') - 0.25, this.s('moves') + 0.9], [this.s('open') - 0.4, this.ls(12) + 0.3]];
    let sa = clamp((t - (this.s('numbers') + 1.0)) / 0.4) * (1 - clamp((t - (this.ctx.end - 2.4)) / 0.3));
    for (const [g0, g1] of gaps) { if (t >= g1) sa *= clamp((t - g1) / 0.25); else if (t > g0 - 0.2) sa *= 1 - clamp((t - (g0 - 0.2)) / 0.2); }
    if (sa <= 0.01 || this.covered(t)) return;
    c.save();
    const cols = [BUTTER, MINT, BONE, CORAL];
    for (let i = 0; i < 46; i++) {
      const sp = 14 + 22 * hash(i, 1), x = (hash(i, 2) * W + t * (6 + 10 * hash(i, 3))) % W, y = (H + 40 - ((hash(i, 4) * H + t * sp) % (H + 80)));
      const tw = 0.5 + 0.5 * Math.sin(t * (1.5 + 2 * hash(i, 5)) + i), sz = 3 + Math.floor(hash(i, 6) * 3) * 2;
      c.globalAlpha = (0.18 + 0.4 * tw * hash(i, 7)) * sa;
      c.fillStyle = cols[i % 4]!;
      c.fillRect(Math.round(x), Math.round(y), sz, sz);
    }
    c.restore();
  }

  /** the monitor's screen in the frame (projected corners, current scale and pose) */
  monRect() {
    const mon = this.monitor, cc = mon.screen.getWorldPosition(new THREE.Vector3());
    const hw = (MON_W / 2) * mon.group.scale.x, hh = (MON_H / 2) * mon.group.scale.x, q = mon.group.getWorldQuaternion(new THREE.Quaternion());
    const rgt = V3(1, 0, 0).applyQuaternion(q), up = V3(0, 1, 0);
    const P = [-1, 1].map((sy) => [-1, 1].map((sx) => this.proj(cc.clone().addScaledVector(rgt, sx * hw).addScaledVector(up, sy * hh)))).flat();
    const x0 = Math.min(...P.map((p) => p.x)), x1 = Math.max(...P.map((p) => p.x)), y0 = Math.min(...P.map((p) => p.y)), y1 = Math.max(...P.map((p) => p.y));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** "that's the picture": the real render grows out of the monitor to fill the frame, holds for a second, then shrinks into the picture panel on "It moves, too" */
  hero2(c: C, t: number) {
    const img = this.heroImg, s = (k: string) => this.s(k);
    const g0 = s('thats') - 0.25, g1 = s('thats') + 0.05, h0 = s('moves') - 0.1, h1 = s('moves') + 0.9;
    if (!img || t < g0 || t > h1) return;
    const grow = t < h0, k = grow ? ease.inOutCubic(clamp((t - g0) / (g1 - g0))) : 1 - ease.inOutCubic(clamp((t - h0) / (h1 - h0)));
    const from = grow ? this.monRect() : PANEL;
    // the picture lands on "that's" and holds for just over a second, pushing in 2.5% so it is never dead; the shrink starts from the pushed frame
    const push = 0.025 * ease.inOutQuad(clamp((t - g1) / (h0 - g1)));
    // the landing is drawn 2 px oversize so no hairline of the diorama shows at the picture's edges
    const full = { x: (-push * W) / 2 - 2, y: (-push * H) / 2 - 2, w: W * (1 + push) + 4, h: H * (1 + push) + 4 };
    const rx = lerp(from.x, full.x, k), ry = lerp(from.y, full.y, k), rw = lerp(from.w, full.w, k), rh = lerp(from.h, full.h, k);
    c.save();
    // a picture frame around it while it is small; the shrink lands on the panel's own frame
    if (k < 0.97) { c.globalAlpha = 1 - k; pxPanel(c, rx - 10, ry - 10, rw + 20, rh + 20, { fill: INK, line: grow ? BUTTER : MINT, g: 6 }); c.globalAlpha = 1; }
    c.drawImage(img, rx, ry, rw, rh);
    // the landing: a flash
    const fl = grow && t > g1 - 0.03 ? Math.pow(0.5, Math.max(0, t - (g1 - 0.03)) / 0.09) : 0;
    if (fl > 0.02) { c.globalAlpha = 0.35 * fl; c.fillStyle = '#FFF4E6'; c.fillRect(0, 0, W, H); }
    c.restore();
  }

  /** the last picture is the first one: the real cloud grows out of the monitor, fills the frame and holds, clean (the bookend of the hook) */
  heroEnd(c: C, t: number) {
    // title, pill, tags and captions are gone by end-2.1: the picture grows out of a clean diorama and holds for the last 1.3 s
    const img = this.heroImg, end = this.ctx.end, t0 = end - 1.95;
    if (!img || t < t0) return;
    const k = ease.inOutCubic(clamp((t - t0) / 0.65)), from = this.monRect();
    // a slow settle through the hold (1.5% -> 0): the picture is never frozen and the very last frame is exactly the first one
    const push = 0.015 * (1 - ease.inOutQuad(clamp((t - (t0 + 0.4)) / (end - (t0 + 0.4)))));
    const full = { x: (-push * W) / 2, y: (-push * H) / 2, w: W * (1 + push), h: H * (1 + push) };
    const rx = lerp(from.x, full.x, k), ry = lerp(from.y, full.y, k), rw = lerp(from.w, full.w, k), rh = lerp(from.h, full.h, k);
    c.save(); c.globalAlpha = clamp((t - t0) / 0.15);
    c.drawImage(img, rx, ry, rw, rh);
    c.restore();
  }

  /** five tabs, the stage readouts, the project's own pass label under the monitor */
  hudStages(c: C, t: number) {
    const L = (i: number) => this.ls(i), s = (k: string) => this.s(k);
    const t0 = s('stages') - 0.35, t1 = s('thats') - 0.3;
    if (t < t0 || t > t1 + 0.2) return;
    // the HUD is gone before the picture slams in (it lands at thats+0.05): eased out over 0.2 s
    const out = 1 - ease.inCubic(clamp((t - t1) / 0.2));
    const names = ['SCAFFOLD', 'EROSION', 'LIGHT', 'RAY MARCH', 'FINISH'], st = this.st.stage;
    const gap = 10, cw = (W - 2 * M - gap * 4) / 5;
    c.save(); c.globalAlpha = out;
    names.forEach((n, i) => {
      const k = ease.outBack(clamp((t - t0 - i * 0.11) / 0.3));
      if (k <= 0) return;
      const x = M + i * (cw + gap), y = 56, active = st === i + 1, done = st > i + 1 && st !== 0;
      c.save(); c.translate(x + cw / 2, y + 42); c.scale(0.82 + 0.18 * k, 0.82 + 0.18 * k); c.translate(-(x + cw / 2), -(y + 42)); c.globalAlpha *= clamp(k * 2) * (done ? 0.55 : 1);
      pxPanel(c, x, y, cw, 84, { fill: active ? BUTTER : done ? 'rgba(110,231,216,0.2)' : 'rgba(36,27,58,0.88)', line: active ? BONE : done ? MINT : GRAPH });
      const ink = active ? INK : done ? MINT : ASH;
      pxText(c, String(i + 1), x + 24, y + 22, 6, ink);
      pxText(c, n, x + 24 + 6 * 6 + 14, y + 29, 4, ink, {
        tracking: 1,
        // the active tab's name types its letters in when its stage begins
        per: active ? (j) => { const kk = clamp((t - L(4 + i) - j * 0.025) / 0.18); return { dy: (1 - ease.outBack(kk)) * -1.2, a: clamp(kk * 3) }; } : undefined,
      });
      if (done) pxText(c, '✓', x + cw - 40, y + 22, 5, MINT);
      c.restore();
    });
    // the readout of the stage
    const A = 'rgba(36,27,58,0.9)';
    // the stage readouts sit in one strip under the tabs, right to left
    type RO = { label: string; value: string; cell: number; col: string; sub?: string; a?: number; punch?: number };
    const strip = (items: RO[]) => {
      let x = W - M;
      const swap = 1 - this.numeralHide(t);
      for (const it of [...items].reverse()) {
        const r = readout(c, it.label, it.value, x, 168, { cell: it.cell, align: 'right', col: it.col, sub: it.sub, a: (it.a ?? 1) * swap, punch: it.punch, fill: A });
        x -= r.w + 14;
      }
    };
    if (st === 1) {
      const n = Math.round(225 * ease.outCubic(clamp((t - L(4) - 0.2) / (s('225') + 0.5 - L(4) - 0.2))));
      strip([{ label: 'ELLIPSOIDS · CUMULUS · SEED 18', value: String(n), cell: 6, col: CORAL }, { label: 'DISTANCE FIELD GRID', value: '112 × 80 × 112', cell: 6, col: BONE }]);
    } else if (st === 2) {
      const items: RO[] = [{ label: 'DENSITY VOLUME', value: '160 × 112 × 160', cell: 6, col: BONE }];
      if (t >= s('noise') - 0.1) items.push({ label: 'CELLS', value: thousands(this.st.counter), cell: 6, col: BUTTER });
      strip(items);
    } else if (st === 3) {
      strip([{ label: 'LIGHT CACHE', value: '96 × 72 × 96', cell: 6, col: BUTTER }, { label: 'CELLS', value: '663,552', cell: 6, col: BONE }]);
    } else if (st === 4) {
      strip([{ label: 'RAY GRID (ILLUSTRATION)', value: '16 × 9 = 144', cell: 6, col: MINT, sub: 'REAL FRAME: ONE PER PIXEL' }]);
    } else if (st === 5) {
      const items: [string, number][] = [['LIGHT SHAFTS', s('shafts')], ['BLOOM', s('bloom')], ['GRAIN', s('grain')]];
      const live: RO[] = [];
      items.forEach(([l, t1], i) => {
        const k = ease.outBack(clamp((t - t1 + 0.1) / 0.3));
        if (k > 0) live.push({ label: 'FINISH', value: l, cell: 5, col: i === 0 ? BUTTER : i === 1 ? CORAL : MINT, a: clamp(k * 2), punch: 0.86 + 0.14 * k });
      });
      strip(live);
    }
    // colour keys for the two false-colour views (the same ramps as the shader): the density mask, then the sun reaching each cell
    const key = (lab: [string, string], stops: string[], ka: number) => {
      if (ka <= 0.01) return;
      c.save(); c.globalAlpha *= ka;
      const w = 240, x = M, y = 160, g = c.createLinearGradient(x, 0, x + w, 0);
      stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
      pxPanel(c, x - 10, y - 10, w + 20, 70, { fill: 'rgba(36,27,58,0.9)', line: GRAPH, g: 4 });
      c.fillStyle = g; c.fillRect(x, y, w, 16);
      pxText(c, lab[0], x, y + 26, 4, ASH, { tracking: 1 });
      pxText(c, lab[1], x + w, y + 26, 4, ASH, { align: 'right', tracking: 1 });
      c.restore();
    };
    key(['THIN', 'DENSE'], ['#38339E', '#EB6185', '#FFD161'], ease.outCubic(clamp((t - (s('dense') - 0.1)) / 0.3)) * (1 - clamp((t - (s('dense') + 2.2)) / 0.4)));
    key(['SHADE', 'SUN'], ['#0D0824', '#9E1F66', '#FF6B33', '#FFEB8C'], ease.outCubic(clamp((t - (s('smaller') - 0.1)) / 0.3)) * (1 - clamp((t - (L(7) - 0.3)) / 0.3)));
    c.restore();
    // the engine's own pass label (the studio panel's names, examples/experiences.mjs)
    const lab: [number, string][] = [
      [L(4), 'PASS 5 · SEED GEOMETRY'], [s('blends'), 'PASS 1 · SMOOTH UNION'], [L(5), 'PASS 6 · DENSITY SAMPLES'],
      [s('carves'), 'PASS 2 · VOLUME SECTION'], [L(6), 'PASS 3 · SUN TRANSMITTANCE'], [L(7), 'PASS 4 · LEFT: DIRECT LIGHT ONLY'],
    ];
    let cur = -1; lab.forEach((l, i) => { if (t >= l[0] - 0.1) cur = i; });
    if (cur >= 0 && t < s('every') - 0.4) {
      const [t00, name] = lab[cur]!;
      const k = clamp((t - t00 + 0.1) / 0.25) * (1 - clamp((t - (s('every') - 0.6)) / 0.2));
      c.save(); c.globalAlpha = k * out;
      pxTag(c, `ENGINE ${name}`, W - M, 892, { align: 'right', col: BUTTER });
      c.restore();
    }
  }

  /** hero numerals: the number being said pops big for about a second (stages 1 to 4) in the place of the small readouts, then those come back: [time, value, label, colour, cell, sub] */
  numerals(): [number, string, string, string, number, string?][] {
    const s = (k: string) => this.s(k);
    return [
      [s('225') - 0.05, '225', 'ELLIPSOIDS', CORAL, 14, 'CUMULUS · SEED 18'], [s('cells') - 0.1, '2,867,200', 'DENSITY CELLS', BUTTER, 14],
      [s('smaller') + 0.15, '96 × 72 × 96', 'LIGHT CACHE', BONE, 11], [s('pixel') - 0.05, '16 × 9 = 144', 'RAYS (ILLUSTRATION)', MINT, 11, 'REAL FRAME: ONE PER PIXEL'],
    ];
  }
  /** 0..1: how much of the small stage readouts a hero numeral replaces right now (they swap, never stack) */
  numeralHide(t: number) {
    let h = 0;
    for (const [t0] of this.numerals()) { const u = t - t0; h = Math.max(h, clamp(u / 0.08) * (1 - clamp((u - 1.1) / 0.1))); }
    return h;
  }
  hudNumerals(c: C, t: number) {
    this.numerals().forEach(([t0, v, label, col, cell, sub], i) => {
      const u = t - t0;
      if (u < 0 || u > 1.25) return;
      const k = ease.outBack(clamp(u / 0.3)), out = 1 - clamp((u - 0.95) / 0.2);
      // top right, where the small readouts sit (over sky, clear of the carving cloud); the ray-march one top left, clear of the monitor and its rays
      readout(c, label, v, i === 3 ? M : W - M, 168, {
        cell, lcell: 4, align: i === 3 ? 'left' : 'right', col, sub, a: clamp(k * 2) * out, punch: 0.8 + 0.2 * k, fill: 'rgba(36,27,58,0.92)',
        // the digits arrive one after another (a roll, not a block)
        per: (j) => { const kk = clamp((u - 0.03 * j - 0.02) / 0.22); return { dy: (1 - ease.outBack(kk)) * -0.9, a: clamp(kk * 3), s: 0.7 + 0.3 * ease.outBack(kk) }; },
      });
    });
  }

  /** wind / shear / lift / swirl sliders under the picture panel (the README's ranges, the values the engine frames were rendered with) and the "no fluid solver" card */
  hudMoves(c: C, t: number) {
    const s = (k: string) => this.s(k);
    // the sliders arrive once the shrinking picture has landed in the panel
    const t0 = s('moves') + 0.85, t1 = this.le(9) + 0.3;
    if (t < t0 || t > t1) return;
    const a = clamp((t - t0) / 0.25) * (1 - clamp((t - (t1 - 0.4)) / 0.4));
    c.save(); c.globalAlpha = a;
    const rows: [string, [string, string], number, number, number, number][] = [
      ['WIND', ['0', '24'], s('wind'), 0, 24, MOT.wind], ['SHEAR', ['-2', '2'], s('shear'), -2, 2, MOT.shear], ['LIFT', ['0', '2'], s('lift'), 0, 2, MOT.lift], ['SWIRL', ['0', '2'], s('swirl'), 0, 2, MOT.swirl],
    ];
    const P = PANEL, y0 = P.y + P.h + 16, colW = 184, gap = 34;
    pxPanel(c, P.x - 10, y0, P.w + 20, 150, { fill: 'rgba(36,27,58,0.92)', line: GRAPH });
    pxText(c, 'ILLUSTRATION: UI MOCK-UP · REAL SETTINGS', P.x + 6, y0 + 10, 3, BUTTER, { tracking: 1 });
    // each slider breathes with the motion of the voxel cloud it drives (the same phases as mid())
    const phase = [Math.sin(t * 0.7), 0, 0.5 + 0.5 * Math.sin(t * 1.2), Math.sin(t * 0.9)];
    rows.forEach(([n, rg, tt, lo, hi, val], i) => {
      const x = P.x + 6 + i * (colW + gap), k = ease.outCubic(clamp((t - tt + 0.1) / 0.5)), on = t >= tt - 0.1, v = (val - lo) / (hi - lo), r = x + colW - 6, w = colW - 6;
      const live = on ? phase[i]! : 0;
      pxText(c, n, x, y0 + 38, 5, on ? BONE : ASH, { tracking: 1 });
      c.fillStyle = 'rgba(255,244,230,0.18)'; c.fillRect(x, y0 + 84, w, 12);
      c.fillStyle = on ? [CORAL, MINT, BUTTER, ROSE][i]! : GRAPH; c.globalAlpha = a * (0.82 + 0.18 * Math.abs(live)); c.fillRect(x, y0 + 84, w * v * k, 12); c.globalAlpha = a;
      c.fillStyle = BONE; c.fillRect(x + w * v * k - 7, y0 + 76 + Math.round(live * 3), 14, 28);
      // the range under the ends of the slider (small), the value between them
      pxText(c, rg[0], x, y0 + 114, 3, ASH);
      pxText(c, rg[1], r, y0 + 114, 3, ASH, { align: 'right' });
      if (on) pxText(c, String(val), (x + r) / 2, y0 + 110, 4, BUTTER, { align: 'center' });
    });
    // "no fluid solver": a coordinate mesh warped by a time-varying field (lines, so the distortion reads)
    const k2 = clamp((t - s('upfront') + 0.1) / 0.3);
    if (k2 > 0) {
      c.globalAlpha = a * k2;
      const px = W - M - 700, py = 82, ph = 372;
      pxPanel(c, px, py, 700, ph, { fill: 'rgba(36,27,58,0.93)', line: ROSE });
      const cols = 20, rws = 6, gx = px + 60, gy = py + 196, cw = 29, ch = 25;
      const pt = (i: number, j: number): [number, number] => [gx + i * cw + Math.sin(t * 1.3 + j * 0.55 + i * 0.12) * 11 * k2, gy + j * ch + Math.sin(t * 1.1 + i * 0.5 + j * 0.2) * 9 * k2];
      c.lineWidth = 2; c.strokeStyle = MINT; c.globalAlpha = a * k2 * 0.6;
      for (let j = 0; j <= rws; j++) { c.beginPath(); for (let i = 0; i <= cols; i++) { const [x, y] = pt(i, j); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
      for (let i = 0; i <= cols; i++) { c.beginPath(); for (let j = 0; j <= rws; j++) { const [x, y] = pt(i, j); if (j) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
      c.fillStyle = BUTTER; c.globalAlpha = a * k2;
      for (let j = 0; j <= rws; j++) for (let i = 0; i <= cols; i++) if ((i + j) % 7 === 0) { const [x, y] = pt(i, j); c.fillRect(x - 3, y - 3, 7, 7); }
      c.globalAlpha = a * k2;
      pxText(c, 'NO FLUID SOLVER', px + 30, py + 28, 5, BONE, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.7 });
      // the strike through "FLUID SOLVER"
      const sk = clamp((t - s('solver') + 0.3) / 0.25);
      c.fillStyle = ROSE; c.fillRect(px + 30 + pxWidth('NO ', 5) + 5, py + 28 + 15, pxWidth('FLUID SOLVER', 5) * sk, 6);
      const kw = clamp((t - s('warp') + 0.1) / 0.3);
      pxText(c, 'README: TIME-VARYING', px + 30, py + 100, 4, MINT, { alpha: kw });
      pxText(c, 'COORDINATE FIELD', px + 30, py + 142, 4, MINT, { alpha: kw });
      pxTag(c, 'ILLUSTRATION', px + 700 - 18, py - 18, { align: 'right', col: BUTTER, cell: 3 });
    }
    // the picture panel's pictures are real engine renders, a fraction of a second apart
    if (this.st.panel > 0.5) pxTag(c, MOT_TAG, W - M, 70, { align: 'right', col: BUTTER, a: clamp((t - (s('moves') + 0.85)) / 0.2) });
    c.restore();
  }

  /** the catch: the engine's own error text, an opaque picture on a checkerboard, no frame rate */
  hudCatch(c: C, t: number) {
    const s = (k: string) => this.s(k), L = (i: number) => this.ls(i);
    const t0 = s('catch') - 0.1, t1 = L(11) + 0.1;
    if (t < t0 || t > t1 + 0.4) return;
    const out = 1 - clamp((t - t1) / 0.4);
    c.save(); c.globalAlpha = out;
    // banner
    const k0 = ease.outBack(clamp((t - t0) / 0.35));
    pxText(c, 'THE CATCH', M, 70, 11, '#FF6B7A', { shadow: 'rgba(20,12,40,0.95)', shadowK: 1.2, alpha: clamp(k0 * 2), per: (i) => ({ dy: (1 - clamp((t - t0 - i * 0.04) / 0.2)) * -3, s: 0.8 + 0.2 * ease.outBack(clamp((t - t0 - i * 0.04) / 0.25)) }) });
    const card = (x: number, y: number, w: number, h: number, t00: number, line: string) => {
      const k = ease.outBack(clamp((t - t00) / 0.35));
      if (k <= 0) return null;
      c.save(); c.translate(x + w / 2, y + h / 2); c.scale(0.86 + 0.14 * k, 0.86 + 0.14 * k); c.translate(-(x + w / 2), -(y + h / 2)); c.globalAlpha *= clamp(k * 2);
      pxPanel(c, x, y, w, h, { fill: 'rgba(36,27,58,0.93)', line });
      return () => c.restore();
    };
    // 1: WebGL 2 only: the engine's own error text
    {
      const x = M, y = 168, w = 800, h = 198, end = card(x, y, w, h, s('webgl') - 0.1, CORAL);
      if (end) {
        pxText(c, 'WEBGL 2 ONLY', x + 26, y + 22, 6, CORAL, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.7 });
        c.font = font(F.mono(500), 25); c.fillStyle = BONE; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
        c.fillText('Cloud Lab needs WebGL 2. Enable graphics', x + 26, y + 106);
        c.fillText('acceleration and reload.', x + 26, y + 140);
        pxText(c, "THE ENGINE'S OWN ERROR MESSAGE", x + 26, y + h - 38, 3, BUTTER, { tracking: 1 });
        end();
      }
    }
    // 2: opaque, sky included: the picture over a transparency checkerboard hides it
    {
      const x = M, y = 392, w = 800, h = 224, end = card(x, y, w, h, s('opaque') - 0.15, MINT);
      if (end) {
        pxText(c, 'OPAQUE RGB, SKY INCLUDED', x + 26, y + 24, 5, MINT, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.7 });
        const bx = x + 26, by = y + 84, bw = 304, bh = 128;
        for (let j = 0; j < 8; j++) for (let i = 0; i < 19; i++) { c.fillStyle = (i + j) % 2 ? '#8d85a8' : '#c9c3d9'; c.fillRect(bx + i * 16, by + j * 16, 16, 16); }
        const im = this.heroImg, pop = ease.outCubic(clamp((t - s('sky') + 0.2) / 0.5));
        if (im) { c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip(); c.globalAlpha *= pop; c.drawImage(im, bx, by, bw, bh); c.restore(); }
        // a selection that tries to pick the cloud out of the sky: it can only grow to the whole picture
        const ants = clamp((t - (s('sky') - 0.1)) / 0.4), grow = ease.inOutCubic(clamp((t - s('background') + 0.1) / 0.5));
        if (ants > 0) {
          const w0 = lerp(bw * 0.46, bw, grow), h0 = lerp(bh * 0.5, bh, grow);
          c.save(); c.globalAlpha *= ants; c.strokeStyle = BONE; c.lineWidth = 3; c.setLineDash([10, 8]); c.lineDashOffset = -t * 40;
          c.strokeRect(bx + bw / 2 - w0 / 2, by + bh / 2 - h0 / 2, w0, h0); c.restore();
        }
        pxText(c, 'NO ALPHA:', bx + bw + 30, by + 6, 4, ASH);
        pxText(c, 'A BACKGROUND,', bx + bw + 30, by + 6 + 46, 4, BONE);
        pxText(c, 'NOT A LAYER', bx + bw + 30, by + 6 + 92, 4, BONE);
        pxTag(c, 'ILLUSTRATION', x + w - 18, y - 18, { align: 'right', col: BUTTER, cell: 3 });
        end();
      }
    }
    // 3: the README says real-time, and gives no frame rate
    {
      const x = M, y = 642, w = 800, h = 186, end = card(x, y, w, h, s('realtime') - 0.15, BUTTER);
      if (end) {
        const blink = Math.floor(t * 3) % 2 === 0, kf = clamp((t - s('frame') + 0.1) / 0.25);
        pxText(c, 'THE README SAYS "REAL-TIME"', x + 26, y + 28, 4, ASH, { tracking: 1 });
        pxText(c, 'FPS:', x + 26, y + 64, 8, BUTTER, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.8 });
        pxText(c, blink ? '???_' : '???', x + 26 + 5 * 6 * 8 + 10, y + 64, 8, BONE, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.8, alpha: kf });
        pxText(c, 'THE README GIVES NO FRAME RATE', x + 26, y + 146, 3, ASH, { tracking: 1, alpha: kf });
        pxTag(c, 'ILLUSTRATION', x + w - 18, y - 18, { align: 'right', col: BUTTER, cell: 3 });
        end();
      }
    }
    // the fine print of the engine README and the repository, dated
    {
      const A = 'rgba(36,27,58,0.9)', items: [number, string, string, string, string][] = [
        [s('realtime') + 0.1, 'LIGHTING', 'APPROXIMATED', 'PER ENGINE README', BUTTER], [s('realtime') + 1.1, 'YOUNG PROJECT', '5 COMMITS', 'AT 18 DEC 2026', CORAL],
      ];
      let x = W - M;
      for (const [tt, label, value, sub, col] of items) {
        const k = ease.outBack(clamp((t - tt) / 0.35));
        if (k <= 0) continue;
        // one row in the empty sky at the top right, so the cloud's head stays free
        const r = readout(c, label, value, x, 64, { cell: 6, align: 'right', col, sub, a: clamp(k * 2), punch: 0.86 + 0.14 * k, fill: A });
        x -= r.w + 14;
      }
    }
    c.restore();
  }

  /** try it: the two addresses, then a terminal with the README's own calls */
  hudTry(c: C, t: number) {
    const s = (k: string) => this.s(k), L = (i: number) => this.ls(i);
    const t0 = s('open') - 0.15, t1 = L(12) - 0.1;
    if (t < t0 || t > t1 + 0.4) return;
    const out = 1 - clamp((t - t1) / 0.4);
    // the README's first link is the live demo; the code lives in the repository
    c.save(); c.globalAlpha = out;
    const A = 'rgba(36,27,58,0.92)', cellV = 4, padX = 20;
    const chips: [number, string, string, string][] = [[s('demo') - 0.1, 'LIVE DEMO', 'CLOUD-LAB-LOVIS.VERCEL.APP', MINT], [s('copy') - 0.1, 'CODE · MIT', 'GITHUB.COM/LOVISDOTIO/CLOUD-LAB', BUTTER]];
    // the two chips sit centred over the monitor; their widths are the readout's own
    const ws = chips.map(([, label, value]) => Math.max(pxWidth(value, cellV), pxWidth(label, 4, 2)) + 2 * padX);
    let cx = (W - ws[0]! - ws[1]! - 16) / 2;
    chips.forEach(([tc, label, value, col], i) => {
      const k = ease.outBack(clamp((t - tc) / 0.35));
      if (k > 0) readout(c, label, value, cx, 44, { cell: cellV, lcell: 4, col, a: clamp(k * 2), punch: 0.86 + 0.14 * k, fill: A, padX });
      cx += ws[i]! + 16;
    });
    c.restore();
    // "no build step" stamp
    const ts = s('build11') - 0.05;
    if (t >= ts) {
      const k = clamp((t - ts) / 0.22), pop = 1 + 0.5 * (1 - ease.outCubic(k));
      c.save(); c.globalAlpha = out * clamp(k * 3); c.translate(W - M - 410, 772); c.rotate(-0.07); c.scale(pop, pop);
      pxPanel(c, -330, -64, 660, 128, { fill: 'rgba(36,27,58,0.95)', line: MINT, g: 8 });
      pxText(c, 'NO BUILD STEP', 0, -30, 8, MINT, { align: 'center', shadow: 'rgba(20,12,40,0.9)', shadowK: 0.8 });
      c.restore();
    }
  }

  /** the terminal of the "try it" beat, drawn into its canvas texture (the monitor's screen): two commands typed, the README's lines popping in */
  drawTerm(t: number) {
    const c = this.termCv.getContext('2d')!, s = (k: string) => this.s(k), Wt = 1280;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    c.fillStyle = '#18112C'; c.fillRect(0, 0, Wt, 720);
    c.fillStyle = 'rgba(255,244,230,0.12)'; c.fillRect(0, 0, Wt, 60);
    for (let i = 0; i < 3; i++) { c.fillStyle = [ROSE, BUTTER, MINT][i]!; c.fillRect(26 + i * 38, 19, 22, 22); }
    pxText(c, 'ILLUSTRATION · README CODE (EXCERPT), ILLUSTRATIVE COMMANDS', 150, 20, 3, ASH);
    c.font = font(F.mono(500), 30); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    // the advance is measured, not assumed: the widest line (61 characters) must stay inside the 1280-px screen
    const cw = c.measureText('M').width, cl = s('call'), f = s('functions');
    type Seg = [string, string];
    const typed: { segs: Seg[]; t0: number; t1: number }[] = [
      { segs: [['$ ', ASH], ['cp -r cloud-lab/engine ./site/engine', BONE]], t0: s('copy') - 0.05, t1: s('folder') + 0.3 },
      { segs: [['$ ', ASH], ['python3 -m http.server 8765 --bind 127.0.0.1', BONE]], t0: s('serve') - 0.05, t1: s('http') + 0.5 },
    ];
    const pops: { segs: Seg[]; t: number }[] = [
      { segs: [['import ', CORAL], ['{ createCloudRenderer, scene, frame }', BONE]], t: cl - 0.1 },
      { segs: [['  from ', CORAL], ["'./engine/index.mjs'", BUTTER]], t: cl },
      { segs: [['const ', CORAL], ['renderer = await createCloudRenderer(canvas)', BONE]], t: cl + 0.25 },
      { segs: [['const ', CORAL], ['sky = scene({ cloud: ', BONE], ["'cumulus'", CORAL], [', lighting: ', BONE], ["'gold'", BUTTER], [', seed: ', BONE], ['18', MINT], [' })', BONE]], t: cl + 0.55 },
      { segs: [['const ', CORAL], ['camera = frame(sky.cloud, canvas.width / canvas.height)', BONE]], t: f - 0.05 },
      { segs: [['renderer', BONE], ['.draw(sky, camera, ms / 1000)', BONE]], t: f + 0.3 },
    ];
    const rowY = (r: number) => 134 + r * 62, x0 = 40;
    typed.forEach((ln, li) => {
      const total = ln.segs.reduce((a, [tx]) => a + tx.length, 0), p = clamp((t - ln.t0) / Math.max(0.2, ln.t1 - ln.t0)), shown = Math.ceil(total * p);
      if (p <= 0) return;
      let used = 0, cx = x0;
      for (const [tx, col] of ln.segs) {
        const n = Math.max(0, Math.min(tx.length, shown - used));
        c.fillStyle = col; c.fillText(tx.slice(0, n), cx, rowY(li));
        cx += tx.length * cw; used += tx.length;
      }
      if (p < 1) { c.fillStyle = BUTTER; c.fillRect(x0 + shown * cw + 3, rowY(li) - 25, 14, 32); }
      // the enter key: the entered row flashes a 4-px butter underline for 0.12 s
      const u = (t - ln.t1) / 0.12;
      if (u >= 0 && u < 1) { c.save(); c.globalAlpha = 1 - u; c.fillStyle = BUTTER; c.fillRect(x0, rowY(li) + 8, total * cw, 4); c.restore(); }
    });
    pops.forEach((ln, li) => {
      const k = ease.outBack(clamp((t - ln.t) / 0.3));
      if (k <= 0) return;
      c.save(); c.globalAlpha = clamp(k * 2); c.translate((1 - k) * -26, 0);
      let cx = x0;
      for (const [tx, col] of ln.segs) { c.fillStyle = col; c.fillText(tx, cx, rowY(li + 2)); cx += tx.length * cw; }
      c.restore();
    });
    if (Math.floor(t * 3) % 2 === 0 && t > pops[pops.length - 1]!.t) { c.fillStyle = BUTTER; c.fillRect(x0 + 38 * cw + 3, rowY(7) - 25, 14, 32); }
  }

  /** the real picture: the hook's pixelation and dissolve, and a flicker of it on "become that" */
  hero(c: C, t: number) {
    const st = this.st;
    if (!this.heroImg) return;
    if (st.heroA > 0) this.heroDraw(c, t, st.heroBlk, st.heroDis, st.heroPush, true);
    const u = t - (this.s('become') + 0.05);
    if (u > 0 && u < 1.0) this.heroDraw(c, t, u < 0.1 ? 18 : u < 0.2 ? 6 : u < 0.62 ? 1 : u < 0.72 ? 6 : 24, clamp((u - 0.6) / 0.4), 1.05, false);
  }
  /** the real picture pixelated to blk px and dissolved (dis 0..1) into random 32-px blocks */
  heroDraw(c: C, t: number, blk: number, dis: number, push: number, scans: boolean) {
    const img = this.heroImg!;
    c.save();
    const iw = img.width, ih = img.height;
    const dw = W * push, dh = H * push, dx = (W - dw) * 0.46, dy = (H - dh) * 0.5;
    if (blk <= 1) c.drawImage(img, dx, dy, dw, dh);
    else {
      const sw = Math.ceil(W / blk), sh = Math.ceil(H / blk), p = this.pxc;
      p.width = sw; p.height = sh;
      const pc = p.getContext('2d')!;
      pc.imageSmoothingEnabled = true; pc.drawImage(img, 0, 0, iw, ih, dx / blk, dy / blk, dw / blk, dh / blk);
      c.imageSmoothingEnabled = false; c.drawImage(p, 0, 0, sw, sh, 0, 0, sw * blk, sh * blk);
      c.imageSmoothingEnabled = true;
    }
    // two pixel-grid scans sweep the picture on "photo" and "almost": the still is already coming apart
    if (scans && blk <= 1) for (const [k, blk2, dir] of [['photo', 22, 1], ['almost', 12, -1]] as const) {
      const u = clamp((t - (this.s(k) - 0.1)) / 0.85);
      if (u <= 0 || u >= 1) continue;
      const bw = 300, e = ease.inOutQuad(u), bx = dir > 0 ? lerp(-bw, W, e) : lerp(W, -bw, e);
      const sw = Math.ceil(W / blk2), sh = Math.ceil(H / blk2), p = this.pxc;
      p.width = sw; p.height = sh;
      const pc = p.getContext('2d')!; pc.imageSmoothingEnabled = true; pc.drawImage(img, 0, 0, iw, ih, dx / blk2, dy / blk2, dw / blk2, dh / blk2);
      c.save(); c.beginPath(); c.rect(bx, 0, bw, H); c.clip();
      c.imageSmoothingEnabled = false; c.drawImage(p, 0, 0, sw, sh, 0, 0, sw * blk2, sh * blk2); c.imageSmoothingEnabled = true;
      c.restore();
      c.fillStyle = MINT; c.globalAlpha = 0.8; c.fillRect(bx, 0, 3, H); c.fillRect(bx + bw - 3, 0, 3, H); c.globalAlpha = 1;
    }
    // the dissolve: blocks vanish in random order
    if (dis > 0) {
      const b = 32, cols = Math.ceil(W / b), rows = Math.ceil(H / b);
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const h = hash(x, y, 3) * 0.75 + (x / cols) * 0.25;
        if (h < dis * 1.25) c.fillRect(x * b, y * b, b, b);
      }
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
  }

  /** frame 0: the counter that rolls up to almost three million (a click at each million); it comes back on the bridge line ("So how do three million numbers ...") */
  hudHook(c: C, t: number) {
    const st = this.st, s = (k: string) => this.s(k);
    const a1 = clamp((t - 0.05) / 0.2) * (1 - clamp((t - (s('cloudlab') - 0.3)) / 0.4));
    const a2 = clamp((t - (s('three3') - 0.15)) / 0.25) * (1 - clamp((t - (s('stages') - 0.55)) / 0.3));
    const a = Math.max(a1, a2);
    if (a <= 0) return;
    const tm = s('million') + 0.1 - 0.08, clicks = a2 > a1 ? [s('million3') + 0.2] : [0.08 + 0.4176 * tm, 0.08 + 0.611 * tm, s('million') + 0.1];
    let hit = 0; for (const tc of clicks) if (t > tc) hit = Math.max(hit, Math.pow(0.5, (t - tc) / 0.12));
    const v = t < s('million') - 0.15 && a2 <= a1 ? Math.round(st.counter / 1111) * 1111 : st.counter;
    // the counter is called NUMBERS (what the voice says) until stage 2 gives the same count its proper name, DENSITY CELLS
    readout(c, 'NUMBERS', thousands(v), W - M, 56, { cell: 13, lcell: 5, align: 'right', a, punch: 1 + 0.07 * hit, col: hit > 0.05 ? BUTTER : BONE, sub: '160 × 112 × 160' });
  }

  /** the title lockup on "Cloud Lab" (at the start and again at the end, with the addresses) */
  hudTitle(c: C, t: number) {
    // the first lockup is gone before the first family card pops (8.5 s); the end one is gone before the closing picture grows
    this.title(c, t, this.s('cloudlab'), this.s('eight') - 0.15, 'REAL-TIME VOLUMETRIC CLOUDS, WEBGL 2', '', 64, undefined, 0.15);
    this.title(c, t, this.s('cloud12'), this.ctx.end - 2.45, 'FREE · OPEN SOURCE · MIT LICENSE', 'BY LOVIS ODIN', 64, 'GITHUB.COM/LOVISDOTIO/CLOUD-LAB · CLOUD-LAB-LOVIS.VERCEL.APP');
  }
  title(c: C, t: number, t0: number, t1: number, l1: string, l2: string, y0: number, l3?: string, subDelay = 0.5) {
    const a = clamp((t - t0 + 0.1) / 0.2) * (1 - clamp((t - t1) / 0.3));
    if (a <= 0) return;
    c.save(); c.globalAlpha = a;
    const bh = l3 ? 400 : 420, band = c.createLinearGradient(0, 0, 0, bh);
    band.addColorStop(0, 'rgba(36,27,58,0.85)'); if (l3) band.addColorStop(0.75, 'rgba(36,27,58,0.46)'); band.addColorStop(1, 'rgba(36,27,58,0)');
    c.fillStyle = band; c.fillRect(0, 0, W, bh);
    const title = 'CLOUD LAB', cell = 15;
    pxText(c, title, W / 2, y0, cell, BONE, {
      align: 'center', shadow: 'rgba(20,12,40,0.9)', shadowK: 1.0, gap: 0.08,
      per: (i) => { const k = clamp((t - t0 - i * 0.045) / 0.22); return { dy: (1 - ease.outBack(k)) * -6, a: clamp(k * 3), s: 0.7 + 0.3 * ease.outBack(k) }; },
    });
    const k2 = clamp((t - t0 - subDelay) / 0.4);
    // the sub lines sit on a dark plate: they stay legible over a pale sky
    const rows: [string, string][] = [[l1, BONE]]; if (l2) rows.push([l2, BUTTER]); if (l3) rows.push([l3, MINT]);
    const pw = Math.max(...rows.map(([r]) => pxWidth(r, 4, 1))) + 70, ph = rows.length * 52 + 14;
    pxPanel(c, W / 2 - pw / 2, y0 + 7 * cell + 10, pw, ph, { fill: 'rgba(24,16,44,0.8)', line: 'rgba(255,244,230,0.16)', g: 4, a: k2 });
    rows.forEach(([r, col], i) => pxText(c, r, W / 2, y0 + 7 * cell + 26 + i * 52, 4, col, { align: 'center', alpha: i < 2 ? k2 : clamp((t - t0 - 0.9) / 0.4), tracking: 1 }));
    c.restore();
  }

  /** eight families (two rows of four, each with the engine's own render above it), seven suns, a seed: the "select" strip */
  hudFamilies(c: C, t: number) {
    const st = this.st, s = (k: string) => this.s(k);
    // the three choices stay up through "Keep the seed. Change the light."
    const t0 = s('eight') - 0.15, a = clamp((t - t0 + 0.1) / 0.2) * (1 - clamp((t - (s('high') - 0.5)) / 0.4));
    if (a <= 0) return;
    c.save(); c.globalAlpha = a;
    const chips: [string, string, number][] = [['CLOUD', '×8', s('eight')], ['LIGHT', '×7', s('seven')], ['SEED', '18', s('seed')]];
    chips.forEach(([l, v, t1], i) => {
      const k = ease.outBack(clamp((t - t1 + 0.05) / 0.3));
      if (k <= 0) return;
      // the seed's digits roll until the line ends, then lock to 18 with a punch: the beat that fills the clear platform before "Keep the seed"
      const lock = this.le(1) - 0.12, rolling = i === 2 && t < lock;
      const val = rolling ? String(Math.floor(hash(Math.floor(t * 18), 3) * 90) + 10) : v;
      const bump = i === 2 && t >= lock ? Math.sin(clamp((t - lock) / 0.32) * Math.PI) : 0;
      readout(c, l, val, M + i * 250, 56, { cell: 8, lcell: 4, a: clamp(k * 2), punch: (0.85 + 0.15 * k) * (1 + 0.45 * bump), col: i === 0 ? CORAL : i === 1 ? BUTTER : bump > 0.05 ? BUTTER : MINT });
    });
    // each model gets the engine's real render of that family on a card above it, and its name between the two; on the way out the cards pop away (full opacity to the last moment), then the models shrink
    const exitK = clamp((t - (this.le(1) - 0.35)) / 0.18);
    FAMS.forEach((fm, i) => {
      const g = st.fam[i]!;
      if (g < (i < 4 ? 0.5 : 0.4) || exitK >= 1) return;
      const k = ease.outBack(clamp((g - 0.4) / 0.6)), f = this.fam[i]!;
      const p = this.proj(V3(FAM_POS[i]![0], f.built.max.y * f.scale + 3, FAM_POS[i]![1])), im = this.tex[FAM_IMG[i]!]?.image as HTMLImageElement | undefined;
      const cw = 196, ch = 110, px = Math.max(110, Math.min(W - 110, p.x)), sc = (0.7 + 0.3 * k) * (1 - 0.5 * exitK * exitK);
      c.save(); c.translate(px, p.y); c.scale(sc, sc); c.globalAlpha *= clamp(k * 2) * clamp((1 - exitK) * 6);
      pxText(c, fm.name, 0, -32, 3, BONE, { align: 'center', shadow: 'rgba(20,12,40,0.9)', tracking: 1 });
      pxPanel(c, -cw / 2 - 6, -ch - 46 - 6, cw + 12, ch + 12, { fill: INK, line: i % 2 ? BUTTER : CORAL, g: 4 });
      if (im) c.drawImage(im, -cw / 2, -ch - 46, cw, ch);
      c.restore();
    });
    // seven suns in a strip at the top right: one per rig, in the rig's own sun colour
    RIGS.forEach((r, i) => {
      const g = st.orbs[i]!;
      if (g <= 0.01) return;
      const x = 800 + i * 150, y = 108, sz = 8 * g, col = r.lit;
      c.fillStyle = rgb(col, 0.22); c.beginPath(); c.arc(x, y, sz * 3.4, 0, TAU); c.fill();
      c.fillStyle = col;
      for (let yy = -3; yy <= 3; yy++) for (let xx = -3; xx <= 3; xx++) if (xx * xx + yy * yy <= 10) c.fillRect(x + xx * sz - sz / 2, y + yy * sz - sz / 2, sz - 1, sz - 1);
    });
    c.restore();
  }

  /** the lights beat: the rig's name, its bearing / elevation (the engine's own values) and seven pips, above and below the picture panel */
  hudLights(c: C, t: number) {
    const k = this.st.panel;
    if (k <= 0.001 || t > this.s('moves') - 1) return;
    const [ra, rb, rk] = this.rigAt(t), ri = rk > 0.5 ? rb : ra, r = RIGS[ri]!, P = PANEL;
    const f = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
    c.save(); c.globalAlpha = clamp(k * 2.5);
    // the drop: the first rig's card lands 6 % big and settles over 0.15 s (the hook's punch again); later rigs change without it
    const dr = this.dropT(), dpop = t >= dr ? 1 + 0.06 * (1 - ease.outCubic(clamp((t - dr) / 0.15))) : 1;
    c.save();
    if (dpop !== 1) { c.translate(P.x + P.w / 2, 52 + 67); c.scale(dpop, dpop); c.translate(-(P.x + P.w / 2), -(52 + 67)); }
    pxPanel(c, P.x - 10, 52, P.w + 20, 134, { fill: 'rgba(36,27,58,0.92)', line: r.acc });
    // the name's letters ease in one after another each time the rig changes (the one 63-px type that used to hard-cut)
    const tSw = this.rigT(t);
    pxText(c, r.name, P.x + 16, 52 + 22, 9, BONE, {
      shadow: 'rgba(20,12,40,0.9)', shadowK: 0.8,
      per: (i) => { const kk = clamp((t - tSw - i * 0.03) / 0.2); return { dy: (1 - ease.outBack(kk)) * -1.2, a: clamp(kk * 3), s: 0.75 + 0.25 * ease.outBack(kk) }; },
    });
    pxText(c, `BEARING ${f(r.brg)}°   ELEVATION ${f(r.el)}°`, P.x + 16, 52 + 22 + 63 + 12, 4, ASH, { tracking: 1 });
    c.restore();
    for (let i = 0; i < 7; i++) {
      c.fillStyle = i === ri ? RIGS[i]!.acc : 'rgba(255,244,230,0.28)';
      c.fillRect(P.x + i * 54, P.y + P.h + 34, 40, i === ri ? 18 : 10);
    }
    c.restore();
  }

  /** the picture panel (right half) of the lights and motion beats: the monitor's current picture, flat and big */
  hudPanel(c: C, t: number) {
    const st = this.st, k = st.panel;
    if (k <= 0.001) return;
    const lights = t < this.s('moves') - 1, [ra, rb, rk] = this.rigAt(t), r = RIGS[rk > 0.5 ? rb : ra]!, P = PANEL;
    const sc = lights ? 0.9 + 0.1 * ease.outBack(clamp(k)) : 1;
    c.save(); c.translate(P.x + P.w / 2, P.y + P.h / 2); c.scale(sc, sc); c.translate(-(P.x + P.w / 2), -(P.y + P.h / 2));
    c.globalAlpha *= lights ? clamp(k * 2.5) : 1;
    pxPanel(c, P.x - 10, P.y - 10, P.w + 20, P.h + 20, { fill: INK, line: lights ? r.acc : MINT, g: 6 });
    // in the motion beat the panel takes over from the landed picture: no mosaic, no fade
    this.drawMon2D(c, P, st.mon, lights ? clamp(k * 1.5) : 1);
    c.restore();
  }

  /** the monitor's current picture (two textures cross-faded, pixelated by the mosaic steps, arriving in random blocks) drawn flat into a rect */
  drawMon2D(c: C, r: { x: number; y: number; w: number; h: number }, mm: St['mon'], reveal = 1) {
    const ia = this.tex[mm.a]?.image as HTMLImageElement | undefined, ib = this.tex[mm.b]?.image as HTMLImageElement | undefined;
    if (!ia) return;
    c.save(); c.beginPath();
    if (reveal < 0.999) {
      const bs = 28, cols = Math.ceil(r.w / bs), rows = Math.ceil(r.h / bs);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (((i * 0.7548776662 + j * 0.569840291) % 1) < reveal) c.rect(r.x + i * bs, r.y + j * bs, bs, bs);
    } else c.rect(r.x, r.y, r.w, r.h);
    c.clip();
    c.fillStyle = INK; c.fillRect(r.x, r.y, r.w, r.h);
    const bs = Math.max(1, mm.pix * r.w / 960), sw = Math.max(1, Math.ceil(r.w / bs)), sh = Math.max(1, Math.ceil(r.h / bs)), p = this.pxc;
    const layer = (im: HTMLImageElement, a: number) => {
      c.globalAlpha = a;
      if (bs <= 1.01) c.drawImage(im, r.x, r.y, r.w, r.h);
      else {
        p.width = sw; p.height = sh;
        p.getContext('2d')!.drawImage(im, 0, 0, sw, sh);
        c.imageSmoothingEnabled = false; c.drawImage(p, 0, 0, sw, sh, r.x, r.y, sw * bs, sh * bs); c.imageSmoothingEnabled = true;
      }
    };
    layer(ia, 1);
    if (ib && mm.mix > 0.002) layer(ib, mm.mix);
    c.restore();
  }

  /** credit / illustration chips above the captions, kept quiet: the credit shows for a few seconds wherever the project's own render is a picture (the hook, the lights panel,
   *  the full-frame picture, the motion panel); the illustration tag stays while the diorama is the picture, bright on arrival, then at 38% */
  tags(c: C, t: number) {
    const s = (k: string) => this.s(k), end = this.ctx.end;
    if (t >= end - 2.1) return;
    const out = 1 - clamp((t - (end - 2.4)) / 0.3);
    const arrive = (t0: number, hold = 2.5) => clamp((t - t0) / 0.3) * (0.55 + 0.45 * (1 - clamp((t - t0 - hold) / 0.8))) * out;
    const nm = s('numbers') + 0.4, thats = s('thats'), moves = s('moves');
    const win = (a: number, b: number) => clamp((t - a) / 0.25) * (1 - clamp((t - b) / 0.3));
    const credit = Math.max(win(0.4, nm), win(s('keep') - 0.05, s('keep') + 2.8), win(thats - 0.1, moves + 3.4)) * out;
    if (credit > 0.01) pxTag(c, 'CLOUD LAB BY LOVIS ODIN · MIT', M, 892, { a: credit });
    // the diorama is engine data at reduced resolution: tagged while it is the picture, not while a real render fills the frame or the terminal is the screen.
    // The full wording shows for 2.5 s after each arrival, then it collapses to a short quiet chip.
    const gaps: [number, number][] = [[thats - 0.25, moves + 0.9], [s('open') - 0.4, this.ls(12) + 1.5]];
    let t0 = nm, vis = 1;
    for (const [a, b] of gaps) { if (t >= b) t0 = b; else if (t >= a) vis = 1 - clamp((t - a) / 0.15); }
    if (t > nm && vis > 0.01) {
      const x = clamp((t - t0 - 2.4) / 0.3), A = arrive(t0) * vis;
      if (x < 1) pxTag(c, 'ILLUSTRATION: ENGINE DATA, REDUCED RES.', M, 846, { a: A * (1 - x), col: BUTTER });
      if (x > 0) pxTag(c, 'ILLUSTRATION · ENGINE DATA', M, 846, { a: A * x, col: BUTTER, cell: 3 });
    }
  }

  /** the finish stage: "light shafts" are a fan of pale beams from the top right, soft and additive */
  override lines(X: LineBatch, f: Frame) {
    const t = f.t, u = t - (this.s('shafts') - 0.1);
    if (u < 0 || u > 2.2) return;
    const k = ease.outCubic(clamp(u / 0.4)) * (1 - clamp((u - 1.5) / 0.7)), lit = this.rs.lit;
    const x0 = W * 1.04, y0 = -H * 0.12, base = Math.atan2(H * 0.65 - y0, W * 0.35 - x0);
    for (let i = 0; i < 26; i++) {
      const h = hash(i, 41), a = base + (i / 25 - 0.5) * 0.95 + 0.05 * Math.sin(t * 0.8 + i), len = 2600;
      const w = 14 + 46 * h, al = (0.035 + 0.06 * hash(i, 42)) * k;
      X.seg(x0, y0, 0, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len, 0, w, lit.x * 0.9, lit.y * 0.85, lit.z * 0.7, al);
    }
  }

  override postX(f: Frame): PostOverrides {
    const t = f.t, nm = this.s('million');
    const pk = (t0: number, hl: number) => (t > t0 ? Math.pow(0.5, (t - t0) / hl) : 0);
    // the hook's punch (zoom + flash) on "million", and again on the drop (the first rig, 14.845 s)
    const a = pk(nm + 0.3, 0.1) + pk(this.dropT(), 0.1);
    // the finish: bloom and grain each get a pulse on their word
    return { zoom: 1 + 0.03 * a, flash: 0.1 * a, bloom: 0.5 + 0.7 * pk(this.s('bloom'), 0.4), grain: 0.022 + 0.07 * pk(this.s('grain'), 0.3) };
  }
}
