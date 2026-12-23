// NOCA video: the full-frame 2D beats (1920x1080). Each panel is a pure function of time and the word anchors (A).
// Recreated app screens and diagrams are ILLUSTRATIONs built from the project's README, docs and NVIDIA's 18 Dec blog.
import { clamp, ease, lerp, hash, TAU } from '@engine/util';
import * as U from '@ep/ui';
import { type C } from '@ep/ui';

export type Anchors = Record<string, number>;
const { INK, INK2, GRAPH, ASH, BONE, CORAL, EMBER, MINT, AMBER, SKY, VIOLET, BLACK, BOLD, MED, WIDE, WIDEB, COND, MONO, MONOM, MONOB, SERIF } = U;

const ob = (x: number) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x)));
export const pr = (t: number, a: number, b: number, f: (x: number) => number = ease.outCubic) => f(clamp((t - a) / (b - a)));

/** dark studio backdrop: a soft key light and a perspective floor grid drifting toward the viewer */
export function backdrop(c: C, t: number, tint: string, gx = 960, gy = 420) {
  c.fillStyle = INK; c.fillRect(0, 0, 1920, 1080);
  const g = c.createRadialGradient(gx, gy, 0, gx, gy, 1100);
  g.addColorStop(0, tint + '2E'); g.addColorStop(0.45, tint + '12'); g.addColorStop(1, tint + '00');
  c.fillStyle = g; c.fillRect(0, 0, 1920, 1080);
  c.save(); c.strokeStyle = 'rgba(120,135,190,0.13)'; c.lineWidth = 2;
  const hor = 760;
  for (let i = -14; i <= 14; i++) { c.beginPath(); c.moveTo(960 + i * 38, hor); c.lineTo(960 + i * 330, 1080); c.stroke(); }
  const ph = (t * 0.35) % 1;
  for (let k = 0; k < 9; k++) { const z = (k + 1 - ph) / 9; const y = hor + (1080 - hor) * z * z; c.globalAlpha = 0.25 + 0.75 * z; c.beginPath(); c.moveTo(0, y); c.lineTo(1920, y); c.stroke(); }
  c.restore();
}

/** a soft drop shadow (offset rects, no shadowBlur) */
export function shadow(c: C, x: number, y: number, w: number, h: number, r: number, k = 1) {
  c.save();
  for (let i = 3; i >= 1; i--) { c.fillStyle = `rgba(0,0,0,${0.13 * k})`; U.rr(c, x - i * 7, y + i * 9, w + i * 14, h + i * 6, r + i * 7); c.fill(); }
  c.restore();
}

/** a chip label: returns its width */
export function chip(c: C, x: number, y: number, s: string, size: number, fill: string, col: string, o: { line?: string; align?: 'left' | 'center' | 'right'; sp?: number; a?: number } = {}) {
  const sp = o.sp ?? size * 0.1;
  const w = U.tw(s, BOLD, size, sp) + size * 1.3, h = size * 1.75;
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  c.save(); if (o.a !== undefined) c.globalAlpha *= o.a;
  U.box(c, x0, y - h / 2, w, h, h / 2, fill, o.line, 2.5);
  U.text(c, s, x0 + w / 2, y + size * 0.35, size, BOLD, col, 'center', sp);
  c.restore();
  return w;
}

/** kinetic headline: letters rise and settle one after another from t0 */
export function kinetic(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, t: number, t0: number, o: { align?: 'left' | 'center'; sp?: number; step?: number; dur?: number; rise?: number } = {}) {
  const sp = o.sp ?? 0, step = o.step ?? 0.022, dur = o.dur ?? 0.26, rise = o.rise ?? size * 0.45;
  const total = U.tw(s, fam, size, sp) - sp;
  let px = o.align === 'center' ? x - total / 2 : x;
  let n = 0;
  for (const ch of s) {
    const k = clamp((t - t0 - n * step) / dur);
    const adv = U.tw(ch, fam, size, sp);
    if (k > 0 && ch !== ' ') {
      const e = ease.outBack(k);
      c.save(); c.globalAlpha *= clamp(k * 2.5);
      U.text(c, ch, px, y + (1 - e) * rise, size, fam, col);
      c.restore();
    }
    px += adv; n++;
  }
  return total;
}

/** the header of a control beat: number disc, title, five progress dots */
export function controlHead(c: C, t: number, at: number, n: number, title: string, sub: string) {
  const k = ob(pr(t, at, at + 0.35, (x) => x));
  c.save(); c.translate(150, 150); c.scale(Math.max(0.001, k), Math.max(0.001, k));
  c.fillStyle = CORAL; c.beginPath(); c.arc(0, 0, 70, 0, TAU); c.fill();
  U.text(c, String(n), 0, 32, 92, WIDE, '#FFFFFF', 'center');
  c.restore();
  // fit between the number disc and the progress dots
  const size = Math.min(76, (76 * 1200) / U.tw(title, WIDE, 76));
  kinetic(c, title, 250, 160, size, WIDE, BONE, t, at + 0.06, { step: 0.012 });
  c.save(); c.globalAlpha = pr(t, at + 0.2, at + 0.5);
  U.text(c, sub, 254, 210, 32, MED, ASH);
  c.restore();
  // progress
  for (let i = 0; i < 5; i++) {
    const x = 1600 + i * 56, on = i < n;
    c.fillStyle = on ? (i === n - 1 ? CORAL : MINT) : 'rgba(152,160,186,0.25)';
    c.beginPath(); c.arc(x, 112, i === n - 1 ? 17 + 3 * Math.sin(t * 6) : 14, 0, TAU); c.fill();
  }
  U.text(c, `CONTROL ${n} OF 5`, 1822, 168, 24, BOLD, ASH, 'right', 3);
}

/** a stamp that slams down with a slight rotation */
export function stamp(c: C, s: string, x: number, y: number, size: number, col: string, t: number, at: number, rot = -0.07, fillBg = 'rgba(9,11,20,0.82)') {
  const k = clamp((t - at) / 0.16);
  if (k <= 0) return;
  c.save(); c.translate(x, y); c.rotate(rot); const s0 = 1 + 1.1 * (1 - ease.inQuad(k)); c.scale(s0, s0); c.globalAlpha *= clamp(k * 2);
  const w = U.tw(s, WIDE, size, 4) + size * 0.9, h = size * 1.45;
  U.box(c, -w / 2, -h / 2, w, h, size * 0.18, fillBg, col, size * 0.11);
  U.text(c, s, 0, size * 0.34, size, WIDE, col, 'center', 4);
  c.restore();
}

