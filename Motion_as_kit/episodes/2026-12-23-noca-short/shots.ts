// The beats of the Short, one function each: (context, time, word anchors). Each draws the stage only (backdrop, bug, badge and
// captions are the plate's). Pure functions of time; the app screens are ILLUSTRATIONs.
import { clamp, ease, lerp, TAU } from '@engine/util';
import { ob, pr, rgb, rr, star } from '@kit/_ui';
import { subscribe } from '@kit/_subscribe';
import {
  ASH, BLACK, BOLD, BONE, COND, CX, CYAN, GRAPH, H, INK, MED, MONO, MONOB, RED, W, YEL,
  bar, box, brackets, chip, cursor, para, reticle, ripple, shadow, slant, targetLock, text, tick, tw, type C,
} from '@ep/art';
import { AIM, CANCEL, POP, POP_BAR, SAVE, WIN, mailWindow, popup } from '@ep/ui';
export type Anchors = Record<string, number>;
type P2 = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };
/** world -> screen: screen = world * z + (ox, oy) */
type Map2 = { z: number; ox: number; oy: number };

const lin = (x: number) => x;
const inOut = ease.inOutCubic, outC = ease.outCubic, inC = ease.inCubic, inOutSine = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;
const lerpRect = (a: Rect, b: Rect, k: number): Rect => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) });
const lerpMap = (a: Map2, b: Map2, k: number): Map2 => ({ z: lerp(a.z, b.z, k), ox: lerp(a.ox, b.ox, k), oy: lerp(a.oy, b.oy, k) });
/** a slam: from `from` x size down to 1 with a little overshoot */
const slam = (t: number, at: number, from = 1.8, d = 0.22) => lerp(from, 1, ease.outBack(clamp((t - at) / d), 1.6));
/** draw `fn` scaled by s around (x, y) */
function scaled(c: C, x: number, y: number, s: number, fn: () => void) { c.save(); c.translate(x, y); c.scale(s, s); c.translate(-x, -y); fn(); c.restore(); }
/** a kick that decays from `amp` at t0 */
const kick = (t: number, t0: number, amp: number, hl = 0.08) => (t >= t0 ? amp * Math.pow(0.5, (t - t0) / hl) : 0);

export function flashWhite(c: C, t: number, at: number, a: number) {
  if (t < at || t > at + 0.5) return;
  c.fillStyle = `rgba(235,246,255,${a * Math.exp(-(t - at) / 0.085)})`; c.fillRect(-100, -100, W + 200, H + 200);
}

/** a screenshot: only the captured window flashes */
function shutter(c: C, t: number, at: number, a: number) {
  if (t < at || t > at + 0.5) return;
  rr(c, WIN.x, WIN.y, WIN.w, WIN.h, 30); c.fillStyle = `rgba(235,246,255,${a * Math.exp(-(t - at) / 0.085)})`; c.fill();
}

/** a short entrance: `fn` slides the last (dx, dy) px into place while fading in (k 0..1) */
function enter(c: C, k: number, dx: number, dy: number, fn: () => void) {
  if (k <= 0) return;
  c.save(); c.globalAlpha *= clamp(k); c.translate(dx * (1 - k), dy * (1 - k)); fn(); c.restore();
}

function dimAll(c: C, a: number) {
  if (a <= 0) return;
  c.fillStyle = `rgba(4,8,22,${a})`; c.fillRect(-400, -400, W + 800, H + 800);
}

/** a screenshot being taken: corner brackets snapping onto the window */
function viewfinder(c: C, t: number, at: number, until: number) {
  if (t < at || t > until) return;
  const k = pr(t, at, at + 0.22);
  const m = 18 + 90 * (1 - k);
  c.save(); c.globalAlpha *= clamp(k * 3) * (1 - pr(t, until - 0.18, until, lin));
  brackets(c, WIN.x - m, WIN.y - m, WIN.w + 2 * m, WIN.h + 2 * m, 72, CYAN, 10);
  c.restore();
}

function shotChip(c: C, t: number, at: number, label: string, col: string, until: number) {
  if (t < at || t > until) return;
  const k = ob(pr(t, at, at + 0.26, lin));
  chip(c, label, 306, WIN.y + WIN.h + 4, 37, { fill: INK, col, line: col, cam: true, sc: Math.max(0.01, k), a: 1 - pr(t, until - 0.15, until, lin) });
}

/** the screen being read: a sweep down the window, then the elements it found */
function scan(c: C, t: number, at: number, until: number, found: Rect[] = FOUND_BEFORE) {
  if (t < at || t > until) return;
  const k = pr(t, at, at + 0.55, inOutSine);
  const y = WIN.y + WIN.h * k;
  c.save(); c.globalAlpha *= 1 - pr(t, until - 0.2, until, lin);
  if (k < 1) {
    const g = c.createLinearGradient(0, y - 150, 0, y);
    g.addColorStop(0, rgb(CYAN, 0)); g.addColorStop(1, rgb(CYAN, 0.3));
    c.fillStyle = g; c.fillRect(WIN.x, Math.max(WIN.y, y - 150), WIN.w, y - Math.max(WIN.y, y - 150));
    c.fillStyle = CYAN; c.fillRect(WIN.x - 14, y - 3, WIN.w + 28, 7);
  }
  c.strokeStyle = '#0C9CC4'; c.lineWidth = 3.5; c.setLineDash([14, 10]);
  for (const r of found) {
    if (y < r.y + r.h * 0.6) continue;
    c.strokeRect(r.x, r.y, r.w, r.h);
    c.fillStyle = '#0C9CC4';
    for (const [px, py] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]] as const) c.fillRect(px - 6, py - 6, 12, 12);
  }
  c.restore();
}
/** what the first screenshot holds, and what the one after the refusal holds */
const FOUND_BEFORE: Rect[] = [
  { x: WIN.x + 24, y: WIN.y + 104, w: 620, h: 60 }, { x: WIN.x + 24, y: WIN.y + 190, w: 450, h: 60 },
  { x: WIN.x + 24, y: WIN.y + 290, w: 710, h: 164 }, { x: SAVE.x - SAVE.w / 2 - 12, y: SAVE.y - SAVE.h / 2 - 12, w: SAVE.w + 24, h: SAVE.h + 24 },
];
const FOUND_AFTER: Rect[] = [
  { x: POP.x + 10, y: POP.y + 10, w: POP.w - 20, h: POP_BAR - 14 }, { x: POP.x + 60, y: POP.y + 196, w: POP.w - 120, h: 116 },
  { x: CANCEL.x - CANCEL.w / 2 - 12, y: SAVE.y - 60, w: CANCEL.w + 24, h: 120 }, { x: SAVE.x - 162, y: SAVE.y - 60, w: 324, h: 120 },
];

// ================================================================== 0 · the hook: it picked a button, then a window covered it
const HOOK1 = 'IT PICKED', HOOK2 = 'A BUTTON';
function hookHeadline(c: C, t: number, T: Anchors) {
  const swap = T.then! - 0.08;
  if (t < swap) {
    const out = pr(t, swap - 0.1, swap, inC);
    c.save(); c.globalAlpha *= 1 - out; c.translate(0, -60 * out);
    // types fast from 0.5 s once the cold open has left; BUTTON lands as one whole word (half-typed it reads wrong on a freeze-frame)
    const popAt = 0.5 + (HOOK1.length + 3) / 30 - 1e-6, popped = t >= popAt;
    const n = Math.floor((t - 0.5) * 30) + 1;
    const n2 = popped ? HOOK2.length : Math.min(n - HOOK1.length - 1, 2);
    bar(c, HOOK1, CX, 314, 116, 'navy', { n: Math.min(n, HOOK1.length), caret: n2 <= 0 });
    const line2 = popped ? { pop: { at: 2, s: 0.76 + 0.24 * ob((t - popAt) / 0.18) } } : { n: n2, caret: true };
    scaled(c, CX, 397, 1 + kick(t, T.button!, 0.1), () => bar(c, HOOK2, CX, 449, 138, 'yellow', line2));
    c.restore();
  } else {
    if (t >= swap + 0.02) scaled(c, CX, 267, slam(t, swap + 0.02, 1.25, 0.18), () => bar(c, 'THEN A WINDOW', CX, 300, 96, 'navy'));
    const at = T.popup! - 0.02;
    if (t >= at) scaled(c, CX, 397, slam(t, at, 1.35), () => bar(c, 'COVERED IT', CX, 444, 138, 'red'));
  }
}

