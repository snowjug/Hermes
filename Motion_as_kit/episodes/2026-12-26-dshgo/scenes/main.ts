// DSH Go video (theme `pneumatic`): a pneumatic-tube office. The agent's question rides a paper capsule from the computer to the
// phone on the couch; one tap sends the answer back. One continuous plate: two 3D sets (office, hive) under 2D panels.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { clamp, ease, lerp } from '@engine/util';
import { font } from '@engine/type';
import { HEX } from '@engine/palette';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import * as S from '@ep/screens';
import * as P from '@ep/panels';
import { buildOffice, buildHive, updateHive, hopHive, MON, PHONE, PC, type Office, type Hive } from '@ep/world';
import { onCurve } from '@ep/tubes';
import script from '@ep/script.json';

type C = CanvasRenderingContext2D;
type V3 = [number, number, number];
interface Pose { pos: V3; tgt: V3 }
interface Seg { at: number; set: 'office' | 'hive'; pose: (t: number) => Pose; move?: number }

const mixPose = (a: Pose, b: Pose, k: number): Pose => ({
  pos: [lerp(a.pos[0], b.pos[0], k), lerp(a.pos[1], b.pos[1], k), lerp(a.pos[2], b.pos[2], k)],
  tgt: [lerp(a.tgt[0], b.tgt[0], k), lerp(a.tgt[1], b.tgt[1], k), lerp(a.tgt[2], b.tgt[2], k)],
});
const snap = (t: number) => Math.round(t * 30) / 30;
const sine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));

