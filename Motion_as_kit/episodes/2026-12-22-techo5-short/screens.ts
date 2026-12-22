// Device screens for the Short (960x480 logical, the Echo Show 5 panel): our illustration of the sponsored home screen, and TECHO5's
// clock, photo, weather and smart-home screens redrawn from the project's screenshots.
import { font } from '@engine/type';
import { TAU, hash, clamp, ease } from '@engine/util';

export type C = CanvasRenderingContext2D;
export const SW = 960;
export const SH = 480;
export const BOLD = 'Archivo-1000-700';
export const BLACK = 'Archivo-1000-900';
export const WIDE = 'Archivo-1125-900';
export const SANS = 'Archivo-1000-500';

export function rr(c: C, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }
export function fill(c: C, col: string | CanvasGradient) { c.fillStyle = col; c.fill(); }
export function text(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.letterSpacing = `${sp}px`; c.fillText(s, x, y); c.letterSpacing = '0px'; c.textAlign = 'left';
}
export function cloudShape(c: C, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x - s, y + s * 0.42);
  c.bezierCurveTo(x - s * 1.45, y + s * 0.42, x - s * 1.45, y - s * 0.22, x - s * 0.92, y - s * 0.2);
  c.bezierCurveTo(x - s * 0.95, y - s * 0.75, x - s * 0.2, y - s * 0.92, x + s * 0.06, y - s * 0.52);
  c.bezierCurveTo(x + s * 0.3, y - s * 0.86, x + s * 0.98, y - s * 0.72, x + s * 0.94, y - s * 0.18);
  c.bezierCurveTo(x + s * 1.46, y - s * 0.16, x + s * 1.44, y + s * 0.42, x + s, y + s * 0.42);
  c.closePath();
}

export type Screen = { k: 'ads'; card: number } | { k: 'clock'; photo: 0 | 1 | -1 } | { k: 'photo' } | { k: 'weather' } | { k: 'home'; p: number } | { k: 'music'; p: number } | { k: 'cameras'; p: number } | { k: 'sunrise'; p: number };

const ADS: [string, string, string, string, string, string][] = [
  ['#3A1D8F', '#D12E7A', 'NOW STREAMING', 'GLASS HARBOR', 'Rent tonight from $3.99', 'Rent now'],
  ['#FF6A00', '#E0243A', "TODAY'S DEAL FOR YOU", '40% OFF', 'Air Fryer Pro. Order by voice.', 'Add to cart'],
  ['#0B5560', '#17A88A', 'NEW SEASON TONIGHT', 'SALT COVE', 'Everyone is watching.', 'Watch now'],
  ['#FFD21E', '#FF9D00', 'LIMITED TIME', 'NEW BUDS', 'Picked for you.', 'Buy now'],
];

function ads(c: C, card: number) {
  const g = c.createLinearGradient(0, 0, 0, SH); g.addColorStop(0, '#13223F'); g.addColorStop(1, '#070D1B');
  c.fillStyle = g; c.fillRect(0, 0, SW, SH);
  text(c, '6:17', 40, 56, 34, BOLD, '#E8EEFF');
  text(c, '55°', 920, 56, 30, SANS, '#9FB2D8', 'right');
  const i0 = Math.floor(card), f = card - i0;
  for (let k = 0; k <= 1; k++) {
    const [a, b, kicker, title, sub, btn] = ADS[((i0 + k) % 4 + 4) % 4]!;
    const x = 40 + (k - f) * 920; // `card` arrives already eased
    if (x > SW || x < -900) continue;
    const gg = c.createLinearGradient(x, 76, x + 880, 416); gg.addColorStop(0, a); gg.addColorStop(1, b);
    rr(c, x, 76, 880, 340, 26); fill(c, gg);
    const dark = a === '#FFD21E';
    text(c, kicker, x + 44, 140, 28, BOLD, dark ? '#5A3A00' : '#FFE3F0', 'left', 3);
    text(c, title, x + 40, 250, title.length > 9 ? 84 : 104, BLACK, dark ? '#17121F' : '#FFFFFF');
    text(c, sub, x + 44, 300, 32, SANS, dark ? '#2A1D00' : '#F5ECF3');
    c.font = font(BOLD, 30); const bw = c.measureText(btn).width;
    rr(c, x + 44, 322, bw + 56, 58, 29); fill(c, dark ? '#17121F' : '#FFFFFF');
    text(c, btn, x + 72, 362, 30, BOLD, dark ? '#FFD21E' : '#161021');
    rr(c, x + 600, 356, 240, 46, 23); fill(c, 'rgba(5,8,16,0.75)');
    text(c, 'Sponsored', x + 720, 389, 30, BOLD, '#FFFFFF', 'center');
  }
}

