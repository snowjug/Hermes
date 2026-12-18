// The Fast Anything Short's look (theme `bench`): a profiler on a lab bench. A near-black blue ground with a graph-paper
// grid that drifts upward and a slow scanline, graphite cards with hairline borders, mono readouts, signal orange for
// what is slow and green for what is verified. Captions are bold caps, two or three words at a time, the spoken word
// on a signal-orange pill. Everything is a pure function of time.
import { FSPass, W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import type { Line, Word } from '@engine/lyrics';
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import type { LineBatch } from '@engine/lines';
import { Plate } from '@kit/_mp';
import type { Cam } from '@kit/_vo';

export { clamp, ease, lerp, TAU };
export type { LineBatch };
export const INK = '#0B0E12';
export const INK2 = '#131820';
export const GRAPH = '#2B3340';
export const ASH = '#8B96A6';
export const BONE = '#EEF2F7';
export const SIG = '#FF5C1A';
export const EMBER = '#FFB020';
export const BLOOD = '#FF4D6A';
export const ACID = '#35E08A';
export const DISP = F.archivo(100, 900);
export const DISPM = F.archivo(100, 700);
export const MONO = F.mono(400);
export const MONOM = F.mono(500);
export const MONOB = F.mono(600);
export const MONOX = F.mono(700);

export const ob = (x: number) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x)));
/** 0 before t0, 1 after t1, eased in between. */
export const pr = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
/** A scale that kicks to 1 + amt at t0 and settles (for numbers that land). */
export const punch = (t: number, t0: number, amt = 0.12, hl = 0.09) => (t > t0 ? 1 + amt * Math.pow(0.5, (t - t0) / hl) : 1);
/** '#RRGGBB' with alpha as an rgba() string. */
export function rgb(hex: string, a = 1) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export function mix(a: string, b: string, k: number, al = 1) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), c = clamp(k);
  const ch = (s: number) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, c));
  return `rgba(${ch(16)},${ch(8)},${ch(0)},${al})`;
}

const BENCH_GLSL = /* glsl */ `
uniform vec4 uCam; uniform vec2 uRes; uniform float uSeed; uniform float uTime;
void main() {
  vec2 sp = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  vec2 q = sp / uRes;
  vec3 col = mix(C_INK, C_INK2, 0.55 * smoothstep(1.0, 0.0, length((q - vec2(0.5, 0.40)) * vec2(1.1, 0.75))));
  // graph paper drifting up: a line every 40 px, a heavier one every 200
  vec2 p = sp + vec2(0.0, uTime * 16.0);
  vec2 gm = abs(fract(p / 40.0 + 0.5) - 0.5) * 40.0;
  vec2 gM = abs(fract(p / 200.0 + 0.5) - 0.5) * 200.0;
  float minor = 1.0 - smoothstep(0.35, 1.25, min(gm.x, gm.y));
  float major = 1.0 - smoothstep(0.5, 1.7, min(gM.x, gM.y));
  col = mix(col, C_GRAPHITE, 0.15 * minor + 0.32 * major);
  // registration crosses where the heavy lines meet
  vec2 cr = gM;
  float cross = (1.0 - smoothstep(1.0, 2.2, min(cr.x, cr.y))) * (1.0 - smoothstep(7.0, 13.0, max(cr.x, cr.y)));
  col += C_ASH * 0.05 * cross;
  // a slow scanline, a faint warm band sweeping down every 8 s
  float sy = fract(uTime / 8.0) * (uRes.y + 500.0) - 250.0;
  col += C_SIGNAL * 0.022 * exp(-pow((sp.y - sy) / 110.0, 2.0));
  col *= 1.0 - 0.55 * dot(q - 0.5, q - 0.5);
  col += (hash12(sp + floor(uTime * 24.0) * 7.0) - 0.5) * 0.006;
  fragColor = vec4(col, 1.0);
}`;

interface Chunk { words: Word[]; texts: string[]; xs: number[]; width: number; start: number; end: number; size: number }

