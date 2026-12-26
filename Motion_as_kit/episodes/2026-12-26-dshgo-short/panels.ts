// The 2D layer of the DSH Go Short: enamel lettering, the waiting clock, the badge, the sorting-office plates, the proof card,
// the catch slips, the ticket captions. Every function is a pure function of time.
import { font, measure, F } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { HEX } from '@engine/palette';
import { rgb } from '@kit/_ui';
import { BOLD, COND, HEAVY, MED, MONO, MONOB, SANS, badge, box, fit, rr, slip, stamp, text } from './screens';

type C = CanvasRenderingContext2D;

export const CREAM = '#F7F0E1';
export const INK = '#06181B';
export const TEAL = '#14504F';
export const BRASS = '#D9A25A';
export const CORAL = '#FF6D4D';
export const AMBER = '#FFC455';
export const GREEN = '#75E39E';
/** visual centre of the Shorts safe area (x 40..900) */
export const CX = 470;

export interface Marks {
  dur: number;
  stopped: number; youre: number;
  l1: number; free: number; dsh: number; phone: number;
  l2: number; command: number; reason: number;
  l3: number; allow: number; once: number; or: number; decline: number;
  l4: number; harness: number; claude: number; codex: number; and4: number;
  l5: number; open: number; over: number; n75: number; stars: number;
  l6: number; unoff: number; bring: number; own: number; key: number;
  l7: number; read: number; cmd7: number; tap7: number; agents: number; back: number;
  l8: number; stops: number; where: number; end8: number;
}

/** Big enamel lettering: a solid offset "extrusion" under cream letters (no blur, cheap). */
export function display(c: C, s: string, x: number, y: number, size: number, o: { fill?: string; depth?: number; shadow?: string; fam?: string; align?: CanvasTextAlign; sp?: number } = {}) {
  const fam = o.fam ?? HEAVY, depth = o.depth ?? Math.max(3, Math.round(size * 0.075)), sp = o.sp ?? 0;
  c.save();
  c.font = font(fam, size); c.textAlign = o.align ?? 'center'; c.textBaseline = 'alphabetic';
  if (sp) c.letterSpacing = `${sp}px`;
  const dx = sp && (o.align ?? 'center') === 'center' ? sp / 2 : 0;
  c.fillStyle = o.shadow ?? 'rgba(2,16,18,0.85)';
  for (let i = depth; i > 0; i -= 2) c.fillText(s, x + dx, y + i);
  c.fillStyle = o.fill ?? CREAM; c.fillText(s, x + dx, y);
  c.restore();
}

/** Scale-and-settle entrance around (x, y); `w` caps the overshoot so nothing leaves the safe area. */
export function slam(c: C, x: number, y: number, age: number, w: number, draw: () => void, from = 1.45) {
  if (age < 0) return;
  const k = clamp(age / 0.13);
  const over = Math.min(from, 850 / Math.max(1, w));
  const s = over + (1 - over) * ease.outCubic(k) - (age > 0.13 ? 0.035 * Math.exp(-(age - 0.13) * 16) * Math.sin((age - 0.13) * 38) : 0);
  c.save(); c.translate(x, y); c.scale(s, s); c.translate(-x, -y);
  c.globalAlpha *= clamp(age / 0.05);
  draw();
  c.restore();
}

/** A coral (or other) enamel band with lettering, slightly tilted, rivets at the ends. */
export function band(c: C, s: string, x: number, y: number, size: number, fill: string, col: string, rot = -0.022) {
  const w = measure(s, HEAVY, size) + size * 0.9, h = size * 1.14;
  c.save(); c.translate(x, y); c.rotate(rot);
  c.fillStyle = 'rgba(2,16,18,0.55)'; rr(c, -w / 2 + 6, -h / 2 + 12, w, h, 18); c.fill();
  box(c, -w / 2, -h / 2, w, h, 18, fill);
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2.5; rr(c, -w / 2 + 9, -h / 2 + 9, w - 18, h - 18, 12); c.stroke();
  for (const sx of [-w / 2 + 24, w / 2 - 24]) {
    c.fillStyle = '#F6E2B6'; c.beginPath(); c.arc(sx, 0, 6, 0, TAU); c.fill();
    c.fillStyle = 'rgba(60,30,10,0.5)'; c.beginPath(); c.arc(sx + 1.5, 1.5, 3, 0, TAU); c.fill();
  }
  text(c, s, 0, size * 0.36, size, HEAVY, col, 'center');
  c.restore();
}

