// The Immich Short's copy of the kinetic module (@kit/_kinetic.ts), changed for this piece: the card and floor positions fit the
// Shorts safe area (x 40..900, y 120..1480), the backdrop takes a colour per card and wipes with the card swap, the bench shows
// its teaser on frame 0 (the hook frame is the thumbnail), captions are at most 3 words with a shadow. Pure functions of time.
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { F, font, measure } from '@engine/type';
import { HEX, rgba } from '@engine/palette';
import type { Line, Word } from '@engine/lyrics';

export type C = CanvasRenderingContext2D;

export const KIN = {
  CX: 478, //          centre of the safe area (x 40..900: the right side belongs to the Shorts buttons)
  CAP_Y: 388, //       caption baseline
  CAP_SIZE: 72,
  CAP_MAXW: 820,
  HERO_Y: 850, //      centre of the hero card
  HERO_W: 850,
  HERO_H: 760,
  FLOOR: 1376, //      the workbench top: Nut stands here
};

export const HEAVY = F.archivo(100, 900);
export const BOLD = F.archivo(100, 700);
export const MED = F.archivo(100, 500);
export const MONO = F.mono(600);

// ------------------------------------------------------------------------------------------------ motion
export const pop = (t: number, t0: number, d = 0.36, s = 1.7) => (t <= t0 ? 0 : ease.outBack(clamp((t - t0) / d), s));
export const to = (t: number, a: number, b: number) => ease.outCubic(clamp((t - a) / (b - a)));
export const glide = (t: number, a: number, b: number) => ease.inOutCubic(clamp((t - a) / (b - a)));
export const roll = (t: number, a: number, b: number, n: number) => Math.round(n * to(Math.round(t * 30) / 30, a, b));

export interface Pushed { x: number; y: number; rot: number }
export const PUSH = 0.36;
/** A card that pushes in from the right at tIn and is pushed out to the left at tOut. Null while it is off stage. */
export function pushed(t: number, tIn: number, tOut: number, bounceIn = true, dist = 1080): Pushed | null {
  if (t < tIn || t >= tOut + PUSH) return null;
  const a = tIn <= 0 ? 1 : ease.inOutCubic(clamp((t - tIn) / PUSH)), b = ease.inOutCubic(clamp((t - tOut) / PUSH));
  const settle = tIn <= 0 || !bounceIn ? 0 : -18 * Math.sin(Math.PI * clamp((t - tIn - PUSH) / 0.2));
  return { x: (1 - a) * dist + settle - b * dist, y: 0, rot: (1 - a) * 0.05 - b * 0.05 };
}

export function at(c: C, cx: number, cy: number, m: Pushed | null, draw: () => void) {
  if (!m) return;
  c.save();
  c.translate(cx + m.x, cy + m.y);
  c.rotate(m.rot);
  draw();
  c.restore();
}

/** Scale something in from nothing around (x, y) with overshoot; nothing is drawn before t0. */
export function popAt(c: C, t: number, t0: number, x: number, y: number, draw: () => void, d = 0.32) {
  const k = pop(t, t0, d);
  if (k <= 0) return;
  c.save(); c.translate(x, y); c.scale(k, k); c.globalAlpha *= clamp((t - t0) / 0.06); draw(); c.restore();
}

/** Drop in from above with a little bounce; nothing is drawn before t0. */
export function dropAt(c: C, t: number, t0: number, x: number, y: number, draw: () => void, h = 200) {
  if (t < t0) return;
  const u = clamp((t - t0) / 0.28);
  const fall = u < 1 ? -h * (1 - ease.inQuad(u)) : -16 * Math.sin(clamp((t - t0 - 0.28) / 0.18) * Math.PI);
  c.save(); c.translate(x, y + fall); c.globalAlpha *= clamp((t - t0) / 0.05); draw(); c.restore();
}

// ------------------------------------------------------------------------------------------------ stage
/** One backdrop colour from `from` seconds on; a change wipes in from the right over PUSH (with the card push), or fades (soft). */
export interface Tone { from: number; col: string; soft?: boolean }

