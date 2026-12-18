// The Argus video (look: look.ts, THE WALL). One continuous plate: a dolly along a wall of 96 monitors, zooming through one monitor per feature.
//   0.0  hook: one monitor, a CPU chart that keeps only 60 s (a freeze spike scrolls off the left edge and is gone); "thirty days": the chart
//        re-draws as 30 days with the spike still there, the camera pulls back on a block of 30 day-monitors
//   1    "It's called Argus": the whole wall wakes up as eyes (the hundred-eyed giant); title; the camera pushes into the real Processes page
//   2    History (the wow): pick a range, hover along the chart, click the spike, the tape rewinds, the busiest processes at that moment
//   3    five-second frames: the five metric cards (CPU, memory, disk, network, GPU) light up as they are named, a strip of frames
//   4    file locks: drag a file in, the dialog lists the holders
//   5    port 8080: search, the owner, close the connection
//   6    the race: the project's own benchmark in real time (cold start 739 vs 2,970 ms; sort by PID 52 vs 871 ms)
//   7    the catch: four plates over a wall that loses signal
//   8    sign-off, subscribe card
// Every number is from the project's README and docs (script.json notes, batch/argus/FACTS.md). The recreated UI is ILLUSTRATION (README demo data).
import { W, H } from '@engine/gl';
import type { Frame } from '@engine/scene';
import { subscribe } from '@kit/_subscribe';
import { pointer, lin, lock, star } from '@kit/_ui';
import {
  Panopticon, eye, osd, HERO_D, FIVE, PX_W, PX_H,
  ASH, BONE, CYAN, ORANGE, GREEN, REC, OSD, AMBER, DISPW, DISPM, MONOB, MONOM, MONOX,
  clamp, ease, hash, lerp, noise1, TAU, keys, rr, lab, rgb, mix, pr, ob, win, font, measure,
  type Rig, type PaneDef, type TapeFx, type Key,
} from '@ep/look';
import {
  historySvg, filesSvg, connSvg, cardsPage, series, stepChart, svg, tabCx, windowSvg, logo, icon, K, OX, U, BINS, type HistState, type Proc,
} from '@ep/argusui';

type C = CanvasRenderingContext2D;
const F_UI = 'Archivo-875-500';
const STARS = '25,766'; // github.com/Ray-lea/Argus, GitHub API 2026-12-18
const HERO_OY = -0.075;

const eio = ease.inOutCubic;
/** eased path through [t, x, y] keys */
function path(t: number, ks: [number, number, number][]): [number, number] {
  const kx: Key[] = ks.map(([a, x]) => [a, x, eio]), ky: Key[] = ks.map(([a, , y]) => [a, y, eio]);
  return [keys(t, kx), keys(t, ky)];
}
const pulse = (t: number, t0: number, hl = 0.18) => (t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl));

interface Shot { t: number; fx: number; fy: number; d: number; ox?: number; oy?: number; yaw?: number; pitch?: number; roll?: number; e?: (x: number) => number }

export default class ArgusVideo extends Panopticon {
  L: number[] = [];
  bp = 60 / 104;
  /** hero tiles (col, row), in story order */
  hero: Record<string, [number, number]> = { hook: [3, 3], proc: [4, 3], hist: [5, 3], cards: [6, 3], file: [7, 3], port: [8, 3], race: [9, 3] };
  camKeys: Record<string, Key[]> = {};
  paneWins: [number, number, number, number][] = [];
  // the plot's clocks
  tEnter = 0; tExit = 0; tMorph = 0; tDays = 0; tEyes = 0; tCatch = 0; tEnd = 0;
  tRew: [number, number] = [0, 0];
  landings: number[] = [];
  race: [number, number] = [0, 0];
  days: number[][] = [];
  dayLbl: string[] = [];
  hist!: { days: number[]; recent: number[] };
  month: number[] = [];
  private rigT = NaN;
  private rigV!: Rig;

  build() {
    this.take('Why did your PC', ['why', 'pc', 'freeze', 'yesterday', 'afternoon', 'task', 'managers', 'charts', 'sixty', 'seconds', 'free', 'app', 'thirty', 'days', 'default']);
    this.take("It's called", ['called', 'argus', 'hundredeyed', 'giant', 'greek', 'myth', 'windows', 'manager', 'written', 'rust']);
    this.take('Open History', ['open', 'history', 'pick', ['time1', 'time'], 'range', 'click', 'moment', 'chart', ['and2', 'and', 1], 'shows', 'busiest', 'processes', ['time2', 'time', 1]]);
    this.take('Every five seconds', ['five', ['seconds3', 'seconds'], 'cpu', 'memory', 'disk', 'network', 'gpu', 'readings', 'plus', ['busiest3', 'busiest'], ['processes3', 'processes']]);
    this.take("A file won't", ['file', 'wont', 'delete', 'drag', 'onto', 'window', ['argus4', 'argus'], 'lists', ['processes4', 'processes'], 'holding', ['open4', 'open']]);
    this.take('Port 8080', ['port', '8080', 'search', 'owns', ['and5', 'and'], 'close', 'connection']);
    this.take("By the project's own", ['benchmark', 'cold', 'start', '739', ['ms6', 'milliseconds'], 'almost', 'three', ['seconds6', 'seconds'], 'sorting', 'id', '52', ['ms6b', 'milliseconds', 1], ['against6', 'against', 1], '871']);
    this.take('Now the catch', ['catch', ['windows7', 'windows'], 'only', 'official', 'releases', 'codesigned', 'yet', ['benchmark7', 'benchmark'], 'authors', 'two', 'pcs', 'older', 'build', ['history7', 'history'], 'records', 'running']);
    this.take("That's Argus", [['argus8', 'argus'], ['free8', 'free'], 'agpl', 'remembers', 'subscribe', 'day']);
    this.L = this.ctx.lyrics.lines.map((l) => l.start);
    const L = this.L;
    this.tEnter = 0.45; // the freeze is on screen from the first second; the question is asked over it
    this.tExit = this.s('seconds') + 0.1;
    this.tMorph = this.s('thirty') - 0.25;
    this.tDays = this.s('thirty') + 0.25;
    this.tEyes = this.s('hundredeyed') - 0.7;
    this.tCatch = L[7]!;
    this.tEnd = L[8]!;
    // the tape rewinds between the click on the spike and the list
    this.tRew = [this.s('and2') - 0.05, this.s('and2') + 0.62];
    // landings of the camera on each hero
    this.landings = [L[2]! + 0.06, L[3]! + 0.05, L[4]! + 0.03, L[5]! + 0.03, L[6]! + 0.05];
    this.race = [this.s('739') - 0.739, this.s('52') - 0.052];
    this.hist = {
      days: series(11, [{ at: 47, h: 0.42, w: 1.1 }, { at: 60, h: 0.34, w: 1.0 }, { at: 98, h: 0.8, w: 1.15 }, { at: 121, h: 0.26, w: 1.0 }, { at: 136, h: 0.2, w: 0.9 }], 0.1),
      recent: series(5, [], 0.12),
    };
    this.month = series(19, [{ at: 18, h: 0.36, w: 1 }, { at: 41, h: 0.5, w: 1.1 }, { at: 63, h: 0.3, w: 1 }, { at: 86, h: 0.4, w: 1 }, { at: 109, h: 0.34, w: 1 }, { at: 132, h: 0.22, w: 1 }, { at: 144, h: 0.86, w: 1.2 }], 0.1);
    for (let d = 0; d < 30; d++) {
      const v: number[] = [];
      for (let i = 0; i < 40; i++) {
        let x = 0.12 + 0.05 * noise1(i * 0.5 + d * 9.3, 3) + 0.04 * noise1(i * 1.9 + d, 4);
        if (hash(d, 7) > 0.55) x += (0.2 + 0.35 * hash(d, 8)) * Math.exp(-(((i - (8 + 24 * hash(d, 9))) / 1.3) ** 2));
        if (d === 29) x += 0.75 * Math.exp(-(((i - 26) / 1.3) ** 2));
        v.push(clamp(x, 0.03, 0.97));
      }
      this.days.push(v);
      this.dayLbl.push(d <= 10 ? `NOV ${20 + d}` : `DEC ${d - 10}`);
    }
    this.buildCam();
  }