/** the four abilities: screenshot, mouse, keyboard, terminal on one recreated desktop */
export function abilities(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#6CA8FF', 1250, 430);
  const labs: [string, number, string][] = [['reads the screen', A.reads!, SKY], ['moves the mouse', A.moves!, CORAL], ['types', A.types!, AMBER], ['runs commands', A.runs!, MINT]];
  labs.forEach(([s, at, col], i) => {
    const y = 262 + i * 148;
    const on = t >= at - 0.05 && (i === 3 || t < labs[i + 1]![1] - 0.05);
    const k = pr(t, A.abil! + i * 0.07, A.abil! + 0.35 + i * 0.07);
    c.save(); c.translate(-60 * (1 - k), 0); c.globalAlpha = k;
    U.box(c, 72, y - 52, 540, 104, 22, on ? '#1B2142' : 'rgba(18,22,40,0.7)', on ? col : 'rgba(152,160,186,0.18)', on ? 4 : 2);
    c.fillStyle = on ? col : GRAPH; c.beginPath(); c.arc(120, y, on ? 17 : 13, 0, TAU); c.fill();
    U.text(c, s.toUpperCase(), 156, y + 13, 36, BOLD, on ? BONE : ASH, 'left', 1);
    c.restore();
  });
  // the desktop
  const dx = 660, dy = 190, dw = 1180, dh = 690;
  const k = pr(t, A.abil!, A.abil! + 0.45);
  c.save(); c.translate(960 * (1 - k) * 0.3, 0);
  const push = 1 + 0.025 * pr(t, A.abil!, A.abil! + 4.2, U.inOutSine);
  c.translate(dx + dw / 2, dy + dh / 2); c.scale(push, push); c.translate(-(dx + dw / 2), -(dy + dh / 2));
  shadow(c, dx, dy, dw, dh, 20);
  U.box(c, dx, dy, dw, dh, 20, '#151A2E', 'rgba(237,240,247,0.16)', 2);
  c.save(); U.rr(c, dx, dy, dw, dh, 20); c.clip();
  const wg = c.createLinearGradient(dx, dy, dx + dw, dy + dh); wg.addColorStop(0, '#1D2546'); wg.addColorStop(1, '#2A1B3C');
  c.fillStyle = wg; c.fillRect(dx, dy, dw, dh);
  c.fillStyle = '#0E1122'; c.fillRect(dx, dy, dw, 44);
  U.text(c, 'target desktop (a VM)', dx + 24, dy + 30, 20, MONOM, ASH);
  // a browser window behind, then a documents window with a search field and an Export button
  const web = U.chrome(c, dx + 620, dy + 110, 520, 360, 'browser');
  U.box(c, web.x + 20, web.y + 20, 480, 40, 20, '#0B0E1C', '#2A3254', 2);
  U.text(c, 'intranet.example / reports', web.x + 40, web.y + 48, 20, MONO, ASH);
  for (let i = 0; i < 3; i++) U.box(c, web.x + 20 + i * 165, web.y + 84, 150, 90, 12, ['#203056', '#2B2552', '#1F3A3A'][i]!);
  for (let i = 0; i < 5; i++) U.box(c, web.x + 20, web.y + 196 + i * 24, 200 + 250 * hash(i, 6, 7), 10, 5, '#2C3454');
  const win = U.chrome(c, dx + 46, dy + 80, 700, 470, 'Documents');
  U.box(c, win.x + 26, win.y + 24, 420, 58, 12, '#0B0E1C', t >= A.types! - 0.05 && t < A.runs! ? AMBER : '#3A4366', 3);
  const typed = 'quarterly report'.slice(0, Math.floor(clamp((t - A.types! + 0.02) / 0.52) * 16));
  U.text(c, typed || (t < A.types! - 0.05 ? 'Search files…' : ''), win.x + 46, win.y + 63, 28, MONOM, typed ? BONE : '#5B6385');
  if (t >= A.types! - 0.05 && t < A.runs! + 0.2 && Math.floor(t * 3.2) % 2 === 0) { c.fillStyle = AMBER; c.fillRect(win.x + 48 + U.tw(typed, MONOM, 28), win.y + 38, 4, 32); }
  const press = t >= A.click! && t < A.click! + 0.14 ? 1 : 0;
  U.box(c, win.x + 470, win.y + 24, 160, 58, 14, press ? '#D0493C' : CORAL);
  U.text(c, 'Export', win.x + 550, win.y + 63, 30, BOLD, '#FFFFFF', 'center');
  for (let i = 0; i < 4; i++) {
    const y = win.y + 112 + i * 66, hit = t >= A.types! + 0.55 && i === 1;
    U.box(c, win.x + 26, y, 604, 52, 10, hit ? '#2B2A18' : '#161B30', hit ? AMBER : undefined, 2);
    c.fillStyle = ['#6CA8FF', '#FFC15E', '#6EF0C8', '#A98BFF'][i]!; U.rr(c, win.x + 42, y + 11, 24, 30, 4); c.fill();
    U.text(c, ['invoice.pdf', 'quarterly-report.odt', 'team-photo.jpg', 'notes.md'][i]!, win.x + 86, y + 34, 24, MONO, BONE);
  }
  // the terminal slides up when the agent runs commands
  const tk = pr(t, A.runs! - 0.12, A.runs! + 0.28);
  if (tk > 0) {
    const ty = dy + dh - 320 * tk + 20;
    const term = U.chrome(c, dx + 420, ty, 720, 300, 'terminal', '#10131F', '#07090F');
    const cmd = '$ ls -lh ~/Pictures';
    U.text(c, cmd.slice(0, Math.floor(clamp((t - A.runs! - 0.1) / 0.45) * cmd.length)), term.x + 24, term.y + 50, 28, MONOM, BONE);
    ['-rw-r--r--  3.1M  photo_01.jpg', '-rw-r--r--  3.2M  photo_01_edited.jpg'].forEach((s, i) => { if (t > A.runs! + 0.62 + i * 0.12) U.text(c, s, term.x + 24, term.y + 100 + i * 40, 25, MONO, i ? MINT : ASH); });
    if (t > A.runs! + 0.9) U.text(c, '$ ▌', term.x + 24, term.y + 196, 28, MONOM, BONE);
  }
  // screenshot: a scan line and the detected elements
  const sk = pr(t, A.reads! - 0.05, A.reads! + 0.6, (x) => x);
  if (sk > 0 && t < A.moves! + 0.2) {
    const sy = dy + 44 + (dh - 44) * sk;
    if (sk < 1) { c.fillStyle = 'rgba(108,168,255,0.18)'; c.fillRect(dx, dy + 44, dw, sy - dy - 44); c.fillStyle = SKY; c.fillRect(dx, sy - 3, dw, 6); }
    const boxes: [number, number, number, number, string][] = [[win.x + 26, win.y + 24, 420, 58, 'text field'], [win.x + 470, win.y + 24, 160, 58, 'button'], [win.x + 26, win.y + 112, 604, 250, 'file list']];
    boxes.forEach(([bx, by, bw, bh, lab]) => {
      if (sy < by) return;
      c.strokeStyle = SKY; c.lineWidth = 4; c.setLineDash([14, 8]); c.strokeRect(bx - 6, by - 6, bw + 12, bh + 12); c.setLineDash([]);
      chip(c, bx + bw - 4, by - 10, lab, 18, SKY, '#06102A', { align: 'right' });
    });
    const fk = clamp(1 - Math.abs(t - A.reads! - 0.62) / 0.12);
    if (fk > 0) { c.fillStyle = `rgba(255,255,255,${0.35 * fk})`; c.fillRect(dx, dy, dw, dh); }
  }
  // the cursor
  const bx = win.x + 560, by = win.y + 60;
  let cx = dx + 1000, cy = dy + 620;
  if (t >= A.moves!) { const m = pr(t, A.moves!, A.click!, ease.inOutCubic); cx = lerp(dx + 1000, bx, m) - 120 * Math.sin(Math.PI * m); cy = lerp(dy + 620, by, m); }
  if (t >= A.types! - 0.1) { const m = pr(t, A.types! - 0.1, A.types! + 0.2, ease.inOutCubic); cx = lerp(bx, win.x + 420, m); cy = lerp(by, win.y + 66, m); }
  if (t >= A.runs!) { const m = pr(t, A.runs!, A.runs! + 0.35, ease.inOutCubic); cx = lerp(win.x + 420, dx + 520, m); cy = lerp(win.y + 66, dy + 640, m); }
  U.ripple(c, bx, by, t - A.click!, CORAL, 10, 90, 0.55);
  U.cursorArrow(c, cx, cy, 1.15, press);
  c.restore();
  c.restore();
  c.save(); c.globalAlpha = k; chip(c, 80, 150, 'WHAT THE AGENT CAN DO', 26, 'rgba(108,168,255,0.14)', SKY, { line: SKY }); c.restore();
  U.ILLU(c, 1840, 140);
}

/** demo 1: the missing chip on a heart-rate monitor board (KiCad) */
export function pcb(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#FF6F61', 960, 400);
  const k = pr(t, A.pcbIn!, A.pcbIn! + 0.35);
  const push = 1.0 + 0.07 * pr(t, A.pcbIn!, A.part!, U.inOutSine);
  const bx = 300, by = 212, bw = 1320, bh = 742, sc = bw / 640;
  const landed = t >= A.chip!;
  c.save(); c.translate(960, 560); c.scale(push, push); c.translate(-960, -560);
  shadow(c, bx, by, bw, bh, 22);
  U.box(c, bx, by, bw, bh, 22, '#0B1022', 'rgba(237,240,247,0.18)', 2);
  c.save(); U.rr(c, bx, by, bw, bh, 22); c.clip();
  c.translate(bx, by); c.scale(sc, bh / 360);
  U.screenPCB(c, { chip: landed ? 1 : 0, routes: pr(t, A.route0!, A.route1!, (x) => x), ratsnest: pr(t, A.pcbIn! + 0.2, A.pcbIn! + 0.6), header: false });
  // the hole in the design: a pulsing footprint waiting for U2
  if (!landed) {
    const { x, y } = U.PCB_U2;
    c.globalAlpha = pr(t, A.pcbIn! + 0.3, A.pcbIn! + 0.6) * (0.7 + 0.3 * Math.sin(t * 8));
    c.strokeStyle = CORAL; c.lineWidth = 4; c.setLineDash([10, 7]); c.strokeRect(x - 62, y - 62, 124, 124); c.setLineDash([]);
    U.text(c, 'U2 ?', x, y + 11, 32, MONOB, CORAL, 'center');
    c.globalAlpha = 1;
  }
  c.restore();
  U.box(c, bx, by, bw, 46, 0, '#141A33');
  U.text(c, 'PCB editor — heart_rate_monitor', bx + bw / 2, by + 31, 22, MONOM, ASH, 'center');
  c.restore();
  // the footprint on screen, through the push
  const fx = 960 + (bx + U.PCB_U2.x * sc - 960) * push, fy = 560 + (by + U.PCB_U2.y * (bh / 360) - 560) * push;
  // a parts tray beside the editor; the pointer drags U2 out of it into the footprint
  const tx = 1776, ty = 632;
  const tray = pr(t, A.pcbIn! + 0.2, A.pcbIn! + 0.55) * (1 - pr(t, A.chip! + 0.25, A.chip! + 0.65));
  if (tray > 0) {
    c.save(); c.globalAlpha = tray;
    U.box(c, 1686, 532, 180, 210, 18, '#121833', 'rgba(237,240,247,0.2)', 2);
    U.text(c, 'PARTS', tx, 726, 24, BOLD, ASH, 'center', 4);
    c.restore();
  }
  const d = pr(t, A.chip! - 0.72, A.chip!, ease.inOutCubic);
  const chx = lerp(tx, fx, d), chy = lerp(ty - 14, fy, d) - 80 * Math.sin(Math.PI * d), chs = lerp(0.56 * sc, sc * push, d);
  if (!landed) {
    c.save(); c.globalAlpha = pr(t, A.pcbIn! + 0.3, A.pcbIn! + 0.6);
    c.translate(chx, chy); c.scale(chs, chs); U.chipU2(c, 0, 0);
    c.restore();
  }
  // the pointer: to the tray, drag, then back to the board while the traces route
  let px: number, py: number, press = 0;
  if (t < A.chip! - 0.72) {
    const m = pr(t, A.pcbIn! + 0.5, A.chip! - 0.78, ease.inOutCubic);
    px = lerp(1350, tx + 16, m); py = lerp(880, ty, m);
  } else if (!landed) {
    px = chx + 16; py = chy + 14; press = 1;
  } else {
    const m = pr(t, A.chip! + 0.08, A.chip! + 0.45, ease.inOutCubic), work = t > A.route0! ? 1 : 0;
    px = lerp(fx + 16, 880, m) + 60 * Math.sin((t - A.route0!) * 4.2) * work;
    py = lerp(fy + 14, 560, m) + 40 * Math.cos((t - A.route0!) * 3.3) * work;
  }
  U.cursorArrow(c, px, py, 1.2, press);
  U.ripple(c, fx, fy, t - A.chip!, CORAL, 40, 190, 0.6);
  c.save(); c.globalAlpha = k;
  chip(c, 80, 96, "NVIDIA'S DEMO · SCREEN 6 OF 8 · TIME-LAPSE", 26, 'rgba(255,111,97,0.15)', EMBER, { line: CORAL });
  kinetic(c, 'WIRE IN THE MISSING CHIP', 80, 186, 64, WIDE, BONE, t, A.pcbIn! + 0.1, { step: 0.012 });
  c.restore();
  U.miniWall(c, 1664, 152, 5, CORAL, k);
  const done = pr(t, A.route1! - 0.05, A.route1! + 0.3, (x) => x);
  if (done > 0) { c.save(); c.translate(1500, 890); c.scale(ob(done), ob(done)); chip(c, 0, 0, '✓ ROUTED', 40, MINT, '#06251C', { align: 'center' }); c.restore(); }
  U.ILLU(c, 1840, 110);
}

