// The two screens of the piece: the phone (540x1170) and the monitor (1600x900). The mirrored window on the monitor draws the
// phone's own canvas, so "what the phone shows" and "what the window shows" are the same pixels by construction. All of it is a
// recreation (ILLUSTRATION on screen): generic icons, no vendor art. Pure functions of the state passed in.
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';

export const INK = '#10131A', BONE = '#F3F1EC', COBALT = '#1F6BFF', TANG = '#FF7A1A', MINT = '#12B886', RED = '#E5372F', ASH = '#8A93A3', SLATE = '#3A4150';
export const PHW = 540, PHH = 1170, MW = 1600, MH = 900;

const R = F.archivo(100, 500), B = F.archivo(100, 700), X = F.archivo(100, 900), M = F.mono(500), MB = F.mono(700);
export type C = CanvasRenderingContext2D;

export function rr(c: C, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }
export function fr(c: C, x: number, y: number, w: number, h: number, r: number, col: string) { rr(c, x, y, w, h, r); c.fillStyle = col; c.fill(); }
/** A soft drop shadow faked with a few growing translucent rects (canvas shadowBlur is far too slow on a CPU canvas). */
export function shadow(c: C, x: number, y: number, w: number, h: number, r: number, spread: number, a = 0.2, dy = spread * 0.45, rgb = '40,24,8') {
  for (let i = 4; i >= 1; i--) { const s = (spread * i) / 4; fr(c, x - s / 2, y - s / 2 + dy, w + s, h + s, r + s / 2, `rgba(${rgb},${a / 3.2})`); }
}
export function tx(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic'; c.letterSpacing = `${sp}px`;
  c.fillText(s, x + (align === 'center' ? sp / 2 : 0), y); c.letterSpacing = '0px'; c.textAlign = 'left';
}

// ------------------------------------------------------------------ icons (generic glyphs on rounded squares)
export type Icon = 'chat' | 'photos' | 'camera' | 'files' | 'music' | 'maps' | 'notes' | 'gear' | 'mail' | 'globe' | 'video' | 'terminal';
const ICON_COL: Record<Icon, [string, string]> = {
  chat: ['#19C37D', '#0E9F64'], photos: ['#FFB547', '#FF7A1A'], camera: ['#59616E', '#2D333D'], files: ['#4F9CFF', '#1F6BFF'],
  music: ['#FF6B81', '#E5375F'], maps: ['#5BD6C0', '#1FAE95'], notes: ['#FFE08A', '#F2B63B'], gear: ['#A7AEBA', '#737B89'],
  mail: ['#7FB2FF', '#3D7BEB'], globe: ['#8C7BFF', '#5A46D9'], video: ['#FF9A52', '#F2671A'], terminal: ['#2A2F3A', '#10131A'],
};
export function icon(c: C, k: Icon, x: number, y: number, s: number) {
  const [a, b] = ICON_COL[k];
  const g = c.createLinearGradient(x, y, x, y + s); g.addColorStop(0, a); g.addColorStop(1, b);
  rr(c, x, y, s, s, s * 0.26); c.fillStyle = g; c.fill();
  c.save(); c.translate(x + s / 2, y + s / 2); const u = s / 100;
  c.strokeStyle = '#FFFFFF'; c.fillStyle = '#FFFFFF'; c.lineWidth = 7 * u; c.lineCap = 'round'; c.lineJoin = 'round';
  if (k === 'chat') { rr(c, -28 * u, -24 * u, 56 * u, 40 * u, 16 * u); c.fill(); c.beginPath(); c.moveTo(-14 * u, 12 * u); c.lineTo(-22 * u, 30 * u); c.lineTo(2 * u, 14 * u); c.closePath(); c.fill(); }
  else if (k === 'photos') { c.beginPath(); c.moveTo(-30 * u, 22 * u); c.lineTo(-6 * u, -10 * u); c.lineTo(8 * u, 8 * u); c.lineTo(18 * u, -2 * u); c.lineTo(32 * u, 22 * u); c.closePath(); c.fill(); c.beginPath(); c.arc(14 * u, -22 * u, 8 * u, 0, TAU); c.fill(); }
  else if (k === 'camera') { rr(c, -30 * u, -18 * u, 60 * u, 42 * u, 9 * u); c.stroke(); c.beginPath(); c.arc(0, 3 * u, 12 * u, 0, TAU); c.stroke(); c.fillRect(-10 * u, -28 * u, 20 * u, 8 * u); }
  else if (k === 'files') { c.beginPath(); c.moveTo(-30 * u, -22 * u); c.lineTo(-8 * u, -22 * u); c.lineTo(0, -12 * u); c.lineTo(30 * u, -12 * u); c.lineTo(30 * u, 24 * u); c.lineTo(-30 * u, 24 * u); c.closePath(); c.fill(); }
  else if (k === 'music') { c.beginPath(); c.arc(-12 * u, 18 * u, 10 * u, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-3 * u, 18 * u); c.lineTo(-3 * u, -26 * u); c.lineTo(24 * u, -18 * u); c.stroke(); }
  else if (k === 'maps') { c.beginPath(); c.arc(0, -8 * u, 17 * u, Math.PI * 0.85, Math.PI * 2.15); c.lineTo(0, 30 * u); c.closePath(); c.fill(); c.fillStyle = b; c.beginPath(); c.arc(0, -9 * u, 7 * u, 0, TAU); c.fill(); }
  else if (k === 'notes') { c.strokeStyle = '#6B4E00'; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-24 * u, (-16 + i * 17) * u); c.lineTo((i === 2 ? 6 : 24) * u, (-16 + i * 17) * u); c.stroke(); } }
  else if (k === 'gear') { c.beginPath(); c.arc(0, 0, 14 * u, 0, TAU); c.stroke(); for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU; c.beginPath(); c.moveTo(Math.cos(an) * 20 * u, Math.sin(an) * 20 * u); c.lineTo(Math.cos(an) * 29 * u, Math.sin(an) * 29 * u); c.stroke(); } }
  else if (k === 'mail') { rr(c, -30 * u, -20 * u, 60 * u, 40 * u, 7 * u); c.stroke(); c.beginPath(); c.moveTo(-28 * u, -16 * u); c.lineTo(0, 6 * u); c.lineTo(28 * u, -16 * u); c.stroke(); }
  else if (k === 'globe') { c.beginPath(); c.arc(0, 0, 27 * u, 0, TAU); c.stroke(); c.beginPath(); c.ellipse(0, 0, 11 * u, 27 * u, 0, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(-27 * u, 0); c.lineTo(27 * u, 0); c.stroke(); }
  else if (k === 'video') { c.beginPath(); c.moveTo(-14 * u, -22 * u); c.lineTo(24 * u, 0); c.lineTo(-14 * u, 22 * u); c.closePath(); c.fill(); }
  else { c.lineWidth = 8 * u; c.beginPath(); c.moveTo(-24 * u, -16 * u); c.lineTo(-6 * u, 0); c.lineTo(-24 * u, 16 * u); c.stroke(); c.beginPath(); c.moveTo(4 * u, 18 * u); c.lineTo(26 * u, 18 * u); c.stroke(); }
  c.restore();
}