export abstract class Bench extends Plate {
  override paper = true;
  override showPen = false;
  override hasUnder = false;
  override paperPass = new FSPass(BENCH_GLSL, { uCam: { value: [0, 0, 1, 0] }, uRes: { value: [W, H] }, uSeed: { value: 0 }, uTime: { value: 0 } });
  chunks: Chunk[] = [];
  /** words per caption chunk for each line (so a phrase like "by 41 percent" stays together); a line without a matching plan is chunked greedily */
  capPlan: number[][] = [];
  override init() {
    super.init();
    this.chunks = makeChunks(this.ctx.lyrics.lines.filter((l) => l.start >= this.ctx.start - 0.3 && l.start < this.ctx.end - 0.2), this.ctx.end, this.capPlan);
  }
  override camAt(t: number): Cam { return this.cam.at(t); }
  override render(f: Frame, out: Parameters<Plate['render']>[1]): PostOverrides {
    this.paperPass.u.uTime!.value = f.t;
    return super.render(f, out);
  }
  override drawUI(ctx: CanvasRenderingContext2D, t: number, _c: Cam) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.stage(ctx, t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }
  stage(_ctx: CanvasRenderingContext2D, _t: number) {}
  override drawTop(ctx: CanvasRenderingContext2D, t: number, _c: Cam) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // the caption band: a dark fade so the words read over anything that drifts low
    const g = ctx.createLinearGradient(0, CAPS.y - 190, 0, CAPS.y - 70);
    g.addColorStop(0, 'rgba(11,14,18,0)'); g.addColorStop(1, 'rgba(11,14,18,0.9)');
    ctx.fillStyle = g; ctx.fillRect(0, CAPS.y - 190, W, 120);
    ctx.fillStyle = 'rgba(11,14,18,0.9)'; ctx.fillRect(0, CAPS.y - 70, W, H - CAPS.y + 70);
    drawChunks(ctx, this.chunks, t);
    ctx.globalAlpha = 1;
  }
  override postFX(t: number) {
    return { bloom: 0.22, bloomThreshold: 0.8, vignette: 0.1, grain: 0.02, halation: 0.12, ca: 0.35, ...this.pfx(t) };
  }
  pfx(_t: number): Record<string, unknown> { return {}; }
  s(k: string, d = 0) { return this.w[k]!.start + d; }
  e(k: string, d = 0) { return this.w[k]!.end + d; }
}

// ------------------------------------------------------------------ captions: bold caps, the spoken word on a pill
export const CAPS = { size: 84, maxW: 840, y: 1500, maxWords: 3 };
const CAPF = F.archivo(100, 900);
function makeChunks(lines: Line[], plateEnd: number, plan: number[][] = []): Chunk[] {
  const out: Chunk[] = [];
  const gap = measure(' ', CAPF, CAPS.size) + 22;
  const push = (cur: Word[]) => {
    const texts = cur.map((w) => w.w.toUpperCase());
    const wd = texts.map((s) => measure(s, CAPF, CAPS.size));
    const total = wd.reduce((a, b) => a + b, 0) + gap * (texts.length - 1);
    const size = total > CAPS.maxW ? CAPS.size * (CAPS.maxW / total) : CAPS.size;
    const k = size / CAPS.size;
    const xs: number[] = []; let x = 0;
    wd.forEach((w) => { xs.push(x); x += w * k + gap * k; });
    out.push({ words: cur, texts, xs, width: total * k, start: cur[0]!.start, end: cur[cur.length - 1]!.end, size });
  };
  lines.forEach((l, li) => {
    const pl = plan[li];
    if (pl && pl.reduce((a, b) => a + b, 0) === l.words.length) {
      let i = 0;
      for (const n of pl) { push(l.words.slice(i, i + n)); i += n; }
      return;
    }
    let cur: Word[] = [];
    const flush = () => { if (cur.length) push(cur); cur = []; };
    for (const w of l.words) {
      const trial = [...cur, w].map((x) => x.w.toUpperCase());
      const tw = trial.reduce((a, s) => a + measure(s, CAPF, CAPS.size), 0) + gap * (trial.length - 1);
      if (cur.length && (cur.length >= CAPS.maxWords || tw > CAPS.maxW * 1.04)) flush();
      cur.push(w);
      if (/[.,:;?!]$/.test(w.w) && cur.length >= 2) flush();
    }
    flush();
  });
  out.forEach((c, i) => { const n = out[i + 1]; c.end = n ? Math.min(n.start - 0.05, c.end + 0.7) : Math.min(plateEnd + 0.05, c.end + 1.2); });
  return out;
}
function drawChunks(ctx: CanvasRenderingContext2D, chunks: Chunk[], t: number) {
  for (const ch of chunks) {
    if (t < ch.start - 0.08 || t > ch.end) continue;
    const a = clamp((t - ch.start + 0.08) / 0.07) * clamp((ch.end - t) / 0.06);
    const rise = (1 - ease.outCubic(clamp((t - ch.start + 0.08) / 0.14))) * 16;
    const x0 = W / 2 - ch.width / 2, y = CAPS.y + rise, size = ch.size;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a;
    ctx.font = font(CAPF, size); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ch.words.forEach((w, i) => {
      const next = ch.words[i + 1]?.start ?? ch.end;
      const on = t >= w.start - 0.03 && t < next - 0.03;
      const x = x0 + ch.xs[i]!, tw = measure(ch.texts[i]!, CAPF, size);
      if (on) {
        const k = punch(t, w.start - 0.03, 0.07, 0.07);
        ctx.save();
        ctx.translate(x + tw / 2, y - size * 0.3); ctx.scale(k, k);
        ctx.fillStyle = SIG; ctx.shadowColor = 'rgba(255,92,26,0.55)'; ctx.shadowBlur = 26;
        ctx.beginPath(); ctx.roundRect(-tw / 2 - 14, -size * 0.58, tw + 28, size * 1.12, 22); ctx.fill();
        ctx.shadowBlur = 0; ctx.fillStyle = INK; ctx.fillText(ch.texts[i]!, -tw / 2, size * 0.3);
        ctx.restore();
      } else {
        ctx.fillStyle = t >= w.start - 0.03 ? BONE : 'rgba(238,242,247,0.4)';
        ctx.fillText(ch.texts[i]!, x, y);
      }
    });
    ctx.globalAlpha = 1;
  }
}

