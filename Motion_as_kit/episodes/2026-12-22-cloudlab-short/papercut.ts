// The Cloud Lab Short's look (theme `papercut`): ONE cloud cut from paper, in layers, with real parallax.
// The sheets are made offline by papergen.py from the project's own seed-18 cumulus density volume (8 contour sheets of the column mass,
// baked per look = a white-paper look + the seven lighting rigs of engine/library.mjs) and served as data/cut/*.png|jpg; this file draws them:
// sky, sun / moon, far hills, the eight sheets back to front, near hills. A look change is an iris of the new look that grows from its sun.
// Everything is a pure function of time; the camera is periodic in the clip length so the last frame is the first frame (the Short loops).
import { W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, springStep, TAU } from '@engine/util';
import { Stage, CpuLayer } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { rr, rgb, mix, ob, pr, punch } from '@kit/_ui';

export { clamp, ease, hash, lerp, springStep, TAU, rr, rgb, mix, ob, pr, punch, font, measure, F };
export type C = CanvasRenderingContext2D;
/** a decoded picture held in a CPU-backed canvas, so drawing it onto the plate's CPU layer needs no GPU readback */
export type Img = HTMLCanvasElement;
async function createImg(blob: Blob): Promise<Img> {
  const b = await createImageBitmap(blob);
  const cv = document.createElement('canvas');
  cv.width = b.width; cv.height = b.height;
  cv.getContext('2d', { willReadFrequently: true })!.drawImage(b, 0, 0);
  b.close();
  return cv;
}

export const INK = '#14213D', INK2 = '#1F3260', GRAPH = '#4F6BA8', ASH = '#9DB4E0', BONE = '#F7F3EA', GOLD = '#FCA311', EMBER = '#FFD27A', ROSE = '#E5446D', ICE = '#7BDFF2';
export const HEAD = F.archivo(87.5, 900), HEADW = F.archivo(100, 900), BODY = F.archivo(100, 700), MONO = F.mono(500), MONOB = F.mono(700);
export const CX = W / 2, CY = H / 2;
/** the safe box of a phone: x 40..925, y 120..1480; captions are centred on the middle of it */
export const SAFE_CX = 482;

// ------------------------------------------------------------------ assets
export interface Look {
  title: string; bearing: number; elev: number; halo: number; sun_xy?: [number, number];
  sky: string[]; below: string; horizon_y: number; lit: string; mid: string; shade: string; rimc: string; shadow: string;
  hills: string[]; sun: string; glow: string; accent: string; light: [number, number];
}
export interface LooksJson { order: string[]; N: number; sheet: { ox: number; oy: number; w: number; h: number; sil_w: number; sil_h: number }; skym: number; hill_y: number[]; looks: Record<string, Look> }
export interface Outline { loops: { len: number; pts: [number, number][] }[] }
export interface Assets {
  J: LooksJson; outline: Outline;
  sky: Record<string, Img>; hills: Record<string, Img[]>; sheets: Record<string, Img[]>;
  fam: Img[]; famMeta: { name: string; w: number; h: number }[];
  /** the project's own offline renders of its eight cloud families (seed 18), in the order of fam.json, for the eight small prints */
  famReal: Img[];
  /** the project's own offline renders of the same seed in the seven lights (by look name), for the "real thing" print */
  real: Record<string, Img>;
}
const bmp = async (src: string) => { const r = await fetch(src); if (!r.ok) throw new Error(`missing ${src}`); return createImg(await r.blob()); };

