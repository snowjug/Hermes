// Drawing primitives of the broadsheet look (Canvas2D only; every texture is baked once and cached, nothing here keeps state between frames):
// newsprint paper, layered shadows, torn clippings and tape, rubber stamps that slam, a felt marker that rings and strikes, linotype-style typed lines.
import { layout } from '@engine/type';
import { INK, CREAM, GRAPH, ASH, RED, clamp, ease, hash, lerp, TAU, mulberry32, noise1, font, measure, ob, rgb, type Ctx } from '@ep/look';

export type Pt = [number, number];

// ------------------------------------------------------------------ baked canvases
const CACHE = new Map<string, HTMLCanvasElement>();
export function canvas(w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w); cv.height = Math.round(h);
  return cv;
}
export function ctx2(cv: HTMLCanvasElement): Ctx { return cv.getContext('2d', { willReadFrequently: true })!; }
function cached(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let v = CACHE.get(key);
  if (!v) { v = make(); CACHE.set(key, v); }
  return v;
}
const hex3 = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

/** newsprint: the base colour, fine grain, long fibres, slow blotches and a faint vignette, baked once per (colour, size) */
export function paperTex(w: number, h: number, base: string, seed = 1, dark = false): HTMLCanvasElement {
  return cached(`paper|${w}|${h}|${base}|${seed}`, () => {
    const cv = canvas(w, h), c = ctx2(cv);
    const [r0, g0, b0] = hex3(base);
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    const rnd = mulberry32(seed * 7919 + 13);
    // low-frequency blotches (drawn small, scaled up smooth)
    const sw = Math.ceil(w / 12), sh = Math.ceil(h / 12), sm = canvas(sw, sh), sc = ctx2(sm);
    const im = sc.createImageData(sw, sh);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const n = noise1(x * 0.11 + y * 0.07, seed) * 0.5 + noise1(y * 0.13 - x * 0.05, seed + 9) * 0.5;
      const v = dark ? 128 + n * 26 : 128 + n * 34;
      const o = (y * sw + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255;
    }
    sc.putImageData(im, 0, 0);
    c.save(); c.globalCompositeOperation = dark ? 'screen' : 'multiply'; c.globalAlpha = dark ? 0.10 : 0.16; c.imageSmoothingEnabled = true;
    c.drawImage(sm, 0, 0, w, h); c.restore();
    // grain
    const id = c.getImageData(0, 0, w, h), d = id.data, amp = dark ? 7 : 9;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * amp + (rnd() - 0.5) * amp * 0.6;
      d[i] = clamp(d[i]! + n, 0, 255); d[i + 1] = clamp(d[i + 1]! + n, 0, 255); d[i + 2] = clamp(d[i + 2]! + n * 0.9, 0, 255);
    }
    c.putImageData(id, 0, 0);
    // fibres
    c.lineCap = 'round';
    for (let i = 0; i < Math.round((w * h) / 1800); i++) {
      const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, L = 6 + rnd() * 26;
      c.strokeStyle = dark ? `rgba(255,248,230,${0.025 + rnd() * 0.03})` : `rgba(${Math.round(r0 * 0.55)},${Math.round(g0 * 0.5)},${Math.round(b0 * 0.45)},${0.04 + rnd() * 0.05})`;
      c.lineWidth = 0.6 + rnd() * 0.8;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + 0.5) * L * 0.5, y + Math.sin(a + 0.5) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
    }
    // a faint vignette so the page is a little deeper at its edges
    const g = c.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.3, w / 2, h * 0.46, Math.max(w, h) * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, dark ? 'rgba(0,0,0,0.38)' : 'rgba(60,40,10,0.20)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    return cv;
  });
}