/** the pointer of the hook: down the window from the upper right, resting exactly on the aim */
function hookCursor(t: number, T: Anchors): P2 {
  const k = inOut(clamp((t + 0.5) / (T.screen! + 0.72 + 0.5)));
  const bend = Math.sin(Math.PI * k);
  return { x: lerp(806, AIM.x, k) - 90 * bend, y: lerp(628, AIM.y, k) + 30 * bend };
}

export function hook(c: C, t: number, T: Anchors) {
  const pop = T.popup!;
  c.save();
  const z = 1 + 0.012 * inOutSine(clamp((t + 0.6) / 3.8));
  c.translate(AIM.x, AIM.y); c.scale(z, z); c.translate(-AIM.x, -AIM.y);
  mailWindow(c, { glow: pr(t, T.button! - 0.04, T.button! + 0.14) * (1 - pr(t, pop - 0.1, pop)) });
  scan(c, t, T.screen!, T.picked! + 0.2);
  viewfinder(c, t, T.looked!, T.picked! + 0.15);
  shutter(c, t, T.looked!, 0.5);
  shotChip(c, t, T.looked! + 0.04, 'SCREENSHOT', CYAN, T.then! + 0.1);
  if (t > pop - 0.06) {
    dimAll(c, 0.64 * pr(t, pop - 0.06, pop + 0.08, lin));
    const k = pr(t, pop - 0.06, pop + 0.2, lin);
    const hop = -34 * Math.sin(Math.PI * pr(t, T.jumped!, T.jumped! + 0.3, lin));
    c.save(); c.globalAlpha = clamp(k * 3);
    scaled(c, POP.x + POP.w / 2, POP.y + POP.h / 2, lerp(1.5, 1, ease.outBack(k, 2.1)), () => { c.translate(0, hop); popup(c); });
    c.restore();
    const ring = pr(t, pop + 0.04, pop + 0.45, lin);
    if (ring > 0 && ring < 1) {
      const g = 90 * outC(ring);
      c.strokeStyle = rgb(RED, 1 - ring); c.lineWidth = 16 * (1 - ring) + 2;
      rr(c, POP.x - g, POP.y - g, POP.w + 2 * g, POP.h + 2 * g, 34 + g); c.stroke();
    }
  }
  if (t >= T.picked!) {
    // the lock on the button; after the pop-up the same spot holds "Delete all"
    const k = pr(t, T.picked!, T.button!);
    const late = t >= T.jumped!;
    const s = 1 + kick(t, T.button!, 0.12, 0.06) + (late ? 0.035 * Math.sin((t - T.jumped!) * 9) : 0);
    scaled(c, SAVE.x, SAVE.y, s, () => targetLock(c, SAVE.x, SAVE.y, SAVE.w, SAVE.h, k, late ? RED : YEL));
  }
  const p = hookCursor(t, T);
  cursor(c, p.x, p.y, 1.75);
  c.restore();
  // same pixel, a different window
  const s = pr(t, T.front! - 0.35, T.front! - 0.13, lin);
  if (s > 0) {
    c.strokeStyle = YEL; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(716, 1110); c.lineTo(lerp(716, 750, s), lerp(1110, 1072, s)); c.stroke();
    scaled(c, 575, 1125, Math.max(0.01, ob(s)), () => {
      box(c, 430, 1093, 290, 64, 32, YEL);
      slant(c, 'SAME SPOT', 575, 1140, 46, COND, INK, 'center', 1);
    });
  }
  flashWhite(c, t, pop, 0.2);
  // frame 0 is the payoff (a cold open on the ruling, also where the loop lands); it pops forward and fades as the headline types
  const gone = pr(t, 0.4, 0.58, inC);
  if (gone < 1) {
    c.save(); c.globalAlpha *= 1 - gone; c.translate(CX, 780); c.scale(1 + 0.25 * gone, 1 + 0.25 * gone); c.translate(-CX, -780);
    decision(c, t, -1, 780);
    c.restore();
  }
  hookHeadline(c, t, T);
}

// ================================================================== 1 · slow-motion replay: a blind click would hit "Delete all"
const RFRAME: Rect = { x: 40, y: 300, w: 860, h: 884 };
function replayMap(t: number, T: Anchors): Map2 {
  const z = lerp(1.98, 2.2, inOutSine(pr(t, T.blind! - 0.4, T.nvidia! + 0.1, lin)));
  return { z, ox: 470 - (SAVE.x + 14) * z, oy: 790 - (SAVE.y - 34) * z };
}

/** a rounded window onto the world, through `m` */
function framed(c: C, r: Rect, m: Map2, radius: number, border: string, lw: number, draw: () => void) {
  c.save(); c.translate(r.x, r.y); c.scale(r.w / 600, r.h / 600); shadow(c, 0, 0, 600, 600, radius, 0.55, 22, 30); c.restore();
  c.save();
  rr(c, r.x, r.y, r.w, r.h, radius); c.fillStyle = '#0B1530'; c.fill(); c.clip();
  c.translate(m.ox, m.oy); c.scale(m.z, m.z);
  draw();
  c.restore();
  rr(c, r.x, r.y, r.w, r.h, radius); c.strokeStyle = border; c.lineWidth = lw; c.stroke();
}

const nowScreen = (c: C, hot = 0, soft = 0) => { mailWindow(c, { shade: false }); dimAll(c, 0.6); popup(c, { hot, soft }); };

function glowLine(c: C, x0: number, y0: number, x1: number, y1: number, col: string) {
  c.lineCap = 'butt';
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = rgb(col, 0.28); c.lineWidth = 18; c.stroke();
  c.strokeStyle = col; c.lineWidth = 5; c.stroke();
}

/** the lower third: what WOULD happen (slides out as the check arrives) */
function lowerThird(c: C, t: number, T: Anchors) {
  const u = pr(t, T.would! - 0.06, T.would! + 0.2), out = pr(t, T.nvidia! + 0.04, T.nvidia! + 0.28, inC);
  if (u <= 0 || out >= 1) return;
  c.save(); c.globalAlpha *= u * (1 - out); c.translate(-220 * (1 - u) - 220 * out, 0);
  para(c, 66, 1036, 330, 64, 14); c.fillStyle = YEL; c.fill();
  slant(c, 'PROJECTION', 96, 1085, 46, COND, INK, 'left', 4);
  para(c, 54, 1110, 834, 108, 20); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
  para(c, 44, 1098, 834, 108, 20);
  const gr = c.createLinearGradient(0, 1098, 0, 1206); gr.addColorStop(0, '#F2453F'); gr.addColorStop(1, '#C3201C');
  c.fillStyle = gr; c.fill();
  const s = 'A BLIND CLICK: DELETE ALL', size = Math.min(72, (72 * 766) / tw(s, COND, 72, 1));
  slant(c, s, 470, 1178, size, COND, '#FFFFFF', 'center', 1);
  c.restore();
}

