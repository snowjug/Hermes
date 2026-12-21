// The Magnitude video: a night library. One continuous 2.5D world (a wall of 384 "experts", a cart, a lamp-lit desk) seen by a camera that dollies and pans,
// then card-catalogue cards, borrower slips and stamps over the dimmed room. Everything is a pure function of time; the picture is Canvas2D only.
//   0-5 s    hook      the wall of books (the 249 GB model) pulls back to a small lamp-lit desk (the 32 GB card): "it runs", the makers' 31 tok/s
//   5-17 s   proof     the library card: Magnitude, Apache-2.0, 23,458 stars (21 Dec)
//   17-31 s  the trick the wall of experts: only about 5 % wake up per token (the project says); the pattern changes with every token
//   31-43 s  tiers     the busiest books move to the desk (graphics memory), the next to the cart (RAM), the rest stay in the stacks (SSD); next token's books arrive early
//   43-62 s  numbers   card-catalogue cards: the project's own benchmark rows (RTX 3060 / 44 GB / 77, Mac mini / 66 GB / 56, RTX 5090 / 249 GB / 31)
//   62-72 s  setup     three borrower slips from the quick-start docs: install, it measures and recommends, connect an agent
//   72-90 s  the catch own numbers, 2-bit, slow SSD, users report less, the project's own scale: top model 70 % of the frontier; then free, private, subscribe
import type { Frame, PostOverrides } from '@engine/scene';
import { Stage } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { subscribe } from '@kit/_subscribe';
import { F, font, measure } from '@engine/type';
import { HEX } from '@engine/palette';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import {
  W, H, D, N, COLS, ROWS, CELL_H, PLANK, WALL_W, WALL_X, WALL_Y, WALL_CX, BOOKS, RANK, N_DESK, N_CART, awakeSet, wallSlot, slotOf, tierOf, kOf, hutchSlot, DESK, LAMP, BULB, CART,
  proj, scaleAt, lightAt, type Cam, type Lamp, type P3,
} from '@ep/world';
import {
  drawBook, drawCase, drawDecoBooks, drawDeskBack, drawOpenBook, drawLamp, drawLampLight, drawCart, drawFar, drawDust, drawBokeh,
  BRASS, PAPER, MINT, AMBER, EMBER, STAMP, BONE, INK, rgba, type C,
} from '@ep/art';
import { plate, stamp, card, typed, typedEnd, bigNumber, tagLine, drawer, gauge, tick, prg, pop, fitSize, SERIF, SERIFI, SANS, MONO, TYPE_INK, rrect } from '@ep/ui';
import { events } from '@ep/tl';

// ------------------------------------------------------------------------------------------------------------------ camera
interface CamKey { t: number; x: number; y: number; z: number; zoom: number }
/** a smooth camera path: monotone cubic Hermite through the keys (never overshoots a key); zoom is interpolated in log space */
function camPath(ks: CamKey[]) {
  const V = ks.map((k) => [k.x, k.y, k.z, Math.log(k.zoom)]);
  const tang = (i: number) => {
    if (i <= 0 || i >= ks.length - 1) return [0, 0, 0, 0];
    const h0 = ks[i]!.t - ks[i - 1]!.t, h1 = ks[i + 1]!.t - ks[i]!.t;
    return V[i]!.map((v, j) => {
      const s0 = (v - V[i - 1]![j]!) / h0, s1 = (V[i + 1]![j]! - v) / h1;
      if (s0 * s1 <= 0) return 0;
      const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
      return (w1 + w2) / (w1 / s0 + w2 / s1);
    });
  };
  const T = ks.map((_, i) => tang(i));
  return (t: number): Cam => {
    let i = 0;
    while (i < ks.length - 2 && t >= ks[i + 1]!.t) i++;
    const j = Math.min(i + 1, ks.length - 1), a = ks[i]!, b = ks[j]!;
    const dt = Math.max(1e-6, b.t - a.t), u = clamp((t - a.t) / dt);
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
    const o = V[i]!.map((v0, k) => h00 * v0 + h10 * dt * T[i]![k]! + h01 * V[j]![k]! + h11 * dt * T[j]![k]!);
    return { x: o[0]!, y: o[1]!, z: o[2]!, zoom: Math.exp(o[3]!) };
  };
}

// ------------------------------------------------------------------------------------------------------------------ book moves
interface Move { t0: number; t1: number; from: P3; to: P3; kFrom: number; kTo: number; tierTo: 'wall' | 'cart' | 'desk'; arc: number; spin: number }
interface Pose { p: P3; k: number; tier: 'wall' | 'cart' | 'desk'; flying: boolean; rot: number; u: number }
interface Pulse { t: number; set: number[] }

const env = (dt: number) => (dt < 0 ? 0 : dt < 0.07 ? dt / 0.07 : Math.exp(-(dt - 0.07) / 0.42));
/** every card hangs in the air: a slow bob (px) and tilt (rad), another phase for each card (s) */
const flt = (t: number, s: number) => ({ dy: 4 * Math.sin(1.3 * t + s * 2.1), dr: 0.004 * Math.sin(0.9 * t + s * 3.3) });

export default class MagnitudeVideo extends Stage {
  caps: CapChunk[] = [];
  L: number[] = [];
  E: number[] = [];
  cam!: (t: number) => Cam;
  moves: Move[][] = [];
  pulses: Pulse[] = [];
  glowEv: { t: number; w: number }[][] = [];
  hold = new Map<number, { a: number; b: number }>();
  tW: Record<string, number> = {};
  // set-piece times
  T = { org: 0, orgCart: 0, fetch: 0, pulseA: [] as number[], fetchTokens: [] as number[] };

