// Our own illustrations for the Immich Short: holiday "photos" (never real photos), faces, a street map. Each picture is painted
// once into a small canvas at build time and only copied afterwards, so a frame stays cheap in software rendering.
import { hash, TAU } from '@engine/util';

export type C = CanvasRenderingContext2D;
export const PW = 480, PH = 360;

export function paint(w: number, h: number, draw: (c: C) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  draw(c);
  return cv;
}

const fillR = (c: C, x: number, y: number, w: number, h: number, col: string, r = 0) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const disc = (c: C, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const oval = (c: C, x: number, y: number, rx: number, ry: number, col: string, rot = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); };
function poly(c: C, col: string, ...p: number[]) {
  c.fillStyle = col; c.beginPath(); c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.closePath(); c.fill();
}
function sky(c: C, top: string, bottom: string, w = PW, h = PH) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g; c.fillRect(0, 0, w, h);
}
function flakes(c: C, seed: number, n: number, w = PW, h = PH, col = 'rgba(255,255,255,0.95)') {
  for (let i = 0; i < n; i++) disc(c, hash(i, seed, 1) * w, hash(i, seed, 2) * h, 1.6 + 3.4 * hash(i, seed, 3), col);
}
function pine(c: C, x: number, y: number, h: number, col: string, snow = true) {
  fillR(c, x - h * 0.04, y - h * 0.12, h * 0.08, h * 0.14, '#5A3B28');
  for (let k = 0; k < 3; k++) {
    const by = y - h * 0.1 - k * h * 0.24, hw = h * (0.34 - k * 0.07), th = h * 0.36;
    poly(c, col, x - hw, by, x + hw, by, x, by - th);
    if (snow) poly(c, 'rgba(255,255,255,0.85)', x - hw * 0.34, by - th * 0.66, x + hw * 0.34, by - th * 0.66, x, by - th);
  }
}
function snowGround(c: C, y: number, near = '#F6FAFF', far = '#DCE9F8') {
  c.fillStyle = far; c.beginPath(); c.moveTo(0, y - 30); c.bezierCurveTo(120, y - 80, 260, y - 10, PW, y - 44); c.lineTo(PW, PH); c.lineTo(0, PH); c.closePath(); c.fill();
  c.fillStyle = near; c.beginPath(); c.moveTo(0, y + 8); c.bezierCurveTo(150, y - 30, 320, y + 40, PW, y - 4); c.lineTo(PW, PH); c.lineTo(0, PH); c.closePath(); c.fill();
}

/** A golden dog sitting in the snow with a red scarf. */
function goldenDog(c: C, x: number, y: number, s: number) {
  c.save(); c.translate(x, y); c.scale(s, s);
  oval(c, 4, 4, 96, 16, 'rgba(70,100,150,0.25)');
  oval(c, 62, -28, 42, 15, '#C9822F', -0.5); // tail
  oval(c, 8, -52, 62, 58, '#E09A3E'); // body
  oval(c, -4, -44, 34, 46, '#F2BE6E'); // chest
  for (const dx of [-32, 16]) { fillR(c, dx - 13, -34, 26, 36, '#E09A3E', 12); oval(c, dx, 0, 18, 9, '#F2BE6E'); }
  oval(c, -6, -130, 50, 46, '#E8A547'); // head
  oval(c, -52, -126, 18, 36, '#B86F25', 0.35); oval(c, 40, -128, 18, 36, '#B86F25', -0.35); // floppy ears
  oval(c, -8, -112, 30, 24, '#F6CB85'); // muzzle
  oval(c, -9, -122, 13, 9, '#2B1D18'); // nose
  c.strokeStyle = '#2B1D18'; c.lineWidth = 3; c.beginPath(); c.moveTo(-9, -115); c.lineTo(-9, -106); c.stroke();
  c.beginPath(); c.arc(-18, -106, 9, 0.1, Math.PI * 0.8); c.stroke(); c.beginPath(); c.arc(0, -106, 9, Math.PI * 0.2, Math.PI * 0.9); c.stroke();
  oval(c, -9, -96, 9, 11, '#FF7A8A'); // tongue
  for (const ex of [-27, 13]) { disc(c, ex, -142, 6.5, '#2B1D18'); disc(c, ex - 2, -144.5, 2.2, '#FFFFFF'); }
  // scarf
  c.fillStyle = '#E2465A'; c.beginPath(); c.moveTo(-46, -96); c.quadraticCurveTo(-6, -70, 36, -98); c.lineTo(38, -84); c.quadraticCurveTo(-6, -54, -48, -82); c.closePath(); c.fill();
  poly(c, '#C8354A', 20, -76, 44, -78, 50, -34, 30, -32);
  for (let k = 0; k < 4; k++) fillR(c, 31 + k * 5, -33, 2.5, 10, '#F7E6E8');
  c.restore();
}