/** a tile of halftone dots (radius from a gradient), for the shaded edges of a page and the flood rims; baked per key */
export function halftoneTile(key: string, w: number, h: number, pitch: number, rad: (x: number, y: number) => number, col: string, angle = 0.5): HTMLCanvasElement {
  return cached(`ht|${key}|${w}|${h}|${pitch}|${col}`, () => {
    const cv = canvas(w, h), c = ctx2(cv);
    c.fillStyle = col;
    const ca = Math.cos(angle), sa = Math.sin(angle), n = Math.ceil(Math.hypot(w, h) / pitch);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = w / 2 + (i * ca - j * sa) * pitch, y = h / 2 + (i * sa + j * ca) * pitch;
      if (x < -pitch || x > w + pitch || y < -pitch || y > h + pitch) continue;
      const r = rad(x, y) * pitch * 0.62;
      if (r < 0.35) continue;
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    return cv;
  });
}

// ------------------------------------------------------------------ text
const LAY = new Map<string, ReturnType<typeof layout>>();
export function lay(text: string, fam: string, size: number, tracking = 0) {
  const k = `${fam}|${size}|${tracking}|${text}`;
  let v = LAY.get(k);
  if (!v) { v = layout(text, fam, size, tracking); LAY.set(k, v); }
  return v;
}
const CAPH = new Map<string, number>();
/** cap height of a face at a size (px) */
export function capH(fam: string, size: number) {
  const k = `${fam}|${size}`;
  let v = CAPH.get(k);
  if (v === undefined) {
    const c = ctx2(canvas(8, 8)); c.font = font(fam, size);
    v = c.measureText('H').actualBoundingBoxAscent || size * 0.7;
    CAPH.set(k, v);
  }
  return v;
}
/** the largest size (<= max) at which `s` is at most `w` wide */
export function fitW(s: string, fam: string, w: number, max = 400, tracking = 0) {
  const m = measure(s, fam, 100, tracking);
  return Math.min(max, (100 * w) / Math.max(1, m));
}

/** plain text with a little ink spread (a thin stroke in the same colour) */
export function ink(c: Ctx, s: string, x: number, y: number, size: number, fam: string, col: string, o: { align?: CanvasTextAlign; track?: number; bleed?: number; a?: number } = {}) {
  c.save();
  c.font = font(fam, size); c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic';
  c.letterSpacing = `${o.track ?? 0}px`;
  if (o.a !== undefined) c.globalAlpha *= o.a;
  c.fillStyle = col; c.fillText(s, x, y);
  const b = o.bleed ?? 0;
  if (b > 0) { c.lineWidth = b; c.lineJoin = 'round'; c.strokeStyle = col; c.strokeText(s, x, y); }
  c.restore();
}

export interface TypeOpts { track?: number; align?: 'left' | 'center' | 'right'; caret?: string | null; caretUntil?: number; bleed?: number; seed?: number; slug?: string | null; pop?: number; colorOf?: (i: number, ch: string) => string; alpha?: number; caretSteady?: boolean; until?: number[] }
/**
 * One typed line, per letter (linotype / typewriter strike): a letter lands over `pop` s with a scale overshoot, a drop from above, a small tilt, a thin
 * "slug" impression beside it and an ink spread; a blinking block follows the last letter. `times[i]` = the instant character i is struck (spaces too).
 * (x, y) = left (or centre / right) of the full line and its baseline. Returns how many characters are struck and the line's left edge.
 */
