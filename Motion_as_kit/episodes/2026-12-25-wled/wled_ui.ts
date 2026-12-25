// 2D pieces of the WLED plate: recreations of the WLED web UI, the web installer, a phone's Wi-Fi list and the Time settings
// (all ILLUSTRATION, after the docs at kno.wled.ge), a dot-matrix countdown and small labels. Screen px, 1920x1080.
import { F, font, measure } from '@engine/type';
import { clamp, ease, TAU } from '@engine/util';
import { rr } from '@kit/_ui';

export type C = CanvasRenderingContext2D;
export const BONE = '#F3EEE4', GOLD = '#FFC247', EMBER = '#FF7A45', MINT = '#5FE39A', BLOOD = '#E8405A', ASH = '#8792B2', INK = '#070B18';
export const UI_BG = '#111114', UI_CARD = '#222228', UI_CARD2 = '#2E2E36', UI_TXT = '#F0F0F2', UI_DIM = '#8D8D96';

export const DISP = F.archivo(100, 900);
export const HEAD = F.archivo(100, 700);
export const BODY = F.archivo(100, 500);
export const MONO = F.mono(500);
export const MONOB = F.mono(700);

export function txt(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  (c as unknown as { letterSpacing: string }).letterSpacing = `${sp}px`;
  c.fillText(s, x, y);
  (c as unknown as { letterSpacing: string }).letterSpacing = '0px';
}

export function card(c: C, x: number, y: number, w: number, h: number, r: number, fill: string, line?: string, lw = 2) {
  rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill();
  if (line) { c.lineWidth = lw; c.strokeStyle = line; rr(c, x, y, w, h, r); c.stroke(); }
}

/** A dark glass panel with a soft drop. */
export function panel(c: C, x: number, y: number, w: number, h: number, a = 1, r = 26) {
  c.save(); c.globalAlpha *= a;
  rr(c, x + 6, y + 14, w, h, r); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill();
  card(c, x, y, w, h, r, 'rgba(14,18,34,0.94)', 'rgba(150,170,230,0.22)');
  c.restore();
}

/** a pill with text centred on cx, cy */
export function chip(c: C, s: string, cx: number, cy: number, size: number, o: { fill?: string; col?: string; line?: string; a?: number; fam?: string; scale?: number; padX?: number; dot?: string } = {}) {
  const fam = o.fam ?? HEAD, a = o.a ?? 1;
  if (a <= 0.001) return 0;
  const padX = o.padX ?? size * 0.75, dw = o.dot ? size * 0.9 : 0;
  const w = measure(s, fam, size) + padX * 2 + dw, h = size * 1.75, sc = o.scale ?? 1;
  c.save(); c.globalAlpha *= a; c.translate(cx, cy); c.scale(sc, sc);
  card(c, -w / 2, -h / 2, w, h, h / 2, o.fill ?? 'rgba(14,18,34,0.9)', o.line ?? 'rgba(150,170,230,0.3)');
  if (o.dot) { c.fillStyle = o.dot; c.beginPath(); c.arc(-w / 2 + padX * 0.9, 0, size * 0.28, 0, TAU); c.fill(); }
  txt(c, s, dw / 2, size * 0.36, size, fam, o.col ?? BONE, 'center');
  c.restore();
  return w;
}

/** Per-letter entrance: each glyph rises with a little overshoot, `stagger` s apart, from t0. y is the baseline. */
export function kin(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, t: number, t0: number, o: { center?: boolean; stagger?: number; a?: number } = {}) {
  const stagger = o.stagger ?? 0.03, a = o.a ?? 1;
  if (a <= 0 || t < t0) return;
  const x0 = o.center ? x - measure(s, fam, size) / 2 : x;
  for (let i = 0; i < s.length; i++) {
    const k = clamp((t - t0 - stagger * i) / 0.42);
    if (s[i] === ' ' || k <= 0) continue;
    c.save(); c.globalAlpha *= a * clamp(k * 3);
    txt(c, s[i]!, x0 + (i ? measure(s.slice(0, i), fam, size) : 0), y + (1 - ease.outBack(k)) * size * 0.45, size, fam, col);
    c.restore();
  }
}

