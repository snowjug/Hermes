// The night stadium behind the board, in parallax layers: sky, floodlight towers with swaying beams, the stands with camera
// flashes, the pitch in perspective, the board's steel legs; and the board frame itself. Static layers are pre-rendered once.
import { W, H } from '@engine/gl';
import { F, font } from '@engine/type';
import { hash, TAU } from '@engine/util';
import { rgb, lab, rr } from '@kit/_ui';
import { AMBER, BONE, GREEN, RED, canvas, dot } from '@ep/led';

type C = CanvasRenderingContext2D;
export const CX = 470;
export const BOARD = { x: 44, y: 146, w: 852, h: 916 };
export const SCREEN = { x: 62, y: 246, w: 816, h: 798 };
export const WIDE = F.archivo(100, 900), BOLD = F.archivo(100, 700), COND = F.archivo(87.5, 900), COND_S = F.archivo(87.5, 700);

/** z: zoom of the board layer; x, y: camera offset (px at depth 1); rz: roll; ry: the board's yaw */
export interface Cam { z: number; x: number; y: number; rz?: number; ry?: number }
export interface Mood { glow: string; sky: string; skyA: number; /** 0..1: the crowd's camera flashes go off */ burst?: number }
export const NIGHT: Mood = { glow: '#BFD4FF', sky: '#1A2B55', skyA: 0 };
export const CHECK: Mood = { glow: '#8CFFD0', sky: '#0C4A33', skyA: 0.45 };
export const ALARM: Mood = { glow: '#FF6A5A', sky: '#5A0A10', skyA: 0.62 };
export const WARN: Mood = { glow: '#FFD27A', sky: '#4A2A04', skyA: 0.55 };

/** parallax transform: layers nearer than the board (f > 1) move and grow more, far ones less */
export function depth(c: C, cam: Cam, f: number) {
  const z = 1 + (cam.z - 1) * f;
  c.translate(CX, 640);
  c.rotate((cam.rz ?? 0) * f);
  c.scale(z, z);
  c.translate(-CX - cam.x * f, -640 - cam.y * f);
}

let skyC: HTMLCanvasElement | null = null, standC: HTMLCanvasElement | null = null, pitchC: HTMLCanvasElement | null = null;

