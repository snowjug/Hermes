// NOCA Short (theme `replay`): a video referee reviews an agent's click. Frame 0 is the ruling (CLICK REFUSED), which slides off
// as the headline types · it picked "Save draft", another app's window covers it · slow-motion replay: a blind click would hit
// "Delete all" · the check: the window it saw, then covered, so the click is refused (window screenshots only) · it looks again ·
// five controls · model keys stay out · the repository · yellow card: the catch · bring your own model · the question; over the
// last 0.6 s the first frame slides back on, so the last frame equals frame 0 (loop).
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { LIN } from '@engine/palette';
import { font } from '@engine/type';
import { clamp, hash, TAU } from '@engine/util';
import { Stage, keyOf } from '@kit/_stage';
import { drawCaps, makeChunks, type CapChunk, type WordDraw } from '@kit/_caps';
import { Backdrop, BLACK, BONE, CX, CYAN, INK, RED, YEL, badge, bug, clipSide, illustrationTag, wipeBands, wipePlate, wipeX, type C } from '@ep/art';
import * as S from '@ep/shots';
import script from '@ep/script.json';

/** the keyword of each caption chunk, as word indices per script line */
const KEYS = [[1, 2, 5, 9], [2, 3], [1, 5, 7], [1, 3, 7, 8, 14], [2, 4], [1, 3, 5], [2, 3, 6], [1, 4], [1, 4, 5, 8, 11], [2, 5, 6]];

/** `still`: the beat moves its own camera (no slow drift) */
interface Shot { at: number; draw: (c: C, t: number, T: S.Anchors) => void; enter: 'cut' | 'wipe' | 'left'; label?: string; flash?: number; still?: boolean }
const WIPE = 0.28, PUSH = 0.26;
const sine = (x: number) => (1 - Math.cos(Math.PI * clamp(x))) / 2;

export default class NocaShort extends Stage {
  private T: S.Anchors = {};
  private shots: Shot[] = [];
  private chunks: CapChunk[] = [];
  private cur: CapChunk | null = null;
  private back!: Backdrop;
  private fast: [number, number][] = [];
  private dur = 28.5;
  private loop0 = 27.9;
  private frameRT?: THREE.WebGLRenderTarget;
  private frameKey = -1;

  /** `take` that refuses to overwrite a key */
  private grab(line: string, specs: (string | [string, string])[]) {
    for (const s of specs) {
      const k = typeof s === 'string' ? keyOf(s) : s[0];
      if (this.w[k]) throw new Error(`duplicate word key: ${k}`);
      this.take(line, [s]);
    }
  }

