// NOCA video: recreated app screens (ILLUSTRATIONs, drawn from the project's README and demo descriptions, never its footage).
// Every screen is drawn in a 640x360 design space; callers scale it. Pure functions of their arguments.
import { font, F, measure } from '@engine/type';
import { HEX } from '@engine/palette';
import { clamp, hash, TAU, lerp, ease } from '@engine/util';

export type C = CanvasRenderingContext2D;
export const BLACK = F.archivo(100, 900);
export const BOLD = F.archivo(100, 700);
export const MED = F.archivo(100, 500);
export const WIDE = F.archivo(125, 900);
export const WIDEB = F.archivo(112, 700);
export const COND = F.archivo(75, 900);
export const MONO = F.mono(400);
export const MONOM = F.mono(500);
export const MONOB = F.mono(700);
export const SERIF = F.serif(600);
export const SERIFI = F.serif(400, true);

export const INK = HEX.ink, INK2 = HEX.ink2, GRAPH = HEX.graphite, ASH = HEX.ash, BONE = HEX.bone;
export const CORAL = HEX.signal, EMBER = HEX.ember, BLOOD = HEX.blood, MINT = HEX.acid;
export const AMBER = '#FFC15E', SKY = '#6CA8FF', VIOLET = '#A98BFF';

export function rr(c: C, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }
export const inOutSine = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;
export const outBounce = (x: number) => {
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
};
export function box(c: C, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string, lw = 2) {
  rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill();
  if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
}
export function text(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.letterSpacing = `${sp}px`;
  c.fillText(s, align === 'center' ? x + sp / 2 : x, y);
  c.letterSpacing = '0px'; c.textAlign = 'left';
}
export const tw = (s: string, fam: string, size: number, sp = 0) => measure(s, fam, size, sp);

/** a coral mouse pointer with its tip at (x, y); `press` 0..1 squeezes it */
export function cursorArrow(c: C, x: number, y: number, s: number, press = 0, fill: string = CORAL, line: string = '#FFFFFF') {
  c.save(); c.translate(x, y); c.scale(s * (1 - 0.14 * press), s * (1 - 0.14 * press));
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 50); c.lineTo(12, 39); c.lineTo(21, 60); c.lineTo(31, 55); c.lineTo(22, 35); c.lineTo(39, 35); c.closePath();
  c.fillStyle = fill; c.strokeStyle = line; c.lineWidth = 4; c.lineJoin = 'round'; c.stroke(); c.fill();
  c.restore();
}
export function ripple(c: C, x: number, y: number, age: number, col: string = CORAL, r0 = 8, r1 = 60, dur = 0.5) {
  if (age < 0 || age > dur) return;
  const k = age / dur;
  c.save(); c.strokeStyle = col; c.globalAlpha *= 1 - k; c.lineWidth = 7 * (1 - k) + 2;
  c.beginPath(); c.arc(x, y, lerp(r0, r1, ease.outCubic(k)), 0, TAU); c.stroke(); c.restore();
}

/** window chrome of a recreated app; returns the content rect */
export function chrome(c: C, x: number, y: number, w: number, h: number, title: string, bar = '#1B2035', body = '#0E1120') {
  box(c, x, y, w, h, 12, body);
  c.save(); rr(c, x, y, w, h, 12); c.clip();
  c.fillStyle = bar; c.fillRect(x, y, w, 30);
  for (let i = 0; i < 3; i++) { c.fillStyle = ['#FF5F57', '#FEBC2E', '#28C840'][i]!; c.beginPath(); c.arc(x + 17 + i * 18, y + 15, 5.5, 0, TAU); c.fill(); }
  text(c, title, x + w / 2, y + 20, 14, MONOM, ASH, 'center');
  c.restore();
  return { x, y: y + 30, w, h: h - 30 };
}

/** a tiny "sb-N · task · running" header strip used on the wall monitors */
function header(c: C, sb: string, task: string) {
  c.fillStyle = '#0B0E1A'; c.fillRect(0, 0, 640, 34);
  text(c, sb, 14, 23, 17, MONOB, BONE);
  text(c, task, 66, 23, 15, MONO, ASH);
  c.fillStyle = AMBER; c.beginPath(); c.arc(560, 17, 6, 0, TAU); c.fill();
  text(c, 'running', 626, 22, 14, MONOM, AMBER, 'right');
}

/** 1: an agent's terminal */
export function screenTerminal(c: C, sb: string, task: string, lines: [string, string][]) {
  c.fillStyle = '#0A0D18'; c.fillRect(0, 0, 640, 360);
  header(c, sb, task);
  lines.forEach(([s, col], i) => text(c, s, 18, 66 + i * 26, 17, MONOM, col));
}

