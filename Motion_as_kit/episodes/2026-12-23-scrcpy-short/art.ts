// The stickers and screens of the scrcpy Short. Everything recreated (phone, PC window, settings, the repository page) is an
// illustration of what FACTS.md says, not the project's own footage.
import { F } from '@engine/type';
import { clamp, ease, TAU } from '@engine/util';
import { type C, type Pose, type Sprite, rr, text, widthOf, sprite, card, PINK, ORANGE, LIME, PLUM, PLUM2, CREAM, WHITE, SUN, GREY, ASH, SKY } from './sticker';

export const HEAVY = F.archivo(100, 900), WIDE = F.archivo(125, 900), BOLD = F.archivo(100, 700), MED = F.archivo(100, 500), COND = F.archivo(75, 900), MONO = F.mono(600);

export interface Box { x: number; y: number; w: number; h: number; r: number }

// ------------------------------------------------------------------ phone
export function phoneSprite(w: number, h: number) {
  return card(w, h, w * 0.17, (c) => {
    const g = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, '#2B2340'); g.addColorStop(1, '#0E0A16');
    c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
  }, { border: Math.max(10, w * 0.034), gloss: 0.2 });
}
export function screenBox(w: number, h: number): Box { const m = Math.round(w * 0.045); return { x: -w / 2 + m, y: -h / 2 + m, w: w - 2 * m, h: h - 2 * m, r: w * 0.17 - m }; }
/** Clip to the screen and draw it; adds the camera dot and a glass glint. */
export function screen(c: C, b: Box, fn: (x: number, y: number, w: number, h: number) => void, notch = true) {
  c.save(); rr(c, b.x, b.y, b.w, b.h, b.r); c.clip();
  fn(b.x, b.y, b.w, b.h);
  if (notch) { c.fillStyle = '#0E0A16'; rr(c, b.x + b.w * 0.36, b.y + b.w * 0.028, b.w * 0.28, b.w * 0.075, b.w * 0.04); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,0.07)';
  c.beginPath(); c.moveTo(b.x + b.w * 0.55, b.y); c.lineTo(b.x + b.w, b.y); c.lineTo(b.x + b.w, b.y + b.h * 0.36); c.closePath(); c.fill();
  c.restore();
}