export function backdrop(c: C, t: number, W: number, H: number, tones: Tone[], loop: number, swaps: number[] = []) {
  let i = 0;
  while (i + 1 < tones.length && tones[i + 1]!.from <= t) i++;
  const cur = tones[i]!, prev = i > 0 ? tones[i - 1]! : cur;
  const u = i > 0 ? clamp((t - cur.from) / (cur.soft ? 0.2 : PUSH)) : 1;
  c.fillStyle = u < 1 ? prev.col : cur.col; c.fillRect(0, 0, W, H);
  if (u < 1) {
    c.fillStyle = cur.col;
    if (cur.soft) { c.save(); c.globalAlpha = u; c.fillRect(0, 0, W, H); c.restore(); }
    else {
      const x = W * (1 - ease.inOutCubic(u));
      c.beginPath(); c.moveTo(x, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(x - 90, H); c.closePath(); c.fill();
    }
  }
  const g = c.createRadialGradient(KIN.CX, KIN.HERO_Y, 80, KIN.CX, KIN.HERO_Y, 1000);
  g.addColorStop(0, 'rgba(255,255,255,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0.22)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // snow-like dot grid, drifting a whole number of cells over the piece (`loop` s), so the last frame meets frame 0; each card
  // push drags it one whole cell along (same picture afterwards, so the loop seam still holds)
  c.fillStyle = 'rgba(245,250,246,0.085)';
  const step = 64, ph = t / loop, oy = (ph * 6 * step) % step, rows = Math.floor(ph * 6);
  const dragged = swaps.reduce((a, s) => a + ease.inOutCubic(clamp((t - s) / PUSH)), 0);
  const ox = (ph * 3 * step + dragged * step) % step;
  c.beginPath();
  for (let y = -step + oy, row = 0; y < H + step; y += step, row++) for (let x = -step - ox + ((rows + row) % 2) * 32; x < W + step; x += step) { c.moveTo(x + 2.6, y); c.arc(x, y, 2.6, 0, TAU); }
  c.fill();
}

/** A raised card centred at the origin (fake soft shadow: blur is too slow in software rendering). */
export function card(c: C, w: number, h: number, fill: string, r = 44) {
  for (const [dy, g, a] of [[30, 24, 0.12], [18, 10, 0.18]] as const) {
    c.fillStyle = `rgba(0,0,0,${a})`;
    c.beginPath(); c.roundRect(-w / 2 - g / 2, -h / 2 + dy - g / 2, w + g, h + g, r + g / 2); c.fill();
  }
  c.fillStyle = fill;
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, r); c.fill();
  c.strokeStyle = 'rgba(245,250,246,0.14)'; c.lineWidth = 3; c.stroke();
}

export function label(c: C, s: string, x: number, y: number, size: number, o: { col?: string; fam?: string; align?: CanvasTextAlign; a?: number } = {}) {
  c.save(); c.font = font(o.fam ?? BOLD, size); c.fillStyle = o.col ?? HEX.bone; c.textAlign = o.align ?? 'center'; c.textBaseline = 'alphabetic';
  if (o.a !== undefined) c.globalAlpha *= o.a;
  c.fillText(s, x, y); c.restore();
}

/** A filled pill centred at (x, y); returns its width (measured from the text). */
export function pill(c: C, s: string, x: number, y: number, o: { size?: number; fill?: string; col?: string; line?: string; fam?: string } = {}) {
  const size = o.size ?? 32, fam = o.fam ?? HEAVY, w = measure(s, fam, size) + size * 1.3, h = size * 1.75;
  c.save(); c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  c.fillStyle = o.fill ?? HEX.ink2; c.fill();
  if (o.line) { c.strokeStyle = o.line; c.lineWidth = 3.5; c.stroke(); }
  label(c, s, x, y + size * 0.35, size, { fam, col: o.col ?? HEX.bone });
  c.restore();
  return w;
}

/** A rubber stamp that slams onto (x, y) at t0: it starts `from` times as big and lands in 0.14 s. */
export function stamp(c: C, t: number, t0: number, s: string, x: number, y: number, o: { col?: string; size?: number; rot?: number; fill?: string; from?: number } = {}) {
  if (t < t0) return;
  const u = clamp((t - t0) / 0.14), k = lerp(o.from ?? 1.7, 1, ease.inQuad(u)) * (u >= 1 ? 1 + 0.05 * Math.exp(-(t - t0 - 0.14) * 18) : 1);
  const size = o.size ?? 56, col = o.col ?? HEX.blood, w = measure(s, HEAVY, size) + size * 0.9, h = size * 1.45;
  c.save(); c.translate(x, y); c.rotate(o.rot ?? -0.1); c.scale(k, k); c.globalAlpha *= clamp(u * 2.5);
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 16); c.fillStyle = o.fill ?? HEX.ink; c.fill(); c.strokeStyle = col; c.lineWidth = 8; c.stroke();
  label(c, s, 0, size * 0.36, size, { fam: HEAVY, col });
  c.restore();
}