export async function loadAssets(): Promise<Assets> {
  const J: LooksJson = await (await fetch('data/looks.json')).json();
  const outline: Outline = await (await fetch('data/outline.json')).json();
  const sky: Assets['sky'] = {}, hills: Assets['hills'] = {}, sheets: Assets['sheets'] = {};
  const jobs: Promise<void>[] = [];
  for (const nm of J.order) {
    hills[nm] = []; sheets[nm] = [];
    jobs.push(bmp(`data/cut/sky_${nm}.jpg`).then((b) => { sky[nm] = b; }));
    for (let w = 0; w < 2; w++) jobs.push(bmp(`data/cut/hills${w}_${nm}.png`).then((b) => { hills[nm]![w] = b; }));
    for (let k = 0; k < J.N; k++) jobs.push(bmp(`data/cut/cloud_${nm}_${k}.png`).then((b) => { sheets[nm]![k] = b; }));
  }
  const fam: Img[] = []; let famMeta: Assets['famMeta'] = [];
  const fr = await fetch('data/cut/fam.json');
  if (fr.ok && (fr.headers.get('content-type') ?? '').includes('json')) {
    famMeta = await fr.json();
    famMeta.forEach((m, i) => jobs.push(bmp(`data/cut/fam_${i}.png`).then((b) => { fam[i] = b; })));
  }
  const famReal: Img[] = [];
  for (let i = 0; i < 8; i++) jobs.push(bmp(`data/cut/famreal_${i}.jpg`).then((b) => { famReal[i] = b; }).catch(() => undefined));
  const real: Assets['real'] = {};
  for (const nm of J.order.filter((n) => n !== 'neutral')) jobs.push(bmp(`data/cut/real_${nm}.jpg`).then((b) => { real[nm] = b; }).catch(() => undefined));
  await Promise.all(jobs);
  return { J, outline, sky, hills, sheets, fam, famMeta, famReal, real };
}

// ------------------------------------------------------------------ camera and layers
export interface Cam { x: number; y: number; z: number }
/** where a point of the frame lands for a layer with parallax p (px per px of camera) and dolly q (share of the zoom) */
export function warp(x: number, y: number, p: number, q: number, cam: Cam): [number, number] {
  const s = 1 + cam.z * q;
  return [CX + (x - CX) * s - cam.x * p, CY + (y - CY) * s - cam.y * p];
}
function place(c: C, b: Img, x: number, y: number, p: number, q: number, cam: Cam) {
  const s = 1 + cam.z * q;
  c.drawImage(b, CX + (x - CX) * s - cam.x * p, CY + (y - CY) * s - cam.y * p, b.width * s, b.height * s);
}
/** like place, with the picture stretched about the centre by sx (the near hills get more margin for the camera to travel) */
function placeX(c: C, b: Img, x: number, y: number, p: number, q: number, cam: Cam, sx: number) {
  const s = 1 + cam.z * q;
  c.drawImage(b, CX + (x - CX) * s * sx - cam.x * p, CY + (y - CY) * s - cam.y * p, b.width * s * sx, b.height * s);
}
const bump = (u: number) => (u <= 0 || u >= 1 ? 0 : Math.pow(Math.sin(Math.PI * u), 2));

export interface LookStep { t: number; look: string; dur: number; cx: number; cy: number; mode?: 'grow' | 'shrink' }

export abstract class PaperStage extends Stage {
  A!: Assets;
  tmp = new CpuLayer();
  chunks: CapChunk[] = [];
  capPlan: number[][] = [];
  steps: LookStep[] = [];
  /** [time, strength] of the beat kicks: each is a short dolly toward the lens (the layers move by different amounts, so the paper "pops") */
  kicks: [number, number][] = [];
  /** the opening: the layers sit far apart and fanned out (the poster frame) and slam together on the first beat */
  openG(t: number) { return 1 - ease.inOutCubic(clamp((t - 0.08) / 0.64)); }
  /** the ending: they part again over the last second, so the last frame is the first frame (the Short loops) */
  endG(t: number) { return ease.inOutCubic(clamp((t - (this.ctx.end - 1.25)) / 1.1)); }
  /** 1 at t = 0 and at t = the end, 0 in between (apart from the opening and ending moves) */
  gAt(t: number) { return Math.max(this.openG(t), this.endG(t)); }
  /** the sheets sit far apart in depth at the loop point and gather into the cloud on the first beat (and part again at the end) */
  spread(t: number) { return 1 + 2.0 * this.gAt(t); }