const two = (n: number) => String(n).padStart(2, '0');
/** The waiting clock: "waiting 00:12:44.3" on a brass-framed enamel plate. */
export function clockChip(c: C, x: number, y: number, v: number, o: { a?: number; s?: number; hot?: number } = {}) {
  const tenths = Math.floor(v * 10 + 1e-6), sec = Math.floor(tenths / 10);
  const hh = two(Math.floor(sec / 3600)), mm = two(Math.floor(sec / 60) % 60), ss = two(sec % 60);
  const main = `${hh}:${mm}:${ss}`;
  const dw = measure(main, MONOB, 86), tw = measure('.0', MONOB, 54), lw = measure('waiting', HEAVY, 44);
  const w = 34 + lw + 24 + dw + tw + 30, h = 132;
  c.save(); c.translate(x, y); if (o.s) c.scale(o.s, o.s); c.globalAlpha *= o.a ?? 1;
  c.fillStyle = 'rgba(2,14,16,0.55)'; rr(c, -w / 2 + 6, -h / 2 + 12, w, h, 34); c.fill();
  box(c, -w / 2, -h / 2, w, h, 34, '#071B1E');
  c.lineWidth = 6; c.strokeStyle = BRASS; rr(c, -w / 2, -h / 2, w, h, 34); c.stroke();
  const hot = clamp(o.hot ?? 0);
  c.lineWidth = 2.5; c.strokeStyle = `rgba(255,109,77,${0.35 + 0.65 * hot})`; rr(c, -w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 26); c.stroke();
  text(c, 'waiting', -w / 2 + 34, 16, 44, HEAVY, CORAL);
  text(c, main, -w / 2 + 34 + lw + 24, 30, 86, MONOB, AMBER);
  text(c, `.${tenths % 10}`, -w / 2 + 34 + lw + 24 + dw, 30, 54, MONOB, '#9FC6BD');
  c.restore();
  return w;
}

/** The persistent tool badge: DSH Go · free · open source. */
export function badgePlate(c: C, x: number, y: number) {
  const a = 'DSH Go', b = 'free  ·  open source';
  const wa = measure(a, HEAVY, 40), wb = measure(b, BOLD, 32);
  const w = wa + wb + 24 + 80, h = 70;
  c.save();
  c.fillStyle = 'rgba(2,14,16,0.5)'; rr(c, x - w / 2 + 4, y - h / 2 + 8, w, h, h / 2); c.fill();
  box(c, x - w / 2, y - h / 2, w, h, h / 2, '#071B1E');
  c.lineWidth = 3.5; c.strokeStyle = BRASS; rr(c, x - w / 2, y - h / 2, w, h, h / 2); c.stroke();
  for (const sx of [x - w / 2 + 22, x + w / 2 - 22]) { c.fillStyle = BRASS; c.beginPath(); c.arc(sx, y, 5.5, 0, TAU); c.fill(); }
  text(c, a, x - w / 2 + 40, y + 14, 40, HEAVY, AMBER);
  text(c, b, x - w / 2 + 40 + wa + 24, y + 12, 32, BOLD, CREAM);
  c.restore();
}

/** A quiet note chip (a limit or a condition), sized to its text. */
export function noteChip(c: C, x: number, y: number, s: string, size: number, a = 1) {
  if (a <= 0) return;
  const w = measure(s, BOLD, size) + 52, h = size * 1.75;
  c.save(); c.globalAlpha *= a;
  c.fillStyle = 'rgba(2,14,16,0.45)'; rr(c, x - w / 2 + 3, y - h / 2 + 6, w, h, h / 2); c.fill();
  box(c, x - w / 2, y - h / 2, w, h, h / 2, 'rgba(6,24,27,0.92)');
  c.lineWidth = 2.5; c.strokeStyle = 'rgba(255,196,85,0.85)'; rr(c, x - w / 2, y - h / 2, w, h, h / 2); c.stroke();
  text(c, s, x, y + size * 0.35, size, BOLD, CREAM, 'center');
  c.restore();
}

