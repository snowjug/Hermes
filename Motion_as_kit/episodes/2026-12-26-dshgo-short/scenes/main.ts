// DSH Go Short (theme `tubestation`): a brass pneumatic post office in teal enamel. Your agent's question rides a paper capsule down
// a glass tube from the computer to your phone; you stamp it; it rides back up. Frame 0 and the last frame match, so it loops.
// Recreated screens (terminal, notification, approval card) are tagged ILLUSTRATION. Facts: run r20261226-0910-1 FACTS.md.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { clamp, ease, lerp } from '@engine/util';
import { font } from '@engine/type';
import { Stage, keyOf } from '@kit/_stage';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { World, distFor, mixPose, PHONE_Y, C_X, type Pose } from '@ep/world';
import * as UI from '@ep/ui';
import * as P from '@ep/panels';
import { HEAVY, stamp, text } from '@ep/screens';
import script from '@ep/script.json';

type C = CanvasRenderingContext2D;
/** the waiting clock's value on frame 0 (00:12:44), an illustration */
const V0 = 764;
const AY = -1.733;
const sineIO = (x: number) => (1 - Math.cos(Math.PI * clamp(x))) / 2;
/** the subscribe card's time-warp (mirrored in sfx_cues.py) */
const SUB_SPEED = 1.4;

export default class DshGoShort extends Stage {
  private world!: World;
  private M!: P.Marks;
  private T!: Record<'launch' | 'slipEnd' | 'card' | 'tapz' | 'fold' | 'wback' | 'back0' | 'back1' | 'agents' | 'proof' | 'catch' | 'recap' | 'fly' | 'work' | 'cta' | 'wide' | 'swap' | 'ride0' | 'ride1', number>;
  private chunks: CapChunk[] = [];
  private fast: [number, number][] = [];
  private termC = document.createElement('canvas');
  private phoneC = document.createElement('canvas');
  private termTex!: THREE.CanvasTexture;
  private phoneTex!: THREE.CanvasTexture;
  private termKey = '';
  private phoneKey = '';
  private ms!: THREE.WebGLRenderTarget;
  private sharp!: THREE.WebGLRenderTarget;
  private soft!: THREE.WebGLRenderTarget;
  private half!: THREE.WebGLRenderTarget;
  private cacheRT!: THREE.WebGLRenderTarget;
  private cacheKey = -1;
  private bgKey = '';

  /** start of the nth word `q` of line i; lines 5 and 6 may be re-voiced, so they fall back to a place inside the line */
  private wd(i: number, q: string, nth = 0, frac?: number) {
    const line = this.ctx.lyrics.lines[i]!;
    const w = line.words.filter((x) => keyOf(x.w) === keyOf(q))[nth];
    if (w) return w.start;
    if (frac === undefined) throw new Error(`no word '${q}' (#${nth}) in line ${i}: ${line.text}`);
    return lerp(line.start, line.end, frac);
  }

  /** the DeepSeek harness is named "DeepSeek's harness" in the new take and "DeepSeek Harness" in the old one */
  private harnessAt() {
    const l = this.ctx.lyrics.lines[4]!;
    const w = l.words.find((x) => keyOf(x.w).startsWith('deepseek')) ?? l.words.find((x) => keyOf(x.w) === 'harness');
    if (!w) throw new Error(`no harness word in line 4: ${l.text}`);
    return w.start;
  }