/** demo 2: the 3D part (the part itself is the 3D layer); the reference video plays on the left */
export function partOverlay(c: C, t: number, A: Anchors) {
  const k = pr(t, A.part!, A.part! + 0.35);
  c.save(); c.globalAlpha = k;
  chip(c, 80, 96, "NVIDIA'S DEMO · SCREEN 4 OF 8 · TIME-LAPSE", 26, 'rgba(255,193,94,0.15)', AMBER, { line: AMBER });
  c.restore();
  kinetic(c, 'REBUILD IT FROM A VIDEO', 80, 186, 64, WIDE, BONE, t, A.part! + 0.08, { step: 0.012 });
  // the reference video player
  const vx = 80 - 700 * (1 - k), vy = 290, vw = 700, vh = 420;
  shadow(c, vx, vy, vw, vh, 18);
  U.box(c, vx, vy, vw, vh, 18, '#0A0C14', 'rgba(237,240,247,0.2)', 2);
  U.text(c, 'reference video · CAD session', vx + 24, vy + 38, 22, MONOM, ASH);
  const p = pr(t, A.part!, A.books!, (x) => x);
  c.save(); c.translate(vx + 350, vy + 210);
  c.strokeStyle = 'rgba(152,160,186,0.35)'; c.lineWidth = 1.5;
  for (let i = -6; i <= 6; i++) { c.beginPath(); c.moveTo(i * 44, -130); c.lineTo(i * 44, 130); c.stroke(); }
  for (let j = -3; j <= 3; j++) { c.beginPath(); c.moveTo(-290, j * 40); c.lineTo(290, j * 40); c.stroke(); }
  // the sketch being drawn in the video
  const n = Math.floor(120 * clamp(p * 1.4));
  c.strokeStyle = MINT; c.lineWidth = 5; c.beginPath();
  const path = (u: number): [number, number] => {
    if (u < 0.35) return [lerp(-170, 80, u / 0.35), 70];
    if (u < 0.65) { const a = Math.PI / 2 - Math.PI * ((u - 0.35) / 0.3); return [80 + 70 * Math.cos(a), 70 * Math.sin(a)]; }
    if (u < 0.85) return [lerp(80, -170, (u - 0.65) / 0.2), -70];
    return [-170, lerp(-70, 70, (u - 0.85) / 0.15)];
  };
  for (let i = 0; i <= n; i++) { const [x, y] = path(i / 120); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
  c.stroke();
  if (p > 0.72) { c.beginPath(); c.arc(84, 0, 30 * clamp((p - 0.72) * 6), 0, TAU); c.stroke(); }
  const [hx, hy] = path(Math.min(1, n / 120));
  U.cursorArrow(c, hx, hy, 0.8, 0, '#FFFFFF', '#111111');
  c.restore();
  U.box(c, vx + 24, vy + vh - 40, vw - 48, 8, 4, '#2A3050');
  U.box(c, vx + 24, vy + vh - 40, (vw - 48) * clamp(p * 0.85 + 0.1), 8, 4, CORAL);
  c.fillStyle = BONE; c.beginPath(); c.moveTo(vx + 24, vy + vh - 68); c.lineTo(vx + 24, vy + vh - 50); c.lineTo(vx + 40, vy + vh - 59); c.fill();
  c.save(); c.globalAlpha = pr(t, A.part! + 0.3, A.part! + 0.6);
  chip(c, 1360, 880, 'the part, rebuilt in SolveSpace', 28, 'rgba(110,240,200,0.14)', MINT, { line: MINT, align: 'center' });
  c.restore();
  U.miniWall(c, 1664, 152, 3, AMBER, k);
  U.ILLU(c, 1840, 110);
}

/** demo 3: a train trip for two on a test booking site */
export function booking(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#6CA8FF', 700, 420);
  const k = pr(t, A.books!, A.books! + 0.3);
  chip(c, 80, 96, "NVIDIA'S DEMO · SCREEN 2 OF 8 · TIME-LAPSE", 26, 'rgba(108,168,255,0.15)', SKY, { line: SKY, a: k });
  kinetic(c, 'BOOK A TRIP FOR TWO', 80, 186, 64, WIDE, BONE, t, A.books! + 0.04, { step: 0.012 });
  const bx = 150 - 80 * (1 - k), by = 235, bw = 1160, bh = 660;
  shadow(c, bx, by, bw, bh, 20);
  c.save(); U.rr(c, bx, by, bw, bh, 20); c.clip(); c.translate(bx, by); c.scale(bw / 640, bh / 360);
  const p = pr(t, A.books!, A.booked!, (x) => x);
  U.screenBooking(c, p, true);
  c.restore();
  // the ticket
  const tk = pr(t, A.booked! - 0.1, A.booked! + 0.35, (x) => x);
  if (tk > 0) {
    const x = lerp(2100, 1352, ease.outBack(tk)), y = 370;
    c.save(); c.translate(x, y); c.rotate(0.05);
    shadow(c, 0, 0, 500, 370, 18);
    U.box(c, 0, 0, 500, 370, 18, '#FFF7E6');
    U.text(c, '2 PASSENGERS', 36, 66, 36, WIDEB, '#1C2740');
    U.text(c, 'Shanghai → Nanjing', 36, 124, 32, BOLD, '#3A4560');
    U.text(c, 'Nanjing → Beijing', 36, 170, 32, BOLD, '#3A4560');
    c.strokeStyle = '#B7A988'; c.setLineDash([10, 9]); c.lineWidth = 3; c.beginPath(); c.moveTo(20, 202); c.lineTo(480, 202); c.stroke(); c.setLineDash([]);
    U.text(c, '$191.16', 36, 270, 64, BLACK, '#1C2740');
    U.text(c, 'arrives 17:13', 36, 316, 32, BOLD, '#1F9D6A');
    U.text(c, "the project's recorded run", 36, 352, 20, MED, '#8A7C5C');
    c.restore();
  }
  c.save(); c.globalAlpha = pr(t, A.books! + 0.2, A.books! + 0.5); chip(c, 730, 928, 'a mock site: made-up travellers and card', 24, 'rgba(9,11,20,0.8)', ASH, { line: GRAPH, align: 'center' }); c.restore();
  U.miniWall(c, 1664, 152, 1, SKY, k);
  U.ILLU(c, 1840, 110);
}

/** the eight screens once more, drained of colour (built once, on first use) */
let drained: HTMLCanvasElement[] | null = null;
function drainedScreens() {
  drained ??= U.SCREENS.map((draw) => {
    const cv = document.createElement('canvas'); cv.width = 680; cv.height = 382;
    const g = cv.getContext('2d')!;
    g.scale(680 / 640, 382 / 360); draw(g);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'saturation'; g.globalAlpha = 0.85; g.fillStyle = 'hsl(0,0%,50%)'; g.fillRect(0, 0, 680, 382);
    return cv;
  });
  return drained;
}

/** the turn: everything freezes, DISTRUST slams in */
export function distrust(c: C, t: number, A: Anchors) {
  c.fillStyle = '#05060B'; c.fillRect(0, 0, 1920, 1080);
  // the eight screens, frozen and drained
  const shots = drainedScreens();
  for (let i = 0; i < 8; i++) {
    const x = 150 + (i % 4) * 420, y = 56 + Math.floor(i / 4) * 700;
    const sk = pr(t, A.turn!, A.turn! + 0.5);
    c.save(); c.translate(x + 170, y + 95); const s = 1 - 0.06 * sk; c.scale(s, s); c.translate(-(x + 170), -(y + 95));
    c.drawImage(shots[i]!, x, y, 340, 191);
    c.fillStyle = `rgba(6,8,16,${0.3 + 0.3 * sk})`; c.fillRect(x, y, 340, 191);
    c.strokeStyle = 'rgba(152,160,186,0.3)'; c.lineWidth = 3; c.strokeRect(x, y, 340, 191);
    U.cursorArrow(c, x + 60 + 220 * hash(i, 3, 3), y + 40 + 100 * hash(i, 4, 3), 0.75, 0, CORAL, 'rgba(255,255,255,0.6)');
    c.restore();
  }
  // scan line
  const sy = 1180 * pr(t, A.turn!, A.turn! + 0.75, U.inOutSine) - 50;
  if (sy < 1130) { c.fillStyle = 'rgba(255,111,97,0.14)'; c.fillRect(0, sy - 120, 1920, 120); c.fillStyle = CORAL; c.fillRect(0, sy, 1920, 6); }
  c.save(); c.globalAlpha = pr(t, A.turn!, A.turn! + 0.12);
  U.text(c, 'THE CLEVER PART IS', 960, 430, 56, BOLD, ASH, 'center', 10);
  c.restore();
  const at = A.distrust!;
  const k = clamp((t - at) / 0.22);
  if (k > 0) {
    const s = 1 + 0.5 * (1 - ease.outExpo(k));
    c.save(); c.translate(960, 600); c.scale(s, s); c.globalAlpha = clamp(k * 3);
    U.text(c, 'DISTRUST', 0, 60, 232, WIDE, BONE, 'center', 6);
    c.restore();
    c.fillStyle = CORAL; c.fillRect(960 - 620 * ease.outExpo(k), 700, 1240 * ease.outExpo(k), 14);
    // a padlock closing on the beat
    const sh = 40 * (1 - clamp((t - at - 0.12) / 0.16));
    c.save(); c.translate(960, 250); c.strokeStyle = CORAL; c.lineWidth = 16; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-40, -8); c.lineTo(-40, -44 - sh); c.arc(0, -44 - sh, 40, Math.PI, 0); c.lineTo(40, -8 - (sh > 4 ? sh : 0)); c.stroke();
    U.box(c, -64, -12, 128, 96, 18, CORAL); c.fillStyle = INK; c.beginPath(); c.arc(0, 30, 12, 0, TAU); c.fill(); c.fillRect(-5, 36, 10, 24);
    c.restore();
  }
}