/** a finger tap: a soft dot with a ring that spreads on `press` (0..1) */
export function tap(c: C, x: number, y: number, press: number, a = 1) {
  c.save(); c.globalAlpha *= a;
  c.fillStyle = 'rgba(255,255,255,0.42)'; c.beginPath(); c.arc(x, y, 19 - 4 * press, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3; c.stroke();
  if (press > 0.02) { c.globalAlpha *= press; c.beginPath(); c.arc(x, y, 24 + 20 * (1 - press), 0, TAU); c.stroke(); }
  c.restore();
}

/** a small "ILLUSTRATION" tag; `sky` while our own sky clock and fireworks are on screen */
export function illTag(c: C, a = 1, sky = false) {
  if (a <= 0) return;
  c.save(); c.globalAlpha *= a * 0.92;
  const s = sky ? 'ILLUSTRATION · sky clock and fireworks are ours, not WLED' : 'ILLUSTRATION · recreated from the WLED docs';
  const w = measure(s, MONO, 24) + 64;
  card(c, 34, 30, w, 46, 23, 'rgba(7,11,24,0.72)', 'rgba(150,170,230,0.25)', 1.5);
  c.fillStyle = GOLD; c.beginPath(); c.arc(56, 53, 6, 0, TAU); c.fill();
  txt(c, s, 72, 61, 24, MONO, 'rgba(243,238,228,0.92)');
  c.restore();
}

// ------------------------------------------------------------------ dot matrix
const GLYPH: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
};
export function dotWidth(s: string, step: number) { return s.length * 6 * step - step; }
/** LED-dot text centred on cx; `lit` colours the on dots, dark dots are faintly visible */
export function dots(c: C, s: string, cx: number, y: number, step: number, lit: string, a = 1, glow = true) {
  const r = step * 0.4, x0 = cx - dotWidth(s, step) / 2;
  c.save(); c.globalAlpha *= a;
  for (let k = 0; k < s.length; k++) {
    const g = GLYPH[s[k]!]; if (!g) continue;
    for (let row = 0; row < 7; row++) for (let col = 0; col < 5; col++) {
      const on = g[row]![col] === '1';
      const px = x0 + (k * 6 + col) * step + step / 2, py = y + row * step;
      if (on && glow) { c.fillStyle = 'rgba(255,180,70,0.18)'; c.beginPath(); c.arc(px, py, r * 1.9, 0, TAU); c.fill(); }
      c.fillStyle = on ? lit : 'rgba(150,170,230,0.07)'; c.beginPath(); c.arc(px, py, on ? r : r * 0.6, 0, TAU); c.fill();
    }
  }
  c.restore();
}

// ------------------------------------------------------------------ phone and web UI
export function phone(c: C, x: number, y: number, w: number, h: number, a = 1) {
  c.save(); c.globalAlpha *= a;
  rr(c, x - 8, y + 18, w + 16, h, 54); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fill();
  card(c, x - 12, y - 12, w + 24, h + 24, 58, '#05060A', '#3A4266', 3);
  card(c, x, y, w, h, 46, UI_BG);
  card(c, x + w / 2 - 62, y + 12, 124, 30, 15, '#05060A');
  c.restore();
}