function lake(c: C) {
  const g = c.createLinearGradient(0, 0, 0, SH * 0.66); g.addColorStop(0, '#2B3A6B'); g.addColorStop(0.45, '#8C5C8A'); g.addColorStop(0.75, '#E58A5A'); g.addColorStop(1, '#FFC27A');
  c.fillStyle = g; c.fillRect(0, 0, SW, SH);
  c.fillStyle = '#FFF1CF'; c.beginPath(); c.arc(SW * 0.7, SH * 0.45, 30, 0, TAU); c.fill();
  for (const [base, amp, seed, col] of [[0.66, 0.26, 1.3, '#6B4A78'], [0.72, 0.16, 4.7, '#3F3158']] as const) {
    c.beginPath(); c.moveTo(0, SH);
    for (let i = 0; i <= 40; i++) c.lineTo((i / 40) * SW, SH * base - SH * amp * (0.55 * Math.abs(Math.sin(i * 0.21 + seed)) + 0.45 * hash(i, seed, 3)));
    c.lineTo(SW, SH); c.closePath(); c.fillStyle = col; c.fill();
  }
  const w = c.createLinearGradient(0, SH * 0.72, 0, SH); w.addColorStop(0, '#C77A66'); w.addColorStop(1, '#1B1D38');
  c.fillStyle = w; c.fillRect(0, SH * 0.72, SW, SH * 0.28);
}

function family(c: C) {
  // a photo-like shot: two adults and a child, backlit, on a pier at sunset
  lake(c);
  const sx = SW * 0.7, sy = SH * 0.45;
  const sun = c.createRadialGradient(sx, sy, 10, sx, sy, 260);
  sun.addColorStop(0, 'rgba(255,226,170,0.75)'); sun.addColorStop(0.35, 'rgba(255,170,100,0.25)'); sun.addColorStop(1, 'rgba(255,150,90,0)');
  c.fillStyle = sun; c.fillRect(0, 0, SW, SH);
  for (let i = 0; i < 16; i++) {
    const y = SH * 0.73 + i * 8 + 3 * hash(i, 7, 2), w = 22 + 70 * hash(i, 8, 2);
    c.fillStyle = `rgba(255,214,150,${0.5 * (1 - i / 17)})`; c.fillRect(sx - w / 2 + 26 * (hash(i, 9, 2) - 0.5), y, w, 3);
  }
  const DARK = '#150D1E', RIM = 'rgba(255,184,120,0.75)', base = 404;
  // the pier and its posts
  c.fillStyle = DARK; c.fillRect(0, base, 560, 20);
  for (let x = 40; x < 560; x += 104) c.fillRect(x, base + 16, 16, SH - base - 16);
  const person = (x: number, h: number, col: string, dx: number) => {
    const X = x + dx, hip = base - h * 0.45, sh = base - h * 0.76;
    c.fillStyle = col; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const s of [-1, 1]) { c.lineWidth = h * 0.075; c.beginPath(); c.moveTo(X + s * h * 0.045, hip); c.lineTo(X + s * h * 0.075, base - h * 0.03); c.stroke(); }
    c.beginPath(); c.moveTo(X - h * 0.085, hip + h * 0.02);
    c.quadraticCurveTo(X - h * 0.09, sh + h * 0.12, X - h * 0.125, sh + h * 0.03);
    c.quadraticCurveTo(X - h * 0.1, sh - h * 0.04, X, sh - h * 0.04);
    c.quadraticCurveTo(X + h * 0.1, sh - h * 0.04, X + h * 0.125, sh + h * 0.03);
    c.quadraticCurveTo(X + h * 0.09, sh + h * 0.12, X + h * 0.085, hip + h * 0.02);
    c.closePath(); c.fill();
    c.beginPath(); c.arc(X, base - h * 0.875, h * 0.088, 0, TAU); c.fill();
  };
  const arm = (x0: number, y0: number, x1: number, y1: number, w: number, col: string) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 - 4, (y0 + y1) / 2 + 8, x1, y1); c.stroke(); };
  const who: [number, number][] = [[212, 214], [330, 122], [440, 196]];
  for (const [dx, col] of [[4, RIM], [0, DARK]] as const) {
    for (const [x, h] of who) person(x, h, col, dx);
    // the child holds both grown-ups' hands
    arm(212 + 24 + dx, base - 156, 316 + dx, base - 72, 13, col);
    arm(440 - 22 + dx, base - 142, 344 + dx, base - 72, 13, col);
    arm(212 - 24 + dx, base - 156, 184 + dx, base - 92, 13, col);
    arm(440 + 22 + dx, base - 142, 470 + dx, base - 86, 13, col);
  }
  // a little film grain
  for (let i = 0; i < 900; i++) { c.fillStyle = hash(i, 11, 4) > 0.5 ? 'rgba(255,235,210,0.07)' : 'rgba(0,0,0,0.09)'; c.fillRect(SW * hash(i, 12, 4), SH * hash(i, 13, 4), 2.4, 2.4); }
}