  override async init() {
    this.A = await loadAssets();
    this.fibrePat = this.makeFibre();
    this.build();
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: HEAD, size: 66, maxW: 835, maxWords: 4, upper: true, plan: this.capPlan, gap: 30 });
    const lc = this.chunks[this.chunks.length - 1];
    if (lc) lc.end = Math.min(lc.end, lc.words[lc.words.length - 1]!.end + 0.55);        // the last caption is gone before the loop point
    // the hook's own words are a little larger than the rest
    for (const ch of this.chunks) {
      if (ch.words[0]!.line !== 0) continue;
      const k = Math.min(1.2, 830 / ch.width);
      ch.xs = ch.xs.map((v) => v * k); ch.ws = ch.ws.map((v) => v * k); ch.width *= k; ch.size *= k;
    }
  }

  /** a tile of paper fibre (specks and short streaks), laid over the cards so they are made of the same stuff as the sheets */
  fibrePat: CanvasPattern | null = null;
  makeFibre() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 192;
    const g = cv.getContext('2d')!;
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(110,92,64,${0.05 + 0.13 * hash(i, 3, 71)})`; g.fillRect(hash(i, 1, 71) * 192, hash(i, 2, 71) * 192, 1 + hash(i, 4, 71) * 1.6, 1 + hash(i, 5, 71) * 1.6); }
    g.lineCap = 'round';
    for (let i = 0; i < 160; i++) {
      const x = hash(i, 1, 73) * 192, y = hash(i, 2, 73) * 192, a = hash(i, 3, 73) * TAU, l = 5 + hash(i, 4, 73) * 11;
      g.strokeStyle = i % 2 ? `rgba(255,255,255,${0.25 + 0.3 * hash(i, 5, 73)})` : `rgba(120,100,70,${0.06 + 0.1 * hash(i, 5, 73)})`; g.lineWidth = 0.9;
      for (const [ox, oy] of [[0, 0], [192, 0], [0, 192], [-192, 0], [0, -192]] as const) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); }
    }
    return g.createPattern(cv, 'repeat');
  }

  /** the periodic camera: slow harmonics of the clip length, so frame 0 = the last frame (the Short loops); the sheets drift against each other at a pace a phone can show */
  camAt(t: number): Cam {
    const T = this.ctx.end, ph = (TAU * t) / T, g = this.gAt(t);
    let kz = 0;
    for (const [kt, ks] of this.kicks) { const d = t - kt; if (d > 0 && d < 1.2) kz += ks * 2.0 * Math.pow(0.5, d / 0.14); }
    return {
      x: 13 * Math.sin(ph + 0.35) + 15 * Math.sin(4 * ph + 0.6) + 5 * Math.sin(7 * ph + 2.0) - 30 * g,
      y: 5 * Math.sin(3 * ph + 0.4) + 4 * Math.sin(5 * ph + 2.0) + 9 * g,
      z: 0.010 * (0.5 - 0.5 * Math.cos(ph)) + 0.004 * Math.sin(4 * ph + 0.3) + 0.012 * g + kz,
    };
  }

  lookState(t: number) {
    let i = -1;
    for (let k = 0; k < this.steps.length; k++) if (this.steps[k]!.t <= t) i = k;
    const cur = this.steps[Math.max(i, 0)]!;
    const prev = i > 0 ? this.steps[i - 1]! : null;
    return { cur, prev, p: prev ? clamp((t - cur.t) / cur.dur) : 1 };
  }

  // ---------------------------------------------------------------- the world
  /** one look's whole stack: sky, sun, far hills, the cloud's sheets, near hills (o.sun / o.accents off for the light strips) */
  drawLook(c: C, nm: string, t: number, cam: Cam, o: { sun?: boolean; accents?: boolean } = {}) {
    const A = this.A, J = A.J, lk = J.looks[nm]!, N = J.N, S = J.sheet;
    const sun = o.sun ?? true, acc = o.accents ?? true;
    place(c, A.sky[nm]!, -J.skym, -J.skym, 0.12, 0.2, cam);
    if (sun) this.drawSun(c, lk, t, cam);
    if (acc) this.accentsBack(c, nm, t, cam);
    placeX(c, A.hills[nm]![0]!, -J.skym, J.hill_y[0]!, 0.45, 1.0, cam, 1.14);
    const sp = this.spread(t), T = this.ctx.end, g = this.gAt(t);
    for (let k = N - 1; k >= 0; k--) {
      const f = (N - 1 - k) / (N - 1);            // 0 = back sheet .. 1 = front sheet
      const p = 0.62 + 1.0 * f * sp, q = 0.7 + 0.6 * f;
      const sx = 2.4 * Math.sin((TAU * 12 * t) / T + 0.8 * k), sy = 2.6 * Math.sin((TAU * 11 * t) / T + 1.3 * k) + (f - 0.5) * 64 * g;
      place(c, A.sheets[nm]![k]!, S.ox + sx, S.oy + sy, p, q, cam);
    }
    placeX(c, A.hills[nm]![1]!, -J.skym, J.hill_y[1]!, 2.1, 1.7, cam, 1.14);
    if (acc) this.accentsFront(c, nm, t, cam);
  }
  /** small things that belong to one look (stars, a lightning bolt, rain, embers ...): behind the cloud / in front of everything */
  accentsBack(_c: C, _nm: string, _t: number, _cam: Cam) {}
  accentsFront(_c: C, _nm: string, _t: number, _cam: Cam) {}

  drawSun(c: C, lk: Look, t: number, cam: Cam, a = 1) {
    if (!lk.sun_xy || a <= 0.003) return;
    const [x0, y0] = lk.sun_xy, [sx, sy] = warp(x0, y0 + 3 * Math.sin(t * 1.7), 0.2, 0.2, cam), hl = lk.halo;
    c.save();
    c.globalAlpha = a;
    const alpine = lk.title === 'High altitude';
    if (hl >= 0.6 || alpine) {                     // paper sunburst: translucent wedges that turn slowly (the alpine sun gets slimmer, fainter ones)
      const n = 9, rot = t * 0.05 + 0.3, R = 1500, wk = alpine ? 0.5 : 1;
      const g = c.createRadialGradient(sx, sy, 30, sx, sy, R);
      g.addColorStop(0, rgb(lk.glow, 0.20 * (alpine ? 0.8 : 1))); g.addColorStop(0.5, rgb(lk.glow, 0.07 * (alpine ? 0.8 : 1))); g.addColorStop(1, rgb(lk.glow, 0));
      c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath();
      for (let i = 0; i < n; i++) {
        const an = rot + (i * TAU) / n, w = 0.05 * wk;
        c.moveTo(sx, sy); c.lineTo(sx + R * Math.cos(an - w), sy + R * Math.sin(an - w)); c.lineTo(sx + R * Math.cos(an + w), sy + R * Math.sin(an + w)); c.closePath();
      }
      c.fill();
    }
    const Rg = 230 * (0.55 + 0.6 * hl), g0 = 0.30 + 0.34 * Math.min(hl, 1.15);
    const g = c.createRadialGradient(sx, sy, 0, sx, sy, Rg);
    g.addColorStop(0, rgb(lk.glow, g0)); g.addColorStop(0.5, rgb(lk.glow, g0 * 0.42)); g.addColorStop(1, rgb(lk.glow, 0));
    c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath(); c.arc(sx, sy, Rg, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    for (const [rad, al] of [[165, 0.10], [112, 0.14], [74, 0.20]] as const) {          // translucent paper rings
      c.fillStyle = rgb(lk.sun, al); c.beginPath(); c.arc(sx, sy, rad * (0.75 + 0.35 * hl), 0, TAU); c.fill();
    }
    c.fillStyle = 'rgba(6,10,28,0.20)'; c.beginPath(); c.arc(sx + 4, sy + 7, 46, 0, TAU); c.fill();   // the disc's own shadow on the sheet behind
    c.fillStyle = lk.sun; c.beginPath(); c.arc(sx, sy, 46, 0, TAU); c.fill();
    if (lk.title === 'Moonlight') {                                                     // craters
      c.fillStyle = 'rgba(190,176,128,0.38)';
      for (const [dx, dy, r] of [[-14, -10, 9], [12, 8, 12], [-4, 20, 6], [16, -18, 5]] as const) { c.beginPath(); c.arc(sx + dx, sy + dy, r, 0, TAU); c.fill(); }
    }
    c.restore();
  }

  /** the world at t: the current look, and during a look change the new one revealed by an iris that grows from its sun
   *  (mode 'shrink': the old look collapses into the point instead, the lights go out) */
  drawWorld(c: C, t: number, cam: Cam) {
    const st = this.lookState(t);
    if (!st.prev || st.p >= 1) { this.drawLook(c, st.cur.look, t, cam); return; }
    const shrink = st.cur.mode === 'shrink';
    this.drawLook(c, shrink ? st.cur.look : st.prev.look, t, cam);
    const o = this.tmp, m = o.ctx;
    o.clear();
    this.drawLook(m, shrink ? st.prev.look : st.cur.look, t, cam);
    const e = shrink ? 1 - ease.inOutCubic(st.p) : ease.outCubic(st.p), R = 2250 * e + 2, fe = 320;
    const g = m.createRadialGradient(st.cur.cx, st.cur.cy, 0, st.cur.cx, st.cur.cy, R);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(Math.max(0, (R - fe) / R), 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    m.globalCompositeOperation = 'destination-in'; m.fillStyle = g; m.fillRect(0, 0, W, H); m.globalCompositeOperation = 'source-over';
    c.drawImage(o.canvas, 0, 0, W, H);
    // a ring of light rides the iris edge
    const lk = this.A.J.looks[shrink ? st.prev.look : st.cur.look]!, fade = shrink ? Math.pow(Math.sin(Math.PI * st.p), 0.8) : Math.pow(1 - st.p, 1.3);
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineWidth = 9; c.strokeStyle = rgb(lk.glow, 0.3 * fade);
    c.beginPath(); c.rect(0, 0, W, 1100); c.clip();                                     // the ring stays out of the caption and card zone
    c.beginPath(); c.arc(st.cur.cx, st.cur.cy, Math.max(1, R - fe * 0.55), 0, TAU); c.stroke();
    c.restore();
  }

  // ---------------------------------------------------------------- the seven lights side by side, one cloud across them
  /** seven paper strips, each a whole look (sky, hills, the cloud's sheets): the same cloud in every light at once.
   *  v[i] is how far strip i has dropped from the top of the frame (0 = away, 1 = in place) */
  strips(c: C, t: number, cam: Cam, order: string[], v: number[], vp: number[]) {
    const n = order.length;
    // the strip edges follow the cloud (its box is x 44..909, centred on 482), the outer two bleed to the frame edges: every strip holds a piece of the cloud
    const xs = [0, 168, 291, 415, 538, 662, 785, W];
    for (let i = 0; i < n; i++) {
      const vi = v[i]!; if (vi <= 0.002) continue;
      const x0 = xs[i]!, x1 = xs[i + 1]!, h = Math.round(H * vi), w = x1 - x0;
      const sp = Math.abs(vi - (vp[i] ?? vi)) * H * 2;                      // px per frame the lower edge moves
      const L = sp < 48 || vi >= 0.999 ? 0 : Math.min(160, 0.5 * sp);       // fast: the edge is blurred analytically (4 samples would draw a comb of hairlines)
      if (L === 0) {
        c.save(); c.beginPath(); c.rect(x0, 0, w, h); c.clip();
        this.drawLook(c, order[i]!, t, cam, { sun: false, accents: false });
        c.restore();
      } else {
        const oc = this.scratch(w, H);                                       // the strip's picture with a soft lower edge
        oc.globalCompositeOperation = 'source-over'; oc.clearRect(0, 0, w, H);
        oc.save(); oc.translate(-x0, 0); this.drawLook(oc, order[i]!, t, cam, { sun: false, accents: false }); oc.restore();
        oc.globalCompositeOperation = 'destination-in';
        const m = oc.createLinearGradient(0, h - L / 2, 0, h + L / 2); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
        oc.fillStyle = m; oc.fillRect(0, 0, w, H); oc.globalCompositeOperation = 'source-over';
        c.drawImage(oc.canvas, x0, 0);
      }
      c.save(); c.beginPath(); c.rect(x0, 0, w, H); c.clip();
      if (vi < 0.999 && L === 0) {                                          // the lower cut edge, and the shadow it throws on what is behind
        const g = c.createLinearGradient(0, h, 0, h + 26); g.addColorStop(0, 'rgba(6,10,30,0.34)'); g.addColorStop(1, 'rgba(6,10,30,0)');
        c.fillStyle = g; c.fillRect(x0, h, w, 26);
        c.fillStyle = 'rgba(247,243,234,0.92)'; c.fillRect(x0, h - 3, w, 3);
      } else if (vi < 0.999) {                                              // the same edge smeared over L px: a bone band and a longer shadow
        const g = c.createLinearGradient(0, h, 0, h + 26 + L / 2); g.addColorStop(0, 'rgba(6,10,30,0.30)'); g.addColorStop(1, 'rgba(6,10,30,0)');
        c.fillStyle = g; c.fillRect(x0, h, w, 26 + L / 2);
        const b = c.createLinearGradient(0, h - L / 2, 0, h + L / 2), pk = Math.max(0.45, 0.92 - (L - 24) * 0.012);
        b.addColorStop(0, 'rgba(247,243,234,0)'); b.addColorStop(0.5, `rgba(247,243,234,${pk})`); b.addColorStop(1, 'rgba(247,243,234,0)');
        c.fillStyle = b; c.fillRect(x0, h - L / 2, w, L);
      }
      c.restore();
      if (i > 0) {                                                          // the left cut edge: a bone line, with the strip's shadow on its neighbour
        const g = c.createLinearGradient(x0 - 18, 0, x0, 0); g.addColorStop(0, 'rgba(6,10,30,0)'); g.addColorStop(1, 'rgba(6,10,30,0.34)');
        c.fillStyle = g; c.fillRect(x0 - 18, 0, 18, h);
        c.fillStyle = 'rgba(247,243,234,0.92)'; c.fillRect(x0, 0, 3, h);
      }
    }
  }
  private scratchCv = new Map<number, CanvasRenderingContext2D>();
  /** a reused CPU canvas of the given size, cleared by the caller */
  scratch(w: number, h: number): CanvasRenderingContext2D {
    let cx = this.scratchCv.get(w);
    if (!cx) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cx = cv.getContext('2d', { willReadFrequently: true })!; this.scratchCv.set(w, cx); }
    return cx;
  }

  // ---------------------------------------------------------------- the cut line around the cloud, drawn by scissors
  /** polyline of the cut line in frame px (on the back sheet's plane) */
  outlinePts(cam: Cam, loop = 0): [number, number][] {
    const S = this.A.J.sheet, L = this.A.outline.loops[loop]!;
    return L.pts.map(([x, y]) => warp(S.ox + x, S.oy + y, 0.62, 0.7, cam));
  }
  /** the point of the cut line at progress prog (0..1 of the whole line), in frame px */
  outlineAt(cam: Cam, prog: number): [number, number] {
    const loops = this.A.outline.loops, total = loops.reduce((s, l) => s + l.len, 0);
    let left = clamp(prog) * total;
    for (let li = 0; li < loops.length; li++) {
      const L = loops[li]!;
      if (left <= L.len || li === loops.length - 1) { const P = this.outlinePts(cam, li); return P[Math.min(P.length - 1, Math.floor(P.length * clamp(left / L.len)))]!; }
      left -= L.len;
    }
    return [CX, CY];
  }
  drawOutline(c: C, t: number, cam: Cam, prog: number, a: number, march = 0, col = BONE) {
    if (a <= 0.003 || prog <= 0) return;
    const loops = this.A.outline.loops;
    c.save(); c.lineCap = 'butt'; c.lineJoin = 'round'; c.setLineDash([17, 11]);
    const total = loops.reduce((s, l) => s + l.len, 0);
    let left = prog * total, head: [number, number, number] | null = null;
    for (let li = 0; li < loops.length; li++) {
      if (left <= 0) break;
      const L = loops[li]!, P = this.outlinePts(cam, li), n = P.length;
      const take = clamp(left / L.len), cnt = Math.max(2, Math.floor(n * take));
      left -= L.len;
      for (const [off, w, al] of [[0, 6, 0.42 * a], [-1, 4.2, a]] as const) {
        c.lineDashOffset = -march; c.lineWidth = w; c.strokeStyle = off === 0 ? rgb('#0A1230', al) : rgb(col, al);
        c.beginPath();
        const ox = off === 0 ? 2 : 0, oy = off === 0 ? 4 : 0;
        c.moveTo(P[0]![0] + ox, P[0]![1] + oy);
        for (let i = 1; i < cnt; i++) c.lineTo(P[i]![0] + ox, P[i]![1] + oy);
        if (take >= 1) c.closePath();
        c.stroke();
      }
      if (take < 1) { const A0 = P[cnt - 1]!, B0 = P[Math.max(0, cnt - 5)]!; head = [A0[0], A0[1], Math.atan2(A0[1] - B0[1], A0[0] - B0[0])]; }
    }
    c.restore();
    return head;
  }
  scissors(c: C, x: number, y: number, ang: number, open: number, a = 1, sc = 2.0) {
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(sc, sc); c.globalAlpha = a;
    // the blades point along the cut; the handles trail behind; both blades swing about the pivot
    const blade = (sgn: number, shadow: boolean) => {
      c.save(); c.rotate(sgn * (0.06 + 0.34 * open));
      if (shadow) { c.fillStyle = 'rgba(6,10,30,0.34)'; c.beginPath(); c.moveTo(-8, -8); c.lineTo(100, -1.6); c.lineTo(100, 1.6); c.lineTo(-8, 8); c.closePath(); c.fill(); }
      else {
        const g = c.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#9FADC4');
        c.fillStyle = g; c.beginPath(); c.moveTo(-8, -8); c.lineTo(100, -1.5); c.lineTo(100, 1.5); c.lineTo(-8, 8); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(20,33,61,0.55)'; c.lineWidth = 1.5; c.stroke();
        c.strokeStyle = ROSE; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.arc(-34, sgn * 19, 15, 0, TAU); c.stroke();
      }
      c.restore();
    };
    c.save(); c.translate(3, 6); blade(1, true); blade(-1, true); c.restore();
    blade(1, false); blade(-1, false);
    c.fillStyle = '#5A6680'; c.beginPath(); c.arc(0, 0, 5, 0, TAU); c.fill();
    c.restore();
  }

  // ---------------------------------------------------------------- paper furniture
  /** a card of paper centred at (x, y): two soft offset shadows, the face, a lit edge */
  card(c: C, x: number, y: number, w: number, h: number, o: { rot?: number; fill?: string; r?: number; a?: number; lift?: number; edge?: string } = {}) {
    const r = o.r ?? 14, lift = o.lift ?? 1, a = o.a ?? 1;
    c.save(); c.translate(x, y); c.rotate(o.rot ?? 0); c.globalAlpha *= a;
    c.fillStyle = 'rgba(6,10,30,0.26)'; rr(c, -w / 2 + 5 * lift, -h / 2 + 9 * lift, w, h, r); c.fill();
    c.fillStyle = 'rgba(6,10,30,0.12)'; rr(c, -w / 2 + 11 * lift, -h / 2 + 19 * lift, w + 4, h + 4, r + 2); c.fill();
    c.fillStyle = o.fill ?? BONE; rr(c, -w / 2, -h / 2, w, h, r); c.fill();
    if (this.fibrePat) { c.fillStyle = this.fibrePat; rr(c, -w / 2, -h / 2, w, h, r); c.fill(); }
    c.strokeStyle = o.edge ?? 'rgba(255,255,255,0.75)'; c.lineWidth = 2; rr(c, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, r - 1); c.stroke();
    c.restore();
  }
  /** text at a baseline with two cheap offset shadows, for words cut out of paper */
  cut(c: C, s: string, x: number, y: number, size: number, fam: string, fill: string, o: { a?: number; rot?: number; sc?: number; sh?: number } = {}) {
    c.save(); c.translate(x, y); c.rotate(o.rot ?? 0); c.scale(o.sc ?? 1, o.sc ?? 1); c.globalAlpha = o.a ?? 1;
    c.font = font(fam, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    const sh = o.sh ?? 1;
    c.fillStyle = 'rgba(6,10,30,0.16)'; c.fillText(s, 9 * sh, 16 * sh);
    c.fillStyle = 'rgba(6,10,30,0.30)'; c.fillText(s, 4 * sh, 7 * sh);
    c.fillStyle = fill; c.fillText(s, 0, 0);
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2; c.strokeText(s, 0, 0);
    c.restore();
  }

  // ---------------------------------------------------------------- captions: one paper tag per word
  captions(c: C, t0: number, y = 1432, cx = SAFE_CX) {
    const t = Math.max(t0, 0.3);                                                                   // frame 0 already carries the hook: the first chunk stands in its first state (settled, 'One' lit) until its time comes
    drawCaps(c, this.chunks, t, {
      cx, y, rise: 14, lead: 0.1,
      word: (c, d) => {
        const on = d.state === 'on', fut = d.state === 'future';
        const padX = 14, h = d.size * 1.3, w = d.w + padX * 2, seed = d.index * 7.31 + d.x * 0.013;
        const rot = (hash(seed, 1) - 0.5) * 0.05, dy = (hash(seed, 2) - 0.5) * 6;
        const x = d.x - padX + w / 2, yc = d.y - d.size * 0.98 + h / 2 + dy;
        const sc = on ? punch(t, t - d.age, 0.07, 0.09) : 1;
        c.save(); c.translate(x, yc); c.rotate(rot); c.scale(sc, sc); c.globalAlpha = d.a * (fut ? 0.6 : 1);
        c.fillStyle = 'rgba(6,10,30,0.30)'; rr(c, -w / 2 + 4, -h / 2 + 8, w, h, 12); c.fill();
        c.fillStyle = 'rgba(6,10,30,0.13)'; rr(c, -w / 2 + 9, -h / 2 + 16, w + 3, h + 3, 14); c.fill();
        c.fillStyle = on ? GOLD : BONE; rr(c, -w / 2, -h / 2, w, h, 12); c.fill();
        if (this.fibrePat) { c.fillStyle = this.fibrePat; rr(c, -w / 2, -h / 2, w, h, 12); c.fill(); }
        c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2; rr(c, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, 11); c.stroke();
        c.fillStyle = INK; c.font = font(HEAD, d.size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        c.fillText(d.s, 0, d.y + dy - yc);
        c.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    return { bloom: 0.28, bloomThreshold: 0.82, vignette: 0.30, grain: 0.03, halation: 0.10, ca: 0, ...this.postX(f) };
  }
  postX(_f: Frame): PostOverrides { return {}; }
}