function grad(c: C, x: number, y: number, w: number, h: number, a: string, b: string) {
  const g = c.createLinearGradient(x, y, x + w * 0.4, y + h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(x, y, w, h);
}

function avatar(c: C, x: number, y: number, r: number) {
  c.fillStyle = PINK; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  text(c, 'S', x, y + r * 0.36, r * 1.05, HEAVY, WHITE, 'center');
}

/** Lock screen with the message. `pop` 0..1 is the notification's little bounce. */
export function lockScreen(c: C, x: number, y: number, w: number, h: number, pop: number) {
  grad(c, x, y, w, h, '#5A2E91', '#1A1130');
  c.fillStyle = 'rgba(255,61,129,0.35)'; c.beginPath(); c.arc(x + w * 0.85, y + h * 0.82, w * 0.55, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,159,28,0.3)'; c.beginPath(); c.arc(x + w * 0.1, y + h * 0.95, w * 0.45, 0, TAU); c.fill();
  text(c, '12:30', x + w / 2, y + h * 0.215, w * 0.27, HEAVY, CREAM, 'center');
  text(c, 'Wednesday, 23 December', x + w / 2, y + h * 0.268, w * 0.066, MED, 'rgba(255,248,240,0.85)', 'center');
  const s = 1 + 0.06 * Math.sin(Math.PI * clamp(pop)), bx = x + w * 0.05, by = y + h * 0.33, bw = w * 0.9, bh = w * 0.46;
  c.save(); c.translate(bx + bw / 2, by + bh / 2); c.scale(s, s); c.translate(-(bx + bw / 2), -(by + bh / 2));
  c.fillStyle = 'rgba(0,0,0,0.25)'; rr(c, bx + 4, by + 10, bw, bh, w * 0.08); c.fill();
  c.fillStyle = WHITE; rr(c, bx, by, bw, bh, w * 0.08); c.fill();
  avatar(c, bx + w * 0.12, by + w * 0.12, w * 0.066);
  text(c, 'Sam', bx + w * 0.215, by + w * 0.147, w * 0.08, HEAVY, PLUM);
  text(c, 'now', bx + bw - w * 0.06, by + w * 0.14, w * 0.062, MED, GREY, 'right');
  text(c, 'Dinner at 8?', bx + bw / 2, by + w * 0.345, w * 0.125, HEAVY, PLUM, 'center');
  c.restore();
}

export interface ChatState { draft: string; sent: number; caret: boolean; reply?: number }
/** The chat with Sam (phone screen and its copy on the PC show exactly this). */
export function chatScreen(c: C, x: number, y: number, w: number, h: number, st: ChatState) {
  c.fillStyle = '#F1ECF8'; c.fillRect(x, y, w, h);
  const u = Math.min(w, h * 0.75);
  c.fillStyle = PLUM2; c.fillRect(x, y, w, u * 0.27);
  text(c, '‹', x + u * 0.05, y + u * 0.19, u * 0.16, HEAVY, CREAM);
  avatar(c, x + u * 0.2, y + u * 0.14, u * 0.072);
  text(c, 'Sam', x + u * 0.3, y + u * 0.172, u * 0.095, HEAVY, CREAM);
  const bubble = (s: string, right: boolean, by: number, col: string, k: number) => {
    const size = u * 0.102, bw = widthOf(c, s, size, BOLD) + size * 1.2, bh = size * 1.9;
    const bx = right ? x + w - bw - u * 0.05 : x + u * 0.05;
    c.save(); c.translate(right ? bx + bw : bx, by + bh); const sc = ease.outBack(clamp(k)); c.scale(sc, sc); c.translate(-(right ? bx + bw : bx), -(by + bh));
    c.fillStyle = 'rgba(20,16,25,0.14)'; rr(c, bx + 3, by + 6, bw, bh, bh * 0.42); c.fill();
    c.fillStyle = col; rr(c, bx, by, bw, bh, bh * 0.42); c.fill();
    text(c, s, bx + size * 0.6, by + bh * 0.68, size, BOLD, PLUM);
    c.restore();
  };
  bubble('Dinner at 8?', false, y + u * 0.34, WHITE, 1);
  if (st.sent > 0) bubble('On my way!', true, y + u * 0.34 + u * 0.24, LIME, st.sent);
  if ((st.reply ?? 0) > 0) bubble('Perfect!', false, y + u * 0.34 + u * 0.48, WHITE, st.reply!);
  const ih = u * 0.2, iy = y + h - ih - u * 0.05;
  c.fillStyle = WHITE; rr(c, x + u * 0.04, iy, w - u * 0.08, ih, ih / 2); c.fill();
  const size = u * 0.1;
  const shown = st.draft || '';
  if (shown) text(c, shown, x + u * 0.1, iy + ih * 0.66, size, BOLD, PLUM);
  else text(c, 'Message', x + u * 0.1, iy + ih * 0.66, size, MED, ASH);
  if (st.caret) { c.fillStyle = PINK; c.fillRect(x + u * 0.1 + (shown ? widthOf(c, shown, size, BOLD) : 0) + 3, iy + ih * 0.24, size * 0.14, ih * 0.52); }
  c.fillStyle = PINK; c.beginPath(); c.arc(x + w - u * 0.04 - ih / 2, iy + ih / 2, ih * 0.36, 0, TAU); c.fill();
  c.fillStyle = WHITE; c.beginPath(); const ax = x + w - u * 0.04 - ih / 2, ay = iy + ih / 2, ar = ih * 0.17;
  c.moveTo(ax - ar, ay - ar); c.lineTo(ax + ar * 1.1, ay); c.lineTo(ax - ar, ay + ar); c.closePath(); c.fill();
}

const ICONS = [PINK, ORANGE, LIME, SKY, SUN, CREAM, PINK, SKY, ORANGE, LIME, CREAM, SUN];
export function homeScreen(c: C, x: number, y: number, w: number, h: number) {
  grad(c, x, y, w, h, '#FF6FA0', '#3A1E5C');
  text(c, '12:30', x + w / 2, y + h * 0.17, w * 0.2, HEAVY, WHITE, 'center');
  // icons shrink and rows close up when the window is short (it changes shape between shots)
  const s = Math.min(w * 0.16, h * 0.74 / 5.3), gap = (w - 4 * s) / 5;
  const top = y + h * 0.26, step = Math.min(s + gap * 1.5, (h * 0.74 - s * 2.7) / 2);
  for (let i = 0; i < 12; i++) {
    const px = x + gap + (i % 4) * (s + gap), py = top + Math.floor(i / 4) * step;
    c.fillStyle = ICONS[i]!; rr(c, px, py, s, s, s * 0.28); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.arc(px + s / 2, py + s / 2, s * 0.18, 0, TAU); c.fill();
  }
  c.fillStyle = 'rgba(255,255,255,0.25)'; rr(c, x + w * 0.06, y + h - s * 1.55, w * 0.88, s * 1.3, s * 0.45); c.fill();
  for (let i = 0; i < 4; i++) { c.fillStyle = [LIME, PINK, SUN, WHITE][i]!; c.beginPath(); c.arc(x + w * 0.2 + i * w * 0.2, y + h - s * 0.9, s * 0.38, 0, TAU); c.fill(); }
}

/** Something moving to record: a little game with a bouncing ball. */
export function gameScreen(c: C, x: number, y: number, w: number, h: number, t: number) {
  grad(c, x, y, w, h, '#3CC4FF', '#FF6FA0');
  c.fillStyle = SUN; c.beginPath(); c.arc(x + w * 0.7, y + h * 0.22, w * 0.14, 0, TAU); c.fill();
  c.fillStyle = PLUM2;
  for (let i = 0; i < 5; i++) { const px = ((i * w * 0.34 - t * w * 0.5) % (w * 1.7) + w * 1.7) % (w * 1.7) - w * 0.25; rr(c, x + px, y + h * (0.62 + 0.07 * (i % 3)), w * 0.24, h, 18); c.fill(); }
  const k = (t * 1.6) % 1, by = y + h * 0.6 - Math.sin(Math.PI * k) * h * 0.22;
  c.fillStyle = LIME; c.beginPath(); c.arc(x + w * 0.3, by, w * 0.085, 0, TAU); c.fill();
  c.fillStyle = WHITE; c.beginPath(); c.arc(x + w * 0.3 - w * 0.024, by - w * 0.024, w * 0.024, 0, TAU); c.fill();
  text(c, 'SCORE ' + String(1200 + Math.floor(t * 37) * 10), x + w / 2, y + h * 0.1, w * 0.09, HEAVY, WHITE, 'center');
}

// ------------------------------------------------------------------ PC
/** A desktop app window: white cut edge, dark title bar; `body` draws inside. */
export function pcWindow(c: C, x: number, y: number, w: number, h: number, title: string, body: (bx: number, by: number, bw: number, bh: number) => void, bar = 62) {
  c.save();
  for (const [o, a] of [[26, 0.07], [16, 0.1], [8, 0.12]] as const) { c.fillStyle = `rgba(0,0,0,${a})`; rr(c, x - 8 + o * 0.35, y - 8 + o, w + 16, h + 16, 34); c.fill(); }
  c.fillStyle = WHITE; rr(c, x - 10, y - 10, w + 20, h + 20, 36); c.fill();
  c.save(); rr(c, x, y, w, h, 26); c.clip();
  c.fillStyle = PLUM2; c.fillRect(x, y, w, bar);
  [PINK, SUN, LIME].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x + bar * 0.45 + i * bar * 0.42, y + bar / 2, bar * 0.13, 0, TAU); c.fill(); });
  text(c, title, x + w / 2 + bar * 0.5, y + bar * 0.66, bar * 0.44, BOLD, CREAM, 'center');
  c.save(); c.beginPath(); c.rect(x, y + bar, w, h - bar); c.clip(); body(x, y + bar, w, h - bar); c.restore();
  c.restore(); c.restore();
}

