// The `sticker` look: every object is a die-cut vinyl sticker (white cut edge, soft shadow, gloss) slapped onto a flat colour
// flood. Sprites are drawn once; the moving parts (screens, keys, counters) are drawn in the sticker's own coordinates.
import { font } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';

export type C = CanvasRenderingContext2D;

export const PINK = '#FF3D81', ORANGE = '#FF9F1C', LIME = '#B7F500', PLUM = '#141019', PLUM2 = '#2A2233', CREAM = '#FFF8F0',
  WHITE = '#FFFFFF', HOT = '#FF5E1F', SUN = '#FFD60A', GREY = '#4A4257', ASH = '#A79FB3', SKY = '#3CC4FF';

export const W = 1080, H = 1920;

export function rr(c: C, x: number, y: number, w: number, h: number, r: number | number[]) { c.beginPath(); c.roundRect(x, y, w, h, r); }

export function text(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic'; c.letterSpacing = `${sp}px`;
  c.fillText(s, x + (align === 'center' ? sp / 2 : 0), y);
  c.letterSpacing = '0px'; c.textAlign = 'left';
}

export function widthOf(c: C, s: string, size: number, fam: string, sp = 0) {
  c.font = font(fam, size); c.letterSpacing = `${sp}px`;
  const w = c.measureText(s).width;
  c.letterSpacing = '0px';
  return w;
}

// ------------------------------------------------------------------ sprites
export interface Sprite { cv: HTMLCanvasElement; sh: HTMLCanvasElement; ox: number; oy: number; w: number; h: number }

function canvas(w: number, h: number) {
  const cv = document.createElement('canvas'); cv.width = Math.ceil(w); cv.height = Math.ceil(h);
  return [cv, cv.getContext('2d')!] as const;
}
const PAD = 80;

function gloss(c: C, hw: number, hh: number, a: number) {
  if (a <= 0) return;
  c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(-hw, -hh, -hw * 0.2, hh * 0.25);
  g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.55, `rgba(255,255,255,${a * 0.35})`); g.addColorStop(0.551, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(-hw, -hh, 2 * hw, 2 * hh);
  c.globalCompositeOperation = 'source-over';
}

function shadowOf(hw: number, hh: number, sil: (c: C, col: string) => void, blur = 22) {
  const [sh, s] = canvas(2 * (hw + PAD), 2 * (hh + PAD));
  s.filter = `blur(${blur}px)`;
  s.translate(hw + PAD, hh + PAD);
  sil(s, '#000000');
  return sh;
}

/** hw, hh: half extents of the whole silhouette (cut edge included). `sil` paints the silhouette in one colour, `face` the art. */
export function sprite(hw: number, hh: number, sil: (c: C, col: string) => void, face: (c: C) => void, o: { gloss?: number; blur?: number } = {}): Sprite {
  const [cv, c] = canvas(2 * (hw + PAD), 2 * (hh + PAD));
  c.translate(hw + PAD, hh + PAD);
  c.save(); sil(c, WHITE); c.restore();
  c.save(); face(c); c.restore();
  gloss(c, hw, hh, o.gloss ?? 0.3);
  return { cv, sh: shadowOf(hw, hh, sil, o.blur), ox: hw + PAD, oy: hh + PAD, w: 2 * hw, h: 2 * hh };
}

/** A rounded-rectangle sticker; `face` paints inside the (w x h) face, centred on 0,0. */
export function card(w: number, h: number, r: number, face: string | ((c: C) => void), o: { border?: number; gloss?: number; blur?: number } = {}): Sprite {
  const b = o.border ?? 14;
  return sprite(w / 2 + b, h / 2 + b,
    (c, col) => { c.fillStyle = col; rr(c, -w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b, r + b); c.fill(); },
    (c) => { rr(c, -w / 2, -h / 2, w, h, r); c.clip(); if (typeof face === 'string') { c.fillStyle = face; c.fillRect(-w / 2, -h / 2, w, h); } else face(c); },
    o);
}

export interface TextLine { s: string; fam: string; size: number; col: string }

