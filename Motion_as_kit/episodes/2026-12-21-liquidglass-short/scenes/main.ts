// The Liquid Glass UI Short (1080x1920, theme aurora): the glass kit on a phone-sized stage over an aurora wallpaper. ILLUSTRATION: everything is recreated
// from the docs' descriptions (liquidglass.onemorethink.dev, README), not the project's own footage. One idea: glass bends what is behind it.
//   A  0.0  the action button: the arrow is a separate droplet; press, it melts into the body, Deploying -> Deployed; Start over: it splits off again;
//           a slow macro of the melt on "Press it, and it flows into the button"
//   B  6.5  "That's Liquid Glass UI: twenty free React components": a wall of the 20 verbs pops in, a counter runs to 20, a light wave = "drawn in WebGL"
//   C 11.3  tabs: the selection travels as a lens that bends the labels it passes; the figure rolls like a drum
//   D 14.4  slide to confirm: a glass bead; confirm; let go early and it springs back
//   E 18.3  the catch card (frosted glass): React 19 + Tailwind v4, UI SDK beta, one maintainer, open issues
//   F 26.1  the page scrolls back to the button (a copy of beat A in the same world), subscribe card; G: "Watch it melt again": the droplet splits off, last frame = first frame.
// The page is one tall world (beats 1080 px apart, the camera scrolls); wallpaper, grid, ticker and every idle wobble are periodic in the clip length, so it loops.
import * as THREE from 'three';
import { W, H, makeRT } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { font, measure } from '@engine/type';
import { Stage, CpuLayer } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import { Wallpaper, GlassKit, type GlassShape } from '@ep/glassfx';
import { clamp, keys, TAU, sstep, io, pulse, pointer, MONO, MONOB, rr, type C, type Key } from '@ep/ui';
import { ActionBtn, toScreen, camT, sx, sy, type Cam, type Cyc } from '@ep/parts';
import { Tabs, Slide } from '@ep/parts2';
import { Wall, CatchCard, Caps } from '@ep/parts3';

const SP = 1080;
const Y = (i: number) => 800 + SP * i;
type P3 = [number, number, number];

/** a smooth path through (t, x, y) waypoints (Hermite with finite-difference tangents: no stops at the knots unless the points repeat) */
function spl(t: number, p: P3[]): [number, number] {
  const n = p.length;
  if (t <= p[0]![0]) return [p[0]![1], p[0]![2]];
  if (t >= p[n - 1]![0]) return [p[n - 1]![1], p[n - 1]![2]];
  let i = 0;
  while (p[i + 1]![0] < t) i++;
  const a = p[i]!, b = p[i + 1]!, h = b[0] - a[0], u = (t - a[0]) / h;
  const tan = (k: number): [number, number] => {
    const k0 = Math.max(0, k - 1), k1 = Math.min(n - 1, k + 1), dt = p[k1]![0] - p[k0]![0];
    return [(p[k1]![1] - p[k0]![1]) / dt, (p[k1]![2] - p[k0]![2]) / dt];
  };
  const ma = tan(i), mb = tan(i + 1);
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
  return [h00 * a[1] + h10 * h * ma[0] + h01 * b[1] + h11 * h * mb[0], h00 * a[2] + h10 * h * ma[1] + h01 * b[2] + h11 * h * mb[1]];
}

export default class LiquidGlassShort extends Stage {
  wall = new Wallpaper();
  glass = new GlassKit();
  back = makeRT(W, H, { depthBuffer: false });
  page = new CpuLayer();
  D = 31;
  act!: ActionBtn; tabs!: Tabs; slide!: Slide; chips!: Wall; card!: CatchCard; caps!: Caps;
  camKeys: Key[] = [];
  zoomKeys: Key[] = [];
  /** subscribe card window */
  subT0 = 26; subT1 = 28.2;
  /** the action button's own times (the pointer follows them) */
  PT: Record<string, number> = {};