export function monitorSprite(w: number, h: number, stand: number): Sprite {
  const b = 16, nw = w * 0.13, bw = w * 0.38;
  const paint = (c: C, col: string, grow: number) => {
    c.fillStyle = col;
    rr(c, -w / 2 - grow, -h / 2 - grow, w + 2 * grow, h + 2 * grow, 34 + grow); c.fill();
    c.fillRect(-nw / 2 - grow, h / 2 - 4, nw + 2 * grow, stand + grow);
    rr(c, -bw / 2 - grow, h / 2 + stand - 18 - grow, bw + 2 * grow, 40 + 2 * grow, 20 + grow); c.fill();
  };
  return sprite(w / 2 + b, h / 2 + stand + 22 + b,
    (c, col) => paint(c, col, b),
    (c) => {
      c.fillStyle = GREY; c.fillRect(-nw / 2, h / 2 - 4, nw, stand);
      c.fillStyle = PLUM2; rr(c, -bw / 2, h / 2 + stand - 18, bw, 40, 20); c.fill();
      c.fillStyle = PLUM2; rr(c, -w / 2, -h / 2, w, h, 34); c.fill();
    }, { gloss: 0.16 });
}
export function monitorScreen(w: number, h: number): Box { return { x: -w / 2 + 22, y: -h / 2 + 22, w: w - 44, h: h - 44, r: 14 }; }
export function desktop(c: C, b: Box, t: number) {
  c.save(); rr(c, b.x, b.y, b.w, b.h, b.r); c.clip();
  grad(c, b.x, b.y, b.w, b.h, '#D2FA4E', '#6FA800');
  c.fillStyle = 'rgba(255,255,255,0.18)';
  for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(b.x + b.w * (0.2 + 0.3 * i) + 20 * Math.sin(t * 0.7 + i), b.y + b.h * 0.9, b.h * (0.42 - 0.07 * i), 0, TAU); c.fill(); }
  c.fillStyle = 'rgba(20,16,25,0.78)'; c.fillRect(b.x, b.y + b.h - 46, b.w, 46);
  [PINK, SUN, SKY, LIME].forEach((col, i) => { c.fillStyle = col; rr(c, b.x + 18 + i * 46, b.y + b.h - 37, 30, 28, 8); c.fill(); });
  text(c, '12:30', b.x + b.w - 18, b.y + b.h - 14, 24, BOLD, CREAM, 'right');
  c.restore();
}