/** the NVIDIA blog quote (the sandbox is the 3D layer on the right) */
export function quote(c: C, t: number, A: Anchors) {
  const words = ['“The', 'agent', 'cannot', 'be', 'trusted', 'to', 'limit', 'itself.”'];
  const keys = ['q0', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7'];
  chip(c, 110, 130, 'NVIDIA SAYS', 28, 'rgba(255,111,97,0.14)', EMBER, { line: CORAL, a: pr(t, A.quote!, A.quote! + 0.3) });
  const lines: number[][] = [[0, 1, 2], [3, 4, 5], [6, 7]];
  lines.forEach((ids, li) => {
    let x = 108; const y = 360 + li * 150;
    for (const i of ids) {
      const w = words[i]!;
      const at = A[keys[i]!]!;
      const k = clamp((t - at + 0.05) / 0.2);
      const col = i >= 3 && i <= 4 ? CORAL : BONE;
      c.save(); c.globalAlpha = 0.18 + 0.82 * ease.outCubic(k);
      U.text(c, w, x, y + 14 * (1 - ease.outCubic(k)), 124, SERIF, col);
      c.restore();
      x += U.tw(w + ' ', SERIF, 124);
    }
  });
  c.save(); c.globalAlpha = pr(t, A.quote! + 0.6, A.quote! + 0.9);
  c.fillStyle = CORAL; c.fillRect(112, 726, 90, 7);
  U.text(c, 'NVIDIA research blog · 18 Dec 2026', 112, 786, 34, MED, ASH);
  c.restore();
}

/** the model proposes; five gates outside it decide */
export function gates(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#A98BFF', 960, 460);
  kinetic(c, 'FIVE CONTROLS, OUTSIDE THE MODEL', 960, 170, 68, WIDE, BONE, t, A.gates! + 0.05, { align: 'center', step: 0.01 });
  c.save(); c.globalAlpha = pr(t, A.gates! + 0.3, A.gates! + 0.6);
  U.text(c, 'approval, no-repeat and evidence: NOCA’s own runtime only', 960, 240, 32, BOLD, ASH, 'center');
  c.restore();
  const k = pr(t, A.gates!, A.gates! + 0.4);
  // the model
  c.save(); c.translate(-320 * (1 - k), 0);
  shadow(c, 90, 420, 360, 330, 30);
  U.box(c, 90, 420, 360, 330, 30, '#221C44', VIOLET, 4);
  for (let i = 0; i < 18; i++) { const a = i * 2.4 + t * 0.7, r = 40 + 34 * hash(i, 1, 4); c.fillStyle = i % 3 ? 'rgba(169,139,255,0.7)' : 'rgba(237,240,247,0.8)'; c.beginPath(); c.arc(270 + r * Math.cos(a), 530 + r * 0.7 * Math.sin(a), 8, 0, TAU); c.fill(); }
  U.text(c, 'THE MODEL', 270, 665, 42, WIDEB, BONE, 'center');
  U.text(c, 'proposes', 270, 712, 32, MED, VIOLET, 'center');
  c.restore();
  // the machine
  c.save(); c.translate(320 * (1 - k), 0);
  shadow(c, 1470, 420, 360, 330, 30);
  U.box(c, 1470, 420, 360, 330, 30, '#13221F', MINT, 4);
  U.box(c, 1550, 470, 200, 130, 10, '#0A0D16', 'rgba(237,240,247,0.35)', 3);
  c.fillStyle = 'rgba(237,240,247,0.35)'; c.fillRect(1625, 600, 50, 22); c.fillRect(1600, 620, 100, 8);
  U.cursorArrow(c, 1640, 510, 0.8);
  U.text(c, 'THE MACHINE', 1650, 665, 40, WIDEB, BONE, 'center');
  U.text(c, 'acts', 1650, 712, 32, MED, MINT, 'center');
  c.restore();
  // five gates rising, each with its icon
  const labs = ['keys', 'window', 'approval', 'no repeat', 'evidence'];
  for (let i = 0; i < 5; i++) {
    const x = 560 + i * 200;
    const g = ob(pr(t, A.five! + i * 0.2, A.five! + i * 0.2 + 0.35, (v) => v));
    if (g <= 0) continue;
    const h = 380 * g;
    U.box(c, x - 80, 790 - h, 160, h, 20, '#161B30', CORAL, 4);
    c.save(); c.globalAlpha = clamp((g - 0.6) * 3);
    U.text(c, String(i + 1), x, 790 - h + 70, 56, WIDE, CORAL, 'center');
    gateIcon(c, i, x, 790 - h + 190);
    U.text(c, labs[i]!, x, 790 - h + 320, 28, BOLD, BONE, 'center', 1);
    c.restore();
  }
  // the proposal leaves the model, hits gate 1 and bounces off it
  const m = pr(t, A.five! + 0.9, A.five! + 1.45, ease.inQuad);
  const b = clamp((t - A.five! - 1.45) / 0.7);
  const px = lerp(300, 462, m) - 64 * Math.sin(Math.PI * b) * (1 - 0.5 * b);
  if (t > A.five! + 0.9) { c.fillStyle = AMBER; c.beginPath(); c.arc(px, 585, 18 + 4 * Math.sin(t * 9), 0, TAU); c.fill(); c.fillStyle = 'rgba(255,193,94,0.25)'; c.beginPath(); c.arc(px, 585, 38, 0, TAU); c.fill(); }
  U.ripple(c, 480, 585, t - A.five! - 1.45, AMBER, 12, 80, 0.4);
}

/** the gate icons: a key, an eye, a tick, a one-way loop, a document */
function gateIcon(c: C, i: number, x: number, y: number) {
  c.save(); c.translate(x, y); c.strokeStyle = BONE; c.fillStyle = BONE; c.lineWidth = 9; c.lineCap = 'round'; c.lineJoin = 'round';
  if (i === 0) { c.beginPath(); c.arc(-18, 0, 20, 0, TAU); c.moveTo(2, 0); c.lineTo(44, 0); c.moveTo(28, 0); c.lineTo(28, 16); c.moveTo(42, 0); c.lineTo(42, 20); c.stroke(); }
  if (i === 1) { c.beginPath(); c.moveTo(-48, 0); c.quadraticCurveTo(0, -44, 48, 0); c.quadraticCurveTo(0, 44, -48, 0); c.closePath(); c.stroke(); c.beginPath(); c.arc(0, 0, 13, 0, TAU); c.fill(); }
  if (i === 2) { c.strokeStyle = MINT; c.lineWidth = 14; c.beginPath(); c.moveTo(-34, 4); c.lineTo(-10, 28); c.lineTo(36, -24); c.stroke(); }
  if (i === 3) { c.beginPath(); c.arc(0, 0, 32, -0.2, TAU - 1.1); c.stroke(); c.beginPath(); c.moveTo(34, -28); c.lineTo(34, -4); c.lineTo(10, -8); c.stroke(); c.strokeStyle = CORAL; c.beginPath(); c.moveTo(-30, 30); c.lineTo(30, -30); c.stroke(); }
  if (i === 4) { c.beginPath(); c.moveTo(-28, -40); c.lineTo(14, -40); c.lineTo(30, -24); c.lineTo(30, 40); c.lineTo(-28, 40); c.closePath(); c.stroke(); c.strokeStyle = MINT; c.beginPath(); c.moveTo(-14, 6); c.lineTo(-2, 18); c.lineTo(18, -8); c.stroke(); }
  c.restore();
}

/** 1: keys never enter the sandbox */
export function keys(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#6CA8FF', 960, 500);
  controlHead(c, t, A.c1! - 0.15, 1, 'KEYS STAY OUTSIDE', 'NOCA’s host services hold the credentials, not the sandbox');
  const k = pr(t, A.c1! - 0.15, A.c1! + 0.25);
  // the sandbox
  c.save(); c.translate(-200 * (1 - k), 0);
  U.box(c, 120, 330, 640, 540, 34, 'rgba(108,168,255,0.07)', SKY, 5);
  U.text(c, 'SANDBOX', 440, 398, 44, WIDEB, SKY, 'center', 4);
  U.text(c, 'the agent runs here', 440, 440, 28, MED, ASH, 'center');
  U.box(c, 290, 520, 300, 220, 20, '#161B30', 'rgba(237,240,247,0.2)', 2);
  U.cursorArrow(c, 405 + 30 * Math.sin(t * 2.2), 590 + 22 * Math.sin(t * 3.1), 1.7);
  U.text(c, 'agent', 440, 780, 30, BOLD, BONE, 'center');
  c.restore();
  // the host vault
  c.save(); c.translate(200 * (1 - k), 0);
  U.box(c, 1160, 330, 640, 540, 34, '#141F1D', MINT, 5);
  U.text(c, 'HOST', 1480, 398, 44, WIDEB, MINT, 'center', 4);
  U.text(c, 'the keys live here', 1480, 440, 28, MED, ASH, 'center');
  ['MODEL KEY', 'TOOL KEY', 'SSH LOGIN'].forEach((s, i) => {
    const y = 490 + i * 116, pulse = t >= A.keys! + i * 0.08 ? Math.pow(0.5, (t - A.keys! - i * 0.08) / 0.18) : 0;
    U.box(c, 1230 - 8 * pulse, y - 4 * pulse, 500 + 16 * pulse, 92 + 8 * pulse, 18, pulse > 0.3 ? '#2D3B22' : '#1B2A27', pulse > 0.3 ? AMBER : 'rgba(110,240,200,0.4)', 3);
    c.save(); c.translate(1290, y + 46); c.strokeStyle = AMBER; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.moveTo(17, 0); c.lineTo(74, 0); c.moveTo(56, 0); c.lineTo(56, 18); c.moveTo(72, 0); c.lineTo(72, 22); c.stroke(); c.restore();
    U.text(c, s, 1420, y + 60, 38, BOLD, BONE, 'left', 2);
  });
  c.restore();
  // a key tries to fly in and bounces off the sandbox wall
  const fly = pr(t, A.never! - 0.25, A.never! + 0.05, ease.inQuad);
  const back = pr(t, A.never! + 0.05, A.never! + 0.55, ease.outCubic);
  if (t > A.never! - 0.25) {
    const x = back > 0 ? lerp(790, 980, back) : lerp(1200, 790, fly), y = back > 0 ? lerp(560, 660, back) + 60 * Math.sin(Math.PI * back) : 560;
    c.save(); c.translate(x, y); c.rotate(back * 2.5); c.strokeStyle = AMBER; c.lineWidth = 12; c.lineCap = 'round';
    c.beginPath(); c.arc(0, 0, 24, 0, TAU); c.moveTo(24, 0); c.lineTo(104, 0); c.moveTo(80, 0); c.lineTo(80, 24); c.moveTo(102, 0); c.lineTo(102, 30); c.stroke(); c.restore();
    U.ripple(c, 764, 560, t - A.never! - 0.05, AMBER, 12, 120, 0.45);
  }
  stamp(c, 'NEVER ENTERS', 440, 862, 48, CORAL, t, A.box1!, -0.06);
  U.ILLU(c, 1840, 1000);
}

/** 2: a click aimed at a window is refused if that window moved, closed or got covered (app content is not compared) */
export function stale(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#FF6F61', 760, 540);
  controlHead(c, t, A.c2! - 0.15, 2, 'CHECK THE WINDOW FIRST', 'the click is tied to the window screenshot it was chosen from');
  const dx = 110, dy = 280, dw = 1100, dh = 620;
  const popped = t >= A.changed!;
  const sh = popped ? 14 * Math.pow(0.5, (t - A.changed!) / 0.07) * Math.sin(t * 80) : 0;
  shadow(c, dx, dy, dw, dh, 20);
  // on "moves" the window shifts out of the frame the screenshot was taken in
  const nudge = -46 * Math.sin(Math.PI * pr(t, A.moves9! - 0.05, A.moves9! + 0.6, (x) => x));
  c.save(); c.translate(nudge, 0);
  const win = U.chrome(c, dx, dy, dw, dh, 'mail — draft', '#1B2035', '#E9ECF4');
  U.text(c, 'To:  finance@example.com', win.x + 40, win.y + 62, 30, MONOM, '#333B55');
  for (let i = 0; i < 6; i++) U.box(c, win.x + 40, win.y + 100 + i * 46, 520 + 380 * hash(i, 9, 1), 16, 8, '#C7CDDC');
  const save = { x: win.x + 690, y: win.y + 430, w: 270, h: 90 };
  U.box(c, save.x, save.y, save.w, save.h, 18, '#2E6BD9');
  U.text(c, 'Save draft', save.x + save.w / 2, save.y + 57, 36, BOLD, '#FFFFFF', 'center');
  c.restore();
  // the window screenshot: a flash and a frame around the mail window
  const shot = pr(t, A.screen!, A.screen! + 0.25);
  if (shot > 0) {
    const fk = clamp(1 - Math.abs(t - A.screen! - 0.06) / 0.14);
    if (fk > 0) { c.fillStyle = `rgba(255,255,255,${0.45 * fk})`; c.fillRect(dx, dy, dw, dh); }
    c.save(); c.globalAlpha = shot; c.strokeStyle = SKY; c.lineWidth = 6; c.setLineDash([22, 14]);
    U.rr(c, dx - 14, dy - 14, dw + 28, dh + 28, 26); c.stroke(); c.restore();
  }
  // a second, separate window slides over the Save button
  const tx = save.x + 135, ty = save.y + 45;
  if (popped) {
    const k = ob(clamp((t - A.changed!) / 0.28));
    c.save(); c.globalAlpha = clamp((t - A.changed!) / 0.1); c.translate(150 * (1 - Math.min(1, k)) + sh, -30 * (k - 1));
    const px = 560, py = 560, pw = 720, ph = 345;
    shadow(c, px, py, pw, ph, 20, 2.4);
    const pop = U.chrome(c, px, py, pw, ph, 'another window', '#3B1D28', '#FFFFFF');
    U.box(c, px, py, pw, ph, 12, 'rgba(0,0,0,0)', CORAL, 4);
    U.text(c, 'Delete all messages?', pop.x + pw / 2, py + 100, 44, BLACK, '#1C2033', 'center');
    U.text(c, 'This cannot be undone.', pop.x + pw / 2, py + 146, 28, MED, '#5B6178', 'center');
    U.box(c, tx - 355, ty - 45, 230, 90, 18, '#E7E9F0'); U.text(c, 'Cancel', tx - 240, ty + 12, 34, BOLD, '#333B55', 'center');
    U.box(c, tx - 115, ty - 45, 230, 90, 18, '#D8362E'); U.text(c, 'Delete all', tx, ty + 12, 34, BOLD, '#FFFFFF', 'center');
    c.restore();
  }
  // the cursor aims at the Save button; once the other window is there the same spot is "Delete all"
  const m = pr(t, A.c2! + 0.3, A.screen! + 0.7, ease.inOutCubic);
  U.cursorArrow(c, lerp(dx + 200, tx, m), lerp(dy + 560, ty, m), 1.3);
  if (shot > 0) chip(c, dx + 24, dy + dh + 40, 'CAPTURED: the mail window', 28, 'rgba(108,168,255,0.16)', SKY, { line: SKY, a: shot });
  // the honest limit of the check, on screen for the whole beat
  c.save(); c.globalAlpha = pr(t, A.screen! + 0.1, A.screen! + 0.4);
  U.text(c, 'Window captures only. Changes inside the app are not checked.', 670, dy + dh + 50, 30, MED, ASH);
  c.restore();
  // the checker on the right
  const gk = pr(t, A.c2! + 0.05, A.c2! + 0.45);
  c.save(); c.translate(260 * (1 - gk), 0);
  U.box(c, 1330, 300, 470, 580, 30, '#141830', 'rgba(237,240,247,0.16)', 2);
  U.text(c, 'controller', 1565, 362, 36, WIDEB, BONE, 'center');
  U.text(c, 'last check before the click', 1565, 402, 26, MED, ASH, 'center');
  const req = pr(t, A.click2! - 0.45, A.click2!, ease.inOutCubic);
  if (t > A.click2! - 0.45) {
    const y = lerp(880, 476, req);
    U.box(c, 1360, y - 46, 410, 92, 16, '#2A2440', AMBER, 3);
    U.text(c, 'click (812, 440)', 1565, y + 11, 32, MONOB, AMBER, 'center');
  }
  const checks: [string, boolean][] = [['window still there', true], ['same place and size', true], ['nothing covering it', false]];
  checks.forEach(([s, ok], i) => {
    const q = pr(t, A.click2! + 0.02 + i * 0.1, A.click2! + 0.18 + i * 0.1, (x) => x);
    if (q <= 0) return;
    const y = 560 + i * 62;
    c.save(); c.globalAlpha = clamp(q * 2); c.translate(30 * (1 - ease.outCubic(q)), 0);
    U.text(c, ok ? '✓' : '✗', 1378, y + 12, 40, BLACK, ok ? MINT : CORAL, 'center');
    U.text(c, s, 1410, y + 10, 30, BOLD, ok ? BONE : CORAL);
    c.restore();
  });
  c.restore();
  stamp(c, 'CLICK REFUSED', 610, 470, 84, CORAL, t, A.refused!, -0.09);
  const lk = pr(t, A.again!, A.again! + 0.4, (x) => x);
  if (lk > 0) {
    c.save(); c.translate(1565, 778); c.globalAlpha = clamp(lk * 2);
    c.strokeStyle = MINT; c.lineWidth = 11; c.lineCap = 'round';
    c.beginPath(); c.arc(0, -10, 36, -0.3 - TAU * 0.82 * lk, -0.3); c.stroke();
    c.fillStyle = MINT; const a = -0.3; c.beginPath(); c.moveTo(36 * Math.cos(a) + 16, -10 + 36 * Math.sin(a) - 4); c.lineTo(36 * Math.cos(a) - 16, -10 + 36 * Math.sin(a) - 7); c.lineTo(36 * Math.cos(a) + 2, -10 + 36 * Math.sin(a) + 23); c.fill();
    U.text(c, 'look again', 0, 76, 32, BOLD, MINT, 'center');
    c.restore();
  }
  U.ILLU(c, 1840, 1000);
}

/** 3: an approval covers only the exact call */
export function approve(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#6EF0C8', 900, 500);
  controlHead(c, t, A.c3! - 0.15, 3, 'APPROVAL = THAT EXACT CALL', 'bound to the arguments you reviewed');
  const card = (x: number, y: number, w: number, args: string, hi: boolean, a: number) => {
    c.save(); c.globalAlpha *= a;
    shadow(c, x, y, w, 330, 24);
    U.box(c, x, y, w, 330, 24, '#161B30', hi ? MINT : 'rgba(237,240,247,0.2)', hi ? 4 : 2);
    U.text(c, 'ACTION', x + 36, y + 58, 26, BOLD, ASH, 'left', 4);
    U.text(c, 'click  "Send report"', x + 36, y + 118, 40, MONOB, BONE);
    U.text(c, args, x + 36, y + 172, 34, MONOM, hi ? MINT : AMBER);
    c.restore();
  };
  const inK = pr(t, A.c3! - 0.15, A.c3! + 0.25);
  card(120 - 300 * (1 - inK), 340, 760, 'at x=812  y=440', t >= A.approve! + 0.1, inK);
  // the buttons on the first card
  const pressed = t >= A.approve! && t < A.approve! + 0.16;
  c.save(); c.globalAlpha = inK;
  U.box(c, 156, 560, 280, 80, 18, pressed ? '#3FB88F' : MINT);
  U.text(c, 'Approve', 296, 612, 34, BOLD, '#052017', 'center');
  U.box(c, 460, 560, 220, 80, 18, '#2A3050');
  U.text(c, 'Deny', 570, 612, 34, BOLD, ASH, 'center');
  c.restore();
  const hm = pr(t, A.c3! + 0.35, A.approve!, ease.inOutCubic);
  if (inK > 0.8) U.cursorArrow(c, lerp(640, 330, hm), lerp(830, 596, hm), 1.3, pressed ? 1 : 0, '#FFFFFF', '#101322');
  U.ripple(c, 300, 600, t - A.approve!, MINT, 14, 110, 0.5);
  stamp(c, 'APPROVED', 740, 350, 46, MINT, t, A.approve! + 0.12, -0.12);
  // "your yes" covers exactly these arguments
  const pre = U.tw('at x=812  ', MONOM, 34), tok = U.tw('y=440', MONOM, 34), argw = U.tw('at x=812  y=440', MONOM, 34);
  const yk = pr(t, A.your!, A.your! + 0.35);
  if (yk > 0) {
    c.save(); c.strokeStyle = MINT; c.lineWidth = 4; c.globalAlpha = yk;
    const x0 = 144, w0 = argw + 26, grow = 10 * (1 - ob(yk));
    U.rr(c, x0 - grow, 480 - grow, w0 + 2 * grow, 46 + 2 * grow, 10); c.stroke();
    // a padlock and the label under the card
    c.translate(0, 14 * (1 - yk));
    c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.arc(170, 716, 10, Math.PI, 0); c.lineTo(180, 724); c.moveTo(160, 724); c.lineTo(160, 716); c.stroke();
    U.box(c, 154, 720, 32, 24, 5, MINT);
    U.text(c, 'your yes = these arguments', 202, 740, 32, BOLD, MINT);
    c.restore();
  }
  // a second, different call tries to use the same yes
  const s2 = pr(t, A.only! - 0.25, A.only! + 0.1);
  if (s2 > 0) {
    card(1040 + 500 * (1 - s2), 340, 760, 'at x=812  y=520', false, s2);
    // the chain from the approval to the new call snaps
    const br = clamp((t - A.exact!) / 0.18);
    c.save(); c.lineWidth = 10; c.strokeStyle = br > 0 ? CORAL : MINT;
    for (let i = 0; i < 6; i++) {
      const u = i / 5, x = lerp(880, 1040, u);
      const gap = br > 0 && i > 2 ? 60 * br : 0;
      c.beginPath(); c.ellipse(x + gap, 505 + (br > 0 ? (i > 2 ? 24 : -8) * br : 0), 20, 12, 0, 0, TAU); c.stroke();
    }
    c.restore();
    // the one difference between the two calls
    const u = pr(t, A.exact!, A.exact! + 0.3);
    if (u > 0) {
      const sc = 1 + 0.15 * Math.sin(Math.PI * clamp((t - A.exact!) / 0.4));
      for (const [x0, col] of [[156 + pre, MINT], [1040 + 36 + pre, CORAL]] as const) {
        c.save(); c.translate(x0 + tok / 2, 500); c.scale(sc, sc);
        c.fillStyle = col; c.globalAlpha = 0.22 * u; U.rr(c, -tok / 2 - 8, -26, tok + 16, 48, 8); c.fill();
        c.globalAlpha = 1; c.fillRect(-tok / 2, 26, tok * u, 6);
        c.restore();
      }
    }
    stamp(c, 'NOT APPROVED', 1420, 600, 54, CORAL, t, A.exact! + 0.05, 0.08);
  }
  U.ILLU(c, 1840, 1000);
}

/** 4: a cut-off step is checked, not repeated */
export function cutoff(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#FFC15E', 960, 500);
  controlHead(c, t, A.c4! - 0.15, 4, 'CHECK, DO NOT REPEAT', 'an action with an unknown outcome is never replayed blind');
  const k = pr(t, A.c4! - 0.15, A.c4! + 0.25);
  c.save(); c.globalAlpha = k;
  U.box(c, 120, 330, 520, 250, 26, '#161B30', 'rgba(237,240,247,0.18)', 2);
  U.text(c, 'agent', 160, 392, 36, WIDEB, BONE);
  U.text(c, '"submit the order form"', 160, 448, 28, MONOM, ASH);
  U.box(c, 1280, 330, 520, 250, 26, '#161B30', 'rgba(237,240,247,0.18)', 2);
  U.text(c, 'target machine', 1320, 392, 36, WIDEB, BONE);
  c.restore();
  // the wire and the message travelling on it
  const cut = t >= A.cut!;
  c.save(); c.globalAlpha = k; c.lineWidth = 9; c.strokeStyle = cut ? CORAL : SKY; c.setLineDash([26, 16]); c.lineDashOffset = -t * 120;
  c.beginPath(); c.moveTo(640, 456); c.lineTo(cut ? 880 : 1280, 456); c.stroke();
  if (cut) { c.strokeStyle = GRAPH; c.beginPath(); c.moveTo(1040, 456); c.lineTo(1280, 456); c.stroke(); }
  c.setLineDash([]); c.restore();
  const m = pr(t, A.c4! + 0.3, A.cut!, U.inOutSine);
  const mx = lerp(660, 960, m);
  if (t < A.cut! + 0.05) { U.box(c, mx - 50, 420, 100, 72, 12, AMBER); U.text(c, 'POST', mx, 466, 28, MONOB, '#231600', 'center'); }
  if (cut) {
    const s = pr(t, A.cut!, A.cut! + 0.4, (x) => x);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, r = 30 + 100 * ease.outCubic(s); c.strokeStyle = AMBER; c.lineWidth = 6 * (1 - s) + 1; c.globalAlpha = 1 - s; c.beginPath(); c.moveTo(960 + r * 0.6 * Math.cos(a), 456 + r * 0.6 * Math.sin(a)); c.lineTo(960 + r * Math.cos(a), 456 + r * Math.sin(a)); c.stroke(); }
    c.globalAlpha = 1;
    U.text(c, '?', 960, 500, 150, BLACK, CORAL, 'center');
    U.text(c, 'did it arrive?', 960, 560, 32, BOLD, ASH, 'center');
  }
  // the check: a fresh look at the server's inbox
  const ck = pr(t, A.checks!, A.checks! + 0.35);
  if (ck > 0) {
    c.save(); c.translate(0, 40 * (1 - ck)); c.globalAlpha = ck;
    U.box(c, 1180, 650, 620, 240, 24, '#10251F', MINT, 4);
    U.text(c, 'fresh screenshot of the target', 1220, 708, 30, MONOM, ASH);
    U.text(c, '✓ order confirmed', 1220, 784, 52, BLACK, MINT);
    U.text(c, 'done: continue · unclear: ask you', 1220, 848, 30, BOLD, BONE);
    c.restore();
    U.ripple(c, 1490, 770, t - A.checks! - 0.1, MINT, 40, 320, 0.7);
  }
  // the blind retry, crossed out
  const rk = pr(t, A.instead! - 0.15, A.instead! + 0.2);
  if (rk > 0) {
    c.save(); c.globalAlpha = rk;
    U.box(c, 160, 690, 440, 130, 24, '#2A3050');
    U.text(c, 'SEND AGAIN', 380, 772, 48, WIDEB, ASH, 'center');
    c.restore();
    const x = clamp((t - A.repeat!) / 0.18);
    c.strokeStyle = CORAL; c.lineWidth = 18; c.lineCap = 'round';
    if (x > 0) { c.beginPath(); c.moveTo(150, 680); c.lineTo(150 + 460 * Math.min(1, x * 2), 680 + 150 * Math.min(1, x * 2)); c.stroke(); }
    if (x > 0.5) { c.beginPath(); c.moveTo(610, 680); c.lineTo(610 - 460 * (x - 0.5) * 2, 680 + 150 * (x - 0.5) * 2); c.stroke(); }
  }
  U.ILLU(c, 1840, 1000);
}