  build() {
    const D = this.D = this.ctx.end;
    const s = (k: string, d = 0) => this.s(k, d), e = (k: string, d = 0) => this.e(k, d);
    this.take('Watch this button', ['watch', 'this', 'button', 'melt']);
    this.take('That arrow', ['arrow', 'separate', 'droplet', ['glass1', 'glass'], 'press', 'flows', 'into', ['button1', 'button']]);
    this.take('Liquid Glass', ['liquid', ['glass2', 'glass'], 'ui', 'twenty', 'free', 'react', 'components', 'drawn', 'webgl']);
    this.take('Tabs slide', ['tabs', 'slide', 'lens', 'bends', 'each', 'label', 'passes']);
    this.take('Drag to confirm', ['drag', 'confirm', 'let', 'go', 'early', 'springs', ['back4', 'back']]);
    this.take('The catch', ['catch', 'needs', ['react5', 'react'], '19', 'tailwind', '4', 'most', 'parts', 'beta', 'sdk', 'one', 'persons', 'project']);
    this.take('Subscribe for', ['subscribe', 'day']);
    this.take('melt again', [['watch7', 'watch'], ['melt7', 'melt'], 'again']);
    const ls = (i: number) => this.ls(i), le = (i: number) => this.le(i);

    // ---- A: the action button
    const press1 = s('melt', -0.03), hover1 = press1 - 0.4;
    const m0a = press1 + 0.12, m1a = m0a + 0.52, pendA = m1a + 0.14, succA = pendA + 0.62;
    const resetA = s('separate', 0.3), resetEndA = s('glass1', 0.35);
    const press2 = s('press', -0.03), hover2 = press2 - 0.38;
    const m0b = press2 + 0.14, m1b = s('into', 0.42), pendB = m1b + 0.12, succB = pendB + 0.55;
    const resetC = s('melt7', -0.05);
    const cyc: Cyc[] = [
      { hover: hover1, press: press1, m0: m0a, m1: m1a, pend: pendA, succ: succA, reset: resetA, resetEnd: resetEndA },
      { hover: hover2, press: press2, m0: m0b, m1: m1b, pend: pendB, succ: succB },
      { reset: resetC, resetEnd: resetC + 0.8, auto: true },
    ];
    this.act = new ActionBtn(cyc, D);
    this.PT = { press1, press2, hover1, hover2, resetA, m1b, resetC, succB };
    this.zoomKeys = [[0, 0], [s('glass1', 0.0), 0], [press2 + 0.02, 1, io], [m1b - 0.12, 1], [m1b + 0.42, 0, io]];

    // ---- B: the wall
    this.chips = new Wall(le(1) + 0.55, 0.055, s('drawn'), D);

    // ---- C: tabs
    this.tabs = new Tabs([
      { t0: s('slide'), t1: s('slide') + 0.62, from: 1, to: 3 },
      { t0: s('bends'), t1: s('bends') + 0.96, from: 3, to: 0 },
    ], 1);

    // ---- D: slide to confirm
    const a1g = s('drag', 0.06), a1d1 = s('confirm', 0.3);
    const a2g = s('let', 0.42), a2d1 = s('springs', 0.04);
    this.slide = new Slide([
      { grab: a1g, d0: a1g + 0.1, d1: a1d1, rel: a1d1 + 0.14, to: 1, send: a1d1 + 0.02, sent: a1d1 + 0.34, reset: s('let', 0.04) },
      { grab: a2g, d0: a2g + 0.06, d1: a2d1, rel: a2d1 + 0.04, to: 0.52 },
    ]);

    // ---- E: the catch
    this.card = new CatchCard(ls(5) - 0.1, e('project', 0.05), [
      { t: s('needs', -0.08), main: 'React 19 + Tailwind v4', sub: 'plus an @/ alias · README' },
      { t: s('most', -0.1), main: 'UI SDK: beta', sub: '16 of 20 parts need it · README' },
      { t: s('one', -0.12), main: 'One maintainer', sub: 'built and maintained by one person' },
      { t: e('project', -0.35), main: 'Open issues', sub: '#112 no fallback · #159 focus ring' },
    ]);

    // ---- camera: the page scrolls from beat to beat in the pauses between lines
    const sc = (i: number, t0: number, t1: number): Key[] => [[t0, Y(i - 1)], [t1, Y(i), io]];
    this.camKeys = [[0, Y(0)], ...sc(1, le(1) + 0.1, ls(2) + 0.5), ...sc(2, le(2) - 0.3, ls(3)), ...sc(3, le(3) - 0.17, ls(4) + 0.09), ...sc(4, le(4) + 0.2, ls(5) - 0.04), ...sc(5, le(5) + 0.08, ls(6) - 0.16)];
    this.subT0 = s('subscribe', -0.15); this.subT1 = e('day', 0.08);

    // ---- captions (words per chunk, per line)
    this.caps = new Caps(this.ctx.lyrics, D, [[2, 2], [3, 2, 3, 2, 3, 3], [2, 2, 2, 2, 3], [3, 3, 3, 2], [3, 3, 4], [4, 3, 2, 3, 3, 3, 3], [3, 4], [2, 2]]);
  }

