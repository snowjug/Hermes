// The wall of twenty verb chips, the catch card and the glass caption capsule (own code; ILLUSTRATION / our own captions).
import type { GlassShape } from '@ep/glassfx';
import { clamp, ease, lerp, type C, UI, UIM, UIB, UIX, MONO, MONOB, sstep, spring, bump, pulse, io, rr, typeIn, TAU, mixN, rgba, L } from '@ep/ui';
import { font, measure, F } from '@engine/type';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import type { Lyrics } from '@engine/lyrics';

// ------------------------------------------------------------------------------------------------ the wall: 20 verbs (README, "The set")
export const VERBS = ['Press', 'Merge', 'Travel', 'Flow', 'Drag', 'Hold', 'Share', 'Open', 'Unfold', 'Grow', 'Rise', 'Part', 'Arrive', 'Spin', 'Slide', 'Flip', 'Tick', 'Find', 'Type', 'Stretch'];
const SEEN = new Set(['Merge', 'Travel', 'Drag']);

export class Wall {
  readonly cols = 4; readonly cw = 204; readonly ch = 92; readonly gap = 8;
  readonly x0 = 482 - (4 * 204 + 3 * 8) / 2; readonly y0 = 706;
  /** t0: the first chip pops; per: seconds between chips; sweep: the light wave starts; loop: clip length (idle bobbing is periodic in it) */
  constructor(public t0: number, public per: number, public sweep: number, public loop: number) {}
  pos(i: number) { const r = Math.floor(i / this.cols), c = i % this.cols; return { x: this.x0 + this.cw / 2 + c * (this.cw + this.gap), y: this.y0 + this.ch / 2 + r * (this.ch + this.gap), r, c }; }
  private u(i: number, t: number) { return t - (this.t0 + i * this.per); }
  /** the pop of chip i (0.55 -> 1.07 -> 1) and the light wave's pulse on it */
  private pop(i: number, t: number) { return 0.55 + 0.45 * spring(t, this.t0 + i * this.per, 3.4, 0.5); }
  private wave(i: number, t: number) { const p = this.pos(i); return pulse(t, this.sweep + 0.06 * (p.r + p.c), 0.16); }
  /** how many chips are in (continuous, for the counter) */
  count(t: number) { return clamp((t - this.t0) / this.per + 1, 0, VERBS.length); }
  shapes(t: number, oy = 0, env = 1): GlassShape[] {
    const out: GlassShape[] = [];
    VERBS.forEach((v, i) => {
      const u = this.u(i, t);
      if (u < 0) return;
      const p = this.pos(i), sw = this.wave(i, t), pop = this.pop(i, t) * (1 + 0.07 * sw), al = sstep(u, 0, 0.1) * env;
      const ph = TAU * t / this.loop;
      const by = 3.2 * Math.sin(ph * 5 + i * 1.7);
      const seen = SEEN.has(v);
      out.push({
        x: p.x, y: p.y + oy + by, w: this.cw * pop, h: this.ch * pop,
        bezel: 30, thick: 56, ior: 1.5, disp: 0.07, mag: 1.04,
        tint: seen ? L('#27E3FF') : L('#0A0B1E'), tintA: seen ? 0.42 : 0.2, frost: 0.25, spec: 1.0, fres: 0.4, mirror: 0.7,
        glow: [0.7, 0.95, 1], glowA: 0.4 * sw, glowR: this.cw * 0.85, shadow: 0.34, shadowBlur: 34, shadowDy: 16, alpha: al,
      });
    });
    return out;
  }
  /** title block + labels (crisp, above the glass) */
  over(c: C, t: number, oy = 0, env = 1, tLiquid = 6.76, tTwenty = 8.04, tFree = 8.32, tReact = 8.56, tComp = 8.91, tDrawn = 9.64) {
    c.save(); c.globalAlpha *= env;
    // kicker: letter by letter, each rising with a little overshoot (the one moment the tool is named: 56 px, GLASS in the accent cyan)
    c.font = font(MONOB, 56); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const KT = 'LIQUID GLASS UI', adv = measure('M', MONOB, 56) + 8;
    for (let i = 0; i < KT.length; i++) {
      const ku = clamp((t - (tLiquid - 0.1 + i * 0.03)) / 0.22);
      if (ku <= 0) continue;
      c.globalAlpha = env * clamp(ku * 2.2);
      c.fillStyle = i >= 7 && i <= 11 ? '#9DF2FF' : 'rgba(255,255,255,0.96)';
      c.fillText(KT[i]!, 482 - (KT.length * adv - 8) / 2 + i * adv, 262 + oy + (1 - Math.min(1.25, ease.outBack(ku))) * 26);
    }
    // big count
    const n = Math.round(this.count(Math.round(t * 30) / 30)), last = this.t0 + (VERBS.length - 1) * this.per;
    const sc = 1 + 0.06 * pulse(t, tTwenty, 0.14) + 0.035 * Math.sin(Math.PI * clamp((t - this.t0) / (last - this.t0 + 0.2)));
    c.save(); c.translate(482, 540 + oy); c.scale(sc, sc);
    c.globalAlpha = env * sstep(t, this.t0 - 0.05, this.t0 + 0.15);
    c.font = font(UIX, 330); c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.shadowColor = 'rgba(40,10,140,0.55)'; c.shadowBlur = 28; c.shadowOffsetY = 8;
    c.fillText(String(n), 0, 0); c.restore();
    // "free React components" word by word, the visible part always centred
    c.font = font(UIB, 56); c.textAlign = 'left';
    const words: [string, number][] = [['free', tFree], ['React', tReact], ['components', tComp]];
    const ws = words.map(([w]) => measure(w, UIB, 56)), gap = 18, ks = words.map(([, tw]) => sstep(t, tw - 0.06, tw + 0.16));
    const vis = ws.reduce((a, w, i) => a + w * ks[i]! + (i ? gap * ks[i]! : 0), 0);
    let x = 482 - vis / 2;
    words.forEach(([w], i) => {
      const k = ks[i]!;
      x += i ? gap * k : 0;
      if (k > 0.01) { c.globalAlpha = env * k; c.fillStyle = i === 1 ? '#9DF2FF' : '#FFFFFF'; c.fillText(w, x, 640 + oy + (1 - k) * 18); }
      x += ws[i]! * k;
    });
    // the chip labels (title case, scaled with the chip's pop); a dark soft shadow keeps them readable while the light wave passes
    c.font = font(F.archivo(87.5, 900), 44); c.textAlign = 'center';
    VERBS.forEach((v, i) => {
      const u = this.u(i, t);
      if (u < 0.04) return;
      const p = this.pos(i), ph = TAU * t / this.loop, by = 3.2 * Math.sin(ph * 5 + i * 1.7), sw = this.wave(i, t), pp = this.pop(i, t) * (1 + 0.07 * sw);
      c.save(); c.translate(p.x + 1, p.y + oy + by); c.scale(pp, pp);
      c.globalAlpha = env * sstep(u, 0.02, 0.16) * (SEEN.has(v) ? 1 : 0.94);
      c.fillStyle = '#FFFFFF'; c.shadowColor = 'rgba(8,6,48,0.9)'; c.shadowBlur = 10; c.shadowOffsetY = 2;
      c.fillText(v, 0, 16);
      c.restore();
    });
    c.restore();
  }
}