/** 5: done needs recorded evidence */
export function evidence(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#6EF0C8', 1100, 520);
  controlHead(c, t, A.c5! - 0.15, 5, '"DONE" NEEDS EVIDENCE', 'it must cite a recorded observation; a model still judges if it proves it');
  const rows = ['report.pdf is saved', 'the chart is in it', 'the email is drafted'];
  const k = pr(t, A.c5! - 0.15, A.c5! + 0.25);
  c.save(); c.translate(0, 80 * (1 - k)); c.globalAlpha = k;
  U.box(c, 560, 300, 1240, 600, 30, '#141830', 'rgba(237,240,247,0.18)', 2);
  U.text(c, 'REQUIREMENTS', 610, 366, 32, BOLD, ASH, 'left', 6);
  rows.forEach((s, i) => {
    const y = 420 + i * 150;
    const ev = pr(t, A.evid! - 0.55 + i * 0.22, A.evid! - 0.25 + i * 0.22, (x) => x);
    U.box(c, 610, y - 6, 1140, 120, 18, ev >= 1 ? '#122A24' : '#1B2140', ev >= 1 ? MINT : 'rgba(237,240,247,0.12)', ev >= 1 ? 3 : 2);
    c.strokeStyle = ev >= 1 ? MINT : ASH; c.lineWidth = 4; U.rr(c, 644, y + 30, 48, 48, 10); c.stroke();
    if (ev >= 1) { c.strokeStyle = MINT; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(654, y + 55); c.lineTo(665, y + 67); c.lineTo(684, y + 41); c.stroke(); }
    U.text(c, s, 728, y + 68, 40, BOLD, BONE);
    // each requirement still has a question mark until its evidence lands
    const q = pr(t, A.each! + i * 0.15, A.each! + i * 0.15 + 0.25);
    if (q > 0 && ev < 1) {
      const s2 = ob(q) * (1 + 0.12 * Math.sin((t - A.each!) * 9 - i));
      c.save(); c.translate(668, y + 54); c.scale(s2, s2); U.text(c, '?', 0, 14, 40, BLACK, CORAL, 'center'); c.restore();
    }
    if (ev > 0) {
      const x = lerp(1900, 1470, ease.outBack(clamp(ev)));
      U.box(c, x, y + 6, 250, 96, 10, '#0A0D16', SKY, 3);
      for (let j = 0; j < 4; j++) U.box(c, x + 14, y + 18 + j * 18, 70 + 130 * hash(i, j, 8), 8, 4, j === 1 && i === 2 ? CORAL : 'rgba(237,240,247,0.45)');
      chip(c, x + 248, y + 104, i === 0 ? 'screenshot' : i === 1 ? 'screenshot' : 'output', 17, SKY, '#06102A', { align: 'right' });
    }
  });
  c.restore();
  // the model's claim, bounced until the evidence is in
  const d0 = pr(t, A.done!, A.done! + 0.2, (x) => x);
  if (d0 > 0) {
    const shake = t < A.done! + 0.55 ? 18 * Math.sin(t * 60) * Math.pow(0.5, (t - A.done!) / 0.18) : 0;
    const accepted = t >= A.succ!;
    c.save(); c.translate(300 + shake, 560); c.scale(ob(d0), ob(d0));
    U.box(c, -200, -110, 400, 190, 40, accepted ? '#123327' : '#2A2440', accepted ? MINT : AMBER, 5);
    c.beginPath(); c.moveTo(-40, 78); c.lineTo(-80, 150); c.lineTo(40, 78); c.fillStyle = accepted ? '#123327' : '#2A2440'; c.fill();
    U.text(c, '"DONE!"', 0, 18, 78, BLACK, accepted ? MINT : BONE, 'center');
    U.text(c, 'the model says', 0, -58, 26, MED, ASH, 'center');
    c.restore();
    if (!accepted && t > A.done! + 0.3 && t < A.evid! - 0.5) stamp(c, 'NOT YET', 300, 760, 46, CORAL, t, A.done! + 0.32, -0.06);
  }
  stamp(c, 'SUCCEEDED', 1480, 362, 46, MINT, t, A.succ!, -0.05);
  U.ILLU(c, 1840, 1000);
}

