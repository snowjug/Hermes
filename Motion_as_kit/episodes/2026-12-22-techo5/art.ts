// Drawn art for the TECHO5 video: three painted "family photos" for the free screen, invented sponsored cards for the stock screen
// (no real brands, films or products) and small icons. Everything is our own vector drawing.
import { font } from '@engine/type';
import { TAU, hash, lerp, clamp } from '@engine/util';

export type C = CanvasRenderingContext2D;
export const SANS = 'Archivo-1000-500';
export const BOLD = 'Archivo-1000-700';
export const BLACK = 'Archivo-1000-900';
export const WIDE = 'Archivo-1125-900';
export const NARROW = 'Archivo-750-700';

export function rr(c: C, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }
export function fill(c: C, col: string | CanvasGradient) { c.fillStyle = col; c.fill(); }
/** a soft drop shadow from a few translucent layers (canvas shadowBlur is far too slow in software rendering) */
export function softShadow(c: C, x: number, y: number, w: number, h: number, r: number, dy = 12, a = 0.12) {
  for (const [g, o] of [[18, 0.45], [11, 0.65], [5, 0.9]] as const) { rr(c, x - g, y - g + dy, w + 2 * g, h + 2 * g, r + g); c.fillStyle = `rgba(0,0,0,${a * o})`; c.fill(); }
}
export function text(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.letterSpacing = `${sp}px`; c.fillText(s, x, y); c.letterSpacing = '0px'; c.textAlign = 'left';
}
export function vgrad(c: C, y0: number, y1: number, stops: [number, string][]) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  for (const [o, col] of stops) g.addColorStop(o, col);
  return g;
}

/** A canvas of w x h logical px (drawn once, reused every frame). */
export function bake(w: number, h: number, draw: (c: C) => void, scale = 1) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  c.scale(scale, scale);
  draw(c);
  return cv;
}

function ridge(c: C, w: number, h: number, base: number, amp: number, seed: number, col: string) {
  c.beginPath(); c.moveTo(0, h);
  for (let i = 0; i <= 40; i++) {
    const x = (i / 40) * w;
    const y = base - amp * (0.55 * Math.abs(Math.sin(i * 0.21 + seed)) + 0.45 * hash(i, seed, 3)) - amp * 0.35 * Math.sin(i * 0.57 + seed * 2);
    c.lineTo(x, y);
  }
  c.lineTo(w, h); c.closePath(); c.fillStyle = col; c.fill();
}

/** Golden-hour mountains over a lake. */
export function photoLake(c: C, w: number, h: number) {
  c.fillStyle = vgrad(c, 0, h * 0.62, [[0, '#2B3A6B'], [0.45, '#8C5C8A'], [0.75, '#E58A5A'], [1, '#FFC27A']]); c.fillRect(0, 0, w, h);
  const sx = w * 0.68, sy = h * 0.47;
  const g = c.createRadialGradient(sx, sy, 0, sx, sy, h * 0.5);
  g.addColorStop(0, 'rgba(255,236,190,0.95)'); g.addColorStop(0.12, 'rgba(255,214,140,0.55)'); g.addColorStop(1, 'rgba(255,200,120,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#FFF1CF'; c.beginPath(); c.arc(sx, sy, h * 0.055, 0, TAU); c.fill();
  ridge(c, w, h * 0.66, h * 0.6, h * 0.26, 1.3, '#6B4A78');
  ridge(c, w, h * 0.66, h * 0.66, h * 0.16, 4.7, '#3F3158');
  c.fillStyle = vgrad(c, h * 0.66, h, [[0, '#C77A66'], [0.35, '#5C4470'], [1, '#1B1D38']]); c.fillRect(0, h * 0.66, w, h * 0.34);
  for (let i = 0; i < 70; i++) {
    const y = h * 0.67 + (h * 0.32) * hash(i, 9, 1);
    const x = sx + (hash(i, 9, 2) - 0.5) * w * (0.08 + 0.5 * (y - h * 0.66) / (h * 0.34));
    c.fillStyle = `rgba(255,214,150,${0.55 * (1 - (y - h * 0.66) / (h * 0.4))})`;
    c.fillRect(x, y, 10 + 40 * hash(i, 9, 3), 2.5);
  }
  for (let i = 0; i < 26; i++) {
    const x = w * (0.02 + 0.3 * hash(i, 11, 1)), y = h * (0.68 + 0.06 * hash(i, 11, 2)), s = h * (0.06 + 0.09 * hash(i, 11, 3));
    c.fillStyle = '#171A2E'; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.28, y); c.lineTo(x - s * 0.28, y); c.closePath(); c.fill();
  }
}

