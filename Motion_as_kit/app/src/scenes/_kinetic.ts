// KINETIC: a reusable Short style for Tool Man (see Motion_as_kit/KINETIC.md).
// One continuous stage, no hard cuts: an original hex-nut helper ("Nut") acts out each sentence, big cards push each other
// off with a small overshoot, captions build word by word at the top with one marked keyword per phrase, and a workbench at
// the bottom names the tool. Every function here is pure in t, so frames (and motion-blur sub-samples) are deterministic.
import { clamp, ease, hash, lerp, TAU } from '../engine/util';
import { F, font, measure } from '../engine/type';
import { HEX, rgba } from '../engine/palette';
import type { Line, Word } from '../engine/lyrics';

export type C = CanvasRenderingContext2D;

export const KIN = {
  CX: 500, //          centre of the safe area (the right 14 % belongs to the Shorts buttons)
  CAP_Y: 388, //       caption baseline
  CAP_SIZE: 68,
  CAP_MAXW: 860,
  HERO_Y: 876, //      centre of the hero card
  HERO_W: 880,
  HERO_H: 720,
  FLOOR: 1396, //      the workbench top: Nut stands here
};

const HEAVY = () => F.archivo(100, 900);
const MID = () => F.archivo(100, 700);

// ------------------------------------------------------------------------------------------------ motion
/** 0 -> 1 with a small overshoot (back-out), starting at t0 */
export const pop = (t: number, t0: number, d = 0.36, s = 1.7) => (t <= t0 ? 0 : ease.outBack(clamp((t - t0) / d), s));
/** 0 -> 1 ease-out cubic between a and b */
export const to = (t: number, a: number, b: number) => ease.outCubic(clamp((t - a) / (b - a)));
/** 0 -> 1 ease-in-out between a and b */
export const glide = (t: number, a: number, b: number) => ease.inOutCubic(clamp((t - a) / (b - a)));
/** roll a counter from 0 to n (ease-out cubic, the reel-study measurement: most of the travel in the first third) */
export const roll = (t: number, a: number, b: number, n: number) => Math.round(n * to(t, a, b));

export interface Pushed { x: number; y: number; rot: number; alpha: number }
export const PUSH = 0.36;
/**
 * A card that pushes in from the right at tIn and is pushed out to the left at tOut (PUSH seconds each, ease in-out: about
 * 145 px per frame at 30 fps at its fastest, so render the swap seconds with 16 motion-blur samples; 6 shows stepped copies).
 * Returns null while it is off stage. The next card's tIn should equal this card's tOut: the pair moves as one carousel, a big
 * enough change to count as a new visual (short_craft b).
 */
export function pushed(t: number, tIn: number, tOut: number, dist = 1040): Pushed | null {
  if (t < tIn || t >= tOut + PUSH) return null;
  const a = tIn <= 0 ? 1 : ease.inOutCubic(clamp((t - tIn) / PUSH)), b = ease.inOutCubic(clamp((t - tOut) / PUSH));
  const settle = tIn <= 0 ? 0 : -22 * Math.sin(Math.PI * clamp((t - tIn - PUSH) / 0.2));
  return { x: (1 - a) * dist + settle - b * dist, y: 0, rot: (1 - a) * 0.05 - b * 0.05, alpha: 1 };
}

/** Draw something centred at (cx, cy) with a push transform. */
export function at(c: C, cx: number, cy: number, m: Pushed | null, draw: () => void, scale = 1) {
  if (!m) return;
  c.save();
  c.translate(cx + m.x, cy + m.y);
  c.rotate(m.rot);
  c.scale(scale, scale);
  c.globalAlpha *= clamp(m.alpha);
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
export function dropAt(c: C, t: number, t0: number, x: number, y: number, draw: () => void, h = 260) {
  if (t < t0) return;
  const u = clamp((t - t0) / 0.28);
  const fall = u < 1 ? -h * (1 - ease.inQuad(u)) : -18 * Math.sin(clamp((t - t0 - 0.28) / 0.18) * Math.PI);
  c.save(); c.translate(x, y + fall); c.globalAlpha *= clamp((t - t0) / 0.05); draw(); c.restore();
}

// ------------------------------------------------------------------------------------------------ stage
/** The backdrop: ink, a slowly drifting dot grid and a soft pool of light behind the hero card. */
export function backdrop(c: C, t: number, W: number, H: number) {
  c.fillStyle = HEX.ink; c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(KIN.CX, KIN.HERO_Y, 60, KIN.CX, KIN.HERO_Y, 900);
  g.addColorStop(0, rgba('ink2', 0.95)); g.addColorStop(1, rgba('ink2', 0));
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = rgba('graphite', 0.5);
  const step = 56, ox = (t * 7) % step, oy = (t * 11) % step;
  c.beginPath();
  for (let y = -step + oy; y < H + step; y += step) for (let x = -step - ox + step; x < W + step; x += step) { c.moveTo(x + 2.4, y); c.arc(x, y, 2.4, 0, TAU); }
  c.fill();
}

/** A raised card centred at the origin (fake soft shadow: blur is too slow in software rendering). */
export function card(c: C, w: number, h: number, o: { fill?: string; line?: string; r?: number; lw?: number } = {}) {
  const r = o.r ?? 40;
  c.fillStyle = 'rgba(0,0,0,0.18)';
  for (const [dy, g] of [[26, 14], [16, 6]] as const) { c.beginPath(); c.roundRect(-w / 2 - g / 2, -h / 2 + dy - g / 2, w + g, h + g, r + g / 2); c.fill(); }
  c.fillStyle = o.fill ?? '#1F2744';
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, r); c.fill();
  c.strokeStyle = o.line ?? rgba('graphite', 1); c.lineWidth = o.lw ?? 3; c.stroke();
}

