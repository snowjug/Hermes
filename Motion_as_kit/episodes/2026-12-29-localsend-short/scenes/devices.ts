// Devices and the recreated LocalSend screens (from the app's source: send_tab.dart, device_list_tile.dart, receive_page.dart,
// progress_page.dart, en.json; teal #008080 is its default accent). Every screen drawn here is a recreation: the cards that show
// them carry an ILLUSTRATION tag. Nothing here keeps state between frames.
import { F, font, measure } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';

type C = CanvasRenderingContext2D;
export const TEAL = '#008080';
export const NAVY = '#14213D';
const APP = '#FFFFFF', TILE = '#EAF3F3', GREY = '#6B7280', BADGE = '#CFE6E5', ERR = '#C3362B';
const M = F.archivo(100, 500), B = F.archivo(100, 700), H = F.archivo(100, 900);

export const rr = (c: C, x: number, y: number, w: number, h: number, r: number | number[]) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
export function text(c: C, s: string, x: number, y: number, size: number, col: string, o: { fam?: string; align?: CanvasTextAlign; a?: number } = {}) {
  c.save(); c.font = font(o.fam ?? M, size); c.fillStyle = col; c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic';
  if (o.a !== undefined) c.globalAlpha *= clamp(o.a);
  c.fillText(s, x, y); c.restore();
}

/** LocalSend's logo, redrawn from app/assets/img/logo-512.png: a disc inside a ring of eight dashes. r = outer radius; `rot` turns the ring. */
export function lsLogo(c: C, x: number, y: number, r: number, col = TEAL, rot = 0) {
  c.save(); c.translate(x, y); c.fillStyle = col;
  c.beginPath(); c.arc(0, 0, r * 0.54, 0, TAU); c.fill();
  const ro = r, ri = r * 0.845;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + rot, half = 0.285, inner = 0.205;
    c.beginPath();
    c.arc(0, 0, ro, a - half, a + half);
    c.quadraticCurveTo(Math.cos(a + half) * ri * 0.99, Math.sin(a + half) * ri * 0.99, Math.cos(a + inner) * ri, Math.sin(a + inner) * ri);
    c.arc(0, 0, ri, a + inner, a - inner, true);
    c.quadraticCurveTo(Math.cos(a - half) * ri * 0.99, Math.sin(a - half) * ri * 0.99, Math.cos(a - half) * ro, Math.sin(a - half) * ro);
    c.closePath(); c.fill();
  }
  c.restore();
}

export function phoneIcon(c: C, x: number, y: number, h: number, col: string, lw = 4) {
  const w = h * 0.56;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; rr(c, x - w / 2, y - h / 2, w, h, w * 0.18); c.stroke();
  c.beginPath(); c.moveTo(x - w * 0.16, y + h / 2 - lw * 2.2); c.lineTo(x + w * 0.16, y + h / 2 - lw * 2.2); c.stroke(); c.restore();
}
export function monitorIcon(c: C, x: number, y: number, w: number, col: string, lw = 4) {
  const h = w * 0.66;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; rr(c, x - w / 2, y - h / 2 - w * 0.08, w, h, w * 0.08); c.stroke();
  c.beginPath(); c.moveTo(x, y + h / 2 - w * 0.08); c.lineTo(x, y + h / 2 + w * 0.08); c.moveTo(x - w * 0.22, y + h / 2 + w * 0.09); c.lineTo(x + w * 0.22, y + h / 2 + w * 0.09); c.stroke(); c.restore();
}

/** A photo thumbnail, cover-fitted into a rounded box; `zoom` > 1 pushes into the picture, `focus` picks the vertical crop. */
export function thumb(c: C, tex: HTMLCanvasElement, x: number, y: number, w: number, h: number, r = 10, zoom = 1, focus = 0.5) {
  c.save(); rr(c, x, y, w, h, r); c.clip();
  const k = Math.max(w / tex.width, h / tex.height) * zoom, tw = tex.width * k, th = tex.height * k;
  c.drawImage(tex, x + (w - tw) / 2, y + (h - th) * focus, tw, th);
  c.restore();
}