/** A one-shot particle burst from (x, y). */
export function burst(c: C, t: number, t0: number, x: number, y: number, col: string, n = 24, seed = 3, reach = 1) {
  const age = t - t0;
  if (age < 0 || age > 0.62) return;
  c.save(); c.strokeStyle = col; c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = hash(i, seed, 1) * TAU, sp = (260 + 520 * hash(i, seed, 2)) * reach, life = 0.3 + 0.32 * hash(i, seed, 3);
    if (age > life) continue;
    const r = (k: number) => sp * ease.outCubic(k / life) * life;
    const k1 = Math.max(0, age - 0.035);
    c.lineWidth = 7 * (1 - age / life) + 1;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r(k1), y + Math.sin(a) * r(k1) + 240 * k1 * k1);
    c.lineTo(x + Math.cos(a) * r(age), y + Math.sin(a) * r(age) + 240 * age * age);
    c.stroke();
  }
  c.restore();
}

/**
 * The workbench: the persistent anchor at the bottom. Before `reveal` it shows a teaser (complete on frame 0); from `reveal` it
 * types the name. From `reset` (the loop back to the first frame) it shows its t = 0 state again.
 */
export function bench(c: C, t: number, o: { teaser: string; name: string; licence: string; reveal: number; reset?: number; mark: (c: C, x: number, y: number, s: number) => void }) {
  if (o.reset !== undefined && t >= o.reset) t = 0;
  const x = 58, y = KIN.FLOOR, w = 840, h = 104;
  c.save();
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(x, y + 12, w, h, 32); c.fill();
  c.fillStyle = HEX.ink2; c.beginPath(); c.roundRect(x, y, w, h, 32); c.fill();
  c.strokeStyle = HEX.graphite; c.lineWidth = 3; c.stroke();
  c.fillStyle = rgba('signal', 0.65); c.fillRect(x + 40, y, w - 80, 5);
  const named = t >= o.reveal;
  const ix = x + 62, iy = y + h / 2 + 2;
  c.fillStyle = named ? HEX.signal : HEX.graphite;
  c.beginPath(); c.roundRect(ix - 34, iy - 34, 68, 68, 18); c.fill();
  if (named) o.mark(c, ix, iy, 26);
  else label(c, '?', ix, iy + 16, 46, { fam: HEAVY, col: HEX.bone });
  const n = named ? Math.min(o.name.length, Math.floor(clamp((t - o.reveal) / 0.3) * o.name.length + 1e-6)) : o.teaser.length;
  const shown = (named ? o.name : o.teaser).slice(0, n);
  label(c, shown, x + 118, iy + 15, 44, { fam: HEAVY, align: 'left', col: named ? HEX.bone : HEX.ash });
  if ((named && n < o.name.length) || Math.floor(t * 2.2) % 2 === 0) {
    c.fillStyle = HEX.signal; c.fillRect(x + 124 + measure(shown, HEAVY, 44), iy - 24, 5, 46);
  }
  if (named) popAt(c, t, o.reveal + 0.3, x + w - 128, iy - 2, () => pill(c, o.licence, 0, 0, { size: 28, fill: rgba('acid', 0.14), col: HEX.acid, line: HEX.acid }));
  c.restore();
}