export function label(c: C, s: string, x: number, y: number, size: number, o: { col?: string; fam?: string; align?: CanvasTextAlign; a?: number } = {}) {
  c.save(); c.font = font(o.fam ?? MID(), size); c.fillStyle = o.col ?? HEX.bone; c.textAlign = o.align ?? 'center'; c.textBaseline = 'alphabetic';
  if (o.a !== undefined) c.globalAlpha *= o.a;
  c.fillText(s, x, y); c.restore();
}

/** A filled pill centred at (x, y). */
export function pill(c: C, s: string, x: number, y: number, o: { size?: number; fill?: string; col?: string; line?: string } = {}) {
  const size = o.size ?? 30, w = measure(s, HEAVY(), size) + size * 1.3, h = size * 1.75;
  c.save(); c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  c.fillStyle = o.fill ?? HEX.ink2; c.fill();
  if (o.line) { c.strokeStyle = o.line; c.lineWidth = 3; c.stroke(); }
  label(c, s, x, y + size * 0.35, size, { fam: HEAVY(), col: o.col ?? HEX.bone });
  c.restore();
  return w;
}

/** A rubber stamp that slams onto (x, y) at t0: it starts big and lands in 0.14 s. */
export function stamp(c: C, t: number, t0: number, s: string, x: number, y: number, o: { col?: string; size?: number; rot?: number; fill?: string } = {}) {
  if (t < t0) return;
  const u = clamp((t - t0) / 0.14), k = lerp(2.1, 1, ease.inQuad(u)) * (u >= 1 ? 1 + 0.05 * Math.exp(-(t - t0 - 0.14) * 18) : 1);
  const size = o.size ?? 56, col = o.col ?? HEX.blood, w = measure(s, HEAVY(), size) + size * 0.9, h = size * 1.45;
  c.save(); c.translate(x, y); c.rotate(o.rot ?? -0.12); c.scale(k, k); c.globalAlpha *= clamp(u * 2.5);
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 14); c.fillStyle = o.fill ?? HEX.ink; c.fill(); c.strokeStyle = col; c.lineWidth = 8; c.stroke();
  label(c, s, 0, size * 0.36, size, { fam: HEAVY(), col });
  c.restore();
}