/** Die-cut lettering: one or more centred lines, each with a thick white cut edge. */
export function letters(lines: TextLine[], o: { border?: number; gap?: number; gloss?: number; edge?: string } = {}): Sprite {
  const b = o.border ?? 18, gap = o.gap ?? 14;
  const [, m] = canvas(8, 8);
  const boxes = lines.map((l) => {
    m.font = font(l.fam, l.size);
    const t = m.measureText(l.s);
    return { ...l, w: t.width, asc: t.actualBoundingBoxAscent, desc: t.actualBoundingBoxDescent };
  });
  const wid = Math.max(...boxes.map((x) => x.w));
  const hgt = boxes.reduce((a, x) => a + x.asc + x.desc, 0) + gap * (boxes.length - 1);
  let y = -hgt / 2;
  const base = boxes.map((x) => { const v = y + x.asc; y += x.asc + x.desc + gap; return v; });
  return sprite(wid / 2 + b + 4, hgt / 2 + b + 4,
    (c, col) => {
      c.lineJoin = 'round'; c.strokeStyle = col; c.fillStyle = col; c.textAlign = 'center';
      boxes.forEach((x, i) => { c.font = font(x.fam, x.size); c.lineWidth = 2 * b; c.strokeText(x.s, 0, base[i]!); c.fillText(x.s, 0, base[i]!); });
    },
    (c) => {
      c.textAlign = 'center'; c.lineJoin = 'round';
      boxes.forEach((x, i) => {
        c.font = font(x.fam, x.size);
        if (o.edge) { c.strokeStyle = o.edge; c.lineWidth = 6; c.strokeText(x.s, 0, base[i]!); }
        c.fillStyle = x.col; c.fillText(x.s, 0, base[i]!);
      });
    }, { gloss: o.gloss ?? 0.22, blur: 14 });
}

/** A word cut letter by letter, so each letter can land on its own. `bare` letters have no cut edge (they sit on a card). */
export interface WordSprites { items: { x: number; rim: HTMLCanvasElement; sh: HTMLCanvasElement; face: HTMLCanvasElement; ox: number; oy: number }[]; w: number; h: number; bare: boolean }

export function wordSprites(s: string, fam: string, size: number, col: string, o: { border?: number; edge?: string; gloss?: number; bare?: boolean } = {}): WordSprites {
  const b = o.border ?? 18;
  const [, m] = canvas(8, 8);
  m.font = font(fam, size);
  const all = m.measureText(s);
  const asc = all.actualBoundingBoxAscent, desc = all.actualBoundingBoxDescent;
  const base = (asc - desc) / 2, hh = (asc + desc) / 2 + b + 4;
  const items = [...s].flatMap((ch, i) => {
    if (ch === ' ') return [];
    const w = m.measureText(ch).width, x = m.measureText(s.slice(0, i)).width + w / 2 - all.width / 2, hw = w / 2 + b + 6;
    const draw = (c: C, fill: (c: C) => void) => { c.font = font(fam, size); c.textAlign = 'center'; c.lineJoin = 'round'; fill(c); };
    const sil = (c: C, cl: string) => draw(c, () => { c.strokeStyle = cl; c.fillStyle = cl; c.lineWidth = 2 * b; c.strokeText(ch, 0, base); c.fillText(ch, 0, base); });
    const [rim, r] = canvas(2 * (hw + PAD), 2 * (hh + PAD));
    r.translate(hw + PAD, hh + PAD); sil(r, WHITE);
    const [face, f] = canvas(2 * (hw + PAD), 2 * (hh + PAD));
    f.translate(hw + PAD, hh + PAD);
    draw(f, () => { if (o.edge) { f.strokeStyle = o.edge; f.lineWidth = 6; f.strokeText(ch, 0, base); } f.fillStyle = col; f.fillText(ch, 0, base); });
    gloss(f, hw, hh, o.gloss ?? 0.22);
    return [{ x, rim, face, sh: shadowOf(hw, hh, sil, 14), ox: hw + PAD, oy: hh + PAD }];
  });
  return { items, w: all.width + 2 * b, h: 2 * hh, bare: !!o.bare };
}