/** A husky mid-jump with snow spraying. */
function husky(c: C, x: number, y: number, s: number) {
  c.save(); c.translate(x, y); c.scale(s, s); c.rotate(-0.18);
  oval(c, 8, -58, 86, 40, '#5B6478'); // body
  oval(c, 4, -40, 66, 22, '#F4F6FA'); // belly
  c.strokeStyle = '#5B6478'; c.lineWidth = 20; c.lineCap = 'round';
  c.beginPath(); c.moveTo(56, -46); c.lineTo(100, -14); c.moveTo(30, -36); c.lineTo(56, -2); c.moveTo(-40, -44); c.lineTo(-92, -28); c.moveTo(-26, -34); c.lineTo(-66, -6); c.stroke();
  c.strokeStyle = '#F4F6FA'; c.lineWidth = 14; c.beginPath(); c.moveTo(96, -17); c.lineTo(102, -12); c.moveTo(54, -5); c.lineTo(58, 0); c.stroke();
  c.strokeStyle = '#5B6478'; c.lineWidth = 22; c.beginPath(); c.moveTo(76, -70); c.quadraticCurveTo(128, -100, 98, -122); c.stroke();
  oval(c, -76, -92, 42, 38, '#4A5266'); // head
  oval(c, -84, -82, 30, 26, '#F4F6FA'); // face mask
  poly(c, '#4A5266', -112, -112, -104, -156, -82, -126); poly(c, '#4A5266', -70, -128, -46, -152, -42, -106);
  poly(c, '#E5A3AC', -104, -122, -101, -143, -90, -127);
  oval(c, -110, -82, 12, 9, '#1D2130');
  for (const [ex, ey] of [[-96, -98], [-70, -100]] as const) { disc(c, ex, ey, 6, '#7FD8FF'); disc(c, ex, ey, 3, '#15202E'); }
  oval(c, -100, -66, 8, 12, '#FF7A8A', 0.3);
  c.restore();
  for (let i = 0; i < 26; i++) disc(c, x - 70 * s + hash(i, 5) * 150 * s, y - 10 * s + hash(i, 6) * 26 * s, 2 + 6 * hash(i, 7), 'rgba(255,255,255,0.95)');
}

/** A small brown pup, front view, one paw up. */
function pup(c: C, x: number, y: number, s: number) {
  c.save(); c.translate(x, y); c.scale(s, s);
  oval(c, 0, 2, 70, 12, 'rgba(70,100,150,0.25)');
  oval(c, 0, -46, 48, 50, '#8A5A3B');
  oval(c, 0, -36, 26, 36, '#F3E3CF');
  fillR(c, -34, -30, 22, 32, '#8A5A3B', 10); oval(c, -23, 0, 15, 8, '#F3E3CF');
  oval(c, 30, -40, 12, 22, '#8A5A3B', -0.9); disc(c, 44, -54, 12, '#F3E3CF');
  disc(c, 0, -112, 42, '#9A6645');
  oval(c, -38, -126, 16, 30, '#6E452C', 0.7); oval(c, 38, -126, 16, 30, '#6E452C', -0.7);
  oval(c, 0, -96, 24, 19, '#F3E3CF'); oval(c, 0, -104, 10, 7, '#2B1D18');
  for (const ex of [-16, 16]) { disc(c, ex, -120, 6, '#2B1D18'); disc(c, ex - 2, -122, 2, '#FFFFFF'); }
  oval(c, 0, -87, 7, 9, '#FF7A8A');
  fillR(c, -30, -80, 60, 12, '#2E9C8A', 6); disc(c, 0, -66, 7, '#FFCB47');
  c.restore();
}

