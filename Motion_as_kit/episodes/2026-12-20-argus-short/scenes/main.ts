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
  Lens, CX, CY, R0, BONE, PINK, EMBER, PEN, MONOB, TAU, clamp, ease, hash, lerp, sm,
  penWrite, penRing, penWidth, paperLabel, softShadow, tagPill, glassShine,
} from '@ep/lens';
import { buildSwarm, drawOrg, orgPos, STAIN, type Org } from '@ep/organisms';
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
  suspects = [0, 1, 3, 5];
  /** caption chunks per line (words): no orphans, one idea per plate */
  override capPlan = [[3, 2, 2, 2], [3, 3, 3, 2, 3], [3, 3, 2, 3], [3, 3, 2, 3, 3], [2, 2, 2, 3, 2, 2, 2], [3, 2, 3, 2, 2]];

  build() {
    this.take('Your PC froze', ['your', 'pc', 'froze', 'yesterday', 'afternoon', 'which', 'program', 'did']);
    this.take("Task Manager's charts", [['task1', 'task'], 'managers', 'charts', 'show', ['n60', '60'], ['seconds1', 'seconds'], 'argus', ['task2', 'task', 1], 'free', 'manager', 'keeps', ['n30', '30'], 'days']);
    this.take('Every 5 seconds', ['every', '5', ['seconds2', 'seconds'], 'saves', 'cpu', 'memory', 'disk', 'network', 'gpu']);
    this.take('Click the spike', ['click', 'spike', 'list', 'busiest', 'processes', 'at', 'moment', 'theres', 'culprit']);
    this.take('The catch', ['catch', 'windows', ['only1', 'only', 0], 'official', 'releases', 'arent', 'codesigned', 'yet', ['only2', 'only', 1], 'records', 'while', 'running']);
    this.take('Full video', ['full', 'video', 'channel', 'subscribe', 'day']);
    const s = (k: string, d = 0) => this.s(k, d);
    const end = this.ctx.end, T = this.T;
    T.froze = s('froze', -0.03); T.thaw = s('which', -0.12);
    T.open1 = this.ls(1) - 0.55; T.strip = this.ls(1) - 0.4; T.stripOut = this.ls(2) - 0.4;
    T.tick = T.stripOut + 0.3; T.cardsOut = this.ls(3) - 0.62;
    T.hist = this.ls(3) - 0.62; T.click = s('click', -0.05); T.sel = s('spike', 0.02);
    T.cul = s('theres', -0.25); T.heroOut = this.ls(4) - 0.2;
    T.catchOut = this.bar(this.ls(5) - 0.7); T.fun = T.catchOut + 0.18; T.sub = s('subscribe', -0.55);
    T.end = end; T.close2 = end - 1.5;
    // motion time: the swarm stops at "froze" and starts again at "which program did it?"
    const n = Math.ceil(end * 60) + 4;
    this.tmTab = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) {
      const t = i / 60, fr = sm(t, T.froze, T.froze + 0.14) * (1 - sm(t, T.thaw, T.thaw + 0.4));
      this.tmTab[i + 1] = this.tmTab[i]! + (1 / 60) * (1 - 0.97 * fr);
    }
    this.Pm = this.tmAt(end);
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
      this.needles.push({ a, len: long ? 210 + 130 * hash(i, 2) : 60 + 130 * hash(i, 3), w: long ? 3 + 2 * hash(i, 4) : 1.8 + 1.4 * hash(i, 4), br: [0.26 + 0.1 * hash(i, 5), 0.46 + 0.1 * hash(i, 6), 0.64 + 0.08 * hash(i, 7), 0.8] });
    }
    // the strip's invented 30-day history: low load with bumps and a few spikes, the biggest one "yesterday"
    const N = 120;
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1);
      let v = 0.16 + 0.07 * noise1(i * 0.5, 3) + 0.05 * noise1(i * 1.7, 9);
      for (const [p, h, w] of [[0.1, 0.4, 0.012], [0.27, 0.55, 0.01], [0.44, 0.35, 0.012], [0.58, 0.62, 0.01], [0.71, 0.3, 0.014], [0.9, 0.95, 0.011]] as [number, number, number][]) v += h * Math.exp(-((x - p) ** 2) / (2 * w * w));
      this.spikeData.push(clamp(v, 0.05, 1));
    }
  }

  // ------------------------------------------------------------------ the schedules
  /** the music's bar line nearest to t (reveals and cuts sit on bar lines) */
  bar(t: number) {
    const d = this.ctx.audio.downbeats;
    return d.length ? d.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), d[0]!) : t;
  }
  tmAt(t: number) {
    const x = clamp(t, 0, this.tmTab.length - 2) * 60, i = Math.floor(x);
    return lerp(this.tmTab[i]!, this.tmTab[i + 1]!, x - i);
  }
  /** the focal plane: 0 = the mid layer is sharp; large = everything is a soft disc (frame 0 and the last frame match) */
  focus(t: number) {
    const T = this.T;
    return keys(t, [[0, 2.7], [0.85, 0, ease.outCubic], [T.open1, 0], [T.open1 + 0.5, 2.7], [T.close2 - 0.3, 2.7]] as Key[]);
  }
  override iris(t: number) {
    const T = this.T;
    return keys(t, [[T.open1, R0], [T.open1 + 0.75, 1500, ease.inOutCubic], [T.cul + 0.05, 1500], [T.cul + 0.85, 392, ease.inOutCubic], [T.heroOut, 392], [T.heroOut + 0.6, 1500, ease.inOutCubic], [T.close2 - 0.2, 1500], [T.close2 + 0.95, R0, ease.inOutCubic]] as Key[]);
  }
  override dark(t: number) {
    const T = this.T;
    return keys(t, [[T.cul + 0.05, 0], [T.cul + 0.75, 1, ease.inOutCubic], [T.heroOut, 1], [T.heroOut + 0.2, 0, ease.outQuad]] as Key[]);
  }
  override cold(t: number) { const T = this.T; return 0.85 * sm(t, T.froze, T.froze + 0.3) * (1 - sm(t, T.thaw, T.thaw + 0.5)); }
  override glow(t: number) { return sm(t, this.T.cul + 0.3, this.T.cul + 1.0) * (1 - sm(t, this.T.heroOut, this.T.heroOut + 0.2)); }
  /** a smooth camera sway that is periodic in the piece (so the loop seam is invisible) */
  sway(t: number): [number, number] {
    const p = (t / this.T.end) * TAU;
    return [16 * Math.sin(p * 3) + 7 * Math.sin(p * 7 + 1), 11 * Math.sin(p * 4 + 1) + 5 * Math.sin(p * 9)];
  }

  // ------------------------------------------------------------------ draw
  override draw(c: C, f: Frame) {
    const t = f.t;
    this.organisms(c, t);
    this.ghost(c, t);
    this.frost(c, t);
    this.mask(c, t);
    this.slideStrip(c, t);
    this.cards(c, t);
    this.history(c, t);
    this.hero(c, t);
    this.catches(c, t);
    this.funnel(c, t);
    this.logo(c, t);
    this.labelAndPen(c, t);
    this.tags(c, t);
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
    const g = ease.outCubic(clamp((t - T.froze) / 0.5)), br = sm(t, T.thaw, T.thaw + 0.3);
    if (g <= 0 || br >= 1 || this.iris(t) > 600) return;
    c.save();
    const al = 1 - br;
    const gr = c.createRadialGradient(CX, CY, R0 - 260 * g, CX, CY, R0 + 2);
    gr.addColorStop(0, 'rgba(225,240,255,0)'); gr.addColorStop(0.6, `rgba(225,240,255,${0.22 * g * al})`); gr.addColorStop(1, `rgba(236,246,255,${0.85 * g * al})`);
    c.fillStyle = gr; c.beginPath(); c.arc(CX, CY, R0 + 2, 0, TAU); c.fill();
    c.strokeStyle = `rgba(240,248,255,${0.7 * g * al})`; c.lineWidth = 7; c.beginPath(); c.arc(CX, CY, R0 - 3, 0, TAU); c.stroke();
    c.lineCap = 'round';
    for (const nd of this.needles) {
      const L = nd.len * g, out = br * 40 * (0.5 + hash(nd.a, 3)), j = br * 0.35 * (hash(nd.a, 9) - 0.5);
      const a = nd.a + j, x0 = CX + Math.cos(a) * (R0 + out), y0 = CY + Math.sin(a) * (R0 + out);
      const ix = -Math.cos(a), iy = -Math.sin(a);
      const seg = (px: number, py: number, qx: number, qy: number, w: number, fa = 1) => {
        c.strokeStyle = `rgba(170,215,255,${0.22 * al * fa})`; c.lineWidth = w * 3.6; c.beginPath(); c.moveTo(px, py); c.lineTo(qx, qy); c.stroke();
        c.strokeStyle = `rgba(244,250,255,${0.95 * al * fa})`; c.lineWidth = w; c.beginPath(); c.moveTo(px, py); c.lineTo(qx, qy); c.stroke();
      };
      seg(x0, y0, x0 + ix * L * 0.55, y0 + iy * L * 0.55, nd.w);
      seg(x0 + ix * L * 0.55, y0 + iy * L * 0.55, x0 + ix * L, y0 + iy * L, nd.w * 0.7, 0.5);
      nd.br.forEach((k, bi) => {
        const bx = x0 + ix * L * k, by = y0 + iy * L * k, sgn = bi % 2 ? 1 : -1, ba = Math.atan2(iy, ix) + sgn * 0.8, bl = L * 0.3 * (1 - k * 0.45);
        seg(bx, by, bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl, nd.w * 0.7);
      });
    }
    c.restore();
  }

  // ------------------------------------------------------------------ the 30-day slide
  slideStrip(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const tin = ease.outQuint(clamp((t - T.strip) / 0.65)), tout = ease.inCubic(clamp((t - T.stripOut) / 0.45));
    if (tin <= 0 || tout >= 1) return;
    const x = SX + (1 - tin) * 1100, y = SY + tout * 900, rot = -0.018 + (1 - tin) * 0.07;
    c.save();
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
    c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 1;
    for (let d = 0; d <= 30; d++) { const gx = ix + 14 + (IW - 28) * (d / 30); c.beginPath(); c.moveTo(gx, iy + IH - 12); c.lineTo(gx, iy + IH - (d % 5 === 0 ? 24 : 18)); c.stroke(); }
    // the history line: drawn right to left like a replay once Argus keeps it
    const sweep = ease.inOutCubic(clamp((t - s('keeps', -0.05)) / 1.0));
    const x0 = ix + 14, x1 = ix + IW - 14, yb = iy + IH - 28, yt = iy + 56;
    const N = this.spikeData.length, nd = Math.floor((N - 1) * sweep);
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
    // the speck: Task Manager's 60 seconds, the only lit thing before Argus keeps its 30 days (it pulses like a radar blip)
    const sp = clamp((t - s('n60', -0.4)) / 0.3), pl = 0.6 + 0.4 * Math.sin(t * 9);
    c.fillStyle = `rgba(255,255,255,${0.55 + 0.45 * pl * sp})`; c.fillRect(x1 - 2, yb - 34, 4, 34);
    c.fillStyle = U.cyan2; c.beginPath(); c.arc(x1, yb - 34, 6.5, 0, TAU); c.fill();
    const ph = (t * 0.9) % 1; c.strokeStyle = `rgba(76,194,255,${0.7 * (1 - ph)})`; c.lineWidth = 3; c.beginPath(); c.arc(x1, yb - 34, 8 + 34 * ph, 0, TAU); c.stroke();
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
    const sx = IX + IW - 14, sy = IY + IH - 28 - 34;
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
      const ka = clamp((t - (tb + 0.9)) / 0.3);
      if (ka > 0) { c.globalAlpha *= ka; c.font = font(MONOB, 28); c.fillStyle = 'rgba(29,47,143,0.85)'; c.textAlign = 'center'; c.letterSpacing = '2px'; c.fillText('BY DEFAULT · 30 DAYS OR 2 GIB', mid, by + 214); c.letterSpacing = '0px'; c.textAlign = 'left'; }
    }
    c.restore();
  }

  // ------------------------------------------------------------------ the logo travels: strip slot -> big tile (a sample every 5 s) -> corner bug
  logoState(t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const tA = s('argus', -0.1), cpu = s('cpu', -0.35);
    const ease2 = ease.inOutCubic;
    const k1 = ease2(clamp((t - (T.stripOut - 0.1)) / 0.6)), k2 = ease2(clamp((t - cpu) / 0.5));
    const x = lerp(lerp(LOGO_SLOT[0], CX, k1), LOGO_BUG[0], k2), y = lerp(lerp(LOGO_SLOT[1], 720, k1), LOGO_BUG[1], k2);
    const size = lerp(lerp(116, 330, k1), 112, k2);
    const pop = ease.outBack(clamp((t - tA) / 0.35));
    const out = sm(t, this.T.cul - 0.15, this.T.cul + 0.25) * (1 - sm(t, this.T.heroOut + 0.2, this.T.heroOut + 0.6)) + sm(t, this.T.close2 - 0.5, this.T.close2 - 0.1);
    const a = clamp((t - tA) / 0.2) * (1 - clamp(out, 0, 1));
    // the dots scroll like a recording: a new column every 0.46 s from the strip's exit on
    const u = Math.max(0, (t - T.tick) / 0.46), idx = Math.floor(u);
    const hs = Array.from({ length: 7 }, (_, i) => seq(idx + i));
    return { x, y, size: size * (0.6 + 0.4 * pop), a, hs, shift: u - idx };
  }
  logo(c: C, t: number) {
    const L = this.logoState(t);
    if (L.a <= 0.01) return;
    c.save();
    softShadow(c, L.x - L.size / 2 + L.size * 0.05, L.y - L.size / 2 + L.size * 0.05, L.size * 0.9, L.size * 0.9, L.size * 0.2, 0.3 * L.a, L.size * 0.14, L.size * 0.06);
    argusLogo(c, L.x - L.size / 2, L.y - L.size / 2, L.size, { hs: L.hs, shift: L.shift, a: L.a });
    c.restore();
  }

  // ------------------------------------------------------------------ the five metric cards
  cards(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    if (t < T.stripOut || t > T.cardsOut + 0.7) return;
    const words = ['cpu', 'memory', 'disk', 'network', 'gpu'];
    const cw = 840, ch = 130, gap = 14, x0 = 60, y0 = 430;
    const out = ease.inCubic(clamp((t - T.cardsOut) / 0.5));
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
    const zoomK = ease.inOutCubic(clamp((t - T.cul) / 0.8));
    if (tin <= 0 || t > T.cul + 1.0) return;
    const hover = t > T.click ? lerp(330, 229.5, ease.inOutCubic(clamp((t - T.click) / (T.sel - T.click)))) : null;
    const sel = clamp((t - T.sel) / 0.35);
    const swap = clamp((t - s('list', -0.1)) / 0.3);
    const rows: [number, number, number] = [clamp((t - s('busiest', -0.1)) / 0.3), clamp((t - s('processes', -0.05)) / 0.3), clamp((t - s('at', -0.3)) / 0.3)];
    const hot = clamp((t - s('moment', -0.1)) / 0.35) * (1 - clamp((t - T.cul - 0.5) / 0.3));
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
      c.save(); c.globalAlpha *= clamp(ck * 2);
      softShadow(c, CAL.x, cy, CAL.w, CAL.h, 18, 0.32, 30, 18);
      bigRow(c, CAL.x, cy, CAL.w, CAL.h, hot);
      c.restore();
    }
    // the pointer glides in from the lower right and clicks the spike
    if (t > T.click - 0.35) {
      const pk = ease.inOutCubic(clamp((t - (T.click - 0.35)) / (T.sel - T.click + 0.35)));
      const [tx, ty] = winPt(229.5, 100);
      const px = lerp(HX + 380 * HS, tx, pk), py = lerp(HY + 330 * HS, ty, pk);
      const press = t > T.sel - 0.04 ? Math.max(0, 1 - (t - T.sel) / 0.22) : 0;
      if (t > T.sel) { c.strokeStyle = `rgba(76,194,255,${0.8 * (1 - clamp((t - T.sel) / 0.5))})`; c.lineWidth = 4; c.beginPath(); c.arc(tx, ty, 10 + 60 * ease.outCubic(clamp((t - T.sel) / 0.5)), 0, TAU); c.stroke(); }
      pointer(c, px, py, 0.9, '#FFFFFF', '#111111', press);
    }
    c.restore();
  }

  // ------------------------------------------------------------------ the culprit, in the dark field
  heroPos(t: number): { x: number; y: number; r: number; a: number } {
    const T = this.T;
    const k = ease.inOutCubic(clamp((t - T.cul) / 0.85));
    const [ix, iy] = CAL_ICON;
    const a = clamp((t - (T.cul + 0.1)) / 0.3) * (1 - sm(t, T.heroOut, T.heroOut + 0.2));
    return { x: lerp(ix, CX, k), y: lerp(iy, CY - 10, k), r: lerp(14, 196, k), a };
  }
  hero(c: C, t: number) {
    const T = this.T;
    if (t < T.cul || t > T.heroOut + 0.3) return;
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
    // a microscope-camera annotation under the specimen
    const ka = clamp((t - (T.cul + 0.85)) / 0.3);
    if (ka > 0) {
      c.globalAlpha = h.a * ease.outCubic(ka);
      const by = h.y + h.r + 14;
      c.strokeStyle = 'rgba(243,240,250,0.85)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(CX, by); c.lineTo(CX, by + 52); c.stroke();
      c.fillStyle = BONE; c.beginPath(); c.arc(CX, by, 6, 0, TAU); c.fill();
      c.font = font(MONOB, 40); c.textAlign = 'center'; c.fillStyle = BONE; c.fillText('HANDBRAKECLI.EXE', CX, by + 98);
      c.font = font(MONOB, 32); c.fillStyle = EMBER; c.fillText('71.2% CPU · 15:05–15:20', CX, by + 146);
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
    if (t < T.cul + 0.2 || t > T.heroOut + 0.4) return;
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
      { text: 'WINDOWS ONLY', sub: 'WINDOWS 10 22H2 OR LATER', tin: s('catch', 0.12), p0: s('windows', -0.05), p1: s('only1', 0.4), size: 78 },
      { text: 'NOT CODE-SIGNED YET', sub: 'OFFICIAL RELEASES, PER THE README', tin: s('official', -0.3), p0: s('arent', -0.05), p1: s('yet', 0.15), size: 62 },
      { text: 'RECORDS WHILE RUNNING', sub: 'NO ARGUS RUNNING = NO HISTORY', tin: s('only2', -0.5), p0: s('records', -0.1), p1: s('running', 0.4), size: 56 },
    ];
    items.forEach((it, i) => {
      const k = ease.outBack(clamp((t - it.tin) / 0.5)), k2 = clamp((t - it.tin) / 0.2);
      if (k2 <= 0) return;
      const w = 860, h = 190, dir = i % 2 ? 1 : -1;
      const x = 40 + (1 - clamp(k, 0, 1.1)) * dir * 1200 - out * dir * 1200, y = 440 + i * 250;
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
      c.font = font(MONOB, 28); c.fillStyle = 'rgba(29,47,143,0.85)'; c.textAlign = 'left'; c.letterSpacing = '2px'; c.fillText(it.sub, 58, 160); c.letterSpacing = '0px';
      glassShine(c, w, h, 20, t, 0.35 * i + 0.15, 0.4);
      // a pen-drawn warning triangle
      const tk = clamp((t - it.p1) / 0.35);
      if (tk > 0) {
        c.strokeStyle = PINK; c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round';
        const gx = w - 96, gy = 62, s2 = 34 * ease.outBack(tk);
        c.beginPath(); c.moveTo(gx, gy - s2); c.lineTo(gx + s2 * 1.1, gy + s2 * 0.8); c.lineTo(gx - s2 * 1.1, gy + s2 * 0.8); c.closePath(); c.stroke();
        c.beginPath(); c.moveTo(gx, gy - s2 * 0.3); c.lineTo(gx, gy + s2 * 0.25); c.stroke(); c.beginPath(); c.arc(gx, gy + s2 * 0.5, 2, 0, TAU); c.stroke();
      }
      c.restore();
    });
  }

  // ------------------------------------------------------------------ "Full video on the channel": a video card
  funnel(c: C, t: number) {
    const T = this.T;
    const k = ease.outBack(clamp((t - T.fun) / 0.55)), out = ease.inCubic(clamp((t - (T.close2 - 0.25)) / 0.4));
    if (t < T.fun || out >= 1) return;
    const w = 700, h = 394, x = CX - w / 2 + (1 - clamp(k, 0, 1.1)) * 1100 + out * 1100, y = 400;
    c.save();
    c.globalAlpha = clamp((t - T.fun) / 0.2);
    c.translate(x + w / 2, y + h / 2); c.rotate(-0.02 + (1 - clamp(k, 0, 1)) * 0.06); c.translate(-w / 2, -h / 2);
    softShadow(c, 0, 0, w, h, 22, 0.36, 40, 26);
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#16192e'); g.addColorStop(1, '#0d1020');
    c.fillStyle = g; rr(c, 0, 0, w, h, 24); c.fill();
    c.strokeStyle = 'rgba(168,179,214,0.45)'; c.lineWidth = 3; rr(c, 1.5, 1.5, w - 3, h - 3, 23); c.stroke();
    // a dot-matrix chart as the video's picture, a play button over it
    const cols = 14, rows = 6, px0 = 50, py0 = 60, pw = w - 100, ph = h - 140;
    for (let ci = 0; ci < cols; ci++) for (let ri = 0; ri < rows; ri++) {
      const hgt = 1 + Math.floor(hash(ci, 11) * 5), on = rows - ri <= hgt;
      c.fillStyle = on ? (ci === cols - 1 ? '#4cc2ff' : 'rgba(207,209,213,0.55)') : 'rgba(207,209,213,0.10)';
      c.beginPath(); c.arc(px0 + (pw / (cols - 1)) * ci, py0 + (ph / (rows - 1)) * ri, 9, 0, TAU); c.fill();
    }
    c.fillStyle = 'rgba(11,16,32,0.62)'; c.beginPath(); c.arc(w / 2, h / 2 - 12, 78, 0, TAU); c.fill();
    c.fillStyle = PINK; c.beginPath(); c.moveTo(w / 2 - 22, h / 2 - 12 - 38); c.lineTo(w / 2 - 22, h / 2 - 12 + 38); c.lineTo(w / 2 + 38, h / 2 - 12); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.14)'; rr(c, 40, h - 56, w - 80, 8, 4); c.fill(); c.fillStyle = PINK; rr(c, 40, h - 56, (w - 80) * 0.38, 8, 4); c.fill();
    glassShine(c, w, h, 24, t, 0.6, 0.22);
    c.restore();
    // the pen note under the card
    const s = (kk: string, d = 0) => this.s(kk, d);
    c.save(); c.globalAlpha = 1 - out;
    penWrite(c, t, s('full', 0.05), s('video', 0.35), 'FULL VIDEO', 'felix', 92, CX - penWidth('FULL VIDEO', 'felix', 92) / 2, y + h + 120, { col: PEN, lw: 7.5 });
    c.restore();
  }

  // ------------------------------------------------------------------ the slide label and the pen marks
  labelAndPen(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    // the label peels away at the end so the last frame has a blank label, like the first
    const peel = ease.inCubic(clamp((t - (T.end - 0.55)) / 0.5));
    if (1 - peel > 0.01) {
      c.save();
      c.translate(0, -peel * 220);
      paperLabel(c, 56, 124, 540, 156, -0.03, 1 - peel);
      c.translate(56 + 270, 124 + 78); c.rotate(-0.03); c.translate(-(56 + 270), -(124 + 78)); c.globalAlpha *= 1 - peel;
      penWrite(c, t, s('froze', -0.1), s('froze', 0.5), 'PC FROZE', 'felix', 66, 92, 208, { col: PEN, lw: 6 });
      penWrite(c, t, s('yesterday', -0.05), s('afternoon', 0.2), 'YESTERDAY 15:05', 'felix', 40, 92, 258, { col: PEN, lw: 4.2 });
      const tk = clamp((t - s('culprit', 0.25)) / 0.35);
      if (tk > 0) { c.strokeStyle = PINK; c.lineWidth = 9; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(430, 188); c.lineTo(468, 222); c.lineTo(548, 138); c.setLineDash([300]); c.lineDashOffset = 300 * (1 - ease.outCubic(tk)); c.stroke(); c.setLineDash([]); }
      c.restore();
    }
    // pen rings around the suspects: they follow the swimmers
    const tm = this.tmAt(t), cam = this.sway(t), fade = 1 - sm(t, T.open1 - 0.1, T.open1 + 0.25);
    if (fade > 0.01) {
      this.suspects.forEach((id, k) => {
        const o = this.swarm[id]!, p = orgPos(o, tm, cam, this.Pm), t0 = s('program', -0.15) + k * 0.16;
        penRing(c, t, t0, t0 + 0.42, p[0], p[1], o.r * 1.3 + 8, o.r * 1.15 + 8, { col: k === 0 ? PINK : PEN, lw: 5, seed: id + 1, a: fade });
        if (t > t0 + 0.35) penWrite(c, t, t0 + 0.35, t0 + 0.65, '?', 'felix', 64, p[0] + o.r * 0.95, p[1] - o.r * 0.9, { col: k === 0 ? PINK : PEN, lw: 5.2, a: fade });
      });
    }
    this.stripMarks(c, t);
    this.tickPen(c, t);
    this.spikePen(c, t);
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

  /** the pen note that points at the spike when it is clicked */
  spikePen(c: C, t: number) {
    const T = this.T, s = (k: string, d = 0) => this.s(k, d);
    const t0 = T.sel + 0.1, a = 1 - sm(t, s('busiest', 0.2), s('busiest', 0.6));
    if (t < t0 || a <= 0.01 || t > T.cul) return;
    const txt = 'THE FREEZE?';
    const [sx, sy] = winPt(229.5, 78), ny = HY - 66;
    c.save(); c.globalAlpha = a;
    penWrite(c, t, t0, t0 + 0.7, txt, 'felix', 76, sx - penWidth(txt, 'felix', 76) / 2 + 40, ny, { col: PINK, lw: 6.5, rot: -0.02 });
    const k = clamp((t - (t0 + 0.55)) / 0.3);
    if (k > 0) { c.strokeStyle = PINK; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx, ny + 26); c.lineTo(sx, lerp(ny + 26, sy - 44, ease.outCubic(k))); c.stroke(); }
    c.restore();
  }

  tags(c: C, t: number) {
    const T = this.T;
    let s = 'ILLUSTRATION';
    if (t > T.strip && t < T.stripOut) s = 'ILLUSTRATION · SOURCE: ARGUS README';
    else if (t >= T.stripOut && t < T.cardsOut + 0.4) s = 'ILLUSTRATION · ARGUS UI, FROM ITS README';
    else if (t >= T.cardsOut + 0.4 && t < T.cul + 0.9) s = 'ILLUSTRATION · ARGUS README DEMO DATA';
    else if (t >= this.s('catch', 0.1) && t < T.catchOut) s = 'SOURCE: ARGUS README AND DOCS';
    else if (t >= T.fun) s = '';
    const a = clamp((t - 0.5) / 0.4) * (1 - clamp((t - (T.end - 1.8)) / 0.3));
    if (s) tagPill(c, s, 482, 1336, a);
  }

  override top(c: C, f: Frame) {
    const t = f.t, T = this.T;
    this.captions(c, t);
    if (t >= T.sub) subscribe(c, t, T.sub, T.end - 0.75, { x: 482, y: 1130, s: 0.95, dark: true });
  }

  override postX(f: Frame): PostOverrides {
    const t = f.t, T = this.T;
    let zoom = 1 + 0.014 * (0.5 - 0.5 * Math.cos((t / T.end) * TAU)), sx = 0, sy = 0, flash = 0;
    const pf = pulse(t, T.froze, 0.12);
    zoom += 0.02 * pf; sx += 7 * pf * noise1(t * 70, 2); sy += 7 * pf * noise1(t * 63, 3); flash += 0.08 * pf;
    zoom += 0.012 * pulse(t, T.sel, 0.1);
    const pc = pulse(t, T.cul + 0.85, 0.12);
    zoom += 0.025 * pc; flash += 0.06 * pc;
    flash += 0.16 * pulse(t, T.heroOut + 0.03, 0.07); // the lamp snaps back on
    return { zoom, shake: [sx, sy], flash };
  }
}
function c_save(c: C, tout: number) { c.save(); c.translate(0, tout * 900); c.globalAlpha *= 1 - tout; }