function status(c: C) {
  c.fillStyle = '#F3B33E'; c.beginPath(); c.arc(56, 52, 13, 0, TAU); c.fill();
  c.fillStyle = '#C9CFD8'; cloudShape(c, 72, 60, 17); c.fill();
  text(c, '55°  ·  Partly cloudy', 100, 64, 30, SANS, '#E2E6EE');
}

function clock(c: C, photo: 0 | 1 | -1) {
  if (photo === 0) lake(c); else if (photo === 1) family(c); else { c.fillStyle = '#1D1612'; c.fillRect(0, 0, SW, SH); }
  c.fillStyle = 'rgba(12,14,22,0.4)'; c.fillRect(0, 0, SW, SH);
  status(c);
  c.font = font(BLACK, 214); const w = c.measureText('6:17').width; const x = SW / 2 - (w + 108) / 2;
  text(c, '6:17', x, 300, 214, BLACK, '#EEF1F8'); text(c, 'AM', x + w + 24, 300, 60, BOLD, '#5AB4FF');
  text(c, 'Thursday, September 24', SW / 2, 372, 36, SANS, '#E0E3EA', 'center');
}

function weather(c: C) {
  c.fillStyle = '#161A22'; c.fillRect(0, 0, SW, SH);
  text(c, 'Weather', 40, 66, 34, BOLD, '#5AB4FF');
  c.fillStyle = '#F3B33E'; c.beginPath(); c.arc(96, 170, 34, 0, TAU); c.fill();
  c.fillStyle = '#C9CFD8'; cloudShape(c, 132, 200, 46); c.fill();
  text(c, '55°', 220, 232, 110, BLACK, '#E6E9F0');
  text(c, 'Partly cloudy', 40, 318, 46, BOLD, '#F6CF74');
  text(c, 'High 68°   Low 54°', 40, 372, 34, SANS, '#8D93A1');
  text(c, 'Rain 40%', 40, 418, 34, SANS, '#5AB4FF');
  (['Fri', 'Sat', 'Sun', 'Mon'] as const).forEach((d, i) => {
    const x = 520 + i * 104;
    rr(c, x, 96, 94, 320, 8); c.strokeStyle = 'rgba(150,160,180,0.3)'; c.lineWidth = 2; c.stroke();
    text(c, d, x + 47, 140, 36, SANS, '#5AB4FF', 'center');
    if (i === 1) { c.fillStyle = '#F3B33E'; c.beginPath(); c.arc(x + 47, 212, 22, 0, TAU); c.fill(); } else { c.fillStyle = '#8C96A6'; cloudShape(c, x + 47, 210, 28); c.fill(); }
    text(c, ['73°', '81°', '82°', '75°'][i]!, x + 47, 310, 40, SANS, '#E6E9F0', 'center');
    text(c, ['50°', '52°', '54°', '57°'][i]!, x + 47, 356, 32, SANS, '#8D93A1', 'center');
  });
}

function home(c: C, p: number) {
  c.fillStyle = '#17130F'; c.fillRect(0, 0, SW, SH);
  text(c, 'Home Assistant', 40, 66, 38, BOLD, '#FFCF8F');
  const tiles: [string, string, boolean][] = [['Living room', 'On', true], ['Kitchen', 'Off', false], ['Thermostat', '70°', true], ['Front door', 'Locked', false], ['Porch camera', 'Live', true], ['Washer', 'Done', false]];
  tiles.forEach(([n, v, on], i) => {
    const a = ease.outBack(clamp(p * 2.6 - i * 0.16));
    const x = 40 + (i % 3) * 298, y = 100 + Math.floor(i / 3) * 176;
    c.save(); c.translate(x + 141, y + 80); c.scale(a, a); c.globalAlpha *= clamp(a);
    rr(c, -141, -80, 282, 160, 22); fill(c, on ? '#4A3218' : '#27211B');
    c.fillStyle = on ? '#FFB547' : '#5E5246'; c.beginPath(); c.arc(-96, -30, 24, 0, TAU); c.fill();
    text(c, n, -116, 30, 34, SANS, '#E6E9F0');
    text(c, v, -116, 66, 30, BOLD, on ? '#FFCF8F' : '#8D93A1');
    c.restore();
  });
}