/** A soft drop shadow for a rounded box: blurred once off screen, then stamped (no live blur under the clips). */
const soft = new Map<string, HTMLCanvasElement>();
export function softShadow(c: C, x: number, y: number, w: number, h: number, r: number, blur = 16, alpha = 0.26, dy = 12) {
  const qw = Math.round(w / 16) * 16, qh = Math.round(h / 16) * 16, pad = blur * 3, key = `${qw}x${qh}r${Math.round(r)}b${blur}a${alpha}`;
  let cv = soft.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = qw + 2 * pad; cv.height = qh + 2 * pad;
    const k = cv.getContext('2d')!;
    k.filter = `blur(${blur}px)`; k.fillStyle = `rgba(30,20,10,${alpha})`; rr(k, pad, pad, qw, qh, r); k.fill();
    soft.set(key, cv);
  }
  c.drawImage(cv, x - pad, y - pad + dy, w + 2 * pad, h + 2 * pad);
}

/** A phone centred at (x, y), h tall; `screen` draws in screen-local coordinates (0,0 = top left). */
export function phone(c: C, x: number, y: number, h: number, screen?: (w: number, h: number) => void, o: { notch?: 'island' | 'dot'; body?: string } = {}) {
  const w = h * 0.5, b = h * 0.022, r = w * 0.16;
  c.save(); c.translate(x - w / 2, y - h / 2);
  softShadow(c, 0, 0, w, h, r, 14, 0.34, 16);
  c.fillStyle = o.body ?? '#1B1F2A'; rr(c, 0, 0, w, h, r); c.fill();
  c.strokeStyle = '#4B5366'; c.lineWidth = 2; rr(c, 1, 1, w - 2, h - 2, r); c.stroke();
  const sw = w - 2 * b, sh = h - 2 * b;
  c.save(); c.translate(b, b); rr(c, 0, 0, sw, sh, r - b); c.clip(); c.fillStyle = APP; c.fillRect(0, 0, sw, sh); screen?.(sw, sh); c.restore();
  c.fillStyle = '#0B0D12';
  if ((o.notch ?? 'island') === 'island') { rr(c, w / 2 - w * 0.14, b + h * 0.014, w * 0.28, h * 0.028, h * 0.014); c.fill(); }
  else { c.beginPath(); c.arc(w / 2, b + h * 0.028, h * 0.012, 0, TAU); c.fill(); }
  c.restore();
}

/** A laptop whose lid is w wide, centred at (x, y); `screen` draws in screen-local coordinates. */
export function laptop(c: C, x: number, y: number, w: number, screen?: (w: number, h: number) => void, o: { body?: string } = {}) {
  const h = w * 0.64, b = w * 0.028;
  c.save(); c.translate(x - w / 2, y - h / 2);
  c.save(); c.translate(w / 2, h + w * 0.05); c.scale(1, 0.085); // one soft pool under the base
  const g = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.64); g.addColorStop(0, 'rgba(20,20,50,0.34)'); g.addColorStop(0.7, 'rgba(20,20,50,0.14)'); g.addColorStop(1, 'rgba(20,20,50,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, w * 0.64, 0, TAU); c.fill(); c.restore();
  c.fillStyle = o.body ?? '#2A2F3D'; rr(c, 0, 0, w, h, w * 0.035); c.fill();
  const sw = w - 2 * b, sh = h - 2 * b;
  c.save(); c.translate(b, b); rr(c, 0, 0, sw, sh, w * 0.012); c.clip(); c.fillStyle = '#3566C9'; c.fillRect(0, 0, sw, sh); screen?.(sw, sh); c.restore();
  c.fillStyle = '#C9CED8';
  c.beginPath(); c.moveTo(-w * 0.07, h); c.lineTo(w * 1.07, h); c.lineTo(w * 1.02, h + w * 0.045); c.lineTo(-w * 0.02, h + w * 0.045); c.closePath(); c.fill();
  c.fillStyle = '#A9AFBB'; rr(c, w * 0.42, h, w * 0.16, w * 0.014, w * 0.007); c.fill();
  c.restore();
}