function makeSky() {
  const [cv, c] = canvas(W + 200, H);
  const g = c.createLinearGradient(0, 0, 0, 1300);
  g.addColorStop(0, '#02040A'); g.addColorStop(0.55, '#07102A'); g.addColorStop(1, '#152347');
  c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
  for (let i = 0; i < 260; i++) {
    const x = hash(i, 1) * cv.width, y = hash(i, 2) * 900, r = 0.6 + 1.6 * hash(i, 3) ** 3;
    c.fillStyle = rgb('#DDE6FF', 0.15 + 0.5 * hash(i, 4));
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  return cv;
}

/** the far bowl: tiers of seats and crowd dots, with a lit rim */
function makeStands() {
  const [cv, c] = canvas(W + 300, 520);
  const mx = cv.width / 2;
  const bowl = (y: number, sag: number) => { c.beginPath(); c.moveTo(0, y - sag); c.quadraticCurveTo(mx, y + sag, cv.width, y - sag); };
  bowl(70, 40); c.lineTo(cv.width, 520); c.lineTo(0, 520); c.closePath();
  const g = c.createLinearGradient(0, 40, 0, 420);
  g.addColorStop(0, '#141D36'); g.addColorStop(1, '#070B16');
  c.fillStyle = g; c.fill();
  const cols = ['#3C4A78', '#5A6590', '#7A5B4A', '#2F6650', '#8B8FA8', '#6E3A44'];
  for (let row = 0; row < 11; row++) {
    const y = 96 + row * 26, sag = 40 - row * 2;
    for (let i = 0; i < 118; i++) {
      const u = (i + 0.5 * (row % 2)) / 118, x = u * cv.width;
      const yy = (1 - u) * (1 - u) * (y - sag) + 2 * u * (1 - u) * (y + sag) + u * u * (y - sag);
      if (hash(i, row, 7) < 0.14) continue;
      c.fillStyle = rgb(cols[Math.floor(hash(i, row, 8) * cols.length)]!, 0.35 + 0.4 * hash(i, row, 9));
      c.beginPath(); c.arc(x + 3 * (hash(i, row, 10) - 0.5), yy + 4 * (hash(i, row, 11) - 0.5), 4.2, 0, TAU); c.fill();
    }
    bowl(y + 13, sag); c.strokeStyle = 'rgba(150,170,230,0.10)'; c.lineWidth = 2; c.stroke();
  }
  bowl(70, 40); c.strokeStyle = 'rgba(180,200,255,0.55)'; c.lineWidth = 4; c.stroke();
  return cv;
}

function makePitch() {
  const [cv, c] = canvas(W + 400, 640);
  const vx = cv.width / 2, hy = -230;
  const g = c.createLinearGradient(0, 0, 0, 640);
  g.addColorStop(0, '#0B2418'); g.addColorStop(1, '#030A08');
  c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
  // mown stripes and lines receding to a vanishing point above the pitch
  let y = 0, h = 34, k = 0;
  while (y < 640) { if (k % 2) { c.fillStyle = 'rgba(90,200,140,0.055)'; c.fillRect(0, y, cv.width, h); } y += h; h *= 1.34; k++; }
  c.strokeStyle = 'rgba(230,240,255,0.30)'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(0, 8); c.lineTo(cv.width, 8);
  for (const bx of [-520, -40, vx, cv.width + 40, cv.width + 520]) { c.moveTo(vx + (bx - vx) * ((8 - hy) / (640 - hy)), 8); c.lineTo(bx, 640); }
  c.stroke();
  c.beginPath(); c.ellipse(vx, 250, 250, 70, 0, 0, TAU); c.stroke();
  return cv;
}

function floodBank(c: C, x: number, y: number, t: number, glow: string, seed: number) {
  // mast
  c.strokeStyle = '#141C30'; c.lineWidth = 16; c.beginPath(); c.moveTo(x, y + 40); c.lineTo(x + (x < CX ? -26 : 26), 1300); c.stroke();
  c.lineWidth = 4; c.strokeStyle = '#1E2942';
  c.beginPath();
  for (let i = 0; i < 16; i++) { const yy = y + 60 + i * 74, xx = x + (x < CX ? -1 : 1) * (26 * (yy - y - 40)) / (1300 - y - 40); c.moveTo(xx - 14, yy); c.lineTo(xx + 14, yy + 60); c.moveTo(xx + 14, yy); c.lineTo(xx - 14, yy + 60); }
  c.stroke();
  rr(c, x - 92, y - 46, 184, 92, 10); c.fillStyle = '#0E1526'; c.fill(); c.strokeStyle = '#2A3656'; c.lineWidth = 3; c.stroke();
  const lamp = dot('#F2F6FF', 16);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
    c.globalAlpha = 0.86 + 0.14 * Math.sin(t * 7 + i * 1.7 + j * 2.3 + seed);
    c.drawImage(lamp, x - 80 + i * 29 - 8, y - 32 + j * 29 - 8);
  }
  c.globalAlpha = 1;
  const g = c.createRadialGradient(x, y, 10, x, y, 280);
  g.addColorStop(0, rgb(glow, 0.55)); g.addColorStop(0.3, rgb(glow, 0.16)); g.addColorStop(1, rgb(glow, 0));
  c.fillStyle = g; c.fillRect(x - 280, y - 280, 560, 560);
}

function beam(c: C, x: number, y: number, ang: number, glow: string, a: number) {
  const L = 1500, spread = 0.13;
  const g = c.createLinearGradient(x, y, x + Math.cos(ang) * L * 0.75, y + Math.sin(ang) * L * 0.75);
  g.addColorStop(0, rgb(glow, a)); g.addColorStop(1, rgb(glow, 0));
  c.fillStyle = g; c.beginPath(); c.moveTo(x, y);
  c.lineTo(x + Math.cos(ang - spread) * L, y + Math.sin(ang - spread) * L);
  c.lineTo(x + Math.cos(ang + spread) * L, y + Math.sin(ang + spread) * L);
  c.closePath(); c.fill();
}