  build() {
    this.grab('looked at a screen', ['looked', 'screen', 'picked', 'button']);
    this.grab('jumped in front', ['then', ['popup', 'pop-up'], 'jumped', 'front']);
    this.grab('blind click', ['blind', ['click2', 'click'], 'would', 'hit']);
    this.grab('check first', [['nvidia', "NVIDIA's"], 'noca', 'check', ['iff', 'if'], ['window3', 'window'], 'covers', ['button3', 'button'], ['click3', 'click'], 'refused']);
    this.grab('looks again', [['it4', 'It'], 'looks', 'again', ['then4', 'then'], 'decides']);
    this.grab('five controls', [['thats', "That's"], 'one', 'five', 'controls', 'outside']);
    this.grab('keys never', ['your', 'keys', 'never']);
    this.grab('Apache', [['its7', "It's"], 'apache', 'github']);
    this.grab('The catch', [['the8', 'The'], 'catch', 'research', ['and8', 'and'], 'bring', ['model8', 'model']]);
    this.grab('would you let', [['so', 'So'], ['click9', 'click']]);
    const T = this.T;
    for (const [k, w] of Object.entries(this.w)) T[k] = w.start;
    this.dur = this.ctx.audio.duration;
    this.loop0 = this.dur - 0.64;
    this.back = new Backdrop();
    this.shots = [
      { at: 0, draw: S.hook, enter: 'cut' },
      { at: T.blind! - 0.2, draw: S.replay, enter: 'wipe', label: 'REPLAY', still: true },
      { at: T.nvidia! - 0.24, draw: S.varCheck, enter: 'cut' },
      { at: T.it4! - 0.12, draw: S.again, enter: 'cut' },
      { at: T.thats! - 0.14, draw: S.board, enter: 'wipe', still: true },
      { at: T.your! - 0.13, draw: S.sandbox, enter: 'left' },
      { at: T.its7! - 0.14, draw: S.proof, enter: 'wipe', still: true },
      { at: T.the8! - 0.13, draw: S.yellowCard, enter: 'cut', flash: 0.2 },
      { at: T.and8! - 0.11, draw: S.ownModel, enter: 'left' },
      { at: T.so! - 0.2, draw: S.question, enter: 'wipe', flash: 0.1 },
    ];
    const at = (i: number) => this.shots[i]!.at;
    // the moving stretches get motion-blur samples (the render's samples map follows these; wipes and the loop need the most)
    this.fast = [
      [0.38, 0.62], [T.then! - 0.19, T.popup! + 0.46], [T.jumped!, T.front! - 0.1], [at(1) - WIPE - 0.02, at(1) + WIPE + 0.04],
      [T.would! - 0.08, T.would! + 0.24], [T.hit! - 0.05, T.hit! + 0.2], [T.nvidia! - 0.44, T.nvidia! + 0.4], [T.iff! - 0.14, T.covers! + 0.24],
      [T.click3! - 0.52, T.refused! + 0.45], [T.then4! - 0.04, T.then4! + 0.55],
      [at(4) - WIPE - 0.02, T.thats! + 0.82], [at(5) - PUSH - 0.02, at(5) + PUSH + 0.14], [T.keys! - 0.18, T.never! + 0.55],
      [at(6) - WIPE - 0.02, at(6) + WIPE + 0.04], [at(7) - 0.03, T.catch! + 0.2], [T.research! - 0.08, T.research! + 0.18], [at(8) - PUSH - 0.02, at(8) + PUSH + 0.16],
      [T.model8! - 0.22, T.model8! + 0.12], [at(9) - WIPE - 0.02, at(9) + 0.5], [this.loop0 - 0.02, this.dur + 0.1],
    ];
    const plan = (script as { lines: { plan: number[] }[] }).lines.map((l) => l.plan);
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.dur, { fam: BLACK, size: 84, maxW: 824, maxWords: 3, gap: 48, plan, hold: 0.4 });
  }

  private stage(c: C, t: number) {
    this.beat(c, t);
    for (const s of this.shots) {
      if (s.flash) S.flashWhite(c, t, s.at, s.flash);
      if (s.label) wipePlate(c, t, s.at, s.label);
    }
  }

  /** a beat drifts in slowly unless it moves its own camera (the replay hands its frame to the check, so it must not drift);
   * times before a beat clamp to 1, so the loop lands exactly on frame 0 */
  private cam(c: C, i: number, t: number) {
    const s = this.shots[i]!, b = this.shots[i + 1]?.at ?? this.dur;
    const z = s.still ? 1 : 1 + 0.035 * clamp((t - s.at) / (b - s.at));
    c.save(); c.translate(CX, 780); c.scale(z, z); c.translate(-CX, -780);
    s.draw(c, t, this.T);
    c.restore();
  }

  /** the beat on screen at t, or the two that meet in a transition */
  private beat(c: C, t: number) {
    const sh = this.shots;
    for (let i = 1; i < sh.length; i++) {
      const s = sh[i]!;
      if (s.enter === 'wipe' && t >= s.at - WIPE && t < s.at + WIPE) {
        const xc = wipeX((t - s.at + WIPE) / (2 * WIPE));
        c.save(); clipSide(c, xc, 'old'); this.cam(c, i - 1, t); c.restore();
        c.save(); clipSide(c, xc, 'new'); this.cam(c, i, t); c.restore();
        wipeBands(c, xc);
        return;
      }
      if (s.enter === 'left' && t >= s.at - PUSH && t < s.at + PUSH) {
        const e = sine((t - s.at + PUSH) / (2 * PUSH));
        c.save(); c.translate(-W * e, 0); this.cam(c, i - 1, t); c.restore();
        c.save(); c.translate(W * (1 - e), 0); this.cam(c, i, t); c.restore();
        return;
      }
    }
    let i = sh.length - 1;
    while (i > 0 && t < sh[i]!.at) i--;
    this.cam(c, i, t);
  }

  /** shards thrown off an impact */
  private shards(c: C, t: number, t0: number, x: number, y: number, seed: number) {
    const age = t - t0;
    if (age < 0 || age > 0.55) return;
    c.save(); c.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const life = 0.14 + 0.2 * hash(i, 1, seed);
      if (age > life) continue;
      const an = hash(i, 2, seed) * TAU, sp = 500 + 1200 * hash(i, 3, seed);
      const at = (a: number) => [x + Math.cos(an) * (sp * a + 260), y + Math.sin(an) * (sp * a * 0.7 + 180) + 900 * a * a] as const;
      const [x1, y1] = at(age), [x0, y0] = at(Math.max(0, age - 0.022));
      c.strokeStyle = i % 3 === 0 ? BONE : i % 3 === 1 ? YEL : RED; c.lineWidth = 3 + 7 * (1 - age / life);
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    }
    c.restore();
  }

  /** the broadcast furniture, always drawn once and on top of whatever moves */
  private furniture(c: C, t: number) {
    bug(c, t);
    illustrationTag(c);
    // the proof card carries the licence itself
    if (t < this.shots[6]!.at - 0.08 || t >= this.shots[7]!.at) badge(c);
  }

  /** everything on screen at time t */
  private compose(c: C, t: number, chrome = true) {
    const T = this.T;
    this.back.draw(c, t);
    this.stage(c, t);
    this.shards(c, t, T.popup! + 0.08, 520, 910, 5);
    this.shards(c, t, T.refused!, CX, 716, 9);
    if (chrome) this.furniture(c, t);
    this.captions(c, t);
  }

  private captions(c: C, t: number) {
    drawCaps(c, this.chunks, t, { cx: CX, y: 1442, rise: 22, before: (_c, _b, chunk) => { this.cur = chunk; }, word: (ctx, d) => this.word(ctx, d) });
  }

  private word(c: C, d: WordDraw) {
    const w = this.cur!.words[d.index]!;
    const said = d.state !== 'future', key = said && KEYS[w.line]!.includes(w.index);
    const pop = d.state === 'on' ? 1 + 0.11 * Math.pow(1 - clamp(d.age / 0.16), 2) : 1;
    const mx = d.x + d.w / 2, my = d.y - d.size * 0.34;
    c.save();
    c.globalAlpha = d.a;
    c.translate(mx, my); c.scale(pop, pop); c.translate(-mx, -my);
    c.font = font(BLACK, d.size); c.textBaseline = 'alphabetic';
    if (key) {
      const px = d.x - 15, py = d.y - d.size * 0.88, pw = d.w + 30, ph = d.size * 1.16;
      c.fillStyle = 'rgba(0,0,0,0.38)'; c.beginPath(); c.roundRect(px + 6, py + 9, pw, ph, 20); c.fill();
      c.fillStyle = YEL; c.beginPath(); c.roundRect(px, py, pw, ph, 20); c.fill();
      c.fillStyle = INK; c.fillText(d.s, d.x, d.y);
    } else {
      c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = d.size * 0.21; c.strokeText(d.s, d.x, d.y);
      c.fillStyle = said ? '#FFFFFF' : '#93A3C6'; c.fillText(d.s, d.x, d.y);
      if (d.state === 'on') { c.fillStyle = CYAN; c.fillRect(d.x, d.y + d.size * 0.17, d.w * clamp(d.k * 1.5), 10); }
    }
    c.restore();
  }

  override draw(c: C, f: Frame) {
    const t = f.t;
    if (t <= this.loop0) return this.compose(c, t);
    // the first frame slides back on over the end card; its own clock runs up to 0 so the last frame (of round(dur × 30)) is frame 0
    const k = sine((t - this.loop0) / 0.52);
    const t0 = Math.min(0, t - (Math.round(this.dur * 30) - 1) / 30);
    this.compose(c, t, false);
    c.save(); c.translate(-(1 - k) * (W + 30), 0);
    this.compose(c, t0, false);
    c.fillStyle = CYAN; c.fillRect(W, 0, 10, H);
    c.fillStyle = YEL; c.fillRect(W + 10, 0, 18, H);
    c.restore();
    this.furniture(c, t0);
  }

  private fastAt(t: number) { return this.fast.some(([a, b]) => t >= a && t <= b); }

  /** outside the fast windows every sub-frame of a frame is the same picture: draw it once */
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer: r, comp } = this.ctx;
    const fast = this.fastAt(f.t);
    const key = Math.round(f.t * 30);
    const t = fast ? f.t : key / 30;
    if (!this.frameRT) this.frameRT = makeRT(W, H);
    if (fast || this.frameKey !== key) {
      const dst = fast ? out : this.frameRT;
      clearRT(r, dst, LIN.ink);
      const U = this.ui; U.clear();
      this.draw(U.ctx, { ...f, t });
      comp.draw(r, U.upload(), dst);
      if (!fast) this.frameKey = key;
    }
    if (!fast) comp.draw(r, this.frameRT.texture, out, { mode: 'replace', opacity: 1, premult: false });
    return { hud: 0, ...this.post({ ...f, t }) };
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, T = this.T;
    const hit = (at: number, amp: number, hl = 0.08) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    const zoom = 1 + hit(T.popup! + 0.04, 0.035) + hit(T.covers!, 0.022) + hit(T.refused!, 0.05) + hit(T.hit!, 0.018) + hit(T.catch!, 0.022) + hit(T.never!, 0.015);
    const s = hit(T.popup! + 0.05, 20, 0.07) + hit(T.covers! + 0.02, 10, 0.06) + hit(T.refused!, 26, 0.07) + hit(T.never!, 8, 0.06) + hit(T.model8! + 0.03, 7, 0.06);
    return { bloom: 0.12, bloomThreshold: 0.94, vignette: 0.2, grain: 0.014, halation: 0.035, ca: 0.3, zoom, shake: [s * Math.sin(t * 91), s * Math.cos(t * 77)] };
  }
}