// ------------------------------------------------------------------ pieces (screen coords)
export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/** Mono caps with letter spacing; returns the width. */
export function lab(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, col: string, o: { align?: CanvasTextAlign; sp?: number; fam?: string; a?: number } = {}) {
  const fam = o.fam ?? MONOM, sp = o.sp ?? size * 0.14;
  ctx.font = font(fam, size); ctx.letterSpacing = `${sp}px`;
  ctx.fillStyle = col; ctx.textAlign = o.align ?? 'left'; ctx.textBaseline = 'alphabetic';
  if (o.a !== undefined) ctx.globalAlpha = o.a;
  const w = measure(s, fam, size, sp);
  const dx = o.align === 'center' ? sp / 2 : o.align === 'right' ? sp : 0;
  ctx.fillText(s, x + dx, y);
  ctx.letterSpacing = '0px'; ctx.textAlign = 'left';
  return w;
}
/** Plain text. */
export function txt(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left') {
  ctx.font = font(fam, size); ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
  ctx.textAlign = 'left';
}

interface CardOpts { r?: number; fill?: string; line?: string; lw?: number; glow?: string; blur?: number; dash?: number[]; a?: number }
/** A graphite card: raised ink, hairline border, optional coloured glow. */
export function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, o: CardOpts = {}) {
  ctx.save();
  if (o.a !== undefined) ctx.globalAlpha *= o.a;
  ctx.shadowColor = o.glow ?? 'rgba(0,0,0,0.5)'; ctx.shadowBlur = o.blur ?? 36; ctx.shadowOffsetY = o.glow ? 0 : 14;
  ctx.fillStyle = o.fill ?? INK2;
  rr(ctx, x, y, w, h, o.r ?? 22); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.lineWidth = o.lw ?? 2; ctx.strokeStyle = o.line ?? GRAPH;
  if (o.dash) ctx.setLineDash(o.dash);
  rr(ctx, x, y, w, h, o.r ?? 22); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}