  // ------------------------------------------------------------------ the camera
  buildCam() {
    const L = this.L, h = this.hero;
    type Pose = { fx: number; fy: number; d: number; oy: number };
    const P = (k: string, d = HERO_D, oy = HERO_OY): Pose => ({ fx: h[k]![0], fy: h[k]![1], d, oy });
    const hero = (t: number, k: string, d = HERO_D, e?: (x: number) => number): Shot => ({ t, fx: h[k]![0], fy: h[k]![1], d, oy: HERO_OY, e });
    const at = (t: number, p: Pose, e?: (x: number) => number, extra: Partial<Shot> = {}): Shot => ({ t, ...p, e, ...extra });
    // leave one pose, arc through a pull-back between the two monitors, land on the next
    const trans = (a: Pose, b: Pose, tLand: number, ty = 0.95, yaw = 0.1): Shot[] => [
      at(tLand - ty, a, ease.linear),
      { t: tLand - ty * 0.5, fx: (a.fx + b.fx) / 2, fy: a.fy, d: 4.2, oy: -0.03, yaw, e: ease.inQuad },
      at(tLand, b, ease.outQuart),
    ];
    const [lHist, lCards, lFile, lPort, lRace] = this.landings as [number, number, number, number, number];
    // History: the hero pose, then a push-in on the list of busiest processes; the cards: pushed in on the five cards
    const histZoom = P('hist', 1.18, -0.17), cardsPose = P('cards', 1.22, 0.27);
    const shots: Shot[] = [
      hero(0, 'hook', 1.9),
      hero(this.tMorph - 0.05, 'hook', HERO_D, ease.outQuad),
      { t: this.tMorph + 1.9, fx: 3.5, fy: 3, d: 8.8, oy: 0, yaw: 0.02, e: ease.inOutCubic },
      { t: L[1]! - 0.05, fx: 3.7, fy: 3.1, d: 9.2, oy: 0, yaw: 0.04, e: ease.linear },
      { t: L[1]! + 2.5, fx: 5.5, fy: 3.4, d: 17.8, oy: 0, yaw: 0.0, pitch: 0.015, e: ease.inOutCubic },
      { t: this.s('windows') - 0.55, fx: 5.4, fy: 3.4, d: 17.2, oy: 0, yaw: -0.02, pitch: 0.01, e: ease.linear },
      at(this.s('windows') + 0.85, P('proc', 1.35, 0.14), ease.inOutQuart),
      ...trans(P('proc', 1.35, 0.14), P('hist'), lHist),
      at(this.tRew[0] - 0.15, P('hist', HERO_D - 0.02), ease.linear),
      at(this.s('busiest') + 0.35, histZoom, ease.inOutCubic),
      ...trans(histZoom, cardsPose, lCards, 1.0, -0.1),
      at(L[3]! + 6.2, P('cards', 1.2, 0.27), ease.linear),
      ...trans(P('cards', 1.2, 0.27), P('file'), lFile, 0.95, 0.1),
      ...trans(P('file'), P('port'), lPort),
      ...trans(P('port'), P('race'), lRace, 0.8),
      hero(this.s('871') + 0.3, 'race', HERO_D - 0.02, ease.linear),
      { t: this.tCatch + 1.6, fx: 6.6, fy: 3.4, d: 14.5, oy: 0, yaw: -0.03, pitch: 0.012, e: ease.inOutCubic },
      { t: this.tEnd - 0.2, fx: 5.8, fy: 3.4, d: 13.0, oy: 0, yaw: 0.02, e: ease.linear },
      { t: this.tEnd + 3.2, fx: 5.5, fy: 3.5, d: 17.6, oy: 0, yaw: 0.0, pitch: 0.01, e: ease.inOutCubic },
      { t: this.ctx.end, fx: 5.5, fy: 3.5, d: 17.2, oy: 0, e: ease.linear },
    ];
    const mk = (f: (s: Shot) => number): Key[] => shots.map((s) => [s.t, f(s), s.e ?? eio] as Key);
    this.camKeys = { fx: mk((s) => s.fx), fy: mk((s) => s.fy), d: mk((s) => s.d), ox: mk((s) => s.ox ?? 0), oy: mk((s) => s.oy ?? 0), yaw: mk((s) => s.yaw ?? 0), pitch: mk((s) => s.pitch ?? 0), roll: mk((s) => s.roll ?? 0) };
    // panes: [fade in from, in by, fade out from, out by]
    const wst = this.s('windows');
    this.paneWins = [
      [-1, 0, this.tMorph + 0.9, this.tMorph + 1.6],
      [wst + 0.1, wst + 0.7, L[2]! - 0.35, L[2]! + 0.2],
      [lHist - 0.7, lHist - 0.25, L[3]! - 0.5, L[3]! + 0.0],
      [lCards - 0.7, lCards - 0.25, L[4]! - 0.5, L[4]! + 0.0],
      [lFile - 0.7, lFile - 0.25, L[5]! - 0.5, L[5]! + 0.0],
      [lPort - 0.7, lPort - 0.25, L[6]! - 0.5, L[6]! + 0.0],
      [lRace - 0.7, lRace - 0.25, this.tCatch - 0.2, this.tCatch + 0.9],
    ];
  }

  override rig(t: number): Rig {
    if (t === this.rigT) return this.rigV;
    const k = this.camKeys;
    this.rigT = t;
    this.rigV = { fx: keys(t, k.fx!), fy: keys(t, k.fy!), d: keys(t, k.d!), ox: keys(t, k.ox!), oy: keys(t, k.oy!), yaw: keys(t, k.yaw!), pitch: keys(t, k.pitch!), roll: keys(t, k.roll!), fov: 40 };
    return this.rigV;
  }
  override sway(t: number) { const d = keys(t, this.camKeys.d!); return clamp((d - 1.9) / 6, 0.12, 1); }
  /** while the camera is close to a monitor the others dim, so the eye does not wander to a neighbour's giant iris */
  override wallGain(t: number) {
    const d = keys(t, this.camKeys.d!);
    // close to a monitor the others dim; in the catch the whole wall goes cold; at "remembers" it flares
    const near = lerp(0.1, 1, clamp((d - 1.8) / 4.2));
    const cold = t >= this.tCatch && t < this.tEnd - 0.4 ? lerp(1, 0.5, clamp((t - this.tCatch) / 1.0)) : t >= this.tEnd - 0.4 && t < this.tEnd + 0.2 ? lerp(0.5, 1, clamp((t - this.tEnd + 0.4) / 0.6)) : 1;
    return near * cold * (1 + 0.3 * pulse(t, this.s('remembers') - 0.05, 0.35));
  }

  override paneOpacity(i: number, t: number) {
    const w = this.paneWins[i]!;
    return clamp((t - w[0]) / (w[1] - w[0])) * clamp((w[3] - t) / (w[3] - w[2]));
  }

  // ------------------------------------------------------------------ the tape machine
  override tapeFx(t: number): TapeFx {
    let amt = 0, glitch = 0, rew = 0, snow = 0, noise = 0;
    if (t < 0.5) { amt = Math.max(amt, 1 - t / 0.5); glitch = Math.max(glitch, 1 - t / 0.5); noise = 0.6; }
    // channel changes at each landing
    for (const tl of this.landings) { const d = t - (tl - 0.18); if (d > -0.12 && d < 0.4) { const k = Math.pow(1 - clamp(Math.abs(d - 0.1) / 0.32), 1.5); amt = Math.max(amt, 0.75 * k); glitch = Math.max(glitch, 0.8 * k); noise = Math.max(noise, 0.5 * k); } }
    { const d = t - (this.s('windows') + 0.85); if (d > -0.15 && d < 0.35) { const k = 1 - clamp(Math.abs(d) / 0.3); amt = Math.max(amt, 0.6 * k); glitch = Math.max(glitch, 0.5 * k); } }
    // the rewind
    const [r0, r1] = this.tRew;
    if (t > r0 - 0.05 && t < r1 + 0.1) { const k = win(t, r0, r1, 0.06, 0.18); amt = Math.max(amt, 0.7 * k); rew = 0.9 * k; glitch = Math.max(glitch, 0.3 * k); noise = Math.max(noise, 0.3 * k); }
    // the wall loses signal in the catch
    if (t > this.tCatch - 0.1 && t < this.tEnd) {
      for (const c0 of [this.s('windows7') - 0.05, this.s('codesigned') - 0.2, this.s('authors') - 0.3, this.s('history7') - 0.05]) {
        const d = t - c0;
        if (d > 0 && d < 0.45) { const k = Math.pow(1 - d / 0.45, 1.5); amt = Math.max(amt, 0.7 * k); glitch = Math.max(glitch, 0.9 * k); snow = Math.max(snow, 0.35 * k); noise = Math.max(noise, 0.7 * k); }
      }
    }
    return { amt, glitch, track: Math.floor(t * 0.6) * 1.7, rew, noise, band: 1, snow };
  }

  override postX(f: Frame) {
    const t = f.t;
    const click = pulse(t, this.tRew[0] + 0.05, 0.12) * 0.18;
    const hit = pulse(t, this.s('thirty') + 0.02, 0.1) * 0.12;
    const finish = pulse(t, this.race[0] + 0.739, 0.1) * 0.1 + pulse(t, this.race[1] + 0.052, 0.1) * 0.1;
    return { flash: click + hit + finish, bloom: 0.45, zoom: 1 + 0.012 * pulse(t, this.s('thirty'), 0.14) };
  }

