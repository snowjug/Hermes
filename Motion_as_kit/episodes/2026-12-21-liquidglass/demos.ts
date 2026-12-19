// demos.ts: the glass demos of the video (recreated from the Liquid Glass UI docs; every one is tagged ILLUSTRATION on screen).
import { font, measure, F } from '@engine/type';
import { hexToLinear, keys, hash, type Key } from '@engine/util';
import { pointer } from '@kit/_ui';
import { spring, sstep, mixN, type GlassShape } from './glass';
import { DW, DH, type Backdrop, type Demo } from './demo';

export const INK = '#0F0A18', INK2 = '#1B1328', GRAPH = '#4B3B6B', ASH = '#B8A9D9', BONE = '#FBF4E6', PINK = '#FF4FA3', GOLD = '#FFC857', TEAL = '#3FE0D0', BLOOD = '#C2185B', VIOLET = '#7B61FF', BLUE = '#2F7CF6';
export const L = (hex: string): [number, number, number] => hexToLinear(hex);
export const DISP = F.archivo(125, 900), DISPN = F.archivo(100, 800), SANS = F.archivo(100, 700), SANSM = F.archivo(100, 500), MONO = F.mono(500), MONOB = F.mono(600);
const easeIO = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/** the plum table's colour blobs, drifting slowly */
export function blobs(t: number, k = 1): Backdrop['blobs'] {
  return [
    { x: 1420 + 90 * Math.sin(t * 0.31), y: 300 + 60 * Math.cos(t * 0.27), r: 560, col: PINK, k: 0.62 * k },
    { x: 380 + 80 * Math.cos(t * 0.23), y: 820 + 50 * Math.sin(t * 0.35), r: 520, col: GOLD, k: 0.5 * k },
    { x: 1000 + 120 * Math.sin(t * 0.19 + 1), y: 1020 + 40 * Math.cos(t * 0.3), r: 480, col: TEAL, k: 0.42 * k },
    { x: 560 + 60 * Math.sin(t * 0.41), y: 180, r: 420, col: VIOLET, k: 0.38 * k },
    { x: 1750, y: 900 + 50 * Math.sin(t * 0.33), r: 360, col: BLOOD, k: 0.38 * k },
  ];
}

/** a thin grid, fading out toward the edges */
export function grid(c: CanvasRenderingContext2D, cx: number, cy: number, step: number, rx: number, ry: number, a: number) {
  c.save();
  c.lineWidth = 1.5;
  for (let x = cx - Math.ceil(rx / step) * step; x <= cx + rx; x += step) {
    const g = c.createLinearGradient(0, cy - ry, 0, cy + ry);
    g.addColorStop(0, 'rgba(251,244,230,0)'); g.addColorStop(0.5, `rgba(251,244,230,${a * Math.max(0, 1 - Math.abs(x - cx) / rx)})`); g.addColorStop(1, 'rgba(251,244,230,0)');
    c.strokeStyle = g; c.beginPath(); c.moveTo(x + 0.5, cy - ry); c.lineTo(x + 0.5, cy + ry); c.stroke();
  }
  for (let y = cy - Math.ceil(ry / step) * step; y <= cy + ry; y += step) {
    const g = c.createLinearGradient(cx - rx, 0, cx + rx, 0);
    g.addColorStop(0, 'rgba(251,244,230,0)'); g.addColorStop(0.5, `rgba(251,244,230,${a * Math.max(0, 1 - Math.abs(y - cy) / ry)})`); g.addColorStop(1, 'rgba(251,244,230,0)');
    c.strokeStyle = g; c.beginPath(); c.moveTo(cx - rx, y + 0.5); c.lineTo(cx + rx, y + 0.5); c.stroke();
  }
  c.restore();
}