/** the benchmarks: NVIDIA's own numbers */
export function bench(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#A98BFF', 960, 560);
  const head = "NVIDIA'S OWN RUNS · CLAUDE OPUS 5.5";
  chip(c, 960, 110, head, 30, 'rgba(169,139,255,0.16)', VIOLET, { line: VIOLET, align: 'center', a: pr(t, A.bench! - 0.15, A.bench! + 0.15) });
  // the model's name is ringed as it is said
  const ring = pr(t, A.claude!, A.claude! + 0.45, ease.inOutCubic);
  if (ring > 0) {
    const all = U.tw(head, BOLD, 30, 3), x0 = 960 - all / 2 + U.tw("NVIDIA'S OWN RUNS · ", BOLD, 30, 3), x1 = 960 + all / 2;
    c.strokeStyle = MINT; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.ellipse((x0 + x1) / 2, 111, (x1 - x0) / 2 + 20, 34, -0.02, -1.8, -1.8 + (TAU + 0.3) * ring); c.stroke();
  }
  kinetic(c, 'FULL TASK SUCCESS', 960, 210, 68, WIDE, BONE, t, A.bench! - 0.05, { align: 'center', step: 0.012 });
  U.text(c, 'NVIDIA README and blog · one attempt per task · as of 23 Dec 2026', 960, 270, 26, MED, ASH, 'center');
  const base = 800, H = 440;
  // one value per video frame (the shutter is centred on the frame), so counting digits never double-print
  const q = Math.round(t * 30) / 30;
  const frame = (x: number) => U.box(c, x - 170, base - H - 10, 340, H + 10, 22, 'rgba(18,22,40,0.75)', 'rgba(237,240,247,0.1)', 2);
  const bar = (x: number, h: number, col: string) => { if (h > 1) { c.fillStyle = col; U.rr(c, x - 130, base - h, 260, h, 12); c.fill(); } };
  const outline = (x: number, h: number, col: string, fill: boolean) => {
    if (h <= 0) return;
    U.rr(c, x - 130, base - h, 260, h, 12);
    if (fill) { c.fillStyle = col + '3A'; c.fill(); }
    c.strokeStyle = col; c.setLineDash([12, 9]); c.lineWidth = 3; c.stroke(); c.setLineDash([]);
  };
  const names = (x: number, name: string, sub: string, part: number, pa: number) => {
    U.text(c, name, x, base + 56, 44, WIDEB, BONE, 'center');
    U.text(c, sub, x, base + 100, 28, MED, ASH, 'center');
    if (pa > 0) { c.save(); c.globalAlpha *= pa; U.text(c, `${part.toFixed(1)}% with partial credit`, x, base + 146, 32, BOLD, ASH, 'center'); c.restore(); }
  };
  // OSWorld 1.0
  const k = pr(q, A.n88! - 0.35, A.n88! + 0.55), kp = pr(t, A.n88! + 0.35, A.n88! + 0.95);
  frame(620);
  outline(620, H * 0.908 * kp, VIOLET, true);
  bar(620, H * 0.881 * k, VIOLET);
  if (k > 0) U.text(c, `${(88.1 * k).toFixed(1)}%`, 620, base - H * 0.881 * k - 24, 84, BLACK, BONE, 'center');
  names(620, 'OSWorld 1.0', '360 tasks', 90.8, kp);
  // the 360 tasks, one dot each, until the newer benchmark takes their place
  const gIn = pr(t, A.bench! + 0.2, A.bench! + 0.6), gOut = pr(t, A.newer! - 0.38, A.newer! - 0.06, ease.inCubic);
  if (gIn > 0 && gOut < 1) {
    c.save(); c.globalAlpha = gIn * (1 - gOut); c.translate(90 * gOut, 0);
    const n = Math.floor(360 * pr(q, A.success!, A.claude!, (x) => x));
    for (let i = 0; i < 360; i++) {
      c.fillStyle = i >= n ? 'rgba(152,160,186,0.14)' : i < 317 ? MINT : 'rgba(152,160,186,0.6)';
      c.beginPath(); c.arc(1010 + Math.floor(i / 15) * 27, 396 + (i % 15) * 27, 9, 0, TAU); c.fill();
    }
    U.text(c, '360 tasks, one attempt each', 1320, 860, 32, BOLD, ASH, 'center');
    c.restore();
  }
  // OSWorld 2.1: it starts at the 1.0 score, then drops
  const two = pr(t, A.newer! - 0.2, A.newer! + 0.2);
  if (two <= 0) return;
  c.save(); c.globalAlpha = two; c.translate(0, 60 * (1 - two));
  frame(1300);
  const ref = base - H * 0.881;
  c.strokeStyle = VIOLET; c.lineWidth = 3; c.setLineDash([12, 9]); c.beginPath(); c.moveTo(752, ref); c.lineTo(1430, ref); c.stroke(); c.setLineDash([]);
  if (t < A.drops!) {
    outline(1300, H * 0.881, VIOLET, false);
    U.text(c, 'the 1.0 score', 1300, ref - 22, 32, BOLD, VIOLET, 'center');
    U.text(c, '?', 1300, base - H * 0.34, 150, BLACK, CORAL, 'center');
  }
  const pp = pr(t, A.drops! + 0.55, A.drops! + 1.0);
  outline(1300, H * 0.83 * pp, CORAL, true);
  if (t >= A.drops!) {
    const f = pr(q, A.drops!, A.drops! + 0.42, ease.inCubic);
    const after = t - A.drops! - 0.42;
    const settle = after > 0 ? 12 * Math.sin(after * 30) * Math.pow(0.5, after / 0.08) : 0;
    const val = lerp(88.1, 44.4, f), h = (H * val) / 100 - settle;
    bar(1300, h, CORAL);
    U.text(c, `${val.toFixed(1)}%`, 1300, base - h - 24, 84, BLACK, BONE, 'center');
  }
  names(1300, 'OSWorld 2.1', '108 tasks · newer', 83.0, pp);
  c.restore();
}