  // ------------------------------------------------------------------ camera
  camAt(t: number): Cam {
    const ph = TAU * t / this.D;
    const env = keys(t, this.zoomKeys);
    const y = keys(t, this.camKeys) + 4 * Math.sin(ph * 2 + 1.1);
    return { x: 482 + (705 - 482) * env + 5 * Math.sin(ph * 3 + 0.4), y, z: 1 + 1.05 * env };
  }
  /** how visible beat i is (1 when the camera rests on it, 0 a screen away) */
  env(i: number, cam: Cam) { return 1 - sstep(Math.abs(cam.y - Y(i)), 380, 800); }

  // ------------------------------------------------------------------ pointer
  pointerAt(t: number): { x: number; y: number; beat: number; down: number; a: number } | null {
    const P = this.PT, D = this.D;
    const dn = (a: number, b: number) => clamp((t - a) / 0.04) * (1 - clamp((t - b) / 0.06));
    // A: the action button
    if (t < 6.8) {
      const p: P3[] = [[0, 880, 1210], [0.4, 760, 1040], [0.78, 600, 868], [1.02, 566, 842], [1.3, 562, 840], [1.8, 590, 872], [2.35, 640, 930], [P.resetA - 0.12, 520, 972], [P.resetA + 0.1, 488, 974], [P.resetA + 0.3, 487, 973],
        [P.resetA + 0.7, 560, 905], [P.hover2, 590, 850], [P.press2 - 0.04, 578, 842], [P.press2 + 0.3, 576, 842], [P.press2 + 1.0, 610, 860], [P.m1b + 0.2, 700, 940], [6.7, 860, 1200]];
      const [x, y] = spl(t, p);
      const down = Math.max(dn(P.press1, P.press1 + 0.2), dn(P.resetA, P.resetA + 0.13), dn(P.press2, P.press2 + 0.26));
      return { x, y, beat: 0, down, a: 1 - sstep(t, 6.4, 6.8) };
    }
    // C: tabs
    const tb = this.tabs, m1 = tb.moves[0]!, m2 = tb.moves[1]!;
    if (t >= 11.0 && t < 14.4) {
      const hold = tb.xOf(3) + 8;
      let x: number, y: number;
      if (t < m2.t0 - 0.12) [x, y] = spl(t, [[11.0, 980, 1200], [11.25, 900, 990], [m1.t0 - 0.02, hold, 900], [m1.t0 + 0.14, hold, 900], [m2.t0 - 0.12, hold - 4, 898]]);
      else if (t < m2.t1 + 0.02) { x = tb.x(t) + 8; y = 898; }
      else [x, y] = spl(t, [[m2.t1 + 0.02, tb.xOf(0) + 8, 898], [m2.t1 + 0.35, 300, 1020], [14.4, 640, 1260]]);
      const down = Math.max(dn(m1.t0 - 0.02, m1.t0 + 0.14), dn(m2.t0 - 0.12, m2.t1 + 0.02));
      return { x: x!, y: y!, beat: 2, down, a: sstep(t, 11.0, 11.2) * (1 - sstep(t, 14.1, 14.4)) };
    }
    // D: slide to confirm
    const sl = this.slide, a1 = sl.at[0]!, a2 = sl.at[1]!;
    if (t >= 14.2 && t < 18.0) {
      const tx = (tt: number) => sl.x(tt) + 12, ty = 896;
      let x: number, y: number;
      if (t < a1.grab) [x, y] = spl(t, [[14.2, 920, 1220], [14.34, 520, 1000], [a1.grab, sl.xmin + 12, ty]]);
      else if (t < a1.rel) { x = tx(t); y = ty; }
      else if (t < a2.grab) [x, y] = spl(t, [[a1.rel, tx(a1.rel), ty], [(a1.rel + a2.grab) / 2, 640, 1010], [a2.grab, sl.xmin + 12, ty]]);
      else if (t < a2.rel + 0.02) { x = tx(t); y = ty; }
      else [x, y] = spl(t, [[a2.rel + 0.02, tx(a2.rel), ty], [a2.rel + 0.5, 720, 1060], [18.0, 860, 1260]]);
      const down = Math.max(dn(a1.grab, a1.rel), dn(a2.grab, a2.rel));
      return { x: x!, y: y!, beat: 3, down, a: sstep(t, 14.2, 14.32) * (1 - sstep(t, 17.7, 18.0)) };
    }
    // G: the pointer comes in again, to where it was at frame 0 (the loop)
    if (t >= 29.6) {
      const [x, y] = spl(t, [[29.6, 1090, 1450], [D, 880, 1210]]);
      return { x, y, beat: 5, down: 0, a: sstep(t, 29.6, 29.85) };
    }
    return null;
  }

