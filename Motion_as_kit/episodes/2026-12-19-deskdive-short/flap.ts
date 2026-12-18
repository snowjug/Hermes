// The DeskDive Short's look (theme `flap`): a split-flap departure board. Every cell is a pair of flaps that fall one by one through
// the flap alphabet until the last one lands on the character it was told to show. Pure function of time: a cell's history is a list
// of "land this at t" events (t = the moment the last flap hits), and its state at any time is worked out from them.
import * as THREE from 'three';
import { FSPass, W, H } from '@engine/gl';
import type { Frame, PostOverrides } from '@engine/scene';
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { Stage, CpuLayer } from '@kit/_stage';
import { makeChunks, type CapChunk } from '@kit/_caps';
import { rr, lab, rgb, mix, pr, ob, punch } from '@kit/_ui';

export { clamp, ease, hash, lerp, TAU, rr, lab, rgb, mix, pr, ob, punch, measure };
export const INK = '#0D0E10', INK2 = '#1A1B1F', GRAPH = '#3A3C42', ASH = '#8E8F96', BONE = '#F4EDE0', AMBER = '#FFB300', GOLD = '#FFD866', RED = '#FF4D3D', GREEN = '#38D977';
export const FLAPF = F.archivo(75, 900), FLAPW = F.archivo(100, 900), HEROF = F.archivo(62, 900), MONOB = F.mono(700), MONOM = F.mono(500), MONO = F.mono(400);

/** the flap alphabet: a cell falls through these in order */
export const ALPHA = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-:,+/&%<';
const N = ALPHA.length;
const idx = (ch: string) => Math.max(0, ALPHA.indexOf(ch));
/** a seeded character that is not blank (the board's idle noise at frame 0 and at the loop point) */
export const noiseCh = (a: number, b: number, s = 0) => ALPHA[1 + Math.floor(hash(a, b, 91 + s) * (N - 1))]!;

interface Req { t: number; ch: string; n?: number; fd?: number }
interface Ev { tl: number; te: number; ch: string; n: number; fd: number; seq: string[] }
/** one character cell */
export class Flap {
  private req: Req[] = [];
  private ev: Ev[] | null = null;
  private ch0 = ' ';
  constructor(private seed: number, private fd = 0.065) {}
  /** what the cell shows before its first event */
  init(ch: string) { this.ch0 = ch; this.ev = null; return this; }
  /** the last flap of a fall to `ch` lands at t; n = number of flaps (default: by alphabet distance), fd = seconds per flap */
  land(t: number, ch: string, o: { n?: number; fd?: number } = {}) { this.req.push({ t, ch, ...o }); this.ev = null; return this; }
  private build(): Ev[] {
    const rs = [...this.req].sort((a, b) => a.t - b.t);
    const out: Ev[] = [];
    let prev = this.ch0;
    rs.forEach((r, i) => {
      const fd = r.fd ?? this.fd;
      const count = (idx(r.ch) - idx(prev) + N) % N;
      let n = r.n ?? (count === 0 ? 0 : Math.min(count, 4 + Math.floor(hash(this.seed, i, 1) * 4)) + (count > 3 ? 0 : 3 - count));
      if (n < 0) n = 0;
      const seq = [prev];
      for (let k = 1; k <= n; k++) seq.push(k === n ? r.ch : ALPHA[((idx(r.ch) - (n - k)) % N + N) % N]!);
      out.push({ tl: r.t, te: r.t - n * fd, ch: r.ch, n, fd, seq });
      prev = r.ch;
    });
    return out;
  }
  /** `since`: seconds since the last flap landed (-1 while falling) */
  state(t: number): { cur: string; nxt: string; p: number; since: number } {
    const ev = this.ev ?? (this.ev = this.build());
    let e: Ev | null = null;
    for (const x of ev) { if (x.te <= t) e = x; else break; }
    if (!e) return { cur: this.ch0, nxt: this.ch0, p: 0, since: 1e9 };
    const u = (t - e.te) / e.fd;
    if (u >= e.n) return { cur: e.ch, nxt: e.ch, p: 0, since: t - e.tl };
    const k = Math.floor(u);
    return { cur: e.seq[k]!, nxt: e.seq[k + 1]!, p: u - k, since: -1 };
  }
  /** the character it will end on at the last event */
  get last() { const r = [...this.req].sort((a, b) => a.t - b.t); return r.length ? r[r.length - 1]!.ch : this.ch0; }
}