/** Each letter pops in `stagger` seconds after the one before it (outBack, rising into place). */
export function staggered(c: C, ws: WordSprites, t: number, t0: number, p: Pose, stagger = 0.03) {
  if (t < t0) return;
  const poses = ws.items.map((it, i) => {
    const k = clamp((t - t0 - i * stagger) / 0.26);
    return { it, on: t >= t0 + i * stagger, s: lerp(0.3, 1, ease.outBack(k, 2.2)), dy: 60 * (1 - ease.outCubic(k)), r: (i % 2 ? 0.3 : -0.3) * (1 - ease.outCubic(k)) };
  });
  c.save(); c.translate(p.x, p.y); c.rotate(p.rot ?? 0); c.scale(p.sc ?? 1, p.sc ?? 1); c.globalAlpha *= p.a ?? 1;
  for (const layer of ws.bare ? (['face'] as const) : (['sh', 'rim', 'face'] as const)) {
    for (const { it, on, s, dy, r } of poses) {
      if (!on) continue;
      c.save(); c.translate(it.x, dy); c.rotate(r); c.scale(s, s);
      if (layer === 'sh') { c.globalAlpha *= 0.28; c.drawImage(it.sh, -it.ox + 8, -it.oy + 18); }
      else c.drawImage(it[layer], -it.ox, -it.oy);
      c.restore();
    }
  }
  c.restore();
}

// ------------------------------------------------------------------ placing and motion
export interface Pose { x: number; y: number; rot?: number; sc?: number; sx?: number; sy?: number; lift?: number; a?: number }

export function put(c: C, s: Sprite, p: Pose, shadow = 0.3) {
  const a = p.a ?? 1, sc = p.sc ?? 1, lift = p.lift ?? 0;
  if (a <= 0.001 || sc <= 0.001) return;
  const sx = sc * (p.sx ?? 1), sy = sc * (p.sy ?? 1), rot = p.rot ?? 0;
  if (shadow > 0) {
    // a tight contact shadow and a soft one further off
    for (const [dx, dy, al, grow] of [[3, 7, 0.5, 0], [10 + 14 * lift, 26 + 22 * lift, 0.85 * (1 - 0.45 * lift), 0.03 + 0.03 * lift]] as const) {
      c.save(); c.globalAlpha *= a * shadow * al;
      c.translate(p.x + dx, p.y + dy); c.rotate(rot); c.scale(sx * (1 + grow), sy * (1 + grow));
      c.drawImage(s.sh, -s.ox, -s.oy); c.restore();
    }
  }
  c.save(); c.globalAlpha *= a; c.translate(p.x, p.y); c.rotate(rot); c.scale(sx, sy); c.drawImage(s.cv, -s.ox, -s.oy); c.restore();
}

/** Draw in the sticker's own coordinates. */
export function within(c: C, p: Pose, fn: () => void) {
  const a = p.a ?? 1;
  if (a <= 0.001) return;
  c.save(); c.globalAlpha *= a; c.translate(p.x, p.y); c.rotate(p.rot ?? 0);
  c.scale((p.sc ?? 1) * (p.sx ?? 1), (p.sc ?? 1) * (p.sy ?? 1));
  fn();
  c.restore();
}

/** Seconds from the start of a slap to the moment it lands (the sound goes here). */
export const LAND = 0.16;

/**
 * A sticker slapped on: big, tilted and lifted at t0, lands LAND later with a small squash, then settles. `w` (the sticker's
 * width) caps the starting size so it never crosses the frame edge; a capped slap drops in from above instead.
 */
export function slap(t: number, t0: number, p: Pose, o: { from?: number; tilt?: number; w?: number } = {}): Pose {
  if (t < t0) return { ...p, a: 0 };
  const k = clamp((t - t0) / 0.26), land = LAND / 0.26, want = o.from ?? 1.4;
  const from = o.w ? Math.min(want, Math.max(1.02, (2 * Math.min(p.x, W - p.x) - 150) / (o.w * (p.sc ?? 1)))) : want;
  const sc = k < land ? lerp(from, 0.94, ease.inQuad(k / land)) : lerp(0.94, 1, ease.outBack((k - land) / (1 - land)));
  const fall = 1 - ease.inQuad(clamp(k / land));
  return {
    ...p, sc: (p.sc ?? 1) * sc, y: p.y - (from < want ? 46 * fall : 0),
    rot: (p.rot ?? 0) + (o.tilt ?? 0.12) * (1 - ease.outCubic(clamp(k / land))), lift: (p.lift ?? 0) + fall,
  };
}