function dogSnow(c: C, v: number) {
  sky(c, v === 1 ? '#7FA9D8' : '#9EC6EA', '#E6F1FC');
  for (let i = 0; i < 6; i++) pine(c, 30 + i * 92 + (v * 23) % 40, 238 + (i % 2) * 14, 110 + 40 * hash(i, v), i % 2 ? '#2F6B55' : '#3C7E66');
  snowGround(c, 270);
  if (v === 0) goldenDog(c, 236, 326, 1.18);
  else if (v === 1) husky(c, 252, 300, 1.12);
  else pup(c, 232, 328, 1.35);
  flakes(c, 11 + v, 60);
}

function cake(c: C) {
  sky(c, '#5B2F55', '#8C4668');
  for (let i = 0; i < 40; i++) fillR(c, hash(i, 21) * PW, hash(i, 22) * 200, 9, 5, ['#FFCB47', '#7BF1C4', '#FF7A5C', '#F5FAF6'][i % 4]!, 2);
  fillR(c, 0, 270, PW, 90, '#A86B3F'); fillR(c, 0, 270, PW, 12, '#C4875A');
  oval(c, 240, 290, 170, 26, '#E9EEF2');
  fillR(c, 110, 190, 260, 96, '#F6A8B5', 14); fillR(c, 140, 128, 200, 70, '#FFF1E1', 12);
  c.fillStyle = '#FF6F91';
  c.beginPath(); c.moveTo(110, 200);
  for (let x = 110; x <= 370; x += 26) c.quadraticCurveTo(x + 13, 232 + 8 * ((x / 26) % 2), x + 26, 200);
  c.lineTo(370, 188); c.lineTo(110, 188); c.closePath(); c.fill();
  for (let i = 0; i < 5; i++) {
    const x = 168 + i * 36;
    fillR(c, x - 6, 84, 12, 48, i % 2 ? '#7BF1C4' : '#FFCB47', 4);
    oval(c, x, 72, 8, 14, '#FFD45E'); oval(c, x, 76, 4, 7, '#FF7A2E');
  }
  for (let i = 0; i < 12; i++) disc(c, 122 + i * 22, 250, 6, '#FFF1E1');
}

function snowman(c: C) {
  sky(c, '#1F3A66', '#5B7DB5');
  disc(c, 390, 70, 34, '#FFF4C9'); disc(c, 404, 60, 30, '#3A5A8C');
  for (let i = 0; i < 4; i++) pine(c, 40 + i * 140, 260, 120, '#23485A');
  snowGround(c, 280);
  disc(c, 240, 280, 66, '#F6FAFF'); disc(c, 240, 190, 48, '#FFFFFF'); disc(c, 240, 122, 36, '#FFFFFF');
  c.strokeStyle = '#6B4A2E'; c.lineWidth = 6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(196, 186); c.lineTo(138, 148); c.moveTo(150, 156); c.lineTo(146, 136); c.moveTo(284, 186); c.lineTo(344, 160); c.moveTo(326, 168); c.lineTo(340, 188); c.stroke();
  for (const y of [178, 204, 262]) disc(c, 240, y, 6, '#1E2430');
  for (const x of [228, 252]) disc(c, x, 114, 4.5, '#1E2430');
  poly(c, '#FF8A33', 240, 122, 240, 134, 282, 130);
  fillR(c, 204, 148, 74, 16, '#E2465A', 8); fillR(c, 258, 156, 18, 46, '#C8354A', 6);
  fillR(c, 206, 84, 68, 12, '#1E2430', 4); fillR(c, 218, 48, 44, 40, '#1E2430', 6);
  flakes(c, 31, 70);
}