export function illTag(c: C, x: number, y: number, a = 1) {
  const s = 'ILLUSTRATION', w = measure(s, BOLD, 29, 3) + 36;
  c.save(); c.globalAlpha *= a;
  box(c, x - w / 2, y - 24, w, 48, 24, 'rgba(4,20,23,0.72)');
  c.lineWidth = 2; c.strokeStyle = 'rgba(247,240,225,0.6)'; rr(c, x - w / 2, y - 24, w, 48, 24); c.stroke();
  text(c, s, x, y + 10.5, 29, BOLD, 'rgba(247,240,225,0.95)', 'center', 3);
  c.restore();
}

/** The tool's name on a brass-framed enamel station sign, with a coral underline that draws on. */
export function nameSign(c: C, x: number, y: number, u: number) {
  const size = 150, w = measure('DSH Go', HEAVY, size) + 110, h = 196;
  c.save();
  c.fillStyle = 'rgba(2,14,16,0.55)'; rr(c, x - w / 2 + 10, y - h / 2 + 18, w, h, 40); c.fill();
  box(c, x - w / 2, y - h / 2, w, h, 40, '#0B2A2D');
  c.lineWidth = 8; c.strokeStyle = BRASS; rr(c, x - w / 2 + 4, y - h / 2 + 4, w - 8, h - 8, 36); c.stroke();
  c.lineWidth = 2.5; c.strokeStyle = 'rgba(247,240,225,0.35)'; rr(c, x - w / 2 + 18, y - h / 2 + 18, w - 36, h - 36, 24); c.stroke();
  for (const sx of [x - w / 2 + 34, x + w / 2 - 34]) { c.fillStyle = BRASS; c.beginPath(); c.arc(sx, y, 8, 0, TAU); c.fill(); }
  display(c, 'DSH Go', x, y + 50, size, { depth: 10 });
  c.fillStyle = CORAL; rr(c, x - (w / 2 - 70) * u, y + 66, (w - 140) * u, 12, 6); c.fill();
  c.restore();
}

/** A small chip with a status dot. */
export function awayChip(c: C, x: number, y: number, age: number) {
  if (age < 0) return;
  const s = 'you: away', w = measure(s, BOLD, 40) + 92;
  slam(c, x, y, age, w, () => {
    box(c, x - w / 2, y - 36, w, 72, 36, CREAM);
    c.fillStyle = '#8AA19E'; c.beginPath(); c.arc(x - w / 2 + 40, y, 13, 0, TAU); c.fill();
    text(c, s, x - w / 2 + 68, y + 14, 40, BOLD, INK);
  }, 1.35);
}

/** A touch indicator (never a hand or a person): press 0..1, ripple age in s. */
export function finger(c: C, x: number, y: number, press: number, ripple: number, a = 1) {
  c.save(); c.globalAlpha *= a;
  if (ripple >= 0 && ripple < 0.5) {
    const k = ripple / 0.5;
    for (const [m, al] of [[1, 0.9], [0.62, 0.55]] as const) {
      c.strokeStyle = `rgba(255,255,255,${al * (1 - k)})`; c.lineWidth = 10 * (1 - k) + 2;
      c.beginPath(); c.arc(x, y, 48 + 150 * m * ease.outCubic(k), 0, TAU); c.stroke();
    }
  }
  const r = 56 - 12 * clamp(press);
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(x + 8 * (1 - press), y + 14 * (1 - press), r, 0, TAU); c.fill();
  c.fillStyle = `rgba(255,255,255,${0.42 + 0.25 * press})`; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.strokeStyle = '#FFFFFF'; c.lineWidth = 7; c.stroke();
  c.strokeStyle = CORAL; c.lineWidth = 4; c.beginPath(); c.arc(x, y, r - 13, 0, TAU); c.stroke();
  c.restore();
}