// ------------------------------------------------------------------------------------------------ Nut, the helper
export type Mood = 'idle' | 'happy' | 'wow' | 'serious';
export interface NutPose {
  x: number; y: number;
  s?: number; sx?: number; sy?: number; tilt?: number;
  look?: [number, number]; mood?: Mood;
  armL?: number; armR?: number;
  lift?: number;
}

const AMBER = { top: '#FFD063', face: '#F7A417', side: '#B8700A', deep: '#7C4A05', edge: '#FFE7AE' };

function hexPath(c: C, r: number, ox: number, oy: number) {
  c.beginPath();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const px = ox + Math.cos(a) * r, py = oy + Math.sin(a) * r * 0.98; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
  c.closePath();
}

/** Where Nut's hand ends (screen px) for arm angle `a` on side -1 / 1, so props can be put in it. */
export function handAt(p: NutPose, side: -1 | 1): [number, number] {
  const s = p.s ?? 1, R = 74, legH = 30, H = R * 1.7, a = side < 0 ? p.armL ?? -0.6 : p.armR ?? -0.6;
  const lx = side * R * 0.82 + side * Math.cos(a) * 58, ly = 8 - Math.sin(a) * 58 - legH - H / 2;
  const sx = s * (p.sx ?? 1), sy = s * (p.sy ?? 1), ct = Math.cos(p.tilt ?? 0), st = Math.sin(p.tilt ?? 0);
  return [p.x + lx * sx * ct - ly * sy * st, p.y + lx * sx * st + ly * sy * ct];
}

/** Draw Nut: an amber hex nut whose bore holds its face, with stubby arms and legs (the channel's kinetic character). */
export function nut(c: C, t: number, p: NutPose) {
  const s = p.s ?? 1, R = 74, legH = 30, H = R * 1.7;
  const lift = p.lift ?? 0;
  c.save();
  c.fillStyle = `rgba(0,0,0,${0.34 * clamp(1 - lift / 520)})`;
  c.beginPath(); c.ellipse(p.x, p.y + lift + 4, 76 * s * clamp(1 - lift / 700), 13 * s, 0, 0, TAU); c.fill();
  c.translate(p.x, p.y);
  c.rotate(p.tilt ?? 0);
  c.scale(s * (p.sx ?? 1), s * (p.sy ?? 1));
  c.strokeStyle = AMBER.side; c.lineWidth = 17; c.lineCap = 'round';
  for (const dx of [-28, 28]) { c.beginPath(); c.moveTo(dx, -legH - 14); c.lineTo(dx, -8); c.stroke(); c.fillStyle = AMBER.deep; c.beginPath(); c.roundRect(dx - 18 + Math.sign(dx) * 4, -12, 36, 14, 7); c.fill(); }
  c.translate(0, -legH - H / 2);
  const arm = (side: number, a: number) => {
    const sx = side * R * 0.82, sy = 8, ex = sx + side * Math.cos(a) * 58, ey = sy - Math.sin(a) * 58;
    c.strokeStyle = AMBER.side; c.lineWidth = 16; c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + side * 30, sy - Math.sin(a) * 8, ex, ey); c.stroke();
    c.fillStyle = AMBER.top; c.beginPath(); c.arc(ex, ey, 15, 0, TAU); c.fill(); c.strokeStyle = AMBER.side; c.lineWidth = 4; c.stroke();
  };
  arm(-1, p.armL ?? -0.6); arm(1, p.armR ?? -0.6);
  c.fillStyle = AMBER.side; hexPath(c, R, 9, 15); c.fill();
  c.fillStyle = AMBER.deep; hexPath(c, R * 0.985, 5, 9); c.fill();
  const g = c.createLinearGradient(0, -R, 0, R);
  g.addColorStop(0, AMBER.top); g.addColorStop(1, AMBER.face);
  c.fillStyle = g; hexPath(c, R, 0, 0); c.fill();
  c.strokeStyle = AMBER.edge; c.lineWidth = 4; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-R + 6, -3); c.lineTo(-R / 2 + 2, -R * 0.83); c.lineTo(R / 2 - 2, -R * 0.83); c.stroke();
  c.fillStyle = HEX.ink; c.beginPath(); c.arc(0, 0, R * 0.6, 0, TAU); c.fill();
  c.strokeStyle = AMBER.deep; c.lineWidth = 6; c.stroke();
  const mood = p.mood ?? 'idle', [lx, ly] = p.look ?? [0, 0];
  const blink = (t + 0.9) % 2.7 < 0.12 ? 1 : 0;
  for (const ex of [-16, 16]) {
    if (mood === 'happy') {
      c.strokeStyle = HEX.bone; c.lineWidth = 6; c.lineCap = 'round';
      c.beginPath(); c.arc(ex, -2, 9, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
      continue;
    }
    const big = mood === 'wow' ? 1.25 : 1;
    c.fillStyle = HEX.bone; c.beginPath(); c.ellipse(ex, -8, 10 * big, 12.5 * big * (blink ? 0.12 : 1), 0, 0, TAU); c.fill();
    if (!blink) { c.fillStyle = HEX.ink; c.beginPath(); c.arc(ex + lx * 4, -8 + ly * 4, 5 * big, 0, TAU); c.fill(); }
    if (mood === 'serious') { c.strokeStyle = HEX.bone; c.lineWidth = 5; c.beginPath(); c.moveTo(ex - 11, -26 - (ex < 0 ? 3 : -3)); c.lineTo(ex + 11, -26 + (ex < 0 ? 3 : -3)); c.stroke(); }
  }
  c.strokeStyle = HEX.bone; c.fillStyle = HEX.bone; c.lineWidth = 5; c.lineCap = 'round';
  if (mood === 'wow') { c.beginPath(); c.ellipse(0, 20, 7, 9, 0, 0, TAU); c.fill(); }
  else if (mood === 'serious') { c.beginPath(); c.moveTo(-9, 21); c.lineTo(9, 21); c.stroke(); }
  else { c.beginPath(); c.arc(0, 11, mood === 'happy' ? 14 : 10, Math.PI * 0.2, Math.PI * 0.8); c.stroke(); }
  c.restore();
}

