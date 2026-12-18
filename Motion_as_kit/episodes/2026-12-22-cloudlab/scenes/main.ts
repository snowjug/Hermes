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
const TEXKEYS = ['hero', ...RIG_IDS.map((i) => `v_light_${i}_1280`), 'p5_ellipsoids_a1', 'p5_ellipsoids_a05', 'p1_distance', 'p6_voxels', 'p2_erosion', 'p3_shadows', 'p4_reveal', 'mv_0', 'mv_1', 'mv_2', 'mv_3', 'mv_4', 'mv_5',
  'v_fam_cumulus_gold_960', 'v_fam_cumulonimbus_dawn_960', 'v_fam_cirrus_alpine_960', 'v_fam_lenticular_moon_960', 'v_fam_mammatus_gold_960', 'v_fam_stratocumulus_silver_960', 'v_fam_supercell_storm_960', 'v_fam_sea_ember_960'];
const FAM_IMG = ['v_fam_cumulus_gold_960', 'v_fam_cumulonimbus_dawn_960', 'v_fam_cirrus_alpine_960', 'v_fam_lenticular_moon_960', 'v_fam_mammatus_gold_960', 'v_fam_stratocumulus_silver_960', 'v_fam_supercell_storm_960', 'v_fam_sea_ember_960'];
const M = 64;

interface St {
  heroA: number; heroBlk: number; heroDis: number; heroPush: number;
  eroGrow: number; scaGrow: number; mixCol: number; heat: number;
  fam: number[]; orbs: number[]; famAll: number;
  drift: [number, number]; swirl: number;
  mon: { a: string; b: string; mix: number; pix: number; reveal: number; crop: number; bright: number; flash: number; rot: number };
  monScale: number;
  heroB: number;
  stage: number;
  counter: number;
}

export default class CloudVideo extends VoxLook {
  st!: St;
  heroImg?: HTMLImageElement;
  tex: Record<string, THREE.Texture> = {};
  monSeq: [number, string][] = [];
  pxc = document.createElement('canvas');

  build() {
    this.take('This cloud', ['cloud', 'isnt', 'photo', 'almost', 'three', 'million', 'numbers', 'drawn', 'browser', 'free', 'opensource', 'tool', 'called', ['cloudlab', 'cloud', 1], 'lab']);
    this.take('Pick one of eight', ['pick', 'eight', 'seven', 'seed', 'number', ['light1', 'light']]);
    this.take('Watch one cloud change light', ['watch', 'change', ['lightA', 'light', 0], 'high', 'altitude', 'silver', 'lining', 'pastel', 'dawn', 'golden', 'hour', 'afterglow', 'storm', ['lightB', 'light', 1], 'moonlight', 'shape', 'stays', 'put']);
    this.take('So how does a browser', [['browser3', 'browser'], ['build3', 'build'], 'stages']);
    this.take('One, scaffold', ['scaffold', ['seed4', 'seed'], 'drops', '225', 'ellipsoids', 'blends', 'coarse', ['grid4', 'grid']]);
    this.take('Two, erosion', ['erosion', 'noise', 'carves', 'volume', '160', ['b112', '112'], ['b160', '160', 1], ['three5', 'three'], ['million5', 'million'], 'cells']);
    this.take('Three, light', [['three6', 'three'], ['light6', 'light'], 'smaller', ['grid6', 'grid'], 'stores', 'sun', 'reaches', 'spot']);
    this.take('Four, the ray march', ['four', 'ray', 'march', 'every', 'pixel', 'sends', ['ray7', 'ray', 1], 'through', ['volume7', 'volume'], 'adds', ['light7', 'light']]);
    this.take('Five, the finish', ['five', 'finish', ['light8', 'light'], 'shafts', 'bloom', 'grain', 'thats', 'picture']);
    this.take('It moves, too', ['moves', 'too', 'wind', 'shear', 'lift', 'swirl', 'bend', ['clouds9', 'clouds'], 'time', ['readme9', 'readme'], 'upfront', 'fluid', 'solver', 'timevarying', 'coordinate', 'field']);
    this.take('Now the catch', ['catch', 'needs', 'webgl', ['two10', '2'], 'image', 'opaque', 'sky', 'included', 'background', ['layer10', 'layer'], ['readme10', 'readme'], 'frame', 'rate']);
    this.take('To try it', ['try', 'copy', 'engine', 'folder', 'serve', 'http', 'call', 'functions', ['build11', 'build'], 'step']);
    this.take("That's Cloud Lab", [['thats12', 'thats'], ['cloud12', 'cloud'], ['lab12', 'lab'], 'subscribe', ['tool12', 'tool'], 'day']);
    const T = (k: string, d = 0) => this.s(k, d);
    // the monitor's programme: [time, texture]; the swap happens behind a pixel mosaic
    this.monSeq = [
      [0, 'idle'], [T('free', -0.2), 'hero'],
      [T('high', 0), 'v_light_alpine_1280'], [T('silver', 0), 'v_light_silver_1280'], [T('pastel', 0), 'v_light_dawn_1280'], [T('golden', 0), 'v_light_gold_1280'],
      [T('afterglow', 0), 'v_light_ember_1280'], [T('storm', 0), 'v_light_storm_1280'], [T('moonlight', 0), 'v_light_moon_1280'], [T('stays', 0), 'v_light_gold_1280'],
      [this.ls(4) - 0.1, 'p5_ellipsoids_a1'], [T('blends', 0), 'p1_distance'], [this.ls(5) - 0.1, 'p6_voxels'], [T('carves', 0), 'p2_erosion'],
      [this.ls(6) - 0.1, 'p3_shadows'], [this.ls(7) - 0.1, 'p4_reveal'], [T('finish', 0), 'v_light_gold_1280'],
    ];
    this.capY = 985;
  }