function icon(c: C, kind: string, x: number, y: number, s: number, col: string) {
  c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = s * 0.13; c.lineCap = 'round'; c.lineJoin = 'round';
  c.translate(x, y);
  c.beginPath();
  if (kind === 'power') { c.arc(0, 0, s * 0.42, -Math.PI / 2 + 0.6, -Math.PI / 2 - 0.6 + TAU); c.moveTo(0, -s * 0.55); c.lineTo(0, -s * 0.1); c.stroke(); }
  else if (kind === 'timer') { c.arc(0, 0, s * 0.42, 0.4, TAU - 0.6); c.quadraticCurveTo(-s * 0.05, s * 0.05, s * 0.4, s * 0.16); c.fill(); }
  else if (kind === 'sync') { c.arc(0, 0, s * 0.38, -0.4, Math.PI - 0.6); c.stroke(); c.beginPath(); c.arc(0, 0, s * 0.38, Math.PI - 0.4, TAU - 0.6); c.stroke(); c.beginPath(); c.moveTo(s * 0.38, -s * 0.35); c.lineTo(s * 0.38, -s * 0.08); c.lineTo(s * 0.12, -s * 0.1); c.stroke(); }
  else if (kind === 'peek') { for (let i = 0; i < 5; i++) { const an = -Math.PI / 2 + (i * TAU) / 5; const an2 = an + TAU / 10; const p = [Math.cos(an) * s * 0.46, Math.sin(an) * s * 0.46]; const q = [Math.cos(an2) * s * 0.2, Math.sin(an2) * s * 0.2]; if (!i) c.moveTo(p[0]!, p[1]!); else c.lineTo(p[0]!, p[1]!); c.lineTo(q[0]!, q[1]!); } c.closePath(); c.stroke(); }
  else if (kind === 'info') { c.arc(0, 0, s * 0.44, 0, TAU); c.fill(); c.fillStyle = UI_BG; c.fillRect(-s * 0.06, -s * 0.07, s * 0.12, s * 0.3); c.beginPath(); c.arc(0, -s * 0.22, s * 0.075, 0, TAU); c.fill(); }
  else if (kind === 'nodes') { for (const dy of [-0.28, 0, 0.28]) { c.moveTo(-s * 0.14, dy * s); c.lineTo(s * 0.44, dy * s); } c.stroke(); for (const dy of [-0.28, 0, 0.28]) { c.beginPath(); c.arc(-s * 0.36, dy * s, s * 0.06, 0, TAU); c.fill(); } }
  else if (kind === 'config') { c.arc(0, 0, s * 0.26, 0, TAU); c.stroke(); for (let i = 0; i < 8; i++) { const an = (i * TAU) / 8; c.beginPath(); c.moveTo(Math.cos(an) * s * 0.3, Math.sin(an) * s * 0.3); c.lineTo(Math.cos(an) * s * 0.46, Math.sin(an) * s * 0.46); c.stroke(); } }
  c.restore();
}

export interface UiState {
  tab: 'colors' | 'effects' | 'segments' | 'presets';
  bright: number; hue: number; sat: number;
  effect?: string; speed?: number; intensity?: number;
  segs?: { name: string; fx: string; col: string; on: number }[];
  presets?: { name: string; a: number }[];
  press?: number;
}
export const EFFECT_ROWS = ['Solid', 'Aurora', 'Chase', 'Fire 2012', 'Meteor', 'Twinkle'];