export interface FaceSpec { bg: [string, string]; skin: string; hair: string; top: string; kind: 'grandma' | 'kid' | 'dad' | 'mom' }
export const FACES: Record<'grandma' | 'kid' | 'dad' | 'mom', FaceSpec> = {
  grandma: { bg: ['#C9866B', '#E3A98A'], skin: '#F3C9A6', hair: '#E9E7EE', top: '#2E9C8A', kind: 'grandma' },
  kid: { bg: ['#4E7CC4', '#7FA6E3'], skin: '#F6C7A0', hair: '#7A4A2A', top: '#FFCB47', kind: 'kid' },
  dad: { bg: ['#3C7A5A', '#67A27E'], skin: '#D9A176', hair: '#3A2A22', top: '#FF7A5C', kind: 'dad' },
  mom: { bg: ['#6E4E9E', '#9478C2'], skin: '#B57752', hair: '#24181B', top: '#F5FAF6', kind: 'mom' },
};

/** A bust in a 300 x 300 square, centred at (150, 140); `bg` false leaves the background clear (to place the person in a photo). */
function bust(c: C, f: FaceSpec, bg = true) {
  if (bg) {
    sky(c, f.bg[0], f.bg[1], 300, 300);
    for (let i = 0; i < 8; i++) disc(c, hash(i, 41) * 300, hash(i, 42) * 120, 10 + 20 * hash(i, 43), 'rgba(255,255,255,0.10)');
  }
  oval(c, 150, 310, 118, 92, f.top);
  fillR(c, 128, 176, 44, 46, f.skin, 16);
  if (f.kind === 'mom') { for (let i = 0; i < 14; i++) { const a = Math.PI * (0.85 + 1.3 * (i / 13)); disc(c, 150 + Math.cos(a) * 80, 128 + Math.sin(a) * 82, 30, f.hair); } }
  if (f.kind === 'grandma') { disc(c, 150, 44, 34, f.hair); oval(c, 150, 116, 80, 74, f.hair); }
  oval(c, 150, 136, 66, 72, f.skin);
  disc(c, 84, 140, 14, f.skin); disc(c, 216, 140, 14, f.skin);
  if (f.kind === 'grandma') {
    c.fillStyle = f.hair; c.beginPath(); c.moveTo(86, 122); c.quadraticCurveTo(110, 62, 176, 68); c.quadraticCurveTo(214, 78, 216, 124); c.quadraticCurveTo(184, 90, 150, 92); c.quadraticCurveTo(110, 94, 86, 122); c.fill();
    c.strokeStyle = '#C79A3A'; c.lineWidth = 4;
    for (const x of [124, 176]) { c.beginPath(); c.arc(x, 134, 19, 0, TAU); c.stroke(); }
    c.beginPath(); c.moveTo(143, 132); c.lineTo(157, 132); c.stroke();
  }
  if (f.kind === 'kid') {
    c.fillStyle = f.hair; c.beginPath(); c.arc(150, 118, 68, Math.PI, 0); c.fill();
    c.fillStyle = '#E2465A'; c.beginPath(); c.moveTo(82, 110); c.quadraticCurveTo(88, 40, 150, 40); c.quadraticCurveTo(212, 40, 218, 110); c.closePath(); c.fill();
    fillR(c, 80, 100, 140, 22, '#F5FAF6', 10); disc(c, 150, 38, 18, '#F5FAF6');
  }
  if (f.kind === 'dad') {
    c.fillStyle = f.hair; c.beginPath(); c.moveTo(84, 128); c.quadraticCurveTo(84, 56, 150, 58); c.quadraticCurveTo(222, 58, 216, 128); c.quadraticCurveTo(200, 90, 150, 92); c.quadraticCurveTo(98, 92, 84, 128); c.fill();
    c.beginPath(); c.moveTo(92, 150); c.quadraticCurveTo(100, 226, 150, 224); c.quadraticCurveTo(200, 226, 208, 150); c.quadraticCurveTo(186, 186, 150, 178); c.quadraticCurveTo(114, 186, 92, 150); c.fill();
  }
  if (f.kind === 'mom') { c.fillStyle = f.hair; c.beginPath(); c.moveTo(84, 130); c.quadraticCurveTo(96, 60, 164, 66); c.quadraticCurveTo(210, 76, 218, 130); c.quadraticCurveTo(178, 92, 84, 130); c.fill(); disc(c, 208, 172, 9, '#FFCB47'); disc(c, 92, 172, 9, '#FFCB47'); }
  for (const x of [124, 176]) { disc(c, x, 134, 7, '#2B1D18'); disc(c, x - 2, 131.5, 2.4, '#FFFFFF'); }
  oval(c, 112, 164, 13, 8, 'rgba(232,90,100,0.35)'); oval(c, 188, 164, 13, 8, 'rgba(232,90,100,0.35)');
  c.strokeStyle = 'rgba(70,35,25,0.55)'; c.lineWidth = 4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(150, 140); c.quadraticCurveTo(142, 158, 152, 162); c.stroke();
  c.strokeStyle = f.kind === 'dad' ? '#F3E3CF' : '#8A2F33'; c.lineWidth = 5;
  c.beginPath(); c.arc(150, 170, 20, 0.2, Math.PI - 0.2); c.stroke();
}

