// The Short's beats. Each draws a whole frame (stadium, board, what is on the LED screen) as a pure function of t.
// Anchors are word start times from data/lyrics.json (scenes/main.ts builds them).
import { W, H, SCALE } from '@engine/gl';
import { measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { rgb, lab, rr, ob, pr, star, check } from '@kit/_ui';
import { AMBER, ASH, BONE, GREEN, INK, ORANGE, RED, bitmap, canvas, dot, led, ledText, odometer, textW } from '@ep/led';
import { ALARM, BOLD, COND, COND_S, CX, NIGHT, CHECK, WARN, SCREEN, WIDE, badge, board, depth, screenEnd, stadium, type Cam, type Mood } from '@ep/world';

export type C = CanvasRenderingContext2D;
export type Anchors = Record<string, number>;
export type Shot = (c: C, t: number, A: Anchors) => void;

const NAME_MOOD: Mood = { glow: '#FF9A6A', sky: '#3A0E14', skyA: 0.45 };
const SHEET_MOOD: Mood = { glow: '#E6EEFF', sky: '#2A3D74', skyA: 0.55 };

/** frame a shot: the stadium, then the board (with its header) with `body` drawn on the screen, then the badge */
function frame(c: C, t: number, cam: Cam, mood: Mood, o: { title: string; lamp: 'green' | 'amber' | 'red'; bg?: string; grid?: boolean }, body: (c: C) => void, tag = true) {
  stadium(c, t, cam, mood);
  const paint = (x: C) => {
    // the board takes less of the camera move than the layers in front and behind, so it stays inside the safe area
    x.save(); depth(x, { z: 1 + (cam.z - 1) * 0.4, x: cam.x * 0.4, y: cam.y * 0.6, rz: (cam.rz ?? 0) * 0.5 }, 1);
    board(x, t, o);
    body(x);
    screenEnd(x, t);
    x.restore();
  };
  turned(c, cam.ry ?? 0, paint);
  if (tag) badge(c, t);
}

/** the board swings in as its beat starts and then stands slightly turned, breathing (radians of yaw; never zero, so the
 * resampling of the turn does not switch on and off mid-beat) */
const yaw = (t: number, at: number, dir: number, amp = 0.2) => dir * (amp * (1 - ease.outCubic(clamp((t - at + 0.15) / 0.8))) + 0.03 + 0.01 * Math.sin((t - at) * 1.3));

let turnBuf: [HTMLCanvasElement, C] | null = null;
/** draw `paint` turned about its vertical axis, in true perspective: painted off screen, then laid down in narrow upright strips */
function turned(c: C, ry: number, paint: (x: C) => void) {
  if (Math.abs(ry) < 0.004) return paint(c);
  turnBuf ??= canvas(W * SCALE, H * SCALE);
  const [buf, x] = turnBuf;
  x.setTransform(SCALE, 0, 0, SCALE, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, W, H);
  paint(x);
  const F = 1500, sin = Math.sin(ry), cos = Math.cos(ry), cy = 640, top = 90, h = 1390, step = 4;
  const k = (X: number) => F / (F + X * sin);
  for (let sx = 0; sx < 964; sx += step) {
    // strip edges snap to device pixels: they meet exactly, so translucent pixels are never drawn twice
    const X0 = sx - CX, X1 = X0 + step, s = k(X0 + step / 2);
    const x0 = Math.round((CX + X0 * cos * k(X0)) * SCALE) / SCALE, x1 = Math.round((CX + X1 * cos * k(X1)) * SCALE) / SCALE;
    c.drawImage(buf, sx * SCALE, top * SCALE, step * SCALE, h * SCALE, x0, cy + (top - cy) * s, x1 - x0, h * s);
  }
}

/** crisp small print centred on the screen */
function note(c: C, s: string, y: number, size: number, col: string, a = 1, x = CX, fam = BOLD) {
  if (a <= 0) return;
  const max = SCREEN.w - 40, w = measure(s, fam, size);
  lab(c, s, x, y, w > max ? size * (max / w) : size, fam, col, { align: 'center', sp: 0, a });
}
/** fade-and-rise for a line that arrives at t0 */
function rise(c: C, t: number, t0: number, draw: (a: number) => void) {
  const a = pr(t, t0 - 0.05, t0 + 0.2);
  if (a <= 0) return;
  c.save(); c.translate(0, (1 - a) * 26); draw(a); c.restore();
}
/** draw around (x, y) scaled by s */
function scaled(c: C, x: number, y: number, s: number, draw: () => void) {
  c.save(); c.translate(x, y); c.scale(s, s); c.translate(-x, -y); draw(); c.restore();
}
const slam = (t: number, t0: number, amt = 0.35) => 1 + (t >= t0 ? amt * Math.pow(0.5, (t - t0) / 0.06) : 0);
/** the crowd's flash burst after a landing */
const burst = (t: number, at: number) => (t >= at ? Math.pow(0.5, (t - at) / 0.3) : 0);

/** a number slot that is still empty: a row of dim dashes chasing across it */
function waiting(c: C, t: number, x0: number, w: number, y: number, p: number, col: string) {
  const n = Math.floor(w / p);
  for (let i = 0; i < n; i++) {
    if (i % 4 === 3) continue;
    c.globalAlpha = 0.22 + 0.45 * Math.max(0, Math.sin(i * 0.5 - t * 16)) ** 4;
    led(c, col, x0 + i * p + p / 2, y, p * 0.5);
  }
  c.globalAlpha = 1;
}

/** one row of "code" as LEDs: indentation and word lengths from a hash of the row number */
function codeRow(c: C, n: number, y: number, p: number, col: string | null, a = 1, x0 = SCREEN.x + 36) {
  const ind = Math.floor(hash(n, 1) * 4) * 4;
  const len = 10 + Math.floor(hash(n, 2) * 44);
  const prev = c.globalAlpha;
  c.globalAlpha = prev * a;
  let word = 0;
  for (let i = 0; i < len; i++) {
    if (hash(n, i, 3) < 0.15) { word++; continue; }
    const x = x0 + (ind + i) * p + p / 2;
    if (x > SCREEN.x + SCREEN.w - 30) break;
    const h = hash(n, word, 4);
    led(c, col ?? (h < 0.18 ? GREEN : h < 0.34 ? BONE : AMBER), x, y, p);
  }
  c.globalAlpha = prev;
}

// ---------------------------------------------------------------- 0 · the hook: 3,600,000 lines
export const hook: Shot = (c, t, A) => {
  const k = clamp(t / A.s1!);
  frame(c, t, { z: 1 + 0.06 * ease.inOutQuad(k), x: 0, y: 10 * k, ry: 0.03 + 0.01 * Math.sin(t * 1.3) }, NIGHT, { title: 'CODEBASE', lamp: 'amber' }, (c) => {
    const s = '3,600,000';
    // the first two digits land early, the rest by 1.09 s, so the whole number holds for a second
    const off = [0, 1, 2, 3, 4, 5, 6].map((j) => (j < 2 ? 10 : 20) * ease.outCubic(clamp(t / (j < 2 ? 0.4 + 0.1 * j : 0.49 + 0.1 * j))));
    const landed = 1.09;
    const glow = t > landed ? Math.pow(0.5, (t - landed) / 0.18) : 0;
    if (glow > 0.02) { c.fillStyle = rgb(AMBER, 0.22 * glow); c.fillRect(SCREEN.x, 278, SCREEN.w, 150); }
    scaled(c, CX, 352, 1 + (t > landed ? 0.06 * Math.pow(0.5, (t - landed) / 0.07) : 0), () => odometer(c, s, CX - 390, 292, 10, AMBER, off));
    ledText(c, 'LINES OF CODE', CX, 458, 10, BONE, { align: 'center' });
    note(c, "in Blood's own codebase", 590, 42, '#AAB6D0');
    c.fillStyle = rgb(AMBER, 0.55); c.fillRect(SCREEN.x + 40, 616, SCREEN.w - 80, 3);
    const scroll = t * 84;
    for (let n = Math.floor((630 + scroll) / 26); n * 26 - scroll < 1040; n++) {
      const y = n * 26 - scroll;
      if (y < 634) continue;
      codeRow(c, n, y, 9, null, clamp((y - 634) / 60) * 0.62);
    }
  });
};

// ---------------------------------------------------------------- 1 · change one line
export const change: Shot = (c, t, A) => {
  const at = A.change!, hot = t >= at;
  const k = pr(t, A.s1!, A.s2!, ease.outCubic);
  frame(c, t, { z: 1.07 + 0.07 * k, x: -6 + 12 * k, y: 26 * k, ry: yaw(t, A.s1!, -1, 0.14) }, hot ? { ...NIGHT, glow: '#FF8A78', sky: '#3A0A10', skyA: 0.35 } : NIGHT, { title: 'CHANGE', lamp: hot ? 'red' : 'amber' }, (c) => {
    const w1 = textW('CHANGE ', 12);
    const tw = textW('CHANGE ONE', 12), x0 = CX - tw / 2;
    ledText(c, 'CHANGE', x0, 276, 12, BONE);
    ledText(c, 'ONE', x0 + w1 + 12, 276, 12, hot ? RED : BONE);
    const row = 8, Y = (i: number) => 412 + i * 34 - ((t - A.s1!) * 14);
    for (let i = 0; i < 17; i++) {
      if (i === row) continue;
      codeRow(c, 400 + i, Y(i), 10, null, hot ? 0.3 : 0.66);
    }
    const y = Y(row);
    if (hot) {
      const age = t - at;
      c.fillStyle = rgb(RED, 0.22 + 0.1 * Math.sin(age * 12)); c.fillRect(SCREEN.x, y - 24, SCREEN.w, 48);
      scaled(c, CX, y, 1 + 0.12 * ob(clamp(age / 0.25)), () => codeRow(c, 7, y, 11, RED, 1, SCREEN.x + 92));
      c.fillStyle = RED;
      const px = SCREEN.x + 34 + 6 * Math.sin(age * 10);
      c.beginPath(); c.moveTo(px, y - 17); c.lineTo(px + 26, y); c.lineTo(px, y + 17); c.fill();
      for (let r = 0; r < 2; r++) {
        const u = clamp((age - r * 0.16) / 0.6);
        if (u > 0 && u < 1) { c.strokeStyle = rgb(RED, 1 - u); c.lineWidth = 7 * (1 - u) + 1; c.beginPath(); c.ellipse(CX, y, 90 + 420 * u, 20 + 190 * u, 0, 0, TAU); c.stroke(); }
      }
    } else codeRow(c, 7, y, 10, null, 0.9, SCREEN.x + 92);
  });
};

// ---------------------------------------------------------------- 1b · how fast can it check?
export const ask: Shot = (c, t, A) => {
  const u = t - A.s2!;
  frame(c, t, { z: 1.02 + 0.05 * clamp(u / 1.8), x: 14 - 16 * clamp(u / 1.8), y: 0, rz: 0.008 * Math.sin(u * 2.2), ry: yaw(t, A.s2!, 1) }, { ...NIGHT, glow: '#FFD27A', sky: '#14225A', skyA: 0.5 }, { title: 'QUESTION', lamp: 'amber' }, (c) => {
    ledText(c, 'HOW FAST?', CX, 272, 13, BONE, { align: 'center', wipe: clamp((t - A.s2!) / 0.25) });
    const cx = CX, cy = 708, R = 252;
    // the stopwatch: crown, ring of 60 LEDs, sweeping hand
    c.fillStyle = '#8A97BE'; c.fillRect(cx - 22, cy - R - 58, 44, 34); rr(c, cx - 48, cy - R - 76, 96, 26, 8); c.fill();
    const frac = (u * 0.8) % 1;
    for (let i = 0; i < 60; i++) {
      const a = -Math.PI / 2 + (i / 60) * TAU;
      const on = i / 60 <= frac;
      const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
      if (on) led(c, AMBER, x, y, 14);
      else { c.fillStyle = 'rgba(160,175,215,0.20)'; c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill(); }
      if (i % 5 === 0) { c.strokeStyle = 'rgba(244,242,234,0.5)'; c.lineWidth = 4; c.beginPath(); c.moveTo(cx + Math.cos(a) * (R - 24), cy + Math.sin(a) * (R - 24)); c.lineTo(cx + Math.cos(a) * (R - 42), cy + Math.sin(a) * (R - 42)); c.stroke(); }
    }
    const ha = -Math.PI / 2 + frac * TAU;
    for (let r = 140; r < R - 14; r += 15) led(c, RED, cx + Math.cos(ha) * r, cy + Math.sin(ha) * r, 9);
    const s = ob(pr(t, A.how! - 0.05, A.how! + 0.3, (x) => x));
    scaled(c, cx, cy, 0.4 + 0.6 * s + 0.03 * Math.sin(u * 7), () => ledText(c, '?', cx, cy - 7 * 18, 18, AMBER, { align: 'center', x2: true }));
    rise(c, t, A.s2! + 0.02, (a) => note(c, 'to check one change', 1022, 48, BONE, a));
  });
};

// ---------------------------------------------------------------- 2 · about 0.2 seconds
export const claim: Shot = (c, t, A) => {
  const at = A.p02!, on = t >= at;
  const u = t - A.s3!;
  const push = 0.05 * ease.outCubic(pr(t, at, at + 0.5));
  frame(c, t, { z: 1.0 + 0.07 * clamp(u / 2.4) + push + (slam(t, at, 0.06) - 1), x: -10 + 14 * clamp(u / 2.4), y: 0, ry: yaw(t, A.s3!, -1) }, { ...CHECK, burst: burst(t, at) }, { title: 'CHECK', lamp: 'green', bg: '#062A1C' }, (c) => {
    ledText(c, 'CHECK TIME', CX, 272, 11, GREEN, { align: 'center' });
    rise(c, t, A.about!, (a) => ledText(c, 'ABOUT', CX, 392, 9, BONE, { align: 'center', a }));
    const p = 22, wn = textW('0.2', p, { big: true }), ws = textW('s', p), x0 = CX - (wn + 34 + ws) / 2;
    if (!on) {
      waiting(c, t, x0, wn + 34 + ws, 476 + 6 * p, p, GREEN);
    } else {
      scaled(c, CX, 608, slam(t, at, 0.18), () => {
        ledText(c, '0.2', x0, 476, p, GREEN, { big: true });
        ledText(c, 's', x0 + wn + 34, 476 + 12 * p - 7 * p, p, GREEN);
      });
    }
    // a row of lamps that fills in 0.2 s of real time
    const n = Math.floor(38 * clamp((t - at) / 0.2));
    for (let i = 0; i < 38; i++) {
      const x = SCREEN.x + 38 + i * 20, y = 786;
      if (i < n) led(c, GREEN, x, y, 10);
      else { c.fillStyle = 'rgba(60,242,154,0.16)'; c.beginPath(); c.arc(x, y, 5, 0, TAU); c.fill(); }
    }
    rise(c, t, A.about! + 0.1, (a) => note(c, 'their claim, on their machine:', 868, 42, '#8FB8A8', a));
    rise(c, t, A.p02! + 0.1, (a) => { note(c, 'a one-line compiler change,', 942, 46, BONE, a); note(c, "in Blood's 3.6M lines", 996, 46, BONE, a); });
  });
};

// ---------------------------------------------------------------- 2b · a new one called Blood
export const name: Shot = (c, t, A) => {
  const u = t - A.s4!;
  const times = [0, 1, 2, 3, 4].map((i) => A.blood! - 0.44 + i * 0.09);
  const flare = times.reduce((a, tt) => a + (t >= tt ? Math.pow(0.5, (t - tt) / 0.05) : 0), 0);
  frame(c, t, { z: 1.14 - 0.12 * ease.outCubic(clamp(u / 1.4)) + 0.012 * flare, x: 8 - 16 * clamp(u / 1.5), y: -20, rz: -0.012 * (1 - ease.outCubic(clamp(u / 0.9))), ry: yaw(t, A.s4!, 1, 0.14) }, { ...NAME_MOOD, burst: burst(t, A.blood!) }, { title: 'MEET', lamp: 'red', bg: '#0E0609' }, (c) => {
    note(c, 'a new one called', 396, 56, BONE);
    const p = 12, step = 12 * p, x0 = CX - (29 * 2 * p) / 2, y0 = 458;
    const g = c.createRadialGradient(CX, y0 + 84, 20, CX, y0 + 84, 440);
    const lit = times.filter((tt) => t >= tt).length;
    g.addColorStop(0, rgb(RED, 0.08 * lit)); g.addColorStop(1, rgb(RED, 0));
    c.fillStyle = g; c.fillRect(SCREEN.x, 300, SCREEN.w, 520);
    [...'BLOOD'].forEach((ch, i) => {
      const x = x0 + i * step;
      if (t >= times[i]!) scaled(c, x + 60, y0 + 84, slam(t, times[i]!, 0.22), () => ledText(c, ch, x, y0, p, RED, { x2: true }));
      else ledText(c, ch, x, y0, p, RED, { x2: true, a: 0.14 });
    });
    // chasing lamps over and under the name
    for (let i = 0; i < 38; i++) {
      const x = SCREEN.x + 38 + i * 20, on = ((i + Math.floor(t * 14)) % 4) === 0;
      for (const y of [438, 650]) { c.globalAlpha = on ? 0.95 : 0.2; led(c, AMBER, x, y, 8); }
    }
    c.globalAlpha = 1;
    rise(c, t, A.newW! + 0.1, (a) => note(c, 'A SYSTEMS LANGUAGE', 772, 56, AMBER, a, CX, WIDE));
  });
};

// ---------------------------------------------------------------- 3 · reuses results, skips tests (intuition)
const RUN = [[1, 0], [4, 1], [2, 2], [3, 4]] as const;
export const tests: Shot = (c, t, A) => {
  const u = t - A.s5!, skipAt = A.skips!;
  const skipping = t >= skipAt;
  // the heading changes a moment after the lamps do, so the first one can be read
  const retitle = skipAt + 0.4;
  // the board changes mode on "skips": teal (old results) to amber (only what the change reaches runs)
  const mood = skipping ? { ...WARN, skyA: 0.6 } : { ...NIGHT, glow: '#9CF5C8', sky: '#0A2B36', skyA: 0.4 };
  frame(c, t, { z: 1.0 + 0.06 * ease.inOutQuad(clamp(u / 4)) + (slam(t, skipAt, 0.04) - 1), x: -8 + 16 * clamp(u / 4), y: 6 * clamp(u / 4), ry: skipping ? yaw(t, skipAt, 1, 0.16) : yaw(t, A.s5!, -1) }, mood, { title: '$ blood test', lamp: skipping ? 'amber' : 'green', bg: skipping ? '#2A1F07' : '#060910' }, (c) => {
    if (t < retitle) note(c, 'REUSES OLD RESULTS', 326, 60, GREEN, 1, CX, WIDE);
    else scaled(c, CX, 310, slam(t, retitle, 0.14), () => note(c, 'SKIPS UNAFFECTED TESTS', 326, 52, AMBER, 1, CX, WIDE));
    const nx = CX, ny = 404;
    const cx = (i: number) => CX - 320 + i * 128, cy = (j: number) => 514 + j * 105;
    // the changed function
    const pulse = 1 + 0.05 * Math.sin(t * 10);
    scaled(c, nx, ny, pulse, () => {
      rr(c, nx - 220, ny - 36, 440, 72, 36); c.fillStyle = RED; c.fill();
      note(c, 'the changed function', ny + 13, 38, '#FFFFFF');
    });
    for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) {
      const x = cx(i), y = cy(j);
      const run = RUN.findIndex(([a, b]) => a === i && b === j);
      const cached = t >= A.s5! + 0.12 + 0.07 * (i + j);
      const skipT = skipAt + 0.03 * (i + j), skipped = run < 0 && t >= skipT;
      const runT = skipAt + 0.3 + (run < 0 ? 0 : run * 0.06), running = run >= 0 && t >= runT;
      const w = 108, h = 84;
      rr(c, x - w / 2, y - h / 2, w, h, 20);
      if (running) {
        c.fillStyle = AMBER; c.fill();
        const q = 0.5 + 0.5 * Math.sin((t - runT) * 9);
        rr(c, x - w / 2 - 8 - 5 * q, y - h / 2 - 8 - 5 * q, w + 16 + 10 * q, h + 16 + 10 * q, 26);
        c.strokeStyle = rgb(AMBER, 0.75 - 0.4 * q); c.lineWidth = 5; c.stroke();
        scaled(c, x, y, slam(t, runT, 0.4), () => lab(c, 'RUN', x, y + 13, 38, WIDE, INK, { align: 'center', sp: 0 }));
      } else if (skipped) {
        c.fillStyle = '#151D2E'; c.fill(); c.strokeStyle = 'rgba(150,165,205,0.35)'; c.lineWidth = 2.5; c.stroke();
        lab(c, 'SKIP', x, y + 12, 34, BOLD, '#8792AD', { align: 'center', sp: 1 });
      } else if (cached) {
        const q = ob(clamp((t - A.s5! - 0.12 - 0.07 * (i + j)) / 0.25));
        c.fillStyle = '#0D3A2A'; c.fill(); c.strokeStyle = GREEN; c.lineWidth = 3; c.stroke();
        check(c, x, y, 20 * q, GREEN, 9);
      } else {
        c.fillStyle = '#111A2C'; c.fill(); c.strokeStyle = 'rgba(150,165,205,0.4)'; c.lineWidth = 2.5; c.stroke();
        c.fillStyle = 'rgba(150,165,205,0.35)'; c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill();
      }
    }
    // wires from the changed function to the tests that depend on it, drawn over the lamps up to their edge
    c.globalAlpha = 0.8;
    RUN.forEach(([i, j], k) => {
      const g = pr(t, skipAt - 0.04 + k * 0.05, skipAt + 0.34 + k * 0.05, ease.inOutQuad);
      if (g <= 0) return;
      const chan = cx(i) + (i < 3 ? 64 : -64), pts: [number, number][] = [[nx, ny + 36], [nx, 452 + k * 4], [chan, 452 + k * 4], [chan, cy(j)], [cx(i) + (i < 3 ? 56 : -56), cy(j)]];
      const seg = pts.slice(1).map((p, s) => Math.hypot(p[0] - pts[s]![0], p[1] - pts[s]![1])), len = seg.reduce((a, b) => a + b, 0);
      const at = (d: number): [number, number] => {
        let s = 0;
        while (s < seg.length - 1 && d > seg[s]!) d -= seg[s++]!;
        const q = seg[s]! ? d / seg[s]! : 0;
        return [lerp(pts[s]![0], pts[s + 1]![0], q), lerp(pts[s]![1], pts[s + 1]![1], q)];
      };
      for (let d = 0; d < len * g; d += 14) {
        const [x, y] = at(d);
        const pulse = Math.floor((d - t * 520) / 14) % 9 === 0;
        led(c, pulse ? BONE : RED, x, y, pulse ? 9 : 7);
      }
    });
    c.globalAlpha = 1;
    rise(c, t, skipAt + 0.05, (a) => note(c, "SKIP: its result can't have changed", 1030, 42, BONE, a));
  });
};