/** A generic desktop: soft abstract wallpaper and a plain taskbar (no vendor artwork). */
export function desktop(c: C, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#9CC3F5'); g.addColorStop(1, '#2F5FB8');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,0.16)';
  for (const [cx, cy, r] of [[w * 0.72, h * 0.72, h * 0.55], [w * 0.55, h * 0.86, h * 0.42], [w * 0.86, h * 0.5, h * 0.3]] as const) { c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill(); }
  const th = h * 0.09;
  c.fillStyle = 'rgba(240,244,252,0.9)'; c.fillRect(0, h - th, w, th);
  for (let i = 0; i < 5; i++) { c.fillStyle = i === 0 ? '#1F6FD1' : i === 4 ? TEAL : '#8A93A8'; rr(c, w * 0.34 + i * th * 0.95, h - th * 0.78, th * 0.56, th * 0.56, th * 0.12); c.fill(); }
}

/** A plain amber folder, w wide, top left at (x, y). */
function folderIcon(c: C, x: number, y: number, w: number) {
  c.fillStyle = '#E3A93B'; rr(c, x, y + w * 0.12, w, w * 0.62, 4); c.fill(); rr(c, x, y, w * 0.47, w * 0.24, 3); c.fill();
}

/** An app window on a desktop. */
export function appWindow(c: C, x: number, y: number, w: number, h: number, title: string, body: (w: number, h: number) => void) {
  const bar = 38;
  c.save(); c.translate(x, y);
  softShadow(c, 0, 0, w, h, 12, 10, 0.34, 8);
  c.fillStyle = '#F6F8FB'; rr(c, 0, 0, w, h, 12); c.fill();
  if (title === 'Downloads') folderIcon(c, 11, bar / 2 - 8, 22); // a file window, not the app's
  else lsLogo(c, 22, bar / 2, 9);
  text(c, title, 40, bar / 2 + 7, 20, NAVY, { fam: M });
  c.strokeStyle = GREY; c.lineWidth = 2;
  c.beginPath(); c.moveTo(w - 92, bar / 2); c.lineTo(w - 78, bar / 2); c.stroke();
  c.strokeRect(w - 62, bar / 2 - 6, 12, 12);
  c.beginPath(); c.moveTo(w - 30, bar / 2 - 6); c.lineTo(w - 18, bar / 2 + 6); c.moveTo(w - 18, bar / 2 - 6); c.lineTo(w - 30, bar / 2 + 6); c.stroke();
  c.save(); c.translate(0, bar); rr(c, 0, 0, w, h - bar, [0, 0, 12, 12]); c.clip(); c.fillStyle = APP; c.fillRect(0, 0, w, h - bar); body(w, h - bar); c.restore();
  c.restore();
}

function button(c: C, x: number, y: number, w: number, h: number, label: string, fill: string, col: string, size: number, press = 0) {
  c.save(); c.translate(x + w / 2, y + h / 2); c.scale(1 - 0.07 * press, 1 - 0.07 * press);
  c.fillStyle = fill; rr(c, -w / 2, -h / 2, w, h, h / 2); c.fill();
  text(c, label, 0, size * 0.36, size, col, { fam: B, align: 'center' });
  c.restore();
}

/** A finger tap at (x, y): a teal ring that spreads and a soft press dot. `k` 0..1. */
function finger(c: C, x: number, y: number, k: number) {
  c.strokeStyle = TEAL; c.lineWidth = 5; c.globalAlpha = 1 - k;
  c.beginPath(); c.arc(x, y, 14 + 40 * ease.outCubic(k), 0, TAU); c.stroke(); c.globalAlpha = 1;
  c.fillStyle = 'rgba(20,33,61,0.22)'; c.beginPath(); c.arc(x, y, 18 * (1 - 0.3 * Math.sin(Math.PI * clamp(k * 3))), 0, TAU); c.fill();
}

/**
 * The phone's Send tab (design width 260, so the phone's text reads at video size). `picked` 0..1: the photo joins the selection;
 * `tap` 0..1: a finger ring on the PC's tile; `press` 0..1: a finger ring on the Media tile.
 */