// ------------------------------------------------------------------ phone screen
export type PhoneState =
  | { k: 'home'; badge?: number; tap?: number; note?: number; enter?: number }
  | { k: 'chat'; typed: number; sent: number; reply?: number; enter?: number }
  | { k: 'files'; appear: number; enter?: number }
  | { k: 'about'; taps: number; press: number; done: number; enter?: number }
  | { k: 'dev'; on: number; press: number; enter?: number }
  | { k: 'dialog'; press: number; a: number; under?: 'dev'; enter?: number }
  | { k: 'video'; p: number; enter?: number }
  | { k: 'off'; enter?: number };

export const MSG_IN = 'Dinner at 8?';
export const MSG_OUT = 'On my way!';

function statusBar(c: C, dark: boolean) {
  const col = dark ? '#10131A' : '#FFFFFF';
  tx(c, '10:24', 34, 50, 28, B, col);
  // wifi
  c.strokeStyle = col; c.lineWidth = 4; c.lineCap = 'round';
  for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(430, 50, 7 + i * 8, -Math.PI * 0.75, -Math.PI * 0.25); c.stroke(); }
  rr(c, 460, 28, 44, 22, 6); c.strokeStyle = col; c.lineWidth = 3; c.stroke(); c.fillStyle = col; c.fillRect(465, 33, 28, 12); c.fillRect(506, 34, 4, 10);
}
function navBar(c: C, dark: boolean) {
  const col = dark ? '#10131A' : '#FFFFFF';
  c.fillStyle = col; c.globalAlpha = 0.85;
  c.beginPath(); c.moveTo(130, 1122); c.lineTo(154, 1106); c.lineTo(154, 1138); c.closePath(); c.fill();
  c.beginPath(); c.arc(270, 1122, 16, 0, TAU); c.fill();
  rr(c, 390, 1107, 30, 30, 5); c.fill();
  c.globalAlpha = 1;
}
function wallpaper(c: C) {
  const g = c.createLinearGradient(0, 0, 0, PHH); g.addColorStop(0, '#10265C'); g.addColorStop(0.55, '#2946A8'); g.addColorStop(1, '#8A4FBF');
  c.fillStyle = g; c.fillRect(0, 0, PHW, PHH);
  c.fillStyle = 'rgba(255,160,90,0.30)'; c.beginPath(); c.arc(430, 900, 300, 0, TAU); c.fill();
  c.fillStyle = 'rgba(120,220,255,0.18)'; c.beginPath(); c.arc(60, 500, 240, 0, TAU); c.fill();
}
const APPS: [Icon, string][] = [['chat', 'Chat'], ['photos', 'Photos'], ['camera', 'Camera'], ['files', 'Files'], ['music', 'Music'], ['maps', 'Maps'], ['notes', 'Notes'], ['gear', 'Settings']];