function music(c: C, p: number) {
  const g = c.createLinearGradient(0, 0, SW, SH); g.addColorStop(0, '#5B1F33'); g.addColorStop(1, '#2A0E22');
  c.fillStyle = g; c.fillRect(0, 0, SW, SH);
  // our own cover art: a setting sun over stripes
  c.save(); rr(c, 560, 60, 340, 340, 20); c.clip();
  const s = c.createLinearGradient(0, 60, 0, 400); s.addColorStop(0, '#2E1A52'); s.addColorStop(1, '#C2452D'); c.fillStyle = s; c.fillRect(560, 60, 340, 340);
  c.fillStyle = '#FFB547'; c.beginPath(); c.arc(730, 248, 96, 0, TAU); c.fill();
  c.fillStyle = '#2A0E22'; for (let i = 0; i < 7; i++) c.fillRect(560, 262 + i * 20, 340, 4 + i * 1.5);
  c.restore();
  text(c, 'Playing', 48, 130, 36, SANS, '#5AB4FF');
  text(c, 'Slow Tide', 48, 222, 64, BOLD, '#F4F1F6');
  text(c, 'The Porch Lights', 48, 290, 42, SANS, '#D4C3D3');
  for (let i = 0; i < 24; i++) {
    const h = 10 + 46 * Math.abs(Math.sin(i * 0.9 + p * 22));
    c.fillStyle = i % 2 ? '#FFB547' : '#FF8A3D'; rr(c, 48 + i * 19, 390 - h / 2, 11, h, 5); c.fill();
  }
}

function cameras(c: C, p: number) {
  c.fillStyle = '#0D0F13'; c.fillRect(0, 0, SW, SH);
  // the front door: porch at dusk, a courier walking up
  c.save(); rr(c, 14, 14, 610, 452, 18); c.clip(); c.translate(14, 14);
  const sky = c.createLinearGradient(0, 0, 0, 452); sky.addColorStop(0, '#46526E'); sky.addColorStop(0.6, '#8A6F6A'); sky.addColorStop(1, '#3A2E2A');
  c.fillStyle = sky; c.fillRect(0, 0, 610, 452);
  c.fillStyle = '#5C4B45'; c.fillRect(0, 0, 420, 360); c.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = 18; y < 360; y += 28) c.fillRect(0, y, 420, 3);
  c.fillStyle = '#2B1C18'; rr(c, 150, 60, 150, 300, 8); c.fill(); c.fillStyle = '#7A3A2A'; rr(c, 162, 72, 126, 288, 4); c.fill();
  c.fillStyle = '#FFE3B0'; rr(c, 322, 80, 24, 34, 5); c.fill(); c.fillStyle = 'rgba(255,200,130,0.22)'; c.beginPath(); c.arc(334, 96, 90, 0, TAU); c.fill();
  c.fillStyle = '#6E5A4C'; c.fillRect(0, 360, 610, 26); c.fillStyle = '#54453B'; c.fillRect(0, 386, 610, 66);
  const k = clamp(p * 1.2), x = 640 - 330 * (1 - (1 - k) * (1 - k)), leg = Math.sin(k * 30) * 14;
  c.translate(x, 140 + Math.sin(k * 30) * 4);
  c.fillStyle = '#1F2430'; rr(c, 14 + leg, 160, 24, 100, 10); c.fill(); rr(c, 44 - leg, 160, 24, 100, 10); c.fill();
  c.fillStyle = '#C2452D'; rr(c, 6, 62, 70, 110, 26); c.fill();
  c.fillStyle = '#C99A77'; c.beginPath(); c.arc(40, 40, 24, 0, TAU); c.fill();
  c.fillStyle = '#B88A55'; rr(c, -26, 96, 56, 46, 4); c.fill();
  c.restore();
  // two small views: driveway and nursery
  c.save(); rr(c, 638, 14, 308, 219, 18); c.clip();
  c.fillStyle = '#55664C'; c.fillRect(638, 14, 308, 219); c.fillStyle = '#5E6268'; c.beginPath(); c.moveTo(740, 80); c.lineTo(846, 80); c.lineTo(940, 233); c.lineTo(646, 233); c.fill();
  c.fillStyle = '#B0413A'; rr(c, 728, 128, 130, 40, 14); c.fill(); rr(c, 756, 104, 70, 36, 12); c.fill(); c.fillStyle = '#15161A'; for (const wx of [754, 832]) { c.beginPath(); c.arc(wx, 170, 14, 0, TAU); c.fill(); }
  c.restore();
  c.save(); rr(c, 638, 247, 308, 219, 18); c.clip();
  c.fillStyle = '#1B221E'; c.fillRect(638, 247, 308, 219);
  c.fillStyle = '#7E9C88'; rr(c, 700, 380, 180, 34, 16); c.fill(); c.fillStyle = '#A9C7B2'; c.beginPath(); c.ellipse(752, 376, 26, 19, 0, 0, TAU); c.fill();
  c.strokeStyle = '#C5DECB'; c.lineWidth = 5; c.beginPath(); c.moveTo(690, 340); c.lineTo(690, 430); c.moveTo(894, 340); c.lineTo(894, 430); c.moveTo(690, 418); c.lineTo(894, 418); c.stroke();
  c.restore();
  c.fillStyle = 'rgba(0,0,0,0.6)'; rr(c, 30, 30, 196, 48, 24); c.fill(); c.fillStyle = '#FF5A4A'; c.beginPath(); c.arc(56, 54, 10, 0, TAU); c.fill();
  text(c, 'LIVE', 76, 65, 32, BOLD, '#FFFFFF');
}