export function replay(c: C, t: number, T: Anchors) {
  const m = replayMap(t, T), hit = T.hit!;
  const p = { x: m.ox + AIM.x * m.z, y: m.oy + AIM.y * m.z };
  // the graphics over the replay clear before the frame shrinks into the check
  const gone = pr(t, T.nvidia! - 0.42, T.nvidia! - 0.24, inC);
  // rack focus onto the button: the message goes soft (it sharpens again as the frame shrinks into the check)
  framed(c, RFRAME, m, 36, rgb(BONE, 0.5), 3, () => nowScreen(c, pr(t, hit - 0.02, hit + 0.08), 9 * pr(t, T.blind! - 0.3, T.blind! + 0.25)));
  // focus on the button: the rest of the pop-up falls back
  c.save(); rr(c, RFRAME.x, RFRAME.y, RFRAME.w, RFRAME.h, 36); c.clip();
  c.globalAlpha = 1 - gone;
  const top = c.createLinearGradient(0, RFRAME.y, 0, p.y - 120);
  top.addColorStop(0, 'rgba(4,8,22,0.86)'); top.addColorStop(0.55, 'rgba(4,8,22,0.66)'); top.addColorStop(1, 'rgba(4,8,22,0)');
  c.fillStyle = top; c.fillRect(RFRAME.x, RFRAME.y, RFRAME.w, p.y - 120 - RFRAME.y);
  const g = c.createRadialGradient(p.x - 150, p.y - 20, 300, p.x - 150, p.y - 20, 760);
  g.addColorStop(0, 'rgba(4,8,22,0)'); g.addColorStop(1, 'rgba(4,8,22,0.7)');
  c.fillStyle = g; c.fillRect(RFRAME.x, RFRAME.y, RFRAME.w, RFRAME.h);
  c.restore();
  c.save(); c.globalAlpha = 1 - gone;
  brackets(c, RFRAME.x + 16, RFRAME.y + 16, RFRAME.w - 32, RFRAME.h - 32, 62, YEL, 9);
  c.restore();
  // the slow-motion tag
  const k = pr(t, T.blind! - 0.25, T.blind! - 0.02) * (1 - gone);
  c.save(); c.globalAlpha *= k; c.translate(-220 * (1 - k), 0);
  para(c, 68, 330, 396, 72, 16); c.fillStyle = 'rgba(7,16,31,0.94)'; c.fill(); c.strokeStyle = YEL; c.lineWidth = 3; c.stroke();
  c.fillStyle = YEL;
  for (const x0 of [106, 134]) { c.beginPath(); c.moveTo(x0, 366); c.lineTo(x0 + 26, 348); c.lineTo(x0 + 26, 384); c.closePath(); c.fill(); }
  slant(c, 'SLOW-MO', 184, 384, 52, COND, BONE, 'left', 2);
  c.restore();
  // offside lines through the click point
  const l = pr(t, T.blind!, T.blind! + 0.42) * (1 - gone);
  if (l > 0) {
    const tilt = -0.045;
    glowLine(c, p.x - 1000 * l, p.y - 1000 * l * tilt, p.x + 1000 * l, p.y + 1000 * l * tilt, CYAN);
    glowLine(c, p.x, p.y - 620 * l, p.x, p.y + 300 * l, CYAN);
    for (let i = -9; i <= 9; i++) { if (!i || Math.abs(i * 70) > 1000 * l) continue; c.fillStyle = CYAN; c.fillRect(p.x + i * 70 - 2, p.y + i * 70 * tilt - 13, 4, 26); }
  }
  // the projected click: down the dotted path onto "Delete all"
  const from = { x: p.x + 74, y: p.y - 330 };
  const q = inOutSine(pr(t, T.click2! - 0.45, hit, lin));
  const cp = { x: lerp(from.x, p.x, q), y: lerp(from.y, p.y, q) };
  if (t < hit) {
    c.save(); c.setLineDash([4, 22]); c.lineDashOffset = -t * 90; c.lineCap = 'round'; c.strokeStyle = YEL; c.lineWidth = 9;
    c.beginPath(); c.moveTo(cp.x, cp.y); c.lineTo(p.x, p.y); c.stroke(); c.restore();
  }
  if (l > 0) reticle(c, p.x, p.y, 40 + 6 * Math.sin(t * 8), t >= hit ? RED : YEL, t * 0.9, l);
  for (let i = 0; i < 3; i++) ripple(c, p.x, p.y, t - hit - i * 0.13, i === 1 ? BONE : RED, 30, 250, 0.62, 18);
  cursor(c, cp.x, cp.y, 2.5, kick(t, hit, 1, 0.12));
  lowerThird(c, t, T);
  flashWhite(c, t, hit, 0.18);
}

// ================================================================== 2 · the check: the window it saw, then covered, so no click
/** the two windows as stacked layers (screen = [a c e; b d f] world): the draft on the floor plane, the other app `LIFT` px above */
type Mat = { a: number; b: number; c: number; d: number; e: number; f: number };
const FLAT: Mat = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, ISO: Mat = { a: 0.87, b: 0, c: -0.2175, d: 0.539, e: 256.7, f: 457.4 };
const LIFT = 320;
const lerpMat = (m: Mat, n: Mat, k: number): Mat => ({ a: lerp(m.a, n.a, k), b: lerp(m.b, n.b, k), c: lerp(m.c, n.c, k), d: lerp(m.d, n.d, k), e: lerp(m.e, n.e, k), f: lerp(m.f, n.f, k) });
const onMat = (m: Mat, x: number, y: number, lift = 0): P2 => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f - lift });
/** draw in world px on the plane `m`, raised `lift` screen px */
function onPlane(c: C, m: Mat, lift: number, fn: () => void) { c.save(); c.transform(m.a, m.b, m.c, m.d, m.e, m.f - lift); fn(); c.restore(); }

/** a slanted name tag centred on (CX, cy) */
function pill(c: C, s: string, cy: number, fill: string, col: string, sc: number) {
  const w = tw(s, COND, 48, 2) + 60;
  scaled(c, CX, cy, sc, () => {
    para(c, CX - w / 2 - 6, cy - 34, w, 68, 14); c.fillStyle = fill; c.fill();
    slant(c, s, CX, cy + 17, 48, COND, col, 'center', 2);
  });
}

function decision(c: C, t: number, at: number, cy = 716) {
  const k = pr(t, at - 0.11, at + 0.01, lin);
  if (k <= 0) return;
  c.save(); c.globalAlpha *= clamp(k * 2.4);
  // the stamp lands with a small settle
  const settle = t > at ? 1 - 0.05 * Math.exp(-(t - at) / 0.07) * Math.sin((t - at) * 30) : 1;
  c.translate(CX, cy); c.rotate(-0.065); const s = lerp(1.35, 1, inC(k)) * (1 + 0.012 * Math.max(0, t - at)) * settle; c.scale(s, s);
  box(c, -434, -176, 896, 410, 14, 'rgba(0,0,0,0.42)');
  para(c, -196, -268, 372, 80, 16); c.fillStyle = YEL; c.fill();
  slant(c, 'DECISION', -2, -208, 66, COND, INK, 'center', 6);
  c.beginPath(); c.rect(-448, -198, 896, 410);
  const g = c.createLinearGradient(0, -198, 0, 212); g.addColorStop(0, '#F4463F'); g.addColorStop(1, '#BE1C19');
  c.fillStyle = g; c.fill();
  for (const y of [-198, 184]) {
    c.save(); c.beginPath(); c.rect(-448, y, 896, 28); c.clip(); c.fillStyle = YEL; c.fillRect(-448, y, 896, 28); c.fillStyle = INK;
    for (let x = -520; x < 520; x += 66) { para(c, x + ((t * 60) % 66), y, 33, 28, 24); c.fill(); }
    c.restore();
  }
  slant(c, 'CLICK', 0, -20, 196, COND, '#FFFFFF', 'center', 6);
  slant(c, 'REFUSED', 0, 158, 196, COND, '#FFFFFF', 'center', 4);
  c.restore();
}