/** Everything behind the board. */
export function stadium(c: C, t: number, cam: Cam, mood: Mood) {
  skyC ??= makeSky(); standC ??= makeStands(); pitchC ??= makePitch();
  c.save(); depth(c, cam, 0.12); c.drawImage(skyC, -100, 0); c.restore();
  if (mood.skyA > 0) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(mood.sky, mood.skyA * 0.7)); g.addColorStop(0.6, rgb(mood.sky, mood.skyA)); g.addColorStop(1, rgb(mood.sky, mood.skyA * 0.4));
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  c.save(); depth(c, cam, 0.35);
  c.globalCompositeOperation = 'lighter';
  beam(c, 70, 70, 1.12 + 0.16 * Math.sin(t * 0.9), mood.glow, 0.17);
  beam(c, 1010, 96, 2.02 + 0.16 * Math.sin(t * 0.73 + 2), mood.glow, 0.17);
  c.globalCompositeOperation = 'source-over';
  floodBank(c, 84, 74, t, mood.glow, 0);
  floodBank(c, 994, 100, t, mood.glow, 3);
  c.restore();
  c.save(); depth(c, cam, 0.5);
  c.drawImage(standC, -150, 1010);
  // camera flashes in the crowd
  const step = Math.floor(t * 12);
  for (let i = 0; i < 7 + Math.round(60 * (mood.burst ?? 0)); i++) {
    const s = step - (i % 3);
    if (hash(s, i, 21) > 0.55) continue;
    const x = hash(s, i, 22) * W, y = 1100 + hash(s, i, 23) * 220, a = 1 - (t * 12 - s) / 3;
    c.globalAlpha = Math.max(0, a); c.drawImage(dot('#EAF2FF', 14), x - 14, y - 14);
  }
  c.globalAlpha = 1;
  c.restore();
  c.save(); depth(c, cam, 0.8); c.drawImage(pitchC, -200, 1340); c.restore();
  // foreground barrier lamps: a chasing row, nearest layer
  c.save(); depth(c, cam, 1.5);
  c.fillStyle = '#05080F'; c.fillRect(-300, 1600, W + 600, 26);
  for (let i = -6; i < 30; i++) {
    const on = (((i - Math.floor(t * 8)) % 5) + 5) % 5 === 0;
    c.globalAlpha = on ? 1 : 0.22;
    c.drawImage(dot(i % 2 ? AMBER : GREEN, 12), i * 52 - 12, 1600 - 12);
  }
  c.globalAlpha = 1;
  c.restore();
}

let unlitC: HTMLCanvasElement | null = null;
/** faint unlit LEDs over the whole screen */
function unlit() {
  if (unlitC) return unlitC;
  const [cv, c] = canvas(SCREEN.w, SCREEN.h);
  c.fillStyle = 'rgba(150,165,205,0.085)';
  for (let y = 4; y < SCREEN.h; y += 10) for (let x = 8; x < SCREEN.w - 4; x += 10) { c.beginPath(); c.arc(x, y, 3.3, 0, TAU); c.fill(); }
  return (unlitC = cv);
}

export interface BoardOpts { title: string; lamp: 'green' | 'amber' | 'red'; bg?: string; grid?: boolean }
/** Legs, frame, header strip (lamps, BLOOD, section title, ILLUSTRATION tag) and the screen; leaves the context clipped to the
 * screen (caller restores). */