export function sendTab(c: C, w: number, h: number, tex: HTMLCanvasElement, picked: number, tap: number, press = 0, gone = false) {
  const s = w / 260;
  c.save(); c.scale(s, s);
  const H0 = h / s;
  text(c, '9:41', 20, 26, 14, NAVY, { fam: B });
  text(c, 'Selection', 14, 68, 25, NAVY, { fam: B });
  if (picked <= 0.02) {
    ['Media', 'Text', 'Paste'].forEach((label, i) => {
      const x = 14 + i * 80;
      c.fillStyle = TILE; rr(c, x, 82, 72, 82, 14); c.fill();
      c.strokeStyle = TEAL; c.lineWidth = 3;
      if (i === 0) { rr(c, x + 23, 96, 26, 22, 4); c.stroke(); c.beginPath(); c.moveTo(x + 26, 115); c.lineTo(x + 33, 106); c.lineTo(x + 38, 111); c.lineTo(x + 42, 107); c.lineTo(x + 47, 115); c.stroke(); }
      else if (i === 1) { c.beginPath(); c.moveTo(x + 25, 98); c.lineTo(x + 47, 98); c.moveTo(x + 36, 98); c.lineTo(x + 36, 120); c.stroke(); }
      else { rr(c, x + 27, 97, 18, 23, 3); c.stroke(); c.beginPath(); c.moveTo(x + 32, 97); c.lineTo(x + 40, 97); c.stroke(); }
      text(c, label, x + 36, 150, 17, NAVY, { align: 'center' });
    });
    if (press > 0 && press < 1) finger(c, 50, 123, press);
  } else {
    const k = ease.outBack(clamp(picked), 1.4);
    c.fillStyle = TILE; rr(c, 10, 80, 240, 100, 14); c.fill();
    text(c, 'Files: 1', 24, 108, 19, NAVY);
    if (!gone) { c.save(); c.translate(56, 144); c.scale(k, k); thumb(c, tex, -30, -27, 60, 54, 8); c.restore(); } // it has taken off
    button(c, 164, 128, 74, 38, '+ Add', TEAL, '#FFFFFF', 16);
  }
  text(c, 'Nearby devices', 14, 216, 23, NAVY, { fam: B });
  c.strokeStyle = GREY; c.lineWidth = 2.5;
  c.beginPath(); c.arc(200, 208, 9, 0.6, TAU - 0.3); c.stroke(); // search again
  c.beginPath(); c.moveTo(232, 215); c.bezierCurveTo(214, 204, 222, 194, 232, 203); c.bezierCurveTo(242, 194, 250, 204, 232, 215); c.stroke(); // favorites
  // the PC's tile
  const ty = 234;
  c.fillStyle = tap > 0.05 && tap < 0.8 ? '#D7EDEC' : TILE; rr(c, 10, ty, 240, 104, 16); c.fill();
  if (tap > 0 && tap < 1) finger(c, 44, ty + 54, tap); // on the icon, under it: no smudge behind a word
  monitorIcon(c, 44, ty + 54, 44, NAVY, 3.5);
  text(c, 'Nice Orange', 80, ty + 44, 26, NAVY, { fam: B });
  c.fillStyle = BADGE; rr(c, 80, ty + 60, 66, 28, 8); c.fill(); text(c, 'HTTPS', 113, ty + 80, 16, NAVY, { fam: B, align: 'center' });
  c.fillStyle = BADGE; rr(c, 152, ty + 60, 90, 28, 8); c.fill(); text(c, 'Windows', 197, ty + 80, 16, NAVY, { fam: B, align: 'center' });
  // bottom navigation
  const ny = H0 - 78;
  c.fillStyle = '#F0F5F5'; c.fillRect(0, ny, 260, 78);
  ['Receive', 'Send', 'Settings'].forEach((n, i) => {
    const x = 44 + i * 86;
    if (i === 1) { c.fillStyle = BADGE; rr(c, x - 28, ny + 10, 56, 32, 16); c.fill(); }
    c.strokeStyle = NAVY; c.fillStyle = NAVY; c.lineWidth = 2.5; c.lineCap = 'round';
    if (i === 0) { for (const r of [6, 12]) { c.beginPath(); c.arc(x, ny + 32, r, -Math.PI * 0.8, -Math.PI * 0.2); c.stroke(); } c.beginPath(); c.arc(x, ny + 32, 2.5, 0, TAU); c.fill(); }
    else if (i === 1) { c.beginPath(); c.moveTo(x - 10, ny + 35); c.lineTo(x + 11, ny + 26); c.lineTo(x - 10, ny + 17); c.lineTo(x - 5, ny + 26); c.closePath(); c.stroke(); }
    else { c.beginPath(); c.arc(x, ny + 26, 8, 0, TAU); c.stroke(); c.beginPath(); c.arc(x, ny + 26, 3, 0, TAU); c.fill(); }
    text(c, n, x, ny + 62, 15, NAVY, { align: 'center' });
  });
  c.restore();
}