function bubble(c: C, s: string, x: number, y: number, mine: boolean, a: number) {
  if (a <= 0) return;
  const size = 58, w = measure(s, B, size) + 60, h = 114;
  const bx = mine ? x - w : x;
  const k = 0.7 + 0.3 * ease.outBack(clamp(a));
  c.save(); c.translate(x, y + h / 2); c.scale(k, k); c.translate(-x, -(y + h / 2)); c.globalAlpha *= clamp(a * 2);
  fr(c, bx, y, w, h, 46, mine ? COBALT : '#FFFFFF');
  tx(c, s, bx + 30, y + 77, size, B, mine ? '#FFFFFF' : INK);
  c.restore();
}

/** A heads-up notification sliding down from the top (a: 0..1). */
function banner(c: C, a: number) {
  if (a <= 0) return;
  const k = ease.outBack(clamp(a));
  c.save(); c.translate(0, -230 * (1 - k)); c.globalAlpha *= clamp(a * 2.5);
  shadow(c, 16, 66, 508, 170, 36, 26, 0.35, 12, '0,0,0');
  fr(c, 16, 66, 508, 170, 36, '#FFFFFF');
  c.fillStyle = TANG; c.beginPath(); c.arc(82, 151, 40, 0, TAU); c.fill(); tx(c, 'S', 82, 167, 44, X, '#FFFFFF', 'center');
  tx(c, 'Sam · now', 140, 126, 32, B, SLATE);
  tx(c, MSG_IN, 140, 196, 56, X, INK);
  c.restore();
}