export function typedLine(c: Ctx, text: string, x: number, y: number, size: number, fam: string, col: string, times: number[], t: number, o: TypeOpts = {}) {
  const L = lay(text, fam, size, o.track ?? 0);
  const x0 = o.align === 'center' ? x - L.width / 2 : o.align === 'right' ? x - L.width : x;
  const ch = capH(fam, size), pop = o.pop ?? 0.11;
  let n = 0, tLast = -1e9, nVis = 0;
  c.save();
  c.font = font(fam, size); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  for (let i = 0; i < L.glyphs.length; i++) {
    const g = L.glyphs[i]!, ti = times[i] ?? 1e9, age = t - ti;
    if (age < 0) continue;
    n = i + 1; if (g.ch !== ' ') tLast = ti;
    if (!o.until || t < (o.until[i] ?? 1e9)) nVis = i + 1;            // the caret follows the last letter that is still there (a backspace pulls it back)
    if (g.ch === ' ') continue;
    const k = clamp(age / pop), e = ease.outBack(k, 2.2);
    const sc = lerp(1.38, 1, e), tilt = (hash(i, o.seed ?? 3) - 0.5) * 0.08 * (1 - k), drop = -(1 - ease.outCubic(k)) * size * 0.07;
    const gone = o.until ? clamp((t - (o.until[i] ?? 1e9)) / 0.05) : 0;           // erased (backspace) from until[i]
    if (gone >= 1) continue;
    const a = clamp(age / 0.03) * (o.alpha ?? 1) * (1 - gone), col2 = o.colorOf ? o.colorOf(i, g.ch) : col;
    c.save();
    c.translate(x0 + g.x + g.w / 2, y - ch / 2 + drop); c.rotate(tilt); c.scale(sc, sc);
    if (o.slug !== null) { c.globalAlpha = 0.17 * a; c.fillStyle = o.slug ?? col2; c.fillText(g.ch, -g.w / 2 + size * 0.025, ch / 2 + size * 0.02); }
    c.globalAlpha = a; c.fillStyle = col2; c.fillText(g.ch, -g.w / 2, ch / 2);
    const b = o.bleed ?? size * 0.006;
    if (b > 0) { c.lineWidth = b; c.lineJoin = 'round'; c.strokeStyle = col2; c.strokeText(g.ch, -g.w / 2, ch / 2); }
    c.restore();
  }
  if (o.caret) {
    const live = n < L.glyphs.length || t < (o.caretUntil ?? tLast + 0.9);
    if (live && (o.caretSteady || (n < L.glyphs.length ? Math.floor(t * 3.2) % 2 === 0 || t - tLast < 0.16 : Math.floor(t * 3.2) % 2 === 0))) {
      const cx = nVis === 0 ? x0 : x0 + (L.glyphs[nVis - 1]!.x + L.glyphs[nVis - 1]!.w) + (o.track ?? 0);
      c.fillStyle = o.caret; c.fillRect(cx + size * 0.04, y - ch, size * 0.2, ch * 1.02);
    }
  }
  c.restore();
  return { n, x0, width: L.width };
}

/** evenly spread strike times of a line: character i of `text` between t0 and t1 (spaces share the next letter's instant) */
export function strikeTimes(text: string, t0: number, t1: number): number[] {
  const out: number[] = [], idx: number[] = [];
  for (let i = 0; i < text.length; i++) if (text[i] !== ' ') idx.push(i);
  const m = Math.max(1, idx.length - 1);
  let k = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ') { out.push(t0 + ((t1 - t0) * Math.min(k, m)) / m - 0.001); continue; }
    out.push(t0 + ((t1 - t0) * k) / m); k++;
  }
  return out;
}

// ------------------------------------------------------------------ shapes, shadows, clippings
export function rrPath(c: Ctx, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }
export function polyPath(c: Ctx, pts: Pt[]) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); }

/** a soft layered shadow of any path: `path(c)` builds the shape; the shape is filled and stroked wider in N steps (no shadowBlur) */
export function shadow(c: Ctx, path: (c: Ctx) => void, dx: number, dy: number, spread: number, alpha: number, steps = 6, col = '20,12,4') {
  c.save();
  c.lineJoin = 'round';
  for (let i = 0; i < steps; i++) {
    const u = (i + 1) / steps, k = 1 - u * 0.78;
    c.save();
    c.translate(dx * (0.35 + 0.65 * u), dy * (0.35 + 0.65 * u));
    c.globalAlpha = alpha * (1 / steps) * (0.55 + 0.9 * k);
    c.fillStyle = c.strokeStyle = `rgb(${col})`;
    c.lineWidth = spread * u * 2;
    path(c); c.fill(); if (spread > 0) c.stroke();
    c.restore();
  }
  c.restore();
}