/** Where Nut is during a hop from a to b between t0 and t1 (with anticipation and landing squash). */
export function hop(t: number, t0: number, t1: number, a: [number, number], b: [number, number], h = 150): Pick<NutPose, 'x' | 'y' | 'sx' | 'sy' | 'tilt' | 'lift'> {
  const u = clamp((t - t0) / Math.max(0.01, t1 - t0));
  const x = lerp(a[0], b[0], u), arc = h * 4 * u * (1 - u), y = lerp(a[1], b[1], u) - arc;
  let sy = 1;
  if (t < t0 && t > t0 - 0.1) sy = 1 - 0.18 * ((t - (t0 - 0.1)) / 0.1);
  else if (t >= t0 && t < t1) sy = 1 + 0.08 * Math.sin(Math.PI * u);
  else if (t >= t1 && t < t1 + 0.22) sy = 1 - 0.22 * Math.cos(((t - t1) / 0.22) * (Math.PI / 2));
  const tilt = t >= t0 && t < t1 ? Math.sign(b[0] - a[0]) * 0.16 * Math.sin(Math.PI * u) : 0;
  return { x, y, sy, sx: 1 + (1 - sy) * 0.7, tilt, lift: arc };
}

/** A small idle bounce on the music's beat, so Nut never freezes. */
export const bounce = (t: number, bpm: number, off = 0) => { const u = ((((t - off) * bpm) / 60) % 1 + 1) % 1; return { sy: 1 - 0.035 * Math.exp(-u * 7), sx: 1 + 0.03 * Math.exp(-u * 7) }; };

// ------------------------------------------------------------------------------------------------ captions
export interface Phrase { words: Word[]; key: number; start: number; end: number; from: number; xs: number[]; ws: number[]; size: number }