/** Lift a sticker off just before the cut at `at`. */
export function exit(t: number, at: number, p: Pose, dy = -90, dur = 0.13): Pose {
  const k = clamp((t - (at - dur)) / dur);
  if (k <= 0) return p;
  const e = ease.inBack(k, 2);
  return { ...p, y: p.y + dy * e, rot: (p.rot ?? 0) - 0.08 * e, lift: (p.lift ?? 0) + k, a: (p.a ?? 1) * (1 - k * k * k) };
}

/** A small idle float, so nothing on screen is ever frozen. */
export function bob(t: number, seed: number, p: Pose, amp = 1): Pose {
  return { ...p, x: p.x + 4 * amp * Math.sin(t * 1.9 + seed * 2.3), y: p.y + 6 * amp * Math.sin(t * 2.4 + seed * 1.1), rot: (p.rot ?? 0) + 0.011 * amp * Math.sin(t * 1.5 + seed * 3.1) };
}

// ------------------------------------------------------------------ a sticker turned in space
const warpCache = new Map<string, HTMLCanvasElement>();

/**
 * Draws `draw` (centred on 0,0, inside ±hw, ±hh) turned by `yaw` around its vertical axis, in perspective, at (cx, cy).
 * `sweep` (0..1) runs a band of light across it.
 */
export function yawed(c: C, key: string, hw: number, hh: number, cx: number, cy: number, yaw: number, draw: (g: C) => void, sweep = -1) {
  const w2 = 2 * (hw + PAD), h2 = 2 * (hh + PAD);
  let cv = warpCache.get(key);
  if (!cv) { [cv] = canvas(w2, h2); warpCache.set(key, cv); }
  const g = cv.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  g.setTransform(1, 0, 0, 1, w2 / 2, h2 / 2);
  g.save(); draw(g); g.restore();
  // light: the side turned away is shaded, and a highlight can sweep across
  g.globalCompositeOperation = 'source-atop';
  if (Math.abs(yaw) > 0.01) {
    const sh = g.createLinearGradient(-hw, 0, hw, 0);
    sh.addColorStop(yaw > 0 ? 1 : 0, `rgba(14,8,24,${Math.min(0.32, Math.abs(yaw) * 0.6)})`); sh.addColorStop(yaw > 0 ? 0.35 : 0.65, 'rgba(14,8,24,0)');
    g.fillStyle = sh; g.fillRect(-w2 / 2, -h2 / 2, w2, h2);
  }
  if (sweep >= 0 && sweep <= 1) {
    const x = lerp(-hw * 2, hw * 2, sweep);
    const lg = g.createLinearGradient(x - hw * 0.5, -hw * 0.3, x + hw * 0.5, hw * 0.3);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.3)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lg; g.fillRect(-w2 / 2, -h2 / 2, w2, h2);
  }
  g.globalCompositeOperation = 'source-over';
  if (Math.abs(yaw) < 0.004) { c.drawImage(cv, cx - w2 / 2, cy - h2 / 2); return; }
  const D = 1300, N = Math.abs(yaw) > 0.4 ? 110 : 48, cs = Math.cos(yaw), sn = Math.sin(yaw);
  const proj = (u: number) => { const x = (u - 0.5) * w2, s = D / (D + x * sn); return { x: cx + x * cs * s, s }; };
  for (let i = 0; i < N; i++) {
    const a = proj(i / N), b = proj((i + 1) / N), s = (a.s + b.s) / 2;
    c.drawImage(cv, (i / N) * cv.width, 0, cv.width / N, cv.height, a.x, cy - (h2 / 2) * s, b.x - a.x + 0.8, h2 * s);
  }
}

// ------------------------------------------------------------------ floods
export type Pattern = 'dots' | 'stripes' | 'grid' | 'plus';
const TILE: Record<Pattern, number> = { dots: 72, stripes: 132, grid: 96, plus: 110 };
const floods = new Map<string, HTMLCanvasElement>();
const INK_ON: Record<string, string> = {
  [PINK]: 'rgba(255,255,255,0.16)', [ORANGE]: 'rgba(255,255,255,0.2)', [LIME]: 'rgba(20,16,25,0.08)', [CREAM]: 'rgba(255,61,129,0.15)',
  [PLUM]: 'rgba(183,245,0,0.1)', [HOT]: 'rgba(20,16,25,0.13)',
};