function portrait(c: C, f: FaceSpec) {
  const face = paint(300, 300, (k) => bust(k, f));
  sky(c, f.bg[0], f.bg[1]);
  c.drawImage(face, 60, 0, 360, 360);
}

function tree(c: C) {
  sky(c, '#14233D', '#2B3E63');
  fillR(c, 0, 300, PW, 60, '#7A4B32');
  fillR(c, 222, 280, 36, 30, '#5A3B28');
  for (let k = 0; k < 3; k++) { const by = 282 - k * 66, hw = 130 - k * 30; poly(c, k % 2 ? '#2E7D5B' : '#256B4D', 240 - hw, by, 240 + hw, by, 240, by - 104); }
  for (let i = 0; i < 26; i++) { const y = 110 + hash(i, 51) * 160, hw = (y - 60) * 0.45; disc(c, 240 - hw + 2 * hw * hash(i, 52), y, 8, ['#FF7A5C', '#FFCB47', '#7BF1C4', '#8FB8FF'][i % 4]!); }
  c.fillStyle = '#FFCB47'; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 12 : 28; c.lineTo(240 + Math.cos(a) * r, 52 + Math.sin(a) * r); }
  c.closePath(); c.fill();
  for (const [x, w, col] of [[96, 74, '#E2465A'], [330, 64, '#FFCB47'], [390, 52, '#7BF1C4']] as const) { fillR(c, x, 318 - w * 0.6, w, w * 0.6, col, 6); fillR(c, x + w / 2 - 6, 318 - w * 0.6, 12, w * 0.6, '#F5FAF6'); }
}

function beach(c: C) {
  sky(c, '#F48F6B', '#FFD79A');
  disc(c, 250, 196, 70, '#FFF0B3');
  fillR(c, 0, 196, PW, 80, '#3C8CA8'); for (let i = 0; i < 6; i++) fillR(c, 190 + i * 9, 206 + i * 11, 120 - i * 14, 4, 'rgba(255,240,180,0.8)', 2);
  fillR(c, 0, 268, PW, 92, '#F2D39A');
  c.strokeStyle = '#7A4B32'; c.lineWidth = 7; c.beginPath(); c.moveTo(110, 318); c.lineTo(96, 228); c.stroke();
  c.fillStyle = '#E2465A'; c.beginPath(); c.arc(96, 232, 60, Math.PI * 1.05, Math.PI * 1.95); c.closePath(); c.fill();
  c.fillStyle = '#F5FAF6'; c.beginPath(); c.moveTo(96, 232); c.arc(96, 232, 60, Math.PI * 1.35, Math.PI * 1.6); c.closePath(); c.fill();
}