export default class DshMain extends Stage {
  private office!: Office;
  private hive!: Hive;
  private cam = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 200);
  private A: P.Anchors = {};
  private segs: Seg[] = [];
  private chunks: CapChunk[] = [];
  private ms!: THREE.WebGLRenderTarget;
  private cacheRT!: THREE.WebGLRenderTarget;
  private cacheKey = -1;
  private fast: [number, number][] = [];
  private screens: Record<'term' | 'phone' | 'pc', { c: HTMLCanvasElement; x: C; tex: THREE.CanvasTexture; key: string }> = {} as never;
  private hiveIn: number[] = [];

  private wd(line: number, word: string, nth = 0) {
    const k = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    const ws = this.ctx.lyrics.lines[line]!.words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9]/g, '') === k);
    if (!ws[nth]) throw new Error(`no word '${word}' in line ${line}`);
    return ws[nth]!.start;
  }

  private screen(id: 'term' | 'phone' | 'pc', w: number, h: number) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    this.screens[id] = { c, x, tex, key: '' };
    return tex;
  }

  override build() {
    const L = this.ctx.lyrics.lines;
    const s = (i: number) => L[i]!.start;
    const w = (i: number, q: string, n = 0) => this.wd(i, q, n);
    const A = this.A;
    Object.assign(A, {
      stopped: w(0, 'stopped'), waiting: w(0, 'waiting'), l1: s(1), nowhere: w(1, 'nowhere'),
      dsh: s(2), named: w(2, 'DSH'), question: w(2, 'question'), phone: w(2, 'phone'),
      l3: s(3), cmd: w(3, 'command'), why: w(3, 'why'),
      l4: s(4), tap1: w(4, 'Tap'), allow: w(4, 'Allow'), once: w(4, 'once'), carries: w(4, 'carries'),
      tap2: w(4, 'Tap', 1), decline: w(4, 'Decline'), doesnt: w(4, "doesn't"),
      l5: s(5), free: w(5, 'free'), open: w(5, 'open'), community: w(5, 'community'), began: w(5, 'began'), harness: w(5, "DeepSeek's"),
      claude: w(5, 'Claude'), codex: w(5, 'Codex'), more: w(5, 'more'), one: w(5, 'one'),
      l6: s(6), run: w(6, 'run'), onphone: w(6, 'phone'),
      l7: s(7), control: w(7, 'control'), tapApps: w(7, 'tap'), apps: w(7, 'apps'), passwords: w(7, 'Passwords'), payments: w(7, 'payments'), blocked: w(7, 'blocked'),
      l8: s(8), computer: w(8, 'computer'), ssh: w(8, 'SSH'), pair: w(8, 'pair'), scanning: w(8, 'scanning'), code: w(8, 'code'),
      l9: s(9), steer: w(9, 'Steer'), queue: w(9, 'queue'),
      l10: s(10), machine: w(10, 'machine'), hive: w(10, 'Hive'), phone10: w(10, 'phone'), computers: w(10, 'computers'), servers: w(10, 'servers'),
      l11: s(11), ask: w(11, 'ask'), waiting11: w(11, 'waiting'), queue11: w(11, 'queue'),
      l12: s(12), n75: w(12, '75,000'), stars: w(12, 'stars'), agpl: w(12, 'AGPL'),
      l13: s(13), catch: w(13, 'catch'), unofficial: w(13, 'unofficial'), bring: w(13, 'bring'),
      l14: s(14), iphone: w(14, 'iPhone'), ds14: w(14, "DeepSeek's"), preview: w(14, 'preview'), so14: w(14, 'so'),
      l15: s(15), agents: w(15, 'agents'), pocket: w(15, 'pocket'), sub: w(15, 'Subscribe'),
    });
    A.launch = A.dsh! - 0.05;
    A.arrive = A.phone! + 0.12;
    A.backAt = A.once! + 0.18;
    A.backDone = A.carries! + 0.55;

    this.office = buildOffice(this.ctx.renderer, this.screen('term', 1280, 765), this.screen('phone', 600, 1290), this.screen('pc', 1024, 640));
    this.hive = buildHive(this.ctx.renderer);
    this.hiveIn = [A.l10! - 0.35, A.computers! - 0.1, A.servers! - 0.1, A.computers! + 0.12];
    this.ms = makeRT(W, H, { samples: 2 });
    this.cacheRT = makeRT(W, H);
    this.buildCamera();
    const plan = (script as { lines: { plan: number[] }[] }).lines.map((l) => l.plan);
    this.chunks = makeChunks(L, this.ctx.audio.duration, { fam: S.BOLD, size: 52, maxW: 1240, maxWords: 4, gap: 18, plan, hold: 0.9 });
  }

  private buildCamera() {
    const A = this.A;
    const k = (t: number, a: number, b: number) => sine((t - a) / (b - a));
    const still = (p: Pose, a: number, b: number, drift: V3 = [0.5, 0.15, -0.4]) => (t: number) => {
      const u = clamp((t - a) / Math.max(0.1, b - a)) - 0.5;
      return { pos: [p.pos[0] + drift[0] * u, p.pos[1] + drift[1] * u, p.pos[2] + drift[2] * u] as V3, tgt: p.tgt };
    };
    const HOOK0: Pose = { pos: [-10.5, 3.25, 8.9], tgt: [-9.35, 2.95, -0.5] };
    const HOOK1: Pose = { pos: [-9.75, 3.05, 7.7], tgt: [-9.3, 2.9, -0.5] };
    const HOOK2: Pose = { pos: [-9.5, 2.95, 6.75], tgt: [-9.35, 3.05, -0.5] };
    const AWAY: Pose = { pos: [-2.3, 5.4, 20.5], tgt: [-1.1, 2.9, -0.8] };
    const CARD: Pose = { pos: [9.95, 3.55, 9.9], tgt: [10.55, 3.05, 0] };
    const TERM: Pose = { pos: [-9.9, 2.95, 8.1], tgt: [-9.35, 2.75, -0.5] };
    const AGENTS: Pose = { pos: [5.5, 3.6, 9.4], tgt: [6.1, 3.15, 0] };
    const ENGINE: Pose = { pos: [7.0, 3.35, 10.2], tgt: [6.95, 2.95, 0.2] };
    const CONTROL: Pose = { pos: [10.0, 3.35, 10.2], tgt: [10.3, 2.95, 0] };
    const CONNECT: Pose = { pos: [13.4, 4.6, 14.6], tgt: [13.6, 3.0, -0.5] };
    const STEER: Pose = { pos: [6.0, 3.35, 10.2], tgt: [6.4, 2.95, 0] };
    const BACK: Pose = { pos: [-0.6, 6.0, 19.5], tgt: [0.4, 3.2, -1.0] };
    const CTA: Pose = { pos: [6.2, 3.4, 10.6], tgt: [5.55, 3.0, 0] };
    const follow = (u: number, dir = 1): Pose => {
      const p = this.office.tube.curve.getPointAt(clamp(u));
      return { pos: [p.x - 1.1 * dir, p.y + 0.35, p.z + 5.6], tgt: [p.x + 0.55 * dir, p.y - 0.25, p.z] };
    };
    const flightU = (t: number) => sine((t - A.launch!) / (A.arrive! - A.launch!));
    const hivePre: Pose = { pos: [-0.4, -3.0, 10.0], tgt: [0.1, -2.7, 0] };
    const hiveClose: Pose = { pos: [0.3, -2.75, 8.4], tgt: [0.3, -2.7, 0] };
    const hiveWide: Pose = { pos: [0.4, -0.4, 19.2], tgt: [0.1, 0.35, 0] };
    const hiveQueue: Pose = { pos: [3.5, -0.3, 23.2], tgt: [3.5, 0.0, 0] };

    this.segs = [
      // push in on the question once the line has landed, so the hook never stalls
      { at: 0, set: 'office', pose: (t) => mixPose(mixPose(HOOK0, HOOK1, ease.outCubic(clamp(t / A.waiting!))), HOOK2, sine((t - A.waiting!) / 1.2)) },
      { at: A.l1! - 0.12, set: 'office', pose: still(AWAY, A.l1!, A.dsh!, [1.2, 0.2, -1.2]), move: 0.95 },
      { at: A.launch! - 0.35, set: 'office', pose: (t) => follow(flightU(t)), move: 0.6 },
      { at: A.arrive! - 0.25, set: 'office', pose: still({ pos: [9.0, 3.7, 9.8], tgt: [9.6, 3.3, 0] }, A.arrive!, A.l3!), move: 0.7 },
      { at: A.l3! - 0.25, set: 'office', pose: still(CARD, A.l3!, A.carries!), move: 0.6 },
      { at: A.carries! + 0.18, set: 'office', pose: (t) => mixPose(TERM, { pos: [TERM.pos[0] + 0.35, TERM.pos[1], TERM.pos[2] - 0.7], tgt: TERM.tgt }, k(t, A.carries!, A.tap2!)) },
      { at: A.tap2! + 0.04, set: 'office', pose: still(CARD, A.tap2!, A.l5!, [-0.4, 0, 0.3]) },
      { at: A.l5! - 0.25, set: 'office', pose: still(AGENTS, A.l5!, A.l6!, [1.3, 0.25, -0.8]), move: 0.8 },
      { at: A.l6! - 0.2, set: 'office', pose: still(ENGINE, A.l6!, A.l7!, [0.2, 0.1, -0.7]), move: 0.6 },
      { at: A.l7! - 0.08, set: 'office', pose: still(CONTROL, A.l7!, A.l8!, [-0.6, 0.1, -0.5]) },
      { at: A.l8! - 0.12, set: 'office', pose: still(CONNECT, A.l8!, A.l9!, [0.8, 0.2, -1.0]), move: 0.9 },
      { at: A.l9! - 0.22, set: 'office', pose: still(STEER, A.l9!, A.l10!, [-1.3, 0.2, -1.4]), move: 0.7 },
      { at: A.l10! - 0.08, set: 'hive', pose: (t) => mixPose(mixPose(hivePre, hiveClose, sine((t - A.l10! + 0.08) / 2.6)), hiveWide, sine((t - A.computers! + 0.7) / 1.3)) },
      { at: A.ask! - 0.2, set: 'hive', pose: still(hiveWide, A.ask!, A.waiting11!, [1.0, 0.25, -0.4]), move: 1.0 },
      { at: A.waiting11! - 0.35, set: 'hive', pose: still(hiveQueue, A.waiting11!, A.l12!, [0.4, 0, -0.8]), move: 0.8 },
      { at: A.l12! - 0.08, set: 'office', pose: still(BACK, A.l12!, A.l15!, [3.5, 0.4, -1.5]) },
      { at: A.l15! - 0.15, set: 'office', pose: still(CTA, A.l15!, this.ctx.audio.duration, [-0.7, 0.05, -1.2]), move: 0.9 },
    ];
    // motion blur where the camera or a capsule moves
    this.fast = [
      ...this.segs.filter((g) => g.move).map((g): [number, number] => [g.at - 0.02, g.at + g.move! + 0.05]),
      ...this.segs.slice(1).filter((g) => !g.move).map((g): [number, number] => [g.at - 0.02, g.at + 0.24]),
      [A.launch! - 0.05, A.arrive! + 0.15], [A.backAt! - 0.05, A.backDone! + 0.1], [A.l8! - 0.05, A.l8! + 1.6],
    ];
  }

  private segAt(t: number) {
    // shots switch on frame times, so no motion-blur sub-frame ever averages two of them
    const tq = snap(t) + 1e-4;
    let i = this.segs.length - 1;
    while (i > 0 && tq < this.segs[i]!.at) i--;
    return i;
  }

  private camAt(t: number): { set: 'office' | 'hive'; pose: Pose; i: number } {
    const i = this.segAt(t), g = this.segs[i]!;
    let pose = g.pose(t);
    if (g.move && i > 0) {
      const u = clamp((t - g.at) / g.move);
      if (u < 1) {
        const prev = this.segs[i - 1]!;
        if (prev.set === g.set) pose = mixPose(prev.pose(t), pose, sine(u));
      }
    }
    return { set: g.set, pose, i };
  }

  private aim(t: number) {
    const c = this.camAt(t);
    this.cam.position.set(...c.pose.pos);
    this.cam.lookAt(...c.pose.tgt);
    this.cam.updateMatrixWorld();
    return c;
  }

  project = (x: number, y: number, z: number): [number, number] => {
    const v = new THREE.Vector3(x, y, z).project(this.cam);
    return [(v.x + 1) * 960, (1 - v.y) * 540];
  };

  // ------------------------------------------------------------------ screens (frame-snapped)
  private updateScreens(tf: number) {
    const A = this.A;
    const term = this.screens.term;
    const waitT = tf < A.carries! + 0.18 ? 764 + tf : null;
    const run = tf >= A.carries! + 0.18 && tf < A.tap2! + 0.04 ? clamp((tf - A.carries! - 0.14) / 0.45) : tf >= A.l5! && tf < A.l15! ? 1 : 0;
    const typed = clamp((tf + 0.6) / 0.9), ask = clamp((tf - 0.3) / 0.3);
    const tk = `${typed.toFixed(3)}|${ask.toFixed(2)}|${waitT === null ? '-' : Math.floor(waitT)}|${run.toFixed(2)}|${Math.floor(tf * 2.6) % 2}`;
    if (term.key !== tk) {
      S.terminal(term.x, 1280, 765, { typed, ask: run > 0 ? 0 : ask, wait: waitT, run, declined: 0, blink: Math.floor(tf * 2.6) % 2 === 0 });
      term.key = tk; term.tex.needsUpdate = true;
    }
    const ph = this.screens.phone;
    let view: S.PhoneView = 'home';
    const st: S.PhoneState = {};
    // a plain lock screen until the capsule lands, then the notification drops in
    if (tf < A.l3! - 0.1) { view = 'home'; st.k = clamp((tf - A.arrive!) / 0.35); }
    else if (tf < A.l5! - 0.15) {
      view = 'card';
      const second = tf >= A.tap2! + 0.04;
      st.card = { command: second ? 0 : clamp((tf - A.cmd!) / 0.1) * clamp((A.why! - tf) / 0.1), reason: second ? 0 : clamp((tf - A.why!) / 0.1) * clamp((A.tap1! - tf) / 0.1) };
      if (!second && tf >= A.allow! - 0.06) { st.card.press = 'allow'; st.card.k = clamp((tf - A.allow! + 0.06) / 0.5); }
      if (second && tf >= A.decline! - 0.06) { st.card.press = 'decline'; st.card.k = clamp((tf - A.decline! + 0.06) / 0.5); }
      st.k = second ? clamp((tf - A.doesnt! + 0.25) / 0.2) : 0;
    } else if (tf >= A.l5! - 0.15 && tf < A.l6! - 0.1) {
      view = 'agents';
      st.k = clamp((tf - A.began! + 0.3) / 1.6) * 7;
      if (tf < A.began! - 0.3) { view = 'home'; st.k = 1; }
    } else if (tf >= A.l6! - 0.1 && tf < A.l7! - 0.08) { view = 'engine'; st.k = tf - A.l6!; }
    else if (tf >= A.l7! - 0.08 && tf < A.l8! - 0.05) {
      view = 'control';
      st.on = clamp((tf - A.control!) / 0.25);
      st.acts = clamp((tf - A.tapApps!) / 0.3) + clamp((tf - A.apps!) / 0.3);
      st.k = clamp((tf - A.passwords! + 0.1) / 0.35);
      // the taps land on the steps it has run
      const taps: [number, number, number][] = [[520, 344, A.control! - 0.05], [120, 792, A.tapApps!], [120, 892, A.apps!]];
      for (const [x, y, at] of taps) if (tf >= at && tf < at + 0.4) st.tap = [x, y, (tf - at) / 0.4];
    } else if (tf >= A.l8! - 0.05 && tf < A.l9! - 0.1) { view = 'hosts'; st.k = tf >= A.ssh! - 0.2 ? 1 : 0; }
    else if (tf >= A.l9! - 0.1 && tf < A.l10! - 0.08) { view = 'queue'; st.k = clamp((tf - A.queue! + 0.1) / 0.35); }
    else if (tf >= A.l15! - 0.15) view = 'home';
    const pk = view + JSON.stringify(st, (_, v) => (typeof v === 'number' ? Math.round(v * 40) / 40 : v)) + (view === 'engine' ? Math.round(tf * 30) : '');
    if (ph.key !== pk) { S.phone(ph.x, view, st); ph.key = pk; ph.tex.needsUpdate = true; }
    const pc = this.screens.pc;
    const paired = tf >= A.code! + 0.1;
    if (pc.key !== String(paired)) {
      const x = pc.x;
      x.fillStyle = '#14100C'; x.fillRect(0, 0, 1024, 640);
      S.text(x, 'DSH Go · desktop', 48, 78, 40, S.BOLD, '#F5ECDC');
      S.text(x, 'Scan with your phone', 48, 132, 30, S.SANS, '#B59F86');
      // a decorative code (deliberately not a readable QR)
      const n = 21, cell = 17, x0 = 512 - (n * cell) / 2, y0 = 190;
      x.fillStyle = '#F4E8CF'; x.fillRect(x0 - 22, y0 - 22, n * cell + 44, n * cell + 44);
      x.fillStyle = '#1A120B';
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const fin = (i < 6 && j < 6) || (i > n - 7 && j < 6) || (i < 6 && j > n - 7);
        const ring = fin && (i % (n - 6) === 0 || j % (n - 6) === 0 || i % (n - 6) === 5 || j % (n - 6) === 5);
        if (ring || (!fin && ((i * 7 + j * 13 + i * j) % 5) < 2)) x.fillRect(x0 + i * cell, y0 + j * cell, cell - 2, cell - 2);
      }
      for (const [cx, cy] of [[3, 3], [n - 3, 3], [3, n - 3]] as const) { x.fillStyle = HEX.ember; x.beginPath(); x.arc(x0 + cx * cell, y0 + cy * cell, 22, 0, Math.PI * 2); x.fill(); }
      if (paired) { S.box(x, 262, 300, 500, 120, 60, HEX.acid); S.text(x, '✓ paired', 512, 382, 62, S.HEAVY, '#10240C', 'center'); }
      pc.key = String(paired); pc.tex.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------------ 3D
  private updateOffice(t: number) {
    const A = this.A, O = this.office;
    O.dust(t);
    const u = sine((t - A.launch!) / (A.arrive! - A.launch!));
    const cap = O.capsule;
    // during the catch a capsule keeps travelling behind the slips
    const loop = t >= A.l13! && t < A.l15! - 0.2;
    cap.visible = t < A.l3! + 0.25 || loop || t >= A.l15! - 0.2;
    if (t < A.launch!) onCurve(cap, O.tube.curve, 0.035 + 0.006 * Math.sin(t * 5));
    else if (loop) { const q = ((t - A.l13!) / 4.2) % 2; onCurve(cap, O.tube.curve, 0.08 + 0.84 * sine(q < 1 ? q : 2 - q), q < 1 ? 1 : -1); }
    else if (t < A.l15! - 0.2) onCurve(cap, O.tube.curve, lerp(0.035, 0.975, u));
    else onCurve(cap, O.tube.curve, 0.93 + 0.008 * Math.sin(t * 3));
    const back = O.back;
    back.visible = t >= A.backAt! - 0.1 && t < A.tap2! + 0.04;
    const bu = sine((t - A.backAt!) / (A.backDone! - A.backAt!));
    onCurve(back, O.tube.curve, lerp(0.975, 0.04, bu), -1);
    O.linkCaps.forEach((c, i) => {
      const from = i === 0 ? A.l8! + 0.2 : A.scanning! + 0.25;
      const k = clamp((t - from) / 1.3);
      c.visible = k > 0 && k < 1;
      onCurve(c, O.link.curve, i === 0 ? sine(k) : 1 - sine(k), i === 0 ? 1 : -1);
    });
    O.link.group.visible = t >= A.l8! - 0.3 && t < A.l10!;
    const lamp = O.lamp.material as THREE.SpriteMaterial;
    const hit = (at: number) => (t >= at ? Math.exp(-(t - at) / 0.35) : 0);
    lamp.opacity = 0.5 * hit(A.arrive!) + 0.45 * hit(A.once!) + 0.35 * hit(A.arrive! - 0.05);
    lamp.color.set(t >= A.once! && t < A.tap2! ? HEX.acid : '#FFC877');
    O.phoneGroup.rotation.y = t >= A.l15! - 0.15 ? lerp(0, -0.22, sine((t - A.l15!) / 3)) : 0;
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const c = this.aim(f.t);
    const A = this.A;
    const r = this.ctx.renderer;
    this.updateScreens(snap(f.t));
    clearRT(r, this.ms, [0, 0, 0], 1);
    r.setRenderTarget(this.ms);
    if (c.set === 'office') {
      this.updateOffice(f.t);
      r.render(this.office.scene, this.cam);
    } else {
      updateHive(this.hive, f.t, this.hiveIn, A.ask! - 0.4);
      hopHive(this.hive, f.t, A.computers! + 0.6, A.waiting11! + 0.4);
      r.render(this.hive.scene, this.cam);
    }
    this.ctx.comp.draw(r, this.ms.texture, out, { premult: false, mode: 'replace' });
  }

  override draw(c: C, f: Frame) {
    const t = f.t, A = this.A;
    this.aim(snap(t));
    // soften the set behind the big panels
    const dim = Math.max(
      0.48 * clamp((t - A.l12! + 0.08) / 0.2) * clamp((A.l15! - 0.1 - t) / 0.2),
      0.25 * clamp((t - A.l5! + 0.1) / 0.3) * clamp((A.began! - t) / 0.3),
    );
    if (dim > 0) { c.fillStyle = `rgba(14,9,5,${dim})`; c.fillRect(0, 0, 1920, 1080); }
    P.hook(c, t, A);
    if (t < A.l3! - 0.2) P.illu(c, 1776, 1020);
    // recreated screens behind the other panels are tagged too
    if ((t >= A.l5! - 0.1 && t < A.l6! - 0.05) || (t >= A.l12! - 0.1 && t < A.l15!)) P.illu(c, 1780, 70);
    if (t >= A.l15!) P.illu(c, 1780, 70, clamp((t - A.l15!) / 0.3));
    if (t > A.l1! - 0.1 && t < A.dsh! + 0.1) {
      const [dx] = this.project(MON.x, 0.3, 0.5);
      const [px] = this.project(PHONE.x, 0.3, 0.5);
      P.away(c, t, A, [dx, 0], [px, 0]);
    }
    P.nameCard(c, t, A);
    P.card(c, t, A);
    P.resumed(c, t, A);
    P.roster(c, t, A);
    P.onPhone(c, t, A);
    P.control(c, t, A);
    if (t > A.l8! - 0.1 && t < A.l9! + 0.1) P.connect(c, t, A, this.project(PHONE.x, PHONE.y, PHONE.z), this.project(PC.x, PC.y, PC.z + 0.3));
    P.steer(c, t, A);
    if (this.camAt(snap(t)).set === 'hive') {
      const a = this.project(0, 0, 0), b = this.project(1, 0, 0);
      P.hive(c, t, A, this.project, Math.abs(b[0] - a[0]), this.hiveIn);
    }
    P.proof(c, t, A);
    P.catchPanel(c, t, A);
    P.outro(c, t, A, this.ctx.audio.duration);
  }

  override top(c: C, f: Frame) {
    const t = f.t, A = this.A;
    // the tool's name on screen from frame 0, out of the way of the panels (the name card takes over at "Run it through")
    if (t < A.dsh! - 0.1) S.chip(c, 1776, 52, 'DSH Go', { size: 36, fill: HEX.ember, col: '#FFF4E4', fam: S.HEAVY });
    else if (t >= A.l3! - 0.1 && t < A.l15! - 0.1 && !(t >= A.l5! - 0.1 && t < A.began! - 0.2)) S.chip(c, 130, 64, 'DSH Go', { size: 30, fill: 'rgba(20,13,8,0.82)', line: HEX.signal });
    subscribe(c, t, A.computers! + 0.3, A.computers! + 2.8, { x: 350, y: 850, s: 0.6, dark: true });
    subscribe(c, t, A.sub! - 0.05, this.ctx.audio.duration + 1, { x: 560, y: 760, s: 0.92, dark: true });
    this.captions(c, t);
  }

  private captions(c: C, t: number) {
    drawCaps(c, this.chunks, t, {
      cx: 960, y: 1018, rise: 12,
      before: (ctx, b) => {
        ctx.save(); ctx.globalAlpha = 0.95 * b.a;
        ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
        ctx.fillStyle = '#F4E8CF';
        ctx.beginPath(); ctx.roundRect(b.x - 30, b.y - b.size * 1.02, b.w + 60, b.size * 1.44, 14); ctx.fill();
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.fillStyle = HEX.signal; ctx.fillRect(b.x - 30, b.y - b.size * 1.02, 8, b.size * 1.44); ctx.fillRect(b.x + b.w + 22, b.y - b.size * 1.02, 8, b.size * 1.44);
        ctx.restore();
      },
      word: (ctx, d) => {
        ctx.save(); ctx.globalAlpha = d.a * (d.state === 'future' ? 0.45 : 1);
        ctx.font = font(S.BOLD, d.size); ctx.textBaseline = 'alphabetic';
        if (d.state === 'on') {
          ctx.fillStyle = HEX.ember;
          ctx.beginPath(); ctx.roundRect(d.x - 9, d.y - d.size * 0.86, d.w + 18, d.size * 1.14, 10); ctx.fill();
          ctx.fillStyle = '#FFF6E8';
        } else ctx.fillStyle = '#24170D';
        ctx.fillText(d.s, d.x, d.y);
        ctx.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, A = this.A;
    const hit = (at: number, amp: number, hl = 0.09) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    let zoom = 1 + hit(A.once!, 0.022) + hit(A.doesnt!, 0.02) + hit(A.catch!, 0.02) + hit(A.blocked!, 0.014) + hit(A.arrive!, 0.012) + hit(A.queue11!, 0.012);
    // the punch on a hard cut switches on the frame the shot does
    for (const g of this.segs) if (!g.move && g.at > 0) zoom += snap(t) + 1e-4 >= g.at ? 0.05 * (1 - ease.outCubic(clamp((t - g.at) / 0.22))) : 0;
    const sh = hit(A.once! + 0.02, 5, 0.06) + hit(A.doesnt! + 0.02, 5, 0.06) + hit(A.catch! + 0.02, 6, 0.06);
    return { bloom: 0.26, bloomThreshold: 0.86, vignette: 0.3, grain: 0.018, halation: 0.07, ca: 0.35, zoom, shake: [sh * Math.sin(t * 47), sh * Math.cos(t * 41)] };
  }

  /** calm frames: one sharp render per frame, reused by every sub-sample (the machine is shared) */
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    if (this.fast.some(([a, b]) => f.t >= a && f.t < b)) return super.render(f, out);
    const key = Math.round(f.t * 30), g = { ...f, t: key / 30 };
    if (this.cacheKey !== key) { super.render(g, this.cacheRT); this.cacheKey = key; }
    this.ctx.comp.draw(this.ctx.renderer, this.cacheRT.texture, out, { mode: 'replace', premult: false });
    return { hud: 0, ...this.post(g) };
  }
}