function tile(col: string, pat: Pattern) {
  const key = col + pat;
  let f = floods.get(key);
  if (f) return f;
  const S = TILE[pat];
  const [cv, c] = canvas(W + 2 * S, H + 2 * S);
  c.fillStyle = col; c.fillRect(0, 0, cv.width, cv.height);
  // a soft pool of light towards the top, so the flood reads as a lit backdrop
  const lg = c.createRadialGradient(W * 0.4, H * 0.32, 60, W * 0.4, H * 0.32, H * 0.72);
  lg.addColorStop(0, col === PLUM ? 'rgba(120,90,160,0.34)' : 'rgba(255,255,255,0.22)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = lg; c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = INK_ON[col] ?? 'rgba(255,255,255,0.12)';
  c.strokeStyle = c.fillStyle;
  if (pat === 'dots') {
    for (let y = 0, j = 0; y < cv.height + S; y += S / 2, j++) for (let x = (j % 2) * (S / 2); x < cv.width + S; x += S) { c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill(); }
  } else if (pat === 'stripes') {
    c.lineWidth = S * 0.3 / Math.SQRT2;
    for (let d = -cv.height; d < cv.width + S; d += S) { c.beginPath(); c.moveTo(d - 20, -20); c.lineTo(d + cv.height + 20, cv.height + 20); c.stroke(); }
  } else if (pat === 'grid') {
    for (let x = 0; x < cv.width; x += S) c.fillRect(x, 0, 3, cv.height);
    for (let y = 0; y < cv.height; y += S) c.fillRect(0, y, cv.width, 3);
  } else {
    for (let y = 0; y < cv.height + S; y += S) for (let x = 0; x < cv.width + S; x += S) { c.fillRect(x - 14, y - 4, 28, 8); c.fillRect(x - 4, y - 14, 8, 28); }
  }
  floods.set(key, cv);
  return cv;
}

/** A flat colour flood whose pattern drifts slowly. `zoom` (>= 1) and the offset move it against the camera. */
export function flood(c: C, col: string, pat: Pattern, t: number, zoom = 1, ox = 0, oy = 0) {
  const S = TILE[pat], f = tile(col, pat);
  const dx = ((t * 26) % S + S) % S, dy = ((t * 17) % S + S) % S;
  c.save(); c.translate(W / 2 + ox, H * 0.4 + oy); c.scale(zoom, zoom); c.translate(-W / 2, -H * 0.4);
  c.drawImage(f, dx - S, dy - S);
  c.restore();
}

let raySprite: HTMLCanvasElement | null = null;
/** Slowly turning sunburst rays around (x, y). */
export function rays(c: C, x: number, y: number, t: number, a = 1, col = '#FFFFFF') {
  if (!raySprite) {
    const R = 1400, [cv, g] = canvas(2 * R, 2 * R);
    g.translate(R, R); g.fillStyle = '#FFFFFF';
    for (let i = 0; i < 18; i++) { const a0 = (i / 18) * TAU; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a0, a0 + TAU / 36); g.closePath(); g.fill(); }
    raySprite = cv;
  }
  let src = raySprite;
  if (col !== '#FFFFFF') {
    const key = 'rays' + col;
    let tinted = floods.get(key);
    if (!tinted) {
      const [cv, g] = canvas(src.width, src.height);
      g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, cv.width, cv.height);
      floods.set(key, cv); tinted = cv;
    }
    src = tinted;
  }
  c.save(); c.globalAlpha *= 0.2 * a; c.translate(x, y); c.rotate(t * 0.16); c.drawImage(src, -src.width / 2, -src.height / 2); c.restore();
}

// ------------------------------------------------------------------ peel transition
type P = [number, number];
function half(poly: P[], f: (p: P) => number): P[] {
  const out: P[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!, fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const k = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  }
  return out;
}
function trace(c: C, poly: P[]) { c.beginPath(); poly.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); }

/**
 * The old picture peels off like a sticker, from `from` towards `to`, over the new one. p runs 0..1. `ghost` draws the old
 * picture's stickers again, mirrored faintly onto the back of the flap.
 */