/** a giant word fitted to a width, centred; returns its box */
export function giant(c: CanvasRenderingContext2D, s: string, cx: number, baseline: number, width: number, fill: string, fam = DISP) {
  const w0 = measure(s, fam, 400);
  const size = 400 * width / w0;
  c.font = font(fam, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = fill;
  c.fillText(s, cx, baseline);
  c.textAlign = 'left';
  return { size, x0: cx - width / 2, x1: cx + width / 2, top: baseline - size * 0.72, bottom: baseline };
}

/** like giant(), but the letters rise in one after the other (out-back), each starting a little low, small and faint; solid fill (no gradient: a gradient would follow each letter's transform) */
export function giantIn(c: CanvasRenderingContext2D, s: string, cx: number, baseline: number, width: number, fill: string, age: number, fam = DISP, per = 0.07, dur = 0.38) {
  const w0 = measure(s, fam, 400), size = 400 * width / w0, x0 = cx - width / 2;
  c.font = font(fam, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = fill;
  for (let i = 0; i < s.length; i++) {
    const k = Math.min(1, Math.max(0, (age - i * per) / dur)), u = k - 1, e = 1 + 2.5 * u * u * u + 1.5 * u * u; // outBack, overshoot 1.5
    const ch = s[i]!, wi = measure(ch, fam, size), px = x0 + measure(s.slice(0, i + 1), fam, size) - wi; // same layout as the whole word, kerning included
    c.save(); c.globalAlpha *= 0.3 + 0.7 * Math.min(1, k * 1.5);
    c.translate(px + wi / 2, baseline + (1 - e) * 0.3 * size); c.scale(0.92 + 0.08 * e, 0.92 + 0.08 * e);
    c.fillText(ch, -wi / 2, 0); c.restore();
  }
  c.textAlign = 'left';
}

/** soft out-of-focus motes in three layers that drift at different speeds (the near ones bigger and faster): depth in front of the word and the glass, in the colours of the table's dust */
function motes(c: CanvasRenderingContext2D, tt: number, k: number) {
  if (k <= 0.01) return;
  const cols = ['255,79,163', '255,200,87', '63,224,208'];
  c.save();
  for (let i = 0; i < 28; i++) {
    const layer = i % 3, sp = [16, 28, 44][layer]!, r = [7 + 5 * hash(i, 3), 12 + 6 * hash(i, 3), 18 + 8 * hash(i, 3)][layer]!;
    const x = ((hash(i, 1) * 2100 - sp * 0.5 * tt) % 2100 + 2100) % 2100 - 90, y = ((hash(i, 2) * 1260 - sp * tt) % 1260 + 1260) % 1260 - 90;
    const a = (0.08 + 0.14 * hash(i, 4)) * k * (0.65 + 0.35 * Math.sin(tt * (0.8 + hash(i, 5)) + i)), col = cols[i % 3]!;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.6, `rgba(${col},${a * 0.6})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

// ------------------------------------------------------------------ the hook: a glass button that turns into a lens
export class HookDemo implements Demo {
  /** the pill rests here; the pointer arrives and presses it; then it turns into a big lens that drifts over the giant word */
  static PILL = { x: 960, y: 612, w: 600, h: 156 };
  tPress = 1.0;
  path: Key[][] = [];
  /** `tease`: a MERGE demo (blue pill + arrow droplet) that takes over from the lens at tTease and melts at the end of the hook ("... one has an arrow that melts") */
  constructor(public t0 = 0, public tease: Demo | null = null, public tTease = 4.1, public tFree = 2.36) {}
  /** lens centre over time: the pill rests low, then the lens goes along the import line and up over the giant word */
  centre(t: number): [number, number] {
    const P = HookDemo.PILL;
    const x = keys(t - this.t0, [[0, P.x], [1.35, P.x], [2.3, 700], [3.2, 1200], [3.9, 1130], [9, 1130]]);
    const y = keys(t - this.t0, [[0, P.y], [1.35, P.y], [2.3, 470], [3.2, 470], [3.9, 440], [9, 440]]);
    return [x, y];
  }
  backdrop(t: number): Backdrop { return { base: INK, base2: INK2, blobs: blobs(t), vignette: 0.5 }; }
  paintUnder(c: CanvasRenderingContext2D, t: number) {
    const tt = t - this.t0, ta = sstep(this.tTease, this.tTease + 0.5, tt);
    grid(c, 960 + ((tt * 10) % 60), 540, 60, 900, 520, 0.12);
    // a finer, brighter grid that follows the glass: wherever the lens is, you see the page bend
    const [gx, gy] = this.centre(t);
    grid(c, gx, gy, 36, 380, 250, 0.4 * (1 - ta));
    // the giant word; a glint crosses it while the voice says "buttons that bend light"
    const u = clamp01((tt - 0.25) / 1.1), bx = 180 - 300 + (1560 + 600) * u, wa = 0.96 - 0.62 * ta;
    const gl = c.createLinearGradient(bx - 170, 0, bx + 170, 0);
    gl.addColorStop(0, `rgba(251,244,230,${wa})`); gl.addColorStop(0.5, `rgba(255,255,255,${wa})`); gl.addColorStop(1, `rgba(251,244,230,${wa})`);
    if (tt < 0.52) giantIn(c, 'GLASS', 960, 600, 1560, `rgba(251,244,230,${wa})`, tt + 0.15);
    else giant(c, 'GLASS', 960, 600, 1560, gl as unknown as string);
    // the import line from the README, typed in as the voice says "React components"
    const code = "import { GlassButton } from '@/components/liquid-glass'", k = clamp01((tt - 2.55) / 0.75);
    if (k > 0 && ta < 0.99) {
      c.font = font(MONOB, 42); c.textBaseline = 'alphabetic';
      const w = measure(code, MONOB, 42), x0 = 960 - w / 2;
      c.save(); c.globalAlpha = 1 - ta; c.beginPath(); c.rect(x0 - 4, 700, w * k + 8, 140); c.clip();
      c.shadowColor = 'rgba(15,10,24,0.55)'; c.shadowBlur = 14;
      c.fillStyle = 'rgba(251,244,230,0.95)'; c.fillText(code, x0, 786); c.restore();
      if (k < 1 || Math.floor(tt * 3) % 2 === 0) { c.save(); c.globalAlpha = 1 - ta; c.fillStyle = GOLD; c.fillRect(x0 + w * k + 4, 750, 20, 46); c.restore(); }
    }
  }
  pointerAt(t: number): [number, number] {
    const P = HookDemo.PILL, tt = t - this.t0;
    return [keys(tt, [[0, 2050], [0.55, P.x + 90], [1.5, P.x + 90], [2.2, P.x + 330]]), keys(tt, [[0, 1150], [0.55, P.y + 40], [1.5, P.y + 40], [2.2, P.y + 120]])];
  }
  shapes(t: number): GlassShape[] {
    const P = HookDemo.PILL, tt = t - this.t0;
    const hov = spring(tt, 0.5, 3.0, 0.5);
    const down = sstep(this.tPress - 0.06, this.tPress + 0.04, tt) * (1 - sstep(this.tPress + 0.12, this.tPress + 0.3, tt));
    const bump = spring(tt, this.tPress + 0.14, 3.4, 0.38);
    const sc = 1 + 0.05 * hov - 0.07 * down + 0.05 * bump;
    const m = easeIO(sstep(1.35, 2.3, tt));
    const [mx, my] = this.centre(t);
    const w = mixN(P.w * sc, 400, m), h = mixN(P.h * sc, 400, m);
    const breathe = 1 + 0.012 * Math.sin(tt * 2.4);
    const la = 1 - sstep(this.tTease, this.tTease + 0.4, tt);
    const out: GlassShape[] = [];
    if (la > 0.002) out.push({
      x: mx, y: my, w: w * breathe, h: h * breathe, alpha: la,
      bezel: mixN(64, 96, m), thick: mixN(104, 190, m), mag: mixN(1.32 + 0.1 * hov + 0.1 * bump, 1.3, m), disp: mixN(0.1, 0.12, m),
      spec: 1.0, fres: 0.28, mirror: 0.5, shadow: 0.35, glow: down * 0.12, glowCol: [1, 0.9, 1],
    });
    const ta = sstep(this.tTease + 0.05, this.tTease + 0.5, tt);
    if (this.tease && ta > 0.002) for (const s of this.tease.shapes(tt)) out.push({ ...s, alpha: (s.alpha ?? 1) * ta });
    return out;
  }
  paintOver(c: CanvasRenderingContext2D, t: number) {
    const P = HookDemo.PILL, tt = t - this.t0;
    motes(c, tt, 1 - sstep(5.6, 6.3, tt));
    const a = 1 - sstep(1.3, 1.75, tt);
    if (a > 0.01) {
      const hov = spring(tt, 0.5, 3.0, 0.5);
      const down = sstep(this.tPress - 0.06, this.tPress + 0.04, tt) * (1 - sstep(this.tPress + 0.12, this.tPress + 0.3, tt));
      const bump = spring(tt, this.tPress + 0.14, 3.4, 0.38);
      const sc = 1 + 0.05 * hov - 0.07 * down + 0.05 * bump;
      const [lx, ly] = this.centre(t);
      c.save(); c.globalAlpha = a; c.translate(lx, ly); c.scale(sc, sc);
      c.font = font(SANS, 52); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = 'rgba(15,10,24,0.9)';
      c.shadowColor = 'rgba(251,244,230,0.4)'; c.shadowBlur = 10;
      c.fillText('Get started', 0, 18);
      c.restore();
    }
    const [px, py] = this.pointerAt(t);
    const pa = 1 - sstep(2.2, 2.7, tt);
    if (pa > 0.01) { c.save(); c.globalAlpha = pa; pointer(c, px, py, 1.5, '#FFFFFF', '#1B1328', sstep(this.tPress - 0.06, this.tPress + 0.04, tt) * (1 - sstep(this.tPress + 0.12, this.tPress + 0.3, tt))); c.restore(); }
    const ta = sstep(this.tTease + 0.05, this.tTease + 0.5, tt);
    if (this.tease?.paintOver && ta > 0.01) { c.save(); c.globalAlpha = ta; this.tease.paintOver(c, tt); c.restore(); }
    // a FREE chip pops in on the word "free" (the thumbnail's own chip), and leaves before the pull-back
    const fa = clamp01((tt - this.tFree) / 0.1) * (1 - sstep(5.6, 5.95, tt));
    if (fa > 0.01) {
      const sp = spring(tt, this.tFree, 3.2, 0.5), sc = 0.55 + 0.45 * sp;
      c.save(); c.globalAlpha = fa; c.translate(1620, 168); c.rotate(0.04); c.scale(sc, sc);
      c.shadowColor = 'rgba(15,10,24,0.45)'; c.shadowBlur = 22; c.shadowOffsetY = 8;
      c.fillStyle = GOLD; c.beginPath(); c.roundRect(-135, -56, 270, 112, 28); c.fill();
      c.shadowColor = 'transparent'; c.fillStyle = '#1B1328'; c.font = font(DISPN, 88); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('FREE', 0, 30);
      c.restore();
    }
    void DW; void DH;
  }
}

// ------------------------------------------------------------------ MERGE: GlassActionButton (the arrow is a droplet that melts into the body)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** letters of `s` that have arrived by `age` s, each rising in over 0.18 s */
export function typeIn(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fam: string, col: string, age: number, per = 0.035, align: 'left' | 'center' = 'left') {
  c.font = font(fam, size); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const w = measure(s, fam, size);
  let px = align === 'center' ? x - w / 2 : x;
  for (let i = 0; i < s.length; i++) {
    const k = clamp01((age - i * per) / 0.2);
    const adv = measure(s.slice(0, i + 1), fam, size) - measure(s.slice(0, i), fam, size);
    if (k > 0) { c.save(); c.globalAlpha *= k; c.fillStyle = col; c.fillText(s[i]!, px, y + (1 - k) * size * 0.35); c.restore(); }
    px += adv;
  }
}
export function arrowIcon(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, lw = 5) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x + r * 0.35, y - r * 0.65); c.lineTo(x + r, y); c.lineTo(x + r * 0.35, y + r * 0.65); c.stroke(); c.restore();
}
export function checkIcon(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, k: number, lw = 6) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  const a: [number, number] = [x - r, y + r * 0.05], b: [number, number] = [x - r * 0.3, y + r * 0.7], d: [number, number] = [x + r, y - r * 0.6];
  c.beginPath(); c.moveTo(a[0], a[1]);
  const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(d[0] - b[0], d[1] - b[1]), tot = (l1 + l2) * clamp01(k);
  if (tot <= l1) c.lineTo(a[0] + (b[0] - a[0]) * tot / l1, a[1] + (b[1] - a[1]) * tot / l1);
  else { c.lineTo(b[0], b[1]); const u = (tot - l1) / l2; c.lineTo(b[0] + (d[0] - b[0]) * u, b[1] + (d[1] - b[1]) * u); }
  c.stroke(); c.restore();
}
export function spinner(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, t: number, lw = 5) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  for (let i = 0; i < 10; i++) { const a = t * 7 + (i / 10) * Math.PI * 2; c.globalAlpha *= 1; c.save(); c.globalAlpha = 0.15 + 0.85 * (i / 10); c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.stroke(); c.restore(); }
  c.restore();
}

export interface ActionTimes { hover: number; press: number; merged: number; pending: number; success: number }
export class ActionDemo implements Demo {
  cx: number; cy: number; s: number; T: ActionTimes;
  /** s = scale of the docs' 48 px button (2.5 = 120 px); T = demo-local times of the beats */
  constructor(o: { cx?: number; cy?: number; s?: number; T?: Partial<ActionTimes> } = {}) {
    this.cx = o.cx ?? 960; this.cy = o.cy ?? 540; this.s = o.s ?? 2.5;
    this.T = { hover: 2.0, press: 3.05, merged: 4.25, pending: 4.45, success: 5.78, ...o.T };
  }
  backdrop(t: number): Backdrop { return { base: INK, base2: INK2, blobs: blobs(t, 0.8), vignette: 0.5 }; }
  paintUnder(c: CanvasRenderingContext2D, t: number) { grid(c, this.cx, this.cy, 60, 960, 540, 0.1); void t; }
  /** 0 = idle .. 1 = merged */
  merge(t: number) { return easeIO(sstep(this.T.press + 0.12, this.T.merged, t)); }
  geom(t: number) {
    const s = this.s, h = 48 * s, bodyW0 = 200 * s, full = 252 * s, d = h;
    const hov = spring(t, this.T.hover, 3.2, 0.55);
    const pre = sstep(this.T.press - 0.1, this.T.press + 0.12, t) * (1 - sstep(this.T.press + 0.12, this.T.press + 0.4, t));  // pulled back a little
    const m = this.merge(t);
    const gap = 8 * s * 0.2 + 5.5 * s * hov + 3.5 * s * pre;
    const left = this.cx - full / 2;
    const bodyW = mixN(bodyW0, full, m);
    const dropX = mixN(left + bodyW0 + gap + d / 2, left + full - d / 2, m);
    const swell = 1 + 0.07 * spring(t, this.T.success - 0.04, 3.6, 0.38) * sstep(this.T.success - 0.1, this.T.success, t) - 0.03 * pre;
    return { h, bodyW, left, dropX, d, m, gap, swell, full };
  }
  shapes(t: number): GlassShape[] {
    const g = this.geom(t), T = this.T;
    const done = t >= T.merged;
    const glow = 0.04 + 0.9 * sstep(T.press, T.press + 0.35, t) * (1 - sstep(T.merged + 0.1, T.pending + 0.6, t)) + 1.0 * spring(t, T.success, 3.0, 0.5) * (1 - sstep(T.success + 0.4, T.success + 1.4, t)) * 0 + 0.7 * Math.exp(-Math.max(0, t - T.success) * 2.4) * (t >= T.success ? 1 : 0);
    const common = { bezel: g.h * 0.34, thick: g.h * 0.62, mag: 1.0, disp: 0.06, tint: L('#0a6cff'), tintA: 0.97, spec: 1.0, fres: 0.2, mirror: 0.5, shadow: 0.4, glow, glowCol: L('#27E3FF') as [number, number, number] };
    const w = g.full * g.swell, h = g.h * g.swell;
    if (done) return [{ ...common, x: this.cx, y: this.cy, w, h }];
    const bx = g.left + g.bodyW / 2;
    return [{
      ...common, x: bx, y: this.cy, w: g.bodyW, h: g.h,
      drop: { x: g.dropX, y: this.cy, r: g.d / 2, k: this.s * (7 * (1 - g.m) + 14 * Math.sin(Math.PI * g.m) + 3 * sstep(this.T.press, this.T.press + 0.2, t) * (1 - g.m)) },
    }];
  }
  paintOver(c: CanvasRenderingContext2D, t: number) {
    const g = this.geom(t), T = this.T, s = this.s;
    const cx = this.cx, cy = this.cy;
    const fs = 14.5 * s;
    c.save();
    c.shadowColor = 'rgba(8,20,90,0.45)'; c.shadowBlur = 10;
    // the label: idle text, then Deploying, then Deployed (letter by letter)
    const lx = g.left + 24 * s * g.swell;
    if (t < T.pending) typeIn(c, 'Deploy to production', lx, cy + fs * 0.34, fs, SANS, '#FFFFFF', t + 3, 0.0);
    else if (t < T.success) typeIn(c, 'Deploying', lx, cy + fs * 0.34, fs, SANS, '#FFFFFF', t - T.pending, 0.04);
    else typeIn(c, 'Deployed', lx, cy + fs * 0.34, fs, SANS, '#FFFFFF', t - T.success, 0.04);
    c.restore();
    // the icon: the arrow in the droplet / at the end of the merged pill, a spinner while pending, a check when deployed
    const ix = g.m >= 1 ? cx + g.full / 2 * g.swell - g.d / 2 : g.dropX;
    c.save(); c.shadowColor = 'rgba(8,20,90,0.45)'; c.shadowBlur = 10;
    if (t < T.pending) arrowIcon(c, ix, cy, 9 * s, '#FFFFFF', 2.1 * s);
    else if (t < T.success) { spinner(c, ix, cy, 9 * s, '#FFFFFF', t, 2.1 * s); }
    else checkIcon(c, ix, cy, 9 * s, '#FFFFFF', (t - T.success) / 0.35, 2.4 * s);
    c.restore();
    // the pointer
    const P = (tt: number): [number, number] => [keys(tt, [[0, cx + 900], [T.hover - 0.7, cx + 400], [T.hover, g.dropX + 20], [T.press - 0.25, cx + 20], [T.press, cx - 80], [T.press + 0.5, cx - 80], [T.success - 0.4, cx - 40], [T.success + 1.4, cx + 600]]), keys(tt, [[0, cy + 500], [T.hover - 0.7, cy + 230], [T.hover, cy + 40], [T.press - 0.25, cy + 36], [T.press, cy + 30], [T.press + 0.5, cy + 30], [T.success + 1.4, cy + 380]])];
    const [px, py] = P(t);
    const down = sstep(T.press - 0.05, T.press + 0.02, t) * (1 - sstep(T.press + 0.1, T.press + 0.24, t));
    pointer(c, px, py, 1.5, '#FFFFFF', '#0F0A18', down);
  }
}