export function drawPhone(c: C, st: PhoneState, t: number) {
  c.save();
  c.clearRect(0, 0, PHW, PHH);
  rr(c, 0, 0, PHW, PHH, 62); c.clip();
  if (st.k === 'off') { c.fillStyle = '#05060A'; c.fillRect(0, 0, PHW, PHH); c.restore(); return; }
  const e = st.enter ?? 1;
  if (e < 1) {
    // an app opening: its own background, then the content grows from 90 % and rises into place
    if (st.k === 'home' || st.k === 'dialog') wallpaper(c);
    else { c.fillStyle = st.k === 'chat' ? '#EEF1F6' : st.k === 'files' ? '#FFFFFF' : st.k === 'video' ? '#231C4A' : '#F4F6FA'; c.fillRect(0, 0, PHW, PHH); }
    const k = ease.outCubic(clamp(e));
    c.translate(PHW / 2, PHH / 2 + 70 * (1 - k)); c.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k); c.translate(-PHW / 2, -PHH / 2);
    c.globalAlpha = clamp(e * 2.5);
  }
  if (st.k === 'home') {
    wallpaper(c);
    statusBar(c, false);
    // the clock makes way for a notification, so no digit ever peeks out from under it
    const clock = 1 - clamp((st.note ?? 0) * 2);
    if (clock > 0) { c.save(); c.globalAlpha *= clock; tx(c, '10:24', 270, 250, 150, B, '#FFFFFF', 'center', -3); c.restore(); }
    tx(c, 'Wednesday', 270, 310, 36, R, 'rgba(255,255,255,0.85)', 'center');
    APPS.forEach(([k, name], i) => {
      const col = i % 4, row = Math.floor(i / 4);
      const x = 40 + col * 122, y = 560 + row * 170;
      const press = i === 0 && st.tap !== undefined ? clamp(1 - Math.abs(st.tap - 0.5) * 2) : 0;
      c.save(); c.translate(x + 46, y + 46); c.scale(1 - 0.14 * press, 1 - 0.14 * press); c.translate(-(x + 46), -(y + 46));
      icon(c, k, x, y, 92); c.restore();
      tx(c, name, x + 46, y + 128, 24, R, '#FFFFFF', 'center');
    });
    if (st.badge) { c.fillStyle = RED; c.beginPath(); c.arc(40 + 86, 566, 22, 0, TAU); c.fill(); tx(c, String(st.badge), 126, 575, 28, B, '#FFFFFF', 'center'); }
    fr(c, 30, 930, 480, 140, 44, 'rgba(255,255,255,0.16)');
    (['mail', 'globe', 'video', 'chat'] as Icon[]).forEach((k, i) => icon(c, k, 62 + i * 112, 954, 92));
    navBar(c, false);
    if (st.note !== undefined) banner(c, st.note);
  } else if (st.k === 'chat') {
    c.fillStyle = '#EEF1F6'; c.fillRect(0, 0, PHW, PHH);
    statusBar(c, true);
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 74, PHW, 108);
    c.fillStyle = TANG; c.beginPath(); c.arc(78, 128, 36, 0, TAU); c.fill(); tx(c, 'S', 78, 142, 40, B, '#FFFFFF', 'center');
    tx(c, 'Sam', 134, 145, 48, X, INK);
    bubble(c, MSG_IN, 24, 240, false, 1);
    if (st.sent > 0) bubble(c, MSG_OUT, 516, 390, true, st.sent);
    if (st.reply && st.reply > 0) bubble(c, 'See you!', 24, 540, false, st.reply);
    // input field
    fr(c, 20, 960, 410, 112, 56, '#FFFFFF');
    const shown = st.sent > 0 ? '' : MSG_OUT.slice(0, st.typed);
    if (shown) tx(c, shown, 52, 1034, 52, B, INK);
    else tx(c, 'Message', 52, 1032, 46, R, ASH);
    if (st.typed > 0 && st.sent <= 0 && Math.floor(t * 3) % 2 === 0) { c.fillStyle = COBALT; c.fillRect(56 + measure(shown, B, 52), 988, 5, 56); }
    c.fillStyle = COBALT; c.beginPath(); c.arc(478, 1016, 50, 0, TAU); c.fill();
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(458, 992); c.lineTo(508, 1016); c.lineTo(458, 1040); c.lineTo(468, 1016); c.closePath(); c.fill();
    navBar(c, true);
  } else if (st.k === 'files') {
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, PHW, PHH);
    statusBar(c, true);
    tx(c, 'Download', 36, 160, 56, X, INK);
    const rows: [string, string][] = [['report.pdf', '#E5372F'], ['notes.txt', '#8A93A3'], ['song.mp3', '#E5375F']];
    const a = clamp(st.appear);
    const shift = ease.outCubic(a) * 150;
    if (a > 0) {
      const k = ease.outBack(a);
      c.save(); c.translate(270, 290); c.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); c.translate(-270, -290); c.globalAlpha = clamp(a * 2);
      fr(c, 24, 220, 492, 138, 26, '#E8F0FF');
      const g = c.createLinearGradient(0, 236, 0, 342); g.addColorStop(0, '#8FD3FF'); g.addColorStop(1, '#2F7BD8');
      fr(c, 44, 236, 106, 106, 18, '#000'); rr(c, 44, 236, 106, 106, 18); c.fillStyle = g; c.fill();
      c.fillStyle = '#2E9E6B'; c.beginPath(); c.moveTo(48, 342); c.lineTo(92, 286); c.lineTo(122, 342); c.closePath(); c.fill();
      c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(122, 266, 14, 0, TAU); c.fill();
      tx(c, 'holiday.jpg', 172, 284, 40, X, INK); tx(c, 'Just now', 172, 330, 30, B, COBALT);
      c.restore();
    }
    rows.forEach(([n, col], i) => {
      const y = 228 + shift + i * 130;
      fr(c, 44, y + 8, 96, 96, 18, col); tx(c, n.split('.')[1]!.toUpperCase(), 92, y + 66, 26, B, '#FFFFFF', 'center');
      tx(c, n, 172, y + 70, 38, B, INK);
    });
    navBar(c, true);
  } else if (st.k === 'about') {
    c.fillStyle = '#F4F6FA'; c.fillRect(0, 0, PHW, PHH);
    statusBar(c, true);
    tx(c, 'About phone', 36, 160, 54, X, INK);
    ['Device name', 'Android version', 'Model', 'Build number'].forEach((k, i) => {
      const y = 220 + i * 140, hl = k === 'Build number';
      fr(c, 24, y, 492, 120, 26, '#FFFFFF');
      if (hl) { rr(c, 24, y, 492, 120, 26); c.strokeStyle = COBALT; c.lineWidth = 5; c.stroke(); if (st.press > 0) { c.globalAlpha = st.press * 0.25; fr(c, 24, y, 492, 120, 26, COBALT); c.globalAlpha = 1; } }
      // the values stay blank bars: an illustration must not invent a device
      tx(c, k, 52, y + 52, 34, B, INK); fr(c, 52, y + 74, 150 + 40 * (i % 3), 20, 10, '#D5DAE3');
    });
    // tap counter, a touch ripple per tap and the toast
    if (st.taps > 0 && st.done <= 0) {
      const rip = clamp(1 - st.press);
      if (st.press > 0) { c.strokeStyle = `rgba(31,107,255,${1 - rip})`; c.lineWidth = 7; c.beginPath(); c.arc(400, 700, 12 + 60 * ease.outCubic(rip), 0, TAU); c.stroke(); c.fillStyle = `rgba(31,107,255,${0.45 * (1 - rip)})`; c.beginPath(); c.arc(400, 700, 26, 0, TAU); c.fill(); }
      c.fillStyle = COBALT; c.beginPath(); c.arc(270, 850, 66, 0, TAU); c.fill();
      tx(c, `${st.taps}`, 270, 876, 74, X, '#FFFFFF', 'center');
      tx(c, 'of 7 taps', 270, 966, 38, B, COBALT, 'center');
    }
    if (st.done > 0) {
      const k = ease.outBack(clamp(st.done));
      c.save(); c.translate(270, 900); c.scale(k, k); c.translate(-270, -900);
      fr(c, 20, 850, 500, 100, 50, INK); tx(c, 'You are now a developer!', 270, 912, 35, X, '#FFFFFF', 'center');
      c.restore();
    }
    navBar(c, true);
  } else if (st.k === 'dev') {
    c.fillStyle = '#F4F6FA'; c.fillRect(0, 0, PHW, PHH);
    statusBar(c, true);
    tx(c, 'Developer options', 36, 160, 48, X, INK);
    const row = (y: number, name: string, sub: string, on: number, hl: boolean) => {
      fr(c, 24, y, 492, 140, 26, '#FFFFFF');
      if (hl) { rr(c, 24, y, 492, 140, 26); c.strokeStyle = COBALT; c.lineWidth = 5; c.stroke(); }
      const [s1, s2] = sub.split('\n');
      tx(c, name, 52, y + (s2 ? 50 : 58), 30, B, INK); tx(c, s1!, 52, y + (s2 ? 88 : 104), 24, R, ASH); if (s2) tx(c, s2, 52, y + 118, 24, R, ASH);
      const k = clamp(on);
      fr(c, 394, y + 46, 96, 50, 25, k > 0.5 ? COBALT : '#C9CFD9');
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(lerp(419, 465, ease.inOutQuad(k)), y + 71, 20, 0, TAU); c.fill();
    };
    row(220, 'Use developer options', 'On', 1, false);
    row(384, 'Stay awake', 'Screen will never sleep\nwhile charging', 0, false);
    row(548, 'USB debugging', 'Debug mode when USB\nis connected', st.on, true);
    row(712, 'Show taps', 'Show visual feedback\nfor taps', 0, false);
    if (st.press > 0) { c.globalAlpha = st.press; c.strokeStyle = TANG; c.lineWidth = 8; c.beginPath(); c.arc(442, 619, 36 + 24 * (1 - st.press), 0, TAU); c.stroke(); c.globalAlpha = 1; }
    navBar(c, true);
  } else if (st.k === 'dialog') {
    // the prompt comes up over whatever is on screen
    if (st.under === 'dev') drawPhone(c, { k: 'dev', on: 1, press: 0 }, t);
    else { wallpaper(c); statusBar(c, false); }
    c.fillStyle = `rgba(6,8,16,${0.62 * clamp(st.a)})`; c.fillRect(0, 0, PHW, PHH);
    const k = ease.outBack(clamp(st.a));
    c.save(); c.translate(270, 585); c.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); c.translate(-270, -585); c.globalAlpha = clamp(st.a * 2);
    fr(c, 16, 246, 508, 678, 46, '#FFFFFF');
    tx(c, 'Allow USB', 270, 340, 58, X, INK, 'center');
    tx(c, 'debugging?', 270, 408, 58, X, INK, 'center');
    tx(c, "The computer's RSA key", 270, 482, 36, R, SLATE, 'center');
    tx(c, 'fingerprint is:', 270, 526, 36, R, SLATE, 'center');
    tx(c, '••:••:••:…:••', 270, 590, 40, MB, INK, 'center');
    rr(c, 52, 636, 40, 40, 9); c.strokeStyle = COBALT; c.lineWidth = 4; c.stroke();
    tx(c, 'Always allow from', 108, 662, 30, B, INK);
    tx(c, 'this computer', 108, 698, 30, B, INK);
    tx(c, 'Cancel', 140, 818, 44, B, ASH, 'center');
    const pr = clamp(st.press);
    fr(c, 250, 756, 246, 100, 50, pr > 0.5 ? '#0F4FD6' : COBALT);
    tx(c, 'Allow', 373, 822, 50, X, '#FFFFFF', 'center');
    if (st.press > 0 && st.press < 1) { c.strokeStyle = TANG; c.lineWidth = 9; c.globalAlpha = 1 - st.press; c.beginPath(); c.arc(373, 806, 50 + 80 * st.press, 0, TAU); c.stroke(); }
    c.restore();
    navBar(c, false);
  } else if (st.k === 'video') {
    videoScene(c, 0, 0, PHW, PHH, st.p);
  }
  c.restore();
}