  // ------------------------------------------------------------------ the wall: what each monitor shows
  /** index of the day (0..29) a tile shows in the 30-day block, or -1 */
  dayOf(col: number, row: number) { return col >= 1 && col <= 6 && row >= 1 && row <= 5 ? (row - 1) * 6 + (col - 1) : -1; }
  info(i: number, col: number, row: number, t: number) {
    const dayIdx = this.dayOf(col, row);
    const dd = Math.hypot(col - 3, row - 3);
    const dayK = dayIdx >= 0 ? clamp((t - this.tDays - dd * 0.075) / 0.35) : 0;
    const cd = Math.hypot(col - 5.5, row - 3.5);
    const eyeK = clamp((t - this.tEyes - cd * 0.11) / 0.3);
    let nosig = 0;
    if (t > this.tCatch && t < this.tEnd - 0.2) {
      const cycle = Math.floor((t - this.tCatch) * 2.2 + hash(i, 5) * 9);
      nosig = hash(i, cycle, 6) < clamp((t - this.tCatch) / 5) * 0.32 ? 1 : 0;
    }
    return { dayIdx, dayK, eyeK, nosig };
  }

  override tile(c: C, i: number, col: number, row: number, w: number, h: number, t: number) {
    const inf = this.info(i, col, row, t);
    c.fillStyle = '#04070A'; c.fillRect(0, 0, w, h);
    if (inf.nosig > 0) { this.noSignal(c, w, h, i, t); return; }
    if (inf.dayIdx >= 0 && inf.dayK > 0 && inf.eyeK < 1) this.dayTile(c, w, h, inf.dayIdx, inf.dayK, t, 1 - inf.eyeK);
    if (inf.eyeK > 0) this.eyeTile(c, w, h, i, col, row, t, inf.eyeK);
  }

  dayTile(c: C, w: number, h: number, idx: number, k: number, t: number, a: number) {
    const flick = k < 1 ? 0.55 + 0.45 * hash(Math.floor(t * 30), idx, 2) : 1;
    c.save(); c.globalAlpha *= clamp(k * 2) * a * flick;
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0B1A24'); g.addColorStop(1, '#06101A'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    stepChart(c, this.days[idx]!, 12, 34, w - 24, h - 54, { lw: 1.6, fill: 0.2, col: idx === 29 ? REC : CYAN, reveal: ease.outCubic(clamp(k * 1.2)) });
    c.font = font(MONOB, 17); c.fillStyle = idx === 29 ? REC : 'rgba(150,215,240,0.95)'; c.fillText(this.dayLbl[idx]!, 12, 24);
    c.fillStyle = 'rgba(140,160,175,0.7)'; c.font = font(MONOM, 12); c.textAlign = 'right'; c.fillText(`DAY ${String(idx + 1).padStart(2, '0')}`, w - 10, 24); c.textAlign = 'left';
    c.strokeStyle = 'rgba(70,207,244,0.35)'; c.lineWidth = 2; c.strokeRect(1, 1, w - 2, h - 2);
    c.restore();
  }

