// The wall of twenty verb chips, the catch card and the glass caption capsule (own code; ILLUSTRATION / our own captions).
import type { GlassShape } from '@ep/glassfx';
import { clamp, ease, lerp, type C, UI, UIM, UIB, UIX, MONO, MONOB, sstep, spring, bump, pulse, io, rr, TAU, mixN, rgba, L } from '@ep/ui';
import { font, measure, F } from '@engine/type';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import type { Lyrics } from '@engine/lyrics';

// ------------------------------------------------------------------------------------------------ the wall: 20 verbs (README, "The set")
export const VERBS = ['Press', 'Merge', 'Travel', 'Flow', 'Drag', 'Hold', 'Share', 'Open', 'Unfold', 'Grow', 'Rise', 'Part', 'Arrive', 'Spin', 'Slide', 'Flip', 'Tick', 'Find', 'Type', 'Stretch'];
const SEEN = new Set(['Merge', 'Travel', 'Drag']);

export class Wall {
  readonly cols = 4; readonly cw = 190; readonly ch = 92; readonly gap = 16;
  readonly x0 = 482 - (4 * 190 + 3 * 16) / 2; readonly y0 = 706;
  /** t0: the first chip pops; per: seconds between chips; sweep: the light wave starts; loop: clip length (idle bobbing is periodic in it) */
  constructor(public t0: number, public per: number, public sweep: number, public loop: number) {}
  pos(i: number) { const r = Math.floor(i / this.cols), c = i % this.cols; return { x: this.x0 + this.cw / 2 + c * (this.cw + this.gap), y: this.y0 + this.ch / 2 + r * (this.ch + this.gap), r, c }; }
  private u(i: number, t: number) { return t - (this.t0 + i * this.per); }
  /** how many chips are in (continuous, for the counter) */
  count(t: number) { return clamp((t - this.t0) / this.per + 1, 0, VERBS.length); }
  shapes(t: number, oy = 0, env = 1): GlassShape[] {
    const out: GlassShape[] = [];
    VERBS.forEach((v, i) => {
      const u = this.u(i, t);
      if (u < 0) return;
      const p = this.pos(i), pop = 0.55 + 0.45 * spring(t, this.t0 + i * this.per, 3.4, 0.5), al = sstep(u, 0, 0.1) * env;
      const ph = TAU * t / this.loop;
      const by = 3.2 * Math.sin(ph * 5 + i * 1.7);
      const sw = pulse(t, this.sweep + 0.06 * (p.r + p.c), 0.14);
      const seen = SEEN.has(v);
      out.push({
        x: p.x, y: p.y + oy + by, w: this.cw * pop, h: this.ch * pop,
        bezel: 30, thick: 56, ior: 1.5, disp: 0.07, mag: 1.04,
        tint: seen ? L('#27E3FF') : L('#0A0B1E'), tintA: seen ? 0.22 : 0.2, frost: 0.25, spec: 1.0, fres: 0.4, mirror: 0.7,
        glow: [1, 1, 1], glowA: 0.2 * sw, glowR: this.cw * 0.55, shadow: 0.34, shadowBlur: 34, shadowDy: 16, alpha: al,
      });
    });
    return out;
  }
  /** title block + labels (crisp, above the glass) */
  over(c: C, t: number, oy = 0, env = 1, tLiquid = 6.76, tTwenty = 8.04, tFree = 8.32, tReact = 8.56, tComp = 8.91, tDrawn = 9.64) {
    c.save(); c.globalAlpha *= env;
    // kicker: letter by letter, each rising with a little overshoot
    c.font = font(MONOB, 34); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = 'rgba(255,255,255,0.96)';
    const KT = 'LIQUID GLASS UI', adv = measure('M', MONOB, 34) + 10;
    for (let i = 0; i < KT.length; i++) {
      const ku = clamp((t - (tLiquid - 0.1 + i * 0.03)) / 0.22);
      if (ku <= 0) continue;
      c.globalAlpha = env * clamp(ku * 2.2);
      c.fillText(KT[i]!, 482 - (KT.length * adv - 10) / 2 + i * adv, 262 + oy + (1 - Math.min(1.25, ease.outBack(ku))) * 26);
    }
    // big count
    const n = Math.round(this.count(t)), last = this.t0 + (VERBS.length - 1) * this.per;
    const sc = 1 + 0.06 * pulse(t, tTwenty, 0.14) + 0.035 * Math.sin(Math.PI * clamp((t - this.t0) / (last - this.t0 + 0.2)));
    c.save(); c.translate(482, 540 + oy); c.scale(sc, sc);
    c.globalAlpha = env * sstep(t, this.t0 - 0.05, this.t0 + 0.15);
    c.font = font(UIX, 330); c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.shadowColor = 'rgba(40,10,140,0.55)'; c.shadowBlur = 28; c.shadowOffsetY = 8;
    c.fillText(String(n), 0, 0); c.restore();
    // "free React components" word by word
    c.font = font(UIB, 56); c.textAlign = 'left';
    const words: [string, number][] = [['free', tFree], ['React', tReact], ['components', tComp]];
    const ws = words.map(([w]) => measure(w, UIB, 56)), gap = 18, tot = ws.reduce((a, b) => a + b, 0) + gap * 2;
    let x = 482 - tot / 2;
    words.forEach(([w, tw], i) => {
      const k = sstep(t, tw - 0.06, tw + 0.16);
      c.globalAlpha = env * k; c.fillStyle = i === 1 ? '#9DF2FF' : '#FFFFFF';
      c.fillText(w, x, 640 + oy + (1 - k) * 18); x += ws[i]! + gap;
    });
    // the chip labels (a condensed face, 36 px)
    c.font = font(F.archivo(87.5, 900), 36); c.textAlign = 'center'; c.fillStyle = '#FFFFFF';
    (c as any).letterSpacing = '2px';
    VERBS.forEach((v, i) => {
      const u = this.u(i, t);
      if (u < 0.04) return;
      const p = this.pos(i), ph = TAU * t / this.loop, by = 3.2 * Math.sin(ph * 5 + i * 1.7);
      c.globalAlpha = env * sstep(u, 0.02, 0.16) * (SEEN.has(v) ? 1 : 0.92);
      c.fillText(v.toUpperCase(), p.x + 1, p.y + oy + by + 12);
    });
    (c as any).letterSpacing = '0px';
    c.restore();
  }
}