  build() {
    const L = this.ctx.lyrics.lines, dur = this.ctx.audio.duration;
    const s = (i: number) => L[i]!.start;
    const w = (i: number, q: string, frac?: number) => this.wd(i, q, 0, frac);
    const M: P.Marks = {
      dur,
      stopped: w(0, 'stopped'), youre: w(0, "you're"),
      l1: s(1), free: w(1, 'free'), dsh: w(1, 'DSH'), phone: w(1, 'phone'),
      l2: s(2), command: w(2, 'command'), reason: w(2, 'reason'),
      l3: s(3), allow: w(3, 'Allow'), once: w(3, 'once'), or: w(3, 'or'), decline: w(3, 'Decline'),
      l4: s(4), harness: this.harnessAt(), claude: w(4, 'Claude'), codex: w(4, 'Codex'), and4: w(4, 'and'),
      l5: s(5), open: w(5, 'open', 0.08), over: w(5, 'over', 0.37), n75: w(5, '75,000', 0.45), stars: w(5, 'stars', 0.83),
      l6: s(6), unoff: w(6, 'unofficial', 0.3), bring: w(6, 'bring', 0.62), own: w(6, 'own', 0.8), key: w(6, 'key', 0.9),
      l7: s(7), read: w(7, 'read'), cmd7: w(7, 'command'), tap7: w(7, 'tap'), agents: w(7, "agent's"), back: w(7, 'back'),
      l8: s(8), stops: w(8, 'stops'), where: w(8, 'where'), end8: L[8]!.end,
    };
    this.M = M;
    // hard cuts sit on half frames, so no motion-blur sub-frame ever averages two shots
    const h = (x: number) => (Math.floor(x * 30) + 0.5) / 30;
    const launch = M.l1 - 0.06, slipEnd = launch + 0.55, ride0 = Math.max(slipEnd + 0.15, M.phone - 1.75);
    const fold = M.decline + 0.2, wback = h(fold + 0.18), back0 = wback + 0.03;
    const T = {
      launch, slipEnd, ride0, ride1: M.phone - 0.02,
      card: h(M.l2 - 0.1), tapz: M.l3 - 0.03, fold, wback, back0, back1: back0 + 0.57,
      agents: h(Math.min(M.claude, M.codex, M.harness) - 0.1), proof: h(M.l5 - 0.1), catch: h(M.l6 - 0.1), recap: h(M.l7 - 0.08),
      fly: M.agents - 0.1, work: h(M.agents + 0.22), cta: h(M.l8 - 0.1), wide: h(M.where - 0.12),
      // the last beat cuts back to the opening shot, whose run-up to frame 0 makes the loop seamless
      swap: h(Math.max(M.end8 + 0.72, dur - 0.95)),
    };
    this.T = T;

    this.termC.width = UI.TERM_W; this.termC.height = UI.TERM_H;
    this.phoneC.width = UI.PHONE_W; this.phoneC.height = UI.PHONE_H;
    const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    this.termTex = tex(this.termC); this.phoneTex = tex(this.phoneC);
    this.world = new World(this.ctx.renderer, this.termTex, this.phoneTex);
    this.ms = makeRT(W, H, { samples: 2 });
    this.sharp = makeRT(W, H);
    this.soft = makeRT((W * 2) / 3, (H * 2) / 3);
    this.half = makeRT(W / 2, H / 2);
    this.cacheRT = makeRT(W, H);

    const plan = (script as { lines: { plan: number[] }[] }).lines.map((l) => l.plan);
    this.chunks = makeChunks(L, dur, { fam: HEAVY, size: 66, maxW: 758, upper: true, maxWords: 3, gap: 24, plan, hold: 0.45 });
    // the last caption leaves before the loop cut, so the last frames are the opening's
    const last = this.chunks[this.chunks.length - 1]!;
    last.end = Math.min(last.end, T.swap - 0.04);
    // 'Or Decline' leaves as the answer lifts off: the ride shows the allowed one
    for (const ch of this.chunks) if (ch.start < T.wback && ch.end > T.wback) ch.end = T.back0 + 0.08;

    // where something moves fast (these render every sub-frame; the rest renders once per frame, sharp: stamps and slaps included,
    // and the soft-edged colour floods). Motion-blur samples per window for the render queue are listed with each one.
    this.fast = [
      [T.launch - 0.02, T.launch + 0.6],     // 12: the slip into the mouth
      [T.ride0 - 0.02, M.phone + 0.55],      // 10: the ride down and the landing push
      [T.card, T.card + 0.38],               // 12: the card rises
      [T.tapz - 0.02, T.tapz + 0.34],        // 8: the zoom on the buttons
      [T.fold, T.wback],                     // 12: the card folds away
      [T.back0, T.back1 + 0.02],             // 8: the answer rides back up
      ...P.plateOrder(M).map((p): [number, number] => [p.t - 0.25, p.t + 0.04]), // 12: the capsules zip into the plates
      [T.proof, T.proof + 0.3],              // 8: the proof card
      [T.recap, T.recap + 0.3],              // 8: the card returns
      [M.tap7 - 0.4, M.tap7 + 0.02],         // 8: the finger
      [T.fly - 0.02, T.work],                // 16: the answer flies off
    ];
  }

  private isFast(t: number) { return this.fast.some(([a, b]) => t >= a && t < b); }

  // ------------------------------------------------------------------------------------------ time, camera, 3D state
  /** the loop: the last fraction of a second replays the run-up to frame 0 */
  private tau(t: number) { return t >= this.T.swap ? t - this.M.dur : t; }
  private fsnap(t: number) { return Math.round(t * 30) / 30; }

  private stationA(ppu: number, o: Partial<Pose> = {}): Pose { return { x: 0.4, y: AY, z: 0, d: distFor(ppu), yaw: 0, pitch: 0, ...o }; }
  private stationB(y: number, ppu: number, o: Partial<Pose> = {}): Pose { return { x: 0.4, y, z: 0, d: distFor(ppu), yaw: 0, pitch: 0, ...o }; }
  /** both stations and the tube between them; the monitor's centre lands at screen y `monY` */
  private widePose(yaw: number, ppu = 80, monY = 330): Pose { return { x: 0.4, y: -(960 - monY) / ppu, z: 0, d: distFor(ppu), yaw, pitch: 0 }; }
  private hookPose(tau: number): Pose {
    const u = (tau + 0.6) / (this.T.launch + 0.6);
    return this.stationA(lerp(157, 148, u), { yaw: lerp(-0.17, 0.07, u), pitch: lerp(0.055, 0.0, u) });
  }
  private capU(t: number) { return sineIO((t - this.T.ride0) / (this.T.ride1 - this.T.ride0)); }