/** A flat brass capsule (2D), long axis along `rot`, with an optional motion streak behind it. */
export function capsule2d(c: C, x: number, y: number, len: number, rot: number, ribbon: string, streak = 0, a = 1) {
  const r = len * 0.2;
  c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha *= a;
  if (streak > 0) {
    const g = c.createLinearGradient(-len / 2 - streak, 0, -len / 2, 0);
    g.addColorStop(0, 'rgba(255,228,180,0)'); g.addColorStop(1, 'rgba(255,228,180,0.55)');
    c.fillStyle = g; c.fillRect(-len / 2 - streak, -r * 0.75, streak, r * 1.5);
  }
  c.fillStyle = 'rgba(0,0,0,0.3)'; rr(c, -len / 2 + 8, -r + 12, len, 2 * r, r); c.fill();
  box(c, -len / 2, -r, len, 2 * r, r, 'rgba(214,244,236,0.55)');
  box(c, -len * 0.3, -r * 0.72, len * 0.6, r * 1.44, r * 0.5, '#F4E6C4');
  c.fillStyle = ribbon; c.fillRect(-len * 0.05, -r * 0.76, len * 0.1, r * 1.52);
  for (const side of [-1, 1]) {
    const bx = side < 0 ? -len / 2 : len / 2 - len * 0.2;
    const g = c.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, '#FFE2A8'); g.addColorStop(0.35, '#D99C52'); g.addColorStop(0.7, '#9C6430'); g.addColorStop(1, '#D9A25A');
    c.fillStyle = g; c.beginPath(); c.roundRect(bx, -r - 3, len * 0.2, 2 * r + 6, side < 0 ? [r, 8, 8, r] : [8, r, r, 8]); c.fill();
    c.fillStyle = 'rgba(70,35,10,0.5)'; c.fillRect(side < 0 ? bx + len * 0.16 : bx + len * 0.03, -r - 3, 5, 2 * r + 6);
  }
  c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(-len * 0.28, -r * 0.78, len * 0.56, r * 0.18);
  c.restore();
}

// ------------------------------------------------------------------------------------------------ the sorting office
const PLATES = [
  { id: 'dsh', name: 'DeepSeek Harness', sub: 'by DeepSeek', col: '#4D6BFE', flood: '#2F46C8', at: (M: Marks) => M.harness },
  { id: 'claude', name: 'Claude Code', sub: 'by Anthropic', col: '#D9775A', flood: '#B4573A', at: (M: Marks) => M.claude },
  { id: 'codex', name: 'Codex', sub: 'by OpenAI', col: '#7C6CF2', flood: '#5A49C0', at: (M: Marks) => M.codex },
] as const;
/** the three named agents, in the order the voice says them */
export const plateOrder = (M: Marks) => PLATES.map((p) => ({ ...p, t: p.at(M) })).sort((a, b) => a.t - b.t);
/** when the "+ more" plate flips in: just after the third name, so its list can be read */
export const moreAt = (M: Marks) => Math.min(plateOrder(M)[2]!.t + 0.3, M.and4 - 0.04);

function plateFrame(c: C, x: number, y: number, w: number, h: number, filled: boolean) {
  c.fillStyle = 'rgba(2,14,16,0.5)'; rr(c, x + 8, y + 14, w, h, 30); c.fill();
  box(c, x, y, w, h, 30, filled ? '#F5EBD2' : 'rgba(5,24,27,0.82)');
  c.lineWidth = 8; c.strokeStyle = filled ? BRASS : 'rgba(217,162,90,0.55)'; rr(c, x + 4, y + 4, w - 8, h - 8, 26); c.stroke();
  for (const [rx, ry] of [[x + 26, y + 26], [x + w - 26, y + 26], [x + 26, y + h - 26], [x + w - 26, y + h - 26]] as const) {
    c.fillStyle = BRASS; c.beginPath(); c.arc(rx, ry, 7, 0, TAU); c.fill();
    c.fillStyle = 'rgba(60,30,8,0.55)'; c.fillRect(rx - 5, ry - 1.2, 10, 2.4);
  }
}