/** The WLED web UI inside a phone screen (x, y, w, h). */
export function wledUI(c: C, x: number, y: number, w: number, h: number, s: UiState) {
  c.save(); rr(c, x, y, w, h, 46); c.clip();
  c.fillStyle = UI_BG; c.fillRect(x, y, w, h);
  const top = y + 52, bw = w / 7;
  const icons = ['power', 'timer', 'sync', 'peek', 'info', 'nodes', 'config'];
  const names = ['Power', 'Timer', 'Sync', 'Peek', 'Info', 'Nodes', 'Config'];
  c.fillStyle = '#1B1B20'; c.fillRect(x, top - 8, w, 106);
  c.fillStyle = '#3A3A42'; c.fillRect(x, top - 8, bw, 76);
  icons.forEach((k, i) => { icon(c, k, x + bw * (i + 0.5), top + 18, 30, UI_TXT); txt(c, names[i]!, x + bw * (i + 0.5), top + 58, 17, BODY, UI_TXT, 'center'); });
  // master brightness
  const by = top + 84;
  c.fillStyle = '#55555E'; rr(c, x + 70, by - 3, w - 110, 6, 3); c.fill();
  c.fillStyle = UI_TXT; rr(c, x + 70, by - 3, (w - 110) * s.bright, 6, 3); c.fill();
  c.beginPath(); c.arc(x + 70 + (w - 110) * s.bright, by, 11, 0, TAU); c.fill();
  c.beginPath(); c.arc(x + 38, by, 9, 0, TAU); c.fill();
  for (let i = 0; i < 8; i++) { const an = (i * TAU) / 8; c.fillRect(x + 37 + Math.cos(an) * 15, by - 1 + Math.sin(an) * 15, 3, 3); }
  const body = by + 30;
  if (s.tab === 'colors') {
    const cx = x + w / 2, cy = body + 160, R = 140;
    const g = c.createConicGradient(0, cx, cy);
    for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `hsl(${(i * 30) % 360},100%,50%)`);
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
    const rg = c.createRadialGradient(cx, cy, 0, cx, cy, R); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = rg; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill();
    const an = s.hue * TAU, rr2 = R * s.sat * 0.82;
    c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.arc(cx + Math.cos(an) * rr2, cy + Math.sin(an) * rr2, 14 + 4 * (s.press ?? 0), 0, TAU); c.stroke();
    c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(cx + Math.cos(an) * rr2, cy + Math.sin(an) * rr2, 18 + 4 * (s.press ?? 0), 0, TAU); c.stroke();
    // value and colour-temperature sliders, as under the real wheel
    [['#000000', `hsl(${s.hue * 360},100%,50%)`, 0.9], ['#FFA64D', '#CFE2FF', 0.5]].forEach(([c0, c1, v], i) => {
      const sx = x + 46, sw = w - 92, sy = cy + R + 26 + i * 40;
      const lg = c.createLinearGradient(sx, 0, sx + sw, 0); lg.addColorStop(0, c0 as string); lg.addColorStop(1, c1 as string);
      c.fillStyle = lg; rr(c, sx, sy - 8, sw, 16, 8); c.fill();
      c.fillStyle = UI_TXT; c.beginPath(); c.arc(sx + sw * (v as number), sy, 13, 0, TAU); c.fill();
    });
    const dots1 = ['#FF0000', '#FFA000', '#FFC800', '#FFE0A0', '#FFFFFF', '#000000', '#FF00FF', '#0000FF', '#00FFC8', '#08FF00', 'R'];
    dots1.forEach((col, i) => {
      const dx = x + 62 + (i % 6) * ((w - 124) / 5) + (i >= 6 ? (w - 124) / 10 : 0), dy = cy + R + 118 + Math.floor(i / 6) * 42;
      c.fillStyle = col === 'R' ? '#222228' : col; c.beginPath(); c.arc(dx, dy, 16, 0, TAU); c.fill();
      if (col === '#000000' || col === 'R') { c.strokeStyle = '#777'; c.lineWidth = 2; c.stroke(); }
      if (col === 'R') txt(c, 'R', dx, dy + 7, 19, HEAD, '#fff', 'center');
    });
    ['Fx', 'Bg', 'Cs'].forEach((t2, i) => {
      const dx = cx - 80 + i * 80, dy = cy + R + 224;
      c.fillStyle = i === 0 ? '#2A45FF' : '#000'; c.beginPath(); c.arc(dx, dy, 28, 0, TAU); c.fill(); c.strokeStyle = '#ddd'; c.lineWidth = i === 0 ? 5 : 2; c.stroke();
      txt(c, t2, dx, dy + 8, 22, HEAD, '#fff', 'center');
    });
  } else if (s.tab === 'effects') {
    txt(c, 'Effect mode', x + w / 2, body + 24, 24, BODY, UI_TXT, 'center');
    card(c, x + 40, body + 40, w - 80, 50, 25, '#1C1C22', '#333', 1.5);
    txt(c, 'Search', x + 90, body + 73, 21, BODY, UI_DIM);
    c.strokeStyle = UI_TXT; c.lineWidth = 3; c.beginPath(); c.arc(x + 66, body + 63, 8, 0, TAU); c.moveTo(x + 72, body + 69); c.lineTo(x + 78, body + 75); c.stroke();
    EFFECT_ROWS.forEach((name, i) => {
      const ry = body + 104 + i * 58, on = name === s.effect;
      card(c, x + 40, ry, w - 80, 48, 24, on ? '#4A4A55' : UI_CARD);
      if (on) { c.fillStyle = UI_TXT; c.beginPath(); c.arc(x + 66, ry + 24, 8, 0, TAU); c.fill(); c.strokeStyle = UI_TXT; c.lineWidth = 2; c.beginPath(); c.arc(x + 66, ry + 24, 14, 0, TAU); c.stroke(); }
      txt(c, name, x + w / 2, ry + 32, 22, on ? HEAD : BODY, UI_TXT, 'center');
    });
    const sy = body + 104 + EFFECT_ROWS.length * 58 + 10;
    [['Speed', s.speed ?? 0.5], ['Intensity', s.intensity ?? 0.5]].forEach(([lbl, val], i) => {
      const yy = sy + i * 46;
      card(c, x + 30, yy, w - 60, 40, 20, '#1E1E25');
      txt(c, lbl as string, x + 52, yy + 27, 19, BODY, UI_DIM);
      const x0 = x + 162, ww = w - 222;
      c.fillStyle = '#55555E'; rr(c, x0, yy + 17, ww, 6, 3); c.fill();
      c.fillStyle = UI_TXT; rr(c, x0, yy + 17, ww * (val as number), 6, 3); c.fill();
      c.beginPath(); c.arc(x0 + ww * (val as number), yy + 20, 11, 0, TAU); c.fill();
    });
  } else if (s.tab === 'segments') {
    // rows as in the real UI: checkbox, timer, name, id, chevron; power and brightness below
    txt(c, 'Segments', x + w / 2, body + 22, 24, BODY, UI_TXT, 'center');
    const segs = s.segs ?? [];
    let ry = body + 38;
    segs.forEach((sg, i) => {
      const a = clamp(sg.on);
      if (a <= 0) return;
      const dy = (1 - ease.outBack(a)) * 40, h = 84;
      c.save(); c.globalAlpha *= a; c.translate(0, dy);
      card(c, x + 24, ry, w - 48, h, 22, UI_CARD);
      card(c, x + 40, ry + 11, 32, 32, 9, '#111'); txt(c, '✓', x + 56, ry + 35, 21, HEAD, '#fff', 'center');
      c.strokeStyle = UI_TXT; c.lineWidth = 2.5; c.beginPath(); c.arc(x + 102, ry + 29, 11, 0, TAU); c.moveTo(x + 102, ry + 29); c.lineTo(x + 102, ry + 22); c.moveTo(x + 97, ry + 14); c.lineTo(x + 107, ry + 14); c.stroke();
      txt(c, sg.name, x + w / 2, ry + 37, 24, HEAD, UI_TXT, 'center');
      c.fillStyle = '#B9B9C0'; c.beginPath(); c.arc(x + w - 98, ry + 29, 12, 0, TAU); c.fill(); txt(c, String(i), x + w - 98, ry + 35, 18, HEAD, '#222228', 'center');
      c.beginPath(); c.moveTo(x + w - 68, ry + 25); c.lineTo(x + w - 58, ry + 35); c.lineTo(x + w - 48, ry + 25); c.stroke();
      c.beginPath(); c.arc(x + 56, ry + 63, 9, -Math.PI / 2 + 0.6, -Math.PI / 2 - 0.6 + TAU); c.moveTo(x + 56, ry + 50); c.lineTo(x + 56, ry + 61); c.stroke();
      c.fillStyle = sg.col; rr(c, x + 90, ry + 60, w - 158, 6, 3); c.fill();
      c.fillStyle = UI_TXT; c.beginPath(); c.arc(x + w - 68, ry + 63, 10, 0, TAU); c.fill();
      c.restore();
      ry += h + 8;
    });
    card(c, x + 24, ry, w - 48, 54, 27, UI_CARD2); txt(c, '+ Add segment', x + w / 2, ry + 36, 23, HEAD, UI_TXT, 'center');
    card(c, x + 24, ry + 66, w - 48, 54, 27, UI_CARD); txt(c, 'Reset segments', x + w / 2, ry + 102, 23, HEAD, UI_TXT, 'center');
    txt(c, 'Transition:', x + w / 2 - 70, ry + 164, 23, BODY, UI_TXT, 'center');
    card(c, x + w / 2 + 2, ry + 138, 74, 40, 12, UI_CARD); txt(c, '0.7', x + w / 2 + 39, ry + 166, 23, HEAD, UI_TXT, 'center');
    txt(c, 's', x + w / 2 + 92, ry + 164, 23, BODY, UI_TXT, 'center');
  } else {
    txt(c, 'Presets', x + w / 2, body + 24, 24, BODY, UI_TXT, 'center');
    (s.presets ?? []).forEach((p, i) => {
      const ry = body + 44 + i * 72, a = clamp(p.a); if (a <= 0) return;
      c.save(); c.globalAlpha *= a; const k = ease.outBack(a);
      card(c, x + 40, ry + (1 - k) * 30, w - 80, 58, 29, i === 0 ? '#4A4A55' : UI_CARD);
      txt(c, `${i + 1}  ${p.name}`, x + w / 2, ry + 38 + (1 - k) * 30, 23, HEAD, UI_TXT, 'center');
      c.restore();
    });
    const ry = body + 44 + Math.max(1, (s.presets ?? []).length) * 72 + 10;
    card(c, x + w / 2 - 170, ry, 160, 52, 26, UI_CARD); txt(c, '+ Preset', x + w / 2 - 90, ry + 34, 21, HEAD, UI_TXT, 'center');
    card(c, x + w / 2 + 10, ry, 160, 52, 26, UI_CARD); txt(c, '+ Playlist', x + w / 2 + 90, ry + 34, 21, HEAD, UI_TXT, 'center');
  }
  // bottom tabs
  const ty = y + h - 92;
  c.fillStyle = '#1B1B20'; c.fillRect(x, ty, w, 92);
  const tabs: [string, UiState['tab']][] = [['Colors', 'colors'], ['Effects', 'effects'], ['Segments', 'segments'], ['Presets', 'presets']];
  tabs.forEach(([n, k], i) => {
    const tw = w / 4, cx = x + tw * (i + 0.5);
    if (k === s.tab) { c.fillStyle = '#4A4A55'; c.fillRect(x + tw * i, ty, tw, 92); }
    c.fillStyle = UI_TXT; c.strokeStyle = UI_TXT; c.lineWidth = 3;
    c.beginPath();
    if (i === 0) { c.arc(cx, ty + 28, 13, 0, TAU); c.fill(); }
    else if (i === 1) { c.arc(cx, ty + 28, 13, 0, TAU); c.stroke(); c.beginPath(); c.arc(cx, ty + 28, 6, 0.2, Math.PI - 0.2); c.stroke(); }
    else if (i === 2) { for (const d of [-6, 5]) { c.moveTo(cx - 14, ty + 28 + d); c.lineTo(cx, ty + 20 + d); c.lineTo(cx + 14, ty + 28 + d); c.lineTo(cx, ty + 36 + d); c.closePath(); } c.stroke(); }
    else { c.moveTo(cx, ty + 40); c.bezierCurveTo(cx - 22, ty + 24, cx - 10, ty + 10, cx, ty + 22); c.bezierCurveTo(cx + 10, ty + 10, cx + 22, ty + 24, cx, ty + 40); c.stroke(); }
    txt(c, n, cx, ty + 68, 18, BODY, UI_TXT, 'center');
  });
  c.restore();
}