// ------------------------------------------------------------------ keyboard
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
export function keyboardSprite(w: number, h: number) {
  return card(w, h, 40, (c) => grad(c, -w / 2, -h / 2, w, h, '#FFFFFF', '#E4DDF0'), { border: 14, gloss: 0 });
}
/** Keys in the keyboard's coordinates; `lit` maps a key (letter, ' ' or '!') to 0..1. */
export function keys(c: C, w: number, h: number, lit: Map<string, number>) {
  const pad = 22, rows = 4, kh = (h - pad * 2) / rows - 8, kw = (w - pad * 2) / 10 - 9;
  const key = (label: string, x: number, y: number, ww: number, code: string) => {
    const k = lit.get(code) ?? 0;
    const dy = 6 * k;
    c.fillStyle = 'rgba(20,16,25,0.22)'; rr(c, x, y + 7, ww, kh, 14); c.fill();
    c.fillStyle = k > 0.05 ? PINK : '#FBF9FF'; rr(c, x, y + dy, ww, kh, 14); c.fill();
    if (label) text(c, label, x + ww / 2, y + dy + kh * 0.68, kh * 0.5, HEAVY, k > 0.05 ? WHITE : PLUM, 'center');
  };
  ROWS.forEach((r, j) => {
    const off = [0, kw * 0.45, kw * 1.3][j]!;
    [...r].forEach((ch, i) => key(ch, -w / 2 + pad + off + i * (kw + 9), -h / 2 + pad + j * (kh + 8), kw, ch));
    if (j === 2) key('!', -w / 2 + pad + off + 7 * (kw + 9), -h / 2 + pad + j * (kh + 8), kw, '!');
  });
  const y = -h / 2 + pad + 3 * (kh + 8);
  key('', -w / 2 + pad + (kw + 9) * 2.4, y, (kw + 9) * 5.2, ' ');
  key('↵', w / 2 - pad - kw * 1.7, y, kw * 1.7, '\n');
}