/** A generic film frame (hills at dusk) with a play bar: what the virtual display's player shows. */
export function videoScene(c: C, x: number, y: number, w: number, h: number, p: number) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#231C4A'); g.addColorStop(0.55, '#D9624C'); g.addColorStop(1, '#F5B65A');
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.fillStyle = '#FFE9A8'; c.beginPath(); c.arc(x + w * (0.68 - 0.05 * p), y + h * (0.42 + 0.08 * p), h * 0.1, 0, TAU); c.fill();
  const hills: [number, number, string][] = [[0.66, 0.07, '#7A3B55'], [0.74, 0.09, '#4B2A4E'], [0.85, 0.07, '#241B36']];
  hills.forEach(([base, amp, col], i) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(x, y + h);
    for (let k = 0; k <= 24; k++) { const u = k / 24; c.lineTo(x + u * w, y + h * (base - amp * Math.sin(u * (5 + i * 2.3) + i * 1.7 + p * (0.8 + i * 0.6)))); }
    c.lineTo(x + w, y + h); c.closePath(); c.fill();
  });
  c.restore();
}

// ------------------------------------------------------------------ monitor
export interface Win { x: number; y: number; w: number; h: number }
export interface DesktopState {
  /** the scrcpy window: scale-in 0..1; null = not open. With `camera` the 3D world covers the content with the camera view. */
  mirror?: { a: number; win: Win; title?: string; camera?: boolean; flash?: number };
  /** the second (virtual-display) window */
  vd?: { a: number; p: number };
  term?: { a: number; lines: { s: string; n: number; col?: string; log?: boolean }[]; x?: number; y?: number };
  /** pointer position (screen px of the monitor) and click progress */
  cursor?: { x: number; y: number; press?: number };
  /** a file dragged with the pointer */
  drag?: { x: number; y: number; a: number };
  /** icons on the desktop: 0..1 pop-in */
  holiday?: number;
  mp4?: number;
  browser?: { a: number; scroll: number; hl: number; url?: number };
  fake?: { a: number; strike: number };
  wifi?: number;
}

