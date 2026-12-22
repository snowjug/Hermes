// What the Echo's 960x480 screen shows. `ads` is our ILLUSTRATION of what Amazon's help page describes (sponsored cards on the home screen);
// everything else redraws TECHO5's own screenshots (docs/screenshots/ in the project's repository: clock, weather, now playing, alarm, privacy).
import { TAU, hash, clamp, ease, lerp } from '@engine/util';
import { font } from '@engine/type';
import { type C, SANS, BOLD, BLACK, rr, fill, text, vgrad, bake, photoLake, photoSea, photoNight, ADS, cloudShape } from '@ep/art';

export const SW = 960;
export const SH = 480;
const BLUE = '#5AB4FF';
const INK = '#E6E9F0';
const GREY = '#8D93A1';

export type ScreenState =
  | { k: 'off' }
  | { k: 'ads'; card: number; glow?: number; touch?: number }
  | { k: 'clock'; photo: number; weather?: number; chips?: number; time?: string }
  | { k: 'weather'; p: number }
  | { k: 'home'; p: number; lamp?: number }
  | { k: 'listen'; level: number; heard?: string; time?: string }
  | { k: 'answer'; p: number }
  | { k: 'music'; p: number }
  | { k: 'cameras'; p: number }
  | { k: 'sunrise'; p: number; time?: string }
  | { k: 'alarm'; press?: number; time?: string }
  | { k: 'privacy'; p: number }
  | { k: 'wipe'; p: number };