// ------------------------------------------------------------------ browser window
export function browser(c: C, x: number, y: number, w: number, h: number, url: string, typed: number, a = 1) {
  c.save(); c.globalAlpha *= a;
  panel(c, x, y, w, h, 1, 22);
  card(c, x + 10, y + 10, w - 20, 66, 16, '#1A1F36');
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x + 40 + i * 28, y + 43, 9, 0, TAU); c.fill(); });
  card(c, x + 140, y + 22, w - 170, 42, 21, '#0C1022');
  const shown = url.slice(0, Math.round(url.length * clamp(typed)));
  txt(c, shown, x + 164, y + 52, 26, MONO, BONE);
  if (typed > 0 && typed < 1) c.fillRect(x + 166 + measure(shown, MONO, 26), y + 30, 3, 26);
  c.restore();
}

export function cursorArrow(c: C, x: number, y: number, s: number, press = 0) {
  c.save(); c.translate(x, y); c.scale(s * (1 - 0.12 * press), s * (1 - 0.12 * press));
  c.fillStyle = '#FFFFFF'; c.strokeStyle = '#111111'; c.lineWidth = 3; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 52); c.lineTo(13, 40); c.lineTo(23, 61); c.lineTo(32, 57); c.lineTo(22, 36); c.lineTo(40, 36); c.closePath();
  c.fill(); c.stroke(); c.restore();
}

export function tick(c: C, x: number, y: number, s: number, k: number, col = MINT, lw = 7) {
  if (k <= 0) return;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  const a = [-s * 0.45, 0], b = [-s * 0.1, s * 0.35], d = [s * 0.5, -s * 0.35];
  c.beginPath(); c.moveTo(x + a[0]!, y + a[1]!);
  const k1 = clamp(k * 2), k2 = clamp(k * 2 - 1);
  c.lineTo(x + a[0]! + (b[0]! - a[0]!) * k1, y + a[1]! + (b[1]! - a[1]!) * k1);
  if (k2 > 0) c.lineTo(x + b[0]! + (d[0]! - b[0]!) * k2, y + b[1]! + (d[1]! - b[1]!) * k2);
  c.stroke(); c.restore();
}