export const WIN_PHONE: Win = { x: 990, y: 70, w: 374, h: 810 };

function deskWallpaper(c: C) {
  const g = c.createLinearGradient(0, 0, MW, MH); g.addColorStop(0, '#0F2147'); g.addColorStop(0.6, '#1D4E89'); g.addColorStop(1, '#2C8C99');
  c.fillStyle = g; c.fillRect(0, 0, MW, MH);
  c.fillStyle = 'rgba(255,255,255,0.05)';
  c.beginPath(); c.arc(260, 980, 620, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,170,110,0.10)'; c.beginPath(); c.arc(1500, -80, 520, 0, TAU); c.fill();
  fr(c, 0, MH - 58, MW, 58, 0, 'rgba(8,12,26,0.72)');
  (['terminal', 'files', 'globe', 'notes'] as Icon[]).forEach((k, i) => icon(c, k, 620 + i * 62, MH - 50, 42));
  tx(c, '10:24', MW - 30, MH - 20, 24, B, '#FFFFFF', 'right');
}

/** Window chrome; content is drawn by the caller after it, clipped to (x, y + 46, w, h - 46). */
function chrome(c: C, x: number, y: number, w: number, h: number, title: string, dark = false) {
  shadow(c, x, y, w, h, 16, 30, 0.45, 14, '0,0,0'); fr(c, x, y, w, h, 16, dark ? '#171B26' : '#F1F3F7');
  fr(c, x, y, w, 46, 16, dark ? '#242A38' : '#FFFFFF'); c.fillStyle = dark ? '#242A38' : '#FFFFFF'; c.fillRect(x, y + 30, w, 16);
  tx(c, title, x + 18, y + 32, 22, B, dark ? '#C9D1E0' : INK);
  const cx = x + w - 26; c.strokeStyle = dark ? '#8A93A3' : SLATE; c.lineWidth = 3;
  c.beginPath(); c.moveTo(cx - 8, y + 15); c.lineTo(cx + 8, y + 31); c.moveTo(cx + 8, y + 15); c.lineTo(cx - 8, y + 31); c.stroke();
  c.strokeRect(cx - 50, y + 15, 15, 15);
  c.beginPath(); c.moveTo(cx - 94, y + 23); c.lineTo(cx - 78, y + 23); c.stroke();
}
function popAt(c: C, cx: number, cy: number, a: number, fn: () => void) {
  if (a <= 0) return;
  const k = 0.86 + 0.14 * ease.outBack(clamp(a));
  c.save(); c.globalAlpha *= clamp(a * 2.2); c.translate(cx, cy); c.scale(k, k); c.translate(-cx, -cy); fn(); c.restore();
}