export function sorting(c: C, t: number, M: Marks, t0: number) {
  const x = 62, w = 816;
  // the whole sorting wall eases forward, so it never freezes once the list is in
  c.save();
  const grow = 1 + 0.03 * clamp((t - t0) / 3.5);
  c.translate(CX, 660); c.scale(grow, grow); c.translate(-CX, -660);
  // header
  slam(c, CX, 225, t - t0 + 0.03, 600, () => {
    display(c, 'IT DRIVES', CX, 262, 96, { sp: 4 });
  }, 1.2);
  const empty = (y: number, h: number) => {
    c.save(); c.globalAlpha *= 0.3;
    plateFrame(c, x, y, w, h, false);
    if (h < 200) { c.fillStyle = 'rgba(247,240,225,0.14)'; c.beginPath(); c.arc(x + 90, y + h / 2, 46, 0, TAU); c.fill(); }
    c.restore();
  };
  const times = plateOrder(M);
  times.forEach((p, i) => {
    const y = 312 + i * 190, h = 168, ti = p.t - 0.07;
    const k = clamp((t - ti) / 0.24);
    if (k < 1) empty(y, h);
    if (k <= 0) return;
    const sy = k < 1 ? lerp(0.45, 1, ease.outBack(k)) : 1;
    c.save(); c.globalAlpha *= clamp(k * 5); c.translate(CX, y + h / 2); c.scale(1, sy); c.translate(-CX, -(y + h / 2));
    plateFrame(c, x, y, w, h, true);
    const hot = Math.max(0, 1 - (t - ti - 0.2) / 0.9);
    if (hot > 0) { c.save(); c.globalAlpha = 0.9 * clamp(hot); c.lineWidth = 9; c.strokeStyle = p.col; rr(c, x + 4, y + 4, w - 8, h - 8, 26); c.stroke(); c.restore(); }
    c.fillStyle = p.col; c.beginPath(); c.arc(x + 100, y + h / 2, 56, 0, TAU); c.fill();
    badge(c, x + 100, y + h / 2, 42, p.id);
    const size = fit(p.name, HEAVY, 68, w - 225);
    text(c, p.name, x + 184, y + h / 2 + 8, size, HEAVY, INK);
    text(c, p.sub, x + 186, y + h / 2 + 56, 32, MED, '#4C6461');
    c.restore();
    // a capsule zips into the plate's badge as it lands
    const z = (t - ti + 0.18) / 0.2;
    if (z > 0 && z < 1) capsule2d(c, lerp(-40, x + 100, ease.outQuad(z)), y + h / 2, 210, 0, HEX.ember, 320 * (1 - z * 0.6), clamp(z * 3));
  });
  // and more
  const y = 892, h = 236, ti = moreAt(M);
  const k = clamp((t - ti) / 0.24);
  if (k < 1) empty(y, h);
  if (k <= 0) { c.restore(); return; }
  const sy = k < 1 ? lerp(0.45, 1, ease.outBack(k)) : 1;
  c.save(); c.globalAlpha *= clamp(k * 5); c.translate(CX, y + h / 2); c.scale(1, sy); c.translate(-CX, -(y + h / 2));
  plateFrame(c, x, y, w, h, true);
  const lit = t >= M.and4 - 0.05;
  text(c, '+ more', CX, y + 70, 58, HEAVY, lit ? '#B8461F' : INK, 'center');
  const list = [['agy', 'Antigravity'], ['gemini', 'Gemini CLI'], ['opencode', 'OpenCode'], ['qwen', 'Qwen Code'], ['goose', 'Goose'], ['pi', 'Pi']] as const;
  const size = 31;
  const colW = [0, 1, 2].map((col) => Math.max(...list.filter((_, j) => j % 3 === col).map(([, n]) => 54 + measure(n, BOLD, size))));
  const gap = (w - 72 - colW[0]! - colW[1]! - colW[2]!) / 2;
  const colX = [x + 36, x + 36 + colW[0]! + gap, x + 36 + colW[0]! + colW[1]! + 2 * gap];
  list.forEach(([id, name], j) => {
    const a = clamp((t - ti - 0.1 - j * 0.045) / 0.12);
    if (a <= 0) return;
    const col = j % 3, row = Math.floor(j / 3);
    const bx = colX[col]!, by = y + 100 + row * 64;
    const pop = lit ? 1 + 0.08 * Math.sin(Math.PI * clamp((t - M.and4 - j * 0.03) / 0.22)) : 1;
    c.save(); c.globalAlpha *= a; c.translate(bx + 22, by + 20); c.scale(pop, pop); c.translate(-(bx + 22), -(by + 20));
    badge(c, bx + 22, by + 20, 22, id);
    text(c, name, bx + 54, by + 31, size, BOLD, INK);
    c.restore();
  });
  c.restore();
  c.restore();
}