  // ------------------------------------------------------------------ the page: the backdrop the glass bends
  drawPage(c: C, t: number, cam: Cam) {
    const z = cam.z, D = this.D;
    const mz = 1 - 0.9 * clamp((cam.z - 1) / 1.05);       // the ticker and the link step back during the macro
    const wx0 = cam.x - 482 / z - 130, wx1 = cam.x + (W - 482) / z + 130, wy0 = cam.y - 800 / z - 130, wy1 = cam.y + (H - 800) / z + 130;
    c.save(); camT(c, cam);
    // the ruled grid drifts one cell per loop in x and y
    const gs = 120, drift = (t / D) * gs;
    c.lineWidth = 2 / z; c.strokeStyle = 'rgba(255,255,255,0.13)'; c.beginPath();
    for (let x = Math.floor((wx0 - drift) / gs) * gs + drift; x < wx1; x += gs) { c.moveTo(x, wy0); c.lineTo(x, wy1); }
    for (let y = Math.floor((wy0 - drift) / gs) * gs + drift; y < wy1; y += gs) { c.moveTo(wx0, y); c.lineTo(wx1, y); }
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.34)';
    for (let x = Math.floor((wx0 - drift) / gs) * gs + drift; x < wx1; x += gs) for (let y = Math.floor((wy0 - drift) / gs) * gs + drift; y < wy1; y += gs) {
      c.fillRect(x - 1.5 / z, y - 8 / z, 3 / z, 16 / z); c.fillRect(x - 8 / z, y - 1.5 / z, 16 / z, 3 / z);
    }
    // the ticker bands behind the button (beat A and its copy): the project's own tagline, drifting one text width per loop
    const txt = 'GLASS THAT BENDS THE PAGE · ', fam = 'Archivo-1250-900', tw = measure(txt, fam, 150);
    c.font = font(fam, 150); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    for (const bi of [0, 5]) {
      const e = this.env(bi, cam);
      if (e <= 0.01) continue;
      c.fillStyle = `rgba(255,255,255,${0.13 * e * mz})`;
      const o1 = -((t / D) * tw) % tw, o2 = -tw + ((t / D) * tw) % tw;
      for (let k = -1; k < 4; k++) { c.fillText(txt, o1 + k * tw, Y(bi) - 200); c.fillText(txt, o2 + k * tw, Y(bi) + 410); }
    }
    // under-glass content of the beats
    for (const bi of [0, 5]) { const e = this.env(bi, cam); if (e > 0.01) this.act.link(c, t, SP * bi, e * mz); }
    const e2 = this.env(2, cam); if (e2 > 0.01) { this.tabs.under(c, t, SP * 2, e2); this.tabs.figure(c, t, SP * 2, e2); }
    const e3 = this.env(3, cam); if (e3 > 0.01) { this.slide.under(c, t, SP * 3, e3); this.slideFigure(c, t, SP * 3, e3); }
    c.restore();
  }
  /** the amount above the slide track */
  slideFigure(c: C, t: number, oy: number, a: number) {
    c.save(); c.globalAlpha *= a;
    c.font = font('Archivo-1000-900', 250); c.textAlign = 'center'; c.fillStyle = '#FFFFFF'; c.fillText('$240', 482, 670 + oy);
    c.font = font('Archivo-1000-500', 44); c.fillStyle = 'rgba(255,255,255,0.78)'; c.fillText('Send payment', 482, 740 + oy);
    c.restore();
  }

  // ------------------------------------------------------------------ the glass
  shapes(t: number, cam: Cam): GlassShape[] {
    const out: GlassShape[] = [];
    const add = (list: GlassShape[], e: number) => { for (const s of list) out.push(toScreen({ ...s, alpha: (s.alpha ?? 1) * e }, cam)); };
    for (const bi of [0, 5]) { const e = this.env(bi, cam); if (e > 0.01) add(this.act.shapes(t, SP * bi), e); }
    const e1 = this.env(1, cam); if (e1 > 0.01) add(this.chips.shapes(t, SP, 1), e1);
    const e2 = this.env(2, cam); if (e2 > 0.01) add(this.tabs.shapes(t, SP * 2), e2);
    const e3 = this.env(3, cam); if (e3 > 0.01) add(this.slide.shapes(t, SP * 3), e3);
    const e4 = this.env(4, cam); if (e4 > 0.01) add(this.card.shapes(t, SP * 4, 1), e4);
    const cp = this.caps.shape(t); if (cp) out.push(cp);
    return out;
  }

  // ------------------------------------------------------------------ crisp things above the glass
  drawUi(c: C, t: number, cam: Cam) {
    c.save(); camT(c, cam);
    for (const bi of [0, 5]) { const e = this.env(bi, cam); if (e > 0.01) { c.save(); c.globalAlpha *= e; this.act.over(c, t, SP * bi); c.restore(); } }
    const e1 = this.env(1, cam);
    if (e1 > 0.01) this.chips.over(c, t, SP, e1, this.w['liquid']!.start, this.w['twenty']!.start, this.w['free']!.start, this.w['react']!.start, this.w['components']!.start, this.w['drawn']!.start);
    const e2 = this.env(2, cam); if (e2 > 0.01) this.tabs.over(c, t, SP * 2, e2);
    const e3 = this.env(3, cam); if (e3 > 0.01) this.slide.over(c, t, SP * 3, e3);
    const e4 = this.env(4, cam); if (e4 > 0.01) this.card.over(c, t, SP * 4, e4);
    c.restore();
    // the pointer keeps its size
    const p = this.pointerAt(t);
    if (p && p.a > 0.01) pointer(c, sx(cam, p.x), sy(cam, p.y + SP * p.beat), 1.35, p.down, p.a);
    // tags, captions, the subscribe card
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.tags(c, t, cam);
    this.caps.draw(c, t);
    if (t >= this.subT0 - 0.02 && t < this.subT1 + 0.5) subscribe(c, t, this.subT0, this.subT1, { x: 482, y: 1140, s: 0.95, dark: true });
  }

  tags(c: C, t: number, cam: Cam) {
    // ILLUSTRATION (top left) and the source of what is on screen (above the captions)
    const e4 = this.env(4, cam);
    const pill = (txt1: string, txt2: string, a: number, x: number, y: number) => {
      if (a <= 0.01) return;
      c.save(); c.globalAlpha = a;
      c.font = font(MONOB, 28); const w1 = measure(txt1, MONOB, 28); c.font = font(MONO, 28); const w2 = measure(txt2, MONO, 28);
      const w = w1 + w2 + 44;
      c.fillStyle = 'rgba(8,6,44,0.62)'; rr(c, x, y, w, 52, 26); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 2; rr(c, x + 1, y + 1, w - 2, 50, 25); c.stroke();
      c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      c.font = font(MONOB, 28); c.fillStyle = '#FFD6F7'; c.fillText(txt1, x + 22, y + 36);
      c.font = font(MONO, 28); c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillText(txt2, x + 22 + w1, y + 36);
      c.restore();
    };
    pill('ILLUSTRATION', ' · RECREATED FROM THE DOCS', 1 - e4, 44, 128);
    pill('SOURCE', ' · GITHUB, 18 DEC 2026', e4, 44, 128);
    const src: [number, string][] = [[0, 'docs · liquidglass.onemorethink.dev'], [1, 'README · the set: 20 components'], [2, 'docs · GlassTabs'], [3, 'docs · GlassSlideToConfirm'], [4, 'github.com/bilalgursen/liquid-glass · MIT'], [5, 'docs · liquidglass.onemorethink.dev']];
    c.font = font(MONO, 28); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    for (const [bi, s] of src) {
      const e = sstep(this.env(bi, cam), 0.55, 0.95) * (bi === 5 ? 1 - sstep(t, this.subT0 - 0.1, this.subT0 + 0.2) * (1 - sstep(t, this.subT1 + 0.1, this.subT1 + 0.4)) : 1);
      if (e <= 0.01) continue;
      c.globalAlpha = 0.9 * e; c.fillStyle = '#FFFFFF'; c.fillText(s, 482, 1350);
    }
    c.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ frame
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    const t = f.t, cam = this.camAt(t), D = this.D;
    const mood = sstep(t, this.card.tIn - 0.3, this.card.tIn + 0.6) * (1 - sstep(t, this.card.tOut, this.card.tOut + 0.9));
    const wall = this.wall.render(renderer, { ph: TAU * t / D, scroll: 150 * Math.sin(TAU * (cam.y - Y(0)) / (5 * SP)), mood });
    comp.draw(renderer, wall, this.back, { mode: 'replace', premult: false });
    const P = this.page; P.clear(); this.drawPage(P.ctx, t, cam);
    comp.draw(renderer, P.upload(), this.back);
    this.glass.frost(renderer, this.back.texture);
    comp.draw(renderer, this.back.texture, out, { mode: 'replace', premult: false });
    this.glass.draw(renderer, out, this.back.texture, this.shapes(t, cam));
    const U = this.ui; U.clear();
    this.drawUi(U.ctx, t, cam);
    comp.draw(renderer, U.upload(), out);
    // the music's drop lands on the second "Deployed": a small push and flash (the swell and the glow are in the button)
    const kick = pulse(t, this.PT.succB!, 0.09);
    return { hud: 0, bloom: 0.5, bloomThreshold: 0.8, vignette: 0.28, grain: 0.03, halation: 0.12, ca: 0.35, zoom: 1 + 0.014 * kick, flash: 0.035 * kick };
  }
}
