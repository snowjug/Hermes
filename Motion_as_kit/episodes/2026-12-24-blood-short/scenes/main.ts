// Blood Short (theme `scoreboard`): a stadium LED board at night. Frame 0 is the lit board, 3,600,000 lines of code (the digits
// spin and land) · one line turns red · how fast? · their 0.2 s · BLOOD lights up · reused results, skipped tests · the repo
// (MIT, stars) with the two things you do not write · THE CATCH: building · their million-line test, 9.5 s vs Cargo 0.74 s ·
// pre-alpha · check fast, build slow: worth it? with the subscribe card; the board flaps back to frame 0 (loop).
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, W, H, SCALE } from '@engine/gl';
import { font } from '@engine/type';
import { clamp, ease, lerp } from '@engine/util';
import { Stage, keyOf } from '@kit/_stage';
import { drawCaps, makeChunks, type CapChunk, type WordDraw } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { AMBER, GREEN, INK, RED, canvas, dot } from '@ep/led';
import { COND, CX } from '@ep/world';
import * as S from '@ep/shots';
import script from '@ep/script.json';

type C = CanvasRenderingContext2D;
interface Seg { at: number; draw: S.Shot; trans: 'cut' | 'sweep' | 'flip' | 'punch' }
const SWEEP = 0.16, FLIP = 0.2;
/** the keyword of a caption chunk (by the word itself, so a reworded line keeps its pills) and the pill's colour */
const KEYS: Record<string, string>[] = [
  { '36': AMBER, change: AMBER, one: AMBER, fast: AMBER, check: AMBER },
  { '02': GREEN, makers: GREEN, new: AMBER, blood: RED },
  { reuses: GREEN, skips: AMBER, changed: AMBER },
  { garbage: AMBER, lifetimes: AMBER },
  { catch: RED, building: RED },
  { millionline: AMBER, rebuilding: AMBER, edit: AMBER, 95: RED, cargo: GREEN, 1: GREEN },
  { prealpha: AMBER, breaking: AMBER },
  { check: GREEN, slow: RED, worth: AMBER },
];

export default class BloodShort extends Stage {
  private A: S.Anchors = {};
  private segs: Seg[] = [];
  private chunks: CapChunk[] = [];
  private cur: CapChunk | null = null;
  private dur = 28.02;
  private loop0 = 27.42;
  private end0 = 27.95;
  private fast: [number, number][] = [];
  private cacheRT?: THREE.WebGLRenderTarget;
  private cacheKey = -1;
  private bufA?: [HTMLCanvasElement, C];
  private bufB?: [HTMLCanvasElement, C];

  private wd(line: number, word: string, nth = 0) {
    const k = keyOf(word);
    const ws = this.ctx.lyrics.lines[line]!.words.filter((w) => keyOf(w.w) === k);
    if (!ws[nth]) throw new Error(`no word '${word}' in line ${line}`);
    return ws[nth]!.start;
  }

