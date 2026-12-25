// Hacker News Short (theme `switchboard`): four toggles on a steel plate; each flip lights up the page above it (latest,
// over=200, /pool, 25 Dec). A Christmas flip teases the last switch in the first two seconds. Ends by switching everything off,
// so the last frame equals the first. Pure functions of time.
import * as THREE from 'three';
import type { Frame, PostOverrides } from '@engine/scene';
import { makeRT } from '@engine/gl';
import { clamp, ease, lerp } from '@engine/util';
import { Stage } from '@kit/_stage';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';
import { font, measure } from '@engine/type';
import * as B from '@ep/board';

type C = CanvasRenderingContext2D;
const PX = 70, PY = 370, PW = 800, PH = 712; // the panel
const SWX = [160, 370, 580, 790], SWY = 1240;
const LAMP = [B.GREEN, B.ORANGE, B.AMBER, '#ff5b5b'];
const SINE = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));
/** words that are typed exactly as written (URL paths are case-sensitive) */
const URLS = new Set(['item', 'latest', '/over?points=200,', '/pool']);

export default class HNShort extends Stage {
  private A: Record<string, number> = {};
  private chunks: CapChunk[] = [];
  private wallCv!: HTMLCanvasElement;
  private zoomCv!: HTMLCanvasElement;
  private cacheRT!: THREE.WebGLRenderTarget;
  private cacheKey = -1;
  private fast: [number, number][] = [];
  private cuts: number[] = [];