/** the catch: research software, your own model */
export function catchA(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#FF6F61', 960, 400);
  stamp(c, 'THE CATCH', 960, 210, 92, CORAL, t, A.catch!, -0.04);
  const card = (x: number, at: number, title: string, sub: string, draw: (k: number) => void) => {
    const k = pr(t, at - 0.1, at + 0.3);
    if (k <= 0) return;
    c.save(); c.translate(0, 120 * (1 - ease.outBack(k))); c.globalAlpha = k;
    shadow(c, x, 370, 720, 500, 30);
    U.box(c, x, 370, 720, 500, 30, '#171B30', 'rgba(237,240,247,0.18)', 2);
    draw(k);
    U.text(c, title, x + 360, 770, Math.min(52, (52 * 660) / U.tw(title, WIDEB, 52)), WIDEB, BONE, 'center');
    U.text(c, sub, x + 360, 826, 30, MED, ASH, 'center');
    c.restore();
  };
  card(190, A.catchW! + 0.15, 'RESEARCH SOFTWARE', 'experimental, built to study agents', () => {
    // a flask with bubbles
    c.save(); c.translate(550, 540); c.strokeStyle = SKY; c.lineWidth = 12; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-40, -120); c.lineTo(40, -120); c.moveTo(-26, -120); c.lineTo(-26, -40); c.lineTo(-100, 100); c.lineTo(100, 100); c.lineTo(26, -40); c.lineTo(26, -120); c.stroke();
    c.fillStyle = 'rgba(108,168,255,0.35)'; c.beginPath(); c.moveTo(-62, 28); c.lineTo(62, 28); c.lineTo(96, 94); c.lineTo(-96, 94); c.closePath(); c.fill();
    for (let i = 0; i < 6; i++) { const ph = (t * 0.7 + i * 0.17) % 1; c.fillStyle = `rgba(237,240,247,${0.7 * (1 - ph)})`; c.beginPath(); c.arc(-40 + 80 * hash(i, 2, 2), 80 - 150 * ph, 7 + 6 * hash(i, 3, 3), 0, TAU); c.fill(); }
    c.restore();
  });
  card(1010, A.bring!, 'BRING YOUR OWN MODEL', 'no weights bundled: your provider may charge', () => {
    U.box(c, 1180, 420, 380, 250, 14, '#F4F1E8');
    U.text(c, 'model API', 1210, 470, 28, MONOB, '#232736');
    for (let i = 0; i < 4; i++) { U.text(c, `request ${String(i * 71 + 4).padStart(3, '0')}`, 1210, 514 + i * 32, 22, MONO, '#5A6072'); U.text(c, '········', 1530, 514 + i * 32, 22, MONO, '#9AA0B0', 'right'); }
    // the total pulses when the bill is mentioned, and stays unknown (no invented figure)
    const hb = 1 + 0.3 * Math.sin(Math.PI * clamp((t - A.api!) / 0.5));
    c.save(); c.translate(1530, 640); c.scale(hb, hb); U.text(c, '$ ??.??', 0, 12, 34, MONOB, '#B23B33', 'right'); c.restore();
  });
  U.ILLU(c, 1840, 1000);
}