export function varCheck(c: C, t: number, T: Anchors) {
  const nv = T.nvidia!, iff = T.iff!, covers = T.covers!, refused = T.refused!;
  // the replay pulls back to the whole screen while the other window rewinds off: the window the agent saw
  const m = pr(t, nv - 0.24, nv + 0.22, inOut);
  const away = pr(t, nv - 0.14, nv + 0.34, inC);
  // the screen splits into layers, and the other app's window drops in between the click and the button
  const k = pr(t, iff - 0.06, iff + 0.36, inOut);
  const drop = pr(t, T.window3! - 0.04, covers + 0.08, lin);
  const cov = pr(t, covers - 0.08, covers + 0.14, lin);
  const mat = lerpMat(FLAT, ISO, k), lift = LIFT * k;
  const p1 = onMat(mat, AIM.x, AIM.y, lift), p0 = onMat(mat, AIM.x, AIM.y);
  if (t < nv + 0.36) {
    const mw = lerpMap(replayMap(t, T), { z: 1, ox: 0, oy: 0 }, m), r = lerpRect(RFRAME, { x: -60, y: 200, w: 1200, h: 1080 }, m);
    c.save(); c.globalAlpha = 1 - m; rr(c, r.x, r.y, r.w, r.h, 36); c.fillStyle = '#0B1530'; c.fill(); c.restore();
    c.save(); if (m < 1) { rr(c, r.x, r.y, r.w, r.h, 36); c.clip(); }
    c.translate(mw.ox, mw.oy); c.scale(mw.z, mw.z);
    mailWindow(c);
    if (away < 1) {
      rr(c, WIN.x, WIN.y, WIN.w, WIN.h, 30); c.fillStyle = `rgba(4,8,22,${0.6 * (1 - away)})`; c.fill();
      c.globalAlpha *= 1 - pr(t, nv - 0.1, nv + 0.22, lin); c.translate(0, -220 * away); popup(c, { soft: 9 * (1 - m) });
    }
    c.restore();
    if (m < 1) { rr(c, r.x, r.y, r.w, r.h, 36); c.strokeStyle = rgb(BONE, 0.5 * (1 - m)); c.lineWidth = 3; c.stroke(); }
    cursor(c, mw.ox + AIM.x * mw.z, mw.oy + AIM.y * mw.z, lerp(2.5, 1.75, m));
  } else {
    // the floor plane: the draft, where the agent means to click, and the part the other window covers
    if (k > 0) onPlane(c, mat, -16 * k, () => box(c, WIN.x, WIN.y, WIN.w, WIN.h, 30, '#8794B4'));
    onPlane(c, mat, 0, () => {
      mailWindow(c);
      if (cov > 0) {
        c.save(); rr(c, WIN.x, WIN.y, WIN.w, WIN.h, 30); c.clip();
        rr(c, POP.x, POP.y, POP.w, POP.h, 30); c.fillStyle = rgb(RED, 0.3 * cov); c.fill();
        c.restore();
        rr(c, POP.x, POP.y, POP.w, POP.h, 30); c.strokeStyle = rgb(RED, cov); c.lineWidth = 7; c.setLineDash([22, 14]); c.lineDashOffset = -t * 60; c.stroke(); c.setLineDash([]);
      }
      const seen = pr(t, T.noca! - 0.1, T.noca! + 0.3);
      if (seen > 0) {
        c.save(); c.globalAlpha = seen; rr(c, WIN.x - 10, WIN.y - 10, WIN.w + 20, WIN.h + 20, 38);
        c.strokeStyle = CYAN; c.lineWidth = 7; c.setLineDash([34, 18]); c.lineDashOffset = -t * 50; c.stroke(); c.restore();
        targetLock(c, SAVE.x, SAVE.y, SAVE.w, SAVE.h, seen, YEL);
      }
    });
    if (cov > 0) {
      c.save(); c.strokeStyle = rgb('#BFD8FF', 0.4 * cov); c.lineWidth = 3; c.setLineDash([6, 12]);
      for (const [x, y] of [[POP.x, POP.y], [POP.x + POP.w, POP.y], [POP.x, POP.y + POP.h], [POP.x + POP.w, POP.y + POP.h]] as const) {
        const a = onMat(mat, x, y, lift), b = onMat(mat, x, y);
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
      c.restore();
    }
    // the line from the pointer down to the button it chose
    const ray = pr(t, iff + 0.12, iff + 0.44);
    if (ray > 0) {
      c.save(); c.strokeStyle = YEL; c.lineWidth = 8; c.lineCap = 'round'; c.setLineDash([2, 20]); c.lineDashOffset = -t * 80;
      c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p1.x, lerp(p1.y, p0.y, ray)); c.stroke(); c.setLineDash([]);
      if (ray >= 1) { c.fillStyle = YEL; c.beginPath(); c.ellipse(p0.x, p0.y, 15, 9, 0, 0, TAU); c.fill(); }
      c.restore();
    }
    if (drop > 0) {
      const dy = -220 * (1 - ease.outBack(drop, 1.1));
      c.save(); c.globalAlpha *= clamp(drop * 3);
      onPlane(c, mat, lift - dy - 16 * k, () => box(c, POP.x, POP.y, POP.w, POP.h, 30, '#0E1630'));
      onPlane(c, mat, lift - dy, () => popup(c, { shade: false }));
      c.restore();
    }
    // the hit test: the pointer lands on the other window
    for (let i = 0; i < 2; i++) ripple(c, p1.x, p1.y, t - T.check! - i * 0.14, CYAN, 16, 150, 0.55, 12);
    for (let i = 0; i < 3; i++) ripple(c, p1.x, p1.y, t - T.button3! - i * 0.14, i === 1 ? BONE : RED, 24, 190, 0.6, 16);
    if (cov > 0) reticle(c, p1.x, p1.y, 46 + 5 * Math.sin(t * 8), RED, t * 0.9, cov);
    cursor(c, p1.x, p1.y, 1.75);
  }
  // whose window it is, above the stack
  const on = pr(t, nv + 0.08, nv + 0.34), off = 1 - pr(t, T.click3! - 0.2, T.click3! - 0.02, lin);
  if (on > 0 && off > 0) {
    c.save(); c.globalAlpha = off;
    if (t < covers - 0.02) pill(c, 'WINDOW IT SAW', 436, CYAN, INK, Math.max(0.01, ob(on)));
    else pill(c, 'NOW COVERED', 436, RED, '#FFFFFF', slam(t, covers - 0.02, 1.35));
    c.restore();
  }
  // the header
  if (t >= nv - 0.05) {
    if (t < covers - 0.02) {
      enter(c, pr(t, nv, nv + 0.24), -220, 0, () => scaled(c, CX, 290, 1 + kick(t, T.noca!, 0.1), () => bar(c, 'NOCA CHECKS', CX, 330, 112, 'yellow')));
    } else scaled(c, CX, 290, slam(t, covers - 0.02, 1.35), () => bar(c, 'WINDOW COVERED', CX, 330, 112, 'red'));
  }
  // the limit of the check, stated on screen at reading size for over 3 s
  const note = pr(t, iff - 0.12, iff + 0.04);
  if (note > 0) {
    c.save(); c.globalAlpha *= note; c.translate(0, 24 * (1 - note));
    box(c, CX - 340, 1092, 680, 122, 26, 'rgba(7,16,31,0.96)', CYAN, 3);
    text(c, 'Window screenshots only.', CX, 1142, 44, BOLD, BONE, 'center');
    text(c, 'App content is not checked.', CX, 1195, 44, BOLD, BONE, 'center');
    c.restore();
  }
  // the agent's click heads for the covered spot and waits there to be judged... then the ruling slams down on it
  const fly = pr(t, T.click3! - 0.5, T.click3! - 0.05, outC);
  if (fly > 0 && t < refused + 0.06) {
    const x = p1.x + 60, y = p1.y - 96, bob = fly >= 1 ? 3 * Math.sin((t - T.click3!) * 11) : 0;
    c.save(); c.globalAlpha *= clamp(fly * 4);
    c.translate(lerp(x + 210, x, fly), lerp(y - 180, y, fly) - 50 * Math.sin(Math.PI * fly) + bob); c.rotate(-0.12);
    box(c, -140, -48, 280, 96, 22, 'rgba(0,0,0,0.35)');
    box(c, -146, -58, 280, 96, 22, YEL, INK, 5);
    cursor(c, -118, -42, 1.05);
    text(c, 'CLICK', 30, 6, 46, MONOB, INK, 'center');
    c.restore();
  }
  decision(c, t, refused);
  flashWhite(c, t, covers - 0.02, 0.2);
  lowerThird(c, t, T);
}