  private wd(line: number, word: string, nth = 0) {
    const k = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    const ws = this.ctx.lyrics.lines[line]!.words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9]/g, '') === k);
    if (!ws[nth]) throw new Error(`no word '${word}' in line ${line}`);
    return ws[nth]!.start;
  }

  build() {
    const L = this.ctx.lyrics.lines;
    const s = (i: number) => L[i]!.start;
    const w = (i: number, q: string) => this.wd(i, q);
    // cuts land between two frames, so a sub-sampled frame never shows both pages
    const h = (t: number) => (Math.floor(t * 30) + 0.5) / 30;
    const A = this.A, D = this.ctx.audio.duration;
    Object.assign(A, {
      switches: w(0, 'switches'), latest: w(1, 'latest'), thread: w(1, "thread's"), newest: w(1, 'newest'), jump: w(1, 'jump'),
      over: w(2, '/over?points=200'), only: w(2, 'only'), big: w(2, 'big'), stories: w(2, 'stories'), remain: w(2, 'remain'),
      good: w(3, 'Good'), posts: w(3, 'posts'), get: w(3, 'get'), missed: w(3, 'missed'), pool: w(3, '/pool'), chances: w(3, 'chances'),
      christmas: w(4, 'Christmas'), the: w(4, 'the'), top: w(4, 'top'), barW: w(4, 'bar'), turns: w(4, 'turns'), red: w(4, 'red'),
      unofficial: w(5, 'unofficial'), fourk: w(5, '4,000'), which: w(6, 'Which'),
    });
    A.s1 = h(s(1) - 0.1);
    A.flip1 = A.latest! - 0.14;
    A.s2 = h(s(2) - 0.05);
    A.flip2 = A.over! - 0.05;
    A.onlyCut = h(A.only! + 0.05);
    A.missCut = h(s(3) - 0.05);
    A.flip3 = h(A.pool! - 0.05);
    A.secondCut = h(A.chances! - 0.05);
    A.s4 = h(s(4) - 0.05);
    A.flip4 = h(A.christmas! - 0.05);
    A.s5 = h(s(5) - 0.05);
    A.starCut = h(w(5, 'with') - 0.05);
    A.s6 = h(s(6) - 0.05);
    A.off = h(D - 0.85);
    A.pre0 = 0.12; A.pre1 = h(1.7);
    this.cuts = [A.s1!, A.s2!, A.onlyCut!, A.missCut!, A.flip3!, A.secondCut!, A.s4!, A.flip4!, A.s5!, A.starCut!, A.s6!, A.off!];

    this.wallCv = B.wall(1160, 1960);
    this.zoomCv = document.createElement('canvas');
    this.zoomCv.width = 1080; this.zoomCv.height = 1920;
    this.cacheRT = makeRT(1080, 1920);
    // no caption where the same words are on screen already: line 0 (the headline), "Good posts get missed" (stamped on
    // the page) and line 6 (the question card)
    const lines = L.slice(1, 6)
      .map((l, i) => ({ ...l, words: (i === 2 ? l.words.filter((wd) => wd.start >= A.pool! - 0.01) : l.words).map((wd) => ({ ...wd, w: URLS.has(wd.w) ? wd.w : wd.w.toUpperCase() })) }));
    this.chunks = makeChunks(lines, D, { fam: B.B9, size: 60, maxW: 800, maxWords: 3, gap: 16, hold: 0.4 });

    // motion blur where things move: the flips, the url swap, the re-order, rows leaving, cards flying in, stamps and pops
    const f = (a: number, b: number): [number, number] => [a, b];
    this.fast = [f(A.pre0! - 0.02, A.pre0! + 0.3), f(A.switches! - 0.02, A.switches! + 0.6), f(A.pre1! - 0.02, A.pre1! + 0.3), f(A.flip1! - 0.05, A.flip1! + 0.4), f(A.jump! - 0.15, A.jump! + 0.55),
      f(A.flip2! - 0.05, A.flip2! + 0.4), f(A.only! - 0.17, A.only! + 0.32), f(A.onlyCut! - 0.02, A.onlyCut! + 0.75), f(A.missed! - 0.02, A.missed! + 0.22), f(A.flip3! - 0.05, A.flip3! + 0.35), f(A.pool! + 0.3, A.pool! + 0.75),
      f(A.secondCut! - 0.02, A.secondCut! + 0.45), f(A.flip4! - 0.05, A.flip4! + 0.35), f(A.turns! - 0.02, A.red! + 0.25), f(A.fourk! - 0.02, A.fourk! + 0.6), f(A.off! - 0.05, A.off! + 0.75)];
  }

  /** how far each toggle is thrown (0 off, 1 on, with a little overshoot): each new switch throws the last one back (a new
   *  page), and all four light again for the recap at the end */
  private sw(t: number): number[] {
    const A = this.A;
    const at = [A.flip1!, A.flip2!, A.flip3!, A.flip4!];
    const throwAt = (a: number) => { const k = clamp((t - a) / 0.14); return k <= 0 ? 0 : ease.outBack(k); };
    const flick = (on: number, off: number) => throwAt(on) * (1 - clamp((t - off) / 0.14));
    return at.map((a, i) => {
      let v = throwAt(a) * (i < 3 ? 1 - clamp((t - at[i + 1]!) / 0.14) : 1 - clamp((t - A.s5!) / 0.14));
      v = Math.max(v, throwAt(A.s6! + i * 0.07)) * (1 - clamp((t - A.off! - 0.06 - i * 0.12) / 0.14));
      // the hook's ripple on "switches" and the lamp run when the star figure lands
      if (i < 3) v = Math.max(v, flick(A.switches! + i * 0.06, A.switches! + 0.34 + i * 0.06));
      v = Math.max(v, flick(A.fourk! + 0.1 + i * 0.07, A.fourk! + 0.4 + i * 0.07));
      if (i === 3) v = Math.max(v, flick(A.pre0!, A.pre1!));
      return v;
    });
  }

  private seg(t: number) { return this.cuts.filter((x) => t >= x).length; }

  override bg(_f: Frame, out: THREE.WebGLRenderTarget) {
    this.ctx.renderer.setRenderTarget(out);
    this.ctx.renderer.setClearColor(0x101417, 1);
    this.ctx.renderer.clear();
  }

  override draw(c: C, f: Frame) {
    const t = f.t, A = this.A, D = this.ctx.audio.duration;
    const seg = this.seg(t);
    // a slow sway, the same at both ends so the loop is seamless; the wall is bigger than the frame and pushes in at 40 %
    // of the page's speed
    const sway = Math.sin((t / D) * Math.PI * 4);
    const wz = 1 + 0.4 * (this.push(t, seg) - 1);
    c.save(); c.translate(470, 730); c.scale(wz, wz); c.translate(-470, -730);
    c.drawImage(this.wallCv, -40 + 14 * sway, -20);
    this.spill(c, t);
    c.restore();
    this.glow(c, t, seg);
    c.save();
    this.camera(c, t, seg);
    this.headline(c, t);
    this.zoomedPage(c, t, seg);
    this.sheen(c, t);
    this.current(c, t);
    this.plate(c, t);
    c.restore();
    this.refresh(c, t);
    this.snow(c, t);
    this.captions(c, t);
  }

  /** coloured light on the wall behind every lit lamp */
  private spill(c: C, t: number) {
    this.sw(t).forEach((v, i) => {
      const a = clamp(v);
      if (a <= 0.02) return;
      const g = c.createRadialGradient(SWX[i]!, SWY - 92, 30, SWX[i]!, SWY - 92, 450);
      g.addColorStop(0, LAMP[i]!); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.globalAlpha = 0.22 * a; c.fillStyle = g; c.fillRect(SWX[i]! - 450, SWY - 542, 900, 900); c.restore();
    });
  }

  /** a light sweep across the panel as each switch lands */
  private sheen(c: C, t: number) {
    const at = [this.A.flip1!, this.A.flip2!, this.A.flip3!, this.A.flip4!].find((a) => t >= a + 0.05 && t < a + 0.45);
    if (at === undefined) return;
    const k = ease.inOutQuad((t - at - 0.05) / 0.4);
    const x = lerp(PX - 300, PX + PW + 300, k);
    const g = c.createLinearGradient(x - 150, PY, x + 150, PY + 260);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.save(); c.beginPath(); c.rect(PX, PY, PW, PH); c.clip(); c.fillStyle = g; c.fillRect(PX, PY, PW, PH); c.restore();
  }

  /** snow around the panel, never over the page's text */
  private snow(c: C, t: number) {
    const a = clamp((t - this.A.flip4!) / 0.3) * clamp((this.A.s5! - t) / 0.15);
    if (a <= 0) return;
    c.save(); c.beginPath(); c.rect(0, 0, 1080, 1920); c.roundRect(PX - 20, PY - 20, PW + 40, PH + 40, 38); c.clip('evenodd');
    B.snow(c, t, a, 1080, 1920);
    c.restore();
  }

  /** a sweep down the frame in the switch's lamp colour as its page changes: the newest comment jumping, the small stories
   *  leaving */
  private refresh(c: C, t: number) {
    for (const [at, rgb] of [[this.A.jump! - 0.15, '63,203,107'], [this.A.only! - 0.15, '255,122,26']] as const) {
      const k = (t - at) / 0.45;
      if (k <= 0 || k >= 1) continue;
      const y = lerp(-380, 2300, ease.inOutQuad(k));
      const g = c.createLinearGradient(0, y - 380, 0, y + 380);
      g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.5, `rgba(${rgb},0.45)`); g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g; c.fillRect(0, y - 380, 1080, 760);
    }
  }

  /** the slow push of the current page (pages that continue over a cut keep pushing) */
  private push(t: number, seg: number) {
    const D = this.ctx.audio.duration;
    const same = seg === 3 || seg === 10 ? seg - 1 : seg; // 2-3 and 9-10 are one page each
    const start = same === 0 ? 0 : this.cuts[same - 1]!;
    const last = seg === 2 || seg === 9 ? seg + 1 : seg;
    const end = last >= this.cuts.length ? D : this.cuts[last]!;
    if (seg > 0 && seg < this.cuts.length) return 1 + 0.045 * SINE((t - start) / Math.max(0.5, end - start));
    if (seg === 0) return 1 + 0.03 * SINE(t / Math.max(0.5, end)) * clamp((end - t) / 0.2);
    return 1;
  }

  /** a slow push inside each page and a punch toward the switch as it is thrown */
  private camera(c: C, t: number, seg: number) {
    const A = this.A;
    const about = (x: number, y: number, z: number) => { c.translate(x, y); c.scale(z, z); c.translate(-x, -y); };
    about(470, 730, this.push(t, seg));
    [A.flip1!, A.flip2!, A.flip3!, A.flip4!].forEach((a) => {
      const k = (t - a + 0.04) / 0.36;
      if (k > 0 && k < 1) about(470, SWY, 1 + 0.06 * Math.sin(Math.PI * k));
    });
  }

  /** the page, zoomed inside its frame onto the jumping comment */
  private zoomedPage(c: C, t: number, seg: number) {
    const A = this.A;
    const jk = (t - A.jump! + 0.05) / 0.45;
    // a small punch: more than 1.06 pushes the bar text out of the frame
    const z = seg === 1 && jk > 0 && jk < 1 ? 1 + 0.06 * Math.sin(Math.PI * jk) : 1;
    if (z === 1) { this.page(c, t, seg); return; }
    const ay = PY + PH / 2;
    // the page is painted off-screen first: a glow shadow under a scaled clip blanks the frame in headless Chrome
    const zc = this.zoomCv.getContext('2d')!;
    zc.clearRect(0, 0, 1080, 1920);
    this.page(zc, t, seg);
    B.panel(c, PX, PY, PW, PH, B.CREAM);
    c.save();
    c.beginPath(); c.roundRect(PX, PY, PW, PH, 22); c.clip();
    c.translate(470, ay); c.scale(z, z); c.translate(-470, -ay);
    c.drawImage(this.zoomCv, 0, 0);
    c.restore();
  }

  /** a red glow behind the panel on Christmas */
  private glow(c: C, t: number, seg: number) {
    if (seg !== 8) return;
    const g = c.createRadialGradient(470, 730, 200, 470, 730, 900);
    g.addColorStop(0, 'rgba(204,16,16,0.55)'); g.addColorStop(1, 'rgba(204,16,16,0)');
    c.fillStyle = g; c.fillRect(0, 0, 1080, 1920);
  }

  private headline(c: C, t: number) {
    const A = this.A;
    // big on the first and last pages, small while the switches run (sizes tween); line 2 lights letter by letter
    const big = t < A.s1! ? 1 : t < A.off! ? 1 - SINE((t - A.s1!) / 0.3) : SINE((t - A.off!) / 0.3);
    const words = (idx: string[], y: number, size: number, col: (i: number) => string, alpha: (i: number) => number) => {
      const s = idx.join(' ');
      const total = measure(s, B.B9, size);
      let x = 470 - total / 2;
      let n = 0;
      for (const ch of s) {
        const wch = measure(ch, B.B9, size);
        if (ch !== ' ') { c.save(); c.globalAlpha = alpha(n); B.txt(c, ch, x, y, size, B.B9, col(n)); c.restore(); n++; }
        x += wch;
      }
    };
    words(['HACKER', 'NEWS', 'HAS'], lerp(188, 200, big), lerp(50, 72, big), () => B.CREAM, () => 1);
    // lit from frame 0, with a cream flash running along the letters; it dims again at the end so the loop joins
    const flash = (i: number) => { const k = (t - 0.05 - i * 0.025) / 0.12; return k > 0 && k < 1; };
    words(['HIDDEN', 'SWITCHES'], lerp(252, 292, big), lerp(58, 80, big), (i) => (flash(i) ? B.CREAM : B.AMBER), () => {
      const off = clamp((t - A.off! - 0.3) / 0.3);
      return lerp(1, 0.92, off) * lerp(0.92, 1, clamp(t / 0.3));
    });
  }

  // ---------------------------------------------------------------- pages
  private ill(c: C, col: string) { B.txt(c, 'ILLUSTRATION', PX + PW - 22, PY + PH - 20, 28, B.B7, col, 'right', 2); }

  /** an unpowered page: a light shade until its switch is thrown, then lit from the bottom up with a soft edge */
  private dim(c: C, t: number, flip: number) {
    const k = clamp((t - flip) / 0.18);
    if (k >= 1) return;
    const wipe = PY + PH - (PH - 92) * ease.outCubic(k);
    if (wipe > PY + 92) { c.fillStyle = 'rgba(12,16,19,0.18)'; c.fillRect(PX, PY + 92, PW, wipe - PY - 92); }
    if (k > 0) {
      const g = c.createLinearGradient(0, wipe - 30, 0, wipe + 30);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(PX, Math.max(PY + 92, wipe - 30), PW, 60);
    }
  }

  private front(c: C, t: number, red: boolean, hl = -10, o: { rows?: number; ranks?: number; wipe?: number } = {}) {
    B.panel(c, PX, PY, PW, PH, red ? '#FFF7EA' : B.CREAM);
    B.bar(c, PX, PY, PW, red ? B.XRED : B.HNBAR);
    if (o.wipe) { c.save(); c.beginPath(); c.rect(PX, PY, PW * o.wipe, 92); c.clip(); B.bar(c, PX, PY, PW, B.XRED); c.restore(); }
    // the Christmas page keeps room for its date pill
    const rows = o.rows ?? (red ? 4 : 5), ranks = o.ranks ?? (red ? rows : 0);
    B.ROWS.slice(0, rows).forEach((r, i) => {
      const a = clamp(1 - Math.abs(hl - i - 0.5));
      if (a > 0) { c.save(); c.globalAlpha = 0.75 * a; B.box(c, PX + 18, PY + 108 + i * 116, PW - 36, 108, 16, '#FFD9A8'); c.restore(); }
      B.row(c, r, PX, PY + 108 + i * 116, PW, 108, i + 1, { rankCol: i < ranks ? (i % 2 === 0 ? B.RR : B.RG) : undefined });
    });
    this.ill(c, B.PAGEGREY);
  }

  private page(c: C, t: number, seg: number) {
    const A = this.A;
    if (seg === 0) {
      // the everyday front page, with a two-second Christmas teaser from the fourth switch
      const pre = t >= A.pre0! && t < A.pre1!;
      this.front(c, t, pre, t >= A.pre1! + 0.1 ? (t - A.pre1! - 0.1) / 0.12 : -10);
      if (pre) B.pill(c, 'EVERY 25 DEC (UTC)', PX + PW / 2, PY + PH - 72, 44, B.XRED, '#FFE9B0', 1, ease.outBack(clamp((t - A.pre0!) / 0.25)));
    } else if (seg === 12) {
      this.front(c, t, false);
    } else if (seg === 1) {
      // switch 1: a thread; the address changes and the newest comment jumps to the top
      B.panel(c, PX, PY, PW, PH, B.CREAM);
      B.bar(c, PX, PY, PW, B.HNBAR, t >= A.jump! + 0.25 ? '' : 'thread');
      // the thread's number is typed in as the voice says it (a placeholder, not a real thread)
      const typed = '<thread>', n = Math.floor(clamp((t - A.thread!) / (0.07 * typed.length)) * typed.length);
      const tail = n > 0 ? '?id=' + typed.slice(0, n) + (n < typed.length ? '|' : '') : '?id=…';
      B.address(c, PX, PY + 108, PW, 'item' + tail, 'latest' + tail, ease.inOutQuad(clamp((t - A.flip1! - 0.05) / 0.22)));
      const k = ease.inOutCubic(clamp((t - A.jump! + 0.08) / 0.45));
      const glow = clamp((t - A.latest! - 0.2) / 0.3);
      const pk = clamp((t - A.newest!) / 0.3);
      B.comments(c, PX, PY + 262, PW, k, glow, Math.sin(Math.PI * pk));
      this.dim(c, t, A.flip1!);
      B.pill(c, 'NEWEST FIRST', PX + PW - 200, PY + 46, 36, B.GREEN, '#05210f', clamp((t - A.jump! - 0.25) / 0.12), ease.outBack(clamp((t - A.jump! - 0.25) / 0.3)));
      this.ill(c, B.PAGEGREY);
    } else if (seg === 2) {
      // switch 2: every story with its points; a threshold line sweeps down
      B.panel(c, PX, PY, PW, PH, B.CREAM);
      B.bar(c, PX, PY, PW, B.HNBAR, '');
      B.address(c, PX, PY + 108, PW, 'over?points=200', 'over?points=200', 1);
      const y0 = PY + 256, pitch = 84;
      B.ROWS.forEach((r, i) => B.row(c, r, PX, y0 + i * pitch, PW, 82, i + 1, { points: true }));
      const k = ease.inOutQuad(clamp((t - A.flip2! - 0.2) / 1.5));
      const ly = lerp(y0 - 4, y0 + 5 * pitch - 8, k), la = 1 - clamp((t - A.flip2! - 1.7) / 0.25);
      if (t >= A.flip2!) {
        B.ROWS.forEach((r, i) => {
          const rowMid = y0 + i * pitch + 38;
          if (rowMid < ly && r.pts < 200) {
            const u = ease.outCubic(clamp((ly - rowMid) / 60));
            c.strokeStyle = '#e0442a'; c.lineWidth = 8; c.beginPath(); c.moveTo(PX + 40, rowMid); c.lineTo(PX + 40 + (PW - 190) * u, rowMid); c.stroke();
          }
        });
        if (la > 0) { c.save(); c.globalAlpha = la; c.fillStyle = B.ORANGE; c.fillRect(PX, ly - 4, PW, 8); c.restore(); }
      }
      this.dim(c, t, A.flip2!);
      this.ill(c, B.PAGEGREY);
    } else if (seg === 3 || seg === 4) {
      // only the big stories stay; then the question about the ones that got missed
      B.panel(c, PX, PY, PW, PH, B.CREAM);
      B.bar(c, PX, PY, PW, B.HNBAR, '');
      B.address(c, PX, PY + 108, PW, 'over?points=200', 'over?points=200', 1);
      const y0 = PY + 256, pitch = 84, big = [0, 2, 3];
      const fly = seg === 3 ? clamp((t - A.onlyCut!) / 0.3) : 1;
      c.save(); c.beginPath(); c.rect(PX, PY + 250, PW, PH - 250); c.clip();
      B.ROWS.forEach((r, i) => {
        if (big.includes(i)) return;
        const k = ease.inQuad(fly);
        if (k < 1) { c.save(); c.translate(-340 * k, 0); B.row(c, r, PX, y0 + i * pitch, PW, 82, i + 1, { a: 1 - k, points: true }); c.restore(); }
      });
      const m = seg === 3 ? ease.inOutQuad(clamp((t - A.onlyCut! - 0.22) / 0.45)) : 1;
      // each big score pulses on "big", "stories", "remain"
      const beats = [A.big!, A.stories!, A.remain!];
      big.forEach((i, n) => {
        const yy = lerp(y0 + i * pitch, y0 + 10 + n * 128, m);
        B.box(c, PX + 24, yy + 2, PW - 48, lerp(78, 116, m), 18, '#FFF1C2');
        const pk = clamp((t - beats[n]!) / 0.35);
        B.row(c, B.ROWS[i]!, PX, yy + 6 + 14 * m, PW, 82, n + 1, { points: true, pop: 0.45 * Math.sin(Math.PI * pk) });
      });
      c.restore();
      if (seg === 4) {
        // the words land as they are spoken (no caption repeats them); MISSED is stamped
        c.fillStyle = 'rgba(12,16,19,0.78)'; B.box(c, PX, PY, PW, PH, 22); c.fill();
        const size = 112, gap = 34, cx = PX + PW / 2;
        const word = (s: string, x: number, y: number, col: string, at: number, stamp = false) => {
          const k = clamp((t - at + 0.03) / 0.18);
          if (k <= 0) return;
          const sc = stamp ? 1.5 - 0.5 * ease.outCubic(k) : ease.outBack(k);
          c.save(); c.translate(x, y - size * 0.35); c.rotate(stamp ? -0.07 : 0); c.scale(sc, sc);
          B.txt(c, s, 0, size * 0.35, size, B.B9, col, 'center');
          c.restore();
        };
        const pair = (a: string, b: string, y: number, ca: string, cb: string, ta: number, tb: number, stampB: boolean) => {
          const wa = measure(a, B.B9, size), wb = measure(b, B.B9, size), x0 = cx - (wa + gap + wb) / 2;
          word(a, x0 + wa / 2, y, ca, ta);
          word(b, x0 + wa + gap + wb / 2, y, cb, tb, stampB);
        };
        pair('GOOD', 'POSTS', PY + 330, B.CREAM, B.CREAM, A.good!, A.posts!, false);
        pair('GET', 'MISSED', PY + 470, B.AMBER, '#ff6a4d', A.get!, A.missed!, true);
      }
      this.ill(c, seg === 4 ? '#d8d0bd' : B.PAGEGREY);
    } else if (seg === 5) {
      // switch 3: the second-chance pool
      B.panel(c, PX, PY, PW, PH, B.CREAM);
      B.bar(c, PX, PY, PW, B.HNBAR, 'pool');
      B.txt(c, '/pool', PX + 34, PY + 176, 68, B.MONO, '#8a4b00');
      B.txt(c, 'second chances', PX + PW - 34, PY + 172, 40, B.B7, B.PAGEINK, 'right');
      ['A typeface made of bridges', 'A very small compiler', 'The map that lied', 'How I tune a piano'].forEach((n, i) => {
        const yy = PY + 206 + i * 112;
        const lift = i === 1 ? ease.inOutQuad(clamp((t - A.pool! - 0.35) / 0.35)) : 0;
        c.save(); c.translate(36 * lift, -14 * lift);
        if (lift > 0) { c.shadowColor = 'rgba(90,50,0,0.4)'; c.shadowBlur = 30 * lift; c.shadowOffsetY = 12 * lift; }
        B.box(c, PX + 30, yy, PW - 60, 98, 18, i === 1 ? '#FFE9A8' : '#FFFFFF', i === 1 ? '#e8a200' : '#e0dbcd', 4);
        c.shadowColor = 'transparent';
        B.txt(c, n, PX + 62, yy + 48, 40, B.B7, B.PAGEINK);
        B.txt(c, `${9 + 3 * i} points, ${i + 2} days ago`, PX + 64, yy + 82, 28, B.B3, B.PAGEGREY);
        c.restore();
      });
      this.ill(c, B.PAGEGREY);
    } else if (seg === 6) {
      // ...and it lands back on the front page
      B.panel(c, PX, PY, PW, PH, B.CREAM);
      B.bar(c, PX, PY, PW, B.HNBAR);
      // back to the unfiltered list, plus the second-chance story
      [0, 1, 2].forEach((i, n) => B.row(c, B.ROWS[i]!, PX, PY + 112 + n * 118, PW, 108, n + 1));
      const k = ease.outCubic(clamp((t - A.secondCut!) / 0.3));
      const xx = lerp(260, 0, k), yy = PY + 112 + 3 * 118;
      c.save(); c.globalAlpha = k;
      c.save(); c.shadowColor = 'rgba(60,30,0,0.4)'; c.shadowBlur = 30; c.shadowOffsetY = 14;
      B.box(c, PX + 20 + xx, yy, PW - 40, 120, 18, '#FFE9A8'); c.restore();
      B.row(c, { t: 'A very small compiler', pts: 12, com: 2, by: 'halfbyte_k7' }, PX + xx, yy + 6, PW, 108, 4);
      c.restore();
      B.pill(c, 'SECOND CHANCE', PX + PW / 2, yy + 168, 44, B.INK, B.AMBER, clamp((t - A.secondCut! - 0.12) / 0.12), ease.outBack(clamp((t - A.secondCut! - 0.12) / 0.3)));
      this.ill(c, B.PAGEGREY);
    } else if (seg === 7) {
      this.front(c, t, false);
    } else if (seg === 8) {
      // switch 4: Christmas Day (UTC). The date first; the ranks turn red and green one by one; the bar wipes red exactly as
      // the voice says it turns red
      const ranks = [A.the!, A.top!, A.barW!, A.turns! - 0.2].filter((x) => t >= x).length;
      const wipe = ease.inOutQuad(clamp((t - A.turns!) / Math.max(0.2, A.red! - A.turns!)));
      this.front(c, t, false, -10, { rows: 4, ranks, wipe });
      const ring = clamp((t - A.red!) / 0.6);
      if (ring > 0 && ring < 1) {
        c.save(); c.globalAlpha = 1 - ring;
        B.box(c, PX + 6 + 4 * ring, PY + 6 + 4 * ring, PW - 12 - 8 * ring, 80 - 8 * ring, [18, 18, 8, 8], undefined, '#FFE9B0', 14 - 10 * ring);
        c.restore();
      }
      B.pill(c, '25 DEC (UTC)', PX + PW / 2, PY + PH - 96, 54, B.XRED, '#FFE9B0', 1, ease.outBack(clamp((t - A.flip4!) / 0.3)));
    } else if (seg === 9 || seg === 10) {
      // where it comes from: the list (licence and stars)
      const lit = seg === 10;
      B.panel(c, PX, PY, PW, PH, lit ? B.CREAM : '#151c20');
      const ink = lit ? '#1b1340' : B.CREAM, sub = lit ? '#55525c' : B.ASH;
      B.bookIcon(c, PX + 48, PY + 50, sub, lit ? B.XRED : B.AMBER);
      B.txt(c, 'minimaxir /', PX + 148, PY + 112, 44, B.B3, sub);
      B.txt(c, 'hacker-news-', PX + 48, PY + 224, 74, B.B9, ink);
      B.txt(c, 'undocumented', PX + 48, PY + 306, 74, B.B9, ink);
      B.txt(c, 'Undocumented features and', PX + 50, PY + 376, 40, B.B5, sub);
      B.txt(c, 'behaviors, by Max Woolf', PX + 50, PY + 426, 40, B.B5, sub);
      B.pill(c, 'MIT LICENSE', PX + 210, PY + 502, 34, lit ? '#2f2356' : B.AMBER, lit ? '#ffffff' : '#2a1708');
      const u = clamp((t - A.unofficial!) / 0.12);
      B.pill(c, 'UNOFFICIAL', PX + 570, PY + 502, 34, '#ff5b3a', '#2a0b05', u, 1.6 - 0.6 * ease.outCubic(u));
      if (lit) {
        if (t >= A.fourk! - 0.04) {
          // the figure slams in as it is said (never an in-between count)
          const s = 1 + 0.3 * (1 - ease.outBack(clamp((t - A.fourk! + 0.04) / 0.25)));
          c.save(); c.translate(PX + PW / 2, PY + 612); c.scale(s, s); c.translate(-(PX + PW / 2), -(PY + 612));
          B.star(c, PX + 104, PY + 612, 46, '#E8A200');
          B.txt(c, '4,173', PX + 166, PY + 646, 96, B.B9, ink);
          B.txt(c, 'stars, 25 Dec', PX + 186 + measure('4,173', B.B9, 96), PY + 640, 40, B.B5, sub);
          c.restore();
        }
      } else {
        B.txt(c, 'github.com/minimaxir/', PX + 50, PY + 596, 40, B.MONO5, B.AMBER);
        B.txt(c, 'hacker-news-undocumented', PX + 50, PY + 650, 40, B.MONO5, B.AMBER);
      }
      this.ill(c, sub);
    } else if (seg === 11) {
      // the question, and the four outcomes lighting one by one (no caption: the card says it)
      B.panel(c, PX, PY, PW, PH, B.AMBER);
      B.txt(c, 'RULES CAN CHANGE.', PX + PW / 2, PY + 88, 68, B.B9, '#2a1708', 'center');
      c.fillStyle = '#2a1708'; c.fillRect(PX + 90, PY + 118, PW - 180, 6);
      const qk = ease.outBack(clamp((t - A.which! + 0.05) / 0.25));
      if (qk > 0.01) {
        c.save(); c.translate(PX + PW / 2, PY + 246); c.scale(qk, qk);
        B.txt(c, 'WHICH SWITCH WAS', 0, -38, 66, B.B9, '#5a1d00', 'center');
        B.txt(c, 'NEW TO YOU?', 0, 38, 66, B.B9, '#5a1d00', 'center');
        c.restore();
      }
      ['latest?id=', 'over?points=', '/pool', '25 DEC'].forEach((s, i) => {
        const x = PX + 36 + (i % 2) * 372, y = PY + 326 + Math.floor(i / 2) * 146;
        const lit = clamp((t - A.which! + 0.05 - i * 0.22) / 0.15);
        B.box(c, x, y, 356, 130, 24, lit > 0 ? '#2a1708' : '#f2b53a', '#2a1708', 5);
        c.fillStyle = lit > 0 ? LAMP[i]! : '#8a5a10'; c.beginPath(); c.arc(x + 46, y + 65, 16 + 6 * lit, 0, Math.PI * 2); c.fill();
        B.txt(c, s, x + 82, y + 78, i < 2 ? 34 : 46, i < 3 ? B.MONO : B.B9, lit > 0 ? B.CREAM : '#2a1708');
      });
      B.txt(c, 'from an unofficial list on GitHub', PX + PW / 2, PY + PH - 56, 30, B.B7, '#5a3a10', 'center');
      B.txt(c, 'not affiliated with Hacker News or Y Combinator', PX + PW / 2, PY + PH - 18, 28, B.B7, '#5a3a10', 'center');
    }
  }

  /** a thrown switch powers its page: a thick cable from the lamp and the panel bezel glowing in the lamp's colour */
  private current(c: C, t: number) {
    const A = this.A, on = this.sw(t);
    const at = [A.flip1!, A.flip2!, A.flip3!, A.flip4!];
    // only while one switch is on by itself (the recap lights all four, the hook ripples)
    const i = on.filter((v) => v > 0.5).length === 1 ? on.findIndex((v) => v > 0.5) : -1;
    if (i < 0) return;
    const flash = t >= at[i]! ? Math.pow(0.5, (t - at[i]!) / 0.12) : 0;
    const a = clamp((on[i]! - 0.5) * 2);
    c.save(); c.globalAlpha = a * (0.75 + 0.25 * flash);
    c.strokeStyle = LAMP[i]!; c.lineCap = 'round'; c.shadowColor = LAMP[i]!; c.shadowBlur = 30 + 30 * flash;
    c.lineWidth = 10; c.beginPath(); c.roundRect(PX - 14, PY - 14, PW + 28, PH + 28, 34); c.stroke();
    c.lineWidth = 18; c.beginPath(); c.moveTo(SWX[i]!, SWY - 100); c.lineTo(SWX[i]!, PY + PH + 14); c.stroke();
    c.restore();
  }

  /** the steel plate with the four toggles; it kicks a little as each one is thrown */
  private plate(c: C, t: number) {
    const A = this.A;
    const kick = [A.pre0!, A.flip1!, A.flip2!, A.flip3!, A.flip4!].reduce((s, a) => s + (t >= a ? 8 * Math.pow(0.5, (t - a) / 0.05) : 0), 0);
    const x = 56, y = 1118, w = 828, h = 254;
    c.save(); c.translate(0, kick);
    c.save(); c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 40; c.shadowOffsetY = 20;
    B.box(c, x, y, w, h, 30, '#38454d'); c.restore();
    const g = c.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#5d6e77'); g.addColorStop(0.5, '#3a474f'); g.addColorStop(1, '#232c31');
    B.box(c, x, y, w, h, 30); c.fillStyle = g; c.fill();
    c.globalAlpha = 0.12; c.strokeStyle = '#ffffff'; c.lineWidth = 1;
    for (let i = 0; i < 40; i++) { c.beginPath(); c.moveTo(x + 14, y + 8 + i * 6.3); c.lineTo(x + w - 14, y + 8 + i * 6.3); c.stroke(); }
    c.globalAlpha = 1;
    const on = this.sw(t);
    const lab = ['latest', 'over=200', '/pool', '25 DEC'];
    SWX.forEach((sx, i) => B.toggle(c, sx, SWY, on[i]!, lab[i]!, LAMP[i]!));
    c.restore();
  }

  private captions(c: C, t: number) {
    drawCaps(c, this.chunks, t, {
      cx: 470, y: 1474, rise: 14,
      before: (ctx, b) => {
        ctx.save(); ctx.globalAlpha = 0.9 * b.a; ctx.fillStyle = '#0b0f11';
        ctx.beginPath(); ctx.roundRect(b.x - 26, b.y - b.size * 1.02, b.w + 52, b.size * 1.42, b.size * 0.3); ctx.fill(); ctx.restore();
      },
      word: (ctx, d) => {
        ctx.save(); ctx.globalAlpha = d.a * (d.state === 'future' ? 0.55 : 1);
        const url = URLS.has(d.s);
        const fam = url ? B.MONO : B.B9;
        const size = url ? Math.min(d.size, (d.size * d.w) / Math.max(1, measure(d.s, B.MONO, d.size))) : d.size;
        const x = url ? d.x + (d.w - measure(d.s, fam, size)) / 2 : d.x;
        ctx.font = font(fam, size); ctx.textBaseline = 'alphabetic';
        if (d.state === 'on') {
          ctx.fillStyle = B.AMBER;
          ctx.beginPath(); ctx.roundRect(d.x - 10, d.y - d.size * 0.88, d.w + 20, d.size * 1.14, 12); ctx.fill();
          ctx.fillStyle = '#1a1204';
        } else ctx.fillStyle = B.CREAM;
        ctx.fillText(d.s, x, d.y);
        ctx.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, A = this.A;
    const hit = (at: number, amp: number, hl = 0.08) => (t >= at ? amp * Math.pow(0.5, (t - at) / hl) : 0);
    const zoom = 1 + this.cuts.slice(0, -1).reduce((z, c) => z + hit(c, 0.014), 0) + hit(A.pre0!, 0.016) + hit(A.red!, 0.016);
    return { bloom: 0.14, bloomThreshold: 0.96, vignette: 0.18, grain: 0.01, halation: 0.03, ca: 0.1, zoom };
  }

  /** calm frames: one sharp render per frame, reused for every sub-sample */
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    if (this.fast.some(([a, b]) => f.t >= a && f.t < b)) return super.render(f, out);
    const key = Math.round(f.t * 30), g = { ...f, t: key / 30 };
    if (this.cacheKey !== key) { super.render(g, this.cacheRT); this.cacheKey = key; }
    this.ctx.comp.draw(this.ctx.renderer, this.cacheRT.texture, out, { mode: 'replace', premult: false });
    return { hud: 0, ...this.post(g) };
  }
}
