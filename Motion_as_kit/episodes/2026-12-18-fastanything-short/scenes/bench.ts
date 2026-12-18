// The Fast Anything Short, one continuous plate on a profiler's lab bench (theme `bench`).
//  1 POV: a terminal card slides in: `$ node report.ts`, a spinner and a stopwatch that counts up to 1.30 s and turns
//    orange on "slow".
//  2 "Hand it to one free tool": the card types `fast-anything go --native -- node report.ts`; FREE - OPEN SOURCE and
//    the name pop in.
//  3 "It profiles the run, then tests changes in a private copy": a flame graph grows (format.ts::formatTotals is the
//    hot bar), shrinks away, and the project folder is copied into a dashed PRIVATE COPY that takes the changes.
//  4 "the diff, the time saved, and the memory cost": a diff panel, then three stat chips light up in turn
//    (1.30 s -> 277 ms, 4.69x, peak memory 0.74x: the TypeScript invoice demo in the project's benchmark table).
//  5 Zod: two bars (676.5 ms -> 396.1 ms), a -41.4% badge, and 237 tests ticking green.
//  6 the noise chart: a shaded band around 1.0x and two 95% intervals; one clears it (VERIFIED), one overlaps it
//    (INCONCLUSIVE, PATCH LOCKED).
//  7 the name, a star counter (7,798 on 18 Dec 2026) and the repo URL.
//  8 the subscribe graphic.
// The terminal, flame graph, diff and chart are illustrations (tagged ILLUSTRATION); every number is from the
// project's README, website or docs/benchmarks.md (see script.json notes).
import { W } from '@engine/gl';
import { LIN } from '@engine/palette';
import { font, measure } from '@engine/type';
import { subscribe } from '@kit/_subscribe';
import {
  Bench, INK, INK2, GRAPH, ASH, BONE, SIG, EMBER, BLOOD, ACID, DISP, MONO, MONOM, MONOB, MONOX,
  clamp, ease, lerp, TAU, pr, punch, ob, rgb, mix, rr, lab, txt, card, titleBar, tag, check, lock, star, hatch, thousands, sparks,
  type LineBatch,
} from '@ep/bench';

type C = CanvasRenderingContext2D;
const STARS = 7798; // github.com/EL4CTEO/fast-anything on 2026-12-18 (GitHub API)
const TX = 90, TW = 900, TY = 420, TH = 780; // the terminal card

/** Mono text typed in from t0 over dur, with a block caret while typing and a blinking one after. */
function typeLine(ctx: C, prefix: string, cmd: string, x: number, y: number, size: number, t: number, t0: number, dur: number, col: string, o: { a?: number; caret?: boolean } = {}) {
  if (t < t0) return 0;
  const n = Math.min(cmd.length, Math.ceil(cmd.length * clamp((t - t0) / dur) - 1e-6));
  ctx.save();
  if (o.a !== undefined) ctx.globalAlpha *= o.a;
  ctx.font = font(MONOB, size); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ASH; ctx.fillText(prefix, x, y);
  const px = x + measure(prefix, MONOB, size), s = cmd.slice(0, n);
  ctx.fillStyle = col; ctx.fillText(s, px, y);
  const typing = n < cmd.length;
  if ((o.caret ?? true) && (typing || Math.floor(t * 3.2) % 2 === 0)) {
    ctx.fillStyle = SIG; ctx.fillRect(px + measure(s, MONOB, size) + 4, y - size * 0.78, size * 0.52, size * 0.92);
  }
  ctx.restore();
  return n;
}

export default class BenchScene extends Bench {
  /** the cuts between the beats: B2|B3, B3|B4, B4|B5, B5|B6, B6|B7, B7|B8 */
  cuts: number[] = [];
  override capPlan = [[3, 3, 2, 2], [3, 3], [3, 3, 3, 2], [2, 2, 3, 2, 2], [3, 2, 2, 2, 3, 2, 3], [3, 3, 2, 2], [2, 2, 3, 2], [3, 2, 2]];

  build() {
    this.take('POV', ['POV:', 'one', 'command', 'project', 'too', 'slow.']);
    this.take('Hand it', ['hand', 'free', ['tool2', 'tool.']]);
    this.take('It profiles', ['profiles', ['run3', 'run,'], 'then', ['tests3', 'tests'], 'changes', 'private', ['copy3', 'copy.']]);
    this.take('You get', ['diff', 'time', 'saved', 'memory', 'cost']);
    this.take('On a copy', [['copy5', 'copy'], 'zod', 'cut', ['run5', 'run'], '41', 'percent', ['and5', 'and'], '237', 'upstream', ['tests5', 'tests'], 'passed']);
    this.take('A win only', ['win', 'counts', 'beats', 'timing', 'noise']);
    this.take("It's called", ['called', 'fast', 'anything', 'over', '7500', 'github', 'stars']);
    this.take('Subscribe for', ['subscribe', 'day']);
    const L = this.ctx.lyrics.lines;
    this.cuts = [1, 2, 3, 4, 5, 6].map((i) => (L[i]!.end + L[i + 1]!.start) / 2);
  }

  /** x offset of beat group i (0 terminal, 1 profile, 2 diff, 3 zod, 4 noise, 5 name, 6 subscribe): in from the right, out to the left */
  off(t: number, i: number) {
    const cIn = i > 0 ? this.cuts[i - 1]! : null, cOut = i < 6 ? this.cuts[i]! : null;
    let o = 0;
    if (cIn !== null) o += (1 - ease.outExpo(clamp((t - (cIn - 0.05)) / 0.42))) * (W + 80);
    if (cOut !== null) o -= ease.inCubic(clamp((t - (cOut - 0.22)) / 0.27)) * (W + 80);
    return o;
  }