/** The PC's incoming-request page (receive_page.dart). `press` 0..1 presses Accept. */
export function requestPage(c: C, w: number, h: number, press: number) {
  phoneIcon(c, w / 2, 52, 58, NAVY, 4.5);
  text(c, 'Cute Potato', w / 2, 134, 46, NAVY, { fam: B, align: 'center' });
  c.fillStyle = NAVY; rr(c, w / 2 - 44, 150, 88, 30, 9); c.fill(); text(c, 'iPhone', w / 2, 171, 18, '#FFFFFF', { fam: B, align: 'center' });
  text(c, 'wants to send you a file', w / 2, 228, 30, NAVY, { align: 'center' });
  button(c, w / 2 - 220, h - 82, 200, 56, 'Decline', ERR, '#FFFFFF', 24);
  button(c, w / 2 + 20, h - 82, 200, 56, 'Accept', TEAL, '#FFFFFF', 24, press);
}

/** The PC's progress page (progress_page.dart). `k` 0..1 is the transfer. */
export function progressPage(c: C, w: number, h: number, tex: HTMLCanvasElement, k: number) {
  text(c, 'Receiving files', 24, 46, 30, NAVY, { fam: B });
  text(c, 'Save to folder:', 24, 78, 19, GREY);
  text(c, 'C:/Users/you/Downloads', 24 + measure('Save to folder: ', M, 19), 78, 19, TEAL);
  thumb(c, tex, 24, 100, 64, 64, 10);
  text(c, 'IMG_2412.HEIC', 106, 124, 22, NAVY);
  if (k >= 1) text(c, 'Done', 106, 154, 20, TEAL, { fam: B });
  else { c.fillStyle = '#B8DCDB'; rr(c, 106, 140, w - 140, 12, 6); c.fill(); c.fillStyle = TEAL; rr(c, 106, 140, (w - 140) * clamp(k), 12, 6); c.fill(); }
  const y = h - 104;
  c.fillStyle = TILE; rr(c, 14, y, w - 28, 90, 14); c.fill();
  text(c, k >= 1 ? 'Finished' : 'Total progress (0:01)', 32, y + 34, 22, NAVY, { fam: B });
  c.fillStyle = '#B8DCDB'; rr(c, 32, y + 50, w - 64, 14, 7); c.fill(); c.fillStyle = TEAL; rr(c, 32, y + 50, (w - 64) * clamp(k), 14, 7); c.fill();
}

function fileIcon(c: C, x: number, y: number, ext: string, col: string) {
  c.fillStyle = '#FFFFFF'; rr(c, x, y, 88, 108, 8); c.fill(); c.strokeStyle = '#C7CDD8'; c.lineWidth = 2; c.stroke();
  c.fillStyle = col; rr(c, x + 14, y + 58, 60, 28, 6); c.fill(); text(c, ext, x + 44, y + 79, 17, '#FFFFFF', { fam: B, align: 'center' });
}