  private pose(t: number): Pose {
    const T = this.T, M = this.M;
    const mouth: Pose = { x: 0.45, y: -0.65, z: 0.5, d: distFor(168), yaw: 0.15, pitch: 0.05 };
    if (t >= T.swap) return this.hookPose(t - M.dur);
    if (t < T.launch) return this.hookPose(t);
    if (t < T.card) {
      if (t < T.ride0 - 0.05) {
        // at the mouth: the slip goes into the capsule while the name lands; a slow push keeps the frame alive
        const hold = clamp((t - T.launch - 0.55) / Math.max(0.1, T.ride0 - T.launch - 0.55));
        return mixPose(this.hookPose(T.launch), { ...mouth, d: distFor(lerp(168, 176, hold)) }, ease.inOutCubic(clamp((t - T.launch) / 0.55)));
      }
      const s = sineIO((t - (T.ride0 - 0.02)) / (T.ride1 + 0.06 - T.ride0));
      const bump = Math.sin(Math.PI * s);
      const cap = this.world.at(this.capU(t));
      const ride: Pose = {
        x: lerp(mouth.x, 0.4, s) + cap.x * 0.22 * bump, y: lerp(mouth.y, -11.55, s), z: lerp(mouth.z, 0, s),
        d: distFor(lerp(168, 170, s) - 52 * bump), yaw: lerp(0.15, 0, s) - 0.12 * bump, pitch: lerp(0.05, 0, s) + 0.1 * bump,
      };
      if (t < M.phone - 0.02) return ride;
      const k = ease.inOutCubic(clamp((t - (M.phone - 0.02)) / 0.6));
      // keep pushing in on the notification, so the shot never freezes
      const u = clamp((t - M.phone) / 1.4);
      return mixPose(ride, this.stationB(-11.05, 224 + 12 * u, { yaw: 0.04 - 0.06 * u }), k);
    }
    if (t < T.wback) {
      const u = (t - T.card) / (T.wback - T.card);
      return this.stationB(-11.85, lerp(150, 162, u), { yaw: lerp(0.1, -0.06, u), pitch: 0.02 });
    }
    if (t < T.agents) {
      const u = (t - T.wback) / (T.agents - T.wback);
      return this.widePose(lerp(0.13, 0.03, u), lerp(86, 80, ease.outCubic(u)), 385);
    }
    if (t < T.proof) {
      const u = clamp((t - T.agents) / (T.proof - T.agents));
      return { x: C_X + 0.4, y: lerp(-4.6, -7.4, u), z: 0, d: distFor(108), yaw: lerp(0.16, -0.12, u), pitch: 0.04 };
    }
    if (t < T.catch) {
      const u = clamp((t - T.proof) / (T.catch - T.proof));
      return { x: C_X + 0.4, y: lerp(-9.0, -10.4, u), z: 0, d: distFor(100), yaw: lerp(-0.14, 0.08, u), pitch: -0.03 };
    }
    if (t >= T.catch && t < T.recap) {
      // a slow swing behind the catch slips
      const u = clamp((t - T.catch) / (T.recap - T.catch));
      return this.stationB(-11.9, lerp(120, 136, u), { yaw: lerp(0.12, -0.08, u) });
    }
    if (t < T.work) {
      const u = clamp((t - T.recap) / (T.work - T.recap));
      return this.stationB(-11.9, lerp(148, 160, u), { yaw: lerp(-0.1, 0.02, u) });
    }
    if (t < T.cta) {
      const u = clamp((t - T.work) / (T.cta - T.work));
      return this.stationA(lerp(166, 150, ease.outCubic(u)), { yaw: lerp(0.1, 0.0, u), pitch: 0.02 });
    }
    if (t < T.wide) {
      // (continues the work shot: no cut here)
      const u = clamp((t - T.cta) / (T.wide - T.cta));
      return this.stationA(lerp(150, 166, u), { yaw: lerp(0.0, -0.08, u), pitch: lerp(0.02, 0.0, u) });
    }
    const u = clamp((t - T.wide) / (T.swap - T.wide));
    return this.widePose(lerp(-0.12, 0.04, u), lerp(72, 65, ease.outCubic(u)), 520);
  }

  private termState(t: number): UI.TermS {
    const T = this.T, M = this.M, tau = this.tau(t);
    const blink = ((((tau * 1.6 + 0.3) % 1) + 1) % 1) < 0.62;
    if (tau < T.launch) return { view: 'ask', run: 0, ask: 1, blink, lifted: false };
    if (t < T.back1 - 0.03) return { view: 'ask', run: 0, ask: 1, blink: false, lifted: true };
    if (t < T.cta) {
      const run = t < T.work ? 1 : [M.back - 0.08, M.back + 0.14, M.back + 0.36].filter((a) => t >= a).length;
      return { view: 'done', run, ask: 0, blink: false, lifted: false };
    }
    if (t < M.stops - 0.32) return { view: 'done', run: 3, ask: 0, blink: false, lifted: false };
    return { view: 'next', run: 0, ask: clamp((t - M.stops + 0.1) / 0.14), blink, lifted: false };
  }

  private phoneState(t: number): UI.PhoneS {
    const T = this.T, M = this.M;
    if (t >= T.swap || t < M.phone - 0.04) return { view: 'lock', notif: 0, stamp: -1 };
    if (t < T.fold - 0.02) return { view: 'notif', notif: clamp((t - M.phone + 0.04) / 0.28), stamp: -1 };
    if (t < T.agents) return { view: 'card', notif: 1, stamp: t - M.once };
    // the next round still asks on the phone until the tap lands
    if (t >= T.recap && t < M.tap7 + 0.15) return { view: 'card', notif: 1, stamp: -1 };
    if (t < T.cta) return { view: 'done', notif: 0, stamp: -1 };
    return { view: 'notif', notif: clamp((t - M.stops + 0.05) / 0.28), stamp: -1 };
  }