  override capPlan(): number[][] { return []; }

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
    // occupancy of the eroded cloud (grid cells) for the ray and beam tests
    const v = this.vEro, [nx, ny, nz] = v.grid;
    this.occ = new Uint8Array(nx * ny * nz);
    for (let i = 0; i < v.n; i++) this.occ[(v.z[i]! * ny + v.y[i]!) * nx + v.x[i]!] = 1;
  }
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
  rigAt(t: number): [number, number, number] {
    // [time the new rig is fully "arrived" on the word, rig]; the change runs from 0.12 s before to 0.38 s after
    const sched: [number, number][] = [
      [0, 3], [this.s('high'), 0], [this.s('silver'), 1], [this.s('pastel'), 2], [this.s('golden'), 3], [this.s('afterglow'), 4], [this.s('storm'), 5], [this.s('moonlight'), 6], [this.s('stays'), 3],
      [this.s('catch', -0.2), 5], [this.ls(11) - 0.2, 3],
    ];
    let i = 0;
    for (let k = 1; k < sched.length; k++) if (t >= sched[k]![0] - 0.12) i = k;
    if (i === 0) return [3, 3, 0];
    const k = ease.inOutCubic(clamp((t - (sched[i]![0] - 0.12)) / 0.5));
    return [sched[i - 1]![1], sched[i]![1], k];
  }

  // ------------------------------------------------------------------ the camera
  override shots(): CamKey[] {
    const L = (i: number) => this.ls(i), s = (k: string, d = 0) => this.s(k, d);
    const K = (t: number, p: [number, number, number], l: [number, number, number], f = 38, stop = false, roll = 0): CamKey => ({ t, p: V3(...p), l: V3(...l), f, stop, roll });
    return [
      K(0, [-22, 31, 66], [-22, 30.3, 0], 40.5, true),
      K(4.9, [-22, 31.5, 61], [-22, 30.3, 0], 40.5),
      K(8.3, [16, 62, 136], [6, 17, -4], 38),
      K(L(1) + 1.2, [0, 28, 80], [0, 15, -34], 50),
      K(this.le(1) + 0.4, [6, 31, 76], [2, 15, -34], 50),
      K(L(2) + 1.4, [-54, 38, 104], [-4, 27, 0], 38),
      K(s('golden'), [-6, 34, 112], [2, 27, 0], 38),
      K(this.le(2), [30, 40, 104], [6, 26, 0], 38),
      K(L(3) + 0.4, [8, 46, 96], [-2, 26, 0], 38),
      K(L(4) + 0.3, [-20, 38, 100], [-2, 26, 0], 38),
      K(L(5) + 0.3, [4, 42, 98], [2, 26, 0], 38),
      K(L(6) + 0.3, [-46, 34, 92], [-6, 26, 0], 38),
      K(L(7) + 0.4, [-58, 34, 78], [14, 24, -8], 40),
      K(L(8) + 0.2, [30, 36, 98], [16, 24, -2], 36),
      K(s('thats'), [34, 26, 44], [36, 22, -6], 32, true),
      K(L(9) - 0.2, [34, 25, 36], [36, 22, -6], 30, true),
      K(L(9) + 1.0, [-30, 44, 110], [4, 24, 0], 38),
      K(L(10), [-46, 36, 96], [-48, 26, 0], 38),
      K(L(11), [20, 40, 100], [14, 22, 0], 38),
      K(L(12), [6, 44, 150], [4, 34, -4], 38),
      K(this.ctx.end, [-2, 48, 164], [2, 38, -4], 38),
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
    const eroGrow = keys(t, [[0, 0], [nm + 0.1, 0], [nm + 1.9, 1, ease.outCubic], [L(1), 1], [L(1) + 0.7, 0, ease.inCubic], [L(2), 0], [L(2) + 1.3, 1, ease.outCubic], [L(4) - 0.1, 1], [L(4) + 0.7, 0, ease.inCubic], [L(5), 0], [L(5) + 3.3, 1, ease.inOutQuad]]);
    const scaGrow = keys(t, [[0, 0], [L(4) - 0.05, 0], [L(4) + 3.1, 1, ease.outCubic], [L(5), 1], [L(5) + 2.4, 0, ease.inQuad]]);
    const mixCol = keys(t, [[0, 1], [s('blends'), 1], [s('blends') + 1.1, 0]]);
    const heat = keys(t, [[0, 0], [s('smaller') - 0.3, 0], [s('smaller') + 0.4, 1, ease.outCubic], [L(7) - 0.4, 1], [L(7) + 0.3, 0]]);
    const fam = FAMS.map((_, i) => keys(t, [[0, 0], [s('eight') + 0.18 * i, 0], [s('eight') + 0.18 * i + 0.8, 1, ease.outCubic], [this.le(1) + 0.2, 1], [this.le(1) + 0.7, 0, ease.inCubic]]));
    const orbs = RIGS.map((_, i) => keys(t, [[0, 0], [s('seven') + 0.14 * i, 0], [s('seven') + 0.14 * i + 0.5, 1, ease.outBack], [this.le(1) + 0.1, 1], [this.le(1) + 0.5, 0, ease.inCubic]]));
    const shear = keys(t, [[0, 0], [s('shear') - 0.1, 0], [s('shear') + 0.6, 1, ease.outCubic], [s('upfront'), 1], [s('upfront') + 1, 0]]);
    const bob = keys(t, [[0, 0], [s('lift') - 0.1, 0], [s('lift') + 0.6, 1, ease.outCubic], [s('upfront'), 1], [s('upfront') + 1, 0]]);
    const swirl = keys(t, [[0, 0], [s('swirl') - 0.1, 0], [s('swirl') + 1.2, 1, ease.outCubic], [s('upfront'), 1], [s('upfront') + 1, 0]]);
    // the monitor
    const mon = this.monState(t);
    // the camera pushes into the screen on "picture": the real render takes over the frame, then shrinks back onto the monitor
    const heroB = t < s('picture') ? 0 : 1;
    this.st = {
      heroA, heroBlk: blk, heroDis: dis, heroPush: 1 + 0.05 * ease.outQuad(clamp(t / (nm + 1))),
      eroGrow, scaGrow, mixCol, heat, fam, orbs, famAll: 1, drift: [shear, bob], swirl,
      mon,
      monScale: keys(t, [[0, 1], [L(1) + 0.1, 1], [L(1) + 0.6, 0, ease.inCubic], [L(2) - 0.2, 0], [L(2) + 0.5, 1, ease.outBack], [s('upfront') - 0.15, 1], [s('upfront') + 0.35, 0, ease.inCubic], [L(12) - 0.2, 0], [L(12) + 0.5, 1, ease.outBack]]),
      heroB,
      stage: t < L(4) ? 0 : t < L(5) ? 1 : t < L(6) ? 2 : t < L(7) ? 3 : t < L(8) ? 4 : t < L(9) ? 5 : 0,
      counter: 0,
    };
    const st = this.st;
    st.counter = Math.round(2867200 * ease.outExpo(clamp((t - 0.08) / (s('million') + 0.35 - 0.08))));
    // stage 2 counts up from the scaffold's cells to the density volume's
    if (t >= L(5) - 0.1 && t < L(7)) st.counter = Math.round(lerp(1003520, 2867200, ease.outCubic(clamp((t - this.s('noise')) / (this.s('million5') - this.s('noise') + 0.2)))));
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
    rot = keys(t, [[0, -0.2], [L(7) - 0.2, -0.2], [L(7) + 0.7, -1.05, ease.inOutCubic], [L(9) - 0.5, -1.05], [L(9) + 0.3, -0.2, ease.inOutCubic]]);
    if (t >= r0 && t < s('thats')) {
      a = b = 'v_light_gold_1280'; mix = 0; reveal = clamp((t - (s('every') + 0.1)) / (r1 - s('every') - 0.1));
      pix = 60;
      const steps: [number, number][] = [[s('finish', -0.05), 30], [s('light8'), 15], [s('shafts'), 8], [s('bloom'), 4], [s('grain'), 2], [s('thats') - 0.3, 1]];
      for (const [tt, p] of steps) if (t >= tt) pix = p;
      if (t >= s('finish') - 0.05) reveal = 1;
      if (t >= s('grain') && t < s('thats')) flash = 0.08;
    }
    // the picture lands: a flash
    if (t >= s('picture') && t < s('picture') + 0.4) flash = 0.35 * (1 - (t - s('picture')) / 0.4);
    if (t >= s('thats') && t < L(9)) { a = b = 'v_light_gold_1280'; pix = 1; reveal = 1; }
    // motion frames cross-fade through the "it moves" beat
    if (t >= L(9) && t < L(11)) {
      const u = clamp((t - (L(9) + 0.3)) / (this.le(9) - L(9) - 0.5)) * 5, k = Math.min(4, Math.floor(u));
      a = `mv_${k}`; b = `mv_${k + 1}`; mix = ease.inOutQuad(u - k); pix = 1; reveal = 1;
      if (u >= 5) { a = 'mv_5'; b = 'mv_5'; mix = 0; }
    }
    return { a, b, mix, pix, reveal, crop, bright: 1.15, flash, rot };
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
    for (const m of [E, S]) { m.uniforms.uTime!.value = t; (m.uniforms.uDrift!.value as THREE.Vector3).set(st.drift[0] * 1.5, 0.22 + st.drift[1] * 1.0, 0); }
    const sw = st.swirl * 0.35 * Math.sin(t * 0.9);
    for (const m of [this.meshEro, this.meshSca]) m.rotation.y = sw;
    // family models in a row along the back of the platform
    this.fam.forEach((f, i) => {
      const g = st.fam[i]!;
      f.mesh.visible = g > 0.002;
      f.mesh.scale.setScalar(f.scale);
      f.mesh.position.set((i - 3.5) * 20, 0, -34);
      const u = (f.mesh.material as THREE.ShaderMaterial).uniforms; u.uGrow!.value = g; u.uTime!.value = t;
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
    mon.mat.uniforms.uA!.value = this.tex[mm.a] ?? mon.blank; mon.mat.uniforms.uB!.value = this.tex[mm.b] ?? mon.blank;
    mon.mat.uniforms.uMix!.value = mm.mix; mon.mat.uniforms.uPix!.value = mm.pix; mon.mat.uniforms.uReveal!.value = mm.reveal; mon.mat.uniforms.uCrop!.value = mm.crop;
    mon.mat.uniforms.uBright!.value = mm.bright; mon.mat.uniforms.uTime!.value = t; mon.mat.uniforms.uFlash!.value = mm.flash;
    mon.group.rotation.y = mm.rot;
    mon.group.scale.setScalar(Math.max(0.001, st.monScale)); mon.group.visible = st.monScale > 0.01;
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
    const nm = this.s('numbers'), p = this.s('picture');
    if (t < nm + 0.5) return true;
    if (t > p + 0.45 && t < this.ls(9) + 0.05) return true;
    if (t > this.ctx.end - 0.55) return true;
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
      this.wireBox(a, b, mint as [number, number, number], 0.65 * boxA, 1.8);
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
          lb.seg(A.x, A.y, A.z, B.x, B.y, B.z, 1.2, butter[0], butter[1], butter[2], 0.6 * bA);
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
        // the block has "arrived" when its random number is below the reveal
        const h = (i * 0.7548776662 + (rows - 1 - j) * 0.569840291) % 1, arrived = st.reveal >= 0.999 ? 1 : (h < st.reveal ? 1 : 0), fresh = arrived && Math.abs(h - st.reveal) < 0.07 ? 1 : 0;
        const a = (0.16 + 0.45 * arrived + 0.5 * fresh) * rA;
        lb.seg(E.x, E.y, E.z, P.x, P.y, P.z, 1.0, butter[0] * 0.5, butter[1] * 0.5, butter[2] * 0.5, 0.18 * rA);
        const Q = P.clone().addScaledVector(d, hit);
        lb.seg(P.x, P.y, P.z, Q.x, Q.y, Q.z, 1.3 + 1.2 * fresh, mint[0], mint[1], mint[2], a);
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
    this.hudSweep(c, t);
    this.hudStages(c, t);
    this.hudMoves(c, t);
    this.hudCatch(c, t);
    this.hudTry(c, t);
    this.captions(c, t);
    this.tags(c, t);
    const s = (k: string) => this.s(k);
    subscribe(c, t, s('subscribe') - 0.1, s('subscribe') + 3.3, { x: W / 2, y: 770, s: 0.92, dark: true });
  }

  /** a few pixel sparkles drifting up: the air is never still */
  sparkles(c: C, t: number) {
    if (t < 4.6 || t > this.ctx.end - 0.5) return;
    c.save();
    const cols = [BUTTER, MINT, BONE, CORAL];
    for (let i = 0; i < 46; i++) {
      const sp = 14 + 22 * hash(i, 1), x = (hash(i, 2) * W + t * (6 + 10 * hash(i, 3))) % W, y = (H + 40 - ((hash(i, 4) * H + t * sp) % (H + 80)));
      const tw = 0.5 + 0.5 * Math.sin(t * (1.5 + 2 * hash(i, 5)) + i), sz = 3 + Math.floor(hash(i, 6) * 3) * 2;
      c.globalAlpha = 0.18 + 0.4 * tw * hash(i, 7);
      c.fillStyle = cols[i % 4]!;
      c.fillRect(Math.round(x / 3) * 3, Math.round(y / 3) * 3, sz, sz);
    }
    c.restore();
  }

  /** "picture": the real render takes the whole frame, then shrinks back onto the monitor as the camera pulls out */
  hero2(c: C, t: number) {
    const img = this.heroImg;
    const t0 = this.s('picture') + 0.05, t1 = this.ls(9) + 0.05, t2 = this.ls(9) + 1.1;
    if (!img || t < t0 || t > t2) return;
    const appear = ease.outCubic(clamp((t - t0) / 0.35));
    const k = ease.inOutCubic(clamp((t - t1) / (t2 - t1)));
    // the monitor's screen in the frame (for the shrink)
    const mon = this.monitor, cc = mon.screen.getWorldPosition(new THREE.Vector3());
    const hw = (MON_W / 2) * mon.group.scale.x, hh = (MON_H / 2) * mon.group.scale.x, q = mon.group.getWorldQuaternion(new THREE.Quaternion());
    const rgt = V3(1, 0, 0).applyQuaternion(q), up = V3(0, 1, 0);
    const P = [-1, 1].map((sy) => [-1, 1].map((sx) => this.proj(cc.clone().addScaledVector(rgt, sx * hw).addScaledVector(up, sy * hh)))).flat();
    const x0 = Math.min(...P.map((p) => p.x)), x1 = Math.max(...P.map((p) => p.x)), y0 = Math.min(...P.map((p) => p.y)), y1 = Math.max(...P.map((p) => p.y));
    const rx = lerp(0, x0, k), ry = lerp(0, y0, k), rw = lerp(W, x1 - x0, k), rh = lerp(H, y1 - y0, k);
    c.save();
    c.globalAlpha = appear * (1 - clamp((k - 0.88) / 0.12));
    c.drawImage(img, rx, ry, rw, rh);
    c.restore();
  }

  /** the last picture is the first one: the real cloud grows out of the monitor and fills the frame (bookend of the hook) */
  heroEnd(c: C, t: number) {
    const img = this.heroImg, end = this.ctx.end, t0 = end - 1.5;
    if (!img || t < t0) return;
    const k = ease.inOutCubic(clamp((t - t0) / 0.7));
    const mon = this.monitor, cc = mon.screen.getWorldPosition(new THREE.Vector3());
    const hw = (MON_W / 2) * mon.group.scale.x, hh = (MON_H / 2) * mon.group.scale.x, q = mon.group.getWorldQuaternion(new THREE.Quaternion());
    const rgt = V3(1, 0, 0).applyQuaternion(q), up = V3(0, 1, 0);
    const P = [-1, 1].map((sy) => [-1, 1].map((sx) => this.proj(cc.clone().addScaledVector(rgt, sx * hw).addScaledVector(up, sy * hh)))).flat();
    const x0 = Math.min(...P.map((p) => p.x)), x1 = Math.max(...P.map((p) => p.x)), y0 = Math.min(...P.map((p) => p.y)), y1 = Math.max(...P.map((p) => p.y));
    const push = 1 + 0.03 * clamp((t - t0 - 0.7) / 1.0);
    const rw = lerp(x1 - x0, W * push, k), rh = lerp(y1 - y0, H * push, k), rx = lerp(x0, (W - W * push) * 0.46, k), ry = lerp(y0, (H - H * push) * 0.5, k);
    c.save(); c.globalAlpha = clamp((t - t0) / 0.15);
    c.drawImage(img, rx, ry, rw, rh);
    c.restore();
  }

  /** five tabs, the stage readouts, the project's own pass label under the monitor */
  hudStages(c: C, t: number) {
    const L = (i: number) => this.ls(i), s = (k: string) => this.s(k);
    const t0 = s('stages') - 0.35, t1 = L(9) - 0.3;
    if (t < t0 || t > t1 + 0.4) return;
    const out = 1 - clamp((t - t1) / 0.4);
    const names = ['SCAFFOLD', 'EROSION', 'LIGHT', 'RAY MARCH', 'FINISH'], st = this.st.stage;
    const gap = 10, cw = (W - 2 * M - gap * 4) / 5;
    c.save(); c.globalAlpha = out;
    names.forEach((n, i) => {
      const k = ease.outBack(clamp((t - t0 - i * 0.11) / 0.3));
      if (k <= 0) return;
      const x = M + i * (cw + gap), y = 56, active = st === i + 1, done = st > i + 1 && st !== 0;
      c.save(); c.translate(x + cw / 2, y + 42); c.scale(0.82 + 0.18 * k, 0.82 + 0.18 * k); c.translate(-(x + cw / 2), -(y + 42)); c.globalAlpha *= clamp(k * 2);
      pxPanel(c, x, y, cw, 84, { fill: active ? BUTTER : done ? 'rgba(110,231,216,0.2)' : 'rgba(36,27,58,0.88)', line: active ? BONE : done ? MINT : GRAPH });
      const ink = active ? INK : done ? MINT : ASH;
      pxText(c, String(i + 1), x + 24, y + 22, 6, ink);
      pxText(c, n, x + 24 + 6 * 6 + 14, y + 29, 4, ink, { tracking: 1 });
      if (done) pxText(c, '✓', x + cw - 52, y + 22, 5, MINT);
      c.restore();
    });
    // the readout of the stage
    const A = 'rgba(36,27,58,0.9)';
    if (st === 1) {
      const n = Math.round(225 * ease.outCubic(clamp((t - L(4) - 0.2) / (s('ellipsoids') - L(4) + 0.2))));
      readout(c, 'ELLIPSOIDS · SEED 18', String(n), W - M, 170, { cell: 9, align: 'right', col: CORAL, sub: 'GRID 112 × 80 × 112 = 1,003,520 CELLS', fill: A });
    } else if (st === 2) {
      readout(c, 'DENSITY VOLUME', '160 × 112 × 160', W - M, 170, { cell: 7, align: 'right', col: BONE, sub: thousands(this.st.counter) + ' CELLS', fill: A });
    } else if (st === 3) {
      readout(c, 'LIGHT CACHE', '96 × 72 × 96', W - M, 170, { cell: 8, align: 'right', col: BUTTER, sub: '663,552 CELLS · SUN AND SKY VISIBILITY', fill: A });
    } else if (st === 4) {
      readout(c, 'ONE RAY PER PIXEL', '16 × 9', W - M, 170, { cell: 9, align: 'right', col: MINT, sub: 'ILLUSTRATION: 144 OF THE RAYS', fill: A });
    } else if (st === 5) {
      const items: [string, number][] = [['AIR SHAFTS', s('shafts')], ['BLOOM', s('bloom')], ['GRAIN', s('grain')]];
      items.forEach(([l, t1], i) => {
        const k = ease.outBack(clamp((t - t1 + 0.1) / 0.3));
        if (k <= 0) return;
        readout(c, 'FINISH', l, W - M, 170 + i * 128, { cell: 7, align: 'right', col: i === 0 ? BUTTER : i === 1 ? CORAL : MINT, a: clamp(k * 2), punch: 0.86 + 0.14 * k, fill: A });
      });
    }
    c.restore();
    // the project's own pass label (formulas from the studio panel, examples/experiences.mjs)
    const lab: [number, string, string][] = [
      [L(4), 'PASS 5 · SEED GEOMETRY', 'd = rmin * (1 - |p - c| / r)'], [s('blends'), 'PASS 1 · SMOOTH UNION', 'max(a, b) + h^2 / (4k)'],
      [L(5), 'PASS 6 · DENSITY SAMPLES', 'rho = smoothstep(-.018, .181, d)'], [s('carves'), 'PASS 2 · VOLUME SECTION', "d' = d + eps * dd"],
      [L(6), 'PASS 3 · SUN TRANSMITTANCE', 'T = exp(-int sigma * rho ds)'], [L(7), 'PASS 4 · DIRECT LIGHT, LEFT', 'sum w_i * exp(-k_i * tau)'],
    ];
    let cur = -1; lab.forEach((l, i) => { if (t >= l[0] - 0.1) cur = i; });
    if (cur >= 0 && t < s('every') - 0.4) {
      const [t00, a1, a2] = lab[cur]!;
      const k = clamp((t - t00 + 0.1) / 0.25);
      c.save(); c.globalAlpha = k * out;
      pxTag(c, `PROJECT'S OWN ${a1}`, W - M, 846, { cell: 3, align: 'right', col: BUTTER });
      pxTag(c, a2, W - M, 892, { cell: 3, align: 'right', col: BONE, fill: 'rgba(20,12,40,0.92)' });
      c.restore();
    }
  }

  /** wind / shear / lift / swirl sliders and the "no fluid solver" card */
  hudMoves(c: C, t: number) {
    const s = (k: string) => this.s(k), L = (i: number) => this.ls(i);
    const t0 = s('moves') - 0.1, t1 = this.le(9) + 0.3;
    if (t < t0 || t > t1) return;
    const a = clamp((t - t0) / 0.25) * (1 - clamp((t - (t1 - 0.4)) / 0.4));
    c.save(); c.globalAlpha = a;
    // sliders: the ranges are the README's (wind 0-24, shear -2..2, lift 0-2, swirl 0-2)
    const rows: [string, string, number, number, string][] = [
      ['WIND', '0 - 24', s('wind'), 0.38, '9'], ['SHEAR', '-2 - 2', s('shear'), 0.8, '+1.2'], ['LIFT', '0 - 2', s('lift'), 0.7, '1.4'], ['SWIRL', '0 - 2', s('swirl'), 0.46, '0.9'],
    ];
    const x0 = M, y0 = 56, w = 620;
    pxPanel(c, x0, y0, w, 330, { fill: 'rgba(36,27,58,0.9)', line: GRAPH });
    rows.forEach(([n, rg, tt, v, val], i) => {
      const y = y0 + 34 + i * 76, k = ease.outCubic(clamp((t - tt + 0.1) / 0.5)), on = t >= tt - 0.1;
      pxText(c, n, x0 + 28, y, 5, on ? BONE : ASH, { tracking: 1 });
      pxText(c, rg, x0 + 28, y + 46, 3, ASH);
      const bx = x0 + 230, bw = 330;
      c.fillStyle = 'rgba(255,244,230,0.18)'; c.fillRect(bx, y + 14, bw, 10);
      c.fillStyle = on ? [CORAL, MINT, BUTTER, ASH][i]! : GRAPH; c.fillRect(bx, y + 14, bw * v * k, 10);
      c.fillStyle = BONE; c.fillRect(bx + bw * v * k - 8, y + 4, 16, 30);
      if (on) pxText(c, val, bx + bw - 6, y + 44, 3, BONE, { align: 'right' });
    });
    pxTag(c, 'ILLUSTRATION: SLIDERS (RANGES FROM THE README)', x0, y0 + 346, { cell: 3, col: BUTTER });
    // "no fluid solver": a coordinate grid warped by a time-varying field
    const k2 = clamp((t - s('upfront') + 0.1) / 0.3);
    if (k2 > 0) {
      c.globalAlpha = a * k2;
      const px = W - M - 700, py = 250;
      pxPanel(c, px, py, 700, 420, { fill: 'rgba(36,27,58,0.93)', line: ROSE });
      const cols = 20, rws = 10, gx = px + 60, gy = py + 130, cw = 29, ch = 26;
      for (let j = 0; j <= rws; j++) for (let i = 0; i <= cols; i++) {
        const wx = Math.sin(t * 1.3 + j * 0.55 + i * 0.12) * 7 * k2, wy = Math.sin(t * 1.1 + i * 0.5 + j * 0.2) * 6 * k2;
        c.fillStyle = (i + j) % 7 === 0 ? BUTTER : MINT; c.globalAlpha = a * k2 * ((i + j) % 7 === 0 ? 1 : 0.55);
        c.fillRect(gx + i * cw + wx - 2, gy + j * ch + wy - 2, 5, 5);
      }
      c.globalAlpha = a * k2;
      pxText(c, 'NO FLUID SOLVER', px + 30, py + 28, 5, BONE, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.7 });
      // the strike through "FLUID SOLVER"
      const sk = clamp((t - s('solver') + 0.3) / 0.25);
      c.fillStyle = ROSE; c.fillRect(px + 30 + 3 * 36, py + 28 + 17, 12 * 36 * sk, 6);
      pxText(c, 'TIME-VARYING COORDINATE FIELD', px + 30, py + 70, 3, MINT, { tracking: 1, alpha: clamp((t - s('timevarying') + 0.1) / 0.3) });
      pxTag(c, 'ILLUSTRATION', px, py + 436, { cell: 3, col: BUTTER });
    }
    c.restore();
  }

  /** the catch: the engine's own error text, an opaque picture on a checkerboard, no frame rate */
  hudCatch(c: C, t: number) {
    const s = (k: string) => this.s(k), L = (i: number) => this.ls(i);
    const t0 = s('catch') - 0.1, t1 = L(11) - 0.2;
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
      const x = M, y = 210, w = 760, h = 190, end = card(x, y, w, h, s('webgl') - 0.1, CORAL);
      if (end) {
        pxText(c, 'WEBGL 2 ONLY', x + 26, y + 24, 6, CORAL, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.7 });
        c.font = font(F.mono(500), 25); c.fillStyle = BONE; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
        c.fillText('Cloud Lab needs WebGL 2. Enable graphics', x + 26, y + 112);
        c.fillText('acceleration and reload.', x + 26, y + 146);
        end();
        pxTag(c, "THE ENGINE'S OWN ERROR MESSAGE", x, y + h + 14, { cell: 3, col: BUTTER });
      }
    }
    // 2: opaque, sky included: the picture over a transparency checkerboard hides it
    {
      const x = M, y = 450, w = 760, h = 250, end = card(x, y, w, h, s('opaque') - 0.15, MINT);
      if (end) {
        pxText(c, 'OPAQUE RGB, SKY INCLUDED', x + 26, y + 24, 5, MINT, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.7 });
        const bx = x + 26, by = y + 84, bw = 304, bh = 128;
        for (let j = 0; j < 8; j++) for (let i = 0; i < 19; i++) { c.fillStyle = (i + j) % 2 ? '#8d85a8' : '#c9c3d9'; c.fillRect(bx + i * 16, by + j * 16, 16, 16); }
        const im = this.heroImg, pop = ease.outCubic(clamp((t - s('sky') + 0.2) / 0.5));
        if (im) { c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip(); c.globalAlpha *= pop; c.drawImage(im, bx, by, bw, bh); c.restore(); }
        pxText(c, 'NO ALPHA:', bx + bw + 30, by + 6, 4, ASH);
        pxText(c, 'A BACKGROUND,', bx + bw + 30, by + 6 + 46, 4, BONE);
        pxText(c, 'NOT A LAYER', bx + bw + 30, by + 6 + 92, 4, BONE);
        end();
      }
    }
    // 3: no frame rate
    {
      const x = M, y = 740, w = 760, h = 130, end = card(x, y, w, h, s('frame') - 0.1, BUTTER);
      if (end) {
        const blink = Math.floor(t * 3) % 2 === 0;
        pxText(c, 'FPS:', x + 26, y + 30, 8, BUTTER, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.8 });
        pxText(c, blink ? '???_' : '???', x + 26 + 5 * 6 * 8 + 10, y + 30, 8, BONE, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.8 });
        pxText(c, 'THE README GIVES NO FRAME RATE', x + 26, y + 100, 3, ASH, { tracking: 1 });
        end();
      }
    }
    c.restore();
  }

  /** try it: a terminal with the README's own calls */
  hudTry(c: C, t: number) {
    const s = (k: string) => this.s(k), L = (i: number) => this.ls(i);
    const t0 = s('try') - 0.15, t1 = L(12) - 0.1;
    if (t < t0 || t > t1 + 0.4) return;
    const out = 1 - clamp((t - t1) / 0.4), k0 = ease.outCubic(clamp((t - t0) / 0.3));
    c.save(); c.globalAlpha = out * k0;
    const x = 150, y = 150, w = 1620, h = 540;
    pxPanel(c, x, y, w, h, { fill: 'rgba(24,17,44,0.95)', line: GRAPH });
    c.fillStyle = 'rgba(255,244,230,0.12)'; c.fillRect(x + 8, y + 8, w - 16, 52);
    for (let i = 0; i < 3; i++) { c.fillStyle = [ROSE, BUTTER, MINT][i]!; c.fillRect(x + 30 + i * 36, y + 24, 20, 20); }
    pxText(c, 'TERMINAL · ILLUSTRATION', x + w - 30, y + 20, 3, ASH, { align: 'right', tracking: 1 });
    c.font = font(F.mono(500), 29); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    const cw = 17.4;
    type Seg = [string, string];
    const lines: { segs: Seg[]; t0: number; t1: number }[] = [
      { segs: [['$ ', ASH], ['cp -r cloud-lab/engine ./site/engine', BONE]], t0: s('copy') - 0.05, t1: s('folder') + 0.3 },
      { segs: [['$ ', ASH], ['python3 -m http.server 8765 --bind 127.0.0.1', BONE]], t0: s('serve') - 0.05, t1: s('http') + 0.5 },
      { segs: [['import ', CORAL], ['{ createCloudRenderer, scene, frame } ', BONE], ['from ', CORAL], ["'./engine/index.mjs'", BUTTER]], t0: s('call') - 0.1, t1: s('call') + 1.0 },
      { segs: [['const ', CORAL], ['renderer = await createCloudRenderer(canvas)', BONE]], t0: s('call') + 0.3, t1: s('functions') + 0.2 },
      { segs: [['const ', CORAL], ['sky = scene({ cloud: ', BONE], ["'cumulus'", BUTTER], [', lighting: ', BONE], ["'gold'", BUTTER], [', seed: 18 })', BONE]], t0: s('call') + 0.6, t1: s('functions') + 0.5 },
      { segs: [['renderer', BONE], ['.draw(sky, camera, ms / 1000)', BONE]], t0: s('functions') + 0.2, t1: s('functions') + 0.9 },
    ];
    lines.forEach((ln, li) => {
      const total = ln.segs.reduce((a, [tx]) => a + tx.length, 0), p = clamp((t - ln.t0) / Math.max(0.2, ln.t1 - ln.t0)), shown = Math.ceil(total * p);
      if (p <= 0) return;
      let used = 0, cx = x + 34;
      const yy = y + 118 + li * 58;
      for (const [tx, col] of ln.segs) {
        const n = Math.max(0, Math.min(tx.length, shown - used));
        c.fillStyle = col; c.fillText(tx.slice(0, n), cx, yy);
        cx += tx.length * cw; used += tx.length;
      }
      if (p < 1 || (li === lines.length - 1 && Math.floor(t * 3) % 2 === 0)) { c.fillStyle = BUTTER; c.fillRect(x + 34 + shown * cw * (total ? 1 : 0) - (shown - Math.min(shown, total)) * cw + 3, yy - 24, 14, 30); }
    });
    pxTag(c, 'FROM THE README · ILLUSTRATION: TERMINAL', x, y + h + 18, { cell: 3, col: BUTTER });
    c.restore();
    // "no build step" stamp
    const ts = s('build11') - 0.05;
    if (t >= ts) {
      const k = clamp((t - ts) / 0.22), pop = 1 + 0.5 * (1 - ease.outCubic(k));
      c.save(); c.globalAlpha = out * clamp(k * 3); c.translate(W / 2 + 280, 760); c.rotate(-0.07); c.scale(pop, pop);
      pxPanel(c, -330, -64, 660, 128, { fill: 'rgba(36,27,58,0.95)', line: MINT, g: 8 });
      pxText(c, 'NO BUILD STEP', 0, -30, 8, MINT, { align: 'center', shadow: 'rgba(20,12,40,0.9)', shadowK: 0.8 });
      c.restore();
    }
  }

  /** the real picture, pixelated and dissolved into blocks */
  hero(c: C, t: number) {
    const st = this.st, img = this.heroImg;
    if (!img || st.heroA <= 0) return;
    c.save();
    const iw = img.width, ih = img.height, push = st.heroPush;
    const dw = W * push, dh = H * push, dx = (W - dw) * 0.46, dy = (H - dh) * 0.5;
    const blk = st.heroBlk;
    if (blk <= 1) c.drawImage(img, dx, dy, dw, dh);
    else {
      const sw = Math.ceil(W / blk), sh = Math.ceil(H / blk), p = this.pxc;
      p.width = sw; p.height = sh;
      const pc = p.getContext('2d')!;
      pc.imageSmoothingEnabled = true; pc.drawImage(img, 0, 0, iw, ih, dx / blk, dy / blk, dw / blk, dh / blk);
      c.imageSmoothingEnabled = false; c.drawImage(p, 0, 0, sw, sh, 0, 0, sw * blk, sh * blk);
      c.imageSmoothingEnabled = true;
    }
    // the dissolve: blocks vanish in random order
    if (st.heroDis > 0) {
      const b = 32, cols = Math.ceil(W / b), rows = Math.ceil(H / b);
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const h = hash(x, y, 3) * 0.75 + (x / cols) * 0.25;
        if (h < st.heroDis * 1.25) c.fillRect(x * b, y * b, b, b);
      }
      c.globalCompositeOperation = 'source-over';
    }
    c.restore();
    void t;
  }

  /** frame 0: the counter that rolls up to almost three million */
  hudHook(c: C, t: number) {
    const st = this.st, s = (k: string) => this.s(k);
    const a = clamp((t - 0.05) / 0.2) * (1 - clamp((t - (this.s('cloudlab') - 0.3)) / 0.4));
    if (a <= 0) return;
    const hit = t > s('million') + 0.3 ? Math.pow(0.5, (t - s('million') - 0.3) / 0.12) : 0;
    const v = st.counter;
    readout(c, 'DENSITY CELLS', thousands(v), W - M, 56, { cell: 9, lcell: 3, align: 'right', a, punch: 1 + 0.06 * hit, col: hit > 0.05 ? BUTTER : BONE, sub: '160 × 112 × 160' });
  }

  /** the title lockup on "Cloud Lab" (at the start and again at the end) */
  hudTitle(c: C, t: number) {
    this.title(c, t, this.s('cloudlab'), this.ls(1) + 0.3, 'A REAL-TIME VOLUMETRIC CLOUD RENDERER FOR WEBGL 2', 'BY LOVIS ODIN · MIT LICENSE', 128);
    this.title(c, t, this.s('cloud12'), this.ctx.end - 1.7, 'FREE · OPEN SOURCE · MIT LICENSE', 'BY LOVIS ODIN', 150);
  }
  title(c: C, t: number, t0: number, t1: number, l1: string, l2: string, y0: number) {
    const a = clamp((t - t0 + 0.1) / 0.2) * (1 - clamp((t - t1) / 0.35));
    if (a <= 0) return;
    c.save(); c.globalAlpha = a;
    const band = c.createLinearGradient(0, 0, 0, 420);
    band.addColorStop(0, 'rgba(36,27,58,0.72)'); band.addColorStop(1, 'rgba(36,27,58,0)');
    c.fillStyle = band; c.fillRect(0, 0, W, 420);
    const title = 'CLOUD LAB', cell = 15;
    pxText(c, title, W / 2, y0, cell, BONE, {
      align: 'center', shadow: 'rgba(20,12,40,0.9)', shadowK: 1.0, gap: 0.08,
      per: (i) => { const k = clamp((t - t0 - i * 0.045) / 0.22); return { dy: (1 - ease.outBack(k)) * -6, a: clamp(k * 3), s: 0.7 + 0.3 * ease.outBack(k) }; },
    });
    const k2 = clamp((t - t0 - 0.5) / 0.4);
    pxText(c, l1, W / 2, y0 + 7 * cell + 26, 4, BONE, { align: 'center', alpha: k2, tracking: 1, shadow: 'rgba(20,12,40,0.9)', shadowK: 0.6 });
    pxText(c, l2, W / 2, y0 + 7 * cell + 26 + 52, 4, BUTTER, { align: 'center', alpha: k2, tracking: 1, shadow: 'rgba(20,12,40,0.9)', shadowK: 0.6 });
    c.restore();
  }

  /** eight families, seven suns, a seed: the "select" strip */
  hudFamilies(c: C, t: number) {
    const st = this.st, s = (k: string) => this.s(k);
    const t0 = s('pick'), a = clamp((t - t0 + 0.1) / 0.2) * (1 - clamp((t - (this.le(1) + 0.3)) / 0.4));
    if (a <= 0) return;
    c.save(); c.globalAlpha = a;
    const chips: [string, string, number][] = [['CLOUD', '×8', s('eight')], ['LIGHT', '×7', s('seven')], ['SEED', '18', s('seed')]];
    chips.forEach(([l, v, t1], i) => {
      const k = ease.outBack(clamp((t - t1 + 0.05) / 0.3));
      if (k <= 0) return;
      const val = i === 2 && t < t1 + 0.7 ? String(Math.floor(hash(Math.floor(t * 18), 3) * 90) + 10) : v;
      readout(c, l, val, M + i * 250, 56, { cell: 9, lcell: 3, a: clamp(k * 2), punch: 0.85 + 0.15 * k, col: i === 0 ? CORAL : i === 1 ? BUTTER : MINT });
    });
    // each model gets the engine's real render of that family on a little card, and its name
    FAMS.forEach((fm, i) => {
      const g = st.fam[i]!;
      if (g < 0.4) return;
      const k = ease.outBack(clamp((g - 0.4) / 0.6));
      const p = this.proj(V3((i - 3.5) * 20, 31, -34)), im = this.tex[FAM_IMG[i]!]?.image as HTMLImageElement | undefined;
      const cw = 170, ch = 96;
      c.save(); c.translate(p.x, p.y); c.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k); c.globalAlpha *= clamp(k * 2);
      pxPanel(c, -cw / 2 - 6, -ch / 2 - 6, cw + 12, ch + 12, { fill: INK, line: i % 2 ? BUTTER : CORAL, g: 4 });
      if (im) c.drawImage(im, -cw / 2, -ch / 2, cw, ch);
      pxText(c, fm.name, 0, -ch / 2 - 40, 3, BONE, { align: 'center', shadow: 'rgba(20,12,40,0.9)', tracking: 1 });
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

  /** the lights: rig name, bearing / elevation, seven pips */
  hudSweep(c: C, t: number) {
    const s = (k: string) => this.s(k);
    const a = clamp((t - s('high') + 0.4) / 0.3) * (1 - clamp((t - (s('stays') + 0.9)) / 0.4));
    if (a <= 0) return;
    const [ra, rb, rk] = this.rigAt(t), r = RIGS[rk > 0.5 ? rb : ra]!, rs = this.rs;
    c.save(); c.globalAlpha = a;
    pxPanel(c, M, 56, 640, 176, { fill: 'rgba(36,27,58,0.9)', line: r.acc });
    pxText(c, r.name, M + 28, 56 + 26, 9, BONE, { shadow: 'rgba(20,12,40,0.9)', shadowK: 0.8 });
    pxText(c, `BEARING ${Math.round(rs.brg)}°   ELEVATION ${Math.round(rs.el)}°`, M + 28, 56 + 26 + 63 + 18, 3, ASH, { tracking: 1 });
    for (let i = 0; i < 7; i++) {
      const on = i === (rk > 0.5 ? rb : ra);
      c.fillStyle = on ? RIGS[i]!.acc : 'rgba(255,244,230,0.22)';
      c.fillRect(M + 28 + i * 40, 56 + 150, 28, on ? 14 : 8);
    }
    c.restore();
  }

  /** source / illustration tags above the captions */
  tags(c: C, t: number) {
    const s = (k: string) => this.s(k);
    const real = (t > s('free') - 0.3 && t < this.ls(4) - 0.2) || t > this.ls(4) - 0.2;
    if (real) pxTag(c, 'RENDERED WITH CLOUD LAB · LOVIS ODIN · MIT', M, 892, { cell: 3, a: 0.9 });
    if (t > s('cloudlab') + 0.2 && t < this.ls(12)) pxTag(c, 'ILLUSTRATION: ENGINE DATA, 1/2 RESOLUTION', M, 846, { cell: 3, a: 0.9, col: BUTTER });
  }

  override postX(f: Frame): PostOverrides {
    const t = f.t, end = this.ctx.end;
    const nm = this.s('million');
    const pk = (t0: number, hl: number) => (t > t0 ? Math.pow(0.5, (t - t0) / hl) : 0);
    const a = pk(nm + 0.3, 0.1);
    return { zoom: 1 + 0.03 * a, flash: 0.1 * a, fade: clamp((t - (end - 0.8)) / 0.8) };
  }
}