function mountain(c: C) {
  sky(c, '#6FA8DC', '#D6ECFA');
  poly(c, '#6E6A8F', 0, 300, 140, 96, 280, 300); poly(c, '#857FA5', 150, 300, 330, 60, 480, 300);
  poly(c, '#FFFFFF', 108, 143, 140, 96, 172, 142, 154, 134, 140, 150, 126, 136); poly(c, '#FFFFFF', 292, 111, 330, 60, 368, 112, 346, 102, 330, 122, 312, 104);
  fillR(c, 0, 296, PW, 64, '#4E8B5F');
  for (let i = 0; i < 7; i++) pine(c, 30 + i * 74, 330, 80 + 20 * hash(i, 61), '#2F6B4A', false);
}

function fireworks(c: C) {
  sky(c, '#0E1330', '#2A2350');
  for (const [x, y, r, col, s] of [[150, 120, 92, '#FF7A5C', 1], [340, 96, 70, '#7BF1C4', 2], [300, 210, 56, '#FFCB47', 3]] as const) {
    c.strokeStyle = col; c.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU, r1 = r * (0.75 + 0.3 * hash(i, s, 71));
      c.lineWidth = 4; c.beginPath(); c.moveTo(x + Math.cos(a) * r1 * 0.35, y + Math.sin(a) * r1 * 0.35); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.stroke();
      disc(c, x + Math.cos(a) * r1 * 1.12, y + Math.sin(a) * r1 * 1.12, 3, col);
    }
  }
  fillR(c, 0, 300, PW, 60, '#12152A');
  for (let i = 0; i < 12; i++) { const h = 30 + 60 * hash(i, 72); fillR(c, i * 42, 300 - h, 36, h, '#12152A'); for (let k = 0; k < 4; k++) if (hash(i, k, 73) > 0.4) fillR(c, i * 42 + 8 + (k % 2) * 14, 306 - h + (k >> 1) * 16, 6, 8, '#FFCB47'); }
}

function cocoa(c: C) {
  sky(c, '#6B3B2E', '#9C5A3C');
  for (let i = 0; i < 14; i++) disc(c, 20 + i * 34, 40 + 18 * Math.sin(i), 7, ['#FFCB47', '#FF7A5C', '#7BF1C4'][i % 3]!);
  fillR(c, 0, 270, PW, 90, '#C98E62');
  c.strokeStyle = '#F5FAF6'; c.lineWidth = 18; c.beginPath(); c.arc(318, 214, 40, -1.3, 1.3); c.stroke();
  fillR(c, 160, 150, 160, 140, '#F5FAF6', 24); fillR(c, 176, 140, 128, 30, '#5A2E1E', 15);
  for (const [x, y] of [[196, 140], [230, 150], [262, 136], [286, 150]] as const) fillR(c, x, y, 26, 18, '#FFF6EA', 7);
  c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 7; c.lineCap = 'round';
  for (const x of [200, 240, 280]) { c.beginPath(); c.moveTo(x, 118); c.bezierCurveTo(x - 20, 96, x + 20, 80, x, 52); c.stroke(); }
  fillR(c, 196, 204, 88, 22, '#FF7A5C', 11);
}

function city(c: C) {
  sky(c, '#1B2450', '#6B4F8C');
  disc(c, 92, 74, 28, '#FFF0C2');
  for (let i = 0; i < 11; i++) {
    const h = 90 + 170 * hash(i, 81), x = i * 46 - 6;
    fillR(c, x, 320 - h, 40, h, i % 2 ? '#232A45' : '#2D3556', 3);
    for (let y = 330 - h; y < 300; y += 20) for (let k = 0; k < 2; k++) if (hash(i, y, k) > 0.45) fillR(c, x + 7 + k * 17, y, 9, 10, '#FFD66B', 1);
  }
  fillR(c, 0, 320, PW, 40, '#151A30');
}