  private screens(t: number) {
    const a = this.termState(t), ak = `${a.view}|${a.run}|${a.ask.toFixed(2)}|${a.blink}|${a.lifted}`;
    if (ak !== this.termKey) { this.termKey = ak; UI.termScreen(this.termC.getContext('2d')!, a); this.termTex.needsUpdate = true; }
    const p = this.phoneState(t), pk = `${p.view}|${p.notif.toFixed(3)}|${p.view === 'card' ? Math.min(1, Math.max(-1, p.stamp)).toFixed(3) : ''}`;
    if (pk !== this.phoneKey) { this.phoneKey = pk; UI.phoneScreen(this.phoneC.getContext('2d')!, p); this.phoneTex.needsUpdate = true; }
  }

  private update3d(t: number) {
    const T = this.T, M = this.M;
    this.screens(t);
    const capOn = t >= T.slipEnd - 0.08 && t < T.ride1 + 0.05;
    const capQs = ease.outBack(clamp((t - T.slipEnd + 0.08) / 0.22)) * (1 - clamp((t - T.ride1 + 0.05) / 0.1));
    const backOn = t >= T.back0 - 0.04 && t < T.back1 + 0.03;
    const green = t >= T.back1 - 0.02 && t < M.stops - 0.32;
    const tau = this.tau(t);
    const blink = 0.55 + 0.45 * Math.sin(tau * Math.PI * 3.2);
    this.world.update({
      t: tau,
      capQ: capOn ? this.capU(t) : null, capQs: Math.max(0.001, capQs),
      capOK: backOn ? 1 - sineIO((t - T.back0) / (T.back1 - T.back0)) : null, capOKs: 1.45,
      beacon: green ? '#75E39E' : '#FF6D4D', glowAmt: green ? 0.9 : blink,
    });
    this.world.pose(this.pose(t));
  }

  // ------------------------------------------------------------------------------------------ render passes
  /** which 3D picture sits behind the 2D at t: full, dimmed (half resolution), or none */
  private look3d(t: number): { kind: 'full' | 'dim' | 'none'; tint: [number, number, number] } {
    const T = this.T;
    const fade = (a: number, b: number, k: number): [number, number, number] => [lerp(1, a, k), lerp(1, b, k), lerp(1, b, k)];
    // the station stays visible behind the flat panels
    const behind: [number, number, number] = [0.6, 0.6, 0.6];
    if (t >= T.tapz + 0.24 && t < T.wback) return { kind: 'dim', tint: behind };
    if (t >= T.card && t < T.wback) return { kind: 'dim', tint: fade(0.24, 0.3, clamp((t - T.card) / 0.34)) };
    if (t >= T.agents && t < T.proof) return { kind: 'dim', tint: [0.55, 0.62, 0.64] };
    if (t >= this.M.n75 + 0.2 && t < T.catch) return { kind: 'dim', tint: behind };
    if (t >= T.proof && t < T.catch) return { kind: 'dim', tint: [0.22, 0.3, 0.32] };
    if (t >= T.catch + 0.42 && t < T.recap) return { kind: 'dim', tint: behind };
    if (t >= T.recap && t < T.work) return { kind: 'dim', tint: [0.3, 0.36, 0.38] };
    return { kind: 'full', tint: [1, 1, 1] };
  }

  /** screen px the picture moves in one frame at t (measured on points around the camera's target) */
  private camSpeed(t: number) {
    const p0 = this.pose(t);
    const pts = [[0, 0], [2.6, 0], [-2.6, 0], [0, 4.5], [0, -4.5]].map(([dx, dy]) => new THREE.Vector3(p0.x + dx!, p0.y + dy!, 0));
    this.world.pose(p0);
    const a = pts.map((p) => this.world.project(p));
    this.world.pose(this.pose(t + 1 / 30));
    return Math.max(...pts.map((p, i) => { const b = this.world.project(p); return Math.hypot(b[0] - a[i]![0], b[1] - a[i]![1]); }));
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const L = this.look3d(f.t);
    if (L.kind === 'none') return;
    const T = this.T, fast = this.isFast(f.t);
    // while the camera whips, motion blur hides a smaller render and needs no multisampling (the sub-frames antialias)
    const speed = fast ? this.camSpeed(f.t) : 0;
    // a (nearly) still camera with nothing flying: one 3D render per frame, reused by the sub-frames that only move the 2D layer
    const flying = (f.t >= T.slipEnd - 0.1 && f.t < T.ride1 + 0.1) || (f.t >= T.back0 - 0.05 && f.t < T.back1 + 0.05);
    const reuse = fast && !flying && speed < (L.kind === 'dim' ? 8 : 3);
    const r = this.ctx.renderer, rt = L.kind === 'dim' ? this.half : speed > 14 ? this.soft : speed > 3 ? this.sharp : this.ms;
    const key = `${Math.round(f.t * 30)}|${L.kind}`;
    if (!reuse || key !== this.bgKey) {
      this.update3d(reuse ? this.fsnap(f.t) : f.t);
      clearRT(r, rt, [0, 0, 0], 1);
      r.setRenderTarget(rt);
      r.render(this.world.scene, this.world.camera);
      this.bgKey = reuse ? key : '';
    }
    this.ctx.comp.draw(r, rt.texture, out, { premult: false, tint: L.tint });
  }