/** A card's title bar: three dots and a mono title. */
export function titleBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, title: string, bar = 64, col = ASH) {
  ctx.save();
  ctx.fillStyle = 'rgba(238,242,247,0.04)';
  ctx.beginPath(); ctx.roundRect(x, y, w, bar, [22, 22, 0, 0]); ctx.fill();
  ctx.fillStyle = GRAPH; ctx.fillRect(x, y + bar - 1, w, 2);
  [BLOOD, EMBER, ACID].forEach((c, i) => { ctx.fillStyle = c; ctx.globalAlpha *= 0.9; ctx.beginPath(); ctx.arc(x + 36 + i * 30, y + bar / 2, 8, 0, TAU); ctx.fill(); ctx.globalAlpha /= 0.9; });
  lab(ctx, title, x + w / 2, y + bar / 2 + 8, 24, col, { align: 'center', sp: 1.5, fam: MONO });
  ctx.restore();
}
/** A pill tag centred at (cx, cy). Returns its width. */
export function tag(ctx: CanvasRenderingContext2D, s: string, cx: number, cy: number, o: { size?: number; col?: string; fill?: string; line?: string; padX?: number; fam?: string; sp?: number; a?: number; s?: number; rot?: number; lw?: number } = {}) {
  const size = o.size ?? 28, fam = o.fam ?? MONOB, sp = o.sp ?? size * 0.12;
  const tw = measure(s, fam, size, sp), padX = o.padX ?? size * 0.7, h = size * 1.9, w = tw + 2 * padX;
  ctx.save();
  ctx.translate(cx, cy); if (o.rot) ctx.rotate(o.rot); if (o.s !== undefined) ctx.scale(o.s, o.s);
  if (o.a !== undefined) ctx.globalAlpha *= o.a;
  rr(ctx, -w / 2, -h / 2, w, h, h / 2);
  if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
  if (o.line) { ctx.lineWidth = o.lw ?? 2.5; ctx.strokeStyle = o.line; ctx.stroke(); }
  lab(ctx, s, 0, size * 0.34, size, o.col ?? BONE, { align: 'center', sp, fam });
  ctx.restore();
  return w;
}
/** A check mark centred at (x, y), half-width r. */
export function check(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, lw = 5) {
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x - r * 0.3, y + r * 0.7); ctx.lineTo(x + r, y - r * 0.7); ctx.stroke(); ctx.restore();
}
/** A padlock centred at (x, y), body width w. */
export function lock(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, col: string) {
  ctx.save(); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = w * 0.13; ctx.lineCap = 'round';
  rr(ctx, x - w / 2, y - w * 0.1, w, w * 0.78, w * 0.12); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - w * 0.1, w * 0.3, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y + w * 0.26, w * 0.08, 0, TAU); ctx.fill();
  ctx.restore();
}
/** A five-point star centred at (x, y), outer radius r. */
export function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  ctx.save(); ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.42 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
/** A thin diagonal hatch inside a rect (the noise band). */
export function hatch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, gap = 16, lw = 2) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
  for (let d = -h; d < w; d += gap) { ctx.moveTo(x + d, y + h); ctx.lineTo(x + d + h, y); }
  ctx.stroke(); ctx.restore();
}
/** 1 234 → '1,234'. */
export const thousands = (n: number) => Math.round(n).toLocaleString('en-US');

/** A burst of additive sparks at screen (x, y) from time tb: n streaks that fly out, fall a little and fade. col is linear RGB. */
export function sparks(X: LineBatch, t: number, tb: number, x: number, y: number, col: [number, number, number], o: { n?: number; seed?: number; spread?: number; boost?: number } = {}) {
  const age = t - tb, n = o.n ?? 40, seed = o.seed ?? 1, spread = o.spread ?? 1, I = o.boost ?? 2.4;
  if (age < 0 || age > 0.9) return;
  for (let i = 0; i < n; i++) {
    const life = 0.28 + 0.42 * hash(i, 31, seed);
    if (age > life) continue;
    const an = hash(i, 33, seed) * TAU, sp = (140 + 600 * hash(i, 34, seed) ** 2) * spread;
    const at = (a: number): [number, number] => [x + Math.cos(an) * sp * a, y + Math.sin(an) * sp * a + 360 * a * a];
    const [x1, y1] = at(age), [x0, y0] = at(Math.max(0, age - 0.024));
    const k = 1 - age / life;
    X.seg2(x0, y0, x1, y1, 1.5 + 2.2 * k, [col[0] * I * (0.4 + k), col[1] * I * (0.4 + k), col[2] * I * (0.4 + k)], Math.min(1, k * 1.6));
  }
}