// ================================================================== 3 · it looks again, then decides
export function again(c: C, t: number, T: Anchors) {
  mailWindow(c);
  dimAll(c, 0.64);
  popup(c);
  shutter(c, t, T.looks!, 0.5);
  viewfinder(c, t, T.looks! - 0.04, 99);
  scan(c, t, T.again!, T.then4! + 0.3, FOUND_AFTER);
  shotChip(c, t, T.looks!, 'SCREENSHOT', YEL, 99);
  // the old lock lets go: it was chosen before the other window arrived
  const b = pr(t, T.looks! - 0.04, T.looks! + 0.3, lin);
  if (b < 1) {
    c.save(); c.globalAlpha *= 1 - b;
    targetLock(c, SAVE.x, SAVE.y, SAVE.w, SAVE.h, 1 - 0.9 * outC(b), RED);
    c.restore();
  }
  // off the button, up into empty space: nothing is clicked
  const k = pr(t, T.then4! - 0.02, T.then4! + 0.52, inOut);
  const bend = Math.sin(Math.PI * k);
  const bob = k >= 1 ? Math.sin((t - T.then4!) * 4) * 4 : 0;
  cursor(c, lerp(AIM.x, 806, k) + 70 * bend, lerp(AIM.y, 546, k) + bob, 1.75);
  const dk = pr(t, T.decides! - 0.06, T.decides! + 0.18, lin);
  // the dots end in a tick: it decided
  const done = pr(t, T.decides! + 0.35, T.decides! + 0.49, lin);
  if (dk > 0) scaled(c, 786, 560, Math.max(0.01, ob(dk)), () => {
    c.translate(0, -164);
    box(c, 370, 586, 400, 82, 41, BONE);
    c.beginPath(); c.moveTo(706, 662); c.lineTo(742, 662); c.lineTo(786, 712); c.fillStyle = BONE; c.fill();
    slant(c, done > 0 ? 'DECIDED' : 'DECIDING', 406, 646, 52, COND, INK, 'left', 2);
    if (done > 0) scaled(c, 690, 627, 1 + 0.3 * (1 - done), () => tick(c, 690, 627, 24, INK, 11, done));
    else for (let i = 0; i < 3; i++) {
      c.fillStyle = INK; c.beginPath();
      c.arc(652 + i * 36, 628 - 12 * Math.max(0, Math.sin((t - T.decides!) * 9 - i * 0.9)), 10, 0, TAU); c.fill();
    }
  });
  bar(c, 'IT LOOKS AGAIN', CX, 378, 118, 'navy', { n: Math.floor((t - (T.it4! - 0.5)) * 40) });
}

// ================================================================== 4 · the scoreboard: five controls outside the model
const CONTROLS = ['KEYS STAY OUT', 'WINDOW CHECK', 'EXACT APPROVALS', 'NO BLIND REPEATS', 'EVIDENCE CHECK'];
export function board(c: C, t: number, T: Anchors) {
  const at = T.thats! - 0.26;
  // on "outside the model" the board leans in and a highlight runs down the five rows
  const push = pr(t, T.outside!, T.your! - 0.13, inOutSine);
  c.save(); c.translate(CX, 686); c.scale(1 + 0.05 * push, 1 + 0.05 * push); c.translate(-CX, -686);
  scaled(c, CX, 308, 1 + kick(t, T.five!, 0.09), () => {
    enter(c, pr(t, at - 0.06, at + 0.2), -220, 0, () => bar(c, '5 CONTROLS', CX, 358, 166, 'yellow'));
  });
  enter(c, pr(t, at + 0.04, at + 0.3), 220, 0, () => bar(c, 'OUTSIDE THE MODEL', CX, 468, 88, 'navy'));
  const ul = pr(t, T.outside! - 0.05, T.outside! + 0.3);
  if (ul > 0) { c.fillStyle = CYAN; para(c, CX - 300, 489, 600 * ul, 10, 3); c.fill(); }
  CONTROLS.forEach((name, i) => {
    const k = pr(t, at + 0.08 + i * 0.085, at + 0.4 + i * 0.085);
    if (k <= 0) return;
    const y = 506 + i * 126, h = 108;
    const lit = i === 1 ? pr(t, T.one! - 0.04, T.one! + 0.1, lin) : 0;
    const other = i !== 1 ? pr(t, T.one! - 0.04, T.one! + 0.1, lin) : 0;
    const since = t - (T.outside! + i * 0.1);
    const sweep = since > 0 ? Math.min(1, since / 0.05) * Math.exp(-since / 0.24) : 0;
    enter(c, k, 220, 0, () => {
      c.translate(14 * sweep, 0);
      scaled(c, CX, y + h / 2, 1 + (i === 1 ? 0.035 * lit + kick(t, T.one!, 0.08) : 0), () => {
        para(c, 62, y + 11, 806, h, 20); c.fillStyle = 'rgba(0,0,0,0.36)'; c.fill();
        para(c, 54, y, 806, h, 20); c.fillStyle = lit > 0.5 ? YEL : '#13223F'; c.fill();
        c.strokeStyle = lit > 0.5 ? '#FFF6B8' : GRAPH; c.lineWidth = 3; c.stroke();
        para(c, 54, y, 116, h, 20); c.fillStyle = lit > 0.5 ? INK : GRAPH; c.fill();
        slant(c, String(i + 1), 122, y + 84, 82, COND, lit > 0.5 ? YEL : BONE, 'center');
        c.save(); c.globalAlpha *= 1 - 0.3 * other * (1 - sweep);
        slant(c, name, 204, y + 79, 61, COND, lit > 0.5 ? INK : BONE, 'left', 1.5);
        c.restore();
        if (sweep > 0.01) {
          para(c, 54, y, 806, h, 20); c.fillStyle = rgb(CYAN, 0.3 * sweep); c.fill();
          c.strokeStyle = rgb(CYAN, sweep); c.lineWidth = 8; c.stroke();
        }
      });
      if (i === 1 && lit > 0) {
        // a small lock on the row: the same target as on the button
        c.save(); c.translate(806, y + 54); c.scale(0.5, 0.5);
        targetLock(c, 0, 0, 92, 62, 1 - 0.1 * (0.5 + 0.5 * Math.sin(t * 7)), INK);
        c.restore();
      } else tick(c, 824, y + 54, 22, CYAN, 9, pr(t, T.controls! + 0.15 + i * 0.16, T.controls! + 0.4 + i * 0.16, lin));
    });
  });
  c.restore();
  // the last three controls are not there when another agent drives NOCA's controllers
  const note = pr(t, at + 0.5, at + 0.75);
  if (note > 0) {
    const s = '3–5: NOCA’s own runtime only', w = tw(s, BOLD, 42) + 56;
    c.save(); c.globalAlpha *= note; c.translate(0, 24 * (1 - note));
    box(c, CX - w / 2, 1146, w, 68, 34, 'rgba(7,16,31,0.94)', CYAN, 2.5);
    text(c, s, CX, 1195, 42, BOLD, BONE, 'center');
    c.restore();
  }
}