export type PhotoKey = 'dog0' | 'dog1' | 'dog2' | 'cake' | 'snowman' | 'grandma' | 'kid' | 'dad' | 'mom' | 'tree' | 'beach' | 'mountain' | 'fireworks' | 'cocoa' | 'city';

export function makePhotos(): Record<PhotoKey, HTMLCanvasElement> {
  const p = (draw: (c: C) => void) => paint(PW, PH, draw);
  return {
    dog0: p((c) => dogSnow(c, 0)), dog1: p((c) => dogSnow(c, 1)), dog2: p((c) => dogSnow(c, 2)),
    cake: p(cake), snowman: p(snowman),
    grandma: p((c) => portrait(c, FACES.grandma)), kid: p((c) => portrait(c, FACES.kid)), dad: p((c) => portrait(c, FACES.dad)), mom: p((c) => portrait(c, FACES.mom)),
    tree: p(tree), beach: p(beach), mountain: p(mountain), fireworks: p(fireworks), cocoa: p(cocoa), city: p(city),
  };
}

export function makeFaces(): Record<keyof typeof FACES, HTMLCanvasElement> {
  return { grandma: paint(300, 300, (c) => bust(c, FACES.grandma)), kid: paint(300, 300, (c) => bust(c, FACES.kid)), dad: paint(300, 300, (c) => bust(c, FACES.dad)), mom: paint(300, 300, (c) => bust(c, FACES.mom)) };
}

export function makeFigure(k: keyof typeof FACES): HTMLCanvasElement {
  return paint(300, 300, (c) => bust(c, FACES[k], false));
}

/** An illustrated street map (our own: no map provider's data or style). */
export function makeMap(w: number, h: number): HTMLCanvasElement {
  return paint(w, h, (c) => {
    fillR(c, 0, 0, w, h, '#E9F1E2');
    // sea on the right with a curved coast
    c.fillStyle = '#A8D6E8'; c.beginPath(); c.moveTo(w * 0.72, 0); c.bezierCurveTo(w * 0.62, h * 0.25, w * 0.86, h * 0.42, w * 0.74, h * 0.62); c.bezierCurveTo(w * 0.66, h * 0.8, w * 0.82, h * 0.9, w * 0.8, h); c.lineTo(w, h); c.lineTo(w, 0); c.closePath(); c.fill();
    c.strokeStyle = '#A8D6E8'; c.lineWidth = 18; c.beginPath(); c.moveTo(0, h * 0.2); c.bezierCurveTo(w * 0.2, h * 0.34, w * 0.34, h * 0.12, w * 0.7, h * 0.3); c.stroke();
    for (let i = 0; i < 9; i++) oval(c, hash(i, 91) * w * 0.66, hash(i, 92) * h, 30 + 60 * hash(i, 93), 22 + 40 * hash(i, 94), '#CBE6C1', hash(i, 95));
    const road = (pts: number[], lw: number, col: string) => {
      c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.beginPath(); c.moveTo(pts[0]!, pts[1]!);
      for (let i = 2; i + 3 < pts.length; i += 4) c.quadraticCurveTo(pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!);
      c.stroke();
    };
    for (const [pts, lw] of [[[0, h * 0.72, w * 0.3, h * 0.6, w * 0.52, h * 0.82, w * 0.66, h * 0.94, w * 0.76, h], 16], [[w * 0.1, 0, w * 0.22, h * 0.45, w * 0.46, h * 0.52, w * 0.6, h * 0.58, w * 0.7, h * 0.52], 12], [[0, h * 0.45, w * 0.18, h * 0.5, w * 0.34, h * 0.36, w * 0.5, h * 0.2, w * 0.56, 0], 10]] as const) {
      road([...pts], lw + 6, '#C9CFC2'); road([...pts], lw, '#FFFFFF');
    }
    for (let i = 0; i < 40; i++) { const x = hash(i, 96) * w * 0.62, y = hash(i, 97) * h; fillR(c, x, y, 16 + 14 * hash(i, 98), 10 + 10 * hash(i, 99), '#D7DECF', 3); }
  });
}