// ------------------------------------------------------------------ files
export function fileSprite(kind: 'jpg' | 'mp4', name: string) {
  const w = 210, h = 264;
  return card(w, h, 22, (c) => {
    c.fillStyle = WHITE; c.fillRect(-w / 2, -h / 2, w, h);
    if (kind === 'jpg') {
      grad(c, -w / 2 + 14, -h / 2 + 14, w - 28, 170, '#8FE3FF', '#D5F6FF');
      c.fillStyle = SUN; c.beginPath(); c.arc(w / 2 - 58, -h / 2 + 60, 24, 0, TAU); c.fill();
      c.fillStyle = '#20B26B'; c.beginPath(); c.moveTo(-w / 2 + 14, -h / 2 + 184); c.lineTo(-30, -h / 2 + 84); c.lineTo(26, -h / 2 + 150); c.lineTo(56, -h / 2 + 118); c.lineTo(w / 2 - 14, -h / 2 + 184); c.closePath(); c.fill();
    } else {
      grad(c, -w / 2 + 14, -h / 2 + 14, w - 28, 170, '#3A2A60', '#141019');
      c.fillStyle = WHITE; for (let i = 0; i < 5; i++) { c.fillRect(-w / 2 + 24, -h / 2 + 24 + i * 34, 14, 18); c.fillRect(w / 2 - 38, -h / 2 + 24 + i * 34, 14, 18); }
      c.fillStyle = PINK; c.beginPath(); c.moveTo(-24, -h / 2 + 62); c.lineTo(38, -h / 2 + 99); c.lineTo(-24, -h / 2 + 136); c.closePath(); c.fill();
    }
    text(c, name, 0, h / 2 - 30, 36, HEAVY, PLUM, 'center');
  }, { border: 12, gloss: 0.2 });
}

// ------------------------------------------------------------------ chips, badges, shapes
export function chipSprite(label: string, col: string, ink: string, w: number, h: number, size: number) {
  return card(w, h, h / 2, (c) => { c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h); text(c, label, 0, size * 0.355, size, HEAVY, ink, 'center'); }, { border: 10 });
}
export function diskSprite(r: number, col: string, face: (c: C) => void) {
  return sprite(r + 14, r + 14, (c, cl) => { c.fillStyle = cl; c.beginPath(); c.arc(0, 0, r + 14, 0, TAU); c.fill(); }, (c) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); face(c); });
}
export function starSprite(r: number, col: string, face: (c: C) => void) {
  const path = (c: C, rad: number) => { c.beginPath(); for (let i = 0; i < 20; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 10, q = i % 2 ? rad * 0.78 : rad; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); };
  return sprite(r + 20, r + 20, (c, cl) => { path(c, r); c.lineJoin = 'round'; c.lineWidth = 28; c.strokeStyle = cl; c.fillStyle = cl; c.stroke(); c.fill(); }, (c) => { path(c, r); c.fillStyle = col; c.fill(); face(c); });
}
export function warnSprite(s: number) {
  const path = (c: C) => { c.beginPath(); c.moveTo(0, -s * 0.52); c.lineTo(s * 0.6, s * 0.48); c.lineTo(-s * 0.6, s * 0.48); c.closePath(); };
  return sprite(s * 0.6 + 36, s * 0.52 + 36,
    (c, cl) => { path(c); c.lineJoin = 'round'; c.lineWidth = 60; c.strokeStyle = cl; c.fillStyle = cl; c.stroke(); c.fill(); },
    (c) => {
      path(c); c.lineJoin = 'round'; c.lineWidth = 30; c.strokeStyle = SUN; c.fillStyle = SUN; c.stroke(); c.fill();
      c.fillStyle = PLUM; rr(c, -s * 0.055, -s * 0.2, s * 0.11, s * 0.4, s * 0.055); c.fill();
      c.beginPath(); c.arc(0, s * 0.31, s * 0.064, 0, TAU); c.fill();
    });
}

/** The one "ILLUSTRATION" tag slot for recreated UI (30 px): bottom right of the art, above the captions. */
export function illus(c: C) {
  c.save();
  const w = widthOf(c, 'ILLUSTRATION', 30, BOLD, 2) + 34, x = 890 - w, y = 1316;
  c.fillStyle = 'rgba(20,16,25,0.2)'; rr(c, x + 3, y - 22 + 5, w, 50, 25); c.fill();
  c.fillStyle = PLUM2; c.strokeStyle = WHITE; c.lineWidth = 4; rr(c, x, y - 22, w, 50, 25); c.fill(); c.stroke();
  text(c, 'ILLUSTRATION', x + w / 2, y + 14, 30, BOLD, CREAM, 'center', 2);
  c.restore();
}