/** A one-shot particle burst from (x, y). */
export function burst(c: C, t: number, t0: number, x: number, y: number, col: string, n = 26, seed = 3, reach = 1) {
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
 * The workbench: the persistent anchor at the bottom. Before `reveal` it types a teaser; from `reveal` it types the name.
 * From `reset` (a loop back to the first frame) it shows its t = 0 state again.
 */
export function bench(c: C, t: number, o: { teaser: string; name: string; licence: string; reveal: number; reset?: number; mark?: (c: C, x: number, y: number, s: number) => void }) {
  if (o.reset !== undefined && t >= o.reset) t = 0;
  const x = 70, y = KIN.FLOOR, w = 860, h = 116;
  c.save();
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(x, y + 14, w, h, 34); c.fill();
  c.fillStyle = HEX.ink2; c.beginPath(); c.roundRect(x, y, w, h, 34); c.fill();
  c.strokeStyle = HEX.graphite; c.lineWidth = 3; c.stroke();
  c.fillStyle = rgba('signal', 0.55); c.fillRect(x + 40, y, w - 80, 4);
  const named = t >= o.reveal;
  const ix = x + 66, iy = y + h / 2 + 2;
  c.fillStyle = named ? HEX.signal : HEX.graphite;
  c.beginPath(); c.roundRect(ix - 36, iy - 36, 72, 72, 18); c.fill();
  if (named && o.mark) o.mark(c, ix, iy, 30);
  else label(c, '?', ix, iy + 16, 48, { fam: HEAVY(), col: HEX.bone });
  const full = named ? o.name : o.teaser, t0 = named ? o.reveal : 0.1;
  const n = Math.min(full.length, Math.floor(clamp((t - t0) / (named ? 0.32 : 0.5)) * full.length + 1e-6));
  const shown = full.slice(0, n);
  label(c, shown, x + 124, iy + 15, 46, { fam: HEAVY(), align: 'left', col: named ? HEX.bone : HEX.ash });
  if (n < full.length || Math.floor(t * 2.2) % 2 === 0) {
    c.fillStyle = HEX.signal; c.fillRect(x + 128 + measure(shown, HEAVY(), 46), iy - 26, 5, 50);
  }
  if (named) popAt(c, t, o.reveal + 0.3, x + w - 126, iy - 2, () => pill(c, o.licence, 0, 0, { size: 28, fill: rgba('acid', 0.14), col: HEX.acid, line: HEX.acid }));
  c.restore();
}

// ------------------------------------------------------------------------------------------------ Nut, the helper
export type Mood = 'idle' | 'happy' | 'wow' | 'serious';
export interface NutPose {
  x: number; y: number; //   feet position
  s?: number; sx?: number; sy?: number; tilt?: number;
  look?: [number, number]; mood?: Mood;
  armL?: number; armR?: number; // arm angle, 0 = out sideways, positive = up
  lift?: number; //           how high off the floor (shrinks the shadow)
}

const AMBER = { top: '#FFD063', face: '#F7A417', side: '#B8700A', deep: '#7C4A05', edge: '#FFE7AE' };

function hexPath(c: C, r: number, ox: number, oy: number) {
  c.beginPath();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const px = ox + Math.cos(a) * r, py = oy + Math.sin(a) * r * 0.98; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
  c.closePath();
}

/** Draw Nut. An original character: an amber hex nut whose bore holds its face, with stubby arms and legs. */
export function nut(c: C, t: number, p: NutPose) {
  const s = p.s ?? 1, R = 74, legH = 30, H = R * 1.7;
  const lift = p.lift ?? 0;
  c.save();
  c.fillStyle = `rgba(0,0,0,${0.34 * clamp(1 - lift / 520)})`;
  c.beginPath(); c.ellipse(p.x, p.y + lift + 4, 76 * s * clamp(1 - lift / 700), 13 * s, 0, 0, TAU); c.fill();
  c.translate(p.x, p.y);
  c.rotate(p.tilt ?? 0);
  c.scale(s * (p.sx ?? 1), s * (p.sy ?? 1));
  // legs
  c.strokeStyle = AMBER.side; c.lineWidth = 17; c.lineCap = 'round';
  for (const dx of [-28, 28]) { c.beginPath(); c.moveTo(dx, -legH - 14); c.lineTo(dx, -8); c.stroke(); c.fillStyle = AMBER.deep; c.beginPath(); c.roundRect(dx - 18 + Math.sign(dx) * 4, -12, 36, 14, 7); c.fill(); }
  c.translate(0, -legH - H / 2);
  // arms (behind the body)
  const arm = (side: number, a: number) => {
    const sx = side * R * 0.82, sy = 8, ex = sx + side * Math.cos(a) * 58, ey = sy - Math.sin(a) * 58;
    c.strokeStyle = AMBER.side; c.lineWidth = 16; c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + side * 30, sy - Math.sin(a) * 8, ex, ey); c.stroke();
    c.fillStyle = AMBER.top; c.beginPath(); c.arc(ex, ey, 15, 0, TAU); c.fill(); c.strokeStyle = AMBER.side; c.lineWidth = 4; c.stroke();
  };
  arm(-1, p.armL ?? -0.6); arm(1, p.armR ?? -0.6);
  // extruded body
  c.fillStyle = AMBER.side; hexPath(c, R, 9, 15); c.fill();
  c.fillStyle = AMBER.deep; hexPath(c, R * 0.985, 5, 9); c.fill();
  const g = c.createLinearGradient(0, -R, 0, R);
  g.addColorStop(0, AMBER.top); g.addColorStop(1, AMBER.face);
  c.fillStyle = g; hexPath(c, R, 0, 0); c.fill();
  c.strokeStyle = AMBER.edge; c.lineWidth = 4; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-R + 6, -3); c.lineTo(-R / 2 + 2, -R * 0.83); c.lineTo(R / 2 - 2, -R * 0.83); c.stroke();
  // the bore with the face
  c.fillStyle = HEX.ink; c.beginPath(); c.arc(0, 0, R * 0.6, 0, TAU); c.fill();
  c.strokeStyle = AMBER.deep; c.lineWidth = 6; c.stroke();
  const mood = p.mood ?? 'idle', [lx, ly] = p.look ?? [0, 0];
  const blink = ((t + 0.9) % 2.7 + 2.7) % 2.7 < 0.12 ? 1 : 0;  // positive modulo: the loop tail runs on negative time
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
export const bounce = (t: number, bpm = 128) => { const u = ((((t * bpm) / 60) % 1) + 1) % 1; return { sy: 1 - 0.035 * Math.exp(-u * 7), sx: 1 + 0.03 * Math.exp(-u * 7) }; };  // positive modulo: a negative t made Nut huge and upside down (M163)