/** A sail on a calm sea at noon. */
export function photoSea(c: C, w: number, h: number) {
  c.fillStyle = vgrad(c, 0, h * 0.58, [[0, '#3C80CB'], [1, '#C4E3F4']]); c.fillRect(0, 0, w, h);
  for (const [cx, cy, s] of [[0.16, 0.2, 1], [0.5, 0.09, 0.7], [0.86, 0.26, 0.85]] as const) {
    for (let k = 0; k < 9; k++) {
      const x = w * cx + (k - 4) * 30 * s, y = h * cy + Math.sin(k * 2.1) * 9 * s + (k % 2) * 6, rad = (52 - 4 * Math.abs(k - 4)) * s;
      const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.6, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  c.fillStyle = vgrad(c, h * 0.56, h, [[0, '#2F78B7'], [1, '#0E3560']]); c.fillRect(0, h * 0.56, w, h * 0.44);
  for (let i = 0; i < 90; i++) { const y = h * 0.57 + h * 0.42 * hash(i, 5, 1); c.fillStyle = `rgba(255,255,255,${0.08 + 0.2 * hash(i, 5, 4)})`; c.fillRect(w * hash(i, 5, 2), y, 16 + 50 * hash(i, 5, 3) * (y / h), 2.5); }
  const bx = w * 0.84, by = h * 0.68;
  c.fillStyle = '#F7F1E6'; c.beginPath(); c.moveTo(bx, by - h * 0.34); c.lineTo(bx + h * 0.17, by - h * 0.03); c.lineTo(bx, by - h * 0.03); c.closePath(); c.fill();
  c.fillStyle = '#E2543E'; c.beginPath(); c.moveTo(bx - 8, by - h * 0.29); c.lineTo(bx - 8, by - h * 0.03); c.lineTo(bx - h * 0.13, by - h * 0.03); c.closePath(); c.fill();
  c.fillStyle = '#F7F1E6'; c.beginPath(); c.moveTo(bx - h * 0.16, by); c.lineTo(bx + h * 0.19, by); c.lineTo(bx + h * 0.14, by + h * 0.05); c.lineTo(bx - h * 0.12, by + h * 0.05); c.closePath(); c.fill();
  c.fillStyle = 'rgba(247,241,230,0.3)'; c.fillRect(bx - h * 0.12, by + h * 0.065, h * 0.25, 5);
}

/** A moonlit forest. */
export function photoNight(c: C, w: number, h: number) {
  c.fillStyle = vgrad(c, 0, h, [[0, '#0E1533'], [0.7, '#27386B'], [1, '#141B33']]); c.fillRect(0, 0, w, h);
  for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * hash(i, 3, 3)})`; c.beginPath(); c.arc(w * hash(i, 3, 1), h * 0.6 * hash(i, 3, 2), 0.8 + 1.6 * hash(i, 3, 4), 0, TAU); c.fill(); }
  const mx = w * 0.26, my = h * 0.27;
  const g = c.createRadialGradient(mx, my, 0, mx, my, h * 0.34); g.addColorStop(0, 'rgba(235,240,255,0.55)'); g.addColorStop(1, 'rgba(235,240,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#EEF1FF'; c.beginPath(); c.arc(mx, my, h * 0.085, 0, TAU); c.fill();
  c.fillStyle = '#D9DEF5'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(mx + (hash(k, 7, 1) - 0.5) * h * 0.1, my + (hash(k, 7, 2) - 0.5) * h * 0.1, 5 + 9 * hash(k, 7, 3), 0, TAU); c.fill(); }
  for (const [base, col, seed, s0] of [[0.82, '#1B2546', 2, 0.2], [0.95, '#0B0F22', 8, 0.3]] as const) {
    for (let i = 0; i < 44; i++) {
      const x = w * (i / 43) + (hash(i, seed, 1) - 0.5) * 30, y = h * base + 26 * hash(i, seed, 2), s = h * (s0 * (0.6 + 0.6 * hash(i, seed, 3)));
      c.fillStyle = col;
      for (let t = 0; t < 3; t++) { c.beginPath(); c.moveTo(x, y - s + t * s * 0.22); c.lineTo(x + s * (0.18 + 0.07 * t), y - s * 0.45 + t * s * 0.22); c.lineTo(x - s * (0.18 + 0.07 * t), y - s * 0.45 + t * s * 0.22); c.closePath(); c.fill(); }
      c.fillRect(x - 3, y - s * 0.12, 6, s * 0.14);
    }
  }
}

// ---------------------------------------------------------------- invented sponsored cards (w x h = 880 x 340)
function poster(c: C, w: number, h: number, a: string, b: string) {
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, a); g.addColorStop(1, b);
  rr(c, 0, 0, w, h, 26); c.save(); c.clip(); c.fillStyle = g; c.fillRect(0, 0, w, h);
}
function cta(c: C, label: string, x: number, y: number, bg: string, fg: string) {
  c.font = font(BOLD, 30); const tw = c.measureText(label).width;
  rr(c, x, y, tw + 56, 60, 30); fill(c, bg);
  text(c, label, x + 28, y + 41, 30, BOLD, fg);
}

/** the headline size that fits `maxW` px */
function fit(c: C, s: string, size: number, fam: string, maxW: number) {
  c.font = font(fam, size); const w = c.measureText(s).width;
  return w > maxW ? (size * maxW) / w : size;
}
/** draw a card's picture (centred near `cx`·w) over on the right, a little smaller, clear of the headline */
function picture(c: C, w: number, h: number, cx: number, draw: () => void) {
  c.save(); c.translate(w * 0.84, h * 0.5); c.scale(0.85, 0.85); c.translate(-w * cx, -h * 0.5); draw(); c.restore();
}

export function adMovie(c: C, w: number, h: number) {
  poster(c, w, h, '#20124F', '#B0246A');
  for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + 0.5 * hash(i, 21, 1)})`; c.fillRect(w * 0.55 + w * 0.45 * hash(i, 21, 2), h * hash(i, 21, 3), 3, 3); }
  picture(c, w, h, 0.82, () => {
    c.fillStyle = '#FFCF5A'; c.beginPath(); c.arc(w * 0.82, h * 0.34, 62, 0, TAU); c.fill();
    c.strokeStyle = '#FF8FB1'; c.lineWidth = 14; c.beginPath(); c.ellipse(w * 0.82, h * 0.34, 104, 30, -0.35, 0, TAU); c.stroke();
  });
  c.fillStyle = '#F6F0FF'; c.save(); c.translate(w * 0.62, h * 0.79); c.rotate(-0.9); c.scale(0.8, 0.8); rr(c, -18, -60, 36, 110, 18); c.fill();
  c.fillStyle = '#FF5C7A'; c.beginPath(); c.moveTo(-18, 30); c.lineTo(-38, 62); c.lineTo(-10, 46); c.closePath(); c.fill(); c.beginPath(); c.moveTo(18, 30); c.lineTo(38, 62); c.lineTo(10, 46); c.closePath(); c.fill(); c.restore();
  c.restore();
  text(c, 'THE MOVIE EVERYONE IS STREAMING', 46, 70, 24, BOLD, '#FFC7DA', 'left', 3);
  text(c, 'GLASS HARBOR', 42, 170, fit(c, 'GLASS HARBOR', 96, WIDE, 590), WIDE, '#FFFFFF');
  text(c, 'Rent it tonight from $3.99', 46, 216, 30, SANS, '#F1E6FF');
  cta(c, 'Rent now', 46, 244, '#FFFFFF', '#3A1050');
}