  private headline(c: C, t: number) {
    const T = this.T, M = this.M, tau = this.tau(t);
    // the hook: "YOUR AGENT" from frame 0, "STOPPED." slams in on the word; it leaves with the capsule (and is back after the loop cut)
    if (t >= T.swap) { P.display(c, 'YOUR AGENT', P.CX, 228, 104); return; }
    if (tau < T.launch + 0.22) {
      const out = ease.inCubic(clamp((t - T.launch) / 0.22));
      c.save(); c.translate(0, -430 * out); c.globalAlpha = 1 - out;
      P.display(c, 'YOUR AGENT', P.CX, 228, 104);
      if (t >= M.stopped - 0.03) P.slam(c, P.CX, 326, t - M.stopped + 0.03, 640, () => P.band(c, 'STOPPED.', P.CX, 326, 112, P.CORAL, '#FFFFFF'));
      c.restore();
    }
  }

  private clock(c: C, t: number) {
    const T = this.T, M = this.M, tau = this.tau(t);
    let v: number, a = 1, y = 1152, sc = 0.9;
    if (tau < T.launch + 0.2) {
      v = V0 + this.fsnap(tau);
      if (t > T.launch && t < T.swap) a = 1 - clamp((t - T.launch) / 0.16);
    } else if (t >= M.stops - 0.06 && t < T.swap) {
      // "next time it stops": the wait runs up again, faster and faster, into the clock on frame 0
      v = (V0 + (T.swap - M.dur)) * ease.inCubic(clamp((this.fsnap(t) - M.stops) / (T.swap - M.stops)));
      if (t >= T.wide) { y = 726; sc = 0.82; }
      a = clamp((t - M.stops + 0.06) / 0.08);
    } else return;
    P.clockChip(c, 470, y, v, { a, s: sc, hot: Math.max(0, Math.sin(tau * Math.PI * 3.2)) });
  }

  private slipFlight(c: C, t: number) {
    const T = this.T;
    const k = clamp((t - T.launch) / (T.slipEnd - T.launch));
    if (t < T.launch || k >= 1) return;
    // from the question on the screen into the mouth of the tube
    this.update3d(t);
    const from = this.world.project(new THREE.Vector3(-0.12, -1.29, 0.2)), to = this.world.project(new THREE.Vector3(2.45, -2.25, 0.95));
    const u = ease.inOutCubic(k);
    const x = lerp(from[0], to[0], u), y = lerp(from[1], to[1], u) - 150 * Math.sin(Math.PI * u);
    UI.miniSlip(c, x, y, 'Allow this command?', P.CORAL, lerp(560, 200, u), -0.05 + 0.5 * u * u, clamp((1 - k) * 8));
  }

  private capsuleTag(c: C, t: number) {
    const T = this.T;
    const down = t >= T.ride0 + 0.12 && t < T.ride1 - 0.06, up = t >= T.back0 + 0.08 && t < T.back1 - 0.02;
    if (!down && !up) return;
    const ft = this.fsnap(t);
    this.update3d(ft);
    const u = down ? this.capU(ft) : 1 - sineIO((ft - T.back0) / (T.back1 - T.back0));
    const [x, y] = this.world.project(this.world.at(u));
    this.update3d(t);
    const a = down ? clamp((t - T.ride0 - 0.12) / 0.1) * clamp((T.ride1 - 0.06 - t) / 0.1) * clamp((T.ride1 - 0.36 - t) / 0.1) : clamp((t - T.back0 - 0.08) / 0.1) * clamp((T.back1 - 0.02 - t) / 0.1);
    const lx = clamp(x, 290, 650);
    // under the capsule while the title holds the top of the frame
    if (down) UI.miniSlip(c, lx, y - 118 < 540 ? y + 112 : y - 118, 'Allow this command?', P.CORAL, 440, -0.04, a);
    else UI.miniSlip(c, lx, y - 92, '✓ ALLOWED', '#2E9E63', 300, 0.04, a);
  }