export function peel(c: C, p: number, drawOld: () => void, drawNew: () => void, from: P, to: P, ghost?: () => void) {
  if (p <= 0) return drawOld();
  if (p >= 1) return drawNew();
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]), d: P = [(to[0] - from[0]) / len, (to[1] - from[1]) / len];
  const s = (q: P) => (q[0] - from[0]) * d[0] + (q[1] - from[1]) * d[1];
  const at = (v: number): P => [from[0] + d[0] * v, from[1] + d[1] * v];
  const L = ease.inOutCubic(p) * (len + 40);
  const rect: P[] = [[0, 0], [W, 0], [W, H], [0, H]];
  const stay = half(rect, (q) => s(q) - L), gone = half(rect, (q) => L - s(q));
  drawNew();
  if (gone.length > 2) {
    c.save(); trace(c, gone); c.clip();
    const g = c.createLinearGradient(...at(L), ...at(L - 110));
    g.addColorStop(0, 'rgba(0,0,0,0.36)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore();
  }
  if (stay.length > 2) { c.save(); trace(c, stay); c.clip(); drawOld(); c.restore(); }
  if (gone.length > 2) {
    const flap = gone.map((q) => { const k = 2 * (L - s(q)); return [q[0] + d[0] * k, q[1] + d[1] * k] as P; });
    c.save();
    for (const [off, al] of [[14, 0.14], [30, 0.1]] as const) { c.save(); c.translate(d[0] * off, d[1] * off + off * 0.6); trace(c, flap); c.fillStyle = `rgba(0,0,0,${al})`; c.fill(); c.restore(); }
    const g = c.createLinearGradient(...at(L), ...at(L + Math.max(160, L * 0.7)));
    g.addColorStop(0, '#A89E95'); g.addColorStop(0.08, '#FFFDF9'); g.addColorStop(0.5, '#EEE6DC'); g.addColorStop(1, '#FFF8F0');
    trace(c, flap); c.fillStyle = g; c.fill();
    if (ghost) {
      const P0 = at(L), k = 2 * (P0[0] * d[0] + P0[1] * d[1]);
      c.save(); trace(c, flap); c.clip();
      c.globalAlpha = 0.16; c.transform(1 - 2 * d[0] * d[0], -2 * d[0] * d[1], -2 * d[0] * d[1], 1 - 2 * d[1] * d[1], k * d[0], k * d[1]);
      ghost();
      c.restore();
    }
    trace(c, flap); c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 12; c.lineJoin = 'round'; c.stroke();
    c.restore();
  }
}

// ------------------------------------------------------------------ small things
/** A burst of little paper bits from (x, y) at t0. */
export function confetti(c: C, t: number, t0: number, x: number, y: number, seed: number, n = 26) {
  const age = t - t0;
  if (age < 0 || age > 0.9) return;
  const cols = [PINK, LIME, SUN, SKY, WHITE, PLUM];
  c.save();
  for (let i = 0; i < n; i++) {
    const h = (k: number) => { const v = Math.sin((i + 1) * 12.9898 * k + seed * 78.233) * 43758.5453; return v - Math.floor(v); };
    const an = h(1) * TAU, sp = 380 + 620 * h(2);
    const px = x + Math.cos(an) * sp * age, py = y + Math.sin(an) * sp * age * 0.8 + 900 * age * age;
    c.save(); c.translate(px, py); c.rotate(age * (8 + 10 * h(3)) + i); c.globalAlpha = clamp((0.9 - age) / 0.25);
    c.fillStyle = cols[i % cols.length]!; c.fillRect(-11, -6, 22, 12); c.restore();
  }
  c.restore();
}

/** Short speed lines around a landed sticker. */
export function impactLines(c: C, t: number, t0: number, x: number, y: number, rx: number, ry: number, col: string) {
  const age = t - t0;
  if (age < 0 || age > 0.3) return;
  const k = age / 0.3;
  c.save(); c.strokeStyle = col; c.lineWidth = 12 * (1 - k) + 3; c.lineCap = 'round'; c.globalAlpha = 1 - k * k;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.26, cs = Math.cos(a), sn = Math.sin(a), r0 = 1.04 + 0.16 * k, r1 = 1.16 + 0.28 * k;
    c.beginPath(); c.moveTo(x + cs * rx * r0, y + sn * ry * r0); c.lineTo(x + cs * rx * r1, y + sn * ry * r1); c.stroke();
  }
  c.restore();
}