/** a torn-paper outline of a rectangle (clockwise), edge points jittered by hash(seed) */
export function deckle(x: number, y: number, w: number, h: number, seed: number, amp = 4, step = 13): Pt[] {
  const pts: Pt[] = [];
  const side = (ax: number, ay: number, bx: number, by: number, s: number) => {
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(L / step)), nx = -(by - ay) / L, ny = (bx - ax) / L;
    for (let i = 0; i < n; i++) {
      const u = i / n, j = (hash(i, s, seed) - 0.5) * 2 * amp + (hash(i, s + 5, seed) - 0.5) * amp * 0.8;
      pts.push([ax + (bx - ax) * u + nx * j, ay + (by - ay) * u + ny * j]);
    }
  };
  side(x, y, x + w, y, 1); side(x + w, y, x + w, y + h, 2); side(x + w, y + h, x, y + h, 3); side(x, y + h, x, y, 4);
  return pts;
}

/** a jagged tear line from (x0, y0) to (x1, y1): small steps with sideways noise, so two pieces cut along it fit together */
export function tearLine(x0: number, y0: number, x1: number, y1: number, seed: number, amp = 14, step = 26): Pt[] {
  const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(4, Math.round(L / step)), nx = -(y1 - y0) / L, ny = (x1 - x0) / L, out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, j = i === 0 || i === n ? 0 : (hash(i, seed) - 0.5) * 2 * amp + (i % 2 ? amp * 0.35 : -amp * 0.35);
    out.push([x0 + (x1 - x0) * u + nx * j, y0 + (y1 - y0) * u + ny * j]);
  }
  return out;
}

/** a strip of translucent tape centred on (x, y) */
export function tape(c: Ctx, x: number, y: number, w: number, h: number, rot: number, a = 0.8) {
  c.save();
  c.translate(x, y); c.rotate(rot);
  c.globalAlpha = a;
  c.fillStyle = 'rgba(226,214,160,0.86)';
  c.beginPath();
  const z = 5;
  c.moveTo(-w / 2, -h / 2);
  for (let i = 0; i <= 4; i++) c.lineTo(-w / 2 + (i % 2 ? z : 0), -h / 2 + (h * i) / 4);
  c.lineTo(w / 2, h / 2);
  for (let i = 4; i >= 0; i--) c.lineTo(w / 2 - (i % 2 ? z : 0), -h / 2 + (h * i) / 4);
  c.closePath(); c.fill();
  c.globalAlpha = a * 0.45; c.fillStyle = 'rgba(255,252,232,0.8)'; c.fillRect(-w / 2 + 8, -h / 2 + 4, w - 16, 5);
  c.restore();
}

/** grey bars that stand for columns of body text (decoration: no letters) */
export function greek(c: Ctx, x: number, y: number, w: number, rows: number, col: string, seed = 1, h = 9, gap = 13, a = 0.5) {
  c.save(); c.fillStyle = col; c.globalAlpha *= a;
  for (let i = 0; i < rows; i++) {
    const L = i === rows - 1 ? w * (0.35 + 0.4 * hash(i, seed)) : w * (0.9 + 0.1 * hash(i, seed + 3));
    c.fillRect(x, y + i * (h + gap), L, h);
  }
  c.restore();
}

export function hrule(c: Ctx, x0: number, x1: number, y: number, lw: number, col: string) { c.fillStyle = col; c.fillRect(x0, y - lw / 2, x1 - x0, lw); }