// ---------------------------------------------------------------- proof + what you do not write
export const sheet: Shot = (c, t, A) => {
  const u = t - A.s6!;
  frame(c, t, { z: 1.0 + 0.05 * clamp(u / 3.4), x: 10 - 20 * ease.inOutQuad(clamp(u / 3.4)), y: 0, ry: yaw(t, A.s6!, -1, 0.13) }, SHEET_MOOD, { title: 'THE REPO', lamp: 'amber', bg: '#F1EDE1', grid: false }, (c) => {
    c.fillStyle = 'rgba(20,30,60,0.07)';
    for (let y = SCREEN.y + 6; y < SCREEN.y + SCREEN.h; y += 20) for (let x = SCREEN.x + 8 + ((u * 16) % 20); x < SCREEN.x + SCREEN.w; x += 20) c.fillRect(x, y, 4, 4);
    note(c, 'github.com/anomalyco/blood', 336, 56, INK, 1, CX, COND);
    note(c, 'published by Anomaly', 390, 40, '#2E3854', 1);
    const chipIn = (t0: number) => ob(pr(t, t0, t0 + 0.28, (x) => x));
    scaled(c, 248, 480, chipIn(A.s6! + 0.08), () => {
      rr(c, 98, 432, 300, 96, 22); c.fillStyle = INK; c.fill();
      lab(c, 'MIT licence', 248, 496, 46, COND, BONE, { align: 'center', sp: 0 });
    });
    scaled(c, 640, 480, chipIn(A.s6! + 0.2), () => {
      rr(c, 438, 432, 406, 96, 22); c.fillStyle = AMBER; c.fill();
      star(c, 484, 479, 27, INK);
      lab(c, '7,500+ · 24 Dec', 670, 496, 44, COND, INK, { align: 'center', sp: 0 });
    });
    const ring = pr(t, A.s6! + 0.42, A.s6! + 0.9, ease.inOutQuad);
    if (ring > 0) {
      c.strokeStyle = '#E5341F'; c.lineWidth = 9; c.lineCap = 'round';
      c.beginPath();
      const n = Math.ceil(70 * ring);
      for (let i = 0; i <= n; i++) {
        const q = (i / 70) * 1.08, a = -2.5 + q * TAU, rx = 228 - 10 * q, ry = 74 - 6 * q;
        const x = 640 + Math.cos(a) * rx, y = 481 + Math.sin(a) * ry;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
    }
    // a second ring, round the licence
    const k2 = pr(t, A.s6! + 0.7, A.s6! + 1.1, ease.inOutQuad);
    if (k2 > 0) {
      c.strokeStyle = '#E5341F'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath();
      const n = Math.ceil(70 * k2);
      for (let i = 0; i <= n; i++) {
        const q = (i / 70) * 1.08, a = -2.5 + q * TAU, x = 248 + Math.cos(a) * (160 - 8 * q), y = 480 + Math.sin(a) * (70 - 5 * q);
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
    }
    c.fillStyle = INK; c.fillRect(120, 596, 700, 5);
    note(c, 'what you will not find:', 664, 40, '#2E3854');
    const strike = (s: string, y: number, t0: number, seed: number) => {
      const size = 68, w = measure(s, COND, size), k = pr(t, t0, t0 + 0.24, ease.outQuad), done = t >= t0 + 0.2;
      scaled(c, CX, y - 24, slam(t, t0 + 0.2, 0.07), () => {
        lab(c, s, CX, y, size, COND, done ? '#7C8294' : INK, { align: 'center', sp: 0 });
        if (k > 0) {
          c.strokeStyle = '#E5341F'; c.lineWidth = 14; c.lineCap = 'round';
          c.beginPath(); c.moveTo(CX - w / 2 - 22, y - 18 + 6 * hash(seed, 1)); c.lineTo(CX - w / 2 - 22 + (w + 44) * k, y - 30 + 6 * hash(seed, 2)); c.stroke();
        }
      });
    };
    rise(c, t, A.no1!, () => strike('GARBAGE COLLECTOR', 772, A.collector! + 0.12, 3));
    rise(c, t, A.no2!, () => strike('LIFETIMES TO WRITE', 896, A.lifetimes! + 0.3, 4));
    rise(c, t, A.collector! - 0.05, (a) => note(c, 'ownership is checked at compile time', 996, 40, INK, a));
  });
};

// ---------------------------------------------------------------- 4 · the catch: building
function warnTri(c: C, x: number, y: number, r: number, col: string) {
  c.fillStyle = col; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 1.1, y + r * 0.8); c.lineTo(x - r * 1.1, y + r * 0.8); c.closePath(); c.fill();
  c.fillStyle = '#140305'; c.fillRect(x - r * 0.09, y - r * 0.4, r * 0.18, r * 0.7); c.beginPath(); c.arc(x, y + r * 0.53, r * 0.11, 0, TAU); c.fill();
}
export const theCatch: Shot = (c, t, A) => {
  const u = t - A.s7!, b = A.building!;
  frame(c, t, { z: 1.03 + 0.05 * clamp(u / 1.6) + (slam(t, A.catch!, 0.05) - 1), x: 0, y: 10 * clamp(u / 1.6), rz: 0.01 * Math.sin(u * 30) * Math.pow(0.5, u / 0.15), ry: yaw(t, A.s7!, 1) }, ALARM, { title: 'CATCH?', lamp: 'red', bg: '#2A0509', grid: false }, (c) => {
    // the whole matrix lit dim red, with a band of brighter columns sweeping
    for (let i = 0; i < 41; i++) {
      const hi = Math.pow(Math.max(0, Math.sin(i * 0.22 - u * 9)), 6);
      c.globalAlpha = 0.13 + 0.3 * hi;
      for (let j = 0; j < 40; j++) c.drawImage(dot(RED, 7), SCREEN.x + i * 20 + 1, SCREEN.y + j * 20 + 2);
    }
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(20,2,5,0.62)'; rr(c, 100, 306, 740, 400, 24); c.fill();
    ledText(c, 'THE', CX, 330, 22, BONE, { align: 'center' });
    if (t >= A.catch! - 0.05) scaled(c, CX, 600, slam(t, A.catch! - 0.05, 0.3), () => ledText(c, 'CATCH', CX, 524, 22, AMBER, { align: 'center' }));
    else ledText(c, 'CATCH', CX, 524, 22, AMBER, { align: 'center', a: 0.14 });
    const blink = Math.floor(t * 5) % 2 === 0;
    warnTri(c, 172, 406, 52, blink ? AMBER : '#7A5410'); warnTri(c, 768, 406, 52, blink ? '#7A5410' : AMBER);
    if (t >= b - 0.2) {
      const s = slam(t, b - 0.18, 0.22);
      c.fillStyle = 'rgba(20,2,5,0.8)'; rr(c, 100, 732, 740, 262, 24); c.fill();
      scaled(c, CX, 806, s, () => ledText(c, 'BUILDING', CX, 758, 13, BONE, { align: 'center' }));
      // a slow progress bar that does not get there
      const fill = 26 * (0.03 + 0.24 * clamp((t - b) / 1.1));
      c.strokeStyle = 'rgba(244,242,234,0.6)'; c.lineWidth = 4; rr(c, 140, 888, 660, 72, 14); c.stroke();
      for (let i = 0; i < 26; i++) {
        const x = 150 + i * 24.8;
        const on = i + 1 <= fill || (i < fill && Math.floor(t * 6) % 2 === 0);
        c.fillStyle = on ? AMBER : 'rgba(255,194,26,0.13)';
        c.fillRect(x, 899, 18, 50);
      }
    }
  });
};

// ---------------------------------------------------------------- 5 · their million-line test
function footnote(c: C, y: number) {
  note(c, 'their benchmark · v0.0.17 · 21 Dec · shared VM', y, 38, '#AAB6D0', 1, CX, COND_S);
  note(c, 'provisional · dev build after a small edit', y + 44, 38, '#AAB6D0', 1, CX, COND_S);
  note(c, '~1M-line synthetic project', y + 88, 38, '#AAB6D0', 1, CX, COND_S);
}
/** the project they tested: about a million synthetic lines, and one small edit in it */
export const testSetup: Shot = (c, t, A) => {
  const u = t - A.s8!, edit = A.edit!, hot = t >= edit;
  frame(c, t, { z: 1.0 + 0.07 * clamp(u / 2.4), x: -12 + 18 * clamp(u / 2.4), y: 0, ry: yaw(t, A.s8!, -1) }, { ...NIGHT, glow: '#BFD4FF', sky: '#1C2C66', skyA: 0.6 }, { title: 'TEST', lamp: 'amber' }, (c) => {
    ledText(c, '~1M LINES', CX, 276, 13, BONE, { align: 'center', wipe: clamp((t - A.s8!) / 0.25) });
    rise(c, t, A.millionline! - 0.1, (a) => note(c, 'their synthetic project', 428, 52, BONE, a, CX, WIDE));
    const scroll = u * 130, row = 9, y0 = (i: number) => 484 + i * 30;
    for (let i = 0; i < 17; i++) {
      if (hot && i === row) continue;
      const n = 900 + i + Math.floor(scroll / 30), y = y0(i) - (hot ? 0 : scroll % 30);
      if (!hot) codeRow(c, n, y, 9, null, 0.7);
      else codeRow(c, 900 + i, y0(i), 9, null, 0.28);
    }
    if (hot) {
      const age = t - edit, y = y0(row);
      c.fillStyle = rgb(RED, 0.25); c.fillRect(SCREEN.x, y - 22, SCREEN.w, 44);
      codeRow(c, 7, y, 10, RED, 1, SCREEN.x + 92);
      if (age < 0.55) { c.strokeStyle = rgb(RED, 1 - age / 0.55); c.lineWidth = 7; c.beginPath(); c.ellipse(CX, y, 80 + 500 * age, 20 + 220 * age, 0, 0, TAU); c.stroke(); }
      rise(c, t, edit, (a) => {
        c.globalAlpha = a; rr(c, CX - 230, 968, 460, 68, 34); c.fillStyle = RED; c.fill(); c.globalAlpha = 1;
        note(c, 'one small edit', 1015, 44, '#FFFFFF', a);
      });
    }
  });
};
export const theirTest: Shot = (c, t, A) => {
  const u = t - A.s8a!, go = A.go!;
  frame(c, t, { z: 1.02 + 0.05 * clamp(u / 2), x: 8 - 10 * clamp(u / 2), y: 0, ry: yaw(t, A.s8a!, 1) }, { ...NIGHT, glow: '#BFD4FF', sky: '#3A1A52', skyA: 0.55 }, { title: 'REBUILD', lamp: 'amber' }, (c) => {
    ledText(c, 'REBUILD', CX, 330, 15, AMBER, { align: 'center', wipe: clamp((t - A.s8a!) / 0.25) });
    const tower = (x: number, col: string, frac: number, label: string) => {
      for (let i = 0; i < 9; i++) {
        const y = 792 - i * 35, on = i + 1 <= frac * 9 + 1e-6, next = !on && i <= frac * 9 && frac > 0;
        rr(c, x - 110, y, 220, 27, 8);
        c.fillStyle = on ? col : next ? rgb(col, 0.4 + 0.4 * Math.sin(t * 18)) : rgb(col, 0.14); c.fill();
      }
      lab(c, label, x, 884, 58, WIDE, col, { align: 'center', sp: 2 });
    };
    // honest pace: Cargo is full in 0.25 s of animation, Blood needs 12.8 times as long
    const cargo = clamp((t - go) / 0.25), blood = t < go ? 0 : clamp((t - go) / 3.2);
    tower(270, RED, blood, 'BLOOD');
    tower(670, GREEN, cargo, 'CARGO');
    if (cargo >= 1) scaled(c, 670, 510, ob(clamp((t - go - 0.25) / 0.25)), () => { c.fillStyle = INK; c.beginPath(); c.arc(670, 510, 40, 0, TAU); c.fill(); check(c, 670, 510, 24, GREEN, 10); });
    footnote(c, 944);
  });
};
export const bloodTime: Shot = (c, t, A) => {
  const u = t - A.s8b!, at = A.n95!, on = t >= at;
  const push = 0.05 * ease.outCubic(pr(t, at, at + 0.5));
  frame(c, t, { z: 1.05 + 0.04 * clamp(u / 1.5) + push + (slam(t, at, 0.07) - 1), x: 10 - 14 * clamp(u / 1.5), y: -6, ry: yaw(t, A.s8b!, -1, 0.16) }, { ...ALARM, skyA: 0.4, burst: burst(t, at) }, { title: 'REBUILD', lamp: 'red', bg: '#360710' }, (c) => {
    ledText(c, 'BLOOD REBUILD', CX, 278, 10, BONE, { align: 'center' });
    const p = 24, wn = textW('9.5', p, { big: true }), ws = textW('s', p), x0 = CX - (wn + 34 + ws) / 2;
    if (!on) {
      waiting(c, t, x0, wn + 34 + ws, 390 + 6 * p, p, RED);
    } else {
      scaled(c, CX, 534, slam(t, at, 0.14), () => { ledText(c, '9.5', x0, 390, p, RED, { big: true }); ledText(c, 's', x0 + wn + 34, 390 + 5 * p, p, RED); });
      const age = t - at;
      if (age < 0.6) { c.strokeStyle = rgb(RED, 1 - age / 0.6); c.lineWidth = 10 * (1 - age / 0.6) + 1; c.beginPath(); c.ellipse(CX, 534, 200 + 600 * age, 110 + 380 * age, 0, 0, TAU); c.stroke(); }
    }
    for (let i = 0; i < 38; i++) {
      const x = SCREEN.x + 38 + i * 20;
      if (i < 38 * clamp((t - at) / 1.2)) led(c, RED, x, 778, 10);
      else { c.fillStyle = 'rgba(255,59,59,0.18)'; c.beginPath(); c.arc(x, 778, 5, 0, TAU); c.fill(); }
    }
    note(c, 'rebuild after a small edit · lower is better', 893, 38, BONE);
    footnote(c, 944);
  });
};
export const versus: Shot = (c, t, A) => {
  const u = t - A.s8c!, rust = A.rust!, under = A.cargo!;
  frame(c, t, { z: 1.0 + 0.05 * clamp(u / 1.5) + (slam(t, under, 0.04) - 1), x: -8 + 10 * clamp(u / 1.5), y: 0, ry: yaw(t, A.s8c!, 1, 0.14) }, { ...CHECK, skyA: 0.5 * pr(t, rust - 0.05, rust + 0.2) }, { title: 'REBUILD', lamp: 'green' }, (c) => {
    const row = (y: number, col: string, label: string, sub: string, value: string, lit: boolean, at: number) => {
      rr(c, 82, y, 776, 288, 26); c.fillStyle = rgb(col, 0.13); c.fill(); c.strokeStyle = col; c.lineWidth = 5; c.stroke();
      const lw = lab(c, label, 116, y + 62, 54, WIDE, col, { sp: 2 });
      if (sub) lab(c, sub, 116 + lw + 22, y + 60, 36, BOLD, BONE, { sp: 0 });
      const p = 16, wn = textW(value, p, { big: true }), ws = textW('s', p), x0 = CX - (wn + 24 + ws) / 2, vy = y + 78;
      if (lit) scaled(c, CX, vy + 96, slam(t, at, 0.14), () => { ledText(c, value, x0, vy, p, col, { big: true }); ledText(c, 's', x0 + wn + 24, vy + 5 * p, p, col); });
      else waiting(c, t, x0, wn + 24 + ws, vy + 6 * p, p, col);
    };
    row(258, RED, 'BLOOD', '', '9.5', true, A.s8c!);
    const slide = 1 - pr(t, rust - 0.08, rust + 0.18, ease.outCubic);
    c.save(); c.translate(slide * 900, 0);
    row(560, GREEN, 'CARGO', 'Rust', '0.74', t >= under - 0.04, under - 0.04);
    c.restore();
    note(c, 'rebuild after a small edit · lower is better', 893, 38, BONE, 1);
    footnote(c, 944);
  });
};

// ---------------------------------------------------------------- 6 · pre-alpha
function hazard(c: C, y: number, h: number, t: number) {
  c.save(); c.beginPath(); c.rect(SCREEN.x, y, SCREEN.w, h); c.clip();
  c.fillStyle = AMBER; c.fillRect(SCREEN.x, y, SCREEN.w, h);
  c.fillStyle = '#0B0B0D';
  const off = (t * 110) % 80;
  for (let x = SCREEN.x - 160 + off; x < SCREEN.x + SCREEN.w + 80; x += 80) { c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + 40, y + h); c.lineTo(x + 40 + h, y); c.lineTo(x + h, y); c.fill(); }
  c.restore();
}
export const preAlpha: Shot = (c, t, A) => {
  const u = t - A.s9!, br = A.breaking!, fix = A.changes!;
  const quake = t >= br ? Math.pow(0.5, (t - br) / 0.12) : 0;
  frame(c, t, { z: 1.02 + 0.06 * clamp(u / 2.9) + 0.03 * quake, x: 9 * quake * Math.sin(t * 90), y: 7 * quake * Math.cos(t * 70), ry: yaw(t, A.s9!, -1) }, WARN, { title: 'WARNING', lamp: 'amber', bg: '#100B03' }, (c) => {
    hazard(c, SCREEN.y + 8, 40, t);
    ledText(c, 'PRE', CX, 326, 22, AMBER, { align: 'center', wipe: clamp((t - A.s9!) / 0.25) });
    const blink = Math.floor(t * 4) % 2 === 0;
    warnTri(c, 176, 402, 56, blink ? AMBER : '#7A5410'); warnTri(c, 764, 402, 56, blink ? AMBER : '#7A5410');
    // ALPHA: columns drop out on "breaking" and slam back on "changes"
    const bm = bitmap('ALPHA'), p = 22, x0 = CX - (bm.w * p) / 2, y0 = 512;
    for (let i = 0; i < bm.w; i++) {
      const broken = hash(i, 91) < 0.3;
      let dy = 0, col: string = AMBER, a = 1;
      if (broken && t >= br) {
        const q = t - br - 0.1 * hash(i, 92);
        if (t < fix) { dy = Math.max(0, q) ** 2 * (900 + 900 * hash(i, 93)); a = clamp(1 - Math.max(0, q) * 1.3); }
        else { dy = 90 * hash(i, 93) * Math.pow(0.5, (t - fix) / 0.03); col = ORANGE; }
      }
      c.globalAlpha = a;
      for (let j = 0; j < bm.h; j++) if (bm.on[j * bm.w + i]) led(c, col, x0 + i * p + p / 2, y0 + j * p + p / 2 + dy, p);
    }
    c.globalAlpha = 1;
    rise(c, t, A.expect! - 0.45, (a) => note(c, 'expect breaking changes', 762, 62, BONE, a, CX, WIDE));
    rise(c, t, A.expect! - 0.3, (a) => note(c, 'no backward compatibility before 1.0', 848, 40, AMBER, a));
    rise(c, t, A.expect! - 0.25, (a) => note(c, 'ownership checker has known gaps', 912, 42, AMBER, a));
    hazard(c, SCREEN.y + SCREEN.h - 48, 40, -t);
  });
};

