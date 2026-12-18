// The Argus Short's look (theme `lens`): the whole piece is seen through a microscope. A bright transmitted-light field (a shader) sits in a dark
// eyepiece mask (an iris that opens to full frame for the UI beats), organisms are drawn by organisms.ts, the real Argus UI floats over the field
// (argusui.ts), pen labels write themselves, captions are dark label plates. Pure function of time.
import { FSPass, W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { F, font } from '@engine/type';
import { strokeText, drawStrokeText, type StrokeFontName, type StrokeText } from '@engine/stroke';
import { clamp, ease, hash, lerp, noise1, TAU } from '@engine/util';
import { Stage } from '@kit/_stage';
import { makeChunks, drawCaps, type CapChunk } from '@kit/_caps';
import { rr, lab } from '@kit/_ui';

export { clamp, ease, hash, lerp, noise1, TAU };
export const NAVY = '#0B1020', NAVY2 = '#141B33', GRAPH = '#3A476E', ASH = '#A8B3D6', BONE = '#F3F0FA', PINK = '#E6368F', EMBER = '#FF9AC8', PLUM = '#7A1F6B', MINT = '#31D6B0';
export const PEN = '#1D2F8F', PAPER = '#F8F3E6', TAPE = 'rgba(236,205,120,0.86)';
/** the eyepiece: centre and radius of the round field (phone safe area: x 40..900, y 120..1480) */
export const CX = 480, CY = 740, R0 = 440;
export const CAPF = F.archivo(100, 900), UIF = F.archivo(100, 500), UIB = F.archivo(100, 700), MONOB = F.mono(600), MONOM = F.mono(500);

export const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
/** a smooth 0..1 step of x between a and b */
export const sm = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const FIELD_GLSL = /* glsl */ `
uniform float uPh; uniform vec2 uRes; uniform vec2 uC; uniform float uDark; uniform float uCold; uniform float uGlow;
void main() {
  vec2 sp = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  vec2 q = sp - uC; float r = length(q);
  // transmitted light: a warm lavender white, a little cooler and darker towards the rim, uneven like a real lamp
  vec3 lit = mix(vec3(1.12, 1.07, 1.20), vec3(0.70, 0.66, 0.90), smoothstep(60.0, 1250.0, r));
  lit *= 1.0 + 0.03 * snoise(sp * 0.0017 + vec2(1.3 + 0.6 * cos(uPh), 0.6 * sin(uPh)));
  vec2 hs = q - vec2(-150.0, -190.0);
  lit += vec3(0.07, 0.04, 0.0) * exp(-dot(hs, hs) / (2.0 * 360.0 * 360.0));
  // dust on the glass: tiny dark specks with faint out-of-focus rings, fixed to the screen
  vec2 g = floor(sp / 190.0); vec2 f = sp - g * 190.0;
  if (hash12(g + 7.0) > 0.5) {
    vec2 c = 34.0 + 122.0 * hash22(g + 3.0); float d = length(f - c);
    float rad = 1.0 + 2.2 * hash12(g + 11.0);
    float core = smoothstep(rad, rad - 1.0, d);
    float ring = smoothstep(2.2, 0.0, abs(d - (13.0 + 16.0 * hash12(g + 5.0))));
    lit *= 1.0 - 0.20 * core - 0.03 * ring;
  }
  // dark field: a deep blue-black with a faint violet breath behind the specimen
  vec3 dk = C_INK * 0.9 + vec3(0.016, 0.02, 0.06) * exp(-r * r / (2.0 * 480.0 * 480.0)) + C_BLOOD * 0.05 * uGlow * exp(-r * r / (2.0 * 300.0 * 300.0));
  vec3 col = mix(lit, dk, uDark);
  col = mix(col, col * vec3(0.80, 0.92, 1.12) + vec3(0.0, 0.015, 0.045), uCold);
  fragColor = vec4(col, 1.0);
}`;

export interface Pen { text: string; font: StrokeFontName; size: number }
const STC = new Map<string, StrokeText>();
export function stroked(text: string, f: StrokeFontName, size: number) {
  const k = `${f}|${size}|${text}`;
  let s = STC.get(k);
  if (!s) { s = strokeText(text, f, size); STC.set(k, s); }
  return s;
}

/** write `text` with the pen between t0 and t1 (baseline at x, y); returns the pen tip while writing */
export function penWrite(c: CanvasRenderingContext2D, t: number, t0: number, t1: number, text: string, f: StrokeFontName, size: number, x: number, y: number, o: { col?: string; lw?: number; a?: number; rot?: number; center?: boolean } = {}) {
  const k = clamp((t - t0) / Math.max(0.05, t1 - t0));
  if (k <= 0) return null;
  const st = stroked(text, f, size);
  c.save();
  c.translate(x, y); if (o.rot) c.rotate(o.rot);
  if (o.center) c.translate(-st.width / 2, 0);
  c.globalAlpha *= o.a ?? 1;
  c.strokeStyle = o.col ?? PEN; c.lineWidth = o.lw ?? Math.max(3, size * 0.075); c.lineCap = 'round'; c.lineJoin = 'round';
  const head = drawStrokeText(c, st, st.total * ease.inOutQuad(k));
  let tip: { x: number; y: number } | null = null;
  if (head && k < 1) {
    const p = c.getTransform().transformPoint(new DOMPoint(head.x, head.y)); tip = { x: p.x, y: p.y };
    // the pen's wet tip: a bright ink bead where the line is still being laid down
    c.fillStyle = o.col ?? PEN; c.beginPath(); c.arc(head.x, head.y, (o.lw ?? Math.max(3, size * 0.075)) * 0.95, 0, TAU); c.fill();
  }
  c.restore();
  return tip;
}
export const penWidth = (text: string, f: StrokeFontName, size: number) => stroked(text, f, size).width;

/** a hand-drawn ellipse ring around (cx, cy) that the pen draws between t0 and t1 (overshoots its start a little) */
export function penRing(c: CanvasRenderingContext2D, t: number, t0: number, t1: number, cx: number, cy: number, rx: number, ry: number, o: { col?: string; lw?: number; seed?: number; a?: number; rot?: number } = {}) {
  const k = clamp((t - t0) / Math.max(0.05, t1 - t0));
  if (k <= 0) return null;
  const seed = o.seed ?? 1, N = 46, span = TAU * 1.1;
  const n = Math.max(2, Math.floor(N * ease.outCubic(k)));
  c.save();
  c.translate(cx, cy); c.rotate((o.rot ?? -0.12) + (hash(seed, 1) - 0.5) * 0.2);
  c.globalAlpha *= o.a ?? 1;
  c.strokeStyle = o.col ?? PEN; c.lineWidth = o.lw ?? 5; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  let tip: [number, number] = [0, 0];
  for (let i = 0; i <= n; i++) {
    const u = i / N, a = -1.2 + u * span;
    const grow = 1 + 0.09 * u * (hash(seed, 2) > 0.5 ? 1 : -1); // the loop does not quite close
    const wob = 1 + 0.025 * Math.sin(a * 3 + seed * 4);
    const px = Math.cos(a) * rx * grow * wob, py = Math.sin(a) * ry * grow * wob;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    tip = [px, py];
  }
  c.stroke();
  const p = c.getTransform().transformPoint(new DOMPoint(tip[0], tip[1]));
  c.restore();
  return k < 1 ? { x: p.x, y: p.y } : null;
}

/** a soft diagonal sheen that crosses a glass shape now and then (call inside the shape's transform; clips to the rounded rect) */
export function glassShine(c: CanvasRenderingContext2D, w: number, h: number, r: number, t: number, phase = 0, a = 0.5) {
  const k = ((t * 0.34 + phase) % 1 + 1) % 1; // one pass every ~3 s, only on the first 40% of the cycle
  if (k > 0.4) return;
  const u = k / 0.4, x = -w * 0.3 + u * w * 1.6;
  c.save(); c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, r); c.clip();
  const g = c.createLinearGradient(x - 70, 0, x + 70, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a * Math.sin(u * Math.PI)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.transform(1, 0, -0.35, 1, h * 0.17, 0); c.fillRect(x - 70 - h * 0.17, 0, 140, h);
  c.restore();
}

/** soft layered shadow (cheap: no shadowBlur) under a rounded rect */
export function softShadow(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, a = 0.22, spread = 36, dy = 22, col = '14,10,50') {
  c.save();
  for (let i = 5; i >= 1; i--) {
    const k = i / 5, g = spread * k;
    c.fillStyle = `rgba(${col},${a * 0.2 * (1.2 - k)})`;
    rr(c, x - g, y - g * 0.6 + dy * (0.4 + k * 0.6), w + 2 * g, h + 1.2 * g, r + g * 0.7); c.fill();
  }
  c.restore();
}

/** a paper label with tape: the slide label (the pen writes on it) */
export function paperLabel(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rot: number, a = 1) {
  c.save();
  c.globalAlpha *= a;
  c.translate(x + w / 2, y + h / 2); c.rotate(rot); c.translate(-w / 2, -h / 2);
  softShadow(c, 0, 0, w, h, 8, 0.30, 22, 12);
  c.fillStyle = PAPER; rr(c, 0, 0, w, h, 8); c.fill();
  c.strokeStyle = 'rgba(120,100,60,0.18)'; c.lineWidth = 1.5; rr(c, 0.75, 0.75, w - 1.5, h - 1.5, 8); c.stroke();
  // ruled lines
  c.strokeStyle = 'rgba(60,80,170,0.16)'; c.lineWidth = 1.5;
  for (let ly = h * 0.5; ly < h - 8; ly += h * 0.34) { c.beginPath(); c.moveTo(14, ly); c.lineTo(w - 14, ly); c.stroke(); }
  // tape
  c.fillStyle = TAPE; c.save(); c.translate(w * 0.5, -6); c.rotate(0.03); c.fillRect(-52, -12, 104, 28); c.restore();
  c.restore();
}

/** a text tag (ILLUSTRATION, source): a pill, mono caps >= 28 px, >= 80% opacity */
export function tagPill(c: CanvasRenderingContext2D, s: string, cx: number, y: number, a = 1, size = 28) {
  if (a <= 0.01) return;
  c.save(); c.globalAlpha *= a;
  c.font = font(MONOB, size); c.letterSpacing = `${size * 0.1}px`;
  const w = c.measureText(s).width + 36, h = size * 1.75;
  c.fillStyle = 'rgba(11,16,32,0.88)'; rr(c, cx - w / 2, y - h / 2, w, h, h / 2); c.fill();
  c.strokeStyle = 'rgba(168,179,214,0.55)'; c.lineWidth = 2; rr(c, cx - w / 2 + 1, y - h / 2 + 1, w - 2, h - 2, h / 2); c.stroke();
  c.fillStyle = BONE; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText(s, cx + size * 0.05, y + size * 0.34);
  c.letterSpacing = '0px'; c.restore();
}

export abstract class Lens extends Stage {
  field = new FSPass(FIELD_GLSL, { uPh: { value: 0 }, uRes: { value: [W, H] }, uC: { value: [CX, CY] }, uDark: { value: 0 }, uCold: { value: 0 }, uGlow: { value: 0 } });
  chunks: CapChunk[] = [];
  capPlan: number[][] = [];
  override init() {
    this.build();
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: CAPF, size: 66, maxW: 790, maxWords: 3, upper: true, plan: this.capPlan, gap: 26 });
  }
  /** 0 = bright field, 1 = dark field */
  dark(_t: number) { return 0; }
  /** 0..1 cold tint of the freeze */
  cold(_t: number) { return 0; }
  glow(_t: number) { return 0; }
  /** the eyepiece radius at t (>= 1100: no mask) */
  iris(_t: number) { return R0; }
  override bg(f: Frame, out: Parameters<Stage['bg']>[1]) {
    const u = this.field.u;
    u.uPh!.value = (f.t / this.ctx.end) * TAU; u.uDark!.value = this.dark(f.t); u.uCold!.value = this.cold(f.t); u.uGlow!.value = this.glow(f.t);
    this.field.render(this.ctx.renderer, out);
  }

  /** the dark eyepiece around the round field, with its glass rim */
  mask(c: CanvasRenderingContext2D, t: number) {
    const R = this.iris(t);
    if (R > 1420) return;
    const dk = this.dark(t);
    c.save();
    const R1 = Math.max(R + 400, 1500), r0 = Math.max(1, R - 3);
    const g = c.createRadialGradient(CX, CY, r0, CX, CY, R1);
    const e = (R + 3 - r0) / (R1 - r0);
    g.addColorStop(0, 'rgba(11,16,32,0)');
    g.addColorStop(e, 'rgba(14,20,40,1)');
    g.addColorStop(Math.min(0.999, e + 0.25), 'rgba(11,16,32,1)');
    g.addColorStop(1, 'rgba(8,12,26,1)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // the barrel: a bright glass edge, a dark gap, a lit outer ring
    c.lineWidth = 3; c.strokeStyle = rgba(ASH, 0.30 - 0.15 * dk); c.beginPath(); c.arc(CX, CY, R + 1, 0, TAU); c.stroke();
    c.lineWidth = 2; c.strokeStyle = rgba(GRAPH, 0.55); c.beginPath(); c.arc(CX, CY, R + 30, 0, TAU); c.stroke();
    c.lineWidth = 8; c.strokeStyle = rgba(BONE, 0.10); c.beginPath(); c.arc(CX, CY, R + 12, Math.PI * 1.08, Math.PI * 1.46); c.stroke();
    c.lineWidth = 2; c.strokeStyle = rgba(GRAPH, 0.5);
    // engraved ticks on the barrel like a dial
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU, l = i % 6 === 0 ? 16 : 8, r0 = R + 46;
      c.beginPath(); c.moveTo(CX + Math.cos(a) * r0, CY + Math.sin(a) * r0); c.lineTo(CX + Math.cos(a) * (r0 + l), CY + Math.sin(a) * (r0 + l)); c.stroke();
    }
    c.restore();
  }

  /** captions: a dark label plate, the spoken word stained pink */
  captions(c: CanvasRenderingContext2D, t: number, y = 1458) {
    drawCaps(c, this.chunks, t, {
      cx: 482, y, rise: 12, lead: 0.05,
      before: (c, b) => {
        const pw = b.w + 64, ph = b.size * 1.62, px = b.x - 32, py = b.y - b.size * 1.12;
        c.save(); c.globalAlpha = b.a;
        softShadow(c, px, py, pw, ph, 24, 0.32, 20, 10);
        c.fillStyle = 'rgba(11,16,32,0.92)'; rr(c, px, py, pw, ph, 24); c.fill();
        c.strokeStyle = 'rgba(168,179,214,0.38)'; c.lineWidth = 2; rr(c, px + 1, py + 1, pw - 2, ph - 2, 23); c.stroke();
        c.restore();
      },
      word: (c, d) => {
        const on = d.state === 'on';
        const born = clamp((d.age + 0.12) / 0.16), pop = on ? 1 + 0.07 * Math.sin(clamp(d.age / 0.2) * Math.PI) : 1;
        c.save(); c.globalAlpha = d.a * (d.state === 'future' ? 1 : 1);
        c.translate(d.x + d.w / 2, d.y); c.scale(pop, pop * (0.82 + 0.18 * ease.outBack(born))); c.translate(-d.w / 2, 0);
        if (on) { c.fillStyle = PINK; rr(c, -14, -d.size * 0.9, d.w + 28, d.size * 1.2, 16); c.fill(); }
        c.font = font(CAPF, d.size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        c.fillStyle = on ? '#FFFFFF' : d.state === 'past' ? BONE : 'rgba(243,240,250,0.5)';
        c.fillText(d.s, 0, 0);
        c.restore();
      },
    });
  }

  override post(f: Frame): PostOverrides {
    const dk = this.dark(f.t);
    return { bloom: lerp(0.2, 0.6, dk), bloomThreshold: lerp(1.35, 0.55, dk), bloomKnee: 0.5, vignette: lerp(0.38, 0.45, dk), grain: 0.05, halation: lerp(0.08, 0.2, dk), ca: 0.7, ...this.postX(f) };
  }
  postX(_f: Frame): PostOverrides { return {}; }
}
void lab;