  build() {
    const s = (i: number) => this.ls(i);
    const w = (i: number, q: string, n = 0) => this.wd(i, q, n);
    const A = this.A;
    this.dur = this.ctx.audio.duration;
    this.end0 = this.dur - 0.07;
    this.loop0 = this.end0 - 0.52;
    Object.assign(A, {
      change: w(0, 'Change'), how: w(0, 'How'), check: w(0, 'check'),
      about: w(1, 'About'), p02: w(1, '0.2'), say: w(1, 'say'), makers: w(1, 'makers'), newW: w(1, 'new'), blood: w(1, 'Blood'),
      reuses: w(2, 'reuses'), skips: w(2, 'skips'), cant: w(2, "can't"),
      no1: w(3, 'No'), collector: w(3, 'collector'), no2: w(3, 'No', 1), lifetimes: w(3, 'lifetimes'), write: w(3, 'write'),
      catch: w(4, 'catch'), building: w(4, 'Building'),
      millionline: w(5, 'million-line'), test: w(5, 'test'), it: w(5, 'it'), n95: w(5, '9.5'), rust: w(5, "Rust's"), cargo: w(5, 'Cargo'), under: w(5, 'under'),
      expect: w(6, 'expect'), breaking: w(6, 'breaking'), changes: w(6, 'changes'),
      fast: w(7, 'Fast'), slow: w(7, 'slow'), worth: w(7, 'Worth'), check7: w(7, 'it'),
    });
    // cuts are placed so every row on the board keeps max(1 s, words / 3.3 + 0.4 s) of full view before the next transition
    Object.assign(A, {
      s1: A.change! - 0.15, s2: A.how! - 0.02, s3: s(1) - 0.04, s4: A.newW! + 0.06, s5: s(2) + 0.5, s6: this.le(2) + 0.25,
      s7: s(4) + 0.05, s8: s(5) + 0.35, s8a: A.it! - 0.02, s8b: A.n95! - 0.16, s8c: A.rust! - 0.1, s9: s(6) - 0.04, s10: s(7) - 0.02,
    });
    // the red line of the test project lands early in its beat, and the towers start right after the cut to them
    A.edit = A.millionline! + 0.2;
    A.go = A.s8a! + 0.15;
    this.segs = [
      { at: 0, draw: S.hook, trans: 'cut' },
      { at: A.s1!, draw: S.change, trans: 'punch' },
      { at: A.s2!, draw: S.ask, trans: 'punch' },
      { at: A.s3!, draw: S.claim, trans: 'punch' },
      { at: A.s4!, draw: S.name, trans: 'flip' },
      { at: A.s5!, draw: S.tests, trans: 'sweep' },
      { at: A.s6!, draw: S.sheet, trans: 'flip' },
      { at: A.s7!, draw: S.theCatch, trans: 'punch' },
      { at: A.s8!, draw: S.testSetup, trans: 'sweep' },
      { at: A.s8a!, draw: S.theirTest, trans: 'flip' },
      { at: A.s8b!, draw: S.bloodTime, trans: 'punch' },
      { at: A.s8c!, draw: S.versus, trans: 'flip' },
      { at: A.s9!, draw: S.preAlpha, trans: 'sweep' },
      { at: A.s10!, draw: S.cta, trans: 'sweep' },
      { at: this.loop0 + 0.26, draw: S.hook, trans: 'flip' },
    ];
    this.fast = [
      ...this.segs.slice(1).map((g): [number, number] => [g.at - 0.22, g.at + 0.24]),
      [A.p02! - 0.02, A.p02! + 0.16], [A.n95! - 0.02, A.n95! + 0.2], [A.catch! - 0.08, A.catch! + 0.14], [this.loop0 - 0.02, this.end0],
    ];
    const plan = (script as { lines: { plan: number[] }[] }).lines.map((l) => l.plan);
    const opts = { fam: COND, size: 84, maxW: 816, maxWords: 4, gap: 40, upper: true, hold: 0.4 };
    // a planned chunk too long to stay big is shown as two halves (the words and their order are unchanged)
    const split = makeChunks(this.ctx.lyrics.lines, this.dur, { ...opts, plan }).map((ch) => ({ line: ch.words[0]!.line, n: ch.words.length, small: ch.size < 60 }));
    const plan2 = plan.map((_, li) => split.filter((s) => s.line === li).flatMap((s) => (s.small && s.n >= 3 ? [Math.ceil(s.n / 2), Math.floor(s.n / 2)] : [s.n])));
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.dur, { ...opts, plan: plan2 });
  }

  /** the frame at t: the current beat, or the two that meet in a transition */
  private compose(c: C, t: number) {
    const sg = this.segs, A = this.A;
    for (let i = 1; i < sg.length; i++) {
      const s = sg[i]!;
      const half = s.trans === 'sweep' ? SWEEP : s.trans === 'flip' ? (i === sg.length - 1 ? 0.26 : FLIP) : 0;
      if (half && t >= s.at - half && t < s.at + half) {
        const k = (t - s.at + half) / (2 * half);
        const tn = i === sg.length - 1 ? Math.min(0, t - this.end0) : t;
        if (s.trans === 'sweep') this.sweep(c, k, (cc) => sg[i - 1]!.draw(cc, t, A), (cc) => s.draw(cc, tn, A), i % 2 === 0);
        else this.flip(c, k, (cc) => sg[i - 1]!.draw(cc, t, A), (cc) => s.draw(cc, tn, A));
        return;
      }
    }
    let i = sg.length - 1;
    while (i > 0 && t < sg[i]!.at) i--;
    const s = sg[i]!;
    const tt = i === sg.length - 1 ? Math.min(0, t - this.end0) : t;
    const z = s.trans === 'punch' ? 1 + 0.035 * (1 - ease.outCubic(clamp((t - s.at) / 0.26))) : 1;
    c.save(); c.translate(CX, 660); c.scale(z, z); c.translate(-CX, -660);
    s.draw(c, tt, A);
    c.restore();
  }

  /** a slanted wall of LED light crosses the frame; the next beat is behind it */
  private sweep(c: C, k: number, old: (c: C) => void, next: (c: C) => void, rtl: boolean) {
    const e = ease.inOutQuad(clamp(k)), slant = 260;
    const edge = rtl ? lerp(W + slant + 60, -slant - 60, e) : lerp(-slant - 60, W + slant + 60, e);
    const side = (left: boolean, draw: (c: C) => void) => {
      c.save(); c.beginPath();
      if (left) { c.moveTo(-50, 0); c.lineTo(edge + slant, 0); c.lineTo(edge - slant, H); c.lineTo(-50, H); }
      else { c.moveTo(edge + slant, 0); c.lineTo(W + 50, 0); c.lineTo(W + 50, H); c.lineTo(edge - slant, H); }
      c.closePath(); c.clip(); draw(c); c.restore();
    };
    // the new beat shows behind the moving edge
    side(rtl, old);
    side(!rtl, next);
    c.save(); c.lineCap = 'butt';
    for (const [lw, col] of [[120, 'rgba(255,194,26,0.16)'], [56, 'rgba(255,194,26,0.42)'], [16, '#FFF3CF']] as const) {
      c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(edge + slant, -10); c.lineTo(edge - slant, H + 10); c.stroke();
    }
    for (let i = 0; i < 48; i++) {
      const u = i / 47, x = edge + slant - 2 * slant * u, y = u * H;
      for (const [dx, a] of [[-44, 0.9], [44, 0.6], [-88, 0.4]] as const) { c.globalAlpha = a; c.drawImage(dot(AMBER, 14), x + (rtl ? -dx : dx) - 14, y - 14); }
    }
    c.restore();
  }

  /** split-flap on the board only: its rectangle turns over in horizontal slats, top first */
  private flip(c: C, k: number, old: (c: C) => void, next: (c: C) => void) {
    const buf = (b: [HTMLCanvasElement, C] | undefined, draw: (c: C) => void) => {
      const r = b ?? canvas(W * SCALE, H * SCALE);
      const x = r[1];
      x.setTransform(SCALE, 0, 0, SCALE, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, W, H);
      draw(x);
      return r;
    };
    this.bufA = buf(this.bufA, old);
    this.bufB = buf(this.bufB, next);
    const n = 10, bx = 24, by = 112, bw = 900, bh = 1000, h = bh / n, lag = 0.07;
    // the night switches once, mid-turn (a cross-fade ghosts the pitch lines: the two cameras differ)
    c.drawImage((k < 0.5 ? this.bufA : this.bufB)[0], 0, 0, W, H);
    c.fillStyle = 'rgba(1,2,6,0.6)'; c.fillRect(bx, by, bw, bh);
    for (let i = 0; i < n; i++) {
      const p = ease.inOutQuad(clamp((k - i * lag) / (1 - (n - 1) * lag)));
      const src = p < 0.5 ? this.bufA[0] : this.bufB[0];
      const sy = Math.max(0.001, Math.abs(1 - 2 * p)), dh = h * sy, y = by + i * h, fy = y + (h - dh) / 2;
      const put = (img: HTMLCanvasElement, dy: number, hh: number) => c.drawImage(img, bx * SCALE, y * SCALE, bw * SCALE, h * SCALE, bx, dy, bw, hh);
      if (sy < 0.999) { put(this.bufB[0], y, h); c.fillStyle = 'rgba(1,2,6,0.66)'; c.fillRect(bx, y, bw, h); }
      put(src, fy, dh + 0.5);
      if (sy < 0.999) { c.fillStyle = `rgba(0,0,0,${0.5 * (1 - sy)})`; c.fillRect(bx, fy, bw, dh); c.fillStyle = 'rgba(255,214,110,0.9)'; c.fillRect(bx, fy, bw, 3); }
    }
  }

  override draw(c: C, f: Frame) {
    const t = f.t;
    if (t >= this.end0) { this.segs[0]!.draw(c, 0, this.A); return; }
    this.compose(c, t);
    subscribe(c, t, this.ls(7), this.loop0 - 0.08, { x: CX, y: 1196, s: 0.93, dark: true });
    this.captions(c, t);
  }

  private captions(c: C, t: number) {
    drawCaps(c, this.chunks, t, { cx: CX + 8, y: 1452, rise: 22, before: (_c, _b, chunk) => { this.cur = chunk; }, word: (ctx, d) => this.word(ctx, d) });
  }

  private word(c: C, d: WordDraw) {
    const w = this.cur!.words[d.index]!;
    const said = d.state !== 'future', col = KEYS[w.line]![keyOf(w.w)], key = said && !!col;
    const pill = col ?? AMBER;
    const pop = d.state === 'on' ? 1 + Math.min(0.12, 16 / d.w) * Math.pow(1 - clamp(d.age / 0.16), 2) : 1;
    const mx = d.x + d.w / 2, my = d.y - d.size * 0.34;
    c.save();
    c.globalAlpha = d.a;
    c.translate(mx, my); c.scale(pop, pop); c.translate(-mx, -my);
    c.font = font(COND, d.size); c.textBaseline = 'alphabetic';
    if (key) {
      const px = d.x - 13, py = d.y - d.size * 0.9, pw = d.w + 26, ph = d.size * 1.14;
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.roundRect(px + 5, py + 9, pw, ph, 14); c.fill();
      c.fillStyle = pill; c.beginPath(); c.roundRect(px, py, pw, ph, 14); c.fill();
      c.fillStyle = pill === RED ? '#FFFFFF' : INK; c.fillText(d.s, d.x, d.y);
    } else {
      c.lineJoin = 'round'; c.strokeStyle = '#03050A'; c.lineWidth = d.size * 0.2; c.strokeText(d.s, d.x, d.y);
      c.fillStyle = said ? '#FFFFFF' : '#97A0BC'; c.fillText(d.s, d.x, d.y);
      if (d.state === 'on') { c.fillStyle = pill; c.fillRect(d.x, d.y + d.size * 0.15, d.w * clamp(d.k * 1.5), 9); }
    }
    c.restore();
  }

  /** one render per frame number (sub-samples reuse it) except in the moving stretches */
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    if (this.fast.some(([a, b]) => f.t >= a && f.t < b)) return super.render(f, out);
    const key = Math.round(f.t * 30), g = { ...f, t: key / 30 };
    this.cacheRT ??= makeRT(W, H);
    if (this.cacheKey !== key) { super.render(g, this.cacheRT); this.cacheKey = key; }
    this.ctx.comp.draw(this.ctx.renderer, this.cacheRT.texture, out, { mode: 'replace', premult: false });
    return { hud: 0, ...this.post(g) };
  }

  override post(f: Frame): PostOverrides {
    const A = this.A, t = f.t >= this.end0 ? 0 : f.t;
    const hit = (at: number, amp: number, hl = 0.08) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    // a floodlight pop on every change of picture
    let flash = hit(A.skips!, 0.018, 0.06);
    for (const s of this.segs.slice(1, -1)) flash += hit(s.at, s.trans === 'punch' ? 0.022 : 0.018, 0.06);
    const zoom = 1 + hit(A.p02!, 0.012) + hit(A.blood!, 0.01) + hit(A.catch!, 0.015) + hit(A.n95!, 0.018) + hit(A.cargo!, 0.01);
    const sh = hit(A.change!, 6, 0.06) + hit(A.catch!, 11, 0.07) + hit(A.n95!, 12, 0.07) + hit(A.collector! + 0.32, 5, 0.05) + hit(A.lifetimes! + 0.5, 5, 0.05);
    return { bloom: 0.2, bloomThreshold: 0.9, vignette: 0.24, grain: 0.014, halation: 0.05, ca: 0.35, flash, zoom, shake: [sh * Math.sin(t * 91), sh * Math.cos(t * 77)] };
  }
}