// ------------------------------------------------------------------------------------------------ the catch card
export interface CatchRow { t: number; main: string; sub: string }
export class CatchCard {
  readonly x = 482; readonly y = 800; readonly w = 820; readonly h = 780;
  constructor(public tIn: number, public tOut: number, public rows: CatchRow[]) {}
  private k(t: number) { return spring(t, this.tIn, 3.0, 0.62) * (1 - sstep(t, this.tOut, this.tOut + 0.4)); }
  /** the card floats a little (it is never still) */
  private bob(t: number) { return 5 * Math.sin(t * 1.7 + 0.5); }
  shapes(t: number, oy = 0, env = 1): GlassShape[] {
    const k = this.k(t);
    if (k <= 0.01) return [];
    const sc = 0.9 + 0.1 * clamp(k, 0, 1.08), by = this.bob(t);
    return [{
      x: this.x, y: this.y + oy + by, w: this.w * sc, h: this.h * sc, r: 70 * sc,
      bezel: 44, thick: 64, ior: 1.46, disp: 0.035, mag: 1.0, frost: 1.25, tint: L('#120E3A'), tintA: 0.4, spec: 0.9, fres: 0.5, mirror: 0.5,
      // a soft glint travels across the card
      glow: [1, 0.92, 1], glowA: 0.16, glowX: this.x - this.w / 2 + (((t * 0.3) % 1.4) - 0.2) * this.w, glowY: this.y + oy + by - 120, glowR: 190,
      shadow: 0.45, shadowBlur: 64, shadowDy: 32, shadowCol: [0.02, 0.0, 0.08], alpha: clamp(k * 1.4, 0, 1) * env,
    }];
  }
  over(c: C, t: number, oy = 0, env = 1) {
    const k = this.k(t);
    if (k <= 0.02) return;
    const a = clamp(k * 1.4, 0, 1) * env, sc = 0.9 + 0.1 * clamp(k, 0, 1.08), by = this.bob(t);
    oy += by;
    c.save(); c.translate(this.x, this.y + oy); c.scale(sc, sc); c.translate(-this.x, -(this.y + oy));
    c.globalAlpha = a;
    const x0 = this.x - this.w / 2, y0 = this.y + oy - this.h / 2;
    // header
    c.font = font(MONOB, 34); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#FFB3F2';
    (c as any).letterSpacing = '8px'; c.fillText('THE CATCH', x0 + 62, y0 + 92); (c as any).letterSpacing = '0px';
    c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 2;
    let active = -1;
    this.rows.forEach((r, i) => { if (t >= r.t) active = i; });
    this.rows.forEach((r, i) => {
      const ry = y0 + 150 + i * 150;
      const u = clamp((t - r.t) / 0.45), e = ease.outCubic(u);
      c.beginPath(); c.moveTo(x0 + 62, ry - 6); c.lineTo(x0 + this.w - 62, ry - 6); c.stroke();
      if (u <= 0) {
        // the badge of a row still to come, dim: four catches are promised from the start
        c.save(); c.globalAlpha = a * 0.4; c.beginPath(); c.arc(x0 + 100, ry + 62, 34, 0, TAU); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 2.5; c.stroke();
        c.font = font(UIB, 38); c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillText(String(i + 1), x0 + 100, ry + 75); c.restore();
        return;
      }
      // the row being spoken is bright, the ones before it step back a little
      c.save(); c.globalAlpha = a * clamp(u * 2.4) * (i === active ? 1 : 0.74);
      const dx = (1 - e) * 44;
      // number badge
      c.beginPath(); c.arc(x0 + 100 + dx, ry + 62, 34, 0, TAU); c.fillStyle = 'rgba(255,255,255,0.14)'; c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2.5; c.stroke();
      c.font = font(UIB, 38); c.textAlign = 'center'; c.fillStyle = '#FFFFFF'; c.fillText(String(i + 1), x0 + 100 + dx, ry + 75);
      c.textAlign = 'left'; c.font = font(UIB, 48); c.fillStyle = '#FFFFFF'; c.fillText(r.main, x0 + 160 + dx, ry + 58);
      c.font = font(MONO, 28); c.fillStyle = 'rgba(255,255,255,0.84)'; c.fillText(r.sub, x0 + 160 + dx, ry + 104);
      c.restore();
    });
    c.restore();
  }
}