// ------------------------------------------------------------------------------------------------ the catch card
export interface CatchRow {
  /** the row lands (its badge, its text) */ t: number; main: string; sub: string;
  /** the sub line types in */ subT: number;
  /** words of `main` that pop and get underlined when they are spoken */ marks: { s: string; t: number }[];
}
// saturated pills drift behind and around the card, as in the docs' Card demo: the frost blurs them, the rim bends them
const PILL_COLS = ['#FF6A3D', '#FFB020', '#FF4F9A', '#8B5CF6', '#2F80FF', '#FF8A3D', '#E8449E', '#FFC24A'];
const PILL_ROWS = [330, 470, 640, 800, 960, 1130, 1250];
const hh = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
export class CatchCard {
  readonly x = 482; readonly y = 800; readonly w = 820; readonly h = 640;
  constructor(public tIn: number, public tOut: number, public tHead: number, public rows: CatchRow[]) {}
  private k(t: number) { return spring(t, this.tIn, 3.0, 0.62) * (1 - sstep(t, this.tOut, this.tOut + 0.4)); }
  /** the card floats a little (it is never still) */
  private bob(t: number) { return 5 * Math.sin(t * 1.7 + 0.5); }
  /** the pill rows (page layer, UNDER the glass) */
  under(c: C, t: number, oy = 0, a = 1) {
    c.save(); c.globalAlpha *= a;
    const h = 84;
    PILL_ROWS.forEach((ry, r) => {
      const ws: number[] = [], cs: string[] = []; let P = 0;
      for (let k = 0; k < 8; k++) { const w = 190 + 150 * hh(r, k); ws.push(w); cs.push(PILL_COLS[Math.floor(hh(k, r + 9) * PILL_COLS.length)]!); P += w + 34; }
      const dir = r % 2 ? 1 : -1, sp = 50 + 13 * ((r * 5) % 4);
      let off = (dir * sp * t) % P; if (off < 0) off += P;
      let x = -off, k = 0;
      while (x < 1080) {
        const w = ws[k % 8]!, y = oy + ry - h / 2;
        if (x + w > 0) {
          const g = c.createLinearGradient(0, y, 0, y + h);
          g.addColorStop(0, 'rgba(255,255,255,0.30)'); g.addColorStop(0.55, 'rgba(255,255,255,0)');
          c.fillStyle = cs[k % 8]!; rr(c, x, y, w, h, h / 2); c.fill();
          c.fillStyle = g; rr(c, x, y, w, h, h / 2); c.fill();
        }
        x += w + 34; k++;
      }
    });
    c.restore();
  }
  shapes(t: number, oy = 0, env = 1): GlassShape[] {
    const k = this.k(t);
    if (k <= 0.01) return [];
    const sc = 0.9 + 0.1 * clamp(k, 0, 1.08), by = this.bob(t);
    // a glint travels across the card, and sweeps it fast when a row lands or a marked word is said
    const evs = this.rows.flatMap((r) => [r.t, ...r.marks.map((m) => m.t)]);
    const sw = evs.map((te) => clamp((t - te) / 0.55)).find((u) => u > 0 && u < 1);
    const gx = sw !== undefined ? this.x - this.w / 2 + ease.outCubic(sw) * this.w : this.x - this.w / 2 + (((t * 0.3) % 1.4) - 0.2) * this.w;
    return [{
      x: this.x, y: this.y + oy + by, w: this.w * sc, h: this.h * sc, r: 70 * sc,
      bezel: 44, thick: 64, ior: 1.46, disp: 0.045, mag: 1.0, frost: 0.9, tint: L('#190C36'), tintA: 0.46, spec: 0.9, fres: 0.5, mirror: 0.5,
      glow: [1, 0.92, 1], glowA: sw !== undefined ? 0.3 * Math.sin(Math.PI * sw) : 0.16, glowX: gx, glowY: this.y + oy + by - 120, glowR: 190,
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
    const x0 = this.x - this.w / 2, y0 = this.y + oy - this.h / 2, AMBER = '#FFC24A';
    // header: letter by letter on "catch"
    c.font = font(MONOB, 36); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const HT = 'THE CATCH', hadv = measure('M', MONOB, 36) + 8;
    for (let i = 0; i < HT.length; i++) {
      const ku = clamp((t - (this.tHead - 0.05 + i * 0.035)) / 0.2);
      if (ku <= 0) continue;
      c.globalAlpha = a * clamp(ku * 2.2); c.fillStyle = AMBER;
      c.fillText(HT[i]!, x0 + 62 + i * hadv, y0 + 92 + (1 - Math.min(1.2, ease.outBack(ku))) * 18);
    }
    c.globalAlpha = a; c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 2;
    let active = -1;
    this.rows.forEach((r, i) => { if (t >= r.t) active = i; });
    this.rows.forEach((r, i) => {
      const ry = y0 + 150 + i * 150;
      const u = clamp((t - r.t) / 0.45), e = ease.outCubic(u);
      c.beginPath(); c.moveTo(x0 + 62, ry - 6); c.lineTo(x0 + this.w - 62, ry - 6); c.stroke();
      if (u <= 0) {
        // the badge of a row still to come, dim: the three catches are promised from the start
        c.save(); c.globalAlpha = a * 0.4; c.beginPath(); c.arc(x0 + 100, ry + 62, 34, 0, TAU); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 2.5; c.stroke();
        c.font = font(UIB, 38); c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillText(String(i + 1), x0 + 100, ry + 75); c.restore();
        return;
      }
      // the row being spoken is bright, the ones before it step back a little
      c.save(); c.globalAlpha = a * clamp(u * 2.4) * (i === active ? 1 : 0.78);
      const dx = (1 - e) * 44;
      // number badge: a ring sweeps round it as the row lands
      c.beginPath(); c.arc(x0 + 100 + dx, ry + 62, 34, 0, TAU); c.fillStyle = 'rgba(255,194,74,0.16)'; c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 2.5; c.stroke();
      c.beginPath(); c.arc(x0 + 100 + dx, ry + 62, 34, -Math.PI / 2, -Math.PI / 2 + TAU * ease.outCubic(clamp((t - r.t) / 0.5)), false); c.strokeStyle = AMBER; c.lineWidth = 4.5; c.lineCap = 'round'; c.stroke();
      c.font = font(UIB, 38); c.textAlign = 'center'; c.fillStyle = AMBER; c.fillText(String(i + 1), x0 + 100 + dx, ry + 75);
      // the main line in pieces, so the marked words can pop and get underlined when they are spoken
      c.textAlign = 'left'; c.font = font(UIB, 50);
      const segs: { s: string; m?: { s: string; t: number } }[] = [];
      let pos = 0;
      for (const m of [...r.marks].sort((p, q) => r.main.indexOf(p.s) - r.main.indexOf(q.s))) {
        const idx = r.main.indexOf(m.s);
        if (idx > pos) segs.push({ s: r.main.slice(pos, idx) });
        segs.push({ s: m.s, m }); pos = idx + m.s.length;
      }
      if (pos < r.main.length) segs.push({ s: r.main.slice(pos) });
      let px = x0 + 160 + dx;
      const by0 = ry + 60;
      for (const sg of segs) {
        const w = measure(sg.s, UIB, 50);
        if (sg.m && t >= sg.m.t - 0.02) {
          const pp = 1 + Math.min(0.14, 16 / w) * pulse(t, sg.m.t, 0.12), cxm = px + w / 2;   // a short word grows 14 %, a long one by at most 16 px: it never touches its neighbours (the glow carries the hit)
          c.save(); c.translate(cxm, by0 - 18); c.scale(pp, pp); c.translate(-cxm, -(by0 - 18));
          c.shadowColor = 'rgba(157,242,255,0.8)'; c.shadowBlur = 26 * pulse(t, sg.m.t, 0.15);   // the word lights up as it is said
          c.fillStyle = '#9DF2FF'; c.fillText(sg.s, px, by0); c.restore();
          c.strokeStyle = '#9DF2FF'; c.lineWidth = 5; c.lineCap = 'round';
          c.beginPath(); c.moveTo(px, by0 + 11); c.lineTo(px + w * ease.outCubic(clamp((t - sg.m.t) / 0.25)), by0 + 11); c.stroke();
        } else { c.fillStyle = '#FFFFFF'; c.fillText(sg.s, px, by0); }
        px += w;
      }
      typeIn(c, r.sub, x0 + 160 + dx, ry + 110, 36, MONO, 'rgba(255,255,255,0.88)', t - r.subT, 0.02);
      c.restore();
    });
    c.restore();
  }
}

// ------------------------------------------------------------------------------------------------ captions: a glass capsule that stretches between chunks
const EMPH = new Set(['melt', 'droplet', 'glass', 'twenty', 'lens', 'springs', 'catch', 'beta', 'free', 'again', 'bends', 'react', 'maintainer']);
export class Caps {
  chunks: CapChunk[];
  readonly cx = 482; readonly y = 1420; readonly h = 118; readonly pad = 48; readonly size = 66;
  constructor(ly: Lyrics, public end: number, plan: number[][]) {
    this.chunks = makeChunks(ly.lines, end, { fam: UIB, size: this.size, maxW: 740, maxWords: 4, gap: 22, plan, hold: 0.45 });
    // the last chunk leaves quickly: the end of the clip (the loop seam) is caption-free
    const last = this.chunks[this.chunks.length - 1];
    if (last) last.end = Math.min(last.end, last.words[last.words.length - 1]!.end + 0.3);
  }
  /** capsule width and alpha at t: it grows out of a small drop when a line begins and shrinks back into one in the pauses between lines */
  state(t: number) {
    const ch = this.chunks;
    if (!ch.length) return { w: 0, a: 0, i: -1, since: 9 };
    const DROP = 150;
    // the capsule of a line's last chunk leaves with its text (no empty capsule), inside a line the next chunk takes over a little later
    const fade = (k: number): [number, number] => { const c = ch[k]!, n = ch[k + 1]; return !n || n.start - c.end > 0.25 ? [c.end - 0.03, c.end + 0.05] : [c.end - 0.02, c.end + 0.15]; };
    let a = 0;
    for (let k = 0; k < ch.length; k++) {
      const c = ch[k]!, [f0, f1] = fade(k);
      a = Math.max(a, sstep(t, c.start - 0.14, c.start - 0.04) * (1 - sstep(t, f0, f1)));
    }
    let i = -1;
    for (let k = 0; k < ch.length; k++) if (t >= ch[k]!.start - 0.12) i = k;
    if (i < 0) return { w: DROP, a, i, since: 9 };
    const c = ch[i]!, cur = Math.max(250, c.width + 2 * this.pad), [g0, g1] = fade(i);
    const gap = i > 0 ? c.start - ch[i - 1]!.end : 9;
    const prev = gap > 0.25 ? DROP : Math.max(250, ch[i - 1]!.width + 2 * this.pad);
    const t0 = c.start - 0.12;
    const w = mixN(mixN(prev, cur, spring(t, t0, 3.2, 0.6)), DROP, sstep(t, g0, g1));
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