// ------------------------------------------------------------------------------------------------ the proof card
/** A hand-drawn ellipse drawn on with progress k. */
export function ring(c: C, x: number, y: number, rx: number, ry: number, k: number, col = CORAL, lw = 11) {
  if (k <= 0) return;
  const a0 = -2.7, span = (TAU + 0.55) * clamp(k);
  c.save(); c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = lw;
  c.beginPath();
  const n = Math.max(8, Math.round(span * 24));
  for (let i = 0; i <= n; i++) {
    const a = a0 + (span * i) / n;
    const wob = 1 + 0.022 * Math.sin(3 * a + 1.3) + 0.012 * Math.sin(7 * a) + 0.05 * (i / n) * clamp(k);
    const px = x + Math.cos(a) * rx * wob, py = y + Math.sin(a) * ry * wob;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.stroke(); c.restore();
}

function star5(c: C, x: number, y: number, r: number, col: string) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  c.closePath(); c.fillStyle = col; c.fill();
}

export const STARS = 78076; // FACTS D28, re-checked 26 Dec
export const kfmt = (v: number) => (v < 1000 ? String(Math.round(v)) : `${(v / 1000).toFixed(1)}k`);

export function proof(c: C, t: number, M: Marks, t0: number) {
  // the background floods amber while the count runs up
  const fk = clamp((t - M.n75 + 0.04) / 0.26);
  if (fk > 0) tileFlood(c, '#E6A33B', 'rgba(255,236,180,0.55)', CX, 900, fk, 0.35);
  const u = ease.outBack(clamp((t - t0) / 0.3));
  const push = 1 + 0.04 * clamp((t - t0) / 3.4);
  c.save(); c.translate(CX, 660); c.scale(lerp(0.84, 1, u) * push, lerp(0.84, 1, u) * push); c.rotate((1 - u) * 0.07); c.translate(-CX, -660);
  const x = 58, y = 196, w = 824, h = 912;
  c.fillStyle = 'rgba(2,14,16,0.5)'; rr(c, x + 12, y + 20, w, h, 40); c.fill();
  box(c, x, y, w, h, 40, '#F6EDD6');
  c.lineWidth = 10; c.strokeStyle = BRASS; rr(c, x + 5, y + 5, w - 10, h - 10, 36); c.stroke();
  c.lineWidth = 2; c.strokeStyle = 'rgba(18,64,63,0.35)'; rr(c, x + 24, y + 24, w - 48, h - 48, 22); c.stroke();
  for (const [rx, ry] of [[x + 40, y + 40], [x + w - 40, y + 40], [x + 40, y + h - 40], [x + w - 40, y + h - 40]] as const) {
    c.fillStyle = BRASS; c.beginPath(); c.arc(rx, ry, 9, 0, TAU); c.fill(); c.fillStyle = 'rgba(70,35,10,0.55)'; c.fillRect(rx - 6, ry - 1.5, 12, 3);
  }
  text(c, 'github.com/ccch1mneyyy/dsh-Go', CX, y + 80, 37, MONOB, TEAL, 'center');
  c.fillStyle = 'rgba(18,64,63,0.3)'; c.fillRect(x + 60, y + 104, w - 120, 2.5);
  text(c, 'DSH Go', CX, y + 206, 100, HEAVY, INK, 'center');
  text(c, 'community client for coding agents', CX, y + 256, 32, MED, '#4C6461', 'center');

  text(c, 'LICENCE', CX, y + 338, 30, BOLD, '#B8461F', 'center', 8);
  const ak = t - M.open;
  const lp = 1 + 0.07 * Math.sin(Math.PI * clamp(ak / 0.3));
  c.save(); c.translate(CX, y + 420); c.scale(lp, lp); c.translate(-CX, -(y + 420));
  text(c, 'AGPL-3.0', CX, y + 460, 112, HEAVY, INK, 'center');
  c.restore();
  text(c, 'open source (core code)', CX, y + 524, 34, MED, '#4C6461', 'center');
  ring(c, CX, y + 420, 372, 62, clamp((t - M.open - 0.05) / 0.42));

  c.fillStyle = 'rgba(18,64,63,0.3)'; c.fillRect(x + 60, y + 566, w - 120, 2.5);
  text(c, 'GITHUB STARS', CX, y + 622, 30, BOLD, '#B8461F', 'center', 8);
  // the count rolls from the moment the card lands (no held partial value) and lands as the number is said
  const n0 = t0, n1 = M.n75 + 0.5;
  const v = STARS * ease.inOutCubic(clamp((t - n0) / (n1 - n0)));
  const num = kfmt(v);
  const land = t - n1;
  const pn = land > 0 ? 1 + 0.1 * Math.exp(-land * 12) * Math.cos(land * 30) : 1;
  const nw = measure(num, HEAVY, 160), sw = 112;
  c.save(); c.translate(CX, y + 738); c.scale(pn, pn); c.translate(-CX, -(y + 738));
  star5(c, CX - (nw + sw + 16) / 2 + sw / 2, y + 736, 58, '#F2A93A');
  text(c, num, CX - (nw + sw + 16) / 2 + sw + 16, y + 796, 160, HEAVY, INK);
  c.restore();
  text(c, 'as of 26 Dec 2026', CX, y + 884, 38, BOLD, TEAL, 'center');
  ring(c, CX, y + 738, 360, 84, clamp((t - M.stars + 0.04) / 0.4), '#E2553A');
  c.restore();
}