/** A Downloads folder; the sent photo drops into it as `k` goes 0..1. */
export function downloads(c: C, w: number, h: number, tex: HTMLCanvasElement, k: number) {
  c.fillStyle = '#F1F4F9'; c.fillRect(0, 0, w, 54);
  c.fillStyle = '#E3A93B'; rr(c, 20, 16, 34, 24, 4); c.fill(); rr(c, 20, 12, 16, 8, 3); c.fill();
  text(c, 'Downloads', 66, 36, 24, NAVY, { fam: B });
  fileIcon(c, 34, 80, 'PDF', '#C3362B'); text(c, 'ticket.pdf', 78, 216, 17, NAVY, { align: 'center' });
  fileIcon(c, 160, 80, 'ZIP', '#8A6D1F'); text(c, 'notes.zip', 204, 216, 17, NAVY, { align: 'center' });
  if (k > 0) {
    const d = ease.outBack(clamp(k), 1.6);
    c.save(); c.translate(346, 138); c.scale(d, d);
    c.fillStyle = BADGE; rr(c, -74, -70, 148, 172, 14); c.fill();
    thumb(c, tex, -56, -58, 112, 112, 8);
    text(c, 'IMG_2412.HEIC', 0, 86, 18, NAVY, { fam: B, align: 'center' });
    c.restore();
    if (k >= 0.7) { c.fillStyle = TEAL; c.beginPath(); c.arc(404, 74, 22, 0, TAU); c.fill(); c.strokeStyle = '#FFFFFF'; c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(394, 75); c.lineTo(401, 83); c.lineTo(415, 66); c.stroke(); }
  }
}

/** A mouse pointer at (x, y). */
export function pointer(c: C, x: number, y: number, s = 1, press = 0) {
  c.save(); c.translate(x, y); c.scale(s * (1 - 0.12 * press), s * (1 - 0.12 * press));
  c.fillStyle = '#FFFFFF'; c.strokeStyle = NAVY; c.lineWidth = 3; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 46); c.lineTo(11, 35); c.lineTo(20, 54); c.lineTo(28, 50); c.lineTo(20, 32); c.lineTo(35, 32); c.closePath(); c.fill(); c.stroke();
  c.restore();
}

/** A small desktop tower with a terminal on its screen (the Linux box). */
export function linuxBox(c: C, x: number, y: number, w: number) {
  c.save(); c.translate(x, y);
  softShadow(c, -w / 2, -w * 0.33, w, w * 0.62, 12, 12, 0.3, 12);
  c.fillStyle = '#2A2F3D'; rr(c, -w / 2, -w * 0.33, w, w * 0.62, 12); c.fill();
  c.fillStyle = '#0E1420'; rr(c, -w / 2 + 9, -w * 0.33 + 9, w - 18, w * 0.62 - 18, 6); c.fill();
  text(c, '>_', -w / 2 + 24, -w * 0.33 + 48, w * 0.19, '#7CE0A3', { fam: F.mono(600) });
  c.fillStyle = '#C9CED8'; rr(c, -w * 0.08, w * 0.29, w * 0.16, w * 0.1, 3); c.fill(); rr(c, -w * 0.22, w * 0.38, w * 0.44, w * 0.05, 3); c.fill();
  c.restore();
}

/** A drawn tick (the display faces have no check mark glyph), centred at (x, y), half-width r. */
export function tick(c: C, x: number, y: number, r: number, col: string, lw = 6) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - r, y); c.lineTo(x - r * 0.3, y + r * 0.66); c.lineTo(x + r, y - r * 0.7); c.stroke(); c.restore();
}

/** A drawn pair of scales for the licence row. */
export function scales(c: C, x: number, y: number, r: number, col: string) {
  c.save(); c.translate(x, y); c.strokeStyle = col; c.lineWidth = r * 0.14; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(0, -r); c.lineTo(0, r * 0.85); c.moveTo(-r * 0.6, r * 0.9); c.lineTo(r * 0.6, r * 0.9); c.moveTo(-r * 0.85, -r * 0.62); c.lineTo(r * 0.85, -r * 0.62); c.stroke();
  for (const d of [-1, 1]) {
    c.beginPath(); c.moveTo(d * r * 0.85, -r * 0.62); c.lineTo(d * r * 0.55, r * 0.05); c.moveTo(d * r * 0.85, -r * 0.62); c.lineTo(d * r * 1.15, r * 0.05); c.stroke();
    c.beginPath(); c.arc(d * r * 0.85, r * 0.05, r * 0.3, 0, Math.PI); c.stroke();
  }
  c.restore();
}
