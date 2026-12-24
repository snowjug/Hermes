// Blood video (theme `pitwall`): a motorsport timing wall for a "stupidly fast" language. 3D code city (the hook, the name, the
// test-skipping graph, the outro) and timing-screen panels, one continuous plate.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT, clearRT, W, H } from '@engine/gl';
import { clamp, ease, lerp } from '@engine/util';
import { font } from '@engine/type';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import * as U from '@ep/ui';
import * as P from '@ep/panels';
import { City, EDIT, DEPS, TESTS, SKIPPED, cellX, cellZ } from '@ep/world';
import script from '@ep/script.json';
import shotUrl from '@ep/img/ui.png';

type C = CanvasRenderingContext2D;
type Kind = 'city' | '2d';
interface Seg { at: number; id: string; kind: Kind; lean?: number; draw: (c: C, t: number) => void }

export default class BloodMain extends Stage {
  private city!: City;
  private segs: Seg[] = [];
  private A: P.Anchors = {};
  private chunks: CapChunk[] = [];
  private ms!: THREE.WebGLRenderTarget;
  private bgRT!: THREE.WebGLRenderTarget;
  private cacheRT!: THREE.WebGLRenderTarget;
  private cacheKey = -1;
  private fast: [number, number][] = [];
  private shot: HTMLImageElement | null = null;

