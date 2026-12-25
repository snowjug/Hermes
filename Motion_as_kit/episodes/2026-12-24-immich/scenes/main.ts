// Immich video (theme `keepsake`): one 3D swarm of photo cards that regroups for every beat (search results, a halo,
// a flight into your own server, a phone backup, the timeline, faces, a map, stacks, a vortex), with the recreated app UI
// drawn over it. One continuous plate; pure functions of time.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { FSPass, makeRT, clearRT, W, H } from '@engine/gl';
import { clamp, ease, hash, lerp } from '@engine/util';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { font } from '@engine/type';
import { HEX } from '@engine/palette';
import * as U from '@ep/ui';
import * as P from '@ep/panels';
import * as S from '@ep/swarm';
import { K, print } from '@ep/atlas';
import script from '@ep/script.json';

type C = CanvasRenderingContext2D;

const DOGS = [16, 32, 0, 48, 64, 80]; // card 0 (the hero print) takes the middle of the results
const CAKES = [3, 19, 35, 51, 67, 83];
/** map pins in the plane's own units (u right, v up) */
const PIN_UV: [number, number][] = [[-3.7, -0.9], [-1.6, 1.9], [0.8, -1.5], [3.3, 0.8], [0.4, 2.7]];
const MAP_AT: [number, number, number] = [0, -1.25, -1.6];
const MAP_RX = -0.92;