  private cardPanel(c: C, t: number) {
    const T = this.T, M = this.M;
    const rowK = (a: number, b: number) => clamp((t - a + 0.05) / 0.09) * (1 - clamp((t - b + 0.05) / 0.14));
    const command = rowK(M.command, M.reason), reason = rowK(M.reason, T.tapz - 0.02);
    const press = clamp((t - (M.allow + 0.08)) / 0.16);
    // the other choice lights up on "or Decline"
    const decline = t >= M.or - 0.03 ? clamp((t - M.or + 0.03) / 0.08) * (0.75 + 0.25 * Math.sin((t - M.decline) * 18)) : 0;
    // entrance: the card lifts off the phone's notification
    const ek = ease.outBack(clamp((t - T.card) / 0.36), 1.2);
    // punch in on the buttons for the tap
    const z = 1 + 0.16 * ease.outCubic(clamp((t - T.tapz) / 0.26)) - 0.04 * ease.inOutCubic(clamp((t - M.or) / 0.5));
    const fk = clamp((t - T.fold) / (T.wback - T.fold));
    const top = 290, mid = top + UI.CARD_H / 2, by = top + UI.BUTTON_Y;
    c.save();
    if (fk > 0) {
      // fold down toward the phone before the cut to the answer's ride
      const e = ease.inQuad(fk);
      c.translate(P.CX, lerp(mid, 820, e)); c.rotate(0.2 * e); c.scale(1 - 0.45 * e, 1 - 0.45 * e); c.translate(-P.CX, -mid);
      c.globalAlpha = 1 - fk ** 4;
    }
    const s = lerp(0.36, 1, ek);
    c.translate(P.CX, lerp(mid + 8, mid, ek)); c.rotate((1 - ek) * -0.1); c.scale(s, s); c.translate(-P.CX, -mid);
    c.translate(P.CX, by); c.scale(z, z); c.translate(-P.CX, -by);
    c.translate(P.CX - UI.CARD_W / 2, top);
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.roundRect(10, 24, UI.CARD_W, UI.CARD_H, 42); c.fill();
    UI.approvalCard(c, { command, reason, press, decline, all: 1 - clamp((t - M.once) / 0.08) });
    // each outcome hangs under its own button, clear of the command, so neither reads as both
    stamp(c, UI.ALLOW_X, 672, 'ALLOWED', P.GREEN, t - M.once, -0.05, 50);
    stamp(c, UI.DECLINE_X, 672, 'NOT RUN', P.CORAL, t - M.or - 0.05, 0.05, 50);
    c.restore();
    // the finger taps Allow once
    if (t >= T.tapz && t < M.once + 0.42) {
      const bx = P.CX + z * (P.CX - UI.CARD_W / 2 + UI.ALLOW_X - P.CX);
      const k = ease.inOutCubic(clamp((t - T.tapz) / (M.allow + 0.04 - T.tapz)));
      const x = lerp(bx + 110, bx, k), y = lerp(by + 210, by, k);
      P.finger(c, x, y, Math.sin(Math.PI * clamp((t - M.allow - 0.08) / 0.3)), t - M.allow - 0.16, clamp((t - T.tapz) / 0.1) * (1 - clamp((t - M.once - 0.18) / 0.22)));
    }
    // the app's own condition for alerts (FAQ)
    P.noteChip(c, P.CX, 1075, 'alerts need the app running and connected', 34, clamp((t - T.card - 0.3) / 0.15) * (1 - clamp((t - T.fold) / 0.1)));
    // and for being away: paired computers are LAN-only by default (FACTS D9, D10)
    P.noteChip(c, P.CX, 1145, 'away from your Wi-Fi: DSH Remote or a relay', 34, clamp((t - T.card - 0.3) / 0.15) * (1 - clamp((t - T.fold) / 0.1)));
  }

  private recapPanel(c: C, t: number) {
    const T = this.T, M = this.M;
    const ek = ease.outBack(clamp((t - T.recap) / 0.3), 1.2);
    const command = clamp((t - M.cmd7 + 0.05) / 0.1) * (1 - clamp((t - M.tap7 + 0.05) / 0.15));
    const tapAt = M.tap7 + 0.07;
    const press = clamp((t - tapAt) / 0.16);
    const fly = clamp((t - T.fly) / (T.work - T.fly));
    const s = 0.84 * lerp(0.5, 1, ek) * (1 - 0.78 * ease.inCubic(clamp(fly / 0.45)));
    const cy = lerp(710, 690, clamp(fly / 0.45));
    if (fly < 0.45) {
      c.save(); c.translate(P.CX, cy); c.rotate(fly * 0.5); c.scale(s, s); c.translate(-UI.CARD_W / 2, -UI.CARD_H / 2);
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.roundRect(10, 24, UI.CARD_W, UI.CARD_H, 42); c.fill();
      UI.approvalCard(c, { command, reason: 0, press, decline: 0, all: 1 - clamp((t - tapAt - 0.08) / 0.08) });
      // the stamp sits under the button it answers, as before, and shrinks away with the card
      stamp(c, UI.ALLOW_X, 672, 'ALLOWED', P.GREEN, t - tapAt - 0.08, -0.05, 60);
      c.restore();
      const bx = P.CX + 0.84 * (UI.ALLOW_X - UI.CARD_W / 2), by = 710 + 0.84 * (UI.BUTTON_Y - UI.CARD_H / 2);
      const k = ease.inOutCubic(clamp((t - M.tap7 + 0.4) / 0.42));
      if (t > M.tap7 - 0.4 && t < tapAt + 0.45) P.finger(c, lerp(bx + 110, bx, k), lerp(by + 210, by, k), Math.sin(Math.PI * clamp((t - tapAt) / 0.3)), t - tapAt - 0.08, clamp((t - M.tap7 + 0.4) / 0.1) * (1 - clamp((t - tapAt - 0.25) / 0.2)));
    }
    // the answer flies off up the tube
    if (fly > 0.3) {
      const u = Math.pow(clamp((fly - 0.3) / 0.7), 1.5);
      P.capsule2d(c, P.CX + 40 * u, lerp(690, 230, u), 330, -Math.PI / 2 + 0.1, P.GREEN, 520 * u, clamp((fly - 0.3) * 6));
    }
    // READ IT. / TAP ONCE.
    if (t >= M.read - 0.05 && t < M.tap7 - 0.08) P.slam(c, P.CX, 193, t - M.read + 0.05, 560, () => P.display(c, 'READ IT.', P.CX, 225, 110), 1.3);
    else if (t >= M.tap7 - 0.08 && t < T.fly) P.slam(c, P.CX, 193, t - M.tap7 + 0.08, 640, () => P.display(c, 'TAP ONCE.', P.CX, 225, 110), 1.3);
  }