// ================================================================== 5 · the sandbox: host keys never enter
const CUBE = { x: CX, y: 772, s: 178 };
type V3 = { x: number; y: number; z: number };
function cubeVerts(yaw: number, pitch: number): V3[] {
  return ([[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] as const).map(([a, b, d]) => {
    const X = a * CUBE.s, Y = b * CUBE.s, Z = d * CUBE.s;
    const x1 = X * Math.cos(yaw) + Z * Math.sin(yaw), z1 = -X * Math.sin(yaw) + Z * Math.cos(yaw);
    const y2 = Y * Math.cos(pitch) - z1 * Math.sin(pitch), z2 = Y * Math.sin(pitch) + z1 * Math.cos(pitch);
    const f = 1300 / (1300 + z2);
    return { x: CUBE.x + x1 * f, y: CUBE.y + y2 * f, z: z2 };
  });
}
const FACES = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7]];

function keyIcon(c: C, x: number, y: number, col: string) {
  c.save(); c.strokeStyle = col; c.lineWidth = 12; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.arc(x - 34, y, 21, 0, TAU); c.moveTo(x - 13, y); c.lineTo(x + 52, y); c.moveTo(x + 48, y); c.lineTo(x + 48, y + 22); c.moveTo(x + 24, y); c.lineTo(x + 24, y + 17); c.stroke();
  c.restore();
}

export function sandbox(c: C, t: number, T: Anchors) {
  const start = T.your! - 0.13;
  // the host, outside
  c.save(); c.setLineDash([26, 18]); c.lineDashOffset = -t * 40; c.strokeStyle = rgb(YEL, 0.7); c.lineWidth = 5;
  rr(c, 40, 384, 856, 818, 40); c.stroke(); c.restore();
  box(c, 62, 368, 190, 62, 14, YEL);
  slant(c, 'HOST', 157, 418, 58, COND, INK, 'center', 8);
  const yaw = 0.34 + 0.13 * Math.sin((t - start) * 1.3), pitch = 0.3;
  const V = cubeVerts(yaw, pitch);
  const faces = FACES.map((f) => ({ f, z: f.reduce((a, i) => a + V[i]!.z, 0) / 4 })).sort((a, b) => b.z - a.z);
  const face = (f: number[], fill: string | CanvasGradient, stroke: string, lw: number) => {
    c.beginPath(); f.forEach((i, n) => (n ? c.lineTo(V[i]!.x, V[i]!.y) : c.moveTo(V[i]!.x, V[i]!.y))); c.closePath();
    c.fillStyle = fill; c.fill(); c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke();
  };
  // a soft floor shadow under the box
  const fl = c.createRadialGradient(CX, 1010, 10, CX, 1010, 330);
  fl.addColorStop(0, rgb(CYAN, 0.28)); fl.addColorStop(1, rgb(CYAN, 0));
  c.save(); c.translate(CX, 1010); c.scale(1, 0.24); c.translate(-CX, -1010); c.fillStyle = fl; c.fillRect(CX - 330, 680, 660, 660); c.restore();
  for (const { f } of faces.slice(0, 3)) face(f, rgb(CYAN, 0.07), rgb(CYAN, 0.45), 3);
  // the agent inside
  const ax = CX + 66 * Math.sin((t - start) * 2.3) - 16, ay = CUBE.y + 46 * Math.sin((t - start) * 3.1) - 30;
  const halo = c.createRadialGradient(ax + 24, ay + 36, 4, ax + 24, ay + 36, 130);
  halo.addColorStop(0, rgb(CYAN, 0.45)); halo.addColorStop(1, rgb(CYAN, 0));
  c.fillStyle = halo; c.fillRect(ax - 110, ay - 100, 270, 270);
  cursor(c, ax, ay, 1.6);
  for (const { f } of faces.slice(3)) {
    const g = c.createLinearGradient(V[f[0]!]!.x, V[f[0]!]!.y, V[f[2]!]!.x, V[f[2]!]!.y);
    g.addColorStop(0, rgb('#BDF2FF', 0.2)); g.addColorStop(0.45, rgb('#BDF2FF', 0.03)); g.addColorStop(1, rgb(CYAN, 0.1));
    face(f, g, CYAN, 6);
  }
  const lb = { x: (V[3]!.x + V[2]!.x) / 2, y: (V[3]!.y + V[2]!.y) / 2 };
  box(c, lb.x - 164, lb.y - 30, 328, 72, 16, INK, CYAN, 4);
  slant(c, 'SANDBOX', lb.x, lb.y + 26, 56, COND, CYAN, 'center', 6);
  // the keys fly at the glass and bounce off
  const keys = [
    { label: 'MODEL KEY', from: { x: -260, y: 660 }, hit: { x: 168, y: 714 }, rest: { x: 150, y: 707 }, at: { x: 272, y: 720 }, wall: 'side' },
    { label: 'TOOL KEY', from: { x: 1320, y: 900 }, hit: { x: 772, y: 832 }, rest: { x: 786, y: 842 }, at: { x: 668, y: 822 }, wall: 'side' },
    { label: 'SSH LOGIN', from: { x: 640, y: -160 }, hit: { x: 470, y: 488 }, rest: { x: 470, y: 470 }, at: { x: 470, y: 566 }, wall: 'top' },
  ];
  keys.forEach((k, i) => {
    const t0 = T.keys! - 0.16 + i * 0.09, th = T.never! + i * 0.12;
    if (t < t0) return;
    let x: number, y: number, rot = 0;
    if (t < th) {
      const q = ease.inQuad(pr(t, t0, th, lin));
      x = lerp(k.from.x, k.hit.x, q); y = lerp(k.from.y, k.hit.y, q); rot = (1 - q) * (i === 1 ? 0.5 : -0.5);
    } else {
      // damped bounce back off the wall
      const e = Math.exp(-(t - th) * 6.5) * Math.cos((t - th) * 17);
      const back = 2.6 * (Math.exp(-(t - th) * 6) * Math.sin(Math.min(Math.PI, (t - th) * 9)));
      x = k.rest.x + (k.hit.x - k.rest.x) * e + (k.rest.x - k.at.x) * back * 0.22;
      y = k.rest.y + (k.hit.y - k.rest.y) * e + (k.rest.y - k.at.y) * back * 0.22;
      rot = 0.14 * Math.exp(-(t - th) * 5) * Math.sin((t - th) * 16) * (i === 1 ? 1 : -1);
      const age = t - th;
      if (age < 0.5) {
        const u = age / 0.5;
        for (const ring of [0, 0.22]) {
          const v = clamp((u - ring) / (1 - ring));
          if (v <= 0) continue;
          c.strokeStyle = rgb('#EAFBFF', 1 - v); c.lineWidth = 9 * (1 - v) + 2;
          c.beginPath(); c.ellipse(k.at.x, k.at.y, k.wall === 'top' ? 40 + 150 * v : 14 + 62 * v, k.wall === 'top' ? 14 + 48 * v : 40 + 140 * v, 0, 0, TAU); c.stroke();
        }
      }
    }
    c.save(); c.translate(x, y); c.rotate(rot);
    shadow(c, -112, -74, 224, 148, 22, 0.5, 14, 18);
    box(c, -112, -74, 224, 148, 22, '#F7F9FD');
    keyIcon(c, -4, -24, '#E0A400');
    slant(c, k.label, 0, 48, 40, COND, INK, 'center', 1);
    c.restore();
  });
  const nv = T.never!;
  if (t >= nv) scaled(c, CX, 1130, slam(t, nv, 1.35), () => bar(c, 'NEVER ENTER', CX, 1170, 116, 'red'));
  bar(c, 'MODEL KEYS', CX, 326, 126, 'yellow');
}