// ------------------------------------------------------------------ rubber stamps
/** an ink-stamp sprite: `draw` paints the design in ink on a transparent w x h canvas; speckles and starved streaks are eroded out of it */
export function stampSprite(key: string, w: number, h: number, draw: (c: Ctx) => void, seed = 5): HTMLCanvasElement {
  return cached(`stamp|${key}|${w}|${h}`, () => {
    const cv = canvas(w, h), c = ctx2(cv);
    draw(c);
    const rnd = mulberry32(seed * 313 + 7);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < (w * h) / 85; i++) { c.globalAlpha = 0.45 + rnd() * 0.55; c.beginPath(); c.arc(rnd() * w, rnd() * h, 0.5 + rnd() * rnd() * 2.4, 0, TAU); c.fill(); }
    for (let i = 0; i < 16; i++) { c.globalAlpha = 0.12 + rnd() * 0.22; c.fillRect(rnd() * w, rnd() * h, 10 + rnd() * 60, 1 + rnd() * 2.2); }
    for (let i = 0; i < 5; i++) { c.globalAlpha = 0.5; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 4 + rnd() * 12, 2 + rnd() * 5, rnd() * 3, 0, TAU); c.fill(); }
    return cv;
  });
}

/** the slam of a stamp: scale from `from` to 1 over `dur`, a short bounce; returns the draw state (scale, 0..1 impact flash, 0..1 shadow lift) */
export function slam(t: number, t0: number, from = 2.3, dur = 0.11) {
  const age = t - t0;
  if (age < 0) return { on: false, s: 1, lift: 0, hit: 0, age };
  const k = clamp(age / dur);
  const fall = lerp(from, 1, ease.inCubic(k));
  const bounce = age > dur ? 1 + 0.055 * Math.exp(-(age - dur) * 14) * Math.cos((age - dur) * 38) : 1;
  return { on: true, s: fall * bounce, lift: 1 - ease.inQuad(k), hit: age > dur ? Math.exp(-(age - dur) * 9) : 0, age };
}

/** a ring of ink dots that flies outward from a stamp's impact (halftone splash) */
export function splash(c: Ctx, x: number, y: number, age: number, col: string, n = 22, R = 190, seed = 2) {
  if (age < 0 || age > 0.55) return;
  const k = ease.outCubic(clamp(age / 0.5));
  c.save(); c.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = hash(i, seed) * TAU, r = R * (0.45 + 0.65 * hash(i, seed + 1)) * k, s = (1 - k) * (3 + 7 * hash(i, seed + 2));
    c.globalAlpha = 0.9 * (1 - k);
    c.beginPath(); c.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, s, 0, TAU); c.fill();
  }
  c.restore();
}