export function drawDesktop(c: C, st: DesktopState, phone: HTMLCanvasElement, t: number) {
  c.save();
  c.globalAlpha = 1;
  deskWallpaper(c);
  // desktop icons
  const deskIcon = (x: number, y: number, label: string, a: number, kind: 'jpg' | 'mp4') => popAt(c, x + 50, y + 50, a, () => {
    fr(c, x, y, 100, 100, 18, '#FFFFFF');
    if (kind === 'jpg') { const g = c.createLinearGradient(0, y, 0, y + 100); g.addColorStop(0, '#8FD3FF'); g.addColorStop(1, '#2F7BD8'); rr(c, x + 8, y + 8, 84, 84, 12); c.fillStyle = g; c.fill(); c.fillStyle = '#2E9E6B'; c.beginPath(); c.moveTo(x + 10, y + 92); c.lineTo(x + 46, y + 46); c.lineTo(x + 70, y + 92); c.closePath(); c.fill(); c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(x + 70, y + 30, 11, 0, TAU); c.fill(); }
    else { rr(c, x + 8, y + 8, 84, 84, 12); c.fillStyle = INK; c.fill(); c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(x + 38, y + 30); c.lineTo(x + 70, y + 50); c.lineTo(x + 38, y + 70); c.closePath(); c.fill(); }
    tx(c, label, x + 50, y + 134, 24, B, '#FFFFFF', 'center');
  });
  if (st.holiday !== undefined) deskIcon(70, 70, 'holiday.jpg', st.holiday, 'jpg');
  if (st.mp4 !== undefined) deskIcon(70, 250, 'file.mp4', st.mp4, 'mp4');

  if (st.browser && st.browser.a > 0) popAt(c, 800, 450, st.browser.a, () => browserWin(c, st.browser!));
  if (st.fake && st.fake.a > 0) popAt(c, 1180, 620, st.fake.a, () => fakeWin(c, st.fake!));

  if (st.term && st.term.a > 0) {
    const x = st.term.x ?? 90, y = st.term.y ?? 440, w = 860, h = 330;
    popAt(c, x + w / 2, y + h / 2, st.term.a, () => {
      chrome(c, x, y, w, h, 'Terminal', true);
      st.term!.lines.forEach((l, i) => {
        const yy = y + 104 + i * 58;
        const x0 = l.log ? x + 28 : x + 64;
        if (!l.log) tx(c, '$', x + 28, yy, 30, MB, MINT);
        const s = l.s.slice(0, l.n);
        tx(c, s, x0, yy, l.log ? 26 : 30, M, l.col ?? '#E8ECF5');
        if (!l.log && (l.n < l.s.length || (i === st.term!.lines.length - 1 && Math.floor(t * 2.6) % 2 === 0))) { c.fillStyle = TANG; c.fillRect(x0 + 2 + measure(s, M, 30), yy - 25, 14, 32); }
      });
    });
  }

  if (st.vd && st.vd.a > 0) {
    const x = 110, y = 92, w = 780, h = 486;
    popAt(c, x + w / 2, y + h / 2, st.vd.a, () => {
      chrome(c, x, y, w, h, 'scrcpy (new display)', true);
      videoScene(c, x, y + 46, w, h - 46, st.vd!.p);
      fr(c, x + 24, y + h - 56, w - 48, 34, 17, 'rgba(10,8,24,0.55)');
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(x + 44, y + h - 48); c.lineTo(x + 58, y + h - 39); c.lineTo(x + 44, y + h - 30); c.closePath(); c.fill();
      fr(c, x + 76, y + h - 42, w - 150, 6, 3, 'rgba(255,255,255,0.35)');
      fr(c, x + 76, y + h - 42, (w - 150) * (0.2 + 0.5 * st.vd!.p), 6, 3, TANG);
    });
  }

  if (st.mirror && st.mirror.a > 0) {
    const m = st.mirror, { x, y, w, h } = m.win;
    popAt(c, x + w / 2, y + h / 2, m.a, () => {
      chrome(c, x, y, w, h, m.title ?? 'My phone', true);
      c.save(); rr(c, x + 8, y + 52, w - 16, h - 60, 8); c.clip();
      if (m.camera) { c.fillStyle = '#000000'; c.fillRect(x + 8, y + 52, w - 16, h - 60); }
      else c.drawImage(phone, x + 8, y + 52, w - 16, h - 60);
      if (m.flash) { c.fillStyle = `rgba(255,255,255,${m.flash})`; c.fillRect(x + 8, y + 52, w - 16, h - 60); }
      c.restore();
    });
  }

  if (st.wifi !== undefined && st.wifi > 0) {
    c.save(); c.globalAlpha = st.wifi; c.translate(690, 250);
    c.strokeStyle = '#FFFFFF'; c.lineCap = 'round'; c.lineWidth = 16;
    for (let i = 0; i < 3; i++) { const on = clamp((t * 2.4) % 3 - i + 0.6); c.globalAlpha = st.wifi * (0.25 + 0.75 * on); c.beginPath(); c.arc(0, 40, 36 + i * 36, -Math.PI * 0.75, -Math.PI * 0.25); c.stroke(); }
    c.globalAlpha = st.wifi; c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(0, 40, 14, 0, TAU); c.fill(); c.restore();
  }

  if (st.drag && st.drag.a > 0) {
    c.save(); c.globalAlpha = st.drag.a; const { x, y } = st.drag;
    shadow(c, x - 40, y - 30, 110, 110, 18, 24, 0.4, 10, '0,0,0');
    fr(c, x - 40, y - 30, 110, 110, 18, '#FFFFFF');
    const g = c.createLinearGradient(0, y - 22, 0, y + 72); g.addColorStop(0, '#8FD3FF'); g.addColorStop(1, '#2F7BD8'); rr(c, x - 31, y - 21, 92, 92, 12); c.fillStyle = g; c.fill();
    c.fillStyle = '#2E9E6B'; c.beginPath(); c.moveTo(x - 29, y + 70); c.lineTo(x + 14, y + 16); c.lineTo(x + 40, y + 70); c.closePath(); c.fill();
    c.restore();
  }
  if (st.cursor) pointer(c, st.cursor.x, st.cursor.y, 1.15, st.cursor.press ?? 0);
  c.restore();
}