let PHOTOS: HTMLCanvasElement[] | null = null;
function photos() {
  if (!PHOTOS) PHOTOS = [bake(SW, SH, (c) => photoLake(c, SW, SH)), bake(SW, SH, (c) => photoSea(c, SW, SH)), bake(SW, SH, (c) => photoNight(c, SW, SH))];
  return PHOTOS;
}
let CAMS: HTMLCanvasElement | null = null;
/** the still parts of four camera views; the courier and the car move on top, per frame */
function camGrid() {
  if (CAMS) return CAMS;
  CAMS = bake(SW, SH, (c) => {
    c.fillStyle = '#0D0F13'; c.fillRect(0, 0, SW, SH);
    const tile = (x: number, y: number, w: number, h: number, draw: () => void) => { c.save(); rr(c, x, y, w, h, 16); c.clip(); c.translate(x, y); draw(); c.restore(); };
    // front door, the big view: porch at dusk, siding, a lit window, steps and a rail
    tile(14, 14, 620, 452, () => {
      c.fillStyle = vgrad(c, 0, 452, [[0, '#46526E'], [0.6, '#8A6F6A'], [1, '#3A2E2A']]); c.fillRect(0, 0, 620, 452);
      c.fillStyle = '#5C4B45'; c.fillRect(0, 0, 430, 360);
      for (let y = 18; y < 360; y += 26) { c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(0, y, 430, 3); c.fillStyle = 'rgba(255,230,210,0.08)'; c.fillRect(0, y + 3, 430, 2); }
      c.fillStyle = '#2B1C18'; rr(c, 150, 60, 150, 300, 8); c.fill(); c.fillStyle = '#7A3A2A'; rr(c, 160, 70, 130, 290, 4); c.fill();
      for (const y of [92, 186]) { c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 6; rr(c, 180, y, 90, 70, 4); c.stroke(); }
      c.fillStyle = '#E9C171'; c.beginPath(); c.arc(270, 232, 7, 0, TAU); c.fill();
      const lamp = c.createRadialGradient(332, 92, 4, 332, 92, 150); lamp.addColorStop(0, 'rgba(255,214,150,0.95)'); lamp.addColorStop(0.18, 'rgba(255,190,120,0.45)'); lamp.addColorStop(1, 'rgba(255,190,120,0)');
      c.fillStyle = lamp; c.fillRect(180, 0, 320, 260);
      c.fillStyle = '#20242C'; rr(c, 318, 72, 28, 44, 6); c.fill(); c.fillStyle = '#FFE3B0'; rr(c, 322, 80, 20, 28, 4); c.fill();
      c.fillStyle = '#FFD58A'; rr(c, 40, 120, 76, 120, 4); c.fill(); c.strokeStyle = '#3A2A24'; c.lineWidth = 8; rr(c, 40, 120, 76, 120, 4); c.stroke(); c.beginPath(); c.moveTo(78, 120); c.lineTo(78, 240); c.moveTo(40, 180); c.lineTo(116, 180); c.stroke();
      c.fillStyle = '#6E5A4C'; c.fillRect(0, 360, 620, 26); c.fillStyle = '#54453B'; c.fillRect(0, 386, 620, 66);
      c.strokeStyle = '#2A1F1B'; c.lineWidth = 10; c.beginPath(); c.moveTo(452, 270); c.lineTo(620, 300); c.stroke(); c.lineWidth = 7; for (let x = 470; x < 620; x += 36) { c.beginPath(); c.moveTo(x, 273 + (x - 452) * 0.18); c.lineTo(x, 392); c.stroke(); }
      c.fillStyle = '#1E2A22'; c.beginPath(); c.ellipse(560, 370, 80, 60, 0, 0, TAU); c.fill();
    });
    // driveway
    tile(648, 14, 298, 142, () => {
      c.fillStyle = vgrad(c, 0, 142, [[0, '#7D8FAE'], [0.45, '#55664C'], [1, '#2C3426']]); c.fillRect(0, 0, 298, 142);
      c.fillStyle = '#5E6268'; c.beginPath(); c.moveTo(96, 62); c.lineTo(202, 62); c.lineTo(290, 142); c.lineTo(10, 142); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 3; c.setLineDash([14, 12]); c.beginPath(); c.moveTo(149, 70); c.lineTo(149, 142); c.stroke(); c.setLineDash([]);
    });
    // back yard: fence and a tree at dusk
    tile(648, 168, 298, 142, () => {
      c.fillStyle = vgrad(c, 0, 142, [[0, '#C88A6A'], [0.5, '#4F6B46'], [1, '#243020']]); c.fillRect(0, 0, 298, 142);
      c.fillStyle = '#3E2E24'; for (let x = 6; x < 298; x += 24) { c.beginPath(); c.moveTo(x, 96); c.lineTo(x, 52); c.lineTo(x + 8, 44); c.lineTo(x + 16, 52); c.lineTo(x + 16, 96); c.closePath(); c.fill(); }
      c.fillRect(0, 62, 298, 6); c.fillRect(0, 84, 298, 6);
      c.fillStyle = '#1F3A26'; for (const [x, y, r] of [[232, 40, 30], [258, 56, 24], [210, 58, 22]]) { c.beginPath(); c.arc(x!, y!, r!, 0, TAU); c.fill(); }
      c.fillRect(228, 56, 8, 56);
    });
    // nursery, night vision
    tile(648, 322, 298, 144, () => {
      c.fillStyle = '#1B221E'; c.fillRect(0, 0, 298, 144);
      const g = c.createRadialGradient(150, 70, 10, 150, 70, 170); g.addColorStop(0, 'rgba(160,200,170,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 298, 144);
      c.fillStyle = '#7E9C88'; rr(c, 62, 88, 176, 30, 14); c.fill(); c.fillStyle = '#A9C7B2'; c.beginPath(); c.ellipse(112, 86, 24, 17, 0, 0, TAU); c.fill(); c.fillStyle = '#5E7A68'; rr(c, 128, 74, 100, 24, 12); c.fill();
      c.strokeStyle = '#C5DECB'; c.lineWidth = 4; c.beginPath(); c.moveTo(52, 62); c.lineTo(52, 128); c.moveTo(248, 62); c.lineTo(248, 128); c.moveTo(52, 118); c.lineTo(248, 118); c.stroke();
      c.lineWidth = 2.5; for (let x = 72; x < 240; x += 22) { c.beginPath(); c.moveTo(x, 118); c.lineTo(x, 96); c.stroke(); }
    });
  });
  return CAMS;
}

function camerasScreen(c: C, p: number, t: number) {
  c.drawImage(camGrid(), 0, 0, SW, SH);
  // a courier walks up to the door (big view); a car rolls in on the driveway
  const walk = clamp(p * 1.15);
  const px = lerp(660, 330, ease.outQuad(walk)), bob = Math.sin(walk * 34) * 5 * (walk < 1 ? 1 : 0);
  c.save(); rr(c, 14, 14, 620, 452, 16); c.clip(); c.translate(px, 150 + bob);
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(40, 262, 64, 12, 0, 0, TAU); c.fill();
  const leg = Math.sin(walk * 34) * 14;
  c.fillStyle = '#1F2430'; rr(c, 14 + leg, 160, 24, 100, 10); c.fill(); rr(c, 44 - leg, 160, 24, 100, 10); c.fill();
  c.fillStyle = '#C2452D'; rr(c, 6, 62, 70, 110, 26); c.fill();
  c.fillStyle = '#C99A77'; c.beginPath(); c.arc(40, 40, 24, 0, TAU); c.fill();
  c.fillStyle = '#1F2430'; rr(c, 14, 12, 52, 18, 9); c.fill(); rr(c, 4, 26, 30, 8, 4); c.fill();
  c.fillStyle = '#B88A55'; rr(c, -26, 96, 56, 46, 4); c.fill(); c.fillStyle = '#E9D2A6'; c.fillRect(-4, 96, 10, 46);
  c.restore();
  const cx = lerp(980, 712, ease.outCubic(clamp(p * 1.6)));
  c.save(); rr(c, 648, 14, 298, 142, 16); c.clip(); c.translate(cx, 70);
  c.fillStyle = '#B0413A'; rr(c, 0, 26, 130, 34, 14); c.fill(); rr(c, 28, 6, 66, 30, 12); c.fill();
  c.fillStyle = '#9FC0E0'; rr(c, 36, 12, 24, 16, 4); c.fill(); rr(c, 66, 12, 22, 16, 4); c.fill();
  c.fillStyle = '#15161A'; for (const x of [26, 104]) { c.beginPath(); c.arc(x, 62, 13, 0, TAU); c.fill(); }
  c.fillStyle = '#FFF2C0'; c.fillRect(0, 36, 6, 10);
  c.restore();
  // sensor grain and the live stamps
  for (let i = 0; i < 700; i++) { const v = hash(i, Math.floor(t * 15), 7); c.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)'; c.fillRect(SW * hash(i, 2, Math.floor(t * 15)), SH * hash(i, 3, Math.floor(t * 15)), 2, 2); }
  c.fillStyle = 'rgba(0,0,0,0.62)'; rr(c, 30, 30, 216, 44, 22); c.fill();
  c.fillStyle = Math.floor(t * 2) % 2 ? '#FF5A4A' : '#C23428'; c.beginPath(); c.arc(54, 52, 9, 0, TAU); c.fill();
  text(c, 'LIVE  6:20', 72, 61, 26, BOLD, '#FFFFFF');
  for (const [name, x, y] of [['Front door', 30, 418], ['Driveway', 660, 118], ['Back yard', 660, 272], ['Nursery', 660, 428]] as const) {
    c.font = font(BOLD, 22); const w = c.measureText(name).width + 28;
    rr(c, x, y, w, 32, 16); fill(c, 'rgba(0,0,0,0.6)'); text(c, name, x + 14, y + 23, 22, BOLD, '#FFFFFF');
  }
  c.fillStyle = `rgba(0,0,0,${0.55 * (1 - clamp(p * 8))})`; c.fillRect(0, 0, SW, SH);
}

function statusBar(c: C, temp = true) {
  if (temp) {
    c.fillStyle = '#F3B33E'; c.beginPath(); c.arc(56, 52, 13, 0, TAU); c.fill();
    c.fillStyle = '#C9CFD8'; cloudShape(c, 72, 60, 17); c.fill();
    text(c, '55°  ·  Partly cloudy', 100, 64, 30, SANS, '#AEB6C4');
  }
}

function clockFace(c: C, st: Extract<ScreenState, { k: 'clock' }>, t: number) {
  const P = photos();
  const i = Math.floor(st.photo) % 3, f = st.photo - Math.floor(st.photo);
  const draw = (img: HTMLCanvasElement, a: number, z: number) => { c.save(); c.globalAlpha *= a; c.translate(SW / 2, SH / 2); c.scale(z, z); c.drawImage(img, -SW / 2, -SH / 2, SW, SH); c.restore(); };
  const zoom = 1.05 + 0.012 * Math.sin(t * 0.35);
  draw(P[i]!, 1, zoom);
  if (f > 0) draw(P[(i + 1) % 3]!, f, zoom);
  c.fillStyle = 'rgba(12,14,22,0.42)'; c.fillRect(0, 0, SW, SH);
  if ((st.weather ?? 1) > 0) { c.save(); c.globalAlpha *= st.weather ?? 1; statusBar(c); c.restore(); }
  const tm = st.time ?? '6:17';
  c.font = font(BLACK, 214);
  const wTime = c.measureText(tm).width;
  const x = SW / 2 - (wTime + 108) / 2;
  text(c, tm, x, 300, 214, BLACK, '#EEF1F8');
  text(c, 'AM', x + wTime + 24, 300, 60, BOLD, BLUE);
  text(c, 'Thursday, September 24', SW / 2, 372, 36, SANS, '#B9BFCB', 'center');
  const chips = st.chips ?? 0;
  if (chips > 0) {
    const L = ['Washer done', 'Porch light on', '6:00 PM  water the plants'];
    c.font = font(SANS, 26);
    const ws = L.map((s) => c.measureText(s).width + 56);
    let cx = SW / 2 - (ws.reduce((a, b) => a + b, 0) + 24) / 2;
    L.forEach((s, k) => {
      const a = ease.outBack(clamp(chips * 1.6 - k * 0.3));
      if (a > 0) { c.save(); c.translate(cx + ws[k]! / 2, 424); c.scale(a, a); rr(c, -ws[k]! / 2, -24, ws[k]!, 48, 24); fill(c, 'rgba(255,255,255,0.16)'); text(c, s, 0, 9, 26, SANS, '#F1F3F8', 'center'); c.restore(); }
      cx += ws[k]! + 12;
    });
  }
}

function adsScreen(c: C, st: Extract<ScreenState, { k: 'ads' }>) {
  c.fillStyle = vgrad(c, 0, SH, [[0, '#13223F'], [1, '#070D1B']]); c.fillRect(0, 0, SW, SH);
  text(c, '6:17', 40, 56, 34, BOLD, '#E8EEFF');
  text(c, '55°', 920, 56, 30, SANS, '#9FB2D8', 'right');
  const n = ADS.length;
  const i0 = Math.floor(st.card), f = st.card - i0;
  for (let k = 0; k <= 1; k++) {
    const idx = ((i0 + k) % n + n) % n;
    const x = 40 + (k - f) * 920; // `card` arrives already eased
    if (x > SW || x < -900) continue;
    c.save(); c.translate(x, 76); ADS[idx]!(c, 880, 340); c.restore();
    // the label Amazon's page names: "marked with Sponsored at the bottom of the screen"
    const g = st.glow ?? 0;
    c.save(); c.translate(x + 752, 76 + 340 - 20); const s = 1 + 0.3 * g; c.scale(s, s);
    rr(c, -52, -22, 148, 36, 18); fill(c, g > 0.05 ? '#FFFFFF' : 'rgba(5,8,16,0.72)');
    text(c, 'Sponsored', 22, 4, 22, BOLD, g > 0.05 ? '#0B1222' : '#FFFFFF', 'center');
    c.restore();
  }
  for (let d = 0; d < n; d++) { c.fillStyle = d === ((Math.round(st.card) % n) + n) % n ? '#E8EEFF' : 'rgba(232,238,255,0.25)'; c.beginPath(); c.arc(SW / 2 - 45 + d * 30, 448, 6, 0, TAU); c.fill(); }
  if (st.touch !== undefined && st.touch > 0 && st.touch < 1) {
    const x = lerp(700, 220, ease.inOutCubic(st.touch));
    c.fillStyle = `rgba(255,255,255,${0.55 * Math.sin(Math.PI * st.touch)})`; c.beginPath(); c.arc(x, 250, 38, 0, TAU); c.fill();
    c.strokeStyle = `rgba(255,255,255,${0.8 * Math.sin(Math.PI * st.touch)})`; c.lineWidth = 4; c.beginPath(); c.arc(x, 250, 54, 0, TAU); c.stroke();
  }
}

function weatherScreen(c: C, p: number) {
  c.fillStyle = '#161A22'; c.fillRect(0, 0, SW, SH);
  c.fillStyle = 'rgba(232,180,60,0.16)'; c.beginPath(); c.arc(360, 138, 118, 0, TAU); c.fill();
  c.fillStyle = 'rgba(120,132,150,0.2)'; cloudShape(c, 530 + 10 * Math.sin(p * 2), 360, 150); c.fill();
  text(c, 'Weather', 40, 66, 34, BOLD, BLUE);
  text(c, '6:17 AM', 920, 66, 32, SANS, GREY, 'right');
  c.fillStyle = '#F3B33E'; c.beginPath(); c.arc(96, 164, 30, 0, TAU); c.fill();
  c.fillStyle = '#C9CFD8'; cloudShape(c, 128, 190, 40); c.fill();
  text(c, '55°', 214, 222, 96, BLACK, INK);
  text(c, 'Partly cloudy', 40, 300, 42, BOLD, '#F6CF74');
  text(c, 'High 68°   Low 54°', 40, 346, 32, SANS, GREY);
  text(c, 'Rain 40%', 40, 386, 32, SANS, BLUE);
  const days: [string, string, string, string][] = [['Fri', '73°', '50°', 'storm'], ['Sat', '81°', '52°', 'sun'], ['Sun', '82°', '54°', 'part'], ['Mon', '75°', '57°', 'storm'], ['Tue', '61°', '52°', 'storm']];
  days.forEach(([d, hi, lo, icon], i) => {
    const a = ease.outCubic(clamp(p * 3 - i * 0.25));
    const x = 494 + i * 86, y = 88 + (1 - a) * 40;
    c.save(); c.globalAlpha *= a;
    rr(c, x, y, 78, 272, 6); c.strokeStyle = 'rgba(150,160,180,0.3)'; c.lineWidth = 2; c.stroke();
    text(c, d, x + 39, y + 36, 32, SANS, BLUE, 'center');
    if (icon === 'sun') { c.fillStyle = '#F3B33E'; c.beginPath(); c.arc(x + 39, y + 92, 18, 0, TAU); c.fill(); }
    else { c.fillStyle = '#8C96A6'; cloudShape(c, x + 39, y + 90, 22); c.fill(); if (icon === 'storm') { c.fillStyle = '#F6CF45'; c.beginPath(); c.moveTo(x + 42, y + 96); c.lineTo(x + 30, y + 122); c.lineTo(x + 39, y + 120); c.lineTo(x + 32, y + 142); c.lineTo(x + 52, y + 112); c.lineTo(x + 42, y + 114); c.closePath(); c.fill(); } else { c.fillStyle = '#F3B33E'; c.beginPath(); c.arc(x + 25, y + 80, 11, 0, TAU); c.fill(); } }
    text(c, hi, x + 39, y + 176, 34, SANS, INK, 'center');
    text(c, lo, x + 39, y + 216, 28, SANS, GREY, 'center');
    c.restore();
  });
}

function homeScreen(c: C, p: number, lamp = 0) {
  c.fillStyle = '#17130F'; c.fillRect(0, 0, SW, SH);
  text(c, 'Home Assistant', 40, 66, 36, BOLD, '#FFCF8F');
  text(c, '6:17 AM', 920, 66, 30, SANS, GREY, 'right');
  const tiles: [string, string, boolean][] = [['Living room', lamp > 0.5 ? 'On' : 'Off', lamp > 0.5], ['Kitchen', 'Off', false], ['Thermostat', '70°', true], ['Front door', 'Locked', false], ['Porch camera', 'Live', true], ['Washer', 'Done', false]];
  tiles.forEach(([n, v, on], i) => {
    const a = ease.outBack(clamp(p * 2.6 - i * 0.16));
    const x = 40 + (i % 3) * 298, y = 100 + Math.floor(i / 3) * 174;
    c.save(); c.translate(x + 141, y + 79); c.scale(a, a); c.globalAlpha *= clamp(a);
    rr(c, -141, -79, 282, 158, 22); fill(c, on ? '#4A3218' : '#27211B');
    c.fillStyle = on ? '#FFB547' : '#5E5246'; c.beginPath(); c.arc(-96, -30, 22, 0, TAU); c.fill();
    text(c, n, -116, 26, 30, SANS, INK);
    text(c, v, -116, 60, 26, BOLD, on ? '#FFCF8F' : GREY);
    c.restore();
  });
}

function listenScreen(c: C, st: Extract<ScreenState, { k: 'listen' }>, t: number) {
  c.fillStyle = vgrad(c, 0, SH, [[0, '#1C140F'], [1, '#0F0B09']]); c.fillRect(0, 0, SW, SH);
  text(c, st.time ?? '6:18', SW / 2, 180, 130, BLACK, '#F3EDE4', 'center');
  if (st.heard) text(c, st.heard, SW / 2, 262, 40, SANS, '#C9BBAA', 'center');
  for (let i = 0; i < 48; i++) {
    const x = 120 + i * 15;
    const h = 10 + st.level * (20 + 70 * Math.abs(Math.sin(i * 0.7 + t * 9)) * (0.4 + 0.6 * hash(i, Math.floor(t * 15), 5))) * Math.sin((Math.PI * (i + 0.5)) / 48);
    rr(c, x, 390 - h / 2, 9, h, 4); fill(c, i % 2 ? '#FFB547' : '#FF8A3D');
  }
}

function answerScreen(c: C, p: number) {
  c.fillStyle = vgrad(c, 0, SH, [[0, '#2A1C10'], [1, '#160F0A']]); c.fillRect(0, 0, SW, SH);
  text(c, 'Your Home Assistant', SW / 2, 86, 30, SANS, '#C9A57E', 'center');
  text(c, 'Living room lights', SW / 2, 196, 66, BOLD, '#FFF3E2', 'center');
  const on = ease.inOutCubic(clamp(p * 2));
  rr(c, SW / 2 - 130, 250, 260, 128, 64); fill(c, on > 0.5 ? '#FF9A3C' : '#4A4038');
  c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(SW / 2 - 66 + 132 * on, 314, 52, 0, TAU); c.fill();
  text(c, on > 0.5 ? 'ON' : 'OFF', SW / 2, 434, 36, BLACK, on > 0.5 ? '#FFCF8F' : GREY, 'center', 4);
}

function musicScreen(c: C, p: number) {
  const g = c.createLinearGradient(0, 0, SW, SH); g.addColorStop(0, '#5B1F33'); g.addColorStop(1, '#2A0E22');
  c.fillStyle = g; c.fillRect(0, 0, SW, SH);
  // our own cover art: a setting sun over stripes
  c.save(); rr(c, 610, 76, 290, 290, 18); c.clip();
  c.fillStyle = vgrad(c, 76, 366, [[0, '#2E1A52'], [1, '#C2452D']]); c.fillRect(610, 76, 290, 290);
  c.fillStyle = '#FFB547'; c.beginPath(); c.arc(755, 236, 82, 0, TAU); c.fill();
  c.fillStyle = '#2A0E22'; for (let i = 0; i < 7; i++) c.fillRect(610, 248 + i * 17, 290, 3 + i * 1.3);
  c.restore();
  statusBar(c);
  text(c, 'Playing  ·  Music Assistant', 40, 152, 32, SANS, BLUE);
  text(c, 'Slow Tide', 40, 226, 52, BOLD, '#F4F1F6');
  text(c, 'The Porch Lights', 40, 284, 38, SANS, '#B9A8B8');
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(40, 396, 880, 5);
  c.fillStyle = BLUE; c.fillRect(40, 396, 880 * (0.22 + 0.12 * p), 5);
  const btn = (x: number, kind: string) => {
    rr(c, x, 408, 96, 56, 4); fill(c, '#3A3F4B');
    c.fillStyle = BLUE;
    if (kind === 'pause') { c.fillRect(x + 33, 421, 10, 30); c.fillRect(x + 53, 421, 10, 30); }
    else { const d = kind === 'next' ? 1 : -1; c.beginPath(); c.moveTo(x + 48 - d * 16, 421); c.lineTo(x + 48 + d * 10, 436); c.lineTo(x + 48 - d * 16, 451); c.closePath(); c.fill(); c.fillRect(d > 0 ? x + 60 : x + 28, 421, 8, 30); }
  };
  btn(322, 'prev'); btn(432, 'pause'); btn(542, 'next');
}

function sunriseScreen(c: C, p: number, time = '6:30') {
  const k = clamp(p);
  const top = k < 0.5 ? lerpHex('#14070B', '#7A2A1E', k * 2) : lerpHex('#7A2A1E', '#E9A857', (k - 0.5) * 2);
  const bot = k < 0.5 ? lerpHex('#2A0A0C', '#D2542A', k * 2) : lerpHex('#D2542A', '#FFE3A8', (k - 0.5) * 2);
  c.fillStyle = vgrad(c, 0, SH, [[0, top], [1, bot]]); c.fillRect(0, 0, SW, SH);
  const sy = lerp(560, 250, ease.outCubic(k));
  const g = c.createRadialGradient(SW / 2, sy, 20, SW / 2, sy, 280); g.addColorStop(0, 'rgba(255,240,200,0.95)'); g.addColorStop(0.3, 'rgba(255,200,110,0.55)'); g.addColorStop(1, 'rgba(255,170,90,0)');
  c.fillStyle = g; c.fillRect(0, 0, SW, SH);
  c.fillStyle = '#FFF2CC'; c.beginPath(); c.arc(SW / 2, sy, 92, 0, TAU); c.fill();
  text(c, time, SW / 2, 170, 120, BLACK, k > 0.7 ? '#3A1608' : '#FFF0E0', 'center');
}

function alarmScreen(c: C, st: Extract<ScreenState, { k: 'alarm' }>) {
  c.fillStyle = '#151920'; c.fillRect(0, 0, SW, SH);
  text(c, 'Wake up', SW / 2, 80, 50, BOLD, BLUE, 'center');
  const tm = st.time ?? '6:18';
  c.font = font(BLACK, 196); const w = c.measureText(tm).width;
  const x = SW / 2 - (w + 90) / 2;
  text(c, tm, x, 290, 196, BLACK, INK);
  text(c, 'AM', x + w + 22, 290, 52, BOLD, BLUE);
  const pr = st.press ?? 0;
  rr(c, 40, 330 + 4 * pr, 428, 120, 28); fill(c, pr > 0.5 ? '#8ECBFF' : '#4FB0F8');
  text(c, 'Stop', 254, 405 + 4 * pr, 46, BOLD, '#0E1420', 'center');
  rr(c, 492, 330, 428, 120, 28); fill(c, '#323743');
  text(c, 'Snooze 9 min', 706, 405, 42, SANS, INK, 'center');
}

function privacyScreen(c: C, p: number) {
  c.fillStyle = '#1B100E'; c.fillRect(0, 0, SW, SH);
  const side = ['Display', 'Sound', 'Alarms', 'Connections', 'Privacy', 'General'];
  side.forEach((s, i) => {
    const y = 50 + i * 62;
    if (s === 'Privacy') { rr(c, 12, y - 30, 222, 54, 12); fill(c, '#F2603F'); }
    text(c, s, 70, y + 8, 26, s === 'Privacy' ? BOLD : SANS, s === 'Privacy' ? '#1B100E' : '#B39C93');
  });
  rr(c, 248, 14, 700, 452, 20); fill(c, '#2A1A17');
  text(c, 'Privacy & Security', 276, 62, 40, BOLD, '#F3E6DF');
  const rows: [string, string, number][] = [['SSH', 'Off until you switch it on, keys only', 0], ['Camera on the network', 'Off unless something is watching', 0], ['Home Assistant link', "Encrypted with this device's key", 1], ['Certificate checks', 'For updates and downloads', 1]];
  rows.forEach(([a, b, on], i) => {
    const q = ease.outCubic(clamp(p * 3 - i * 0.45));
    const y = 122 + i * 88;
    c.save(); c.globalAlpha *= q; c.translate((1 - q) * 40, 0);
    text(c, a, 276, y, 32, SANS, '#F1E2DA');
    text(c, b, 276, y + 32, 23, SANS, '#A88E84');
    rr(c, 842, y - 18, 78, 40, 20); fill(c, on ? '#F2603F' : '#4A3A36');
    c.fillStyle = '#FFF3EE'; c.beginPath(); c.arc(on ? 900 : 862, y + 2, 15, 0, TAU); c.fill();
    c.restore();
  });
}

function lerpHex(a: string, b: string, k: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, clamp(k)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/** Draw the screen content in 960x480 logical px (the caller sets the transform and clips). */
export function drawScreen(c: C, st: ScreenState, t: number) {
  switch (st.k) {
    case 'off': c.fillStyle = '#05060A'; c.fillRect(0, 0, SW, SH); break;
    case 'ads': adsScreen(c, st); break;
    case 'clock': clockFace(c, st, t); break;
    case 'weather': weatherScreen(c, st.p); break;
    case 'home': homeScreen(c, st.p, st.lamp); break;
    case 'listen': listenScreen(c, st, t); break;
    case 'answer': answerScreen(c, st.p); break;
    case 'music': musicScreen(c, st.p); break;
    case 'cameras': camerasScreen(c, st.p, t); break;
    case 'sunrise': sunriseScreen(c, st.p, st.time); break;
    case 'alarm': alarmScreen(c, st); break;
    case 'privacy': privacyScreen(c, st.p); break;
    case 'wipe': wipeScreen(c, st.p); break;
  }
}

function wipeScreen(c: C, p: number) {
  c.fillStyle = '#0A0C10'; c.fillRect(0, 0, SW, SH);
  const k = clamp(p);
  text(c, 'Erasing user data…', SW / 2, 190, 52, BOLD, '#E6E9F0', 'center');
  rr(c, 180, 250, 600, 34, 17); fill(c, '#23262E');
  rr(c, 180, 250, Math.max(34, 600 * k), 34, 17); fill(c, '#E5523B');
  text(c, `${Math.round(100 * k)}%`, SW / 2, 370, 64, BLACK, '#FF8A73', 'center');
}
