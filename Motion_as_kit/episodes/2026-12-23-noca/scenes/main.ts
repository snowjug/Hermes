// NOCA video (theme `nightshift`): a night office wall of eight lit monitors (the demo's eight VMs), the project's demos as full-screen
// beats, then "five controls outside the model", NVIDIA's numbers, the catch and the repository card. One continuous plate.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { clamp, ease, lerp } from '@engine/util';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { font } from '@engine/type';
import * as U from '@ep/ui';
import * as P from '@ep/panels';
import { Wall, Part, Sandbox, monPos } from '@ep/world';
import script from '@ep/script.json';

type C = CanvasRenderingContext2D;
type Kind = 'wall' | 'part' | 'box' | '2d';
type Trans = 'none' | 'push' | 'up' | 'punch' | 'flash';
/** lean: a slow push-in over the whole beat (panels with their own camera move are left alone) */
interface Seg { at: number; kind: Kind; trans: Trans; lean?: number; draw: (c: C, t: number) => void }

const TR = 0.62;

export default class NocaMain extends Stage {
  private wall!: Wall;
  private part!: Part;
  private sandbox!: Sandbox;
  private segs: Seg[] = [];
  private A: P.Anchors = {};
  private chunks: CapChunk[] = [];
  private ms!: THREE.WebGLRenderTarget;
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
    const s = (i: number) => L[i]!.start, e = (i: number) => L[i]!.end;
    const w = (i: number, q: string) => this.wd(i, q);
    const A = this.A;
    Object.assign(A, {
      eight2: this.wd(0, 'Eight', 1), one: w(0, 'One'), noca: w(1, 'NOCA'), name: w(1, 'NOCA') - 0.2, opensource: w(1, 'open-source'), computer: w(1, 'computer'),
      abil: s(2) - 0.24, reads: w(2, 'reads'), moves: w(2, 'moves'), click: w(2, 'moves') + 0.66, types: w(2, 'types'), runs: w(2, 'runs'),
      pcbIn: s(3) - 0.28, chip: w(3, 'missing'), route0: w(3, 'missing') + 0.2, route1: w(3, 'board') - 0.12,
      part: s(4) - 0.22, books: w(4, 'books') - 0.22, booked: w(4, 'trip') + 0.12,
      turn: s(5) - 0.26, distrust: w(5, 'distrust'),
      quote: s(6) - 0.22, q0: w(6, 'the'), q1: w(6, 'agent'), q2: w(6, 'cannot'), q3: w(6, 'be'), q4: w(6, 'trusted'), q5: w(6, 'to'), q6: w(6, 'limit'), q7: w(6, 'itself'),
      gates: s(7) - 0.22, five: w(7, 'five'),
      c1: s(8) - 0.22, keys: w(8, 'keys'), never: w(8, 'never'), box1: w(8, 'sandbox'),
      c2: s(9) - 0.22, screen: w(9, 'screenshot'), moves9: w(9, 'moves'), changed: w(9, 'covered') - 0.05, click2: w(9, 'click'), refused: w(9, 'refused'), again: e(9) + 0.12,
      c3: s(10) - 0.22, approve: w(10, 'approve') + 0.12, your: w(10, 'your'), only: w(10, 'only'), exact: w(10, 'exact'),
      c4: s(11) - 0.22, cut: w(11, 'cut'), checks: w(11, 'checks'), instead: w(11, 'instead'), repeat: w(11, 'repeating'),
      c5: s(12) - 0.22, done: w(12, 'done'), each: w(12, 'Each'), evid: w(12, 'evidence'), succ: w(12, 'evidence') + 0.34,
      bench: s(13) - 0.24, n88: w(13, '88'), success: w(13, 'success'), claude: w(13, 'Claude'), newer: w(14, 'newer'), drops: w(14, 'drops'),
      catch: w(15, 'catch') - 0.05, catchW: w(15, 'catch'), research: w(15, 'research'), bring: w(15, 'bring'), api: w(15, 'API'),
      hours: s(16) - 0.22, two: w(16, 'two'), half: w(16, 'half'), notes: w(16, 'notes'), check: w(16, 'check'),
      machine: s(17) - 0.22, anything: w(17, 'anything'), sep: w(17, 'separate'),
      outro: s(18) - 0.24, apache: w(18, 'Apache'), stars: w(18, 'stars'), sub: s(19) - 0.12,
    });
    this.wall = new Wall(); this.part = new Part(); this.sandbox = new Sandbox();
    this.ms = makeRT(W, H, { samples: 2 });
    this.cacheRT = makeRT(W, H);
    // windows with fast motion: every motion-blur sub-sample is rendered there; elsewhere one sharp render per frame is reused
    const push = (at: number): [number, number] => [at - 0.02, at + TR + 0.04];
    this.fast = [
      [0.1, 1.3], [A.one! - 0.14, A.one! + 0.32], [A.name! - 0.26, A.name! + 0.65], push(A.abil!), [A.moves!, A.click! + 0.1], [A.types! - 0.1, A.types! + 0.22],
      [A.runs! - 0.14, A.runs! + 0.4], push(A.pcbIn!), [A.chip! - 0.75, A.chip! + 0.02], push(A.part!), push(A.books!), [A.booked! - 0.12, A.booked! + 0.24],
      [A.turn!, A.turn! + 0.75], [A.distrust! - 0.02, A.distrust! + 0.22], [A.quote! + 0.2, A.quote! + 1.05], push(A.gates!), [A.gates! + TR, A.five! + 1.45],
      [A.never! - 0.26, A.never! + 0.6], [A.box1! - 0.02, A.box1! + 0.18], [A.c2! + 0.3, A.screen! + 0.75], [A.moves9! - 0.05, A.moves9! + 0.6], [A.changed! - 0.02, A.changed! + 0.3], [A.click2! - 0.45, A.click2!], [A.refused! - 0.02, A.refused! + 0.18],
      [A.c3! + 0.35, A.approve! + 0.3], [A.only! - 0.26, A.only! + 0.12], [A.exact! + 0.03, A.exact! + 0.22], [A.done! + 0.3, A.done! + 0.5],
      [A.evid! - 0.58, A.evid! + 0.22], [A.succ! - 0.02, A.succ! + 0.2], [A.n88! - 0.36, A.n88! + 0.3], [A.newer! - 0.38, A.newer! + 0.22],
      [A.drops!, A.drops! + 0.52], [A.catch!, A.catch! + 0.25], [A.two! - 0.22, A.half! + 0.35], [A.notes! - 0.37, A.notes! + 0.07], [A.check! - 0.02, A.check! + 0.18],
      [A.anything! - 0.14, A.anything! + 0.85], [A.sep! - 0.74, A.sep!], [A.sep! + 0.18, A.sep! + 0.38], push(A.outro!),
    ];
    console.log('fast windows ' + this.fast.map(([a, b]) => `${a.toFixed(2)}-${b.toFixed(2)}`).join(','));
    this.segs = [
      { at: 0, kind: 'wall', trans: 'none', draw: (c, t) => this.hook(c, t) },
      { at: A.name!, kind: 'wall', trans: 'none', draw: (c, t) => this.nameCard(c, t) },
      { at: A.abil!, kind: '2d', trans: 'push', draw: (c, t) => P.abilities(c, t, A) },
      { at: A.pcbIn!, kind: '2d', trans: 'push', draw: (c, t) => P.pcb(c, t, A) },
      { at: A.part!, kind: 'part', trans: 'push', draw: (c, t) => P.partOverlay(c, t, A) },
      { at: A.books!, kind: '2d', trans: 'push', lean: 0.03, draw: (c, t) => P.booking(c, t, A) },
      { at: A.turn!, kind: '2d', trans: 'flash', draw: (c, t) => P.distrust(c, t, A) },
      { at: A.quote!, kind: 'box', trans: 'punch', draw: (c, t) => P.quote(c, t, A) },
      { at: A.gates!, kind: '2d', trans: 'up', lean: 0.035, draw: (c, t) => P.gates(c, t, A) },
      { at: A.c1!, kind: '2d', trans: 'punch', lean: 0.035, draw: (c, t) => P.keys(c, t, A) },
      { at: A.c2!, kind: '2d', trans: 'punch', lean: 0.035, draw: (c, t) => P.stale(c, t, A) },
      { at: A.c3!, kind: '2d', trans: 'punch', lean: 0.035, draw: (c, t) => P.approve(c, t, A) },
      { at: A.c4!, kind: '2d', trans: 'punch', lean: 0.035, draw: (c, t) => P.cutoff(c, t, A) },
      { at: A.c5!, kind: '2d', trans: 'punch', lean: 0.035, draw: (c, t) => P.evidence(c, t, A) },
      { at: A.bench!, kind: '2d', trans: 'punch', lean: 0.045, draw: (c, t) => P.bench(c, t, A) },
      { at: A.catch!, kind: '2d', trans: 'flash', lean: 0.035, draw: (c, t) => P.catchA(c, t, A) },
      { at: A.hours!, kind: '2d', trans: 'punch', lean: 0.03, draw: (c, t) => P.hours(c, t, A) },
      { at: A.machine!, kind: '2d', trans: 'punch', lean: 0.03, draw: (c, t) => P.machine(c, t, A) },
      { at: A.outro!, kind: 'wall', trans: 'up', draw: (c, t) => P.outro(c, t, A) },
    ];
    const plan = (script as { lines: { plan: number[] }[] }).lines.map((l) => l.plan);
    this.chunks = makeChunks(L, this.ctx.audio.duration, { fam: U.BOLD, size: 50, maxW: 1120, maxWords: 3, gap: 16, plan, hold: 0.5 });
  }

  private segAt(t: number) {
    let i = this.segs.length - 1;
    while (i > 0 && t < this.segs[i]!.at) i--;
    return i;
  }

  /** the 3D segment visible at t (during a transition from 3D to 2D the outgoing one) */
  private active3d(t: number): Seg | null {
    const i = this.segAt(t), S = this.segs[i]!;
    if (S.kind !== '2d') return S;
    if (i > 0 && (S.trans === 'push' || S.trans === 'up') && t < S.at + TR && this.segs[i - 1]!.kind !== '2d') return this.segs[i - 1]!;
    return null;
  }

  private wallState(t: number) {
    const A = this.A;
    const power: number[] = [], done: number[] = [];
    for (let i = 0; i < 8; i++) {
      // the top row powers on late in the pull-back (frame 0 shows one clean screen)
      power.push(i < 4 && t < 1.5 ? clamp((t - (0.62 + i * 0.07)) / 0.3) : 1);
      done.push(t >= A.outro! - 0.05 ? clamp((t - A.outro! - 0.05 - i * 0.09) / 0.3) : 0);
    }
    let dim = 0;
    if (t >= A.name! - 0.05 && t < A.abil! + TR) dim = 0.9 * P.pr(t, A.name! - 0.05, A.name! + 0.35);
    if (t >= A.outro!) dim = 0.85 * P.pr(t, A.outro! + 0.3, A.outro! + 1.0);
    return { t, power, done, dim };
  }

  private wallCam(t: number) {
    const A = this.A;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    if (t >= A.outro! - 0.2) {
      const k = clamp((t - A.outro!) / 8);
      this.wall.look(V(-2.6 + 5.2 * U.inOutSine(k), 0.9, lerp(15.2, 18.4, ease.outCubic(k))), V(0, -0.25, 0));
      return;
    }
    const m = monPos(5);
    // pulled back and raised so the screen sits under the headline
    const lift = new THREE.Vector3(0, 0.17, 0);
    const close = m.p.clone().addScaledVector(m.n, 4.72 - 0.2 * clamp(t / 1.2)).add(lift);
    const far = V(0, 0.45, 17.6);
    const k = P.pr(t, 0.15, 1.2, ease.inOutCubic);
    const pos = close.clone().lerp(far, k);
    const tgt = m.p.clone().add(lift).lerp(V(0, -0.28, 0), k);
    if (t >= 1.2) { pos.x += 0.5 * Math.sin((t - 1.2) * 0.35); pos.z -= 0.6 * clamp((t - 1.2) / 2.8); }
    if (t >= A.name!) {
      const q = clamp((t - A.name!) / 3.6);
      pos.set(lerp(pos.x, -2.4 + 4.8 * q, P.pr(t, A.name!, A.name! + 0.5, U.inOutSine)), lerp(pos.y, 0.65, P.pr(t, A.name!, A.name! + 0.6)), pos.z - 0.8 * q);
    }
    this.wall.look(pos, tgt);
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const t = f.t, S = this.active3d(t);
    if (!S) return;
    const r = this.ctx.renderer;
    clearRT(r, this.ms, [0, 0, 0], 0);
    r.setRenderTarget(this.ms);
    if (S.kind === 'wall') {
      this.wall.update(this.wallState(t));
      this.wallCam(t);
      r.render(this.wall.scene, this.wall.camera);
    } else if (S.kind === 'part') {
      const A = this.A;
      this.part.update(P.pr(t, A.part! + 0.15, A.part! + 1.85, (x) => x), -0.65 + 0.5 * (t - A.part!), 2.05);
      r.render(this.part.scene, this.part.camera);
    } else {
      const A = this.A;
      this.sandbox.update(t, P.pr(t, A.quote! + 0.2, A.quote! + 1.0, (x) => x), P.pr(t, A.quote!, A.gates! + TR, (x) => x), t - (A.quote! + 0.2 + 0.8 / 2.75), 2.15, 0.1);
      r.render(this.sandbox.scene, this.sandbox.camera);
    }
    this.ctx.comp.draw(r, this.ms.texture, out, { premult: false });
  }

  /** draw segment i with its slow push-in */
  private paint(c: C, i: number, t: number) {
    const S = this.segs[i]!;
    if (!S.lean) return S.draw(c, t);
    const end = this.segs[i + 1]?.at ?? this.ctx.audio.duration;
    const z = 1 + S.lean * U.inOutSine(clamp((t - S.at) / (end - S.at)));
    c.save(); c.translate(960, 540); c.scale(z, z); c.translate(-960, -540); S.draw(c, t); c.restore();
  }

  override draw(c: C, f: Frame) {
    const t = f.t;
    const i = this.segAt(t), S = this.segs[i]!;
    const prev = i > 0 ? this.segs[i - 1]! : null;
    const k = prev && (S.trans === 'push' || S.trans === 'up') ? clamp((t - S.at) / TR) : 1;
    if (k < 1 && prev) {
      const e = U.inOutSine(k);
      const dx = S.trans === 'push' ? 1920 : 0, dy = S.trans === 'up' ? 1080 : 0;
      if (S.kind === '2d') {
        // the outgoing panel drifts away at a third of the speed, darkening (parallax); an outgoing 3D beat stays underneath and its
        // overlay (headline, side panel) leaves with the incoming panel instead of vanishing
        if (prev.kind === '2d') { c.save(); c.translate(-dx * 0.34 * e, -dy * 0.34 * e); this.paint(c, i - 1, t); c.restore(); c.fillStyle = `rgba(0,0,0,${0.55 * e})`; c.fillRect(0, 0, W, H); }
        else { c.save(); c.translate(-dx * e, -dy * e); this.paint(c, i - 1, t); c.restore(); }
        c.save(); c.translate(dx * (1 - e), dy * (1 - e));
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(-26, -26, W + 26, H + 26);
        this.paint(c, i, t);
        c.restore();
      } else {
        // the new 3D beat is already rendered underneath: its overlay, then the old panel sliding away
        this.paint(c, i, t);
        c.save(); c.translate(-dx * e, -dy * e); this.paint(c, i - 1, t); c.restore();
      }
    } else if (prev && S.trans === 'punch' && t < S.at + 0.3) {
      const z = 1 + 0.07 * (1 - ease.outCubic((t - S.at) / 0.3));
      c.save(); c.translate(960, 540); c.scale(z, z); c.translate(-960, -540); this.paint(c, i, t); c.restore();
    } else this.paint(c, i, t);
    this.overlays(c, t, i);
  }

  private hook(c: C, t: number) {
    const A = this.A;
    // on "NOCA" the headline and the terminal leave as the name arrives
    const out = P.pr(t, A.name! - 0.24, A.name!, ease.inCubic);
    // headline, one claim per beat, over a scrim at the top
    const g = c.createLinearGradient(0, 0, 0, 400); g.addColorStop(0, 'rgba(5,6,12,0.94)'); g.addColorStop(0.55, 'rgba(5,6,12,0.7)'); g.addColorStop(1, 'rgba(5,6,12,0)');
    c.save(); c.globalAlpha = 1 - out; c.fillStyle = g; c.fillRect(0, 0, W, 400); c.restore();
    const beats: [number, number, string, string][] = [[-0.25, A.eight2! - 0.06, '8', 'COMPUTERS'], [A.eight2! - 0.06, A.one! - 0.06, '8', 'AI AGENTS'], [A.one! - 0.06, 99, '1', 'TERMINAL']];
    for (const [a, b, n, word] of beats) {
      if (t < a || t >= b || out >= 1) continue;
      const size = 132;
      const total = U.tw(n, U.WIDE, size) + 30 + U.tw(word, U.WIDE, size, 2);
      const x0 = 960 - total / 2;
      const z = (1 + 0.12 * (1 - ease.outExpo(clamp((t - a) / 0.3)))) * (1 - 0.1 * out);
      c.save(); c.globalAlpha = 1 - out; c.translate(960, 168); c.scale(z, z); c.translate(-960, -168);
      U.box(c, x0 - 34, 82, total + 68, 148, 40, 'rgba(5,6,12,0.95)');
      U.text(c, n, x0, 204, size, U.WIDE, U.CORAL);
      P.kinetic(c, word, x0 + U.tw(n, U.WIDE, size) + 30, 204, size, U.WIDE, U.BONE, t, a - (a < 0 ? 0.1 : 0.02), { sp: 2, step: 0.012, dur: 0.2, rise: 40 });
      c.restore();
    }
    // the one terminal: the loop from the demo
    const k = P.pr(t, A.one! - 0.12, A.one! + 0.26, (x) => x);
    if (k > 0 && out < 1) {
      // it leaves with a short drop and a fade: a long fast exit smeared the small text into stripes
      const y = lerp(1100, 610, ease.outBack(k)) + 180 * out;
      c.save(); c.globalAlpha = 1 - out;
      P.shadow(c, 420, y, 1080, 330, 16);
      const r = U.chrome(c, 420, y, 1080, 330, 'noca — one terminal', '#1B2035', '#0A0C15');
      const cmd = "$ for i in $(seq 8); do noca task start sb-$i … & done; wait";
      U.text(c, cmd.slice(0, Math.floor(clamp((t - A.one!) / 0.42) * cmd.length)), r.x + 28, r.y + 46, 28, U.MONOM, U.BONE);
      for (let j = 0; j < 8; j++) {
        const at = A.one! + 0.3 + j * 0.05;
        if (t < at) continue;
        const col = j % 4, row = Math.floor(j / 4);
        U.text(c, `✓ sb-${j + 1} started`, r.x + 28 + col * 262, r.y + 116 + row * 52, 27, U.MONOB, U.MINT);
      }
      if (t > A.one! + 0.75) U.text(c, '8 tasks running', r.x + 28, r.y + 240, 34, U.MONOB, U.AMBER);
      U.ILLU(c, 1480, y + 312);
      c.restore();
    }
  }

  private nameCard(c: C, t: number) {
    const A = this.A;
    const at = A.noca! - 0.1;
    // a solid plate keeps the words clear of the eight (dimmed) screens
    c.save(); c.globalAlpha = P.pr(t, A.name!, A.name! + 0.3);
    U.box(c, 340, 180, 1240, 390, 56, 'rgba(6,8,16,0.93)', 'rgba(237,240,247,0.12)', 2);
    c.restore();
    // a slow lean-in for as long as the card holds
    const z = 1 + 0.05 * clamp((t - A.name!) / (A.abil! - A.name!));
    c.save(); c.translate(960, 380); c.scale(z, z); c.translate(-960, -380);
    const word = 'NOCA';
    const size = 236, sp = 10;
    const total = U.tw(word, U.WIDE, size, sp) - sp;
    // a light runs across the letters as "open-source" is said
    const sx = lerp(360, 1560, P.pr(t, A.opensource! - 0.1, A.opensource! + 0.7, U.inOutSine));
    const sweep = c.createLinearGradient(sx - 150, 0, sx + 150, 0);
    sweep.addColorStop(0, 'rgba(255,111,97,0)'); sweep.addColorStop(0.5, 'rgba(255,111,97,1)'); sweep.addColorStop(1, 'rgba(255,111,97,0)');
    let x = 960 - total / 2;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i]!;
      const k = clamp((t - at - i * 0.07) / 0.34);
      if (k > 0) {
        const e = ease.outBack(k);
        c.save(); c.globalAlpha = clamp(k * 2.4);
        U.text(c, ch, x, 380 + (1 - e) * 130, size, U.WIDE, U.BONE);
        c.font = font(U.WIDE, size); c.fillStyle = sweep; c.fillText(ch, x, 380 + (1 - e) * 130);
        c.restore();
      }
      x += U.tw(ch, U.WIDE, size, sp);
    }
    const kk = P.pr(t, at + 0.3, at + 0.75);
    c.fillStyle = U.CORAL; c.fillRect(960 - (total / 2) * kk, 416, total * kk, 10);
    // the subtitle, each part lighting as it is said
    const parts: [string, number, string][] = [["NVIDIA's ", 99, U.BONE], ['open-source ', A.opensource!, U.AMBER], ['computer agent', A.computer!, U.MINT]];
    let px = 960 - U.tw(parts.map((p) => p[0]).join(''), U.BOLD, 56) / 2;
    c.save(); c.globalAlpha = P.pr(t, at + 0.3, at + 0.6);
    for (const [s, when, col] of parts) {
      U.text(c, s, px, 500, 56, U.BOLD, t >= when ? col : U.BONE);
      px += U.tw(s, U.BOLD, 56);
    }
    c.restore();
    c.restore();
  }

  private overlays(c: C, t: number, seg: number) {
    const A = this.A;
    // the name stays on screen from frame 0 until the big title takes over, then as a small mark
    const pill = seg === 0 ? 1 : seg === 1 ? 1 - P.pr(t, A.noca! - 0.25, A.noca! - 0.05) : 0;
    if (pill > 0) P.chip(c, 48, 46, 'NVIDIA NOCA · open source', 36, 'rgba(9,11,20,0.86)', U.BONE, { line: U.CORAL, a: pill });
    else if (seg > 1 && t < A.outro!) { c.save(); c.globalAlpha = 0.75; U.text(c, 'NOCA', 64, 1052, 30, U.WIDEB, U.ASH, 'left', 3); c.restore(); }
    // the recreated wall of screens is an illustration whenever it is on screen
    if ((seg <= 1 && (t < A.one! - 0.12 || t >= A.name!)) || t >= A.outro! + TR) U.ILLU(c, 1868, 1052);
    // the mid-video reminder (small, bottom right: free on the chart), while the chart holds
    subscribe(c, t, A.bench! + 3.9, A.bench! + 7.0, { x: 1650, y: 935, s: 0.55, dark: true });
    // the end card
    subscribe(c, t, A.sub!, this.ctx.audio.duration + 1, { x: 960, y: 700, s: 1.0, dark: true });
    this.captions(c, t);
  }

  private captions(c: C, t: number) {
    drawCaps(c, this.chunks, t, {
      cx: 960, y: 1018, rise: 14,
      before: (ctx, b) => {
        ctx.save(); ctx.globalAlpha = 0.84 * b.a; ctx.fillStyle = '#05060C';
        ctx.beginPath(); ctx.roundRect(b.x - 24, b.y - b.size * 0.98, b.w + 48, b.size * 1.36, b.size * 0.42); ctx.fill(); ctx.restore();
      },
      word: (ctx, d) => {
        ctx.save(); ctx.globalAlpha = d.a * (d.state === 'future' ? 0.55 : 1);
        ctx.font = font(U.BOLD, d.size); ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = d.state === 'on' ? U.CORAL : '#FFFFFF';
        ctx.fillText(d.s, d.x, d.y);
        const uw = d.state === 'on' ? d.w * clamp(d.k * 1.4) : 0;
        if (uw >= 12) ctx.fillRect(d.x, d.y + d.size * 0.2, uw, 5);
        ctx.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, A = this.A;
    const hit = (at: number, amp: number, hl = 0.09) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    // the flash adds linear light: even 0.1 washed the whole frame to grey
    const flash = hit(A.turn!, 0.012, 0.05) + hit(A.catch!, 0.012, 0.05) + hit(A.distrust!, 0.02, 0.08);
    const zoom = 1 + hit(A.distrust!, 0.022) + hit(A.refused!, 0.025) + hit(A.catchW!, 0.018) + hit(A.succ!, 0.012) + hit(A.one!, 0.012);
    const sh = hit(A.refused!, 9, 0.07) + hit(A.changed!, 6, 0.06);
    return { bloom: 0.22, bloomThreshold: 0.92, vignette: 0.24, grain: 0.018, halation: 0.05, ca: 0.5, zoom, flash, shake: [sh * Math.sin(t * 91), sh * Math.cos(t * 77)] };
  }

  /** calm frames: one sharp render per frame, reused for every sub-sample (the machine is shared; see the fast windows) */
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    if (this.fast.some(([a, b]) => f.t >= a && f.t < b)) return super.render(f, out);
    const key = Math.round(f.t * 30), g = { ...f, t: key / 30 };
    if (this.cacheKey !== key) { super.render(g, this.cacheRT); this.cacheKey = key; }
    this.ctx.comp.draw(this.ctx.renderer, this.cacheRT.texture, out, { mode: 'replace', premult: false });
    return { hud: 0, ...this.post(g) };
  }
}