const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Single-row phrases of up to `maxWords` words, cut at punctuation; `keys` are the words that get a marker. */
export function phrases(lines: Line[], keys: string[], dur: number, o: { maxWords?: number; size?: number; maxW?: number; splits?: string[] } = {}): Phrase[] {
  const size = o.size ?? KIN.CAP_SIZE, maxW = o.maxW ?? KIN.CAP_MAXW, maxWords = o.maxWords ?? 3;
  const want = new Set(keys.map(bare)), splits = new Set((o.splits ?? []).map(bare));
  const gap = size * 0.3;
  const widthOf = (ws: Word[]) => ws.reduce((a, x) => a + measure(x.w, HEAVY, size), 0) + gap * (ws.length - 1);
  const groups: Word[][] = [];
  for (const l of lines) {
    const clauses: Word[][] = [[]];
    for (const w of l.words) {
      if (splits.has(bare(w.w)) && clauses[clauses.length - 1]!.length) clauses.push([]);
      clauses[clauses.length - 1]!.push(w);
      if (/[.?!:]$/.test(w.w) || (/,$/.test(w.w) && clauses[clauses.length - 1]!.length >= 1)) clauses.push([]);
    }
    for (const clause of clauses) {
      if (!clause.length) continue;
      for (let k = Math.ceil(clause.length / maxWords); ; k++) {
        const parts: Word[][] = [];
        let i = 0;
        for (let j = 0; j < k; j++) { const n = Math.floor(clause.length / k) + (j < clause.length % k ? 1 : 0); parts.push(clause.slice(i, i + n)); i += n; }
        if (k >= clause.length || parts.every((p) => widthOf(p) <= maxW)) { groups.push(...parts); break; }
      }
    }
  }
  const out = groups.map((words): Phrase => {
    const wd = words.map((w) => measure(w.w, HEAVY, size));
    const total = wd.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
    const k = Math.min(1, maxW / total);
    let x = -(total * k) / 2;
    const xs: number[] = [], ws: number[] = [];
    wd.forEach((w) => { xs.push(x); ws.push(w * k); x += (w + gap) * k; });
    // captions switch on a half frame, so the motion blur never prints two of them over each other
    const from = (Math.floor((words[0]!.start - 0.05) * 30) + 0.5) / 30;
    return { words, key: words.findIndex((w) => want.has(bare(w.w))), start: words[0]!.start, end: words[words.length - 1]!.end, from, xs, ws, size: size * k };
  });
  out.forEach((p, i) => { const n = out[i + 1]; p.end = n ? n.from : Math.min(dur, p.end + 0.5); });
  return out;
}

/** Words appear as they are spoken (the current one bright with a tiny punch); the keyword gets a coral marker. */
export function drawPhrases(c: C, t: number, ps: Phrase[]) {
  const p = ps.find((q) => t >= q.from && t < q.end);
  if (!p) return;
  const cx = KIN.CX, y = KIN.CAP_Y, size = p.size;
  c.save(); c.font = font(HEAVY, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  p.words.forEach((w, i) => {
    const t0 = Math.max(w.start - 0.05, p.from);
    if (t < t0) return;
    const next = p.words[i + 1]?.start ?? p.end + 1;
    const current = t < next - 0.05;
    const x = cx + p.xs[i]!, ww = p.ws[i]!;
    const u = clamp((t - t0) / 0.1), punch = 1 + 0.13 * (1 - ease.outCubic(u)), rise = 14 * (1 - ease.outCubic(u));
    c.save();
    c.translate(x + ww / 2, y - size * 0.32 + rise); c.scale(punch, punch); c.translate(-(x + ww / 2), -(y - size * 0.32));
    c.globalAlpha = clamp(u * 1.6);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillText(w.w, x + 3, y + 5);
    c.fillStyle = current ? HEX.bone : '#C9E0D7';
    c.fillText(w.w, x, y);
    if (i === p.key) {
      // the marker wipes across and the ink text is drawn only where the marker already is
      const m = ease.outCubic(clamp((t - t0 - 0.02) / 0.16)), pad = size * 0.16;
      c.beginPath(); c.roundRect(x - pad, y - size * 0.88, (ww + 2 * pad) * m, size * 1.2, 16);
      c.fillStyle = HEX.signal; c.fill(); c.clip();
      c.fillStyle = HEX.ink; c.fillText(w.w, x, y);
    }
    c.restore();
  });
  c.restore();
}