  private sortingBg(c: C, t: number) {
    const M = this.M;
    const floods: [number, string, number][] = [...P.plateOrder(M).map((p, i): [number, string, number] => [p.t - 0.07, p.flood, 396 + i * 190]), [M.and4 - 0.05, '#E0A23A', 1010]];
    let cur: [number, string, number] | null = null, prev: [number, string, number] | null = null;
    for (const f of floods) if (t >= f[0]) { prev = cur; cur = f; }
    if (!cur) return;
    const k = clamp((t - cur[0]) / 0.22), R = 2200 * ease.outCubic(k), a = 0.18;
    // the old colour stays only outside the new front, so the two never mix into mud
    if (prev && k < 1) P.outsideDisc(c, P.CX, cur[2], R, prev[1], a);
    P.softDisc(c, P.CX, cur[2], R, cur[1], a);
  }

  override draw(c: C, f: Frame) {
    const t = f.t, T = this.T, M = this.M;
    // --- the big panels ---
    if (t >= T.card && t < T.wback) {
      // "Tap Allow once": the station's tiles turn amber behind the card
      const fk = (t - T.tapz) / 0.24;
      if (fk > 0) P.tileFlood(c, '#D8912B', 'rgba(255,226,150,0.55)', P.CX, 960, fk, 0.35);
      this.cardPanel(c, t);
    } else if (t >= T.agents && t < T.proof) {
      this.sortingBg(c, t);
      P.sorting(c, t, M, T.agents);
    } else if (t >= T.proof && t < T.catch + 0.42) {
      P.proof(c, t, M, T.proof);
      if (t >= T.catch) P.catchPanel(c, t, M, T.catch);
    } else if (t >= T.catch && t < T.recap) {
      P.catchPanel(c, t, M, T.catch);
    } else if (t >= T.recap && t < T.work) {
      this.recapPanel(c, t);
    }
    // --- the hook and the loop ---
    this.headline(c, t);
    if (t >= M.youre - 0.02 && t < T.launch + 0.16) {
      c.save(); c.globalAlpha = 1 - clamp((t - T.launch) / 0.16); P.awayChip(c, 718, 990, t - M.youre + 0.02); c.restore();
    }
    this.clock(c, t);
    // --- the ride ---
    this.slipFlight(c, t);
    this.capsuleTag(c, t);
    if (t >= M.dsh - 0.03 && t < M.phone + 0.05) {
      // the sign and band clear the phone before the notification drops in
      const k = clamp((t - (M.phone - 0.13)) / 0.17);
      c.save(); c.globalAlpha = 1 - k; c.translate(0, -460 * ease.inQuad(k));
      P.slam(c, P.CX, 326, t - M.dsh + 0.03, 700, () => P.nameSign(c, P.CX, 346, clamp((t - M.dsh - 0.1) / 0.2)), 1.3);
      if (t >= M.free - 0.02) P.slam(c, P.CX, 190, t - M.free + 0.02, 520, () => P.band(c, 'FREE APP', P.CX, 196, 76, P.CREAM, P.INK, 0.025));
      c.restore();
    }
    // what the app can ask you about: the sessions it runs (FACTS D26), as the sign's subtitle so it never sits on the phone
    if (t >= M.dsh + 0.1 && t < M.phone) P.noteChip(c, P.CX, 478, 'only for agents you run in it', 34, clamp((t - M.dsh - 0.1) / 0.12) * clamp((M.phone - 0.03 - t) / 0.12));
    // the capsule lands: the phone buzzes
    if (t >= M.phone - 0.02 && t < T.card) {
      const k = clamp((t - M.phone + 0.02) / 0.6);
      this.update3d(this.fsnap(t));
      const [lx, ly] = this.world.project(new THREE.Vector3(-1.45, -9.3, 0)), [rx, ry] = this.world.project(new THREE.Vector3(1.45, -9.3, 0));
      this.update3d(t);
      c.save(); c.strokeStyle = P.AMBER; c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const r = 40 + i * 42 + 40 * ease.outCubic(k), al = clamp(1 - k * 1.1) * (1 - i * 0.22);
        c.globalAlpha = al; c.lineWidth = 12 - i * 3;
        c.beginPath(); c.arc(lx, ly, r, Math.PI - 0.62, Math.PI + 0.62); c.stroke();
        c.beginPath(); c.arc(rx, ry, r, -0.62, 0.62); c.stroke();
      }
      c.restore();
    }
    // the two ends of the tube, named (the wide shots read without words)
    const wideA = t >= T.wback && t < T.agents, wideB = t >= T.wide && t < T.swap;
    if (wideA || wideB) {
      this.update3d(this.fsnap(t));
      const [px, py] = this.world.project(new THREE.Vector3(0, 2.2, 0.2)), [qx, qy] = this.world.project(new THREE.Vector3(-1.3, PHONE_Y + 2.1, 0.2));
      this.update3d(t);
      const at = wideA ? T.wback + 0.08 : T.wide + 0.35;
      // (in the last wide shot the headline takes the monitor's label)
      if (wideA) P.placeTag(c, px, py - 44, t >= T.back1 ? 'YOUR PC ✓ RUNNING' : 'YOUR PC', t - at);
      // beside the phone, never over its screen
      const size = wideA ? 32 : 34, w = P.tagWidth('YOUR PHONE', size);
      P.placeTag(c, Math.max(40 + w / 2, qx - w / 2 - 52), qy, 'YOUR PHONE', t - at - 0.1, size);
    }
    // back to work
    if (t >= T.work && t < T.cta + 0.14) {
      const k = clamp((t - M.back + 0.08) / 0.7);
      if (k > 0 && k < 1) {
        // a soft success glow over the monitor
        this.update3d(this.fsnap(t));
        const [ax, ay] = this.world.project(new THREE.Vector3(-2.8, 2.17, 0.16)), [zx, zy] = this.world.project(new THREE.Vector3(2.8, -2.17, 0.16));
        this.update3d(t);
        const gx = (ax + zx) / 2, gy = (ay + zy) / 2, gr = (zx - ax) * (0.6 + 0.35 * ease.outCubic(k));
        const g = c.createRadialGradient(gx, gy, 0, gx, gy, gr);
        g.addColorStop(0, 'rgba(117,227,158,0.45)'); g.addColorStop(1, 'rgba(117,227,158,0)');
        c.save(); c.globalAlpha = 1 - k; c.fillStyle = g; c.fillRect(gx - gr, gy - gr, 2 * gr, 2 * gr); c.restore();
      }
      c.save(); c.globalAlpha = 1 - clamp((t - T.cta) / 0.14);
      P.slam(c, P.CX, 240, t - M.back + 0.08, 800, () => {
        P.display(c, 'BACK TO', P.CX, 224, 96);
        P.band(c, 'WORK ✓', P.CX, 322, 108, '#2E9E63', '#FFFFFF');
      }, 1.25);
      c.restore();
    }
    // the question to you
    if (t >= M.where - 0.06 && t < T.swap) {
      P.slam(c, P.CX, 236, t - M.where + 0.06, 760, () => {
        P.display(c, 'WHERE WILL', P.CX, 216, 92);
        P.band(c, 'YOU BE?', P.CX, 314, 112, P.CORAL, '#FFFFFF');
      }, 1.3);
    }
  }

  override top(c: C, f: Frame) {
    const t = f.t, T = this.T;
    // the badge steps aside while the big DSH Go sign is up (the name shows once) and in the wide shots (it hid the phone)
    const wide = (t >= T.wback && t < T.agents) || (t >= T.wide && t < T.swap);
    if ((t < this.M.dsh - 0.1 || t >= T.card) && !wide) P.badgePlate(c, P.CX, 1262);
    // every shot with a recreated screen (terminal, phone, card; also behind panels) says so, in one place
    if (t < T.agents || t >= T.recap) P.illTag(c, P.CX, 1338);
    // the end card, played a little faster so it has left before the loop cut
    const t0 = T.wide + 0.02, k = SUB_SPEED, end = T.swap - 0.28;
    if (t >= t0 && t < T.swap) subscribe(c, t0 + (t - t0) * k, t0, t0 + (end - t0) * k, { x: P.CX, y: 872, s: 0.54 });
    this.captions(c, t);
  }

  private captions(c: C, t: number) {
    // the closing question is on screen as the headline, word for word
    if (t >= this.M.where - 0.06 && t < this.T.swap) return;
    drawCaps(c, this.chunks, t, {
      cx: 470, y: 1452, rise: 16,
      before: (ctx, b) => P.ticket(ctx, b.x - 36, b.y - b.size * 0.98, b.w + 72, b.size * 1.36, b.a),
      word: (ctx, d) => {
        ctx.save(); ctx.globalAlpha = d.a;
        ctx.font = font(HEAVY, d.size); ctx.textBaseline = 'alphabetic';
        if (d.state === 'on') {
          const pop = 0.86 + 0.14 * ease.outBack(clamp(d.age / 0.1 + 0.3));
          const cx = d.x + d.w / 2, cy = d.y - d.size * 0.34;
          ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.translate(-cx, -cy);
          ctx.fillStyle = P.CORAL; ctx.beginPath(); ctx.roundRect(d.x - 11, d.y - d.size * 0.84, d.w + 22, d.size * 1.08, 14); ctx.fill();
          ctx.fillStyle = '#FFFFFF';
        } else ctx.fillStyle = d.state === 'future' ? '#7A918D' : P.INK;
        ctx.fillText(d.s, d.x, d.y);
        ctx.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, M = this.M;
    const hit = (at: number, amp: number, hl = 0.08) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    const zoom = 1 + hit(M.stopped + 0.1, 0.022) + hit(M.phone, 0.03) + hit(M.once + 0.12, 0.028) + hit(M.unoff + 0.12, 0.022) + hit(M.unoff + 0.45, 0.018) + hit(M.n75 + 0.55, 0.012);
    const sh = hit(M.once + 0.14, 9, 0.05) + hit(M.unoff + 0.14, 8, 0.05) + hit(M.unoff + 0.47, 6, 0.05);
    return { bloom: 0.22, bloomThreshold: 0.9, halation: 0.05, vignette: 0.26, grain: 0.022, ca: 0.45, zoom, shake: [sh * Math.sin(t * 93), sh * Math.cos(t * 71)] };
  }

  /** calm frames: one sharp render per frame, reused for every sub-sample (the machine is shared) */
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    if (this.isFast(f.t)) return super.render(f, out);
    const key = Math.round(f.t * 30), g = { ...f, t: key / 30 };
    if (this.cacheKey !== key) { super.render(g, this.cacheRT); this.cacheKey = key; }
    this.ctx.comp.draw(this.ctx.renderer, this.cacheRT.texture, out, { mode: 'replace', premult: false });
    return { hud: 0, ...this.post(g) };
  }
}