const SIL = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** the black silhouette of a sprite (for its shadow), baked once */
export function silhouette(spr: HTMLCanvasElement): HTMLCanvasElement {
  let v = SIL.get(spr);
  if (!v) {
    v = canvas(spr.width, spr.height);
    const c = ctx2(v);
    c.drawImage(spr, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#140c04'; c.fillRect(0, 0, v.width, v.height);
    SIL.set(spr, v);
  }
  return v;
}
/** draw a sprite centred on (cx, cy), rotated and scaled; `lift` 0..1 adds a shadow that sits further away while the stamp is still in the air */
export function putSprite(c: Ctx, spr: HTMLCanvasElement, cx: number, cy: number, rot: number, s: number, a = 1, lift = 0, shadowA = 0.28) {
  if (a <= 0) return;
  c.save();
  c.translate(cx, cy); c.rotate(rot); c.scale(s, s);
  if (shadowA > 0) { c.globalAlpha = a * shadowA * (0.5 + 0.5 * (1 - lift * 0.4)); c.drawImage(silhouette(spr), -spr.width / 2 + 5 + 26 * lift, -spr.height / 2 + 7 + 38 * lift); }
  c.globalAlpha = a; c.drawImage(spr, -spr.width / 2, -spr.height / 2);
  c.restore();
}

// ------------------------------------------------------------------ the felt marker
export function polylen(pts: Pt[]) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]); return L; }
/** a hand-drawn ring around an ellipse (about 1.1 turns, a spiral that overshoots its start, wobbling radius) */
export function ringPts(cx: number, cy: number, rx: number, ry: number, seed = 1, a0 = -2.2, turns = 1.12): Pt[] {
  const out: Pt[] = [], n = 90;
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = a0 + u * TAU * turns, w = 1 + 0.035 * Math.sin(u * 17 + seed) + 0.03 * noise1(u * 6, seed) + 0.05 * u;
    out.push([cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w * (1 + 0.02 * Math.sin(u * 9))]);
  }
  return out;
}
/** a scribbled strike: `passes` zig-zags along a line */
export function strikePts(x0: number, y0: number, x1: number, y1: number, passes = 2, seed = 1): Pt[] {
  const out: Pt[] = [], L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
  const per = 14;
  for (let p = 0; p < passes; p++) {
    for (let i = 0; i <= per; i++) {
      const u = i / per, uu = p % 2 ? 1 - u : u, j = (hash(i, p, seed) - 0.5) * 10 + (p ? 9 : -4);
      out.push([x0 + (x1 - x0) * uu + nx * j, y0 + (y1 - y0) * uu + ny * j]);
    }
  }
  return out;
}
/** draw the first `p` (0..1) of a polyline as a felt-marker stroke; returns the pen tip */
export function pen(c: Ctx, pts: Pt[], p: number, w: number, col: string, a = 0.92): Pt | null {
  if (p <= 0) return null;
  const total = polylen(pts), goal = total * clamp(p);
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  const trace = () => {
    c.beginPath(); c.moveTo(pts[0]![0], pts[0]![1]);
    let acc = 0, tip: Pt = pts[0]!;
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
      if (acc + d >= goal) { const u = (goal - acc) / Math.max(1e-6, d); tip = [lerp(pts[i - 1]![0], pts[i]![0], u), lerp(pts[i - 1]![1], pts[i]![1], u)]; c.lineTo(tip[0], tip[1]); return tip; }
      c.lineTo(pts[i]![0], pts[i]![1]); acc += d; tip = pts[i]!;
    }
    return tip;
  };
  c.strokeStyle = col; c.globalAlpha = a * 0.55; c.lineWidth = w * 1.18; trace(); c.stroke();
  c.globalAlpha = a; c.lineWidth = w * 0.82;
  const tip = trace(); c.stroke();
  c.globalAlpha = a * 0.5; c.lineWidth = w * 0.3; c.strokeStyle = 'rgba(255,255,255,0.35)'; trace(); c.stroke();
  c.restore();
  return tip;
}

// ------------------------------------------------------------------ small parts
/** a pill label (ink on a highlighter, a chip) centred on (cx, cy), returns its width */
export function chip(c: Ctx, s: string, cx: number, cy: number, size: number, fam: string, o: { fg?: string; bg?: string; line?: string; padX?: number; track?: number; rot?: number; r?: number; a?: number; sc?: number } = {}) {
  const track = o.track ?? size * 0.06, w = measure(s, fam, size, track) + 2 * (o.padX ?? size * 0.55), h = size * 1.62;
  c.save();
  c.translate(cx, cy); if (o.rot) c.rotate(o.rot); if (o.sc !== undefined) c.scale(o.sc, o.sc);
  if (o.a !== undefined) c.globalAlpha *= o.a;
  rrPath(c, -w / 2, -h / 2, w, h, o.r ?? h * 0.18);
  if (o.bg) { c.fillStyle = o.bg; c.fill(); }
  if (o.line) { c.lineWidth = 2.5; c.strokeStyle = o.line; c.stroke(); }
  ink(c, s, 0, capH(fam, size) / 2, size, fam, o.fg ?? INK, { align: 'center', track });
  c.restore();
  return w;
}

/** a rounded star burst (a sticker) centred at (x, y) */
export function burst(c: Ctx, x: number, y: number, r: number, spikes: number, col: string, seed = 1) {
  c.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * TAU, rr = i % 2 ? r * 0.8 : r * (0.97 + 0.06 * hash(i, seed));
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath(); c.fillStyle = col; c.fill();
}

export { INK, CREAM, GRAPH, ASH, RED, ob, rgb };
