// The Argus Short: why did your PC freeze yesterday? One slide under a microscope (theme `lens`, see lens.ts).
//   hook    0.0   a round field of organisms pulls into focus; "froze": everything stops and frosts over; "which program did it?": pen rings on the suspects
//   strip   4.7   the iris opens; a glass slide with a 30-day history: Task Manager's 60 s is a speck, Argus keeps 30 days
//   cards  11.2   the logo scrolls (a sample every 5 s), then the five real metric cards land on their words
//   spike  16.0   the real History page: the pointer clicks the spike, 15:05-15:20 is selected, the busiest processes list; the dark field flips on for the culprit
//   catch  22.0   the lamp is back: three slides, three honest catches
//   cta    29.3   the video card, the subscribe card, the iris closes, focus racks out: the last frame is the first frame (loop)
// All UI is the README demo's own illustrative data (tagged ILLUSTRATION); see script.json notes and batch/argus/FACTS.md.
import type { Frame, PostOverrides } from '@engine/scene';
import type { LineBatch } from '@engine/lines';
import { font } from '@engine/type';
import { keys, noise1, pulse, type Key } from '@engine/util';
import { subscribe } from '@kit/_subscribe';
import { pointer } from '@kit/_ui';
import {
  Lens, CX, CY, R0, BONE, ASH, PINK, EMBER, PEN, MONOB, CAPF, TAU, clamp, ease, hash, lerp, sm, rgba,
  penWrite, penRing, penWidth, paperLabel, softShadow, tagPill, glassShine,
} from '@ep/lens';
import { buildSwarm, drawOrg, orgPos, setPeriod, STAIN, type Org } from '@ep/organisms';
import { METRICS, metricCard, historyWindow, bigRow, appIcon, argusLogo, U } from '@ep/argusui';

type C = CanvasRenderingContext2D;
const rr = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

// the History window on screen (432 x 260 units), and the magnified top row under it
const HS = 1.94, HX = 56, HY = 545;
const winPt = (ux: number, uy: number): [number, number] => [HX + ux * HS, HY + uy * HS];
const CAL = { x: 60, y: HY + 260 * HS + 34, w: 840, h: 128 };
const CAL_ICON: [number, number] = [CAL.x + 28 + 32, CAL.y + 32 + 32];
// the glass slide with the 30-day history and its dark chart inset
const SX = 30, SY = 600, SW = 870, SH = 330;
const IX = SX + 190, IY = SY + 36, IW = SW - 190 - 30, IH = SH - 72;
const LOGO_SLOT: [number, number] = [SX + 100, SY + SH / 2];
const LOGO_BUG: [number, number] = [800, 196];
const seq = (k: number) => (k < 6 ? [1, 2, 1, 3, 2, 4][k]! : 1 + Math.floor(hash(k, 3) * 4));

export default class ArgusShort extends Lens {
  swarm: Org[] = [];
  tmTab = new Float32Array(0);
  Pm = 1;
  T: Record<string, number> = {};
  spikeData: number[] = [];
  needles: { a: number; len: number; w: number; br: number[] }[] = [];
  /** hairline fractures of the frozen glass (points relative to the field centre, from the rim inwards) */
  cracks: [number, number][][] = [];
  suspects = [0, 1, 3, 5];
  /** caption chunks per line (words): no orphans, one idea per plate */
  override capPlan = [[2, 3, 2, 2], [3, 2, 2, 2, 2, 2, 3], [3, 3, 2, 3], [3, 3, 2, 3, 2, 2], [2, 2, 2, 3, 3, 3, 4], [3, 2, 3, 2, 2]];