// ------------------------------------------------------------------------------------------------ captions
export interface Phrase { words: Word[]; key: number; start: number; end: number; xs: number[]; ws: number[]; size: number }

const bare = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Split lines into single-row phrases of up to `maxWords` words; `keys` are the words that get a marker. Each clause (cut at
 * punctuation) is shared out evenly, so no phrase is left with one orphan word.
 */
export function phrases(lines: Line[], keys: string[], dur: number, o: { maxWords?: number; size?: number; maxW?: number } = {}): Phrase[] {
  const size = o.size ?? KIN.CAP_SIZE, maxW = o.maxW ?? KIN.CAP_MAXW, maxWords = o.maxWords ?? 4;
  const want = new Set(keys.map(bare));
  const gap = size * 0.32;
  const widthOf = (ws: Word[]) => ws.reduce((a, x) => a + measure(x.w, HEAVY(), size), 0) + gap * (ws.length - 1);
  const groups: Word[][] = [];
  for (const l of lines) {
    const clauses: Word[][] = [[]];
    for (const w of l.words) {
      clauses[clauses.length - 1]!.push(w);
      if (/[.?!:]$/.test(w.w) || (/,$/.test(w.w) && clauses[clauses.length - 1]!.length >= 2)) clauses.push([]);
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
    const wd = words.map((w) => measure(w.w, HEAVY(), size));
    const total = wd.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
    const k = Math.min(1, maxW / total);
    let x = -(total * k) / 2;
    const xs: number[] = [], ws: number[] = [];
    wd.forEach((w) => { xs.push(x); ws.push(w * k); x += (w + gap) * k; });
    return { words, key: words.findIndex((w) => want.has(bare(w.w))), start: words[0]!.start, end: words[words.length - 1]!.end, xs, ws, size: size * k };
  });
  out.forEach((p, i) => { const n = out[i + 1]; p.end = n ? n.start - 0.03 : dur; });
  return out;
}

/** Words appear as they are spoken (the current one bright with a tiny punch, earlier ones dim); the keyword gets a marker. */
export function drawPhrases(c: C, t: number, ps: Phrase[], o: { cx?: number; y?: number } = {}) {
  const p = ps.find((q) => t >= q.start - 0.05 && t < q.end);
  if (!p) return;
  const cx = o.cx ?? KIN.CX, y = o.y ?? KIN.CAP_Y, size = p.size;
  c.save(); c.font = font(HEAVY(), size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  p.words.forEach((w, i) => {
    const t0 = w.start - 0.05;
    if (t < t0) return;
    const next = p.words[i + 1]?.start ?? p.end + 1;
    const current = t < next - 0.05;
    const x = cx + p.xs[i]!, ww = p.ws[i]!;
    const u = clamp((t - t0) / 0.1), punch = 1 + 0.13 * (1 - ease.outCubic(u)), rise = 14 * (1 - ease.outCubic(u));
    c.save();
    c.translate(x + ww / 2, y - size * 0.32 + rise); c.scale(punch, punch); c.translate(-(x + ww / 2), -(y - size * 0.32));
    c.globalAlpha = clamp(u * 1.6);
    c.fillStyle = current ? HEX.bone : rgba('ash', 0.92);
    if (i === p.key) {
      const m = ease.outCubic(clamp((t - t0 - 0.02) / 0.16)), pad = size * 0.2;
      // bone text first, then the marker wipes across and the ink text is drawn only where the marker already is
      c.fillStyle = HEX.bone; c.fillText(w.w, x, y);
      c.beginPath(); c.roundRect(x - pad, y - size * 0.88, (ww + 2 * pad) * m, size * 1.14, 14);
      c.fillStyle = HEX.signal; c.fill(); c.clip();
      c.fillStyle = HEX.ink;
    }
    c.fillText(w.w, x, y);
    c.restore();
  });
  c.restore();
}