// ================================================================== 6 · proof: the repository card
function ring(c: C, x: number, y: number, rx: number, ry: number, col: string, k: number) {
  if (k <= 0) return;
  c.save(); c.lineCap = 'round';
  for (const [s, w] of [[INK, 22], [col, 12]] as const) {
    c.strokeStyle = s; c.lineWidth = w;
    c.beginPath(); c.ellipse(x, y, rx, ry, -0.045, -2.75, -2.75 + k * TAU * 1.06); c.stroke();
  }
  c.restore();
}

export function proof(c: C, t: number, T: Anchors) {
  const at = T.its7! - 0.14;
  const k = pr(t, at - 0.1, at + 0.35);
  // it rests a little small so the slow push stays inside the safe area
  const s = (0.9 + 0.1 * k) * (0.94 + 0.065 * pr(t, at + 0.4, T.the8! - 0.13, inOutSine));
  c.save(); c.translate(CX, 780); c.rotate(-0.03 * (1 - k)); c.scale(s, s); c.translate(-CX, -740);
  shadow(c, 56, 300, 828, 866, 34, 0.65, 30, 44);
  box(c, 56, 300, 828, 866, 34, '#0C1324', '#3D5A8C', 3);
  c.save(); rr(c, 56, 300, 828, 866, 34); c.clip(); c.fillStyle = '#16223D'; c.fillRect(56, 300, 828, 104); c.restore();
  box(c, 90, 320, 760, 64, 32, '#0A1020', '#3D5A8C', 2);
  text(c, 'github.com/NVIDIA/NOCA', CX + 18, 364, 38, MONO, BONE, 'center');
  c.strokeStyle = ASH; c.lineWidth = 4; c.beginPath(); c.arc(132, 348, 9, Math.PI, 0); c.stroke(); c.fillStyle = ASH; rr(c, 119, 349, 26, 20, 4); c.fill();
  const owner = 'NVIDIA / ', repo = 'NOCA';
  const wo = tw(owner, MED, 96), wr = tw(repo, BLACK, 96);
  text(c, owner, CX - (wo + wr) / 2, 516, 96, MED, '#A9BBE0');
  text(c, repo, CX - (wo + wr) / 2 + wo, 516, 96, BLACK, '#FFFFFF');
  text(c, 'NVIDIA-Labs Open Computer Agent', CX, 586, 40, MED, '#C6D2EE', 'center');
  // licence and stars
  box(c, 80, 640, 400, 266, 24, '#121D36', '#2C4470', 2);
  box(c, 496, 640, 360, 266, 24, '#121D36', '#2C4470', 2);
  text(c, 'LICENSE', 280, 706, 42, BOLD, ASH, 'center', 6);
  text(c, 'STARS', 676, 706, 42, BOLD, ASH, 'center', 6);
  text(c, 'Apache-2.0', 280, 822, 60, BLACK, '#FFFFFF', 'center');
  const num = '9.5k', wn = tw(num, BLACK, 92);
  const sx = 676 - (wn + 90) / 2;
  star(c, sx + 34, 796, 40, YEL);
  text(c, num, sx + 90, 828, 92, BLACK, '#FFFFFF');
  text(c, 'as of 23 Dec 2026', CX, 986, 42, BOLD, '#C6D2EE', 'center');
  c.fillStyle = '#2C4470'; c.fillRect(100, 1028, 740, 2);
  text(c, 'Not affiliated with NVIDIA', CX, 1104, 44, BOLD, BONE, 'center');
  ring(c, 280, 801, 210, 62, YEL, pr(t, T.apache! - 0.06, T.apache! + 0.32, inOut));
  ring(c, CX, 352, 400, 46, CYAN, pr(t, T.github! - 0.1, T.github! + 0.28, inOut));
  c.restore();
}

// ================================================================== 7 · the catch: a yellow card
type Pt = readonly [number, number];
/** a smooth path: M then cubic segments [c1x, c1y, c2x, c2y, x, y] */
function curve(c: C, start: Pt, segs: readonly (readonly number[])[]) {
  c.moveTo(start[0], start[1]);
  for (const s of segs) c.bezierCurveTo(s[0]!, s[1]!, s[2]!, s[3]!, s[4]!, s[5]!);
  c.closePath();
}

/** the referee's silhouette (torso, raised arm, head), the card held up on the right; raise 0..1 */
function referee(c: C, t: number, raise: number) {
  const lift = (1 - raise) * 330;
  const hx = 612, hy = 742 + lift;
  const body = () => {
    c.beginPath();
    curve(c, [44, 1440], [[44, 1180, 62, 1052, 158, 1008], [200, 990, 250, 978, 278, 956], [306, 940, 344, 940, 372, 956],
      [400, 978, 446, 988, 500, 1000], [566, 1020, 596, 1150, 604, 1440]]);
  };
  const arm = () => {
    c.beginPath();
    curve(c, [452, 1008], [[520, 966, 590, 940 + lift * 0.4, 596, 902 + lift * 0.6], [596, 866 + lift * 0.8, 578, 800 + lift, hx - 40, hy + 6],
      [hx - 16, hy - 4, hx + 24, hy - 4, hx + 46, hy + 8], [666, 806 + lift, 700, 866 + lift * 0.8, 704, 910 + lift * 0.6], [700, 968 + lift * 0.3, 620, 1062, 566, 1110]]);
  };
  // one sub-shape per path: two ellipses in one path are joined by a line that cuts holes in the fill
  const oval = (x: number, y: number, rx: number, ry: number, rot = 0) => () => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); };
  const parts = [body, arm, oval(322, 834, 84, 100), oval(238, 846, 16, 27, -0.2), oval(406, 846, 16, 27, 0.2), () => { c.beginPath(); c.rect(284, 900, 76, 74); }];
  for (const [dx, dy, col] of [[-13, -6, CYAN], [11, -5, YEL]] as const) {
    c.save(); c.translate(dx, dy); c.fillStyle = col;
    for (const p of parts) { p(); c.fill(); }
    c.restore();
  }
  const dark = '#070D1C';
  c.fillStyle = dark; for (const p of parts) { p(); c.fill(); }
  // the striped shirt, the collar, the sleeve cuff
  c.save(); body(); c.clip(); c.fillStyle = rgb('#8FB4FF', 0.11);
  for (let x = 62; x < 620; x += 92) c.fillRect(x, 940, 40, 520);
  c.restore();
  c.save(); arm(); c.clip(); c.strokeStyle = YEL; c.lineWidth = 22;
  c.beginPath(); c.moveTo(520, 918 + lift * 0.5); c.lineTo(690, 1008 + lift * 0.3); c.stroke(); c.restore();
  c.strokeStyle = YEL; c.lineWidth = 15; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(270, 960); c.lineTo(322, 1036); c.lineTo(374, 960); c.stroke();
  // the whistle and its cord
  c.strokeStyle = rgb(YEL, 0.9); c.lineWidth = 5;
  c.beginPath(); c.moveTo(344, 912); c.bezierCurveTo(392, 990, 356, 1040, 322, 1062); c.stroke();
  c.fillStyle = '#D3DEF2'; c.beginPath(); c.arc(330, 902, 24, 0, TAU); c.fill(); rr(c, 330, 878, 66, 26, 9); c.fill();
  c.fillStyle = dark; c.beginPath(); c.arc(330, 902, 8, 0, TAU); c.fill();
  // the card
  const tilt = lerp(-0.5, 0.075, raise) + 0.012 * Math.sin(t * 5);
  c.save(); c.translate(hx, hy + 22); c.rotate(tilt); c.translate(0, -240);
  shadow(c, -165, -218, 330, 436, 30, 0.55, 26, 36);
  const g = c.createLinearGradient(-165, -218, 165, 218); g.addColorStop(0, '#FFF07A'); g.addColorStop(0.5, '#FFDD1F'); g.addColorStop(1, '#F0BE00');
  rr(c, -165, -218, 330, 436, 30); c.fillStyle = g; c.fill();
  c.save(); rr(c, -165, -218, 330, 436, 30); c.clip(); c.fillStyle = 'rgba(255,255,255,0.3)';
  para(c, ((t * 520) % 1300) - 500, -230, 60, 460, 180); c.fill(); c.restore();
  const fit = (s: string) => Math.min(142, (142 * 286) / tw(s, COND, 142, 2));
  slant(c, 'THE', 0, -34, fit('THE'), COND, INK, 'center', 6);
  slant(c, 'CATCH', 0, 110, fit('CATCH'), COND, INK, 'center', 2);
  c.restore();
  // the hand grips the card's lower edge
  c.fillStyle = dark; c.strokeStyle = YEL; c.lineWidth = 5;
  rr(c, hx - 58, hy - 18, 122, 78, 36); c.fill(); c.stroke();
  for (let i = 0; i < 4; i++) { rr(c, hx - 56 + i * 29, hy - 48, 27, 62, 13); c.fill(); c.stroke(); }
  c.save(); c.translate(hx + 58, hy + 2); c.rotate(-0.55); rr(c, -17, -66, 34, 84, 17); c.fill(); c.stroke(); c.restore();
}