/** A tape-style label (white cut edge around a coloured strip), placed like a sticker. */
export function label(c: C, s: string, p: Pose, size: number, col: string, ink: string) {
  const a = p.a ?? 1;
  if (a <= 0.001) return;
  c.save(); c.translate(p.x, p.y); c.rotate(p.rot ?? 0); c.scale(p.sc ?? 1, p.sc ?? 1); c.globalAlpha *= clamp(a);
  const w = widthOf(c, s, size, HEAVY) + size * 1.1, h = size * 1.55, lift = p.lift ?? 0;
  c.fillStyle = `rgba(20,16,25,${0.2 * (1 - 0.6 * lift)})`; rr(c, -w / 2 - 4 + 6 + 8 * lift, -h / 2 - 4 + 14 + 14 * lift, w + 8, h + 8, h * 0.36); c.fill();
  c.fillStyle = WHITE; rr(c, -w / 2 - 7, -h / 2 - 7, w + 14, h + 14, h * 0.38); c.fill();
  c.fillStyle = col; rr(c, -w / 2, -h / 2, w, h, h * 0.3); c.fill();
  text(c, s, 0, size * 0.355, size, HEAVY, ink, 'center');
  c.restore();
}

/** A phone charger stand (the phone stays put on it). */
export function dockSprite() {
  const w = 250, h = 70;
  return sprite(w / 2 + 14, h / 2 + 46,
    (c, col) => { c.fillStyle = col; rr(c, -w / 2 - 12, -h / 2 - 12, w + 24, h + 24, 36); c.fill(); rr(c, -76, -h / 2 - 44, 152, 60, 24); c.fill(); },
    (c) => {
      c.fillStyle = GREY; rr(c, -64, -h / 2 - 34, 128, 50, 18); c.fill();
      c.fillStyle = PLUM2; rr(c, -w / 2, -h / 2, w, h, 26); c.fill();
      c.fillStyle = LIME; c.beginPath(); c.arc(w / 2 - 36, 4, 10, 0, TAU); c.fill();
      // a bolt: it is charging
      c.fillStyle = LIME; c.beginPath(); c.moveTo(6, -22); c.lineTo(-18, 6); c.lineTo(-2, 6); c.lineTo(-8, 26); c.lineTo(18, -4); c.lineTo(2, -4); c.closePath(); c.fill();
    }, { gloss: 0.18 });
}

/** A thick hand-drawn ring around a box, drawn on from 0 to 1. */
export function ring(c: C, cx: number, cy: number, rx: number, ry: number, k: number, col: string, lw = 12) {
  if (k <= 0) return;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath();
  const a0 = -Math.PI * 0.85, span = TAU * 1.08 * clamp(k);
  for (let i = 0; i <= 48; i++) {
    const a = a0 + (span * i) / 48, wob = 1 + 0.035 * Math.sin(a * 3 + 1.3) + 0.02 * (i / 48);
    const px = cx + Math.cos(a) * rx * wob, py = cy + Math.sin(a) * ry * wob;
    if (i) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.stroke(); c.restore();
}

/** Scales-of-justice glyph for the licence row. */
export function scales(c: C, x: number, y: number, s: number, col: string) {
  c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = s * 0.09; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y - s * 0.5); c.lineTo(x, y + s * 0.45); c.moveTo(x - s * 0.45, y - s * 0.32); c.lineTo(x + s * 0.45, y - s * 0.32); c.moveTo(x - s * 0.28, y + s * 0.45); c.lineTo(x + s * 0.28, y + s * 0.45); c.stroke();
  for (const d of [-1, 1]) { c.beginPath(); c.arc(x + d * s * 0.45, y - s * 0.02, s * 0.2, 0, Math.PI); c.fill(); c.beginPath(); c.moveTo(x + d * s * 0.45 - s * 0.2, y - s * 0.02); c.lineTo(x + d * s * 0.45, y - s * 0.32); c.lineTo(x + d * s * 0.45 + s * 0.2, y - s * 0.02); c.stroke(); }
  c.restore();
}