  eyeTile(c: C, w: number, h: number, i: number, col: number, row: number, t: number, k: number) {
    const col5 = FIVE[Math.floor(hash(i, 3) * 5) % 5]!;
    const rg = this.rig(t);
    // the open lid, with a blink now and then
    const per = 3.4 + 3.2 * hash(i, 11), ph = ((t + hash(i, 12) * per) % per) / per;
    const blink = ph > 0.965 ? Math.sin(((ph - 0.965) / 0.035) * Math.PI) : 0;
    const open = ease.outBack(clamp(k)) * (1 - 0.92 * blink);
    // all eyes look at the wall point the camera looks at, with a little wander
    const lx = clamp((rg.fx - col) * 0.28, -1, 1) + 0.25 * noise1(t * 0.6 + i, 5), ly = clamp((rg.fy - row) * 0.4, -1, 1) + 0.2 * noise1(t * 0.5 + i * 3, 6);
    const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.6); g.addColorStop(0, rgb(col5, 0.16 * k)); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // "remembers": a pale-cyan ripple runs out from the middle of the wall through every iris
    const tR = this.s('remembers') - 0.05, wave = t > tR - 0.3 ? Math.exp(-(((t - tR - Math.hypot(col - 5.5, row - 3.5) * 0.06) / 0.22) ** 2)) : 0;
    c.save(); c.globalAlpha *= clamp(k * 2);
    eye(c, w / 2, h / 2 + 3, w * 0.36, Math.min(1.1, open + 0.12 * wave), lx, ly, wave > 0.02 ? mix(col5, '#C8F6FF', wave) : col5);
    c.font = font(MONOM, 12); c.fillStyle = 'rgba(140,160,175,0.6)'; c.fillText(`CH ${String(i + 1).padStart(2, '0')}`, 9, h - 8);
    c.restore();
  }

  private noiseCv?: HTMLCanvasElement;
  /** one pre-drawn sheet of static; a NO SIGNAL tile shows a random window of it each frame (one drawImage instead of ~1000 rects) */
  noiseSheet() {
    if (!this.noiseCv) {
      const n = document.createElement('canvas'); n.width = 480; n.height = 270;
      const x = n.getContext('2d')!;
      for (let y = 0; y < 270; y += 5) for (let xx = 0; xx < 480; xx += 6) { const v = hash(xx, y, 77); if (v > 0.45) { x.fillStyle = `rgba(200,210,220,${0.1 + 0.4 * v})`; x.fillRect(xx, y, 6, 5); } }
      this.noiseCv = n;
    }
    return this.noiseCv;
  }
  noSignal(c: C, w: number, h: number, i: number, t: number) {
    const fr = Math.floor(t * 30);
    c.drawImage(this.noiseSheet(), -Math.floor(hash(i, fr, 1) * (480 - w)), -Math.floor(hash(i, fr, 2) * (270 - h)));
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(w / 2 - 62, h / 2 - 15, 124, 28);
    c.font = font(MONOB, 15); c.fillStyle = REC; c.textAlign = 'center'; c.fillText('NO SIGNAL', w / 2, h / 2 + 5); c.textAlign = 'left';
  }

  override glow(i: number, col: number, row: number, t: number): [number, number, number] {
    const inf = this.info(i, col, row, t);
    if (inf.nosig > 0) return [0.05, 0.05, 0.06];
    if (inf.eyeK > 0) return lin(FIVE[Math.floor(hash(i, 3) * 5) % 5]!, 0.2 * clamp(inf.eyeK));
    if (inf.dayIdx >= 0 && inf.dayK > 0) return lin(inf.dayIdx === 29 ? REC : CYAN, 0.16 * inf.dayK);
    return [0, 0, 0];
  }

  // ------------------------------------------------------------------ the hero panes
  override panes_(): PaneDef[] {
    const L = this.L, h = this.hero, end = this.ctx.end;
    const defs: PaneDef[] = [
      { tile: h.hook!, win: [0, this.tMorph + 2], draw: (c, t) => this.pHook(c, t) },
      { tile: h.proc!, win: [this.s('windows'), L[2]!], draw: (c, t) => this.pProc(c, t) },
      { tile: h.hist!, win: [this.landings[0]! - 0.8, L[3]!], draw: (c, t) => this.pHist(c, t) },
      { tile: h.cards!, win: [this.landings[1]! - 0.8, L[4]!], draw: (c, t) => this.pCards(c, t) },
      { tile: h.file!, win: [this.landings[2]! - 0.8, L[5]!], draw: (c, t) => this.pFile(c, t) },
      { tile: h.port!, win: [this.landings[3]! - 0.8, L[6]!], draw: (c, t) => this.pPort(c, t) },
      { tile: h.race!, win: [this.landings[4]! - 0.8, this.tCatch + 1], draw: (c, t) => this.pRace(c, t) },
    ];
    return defs.map((p) => ({ ...p, win: [p.win[0], Math.min(end, p.win[1])] as [number, number] }));
  }

  // ---------- pane 0: the live monitor (60 s) that becomes 30 days
  pHook(c: C, t: number) {
    const on = ease.outExpo(clamp(t / 0.34));
    c.fillStyle = '#03060A'; c.fillRect(0, 0, PX_W, PX_H);
    c.save(); c.translate(960, 540); c.scale(1, 0.012 + 0.988 * on); c.translate(-960, -540);
    const g = c.createLinearGradient(0, 0, 0, PX_H); g.addColorStop(0, '#0B1822'); g.addColorStop(1, '#060D14'); c.fillStyle = g; c.fillRect(0, 0, PX_W, PX_H);
    const xL = 150, xR = 1780, y0 = 340, y1 = 850, hh = y1 - y0;
    const v = (xR - xL) / (this.tExit - this.tEnter); // px per video second
    const morph = ease.inOutCubic(clamp((t - this.tMorph) / 0.5)), reveal = ease.inOutCubic(clamp((t - this.tMorph - 0.2) / 1.1));
    lab(c, 'CPU', 130, 124, 66, DISPM, BONE, { sp: 3 });
    lab(c, morph < 0.5 ? 'PERFORMANCE CHART  ·  LAST 60 SECONDS' : 'HISTORY  ·  LAST 30 DAYS  (ARGUS, BY DEFAULT)', 132, 176, 26, MONOM, rgb(ASH, 1), { sp: 4 });
    c.fillStyle = GREEN; c.beginPath(); c.arc(1560, 112, 9, 0, TAU); c.fill(); lab(c, morph < 0.5 ? 'LIVE' : 'RECORDED', 1584, 122, 30, MONOB, GREEN, { sp: 4 });
    c.strokeStyle = 'rgba(120,160,185,0.14)'; c.lineWidth = 2;
    for (let k = 0; k <= 4; k++) { const y = y0 + (k / 4) * hh; c.beginPath(); c.moveTo(xL, y); c.lineTo(xR, y); c.stroke(); }
    if (morph < 1) {
      c.save(); c.globalAlpha *= 1 - morph;
      // the live chart: 60 s window, the data is a function of the time it was "now"
      const data = (tau: number) => {
        const dt = Math.abs(tau - (this.tEnter + 0.16));
        let d = 0.2 + 0.09 * noise1(tau * 3.1, 4) + 0.06 * noise1(tau * 8.3 + 5, 5);
        d += 0.74 * (dt < 0.16 ? 1 : Math.exp(-(((dt - 0.16) / 0.04) ** 2)));
        return clamp(d, 0.02, 0.97);
      };
      const n = 330, pts: [number, number][] = [];
      for (let k = 0; k <= n; k++) { const x = xL + (k / n) * (xR - xL), tau = t - (xR - x) / v; pts.push([x, y1 - data(tau) * hh]); }
      c.save(); c.beginPath(); c.rect(xL, y0 - 20, xR - xL, hh + 40); c.clip();
      c.strokeStyle = 'rgba(120,160,185,0.12)'; c.lineWidth = 2;
      for (let k = -1; k < 8; k++) { const x = xR - ((t * v + k * 280) % (8 * 280)) + 280; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke(); }
      const trace = () => { c.beginPath(); pts.forEach(([x, y], k) => { if (k) c.lineTo(x, y); else c.moveTo(x, y); }); };
      trace(); c.lineTo(xR, y1); c.lineTo(xL, y1); c.closePath(); const gf = c.createLinearGradient(0, y0, 0, y1); gf.addColorStop(0, 'rgba(70,207,244,0.30)'); gf.addColorStop(1, 'rgba(70,207,244,0.02)'); c.fillStyle = gf; c.fill();
      trace(); c.strokeStyle = CYAN; c.lineWidth = 5; c.lineJoin = 'round'; c.shadowColor = CYAN; c.shadowBlur = 16; c.stroke(); c.shadowBlur = 0;
      const xs = xR - (t - (this.tEnter + 0.16)) * v;
      c.save(); c.beginPath(); c.rect(xs - 92, y0 - 30, 184, hh + 60); c.clip(); trace(); c.strokeStyle = REC; c.shadowColor = REC; c.shadowBlur = 26; c.lineWidth = 7; c.stroke(); c.restore();
      c.restore();
      if (xs > xL - 40 && xs < xR + 40) {
        const a = clamp((xs - xL - 40) / 160) * clamp((xR + 40 - xs) / 80), yp = y1 - 0.94 * hh;
        c.save(); c.globalAlpha *= a;
        c.strokeStyle = REC; c.lineWidth = 3; c.beginPath(); c.moveTo(xs, yp - 14); c.lineTo(xs, yp - 52); c.stroke();
        lab(c, 'FREEZE', xs, yp - 66, 44, DISPM, REC, { align: 'center', sp: 5 });
        c.restore();
      }
      // the 60 s limit: everything left of it is forgotten (static)
      const fade = c.createLinearGradient(xL, 0, xL + 360, 0); fade.addColorStop(0, 'rgba(6,13,20,1)'); fade.addColorStop(1, 'rgba(6,13,20,0)');
      c.fillStyle = fade; c.fillRect(xL - 4, y0 - 24, 364, hh + 48);
      const fr = Math.floor(t * 30);
      for (let k = 0; k < 120; k++) { const bx = xL + hash(k, 1, fr) * 240, by = y0 + hash(k, 2, fr) * hh; c.fillStyle = `rgba(190,205,215,${0.1 + 0.3 * hash(k, 3, fr)})`; c.fillRect(bx, by, 10, 7); }
      const gone = clamp((t - (this.tExit - 1.0)) / 0.9);
      c.globalAlpha *= 0.4 + 0.6 * gone;
      lab(c, '60 S AGO', xL, y1 + 62, 28, MONOB, rgb(ASH, 1), { sp: 4 });
      lab(c, 'NOW', xR, y1 + 62, 28, MONOB, BONE, { align: 'right', sp: 4 });
      c.globalAlpha = 1;
      c.strokeStyle = 'rgba(238,242,245,0.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(xL, y1 + 24); c.lineTo(xL, y1 + 38); c.lineTo(xR, y1 + 38); c.lineTo(xR, y1 + 24); c.stroke();
      // the freeze has left the window: a stamp says so
      const gk = pr(t, this.tExit - 0.15, this.tExit + 0.15, ease.linear) * (1 - pr(t, this.tMorph - 0.25, this.tMorph + 0.1, ease.linear));
      if (gk > 0) {
        const sh = Math.sin(t * 70) * 5 * Math.exp(-(t - this.tExit) * 3);
        c.save(); c.globalAlpha *= clamp(gk * 1.5); c.translate(xL + 640 + sh, y0 + hh * 0.46); c.rotate(-0.05); c.scale(0.8 + 0.2 * ob(pr(t, this.tExit - 0.15, this.tExit + 0.2, ease.linear)), 1);
        c.font = font(DISPM, 190); c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 20; c.strokeStyle = 'rgba(3,6,9,0.9)'; c.strokeText('GONE', 0, 0);
        c.shadowColor = REC; c.shadowBlur = 44; c.fillStyle = REC; c.fillText('GONE', 0, 0); c.shadowBlur = 0;
        lab(c, 'OLDER THAN 60 SECONDS', 0, 60, 30, MONOB, rgb(BONE, 1), { align: 'center', sp: 5 });
        c.restore();
      }
      c.restore();
    }
    if (reveal > 0) {
      // the thirty-day chart draws itself left to right; the spike is still there
      c.save(); c.globalAlpha *= clamp(morph * 1.4);
      stepChart(c, this.month, xL, y0, xR - xL, hh, { reveal, lw: 4.5, fill: 0.22, col: CYAN });
      const sx = xL + ((144 + 0.5) / BINS) * (xR - xL);
      if (reveal > 0.96) {
        const a = clamp((t - (this.tMorph + 1.25)) / 0.3);
        c.save(); c.globalAlpha *= a; c.strokeStyle = REC; c.lineWidth = 6; c.shadowColor = REC; c.shadowBlur = 24;
        c.beginPath(); c.arc(sx, y1 - 0.86 * hh, 38 + 10 * Math.sin(t * 6), 0, TAU); c.stroke(); c.shadowBlur = 0;
        lab(c, 'STILL THERE', sx - 52, y0 - 6, 34, DISPM, REC, { align: 'right', sp: 4 }); c.restore();
      }
      lab(c, '30 DAYS AGO', xL, y1 + 62, 28, MONOB, rgb(ASH, 1), { sp: 4 });
      lab(c, 'NOW', xR, y1 + 62, 28, MONOB, BONE, { align: 'right', sp: 4 });
      c.restore();
    }
    c.restore();
    if (t < 0.4) { const k = 1 - t / 0.4; c.fillStyle = `rgba(255,255,255,${0.9 * k})`; c.fillRect(0, 540 - 5, PX_W * clamp(t / 0.12), 10); }
  }

  // ---------- pane 1: the real Processes page with the five cards
  pProc(c: C, t: number) {
    const t0 = this.s('windows') + 0.5;
    cardsPage(c, { t, on: [0, 1, 2, 3, 4].map((i) => pr(t, t0 + i * 0.1, t0 + i * 0.1 + 0.4)), snap: [0, 0, 0, 0, 0], rows: pr(t, t0 + 0.2, t0 + 0.9), tab: 0 });
  }

  // ---------- pane 3: the five cards, lit as they are named
  pCards(c: C, t: number) {
    const hit = [this.s('cpu'), this.s('memory'), this.s('disk'), this.s('network'), this.s('gpu')];
    cardsPage(c, { t, on: [1, 1, 1, 1, 1], snap: hit.map((h) => pulse(t, h - 0.05, 0.45)), rows: 1, tab: 0 });
  }

  // ---------- pane 2: History (the wow)
  histState(t: number): { st: HistState; cur: [number, number]; press: number; tab: number } {
    const S = this.s.bind(this);
    const tTab = S('history') + 0.05, tRange = S('range') - 0.2, tClick = S('and2') - 0.05, tList = S('shows') - 0.12;
    const tab = pr(t, tTab, tTab + 0.28, ease.inOutCubic) * 5;
    const range = pr(t, tRange, tRange + 0.45, ease.inOutCubic);
    const spikeX = (98 + 0.5) / BINS;
    const px = (u: number) => OX + u * K, py = (u: number) => u * K;
    const pTab: [number, number] = [px(tabCx(5)), py(20)], pDrop: [number, number] = [px(62), py(156)], pSp: [number, number] = [px(22 + spikeX * 396), py(74)];
    const cur = path(t, [
      [S('open') - 0.5, px(420), py(230)], [S('open') + 0.3, px(300), py(120)], [tTab - 0.12, ...pTab], [tTab + 0.3, ...pTab],
      [tRange - 0.35, ...pDrop], [tRange + 0.45, ...pDrop], [S('click') + 0.1, px(70), py(98)], [S('moment') + 0.2, px(230), py(96)],
      [S('chart') + 0.1, px(120), py(96)], [tClick - 0.2, px(250), py(90)], [tClick, ...pSp], [tClick + 0.6, ...pSp], [S('busiest') + 0.2, px(190), py(215)], [S('time2') + 0.5, px(190), py(215)],
    ]);
    const press = Math.max(t >= tTab && t < tTab + 0.2 ? 1 : 0, t >= tRange && t < tRange + 0.2 ? 1 : 0, t >= tClick && t < tClick + 0.25 ? 1 : 0);
    const over = range > 0.9 && t > S('click') && cur[1] < py(130) && cur[1] > py(60) && cur[0] > px(22) && cur[0] < px(418);
    const hx = over ? clamp((cur[0] - px(22)) / (396 * K)) : -1;
    const clicked = t >= tClick;
    const selA = pr(t, tClick, tClick + 0.3);
    const hv = (x: number) => (this.hist.days[Math.min(BINS - 1, Math.max(0, Math.floor(x * BINS)))]! * 100).toFixed(1) + '%';
    const val = clicked ? hv(spikeX) : hx >= 0 ? hv(hx) : range > 0.5 ? '9.6%' : '8.8%';
    const sel: Proc[] = [
      { icon: 'handbrake', name: 'HandBrakeCLI.exe', cpu: 71.2, mem: '1.82 GB', memV: 0.7 },
      { icon: 'code', name: 'Code.exe', cpu: 9.1, mem: '1.34 GB', memV: 0.34 },
      { icon: 'edge', name: 'msedge.exe', cpu: 4.3, mem: '611.8 MB', memV: 0.1 },
    ];
    const latest: Proc[] = [
      { icon: 'edge', name: 'msedge.exe', cpu: 3.1, mem: '2.67 GB', memV: 0.34 },
      { icon: 'code', name: 'Code.exe', cpu: 1.4, mem: '1.34 GB', memV: 0.3 },
      { icon: 'explorer', name: 'explorer.exe', cpu: 0.2, mem: '167.5 MB', memV: 0.0 },
    ];
    const st: HistState = {
      range, days: this.hist.days, recent: this.hist.recent, hover: hx, sel: clicked ? spikeX : -1, selA, val,
      title: clicked ? 'Processes from Dec 19 15:00–15:30' : 'Latest processes', seg: clicked ? 1 : -1,
      rows: clicked ? sel : latest, rowsA: 1, rowsK: clicked ? pr(t, tList, tList + 0.6, ease.linear) : 1,
      dayLabels: ['Dec 18', 'Dec 19', 'Dec 20'], first: range > 0.5 ? 'Dec 17' : '15:57:24', last: range > 0.5 ? 'Dec 20' : 'Now',
    };
    return { st, cur, press, tab };
  }
  pHist(c: C, t: number) {
    const { st, cur, press, tab } = this.histState(t);
    c.fillStyle = U.win; c.fillRect(0, 0, PX_W, PX_H);
    svg(c, () => windowSvg(c, tab));
    c.save(); c.globalAlpha *= 1 - clamp((tab / 5) * 1.6);
    svg(c, () => filesSvg(c, { drop: 0, dlg: 0, check: 0, found: 0, hov: -1, press: 0, gone: 0 }, false));
    c.restore();
    c.save(); c.globalAlpha *= clamp((tab / 5 - 0.35) * 1.8);
    svg(c, () => historySvg(c, st, false));
    c.restore();
    pointer(c, cur[0], cur[1], 1.0, '#FFFFFF', '#101418', press);
  }

  // ---------- pane 4: file locks
  pFile(c: C, t: number) {
    const S = this.s.bind(this);
    const tDrag = S('drag') - 0.2, tDrop = S('window') + 0.05, tDlg = tDrop + 0.08, tFound = S('lists') - 0.1;
    const dlg = pr(t, tDlg, tDlg + 0.4, ease.outCubic), found = pr(t, tFound, tFound + 0.35);
    const px = (u: number) => OX + u * K, py = (u: number) => u * K;
    const cur = path(t, [
      [S('file') - 0.3, px(-40), py(120)], [S('file') + 0.4, px(30), py(124)], [tDrag, px(30), py(124)], [tDrop - 0.35, px(150), py(150)], [tDrop, px(210), py(150)],
      [tDrop + 0.4, px(250), py(176)], [S('holding') - 0.1, px(250), py(176)], [S('open4') - 0.1, px(355), py(176)], [S('open4') + 0.6, px(355), py(176)],
    ]);
    const dropT = pr(t, S('onto') - 0.15, S('onto') + 0.2) * (t < tDrop + 0.05 ? 1 : 0);
    c.fillStyle = U.win; c.fillRect(0, 0, PX_W, PX_H);
    svg(c, () => filesSvg(c, { drop: dropT, dlg, check: (t - tDlg) * 1.4, found, hov: t >= S('holding') + 0.1 ? 0 : -1, press: 0, gone: 0 }));
    // the file: sits at the left edge with a lock while it will not delete, then follows the cursor into the window
    const fa = pr(t, S('file') - 0.35, S('file') + 0.05) * (t > tDrop ? 0 : 1);
    if (fa > 0) {
      const follow = t >= tDrag;
      const cx = follow ? cur[0] + 26 : 120, cy = follow ? cur[1] + 40 : 640;
      const shake = !follow && t > S('wont') ? Math.sin(t * 60) * 5 * Math.exp(-(t - S('wont')) * 2.4) : 0;
      c.save(); c.globalAlpha *= fa; c.translate(cx + shake, cy);
      c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 24; c.shadowOffsetY = 8;
      c.fillStyle = '#2A2B31'; rr(c, -30, -48, 540, 96, 18); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.strokeStyle = U.line2; c.lineWidth = 2; rr(c, -30, -48, 540, 96, 18); c.stroke();
      c.save(); c.translate(-8, -26); c.scale(3.3, 3.3); icon(c, 'doc', 0, 0); c.restore();
      c.font = font(F_UI, 38); c.fillStyle = U.text; c.fillText('Quarterly report.xlsx', 64, 13);
      if (!follow || t < tDrag + 0.1) { c.fillStyle = REC; c.beginPath(); c.arc(470, -30, 32, 0, TAU); c.fill(); lock(c, 470, -32, 30, '#fff', REC); }
      c.restore();
    }
    pointer(c, cur[0], cur[1], 1.0, '#FFFFFF', '#101418', t >= tDrag && t < tDrag + 0.2 ? 1 : 0);
  }

  // ---------- pane 5: ports
  pPort(c: C, t: number) {
    const S = this.s.bind(this);
    const tType = S('8080') - 0.1, tFilter = S('search') + 0.15, tMenu = S('close') - 0.12, tClose = S('connection') + 0.12;
    const px = (u: number) => OX + u * K, py = (u: number) => u * K;
    const typed = pr(t, tType, tType + 0.5, ease.linear) * 4;
    const filter = pr(t, tFilter, tFilter + 0.5, ease.inOutCubic);
    const menu = pr(t, tMenu + 0.15, tMenu + 0.45, ease.outCubic);
    const closed = pr(t, tClose + 0.05, tClose + 0.45, ease.inCubic);
    const cur = path(t, [
      [S('port') - 0.4, px(300), py(230)], [S('port') + 0.2, px(110), py(52)], [tFilter + 0.4, px(110), py(52)], [S('owns') - 0.1, px(80), py(138)], [tMenu, px(180), py(138)],
      [tMenu + 0.5, px(150), py(162)], [tClose + 0.2, px(150), py(162)], [tClose + 0.9, px(300), py(210)],
    ]);
    c.fillStyle = U.win; c.fillRect(0, 0, PX_W, PX_H);
    svg(c, () => connSvg(c, { typed, caret: t, filter, rowHi: pr(t, S('owns') + 0.05, S('owns') + 0.3), menu: t < tClose + 0.05 ? menu : 0, item: t > tMenu + 0.45 ? 0 : -1, closed }));
    pointer(c, cur[0], cur[1], 1.0, '#FFFFFF', '#101418', t > tClose && t < tClose + 0.25 ? 1 : 0);
  }

  // ---------- pane 6: the race (real time)
  pRace(c: C, t: number) {
    const [t1, t2] = this.race;
    c.fillStyle = '#080D12'; c.fillRect(0, 0, PX_W, PX_H);
    c.strokeStyle = 'rgba(120,160,185,0.07)'; c.lineWidth = 2;
    for (let x = 0; x < PX_W; x += 80) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, PX_H); c.stroke(); }
    for (let y = 0; y < PX_H; y += 80) { c.beginPath(); c.moveTo(0, y); c.lineTo(PX_W, y); c.stroke(); }
    lab(c, "THE PROJECT'S OWN BENCHMARK", 90, 112, 34, DISPM, BONE, { sp: 5 });
    lab(c, 'IDLE PC (ABOUT 12% CPU)  ·  RYZEN 9 9950X  ·  MEDIANS  ·  FROM THE CLICK TO THE COMPLETE VIEW', 92, 158, 22, MONOM, rgb(ASH, 1), { sp: 3 });
    c.fillStyle = Math.floor(t * 2.2) % 2 === 0 ? REC : '#6A1A16'; c.beginPath(); c.arc(1450, 100, 11, 0, TAU); c.fill(); lab(c, 'ANIMATED TO SCALE', 1476, 110, 30, MONOB, BONE, { sp: 4 });
    const lanes = (y: number, title: string, t0: number, a: number, b: number, scale: number, fmt: (ms: number, total: number) => string, show: number) => {
      if (show <= 0) return;
      c.save(); c.globalAlpha *= clamp(show);
      lab(c, title, 90, y - 20, 30, MONOB, rgb(ASH, 1), { sp: 5 });
      const x0 = 660, wTrack = 840, el = Math.max(0, (t - t0) * 1000);
      // READY until the click that starts the clock, GO for a moment after it
      if (t < t0) lab(c, 'READY', 1840, y - 20, 30, MONOB, Math.floor(t * 3) % 2 === 0 ? AMBER : rgb(AMBER, 0.35), { align: 'right', sp: 5 });
      else if (t < t0 + 0.45) lab(c, 'GO', 1840, y - 20, 30, MONOB, GREEN, { align: 'right', sp: 5 });
      // the time axis
      const ay = y + 18 + 2 * 124 - 8, step = scale > 2000 ? 1000 : 250;
      c.strokeStyle = 'rgba(160,190,210,0.4)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, ay); c.lineTo(x0 + wTrack, ay); c.stroke();
      for (let ms = 0; ms <= scale + 1; ms += step) {
        const xx = x0 + (ms / scale) * wTrack;
        c.beginPath(); c.moveTo(xx, ay - 6); c.lineTo(xx, ay + 8); c.stroke();
        lab(c, scale > 2000 ? `${ms / 1000} s` : ms === 0 ? '0' : ms === 1000 ? '1 s' : `${ms / 1000}`, xx, ay + 34, 19, MONOM, rgb(ASH, 0.9), { align: 'center', sp: 1 });
      }
      const rows: [string, number, string][] = [['ARGUS', a, CYAN], ['WINDOWS TASK MANAGER', b, '#9AA7B0']];
      rows.forEach(([name, total, col], i) => {
        const yy = y + 18 + i * 124, done = el >= total;
        lab(c, name, 90, yy + 62, i ? 29 : 40, DISPM, i ? rgb('#B7C2CB', 1) : BONE, { sp: 1 });
        c.fillStyle = 'rgba(120,160,185,0.12)'; rr(c, x0, yy + 18, wTrack, 56, 12); c.fill();
        const bw = (Math.min(el, total) / scale) * wTrack;
        if (bw > 0) { c.save(); c.shadowColor = col; c.shadowBlur = done && !i ? 34 : 18; c.fillStyle = col; rr(c, x0, yy + 18, Math.max(14, bw), 56, 12); c.fill(); c.restore(); }
        c.save(); c.textAlign = 'right';
        c.font = font(MONOX, done ? 66 : 54); c.fillStyle = done ? (i ? '#D7DEE4' : CYAN) : 'rgba(238,242,245,0.8)';
        if (done && !i) { c.shadowColor = CYAN; c.shadowBlur = 28; }
        c.fillText(fmt(Math.min(el, total), total), 1840, yy + 72); c.restore();
        if (done) { c.strokeStyle = i ? '#D7DEE4' : GREEN; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); const cx = x0 + Math.max(14, bw) - 44, cy = yy + 46; c.moveTo(cx - 14, cy); c.lineTo(cx - 4, cy + 12); c.lineTo(cx + 16, cy - 12); c.stroke(); }
      });
      c.restore();
    };
    const fmt1 = (ms: number, total: number) => (ms >= total ? (total === 2970 ? '2,970 ms' : `${total} ms`) : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);
    lanes(300, 'COLD START', t1, 739, 2970, 3200, fmt1, pr(t, this.landings[4]! + 0.15, this.landings[4]! + 0.55));
    lanes(700, 'SORT BY PROCESS ID', t2, 52, 871, 1000, (ms, total) => `${ms >= total ? total : Math.round(ms)} ms`, pr(t, t2 - 0.9, t2 - 0.3));
    // the ratios of the two medians once the slower lane is in
    const r1 = pr(t, t1 + 3.0, t1 + 3.35, ease.outBack), r2 = pr(t, t2 + 0.9, t2 + 1.25, ease.outBack);
    if (r1 > 0 && t < t2 - 0.4) { c.save(); c.globalAlpha *= clamp(r1); lab(c, '2,970 ÷ 739 = 4.0×', 1850, 262, 38, DISPM, GREEN, { align: 'right', sp: 3 }); c.restore(); }
    if (r2 > 0) { c.save(); c.globalAlpha *= clamp(r2); lab(c, '871 ÷ 52 = 16.8×', 1850, 662, 38, DISPM, GREEN, { align: 'right', sp: 3 }); c.restore(); }
  }

  // ------------------------------------------------------------------ the overlay
  override draw(c: C, f: Frame) {
    const t = f.t;
    this.thirty(c, t);
    this.title(c, t);
    this.callout(c, t);
    this.frames(c, t);
    this.plates(c, t);
    this.catchTitle(c, t);
    this.endMark(c, t);
    this.tagLine(c, t);
    this.rewOsd(c, t);
  }
  override top(c: C, f: Frame) {
    const t = f.t;
    this.captions(c, t, 1010);
    // the small subscribe card after the race, the full one at the end
    const tMini = this.s('close') - 0.4;
    if (t >= tMini && t < tMini + 3.4) subscribe(c, t, tMini, tMini + 3.4, { x: W - 290, y: 700, s: 0.4, dark: true });
    const t0 = this.s('subscribe') - 0.1;
    if (t >= t0) subscribe(c, t, t0, this.ctx.end + 1, { x: W / 2, y: 740, s: 1.0, dark: true });
  }

  /** the big "30 DAYS" over the wall */
  thirty(c: C, t: number) {
    const t0 = this.s('thirty') - 0.05, t1 = this.tEyes + 0.1;
    if (t < t0 || t > t1 + 0.5) return;
    const out = pr(t, t1, t1 + 0.4, ease.inCubic);
    const txtS = '30 DAYS', size = 330;
    c.save(); c.translate(W / 2, 520 - out * 60); c.globalAlpha *= 1 - out;
    c.font = font(DISPM, size);
    const wd = measure(txtS, DISPM, size, 4);
    let x = -wd / 2;
    for (let i = 0; i < txtS.length; i++) {
      const ch = txtS[i]!, wch = measure(ch, DISPM, size, 4), k = ob(pr(t, t0 + i * 0.045, t0 + i * 0.045 + 0.3, ease.linear));
      c.save(); c.translate(x + wch / 2, 120); c.scale(0.5 + 0.5 * k, 0.5 + 0.5 * k); c.globalAlpha *= clamp(k * 2);
      c.font = font(DISPM, size); c.shadowColor = CYAN; c.shadowBlur = 50; c.lineJoin = 'round'; c.lineWidth = 16; c.strokeStyle = 'rgba(3,6,9,0.9)'; c.textAlign = 'center'; c.strokeText(ch, 0, 0);
      c.fillStyle = BONE; c.fillText(ch, 0, 0); c.restore();
      x += wch;
    }
    const k2 = pr(t, this.s('default') - 0.1, this.s('default') + 0.2);
    lab(c, 'BY DEFAULT  ·  RECORDED, NOT LIVE', 0, 196, 30, MONOB, rgb(CYAN, k2), { align: 'center', sp: 6 });
    c.restore();
  }

  /** ARGUS title over the eyes, with the stats chips */
  title(c: C, t: number) {
    const t0 = this.s('argus') - 0.1, t1 = this.s('windows') - 0.1;
    if (t < t0 || t > t1 + 0.6) return;
    const out = pr(t, t1, t1 + 0.5, ease.inCubic);
    c.save(); c.translate(0, -out * 90); c.globalAlpha *= 1 - out;
    const txtS = 'ARGUS', size = 270, wd = measure(txtS, DISPW, size, 6);
    const lx = W / 2 - (220 + 30 + wd) / 2;
    const kl = ob(pr(t, t0, t0 + 0.4, ease.linear));
    c.save(); c.translate(lx + 110, 400); c.scale(kl, kl); logo(c, -110, -110, 220, clamp((t - t0) / 0.9), 0.5); c.restore();
    let x = lx + 250;
    for (let i = 0; i < txtS.length; i++) {
      const ch = txtS[i]!, wch = measure(ch, DISPW, size, 6), k = ease.outExpo(pr(t, t0 + 0.12 + i * 0.05, t0 + 0.5 + i * 0.05, ease.linear));
      c.save(); c.beginPath(); c.rect(x - 8, 250, wch + 16, 220); c.clip();
      c.font = font(DISPW, size); c.textBaseline = 'alphabetic'; c.translate(x, 460 + (1 - k) * 240);
      c.shadowColor = CYAN; c.shadowBlur = 40; c.lineJoin = 'round'; c.lineWidth = 14; c.strokeStyle = 'rgba(3,6,9,0.9)'; c.strokeText(ch, 0, 0);
      c.fillStyle = BONE; c.fillText(ch, 0, 0); c.restore();
      x += wch;
    }
    const chips: [string, string][] = [['A WINDOWS TASK MANAGER', CYAN], ['WRITTEN IN RUST', ORANGE], ['AGPL-3.0', GREEN], ['25K+ STARS', OSD]];
    const CS = 36;
    const ws = chips.map(([s], i) => measure(s, MONOB, CS, 3) + 64 + (i === 3 ? 52 : 0));
    const total = ws.reduce((a, b) => a + b + 20, -20);
    let cx = W / 2 - total / 2;
    chips.forEach(([s, col], i) => {
      const k = ob(pr(t, t0 + 1.0 + i * 0.16, t0 + 1.35 + i * 0.16, ease.linear));
      c.save(); c.translate(cx + ws[i]! / 2, 590); c.scale(k, k); c.globalAlpha *= clamp(k);
      c.fillStyle = 'rgba(4,8,12,0.88)'; rr(c, -ws[i]! / 2, -38, ws[i]!, 76, 38); c.fill(); c.strokeStyle = col; c.lineWidth = 3.5; rr(c, -ws[i]! / 2, -38, ws[i]!, 76, 38); c.stroke();
      if (i === 3) { star(c, -ws[i]! / 2 + 46, -1, 19, col); lab(c, s, 26, 13, CS, MONOB, col, { align: 'center', sp: 3 }); } else lab(c, s, 0, 13, CS, MONOB, col, { align: 'center', sp: 3 });
      c.restore();
      cx += ws[i]! + 20;
    });
    c.restore();
  }

  /** the culprit call-out over the History pane */
  callout(c: C, t: number) {
    const t0 = this.s('processes') - 0.15, t1 = this.landings[1]! - 0.5;
    if (t < t0 || t > t1 + 0.4) return;
    const k = ob(pr(t, t0, t0 + 0.35, ease.linear)), out = pr(t, t1, t1 + 0.3, ease.inCubic);
    const hp = this.hero.hist!;
    const [x0, y0] = this.paneToScreen(hp, (OX + 20 * K) / PX_W, (203 * K) / PX_H), [x1, y1] = this.paneToScreen(hp, (OX + 424 * K) / PX_W, (221 * K) / PX_H);
    c.save(); c.globalAlpha *= clamp(k) * (1 - out);
    c.strokeStyle = REC; c.lineWidth = 6; c.shadowColor = REC; c.shadowBlur = 26;
    c.beginPath(); c.roundRect(x0 - 8, y0 - 6, x1 - x0 + 16, y1 - y0 + 12, 14); c.stroke(); c.shadowBlur = 0;
    // the label is a red stamp on the top edge of the ring, at its right end
    const lw = 470, lh = 78, lx = x1 + 8 - lw, ly = y0 - 6 - lh + 4;
    c.translate(lx + lw / 2, ly + lh / 2); c.rotate(-0.018); c.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
    c.fillStyle = REC; c.shadowColor = REC; c.shadowBlur = 24; rr(c, -lw / 2, -lh / 2, lw, lh, 14); c.fill(); c.shadowBlur = 0;
    c.font = font(DISPM, 54); c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText('PRIME SUSPECT', 0, 19);
    c.restore();
  }

  /** a strip of five-second frames above the cards */
  frames(c: C, t: number) {
    const t0 = this.s('five') - 0.2, t1 = this.landings[2]! - 0.45;
    if (t < t0 || t > t1 + 0.4) return;
    const a = pr(t, t0, t0 + 0.4) * (1 - pr(t, t1, t1 + 0.35));
    c.save(); c.globalAlpha *= a;
    const y = 112, cw = 190, ch = 112, gap = 24, speed = 150;
    lab(c, 'ONE FRAME EVERY 5 SECONDS', 84, y - 30, 24, MONOB, rgb(CYAN, 1), { sp: 4 });
    c.save(); c.beginPath(); c.rect(70, y - 8, W - 140, ch + 16); c.clip();
    const n0 = Math.floor((t * speed) / (cw + gap));
    for (let k = n0 - 9; k <= n0 + 1; k++) {
      const x = W - 90 - (t * speed - k * (cw + gap));
      if (x < 40 || x > W) continue;
      c.save(); c.translate(x + cw / 2, y + ch / 2);
      c.fillStyle = 'rgba(6,12,18,0.92)'; rr(c, -cw / 2, -ch / 2, cw, ch, 10); c.fill(); c.strokeStyle = 'rgba(160,190,210,0.35)'; c.lineWidth = 2; rr(c, -cw / 2, -ch / 2, cw, ch, 10); c.stroke();
      FIVE.forEach((col, i) => { const v = 0.25 + 0.7 * hash(k, i, 3); c.fillStyle = col; c.fillRect(-cw / 2 + 14 + i * 34, ch / 2 - 30 - v * (ch - 62), 22, v * (ch - 62)); });
      c.font = font(MONOB, 15); c.fillStyle = 'rgba(190,205,215,0.9)'; c.fillText(`${String(k).padStart(4, '0')}  +5s`, -cw / 2 + 14, -ch / 2 + 22);
      c.restore();
    }
    c.restore(); c.restore();
  }

  /** the catch: four plates */
  plates(c: C, t: number) {
    if (t < this.tCatch - 0.1 || t > this.tEnd + 0.3) return;
    const items: [string, string, string, number][] = [
      ['WINDOWS ONLY', 'WINDOWS 10 22H2 OR LATER · X64 + ARM64', 'README, SYSTEM REQUIREMENTS', this.s('windows7') - 0.15],
      ['NOT CODE-SIGNED YET', 'OFFICIAL RELEASES SHIP WITHOUT AUTHENTICODE SIGNATURES', 'README, CODE SIGNING POLICY', this.s('official') - 0.25],
      ["THE AUTHOR'S OWN BENCHMARK", 'TWO PCS · BUILD 0.8.0+1736 · LATEST ON 18 DEC: 0.9.1', 'DOCS, COMPARISON', this.s('authors') - 0.25],
      ['RECORDS ONLY WHILE RUNNING', 'NOT RUNNING = A GAP IN THE HISTORY', 'DOCS, HISTORY', this.s('history7') - 0.15],
    ];
    const out = pr(t, this.tEnd - 0.5, this.tEnd + 0.1, ease.inCubic);
    const x0 = 120, wP = 1040, hP = 150, gap = 18, y0 = 196;
    items.forEach(([h1, h2, src, ts], i) => {
      const k = ob(pr(t, ts, ts + 0.35, ease.linear));
      if (k <= 0) return;
      c.save(); c.globalAlpha *= clamp(k) * (1 - out); c.translate(x0 - (1 - k) * 160, y0 + i * (hP + gap));
      c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 30; c.shadowOffsetY = 10;
      c.fillStyle = 'rgba(5,9,13,0.92)'; rr(c, 0, 0, wP, hP, 14); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
      c.strokeStyle = 'rgba(160,190,210,0.28)'; c.lineWidth = 2; rr(c, 0, 0, wP, hP, 14); c.stroke();
      c.fillStyle = i === 3 ? REC : AMBER; rr(c, 0, 0, 16, hP, [14, 0, 0, 14]); c.fill();
      lab(c, `CATCH ${i + 1} OF 4`, 46, 38, 21, MONOB, i === 3 ? REC : AMBER, { sp: 4 });
      lab(c, h1, 46, 96, 58, DISPM, BONE, { sp: 1 });
      lab(c, h2, 46, 132, 21, MONOM, rgb(ASH, 1), { sp: 2.2 });
      lab(c, src, wP - 26, 38, 16, MONOM, rgb(ASH, 0.8), { align: 'right', sp: 2.4 });
      if (i === 3) {
        // a recording track with a hole where Argus was not running
        const bx = wP - 340, by = 104, bw = 290;
        c.fillStyle = 'rgba(70,207,244,0.85)'; rr(c, bx, by, bw * 0.34, 22, 6); c.fill(); rr(c, bx + bw * 0.7, by, bw * 0.3, 22, 6); c.fill();
        const fr = Math.floor(t * 30);
        for (let q = 0; q < 24; q++) { c.fillStyle = `rgba(200,210,220,${0.15 + 0.5 * hash(q, fr, 4)})`; c.fillRect(bx + bw * 0.37 + (q % 8) * (bw * 0.3 / 8), by + Math.floor(q / 8) * 7.3, bw * 0.3 / 8 - 1, 6.3); }
      }
      c.restore();
    });
  }

  /** "THE CATCH": slams in big, then settles as the header over the four plates */
  catchTitle(c: C, t: number) {
    const t0 = this.tCatch - 0.05, t1 = this.tEnd - 0.4;
    if (t < t0 || t > t1 + 0.4) return;
    const k = ob(pr(t, t0, t0 + 0.3, ease.linear)), mv = ease.inOutCubic(pr(t, t0 + 1.2, t0 + 1.75, ease.linear)), out = pr(t, t1, t1 + 0.35);
    const size = lerp(250, 66, mv), txtS = 'THE CATCH';
    c.save(); c.globalAlpha *= clamp(k) * (1 - out);
    c.font = font(DISPM, size);
    const wd = measure(txtS, DISPM, size, 6), left = lerp(W / 2 - wd / 2, 120, mv), cy = lerp(560, 146, mv);
    c.translate(left, cy); c.scale(lerp(0.8, 1, k), lerp(0.8, 1, k));
    c.font = font(DISPM, size); c.letterSpacing = '6px'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; c.lineWidth = size * 0.1; c.strokeStyle = 'rgba(3,6,9,0.95)'; c.strokeText(txtS, 0, 0);
    c.shadowColor = REC; c.shadowBlur = size * 0.3; c.fillStyle = BONE; c.fillText(txtS, 0, 0); c.shadowBlur = 0;
    c.fillStyle = REC; c.fillRect(0, size * 0.14, wd * (0.35 + 0.65 * mv), Math.max(5, size * 0.045));
    c.letterSpacing = '0px'; c.restore();
  }

  /** the sign-off mark: logo and name, once the wall has said "remembers" */
  endMark(c: C, t: number) {
    const t0 = this.s('remembers') + 0.1;
    if (t < t0) return;
    const k = ob(pr(t, t0, t0 + 0.45, ease.linear));
    c.save(); c.globalAlpha *= clamp(k); c.translate(W / 2, 190); c.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
    const txtS = 'ARGUS', size = 150, wd = measure(txtS, DISPW, size, 5);
    logo(c, -wd / 2 - 150, -84, 130, 1, 0.6);
    c.font = font(DISPW, size); c.letterSpacing = '5px'; c.lineJoin = 'round'; c.lineWidth = 12; c.strokeStyle = 'rgba(3,6,9,0.92)'; c.strokeText(txtS, -wd / 2 + 10, 40);
    c.shadowColor = CYAN; c.shadowBlur = 30; c.fillStyle = BONE; c.fillText(txtS, -wd / 2 + 10, 40); c.shadowBlur = 0; c.letterSpacing = '0px';
    lab(c, 'FREE  ·  OPEN SOURCE  ·  AGPL-3.0', 0, 96, 28, MONOB, rgb(CYAN, 1), { align: 'center', sp: 6 });
    lab(c, 'BY RAY-LEA  ·  GITHUB.COM/RAY-LEA/ARGUS', 0, 142, 22, MONOM, rgb(ASH, 1), { align: 'center', sp: 5 });
    lab(c, 'HISTORY STAYS ON YOUR PC  ·  NO USAGE TELEMETRY (PRIVACY POLICY)', 0, 176, 20, MONOM, rgb(ASH, 0.8), { align: 'center', sp: 4 });
    c.restore();
  }

  /** the small source/ILLUSTRATION line above the captions */
  tagLine(c: C, t: number) {
    const L = this.L, S = (k: string) => this.s(k);
    const spans: [number, number, string, boolean][] = [
      [0.15, this.tMorph - 0.1, 'TIME-LAPSE · INVENTED CHART · SOURCE: ARGUS README, COMPARISON TABLE', true],
      [this.tMorph + 0.35, this.tEyes - 0.2, 'INVENTED DATA · README: 30 DAYS ARE KEPT BY DEFAULT', true],
      [S('argus') + 0.95, S('windows') - 0.3, `SOURCE: GITHUB.COM/RAY-LEA/ARGUS · ${STARS} STARS ON 18 DEC 2026`, false],
      [S('windows') + 1.0, L[2]! - 0.35, 'RECREATED FROM THE README SCREENSHOT · SAMPLE APPS AND NUMBERS, NOT OUR MEASUREMENT', true],
      [L[2]! - 0.3, L[3]! - 0.6, 'RECREATED FROM THE README DEMOS · INVENTED SCENARIO AND DATES, NOT A REAL RECORDING', true],
      [L[3]! - 0.1, L[4]! - 0.6, 'RECREATED FROM THE README SCREENSHOT · SAMPLE APPS AND NUMBERS, NOT OUR MEASUREMENT', true],
      [L[4]! + 0.6, L[5]! - 0.6, 'README DEMO · RESULTS CAN BE INCOMPLETE (KNOWN ISSUES)', true],
      [L[5]! + 0.6, L[6]! - 0.5, 'README DEMO · CAN CLOSE IPV4 TCP CONNECTIONS', true],
      [L[6]! + 0.5, this.tCatch - 0.3, "ANIMATED FROM THE PROJECT'S MEDIANS · BUILD 0.8.0+1736 · 0.9.1 WAS LATEST ON 18 DEC · DOCS-EN/START/COMPARISON.MD", true],
    ];
    for (const [a, b, s, ill] of spans) { const k = pr(t, a, a + 0.3) * (1 - pr(t, b, b + 0.3)); if (k > 0) this.srcTag(c, s, k, ill, 948); }
  }

  /** REW and the date counter while the tape rewinds to the spike */
  rewOsd(c: C, t: number) {
    const [r0, r1] = this.tRew;
    if (t < r0 - 0.1 || t > r1 + 2.2) return;
    const k = clamp((t - r0 + 0.1) / 0.1) * (1 - clamp((t - r1 - 1.9) / 0.3));
    c.save(); c.globalAlpha *= k;
    const eased = ease.inOutCubic(clamp((t - r0) / (r1 - r0)));
    const mins = Math.round(lerp((20 * 24 + 16) * 60 + 2, (19 * 24 + 15) * 60 + 5, eased));
    const dd = Math.floor(mins / 1440), hh = Math.floor((mins % 1440) / 60), mm = mins % 60;
    const p2 = (n: number) => String(n).padStart(2, '0');
    const rew = t < r1, col = rew ? OSD : GREEN;
    // the transport icon is drawn (the mono font has no arrows): two triangles for REW, two bars for PAUSE
    c.fillStyle = col; c.strokeStyle = '#000'; c.lineWidth = 5; c.lineJoin = 'round';
    if (rew) for (const dx of [0, 34]) { c.beginPath(); c.moveTo(150 + dx, 92); c.lineTo(122 + dx, 106); c.lineTo(150 + dx, 120); c.closePath(); c.stroke(); c.fill(); }
    else for (const dx of [0, 22]) { c.beginPath(); c.rect(118 + dx, 90, 14, 32); c.stroke(); c.fill(); }
    osd(c, rew ? 'REW' : 'PAUSE', 196, 120, 44, col);
    osd(c, `DEC ${dd} 2026  ${p2(hh)}:${p2(mm)}`, 110, 172, 40, BONE);
    c.restore();
  }
}