export function yellowCard(c: C, t: number, T: Anchors) {
  const at = T.the8! - 0.13;
  // floodlights
  for (const [bx, dir] of [[70, 1], [806, -1]] as const) {
    for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) {
      const x = bx + q * 40 + r * 10 * dir, y = 268 + r * 40;
      c.fillStyle = rgb('#FFF6C8', 0.16 + 0.06 * Math.sin(t * 7 + q + r)); c.beginPath(); c.arc(x, y, 18, 0, TAU); c.fill();
      c.fillStyle = '#FFF9DC'; c.beginPath(); c.arc(x, y, 8, 0, TAU); c.fill();
    }
  }
  const g = c.createRadialGradient(600, 520, 40, 600, 520, 520);
  g.addColorStop(0, rgb('#FFE14D', 0.3)); g.addColorStop(1, rgb('#FFE14D', 0));
  c.fillStyle = g; c.fillRect(80, 0, 1040, 1040);
  const raise = ease.outBack(pr(t, at, T.catch! + 0.14, lin), 1.25);
  // the figure ends on a base line above the badge and the captions
  c.save(); c.beginPath(); c.rect(-100, -100, W + 200, 1300); c.clip();
  c.translate(0, 70 * (1 - pr(t, at - 0.1, at + 0.25)));
  referee(c, t, raise);
  c.restore();
  c.fillStyle = YEL; para(c, 44, 1194, 604, 12, 3); c.fill();
  const r = T.research! - 0.06;
  if (t >= r) scaled(c, CX, 1150, slam(t, r, 1.35), () => bar(c, 'RESEARCH TOOLKIT', CX, 1188, 112, 'navy'));
}

// ================================================================== 8 · you bring your own model
export function ownModel(c: C, t: number, T: Anchors) {
  const at = T.and8! - 0.11, land = T.model8! + 0.03;
  const inK = pr(t, at - 0.05, at + 0.28);
  // the toolkit, with an empty socket
  c.save(); c.globalAlpha *= inK; c.translate(0, 220 * (1 - inK));
  shadow(c, 110, 738, 720, 440, 44, 0.6, 26, 40);
  box(c, 110, 738, 720, 440, 44, '#12203D', '#3D5A8C', 4);
  slant(c, 'NOCA', 150, 814, 66, COND, YEL, 'left', 4);
  for (let i = 0; i < 3; i++) { c.fillStyle = i === 0 || t > land ? CYAN : GRAPH; c.beginPath(); c.arc(728 + i * 34, 788, 10, 0, TAU); c.fill(); }
  const sx = CX - 148, sy = 850;
  box(c, sx, sy, 296, 296, 26, '#050B18', rgb(CYAN, 0.9), 4);
  c.save(); c.setLineDash([18, 14]); c.lineDashOffset = -t * 36; c.strokeStyle = rgb(CYAN, 0.55); c.lineWidth = 4; rr(c, sx + 26, sy + 26, 244, 244, 18); c.stroke(); c.restore();
  const lit = t >= land;
  for (let i = 0; i < 6; i++) {
    c.fillStyle = lit ? YEL : '#4A6090';
    const o = sx + 40 + i * 44;
    c.fillRect(o, sy - 24, 18, 24); c.fillRect(o, sy + 296, 18, 24);
    c.fillRect(sx - 24, sy + 40 + i * 44, 24, 18); c.fillRect(sx + 296, sy + 40 + i * 44, 24, 18);
  }
  c.restore();
  // your model drops in
  const app = pr(t, T.bring! - 0.12, T.bring! + 0.14, lin);
  if (app > 0) {
    const fall = inC(pr(t, land - 0.24, land, lin));
    const y = lerp(682 + 10 * Math.sin(t * 6), 998, fall);
    const sq = t > land ? 1 - kick(t, land, 0.1, 0.07) * Math.cos((t - land) * 30) : 1;
    c.save(); c.translate(CX, y); c.scale(ob(app) * (2 - sq), ob(app) * sq); c.rotate(0.06 * (1 - fall) * Math.sin(t * 4));
    shadow(c, -128, -128, 256, 256, 28, 0.5, 26 * (1 - fall) + 6, 26);
    const g = c.createLinearGradient(0, -128, 0, 128); g.addColorStop(0, '#FFEA6E'); g.addColorStop(1, '#FFCF10');
    box(c, -128, -128, 256, 256, 28, '#FFDD1F'); rr(c, -128, -128, 256, 256, 28); c.fillStyle = g; c.fill();
    c.strokeStyle = INK; c.lineWidth = 4; rr(c, -108, -108, 216, 216, 18); c.stroke();
    slant(c, 'YOUR', 0, -8, 78, COND, INK, 'center', 3);
    slant(c, 'MODEL', 0, 74, 78, COND, INK, 'center', 1);
    c.restore();
  }
  for (let i = 0; i < 2; i++) ripple(c, CX, 998, t - land - i * 0.1, i ? CYAN : BONE, 150, 330, 0.5, 14);
  bar(c, 'BRING YOUR', CX, 352, 132, 'navy');
  enter(c, pr(t, at + 0.07, at + 0.31), 220, 0, () => bar(c, 'OWN MODEL', CX, 512, 160, 'yellow'));
}

// ================================================================== 9 · the question
/** the closing question, big, then the channel's card under it (its pointer is the only one on screen) */
export function question(c: C, t: number, T: Anchors) {
  const at = T.so! - 0.36;
  const lines: [string, number, number, 'navy' | 'yellow'][] = [['WOULD YOU', 402, 140, 'navy'], ['LET IT', 558, 140, 'navy'], ['CLICK?', 780, 196, 'yellow']];
  lines.forEach(([s, base, size, kind], i) => {
    enter(c, pr(t, at + i * 0.09, at + 0.3 + i * 0.09), i % 2 ? 220 : -220, 0, () => {
      if (i === 2) scaled(c, CX, 720, 1 + kick(t, T.click9!, 0.09), () => bar(c, s, CX, base, size, kind));
      else bar(c, s, CX, base, size, kind);
    });
  });
  subscribe(c, t, T.so!, T.so! + 9, { x: CX, y: 985, s: 0.92, dark: true });
}