// ------------------------------------------------------------------------------------------------ the catch
export function catchPanel(c: C, t: number, M: Marks, t0: number) {
  // a wipe that takes long enough to read as a wipe, not as a flash; solid while it crosses the card,
  // then thinning so the station shows through
  const k = clamp((t - t0) / 0.42);
  softDisc(c, CX, 560, 1900 * ease.inOutCubic(k), CORAL, lerp(1, 0.82, clamp((t - t0 - 0.42) / 0.3)), 120);
  if (k < 0.3) return;
  // station tiles, barely there, so the flood has depth
  c.save(); c.globalAlpha = 0.09; c.strokeStyle = '#5A1407'; c.lineWidth = 5;
  for (let row = 0; row < 17; row++) for (let i = -1; i < 7; i++) { rr(c, i * 190 + (row % 2) * 95 + 4, row * 116 + 4, 182, 108, 10); c.stroke(); }
  c.restore();
  slam(c, CX, 300, t - t0 - 0.06, 820, () => display(c, 'THE CATCH', CX, 340, 112, { shadow: 'rgba(80,16,4,0.85)', sp: 2 }), 1.3);
  // the slips slap down onto the wall (little travel, so motion blur stays clean)
  const slap = (at: number) => { const u = clamp((t - at) / 0.2); return u <= 0 ? null : { s: 1 + 0.32 * (1 - ease.outCubic(u)), r: 0.09 * (1 - ease.outCubic(u)), a: clamp((t - at) / 0.06) }; };
  const d1 = slap(M.unoff - 0.5);
  if (d1) {
    c.save(); c.translate(CX, 560); c.scale(d1.s, d1.s); c.translate(-CX, -560);
    slip(c, CX, 560, 800, 300, -0.028 - d1.r, () => {
      stamp(c, 0, -38, 'UNOFFICIAL', '#C2331F', t - M.unoff, -0.045, 92);
      text(c, 'not made or endorsed by DeepSeek', 0, 96, 40, BOLD, INK, 'center');
    }, d1.a);
    c.restore();
  }
  const d2 = slap(M.unoff + 0.25);
  if (d2) {
    c.save(); c.translate(CX, 905); c.scale(d2.s, d2.s); c.translate(-CX, -905);
    slip(c, CX, 905, 800, 300, 0.024 + d2.r, () => {
      const s = 'YOUR OWN API KEY', size = fit(s, HEAVY, 74, 720);
      const s2 = t - M.unoff - 0.35;
      slam(c, 0, -34, s2, 740, () => text(c, s, 0, -8, size, HEAVY, '#0E4A46', 'center'), 1.25);
      if (s2 > 0.2) { c.fillStyle = CORAL; c.fillRect(-(measure(s, HEAVY, size) / 2) * clamp((s2 - 0.2) / 0.2), 14, measure(s, HEAVY, size) * clamp((s2 - 0.2) / 0.2), 10); }
      text(c, 'or your subscription', 0, 84, 40, MED, INK, 'center');
    }, d2.a);
    c.restore();
  }
}

/** A colour disc with a soft rim: a flood front that motion blur cannot turn into stepped rings. */
export function softDisc(c: C, cx: number, cy: number, R: number, hex: string, a: number, soft = 320) {
  if (R <= 0 || a <= 0) return;
  const g = c.createRadialGradient(cx, cy, Math.max(0, R - soft), cx, cy, R);
  g.addColorStop(0, rgb(hex, a)); g.addColorStop(1, rgb(hex, 0));
  c.fillStyle = g; c.fillRect(0, 0, 1080, 1920);
}
/** The same colour kept only outside that disc (soft inner rim), so an old flood never mixes into the new one. */
export function outsideDisc(c: C, cx: number, cy: number, R: number, hex: string, a: number, soft = 320) {
  const g = c.createRadialGradient(cx, cy, Math.max(0, R - soft), cx, cy, Math.max(1, R));
  g.addColorStop(0, rgb(hex, 0)); g.addColorStop(1, rgb(hex, a));
  c.fillStyle = g; c.fillRect(0, 0, 1080, 1920);
}