export default class ImmichMain extends Stage {
  private world!: S.World;
  private beats: S.Beat[] = [];
  private A: P.A = {};
  private chunks: CapChunk[] = [];
  private ms!: THREE.WebGLRenderTarget;
  private cacheRT!: THREE.WebGLRenderTarget;
  private cacheKey = -1;
  private fast: [number, number][] = [];
  private pts: P.Dot[] = [];
  private bgPass!: FSPass;
  private bgRT!: THREE.WebGLRenderTarget;
  private tlForm!: S.Form;
  private fore: HTMLCanvasElement[] = [];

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
      your: w(0, 'Your'), own: w(0, 'own'), computer: w(0, 'computer'), finds: w(0, 'finds'), it0: w(0, 'it'),
      no: w(1, 'No'), tagging: w(1, 'tagging'), hand: w(1, 'hand'), just: w(1, 'Just'), type: w(1, 'type'), what: w(1, 'what'), you1: w(1, 'you'), remember: w(1, 'remember'),
      nameAt: s(2) - 0.22, immich: w(2, 'Immich'), free: w(2, 'free'), open: w(2, 'open'), source: w(2, 'source'),
      thinkAt: s(3) - 0.2, think: w(3, 'Think'), google: w(3, 'Google'), photos: w(3, 'Photos'), except: w(3, 'except'), the3: w(3, 'the'), server: w(3, 'server'), is3: w(3, 'is'), yours: w(3, 'yours'),
      proofAt: s(4) - 0.2, has: w(4, 'has'), over: w(4, 'over'), stars: w(4, 'stars'), version: w(4, 'version'), christmas: w(4, 'Christmas'),
      phoneAt: s(5) - 0.25, pick: w(5, 'pick'), albums: w(5, 'albums'), newshots: w(5, 'new'), openApp: w(5, 'open'), background: w(5, 'background'),
      skips: w(6, 'skips'), duplicates: w(6, 'duplicates'), byDefault: w(6, 'default'), wifi: w(6, 'Wi-Fi'),
      tlAt: s(7) - 0.25, everything: w(7, 'Everything'), raw: w(7, 'raw'), live: w(7, 'live'),
      facesAt: s(8) - 0.2, groups: w(8, 'groups'), name: w(8, 'Name'), grandma: w(8, 'Grandma'), search: w(8, 'search'),
      mapAt: s(9) + 0.7, land: w(9, 'land'), memories: w(9, 'memories'),
      famAt: s(10) - 0.2, family: w(10, 'Family'), shared: w(10, 'shared'),
      qAt: s(11) - 0.2, so: w(11, 'So'), find: w(11, 'find'),
      numAt: s(12) - 0.15, it: w(12, 'It'), turns: w(12, 'turns'), numbers: w(12, 'numbers'), capture: w(12, 'capture'),
      your13: w(13, 'Your'), words: w(13, 'words'), become: w(13, 'become'), numbers2: w(13, 'numbers'), closest: w(13, 'closest'), come: w(13, 'come'),
      ocrAt: s(14) - 0.2, even: w(14, 'even'), read: w(14, 'read'), text: w(14, 'text'), inside: w(14, 'inside'), pictures: w(14, 'pictures'),
      v4At: s(15) - 0.2, passkeys: w(15, 'passkeys'), notifications: w(15, 'notifications'), optional: w(15, 'optional'), backup: w(15, 'backup'),
      catchAt: s(16) - 0.15, catch: w(16, 'catch'), admin: w(16, 'admin'), stays: w(16, 'stays'), docker: w(16, 'Docker'), six: w(16, '6'),
      copyAt: s(17) - 0.1, isnt: w(17, "isn't"), keep: w(17, 'keep'), their: w(17, 'Their'), probably: w(17, 'probably'),
      outAt: s(18) - 0.2, try: w(18, 'Try'), links: w(18, "link's"), sub: w(18, 'subscribe'),
    });

    this.world = new S.World();
    this.world.hideFirstUntil = 1.5;
    P.mapDraw(this.world.mapCanvas.getContext('2d')!);
    this.world.touchMap();
    this.pts = P.cloudPoints();
    this.ms = makeRT(W, H, { samples: 2 });
    this.cacheRT = makeRT(W, H);
    this.bgRT = makeRT(W / 4, H / 4);
    this.bgPass = new FSPass(/* glsl */ `
      uniform vec3 ink; uniform vec3 ink2; uniform vec3 warm; uniform vec3 cool; uniform float time; uniform vec3 page; uniform float flatK;
      uniform vec4 bok[14];
      void main() {
        vec2 p = vec2(vUv.x * 1920.0, (1.0 - vUv.y) * 1080.0);
        vec3 col = mix(ink2, ink, smoothstep(0.1, 0.95, distance(p, vec2(960.0, 430.0)) / 1100.0));
        col += warm * 0.09 * exp(-pow(distance(p, vec2(200.0, 1000.0)) / 520.0, 2.0));
        col += cool * 0.08 * exp(-pow(distance(p, vec2(1750.0, 80.0)) / 560.0, 2.0));
        for (int i = 0; i < 14; i++) {
          vec4 b = bok[i];
          float d = distance(p, b.xy);
          vec3 c = mod(float(i), 3.0) < 1.0 ? warm : (mod(float(i), 3.0) < 2.0 ? cool : vec3(1.0, 0.35, 0.4));
          col += c * b.w * 0.16 * (1.0 - smoothstep(b.z * 0.45, b.z, d));
        }
        fragColor = vec4(mix(col, page, flatK), 1.0);
      }`, {
      ink: { value: new THREE.Color(HEX.ink) }, ink2: { value: new THREE.Color(HEX.ink2) },
      warm: { value: new THREE.Color(HEX.ember) }, cool: { value: new THREE.Color(HEX.signal) }, time: { value: 0 },
      bok: { value: Array.from({ length: 14 }, () => new THREE.Vector4()) },
      page: { value: new THREE.Color('#0b0b0d') }, flatK: { value: 0 },
    });
    // out-of-focus prints close to the camera (drawn once, soft), for depth behind the flat panels
    this.fore = ([[K.sunset, 1], [K.snowman, 2], [K.cake, 0]] as const).map(([kind, v]) => {
      const cv = document.createElement('canvas'); cv.width = 520; cv.height = 420;
      const g = cv.getContext('2d')!;
      g.filter = 'blur(13px)';
      print(g, kind, v, 260, 210, 430, { shadow: 0 });
      return cv;
    });

    // ---------------- the beats of the swarm
    const [cx, cy] = S.atPx(330, 560);
    const SERVER_A: [number, number, number] = [4.55, -0.5, 0.7];
    const SERVER_B: [number, number, number] = [3.5, -0.85, 0.7];
    const tlScroll = (t: number) => {
      const u = clamp((t - A.tlAt!) / (A.facesAt! - A.tlAt!));
      return 0.2 + 5.4 * (0.35 * u + 0.65 * ease.inOutCubic(u));
    };
    const tlForm = S.timeline(tlScroll, { x0: 372, w: 1.47 });
    this.tlForm = tlForm;
    const pinsW = PIN_UV.map(([u, v]) => this.onMap(u, v));
    this.beats = [
      { at: -10, form: S.cloud(0.45) },
      { at: 0.35, form: S.row(DOGS), dur: 1.1, stagger: 0.2, arc: 1.4 },
      // the dogs hand straight over to the cakes: no scatter in between, so the second result set is seen
      { at: A.just! - 0.1, form: S.row(CAKES), dur: 1.0, stagger: 0.2, arc: 1.4 },
      { at: A.nameAt!, form: S.halo(), dur: 0.8, stagger: 0.25 },
      { at: A.thinkAt!, form: S.flow({ from: [cx, cy, 0.2], to: SERVER_A, via: [-0.2, 2.6, 1.2], t0: A.thinkAt! + 0.35, every: 0.05, step: 4, dur: 1.2, spread: [2.6, 1.4], size: 0.95, base: S.wall(0.09) }), dur: 0.9 },
      { at: A.proofAt!, form: S.wall(0.09), dur: 0.6 },
      { at: A.phoneAt!, form: S.flow({ from: [-2.55, -0.1, 1.1], to: SERVER_B, via: [0.4, 2.3, 1.6], t0: A.newshots! - 0.1, every: 0.065, step: 8, dur: 1.25, spread: [0.1, 2.0], size: 0.75, loop: 5.2, base: S.wall(0.08) }), dur: 0.9 },
      { at: A.tlAt!, form: tlForm, dur: 1.0, stagger: 0.3 },
      { at: A.facesAt!, form: S.people([[330, 610], [750, 610], [1170, 610], [1590, 610]]), dur: 1.0, stagger: 0.25 },
      // the piles clear so her photos can come up
      { at: A.search! + 0.05, form: S.wall(0.07), dur: 0.35, stagger: 0.05 },
      { at: A.mapAt!, form: S.onPins(pinsW, 16), dur: 0.8, stagger: 0.3 },
      { at: A.famAt!, form: S.stacks([[430, 620], [960, 620], [1490, 620]], 18, 1.7, S.wall(0.07)), dur: 0.7 },
      { at: A.qAt!, form: S.vortex(A.qAt!), dur: 0.6 },
      { at: A.numAt!, form: S.wall(0.05), dur: 0.6, stagger: 0.1 },
      { at: A.ocrAt!, form: S.wall(0.07), dur: 0.4, stagger: 0.1 },
      // version 4: the halo from the name reveal turns behind the three tiles
      { at: A.v4At!, form: S.halo(10.2, 5.4, 0.11, 4, 0.08), dur: 0.7 },
      // the catch: your photos circle your server; the rest of the ring stays where it is and goes dark
      { at: A.catchAt!, form: S.orbit([3.9, -0.25, 0.6], 2.3, 40, S.halo(10.2, 5.4, 0.04, 4, 0.08)), dur: 0.7, stagger: 0.2 },
      { at: A.copyAt!, form: S.stacks([[470, 560], [960, 560], [1450, 560]], 26, 2.0, S.wall(0.06)), dur: 0.8, stagger: 0.3 },
      { at: A.their! - 0.2, form: S.wall(0.045), dur: 0.5 },
      { at: A.outAt!, form: S.row(DOGS, { y: -0.12, w: 1.36, gap: 1.62, base: S.halo(9.2, 5.0, 0.12) }), dur: 0.9, stagger: 0.3 },
      // the row leaves so the subscribe card can take its place
      { at: A.sub! - 0.45, form: S.halo(9.2, 5.0, 0.12), dur: 0.5, stagger: 0.1 },
    ];

    const plan = (script as { lines: { plan: number[] }[] }).lines.map((l) => l.plan);
    this.chunks = makeChunks(L, this.ctx.audio.duration, { fam: U.BOLD, size: 50, maxW: 1200, maxWords: 4, gap: 16, plan, hold: 0.45 });

    // motion blur only where things move fast: formation changes, the flights and the card pops
    this.fast = this.beats.slice(1).map((b): [number, number] => [b.at - 0.02, b.at + (b.dur ?? 0.8) + (b.stagger ?? 0.3) + 0.02]);
    this.fast.push([A.thinkAt! + 0.3, A.proofAt!], [A.newshots! - 0.15, A.tlAt!], [A.duplicates! - 0.7, A.duplicates! + 0.6]);
    this.fast.push([A.catch! - 0.05, A.catch! + 0.25], [A.probably! - 0.05, A.probably! + 0.25], [A.qAt!, A.numAt!]);
    // the hero print shrinking, the dots and the query dot, the timeline scroll
    this.fast.push([0.98, 1.2], [A.numAt! - 0.05, A.numAt! + 2.25], [A.closest! - 0.6, A.closest! + 0.15], [A.tlAt! + 1.05, A.facesAt!], [A.catchAt! - 0.35, A.catchAt!]);
  }

  private onMap(u: number, v: number): [number, number, number] {
    return [MAP_AT[0] + u, MAP_AT[1] + v * Math.cos(MAP_RX), MAP_AT[2] + v * Math.sin(MAP_RX)];
  }

  /** camera distance: each shot pushes in slowly, then eases back before the next one */
  private camZ(t: number) {
    const A = this.A;
    // [from, to, z at from, z at to]
    const seg: [number, number, number, number][] = [
      [0, A.nameAt!, 15.2, 13.8], [A.nameAt!, A.thinkAt!, S.CAM_Z, 12.6], [A.proofAt!, A.phoneAt!, S.CAM_Z, 13.2], [A.phoneAt!, A.tlAt!, S.CAM_Z, 13.3],
      [A.mapAt!, A.famAt!, S.CAM_Z, 13.1], [A.famAt!, A.qAt!, S.CAM_Z, 13.4], [A.qAt!, A.numAt!, S.CAM_Z, 11.6], [A.v4At!, A.catchAt!, S.CAM_Z, 13.3],
      [A.catchAt!, A.copyAt!, S.CAM_Z, 13.1], [A.copyAt!, A.outAt!, S.CAM_Z, 13.4], [A.outAt!, this.ctx.audio.duration, S.CAM_Z, 13.5],
    ];
    const shot = (k: number, tt: number) => {
      const [a, b, z0, z1] = seg[k]!;
      if (tt > b) return lerp(z1, S.CAM_Z, ease.inOutQuad(clamp((tt - b) / 0.5)));
      const u = clamp((tt - a) / (b - a));
      return lerp(z0, z1, z1 < 12 ? ease.inCubic(u) : ease.inOutQuad(u));
    };
    let i = 0;
    for (let k = 1; k < seg.length; k++) if (t >= seg[k]![0]) i = k;
    const z = shot(i, t), from = seg[i]![0];
    return i > 0 && t < from + 0.5 ? lerp(shot(i - 1, from), z, ease.inOutQuad(clamp((t - from) / 0.5))) : z;
  }

  /** place the camera and props for time t */
  private stageWorld(t: number) {
    const A = this.A, w = this.world;
    const drift: [number, number] = [0.12 * Math.sin(t * 0.37), 0.08 * Math.sin(t * 0.29 + 1)];
    w.look([drift[0], drift[1], this.camZ(t)]);
    // props slide and shrink away over the first 0.35 s after their beat instead of vanishing
    const exit = (at: number, d = 0.35) => ease.inQuad(clamp((t - at) / d));
    // the server
    const sv = w.server;
    const inA = t >= A.thinkAt! && t < A.proofAt! + 0.35, inB = t >= A.phoneAt! && t < A.tlAt! + 0.35, inC = t >= A.catchAt! && t < A.copyAt! + 0.35;
    sv.visible = inA || inB || inC;
    if (sv.visible) {
      const at = inA ? A.thinkAt! : inB ? A.phoneAt! : A.catchAt!;
      const ex = exit(inA ? A.proofAt! : inB ? A.tlAt! : A.copyAt!, inB ? 0.22 : 0.35);
      const k = ease.outBack(clamp((t - at - 0.05) / 0.55), 1.2);
      const [x, y, zz] = inA ? [4.55, -0.5, 0] : inB ? [3.5, -0.85, 0] : [3.9, -0.25, 0.6];
      sv.position.set(x, y - (1 - k) * 3 - 3.5 * ex, zz);
      sv.rotation.set(0.06, -0.6 + 0.07 * Math.sin(t * 0.9), 0);
      // it swells a little as photos land
      const land = (inA && t > A.thinkAt! + 1.5) || (inB && t > A.newshots! + 1.2) ? Math.max(0, Math.sin(t * 13)) : 0;
      sv.scale.setScalar((inC ? 1.18 : 0.95) * (0.3 + 0.7 * clamp(k)) * (1 - ex) * (1 + 0.025 * land));
      sv.visible = ex < 1;
      w.blinkLeds(t, 1);
    }
    // the phone
    const ph = w.phone;
    ph.visible = t >= A.phoneAt! && t < A.tlAt! + 0.35;
    if (ph.visible) {
      const k = ease.outBack(clamp((t - A.phoneAt!) / 0.65), 1.1), ex = exit(A.tlAt!, 0.22);
      ph.position.set(-4.3 - 2 * ex, -0.08 - (1 - k) * 4 - 4 * ex, 0.6);
      ph.rotation.set(0.02, 0.2 + 0.04 * Math.sin(t * 0.7), 0.012);
      ph.scale.setScalar(1.3 * (0.4 + 0.6 * clamp(k)) * (1 - 0.8 * ex));
      ph.visible = ex < 1;
      const c = w.phoneCanvas.getContext('2d')!;
      P.phoneScreen(c, t, A);
      w.touchPhone();
    }
    // the map
    const mp = w.map;
    mp.visible = t >= A.mapAt! && t < A.famAt! + 0.25;
    if (mp.visible) {
      const k = ease.outCubic(clamp((t - A.mapAt!) / 0.7)), ex = exit(A.famAt!, 0.25);
      mp.position.set(MAP_AT[0], MAP_AT[1] - (1 - k) * 4 - 5 * ex, MAP_AT[2]);
      mp.rotation.set(MAP_RX, 0, 0.04 * Math.sin(t * 0.4));
      mp.scale.setScalar(1 - 0.7 * ex);
      mp.visible = ex < 1;
    }
  }

  override bg(f: Frame, out: THREE.WebGLRenderTarget) {
    const u = this.bgPass.u;
    const bok = u.bok!.value as THREE.Vector4[];
    for (let i = 0; i < 14; i++) {
      const sp = 6 + 10 * hash(i, 91);
      bok[i]!.set(((hash(i, 92) * 2100 + f.t * sp) % 2100) - 90, 80 + 900 * hash(i, 93) + 24 * Math.sin(f.t * 0.6 + i), 26 + 60 * hash(i, 94), 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(f.t * (1.2 + hash(i, 95)) + i * 2)));
    }
    // the soft background at quarter resolution (it has no sharp edges), then upscaled; flat and dark behind the web app
    const A = this.A;
    u.flatK!.value = clamp((f.t - A.tlAt! - 0.15) / 0.45) * (1 - clamp((f.t - A.facesAt! + 0.2) / 0.35));
    const r = this.ctx.renderer;
    this.bgPass.render(r, this.bgRT);
    this.ctx.comp.draw(r, this.bgRT.texture, out, { mode: 'replace', premult: false });
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    this.stageWorld(f.t);
    this.world.update(f.t, this.beats);
    const r = this.ctx.renderer;
    clearRT(r, this.ms, [0, 0, 0], 0);
    r.setRenderTarget(this.ms);
    r.render(this.world.scene, this.world.camera);
    this.ctx.comp.draw(r, this.ms.texture, out, { premult: false });
  }

  override draw(c: C, f: Frame) {
    const t = f.t, A = this.A;
    this.stageWorld(t);
    const pins = () => PIN_UV.map(([u, v]) => { const p = this.onMap(u, v); return this.world.project(p[0], p[1] + 0.3, p[2] + 0.2); });
    // [start, panel, slow 2D push-in (how much), soft exit]; panels tied to 3D positions get no push
    const shots: [number, () => void, number, boolean][] = [
      [0, () => P.hook(c, t, A, this.world), 0, false],
      [A.nameAt!, () => P.title(c, t, A), 0.06, true],
      [A.thinkAt!, () => P.yours(c, t, A), 0.03, true],
      [A.proofAt!, () => P.proof(c, t, A), 0.03, true],
      [A.phoneAt!, () => P.backup(c, t, A, this.world), 0, true],
      [A.tlAt!, () => P.timelinePanel(c, t, A, this.world, (i) => this.tlForm(i, t)), 0, true],
      [A.facesAt!, () => P.faces(c, t, A), 0.03, true],
      [A.mapAt!, () => P.mapPanel(c, t, A, pins()), 0, true],
      [A.famAt!, () => P.family(c, t, A), 0.03, true],
      [A.qAt!, () => P.question(c, t, A), 0, false],
      [A.numAt!, () => P.numbers(c, t, A, this.pts), 0.03, true],
      [A.ocrAt!, () => P.ocr(c, t, A), 0.03, true],
      [A.v4At!, () => P.v4(c, t, A), 0.03, false],
      [A.catchAt!, () => P.catchCard(c, t, A, this.world), 0, true],
      [A.copyAt!, () => P.copies(c, t, A, this.copyTops()), 0.03, false],
      [A.outAt!, () => P.outro(c, t, A), 0.05, false],
    ];
    let i = 0;
    while (i + 1 < shots.length && t >= shots[i + 1]![0]) i++;
    const [start, panel, push, soft] = shots[i]!;
    const end = i + 1 < shots.length ? shots[i + 1]![0] : this.ctx.audio.duration;
    const out = soft ? ease.inCubic(clamp((t - (end - 0.22)) / 0.22)) : 0;
    const z = 1 + push * ease.inOutQuad(clamp((t - start) / (end - start)));
    this.foreground(c, t);
    c.save();
    c.translate(960, 540 - 30 * out); c.scale(z, z); c.translate(-960, -540);
    c.globalAlpha *= 1 - out;
    panel();
    c.restore();
  }

  /** the screen positions of the top photo of each of the three copy stacks */
  private copyTops(): [number, number][] {
    return [470, 960, 1450].map((px) => {
      const [x, y] = S.atPx(px, 560);
      return this.world.project(x, y + 25 * 0.022, -0.3 + 25 * 0.03);
    });
  }

  /** soft prints close to the lens behind the flat panels; they drift faster than the swarm and grow as the camera pushes */
  private foreground(c: C, t: number) {
    const A = this.A, end = this.ctx.audio.duration + 1;
    const a = ([[A.thinkAt!, A.phoneAt!], [A.famAt!, A.qAt!], [A.ocrAt!, end]] as const)
      .reduce((m, [x, y]) => Math.max(m, clamp((t - x) / 0.4) * clamp((y - t) / 0.3)), 0);
    if (a <= 0) return;
    const zoom = 1 + (S.CAM_Z - this.camZ(t)) * 0.12;
    const spots = [[30, 990, -0.22], [1935, 330, 0.18], [1830, 1080, -0.1]] as const;
    c.save();
    c.globalAlpha = 0.34 * a;
    spots.forEach(([x, y, rot], i) => {
      c.save();
      c.translate(960 + (x - 960) * zoom + 70 * Math.sin(t * 0.42 + i * 2.1), 540 + (y - 540) * zoom + 48 * Math.cos(t * 0.35 + i * 3.3));
      c.rotate(rot + 0.03 * Math.sin(t * 0.31 + i));
      c.drawImage(this.fore[i]!, -260, -210);
      c.restore();
    });
    c.restore();
  }

  override top(c: C, f: Frame) {
    const t = f.t, A = this.A;
    const web = t >= A.tlAt! && t < A.facesAt!, title = t >= A.nameAt! && t < A.thinkAt!;
    if (!web && !title) U.namechip(c, 1);
    if (!title) U.illu(c, 1884, 72);
    // the mid-video reminder (55-58 %), in the free bottom-right corner on the question, clear of the payoff and the OCR headline
    subscribe(c, t, A.numAt! - 1.35, A.numAt! + 1.05, { x: 1660, y: 924, s: 0.42, dark: true });
    subscribe(c, t, A.sub! - 0.15, this.ctx.audio.duration + 1, { x: 960, y: 610, s: 1.0, dark: true });
    this.captions(c, t);
  }

  private captions(c: C, t: number) {
    // no captions while a kinetic headline already shows the narrator's exact words
    if (t < this.A.nameAt! - 0.1 || (t >= this.A.thinkAt! && t < this.A.proofAt!)) return;
    drawCaps(c, this.chunks, t, {
      cx: 960, y: 1016, rise: 14,
      before: (ctx, b) => {
        ctx.save(); ctx.globalAlpha = 0.9 * b.a; ctx.fillStyle = '#0A0812';
        ctx.beginPath(); ctx.roundRect(b.x - 30, b.y - b.size * 1.02, b.w + 60, b.size * 1.42, b.size * 0.36); ctx.fill(); ctx.restore();
      },
      word: (ctx, d) => {
        ctx.save(); ctx.globalAlpha = d.a * (d.state === 'future' ? 0.55 : 1);
        ctx.font = font(U.BOLD, d.size); ctx.textBaseline = 'alphabetic';
        if (d.state === 'on') {
          ctx.fillStyle = U.BLUE;
          ctx.beginPath(); ctx.roundRect(d.x - 8, d.y - d.size * 0.86, d.w + 16, d.size * 1.12, 12); ctx.fill();
          ctx.fillStyle = '#0C0A14';
        } else ctx.fillStyle = U.BONE;
        ctx.fillText(d.s, d.x, d.y);
        ctx.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, A = this.A;
    const hit = (at: number, amp: number, hl = 0.09) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    const zoom = 1 + hit(A.finds! - 0.07, 0.016) + hit(A.immich!, 0.018) + hit(A.stars!, 0.014) + hit(A.catch!, 0.022) + hit(A.probably!, 0.022) + hit(A.passkeys!, 0.012);
    const sh = hit(A.catch! + 0.1, 7, 0.06) + hit(A.probably! + 0.12, 6, 0.06);
    return { bloom: 0.2, bloomThreshold: 0.95, vignette: 0.2, grain: 0.014, halation: 0.04, ca: 0.1, zoom, shake: [sh * Math.sin(t * 91), sh * Math.cos(t * 77)] };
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