  private wd(line: number, word: string, nth = 0) {
    const k = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    const ws = this.ctx.lyrics.lines[line]!.words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9]/g, '') === k);
    if (!ws[nth]) throw new Error(`no word '${word}' in line ${line}`);
    return ws[nth]!.start;
  }

  override async init() {
    const img = new Image();
    img.src = shotUrl;
    await img.decode();
    this.shot = img;
    this.build();
  }

  build() {
    const L = this.ctx.lyrics.lines;
    const s = (i: number) => L[i]!.start;
    const w = (i: number, q: string, n = 0) => this.wd(i, q, n);
    const A = this.A;
    Object.assign(A, {
      change: w(0, 'Change'), million: w(0, 'million'), checks: w(0, 'checks'), p02: w(0, '0.2'),
      nameAt: s(1) - 0.2, name: w(1, 'Blood'), free: w(1, 'free'), anomaly: w(1, 'Anomaly'), opencode: w(1, 'OpenCode'),
      newsAt: s(2) - 0.18, release: w(2, 'release'), dec: w(2, 'December'), hn: w(2, 'Hacker'), n600: w(2, '600'),
      trickAt: s(3) - 0.18, trick: w(3, 'trick'), reuses: w(3, 'reuses'), skips: w(3, 'skips'), changed: w(3, 'changed'),
      safeAt: s(4) - 0.18, compiles: w(4, 'compiles'), garbage: w(4, 'garbage'), never: w(4, 'never'), lifetime: w(4, 'lifetime'),
      svcAt: s(5) - 0.18, services: w(5, 'services'), fs: w(5, 'file'), clock: w(5, 'clock'),
      swapAt: s(6) - 0.18, swapW: w(6, 'swap'), disk: w(6, 'disk'), mem: w(6, 'memory'), oneline: w(6, 'one', 1),
      shrAt: s(7) - 0.18, shrink: w(7, 'shrink'), n535: w(7, '535'), becomes: w(7, 'becomes'), n1: w(7, '1'),
      batAt: s(8) + 0.55, ui: w(8, 'UI'), sql: w(8, 'SQL'), http: w(8, 'HTTP'), json: w(8, 'JSON'), whole: w(8, 'whole'), n64: w(8, '64'),
      rtAt: s(9) - 0.18, grep: w(9, 'grep'), twice: w(9, 'twice'), ripgrep: w(9, 'ripgrep'),
      catchAt: s(10) - 0.18, catch: w(10, 'catch'), own: w(10, 'own'), building: w(10, 'building'), slow: w(10, 'slow'),
      bldAt: s(11) - 0.18, build: w(11, 'building'), secs2: w(11, 'seconds'), cargo: w(11, 'Cargo'), under: w(11, 'under'),
      preAt: s(12) + 0.1, pre: w(12, 'pre-alpha'), gaps: w(12, 'gaps'), crypto: w(12, 'cryptography'),
      outAt: s(13) - 0.18, weekend: w(13, 'weekend'), server: w(13, 'server'), sub: w(13, 'Subscribe'),
    });
    this.city = new City();
    this.ms = makeRT(W, H, { samples: 2 });
    this.bgRT = makeRT(W / 2, H / 2);
    this.cacheRT = makeRT(W, H);
    this.segs = [
      { at: 0, id: 'hook', kind: 'city', draw: (c, t) => P.hook(c, t, A) },
      { at: A.nameAt!, id: 'name', kind: 'city', draw: (c, t) => P.nameCard(c, t, A) },
      { at: A.newsAt!, id: 'news', kind: '2d', lean: 0.035, draw: (c, t) => P.news(c, t, A) },
      { at: A.trickAt!, id: 'trick', kind: 'city', draw: (c, t) => P.trickOverlay(c, t, A, this.callouts(t)) },
      { at: A.safeAt!, id: 'safety', kind: '2d', lean: 0.03, draw: (c, t) => P.safety(c, t, A) },
      { at: A.svcAt!, id: 'services', kind: '2d', lean: 0.03, draw: (c, t) => P.services(c, t, A) },
      { at: A.swapAt!, id: 'swap', kind: '2d', lean: 0.03, draw: (c, t) => P.swap(c, t, A) },
      { at: A.shrAt!, id: 'shrink', kind: '2d', lean: 0.03, draw: (c, t) => P.shrink(c, t, A) },
      { at: A.batAt!, id: 'batteries', kind: '2d', lean: 0.025, draw: (c, t) => P.batteries(c, t, A, this.shot) },
      { at: A.rtAt!, id: 'runtime', kind: '2d', lean: 0.025, draw: (c, t) => P.runtime(c, t, A) },
      { at: A.catchAt!, id: 'catch', kind: '2d', lean: 0.045, draw: (c, t) => P.catchCard(c, t, A) },
      { at: A.bldAt!, id: 'build', kind: '2d', lean: 0.025, draw: (c, t) => P.build(c, t, A) },
      { at: A.preAt!, id: 'prealpha', kind: '2d', lean: 0.07, draw: (c, t) => P.preAlpha(c, t, A) },
      { at: A.outAt!, id: 'outro', kind: 'city', draw: (c, t) => P.outro(c, t, A) },
    ];
    const plan = (script as { lines: { plan: number[] }[] }).lines.map((l) => l.plan);
    this.chunks = makeChunks(L, this.ctx.audio.duration, { fam: U.BOLD, size: 50, maxW: 1150, maxWords: 4, gap: 16, plan, hold: 0.5 });
    // motion blur only where something big moves: cuts to or from a 3D shot, the letter lift and the benchmark race
    const cut = this.segs.slice(1).flatMap((g, i): [number, number][] => (g.kind === 'city' || this.segs[i]!.kind === 'city' ? [[g.at - 0.02, g.at + 0.26]] : []));
    this.fast = [
      ...cut,
      [A.name! - 0.9, A.name! + 0.55], [A.ripgrep! - 0.45, A.ripgrep! + 0.7], [A.grep! - 0.1, A.grep! + 0.45],
    ];
  }

  private segAt(t: number) {
    let i = this.segs.length - 1;
    while (i > 0 && t < this.segs[i]!.at) i--;
    return i;
  }

  /** projected callout anchors of the trick beat (frame-snapped so labels stay crisp) */
  private callouts(t: number): { edit: [number, number]; tests: [number, number][]; skipped: [number, number][] } {
    const f = Math.round(t * 30) / 30;
    this.trickCam(f);
    const edit = this.city.project(cellX(EDIT.i), 1.4, cellZ(EDIT.j));
    const tests = TESTS.map((k) => this.city.project(cellX(DEPS[k]![0]), 1.32, cellZ(DEPS[k]![1])));
    const skipped = SKIPPED.map(([i, j]) => this.city.project(cellX(i), 0.98, cellZ(j)));
    return { edit, tests, skipped };
  }

  private trickCam(t: number) {
    const A = this.A;
    const k = clamp((t - A.trickAt!) / (A.safeAt! - A.trickAt!));
    const e = ease.outCubic(clamp((t - A.trickAt!) / 0.9));
    this.city.look(
      [lerp(2.6, -0.2, k) + (1 - e) * 1.4, lerp(5.9, 5.0, k) + (1 - e) * 1.8, lerp(8.6, 7.7, k) + (1 - e) * 2.2],
      [-0.75, 0.3, 1.25],
    );
  }

  private renderCity(t: number, id: string) {
    const A = this.A;
    const inf = Infinity;
    if (id === 'hook' || id === 'name') {
      const k = clamp(t / (A.name! - 0.6));
      const e = U.inOutSine(k);
      let pos: [number, number, number] = [lerp(2.2, 0.4, e), lerp(8.4, 6.6, e), lerp(13.6, 10.8, e)];
      let tgt: [number, number, number] = [lerp(-0.4, -0.9, e), lerp(1.0, 0.9, e), lerp(0.4, 1.1, e)];
      // after the counter lands the camera orbits in on the edit, so the question frame keeps moving
      const o = ease.inOutCubic(clamp((t - 1.8) / 3.2)), rad = 1 - 0.22 * o, ang = 0.38 * o, dx = pos[0] - tgt[0], dz = pos[2] - tgt[2];
      pos = [tgt[0] + (dx * Math.cos(ang) - dz * Math.sin(ang)) * rad, tgt[1] + (pos[1] - tgt[1]) * rad, tgt[2] + (dx * Math.sin(ang) + dz * Math.cos(ang)) * rad];
      // and pushes in while the answer sits, so the hook never freezes
      const p = 0.1 * ease.inOutCubic(clamp((t - A.p02! + 0.05) / 1.25));
      pos = [lerp(pos[0], tgt[0], p), lerp(pos[1], tgt[1], p), lerp(pos[2], tgt[2], p)];
      const m = ease.inOutCubic(clamp((t - (A.name! - 0.9)) / 1.3));
      if (m > 0) {
        const drift = clamp((t - A.name!) / 4.5);
        const front: [number, number, number] = [lerp(-1.2, 1.2, U.inOutSine(drift)), lerp(3.5, 2.5, drift), lerp(11.8, 12.3, drift)];
        pos = [lerp(pos[0], front[0], m), lerp(pos[1], front[1], m), lerp(pos[2], front[2], m)];
        tgt = [lerp(tgt[0], 0, m), lerp(tgt[1], 2.05, m), lerp(tgt[2], 0.4, m)];
      }
      this.city.look(pos, tgt);
      this.city.update({ t, edit: U.pr(t, A.change!, A.change! + 0.3, (x) => x), pulseAt: A.checks!, arcs: 0, cached: 0, wordAt: A.name! - 0.85, fallAt: A.newsAt! - 0.35, dim: 1 });
    } else if (id === 'trick') {
      this.trickCam(t);
      this.city.update({ t, edit: 1, pulseAt: A.skips! - 0.1, arcs: clamp((t - A.skips! + 0.1) / 0.9), cached: U.pr(t, A.reuses!, A.reuses! + 1.6, (x) => x), skipped: U.pr(t, A.skips! + 0.3, A.skips! + 0.9, (x) => x), wordAt: inf, dim: 1 });
    } else if (id === 'bg') {
      // behind the panels: the same city, slowly orbiting, dim
      const a = 0.4 * Math.sin(t * 0.07) + 0.02 * t;
      this.city.look([Math.sin(a) * 12, 5.4, Math.cos(a) * 12], [0, 0.4, 0]);
      this.city.update({ t, edit: 0, pulseAt: inf, arcs: 0, cached: 0, wordAt: inf, dim: 1.25 });
    } else {
      const k = clamp((t - A.outAt!) / 9);
      this.city.look([lerp(-2.4, 2.2, k), lerp(8.2, 9.4, k), lerp(12.4, 13.6, k)], [0, 1.2, 0]);
      this.city.update({ t, edit: 1, pulseAt: A.outAt! - 2, arcs: 1, cached: 0, wordAt: inf, dim: 0.85 });
    }
  }

  override mid(f: Frame, out: THREE.WebGLRenderTarget) {
    const i = this.segAt(f.t), S = this.segs[i]!;
    if (S.kind === 'city') { this.shoot(f.t, S.id, this.ms, out); return; }
    // behind a panel: the dim city, half resolution (cheap, and soft like a shallow depth of field)
    this.shoot(f.t, 'bg', this.bgRT, out);
    // the 3D shot before the panel lingers while the panel fades in, then dissolves into that background
    // (not the name shot: its letters have already dropped back into the city, so the news panel cuts in)
    const prev = this.segs[i - 1], u = clamp((f.t - S.at - 0.16) / 0.34);
    if (prev?.kind === 'city' && prev.id !== 'name' && u < 1) this.shoot(f.t, prev.id, this.ms, out, 1 - u);
  }

  private shoot(t: number, id: string, rt: THREE.WebGLRenderTarget, out: THREE.WebGLRenderTarget, opacity = 1) {
    const r = this.ctx.renderer;
    clearRT(r, rt, [0, 0, 0], 0);
    r.setRenderTarget(rt);
    this.renderCity(t, id);
    r.render(this.city.scene, this.city.camera);
    this.ctx.comp.draw(r, rt.texture, out, { premult: false, opacity });
  }

  /** draw segment i with its slow push-in and the punch-in of a cut */
  private paint(c: C, i: number, t: number, alpha = 1) {
    const S = this.segs[i]!;
    const end = this.segs[i + 1]?.at ?? this.ctx.audio.duration;
    let z = 1 + (S.lean ?? 0) * U.inOutSine(clamp((t - S.at) / (end - S.at)));
    if (i > 0 && S.kind === '2d') z *= 1 + 0.06 * (1 - ease.outCubic(clamp((t - S.at) / 0.24)));
    c.save();
    c.globalAlpha = alpha;
    c.translate(960, 540); c.scale(z, z); c.translate(-960, -540);
    S.draw(c, t);
    c.restore();
  }

  override draw(c: C, f: Frame) {
    const t = f.t;
    const i = this.segAt(t), S = this.segs[i]!;
    const prev = i > 0 ? this.segs[i - 1]! : null;
    // cuts between panels (no double headers); a panel fades in over a city shot, except after the name (a clean cut)
    const k = prev && prev.kind === 'city' && prev.id !== 'name' && S.kind === '2d' ? clamp((t - S.at) / 0.16) : 1;
    this.paint(c, i, t, k);
  }

  override top(c: C, f: Frame) {
    const t = f.t, A = this.A;
    // the name on screen from frame 0
    if (t < A.name! - 0.5) U.chip(c, 1856, 82, 'BLOOD · new language', 46, { align: 'right', fill: U.RED, line: U.RED, col: '#FFFFFF' });
    else if (t >= A.newsAt! && t < A.outAt!) {
      c.save(); c.globalAlpha = 0.8; U.text(c, 'BLOOD', 1880, 64, 30, U.WIDEB, U.ASH, 'right', 4); c.restore();
    }
    // the mid-video reminder while the library tiles sit centred (top right is free then)
    subscribe(c, t, A.http!, A.http! + 2.7, { x: 1640, y: 150, s: 0.5, dark: true });
    subscribe(c, t, A.sub! - 0.1, this.ctx.audio.duration + 1, { x: 960, y: 660, s: 1.0, dark: true });
    this.captions(c, t);
  }

  private captions(c: C, t: number) {
    drawCaps(c, this.chunks, t, {
      cx: 960, y: 1014, rise: 14,
      before: (ctx, b) => {
        ctx.save(); ctx.globalAlpha = 0.86 * b.a; ctx.fillStyle = '#06070B';
        ctx.beginPath(); ctx.roundRect(b.x - 26, b.y - b.size * 1.0, b.w + 52, b.size * 1.4, b.size * 0.3); ctx.fill(); ctx.restore();
      },
      word: (ctx, d) => {
        ctx.save(); ctx.globalAlpha = d.a * (d.state === 'future' ? 0.6 : 1);
        ctx.font = font(U.BOLD, d.size); ctx.textBaseline = 'alphabetic';
        if (d.state === 'on') {
          ctx.fillStyle = U.PURPLE;
          ctx.beginPath(); ctx.roundRect(d.x - 8, d.y - d.size * 0.86, d.w + 16, d.size * 1.12, 10); ctx.fill();
          ctx.fillStyle = '#FFFFFF';
        } else ctx.fillStyle = '#FFFFFF';
        ctx.fillText(d.s, d.x, d.y);
        ctx.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, A = this.A;
    const hit = (at: number, amp: number, hl = 0.09) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    const zoom = 1 + hit(A.p02!, 0.02) + hit(A.compiles! + 0.75, 0.018) + hit(A.n1!, 0.015) + hit(A.under! + 0.1, 0.02) + hit(A.catch!, 0.018);
    const sh = hit(A.compiles! + 0.8, 6, 0.06) + hit(A.under! + 0.12, 7, 0.06);
    const city = this.segs[this.segAt(t)]!.kind === 'city';
    return { bloom: city ? 0.34 : 0.22, bloomThreshold: city ? 0.78 : 0.92, vignette: 0.22, grain: 0.016, halation: 0.05, ca: 0.4, zoom, shake: [sh * Math.sin(t * 91), sh * Math.cos(t * 77)] };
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