  build() {
    this.take('Which program', ['which', 'program', 'froze', 'your', 'pc', 'yesterday', 'afternoon', ['argus0', 'argus'], ['rem0', 'remembers']]);
    this.take("Task Manager's charts", [['task1', 'task'], 'managers', 'charts', 'go', 'back', ['n60', '60'], ['seconds1', 'seconds'], 'but', 'argus', ['task2', 'task', 1], 'free', 'manager', 'remembers', ['n30', '30'], 'days']);
    this.take('Every 5 seconds', ['every', '5', ['seconds2', 'seconds'], ['rec1', 'records'], 'cpu', 'memory', 'disk', 'network', 'gpu']);
    this.take('Click the spike', ['click', 'spike', 'list', 'busiest', 'processes', 'at', 'moment', 'theres', 'prime', 'suspect']);
    this.take('The catch', ['catch', 'windows', ['only1', 'only', 0], 'official', 'releases', 'arent', 'codesigned', 'yet', ['only2', 'only', 1], 'records', 'while', 'running', 'so', 'leave', ['onn', 'on']]);
    this.take('Full video', ['full', 'video', 'channel', 'subscribe', 'day']);
    const s = (k: string, d = 0) => this.s(k, d);
    const end = this.ctx.end, T = this.T;
    T.froze = s('froze', -0.03); T.thaw = s('argus0', -0.35); T.crack = T.thaw - 0.45; T.logo0 = s('argus0', -0.05);
    T.open1 = this.ls(1) - 0.55; T.strip = this.ls(1) - 0.4; T.stripOut = this.ls(2) - 0.15;
    T.tick = this.bar(T.stripOut + 0.3); T.cardsOut = this.ls(3) - 0.8;
    T.hist = this.ls(3) - 0.5; T.click = s('click', -0.05); T.sel = s('spike', 0.02);
    T.cul = s('theres', -0.25); T.drop = this.bar(T.cul); T.heroOut = this.bar(s('catch', -0.1)); T.imp2 = this.bar(s('running', 0.3));
    T.catchOut = this.beat(this.ls(5) - 0.7); T.fun = T.catchOut + 0.18; T.sub = s('subscribe', -0.8);
    T.end = end; T.close2 = end - 1.5;
    // motion time: the swarm swims fast until "froze", stops dead, and bursts back when the glass shatters
    const n = Math.ceil(end * 60) + 4;
    this.tmTab = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) {
      const t = i / 60, fr = sm(t, T.froze, T.froze + 0.14) * (1 - sm(t, T.thaw, T.thaw + 0.4));
      const warp = (1 + 1.4 * (1 - sm(t, T.froze - 0.05, T.froze + 0.1))) * (t >= T.thaw ? 1 + 2 * Math.exp(-(t - T.thaw) / 0.45) : 1);
      this.tmTab[i + 1] = this.tmTab[i]! + (warp / 60) * (1 - 0.97 * fr);
    }
    this.Pm = this.tmAt(end);
    setPeriod(this.Pm);
    this.swarm = buildSwarm(CX, CY, R0);
    // outer organisms for when the iris opens (they only ever show as bokeh behind the UI)
    const o0 = this.swarm.length;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + hash(i, 4) * 0.6, rho = 470 + 700 * Math.sqrt(hash(i, 5));
      const st = (['pink', 'purple', 'teal', 'blue', 'orange'] as const)[i % 5]!;
      this.swarm.push({ id: o0 + i, kind: 'cell', x: CX + Math.cos(a) * rho, y: CY + Math.sin(a) * rho * 1.25, r: 40 + 70 * hash(i, 6), stain: i === 4 ? 'orange' : st, layer: (i % 3 === 0 ? 2 : 0) as 0 | 2, seed: hash(i, 7) * 100, amp: 50 });
    }
    // frost needles: crystals from the rim with four branches each (a few long ones, many short), fading towards their tips
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * TAU + (hash(i, 1) - 0.5) * 0.05, long = i % 4 === 0;
      this.needles.push({ a, len: long ? 150 + 80 * hash(i, 2) : 50 + 110 * hash(i, 3), w: long ? 3.6 + 2.4 * hash(i, 4) : 2.2 + 1.7 * hash(i, 4), br: [0.26 + 0.1 * hash(i, 5), 0.46 + 0.1 * hash(i, 6), 0.64 + 0.08 * hash(i, 7), 0.8] });
    }
    // three fractures run in from the rim just before the glass shatters (each one a wobbling line with a side branch or two)
    for (let k = 0; k < 3; k++) {
      let a = [0.7, 2.45, 4.35][k]! + (hash(k, 31) - 0.5) * 0.3, r = R0;
      const main: [number, number][] = [];
      for (let j = 0; j <= 8; j++) { main.push([Math.cos(a) * r, Math.sin(a) * r]); r -= 40 + 26 * hash(k * 10 + j, 32); a += (hash(k * 10 + j, 33) - 0.5) * 0.34; }
      this.cracks.push(main);
      for (const j of [2, 5]) {
        const [bx, by] = main[j]!, dir = Math.atan2(by, bx) + Math.PI + (j === 2 ? 0.8 : -0.8) * (hash(k, 34) > 0.5 ? 1 : -1);
        this.cracks.push([[bx, by], [bx + Math.cos(dir) * 52, by + Math.sin(dir) * 52], [bx + Math.cos(dir + 0.3) * 104, by + Math.sin(dir + 0.3) * 104]]);
      }
    }
    // the strip's invented 30-day history: low load with bumps and a few spikes, the biggest one a day or so ago
    const N = 120;
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1);
      let v = 0.16 + 0.07 * noise1(i * 0.5, 3) + 0.05 * noise1(i * 1.7, 9);
      for (const [p, h, w] of [[0.1, 0.4, 0.012], [0.27, 0.55, 0.01], [0.44, 0.35, 0.012], [0.58, 0.62, 0.01], [0.71, 0.3, 0.014], [0.945, 0.95, 0.011]] as [number, number, number][]) v += h * Math.exp(-((x - p) ** 2) / (2 * w * w));
      this.spikeData.push(clamp(v, 0.05, 1));
    }
  }

  // ------------------------------------------------------------------ the schedules
  /** the music's bar line nearest to t (reveals and cuts sit on bar lines) */
  bar(t: number) {
    const d = this.ctx.audio.downbeats;
    return d.length ? d.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), d[0]!) : t;
  }
  /** the music's beat nearest to t */
  beat(t: number) {
    const d = this.ctx.audio.beats;
    return d.length ? d.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), d[0]!) : t;
  }
  tmAt(t: number) {
    const x = clamp(t, 0, this.tmTab.length - 2) * 60, i = Math.floor(x);
    return lerp(this.tmTab[i]!, this.tmTab[i + 1]!, x - i);
  }
  /** the focal plane: 0 = the mid layer is sharp; large = everything is a soft disc (frame 0 and the last frame match) */
  focus(t: number) {
    const T = this.T;
    return keys(t, [[0, 0.9], [0.6, 0, ease.outCubic], [T.open1, 0], [T.open1 + 0.5, 1.3], [T.close2 - 0.3, 1.3], [T.end, 0.9]] as Key[]);
  }
  override iris(t: number) {
    const T = this.T;
    return keys(t, [[T.open1, R0], [T.open1 + 0.75, 1500, ease.inOutCubic], [T.drop, 1500], [T.drop + 0.3, 620, ease.outCubic], [T.cul + 0.85, 392, ease.outQuad], [T.heroOut, 392], [T.heroOut + 0.4, 1500, ease.outCubic], [T.close2 - 0.2, 1500], [T.close2 + 0.95, R0, ease.inOutCubic]] as Key[]);
  }
  override dark(t: number) {
    const T = this.T;
    return keys(t, [[T.drop, 0], [T.drop + 0.14, 1, ease.outQuad], [T.heroOut, 1], [T.heroOut + 0.12, 0, ease.outQuad]] as Key[]);
  }
  override cold(t: number) { const T = this.T; return 0.85 * sm(t, T.froze, T.froze + 0.3) * (1 - sm(t, T.thaw, T.thaw + 0.5)); }
  override glow(t: number) { return sm(t, this.T.drop + 0.1, this.T.cul + 1.0) * (1 - sm(t, this.T.heroOut, this.T.heroOut + 0.08)); }
  /** a smooth camera sway that is periodic in the piece (so the loop seam is invisible) */
  sway(t: number): [number, number] {
    const p = (t / this.T.end) * TAU;
    return [16 * Math.sin(p * 3) + 7 * Math.sin(p * 7 + 1), 11 * Math.sin(p * 4 + 1) + 5 * Math.sin(p * 9)];
  }

  // ------------------------------------------------------------------ draw
  override draw(c: C, f: Frame) {
    const t = f.t;
    this.organisms(c, t);
    this.busy(c, t);
    this.ghost(c, t);
    this.frost(c, t);
    this.crack(c, t);
    this.flashDisc(c, t);
    this.mask(c, t);
    // the UI floats against the field (parallax): the bokeh's own sway a little reduced, and a slow tilt about the slide's middle; all periodic in the piece
    const cam = this.sway(t);
    const float = () => {
      c.translate(CX, 900); c.rotate(0.005 * Math.sin((t / this.T.end) * TAU * 4)); c.translate(-CX, -900);
      c.translate(0.8 * cam[0], 0.8 * cam[1]);
    };
    c.save(); float();
    this.slideStrip(c, t);
    this.stripMarks(c, t);
    this.cards(c, t);
    this.history(c, t);
    this.spikePen(c, t);
    this.logo(c, t);
    this.tickPen(c, t);
    c.restore();
    this.hero(c, t);
    c.save(); float();
    this.catches(c, t);
    this.funnel(c, t);
    c.restore();
    this.front(c, t);
    this.labelAndPen(c, t);
    this.tags(c, t);
  }

  /** out-of-focus cells close to the lens: a few big soft discs peeking in at the edges of the frame, over the UI and sliding faster than anything else (depth by parallax); periodic in the piece */
  front(c: C, t: number) {
    const a = sm(this.iris(t), 900, 1300) * (1 - this.dark(t));
    if (a <= 0.01) return;
    const cam = this.sway(t), u = (t / this.T.end) * TAU;
    const D: [number, number, number, string][] = [
      [-55, 560, 135, '#F29CC6'], [1000, 790, 120, '#A99BF2'], [1005, 1170, 165, '#7ED8C8'],
      [-30, 1240, 105, '#F7B38C'], [960, 340, 95, '#8FB4F4'], [-50, 900, 90, '#B7A5F4'],
    ];
    c.save();
    D.forEach(([bx, by, r, col], i) => {
      const x = bx + 2.4 * cam[0] + 34 * Math.sin(u * (2 + (i % 3)) + i * 1.7), y = by + 2.4 * cam[1] + 26 * Math.sin(u * (3 + (i % 2)) + i * 2.3);
      const g = c.createRadialGradient(x, y, r * 0.15, x, y, r);
      g.addColorStop(0, rgba(col, 0.12 * a)); g.addColorStop(0.82, rgba(col, 0.32 * a)); g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      c.lineWidth = 3; c.strokeStyle = rgba('#FFFFFF', 0.36 * a); c.beginPath(); c.arc(x, y, r * 0.86, 0, TAU); c.stroke();
    });
    c.restore();
  }

  organisms(c: C, t: number) {
    const tm = this.tmAt(t), fz = this.focus(t), cam = this.sway(t), dk = this.dark(t);
    const al = (1 - 0.8 * dk) * (this.iris(t) > 1000 ? 0.9 : 1);
    for (const layer of [0, 1, 2] as const) {
      for (const o of this.swarm) {
        if (o.layer !== layer) continue;
        drawOrg(c, o, tm, orgPos(o, tm, cam, this.Pm), clamp(11 * Math.abs(layer - 1 - fz), 0, 19), al);
      }
    }
  }

  /** faint barrel rings while the iris is open: the eyepiece never quite leaves the picture */
  ghost(c: C, t: number) {
    const a = sm(this.iris(t), 700, 1300) * (1 - this.dark(t));
    if (a <= 0.01) return;
    c.save(); c.translate(CX, CY);
    c.strokeStyle = `rgba(70,60,140,${0.16 * a})`; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 640, 0, TAU); c.stroke();
    c.strokeStyle = `rgba(70,60,140,${0.10 * a})`; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 676, 0, TAU); c.stroke();
    c.strokeStyle = `rgba(70,60,140,${0.18 * a})`;
    for (let i = 0; i < 72; i++) { const an = (i / 72) * TAU, l = i % 6 === 0 ? 20 : 9; c.beginPath(); c.moveTo(Math.cos(an) * 676, Math.sin(an) * 676); c.lineTo(Math.cos(an) * (676 + l), Math.sin(an) * (676 + l)); c.stroke(); }
    c.restore();
  }

  frost(c: C, t: number) {
    const T = this.T;
    // the crystals keep creeping while everything holds still, and a few of them glint
    const g = ease.outCubic(clamp((t - T.froze) / 0.5)) * (1 + 0.12 * clamp((t - T.froze - 0.5) / 2.0)), br = sm(t, T.thaw, T.thaw + 0.3);
    if (g <= 0 || br >= 1 || this.iris(t) > 600) return;
    c.save();
    const al = 1 - br;
    const gr = c.createRadialGradient(CX, CY, R0 - 260 * g, CX, CY, R0 + 2);
    gr.addColorStop(0, 'rgba(120,180,240,0)'); gr.addColorStop(0.6, `rgba(120,180,240,${0.30 * g * al})`); gr.addColorStop(1, `rgba(96,160,232,${0.88 * g * al})`);
    c.fillStyle = gr; c.beginPath(); c.arc(CX, CY, R0 + 2, 0, TAU); c.fill();
    c.strokeStyle = `rgba(240,248,255,${0.85 * g * al})`; c.lineWidth = 9; c.beginPath(); c.arc(CX, CY, R0 - 4, 0, TAU); c.stroke();
    c.lineCap = 'round';
    for (const nd of this.needles) {
      const L = nd.len * g, out = br * 40 * (0.5 + hash(nd.a, 3)), j = br * 0.35 * (hash(nd.a, 9) - 0.5);
      const a = nd.a + j, x0 = CX + Math.cos(a) * (R0 + out), y0 = CY + Math.sin(a) * (R0 + out);
      const ix = -Math.cos(a), iy = -Math.sin(a);
      const seg = (px: number, py: number, qx: number, qy: number, w: number, fa = 1) => {
        c.strokeStyle = `rgba(96,160,235,${0.34 * al * fa})`; c.lineWidth = w * 4.2; c.beginPath(); c.moveTo(px, py); c.lineTo(qx, qy); c.stroke();
        c.strokeStyle = `rgba(244,250,255,${0.95 * al * fa})`; c.lineWidth = w; c.beginPath(); c.moveTo(px, py); c.lineTo(qx, qy); c.stroke();
      };
      seg(x0, y0, x0 + ix * L * 0.55, y0 + iy * L * 0.55, nd.w);
      seg(x0 + ix * L * 0.55, y0 + iy * L * 0.55, x0 + ix * L, y0 + iy * L, nd.w * 0.7, 0.5);
      nd.br.forEach((k, bi) => {
        const bx = x0 + ix * L * k, by = y0 + iy * L * k, sgn = bi % 2 ? 1 : -1, ba = Math.atan2(iy, ix) + sgn * 0.8, bl = L * 0.3 * (1 - k * 0.45);
        seg(bx, by, bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl, nd.w * 0.7);
      });
    }
    // ice glints: four-point sparkles that twinkle on the crystals
    for (let i = 0; i < 14; i++) {
      const nd = this.needles[(i * 7) % this.needles.length]!, k = 0.35 + 0.55 * hash(i, 21), ph = hash(i, 22) * TAU;
      const tw = Math.pow(Math.max(0, Math.sin(t * 6 + ph)), 6) * al * Math.min(1, g);
      if (tw < 0.05) continue;
      const rr0 = R0 - nd.len * g * k, x = CX + Math.cos(nd.a) * rr0, y = CY + Math.sin(nd.a) * rr0, s = 14 + 16 * hash(i, 23);
      c.strokeStyle = `rgba(255,255,255,${0.95 * tw})`; c.lineWidth = 2.6;
      c.beginPath(); c.moveTo(x - s, y); c.lineTo(x + s, y); c.moveTo(x, y - s); c.lineTo(x, y + s); c.stroke();
      c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - s * 0.5, y - s * 0.5); c.lineTo(x + s * 0.5, y + s * 0.5); c.moveTo(x - s * 0.5, y + s * 0.5); c.lineTo(x + s * 0.5, y - s * 0.5); c.stroke();
    }
    c.restore();
  }

  /** the "busy" cursor of a hung Windows PC (a pointer and a spinning ring): the one literal PC specimen in the field. It pops in at the start, spins, stops dead at "froze" and shatters with the glass */
  busy(c: C, t: number) {
    const T = this.T;
    const kin = ease.outBack(clamp((t - 0.08) / 0.32), 1.3), kout = sm(t, T.thaw - 0.05, T.thaw + 0.3);
    if (kin <= 0.001 || kout >= 1) return;
    const cam = this.sway(t), px = 392 + cam[0] * 0.9, py = 596 + cam[1] * 0.9;
    const spin = 8.2 * (t < T.froze ? t : T.froze + 0.07 * (1 - Math.exp(-(t - T.froze) / 0.03)));
    const sc = Math.max(0, kin) * (1 + 0.28 * kout), al = 1 - kout;
    c.save(); c.globalAlpha = al;
    c.translate(px, py); c.scale(sc, sc);
    c.fillStyle = 'rgba(20,16,70,0.15)'; c.beginPath(); c.ellipse(-20, 84, 120, 20, 0, 0, TAU); c.fill();
    const R = 52;
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(40,150,230,0.20)'; c.lineWidth = 14; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke();
    const N = 26, span = TAU * 0.68;
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1);
      c.strokeStyle = `rgba(28,136,238,${0.1 + 0.9 * k * k})`; c.lineWidth = 14;
      c.beginPath(); c.arc(0, 0, R, spin + (i / N) * span, spin + ((i + 1.5) / N) * span); c.stroke();
    }
    c.restore();
    c.save(); c.globalAlpha = al;
    pointer(c, px - 128 * sc, py - 78 * sc, 2.2 * sc, '#FFFFFF', '#14152a', 0);
    c.restore();
  }

  /** three hairline fractures run in from the rim just before the glass shatters */
  crack(c: C, t: number) {
    const T = this.T;
    const k = clamp((t - T.crack) / 0.24), al = 1 - sm(t, T.thaw, T.thaw + 0.25);
    if (k <= 0 || al <= 0.01 || this.iris(t) > 600) return;
    c.save(); c.translate(CX, CY); c.lineCap = 'round'; c.lineJoin = 'round';
    const trace = (pts: [number, number][], p: number, dx = 0) => {
      const n = pts.length - 1, e = p * n;
      c.beginPath(); c.moveTo(pts[0]![0] + dx, pts[0]![1] + dx);
      for (let i = 1; i <= n && i - 1 < e; i++) {
        const f = Math.min(1, e - (i - 1)), a = pts[i - 1]!, b = pts[i]!;
        c.lineTo(lerp(a[0], b[0], f) + dx, lerp(a[1], b[1], f) + dx);
      }
      c.stroke();
    };
    this.cracks.forEach((pts, i) => {
      const main = i % 3 === 0, j = i % 3 === 1 ? 2 : 5, f0 = main ? 0 : (j / 8) * 0.7, f1 = main ? 0.7 : f0 + 0.35, p = clamp((k - f0) / (f1 - f0));
      if (p <= 0) return;
      c.strokeStyle = `rgba(100,160,235,${0.38 * al})`; c.lineWidth = 10; trace(pts, p);
      c.strokeStyle = `rgba(30,70,150,${0.9 * al})`; c.lineWidth = main ? 3.6 : 2.6; trace(pts, p);
      c.strokeStyle = `rgba(255,255,255,${0.95 * al})`; c.lineWidth = 1.7; trace(pts, p, -1.6);
    });
    c.restore();
  }

  /** a cold white flash confined to the glass at the freeze and when it shatters (a whole-frame flash would grey the navy surround) */
  flashDisc(c: C, t: number) {
    const T = this.T, a = 0.5 * pulse(t, T.froze, 0.07) + 0.4 * pulse(t, T.thaw, 0.07);
    if (a < 0.01 || this.iris(t) > 600) return;
    c.save(); c.fillStyle = `rgba(232,244,255,${Math.min(0.75, a)})`; c.beginPath(); c.arc(CX, CY, R0, 0, TAU); c.fill(); c.restore();
  }

  // ------------------------------------------------------------------ the 30-day slide
  slideStrip(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const tin = ease.outQuint(clamp((t - T.strip) / 0.65)), tout = ease.inCubic(clamp((t - T.stripOut) / 0.45));
    if (tin <= 0 || tout >= 1) return;
    const x = SX + (1 - tin) * 1100, y = SY + tout * 600, rot = -0.018 + (1 - tin) * 0.07;
    c.save(); c.globalAlpha *= 1 - Math.sqrt(tout);
    c.translate(x + SW / 2, y + SH / 2); c.rotate(rot); c.translate(-SW / 2, -SH / 2);
    softShadow(c, 0, 0, SW, SH, 22, 0.34, 40, 26);
    const g = c.createLinearGradient(0, 0, 0, SH);
    g.addColorStop(0, 'rgba(255,255,255,0.86)'); g.addColorStop(1, 'rgba(226,220,248,0.78)');
    c.fillStyle = g; rr(c, 0, 0, SW, SH, 22); c.fill();
    c.strokeStyle = 'rgba(90,80,150,0.55)'; c.lineWidth = 3; rr(c, 1.5, 1.5, SW - 3, SH - 3, 21); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 2; c.beginPath(); c.moveTo(20, 4); c.lineTo(SW - 20, 4); c.stroke();
    c.fillStyle = 'rgba(80,70,150,0.10)'; rr(c, 14, 14, 160, SH - 28, 14); c.fill(); // the frosted end (the logo sits on it)
    // the dark chart inset
    const ix = IX - SX, iy = IY - SY;
    c.fillStyle = '#16181d'; rr(c, ix, iy, IW, IH, 12); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.10)'; c.lineWidth = 1.5; rr(c, ix + 0.75, iy + 0.75, IW - 1.5, IH - 1.5, 12); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 2;
    for (let d = 0; d <= 30; d++) { const gx = ix + 14 + (IW - 28) * (d / 30); c.beginPath(); c.moveTo(gx, iy + IH - 12); c.lineTo(gx, iy + IH - (d % 5 === 0 ? 26 : 19)); c.stroke(); }
    // the history line: drawn right to left like a replay once Argus remembers it; until then the 30 days are only a dim, unlit trace
    const sweep = ease.inOutCubic(clamp((t - s('remembers', -0.05)) / 1.0));
    const x0 = ix + 14, x1 = ix + IW - 14, yb = iy + IH - 28, yt = iy + 56;
    const N = this.spikeData.length, nd = Math.floor((N - 1) * sweep);
    if (sweep < 1) {
      c.beginPath();
      for (let i = 0; i < N; i++) { const px = lerp(x0, x1, i / (N - 1)), py = lerp(yb, yt, this.spikeData[i]!); i ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.strokeStyle = 'rgba(150,172,228,0.30)'; c.lineWidth = 4.2; c.lineJoin = 'round'; c.stroke();
    }
    if (sweep > 0) {
      c.beginPath(); c.moveTo(x1, yb);
      for (let i = N - 1; i >= N - 1 - nd; i--) c.lineTo(lerp(x0, x1, i / (N - 1)), lerp(yb, yt, this.spikeData[i]!));
      c.lineTo(lerp(x0, x1, (N - 1 - nd) / (N - 1)), yb); c.closePath();
      c.fillStyle = 'rgba(70,207,244,0.18)'; c.fill();
      c.beginPath();
      for (let i = N - 1, k = 0; i >= N - 1 - nd; i--, k++) { const px = lerp(x0, x1, i / (N - 1)), py = lerp(yb, yt, this.spikeData[i]!); k ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.strokeStyle = U.cyan; c.lineWidth = 4.5; c.lineJoin = 'round'; c.stroke();
      // the scan head that lights the line as it passes
      if (sweep < 1) { const hx = lerp(x0, x1, (N - 1 - nd) / (N - 1)); const hg = c.createLinearGradient(hx - 40, 0, hx + 6, 0); hg.addColorStop(0, 'rgba(70,207,244,0)'); hg.addColorStop(1, 'rgba(120,225,255,0.55)'); c.fillStyle = hg; c.fillRect(hx - 40, iy + 10, 46, IH - 20); }
    }
    // the speck: Task Manager's 60 seconds, the only lit thing before Argus remembers its 30 days (it pulses on the beat like a radar blip)
    const sp = clamp((t - s('n60', -0.4)) / 0.3), bp = (((t - 0.2) / (60 / 84)) % 1 + 1) % 1, pl = 0.5 + 0.5 * Math.cos(bp * TAU);
    c.fillStyle = `rgba(255,255,255,${0.6 + 0.4 * pl * sp})`; c.fillRect(x1 - 3.5, yb - 56, 7, 56);
    c.fillStyle = U.cyan2; c.beginPath(); c.arc(x1, yb - 56, 9 + 2 * pl, 0, TAU); c.fill();
    c.strokeStyle = `rgba(76,194,255,${0.75 * (1 - bp)})`; c.lineWidth = 3.5; c.beginPath(); c.arc(x1, yb - 56, 10 + 56 * bp, 0, TAU); c.stroke();
    c.fillStyle = 'rgba(200,208,232,0.9)'; c.font = font(MONOB, 28); c.textAlign = 'left'; c.fillText('30 DAYS AGO', ix + 18, iy + 38);
    c.textAlign = 'right'; c.fillText('NOW', x1 - 8, iy + 38); c.textAlign = 'left';
    glassShine(c, SW, SH, 22, t, 0.1, 0.5);
    c.restore();
  }

  stripMarks(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const tin = ease.outQuint(clamp((t - T.strip) / 0.65)), tout = ease.inCubic(clamp((t - T.stripOut) / 0.45));
    if (tin < 0.98 || tout >= 1) return;
    c_save(c, tout);
    // Task Manager's 60 seconds: ring the speck, write the callout and draw its leader
    const sx = IX + IW - 14, sy = IY + IH - 28 - 56;
    const t0 = s('n60', -0.3);
    penRing(c, t, t0, t0 + 0.4, sx, sy, 44, 44, { col: PINK, lw: 6.5, seed: 3 });
    const label = 'TASK MANAGER: 60 SEC', lw = penWidth(label, 'felix', 56);
    penWrite(c, t, t0 + 0.2, t0 + 0.95, label, 'felix', 56, 886 - lw, SY - 44, { col: PEN, lw: 5, rot: -0.01 });
    const tl = clamp((t - (t0 + 0.75)) / 0.3);
    if (tl > 0) { c.strokeStyle = PEN; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx, SY - 20); c.lineTo(sx, lerp(SY - 20, sy - 52, tl)); c.stroke(); }
    // Argus: 30 days, a pen brace under the slide, and what the 30 days are (the default)
    const tb = s('n30', -0.35), bk = ease.outCubic(clamp((t - tb) / 0.5));
    if (bk > 0) {
      const bx0 = IX + 8, bx1 = IX + IW - 8, by = SY + SH + 26, mid = (bx0 + bx1) / 2, half = (bx1 - bx0) / 2 * bk;
      c.strokeStyle = PEN; c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(mid - half, by); c.quadraticCurveTo(mid - half, by + 26, mid - half + 30, by + 26); c.lineTo(mid - 30, by + 26); c.quadraticCurveTo(mid, by + 26, mid, by + 52);
      c.moveTo(mid + half, by); c.quadraticCurveTo(mid + half, by + 26, mid + half - 30, by + 26); c.lineTo(mid + 30, by + 26); c.quadraticCurveTo(mid, by + 26, mid, by + 52);
      c.stroke();
      const txt = 'ARGUS: 30 DAYS', tw = penWidth(txt, 'felix', 100);
      penWrite(c, t, tb + 0.15, tb + 0.9, txt, 'felix', 100, mid - tw / 2, by + 168, { col: PEN, lw: 8.5 });
      const ka = clamp((t - (tb + 0.4)) / 0.25);
      if (ka > 0) { c.globalAlpha *= ka; c.font = font(MONOB, 36); c.fillStyle = 'rgba(29,47,143,0.92)'; c.textAlign = 'center'; c.letterSpacing = '2px'; c.fillText('BY DEFAULT · 30 DAYS OR 2 GIB', mid, by + 222); c.letterSpacing = '0px'; c.textAlign = 'left'; }
    }
    c.restore();
  }

  // ------------------------------------------------------------------ the logo travels: stamped in the field at "Argus" -> strip slot -> big tile (a sample every 5 s) -> corner bug
  logoState(t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const tA = T.logo0, cpu = s('cpu', -0.35);
    const ease2 = ease.inOutCubic;
    const k0 = ease2(clamp((t - (T.open1 + 0.15)) / 0.7)), k1 = ease2(clamp((t - (T.stripOut - 0.1)) / 0.6)), k2 = ease2(clamp((t - cpu) / 0.5));
    const hx = lerp(CX, LOGO_SLOT[0], k0), hy = lerp(745, LOGO_SLOT[1], k0), hsz = lerp(300, 116, k0);
    const x = lerp(lerp(hx, CX, k1), LOGO_BUG[0], k2), y = lerp(lerp(hy, 720, k1), LOGO_BUG[1], k2);
    const size = lerp(lerp(hsz, 330, k1), 112, k2);
    // the stamp: it lands big and settles; the second "Argus" (in the strip) gives it a small bump and a ring
    const st = ease.outExpo(clamp((t - tA) / 0.22)), tB = s('argus', -0.02);
    const bump = 1 + 0.09 * Math.sin(Math.PI * clamp((t - tB) / 0.32));
    const tb = this.T.heroOut + 0.45, out = sm(t, this.T.cul - 0.15, this.T.cul + 0.25) * (t < tb ? 1 : 0) + sm(t, this.T.close2 - 0.5, this.T.close2 - 0.1) + (t >= this.T.fun ? 1 : 0), popIn = t >= tb ? 0.6 + 0.4 * ease.outBack(clamp((t - tb) / 0.25), 1.4) : 1;
    const a = clamp((t - tA) / 0.1) * (1 - clamp(out, 0, 1));
    // the dots scroll like a recording: a new column on every eighth note from the strip's exit on (the fifth lands on "CPU")
    const u = Math.max(0, (t - T.tick) / 0.357), idx = Math.floor(u);
    const hs = Array.from({ length: 7 }, (_, i) => seq(idx + i));
    return { x, y, size: size * (1 + 0.55 * (1 - st)) * bump * popIn, a, hs, shift: u - idx, ring: clamp((t - tB) / 0.4), st };
  }
  logo(c: C, t: number) {
    const L = this.logoState(t);
    if (L.a <= 0.01) return;
    c.save();
    softShadow(c, L.x - L.size / 2 + L.size * 0.05, L.y - L.size / 2 + L.size * 0.05, L.size * 0.9, L.size * 0.9, L.size * 0.2, 0.3 * L.a, L.size * 0.14, L.size * 0.06);
    argusLogo(c, L.x - L.size / 2, L.y - L.size / 2, L.size, { hs: L.hs, shift: L.shift, a: L.a });
    if (L.ring > 0 && L.ring < 1) {
      c.strokeStyle = `rgba(230,54,143,${0.8 * (1 - L.ring) * L.a})`; c.lineWidth = 6; rr(c, L.x - L.size / 2 - 10 - 40 * L.ring, L.y - L.size / 2 - 10 - 40 * L.ring, L.size + 20 + 80 * L.ring, L.size + 20 + 80 * L.ring, L.size * 0.22 + 30 * L.ring); c.stroke();
    }
    c.restore();
  }

  // ------------------------------------------------------------------ the five metric cards
  cards(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    if (t < T.stripOut || t > T.cardsOut + 0.5) return;
    const words = ['cpu', 'memory', 'disk', 'network', 'gpu'];
    const cw = 840, ch = 130, gap = 14, x0 = 60, y0 = 430;
    const out = ease.inCubic(clamp((t - T.cardsOut) / 0.4));
    METRICS.forEach((m, i) => {
      const ts = s(words[i]!, -0.12), k = ease.outBack(clamp((t - ts) / 0.42)), k2 = clamp((t - ts) / 0.2);
      if (k2 <= 0) return;
      const lit = Math.max(0, 1 - Math.abs(t - s(words[i]!, 0.1)) / 0.5);
      c.save();
      c.globalAlpha = k2 * (1 - out);
      const y = y0 + i * (ch + gap) + out * 120 * (i + 1) * 0.3, x = x0 + (1 - clamp(k, 0, 1.2)) * 260;
      softShadow(c, x, y, cw, ch, 16, 0.28, 28, 18);
      metricCard(c, m, x, y, cw, ch, t, lit);
      c.restore();
    });
  }

  // ------------------------------------------------------------------ the History page
  history(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const tin = ease.outQuint(clamp((t - T.hist) / 0.6));
    const zoomK = ease.outCubic(clamp((t - T.drop) / 0.45));
    if (tin <= 0 || t > T.drop + 0.6) return;
    // the pointer glides in from the lower right (a curve, easing out into a small settle) and clicks just under the spike; the hairline follows it
    const pk = ease.inOutCubic(clamp((t - (T.click - 0.35)) / (T.sel - T.click + 0.35)));
    const hover = t > T.click - 0.3 ? lerp(380, 229.5, pk) : null;
    const sel = clamp((t - T.sel) / 0.35);
    const swap = clamp((t - s('list', -0.1)) / 0.3);
    const rows: [number, number, number] = [clamp((t - s('busiest', -0.1)) / 0.3), clamp((t - s('processes', -0.05)) / 0.3), clamp((t - s('at', -0.3)) / 0.3)];
    const hot = clamp((t - s('moment', -0.1)) / 0.35) * (1 - clamp((t - T.drop - 0.3) / 0.2));
    c.save();
    c.globalAlpha = 1 - zoomK;
    const [ix, iy] = CAL_ICON;
    c.translate(ix, iy); const k = 1 + zoomK * 0.8; c.scale(k, k); c.translate(-ix, -iy);
    const yoff = (1 - tin) * 900, y = HY + yoff;
    softShadow(c, HX, y, 432 * HS, 260 * HS, 20, 0.34, 42, 28);
    historyWindow(c, HX, y, HS, { a: 1, draw: ease.outCubic(clamp((t - T.hist - 0.1) / 0.8)), sel: t >= T.sel ? sel : 0, hover, list: swap > 0 ? 1 : 0, swap, rows, hot, t });
    // the top row, magnified: it slides up under the window as the list fills
    const tc = s('busiest', -0.05), ck = clamp((t - tc) / 0.4);
    if (ck > 0) {
      const ob = ease.outBack(ck), cy = CAL.y + (1 - Math.min(1, ob)) * 70;
      const hph = ((t - s('moment', -0.1)) % 0.8 + 0.8) % 0.8, bt = (x: number) => (x < 0 ? 0 : Math.pow(0.5, x / 0.07));
      const hv = t < s('moment', -0.1) ? 0 : Math.max(bt(hph - 0.05), 0.75 * bt(hph - 0.33)); // lub-dub, as the heartbeat sound
      const hb = 0.62 + 0.38 * hv, sc = 1 + 0.022 * hv * hot; // a heartbeat on the culprit's row
      c.save(); c.globalAlpha *= clamp(ck * 2);
      c.translate(CAL.x + CAL.w / 2, cy + CAL.h / 2); c.scale(sc, sc); c.translate(-(CAL.x + CAL.w / 2), -(cy + CAL.h / 2));
      softShadow(c, CAL.x, cy, CAL.w, CAL.h, 18, 0.32, 30, 18);
      bigRow(c, CAL.x, cy, CAL.w, CAL.h, hot * hb);
      c.restore();
    }
    // the pointer glides in from the lower right and clicks just under the spike
    if (t > T.click - 0.35) {
      const [tx, ty] = winPt(229.5, 124);
      const px = lerp(HX + 380 * HS, tx, pk), py = lerp(HY + 330 * HS, ty, pk) - 40 * Math.sin(Math.PI * pk) * (1 - pk);
      const press = t > T.sel - 0.04 ? Math.max(0, 1 - (t - T.sel) / 0.22) : 0;
      if (t > T.sel) { c.strokeStyle = `rgba(76,194,255,${0.8 * (1 - clamp((t - T.sel) / 0.5))})`; c.lineWidth = 4; c.beginPath(); c.arc(tx, ty, 10 + 60 * ease.outCubic(clamp((t - T.sel) / 0.5)), 0, TAU); c.stroke(); }
      pointer(c, px, py, 0.9, '#FFFFFF', '#111111', press);
    }
    c.restore();
  }

  // ------------------------------------------------------------------ the culprit, in the dark field
  heroPos(t: number): { x: number; y: number; r: number; a: number } {
    const T = this.T;
    const k = ease.inOutCubic(clamp((t - T.drop) / 0.85)), cam = this.sway(t);
    const [ix, iy] = CAL_ICON;
    const a = clamp((t - (T.drop + 0.05)) / 0.25) * (1 - sm(t, T.heroOut, T.heroOut + 0.08));
    return { x: lerp(ix + 0.8 * cam[0], CX, k), y: lerp(iy + 0.8 * cam[1], CY - 10, k), r: lerp(14, 236, k), a };
  }
  hero(c: C, t: number) {
    const T = this.T;
    if (t < T.drop || t > T.heroOut + 0.3) return;
    const h = this.heroPos(t);
    if (h.a <= 0.01) return;
    const tm = t * 0.6, o = this.swarm[0]!;
    c.save();
    c.globalAlpha = h.a;
    const halo = c.createRadialGradient(h.x, h.y, h.r * 0.2, h.x, h.y, h.r * 1.9);
    halo.addColorStop(0, 'rgba(255,120,60,0.45)'); halo.addColorStop(0.5, 'rgba(255,70,120,0.16)'); halo.addColorStop(1, 'rgba(230,54,143,0)');
    c.fillStyle = halo; c.beginPath(); c.arc(h.x, h.y, h.r * 1.9, 0, TAU); c.fill();
    const body = c.createRadialGradient(h.x - h.r * 0.3, h.y - h.r * 0.3, h.r * 0.1, h.x, h.y, h.r * 1.05);
    body.addColorStop(0, 'rgba(255,236,200,0.95)'); body.addColorStop(0.35, 'rgba(255,150,70,0.85)'); body.addColorStop(1, 'rgba(230,54,100,0.7)');
    this.bodyPath(c, h.x, h.y, h.r, tm, o.seed);
    c.fillStyle = body; c.fill();
    c.lineWidth = 5; c.strokeStyle = 'rgba(255,214,170,0.95)'; c.stroke();
    const nx = h.x + h.r * 0.12, ny = h.y + h.r * 0.08;
    const ng = c.createRadialGradient(nx - h.r * 0.06, ny - h.r * 0.06, 2, nx, ny, h.r * 0.4);
    ng.addColorStop(0, 'rgba(255,250,235,0.95)'); ng.addColorStop(1, 'rgba(198,48,80,0.9)');
    c.fillStyle = ng; c.beginPath(); c.arc(nx, ny, h.r * 0.38, 0, TAU); c.fill();
    for (let i = 0; i < 12; i++) {
      const ga = i * 2.4 + tm * (0.3 + 0.1 * (i % 3)) * (i % 2 ? 1 : -1), gr = h.r * (0.5 + 0.4 * hash(9, i));
      c.fillStyle = 'rgba(255,230,190,0.85)'; c.beginPath(); c.arc(h.x + Math.cos(ga) * gr, h.y + Math.sin(ga) * gr, h.r * (0.02 + 0.03 * hash(i, 4)), 0, TAU); c.fill();
    }
    // a microscope-camera annotation under the specimen: the name letter by letter, the CPU share counting up, then the honest hedge
    const ka = clamp((t - (T.drop + 0.5)) / 0.3);
    if (ka > 0) {
      const by = CY - 10 + 236 + 14, tn = T.drop + 0.55, tc = T.drop + 0.8; // the text sits under the specimen's final size
      c.save(); c.globalAlpha = h.a * ease.outCubic(ka);
      c.strokeStyle = 'rgba(243,240,250,0.85)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(CX, h.y + h.r + 14); c.lineTo(CX, by + 40); c.stroke();
      c.fillStyle = BONE; c.beginPath(); c.arc(CX, h.y + h.r + 14, 6, 0, TAU); c.fill();
      c.restore();
      c.textAlign = 'left'; c.font = font(CAPF, 58); c.fillStyle = BONE;
      const name = 'HANDBRAKECLI.EXE', cw = [...name].map((ch) => c.measureText(ch).width), nw = cw.reduce((a, b) => a + b, 0);
      let x = CX - nw / 2;
      [...name].forEach((ch, i) => {
        const k = clamp((t - (tn + i * 0.03)) / 0.26);
        if (k > 0) { c.globalAlpha = h.a * Math.min(1, k * 2); c.fillText(ch, x, by + 98 + (1 - ease.outBack(k, 1.6)) * 24); }
        x += cw[i]!;
      });
      // 71.2% counts up from zero in warm gold
      const kc = ease.outCubic(clamp((t - tc) / 0.55)), num = `${(71.2 * kc).toFixed(1)}%`;
      c.font = font(CAPF, 116); const fw = c.measureText('71.2%').width;
      c.globalAlpha = h.a * clamp((t - tc) / 0.12); c.fillStyle = '#FFC27A'; c.shadowColor = 'rgba(255,140,60,0.55)'; c.shadowBlur = 26;
      c.fillText(num, CX - fw / 2, by + 208); c.shadowBlur = 0;
      c.font = font(MONOB, 34); c.textAlign = 'center'; c.fillStyle = EMBER; c.globalAlpha = h.a * ease.outCubic(clamp((t - (tc + 0.1)) / 0.25));
      c.fillText('CPU · 15:05–15:20', CX, by + 250);
      // the hedge: the busiest process of a period is a lead, not a verdict
      c.globalAlpha = h.a * ease.outCubic(clamp((t - (tc + 0.2)) / 0.25));
      c.font = font(MONOB, 38); c.fillStyle = 'rgba(243,240,250,0.94)'; c.letterSpacing = '1px'; c.fillText('PRIME SUSPECT · NOT PROOF OF CAUSE', CX, by + 298); c.letterSpacing = '0px';
      c.textAlign = 'left';
    }
    c.restore();
  }
  bodyPath(c: C, cx: number, cy: number, r: number, tm: number, seed: number) {
    const n = 22, pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, w = 1 + 0.07 * Math.sin(2 * a + tm * 0.9 + seed) + 0.05 * Math.sin(3 * a - tm * 1.3 + seed * 2) + 0.03 * Math.sin(5 * a + tm * 1.9);
      pts.push([cx + Math.cos(a) * r * w, cy + Math.sin(a) * r * w]);
    }
    c.beginPath(); c.moveTo((pts[n - 1]![0] + pts[0]![0]) / 2, (pts[n - 1]![1] + pts[0]![1]) / 2);
    for (let i = 0; i < n; i++) { const p = pts[i]!, q = pts[(i + 1) % n]!; c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    c.closePath();
  }
  override lines(X: LineBatch, f: Frame) {
    const T = this.T, t = f.t;
    if (t < T.drop + 0.1 || t > T.heroOut + 0.4) return;
    const h = this.heroPos(t), tm = t * 0.6, o = this.swarm[0]!, a = h.a;
    if (a <= 0.02) return;
    const pts: { x: number; y: number }[] = [];
    for (let k = 0; k <= 96; k++) {
      const u = (k / 96) * TAU, w = 1 + 0.07 * Math.sin(2 * u + tm * 0.9 + o.seed) + 0.05 * Math.sin(3 * u - tm * 1.3 + o.seed * 2) + 0.03 * Math.sin(5 * u + tm * 1.9);
      pts.push({ x: h.x + Math.cos(u) * h.r * w, y: h.y + Math.sin(u) * h.r * w });
    }
    X.polyline(pts, 7, [1.8 * a, 0.7 * a, 0.28 * a], 0.9);
    X.polyline(pts, 2.4, [3.2 * a, 2.0 * a, 1.0 * a], 1);
  }

  // ------------------------------------------------------------------ the catch: three slides
  catches(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const t0 = s('catch', 0.1);
    if (t < t0 || t > T.catchOut + 0.6) return;
    const out = ease.inCubic(clamp((t - T.catchOut) / 0.5));
    const items = [
      { text: 'WINDOWS ONLY', sub: 'WINDOWS 10 22H2 OR LATER', tin: s('catch', 0.12), p0: s('windows', -0.05), p1: s('only1', 0.4), size: 62 },
      { text: 'NOT CODE-SIGNED YET', sub: 'OFFICIAL RELEASES, PER THE README', tin: s('arent', -0.55), p0: s('arent', -0.05), p1: s('yet', 0.15), size: 62 },
      { text: 'ONLY WHILE RUNNING', sub: 'NOT RUNNING = A GAP IN THE HISTORY', tin: s('only2', -0.6), p0: s('only2', -0.1), p1: s('running', 0.0), size: 62 },
    ];
    items.forEach((it, i) => {
      const k = ease.outBack(clamp((t - it.tin) / 0.5), 0.8), k2 = clamp((t - it.tin) / 0.2);
      if (k2 <= 0) return;
      const w = 860, h = 190, dir = i % 2 ? 1 : -1;
      const x = 40 + (1 - clamp(k, 0, 1.03)) * dir * 1200 - out * dir * 1200, y = 440 + i * 250;
      const size = Math.min(it.size, it.size * 620 / penWidth(it.text, 'felix', it.size));
      c.save();
      c.globalAlpha = k2;
      c.translate(x + w / 2, y + h / 2); c.rotate((i - 1) * 0.012); c.translate(-w / 2, -h / 2);
      softShadow(c, 0, 0, w, h, 20, 0.32, 34, 22);
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(226,220,248,0.8)');
      c.fillStyle = g; rr(c, 0, 0, w, h, 20); c.fill();
      c.strokeStyle = 'rgba(90,80,150,0.55)'; c.lineWidth = 3; rr(c, 1.5, 1.5, w - 3, h - 3, 19); c.stroke();
      c.fillStyle = '#F8F3E6'; rr(c, 16, 16, w - 32, h - 32, 10); c.fill();
      c.fillStyle = 'rgba(236,205,120,0.8)'; c.fillRect(w / 2 - 50, 8, 100, 18);
      penWrite(c, t, it.p0, it.p1, it.text, 'felix', size, 56, 108, { col: PEN, lw: size * 0.095 });
      c.font = font(MONOB, 32); c.fillStyle = 'rgba(29,47,143,0.88)'; c.textAlign = 'left'; c.letterSpacing = '1px'; c.fillText(it.sub, 58, 162); c.letterSpacing = '0px';
      glassShine(c, w, h, 20, t, 0.35 * i + 0.15, 0.4);
      const tk = clamp((t - it.p1) / 0.35);
      if (tk > 0.08 && i < 2) {
        // a pen-drawn warning triangle
        c.strokeStyle = PINK; c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round';
        const gx = w - 96, gy = 62, s2 = 34 * ease.outBack(tk, 0.9);
        c.beginPath(); c.moveTo(gx, gy - s2); c.lineTo(gx + s2 * 1.1, gy + s2 * 0.8); c.lineTo(gx - s2 * 1.1, gy + s2 * 0.8); c.closePath(); c.stroke();
        c.beginPath(); c.moveTo(gx, gy - s2 * 0.3); c.lineTo(gx, gy + s2 * 0.25); c.stroke(); c.beginPath(); c.arc(gx, gy + s2 * 0.5, 2, 0, TAU); c.stroke();
      }
      if (tk > 0 && i === 2) {
        // a REC light: it lights on the music's drop ("so leave it on") and stays on, breathing
        const lit = t >= T.imp2, br = lit ? 0.8 + 0.2 * Math.cos((t - T.imp2) * TAU * 1.25) : 0.35, gx = w - 150, gy = 62;
        const burst = clamp((t - T.imp2) / 0.45);
        if (lit && burst < 1) { c.strokeStyle = `rgba(255,59,87,${0.7 * (1 - burst)})`; c.lineWidth = 5; c.beginPath(); c.arc(gx, gy, 18 + 46 * ease.outCubic(burst), 0, TAU); c.stroke(); }
        c.fillStyle = lit ? `rgba(255,59,87,${br})` : 'rgba(255,59,87,0.35)'; if (lit) { c.shadowColor = 'rgba(255,59,87,0.7)'; c.shadowBlur = 18; }
        c.beginPath(); c.arc(gx, gy, 17 * (1 + 0.25 * (1 - clamp((t - T.imp2) / 0.2)) * (lit ? 1 : 0)), 0, TAU); c.fill(); c.shadowBlur = 0;
        c.font = font(MONOB, 34); c.fillStyle = lit ? `rgba(214,30,66,${0.6 + 0.4 * br})` : 'rgba(214,30,66,0.4)'; c.textAlign = 'left'; c.fillText('REC', gx + 32, gy + 12);
      }
      c.restore();
    });
  }

  // ------------------------------------------------------------------ "Full video on the channel": a video card
  funnel(c: C, t: number) {
    const T = this.T, s = (kk: string, d = 0) => this.s(kk, d);
    const k = ease.outBack(clamp((t - T.fun) / 0.55), 0.8), out = ease.inCubic(clamp((t - (T.close2 - 0.25)) / 0.4));
    if (t < T.fun || out >= 1) return;
    const w = 740, h = 420, x = CX - w / 2 + (1 - clamp(k, 0, 1.03)) * 1100 + out * 1100, y = 390;
    c.save();
    c.globalAlpha = clamp((t - T.fun) / 0.2);
    c.translate(x + w / 2, y + h / 2); c.rotate(-0.02 + (1 - clamp(k, 0, 1)) * 0.06); c.translate(-w / 2, -h / 2);
    softShadow(c, 0, 0, w, h, 22, 0.36, 40, 26);
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#16192e'); g.addColorStop(1, '#0d1020');
    c.fillStyle = g; rr(c, 0, 0, w, h, 24); c.fill();
    // the logo's dot-matrix chart as the picture, faint, scrolling one column per eighth note (the routine of the logo tile)
    const u = Math.max(0, (t - T.fun) / 0.357), idx = Math.floor(u), fr = u - idx;
    c.save(); rr(c, 0, 0, w, h, 24); c.clip();
    const cols = 16, rows = 6, pitch = (w + 60) / (cols - 1);
    for (let ci = 0; ci <= cols; ci++) for (let ri = 0; ri < rows; ri++) {
      const on = rows - ri <= seq(idx + ci), newest = ci >= cols - 1;
      c.fillStyle = on ? (newest ? 'rgba(76,194,255,0.7)' : 'rgba(207,209,213,0.20)') : 'rgba(207,209,213,0.06)';
      c.beginPath(); c.arc(-30 + pitch * (ci - fr), 52 + ((h - 100) / (rows - 1)) * ri, 9, 0, TAU); c.fill();
    }
    c.restore();
    c.strokeStyle = 'rgba(168,179,214,0.45)'; c.lineWidth = 3; rr(c, 1.5, 1.5, w - 3, h - 3, 23); c.stroke();
    // the tool: logo tile, what it is, its name
    argusLogo(c, 40, 34, 128, { hs: Array.from({ length: 7 }, (_, i) => seq(idx + i)), shift: fr });
    c.textAlign = 'left'; c.font = font(MONOB, 32); c.letterSpacing = '2px'; c.fillStyle = BONE; c.fillText('FREE TASK MANAGER', 192, 90); c.fillStyle = ASH; c.fillText('FOR WINDOWS', 192, 132); c.letterSpacing = '0px';
    c.font = font(CAPF, 156); c.fillStyle = BONE;
    let nx = 40;
    [...'ARGUS'].forEach((ch, i) => {
      const kk = clamp((t - (T.fun + 0.2 + i * 0.045)) / 0.28);
      if (kk > 0) { c.globalAlpha *= 1; c.save(); c.globalAlpha = Math.min(1, kk * 2); c.fillText(ch, nx, 336 + (1 - ease.outBack(kk, 1.4)) * 30); c.restore(); }
      nx += c.measureText(ch).width;
    });
    // play and progress, like a video thumbnail
    const beat = Math.pow(0.5, ((((t - 0.2) / (60 / 84)) % 1 + 1) % 1) / 0.12);
    const pr = 34 * (1 + 0.07 * beat), pxc = w - 84, pyc = 84;
    c.fillStyle = PINK; c.beginPath(); c.arc(pxc, pyc, pr, 0, TAU); c.fill();
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(pxc - 10, pyc - 16); c.lineTo(pxc - 10, pyc + 16); c.lineTo(pxc + 17, pyc); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.14)'; rr(c, 40, h - 40, w - 80, 8, 4); c.fill(); c.fillStyle = PINK; rr(c, 40, h - 40, (w - 80) * (0.38 + 0.2 * clamp((t - T.fun) / 3.2)), 8, 4); c.fill();
    glassShine(c, w, h, 24, t, 0.6, 0.22);
    c.restore();
    // the pen note under the card, and where to find the project
    c.save(); c.globalAlpha = 1 - out;
    penWrite(c, t, s('full', 0.05), s('video', 0.35), 'FULL VIDEO', 'felix', 92, CX - penWidth('FULL VIDEO', 'felix', 92) / 2, y + h + 112, { col: PEN, lw: 7.5 });
    tagPill(c, 'github.com/Ray-lea/Argus', CX + 2, y + h + 194, ease.outCubic(clamp((t - s('channel', -0.3)) / 0.3)), 30);
    c.restore();
  }

  // ------------------------------------------------------------------ the slide label and the pen marks
  labelAndPen(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    // the label peels away at the end and a blank one drops in at the start, so the last frame matches the first (loop)
    const peel = Math.max(ease.inCubic(clamp((t - (T.end - 0.55)) / 0.5)), 1 - ease.outCubic(clamp((t - 0.05) / 0.5)));
    const LY = 140, dim = 1 - 0.93 * this.dark(t); // dimmed in the dark field, where the bloom would make the paper the brightest thing
    if (1 - peel > 0.01) {
      c.save();
      c.translate(0, -peel * 220);
      c.save(); c.globalAlpha *= dim;
      paperLabel(c, 56, LY, 540, 156, -0.03, 1 - peel);
      c.translate(56 + 270, LY + 78); c.rotate(-0.03); c.translate(-(56 + 270), -(LY + 78)); c.globalAlpha *= 1 - peel;
      penWrite(c, t, s('froze', -0.05), s('pc', 0.4), 'PC FROZE', 'felix', 66, 92, LY + 84, { col: PEN, lw: 6 });
      penWrite(c, t, s('yesterday', -0.05), s('afternoon', 0.25), 'YESTERDAY 15:05', 'felix', 44, 92, LY + 134, { col: PEN, lw: 4.6 });
      // the moment you click the spike, its time is ringed on the label
      const w0 = penWidth('YESTERDAY ', 'felix', 44), w1 = penWidth('15:05', 'felix', 44);
      penRing(c, t, T.sel + 0.12, T.sel + 0.55, 92 + w0 + w1 / 2, LY + 120, w1 / 2 + 22, 33, { col: PINK, lw: 5, seed: 9, rot: -0.04 });
      c.restore();
      const tk = clamp((t - s('suspect', 0.1)) / 0.4);
      if (tk > 0) {
        // a pen-drawn magnifier (a lead to follow, not a closed case): the lens first, then the handle
        c.translate(56 + 270, LY + 78); c.rotate(-0.03); c.translate(-(56 + 270), -(LY + 78)); c.globalAlpha *= 1 - peel;
        c.strokeStyle = PINK; c.lineWidth = 9; c.lineCap = 'round'; c.lineJoin = 'round';
        const p1 = ease.outCubic(clamp(tk / 0.7)), p2 = ease.outCubic(clamp((tk - 0.65) / 0.35));
        c.setLineDash([210]); c.lineDashOffset = 210 * (1 - p1); c.beginPath(); c.arc(492, LY + 54, 32, 0.785, 0.785 + TAU); c.stroke();
        if (p2 > 0) { c.setLineDash([56]); c.lineDashOffset = 56 * (1 - p2); c.beginPath(); c.moveTo(515, LY + 77); c.lineTo(552, LY + 114); c.stroke(); }
        c.setLineDash([]);
      }
      c.restore();
    }
    // pen rings around the suspects (the field holds still, so they close on the frozen cells); they go when the glass shatters
    const tm = this.tmAt(t), cam = this.sway(t), fade = 1 - sm(t, T.thaw, T.thaw + 0.35);
    if (fade > 0.01) {
      this.suspects.forEach((id, k) => {
        const o = this.swarm[id]!, p = orgPos(o, tm, cam, this.Pm), t0 = s('yesterday', 0.05) + k * 0.2;
        penRing(c, t, t0, t0 + 0.42, p[0], p[1], o.r * 1.3 + 8, o.r * 1.15 + 8, { col: k === 0 ? PINK : PEN, lw: 6.5, seed: id + 1, a: fade });
        if (t > t0 + 0.35) penWrite(c, t, t0 + 0.35, t0 + 0.65, '?', 'felix', 64, p[0] + o.r * 0.95, p[1] - o.r * 0.9, { col: k === 0 ? PINK : PEN, lw: 5.2, a: fade });
      });
    }
  }

  /** "every 5 sec" written under the big logo tile */
  tickPen(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const a = (1 - sm(t, s('cpu', -0.4), s('cpu', -0.05)));
    if (t < s('every', -0.1) || a <= 0.01) return;
    const txt = 'EVERY 5 SEC';
    c.save(); c.globalAlpha = a;
    penWrite(c, t, s('every', 0), s('seconds2', 0.25), txt, 'felix', 100, CX - penWidth(txt, 'felix', 100) / 2, 1030, { col: PEN, lw: 8.5 });
    c.restore();
    void T;
  }

  /** the pen note and ring that mark the spike when it is clicked */
  spikePen(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const t0 = T.sel + 0.1, a = 1 - sm(t, s('busiest', 0.2), s('busiest', 0.6));
    if (t < T.sel || a <= 0.01 || t > T.drop) return;
    const [sx, sy] = winPt(229.5, 101), ry = 104, txt = 'THE FREEZE?', ny = HY - 66;
    c.save(); c.globalAlpha = a;
    penRing(c, t, T.sel, T.sel + 0.4, sx, sy, 50, ry, { col: PINK, lw: 6, seed: 5, rot: 0.02 });
    penWrite(c, t, t0, t0 + 0.7, txt, 'felix', 76, sx - penWidth(txt, 'felix', 76) / 2 + 40, ny, { col: PINK, lw: 6.5, rot: -0.02 });
    const k = clamp((t - (t0 + 0.55)) / 0.3);
    if (k > 0) { c.strokeStyle = PINK; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx, ny + 26); c.lineTo(sx, lerp(ny + 26, sy - ry - 6, ease.outCubic(k))); c.stroke(); }
    c.restore();
  }

  tags(c: C, t: number) {
    const T = this.T;
    let s = 'ILLUSTRATION';
    if (t > T.strip && t < T.stripOut) s = 'ILLUSTRATION · SOURCE: ARGUS README';
    else if (t >= T.stripOut && t < T.cardsOut + 0.4) s = 'ILLUSTRATION · ARGUS UI, FROM ITS README';
    else if (t >= T.cardsOut + 0.4 && t < T.heroOut + 0.3) s = 'ILLUSTRATION · ARGUS README DEMO DATA';
    else if (t >= this.s('catch', 0.1) && t < T.catchOut) s = 'SOURCE: ARGUS README AND DOCS';
    else if (t >= T.fun) s = 'ILLUSTRATION';
    const a = clamp((t - 0.5) / 0.4) * (1 - clamp((t - (T.end - 1.8)) / 0.3));
    if (s) tagPill(c, s, 482, 1322, a);
  }

  override top(c: C, f: Frame) {
    const t = f.t, T = this.T;
    this.captions(c, t);
    if (t >= T.sub) subscribe(c, t, T.sub, T.end - 1.45, { x: 482, y: 1130, s: 0.95, dark: true });
  }

  override postX(f: Frame): PostOverrides {
    const t = f.t, T = this.T;
    let zoom = 1 + 0.014 * (0.5 - 0.5 * Math.cos((t / T.end) * TAU)), sx = 0, sy = 0, flash = 0;
    const hit = (t0: number, hl: number, z: number, sh: number, fl: number) => {
      const p = pulse(t, t0, hl);
      zoom += z * p; sx += sh * p * noise1(t * 70, 2); sy += sh * p * noise1(t * 63, 3); flash += fl * p;
    };
    hit(T.froze, 0.12, 0.02, 7, 0); // the freeze (its flash is drawn on the glass: flashDisc)
    hit(T.crack, 0.05, 0, 4, 0); // the glass cracks
    hit(T.thaw, 0.1, 0.02, 6, 0); // ... and shatters
    hit(T.logo0, 0.08, 0.012, 0, 0); // the logo stamp
    hit(T.sel, 0.1, 0.012, 0, 0); // the click on the spike
    hit(T.drop, 0.09, 0.03, 9, 0.14); // the music's drop: the lamp goes out
    hit(T.drop + 0.85, 0.12, 0.02, 0, 0.02); // the specimen lands
    hit(T.imp2, 0.08, 0.02, 5, 0); // drop2: the REC light comes on
    { const t0 = T.heroOut + 0.03, u = t - t0; flash += 0.06 * (u < 0 ? 0 : u < 0.066 ? u / 0.066 : pulse(t, t0 + 0.066, 0.08)); } // the lamp snaps back on: a two-frame attack, not a one-frame jump
    zoom += 0.014 * sm(t, T.froze + 0.3, T.thaw) * (1 - sm(t, T.thaw, T.thaw + 0.3)); // a slow push-in while the field holds frozen
    return { zoom, shake: [sx, sy], flash };
  }
}
function c_save(c: C, tout: number) { c.save(); c.translate(0, tout * 600); c.globalAlpha *= 1 - Math.sqrt(tout); }