export interface CellStyle { w: number; h: number; size: number; fam: string; col: string; r?: number; thud?: number }

/** one cell at (x, y) top-left, at time t */
export function drawFlap(c: CanvasRenderingContext2D, f: Flap, t: number, x: number, y: number, s: CellStyle, colOverride?: string) {
  const { cur, nxt, p, since } = f.state(t);
  const { w, h } = s, r = s.r ?? 7, mid = y + h / 2;
  const col = colOverride ?? s.col;
  const sq = since >= 0 && since < 0.1 ? 1 - (s.thud ?? 0.025) * Math.pow(1 - since / 0.1, 2) : 1;
  const half = (ch: string, top: boolean, sy: number, shade: number) => {
    c.save();
    c.beginPath(); c.rect(x - 1, top ? y : mid, w + 2, h / 2 + 0.5); c.clip();
    c.translate(0, mid); c.scale(1, sy); c.translate(0, -mid);
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, top ? '#2A2B30' : '#1D1E22'); g.addColorStop(0.5, top ? '#1F2024' : '#18191C'); g.addColorStop(1, '#131417');
    c.fillStyle = g; rr(c, x, y, w, h, r); c.fill();
    if (ch !== ' ') {
      c.font = font(s.fam, s.size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillStyle = col; c.fillText(ch, x + w / 2, y + h / 2 + s.size * 0.36);
    }
    if (shade > 0) { c.fillStyle = `rgba(0,0,0,${shade})`; c.fillRect(x, top ? y : mid, w, h / 2); }
    c.restore();
  };
  if (sq < 1) { c.save(); c.translate(0, mid); c.scale(1, sq); c.translate(0, -mid); }
  if (p <= 0) {
    half(cur, true, 1, 0); half(cur, false, 1, 0);
  } else {
    half(nxt, true, 1, 0); half(cur, false, 1, 0);
    if (p < 0.5) half(cur, true, Math.max(0.02, Math.cos(p * Math.PI)), p);
    else half(nxt, false, Math.max(0.02, Math.sin((p - 0.5) * Math.PI)), 0.25 * (1 - (p - 0.5) * 2));
  }
  // the seam, a highlight under it, and the hinge pins
  c.fillStyle = 'rgba(0,0,0,0.85)'; c.fillRect(x, mid - 1.5, w, 3);
  c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(x, mid + 1.5, w, 1.5);
  c.fillStyle = '#0A0A0C'; c.beginPath(); c.arc(x + 3, mid, 2.6, 0, TAU); c.arc(x + w - 3, mid, 2.6, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 1.5; rr(c, x + 0.75, y + 0.75, w - 1.5, h - 1.5, r); c.stroke();
  if (sq < 1) c.restore();
}

/**
 * A whole panel that flips like one giant flap: the top half of face `a` falls away and the bottom half of face `b` rises, landing at tLand.
 * a and b draw their full faces; outside the flip only the current face is drawn.
 */
export function panelFlip(c: CanvasRenderingContext2D, t: number, tLand: number, dur: number, x: number, y: number, w: number, h: number, a: () => void, b: () => void) {
  const p = clamp((t - (tLand - dur)) / dur);
  if (p <= 0) { a(); return; }
  if (p >= 1) { b(); return; }
  const mid = y + h / 2;
  const part = (top: boolean, fn: () => void, sy = 1, shade = 0) => {
    c.save();
    c.beginPath(); c.rect(x - 6, top ? y - 6 : mid, w + 12, h / 2 + 6); c.clip();
    c.translate(0, mid); c.scale(1, sy); c.translate(0, -mid);
    fn();
    if (shade > 0) { c.fillStyle = `rgba(0,0,0,${shade})`; c.fillRect(x - 6, top ? y - 6 : mid, w + 12, h / 2 + 6); }
    c.restore();
  };
  part(true, b); part(false, a);
  if (p < 0.5) part(true, a, Math.max(0.02, Math.cos(p * Math.PI)), 0.55 * p);
  else part(false, b, Math.max(0.02, Math.sin((p - 0.5) * Math.PI)), 0.3 * (1 - (p - 0.5) * 2));
  c.fillStyle = 'rgba(0,0,0,0.85)'; c.fillRect(x, mid - 2, w, 4);
}

const WALL_GLSL = /* glsl */ `
uniform float uTime; uniform vec2 uRes; uniform float uHeat; uniform vec2 uDrift; uniform float uPulse;
void main() {
  vec2 sp = vec2(vUv.x, 1.0 - vUv.y) * uRes + uDrift; vec2 q = sp / uRes;
  vec3 col = mix(C_INK * 0.7, C_INK2 * 1.15, smoothstep(1.0, 0.0, q.y));
  // a warm pool of light behind the board (it breathes on the beat), and three slow shafts from the ceiling lamps in the haze
  float pool = exp(-pow((q.y - 0.5) * 1.9, 2.0) - pow((q.x - 0.5) * 1.5, 2.0));
  col += vec3(1.0, 0.55, 0.12) * (0.04 + 0.014 * uPulse) * pool * (1.0 + 0.7 * uHeat);
  float sh = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float cx = 0.16 + 0.34 * fi + 0.02 * sin(uTime * 0.25 + fi * 2.0);
    float d = q.x - (cx + q.y * (0.22 - 0.2 * fi));
    sh += exp(-d * d * 220.0) * smoothstep(1.0, 0.05, q.y) * (0.65 + 0.35 * snoise(vec2(q.y * 3.0 + fi * 5.0, uTime * 0.18)));
  }
  col += vec3(1.0, 0.74, 0.42) * 0.035 * sh;
  // a faint tile grid and grain
  vec2 g = abs(fract(sp / 96.0) - 0.5) * 96.0;
  col += C_ASH * 0.012 * (1.0 - smoothstep(0.0, 1.2, min(g.x, g.y)));
  col += C_ASH * 0.008 * snoise(sp * 0.004 + uTime * 0.01);
  col *= 1.0 - 0.6 * dot(q - 0.5, q - 0.5);
  col += uHeat * vec3(1.0, 0.1, 0.05) * 0.06 * (0.5 + 0.5 * sin(uTime * 14.0));
  col += (hash12(sp + floor(uTime * 24.0)) - 0.5) * 0.005;
  fragColor = vec4(col, 1.0);
}`;

export abstract class Board extends Stage {
  wall = new FSPass(WALL_GLSL, { uTime: { value: 0 }, uRes: { value: [W, H] }, uHeat: { value: 0 }, uDrift: { value: [0, 0] }, uPulse: { value: 0 } });
  chunks: CapChunk[] = [];
  capPlan: number[][] = [];
  /** the board (housings, hero, rows, strip, cursor) is drawn by draw() into its own layer and mapped on a plane that tilts a little in perspective; the captions and the subscribe card (top()) stay flat */
  boardLayer = new CpuLayer();
  private plane!: THREE.Mesh;
  private scene3 = new THREE.Scene();
  private cam3!: THREE.PerspectiveCamera;
  override init() {
    this.build();
    this.chunks = makeChunks(this.ctx.lyrics.lines, this.ctx.end, { fam: FLAPW, size: 74, maxW: 800, maxWords: 3, upper: true, plan: this.capPlan, gap: 30 });
    const D = 2.3, asp = W / H;
    this.cam3 = new THREE.PerspectiveCamera((2 * Math.atan(1 / D) * 180) / Math.PI, asp, 0.1, 50);
    this.cam3.position.set(0, 0, D);
    const mat = new THREE.MeshBasicMaterial({ map: this.boardLayer.texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(2 * asp, 2), mat);
    this.plane.frustumCulled = false;
    this.scene3.add(this.plane);
  }
  /** the board's orientation at time t (radians; sc = a scale that keeps the near edge inside the frame) */
  tilt(_t: number): { yaw: number; pitch: number; roll: number; sc: number } { return { yaw: 0, pitch: 0, roll: 0, sc: 1 }; }
  override render(f: Frame, out: THREE.WebGLRenderTarget): PostOverrides {
    const { renderer, comp } = this.ctx;
    this.bg(f, out);
    const L = this.boardLayer;
    L.clear();
    this.draw(L.ctx, f);
    L.ctx.setTransform(1, 0, 0, 1, 0, 0); L.ctx.globalAlpha = 1; L.ctx.shadowBlur = 0; L.ctx.globalCompositeOperation = 'source-over';
    L.upload();
    const k = this.tilt(f.t);
    this.plane.rotation.set(k.pitch, k.yaw, k.roll);
    this.plane.scale.set(k.sc, k.sc, 1);
    this.render3d(this.scene3, this.cam3, out);
    const U = this.ui;
    U.clear();
    this.top(U.ctx, f);
    U.ctx.setTransform(1, 0, 0, 1, 0, 0); U.ctx.globalAlpha = 1; U.ctx.shadowBlur = 0;
    comp.draw(renderer, U.upload(), out);
    this.fx.clear();
    this.lines(this.fx, f);
    if (this.fx.count) this.fx.render(renderer, out);
    return { hud: 0, ...this.post(f) };
  }
  heat(_t: number) { return 0; }
  /** camera drift in px (the wall moves the other way: a little parallax) */
  drift(_t: number): [number, number] { return [0, 0]; }
  override bg(f: Frame, out: Parameters<Stage['bg']>[1]) {
    const u = this.wall.u, d = this.drift(f.t);
    u.uTime!.value = f.t; u.uHeat!.value = this.heat(f.t); u.uDrift!.value = [-2.2 * d[0], -2.2 * d[1]]; u.uPulse!.value = Math.pow(0.5 + 0.5 * Math.cos(TAU * f.beatPhase), 3);
    this.wall.render(this.ctx.renderer, out);
  }
  /** captions: one plate per word, the spoken one amber; the plates of a chunk flip in one after another and flip away together */
  captions(c: CanvasRenderingContext2D, t: number, cx: number, base: number) {
    for (const ch of this.chunks) {
      const t0 = ch.start - 0.12, t1 = ch.end;
      if (t < t0 || t > t1) continue;
      const x0 = cx - ch.width / 2, size = ch.size, ph = size * 1.34, py = base - size * 1.02;
      const outK = ease.inCubic(clamp((t - (t1 - 0.08)) / 0.08));
      ch.words.forEach((w, i) => {
        const inK = clamp((t - t0 - i * 0.035) / 0.14);
        if (inK <= 0) return;
        const nextStart = ch.words[i + 1]?.start ?? ch.end;
        const on = t >= w.start - 0.03 && t < nextStart - 0.03, past = t >= nextStart - 0.03;
        const sy = Math.max(0.05, ease.outBack(inK, 2.2)) * (1 - 0.95 * outK);
        const pw = ch.ws[i]! + 34, px = x0 + ch.xs[i]! - 17;
        const pop = on ? punch(t, w.start - 0.03, 0.06, 0.07) : 1;
        c.save(); c.globalAlpha = 1 - 0.4 * outK;
        c.translate(px + pw / 2, py + ph / 2); c.scale(pop, sy * pop); c.translate(-pw / 2, -ph / 2);
        c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 16; c.shadowOffsetY = 6;
        c.fillStyle = on ? AMBER : '#1B1C20'; rr(c, 0, 0, pw, ph, 10); c.fill();
        c.shadowBlur = 0; c.shadowOffsetY = 0;
        c.fillStyle = on ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.9)'; c.fillRect(0, ph / 2 - 1.5, pw, 3);
        c.strokeStyle = on ? GOLD : 'rgba(255,255,255,0.1)'; c.lineWidth = 2; rr(c, 1, 1, pw - 2, ph - 2, 10); c.stroke();
        c.font = font(FLAPW, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        c.fillStyle = on ? INK : past ? BONE : 'rgba(244,237,224,0.42)';
        c.fillText(ch.texts[i]!, pw / 2, ph / 2 + size * 0.35);
        c.restore();
      });
    }
  }
  override post(f: Frame): PostOverrides {
    return { bloom: 0.35, bloomThreshold: 0.75, vignette: 0.4, grain: 0.04, halation: 0.18, ca: 0.5, ...this.postX(f) };
  }
  postX(_f: Frame): PostOverrides { return {}; }
}