function sunrise(c: C, p: number) {
  const k = clamp(p);
  const mix = (a: number[], b: number[], u: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * clamp(u))).join(',')})`;
  const g = c.createLinearGradient(0, 0, 0, SH);
  g.addColorStop(0, k < 0.5 ? mix([20, 7, 11], [122, 42, 30], k * 2) : mix([122, 42, 30], [233, 168, 87], k * 2 - 1));
  g.addColorStop(1, k < 0.5 ? mix([42, 10, 12], [210, 84, 42], k * 2) : mix([210, 84, 42], [255, 227, 168], k * 2 - 1));
  c.fillStyle = g; c.fillRect(0, 0, SW, SH);
  const sy = 560 - 300 * (1 - (1 - k) * (1 - k));
  const h = c.createRadialGradient(SW / 2, sy, 20, SW / 2, sy, 300); h.addColorStop(0, 'rgba(255,240,200,0.95)'); h.addColorStop(0.3, 'rgba(255,200,110,0.55)'); h.addColorStop(1, 'rgba(255,170,90,0)');
  c.fillStyle = h; c.fillRect(0, 0, SW, SH);
  c.fillStyle = '#FFF2CC'; c.beginPath(); c.arc(SW / 2, sy, 96, 0, TAU); c.fill();
  text(c, '6:20', SW / 2, 172, 130, BLACK, k > 0.7 ? '#3A1608' : '#FFF0E0', 'center');
}

export function drawScreen(c: C, s: Screen) {
  if (s.k === 'ads') ads(c, s.card);
  else if (s.k === 'clock') clock(c, s.photo);
  else if (s.k === 'photo') { family(c); }
  else if (s.k === 'weather') weather(c);
  else if (s.k === 'music') music(c, s.p);
  else if (s.k === 'cameras') cameras(c, s.p);
  else if (s.k === 'sunrise') sunrise(c, s.p);
  else home(c, s.p);
}

/** The smart display seen from the front, centred at (cx, cy), `w` wide: rounded body, black bezel, the screen, a shadow. */
export function device(c: C, cx: number, cy: number, w: number, s: Screen, o: { tilt?: number } = {}) {
  const h = w * 0.62;
  c.save(); c.translate(cx, cy); if (o.tilt) c.rotate(o.tilt);
  for (const [g, a] of [[26, 0.1], [14, 0.14], [6, 0.18]] as const) { rr(c, -w / 2 - g, -h / 2 - g + 24, w + 2 * g, h + 2 * g, 60 + g); fill(c, `rgba(0,0,0,${a})`); }
  rr(c, -w / 2, -h / 2 - 8, w, h + 30, 56); fill(c, '#3A3432');
  rr(c, -w / 2 + 6, -h / 2, w - 12, h, 46); fill(c, '#0A0A0D');
  const iw = w - 70, ih = iw / 2;
  c.save(); rr(c, -iw / 2, -ih / 2, iw, ih, 14); c.clip(); c.translate(-iw / 2, -ih / 2); c.scale(iw / SW, iw / SW); drawScreen(c, s); c.restore();
  c.fillStyle = '#202A40'; c.beginPath(); c.arc(0, -h / 2 + 18, 7, 0, TAU); c.fill();
  c.restore();
}