/** An enamel tile wall washing in with a bright front from (cx, cy): a colour flood that keeps the station's depth. */
export function tileFlood(c: C, fill: string, glow: string, cx: number, cy: number, k: number, a = 1) {
  if (k <= 0 || a <= 0) return;
  c.save(); c.globalAlpha *= a * clamp(k * 1.5);
  c.fillStyle = fill; c.fillRect(0, 0, 1080, 1920);
  for (let row = 0; row < 18; row++) {
    for (let i = -1; i < 7; i++) {
      const x = i * 200 + (row % 2) * 100 + 5, y = row * 110 + 5, h = hash(row, i, 4);
      c.fillStyle = 'rgba(0,0,0,0.13)'; rr(c, x, y + 3, 190, 100, 9); c.fill();
      c.fillStyle = fill; rr(c, x, y, 190, 100, 9); c.fill();
      c.fillStyle = `rgba(255,255,255,${0.04 + 0.08 * h})`; rr(c, x, y, 190, 100, 9); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x + 9, y + 2, 172, 3);
    }
  }
  const g = c.createRadialGradient(cx, cy, 80, cx, cy, 1150);
  g.addColorStop(0, glow); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
  c.fillStyle = g; c.fillRect(0, 0, 1080, 1920);
  if (k < 1) {
    const R = 120 + 1900 * ease.outCubic(clamp(k)), w = c.createRadialGradient(cx, cy, Math.max(0, R - 260), cx, cy, R);
    w.addColorStop(0, 'rgba(255,244,214,0)'); w.addColorStop(0.75, `rgba(255,244,214,${0.55 * (1 - k)})`); w.addColorStop(1, 'rgba(255,244,214,0)');
    c.fillStyle = w; c.fillRect(0, 0, 1080, 1920);
  }
  c.restore();
}

/** A label pinned to a thing in the 3D world: cream pill, coral dot. */
export const tagWidth = (s: string, size = 38) => measure(s, HEAVY, size) + size * 2.35;
export function placeTag(c: C, x: number, y: number, s: string, age: number, size = 38) {
  if (age < 0) return;
  const w = tagWidth(s, size), h = size * 1.8;
  slam(c, x, y, age, w, () => {
    c.fillStyle = 'rgba(2,14,16,0.5)'; rr(c, x - w / 2 + 3, y - h / 2 + 7, w, h, h / 2); c.fill();
    box(c, x - w / 2, y - h / 2, w, h, h / 2, CREAM);
    c.fillStyle = CORAL; c.beginPath(); c.arc(x - w / 2 + size * 0.9, y, size * 0.29, 0, TAU); c.fill();
    text(c, s, x - w / 2 + size * 1.52, y + size * 0.37, size, HEAVY, INK);
  }, 1.3);
}

/** The cream ticket behind a caption chunk: notched ends, a brass hairline. */
export function ticket(c: C, x: number, y: number, w: number, h: number, a: number) {
  const r = 24, n = 14, cy = y + h / 2;
  const path = () => {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, cy - n); c.arc(x + w, cy, n, -Math.PI / 2, Math.PI / 2, true);
    c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
    c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
    c.lineTo(x, cy + n); c.arc(x, cy, n, Math.PI / 2, -Math.PI / 2, true);
    c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r);
    c.closePath();
  };
  c.save(); c.globalAlpha *= a;
  c.save(); c.translate(0, 9); path(); c.fillStyle = 'rgba(2,14,16,0.45)'; c.fill(); c.restore();
  path(); c.fillStyle = CREAM; c.fill();
  c.setLineDash([9, 8]); c.lineWidth = 2; c.strokeStyle = 'rgba(20,80,79,0.35)';
  rr(c, x + 11, y + 9, w - 22, h - 18, 14); c.stroke(); c.setLineDash([]);
  c.restore();
}