export function adShow(c: C, w: number, h: number) {
  poster(c, w, h, '#063B4A', '#1AA38C');
  picture(c, w, h, 0.77, () => {
    c.fillStyle = '#FFE28A'; c.beginPath(); c.arc(w * 0.78, h * 0.3, 54, 0, TAU); c.fill();
    c.fillStyle = '#0A5A55'; c.beginPath(); c.ellipse(w * 0.76, h * 0.88, 230, 70, 0, 0, TAU); c.fill();
    c.strokeStyle = '#3B2A1A'; c.lineWidth = 16; c.beginPath(); c.moveTo(w * 0.75, h * 0.83); c.quadraticCurveTo(w * 0.72, h * 0.55, w * 0.77, h * 0.36); c.stroke();
    c.fillStyle = '#0E7C5C'; for (let k = 0; k < 6; k++) { c.save(); c.translate(w * 0.77, h * 0.36); c.rotate(-2.8 + k * 0.95); c.beginPath(); c.ellipse(52, 0, 60, 15, 0, 0, TAU); c.fill(); c.restore(); }
  });
  c.restore();
  text(c, 'NEW SEASON TONIGHT', 46, 70, 24, BOLD, '#B9FFF0', 'left', 3);
  text(c, 'SALT COVE', 42, 162, fit(c, 'SALT COVE', 92, WIDE, 580), WIDE, '#FFFFFF');
  text(c, 'Everyone is watching. Are you?', 46, 210, 30, SANS, '#E6FFF9');
  cta(c, 'Watch now', 46, 244, '#FFE28A', '#063B4A');
}