  /** time of a word of line li (falls back to a fraction of the line, so a changed script never throws) */
  wt(li: number, q: string, nth = 0, fb = 0.5): number {
    const l = this.ctx.lyrics.lines[li]!;
    const n = q.toLowerCase().replace(/[^a-z0-9()%]/g, '');
    const ws = l.words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9()%]/g, '') === n);
    const w = ws[nth];
    return w ? w.start : lerp(l.start, l.end, fb);
  }
  wend(li: number, q: string, nth = 0, fb = 0.6): number {
    const l = this.ctx.lyrics.lines[li]!;
    const n = q.toLowerCase().replace(/[^a-z0-9()%]/g, '');
    const ws = l.words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9()%]/g, '') === n);
    const w = ws[nth];
    return w ? w.end : lerp(l.start, l.end, fb);
  }

  build() {
    const ly = this.ctx.lyrics;
    this.L = ly.lines.map((l) => l.start);
    this.E = ly.lines.map((l) => l.end);
    const L = this.L, wt = (i: number, q: string, n = 0, fb = 0.5) => this.wt(i, q, n, fb);
    const end = this.ctx.end;
    this.caps = makeChunks(ly.lines, end, { fam: SERIF(600), size: 58, maxW: 1560, maxWords: 4, upper: false, hold: 0.55 });

    // ---- the camera: hook pull-back, lamp, wall, wide, then slow drifts under the cards
    const tOne = wt(0, 'One', 0, 0.42), tCard = wt(0, 'card', 0, 0.8), tRuns = wt(0, 'runs', 0, 0.9);
    const k: CamKey[] = [
      { t: 0, x: WALL_CX - 340, y: -330, z: 0, zoom: 3.2 },
      { t: tOne + 0.1, x: WALL_CX - 170, y: -210, z: 0, zoom: 2.3 },
      { t: tCard + 0.2, x: -270, y: 30, z: -40, zoom: 1.16 },
      { t: tRuns + 0.7, x: -190, y: 10, z: -80, zoom: 1.02 },
      { t: L[2]! + 0.4, x: 200, y: 70, z: -140, zoom: 1.2 },
      { t: L[3]! - 0.25, x: 262, y: 74, z: -150, zoom: 1.27 },
      { t: L[3]! + 1.2, x: WALL_CX - 70, y: -70, z: 0, zoom: 1.85 },
      { t: wt(3, '5%', 0, 0.62), x: WALL_CX + 30, y: -50, z: -20, zoom: 1.95 },
      { t: L[4]! + 0.2, x: WALL_CX + 70, y: -40, z: -30, zoom: 2.0 },
      { t: L[4]! + 1.7, x: -200, y: 10, z: -90, zoom: 1.0 },
      { t: L[5]! - 0.3, x: -150, y: 20, z: -110, zoom: 1.0 },
      // under the cards the room keeps drifting (a slow dolly between the desk, the cart and the stacks), so the dimmed library is never a still
      { t: L[5]! + 4, x: 160, y: 80, z: -160, zoom: 1.12 },
      { t: L[6]! + 0.2, x: 60, y: 95, z: -175, zoom: 1.15 },
      { t: L[7]!, x: -40, y: 80, z: -190, zoom: 1.18 },
      { t: L[8]! + 0.1, x: 60, y: 100, z: -165, zoom: 1.15 },
      { t: L[9]! + 0.2, x: -30, y: 85, z: -185, zoom: 1.18 },
      { t: L[10]! - 0.4, x: 0, y: 70, z: -140, zoom: 1.08 },
      { t: L[10]! + 2.0, x: 300, y: 95, z: -150, zoom: 1.34 },
      { t: end + 2, x: 330, y: 95, z: -150, zoom: 1.42 },
    ];
    // keep keys strictly increasing in time
    for (let i = 1; i < k.length; i++) if (k[i]!.t <= k[i - 1]!.t + 0.05) k[i]!.t = k[i - 1]!.t + 0.05;
    this.cam = camPath(k);

    // ---- token pulses and the schedule of the moves come from tl.ts (shared with the SFX cue sheet through data/events.json)
    const ev = events(ly.lines, this.ctx.audio.bpm || 82, this.ctx.audio.beats);
    this.T.pulseA = ev.pulseA;
    this.T.org = ev.org;
    this.T.orgCart = ev.orgCart;
    this.T.fetch = ev.fetch;
    const fts = ev.fetchTokens;
    this.T.fetchTokens = fts;

    this.moves = Array.from({ length: N }, () => []);
    // organise: desk-tier then cart-tier books fly out of their wall slots (staggered by rank)
    const byRank = Array.from({ length: N }, (_, i) => i).sort((a, b) => RANK[a]! - RANK[b]!);
    byRank.forEach((i) => {
      const r = RANK[i]!, tier = tierOf(i);
      if (tier === 'wall') return;
      const t0 = tier === 'desk' ? this.T.org + r * 0.043 : this.T.orgCart + (r - N_DESK) * 0.024;
      const from = wallSlot(i), to = slotOf(i);
      this.moves[i]!.push({ t0, t1: t0 + (tier === 'desk' ? 1.25 : 1.1), from, to, kFrom: 1, kTo: kOf(tier), tierTo: tier, arc: tier === 'desk' ? 220 : 160, spin: (hash(i, 31) - 0.5) * 1.6 });
    });
    // prefetch trips: wall-tier experts that the next token needs fly to the reading shelf (the desk hutch's top row) 0.12 s before the pulse, glow, go home
    const used = new Set<number>();
    fts.forEach((tk, ti) => {
      const pickAll = awakeSet(500 + ti);
      const set = pickAll.filter((i) => tierOf(i) === 'wall' && !used.has(i)).slice(0, 6);
      set.forEach((i) => used.add(i));
      set.forEach((i, j) => {
        const to = hutchSlot(36 + ((ti * 5 + j * 2) % 12));
        const t1 = tk - 0.12, t0 = t1 - 1.0 - j * 0.05;
        this.moves[i]!.push({ t0, t1, from: wallSlot(i), to, kFrom: 1, kTo: kOf('desk'), tierTo: 'desk', arc: 260, spin: (hash(i, 41) - 0.5) * 1.2 });
        this.moves[i]!.push({ t0: tk + 0.8, t1: tk + 1.9, from: to, to: wallSlot(i), kFrom: kOf('desk'), kTo: 1, tierTo: 'wall', arc: 200, spin: (hash(i, 43) - 0.5) * 1.0 });
      });
      this.pulses.push({ t: tk, set: [...set, ...pickAll.filter((i) => tierOf(i) !== 'wall').slice(0, 13)] });
    });
    this.T.pulseA.forEach((t, k2) => this.pulses.push({ t, set: awakeSet(k2) }));
    this.pulses.push({ t: tRuns, set: awakeSet(9).slice(0, 7) });          // "it runs": the lamp flares, the open book turns a page, a few experts wake
    // ... and those experts walk to the reading shelf (the hutch's top row), stay lit there while the number is on screen, and go home before the library card comes up
    const tHome = L[2]! - 0.8;
    awakeSet(9).slice(0, 7).forEach((i, j) => {
      const to = hutchSlot(36 + 2 + j), t0 = tRuns + 0.02 + j * 0.06, t1 = t0 + 0.9, h0 = tHome + j * 0.05;
      this.moves[i]!.push({ t0, t1, from: wallSlot(i), to, kFrom: 1, kTo: kOf('desk'), tierTo: 'desk', arc: 250, spin: (hash(i, 51) - 0.5) * 1.2 });
      this.moves[i]!.push({ t0: h0, t1: h0 + 1.0, from: to, to: wallSlot(i), kFrom: kOf('desk'), kTo: 1, tierTo: 'wall', arc: 200, spin: (hash(i, 53) - 0.5) * 1.0 });
      this.hold.set(i, { a: t1, b: h0 });
    });
    // per-book glow events
    this.glowEv = Array.from({ length: N }, () => []);
    this.pulses.forEach((p) => p.set.forEach((i) => this.glowEv[i]!.push({ t: p.t, w: 1 })));
    this.moves.forEach((m) => m.sort((a, b) => a.t0 - b.t0));
  }

  // ------------------------------------------------------------------------------------------------------------------ book state
  pose(i: number, t: number): Pose {
    let p = wallSlot(i), k = 1, tier: Pose['tier'] = 'wall', settle = 0;
    for (const m of this.moves[i]!) {
      if (t < m.t0) break;
      if (t >= m.t1) {
        p = m.to; k = m.kTo; tier = m.tierTo;
        // a book that has just been set down settles: a 4 % squash and a 7 px dip that die away in 0.18 s (weight, not a hover)
        const u = (t - m.t1) / 0.18;
        settle = m.tierTo !== 'wall' && u < 1 ? Math.sin(Math.PI * u) * (1 - u) : 0;
        continue;
      }
      const u = (t - m.t0) / (m.t1 - m.t0), e = ease.inOutCubic(u);
      const q: P3 = { x: lerp(m.from.x, m.to.x, e), y: lerp(m.from.y, m.to.y, e) - m.arc * Math.sin(Math.PI * e), d: lerp(m.from.d, m.to.d, e) };
      return { p: q, k: lerp(m.kFrom, m.kTo, e), tier: m.tierTo, flying: true, rot: m.spin * Math.sin(Math.PI * e), u };
    }
    return { p: settle ? { ...p, y: p.y + 7 * settle } : p, k: k * (1 - 0.04 * settle), tier, flying: false, rot: 0, u: 0 };
  }
  glow(i: number, t: number, wave: number) {
    let g = wave;
    for (const e of this.glowEv[i]!) { if (t >= e.t && t < e.t + 1.8) g = Math.max(g, env(t - e.t) * e.w); }
    const h = this.hold.get(i);
    if (h && t >= h.a - 0.25 && t < h.b + 0.3) g = Math.max(g, 0.5 * prg(t, h.a - 0.25, h.a + 0.1) * (1 - prg(t, h.b, h.b + 0.3)) * (0.92 + 0.08 * Math.sin(t * 5 + i)));
    return g;
  }

  lamps(t: number): Lamp[] {
    const fl = 1 + 0.025 * Math.sin(t * 9.3) + 0.015 * Math.sin(t * 17.1 + 1);
    return [
      { x: BULB.x, y: BULB.y, d: BULB.d, r: 720, k: 1.05 * fl },
      { x: WALL_CX, y: -160, d: D.wall - 120, r: 1500, k: 0.42 },
      { x: CART.x, y: 120, d: D.cart - 120, r: 560, k: 0.22 },
    ];
  }

  // ------------------------------------------------------------------------------------------------------------------ the world
  world(c: C, t: number, cam: Cam, lamps: Lamp[]) {
    const L = this.L;
    drawFar(c, cam, t, lamps);
    // decoration: neighbouring bookcases, dim, so the wall is one bay of a bigger library
    const rowH = CELL_H + PLANK;
    for (const dx of [-1, 1]) {
      const x0 = WALL_X + dx * (WALL_W + 70);
      drawCase(c, cam, D.wall, lamps, x0, WALL_Y, WALL_W, ROWS, rowH, { dim: 0.55 });
      drawDecoBooks(c, cam, D.wall, lamps, x0, WALL_Y, WALL_W, ROWS, rowH, 7 + dx, 0.55);
    }
    drawCase(c, cam, D.wall, lamps, WALL_X, WALL_Y, WALL_W, ROWS, rowH, { cornice: true });

    // two waves that light the experts softly: a top-to-bottom cascade on "experts" and a left-to-right sweep on "hundreds of small specialists"
    const tWaveY = this.wt(3, 'experts', 0, 0.3), tWave = this.wt(3, 'hundreds', 0, 0.35);
    const poses: Pose[] = new Array(N);
    for (let i = 0; i < N; i++) poses[i] = this.pose(i, t);

    const drawOne = (i: number, ps: Pose) => {
      const b = BOOKS[i]!;
      const q = proj(ps.p.x, ps.p.y, ps.p.d, cam);
      const w = b.w * ps.k * q.s, h = b.h * ps.k * q.s;
      if (q.x < -90 || q.x > W + 90 || q.y < -40 || q.y - h > H + 40) return;
      let wave = 0;
      if (ps.tier === 'wall' && !ps.flying) {
        const uy = b.row / ROWS - (t - tWaveY) / 0.9 + 0.1, ux = b.col / COLS - (t - tWave) / 1.7 + 0.15;
        if (t > tWaveY - 0.2 && t < tWaveY + 1.6) wave = Math.max(wave, 0.3 * Math.exp(-Math.pow(uy * 4.5, 2)));
        if (t > tWave - 0.2 && t < tWave + 2.6) wave = Math.max(wave, 0.34 * Math.exp(-Math.pow(ux * 4.2, 2)));
        // the hook is not a still: from 0.05 s a soft light travels over the spines from the left (gone before the pull-back; frame 0 stays untouched)
        if (t < 4.0) wave = Math.max(wave, 0.26 * prg(t, 0.05, 0.6) * (1 - prg(t, 3.2, 3.8)) * Math.exp(-Math.pow((b.col / COLS - (t - 0.1) / 3.4 + 0.08) * 4.2, 2)));
      }
      const g = this.glow(i, t, wave);
      const l = lightAt(ps.p.x, ps.p.y - 50, ps.p.d, lamps);
      if (ps.flying) {
        // a short warm streak behind a book in flight (it also feeds the motion blur)
        const pv = this.pose(i, t - 0.09), qa = proj(pv.p.x, pv.p.y - 45 * pv.k, pv.p.d, cam), qb = proj(ps.p.x, ps.p.y - 45 * ps.k, ps.p.d, cam);
        c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,196,110,0.2)'; c.lineWidth = Math.max(2, w * 0.8); c.lineCap = 'round';
        c.beginPath(); c.moveTo(qa.x, qa.y); c.lineTo(qb.x, qb.y); c.stroke(); c.restore();
      }
      drawBook(c, { x: q.x, y: q.y, w, h, b, light: l, glow: g, rotMid: ps.flying ? ps.rot : 0, lift: ps.flying ? 1 : 0, out: g > 0.05 && !ps.flying ? 8 * g : 0 });
    };
    // wall books at rest
    for (let i = 0; i < N; i++) if (poses[i]!.tier === 'wall' && !poses[i]!.flying) drawOne(i, poses[i]!);
    // flights deeper than the cart
    for (let i = 0; i < N; i++) if (poses[i]!.flying && poses[i]!.p.d > D.cart + 30) drawOne(i, poses[i]!);
    const cartDx = -2400 * (1 - prg(t, this.T.orgCart - 1.6, this.T.orgCart - 0.4, ease.outCubic));
    drawCart(c, cam, lamps, cartDx);
    for (let i = 0; i < N; i++) if (poses[i]!.tier === 'cart' && !poses[i]!.flying) drawOne(i, poses[i]!);
    for (let i = 0; i < N; i++) if (poses[i]!.flying && poses[i]!.p.d <= D.cart + 30 && poses[i]!.p.d > D.desk + 40) drawOne(i, poses[i]!);
    drawDeskBack(c, cam, lamps, t);
    for (let i = 0; i < N; i++) if (poses[i]!.tier === 'desk' && !poses[i]!.flying) drawOne(i, poses[i]!);
    // the open reading book: a page turns on every pulse while tokens run
    let turn = 0;
    for (const p of this.pulses) if (t >= p.t && t < p.t + 0.5) turn = (t - p.t) / 0.5;
    drawOpenBook(c, cam, lamps, DESK.hutchX - 330, turn, 0);
    for (let i = 0; i < N; i++) if (poses[i]!.flying && poses[i]!.p.d <= D.desk + 40) drawOne(i, poses[i]!);
    let pk = 0;
    for (const p of this.pulses) if (t >= p.t) pk = Math.max(pk, env(t - p.t));
    drawLamp(c, cam, t, pk);
    drawLampLight(c, cam, 1 + 0.12 * pk);
    const bp = proj(BULB.x, BULB.y, BULB.d, cam);
    drawDust(c, cam, t, bp);
    drawBokeh(c, t, bp);
    return { poses, tWave };
  }

  // ------------------------------------------------------------------------------------------------------------------ draw
  override draw(c: C, f: Frame) {
    const t = f.t, L = this.L;
    const cam = this.cam(t);
    const lamps = this.lamps(t);
    c.fillStyle = INK; c.fillRect(0, 0, W, H);
    this.world(c, t, cam, lamps);

    // the room dims under the cards
    const dim = prg(t, L[2]! + 0.1, L[2]! + 0.9) * (1 - prg(t, L[3]! - 0.5, L[3]! + 0.2)) * 0.5
      + prg(t, L[5]! - 0.3, L[5]! + 0.6) * 0.5 * (1 - prg(t, L[10]! - 0.2, L[10]! + 0.8)) + 0.0;
    if (dim > 0.001) {
      c.fillStyle = rgba(INK, dim); c.fillRect(0, 0, W, H);
      const vg = c.createRadialGradient(W / 2, H * 0.46, H * 0.25, W / 2, H * 0.46, H * 0.95);
      vg.addColorStop(0, 'rgba(8,17,14,0)'); vg.addColorStop(1, `rgba(8,17,14,${0.55 * Math.min(1, dim * 1.6)})`);
      c.fillStyle = vg; c.fillRect(0, 0, W, H);
    }
    this.overlay(c, f, cam);
  }

  /** screen position of a card point */
  at(x: number, y: number, d: number, cam: Cam) { return proj(x, y, d, cam); }

  // ------------------------------------------------------------------------------------------------------------------ overlays (screen space)
  overlay(c: C, f: Frame, cam: Cam) {
    const t = f.t, L = this.L, wt = (i: number, q: string, n = 0, fb = 0.5) => this.wt(i, q, n, fb);

    // the name plate, from frame 0 (the tool's name is on screen for the whole piece)
    plate(c, 'MAGNITUDE', 262, 80, 34, { sub: 'OPEN-SOURCE AI ENGINE', a: prg(t, 0, 0.15) * (1 - prg(t, L[10]! + 1.2, L[10]! + 1.8)) });

    // ---- 0: the hook: 249 GB (frame 0), then the card, then "it runs"
    const tOne = wt(0, 'One', 0, 0.42), tCard = wt(0, 'card', 0, 0.8), tRuns = wt(0, 'runs', 0, 0.9);
    {
      const shrink = prg(t, tOne - 0.2, tOne + 0.75, ease.inOutCubic);
      const a = t < tOne + 1.0 ? (1 - prg(t, tOne + 0.35, tOne + 0.85)) : 0;
      if (a > 0.01) {
        const punch = 1 + 0.12 * Math.exp(-t / 0.16), sx = lerp(1, 0.26, shrink) * punch;
        const cx = lerp(W / 2 - 30, 420, shrink), cy = lerp(430, 150, shrink);
        c.save(); c.translate(cx, cy); c.scale(sx, sx); c.globalAlpha = a;
        bigNumber(c, '249', -120, 130, 380, BONE, { glow: 40, sp: -8 });
        c.font = font(SANS(800, 100), 170); c.textAlign = 'left'; c.fillStyle = EMBER; c.fillText('GB', 200, 130);
        const sa = prg(t, 0.05, 0.4);
        c.globalAlpha = a * sa * (1 - prg(t, tOne - 0.45, tOne - 0.1)); c.font = font(MONO(700), 44); c.fillStyle = BONE; c.letterSpacing = '5px'; c.textAlign = 'center';
        c.fillText('ONE AI MODEL · 2-BIT VERSION', 30, 232); c.letterSpacing = '0px';
        c.restore();
      }
      // after the pull-back the model keeps a label on the wall, the card gets one on the desk
      const wl = this.at(WALL_CX, WALL_Y + 40, D.wall, cam);
      const pw = pop(t, tOne + 0.5, 0.4);
      if (pw > 0 && t < tRuns + 0.9) plate(c, 'THE MODEL · 249 GB', Math.max(wl.x, 730), Math.max(150, wl.y - 30), 30, { a: Math.min(1, pw) * (1 - prg(t, tRuns + 0.3, tRuns + 0.8)), s: 0.85 + 0.15 * Math.min(1, pw), tone: 'ink', sub: '2-BIT · DEEPSEEK V4.1 FLASH', subSize: 28 });
      const hl = this.at(DESK.hutchX, DESK.top - DESK.hutchRows * DESK.hutchRow - 70, D.desk, cam);
      const t32 = wt(0, '32', 0, 0.5), pc = pop(t, t32, 0.4), follow = prg(t, tCard - 0.4, tCard + 0.4, ease.inOutCubic);
      const px = lerp(1500, Math.min(W - 250, hl.x), follow), py = lerp(215, Math.max(160, hl.y), follow);
      if (pc > 0 && t < L[2]! + 0.1) plate(c, 'THE CARD · 32 GB', px, py, 30, { a: Math.min(1, pc) * (1 - prg(t, L[2]! - 0.3, L[2]! + 0.1)), s: 0.8 + 0.2 * Math.min(1, pc), sub: '+ 64 GB RAM · RTX 5090', subSize: 28 });
      // the model on the wall is a metaphor: say so from the first second
      tagLine(c, 'ILLUSTRATION · AN AI MODEL DRAWN AS A LIBRARY', 36, 232, { a: prg(t, 0.05, 0.4) * (1 - prg(t, L[2]! - 0.2, L[2]! + 0.2)), size: 26 });
      // 31 tok/s lands on "runs"
      if (t > tRuns - 0.05 && t < L[2]! + 0.3) {
        const k = pop(t, tRuns, 0.4);
        const a2 = clamp(k) * (1 - prg(t, L[2]! - 0.3, L[2]! + 0.3));
        c.save(); c.translate(1500, 120); c.scale(0.7 + 0.3 * Math.min(1, k), 0.7 + 0.3 * Math.min(1, k)); c.globalAlpha = a2;
        bigNumber(c, '31', 0, 100, 200, EMBER, { glow: 30, sp: -4 });
        c.font = font(MONO(700), 34); c.fillStyle = BONE; c.textAlign = 'center'; c.fillText('TOKENS A SECOND', 0, 152); c.restore();
      }
      // the headline number never stands without its source: the tag comes up with the 31
      const aSrc = prg(t, tRuns - 0.1, tRuns + 0.3) * (1 - prg(t, L[2]! - 0.15, L[2]! + 0.25));
      if (aSrc > 0.001) tagLine(c, "THE MAKERS' OWN BENCHMARK · RTX 5090 + 64 GB RAM · v0.3.20", 960, 884, { a: aSrc, align: 'center', size: 28 });
      // what a token is rides under the 31 (one block, not a second pill across the desk), on the word "tokens"
      const tTok = wt(1, 'tokens', 0, 0.6);
      const a3 = prg(t, tTok - 1.1, tTok - 0.7) * (1 - prg(t, L[2]! - 0.15, L[2]! + 0.25));
      if (a3 > 0.01) tagLine(c, 'A TOKEN = A PIECE OF A WORD', 1500, 332, { a: a3, align: 'center', size: 26, col: AMBER });
    }

    // ---- 2: the library card
    {
      const tF = wt(2, 'free', 0, 0.3), tA = wt(2, 'Apache', 0, 0.5), tS = wt(2, '23,000', 0, 0.8), tM = wt(2, 'Magnitude', 0, 0.1);
      const tIn = tM - 0.05, tOut = Math.min(L[3]! - 0.45, this.E[2]! + 0.1);
      if (t > tIn && t < tOut + 0.6) {
        const k = pop(t, tIn, 0.5), out = prg(t, tOut, tOut + 0.5, ease.inCubic), fl = flt(t, 1);
        const cx = 1180, cy = 470 + out * 900 + fl.dy, rot = -0.035 + (1 - Math.min(1, k)) * 0.12 + fl.dr;
        // the card is never a still: a slow push-in through its whole hold
        const sc = (0.7 + 0.3 * Math.min(1, k)) * (1 + 0.045 * prg(t, tIn + 0.5, tOut, ease.inOutQuad));
        c.save(); c.globalAlpha = 1;
        card(c, cx, cy, 800, 500, rot, { s: sc, a: Math.min(1, k * 2), margin: false });
        c.translate(cx, cy); c.rotate(rot); c.scale(sc, sc); c.globalAlpha = Math.min(1, k * 2);
        const x0 = -352, y0 = -170;
        c.font = font(SERIF(600), 92); c.fillStyle = TYPE_INK; c.textAlign = 'left'; c.fillText('Magnitude', x0, y0 - 6);
        typed(c, 'LICENCE   Apache-2.0', x0, y0 + 62, 38, MONO(600), TYPE_INK, t, tA - 0.15, 30);
        // the proof lines are typed in the pause before "with over 23,000" (14.9-16.7 s); only the digits of the stars wait for the word
        typed(c, 'STARS', x0, y0 + 124, 38, MONO(600), TYPE_INK, t, tA + 0.6, 22);
        const stars = Math.round(23458 * prg(t, tS - 0.1, tS + 1.3, ease.outCubic));
        if (t > tS - 0.2) { c.font = font(MONO(600), 38); c.fillStyle = TYPE_INK; c.textAlign = 'left'; c.fillText(stars.toLocaleString('en-US'), x0 + measure('STARS     ', MONO(600), 38, 0), y0 + 124); }
        typed(c, 'AS OF     21 DEC 2026', x0, y0 + 186, 38, MONO(600), TYPE_INK, t, tA + 0.9, 34);
        typed(c, 'SOURCE    magnitudedev/magnitude', x0, y0 + 244, 31, MONO(500), TYPE_INK, t, tA + 1.5, 34);
        stamp(c, 'FREE & OPEN SOURCE', 120, 176, 30, 0.07, t, tF, { col: '#2D8A5F' });
        c.restore();
        tagLine(c, 'DATA: GITHUB · NOT AFFILIATED WITH MAGNITUDE AI INC.', cx, 470 + 330, { align: 'center', a: Math.min(1, k) * (1 - prg(t, tOut, tOut + 0.2)), size: 26 });
      }
    }

    // ---- 3: the trick (labels over the wall)
    {
      const tH = wt(3, 'hundreds', 0, 0.35), t5 = wt(3, '5%', 0, 0.62);
      // the wall is back from the whip (18.6 s): its tag stays on until the plate that says it too comes up
      const aTag = prg(t, L[3]! - 0.1, L[3]! + 0.3) * (1 - prg(t, tH - 0.4, tH - 0.1));
      if (aTag > 0.01) tagLine(c, 'ILLUSTRATION · AN AI MODEL DRAWN AS A LIBRARY', 36, 232, { a: aTag, size: 26 });
      // the claim stays up until the camera has pulled back (the "5 %" is the key sentence of the piece)
      const a3 = prg(t, L[3]! + 0.2, L[3]! + 0.7) * (1 - prg(t, L[4]! + 0.6, L[4]! + 1.0));
      if (a3 > 0.01) {
        plate(c, 'A MODEL WITH 384 EXPERTS', 520, 174, 34, { a: a3 * prg(t, tH - 0.4, tH + 0.1), sub: 'ILLUSTRATION · EACH BOOK IS ONE EXPERT', tone: 'ink', subSize: 30 });
        const n = (this.T.pulseA.filter((p) => t >= p).length);
        const pa = a3 * prg(t, t5 - 0.15, t5 + 0.35);
        plate(c, 'ABOUT 5% AWAKE PER TOKEN', 1450, 174, 34, { a: pa, sub: 'THE PROJECT SAYS · HERE 19 OF 384 LIT', tone: 'brass', subSize: 30 });
        if (n > 0 && pa > 0.1) {
          c.save(); c.globalAlpha = pa; c.fillStyle = 'rgba(8,17,14,0.7)'; rrect(c, 1450 - 110, 256, 220, 50, 25); c.fill(); c.font = font(SANS(800, 100), 36); c.fillStyle = BONE; c.textAlign = 'center'; c.fillText(`TOKEN ${n}`, 1450, 292); c.restore();
        }
      }
    }

    // ---- 4: tiers
    {
      const a4 = prg(t, L[4]! + 1.2, L[4]! + 1.7) * (1 - prg(t, L[5]! - 0.4, L[5]! + 0.1));
      if (a4 > 0.01) {
        const tG = wt(4, 'graphics', 0, 0.3), tR = wt(4, 'RAM', 0, 0.5), tSSD = wt(4, 'SSD', 0, 0.8), tF = wt(4, 'fetches', 0, 0.9);
        const hp = this.at(DESK.hutchX, DESK.top - DESK.hutchRows * DESK.hutchRow - 40, D.desk, cam);
        const cp = this.at(CART.x, CART.top - 3 * CART.shelf - 70, D.cart, cam);
        const wp = this.at(WALL_CX, WALL_Y + 10, D.wall, cam);
        plate(c, 'GRAPHICS MEMORY', hp.x, Math.max(120, hp.y), 32, { a: a4 * pop(t, tG - 0.3, 0.3), sub: 'THE BUSIEST EXPERTS', subSize: 28 });
        plate(c, 'RAM', cp.x, Math.max(120, cp.y), 32, { a: a4 * pop(t, tR - 0.3, 0.3), sub: 'THE NEXT TIER', subSize: 28 });
        plate(c, 'SSD · THE STACKS', wp.x + 60, Math.max(190, wp.y - 20), 32, { a: a4 * pop(t, tSSD - 0.3, 0.3), tone: 'ink', sub: 'THE REST', subSize: 28 });
        tagLine(c, 'ILLUSTRATION · THE PROJECT\'S THREE TIERS, DRAWN AS A LIBRARY', 960, 884, { a: a4, align: 'center', size: 26 });
        if (t > tF - 0.1) {
          const rs = this.at(DESK.hutchX, DESK.top - 3 * DESK.hutchRow - 60, D.desk, cam);
          const fa = a4 * prg(t, tF - 0.1, tF + 0.4);
          tagLine(c, "NEXT TOKEN'S EXPERTS ARRIVE EARLY", Math.min(1500, rs.x + 30), Math.min(850, rs.y + 32), { a: fa, align: 'center', size: 26, col: EMBER });
        }
      }
    }

    // ---- 5: the benchmark cards
    this.cards(c, f);
    // ---- 6: setup slips
    this.slips(c, f);
    // ---- 7-9: the catch
    this.catchCards(c, f);
    // ---- 10: payoff
    this.outro(c, f);
  }

  // ------------------------------------------------------------------------------------------------------------------ the project's own benchmark rows on index cards
  cards(c: C, f: Frame) {
    const t = f.t, L = this.L;
    // the cards stay through the pause after line 5 and are swept out (down and left) before the first slip lands on "app"
    const t0 = L[5]!, tEnd = this.E[5]! + 0.25;
    if (t < t0 - 0.2 || t > tEnd + 0.6) return;
    const w5 = (q: string, nth = 0, fb = 0.5) => this.wt(5, q, nth, fb);
    // a card is filled in as it is spoken: each line is typed on its word, the number rolls up on its own and fills a bar (80 tokens a second = the full width, one scale for all three)
    const rv = (s: string, ts: number, cps = 46) => (t < ts ? '' : s.slice(0, Math.min(s.length, Math.floor((t - ts) * cps) + 1)));
    const rows = [
      { x: 360, who: 'RTX 3060 · 12 GB', hw: '+ 32 GB RAM · PCIe 4.0 SSD', model: 'QWEN 4 35B A3B', size: '44 GB MODEL', v: 77, tp: w5('12', 0, 0.2) - 0.1, th: w5('RTX') + 0.1, tm: w5('runs') - 0.25, ts: w5('44') - 0.2, tn: w5('77', 0, 0.5) - 0.1 },
      { x: 960, who: 'MAC MINI M5 PRO · 48 GB', hw: 'UNIFIED MEMORY · INTERNAL SSD', model: 'QWEN 3.8 FLASH NEXT', size: '66 GB MODEL · 2-BIT', v: 56, tp: w5('Mac', 0, 0.62) - 0.3, th: w5('Mac') + 0.05, tm: w5('66') - 0.1, ts: w5('66') + 0.2, tn: w5('56.', 0, 0.9) - 0.2 },
      { x: 1560, who: 'RTX 5090 · 32 GB', hw: '+ 64 GB RAM · PCIe 5.0 SSD', model: 'DEEPSEEK V4.1 FLASH', size: '249 GB MODEL · 2-BIT', v: 31, tp: L[5]! + 0.15, th: L[5]! + 0.5, tm: L[5]! + 0.75, ts: L[5]! + 1.0, tn: L[5]! + 0.45 },
    ];
    rows.forEach((r, i) => {
      const k = pop(t, r.tp, 0.5);
      if (k <= 0) return;
      const ot = tEnd + 0.04 * i, out = prg(t, ot, ot + 0.4, ease.inCubic), fl = flt(t, 2 + i);
      const rise = (1 - Math.min(1, k)) * 90, cy = 468 + rise + out * 300 + fl.dy, cx = r.x - out * 180;
      const rot = (i - 1) * 0.03 * (1 - 0.3 * Math.min(1, k)) + fl.dr - out * 0.07, al = Math.min(1, k * 2) * (1 - out);
      const sk = 0.85 + 0.15 * Math.min(1, k);
      card(c, cx, cy, 520, 560, rot, { s: sk, a: al, ruled: false });
      c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(sk, sk); c.globalAlpha = al;
      c.textAlign = 'left';
      c.font = font(SANS(800, 100), fitSize(r.who, SANS(800, 100), 40, 452)); c.fillStyle = TYPE_INK; c.fillText(r.who, -226, -214);
      c.font = font(MONO(600), fitSize(r.hw, MONO(600), 26, 452)); c.fillStyle = 'rgba(43,33,24,0.8)'; c.fillText(rv(r.hw, r.th), -226, -170);
      c.strokeStyle = 'rgba(43,33,24,0.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-226, -146); c.lineTo(226, -146); c.stroke();
      c.font = font(MONO(700), fitSize(r.model, MONO(700), 30, 452)); c.fillStyle = TYPE_INK; c.fillText(rv(r.model, r.tm), -226, -100);
      c.font = font(MONO(600), fitSize(r.size, MONO(600), 28, 452)); c.fillStyle = 'rgba(160,60,40,0.95)'; c.fillText(rv(r.size, r.ts), -226, -58);
      const q = prg(t, r.tn - 0.1, r.tn + 0.9, ease.outCubic), n = Math.round(r.v * q);
      const live = t > r.tn - 0.12, land = r.tn + 0.85;
      const ps = t > land ? 1 + 0.07 * Math.exp(-(t - land) / 0.14) : 1;
      c.save(); c.translate(0, 142); c.scale(ps, ps);
      c.font = font(SANS(800, 100), 210); c.textAlign = 'center'; c.fillStyle = live ? TYPE_INK : 'rgba(43,33,24,0.22)';
      if (live) c.fillText(`${n}`, 0, 0); else c.fillRect(-48, -64, 96, 7);   // a thin dash, not a bar, until the number starts
      c.restore();
      c.textAlign = 'center';
      c.font = font(MONO(700), 34); c.fillStyle = 'rgba(43,33,24,0.85)'; c.fillText('TOKENS A SECOND', 0, 192);
      c.fillStyle = 'rgba(43,33,24,0.14)'; rrect(c, -226, 208, 452, 14, 7); c.fill();
      if (live) { c.fillStyle = '#C98A2A'; rrect(c, -226, 208, Math.max(14, 452 * Math.min(1, (r.v * q) / 80)), 14, 7); c.fill(); }
      else { c.fillStyle = 'rgba(255,255,255,0.45)'; rrect(c, -226 + ((t * 0.9 + i * 0.3) % 1) * 360, 208, 92, 14, 7); c.fill(); }
      c.font = font(MONO(600), 25); c.fillStyle = 'rgba(43,33,24,0.62)'; c.fillText('DECODE · 4K-TOKEN CODING PROMPT', 0, 252);
      c.restore();
    });
    const a = prg(t, t0, t0 + 0.5) * (1 - prg(t, tEnd - 0.05, tEnd + 0.25));
    tagLine(c, "THE PROJECT'S OWN BENCHMARK · magnitude.dev/benchmarks · v0.3.20 · ONE STREAM · AS OF 21 DEC 2026", 960, 884, { a, align: 'center', size: 26 });
  }

  // ------------------------------------------------------------------------------------------------------------------ setup: three borrower slips
  slips(c: C, f: Frame) {
    const t = f.t, L = this.L;
    // the slips stay through the end of line 6 and are swept out before "The catch" lands
    const t0 = L[6]!, tEnd = this.E[6]! + 0.25;
    if (t < t0 - 0.2 || t > tEnd + 0.6) return;
    const w6 = (q: string, nth = 0, fb = 0.5) => this.wt(6, q, nth, fb);
    const tAgents = w6('Agents', 0, 0.5), tClick = w6('click', 0, 0.85), tClaude = w6('Claude', 0, 0.3), tCodex = w6('Codex', 0, 0.5), tHermes = w6('Hermes', 0, 0.6);
    const rv = (s: string, ts: number, cps = 40) => (t < ts ? '' : s.slice(0, Math.min(s.length, Math.floor((t - ts) * cps) + 1)));
    const S = [
      { x: 380, n: '1', h: 'INSTALL THE APP', b: ['macOS · Windows · Linux', 'download the installer'], t: w6('app', 0, 0.1), tk: w6('app', 0, 0.1) + 0.5 },
      { x: 960, n: '2', h: 'IT MEASURES YOUR MACHINE', b: ['and recommends up to', 'three models that run well'], t: w6('measures', 0, 0.2) + 0.2, tk: w6('recommends', 0, 0.5) + 0.5 },
      { x: 1540, n: '3', h: 'CONNECT AN AGENT', b: ['', 'one click, the project says'], t: tAgents - 0.2, tk: tClick + 0.3 },
    ];
    S.forEach((s, i) => {
      const k = pop(t, s.t, 0.45);
      if (k <= 0) return;
      // dealt in from the right one after the other, swept out down and to the left
      const ot = tEnd + 0.05 * i, out = prg(t, ot, ot + 0.4, ease.inCubic), fl = flt(t, 6 + i);
      const cx = s.x + (1 - k) * 620 - out * 180, cy = 470 + out * 300 + fl.dy;
      const rot = (i - 1) * -0.025 + (1 - Math.min(1, k)) * 0.08 + fl.dr - out * 0.07, al = Math.min(1, k * 2) * (1 - out);
      const sk = 0.85 + 0.15 * Math.min(1, k);
      card(c, cx, cy, 500, 520, rot, { s: sk, a: al, ruled: true });
      c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(sk, sk); c.globalAlpha = al;
      c.textAlign = 'left';
      c.font = font(SERIFI(600), 190); c.fillStyle = 'rgba(160,60,40,0.9)'; c.fillText(s.n, -216, -52);
      c.font = font(SANS(800, 100), fitSize(s.h, SANS(800, 100), 34, 440)); c.fillStyle = TYPE_INK; c.fillText(s.h, -216, 56);
      c.strokeStyle = 'rgba(43,33,24,0.22)'; c.lineWidth = 3.5; c.beginPath(); c.arc(168, -170, 36, 0, TAU); c.stroke();
      if (i < 2) {
        c.font = font(MONO(600), fitSize(s.b[0]!, MONO(600), 28, 440)); c.fillStyle = 'rgba(43,33,24,0.85)'; c.fillText(s.b[0]!, -216, 118);
        c.font = font(MONO(600), fitSize(s.b[1]!, MONO(600), 28, 440)); c.fillText(s.b[1]!, -216, 160);
      } else {
        // the three agents arrive as chips on their spoken names; the cursor presses the ring on "click" and the tick is drawn
        const cw = this.chip(c, 'Claude Code', -216, 100, t, tClaude - 0.05);
        this.chip(c, 'Codex', -216 + cw + 12, 100, t, tCodex - 0.05);
        this.chip(c, 'Hermes', -216, 154, t, tHermes - 0.05);
        c.font = font(MONO(600), fitSize(s.b[1]!, MONO(600), 28, 440)); c.fillStyle = 'rgba(43,33,24,0.85)'; c.textAlign = 'left'; c.fillText(rv(s.b[1]!, tClick - 0.4), -216, 216);
        const cu = prg(t, tClick - 0.8, tClick - 0.05, ease.inOutCubic), ca = prg(t, tClick - 0.8, tClick - 0.6) * (1 - prg(t, tClick + 0.5, tClick + 0.8));
        const press = t > tClick - 0.04 && t < tClick + 0.16 ? 1 - Math.abs(t - tClick - 0.06) / 0.1 : 0;
        if (t > tClick && t < tClick + 0.5) { const q = (t - tClick) / 0.5; c.strokeStyle = `rgba(45,138,95,${0.55 * (1 - q)})`; c.lineWidth = 4; c.beginPath(); c.arc(168, -170, 36 + 26 * q, 0, TAU); c.stroke(); }
        if (ca > 0.01) { c.save(); c.globalAlpha *= ca; this.cursor(c, lerp(210, 176, cu), lerp(250, -150, cu), clamp(press)); c.restore(); }
      }
      tick(c, 168, -170, 36, '#2D8A5F', t, s.tk);
      c.restore();
    });
    const a = prg(t, t0 + 0.4, t0 + 0.8) * (1 - prg(t, tEnd - 0.05, tEnd + 0.25));
    tagLine(c, 'ILLUSTRATION · STEPS FROM THE PROJECT\'S QUICK-START DOCS, NOT THE APP\'S REAL SCREENS', 960, 884, { a, align: 'center', size: 26 });
  }

  /** an agent chip popping on its spoken name (slip-local coordinates, left edge x, centre y); returns its width so the next chip can follow */
  chip(c: C, s: string, x: number, y: number, t: number, tp: number) {
    const w = measure(s, MONO(700), 26, 0) + 30, k = pop(t, tp, 0.3);
    if (k <= 0) return w;
    const sc = 0.7 + 0.3 * Math.min(1.15, k);
    c.save(); c.translate(x + w / 2, y); c.scale(sc, sc); c.globalAlpha *= Math.min(1, k * 2);
    c.fillStyle = 'rgba(43,33,24,0.92)'; rrect(c, -w / 2, -23, w, 46, 23); c.fill();
    c.fillStyle = PAPER.warm; c.font = font(MONO(700), 26); c.textAlign = 'center'; c.fillText(s, 0, 9);
    c.restore();
    return w;
  }

  /** a mouse arrow, tip at (x, y); press 0..1 squeezes it */
  cursor(c: C, x: number, y: number, press: number) {
    c.save(); c.translate(x, y); c.scale(1.5 - 0.15 * press, 1.5 - 0.15 * press);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 22); c.lineTo(5.5, 17); c.lineTo(9.4, 26); c.lineTo(13.6, 24.2); c.lineTo(9.8, 15.5); c.lineTo(16.5, 15.5); c.closePath();
    c.fillStyle = '#1B1B1B'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#FFFFFF'; c.lineJoin = 'round'; c.stroke();
    c.restore();
  }

  // ------------------------------------------------------------------------------------------------------------------ the honest catch
  catchCards(c: C, f: Frame) {
    const t = f.t, L = this.L;
    const t0 = L[7]!, tEnd = Math.min(L[10]! - 0.15, this.E[9]! + 0.25);
    if (t < t0 - 0.3 || t > tEnd + 0.8) return;
    // the gauge card is held for 2 s after the bars land, then lifts out of the top of the frame before "Still:" (up, so it never crosses the captions; it does not fade over the re-lit library)
    const out = prg(t, tEnd, tEnd + 0.55, ease.inQuad);
    const shake = (tt: number, a = 5) => (t > tt && t < tt + 0.25 ? a * Math.exp(-(t - tt) / 0.07) * Math.sin((t - tt) * 70) : 0);
    // card A: the catch, over the whole of line 7 (it slides out left in the pause before "A slower SSD")
    {
      const tOwn = this.wt(7, 'own', 0, 0.3), tStream = this.wt(7, 'stream', 0, 0.6), tBig = this.wt(7, 'biggest', 0, 0.8);
      const k = pop(t, t0 - 0.1, 0.45), fl = flt(t, 9), gone = prg(t, this.E[7]! + 0.25, this.E[7]! + 0.65, ease.inCubic);
      const cx = 620 + shake(tOwn + 0.44, 8) - gone * 420, cy = 500 + (1 - Math.min(1, k)) * 100 + fl.dy;
      if (k > 0 && gone < 1) {
        const al = Math.min(1, k * 2) * (1 - gone), rot = -0.02 + fl.dr - gone * 0.05;
        card(c, cx, cy, 900, 660, rot, { s: 0.9 + 0.1 * Math.min(1, k), a: al, ruled: true });
        c.save(); c.translate(cx, cy); c.rotate(rot); c.globalAlpha = al;
        c.font = font(SERIFI(600), 124); c.fillStyle = '#A8362B'; c.textAlign = 'left'; c.fillText('The catch', -400, -205);
        typed(c, "1  THE PROJECT'S OWN NUMBERS", -400, -100, 40, MONO(700), TYPE_INK, t, tOwn - 0.85, 40);
        typed(c, 'same page: 249 GB model on an RTX 3060 = 6 tok/s', -400, -62, 25, MONO(500), 'rgba(43,33,24,0.75)', t, tOwn + 0.4, 50);
        typed(c, '2  ONE STREAM, ONE CODING PROMPT', -400, -6, 40, MONO(700), TYPE_INK, t, tStream - 0.5, 40);
        typed(c, '4k-token prompt · speculative decoding on · v0.3.20', -400, 36, 25, MONO(500), 'rgba(43,33,24,0.75)', t, tStream + 0.4, 50);
        typed(c, '3  THE BIGGEST MODELS: 2-BIT', -400, 106, 40, MONO(700), TYPE_INK, t, tBig - 0.1, 40);
        typed(c, 'docs: a bigger quant is closer to the original model', -400, 148, 25, MONO(500), 'rgba(43,33,24,0.75)', t, tBig + 0.1, 50);
        stamp(c, 'ITS OWN NUMBERS', 150, 232, 40, -0.08, t, tOwn + 0.3, { sub: 'NOT TESTED BY US' });
        c.restore();
      }
    }
    // card B: slow drive, users report less (line 8); it slides out in the pause before "And open models"
    {
      const tSSD = this.wt(8, 'SSD', 0, 0.25), tUsers = this.wt(8, 'users', 0, 0.62);
      const k = pop(t, L[8]! - 0.1, 0.45), fl = flt(t, 11), gone = prg(t, this.E[8]! + 0.9, this.E[8]! + 1.3, ease.inCubic);
      const cx = 1220 + shake(tUsers + 0.44, 8) - gone * 460, cy = 480 + (1 - Math.min(1, k)) * 100 + fl.dy;
      if (k > 0 && gone < 1) {
        const al = Math.min(1, k * 2) * (1 - gone), rot = 0.025 + fl.dr - gone * 0.05;
        card(c, cx, cy, 860, 680, rot, { s: 0.9 + 0.1 * Math.min(1, k), a: al, ruled: true });
        c.save(); c.translate(cx, cy); c.rotate(rot); c.globalAlpha = al;
        c.textAlign = 'left';
        c.font = font(SERIFI(600), 96); c.fillStyle = '#A8362B'; c.fillText('Slow drive', -380, -225);
        typed(c, 'SLOWER SSD  >  SLOWER WORDS', -380, -150, 38, MONO(700), TYPE_INK, t, tSSD - 0.2, 40);
        typed(c, "the project's note: experts it does not hold", -380, -108, 27, MONO(500), 'rgba(43,33,24,0.8)', t, tSSD + 0.5, 50);
        typed(c, 'are read from the SSD as they are needed', -380, -72, 27, MONO(500), 'rgba(43,33,24,0.8)', t, tSSD + 0.9, 50);
        c.font = font(SERIFI(600), 96); c.fillStyle = '#A8362B'; if (t > tUsers - 0.2) c.fillText('Users report less', -380, 20);
        typed(c, 'OPEN ISSUES ON ITS TRACKER REPORT', -380, 86, 33, MONO(700), TYPE_INK, t, tUsers - 0.1, 40);
        typed(c, "SPEEDS BELOW THE APP'S ESTIMATE", -380, 128, 33, MONO(700), TYPE_INK, t, tUsers + 0.5, 40);
        typed(c, '#460 · #532 · #383 · open on 21 Dec', -380, 172, 27, MONO(500), 'rgba(43,33,24,0.75)', t, tUsers + 0.85, 50);
        stamp(c, 'YOUR MILEAGE VARIES', 120, 262, 32, 0.05, t, tUsers + 0.3, {});
        c.restore();
      }
    }
    // card C: the gauge (line 9): the scale first (two empty tracks and the 100 % mark on "frontier"), then both bars fill and count up and land on "70%"
    {
      const tFr = this.wt(9, 'frontier', 0, 0.3), tScale = this.wt(9, 'scale', 0, 0.55), tSev = this.wt(9, '70%', 0, 0.85);
      const k = pop(t, L[9]!, 0.45), fl = flt(t, 13);
      if (k > 0) {
        const cx = 960 + shake(tSev + 0.24, 8) + out * 140, cy = 480 + (1 - Math.min(1, k)) * 100 - out * 1000 + fl.dy, al = Math.min(1, k * 2), rot = -0.01 + fl.dr - out * 0.05;
        card(c, cx, cy, 1200, 640, rot, { s: 0.9 + 0.1 * Math.min(1, k), a: al, ruled: false });
        c.save(); c.translate(cx, cy); c.rotate(rot); c.globalAlpha = al;
        c.textAlign = 'left'; c.font = font(SERIFI(600), 92); c.fillStyle = '#A8362B'; c.fillText('Open is not frontier', -530, -218);
        typed(c, "THE PROJECT'S OWN SCALE: FRONTIER MODEL = 100 %", -530, -156, 30, MONO(700), 'rgba(43,33,24,0.9)', t, tFr - 0.3, 62);
        typed(c, "its % of the frontier model, based on Epoch AI's Capabilities Index", -530, -121, 25, MONO(500), 'rgba(43,33,24,0.72)', t, tFr + 0.6, 70);
        typed(c, "70 % = the project's own estimate · 43 % = rated by Epoch AI", -530, -86, 25, MONO(500), 'rgba(43,33,24,0.72)', t, tScale - 0.5, 70);
        gauge(c, -530, -4, 1060, 46, 0.70, '#C98A2A', 'DEEPSEEK V4.1 FLASH · ITS TOP MODEL', t, tScale, { dur: tSev + 0.01 - tScale, tTrack: tFr + 0.1 });
        gauge(c, -530, 136, 1060, 46, 0.43, '#C98A2A', 'QWEN4 35B-A3B · THE 44 GB ROW', t, tScale + 0.3, { dur: tSev + 0.01 - tScale - 0.3, tTrack: tFr + 0.1 });
        const kf = pop(t, tFr, 0.35);
        if (kf > 0) {
          c.save(); c.globalAlpha *= Math.min(1, kf * 2);
          c.strokeStyle = 'rgba(43,33,24,0.7)'; c.lineWidth = 3; c.setLineDash([8, 7]); c.beginPath(); c.moveTo(538, -46); c.lineTo(538, 196); c.stroke(); c.setLineDash([]);
          c.font = font(MONO(700), 26); c.fillStyle = 'rgba(43,33,24,0.9)'; c.textAlign = 'right'; c.fillText('FRONTIER = 100 %', 538, 220);
          c.restore();
        }
        c.textAlign = 'left';
        c.font = font(MONO(500), 25); c.fillStyle = 'rgba(43,33,24,0.72)'; c.fillText('Source: magnitude.dev/models · 21 Dec 2026', -530, 252); c.fillText('Not affiliated with any model maker named.', -530, 286);
        stamp(c, 'OPEN IS NOT FRONTIER', 345, 262, 26, 0.06, t, tSev + 0.1, {});
        c.restore();
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------------------ payoff and the subscribe card
  outro(c: C, f: Frame) {
    const t = f.t, L = this.L;
    const t0 = L[10]!;
    if (t < t0 - 0.1) return;
    const tSub = this.wt(10, 'Subscribe', 0, 0.62);
    // the three promises are three brass plates, each set down on its spoken word; they are gone before the subscribe card rises
    const aOut = 1 - prg(t, tSub - 0.65, tSub - 0.3);
    const P = [{ s: 'FREE', tp: this.wt(10, 'free', 0, 0.2) }, { s: 'PRIVATE', tp: this.wt(10, 'private', 0, 0.4) }, { s: 'NO TOKEN BILL', tp: this.wt(10, 'no', 0, 0.55) }];
    const ws = P.map((p) => measure(p.s, SANS(800, 100), 48, 4.8) + 77), gap = 30;
    let x = W / 2 - (ws.reduce((a, b) => a + b, 0) + gap * (P.length - 1)) / 2;
    P.forEach((p, i) => {
      const k = pop(t, p.tp - 0.05, 0.3);
      if (k > 0) plate(c, p.s, x + ws[i]! / 2, 330, 48, { a: Math.min(1, k * 2) * aOut, s: 0.8 + 0.2 * Math.min(1.12, k) });
      x += ws[i]! + gap;
    });
    const aS = prg(t, P[2]!.tp, P[2]!.tp + 0.4) * aOut;
    if (aS > 0.01) tagLine(c, 'THE PROJECT SAYS · APACHE-2.0', W / 2, 410, { a: aS, align: 'center', size: 28 });
    // the library is still the drawing
    tagLine(c, 'ILLUSTRATION · AN AI MODEL DRAWN AS A LIBRARY', W / 2, 884, { a: prg(t, t0 + 0.3, t0 + 0.7), align: 'center', size: 26 });
    // the card leaves 1.5 s before the end so the last seconds are the lit library, not a held frame
    if (t >= tSub - 0.1) subscribe(c, t, tSub - 0.1, this.ctx.end - 1.5, { x: W / 2, y: 470, s: 0.95, dark: true });
  }

  // ------------------------------------------------------------------------------------------------------------------ captions and the reminder
  override top(c: C, f: Frame) {
    const t = f.t, L = this.L;
    // a soft floor under the captions
    const g = c.createLinearGradient(0, H - 230, 0, H);
    g.addColorStop(0, 'rgba(6,12,10,0)'); g.addColorStop(1, 'rgba(6,12,10,0.7)');
    c.fillStyle = g; c.fillRect(0, H - 230, W, 230);
    drawCaps(c, this.caps, t, {
      cx: W / 2, y: 1004, rise: 14,
      word: (cx, d) => {
        cx.font = font(SERIF(600), d.size); cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
        cx.globalAlpha = d.a * (d.state === 'future' ? 0.5 : 1);
        cx.shadowColor = 'rgba(0,0,0,0.8)'; cx.shadowBlur = 16; cx.shadowOffsetY = 3;
        cx.fillStyle = d.state === 'on' ? EMBER : BONE;
        cx.fillText(d.s, d.x, d.y);
        cx.shadowBlur = 0; cx.shadowOffsetY = 0;
        if (d.state === 'on') { cx.fillStyle = rgba(BRASS.hot, 0.9); cx.fillRect(d.x, d.y + 10, d.w * Math.min(1, d.k * 1.4), 4); }
        cx.globalAlpha = 1;
      },
    });
    // the small subscribe reminder in a quiet corner at ~60 % of the runtime; it leaves 0.25 s early and sits at y 125 so its drop-away never lands on slip 3's top edge
    const tm = this.ctx.end * 0.6;
    if (t >= tm && t < tm + 2.4) subscribe(c, t, tm, tm + 1.95, { x: 1660, y: 125, s: 0.5, dark: true });
  }

  override post(f: Frame): PostOverrides {
    const t = f.t, end = this.ctx.end;
    const fade = prg(t, end - 0.9, end - 0.05, ease.inOutCubic);
    return { bloom: 0.5, bloomThreshold: 0.95, halation: 0.3, grain: 0.05, vignette: 0.4, ca: 0.4, fade };
  }
}
