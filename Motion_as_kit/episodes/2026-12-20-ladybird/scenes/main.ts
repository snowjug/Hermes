// The Ladybird video (theme `isocity`): a night city whose buildings are the processes of the browser, drawn from the project's own docs (ILLUSTRATION).
// Beats (every time below comes from a spoken word, see take_()):
//   0.0   hook: three dark monoliths (Chromium, Gecko, WebKit); the headline BUILT FROM SCRATCH is typed; a tower rises in front of them
//   7.4   the name LADYBIRD, chips FREE / OPEN SOURCE / BSD-2-CLAUSE / NON-PROFIT / ALPHA / LINUX / macOS; the monoliths step back into the dark
//  15.0   "eleven kinds of process": the plots light up one by one while a counter runs to 11
//  20.9   the roll call: the hub launches a building for every name (UI, compositor, renderer, helpers), each gets a label
//  31.7   site isolation: a second renderer, a hostile page inside one, its reach stops at the wall; every sandbox dome lights up (UI and Hub are not sandboxed yet)
//  42.9   the compositor crashes, the hub relaunches it, the renderers reconnect
//  48.9   inside a renderer: five sheets (parse, style, layout, stack, paint) float up from the page
//  58.9   release 2026.51.1: extensions, unsigned ones blocked; uBlock Origin 2.7 s instead of 19.2 s (the project's measurement)
//  72.1   the catch; 83.3 the roadmap; 90.5 the end card
// Every claim is a FACTS.md row (A-E); every drawing is an ILLUSTRATION and says so.
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { measure, font } from '@engine/type';
import {
  IsoCity, camPath, PLOTS, ACC, routeTo, pathLen, pathAt, hash, type CamPose, type CamKey, type PacketDraw, type Vec3,
} from '@ep/isocity';
import { PageStack, STAGES } from '@ep/layers';
import {
  glass, chip, procLabel, stamp, capWord, scrim, typed, kin, rr, lab, txt, rgb, pr, ob, punch, sparks, lin, clamp, ease, lerp, TAU,
  HEAVY, HEAVYW, BOLD, MED, MONO, MONOB, INK, ASH, BONE, SIG, EMB, RED, MINT, W, H, type C,
} from '@ep/ui';

const spec = (id: string) => PLOTS.find((p) => p.id === id)!;
const hexLin = (h: string, k = 1) => lin(h, k);
const sm = (a: number, b: number, t: number) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };

/** how far each label sits from its anchor (screen px) */
const LABEL_OFF: Record<string, [number, number]> = {
  ui: [-130, -200], hub: [190, -215], gpu: [130, -200], ren: [-160, -190], net: [120, -160], img: [70, -180], media: [-130, -170],
  audio: [-90, -160], rtc: [-60, -215], cam: [90, -150], video: [150, -175],
};

export default class LadybirdVideo extends IsoCity {
  L: number[] = [];
  chunks: CapChunk[] = [];
  stack = new PageStack();
  riseT: Record<string, number> = {};
  padT: Record<string, number> = {};
  labelT: Record<string, [number, number]> = {};
  domeT: Record<string, number> = {};
  pk: { route: Vec3[]; t0: number; speed: number; col: string; size: number; len: number; k?: number }[] = [];
  camFn!: ReturnType<typeof camPath>;
  tCrash = 0; tRebuild = 0; tBack = 0;
  tHost = 0; tHit = 0;
  kicks: number[] = []; // the times the hub is 'kicked' (a launch, a pad lighting): its rings flare
  ghostT: Record<string, number> = {};
  endAt = 0;
  runEnd = 0;