export function pointer(c: C, x: number, y: number, s: number, press: number) {
  if (press > 0 && press < 1) { c.strokeStyle = `rgba(255,255,255,${1 - press})`; c.lineWidth = 6; c.beginPath(); c.arc(x, y, 14 + 50 * press, 0, TAU); c.stroke(); }
  const k = s * (1 - 0.14 * Math.sin(Math.PI * clamp(press)));
  c.save(); c.translate(x, y); c.scale(k, k);
  c.fillStyle = '#FFFFFF'; c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 52); c.lineTo(13, 40); c.lineTo(23, 61); c.lineTo(32, 57); c.lineTo(22, 36); c.lineTo(40, 36); c.closePath();
  c.fill(); c.stroke(); c.restore();
}

/** A browser on the official repository page: text and shapes only (no logos). */
function browserWin(c: C, b: NonNullable<DesktopState['browser']>) {
  const x = 190, y = 60, w = 1220, h = 780;
  chrome(c, x, y, w, h, 'scrcpy on GitHub', false);
  fr(c, x + 24, y + 60, w - 48, 54, 27, '#FFFFFF');
  tx(c, 'github.com/Genymobile/scrcpy', x + 60, y + 97, 30, MB, INK);
  if (b.url && b.url > 0) fr(c, x + 60, y + 105, measure('github.com/Genymobile/scrcpy', MB, 30) * b.url, 6, 3, MINT);
  c.save(); c.beginPath(); c.rect(x, y + 126, w, h - 126); c.clip();
  const sy = y + 126 - b.scroll;
  tx(c, 'Genymobile / scrcpy', x + 40, sy + 66, 46, X, INK);
  tx(c, 'Display and control your Android device', x + 40, sy + 118, 30, R, SLATE);
  const chip = (cx: number, s: string, col: string) => { const cw = measure(s, B, 30) + 44; fr(c, cx, sy + 146, cw, 58, 29, col); tx(c, s, cx + 22, sy + 185, 30, B, '#FFFFFF'); return cx + cw + 18; };
  let cx = chip(x + 40, '★ 158.9k stars', INK); cx = chip(cx, 'Apache-2.0', MINT); chip(cx, 'v5.2 · Dec 22, 2026', COBALT);
  // the README's warning box, quoted
  fr(c, x + 40, sy + 222, w - 80, 150, 20, '#FFF3E0');
  fr(c, x + 40, sy + 222, 12, 150, 6, TANG);
  tx(c, 'Warning', x + 80, sy + 266, 30, X, '#B4530B');
  tx(c, 'This GitHub repo is the only official source for the project.', x + 80, sy + 310, 32, B, INK);
  tx(c, 'Do not download releases from random websites, even if their name contains “scrcpy”.', x + 80, sy + 352, 28, R, INK);
  if (b.hl > 0) { rr(c, x + 34, sy + 216, w - 68, 162, 22); c.strokeStyle = TANG; c.lineWidth = 8; c.globalAlpha = b.hl; c.stroke(); c.globalAlpha = 1; }
  fr(c, x + 40, sy + 390, w - 80, 256, 20, '#FFFFFF');
  tx(c, 'Get the app', x + 80, sy + 434, 34, X, INK);
  ['Linux', 'Windows', 'macOS'].forEach((s, i) => { fr(c, x + 80 + i * 250, sy + 450, 220, 62, 14, [TANG, COBALT, MINT][i]!); tx(c, s, x + 190 + i * 250, sy + 492, 30, B, '#FFFFFF', 'center'); });
  tx(c, 'winget install --exact Genymobile.scrcpy', x + 80, sy + 560, 28, M, SLATE);
  tx(c, 'brew install scrcpy && brew install --cask android-platform-tools', x + 80, sy + 602, 28, M, SLATE);
  c.restore();
}
function fakeWin(c: C, f: NonNullable<DesktopState['fake']>) {
  const x = 930, y = 500, w = 560, h = 300;
  chrome(c, x, y, w, h, 'totally-scrcpy-downloads.example', false);
  tx(c, 'FREE scrcpy PRO!!!', x + w / 2, y + 130, 46, X, '#B12ADB', 'center');
  fr(c, x + 110, y + 166, 340, 84, 16, '#2BB84A'); tx(c, 'DOWNLOAD NOW', x + w / 2, y + 222, 36, X, '#FFFFFF', 'center');
  if (f.strike > 0) {
    c.save(); c.strokeStyle = RED; c.lineWidth = 22; c.lineCap = 'round';
    const k = clamp(f.strike);
    c.beginPath(); c.moveTo(x + 60, y + 70); c.lineTo(lerp(x + 60, x + w - 60, clamp(k * 2)), lerp(y + 70, y + h - 20, clamp(k * 2))); c.stroke();
    if (k > 0.5) { c.beginPath(); c.moveTo(x + w - 60, y + 70); c.lineTo(lerp(x + w - 60, x + 60, clamp(k * 2 - 1)), lerp(y + 70, y + h - 20, clamp(k * 2 - 1))); c.stroke(); }
    c.restore();
  }
}