// ---------------------------------------------------------------- 7 · the question
export const cta: Shot = (c, t, A) => {
  const u = t - A.s10!;
  frame(c, t, { z: 1.04 - 0.04 * ease.outCubic(clamp(u / 1.6)), x: 0, y: 0, ry: yaw(t, A.s10!, -1, 0.14) }, { ...NIGHT, glow: '#FFE7B0', sky: '#1B2A62', skyA: 0.55 }, { title: 'YOUR CALL', lamp: t < A.slow! ? 'green' : t < A.worth! ? 'red' : 'amber' }, (c) => {
    const tile = (x: number, col: string, a: string, b: string, t0: number, pa: number) => {
      const on = t >= t0 - 0.04;
      scaled(c, x + 189, 430, on ? slam(t, t0 - 0.04, 0.1) : 1, () => {
        rr(c, x, 268, 378, 330, 24); c.fillStyle = rgb(col, on ? 0.2 : 0.05); c.fill(); c.strokeStyle = rgb(col, on ? 1 : 0.3); c.lineWidth = 5; c.stroke();
        ledText(c, a, x + 189, 314, pa, on ? BONE : ASH, { align: 'center', a: on ? 1 : 0.35 });
        ledText(c, b, x + 189, 440, 14, col, { align: 'center', a: on ? 1 : 0.18 });
      });
    };
    tile(80, GREEN, 'CHECK', 'FAST', A.fast!, 11);
    tile(482, RED, 'REBUILD', 'SLOW', A.slow!, 8.5);
    // under the tiles: a quick runner for check, a crawling one for build
    const run = (x: number, col: string, k: number) => {
      for (let i = 0; i < 15; i++) {
        const lx = x + 25 + i * 23.5;
        if (i <= k) led(c, col, lx, 566, 9); else { c.fillStyle = rgb(col, 0.2); c.beginPath(); c.arc(lx, 566, 4, 0, TAU); c.fill(); }
      }
    };
    if (t >= A.fast!) run(80, GREEN, ((t - A.fast!) * 46) % 18);
    if (t >= A.slow!) run(482, RED, (t - A.slow!) * 3.2);
    const w = A.worth!;
    if (t >= w - 0.04) scaled(c, CX, 726, slam(t, w - 0.04, 0.24) + 0.02 * Math.sin((t - w) * 8), () => ledText(c, 'WORTH IT?', CX, 677, 14, AMBER, { align: 'center' }));
    else ledText(c, 'WORTH IT?', CX, 677, 14, AMBER, { align: 'center', a: 0.14 });
    for (let i = 0; i < 38; i++) {
      c.globalAlpha = (i + Math.floor(t * 12)) % 4 === 0 ? 1 : 0.22;
      led(c, AMBER, SCREEN.x + 38 + i * 20, 648, 8); led(c, AMBER, SCREEN.x + 38 + i * 20, 808, 8);
    }
    c.globalAlpha = 1;
    rise(c, t, A.slow! - 0.15, (a) => note(c, 'say it in the comments', 900, 46, BONE, a));
    rise(c, t, A.slow!, (a) => note(c, 'pre-alpha · MIT · github.com/anomalyco/blood', 970, 36, '#AAB6D0', a));
  }, false);
};