export function adFryer(c: C, w: number, h: number) {
  poster(c, w, h, '#FF6A00', '#E0243A');
  picture(c, w, h, 0.76, () => {
    const x = w * 0.76, y = h * 0.56;
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(x, h * 0.91, 130, 18, 0, 0, TAU); c.fill();
    rr(c, x - 108, y - 128, 216, 248, 64); fill(c, '#241F22');
    rr(c, x - 92, y - 20, 184, 120, 24); fill(c, '#3A3337');
    rr(c, x - 40, y + 4, 80, 26, 13); fill(c, '#BFB7BB');
    c.fillStyle = '#FFB04A'; c.beginPath(); c.arc(x, y - 78, 26, 0, TAU); c.fill();
    c.fillStyle = '#241F22'; c.fillRect(x - 3, y - 100, 6, 24);
  });
  c.restore();
  text(c, "TODAY'S DEAL FOR YOU", 46, 70, 24, BOLD, '#FFE3C2', 'left', 3);
  text(c, '40% OFF', 40, 178, fit(c, '40% OFF', 116, BLACK, 560), BLACK, '#FFF6E8');
  text(c, 'Air Fryer Pro. Order by voice.', 46, 222, 30, SANS, '#FFF0E0');
  cta(c, 'Add to cart', 46, 250, '#1D1416', '#FFFFFF');
}