// ------------------------------------------------------------------------------------------------ captions: a glass capsule that stretches between chunks
const EMPH = new Set(['melt', 'droplet', 'glass', 'twenty', 'lens', 'springs', 'catch', 'beta', 'free', 'again']);
export class Caps {
  chunks: CapChunk[];
  readonly cx = 482; readonly y = 1432; readonly h = 118; readonly pad = 48; readonly size = 66;
  constructor(ly: Lyrics, public end: number, plan: number[][]) {
    this.chunks = makeChunks(ly.lines, end, { fam: UIB, size: this.size, maxW: 740, maxWords: 4, gap: 22, plan, hold: 0.45 });
  }
  /** capsule width and alpha at t */
  state(t: number) {
    const ch = this.chunks;
    if (!ch.length) return { w: 0, a: 0, i: -1, since: 9 };
    let i = -1;
    for (let k = 0; k < ch.length; k++) if (t >= ch[k]!.start - 0.12) i = k;
    if (i < 0) return { w: 0, a: 0, i, since: 9 };
    const cur = Math.max(250, ch[i]!.width + 2 * this.pad), prev = i > 0 ? Math.max(250, ch[i - 1]!.width + 2 * this.pad) : cur * 0.7;
    const t0 = ch[i]!.start - 0.12;
    const w = mixN(prev, cur, spring(t, t0, 3.2, 0.6));
    const last = ch[ch.length - 1]!;
    const lastEnd = last.words[last.words.length - 1]!.end;
    const a = sstep(t, ch[0]!.start - 0.25, ch[0]!.start - 0.05) * (1 - sstep(t, lastEnd + 0.4, lastEnd + 0.8));
    return { w, a, i, since: t - t0 };
  }
  shape(t: number): GlassShape | null {
    const s = this.state(t);
    if (s.a <= 0.01 || s.w <= 10) return null;
    const sq = 1 - 0.035 * pulse(t, t - s.since + 0.02, 0.08);
    return {
      x: this.cx, y: this.y, w: s.w, h: this.h * sq, bezel: 28, thick: 44, ior: 1.46, disp: 0.035, mag: 1.0, frost: 1.45, tint: L('#0C0A30'), tintA: 0.52,
      spec: 0.8, fres: 0.35, mirror: 0.35, shadow: 0.4, shadowBlur: 40, shadowDy: 20, shadowCol: [0.0, 0.0, 0.06], alpha: s.a,
    };
  }
  draw(c: C, t: number) {
    const base = this.y + this.size * 0.34;
    drawCaps(c, this.chunks, t, {
      cx: this.cx, y: base, rise: 12, lead: 0.1,
      word: (cc, d) => {
        const on = d.state === 'on', past = d.state === 'past';
        const al = d.a * (on ? 1 : past ? 0.93 : 0.45);
        const pop = on ? 1 + 0.1 * Math.pow(0.5, Math.max(0, d.age) / 0.09) : 1;
        cc.save(); cc.globalAlpha = al;
        cc.translate(d.x + d.w / 2, d.y); cc.scale(pop, pop); cc.translate(-(d.x + d.w / 2), -d.y);
        cc.font = font(UIB, d.size); cc.textBaseline = 'alphabetic'; cc.textAlign = 'left';
        cc.shadowColor = 'rgba(4,2,40,0.6)'; cc.shadowBlur = 14; cc.shadowOffsetY = 3;
        const key = d.s.toLowerCase().replace(/[^a-z0-9]/g, '');
        cc.fillStyle = EMPH.has(key) && (on || past) ? '#9DF2FF' : '#FFFFFF';
        cc.fillText(d.s, d.x, d.y);
        cc.restore();
      },
    });
  }
}