/** 2: a PCB editor in a KiCad-like style (dark canvas, red copper, blue back copper) */
export function screenPCB(c: C, k: { chip: number; routes: number; ratsnest: number; header?: boolean; t?: number }) {
  c.fillStyle = '#0B1022'; c.fillRect(0, 0, 640, 360);
  c.fillStyle = 'rgba(150,170,220,0.10)';
  for (let y = 40; y < 360; y += 16) for (let x = 8; x < 640; x += 16) c.fillRect(x, y, 1.4, 1.4);
  if (k.header !== false) header(c, 'sb-6', 'kicad-heart-rate');
  // toolbar column
  c.fillStyle = '#131A33'; c.fillRect(0, 34, 30, 326);
  for (let i = 0; i < 9; i++) box(c, 6, 44 + i * 30, 18, 18, 4, i === 2 ? '#3A4A86' : '#222A4A');
  // board outline
  c.strokeStyle = '#C9C24A'; c.lineWidth = 2; rr(c, 56, 52, 520, 290, 18); c.stroke();
  // passive parts: two-pad footprints
  const parts: [number, number, boolean][] = [[110, 100, true], [110, 170, false], [120, 255, true], [200, 90, false], [215, 300, true], [430, 92, true], [508, 120, false], [500, 205, true], [470, 290, false], [380, 305, true]];
  for (const [x, y, hor] of parts) {
    c.strokeStyle = '#B8A23C'; c.lineWidth = 1.2; c.strokeRect(x - (hor ? 20 : 9), y - (hor ? 9 : 20), hor ? 40 : 18, hor ? 18 : 40);
    c.fillStyle = '#C8362C'; if (hor) { c.fillRect(x - 17, y - 7, 11, 14); c.fillRect(x + 6, y - 7, 11, 14); } else { c.fillRect(x - 7, y - 17, 14, 11); c.fillRect(x - 7, y + 6, 14, 11); }
  }
  // connectors
  for (let i = 0; i < 4; i++) { c.fillStyle = '#C8362C'; c.beginPath(); c.arc(82, 118 + i * 38, 8, 0, TAU); c.fill(); c.fillStyle = '#0B1022'; c.beginPath(); c.arc(82, 118 + i * 38, 3, 0, TAU); c.fill(); }
  for (let i = 0; i < 3; i++) { c.fillStyle = '#C8362C'; c.beginPath(); c.arc(550, 150 + i * 40, 8, 0, TAU); c.fill(); c.fillStyle = '#0B1022'; c.beginPath(); c.arc(550, 150 + i * 40, 3, 0, TAU); c.fill(); }
  // the chip U2: drops in with k.chip
  const cx = PCB_U2.x, cy = PCB_U2.y;
  if (k.chip > 0) {
    const s = 1 + 0.6 * (1 - ease.outBack(clamp(k.chip)));
    c.save(); c.translate(cx, cy); c.scale(s, s); c.globalAlpha *= clamp(k.chip * 3); c.translate(-cx, -cy);
    chipU2(c, cx, cy);
    c.restore();
  }
  // nets: ratsnest (thin white) then routed copper (red/blue) one after another
  const nets: [number, number, number, number, boolean][] = [
    [256, 156, 130, 100, false], [256, 176, 88, 118, true], [256, 196, 129, 170, false], [256, 236, 138, 255, false],
    [276, 256, 215, 291, true], [356, 256, 380, 296, false], [376, 196, 500, 196, false], [376, 176, 508, 140, true],
    [356, 136, 430, 101, false], [296, 136, 200, 108, true], [376, 236, 463, 281, false], [316, 136, 320, 92, true],
  ];
  nets.forEach(([x0, y0, x1, y1, back], i) => {
    const r = clamp(k.routes * nets.length - i);
    if (k.ratsnest > 0 && r < 1) { c.strokeStyle = `rgba(235,240,255,${0.65 * k.ratsnest * (1 - r)})`; c.lineWidth = 1.1; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
    if (r <= 0) return;
    // route: horizontal, 45 degrees, horizontal
    const dx = x1 - x0, dy = y1 - y0, d = Math.min(Math.abs(dx), Math.abs(dy));
    const mx = x0 + (Math.abs(dx) - d) / 2 * Math.sign(dx), my = y0, ex = mx + d * Math.sign(dx), ey = y0 + d * Math.sign(dy);
    const pts: [number, number][] = [[x0, y0], [mx, my], [ex, ey], [Math.abs(dy) > Math.abs(dx) ? ex : x1, Math.abs(dy) > Math.abs(dx) ? y1 : ey], [x1, y1]];
    let len = 0; const seg: number[] = [];
    for (let j = 1; j < pts.length; j++) { const l = Math.hypot(pts[j]![0] - pts[j - 1]![0], pts[j]![1] - pts[j - 1]![1]); seg.push(l); len += l; }
    let rest = len * ease.inOutQuad(r);
    c.strokeStyle = back ? '#3F74D8' : '#D8473B'; c.lineWidth = 4.5; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(pts[0]![0], pts[0]![1]);
    for (let j = 1; j < pts.length && rest > 0; j++) {
      const l = seg[j - 1]!, f = l > 0 ? Math.min(1, rest / l) : 1;
      c.lineTo(lerp(pts[j - 1]![0], pts[j]![0], f), lerp(pts[j - 1]![1], pts[j]![1], f));
      rest -= l;
    }
    c.stroke();
  });
}

/** 3: a CAD viewport with an isometric bracket (wall thumbnail; the demo beat uses a real 3D part) */
export function screenCAD(c: C, k = 1) {
  c.fillStyle = '#05070C'; c.fillRect(0, 0, 640, 360);
  header(c, 'sb-4', 'solvespace-part');
  c.fillStyle = '#10141F'; c.fillRect(0, 34, 40, 326);
  for (let i = 0; i < 8; i++) box(c, 10, 46 + i * 34, 20, 20, 4, '#242C43');
  c.fillStyle = '#10141F'; c.fillRect(480, 34, 160, 326);
  ['g001-references', 'g002-sketch', 'g003-extrusion', 'g004-sketch', 'g005-extrusion'].forEach((s, i) => text(c, s, 492, 62 + i * 22, 13, MONO, i === 4 ? MINT : ASH));
  const iso = (x: number, y: number, z: number): [number, number] => [250 + (x - z) * 0.87 * 1.0, 250 - y + (x + z) * 0.5 * 0.9];
  const face = (pts: [number, number, number][], fill: string) => { c.beginPath(); pts.forEach((p, i) => { const [a, b] = iso(...p); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = '#E8EEF8'; c.lineWidth = 1.5; c.stroke(); };
  const h = 70 * k;
  face([[0, h, 0], [160, h, 0], [160, h, 90], [0, h, 90]], '#8D95A6');
  face([[0, 0, 90], [160, 0, 90], [160, h, 90], [0, h, 90]], '#5E6576');
  face([[160, 0, 0], [160, 0, 90], [160, h, 90], [160, h, 0]], '#70788A');
  const [ox, oy] = iso(45, h, 45);
  c.save(); c.translate(ox, oy); c.scale(1, 0.58); c.beginPath(); c.arc(0, 0, 26, 0, TAU); c.fillStyle = '#05070C'; c.fill(); c.strokeStyle = '#E8EEF8'; c.lineWidth = 2; c.stroke(); c.restore();
}

/** 4: a booking site (a made-up test site); k = 0 sold out, 1 = two legs booked */
export function screenBooking(c: C, k: number, big = false) {
  c.fillStyle = '#EEF2FA'; c.fillRect(0, 0, 640, 360);
  if (!big) header(c, 'sb-2', 'train-booking');
  const y0 = big ? 0 : 34;
  c.fillStyle = '#2E6BD9'; c.fillRect(0, y0, 640, 52);
  text(c, 'TEST BOOKING SITE', 20, y0 + 33, 20, WIDEB, '#FFFFFF');
  text(c, 'Shanghai Hongqiao  →  Beijing South', 620, y0 + 33, 16, BOLD, '#DCE7FF', 'right');
  const rows: [string, string, string][] = [['G2   09:00 → 13:28', 'Shanghai → Beijing', 'SOLD OUT'], ['G8   12:00 → 16:36', 'Shanghai → Beijing', 'SOLD OUT'], ['G102 10:12 → 11:40', 'Shanghai → Nanjing', 'LEG 1'], ['G4   12:23 → 17:13', 'Nanjing → Beijing', 'LEG 2']];
  rows.forEach(([a, b, s], i) => {
    const y = y0 + 68 + i * (big ? 62 : 56);
    const on = (s === 'LEG 1' && k >= 0.45) || (s === 'LEG 2' && k >= 0.75);
    box(c, 16, y, 608, big ? 52 : 46, 8, on ? '#E2F8EE' : '#FFFFFF', on ? '#1F9D6A' : '#D5DCEA', on ? 3 : 1.5);
    text(c, a, 32, y + 30, 19, MONOB, '#1C2740');
    text(c, b, 262, y + 30, 16, MED, '#55617D');
    const sold = s === 'SOLD OUT';
    const label = sold ? (k > 0.15 + i * 0.1 ? 'SOLD OUT' : 'checking') : on ? 'BOOKED ✓' : k > 0.3 ? 'seats!' : 'waiting';
    box(c, 500, y + 9, 108, 30, 15, sold && k > 0.15 + i * 0.1 ? '#F6D6D3' : on ? '#1F9D6A' : '#FFF1D2');
    text(c, label, 554, y + 30, 15, BOLD, sold && k > 0.15 + i * 0.1 ? '#B23B33' : on ? '#FFFFFF' : '#8A6100', 'center');
  });
}

/** 5: a LaTeX paper editor with co-author comments */
export function screenPaper(c: C, k: number) {
  c.fillStyle = '#1E2226'; c.fillRect(0, 0, 640, 360);
  header(c, 'sb-3', 'overleaf-review');
  for (let i = 0; i < 12; i++) {
    const y = 56 + i * 24;
    text(c, String(i + 14), 22, y + 5, 13, MONO, '#59606A', 'right');
    c.fillStyle = i % 4 === 0 ? '#8FD18C' : '#C6CBD3';
    c.fillRect(34, y - 6, 60 + 260 * hash(i, 5, 2), 9);
  }
  for (let i = 0; i < 3; i++) {
    const y = 64 + i * 92, done = k > (i + 1) / 4;
    box(c, 420, y, 204, 74, 10, done ? '#173527' : '#2B3038', done ? MINT : '#454C57', 2);
    c.fillStyle = ['#FF8A65', '#7E9CFF', '#C58CFF'][i]!; c.beginPath(); c.arc(440, y + 20, 9, 0, TAU); c.fill();
    c.fillStyle = '#B9C0CB'; c.fillRect(456, y + 15, 120, 8); c.fillRect(434, y + 40, 160, 7); c.fillRect(434, y + 54, 110, 7);
    if (done) text(c, '✓ resolved', 610, y + 24, 13, BOLD, MINT, 'right');
  }
}

/** 6: a spreadsheet with a pie chart */
export function screenSheet(c: C) {
  c.fillStyle = '#F6F7F9'; c.fillRect(0, 0, 640, 360);
  header(c, 'sb-5', 'spreadsheet');
  c.strokeStyle = '#D6DAE0'; c.lineWidth = 1;
  for (let x = 20; x <= 300; x += 70) { c.beginPath(); c.moveTo(x, 48); c.lineTo(x, 348); c.stroke(); }
  for (let y = 48; y <= 348; y += 30) { c.beginPath(); c.moveTo(20, y); c.lineTo(300, y); c.stroke(); }
  for (let r = 0; r < 9; r++) for (let q = 0; q < 4; q++) { c.fillStyle = r === 0 ? '#39415A' : '#9AA2B1'; c.fillRect(28 + q * 70, 60 + r * 30, 26 + 30 * hash(r, q, 9), 7); }
  const cols = ['#1F5AA8', '#E5472B', '#F2B61B', '#4F9D3A', '#8454C9'];
  let a = -Math.PI / 2;
  [0.34, 0.27, 0.19, 0.12, 0.08].forEach((f, i) => { c.fillStyle = cols[i]!; c.beginPath(); c.moveTo(460, 205); c.arc(460, 205, 110, a, a + f * TAU); c.closePath(); c.fill(); a += f * TAU; });
}

/** 7: a file manager */
export function screenFiles(c: C) {
  c.fillStyle = '#20182A'; c.fillRect(0, 0, 640, 360);
  header(c, 'sb-7', 'file-tidy');
  c.fillStyle = '#17111F'; c.fillRect(0, 34, 140, 326);
  ['Home', 'Desktop', 'Documents', 'Pictures', 'Videos'].forEach((s, i) => text(c, s, 20, 66 + i * 30, 15, i === 3 ? BOLD : MED, i === 3 ? BONE : ASH));
  for (let i = 0; i < 12; i++) {
    const x = 170 + (i % 4) * 116, y = 58 + Math.floor(i / 4) * 100;
    box(c, x, y, 76, 60, 8, ['#3E5C9A', '#9A5C3E', '#3E8A6C', '#8A3E72'][i % 4]!);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x + 8, y + 40, 40 + 20 * hash(i, 4, 4), 8);
    c.fillStyle = '#B9AFC9'; c.fillRect(x + 6, y + 72, 64 - 20 * hash(i, 2, 4), 7);
  }
}

/** 8: a web dashboard */
export function screenDash(c: C) {
  c.fillStyle = '#0F1424'; c.fillRect(0, 0, 640, 360);
  header(c, 'sb-8', 'dashboard-gif');
  box(c, 20, 52, 190, 90, 10, '#1A2140'); box(c, 225, 52, 190, 90, 10, '#1A2140'); box(c, 430, 52, 190, 90, 10, '#1A2140');
  text(c, '1,284', 40, 112, 34, BLACK, BONE); text(c, '4,810', 245, 112, 34, BLACK, MINT); text(c, '38 ms', 450, 112, 34, BLACK, AMBER);
  c.strokeStyle = SKY; c.lineWidth = 4; c.beginPath();
  for (let i = 0; i <= 24; i++) { const x = 30 + i * 24.5, y = 300 - 90 * (0.35 + 0.65 * hash(i, 8, 3)) * (0.4 + i / 40); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
  c.stroke();
  for (let i = 0; i < 12; i++) box(c, 34 + i * 49, 330 - 40 * hash(i, 6, 1) - 8, 30, 40 * hash(i, 6, 1) + 8, 4, '#2C3766');
}

/** the U2 footprint's centre in the 640x360 design space of screenPCB */
export const PCB_U2 = { x: 316, y: 196 };

/** the chip U2 (AD8232) centred at (cx, cy), 120 design units square */
export function chipU2(c: C, cx: number, cy: number) {
  const cw = 120, ch = 120;
  c.strokeStyle = '#D6CB55'; c.lineWidth = 1.6; c.strokeRect(cx - cw / 2, cy - ch / 2, cw, ch);
  c.fillStyle = '#C8362C';
  for (let i = 0; i < 5; i++) { const o = -40 + i * 20; c.fillRect(cx - cw / 2 - 4, cy + o - 5, 16, 10); c.fillRect(cx + cw / 2 - 12, cy + o - 5, 16, 10); c.fillRect(cx + o - 5, cy - ch / 2 - 4, 10, 16); c.fillRect(cx + o - 5, cy + ch / 2 - 12, 10, 16); }
  box(c, cx - 30, cy - 30, 60, 60, 4, '#7C2A2A');
  text(c, 'U2', cx, cy - 4, 17, MONOB, '#F2E7A0', 'center');
  text(c, 'AD8232', cx, cy + 18, 14, MONOB, '#F2E7A0', 'center');
}

/** which of the eight screens a demo is on: a 4 x 2 mini wall with that tile lit */
export function miniWall(c: C, x: number, y: number, active: number, col: string, a = 1) {
  c.save(); c.globalAlpha *= a;
  box(c, x - 12, y - 12, 4 * 40 + 3 * 6 + 24, 2 * 24 + 6 + 24, 12, 'rgba(8,10,18,0.72)', 'rgba(237,240,247,0.16)', 1.5);
  for (let i = 0; i < 8; i++) {
    const tx = x + (i % 4) * 46, ty = y + Math.floor(i / 4) * 30, on = i === active;
    box(c, tx, ty, 40, 24, 4, on ? col : 'rgba(152,160,186,0.22)', on ? BONE : undefined, 2);
  }
  c.restore();
}

/** the eight machines' screens (the 3D wall and the frozen grid at the turn) */
export const SCREENS: ((c: C) => void)[] = [
  (c) => screenTerminal(c, 'sb-1', 'expense-report', [['$ noca task status sb-1', ASH], ['state    running', BONE], ['step 3   open Files', BONE], ['step 4   read brief.txt', BONE], ['step 5   take screenshot', MINT], ['obs v17  captured', SKY], ['step 6   click "Export"', BONE], ['approval requested', AMBER]]),
  (c) => screenBooking(c, 0.8),
  (c) => screenPaper(c, 0.5),
  (c) => screenCAD(c, 1),
  (c) => screenSheet(c),
  (c) => screenPCB(c, { chip: 1, routes: 0.62, ratsnest: 1 }),
  (c) => screenFiles(c),
  (c) => screenDash(c),
];

export const ILLU = (c: C, x: number, y: number, a = 1) => {
  c.save(); c.globalAlpha *= a;
  const s = 'ILLUSTRATION';
  const w = tw(s, BOLD, 24, 3) + 34;
  box(c, x - w, y - 30, w, 42, 21, 'rgba(8,10,18,0.78)', 'rgba(237,240,247,0.35)', 1.5);
  text(c, s, x - w / 2, y - 1, 24, BOLD, BONE, 'center', 3);
  c.restore();
};