export function adPhones(c: C, w: number, h: number) {
  poster(c, w, h, '#FFD21E', '#FF9D00');
  picture(c, w, h, 0.76, () => {
    const x = w * 0.76, y = h * 0.5;
    c.strokeStyle = '#1D1B22'; c.lineWidth = 30; c.beginPath(); c.arc(x, y, 108, Math.PI, 0); c.stroke();
    for (const dx of [-108, 108]) { rr(c, x + dx - 36, y - 10, 72, 118, 30); fill(c, '#1D1B22'); rr(c, x + dx - 18, y + 8, 36, 80, 18); fill(c, '#4A3CFF'); }
  });
  c.restore();
  text(c, 'LIMITED TIME', 46, 70, 24, BOLD, '#5A3A00', 'left', 3);
  text(c, 'NEW BUDS', 40, 170, fit(c, 'NEW BUDS', 100, BLACK, 555), BLACK, '#17121F');
  text(c, 'Picked for you. Ships tomorrow.', 46, 216, 30, SANS, '#2A1D00');
  cta(c, 'Buy now', 46, 244, '#17121F', '#FFD21E');
}

export const ADS = [adMovie, adShow, adFryer, adPhones];

// ---------------------------------------------------------------- icons
export function cloudShape(c: C, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x - s * 1.0, y + s * 0.42);
  c.bezierCurveTo(x - s * 1.45, y + s * 0.42, x - s * 1.45, y - s * 0.22, x - s * 0.92, y - s * 0.2);
  c.bezierCurveTo(x - s * 0.95, y - s * 0.75, x - s * 0.2, y - s * 0.92, x + s * 0.06, y - s * 0.52);
  c.bezierCurveTo(x + s * 0.3, y - s * 0.86, x + s * 0.98, y - s * 0.72, x + s * 0.94, y - s * 0.18);
  c.bezierCurveTo(x + s * 1.46, y - s * 0.16, x + s * 1.44, y + s * 0.42, x + s * 1.0, y + s * 0.42);
  c.closePath();
}

export function padlock(c: C, x: number, y: number, s: number, open: number, col: string, hole: string) {
  c.save(); c.translate(x, y);
  c.strokeStyle = col; c.lineWidth = s * 0.13; c.lineCap = 'round';
  c.save(); c.translate(s * 0.3, -s * 0.1); c.rotate(lerp(0, -0.55, clamp(open))); c.translate(-s * 0.3, -lerp(0, s * 0.16, clamp(open)));
  c.beginPath(); c.arc(0, -s * 0.06, s * 0.3, Math.PI, 0); c.lineTo(s * 0.3, s * 0.06); c.moveTo(-s * 0.3, -s * 0.06); c.lineTo(-s * 0.3, s * 0.06); c.stroke(); c.restore();
  rr(c, -s * 0.5, 0, s, s * 0.78, s * 0.13); fill(c, col);
  c.fillStyle = hole; c.beginPath(); c.arc(0, s * 0.34, s * 0.09, 0, TAU); c.fill(); c.fillRect(-s * 0.035, s * 0.36, s * 0.07, s * 0.2);
  c.restore();
}

export function houseShape(c: C, x: number, y: number, w: number, h: number) {
  c.beginPath(); c.moveTo(x - w / 2, y - h * 0.15); c.lineTo(x, y - h / 2); c.lineTo(x + w / 2, y - h * 0.15);
  c.lineTo(x + w / 2, y + h / 2); c.lineTo(x - w / 2, y + h / 2); c.closePath();
}

export function serverIcon(c: C, x: number, y: number, w: number, col: string, led: string, t: number) {
  const h = w * 0.42;
  rr(c, x - w / 2, y - h / 2, w, h, h * 0.18); fill(c, col);
  for (let i = 0; i < 4; i++) { c.fillStyle = hash(i, Math.floor(t * 6), 2) > 0.35 ? led : 'rgba(255,255,255,0.15)'; c.beginPath(); c.arc(x - w * 0.36 + i * w * 0.085, y, h * 0.09, 0, TAU); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 6; i++) c.fillRect(x + w * 0.05 + i * w * 0.06, y - h * 0.22, w * 0.025, h * 0.44);
}