/** the catch, continued: it takes hours and you check the result */
export function hours(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#FFC15E', 560, 520);
  const k = pr(t, A.hours! - 0.15, A.hours! + 0.2);
  // the clock holds the centre until the notes bring the board in
  const mid = 460 * (1 - pr(t, A.notes! - 0.35, A.notes! + 0.05, ease.inOutCubic));
  c.save(); c.translate(mid - 200 * (1 - k), 0); c.globalAlpha = k;
  c.translate(500, 500);
  c.fillStyle = '#161B30'; c.beginPath(); c.arc(0, 0, 280, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(237,240,247,0.25)'; c.lineWidth = 5; c.stroke();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c.fillStyle = ASH; c.beginPath(); c.arc(240 * Math.sin(a), -240 * Math.cos(a), i % 3 ? 5 : 10, 0, TAU); c.fill(); }
  const h = 2.6 * pr(t, A.two! - 0.2, A.half! + 0.3, ease.inOutCubic);
  c.fillStyle = 'rgba(255,193,94,0.25)'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 250, -Math.PI / 2, -Math.PI / 2 + (h / 12) * TAU); c.closePath(); c.fill();
  const hand = (a: number, len: number, w: number, col: string) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(len * Math.sin(a), -len * Math.cos(a)); c.stroke(); };
  hand((h / 12) * TAU, 150, 18, BONE); hand(h * TAU, 220, 10, AMBER);
  hand((Math.floor(t * 4) / 32) * TAU, 235, 3, CORAL);
  c.fillStyle = CORAL; c.beginPath(); c.arc(0, 0, 18, 0, TAU); c.fill();
  c.restore();
  c.save(); c.translate(mid, 0);
  kinetic(c, '≈ 2.6 HOURS', 500, 880, 80, WIDE, AMBER, t, A.two! - 0.1, { align: 'center', step: 0.02 });
  c.globalAlpha = pr(t, A.two!, A.two! + 0.3); U.text(c, "for one demo: NVIDIA's circuit board run", 500, 935, 30, MED, ASH, 'center'); c.restore();
  // check the result yourself: a magnifier over the board
  const k2 = pr(t, A.notes! - 0.1, A.notes! + 0.35);
  if (k2 > 0) {
    c.save(); c.translate(200 * (1 - k2), 0); c.globalAlpha = k2;
    U.box(c, 1000, 240, 800, 470, 22, '#0B1022', 'rgba(237,240,247,0.2)', 2);
    c.save(); U.rr(c, 1000, 240, 800, 470, 22); c.clip(); c.translate(1000, 250); c.scale(800 / 640, 460 / 360);
    U.screenPCB(c, { chip: 1, routes: 1, ratsnest: 0, header: false });
    c.restore();
    const mx = 1200 + 420 * U.inOutSine(clamp((t - A.check!) / 1.4)), my = 470 + 90 * Math.sin((t - A.check!) * 2.6);
    c.save(); c.beginPath(); c.arc(mx, my, 110, 0, TAU); c.clip(); c.translate(mx, my); c.scale(1.9, 1.9); c.translate(-mx, -my);
    c.translate(1000, 250); c.scale(800 / 640, 460 / 360); c.fillStyle = '#0B1022'; c.fillRect(0, 0, 640, 360); U.screenPCB(c, { chip: 1, routes: 1, ratsnest: 0, header: false });
    c.restore();
    c.strokeStyle = BONE; c.lineWidth = 14; c.beginPath(); c.arc(mx, my, 112, 0, TAU); c.stroke();
    c.lineCap = 'round'; c.lineWidth = 34; c.beginPath(); c.moveTo(mx + 82, my + 82); c.lineTo(mx + 170, my + 170); c.stroke();
    c.restore();
  }
  stamp(c, 'CHECK IT YOURSELF', 1400, 850, 56, MINT, t, A.check!, -0.04);
  U.ILLU(c, 1840, 1000);
}

/** the catch, last: a separate machine */
export function machine(c: C, t: number, A: Anchors) {
  backdrop(c, t, '#6EF0C8', 1400, 520);
  kinetic(c, 'IT HAS THAT ACCOUNT’S FULL ACCESS', 960, 180, 64, WIDE, BONE, t, A.machine! - 0.1, { align: 'center', step: 0.008 });
  const k = pr(t, A.machine! - 0.15, A.machine! + 0.2);
  // your laptop holds the centre until the agent gets its own machine
  const mid = 480 * (1 - pr(t, A.sep! - 0.72, A.sep! - 0.3, ease.inOutCubic));
  const apps = ['photos', 'bank', 'email', 'work', 'keys', 'notes'];
  const tile = (i: number): [number, number] => [240 + (i % 3) * 170, 372 + Math.floor(i / 3) * 140];
  c.save(); c.globalAlpha = k; c.translate(mid - 200 * (1 - k), 0);
  U.box(c, 200, 330, 560, 350, 22, '#171B30', 'rgba(237,240,247,0.25)', 3);
  for (let i = 0; i < 6; i++) {
    const [x, y] = tile(i);
    // "anything its account can": every app lights as the pointer reaches it
    const lit = pr(t, A.anything! + i * 0.14, A.anything! + i * 0.14 + 0.18);
    U.box(c, x, y, 140, 100, 12, '#222844', lit > 0 ? CORAL : undefined, 4 * lit);
    if (lit > 0) { c.save(); c.globalAlpha *= 0.28 * lit; U.box(c, x, y, 140, 100, 12, CORAL); c.restore(); }
    U.text(c, apps[i]!, x + 70, y + 60, 26, lit > 0.5 ? BOLD : MED, lit > 0.5 ? BONE : ASH, 'center');
  }
  U.box(c, 150, 690, 660, 30, 14, '#232945');
  U.text(c, 'YOUR LAPTOP', 480, 800, 48, WIDEB, BONE, 'center');
  const hop = clamp((t - A.anything! + 0.14) / 0.84) * 6 - 1;
  if (t > A.anything! - 0.14 && t < A.sep! - 0.1) {
    const i0 = Math.max(0, Math.min(5, Math.floor(hop))), i1 = Math.min(5, i0 + 1), f = ease.inOutCubic(clamp(hop - i0));
    const [ax, ay] = tile(i0), [bx, by] = tile(i1);
    U.cursorArrow(c, lerp(ax, bx, f) + 84, lerp(ay, by, f) + 56, 1.3);
  }
  const x = clamp((t - A.sep! + 0.25) / 0.2);
  if (x > 0) { c.strokeStyle = CORAL; c.lineWidth = 26; c.lineCap = 'round'; c.beginPath(); c.moveTo(250, 360); c.lineTo(250 + 460 * x, 360 + 300 * x); c.moveTo(710, 360); c.lineTo(710 - 460 * x, 360 + 300 * x); c.stroke(); }
  c.restore();
  // a separate machine for the agent
  const k2 = pr(t, A.sep! - 0.1, A.sep! + 0.35);
  if (k2 > 0) {
    c.save(); c.globalAlpha = k2; c.translate(200 * (1 - k2), 0);
    U.box(c, 1160, 330, 560, 390, 26, '#10251F', MINT, 5);
    U.text(c, 'a separate VM', 1440, 400, 40, BOLD, MINT, 'center');
    U.box(c, 1240, 440, 400, 230, 14, '#0A0D16', 'rgba(237,240,247,0.25)', 2);
    U.cursorArrow(c, 1380 + 70 * Math.sin(t * 2.4), 500 + 40 * Math.sin(t * 3.3), 1.4);
    U.text(c, 'THE AGENT’S OWN MACHINE', 1440, 800, 44, WIDEB, BONE, 'center');
    c.restore();
    stamp(c, '✓', 1710, 330, 80, MINT, t, A.sep! + 0.2, 0.1);
  }
  U.ILLU(c, 1840, 1000);
}

/** the repository card and the closing line (the wall is the 3D layer behind) */
export function outro(c: C, t: number, A: Anchors) {
  const k = pr(t, A.outro!, A.outro! + 0.45);
  const up = pr(t, A.sub!, A.sub! + 0.5, ease.inOutCubic);
  c.save(); c.translate(0, -70 * up + 80 * (1 - k)); c.globalAlpha = k;
  const x = 560, y = 180, w = 800, h = 330;
  shadow(c, x, y, w, h, 26);
  U.box(c, x, y, w, h, 26, '#0E111E', 'rgba(237,240,247,0.25)', 2);
  U.text(c, 'github.com / NVIDIA / NOCA', x + 46, y + 76, 36, MONOB, BONE);
  U.text(c, 'NVIDIA Open Computer Agent: desktop, browser, terminal', x + 46, y + 128, 24, MED, ASH);
  const rw = chip(c, x + 46, y + 214, 'Apache-2.0', 40, '#1C2440', BONE, { line: GRAPH });
  c.save(); c.translate(x + 46 + rw + 40, y + 214);
  U.box(c, 0, -35, 250, 70, 35, '#1C2440', GRAPH, 2.5);
  c.fillStyle = AMBER; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 9 : 21; c.lineTo(46 + Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill();
  U.text(c, '9.5k', 84, 14, 40, BOLD, BONE);
  c.restore();
  U.text(c, 'as of 23 Dec 2026', x + 46, y + 296, 24, MED, ASH);
  U.text(c, 'Not affiliated with NVIDIA', x + w - 46, y + 296, 24, BOLD, ASH, 'right');
  // the licence and the stars get ringed
  const ring = (cx: number, cy: number, rx: number, ry: number, at: number, col: string) => {
    const r = pr(t, at, at + 0.4, ease.inOutCubic);
    if (r <= 0) return;
    c.strokeStyle = col; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.ellipse(cx, cy, rx, ry, -0.04, -1.9, -1.9 + (TAU + 0.35) * r); c.stroke();
  };
  ring(x + 46 + rw / 2, y + 214, rw / 2 + 26, 54, A.apache!, CORAL);
  ring(x + 46 + rw + 40 + 125, y + 214, 150, 56, A.stars!, MINT);
  c.restore();
}