export function board(c: C, t: number, o: BoardOpts) {
  const { x, y, w, h } = BOARD;
  // steel legs down to the pitch
  for (const lx of [x + 130, x + w - 130]) {
    c.fillStyle = '#121A2C'; c.fillRect(lx - 24, y + h - 10, 48, 360);
    c.fillStyle = '#26324E'; c.fillRect(lx - 24, y + h - 10, 8, 360);
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.ellipse(lx, y + h + 352, 90, 16, 0, 0, TAU); c.fill();
  }
  c.strokeStyle = '#1C2741'; c.lineWidth = 8;
  c.beginPath(); c.moveTo(x + 154, y + h + 30); c.lineTo(x + w - 154, y + h + 230); c.moveTo(x + w - 154, y + h + 30); c.lineTo(x + 154, y + h + 230); c.stroke();
  // frame with a soft drop shadow (stacked translucent rects: no shadowBlur)
  for (let i = 3; i >= 1; i--) { rr(c, x - i * 8, y - i * 4 + 14, w + i * 16, h + i * 8, 30); c.fillStyle = 'rgba(0,0,0,0.16)'; c.fill(); }
  const fg = c.createLinearGradient(0, y, 0, y + h);
  fg.addColorStop(0, '#3A4664'); fg.addColorStop(0.05, '#1D2638'); fg.addColorStop(1, '#111828');
  rr(c, x, y, w, h, 24); c.fillStyle = fg; c.fill();
  c.lineWidth = 3; c.strokeStyle = 'rgba(170,190,240,0.45)'; c.stroke();
  for (const [bx, by] of [[x + 14, y + 14], [x + w - 14, y + 14], [x + 14, y + h - 10], [x + w - 14, y + h - 10]] as const) {
    c.fillStyle = '#66739A'; c.beginPath(); c.arc(bx, by, 5, 0, TAU); c.fill();
    c.fillStyle = '#0B0F1A'; c.fillRect(bx - 4, by - 1, 8, 2);
  }
  // header
  const lamps: [string, string][] = [['green', GREEN], ['amber', AMBER], ['red', RED]];
  lamps.forEach(([id, col], i) => {
    const lx = x + 46 + i * 36, ly = y + 52;
    c.fillStyle = '#05070C'; c.beginPath(); c.arc(lx, ly, 15, 0, TAU); c.fill();
    if (id === o.lamp) { c.globalAlpha = 0.8 + 0.2 * Math.sin(t * 9); c.drawImage(dot(col, 26), lx - 26, ly - 26); c.globalAlpha = 1; }
    else { c.fillStyle = rgb(col, 0.22); c.beginPath(); c.arc(lx, ly, 10, 0, TAU); c.fill(); }
  });
  lab(c, 'BLOOD', x + 148, y + 68, 46, WIDE, AMBER, { sp: 5 });
  c.fillStyle = 'rgba(170,190,240,0.35)'; c.fillRect(x + 360, y + 30, 3, 46);
  lab(c, o.title, x + 382, y + 65, 34, BOLD, BONE, { sp: 2 });
  lab(c, 'ILLUSTRATION', x + w - 24, y + 62, 28, BOLD, '#A4AFC8', { align: 'right', sp: 1 });
  // screen
  c.save();
  rr(c, SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h, 12); c.clip();
  c.fillStyle = o.bg ?? '#060910'; c.fillRect(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);
  if (o.grid !== false) c.drawImage(unlit(), SCREEN.x, SCREEN.y);
}

/** close the screen: a faint glass sheen that slides across */
export function screenEnd(c: C, t: number) {
  const sx = SCREEN.x - 500 + ((t * 190) % 1700);
  const g = c.createLinearGradient(sx, SCREEN.y, sx + 300, SCREEN.y + 160);
  g.addColorStop(0, 'rgba(190,210,255,0)'); g.addColorStop(0.5, 'rgba(190,210,255,0.06)'); g.addColorStop(1, 'rgba(190,210,255,0)');
  c.fillStyle = g; c.fillRect(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);
  c.restore();
}

/** the persistent tool badge in the lower third */
export function badge(c: C, t: number) {
  const s = 'BLOOD · MIT · pre-alpha';
  c.font = font(BOLD, 36); c.letterSpacing = '1px';
  const w = c.measureText(s).width + 92;
  c.letterSpacing = '0px';
  const x = CX - w / 2, y = 1190;
  rr(c, x, y, w, 68, 34); c.fillStyle = 'rgba(6,9,16,0.92)'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = 'rgba(255,194,26,0.7)'; c.stroke();
  c.globalAlpha = 0.7 + 0.3 * Math.sin(t * 5); c.drawImage(dot(RED, 16), x + 36 - 16, y + 34 - 16); c.globalAlpha = 1;
  lab(c, s, x + 60, y + 47, 36, BOLD, BONE, { sp: 1 });
}