  override stage(ctx: C, t: number) {
    const groups = [this.terminal, this.profile, this.diff, this.zod, this.noise, this.name, this.outro];
    groups.forEach((fn, i) => {
      const o = this.off(t, i);
      if (Math.abs(o) > W + 40) return;
      ctx.save(); ctx.translate(o, 0);
      fn.call(this, ctx, t, o);
      ctx.restore(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    });
    this.wipes(ctx, t);
    this.hud(ctx, t);
  }

  /** a thin signal-orange bar sweeping right to left across each cut */
  wipes(ctx: C, t: number) {
    for (const c of this.cuts) {
      const k = pr(t, c - 0.14, c + 0.24, ease.inOutCubic);
      if (k <= 0 || k >= 1) continue;
      const x = (W + 140) * (1 - k) - 70;
      const g = ctx.createLinearGradient(x, 0, x + 220, 0);
      g.addColorStop(0, 'rgba(255,92,26,0.16)'); g.addColorStop(1, 'rgba(255,92,26,0)');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 220, 1920);
      ctx.fillStyle = SIG; ctx.shadowColor = SIG; ctx.shadowBlur = 24; ctx.fillRect(x - 3, 0, 6, 1920); ctx.shadowBlur = 0;
    }
  }

  /** the small tag top left: what kind of picture this is */
  hud(ctx: C, t: number) {
    const c = this.cuts;
    const items: [string, number, number][] = [
      ['ILLUSTRATION', -1, c[2]!], ['PROJECT BENCHMARK DATA', c[2]!, c[3]!], ['ILLUSTRATION', c[3]!, c[4]!],
      ['GITHUB, 18 DEC 2026', c[4]!, c[5]!],
    ];
    for (const [s, a, b] of items) {
      const k = clamp((t - a - 0.1) / 0.2) * clamp((b + 0.1 - t) / 0.2);
      if (k <= 0) continue;
      ctx.globalAlpha = k * 0.9;
      ctx.fillStyle = s === 'ILLUSTRATION' ? EMBER : ACID; ctx.beginPath(); ctx.arc(80, 168, 6, 0, TAU); ctx.fill();
      lab(ctx, s, 100, 176, 22, ASH, { sp: 3 });
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- 1 + 2: the terminal
  terminal(ctx: C, t: number) {
    const x = TX, w = TW;
    const enter = pr(t, -0.2, 0.6, ob), y = TY + (1 - enter) * 760;
    const hot = Math.pow(0.5, (t - this.s('slow')) / 0.14);
    ctx.globalAlpha = clamp((t + 0.2) / 0.2);
    tag(ctx, 'POV', x + 74, y - 50, { size: 34, col: INK, fill: SIG, fam: MONOX, padX: 24 });
    card(ctx, x, y, w, TH, { glow: t >= this.s('slow') ? rgb(SIG, 0.28 * Math.min(1, hot + 0.35)) : undefined, blur: 60, line: t >= this.s('slow') ? mix(GRAPH, SIG, 0.5 + 0.5 * hot) : GRAPH });
    titleBar(ctx, x, y, w, '~/project  -  zsh');
    // the prompt: the old command stays, dimmed, once the new one starts
    const k2 = pr(t, this.s('hand') - 0.3, this.s('hand') + 0.2, ease.inOutCubic);
    typeLine(ctx, '$ ', 'node report.ts', x + 44, y + 160, 50, t, 0.3, 0.8, mix(BONE, ASH, k2), { caret: t < this.s('hand') - 0.3 });
    // the spinner
    const t0 = this.s('one'), t1 = this.s('slow');
    const run = clamp((t - t0) / (t1 - t0)), v = 1.3 * run;
    if (t >= t0 - 0.1 && k2 < 1) {
      ctx.save(); ctx.globalAlpha *= 1 - k2;
      const done = t >= t1;
      if (!done) {
        ctx.strokeStyle = SIG; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(x + 64, y + 236, 17, t * 7, t * 7 + 4.2); ctx.stroke();
        txt(ctx, 'running...', x + 104, y + 247, 34, MONO, ASH);
      } else {
        check(ctx, x + 64, y + 236, 15, ACID, 6);
        txt(ctx, 'finished', x + 104, y + 247, 34, MONO, ASH);
      }
      ctx.restore();
    }
    // the stopwatch, big at first, then a chip at the top right of the card
    {
      const bx = 540, by = y + 592, size = 210;
      const cx = x + w - 130, cy = y + 160, cs = 44;
      const px = lerp(bx, cx, k2), py = lerp(by, cy, k2), sz = lerp(size, cs, k2) * punch(t, t1, 0.13, 0.1);
      const col = t >= t1 ? mix(SIG, '#FFFFFF', 0.75 * hot) : t > t0 ? BONE : ASH;
      const s = v.toFixed(2);
      const vw = measure(s, MONOX, sz), uw = measure(' s', MONOM, sz * 0.5), x0 = px - (vw + uw) / 2;
      ctx.save();
      ctx.globalAlpha *= 0.4 + 0.6 * clamp((t - 0.7) / 0.3);
      if (t >= t1) { ctx.shadowColor = rgb(SIG, 0.9); ctx.shadowBlur = 40 * (1 - k2 * 0.7); }
      ctx.font = font(MONOX, sz); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = col; ctx.textAlign = 'left';
      ctx.fillText(s, x0, py);
      ctx.shadowBlur = 0;
      ctx.font = font(MONOM, sz * 0.5); ctx.fillStyle = ASH;
      ctx.fillText(' s', x0 + vw, py);
      ctx.restore();
      if (k2 > 0.5) { ctx.save(); ctx.globalAlpha *= (k2 - 0.5) * 2; rr(ctx, cx - 82, cy - 40, 164, 62, 31); ctx.strokeStyle = SIG; ctx.lineWidth = 3; ctx.stroke(); ctx.restore(); }
      ctx.save(); ctx.globalAlpha *= (1 - k2) * clamp((t - 0.9) / 0.3);
      lab(ctx, 'ELAPSED', 540, y + 405, 26, ASH, { align: 'center', sp: 6 });
      // the progress bar under it
      const bx0 = x + 48, bw = w - 96, by0 = y + 680;
      rr(ctx, bx0, by0, bw, 16, 8); ctx.fillStyle = GRAPH; ctx.fill();
      if (run > 0) { rr(ctx, bx0, by0, Math.max(16, bw * run), 16, 8); ctx.fillStyle = t >= t1 ? SIG : mix(ASH, EMBER, run); ctx.fill(); }
      ctx.restore();
    }
    // 2: the new command, then the tag and the name
    {
      const a = this.s('hand') - 0.05;
      typeLine(ctx, '$ ', 'fast-anything go --native', x + 44, y + 290, 46, t, a, 0.62, BONE, { caret: t < this.s('hand') + 0.9 });
      typeLine(ctx, '    ', '-- node report.ts', x + 44, y + 356, 46, t, a + 0.62, 0.45, BONE, { caret: t >= a + 0.62 });
      const kf = ob(clamp((t - this.s('free')) / 0.28));
      if (kf > 0) tag(ctx, 'FREE  -  OPEN SOURCE', 540, y + 650, { size: 32, col: ACID, line: ACID, fam: MONOB, s: kf, padX: 30, fill: rgb(ACID, 0.1) });
      const kt = ob(clamp((t - this.s('tool2')) / 0.3));
      if (kt > 0) {
        ctx.save(); ctx.translate(540, y + 510); ctx.scale(kt, kt); ctx.globalAlpha *= clamp(kt * 2);
        ctx.shadowColor = rgb(SIG, 0.5); ctx.shadowBlur = 36;
        const wf = measure('FAST ', DISP, 70), wa = measure('ANYTHING', DISP, 70), cw = wf + wa + 90;
        rr(ctx, -cw / 2, -68, cw, 136, 26); ctx.fillStyle = INK; ctx.fill(); ctx.shadowBlur = 0;
        ctx.lineWidth = 4; ctx.strokeStyle = SIG; rr(ctx, -cw / 2, -68, cw, 136, 26); ctx.stroke();
        ctx.font = font(DISP, 70); ctx.textBaseline = 'alphabetic';
        const x0 = -(wf + wa) / 2;
        ctx.fillStyle = SIG; ctx.fillText('FAST ', x0, 25);
        ctx.fillStyle = BONE; ctx.fillText('ANYTHING', x0 + wf, 25);
        ctx.restore();
      }
    }
  }

  // ---------------------------------------------------------------- 3: profile, then a private copy
  profile(ctx: C, t: number) {
    const cIn = this.cuts[0]!;
    const FX = 90, FY = 250, FW = 900, FH = 700;
    const sh = pr(t, this.s('then') - 0.06, this.s('then') + 0.44, ease.inOutCubic), sc = lerp(1, 0.6, sh);
    const hot = Math.pow(0.5, (t - this.s('run3')) / 0.4) * (t >= this.s('run3') ? 1 : 0);
    ctx.save();
    ctx.translate(540, FY); ctx.scale(sc, sc); ctx.translate(-540, -FY);
    card(ctx, FX, FY, FW, FH);
    titleBar(ctx, FX, FY, FW, 'profile  -  node report.ts');
    // the flame graph, root at the bottom
    type Bar = [row: number, x0: number, x1: number, kind: 'base' | 'hot' | 'warm' | 'cool', label?: string];
    const bars: Bar[] = [
      [0, 0, 1, 'base', 'node report.ts'], [1, 0, 1, 'base', 'report.ts::(module)'],
      [2, 0, 0.62, 'hot', 'format.ts::formatTotals'], [2, 0.62, 0.86, 'warm'], [2, 0.86, 1, 'cool'],
      [3, 0.02, 0.44, 'hot'], [3, 0.66, 0.8, 'warm'],
      [4, 0.06, 0.34, 'hot'], [4, 0.69, 0.76, 'warm'],
      [5, 0.1, 0.26, 'hot'],
    ];
    const gx = FX + 40, gw = FW - 80, rowH = 84, step = 94, base = FY + FH - 36;
    bars.forEach(([row, a, b, kind, label], i) => {
      const t0 = cIn + 0.42 + row * 0.1 + (a > 0.5 ? 0.04 : 0);
      const g = pr(t, t0, t0 + 0.42, ease.outCubic);
      if (g <= 0) return;
      const y = base - rowH - row * step, x = gx + a * gw, bw = (b - a) * gw * g - 4;
      if (bw < 2) return;
      const heat = kind === 'hot' || kind === 'warm';
      const glow = kind === 'hot' ? hot : 0;
      ctx.save();
      if (glow > 0.02) { ctx.shadowColor = rgb(SIG, 0.9 * glow); ctx.shadowBlur = 44 * glow; }
      const grad = ctx.createLinearGradient(0, y, 0, y + rowH);
      if (kind === 'hot') { grad.addColorStop(0, '#FF7A3D'); grad.addColorStop(1, SIG); }
      else if (kind === 'warm') { grad.addColorStop(0, '#FFC24A'); grad.addColorStop(1, EMBER); }
      else if (kind === 'cool') { grad.addColorStop(0, '#323C4B'); grad.addColorStop(1, '#2B3340'); }
      else { grad.addColorStop(0, row === 0 ? '#303A49' : '#27303D'); grad.addColorStop(1, row === 0 ? '#27303D' : '#1F2733'); }
      rr(ctx, x, y, bw, rowH, 10); ctx.fillStyle = grad; ctx.fill();
      ctx.restore();
      if (label && g > 0.9) {
        ctx.save(); rr(ctx, x, y, bw, rowH, 10); ctx.clip();
        txt(ctx, label, x + 18, y + rowH / 2 + 10, 30, MONOB, heat ? INK : BONE);
        ctx.restore();
      }
      void i;
    });
    // the other hot function, named outside its short bars
    {
      const k = pr(t, this.s('run3') - 0.1, this.s('run3') + 0.3);
      if (k > 0) {
        const bx = gx + 0.725 * gw, by = base - rowH - 4 * step - 6;
        ctx.save(); ctx.globalAlpha *= k;
        ctx.strokeStyle = EMBER; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 44); ctx.stroke();
        txt(ctx, 'filter.ts::allowedAccounts', bx + 10, by - 56, 30, MONOB, EMBER, 'center');
        ctx.restore();
      }
    }
    ctx.restore();

    // the project folder, then its private copy
    const ap = pr(t, this.s('then') + 0.05, this.s('then') + 0.6, ob);
    if (ap > 0) {
      const dup = pr(t, this.s('private') - 0.25, this.s('private') + 0.45, ease.inOutCubic);
      const cw = 430, ch = 500, cy = 800 + (1 - ap) * 520;
      const ox = lerp(540 - cw / 2, 90, dup), cx = lerp(540 - cw / 2, 560, dup);
      const files = ['report.ts', 'format.ts', 'filter.ts', 'test.ts'];
      const folder = (x: number, copy: boolean, k: number) => {
        ctx.save(); ctx.globalAlpha *= k;
        // tab + body
        rr(ctx, x, cy - 46, copy ? 250 : 190, 56, [14, 14, 0, 0]); ctx.fillStyle = copy ? mix(INK2, EMBER, 0.12) : '#1B2230'; ctx.fill();
        card(ctx, x, cy, cw, ch, { fill: copy ? '#1A1812' : INK2, line: copy ? EMBER : GRAPH, dash: copy ? [14, 10] : undefined, lw: copy ? 3 : 2, r: 18, blur: copy ? 40 : 28, glow: copy ? rgb(EMBER, 0.18) : undefined });
        txt(ctx, copy ? 'PRIVATE COPY' : 'my-app/', x + 20, cy - 8, copy ? 24 : 26, MONOB, copy ? EMBER : ASH);
        files.forEach((f, i) => {
          const fy = cy + 58 + i * 92, edited = copy && (f === 'format.ts' || f === 'filter.ts') && t >= this.s('private') + 0.35 + (f === 'filter.ts' ? 0.1 : 0);
          if (edited) { rr(ctx, x + 14, fy - 34, cw - 28, 70, 12); ctx.fillStyle = rgb(EMBER, 0.14); ctx.fill(); }
          rr(ctx, x + 32, fy - 20, 32, 40, 6); ctx.strokeStyle = edited ? EMBER : ASH; ctx.lineWidth = 3; ctx.stroke();
          txt(ctx, f, x + 84, fy + 11, 34, edited ? MONOB : MONO, edited ? BONE : ASH);
          if (edited) txt(ctx, '~', x + cw - 52, fy + 12, 40, MONOX, EMBER);
        });
        ctx.restore();
      };
      if (dup > 0) folder(cx, true, clamp(dup * 2));
      folder(ox, false, 1);
      // the originals stay untouched: a lock on the original
      if (dup > 0.8) { ctx.save(); ctx.globalAlpha *= (dup - 0.8) * 5; lock(ctx, ox + cw - 46, cy + 44, 34, ASH); ctx.restore(); }
      // the changes arrive: two chips drop in over the folder and fly into the copy
      [['~ format.ts', this.s('tests3')], ['~ filter.ts', this.s('changes')]].forEach(([s, t0], i) => {
        const tt = t - (t0 as number);
        if (tt < 0) return;
        const fly = pr(t, this.s('private') + 0.05 + i * 0.1, this.s('private') + 0.5 + i * 0.1, ease.inOutCubic);
        const px = lerp(540 + (i ? 120 : -120), cx + cw / 2, fly), py = lerp(740 + Math.sin(t * 5 + i * 2) * 6, cy + 92 + (i + 1) * 92, fly);
        const k = ob(clamp(tt / 0.25)) * (1 - clamp((fly - 0.85) / 0.15));
        if (k > 0.01) tag(ctx, s as string, px, py, { size: 26, col: EMBER, line: EMBER, fill: '#1B1710', s: k, fam: MONOB });
      });
    }
  }

  // ---------------------------------------------------------------- 4: the diff and three stats
  diff(ctx: C, t: number) {
    const cIn = this.cuts[1]!;
    const x = 90, y = 250, w = 900, h = 560;
    ctx.translate(0, 50);
    card(ctx, x, y, w, h);
    titleBar(ctx, x, y, w, 'fast-anything diff');
    const rows: [string, 'file' | 'del' | 'add'][] = [
      ['filter.ts', 'file'], ['- if (allowed.includes(id))', 'del'], ['+ if (allowedSet.has(id))', 'add'],
      ['format.ts', 'file'], ['- const f = makeFormatter(cur)', 'del'], ['+ const f = formatters[cur]', 'add'],
    ];
    const flash = Math.pow(0.5, (t - this.s('diff')) / 0.3) * (t >= this.s('diff') ? 1 : 0);
    let yy = y + 64 + 62;
    rows.forEach(([s, kind], i) => {
      const k = pr(t, cIn + 0.12 + i * 0.09, cIn + 0.12 + i * 0.09 + 0.3, ease.outCubic);
      const step = kind === 'file' ? 56 : 66;
      if (k > 0) {
        ctx.save(); ctx.globalAlpha *= k; ctx.translate((1 - k) * 60, 0);
        if (kind === 'file') {
          txt(ctx, s, x + 44, yy, 28, MONOM, ASH);
        } else {
          const col = kind === 'del' ? BLOOD : ACID;
          rr(ctx, x + 24, yy - 42, w - 48, 58, 10); ctx.fillStyle = rgb(col, 0.12 + 0.18 * flash); ctx.fill();
          ctx.fillStyle = col; ctx.fillRect(x + 24, yy - 42, 6, 58);
          txt(ctx, s, x + 52, yy, 36, MONOB, kind === 'del' ? mix(BLOOD, BONE, 0.35) : mix(ACID, BONE, 0.45));
        }
        ctx.restore();
      }
      yy += step + (kind === 'add' && i < 3 ? 24 : 0);
    });
    // the three stats, lit in turn
    const stat = (xx: number, yy2: number, ww: number, hh: number, t0: number, label: string, draw: (lit: number, k: number) => void) => {
      const k = pr(t, t0, t0 + 0.35, ob), lit = clamp((t - t0) / 0.12);
      ctx.save();
      ctx.translate(xx + ww / 2, yy2 + hh / 2); const sc = 0.94 + 0.06 * k + 0.05 * Math.pow(0.5, Math.max(0, t - t0) / 0.1) * (t >= t0 ? 1 : 0); ctx.scale(sc, sc); ctx.translate(-(xx + ww / 2), -(yy2 + hh / 2));
      card(ctx, xx, yy2, ww, hh, { r: 20, blur: lit > 0 ? 44 : 24, glow: lit > 0 ? rgb(ACID, 0.22 * Math.min(1, 0.4 + Math.pow(0.5, (t - t0) / 0.3))) : undefined, line: lit > 0 ? ACID : GRAPH, lw: lit > 0 ? 3 : 2, fill: lit > 0 ? '#10201B' : INK2 });
      lab(ctx, label, xx + 28, yy2 + 38, 22, lit > 0 ? ACID : ASH, { sp: 4 });
      draw(lit, k);
      ctx.restore();
    };
    stat(90, 880, 560, 150, this.s('time'), 'TIME SAVED', (lit) => {
      ctx.font = font(MONOX, 58); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = lit > 0 ? BONE : GRAPH;
      ctx.fillText(lit > 0 ? '1.30 s' : '-.-- s', 118, 1000);
      const w1 = measure('1.30 s', MONOX, 58);
      ctx.strokeStyle = lit > 0 ? ACID : GRAPH; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const ax = 118 + w1 + 22; ctx.beginPath(); ctx.moveTo(ax, 984); ctx.lineTo(ax + 40, 984); ctx.moveTo(ax + 28, 972); ctx.lineTo(ax + 40, 984); ctx.lineTo(ax + 28, 996); ctx.stroke();
      ctx.fillStyle = lit > 0 ? ACID : GRAPH; ctx.fillText(lit > 0 ? '277 ms' : '--- ms', ax + 66, 1000);
    });
    stat(680, 880, 310, 150, this.s('saved'), 'SPEED-UP', (lit) => {
      ctx.font = font(DISP, 82); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = lit > 0 ? BONE : GRAPH; ctx.textAlign = 'left';
      ctx.fillText(lit > 0 ? '4.69x' : '-.--x', 708, 1004);
    });
    stat(90, 1060, 900, 150, this.s('memory'), 'PEAK MEMORY, RATIO TO THE ORIGINAL', (lit) => {
      ctx.font = font(DISP, 92); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = lit > 0 ? BONE : GRAPH; ctx.textAlign = 'left';
      ctx.fillText(lit > 0 ? '0.74x' : '-.--x', 118, 1182);
    });
  }

  // ---------------------------------------------------------------- 5: Zod, 676.5 ms -> 396.1 ms, 237 tests
  zod(ctx: C, t: number) {
    const x = 90, w = 900;
    // a private copy of Zod: a dashed frame whose outline marches, with the name inside
    const kc = pr(t, this.s('copy5') - 0.15, this.s('copy5') + 0.45, ease.outCubic);
    if (kc > 0) {
      ctx.save(); ctx.globalAlpha = kc;
      ctx.lineWidth = 3; ctx.strokeStyle = EMBER; ctx.setLineDash([16, 11]); ctx.lineDashOffset = -t * 36;
      rr(ctx, 70, 232, 940, 252, 28); ctx.fillStyle = rgb(EMBER, 0.05); ctx.fill(); ctx.stroke();
      ctx.restore();
      tag(ctx, 'PRIVATE COPY', 800, 232, { size: 24, col: EMBER, line: EMBER, s: ob(kc), fam: MONOB, padX: 20, fill: INK, a: kc });
    }
    if (kc > 0.3) {
      ctx.save(); ctx.globalAlpha = clamp((kc - 0.3) / 0.7);
      ctx.strokeStyle = rgb(EMBER, 0.55); ctx.lineWidth = 4; ctx.setLineDash([10, 8]); rr(ctx, 800, 296, 100, 124, 14); ctx.stroke(); ctx.setLineDash([]);
      rr(ctx, 846, 336, 100, 124, 14); ctx.fillStyle = INK; ctx.fill(); ctx.strokeStyle = EMBER; ctx.stroke();
      ctx.restore();
    }
    const kz = clamp((t - this.s('zod')) / 0.3);
    if (kz > 0) {
      ctx.save(); ctx.translate(x + 20, 428); const sc = 1 + 0.3 * (1 - ease.outExpo(kz)); ctx.scale(sc, sc);
      ctx.globalAlpha = kz; ctx.font = font(DISP, 200); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = BONE;
      ctx.shadowColor = rgb(BONE, 0.3); ctx.shadowBlur = 30; ctx.fillText('ZOD', 0, 0); ctx.restore();
    }
    // before: a full bar; after: the same bar shrinking to 58.5% while its number counts down
    const BMAX = 676.5, AFT = 396.1, bw = 900;
    const gb = pr(t, this.s('zod') + 0.2, this.s('zod') + 0.75, ease.outCubic);
    const ga = pr(t, this.s('cut'), this.s('cut') + 0.95, ease.inOutCubic);
    lab(ctx, 'BEFORE', x, 540, 26, ASH, { sp: 5, a: clamp(gb * 3) });
    if (gb > 0) {
      const wb = bw * gb;
      ctx.save(); ctx.shadowColor = rgb(SIG, 0.5); ctx.shadowBlur = 30; rr(ctx, x, 565, wb, 112, 16); ctx.fillStyle = SIG; ctx.fill(); ctx.restore();
      ctx.save(); rr(ctx, x, 565, wb, 112, 16); ctx.clip();
      txt(ctx, `${(BMAX * gb).toFixed(1)} ms`, x + 30, 645, 66, DISP, INK);
      ctx.restore();
    }
    const ka = t >= this.s('cut') - 0.05 ? 1 : 0;
    if (ka) {
      lab(ctx, 'AFTER', x, 750, 26, ASH, { sp: 5 });
      const frac = lerp(1, AFT / BMAX, ga), wa = bw * frac, v = lerp(BMAX, AFT, ga);
      const col = mix(SIG, ACID, ga);
      ctx.save(); ctx.shadowColor = rgb(ga > 0.5 ? ACID : SIG, 0.5); ctx.shadowBlur = 30; rr(ctx, x, 775, wa, 112, 16); ctx.fillStyle = col; ctx.fill(); ctx.restore();
      ctx.save(); rr(ctx, x, 775, wa, 112, 16); ctx.clip();
      txt(ctx, `${v.toFixed(1)} ms`, x + 30, 855, 66, DISP, INK);
      ctx.restore();
    }
    // the delta badge
    const kd = clamp((t - this.s('41')) / 0.3);
    if (kd > 0) {
      const sc = 1 + 0.4 * (1 - ease.outExpo(kd)) + 0.05 * Math.pow(0.5, (t - this.s('41') - 0.3) / 0.12) * (t > this.s('41') + 0.3 ? 1 : 0);
      ctx.save(); ctx.translate(x + w - 170, 835); ctx.rotate(-0.045); ctx.scale(sc, sc); ctx.globalAlpha = kd;
      ctx.shadowColor = rgb(ACID, 0.55); ctx.shadowBlur = 36;
      rr(ctx, -170, -62, 340, 124, 24); ctx.fillStyle = '#0E2219'; ctx.fill(); ctx.shadowBlur = 0;
      ctx.lineWidth = 5; ctx.strokeStyle = ACID; rr(ctx, -170, -62, 340, 124, 24); ctx.stroke();
      ctx.font = font(DISP, 96); ctx.fillStyle = ACID; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText('-41.4%', 0, 34);
      ctx.restore();
    }
    // 237 selected upstream tests, ticking green
    const t0 = this.s('237'), t1 = this.s('upstream') + 0.05;
    const n = Math.round(237 * pr(t, t0, t1, ease.outQuad));
    const kt = clamp((t - (this.s('and5') - 0.05)) / 0.3);
    if (kt > 0) {
      ctx.save(); ctx.globalAlpha = kt;
      lab(ctx, 'SELECTED UPSTREAM TESTS', x, 990, 22, ASH, { sp: 2 });
      ctx.save(); const pk = punch(t, t1, 0.08, 0.1); ctx.translate(x, 1160); ctx.scale(pk, pk);
      ctx.font = font(DISP, 176); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = n >= 237 ? ACID : BONE;
      if (n >= 237) { ctx.shadowColor = rgb(ACID, 0.6); ctx.shadowBlur = 36; }
      ctx.fillText(String(n), 0, 0); ctx.restore();
      const kp = ob(clamp((t - this.s('passed')) / 0.3));
      if (kp > 0) tag(ctx, 'PASSED', x + 116, 1236, { size: 34, col: INK, fill: ACID, fam: MONOX, s: kp, padX: 26 });
      // the grid: one green tick per test, filled in reading order
      const cols = 20, pitch = 24, gx = 510, gy = 985;
      for (let i = 0; i < n; i++) {
        const cx = gx + (i % cols) * pitch, cy = gy + Math.floor(i / cols) * pitch;
        const born = n >= 237 ? 1 : clamp((n - i) / 6);
        rr(ctx, cx, cy, 19, 19, 4); ctx.fillStyle = mix(BONE, ACID, born, 0.18 + 0.82 * born); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(cx + 4.5, cy + 9.8); ctx.lineTo(cx + 8.2, cy + 13.6); ctx.lineTo(cx + 14.5, cy + 5.6); ctx.stroke();
      }
      ctx.restore();
    }
    lab(ctx, 'ZOD 4.6.7  -  NUMERIC ENUMS  -  21 RUNS PER SIDE', 540, 1346, 23, ASH, { align: 'center', sp: 1.5, a: clamp((t - this.s('zod') - 0.4) / 0.4) });
  }

  // ---------------------------------------------------------------- 6: a win has to beat the noise
  noise(ctx: C, t: number) {
    const x = 90, y = 250, w = 900, h = 880;
    card(ctx, x, y, w, h);
    lab(ctx, 'SPEED RATIO  -  95% INTERVAL', x + 40, y + 62, 24, ASH, { sp: 3 });
    const ax = 1010 - 6, ay = 1010; // the axis
    // the noise band around 1.0x
    const bx = 250, bw = 190, bt = 330;
    const kb = pr(t, this.s('win') - 0.1, this.s('win') + 0.4);
    const bp = t >= this.s('timing') ? Math.pow(0.5, (t - this.s('timing')) / 0.35) : 0;
    ctx.save(); ctx.globalAlpha = kb;
    ctx.fillStyle = rgb(EMBER, 0.1 + 0.1 * bp); ctx.fillRect(bx, bt, bw, ay - bt);
    hatch(ctx, bx, bt, bw, ay - bt, rgb(EMBER, 0.3 + 0.25 * bp), 18, 2.5);
    ctx.strokeStyle = rgb(EMBER, 0.8); ctx.lineWidth = 2.5; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.moveTo(bx, bt); ctx.lineTo(bx, ay); ctx.moveTo(bx + bw, bt); ctx.lineTo(bx + bw, ay); ctx.stroke(); ctx.setLineDash([]);
    lab(ctx, 'TIMING', bx + bw / 2, bt + 40, 24, EMBER, { align: 'center', sp: 4, fam: MONOB });
    lab(ctx, 'NOISE', bx + bw / 2, bt + 72, 24, EMBER, { align: 'center', sp: 4, fam: MONOB });
    // the 1.0x line
    ctx.strokeStyle = BONE; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(bx + bw / 2, bt + 100); ctx.lineTo(bx + bw / 2, ay); ctx.stroke();
    ctx.strokeStyle = ASH; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 40, ay); ctx.lineTo(ax - 20, ay); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax - 38, ay - 12); ctx.lineTo(ax - 20, ay); ctx.lineTo(ax - 38, ay + 12); ctx.stroke();
    lab(ctx, '1.0x', bx + bw / 2, ay + 44, 28, BONE, { align: 'center', sp: 2, fam: MONOB });
    lab(ctx, 'FASTER', ax - 20, ay + 44, 24, ASH, { align: 'right', sp: 3 });
    ctx.restore();
    // a whisker: the interval, with a dot at its centre
    const whisker = (x0: number, x1: number, yy: number, t0: number, col: string, name: string) => {
      const k = pr(t, t0, t0 + 0.45, ease.outCubic);
      if (k <= 0) return;
      const c = (x0 + x1) / 2, a = c - ((x1 - x0) / 2) * k, b = c + ((x1 - x0) / 2) * k;
      lab(ctx, name, x0, yy - 52, 24, ASH, { sp: 4, a: k });
      ctx.save(); ctx.globalAlpha = k; ctx.strokeStyle = col; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.shadowColor = rgb(col, 0.6); ctx.shadowBlur = 20;
      ctx.beginPath(); ctx.moveTo(a, yy); ctx.lineTo(b, yy); ctx.moveTo(a, yy - 22); ctx.lineTo(a, yy + 22); ctx.moveTo(b, yy - 22); ctx.lineTo(b, yy + 22); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(c, yy, 14, 0, TAU); ctx.fill();
      ctx.restore();
    };
    whisker(560, 900, 560, this.s('win'), ACID, 'TRIAL A');
    whisker(330, 630, 830, this.s('counts'), EMBER, 'TRIAL B');
    // the stamps
    const stamp = (s: string, cx: number, cy: number, t0: number, col: string, rot: number, size = 72) => {
      const k = clamp((t - t0) / 0.14);
      if (k <= 0) return;
      const sc = 1 + 0.7 * (1 - ease.outExpo(k)) + 0.03 * Math.pow(0.5, Math.max(0, t - t0 - 0.14) / 0.1);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc, sc); ctx.globalAlpha = k;
      ctx.font = font(DISP, size); const tw = measure(s, DISP, size);
      ctx.shadowColor = rgb(col, 0.5); ctx.shadowBlur = 28;
      ctx.strokeStyle = col; ctx.lineWidth = 7; rr(ctx, -tw / 2 - 30, -size * 0.74, tw + 60, size * 1.48, 14); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(s, 0, size * 0.34);
      ctx.restore();
    };
    stamp('VERIFIED', 740, 665, this.s('beats'), ACID, -0.07);
    stamp('INCONCLUSIVE', 640, 935, this.s('noise') - 0.02, EMBER, 0.05, 60);
    const kl = ob(clamp((t - (this.s('noise') + 0.22)) / 0.3));
    if (kl > 0) {
      ctx.save(); ctx.translate(540, 1215); ctx.scale(kl, kl);
      rr(ctx, -250, -50, 500, 100, 50); ctx.fillStyle = rgb(BLOOD, 0.14); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = BLOOD; ctx.stroke();
      lock(ctx, -170, -10, 40, BLOOD);
      lab(ctx, 'PATCH LOCKED', -110, 14, 34, BLOOD, { sp: 3, fam: MONOX });
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- 7: the name and the stars
  name(ctx: C, t: number) {
    const x = 90;
    const fit = 900 / (measure('ANYTHING', DISP, 100) / 100);
    const size = Math.min(230, fit);
    const gk = clamp((t - (this.cuts[4]! + 0.05)) / 0.35);
    const slam = (s: string, t0: number, y: number, col: string) => {
      const k = clamp((t - t0) / 0.22);
      if (k < 1 && gk > 0) {
        ctx.save(); ctx.globalAlpha = gk * (1 - k); ctx.font = font(DISP, size); ctx.textBaseline = 'alphabetic';
        ctx.lineWidth = 2.5; ctx.strokeStyle = rgb(col === SIG ? SIG : ASH, 0.55); ctx.strokeText(s, x, y); ctx.restore();
      }
      if (k <= 0) return;
      const sc = 1 + 0.25 * (1 - ease.outExpo(k));
      ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc); ctx.globalAlpha = k;
      ctx.font = font(DISP, size); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = col;
      if (col === SIG) { ctx.shadowColor = rgb(SIG, 0.5); ctx.shadowBlur = 40; }
      ctx.fillText(s, 0, 0); ctx.restore();
    };
    slam('FAST', this.s('fast') - 0.04, 470, SIG);
    slam('ANYTHING', this.s('anything') - 0.04, 470 + size * 0.88, BONE);
    // the star counter
    const t0 = this.s('over'), t1 = this.s('github');
    const k = clamp((t - (t0 - 0.2)) / 0.3);
    if (k > 0) {
      const v = Math.round(STARS * pr(t, t0, t1, ease.outCubic)), done = t >= t1;
      const py = 940, pk = punch(t, t1, 0.07, 0.1);
      ctx.save(); ctx.globalAlpha = k; ctx.translate(x, py); ctx.scale(pk, pk);
      star(ctx, 66, -64, 66, done ? EMBER : mix(ASH, EMBER, v / STARS));
      if (done) { ctx.shadowColor = rgb(EMBER, 0.6); ctx.shadowBlur = 30; }
      ctx.font = font(DISP, 170); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = BONE; ctx.fillText(thousands(v), 160, 0);
      ctx.shadowBlur = 0;
      ctx.restore();
      lab(ctx, 'GITHUB STARS', x + 4, py + 70, 30, ASH, { sp: 8, a: k });
      lab(ctx, 'AS OF 18 DEC 2026', x + 4, py + 118, 22, mix(ASH, INK, 0.3), { sp: 4, a: k });
    }
    // the address, typed as the beat arrives
    const url = 'github.com/EL4CTEO/fast-anything';
    const a = this.cuts[4]! + 0.12;
    if (t >= a) {
      const kr = ob(clamp((t - a) / 0.3));
      ctx.save(); ctx.translate(540, 1252); ctx.scale(kr, kr); ctx.globalAlpha = clamp(kr * 2);
      rr(ctx, -450, -52, 900, 104, 26); ctx.fillStyle = INK2; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = SIG; ctx.stroke();
      const n = Math.min(url.length, Math.ceil(url.length * clamp((t - a - 0.1) / 0.7)));
      ctx.font = font(MONOB, 40); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      const fw = measure(url, MONOB, 40);
      ctx.fillStyle = BONE; ctx.fillText(url.slice(0, n), -fw / 2, 14);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- 8: subscribe
  outro(ctx: C, t: number, o: number) {
    const t0 = this.s('subscribe') - 0.1;
    const k = pr(t, t0 - 0.1, t0 + 0.4, ob);
    const size = Math.min(170, 880 / (measure('TOOL MAN', DISP, 100) / 100));
    ctx.save(); ctx.globalAlpha = clamp(k * 2);
    ctx.translate(540, 520); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
    ctx.font = font(DISP, size); ctx.fillStyle = BONE; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('TOOL MAN', 0, 0);
    ctx.restore();
    lab(ctx, 'A NEW TOOL EVERY DAY', 540, 604, 32, SIG, { align: 'center', sp: 9, fam: MONOB, a: clamp((t - t0 - 0.1) / 0.3) });
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    subscribe(ctx, t, t0, this.ctx.end + 1, { x: 540 + o, y: 900, s: 1.0, dark: true });
    ctx.restore();
  }

  override drawFX(X: LineBatch, t: number) {
    sparks(X, t, this.s('slow'), 540, TY + 520, LIN.signal, { n: 46, seed: 3 });
    sparks(X, t, this.s('41') + 0.05, 820, 835, LIN.acid, { n: 40, seed: 5 });
    sparks(X, t, this.s('upstream') + 0.05, 250, 1100, LIN.acid, { n: 36, seed: 7, spread: 0.8 });
    sparks(X, t, this.s('beats'), 740, 665, LIN.acid, { n: 40, seed: 9 });
    sparks(X, t, this.s('noise') - 0.02, 640, 935, LIN.ember, { n: 26, seed: 11, spread: 0.7 });
    sparks(X, t, this.s('github'), 380, 900, LIN.ember, { n: 44, seed: 13 });
  }

  override pfx(t: number) {
    const z = (t0: number, a: number) => punch(t, t0, a, 0.09);
    return { zoom: z(this.s('slow'), 0.025) * z(this.s('41'), 0.03) * z(this.s('beats'), 0.02) * z(this.s('github'), 0.02) * z(this.s('subscribe') + 0.9, 0.012) };
  }
}