  // ------------------------------------------------------------------ words
  override take_() {
    const T = (q: string, ws: (string | [string, string, number?])[]) => this.take(q, ws);
    T('Chrome', ['chrome', 'firefox', 'safari', 'each', 'runs', 'own', 'engine', 'makers', 'say', 'built', ['new1', 'new'], 'from', 'scratch']);
    T("It's called", ['called', 'ladybird', 'free', 'open', 'source', 'nonprofit', 'alpha', 'linux', 'macos']);
    T('Look inside', ['look', 'inside', 'small', 'city', 'docs', 'list', 'eleven', 'kinds', 'process']);
    T('A UI', ['ui', 'hub', 'launches', 'rest', 'compositor', 'paints', 'renderers', 'run', 'pages', 'helpers', 'network', 'images', 'audio', 'video']);
    T('Different sites', ['sites', ['different2', 'different', 1], ['renderers4', 'renderers'], 'design', 'compromised', 'reach', 'little', 'possible', 'everything', ['ui4', 'ui'], ['hub4', 'hub'], 'sandbox']);
    T('If the compositor', [['compositor5', 'compositor'], 'crashes', ['hub5', 'hub'], 'starts', 'new', 'reconnects', ['renderers5', 'renderers']]);
    T('Inside a renderer', [['renderer6', 'renderer'], 'engine', 'itself', 'read', 'html', ['work7', 'work'], 'styles', 'lay', 'stack', 'layers', 'paint']);
    T('It even runs', ['extensions', 'ublock', 'origin']);
    T('In the project', [['project', 'projects'], 'test', ['ublock9', 'ublock'], ['origins', 'origins'], 'first', 'start', 'held', ['n192', '19.2'], 'seconds', 'now', ['n27', '2.7']]);
    T('The catch', ['catch', ['alpha9', 'alpha'], 'some', ['sites9', 'sites'], 'wont', 'work', 'crash', 'sometimes', ['makers9', 'makers'], 'promises', 'security', 'windows', 'supported', 'either']);
    T('Its makers say it', ['its', ['makers11', 'makers'], 'isnt', ['ready1', 'ready', 0], ['ready2', 'ready', 1], 'replace', 'everyday', 'explore']);
    T('Subscribe for', ['thats', ['ladybird12', 'ladybird'], 'subscribe', 'tool', 'day']);
    this.L = this.ctx.lyrics.lines.map((l) => l.start);
    this.runEnd = this.ctx.end;
    this.three.add(this.stack.group);
    this.stack.group.position.set(spec('ren').x, 0, spec('ren').z); this.stack.group.rotation.y = -0.4;
    this.story();
    this.camFn = camPath(this.camKeys());
    // an explicit caption plan (words per chunk, per line; [] = greedy): no chunk ends on a dangling article, no orphan word, none shorter than ~0.6 s
    const plan = [[1, 1, 1, 3, 3, 4, 5, 2], [], [], [2, 6, 4, 5, 4, 4], [2, 3, 2, 5, 4, 3, 4, 4], [4, 6, 4], [3, 4, 3, 4, 3, 5], [5, 6], [5, 4, 4, 4], [5, 4, 4, 3, 3, 3, 2, 3], [3, 5, 3, 5], [2, 3, 3, 2, 5]];
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: HEAVY, maxW: 1500, maxWords: 4, upper: true, tracking: 1.6, size: 56, plan });
  }

  // ------------------------------------------------------------------ the story (times)
  story() {
    const s = (k: string, d = 0) => this.s(k, d);
    const clip = s('different2', -0.2); // the helper labels end before the camera dives into the renderers
    // the hub is a seed under the hook (it flares on "new one") and grows on "Ladybird"; every other building is launched by the hub on its name
    this.riseT.hub = s('new1', -0.1);
    this.padT.hub = s('built', -0.3);
    // a launch is a light streak of 0.40 s from the hub: the building rises ON the spoken word, not after it
    const launch = (id: string, tWord: number, labelDur = 1.5, flight = 0.4) => {
      const route = routeTo(id), len = pathLen(route), sp = len / flight, t0 = tWord - flight + 0.03;
      this.pk.push({ route, t0, speed: sp, col: ACC[id]!, size: 0.34, len: Math.max(1.9, (sp / 30) * 1.5), k: 3.0 });
      this.kicks.push(t0);
      this.riseT[id] = tWord - 0.02;
      if (labelDur > 0) this.labelT[id] = [this.riseT[id]! + 0.15, Math.min(this.riseT[id]! + 0.15 + labelDur, clip)];
    };
    // "eleven": the plots light up one by one (hub first, then around the ring), each with a streak from the hub; the counter runs to 11
    const order = ['hub', 'ui', 'gpu', 'ren', 'net', 'img', 'media', 'audio', 'rtc', 'cam', 'video'];
    order.forEach((id, i) => { this.padT[id] = i === 0 ? this.padT.hub! : s('eleven', -2.4) + i * 0.24; });
    order.slice(1).forEach((id) => {
      const tp = this.padT[id]! - 0.05;
      this.pk.push({ route: routeTo(id), t0: tp, speed: 36, col: ACC[id]!, size: 0.24, len: 1.8, k: 2.6 });
      this.kicks.push(tp);
    });
    // "kinds of process": two waves of light run from the hub through every plot (the counter has landed; the city must not freeze while the voice finishes the sentence)
    for (const [wk, w0] of [['kinds', -0.05], ['process', -0.05]] as [string, number][]) {
      order.slice(1).forEach((id, i) => {
        const tw = s(wk, w0) + i * 0.06;
        this.pk.push({ route: routeTo(id), t0: tw, speed: 30, col: ACC[id]!, size: 0.24, len: 1.9, k: 2.4 });
        this.kicks.push(tw);
      });
    }
    // "a small city": every plot grows a dark box that the roll call switches on
    order.slice(1).forEach((id, i) => { this.ghostT[id] = s('small', 0.0) + i * 0.07; });
    this.kicks.push(s('small', 0.0), s('launches', 0.0), s('launches', 0.19), s('from', 0.0), s('scratch', 0.0), s('scratch', 0.7), s('called', -0.2));   // + the roll-call hit (24.30) and four pulses of the hub seed while the headline types (hook)
    // the roll call
    this.riseT.ui = s('ui', 0.0); this.labelT.ui = [this.riseT.ui + 0.15, Math.min(this.riseT.ui + 3.2, clip)];
    this.labelT.hub = [s('hub', 0.2), s('hub', 3.1)];
    launch('gpu', s('compositor', 0.0), 3.0);
    launch('ren', s('renderers', 0.0), 3.0);
    launch('net', s('network', 0.0), 1.6);
    launch('img', s('images', 0.0), 1.7);
    launch('audio', s('audio', 0.0), 1.5);
    launch('video', s('video', 0.0), 1.5);
    launch('media', s('video', 0.12), 1.5);
    launch('cam', s('video', 0.24), 1.5);
    launch('rtc', s('video', 0.36), 1.5);
    // site isolation: the second renderer is launched once the camera is on its way (on the 2nd "different"), the domes follow
    launch('renB', s('different2', 0.4), 0);
    this.padT.renB = s('different2', 0.0);
    this.domeT.ren = s('different2', 0.55); this.domeT.renB = s('different2', 0.95);
    this.tHost = s('compromised', 0.0); this.tHit = s('little', -0.15);
    const hubXZ = (id: string) => Math.hypot(spec(id).x, spec(id).z);
    for (const id of ['gpu', 'net', 'img', 'media', 'audio', 'rtc', 'cam', 'video']) this.domeT[id] = s('everything', 0.1) + hubXZ(id) * 0.04;
    // the crash
    this.tCrash = s('crashes', -0.05); this.tRebuild = s('new', -0.35); this.tBack = s('reconnects', 0.0);
    this.pk.push({ route: routeTo('gpu'), t0: s('starts', -0.2), speed: 15, col: '#FFFFFF', size: 0.5, len: 1.6, k: 3.2 });
    this.kicks.push(s('starts', -0.2));
    // ambient traffic: light streaks run between the hub and the buildings that stand, for the rest of the video (nothing runs to the compositor while it is down)
    const ids = ['ui', 'gpu', 'ren', 'net', 'img', 'media', 'audio', 'rtc', 'cam', 'video'], t0a = s('helpers', 0.4);
    for (let k = 0; k < 110; k++) {
      const t0 = t0a + k * 0.8;
      if (t0 > this.runEnd - 1.2) break;
      const id = ids[Math.floor(hash(k, 3) * ids.length)]!;
      if ((this.riseT[id] ?? 1e9) > t0 - 0.2) continue;
      if (id === 'gpu' && t0 > this.tCrash - 1.0 && t0 < this.tBack + 1.2) continue;
      const route = routeTo(id), out = hash(k, 5) > 0.45;
      this.pk.push({ route: out ? route : [...route].reverse(), t0, speed: 9 + 5 * hash(k, 7), col: ACC[id]!, size: 0.2, len: 0.8, k: 2.0 });
    }
    this.endAt = this.runEnd - 0.2;
  }

  // ------------------------------------------------------------------ camera
  camKeys(): CamKey[] {
    const s = (k: string, d = 0) => this.s(k, d), L = this.L;
    const k = (t: number, p: [number, number, number], l: [number, number, number], fov = 30, roll = 0): CamKey => ({ t, p, l, fov, roll });
    const ks: CamKey[] = [
      k(0.0, [-3, 2.6, 22], [0, 6.4, -12], 40),
      k(4.2, [0.5, 3.0, 22], [-1, 6.4, -11], 39),
      k(7.2, [2, 3.6, 18.6], [-0.2, 5.0, -6], 36),
      k(s('called', -0.1), [3.0, 4.6, 26], [-1.5, 4.6, -4], 34),
      k(s('ladybird', 1.4), [11, 8.5, 25], [-6.0, 3.4, 0], 32),
      k(s('macos', 0.2), [15, 13, 30], [-5.0, 2.4, 0], 30),
      k(s('eleven', -0.4), [24, 25, 39], [0.5, 0.0, 0], 30),
      k(s('ui', -0.3), [24, 24, 38], [0.5, 0.0, 0], 30),
      k(s('compositor', -0.6), [19, 21, 35], [0.5, 0.8, 0], 30),
      k(s('helpers', -0.4), [6, 21, 38], [0.5, 0.8, 0], 30),
      k(s('video', 0.95), [-10, 21, 36], [0.5, 0.8, -1], 30),
      k(s('different2', 0.55), [-3, 11, 8], [-13, 2.0, -5.6], 33),
      k(s('compromised', 0.0), [-3, 10, 7], [-12.8, 2.6, -5.6], 33),
      k(s('possible', 0.0), [-4, 10.5, 8], [-12.8, 2.4, -5.6], 33),
      k(s('everything', 0.7), [22, 28, 42], [0, 0.0, 0], 30),
      k(s('sandbox', 0.0), [-20, 27, 42], [0, 0.0, 0], 30),
      k(s('compositor5', -0.6), [19, 12, 20], [9.5, 2.0, 5.6], 31),
      k(s('crashes', 1.2), [18, 11, 18], [9.5, 2.0, 5.6], 31),
      k(s('new', 0.45), [18, 11, 18], [9.5, 2.0, 5.6], 31),
      k(s('reconnects', 0.6), [10, 17, 27], [3, 2, 1.5], 31),
      k(s('renderer6', -0.2), [-4.5, 11, 6.5], [-9.5, 4.5, -5.6], 38),
      k(s('read', -0.2), [-4.5, 10.2, 7.0], [-9.5, 6.0, -5.6], 39),
      k(s('lay', -0.3), [-4.5, 10.6, 8.2], [-9.5, 8.0, -5.6], 42),
      k(s('paint', -0.5), [-4.5, 14, 9.5], [-9.5, 11.4, -5.6], 50),
      k(s('paint', 0.75), [-4.5, 14, 9.5], [-9.5, 11.4, -5.6], 50),
      k(s('extensions', 0.2), [14, 22, 32], [0, 1.0, 0], 30),
      k(L[8]!, [16, 22, 33], [0, 1.0, 0], 30),
      k(L[9]!, [-12, 17, 28], [0, 1.0, 0], 31),
      k(L[10]!, [20, 21, 33], [0, 1.0, 0], 30),
      k(L[11]! - 0.5, [24, 25, 39], [0.5, 0.0, 0], 30),
      k(this.runEnd + 3, [52, 46, 74], [0.5, 0.0, 0], 30),
    ];
    // keys must run forward in time with some air between them
    ks.sort((a, b) => a.t - b.t);
    for (let i = 1; i < ks.length; i++) if (ks[i]!.t < ks[i - 1]!.t + 0.4) ks[i]!.t = ks[i - 1]!.t + 0.4;
    return ks;
  }
  camAt(t: number): CamPose { return this.camFn(t); }

  // ------------------------------------------------------------------ the world at time t
  worldState(t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const U = this.groundMat.uniforms;
    // the catch dims the city, the verdict lights it again; the release card dims it a little until the numbers land ("now, 2.7")
    const dimCatch = sm(s('catch', -0.3), s('catch', 0.6), t) * (1 - sm(s('its', -0.2), s('its', 1.2), t));
    const dimCards = 0.5 * sm(s('extensions', -0.2), s('extensions', 0.6), t) * (1 - sm(s('n27', -0.1), s('n27', 0.5), t)) * (1 - sm(s('catch', -0.6), s('catch', -0.1), t));
    this.dim = 1 - 0.62 * dimCatch - dimCards * 0.9;
    U.uDim!.value = this.dim;
    this.keyL.intensity = 2.6 * (0.35 + 0.65 * this.dim); this.ambient.intensity = 0.9 * (0.4 + 0.6 * this.dim); this.hemi.intensity = 0.8 * (0.4 + 0.6 * this.dim); this.rimL.intensity = 1.3 * (0.4 + 0.6 * this.dim);
    for (const m of this.slabRim) m.color.set(SIG).multiplyScalar(1.4 * (0.4 + 0.6 * this.dim));
    // the plate is drawn in from the hub as the story needs it
    U.uReveal!.value = 3.0 + 40 * sm(s('eleven', -0.6), s('eleven', 0.9), t);
    // hook: three dark towers rise (staggered, 0.12 s) and flare as each brand is spoken, then step back into the dark on "called"
    const back = ease.inCubic(clamp((t - s('called', -0.1)) / 1.4));
    this.mono.forEach((m, i) => {
      const tb = s(['chrome', 'firefox', 'safari'][i]!, -0.1);
      const up = ob(clamp((t - 0.12 * i) / 0.8));
      m.g.visible = back < 0.995;
      m.g.position.y = -4 * (1 - Math.min(1, up));
      m.g.position.z = -12.5 - (i === 1 ? 3.5 : 0) - back * 16;
      m.g.scale.setScalar(1 - 0.5 * back);
      const flare = t >= tb ? 3.0 * Math.exp(-(t - tb) * 2.4) : 0;
      m.side.emissiveIntensity = (0.2 + 0.4 * sm(tb - 0.1, tb + 0.7, t) + flare) * (1 - back) * (0.9 + 0.1 * Math.sin(t * 2 + m.x));
    });
    // buildings
    const kick = this.kicks.reduce((m, tk) => (t >= tk ? Math.max(m, Math.exp(-(t - tk) * 5)) : m), 0);
    const tSeed = s('new1', -0.1), seedFlare = t >= tSeed ? Math.exp(-(t - tSeed) * 4) : 0;
    for (const P of Object.values(this.pav)) {
      const id = P.spec.id;
      const r0 = this.riseT[id], g0 = this.ghostT[id];
      const ghost = g0 === undefined ? 0 : 0.28 * ob(clamp((t - g0) / 0.7));
      let rise = r0 === undefined ? ghost : ghost + (1.05 - ghost) * ob(clamp((t - r0) / 0.95));
      if (id === 'hub') {
        // a seed first (it flares on "new one"), the full tower on "Ladybird"
        const seed = 0.35 * ob(clamp((t - (r0 ?? 0)) / 0.5));
        rise = Math.max(seed, ob(clamp((t - s('ladybird', -0.15)) / 1.1)));
      }
      rise = Math.min(1.08, rise);
      let lit = 1.35 * sm((r0 ?? 1e9) + 0.15, (r0 ?? 1e9) + 0.9, t) + 0.2 * (ghost / 0.28);
      if (id === 'hub') lit = 1.35 * sm(s('ladybird', 0.0), s('ladybird', 0.9), t) + 0.25 * (rise > 0 ? 1 : 0) + 1.6 * seedFlare;
      let hot = 0.35 + 0.65 * sm((r0 ?? 1e9), (r0 ?? 1e9) + 0.8, t);
      if (id === 'hub') hot += 0.9 * kick + 1.2 * seedFlare;
      const pad = this.padT[id] === undefined ? 0 : sm(this.padT[id]!, this.padT[id]! + 0.35, t);
      // the compositor crashes, is rebuilt, flickers back; it flickers red again on "crash" in the catch
      if (id === 'gpu') {
        const c0 = this.tCrash, c1 = this.tRebuild, f0 = s('crash', -0.05), flick = t >= f0 && t < f0 + 0.5;
        if (t >= c0 && t < c1) {
          const u = clamp((t - c0) / 0.35);
          rise = lerp(1, 0.14, ease.outCubic(u)); lit = 0.3 + 0.9 * (Math.sin(t * 40) > 0 ? 1 : 0.2); hot = 0.2;
          P.body.position.x = (Math.sin(t * 90) * 0.08) * (1 - u);
        } else if (t >= c1) {
          const u = clamp((t - c1) / 1.1); rise = lerp(0.14, 1.05, ob(u)); lit = 1.35 * sm(c1 + 0.3, c1 + 1.0, t); hot = 0.3 + 0.7 * sm(c1, c1 + 1, t); P.body.position.x = 0;
          if (flick) lit *= Math.sin(t * 40) > 0 ? 1 : 0.25;
        }
        for (const m of P.glow) m.emissive.set((t >= c0 && t < c1) || flick ? RED : ACC.gpu!);
      }
      this.setPav(id, { rise, lit: lit * this.dim, hot: hot * (0.35 + 0.65 * this.dim), pad: pad * (0.4 + 0.6 * this.dim) });
    }
    // the scaffold while the compositor is rebuilt
    {
      const c1 = this.tRebuild, u = clamp((t - (c1 - 0.45)) / 0.4) * (1 - clamp((t - (c1 + 0.9)) / 0.5));
      const g = spec('gpu');
      this.scaffold.visible = u > 0.01; this.scaffoldMat.opacity = u;
      this.scaffold.scale.set(g.w + 0.4, 5.2, g.d + 0.4); this.scaffold.position.set(g.x, 2.6, g.z);
    }
    // sandbox domes: they light on "everything", ring once on "sandbox", dip when the makers' "no promises" lands
    const tSand = s('sandbox', 0.0), tProm = s('promises', -0.1);
    const dip = t >= tProm && t < tProm + 0.7 ? Math.sin(((t - tProm) / 0.7) * Math.PI) : 0;
    for (const id of Object.keys(this.domes)) {
      const d0 = this.domeT[id];
      let a = d0 === undefined ? 0 : 0.5 * sm(d0, d0 + 0.8, t);
      if (id === 'ren' && t > this.tHit && t < this.tHit + 0.8) a += 0.35 * Math.exp(-(t - this.tHit) * 5);
      if (d0 !== undefined && t >= tSand && t < tSand + 1.2) a += 0.3 * Math.exp(-(t - tSand) * 4.5);
      a *= 1 - 0.7 * dip;
      this.setDome(id, a * (0.3 + 0.7 * this.dim), 1);
    }
    // the hostile page on the roof of renderer A
    {
      const hv = clamp((t - this.tHost) / 0.5), end = s('everything', 0.2), fade = 1 - clamp((t - end) / 0.5);
      const R = spec('ren');
      this.hostile.visible = hv > 0.001 && fade > 0.001;
      this.hostile.position.set(R.x, 5.6 + (1 - ob(hv)) * 4 + Math.sin(t * 3) * 0.12, R.z);
      this.hostile.rotation.y = t * 1.6; this.hostile.rotation.x = t * 0.9;
      this.hostile.scale.setScalar(Math.max(0.001, ob(hv)) * fade);
      this.hostileMat.color.set(RED).multiplyScalar(2.0 + 0.8 * Math.sin(t * 12));
    }
    // the page sheets above renderer A: five sheets rise from the page as each stage is named
    this.pageSheets(t);
    // light streaks
    const out: PacketDraw[] = [];
    for (const p of this.pk) {
      const u = (t - p.t0) * p.speed, L = pathLen(p.route);
      if (u < 0 || u > L + p.len) continue;
      const q = pathAt(p.route, Math.min(u, L));
      out.push({ p: q.p, d: q.d, len: p.len * (u > L ? 1 - (u - L) / p.len : 1), size: p.size, col: p.col, k: p.k });
    }
    this.setPackets(out);
  }

  stageWords() { return ['read', 'work7', 'lay', 'stack', 'paint']; }
  pageSheets(t: number) {
    const words = this.stageWords();
    // the close-up holds on "paint" until 0.75 s after the word; then the stack folds away while the camera leaves
    const tEnd = this.s('paint', 0.75), tOut = ease.inOutCubic(clamp((t - tEnd) / 0.7));
    // the page appears alone; every stage slides in beneath it and pushes it up one slot; the last slot is the painted page
    const GAP = 2.0, BASE = 5.4;
    let shown = 0;
    for (let i = 0; i < 4; i++) {
      const t0 = this.s(words[i]!, -0.15), u = ob(clamp((t - t0) / 0.7)), v = ease.outQuad(clamp((t - t0) / 0.35));
      shown += Math.min(1, u);
      this.stack.set(i, lerp(BASE - 1.0, BASE + i * GAP, Math.min(1, u)) - tOut * ((BASE + i * GAP) - 4.4), v * (1 - tOut));
    }
    const tp = this.s('itself', -0.1), vp = ease.outQuad(clamp((t - tp) / 0.5));
    const yp = lerp(BASE - 1.0, BASE, ob(clamp((t - tp) / 0.7))) + shown * GAP + (shown - Math.floor(shown)) * 0;
    this.stack.set(4, yp - tOut * (yp - 4.4), vp * (1 - tOut));
    const tPaint = this.s('paint', 0.0);
    const on = sm(this.s('renderer6', -0.8), this.s('renderer6', 0.1), t) * (1 - tOut);
    this.stack.setAura(0.9 * on + (t >= tPaint ? 0.7 * Math.exp(-(t - tPaint) * 6) * (1 - tOut) : 0));
    this.stack.group.visible = t > this.s('renderer6', -0.8) - 0.1 && t < tEnd + 1;
  }

  // ------------------------------------------------------------------ 2D
  override draw(c: C, f: Frame) {
    const t = f.t;
    this.hookLayer(c, t);
    this.nameLayer(c, t);
    this.elevenLayer(c, t);
    this.labelsLayer(c, t);
    this.isolationLayer(c, t);
    this.crashLayer(c, t);
    this.pipelineLayer(c, t);
    this.releaseLayer(c, t);
    this.catchLayer(c, t);
    this.roadmapLayer(c, t);
    this.endLayer(c, t);
  }
  override top(c: C, f: Frame) {
    const t = f.t;
    scrim(c, 260, 0.82);
    drawCaps(c, this.chunks, t, { cx: W / 2, y: 990, rise: 14, word: (cx, d) => capWord(cx, d) });
    // the ILLUSTRATION tag, always on (the scrim keeps it readable over bright domes)
    c.save(); c.globalAlpha = 0.95;
    lab(c, 'ILLUSTRATION', 48, H - 30, 22, MONOB, SIG, { sp: 3 });
    const w = measure('ILLUSTRATION', MONOB, 22, 3);
    lab(c, "DRAWN FROM THE PROJECT'S DOCS. WE DID NOT RUN OR TEST IT. NOT AFFILIATED WITH LADYBIRD BROWSER INITIATIVE.", 48 + w + 22, H - 30, 22, MONO, rgb(BONE, 0.85), { sp: 0.8 });
    c.restore();
    // the small mid-video subscribe reminder: the catch beat leaves the top right corner free
    const tr = this.s('sometimes', 0.9);
    subscribe(c, t, tr, tr + 4.2, { x: W - 250, y: 120, s: 0.42, dark: true });
  }

  // 0 - 10: the hook. Three towers, one per engine: each brand pops as it is spoken, the name tag is there from frame 0, the makers' claim types in
  hookLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d), vis = 1 - sm(s('called', -0.05), s('called', 0.3), t);
    if (vis <= 0.01) return;
    c.save(); c.globalAlpha = vis;
    // whose video this is, from frame 0
    {
      c.save();   // fully there on the very first frame (the click-through critic's first-frame test)
      lab(c, 'LADYBIRD', W - 96, 128, 72, HEAVYW, BONE, { align: 'right', sp: 3 });
      lab(c, 'BROWSER \u00B7 ALPHA \u00B7 FREE', W - 96, 176, 30, MONOB, SIG, { align: 'right', sp: 3 });
      c.restore();
    }
    // "its makers say ...": the project's own pitch (FACTS A4: 'only a small number of browser engines power the entire thing'), attributed in the same element, then their claim
    // (the stake sits in the empty sky from frame 0 (second line types in over 0.5 s), so a muted feed reads the premise at once; it is gone before 'A NEW ENGINE,' rises)
    const stake = 1 - sm(s('built', -0.5), s('built', -0.1), t);
    typed(c, 'ITS MAKERS SAY:', 98, 124, 44, MONOB, EMB, t, -0.45, 0.45, undefined, 3);
    if (stake > 0.01) {
      c.save(); c.globalAlpha *= stake;
      typed(c, 'ONLY A FEW ENGINES', 96, 208, 68, HEAVYW, BONE, t, -0.6, 0.55, undefined, 0);
      typed(c, 'POWER THE WEB', 96, 280, 68, HEAVYW, BONE, t, 0.0, 0.5, undefined, 0);
      c.restore();
    }
    kin(c, 'A NEW ENGINE,', 96, 252, 120, HEAVYW, BONE, t, s('built', -0.05), { stagger: 0.035, a: vis });
    kin(c, 'FROM SCRATCH', 96, 380, 120, HEAVYW, SIG, t, s('from', -0.05), { stagger: 0.04, sweepAt: s('scratch', 0.35), a: vis });
    const barB = clamp((t - s('from', 0.0)) / 1.0); c.fillStyle = SIG; c.fillRect(96, 408, 780 * ease.outCubic(barB), 7);
    typed(c, 'NO CODE FROM BLINK, GECKO OR WEBKIT', 98, 462, 32, MONOB, BONE, t, s('from', -0.4), 0.7, undefined, 3);
    const nm: [string, string, string, string][] = [['CHROME', 'chrome', '#7FD4FF', 'BLINK'], ['FIREFOX', 'firefox', '#FFB347', 'GECKO'], ['SAFARI', 'safari', '#B488FF', 'WEBKIT']];
    this.mono.forEach((m, i) => {
      const [name, key, hex, eng] = nm[i]!;
      const a = pr(t, s(key!, -0.15), s(key!, 0.12)); if (a <= 0.01) return;
      const q = this.proj(m.x, m.h * 0.34 + m.g.position.y, m.g.position.z + 1.8);
      const sub = 'ENGINE: ' + eng, w = Math.max(measure(name!, HEAVY, 56, 2), measure(sub, MONOB, 26, 2)) + 72, h = 140;
      const x = q.x - w / 2, y = q.y - h / 2;
      c.save(); c.globalAlpha *= a;
      c.translate(q.x, q.y); c.scale(0.9 + 0.1 * ob(a), 0.9 + 0.1 * ob(a)); c.translate(-q.x, -q.y);
      glass(c, x, y, w, h, { acc: hex });
      lab(c, name!, x + 36, y + 70, 56, HEAVY, BONE, { sp: 2 });
      const ke = pr(t, s('each', i * 0.34), s('each', i * 0.34 + 0.25));
      c.globalAlpha *= 0.55 + 0.45 * ke;
      lab(c, sub, x + 38, y + 114, 26, MONOB, hex, { sp: 2 });
      c.restore();
    });
    // a light sweep climbs each tower on its name and again on "each runs on": an event about every second through 0.3-4 s
    this.mono.forEach((m, i) => {
      const hex = nm[i]![2], gy = m.g.position.y, gz = m.g.position.z;
      const q0 = this.proj(m.x, gy, gz), q1 = this.proj(m.x, gy + m.h, gz), hw = Math.abs(this.proj(m.x + 1.8, gy, gz).x - q0.x);
      for (const t0 of [s(nm[i]![1], -0.05), s('each', i * 0.34)]) {
        const u = (t - t0) / 0.6; if (u <= 0 || u >= 1) continue;
        const y = lerp(q0.y, q1.y, ease.outCubic(u)), g = c.createLinearGradient(0, y - 46, 0, y + 46);
        g.addColorStop(0, rgb(hex, 0)); g.addColorStop(0.5, rgb(hex, 0.6 * (1 - u))); g.addColorStop(1, rgb(hex, 0));
        c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(q0.x - hw, y - 46, 2 * hw, 92); c.restore();
      }
    });
    c.restore();
  }

  // 9 - 17: the name, the chips, the honest fine print
  nameLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const a = sm(s('called', 0.3), s('called', 0.7), t) * (1 - sm(s('look', 0.0), s('inside', 0.35), t));
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    kin(c, 'LADYBIRD', 96, 270, 168, HEAVYW, BONE, t, s('ladybird', -0.15), { stagger: 0.045, dur: 0.36, sweepAt: s('ladybird', 0.75), a: 1 - sm(s('look', 0.0), s('inside', 0.35), t) });
    const bar = clamp((t - s('ladybird', 0.1)) / 0.8); c.fillStyle = SIG; c.fillRect(96, 300, 760 * ease.outCubic(bar), 8);
    const row = (y: number, items: [string, number, string, string?][]) => {
      let x = 96;
      for (const [txtc, ts, acc, fill] of items) {
        const k = ob(clamp((t - ts) / 0.3));
        const w = measure(txtc, MONOB, 30, 3) + 2 * 30 * 0.8;
        if (k > 0.01) chip(c, txtc, x + w / 2, y, { size: 30, acc, fill: fill ?? 'rgba(8,14,34,0.8)', col: fill ? INK : acc, sc: k, a: Math.min(1, k * 2), sp: 3 });
        x += w + 18;
      }
    };
    row(372, [['FREE', s('free', -0.05), MINT, MINT], ['OPEN SOURCE', s('open', -0.05), SIG]]);
    row(446, [['NON-PROFIT \u00B7 501(c)(3)', s('nonprofit', -0.1), EMB]]);
    row(520, [['ALPHA \u00B7 LINUX \u00B7 macOS', s('alpha', -0.1), RED, RED]]);
    // "from scratch" is the makers' wording: say what it means and what it does not (26 px, held ~6 s)
    const fk = sm(s('open', 0.3), s('open', 0.8), t);
    if (fk > 0.01) {
      c.save(); c.globalAlpha *= fk;
      glass(c, 96, 598, 930, 140, { acc: SIG });
      lab(c, 'ITS FAQ: NO CODE FROM ANY OTHER BROWSER ENGINE.', 128, 652, 26, MONOB, BONE, { sp: 1.2 });
      lab(c, 'IT STILL USES LIBRARIES, E.G. SKIA, HARFBUZZ, LIBCURL.', 128, 704, 26, MONO, ASH, { sp: 0.4 });
      c.restore();
    }
    c.restore();
  }

  // 17 - 24: eleven (the counter, right aligned, on a soft dark pool so the plate edge never strikes through it)
  elevenLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const t0 = s('eleven', -2.4), a = sm(t0 - 0.25, t0 + 0.15, t) * (1 - sm(s('ui', 0.5), s('ui', 1.2), t));
    if (a <= 0.01) return;
    const n = Math.min(11, Math.max(0, Math.floor((t - t0) / 0.24) + 1));
    c.save(); c.globalAlpha = a;
    const g = c.createRadialGradient(1650, 230, 20, 1650, 230, 430); g.addColorStop(0, 'rgba(4,8,20,0.7)'); g.addColorStop(1, 'rgba(4,8,20,0)');
    c.fillStyle = g; c.fillRect(1180, 0, 740, 560);
    c.save();
    const pun = punch(t, t0 + (n - 1) * 0.24, 0.1, 0.1);
    c.translate(W - 96, 290); c.scale(pun, pun);
    c.font = font(HEAVYW, 300); c.textAlign = 'right'; c.fillStyle = rgb(SIG, 0.35); c.fillText(String(n), 6, 8);
    c.fillStyle = BONE; c.fillText(String(n), 0, 0); c.textAlign = 'left';
    c.restore();
    lab(c, 'KINDS OF PROCESS', W - 96, 340, 30, MONOB, SIG, { align: 'right', sp: 4 });
    lab(c, "IN THE DOCS' TABLE", W - 96, 380, 26, MONO, ASH, { align: 'right', sp: 3 });
    lab(c, 'SEVERAL START ONLY WHEN NEEDED', W - 96, 418, 26, MONO, rgb(BONE, 0.85), { align: 'right', sp: 1.5 });
    c.restore();
  }

  // 22 - 33 and later: the labels of the buildings
  labelsLayer(c: C, t: number) {
    for (const id of Object.keys(this.labelT)) {
      const [a0, a1] = this.labelT[id]!;
      const a = sm(a0, a0 + 0.3, t) * (1 - sm(a1 - 0.35, a1, t)); if (a <= 0.01) continue;
      const P = this.pav[id]!, sp = P.spec, off = LABEL_OFF[id] ?? [0, -170];
      const q = this.proj(P.anchor.x, P.anchor.y * clamp(P.body.scale.y, 0.3, 1.08), P.anchor.z);
      if (q.vis < 0) continue;
      const big = ['ui', 'hub', 'gpu', 'ren'].includes(id);
      let lx = q.x + off[0], ly = q.y + off[1];
      const wP = Math.max(measure(sp.name, HEAVY, 34, 2), measure(sp.exec, MONOB, 25), big ? measure(sp.role, MED, 28) : 0) + 70;
      lx = clamp(lx, 96 + wP / 2, W - 96 - wP / 2); ly = clamp(ly, 60, 820);
      procLabel(c, { name: sp.name, exec: sp.exec, role: big ? sp.role : undefined, acc: ACC[id]!, x: lx, y: ly, ax: q.x, ay: q.y, a, pop: ob(clamp((t - a0) / 0.35)), px: 0.5 });
    }
  }

  // 33 - 43: two sites, one hostile page, the sandbox
  isolationLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    // the header (top left); the docs' goal takes the same slot (one text per slot)
    const aH = sm(s('sites', 0.2), s('sites', 0.6), t) * (1 - sm(s('reach', -0.6), s('reach', -0.3), t));
    if (aH > 0.01) {
      c.save(); c.globalAlpha = aH;
      lab(c, 'DIFFERENT SITES, DIFFERENT RENDERER PROCESSES', 96, 140, 30, MONOB, MINT, { sp: 4 });
      lab(c, 'EXAMPLE SITES (ILLUSTRATION)', 98, 180, 26, MONO, ASH, { sp: 3 });
      c.restore();
    }
    // the two example sites: a chip on the front of each renderer (gone before the camera pulls back)
    const aC = sm(s('sites', 0.4), s('sites', 0.8), t) * (1 - sm(s('possible', 0.2), s('possible', 0.6), t));
    if (aC > 0.01) {
      for (const [id, name] of [['ren', 'site-a.example'], ['renB', 'site-b.example']] as [string, string][]) {
        const sp = spec(id);
        const kB = id === 'renB' ? sm(this.riseT.renB! + 0.1, this.riseT.renB! + 0.45, t) : 1;
        if (kB <= 0.01) continue;
        const q = this.proj(sp.x, 1.3, sp.z + sp.d / 2 + 0.5);
        if (q.vis < 0) continue;
        const w = measure(name, MONOB, 28, 1) + 46, x = clamp(q.x, 220, W - 220), y = clamp(q.y, 150, 880);
        c.save(); c.globalAlpha = aC * kB;
        glass(c, x - w / 2, y - 30, w, 52, { acc: ACC[id]!, r: 26 });
        lab(c, name, x - w / 2 + 22, y + 7, 28, MONOB, BONE, { sp: 1 });
        c.restore();
      }
    }
    const R = this.pav.ren!;
    const h = clamp((t - s('compromised', 0.1)) / 0.4) * (1 - sm(s('possible', 0.2), s('possible', 0.6), t));
    if (h > 0.01) {
      const q = this.proj(R.anchor.x, 7.0, R.anchor.z);
      c.save(); c.globalAlpha = h;
      chip(c, 'HOSTILE PAGE', clamp(q.x, 220, W - 220), clamp(q.y - 70, 150, 880), { size: 26, acc: RED, fill: 'rgba(40,6,14,0.88)', col: RED, sp: 3, sc: ob(clamp((t - s('compromised', 0.1)) / 0.3)) });
      c.restore();
    }
    // the docs' goal, in the header slot, on a dark plate (a design goal, not a promise)
    const st = clamp((t - s('reach', -0.4)) / 0.3) * (1 - sm(s('everything', 0.5), s('everything', 0.9), t));
    if (st > 0.01) {
      const goal = "THE DOCS' GOAL: REACH AS LITTLE AS POSSIBLE", wS = measure(goal, HEAVY, 34, 34 * 0.08) + 34;
      stamp(c, goal, 96 + wS / 2, 150, { size: 34, acc: MINT, rot: 0, a: st, sc: 1.1 - 0.1 * ob(st) });
    }
    // everything but the UI and the hub is sandboxed: the two chips stand beside their buildings and are gone before the camera swings to the compositor
    const k = sm(s('everything', 0.1), s('everything', 0.5), t) * (1 - sm(s('everything', 2.6), s('everything', 2.95), t));
    if (k > 0.01) {
      for (const id of ['ui', 'hub']) {
        const P = this.pav[id]!, q0 = this.proj(P.anchor.x, P.anchor.y + 1.2, P.anchor.z);
        const kk = ob(clamp((t - (id === 'ui' ? s('ui4', -0.1) : s('hub4', -0.1))) / 0.35)) * k;
        if (kk <= 0.01) continue;
        c.save(); c.globalAlpha = Math.min(1, kk * 1.6);
        chip(c, 'NOT SANDBOXED YET', clamp(q0.x + 190, 230, W - 230), clamp(q0.y + 20, 160, 880), { size: 26, acc: EMB, fill: 'rgba(40,24,4,0.9)', col: EMB, sp: 2.4, sc: kk });
        c.restore();
      }
    }
    {
      const kh = sm(s('everything', 0.9), s('everything', 1.25), t) * (1 - sm(s('sandbox', 0.3), s('sandbox', 0.7), t));
      if (kh > 0.01) { c.save(); c.globalAlpha = kh; lab(c, 'EVERY OTHER PROCESS IN THE TABLE RUNS IN A SANDBOX (BY DEFAULT)', 96, 140, 30, MONOB, MINT, { sp: 3 }); c.restore(); }
    }
  }

  // 43 - 48.5: crash, relaunch, reconnect (one short card per state)
  crashLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const a = sm(s('compositor5', -0.2), s('compositor5', 0.2), t) * (1 - sm(s('renderers5', 0.6), s('renderers5', 1.0), t));
    if (a <= 0.01) return;
    let msg = 'COMPOSITOR', col = SIG, sub = 'ladybird-gpu';
    if (t >= this.tCrash) { msg = 'COMPOSITOR CRASHED'; col = RED; sub = 'ladybird-gpu stopped'; }
    if (t >= s('hub5', 0.0) && t >= this.tCrash + 0.4) { msg = 'HUB LAUNCHES A NEW ONE'; col = SIG; sub = 'ladybird-hub  ->  ladybird-gpu'; }
    if (t >= this.tBack) { msg = 'RENDERERS RECONNECTED'; col = MINT; sub = 'ladybird-render  <->  ladybird-gpu'; }
    c.save(); c.globalAlpha = a;
    c.translate(0, -18 * (1 - ease.outCubic(clamp((t - s('compositor5', -0.2)) / 0.4))));
    const w = 820, x = W / 2 - w / 2, y = 120;
    glass(c, x, y, w, 118, { acc: col });
    c.fillStyle = col; rr(c, x, y + 14, 8, 90, 4); c.fill();
    lab(c, msg, x + 36, y + 56, 42, HEAVY, BONE, { sp: 2 });
    lab(c, sub, x + 36, y + 96, 26, MONOB, col, { sp: 1 });
    c.restore();
  }

  // 48.5 - 57: the pipeline
  pipelineLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d), words = this.stageWords();
    const tEnd = s('paint', 0.75), outA = 1 - sm(tEnd, tEnd + 0.5, t);
    const a0 = sm(s('renderer6', -0.1), s('renderer6', 0.4), t) * outA;
    if (a0 <= 0.01) return;
    c.save(); c.globalAlpha = a0;
    lab(c, 'INSIDE ONE RENDERER: THE ENGINE', W - 96, 140, 30, MONOB, SIG, { sp: 4, align: 'right' });
    lab(c, 'THE DOCS: IT HOSTS LIBWEB (HTML/CSS) AND LIBJS (JAVASCRIPT)', W - 96, 180, 26, MONO, ASH, { sp: 1.2, align: 'right' });
    lab(c, 'FROM LOADING TO PAINTING: 5 OF ITS STAGES, SIMPLIFIED', W - 96, 218, 26, MONO, rgb(BONE, 0.8), { sp: 1.2, align: 'right' });
    c.restore();
    // the lone page, before the first stage is named
    {
      const t0 = s('itself', 0.0), a = sm(t0, t0 + 0.3, t) * (1 - sm(s('read', -0.1), s('read', 0.3), t)) * outA;
      if (a > 0.01) {
        const e3 = this.stack.leftEdge(5.4), q = this.proj(e3.x, e3.y, e3.z), w = 480, qy = Math.max(q.y, 70 + 4 * 104);
        c.save(); c.globalAlpha = a;
        c.strokeStyle = rgb(SIG, 0.9); c.lineWidth = 2.5; c.beginPath(); c.moveTo(q.x - 20, qy); c.lineTo(q.x + 6, q.y); c.stroke();
        glass(c, q.x - 20 - w, qy - 52, w, 104, { acc: SIG });
        lab(c, 'YOUR PAGE', q.x - 20 - w + 26, qy - 8, 32, HEAVY, BONE, { sp: 2 });
        txt(c, 'an invented page: ILLUSTRATION', q.x - 20 - w + 28, qy + 32, 26, MED, rgb(BONE, 0.85));
        c.restore();
      }
    }
    for (let i = 0; i < 5; i++) {
      const t0 = s(words[i]!, -0.05), a = sm(t0, t0 + 0.3, t) * outA; if (a <= 0.01) continue;
      const st = STAGES[i]!;
      const e3 = this.stack.leftEdge(5.4 + i * 2.0), q = this.proj(e3.x, e3.y, e3.z);
      const w = 480, qy = Math.max(q.y, 70 + (4 - i) * 104), lx = Math.max(q.x - 20 - w, 40);
      c.save(); c.globalAlpha = a;
      c.translate(-16 * (1 - ease.outCubic(clamp((t - t0) / 0.35))), 0);
      c.strokeStyle = rgb(st.hex, 0.9); c.lineWidth = 2.5; c.beginPath(); c.moveTo(lx + w, qy); c.lineTo(q.x + 6, q.y); c.stroke();
      glass(c, lx, qy - 52, w, 104, { acc: st.hex });
      lab(c, `0${i + 1}  ${st.name}`, lx + 26, qy - 8, 32, HEAVY, BONE, { sp: 2 });
      txt(c, st.sub, lx + 28, qy + 32, 28, MED, rgb(BONE, 0.85));
      c.restore();
    }
  }

  // 58 - 70: the release card: the extensions and the honest note, then ONE idea (the project's own numbers, big)
  releaseLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const a = sm(s('extensions', -0.25), s('extensions', 0.35), t) * (1 - sm(s('catch', -0.5), s('catch', -0.22), t));
    if (a <= 0.01) return;
    const x = 964, w = 860, y = 170, tp = s('project', -0.15);
    const grow = ease.inOutCubic(clamp((t - tp) / 0.45)), h = lerp(480, 650, grow);
    c.save(); c.globalAlpha = a;
    c.translate(0, (1 - ease.outCubic(clamp((t - s('extensions', -0.25)) / 0.6))) * 70);
    glass(c, x, y, w, h, { acc: SIG });
    lab(c, 'RELEASE 2026.51.1  \u00B7  ALPHA', x + 40, y + 62, 34, HEAVY, BONE, { sp: 2 });
    txt(c, '17 DEC 2026  \u00B7  FROM THE RELEASE NOTES', x + 42, y + 102, 26, MONO, ASH);
    c.fillStyle = rgb(SIG, 0.5); c.fillRect(x + 40, y + 126, w - 80, 2);
    // phase 1: the extensions the notes mention, and the note about the extension API
    const p1 = 1 - sm(tp, tp + 0.3, t);
    if (p1 > 0.01) {
      c.save(); c.globalAlpha *= p1; c.translate(0, -30 * grow);
      lab(c, 'EXTENSIONS THE NOTES MENTION', x + 40, y + 170, 26, MONOB, SIG, { sp: 3 });
      const exts: [string, number][] = [['uBlock Origin', s('ublock', -0.1)], ['Proton Pass', s('extensions', 0.5)], ['Vimium', s('extensions', 0.85)], ['DeArrow', s('extensions', 1.2)]];
      exts.forEach(([nm, ts], i) => {
        const cx = x + 40 + (i % 2) * 400, cy = y + 222 + Math.floor(i / 2) * 72, k = ob(clamp((t - ts) / 0.35));
        if (k <= 0.01) { // an empty slot until its chip arrives
          c.save(); c.setLineDash([8, 8]); c.strokeStyle = rgb(SIG, 0.35); c.lineWidth = 2; rr(c, cx, cy - 28, 360, 56, 14); c.stroke(); c.restore();
          return;
        }
        c.save(); c.translate(cx + 180, cy); c.scale(k, k); c.translate(-(cx + 180), -cy);
        rr(c, cx, cy - 28, 360, 56, 14); c.fillStyle = i === 0 ? 'rgba(40,70,140,0.9)' : 'rgba(30,45,90,0.85)'; c.fill(); c.strokeStyle = rgb(SIG, 0.9); c.lineWidth = i === 0 ? 3.5 : 2.5; c.stroke();
        c.fillStyle = SIG; c.beginPath(); c.arc(cx + 30, cy, 9, 0, TAU); c.fill();
        lab(c, nm, cx + 54, cy + 9, 28, BOLD, BONE, { sp: 0.6 });
        c.restore();
      });
      {
        const tu = s('ublock', -0.1), ring = clamp((t - tu) / 0.8);
        if (ring > 0 && ring < 1) {
          c.save(); c.globalAlpha *= 0.8 * (1 - ring); c.strokeStyle = SIG; c.lineWidth = 3;
          rr(c, x + 40 - 20 * ring, y + 222 - 28 - 20 * ring, 360 + 40 * ring, 56 + 40 * ring, 14 + 20 * ring); c.stroke(); c.restore();
        }
        const sw = clamp((t - (tu + 0.4)) / 1.6);
        if (sw > 0 && sw < 1) {
          const gx = x + 40 + sw * (w - 80), g = c.createLinearGradient(gx - 140, 0, gx + 140, 0);
          g.addColorStop(0, 'rgba(63,215,255,0)'); g.addColorStop(0.5, 'rgba(180,240,255,0.55)'); g.addColorStop(1, 'rgba(63,215,255,0)');
          c.save(); c.fillStyle = g; c.fillRect(x + 40, y + 124, w - 80, 4); c.restore();
        }
      }
      const kn = sm(s('extensions', 0.7), s('extensions', 1.1), t);
      if (kn > 0.01) {
        c.save(); c.globalAlpha *= kn;
        txt(c, 'EXTENSION API: INCOMPLETE, BUT MANY POPULAR', x + 42, y + 384, 26, MONO, rgb(BONE, 0.92));
        txt(c, 'EXTENSIONS ALREADY WORK  (2026.51.0 NOTES)', x + 42, y + 418, 26, MONO, rgb(BONE, 0.92));
        c.restore();
      }
      c.restore();
    }
    // phase 2: the numbers
    const p2 = sm(tp + 0.15, tp + 0.5, t);
    if (p2 > 0.01) {
      c.save(); c.globalAlpha *= p2;
      lab(c, 'UBLOCK ORIGIN, FIRST START: HOW LONG PAGES WAIT', x + 40, y + 176, 24, MONOB, SIG, { sp: 1.2 });
      const bx = x + 46, bw = 688;
      const k1 = ease.inOutQuad(clamp((t - s('first', 0.0)) / (s('n192', 0.15) - s('first', 0.0))));
      const tn = s('n27', -0.1), k0 = ease.outCubic(clamp((t - tn) / 0.5));
      lab(c, 'BEFORE', bx, y + 236, 26, MONOB, ASH, { sp: 3 });
      lab(c, k1 > 0.01 ? `${(19.2 * k1).toFixed(1)} s` : '-.- s', bx, y + 326, 96, HEAVYW, EMB, { sp: 0 });
      rr(c, bx, y + 346, bw, 22, 11); c.fillStyle = 'rgba(122,136,176,0.18)'; c.fill();
      if (k1 > 0.01) { rr(c, bx, y + 346, Math.max(22, bw * k1), 22, 11); c.fillStyle = EMB; c.fill(); }
      else {
        // the project's test is being announced: a light runs along the empty track
        const u = ((t - tp) * 0.55) % 1, sx = bx + u * (bw - 120);
        const gr = c.createLinearGradient(sx, 0, sx + 120, 0); gr.addColorStop(0, 'rgba(255,179,71,0)'); gr.addColorStop(0.5, 'rgba(255,179,71,0.55)'); gr.addColorStop(1, 'rgba(255,179,71,0)');
        c.save(); rr(c, bx, y + 346, bw, 22, 11); c.clip(); c.fillStyle = gr; c.fillRect(sx, y + 346, 120, 22); c.restore();
      }
      lab(c, 'NOW', bx, y + 424, 26, MONOB, ASH, { sp: 3 });
      rr(c, bx, y + 538, bw, 22, 11); c.fillStyle = 'rgba(122,136,176,0.18)'; c.fill();
      if (k0 > 0.01) {
        const sc = 1 + 0.28 * Math.max(0, 1 - ease.outBack(clamp((t - tn) / 0.3), 1.8));
        c.save(); c.translate(bx, y + 516); c.scale(sc, sc); lab(c, `${(2.7 * k0).toFixed(1)} s`, 0, 0, 96, HEAVYW, MINT, { sp: 0 }); c.restore();
        const nw = Math.max(22, bw * (2.7 / 19.2) * k0);
        rr(c, bx, y + 538, nw, 22, 11); c.fillStyle = MINT; c.fill();
        // the same PR lists Firefox at 1.9 s: a thin tick on the NOW track, by weight as well as by footnote
        const kt = sm(tn + 0.4, tn + 0.8, t);
        if (kt > 0.01) {
          c.save(); c.globalAlpha *= kt;
          const tx = bx + bw * (1.9 / 19.2);
          c.strokeStyle = BONE; c.lineWidth = 3; c.beginPath(); c.moveTo(tx, y + 528); c.lineTo(tx, y + 570); c.stroke();
          lab(c, 'FIREFOX, SAME PR: 1.9 s', bx + bw * (2.7 / 19.2) + 22, y + 556, 24, MONOB, rgb(BONE, 0.92), { sp: 1 });
          c.restore();
        }
      }
      txt(c, "THE PROJECT'S OWN TEST (RELEASE NOTES, PR #18717).", x + 46, y + 604, 26, MONO, ASH);
      txt(c, 'SAME PR: FIREFOX 1.9 s. MACHINE NOT STATED.', x + 46, y + 636, 26, MONO, ASH);
      c.restore();
    }
    c.restore();
  }

  // 70 - 81: the catch
  catchLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const a = sm(s('catch', -0.24), s('catch', -0.06), t) * (1 - sm(s('its', -0.35), s('its', 0.1), t));
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    // the stamp slams in (1.6 -> 1.0, outBack) with a short shake
    const dt = t - s('catch', 0), u = clamp((dt + 0.2) / 0.22), sc = 1.0 + 0.6 * (1 - ease.outBack(u, 1.7));
    const sh = dt >= 0 && dt < 0.5 ? [Math.sin(t * 90) * 6 * Math.exp(-dt * 9), Math.cos(t * 70) * 5 * Math.exp(-dt * 9)] : [0, 0];
    stamp(c, 'THE CATCH: ALPHA', 520 + sh[0]!, 190 + sh[1]!, { size: 74, acc: EMB, rot: -0.03, a: 1, sc });
    lab(c, 'AS OF 20 DEC 2026', 98, 292, 26, MONOB, ASH, { sp: 3 });
    const rows: [string, number, string][] = [
      ["SOME SITES WON'T WORK", s('some', -0.1), 'x'], ['IT WILL CRASH SOMETIMES', s('crash', -0.1), 'bolt'], ['NO SECURITY PROMISES YET', s('promises', -0.1), 'shield'], ['NO WINDOWS DOWNLOAD YET', s('windows', -0.1), 'win'],
    ];
    rows.forEach(([txtc, ts, ico], i) => {
      const k = ob(clamp((t - ts) / 0.4)); if (k <= 0.01) return;
      const x = 96, y = 330 + i * 126, w = 900, h = 100, col = i === 3 ? ASH : EMB;
      c.save(); c.translate(x + w / 2, y + h / 2); c.scale(0.92 + 0.08 * k, 0.92 + 0.08 * k); c.translate(-(x + w / 2), -(y + h / 2)); c.globalAlpha *= Math.min(1, k * 1.5);
      glass(c, x, y, w, h, { acc: col, fill: 'rgba(30,18,6,0.9)' });
      c.fillStyle = col; rr(c, x, y + 12, 10, h - 24, 5); c.fill();
      c.strokeStyle = col; c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round';
      const ix = x + 70, iy = y + h / 2;
      if (ico === 'x') { c.beginPath(); c.moveTo(ix - 18, iy - 18); c.lineTo(ix + 18, iy + 18); c.moveTo(ix + 18, iy - 18); c.lineTo(ix - 18, iy + 18); c.stroke(); }
      else if (ico === 'bolt') { c.beginPath(); c.moveTo(ix + 6, iy - 26); c.lineTo(ix - 14, iy + 4); c.lineTo(ix + 2, iy + 4); c.lineTo(ix - 6, iy + 26); c.lineTo(ix + 16, iy - 6); c.lineTo(ix, iy - 6); c.closePath(); c.stroke(); }
      else if (ico === 'shield') { c.beginPath(); c.moveTo(ix, iy - 26); c.lineTo(ix + 22, iy - 16); c.lineTo(ix + 18, iy + 10); c.lineTo(ix, iy + 26); c.lineTo(ix - 18, iy + 10); c.lineTo(ix - 22, iy - 16); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(ix - 6, iy - 10); c.lineTo(ix + 4, iy); c.lineTo(ix - 4, iy + 12); c.stroke(); }
      else { for (const [dx, dy] of [[-18, -18], [2, -18], [-18, 2], [2, 2]] as [number, number][]) c.strokeRect(ix + dx, iy + dy, 16, 16); }
      lab(c, txtc, x + 128, y + 66, 40, HEAVY, BONE, { sp: 1.5 });
      c.restore();
    });
    glass(c, 96, 846, 1240, 54, { acc: undefined, fill: 'rgba(6,10,26,0.86)', r: 12 });
    txt(c, "FROM THE ALPHA POST (23 NOV 2026): 'WE MAKE NO PROMISES ABOUT SECURITY TODAY'", 118, 881, 24, MONO, rgb(BONE, 0.92));
    c.restore();
  }

  // 81 - 86.7: the makers' verdict over the lit city; the roadmap is one slim band above it (a plan, not a promise)
  roadmapLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d), L = this.L;
    const a = sm(s('its', -0.05), s('its', 0.45), t) * (1 - sm(L[11]! - 0.9, L[11]! - 0.5, t));
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    // the timeline band (it leaves in the comma pause of "your everyday browser,": the quote, the chip and the lit city own the last 1.8 s)
    const bo = sm(s('everyday', 0.75), s('everyday', 1.15), t);
    if (bo < 0.99) {
    c.save(); c.globalAlpha *= 1 - bo; c.translate(0, -70 * ease.inCubic(bo));
    glass(c, 96, 80, W - 192, 330, { acc: SIG, fill: 'rgba(6,10,26,0.92)' });
    lab(c, "THE REPO FAQ'S ROADMAP: A PLAN, NOT A PROMISE", 140, 128, 26, MONOB, SIG, { sp: 3 });
    lab(c, 'AS OF 20 DEC 2026', W - 140, 128, 26, MONO, ASH, { sp: 3, align: 'right' });
    const y = 272, x0 = 200, x1 = W - 200;
    c.fillStyle = rgb(SIG, 0.25); c.fillRect(x0, y - 4, x1 - x0, 8);
    const items: [string, string, string, number, string][] = [['2026', 'ALPHA', 'LINUX + MACOS  \u00B7  NOW', s('its', 0.0), MINT], ['2027', 'BETA', 'LINUX + MACOS', s('its', 0.7), SIG], ['2028', 'STABLE', 'GENERAL USE', s('its', 1.4), EMB]];
    items.forEach(([yr, nm, sub, ts, col], i) => {
      const x = lerp(x0 + 140, x1 - 140, i / 2), k = ob(clamp((t - ts) / 0.45)); if (k <= 0.01) return;
      c.save(); c.translate(x, y); c.scale(k, k);
      c.fillStyle = i === 0 ? col : 'rgba(8,14,34,0.95)'; c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 26, 0, TAU); c.fill(); c.stroke();
      if (i === 0) { c.strokeStyle = INK; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-10, 0); c.lineTo(-3, 8); c.lineTo(12, -9); c.stroke(); }
      lab(c, yr, 0, -50, 64, HEAVYW, BONE, { align: 'center', sp: 2 });
      lab(c, nm, 0, 68, 34, HEAVY, col, { align: 'center', sp: 4 });
      lab(c, sub, 0, 100, 24, MONOB, ASH, { align: 'center', sp: 2 });
      c.restore();
    });
    c.restore(); }
    // the verdict, in the makers' words (site FAQ, "Can I use Ladybird today?"): the words light in voice order
    const dk = ob(clamp((t - s('isnt', -0.4)) / 0.5));
    if (dk > 0.01) {
      c.save(); c.globalAlpha *= dk;
      glass(c, 96, 650, W - 192, 220, { acc: MINT, fill: 'rgba(5,20,17,0.96)' });
      lab(c, "THE SITE'S FAQ, \"CAN I USE LADYBIRD TODAY?\"", 140, 698, 26, MONOB, MINT, { sp: 3 });
      const sweep = (line: string, x0q: number, yq: number, col: string, tA: number, tB: number) => {
        const ws = line.split(' '); let xq = x0q;
        ws.forEach((wd, i) => {
          const tw = lerp(tA, tB, i / Math.max(1, ws.length - 1));
          c.save(); c.globalAlpha *= 0.5 + 0.5 * sm(tw - 0.05, tw + 0.2, t);
          lab(c, wd, xq, yq, 40, HEAVY, col, { sp: 1 });
          c.restore();
          xq += measure(wd, HEAVY, 40, 1) + measure(' ', HEAVY, 40, 0) + 1;
        });
      };
      sweep("\u201CIT ISN'T READY TO REPLACE YOUR EVERYDAY BROWSER YET,", 140, 760, BONE, s('isnt', -0.1), s('everyday', 0.5));
      sweep("BUT IT'S READY FOR YOU TO EXPLORE AND REPORT ISSUES.\u201D", 140, 818, MINT, s('ready2', -0.3), s('explore', 0.2));
      c.restore();
      const ck = ob(clamp((t - s('explore', -0.2)) / 0.4));
      if (ck > 0.01) { c.save(); c.globalAlpha *= ck; chip(c, 'ladybird.org/download', W - 480, 470, { size: 30, acc: SIG, fill: 'rgba(8,14,34,0.92)', col: BONE, sp: 2, sc: 0.9 + 0.1 * ck }); c.restore(); }
    }
    c.restore();
  }

  // 87.3 - end: the name lands on "Ladybird" (the bookend of the 9.7 s card), the sources, the subscribe card
  endLayer(c: C, t: number) {
    const s = (k: string, d = 0) => this.s(k, d);
    const tl = s('ladybird12', -0.1), a = sm(tl - 0.1, tl + 0.2, t);
    if (a <= 0.01) return;
    c.save(); c.globalAlpha = a;
    // a dark pool behind the block (the plate edge and the roofs must not strike through the text)
    const g = c.createLinearGradient(0, 0, 0, 430); g.addColorStop(0, 'rgba(4,7,18,0.9)'); g.addColorStop(1, 'rgba(4,7,18,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1420, 430);
    kin(c, 'LADYBIRD', 96, 150, 88, HEAVYW, BONE, t, tl, { stagger: 0.04, sweepAt: tl + 0.7 });
    const k2 = sm(tl + 0.3, tl + 0.7, t);
    c.save(); c.globalAlpha *= k2;
    lab(c, 'BSD-2-CLAUSE  \u00B7  ALPHA FOR LINUX + macOS  \u00B7  LADYBIRD.ORG', 98, 200, 26, MONOB, SIG, { sp: 3 });
    lab(c, 'GITHUB.COM/LADYBIRDBROWSER/LADYBIRD', 98, 240, 26, MONO, ASH, { sp: 2.4 });
    lab(c, 'SOURCES: LADYBIRD DOCS (PROCESSARCHITECTURE, LIBWEB, FAQ),', 98, 290, 22, MONO, rgb(BONE, 0.85), { sp: 1.2 });
    lab(c, 'ALPHA POST, RELEASE NOTES 2026.51.0 + .1, PR #18717. CHECKED 20 DEC 2026.', 98, 320, 22, MONO, rgb(BONE, 0.85), { sp: 1.2 });
    c.restore();
    c.restore();
    subscribe(c, t, s('subscribe', -0.2), this.endAt, { x: W / 2 + 330, y: 560, s: 1.0, dark: true });
  }

  // ------------------------------------------------------------------ additive lines: tendrils, arcs, sparks
  override lines(X: LineBatch, f: Frame) {
    const t = f.t, s = (k: string, d = 0) => this.s(k, d);
    // the roll call lands (24.30, the music's drop): a ring of light leaves the hub across the plots
    {
      const th = s('launches', 0.19), dt = t - th;
      if (dt >= 0 && dt < 1.1) {
        const u = clamp(dt / 1.0), r = 1.6 + 22.4 * ease.outCubic(u), k = (1 - u) * (1 - u);
        let prev: { x: number; y: number; vis: number } | null = null;
        for (let i = 0; i <= 96; i++) {
          const an = (i / 96) * TAU, x = Math.cos(an) * r, z = Math.sin(an) * r;
          if (Math.abs(x) > 26 || Math.abs(z) > 17) { prev = null; continue; }
          const q = this.proj(x, 0.3, z);
          if (prev && q.vis > 0 && prev.vis > 0) X.seg2(prev.x, prev.y, q.x, q.y, 3 + 5 * k, hexLin(SIG, 2.6), 0.9 * k);
          prev = q;
        }
      }
    }
    // the hostile page reaches for renderer B and stops at the wall of its own dome
    const R = spec('ren');
    const t0 = s('reach', -0.1), t1 = this.tHit;
    if (t > t0 && t < s('everything', 0.4)) {
      const grow = ease.outCubic(clamp((t - t0) / Math.max(0.2, t1 - t0)));
      const reach = 3.15 * grow, from: Vec3 = [R.x, 5.6, R.z];
      for (let k = 0; k < 7; k++) {
        const ang = (k - 3) * 0.28 + Math.PI, wob = (u: number) => Math.sin(u * 9 + k * 1.7 + t * 14) * 0.18 * u;
        let prev: { x: number; y: number; vis: number } | null = null;
        for (let i = 0; i <= 14; i++) {
          const u = i / 14, dist = reach * u;
          const wx = from[0] + Math.cos(ang) * dist, wz = from[2] + Math.sin(ang) * dist * 0.6 + wob(u), wy = lerp(5.6, 1.0 + 0.5 * Math.sin(u * 3), u);
          const q = this.proj(wx, wy, wz);
          if (prev && q.vis > 0 && prev.vis > 0) { const fade = 1 - clamp((t - (t1 + 0.8)) / 0.6); X.seg2(prev.x, prev.y, q.x, q.y, 3.4 * (1 - 0.5 * u), hexLin(RED, 2.6), 0.9 * fade); }
          prev = q;
        }
      }
      if (t > t1) { const q = this.proj(R.x - 3.15, 1.2, R.z); sparks(X, t, t1, q.x, q.y, hexLin(MINT, 1.6), { n: 36, seed: 3, spread: 0.55, boost: 2.2, fall: 220 }); }
    }
    // the crash: sparks at the compositor, then a cyan burst when it is back
    {
      const G = spec('gpu'), q = this.proj(G.x, 1.6, G.z);
      sparks(X, t, this.tCrash, q.x, q.y, hexLin('#FF8A6A', 1.4), { n: 70, seed: 7, spread: 1.0, boost: 2.8, fall: 520 });
      sparks(X, t, this.tRebuild + 0.9, q.x, q.y - 40, hexLin(SIG, 1.2), { n: 40, seed: 11, spread: 0.8, boost: 2.4, fall: 160 });
    }
    // the reconnect arcs: renderer -> compositor
    const tb = this.tBack;
    if (t > tb - 0.1 && t < s('renderers5', 2.4)) {
      const G = spec('gpu');
      for (const [id, d0] of [['ren', 0.0], ['renB', 0.35]] as [string, number][]) {
        const P = spec(id), u = ease.outCubic(clamp((t - tb - d0) / 0.8)); if (u <= 0.01) continue;
        let prev: { x: number; y: number; vis: number } | null = null;
        const n = 26;
        for (let i = 0; i <= n * u; i++) {
          const v = i / n, x = lerp(P.x, G.x, v), z = lerp(P.z, G.z, v), y = 1.5 + Math.sin(v * Math.PI) * 5.5;
          const q = this.proj(x, y, z);
          if (prev && q.vis > 0 && prev.vis > 0) X.seg2(prev.x, prev.y, q.x, q.y, 4.0, hexLin(MINT, 2.2), 0.95);
          prev = q;
        }
        if (u >= 0.99) { const pv = ((t - tb - d0) * 0.9) % 1, x = lerp(P.x, G.x, pv), z = lerp(P.z, G.z, pv), y = 1.5 + Math.sin(pv * Math.PI) * 5.5, q = this.proj(x, y, z); X.seg2(q.x - 6, q.y, q.x + 6, q.y, 11, hexLin('#FFFFFF', 3), 0.9); }
      }
    }
  }

  override post(f: Frame): PostOverrides {
    const t = f.t;
    const dt = t - this.tCrash;
    const flash = dt >= 0 ? 0.42 * Math.exp(-dt * 14) : 0;
    const shake: [number, number] = dt >= 0 && dt < 0.5 ? [Math.sin(t * 90) * 5 * Math.exp(-dt * 8), Math.cos(t * 70) * 4 * Math.exp(-dt * 8)] : [0, 0];
    const fade = 0.85 * clamp(1 - (this.runEnd - t) / 0.9);
    const tn = this.s('n27', -0.1), thL = this.s('launches', 0.19), zoom = (t < 1.6 ? 1 + 0.045 * Math.exp(-t * 3.2) : 1) + (t >= tn ? 0.03 * Math.exp(-(t - tn) * 7) : 0) + (t >= thL ? 0.02 * Math.exp(-(t - thL) * 8) : 0);
    return { bloom: 0.85, bloomThreshold: 0.8, vignette: 0.42, grain: 0.035, halation: 0.18, ca: 0.9, flash, shake, fade, zoom };
  }
}
