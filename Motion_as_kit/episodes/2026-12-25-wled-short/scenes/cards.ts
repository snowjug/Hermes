// The hero cards of the WLED Short, drawn in card space (0,0 = card centre; the rim is at x +-394, y +-326). Every recreated
// screen and light is tagged ILLUSTRATION (bottom right); on-screen facts come from FACTS.md and the sources in SHORT-NOTES.md.
import { HEX, rgba } from '@engine/palette';
import { measure } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';
import * as K from '@kit/_kinetic';
import { pointer, rr, star } from '@kit/_ui';
import { AMBER, css, filling, fire, fireworks, flex, glow, hsv, leds, matrix, meteor, ORANGE, rainbow, RED, strip, TEAL, WHITE, type Fx, type Led, type RGB } from './leds';
import { BOLD, eio, HEAVY, illustration, MONO, stampAt, title } from './kinlib';
import { windowScene } from './window';

type C = CanvasRenderingContext2D;
export type Times = Record<string, number>;
const INK = '#1A0E22';
const WARM: RGB = [255, 226, 150];
const CLOCK_TAG = 'ILLUSTRATION · clock is our graphic';
const snap = (t: number) => Math.round(t * 30) / 30;
/** 1 -> 1 + a -> 1 over d seconds from t0 */
const pulse = (t: number, t0: number, a = 0.08, d = 0.36) => (t < t0 || t > t0 + d ? 1 : 1 + a * Math.sin((Math.PI * (t - t0)) / d));
function scaled(c: C, x: number, y: number, s: number, draw: () => void) {
  c.save(); c.translate(x, y); c.scale(s, s); draw(); c.restore();
}

// ------------------------------------------------------------------------------------------------ 1 hook: the countdown
export function hook(c: C, t: number, T: Times) {
  const tf = snap(t), zt = T.midnight!;
  const secs = tf < zt - 1e-6 ? Math.ceil(10 * (1 - tf / zt) - 1e-6) : 0;
  const zero = t >= zt;
  // the headline on a solid band: the first frame reads as a thumbnail
  c.fillStyle = HEX.signal; rr(c, -372, -300, 744, 82, 22); c.fill();
  title(c, 'MIDNIGHT COUNTDOWN', 0, -240, 62, INK, { maxW: 708 });
  const tick = zero ? t - zt : tf % (zt / 10);
  windowScene(c, t, {
    fx: zero ? rainbow(t * 2.4) : filling(0.14 + 0.86 * clamp(tf / zt), WARM, rainbow(t * 0.5)),
    digits: `00:${String(secs).padStart(2, '0')}`,
    col: zero ? (x, y) => hsv(x * 16 + y * 10 - (t - zt) * 260) : () => AMBER,
    kick: 1 + 0.04 * Math.exp(-tick * 16),
    sky: zero
      ? () => {
        K.burst(c, t, zt, -235, -80, css(TEAL), 32, 3, 1.0);
        K.burst(c, t, zt + 0.12, 230, -30, css(RED), 32, 9, 1.0);
        K.burst(c, t, zt + 0.26, -30, 120, css(AMBER), 34, 13, 1.1);
      }
      : undefined,
  });
  illustration(c, CLOCK_TAG);
}

// ------------------------------------------------------------------------------------------------ 2 the board
function esp32(c: C, x: number, y: number, s: number, t: number) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const w = 600, h = 280;
  c.fillStyle = 'rgba(0,0,0,0.35)'; rr(c, -w / 2, -h / 2 + 16, w, h, 20); c.fill();
  c.fillStyle = '#17141F'; rr(c, -w / 2, -h / 2, w, h, 20); c.fill();
  c.strokeStyle = '#463C5C'; c.lineWidth = 4; c.stroke();
  for (const sy of [-1, 1]) {
    c.fillStyle = '#0B0A10'; rr(c, -268, sy * (h / 2 - 26) - 14, 536, 28, 6); c.fill();
    for (let i = 0; i < 19; i++) {
      c.fillStyle = '#E3B45B'; c.fillRect(-260 + i * 28.9 - 5, sy * (h / 2 - 26) - 6, 11, 12);
      c.fillStyle = '#8A6426'; c.fillRect(-260 + i * 28.9 - 2, sy * (h / 2 - 26) - 3, 5, 6);
    }
  }
  c.fillStyle = '#BFBCC8'; rr(c, -w / 2 - 22, -46, 96, 92, 10); c.fill();
  c.fillStyle = '#6E6A7A'; rr(c, -w / 2 - 22, -26, 22, 52, 4); c.fill();
  for (const by of [-58, 58]) {
    c.fillStyle = '#C9C5D2'; rr(c, -180, by - 20, 44, 40, 6); c.fill();
    c.fillStyle = '#2E2A38'; c.beginPath(); c.arc(-158, by, 12, 0, TAU); c.fill();
  }
  c.fillStyle = '#6FA8FF'; c.fillRect(-96, -70, 18, 12);
  glow(c, -87, -64, 34, [100, 160, 255], 0.7 + 0.3 * Math.sin(t * 3));
  // the radio module: metal shield and the printed antenna
  const g = c.createLinearGradient(40, -100, 280, 100);
  g.addColorStop(0, '#E4E2EA'); g.addColorStop(0.5, '#BBB7C6'); g.addColorStop(1, '#D4D1DC');
  c.fillStyle = '#2A2635'; rr(c, 32, -104, 262, 208, 10); c.fill();
  c.fillStyle = g; rr(c, 40, -96, 200, 192, 8); c.fill();
  c.strokeStyle = '#D9A74E'; c.lineWidth = 6; c.beginPath();
  for (let i = 0; i <= 8; i++) { const yy = -88 + i * 22; c.lineTo(i % 2 ? 282 : 254, yy); c.lineTo(i % 2 ? 254 : 282, yy); }
  c.stroke();
  title(c, 'ESP32', 140, 18, 52, '#2B2735');
  c.restore();
}

export function board(c: C, t: number, T: Times) {
  c.strokeStyle = 'rgba(79,214,196,0.09)'; c.lineWidth = 2;
  for (let x = -384; x <= 384; x += 64) { c.beginPath(); c.moveTo(x, -318); c.lineTo(x, 318); c.stroke(); }
  for (let y = -320; y <= 320; y += 64) { c.beginPath(); c.moveTo(-388, y); c.lineTo(388, y); c.stroke(); }
  // the burst comes out from behind the title and the board as the sticker lands
  K.burst(c, t, T.wled! + 0.28, -40, 30, HEX.signal, 30, 7, 1.2);
  title(c, 'A SMALL BOARD', 0, -238, 58, HEX.bone, { sp: 2 });
  const drop = K.pop(t, T.c1! + 0.05, 0.5, 1.2);
  esp32(c, 10, 30 + (1 - drop) * -120, 0.98, t);
  // radio waves leave the antenna
  if (t > T.esp32! + 0.3) {
    c.lineCap = 'round'; c.lineWidth = 9;
    for (let i = 0; i < 3; i++) {
      const u = ((t - T.esp32! - 0.3) / 0.8 + i / 3) % 1;
      c.strokeStyle = rgba('acid', 0.95 * (1 - u));
      c.beginPath(); c.arc(290, 30, 30 + 92 * ease.outCubic(u), -0.75, 0.75); c.stroke();
    }
  }
  // the firmware lands as the voice says WLED
  K.dropAt(c, t, T.wled!, -40, 30, () => {
    c.scale(0.62, 0.62);
    c.fillStyle = 'rgba(0,0,0,0.3)'; rr(c, -132, -72, 264, 170, 30); c.fill();
    c.fillStyle = HEX.signal; rr(c, -132, -82, 264, 170, 30); c.fill();
    title(c, 'WLED', 0, 14, 86, INK);
    title(c, 'firmware', 0, 68, 52, INK, { fam: BOLD() });
  }, 300);
  const esp = K.to(t, T.esp32!, T.esp32! + 0.3);
  if (esp > 0) {
    c.save(); c.globalAlpha *= 1 - K.to(t, T.esp32! + 0.9, T.esp32! + 1.2) * 0.4;
    c.strokeStyle = HEX.acid; c.lineWidth = 8; rr(c, 42, -72, 216, 204, 14); c.stroke();
    c.restore();
  }
  // early enough to read before the card flips
  K.popAt(c, t, T.wled! + 0.55, 0, 236, () => K.pill(c, 'ESP32: recommended for new builds', 0, 0, { size: 36, fill: INK, line: HEX.acid, col: HEX.acid }));
  illustration(c);
}

// ------------------------------------------------------------------------------------------------ 3 proof: the repo
export function proof(c: C, t: number, T: Times) {
  c.fillStyle = '#251B3A'; rr(c, -290, -284, 580, 76, 38); c.fill();
  c.strokeStyle = HEX.acid; c.lineWidth = 3; c.stroke();
  title(c, 'github.com/wled/WLED', 0, -234, 36, HEX.bone, { fam: MONO() });
  const n = '19,317', w = measure(n, HEAVY(), 148);
  scaled(c, 0, -30, pulse(t, T.open!, 0.09), () => {
    glow(c, -w / 2 - 14, 0, 100, [255, 201, 60], 0.45);
    star(c, -w / 2 - 14, -6, 52, HEX.signal);
    title(c, n, 62, 46, 148, HEX.signal);
  });
  title(c, 'GitHub stars · 25 Dec 2026', 0, 104, 40, HEX.bone, { fam: BOLD() });
  scaled(c, 0, 196, pulse(t, T.free!, 0.09, 0.32), () => {
    c.fillStyle = HEX.acid; rr(c, -280, -56, 560, 112, 56); c.fill();
    title(c, 'EUPL-1.2 licence', 0, 20, 58, INK, { maxW: 500 });
  });
  illustration(c);
}

// ------------------------------------------------------------------------------------------------ 4 wiring
function wire(c: C, pts: [number, number][], k: number, col: string) {
  if (k <= 0) return;
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  let left = len * clamp(k), hx = pts[0]![0], hy = pts[0]![1];
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(hx, hy);
  for (let i = 1; i < pts.length && left > 0; i++) {
    const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!, d = Math.hypot(bx - ax, by - ay), u = Math.min(1, left / d);
    hx = lerp(ax, bx, u); hy = lerp(ay, by, u);
    c.lineTo(hx, hy);
    left -= d;
  }
  c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 18; c.stroke();
  c.strokeStyle = col; c.lineWidth = 10; c.stroke();
  if (k < 1) glow(c, hx, hy, 40, WHITE, 1);
  c.restore();
}

/** all three strip wires at its input end (+5V, DIN, GND); one 5 V supply feeds the strip and the board, grounds joined */
export function wiring(c: C, t: number, T: Times) {
  title(c, 'THREE WIRES', 0, -258, 56, HEX.bone, { sp: 2 });
  const done = K.to(t, T.ground! + 0.3, T.ground! + 0.6);
  // the strip's input end, close up
  c.fillStyle = '#1C1428'; rr(c, 24, -142, 364, 324, 18); c.fill();
  c.strokeStyle = '#55416A'; c.lineWidth = 3; c.stroke();
  c.fillStyle = HEX.acid;
  c.beginPath(); c.moveTo(180, 12); c.lineTo(222, 12); c.lineTo(222, -4); c.lineTo(250, 20); c.lineTo(222, 44); c.lineTo(222, 28); c.lineTo(180, 28); c.closePath(); c.fill();
  leds(c, [296, 356].map((x, i): Led => ({ x, y: 20, s: 50, c: hsv(i * 90 - t * 140), on: 0.15 + 0.85 * done })), { spread: 2.2 });
  for (const [y, name] of [[-90, '+5V'], [20, 'DIN'], [130, 'GND']] as const) {
    c.fillStyle = '#E3B45B'; rr(c, 38, y - 18, 36, 36, 6); c.fill();
    title(c, name, 88, y + 13, 36, HEX.bone, { align: 'left', fam: MONO() });
  }
  // the supply, plus and minus on its right edge
  c.fillStyle = '#B9B5C6'; rr(c, -376, -226, 221, 144, 16); c.fill();
  title(c, '5 V', -296, -158, 46, INK);
  title(c, 'supply', -296, -112, 36, INK);
  title(c, '+', -182, -181, 48, '#B5102A');
  title(c, '−', -182, -97, 48, INK);
  for (const y of [-196, -112]) { c.fillStyle = '#4A4458'; c.beginPath(); c.arc(-155, y, 10, 0, TAU); c.fill(); }
  // the board
  c.fillStyle = '#17141F'; rr(c, -376, -4, 241, 214, 16); c.fill();
  c.strokeStyle = '#463C5C'; c.lineWidth = 3; c.stroke();
  title(c, 'ESP32', -362, 40, 36, HEX.bone, { align: 'left' });
  c.fillStyle = '#C9C5D2'; rr(c, -362, 104, 66, 86, 8); c.fill();
  for (const y of [68, 118, 168]) { c.fillStyle = '#E3B45B'; c.fillRect(-148, y - 8, 16, 16); }
  title(c, '5V', -154, 80, 36, HEX.bone, { fam: MONO(), align: 'right' });
  title(c, 'GPIO16', -154, 130, 36, HEX.acid, { fam: MONO(), align: 'right' });
  title(c, 'GND', -154, 180, 36, HEX.bone, { fam: MONO(), align: 'right' });
  // the wires, each on its word
  const red = '#FF4655', teal = '#4FD6C4', white = '#E6E0F0';
  wire(c, [[-155, -196], [-45, -196], [-45, -90], [38, -90]], K.to(t, T.power! - 0.1, T.power! + 0.22), red);
  wire(c, [[-95, -196], [-95, 68], [-133, 68]], K.to(t, T.power! + 0.12, T.power! + 0.36), red);
  wire(c, [[-133, 118], [-55, 118], [-55, 20], [38, 20]], K.to(t, T.data! - 0.08, T.data! + 0.22), teal);
  wire(c, [[-155, -112], [-122, -112], [-122, -45], [-386, -45], [-386, 240], [8, 240], [8, 130], [38, 130]], K.to(t, T.ground! - 0.08, T.ground! + 0.32), white);
  wire(c, [[-133, 168], [-112, 168], [-112, 240]], K.to(t, T.ground! + 0.16, T.ground! + 0.34), white);
  if (t > T.power! + 0.12) { c.fillStyle = red; c.beginPath(); c.arc(-95, -196, 13, 0, TAU); c.fill(); }
  // a fuse on the supply's plus lead, before it splits (the official 5 V diagram: fuses are not optional)
  K.popAt(c, t, T.power! + 0.1, -127, -196, () => {
    c.fillStyle = '#E9E4EE'; rr(c, -18, -13, 36, 26, 11); c.fill();
    c.fillStyle = '#9C95AE'; c.fillRect(-18, -13, 8, 26); c.fillRect(10, -13, 8, 26);
    c.strokeStyle = red; c.lineWidth = 3; c.beginPath(); c.moveTo(-10, 0); c.quadraticCurveTo(-3, -8, 0, 0); c.quadraticCurveTo(3, 8, 10, 0); c.stroke();
    title(c, 'fuse', 13, -22, 34, HEX.bone, { fam: BOLD() });
  });
  if (t > T.ground! + 0.34) { c.fillStyle = white; c.beginPath(); c.arc(-112, 240, 13, 0, TAU); c.fill(); }
  K.popAt(c, t, T.power! + 0.05, 52, -196, () => K.pill(c, 'power', 0, 0, { size: 36, fill: red, col: INK }));
  K.popAt(c, t, T.data! + 0.05, -10, -30, () => K.pill(c, 'data', 0, 0, { size: 36, fill: teal, col: INK }));
  K.popAt(c, t, T.ground! + 0.05, -236, 280, () => K.pill(c, 'ground', 0, 0, { size: 36, fill: white, col: INK }));
  illustration(c);
}

// ------------------------------------------------------------------------------------------------ 5 flash from the browser
export function browser(c: C, t: number, T: Times) {
  c.fillStyle = '#181322'; rr(c, -376, -312, 752, 402, 24); c.fill();
  c.strokeStyle = '#43355C'; c.lineWidth = 3; c.stroke();
  c.fillStyle = '#271E39'; rr(c, -376, -312, 752, 74, [24, 24, 0, 0]); c.fill();
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(-342 + i * 34, -275, 11, 0, TAU); c.fill(); });
  c.fillStyle = '#0F0B17'; rr(c, -226, -301, 452, 52, 26); c.fill();
  title(c, 'install.wled.me', 0, -264, 34, HEX.bone, { fam: MONO() });
  title(c, 'WLED web installer', 0, -176, 46, HEX.bone);
  const click = T.flash! + 0.45, doneAt = T.browser! + 0.1;
  const press = t > click - 0.05 && t < click + 0.16 ? 1 - Math.abs(t - click - 0.05) / 0.11 : 0;
  scaled(c, 0, -108, 1 - 0.08 * clamp(press), () => {
    glow(c, 0, 0, 200, [255, 201, 60], 0.25 + 0.2 * Math.sin(t * 6));
    c.fillStyle = HEX.signal; rr(c, -150, -44, 300, 88, 44); c.fill();
    title(c, 'INSTALL', 0, 16, 46, INK, { sp: 2 });
  });
  if (t > click) {
    const p = ease.inOutQuad(clamp((t - click - 0.08) / Math.max(0.4, doneAt - click - 0.08)));
    c.fillStyle = '#2E2642'; rr(c, -300, -46, 600, 20, 10); c.fill();
    c.fillStyle = HEX.acid; rr(c, -300, -46, Math.max(20, 600 * p), 20, 10); c.fill();
    title(c, p >= 1 ? 'installed ✓' : 'installing…', 0, 14, 40, p >= 1 ? HEX.acid : HEX.ash);
  }
  title(c, 'Chrome, Edge, Opera or Firefox 151+', 0, 66, 36, HEX.ash, { fam: BOLD(), maxW: 720 });
  // how you know it worked
  c.fillStyle = '#0E0A16'; rr(c, -376, 104, 752, 170, 24); c.fill();
  title(c, 'first 30 LEDs turn orange', 0, 152, 44, HEX.bone);
  for (let r = 0; r < 2; r++) {
    strip(c, 0, 194 + r * 48, 15, 46, 26, (i) => [ORANGE, 0.12 + 0.88 * K.to(t, doneAt + (r * 15 + i) * 0.016, doneAt + (r * 15 + i) * 0.016 + 0.08)]);
  }
  if (t > T.c2b! + 0.15) {
    const u = ease.inOutCubic(clamp((t - (T.c2b! + 0.15)) / Math.max(0.3, click - 0.05 - T.c2b! - 0.15)));
    const leave = K.to(t, click + 0.3, click + 0.7);
    c.save(); c.globalAlpha *= 1 - leave;
    pointer(c, lerp(300, 60, u) + leave * 120, lerp(60, -92, u) + leave * 80, 1.5, '#FFFFFF', '#111111', clamp(press));
    c.restore();
  }
  illustration(c);
}

// ------------------------------------------------------------------------------------------------ 6 every LED its own colour
const OWN: RGB[] = [[255, 46, 66], [255, 128, 20], [255, 206, 30], [150, 240, 50], [40, 220, 130], [30, 214, 230], [40, 136, 255], [110, 90, 255], [200, 70, 255], [255, 80, 180]];
const XS = [-292, -146, 0, 146, 292];
const pixelAt = (i: number) => (i < 5 ? { x: XS[i]!, y: -100 } : { x: XS[9 - i]!, y: 118 });
function hueOf([r, g, b]: RGB) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min || 1;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h * 60;
}
/** from just before "color" every pixel drifts on its own */
function ownColour(i: number, t: number, T: Times): RGB {
  const dt = t - (T.color! - 0.2);
  return dt > 0 ? hsv(hueOf(OWN[i]!) + dt * (i % 2 ? 150 : -120) * (0.6 + (i % 3) * 0.3), 0.9) : OWN[i]!;
}

export function pixels(c: C, t: number, T: Times) {
  title(c, 'ADDRESSABLE STRIP', 0, -258, 46, HEX.acid, { sp: 3 });
  const t0 = T.each! - 0.12, step = 0.13, flying = t >= T.c3b! - 0.05;
  flex(c, -372, 372, -100, 140);
  flex(c, -372, 372, 118, 140);
  // the data line: left to right, down, and back
  c.strokeStyle = rgba('acid', 0.45); c.lineWidth = 7; c.setLineDash([14, 12]); c.lineDashOffset = -t * 70;
  c.beginPath(); c.moveTo(-386, -100); c.lineTo(352, -100); c.quadraticCurveTo(388, -100, 388, -64); c.lineTo(388, 82); c.quadraticCurveTo(388, 118, 352, 118); c.lineTo(-372, 118); c.stroke();
  c.setLineDash([]);
  if (!flying) {
    leds(c, Array.from({ length: 10 }, (_, i): Led => {
      const p = pixelAt(i), on = K.to(t, t0 + i * step, t0 + i * step + 0.12);
      const k = 1 + 0.18 * (t > t0 + i * step ? Math.exp(-(t - t0 - i * step) * 14) : 0);
      return { x: p.x, y: p.y, s: 92 * k, c: ownColour(i, t, T), on };
    }), { spread: 1.4, gain: 0.85 });
  }
  for (let i = 0; i < 10; i++) { const p = pixelAt(i); title(c, `#${i + 1}`, p.x, p.y + 108, 36, t > t0 + i * step ? HEX.bone : HEX.graphite, { fam: MONO() }); }
  const u = clamp((t - t0) / (10 * step));
  if (u > 0 && u < 1 && !flying) {
    const s = u * 10, i = Math.min(9, Math.floor(s)), f = s - i, a = pixelAt(i), b = pixelAt(Math.min(9, i + 1));
    glow(c, lerp(a.x, b.x, f), lerp(a.y, b.y, f), 70, WHITE, 0.9);
  }
  illustration(c);
}

// ------------------------------------------------------------------------------------------------ 7 effects: the app and the strip
const STRIP_Y = 232;
const stripAt = (j: number) => ({ x: -341 + 62 * j, y: STRIP_Y });
// effect names as WLED lists them (alphabetical)
const MENU = ['Colorloop', 'Colorwaves', 'Dissolve', 'Fire 2012', 'Fireworks 1D', 'Meteor', 'Multi Comet', 'Rainbow', 'Rainbow Runner'];
const chosen = (t: number, T: Times) => (t < T.n200! + 0.08 ? 3 : t < T.fxw! + 0.08 ? 5 : 7);
function chosenFx(t: number, T: Times): Fx {
  const s = chosen(t, T);
  return s === 3 ? fire(t) : s === 5 ? meteor(t) : rainbow(t * 1.2);
}

export function effects(c: C, t: number, T: Times) {
  c.font = `132px "${HEAVY()}"`;
  const bw = c.measureText('200+').width;
  title(c, '200+', -376 + bw, -218, 132, HEX.signal, { align: 'right' });
  title(c, 'built-in', -376 + bw + 30, -276, 50, HEX.bone, { align: 'left' });
  title(c, 'effects', -376 + bw + 30, -222, 50, HEX.bone, { align: 'left' });
  // the app's Effects list on a phone, scrolling to each choice as the strip below switches to it
  c.fillStyle = '#111014'; rr(c, -262, -190, 524, 388, 40); c.fill();
  c.strokeStyle = '#4A4358'; c.lineWidth = 5; c.stroke();
  c.fillStyle = '#222026'; rr(c, -236, -172, 472, 52, 26); c.fill();
  title(c, 'Search', -200, -136, 34, HEX.ash, { align: 'left', fam: BOLD() });
  const pos = 3 + 2 * eio((t - T.n200!) / 0.18) + 2 * eio((t - T.fxw!) / 0.18);
  c.save(); c.beginPath(); c.rect(-250, -112, 500, 224); c.clip();
  MENU.forEach((name, k) => {
    const y = -34 + (k - pos) * 72;
    if (y < -180 || y > 150) return;
    const on = k === chosen(t, T);
    c.fillStyle = on ? '#57535F' : '#26242B'; rr(c, -230, y - 32, 460, 64, 32); c.fill();
    if (on) { c.strokeStyle = '#FFFFFF'; c.lineWidth = 4; c.beginPath(); c.arc(-196, y, 14, 0, TAU); c.stroke(); c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(-196, y, 7, 0, TAU); c.fill(); }
    title(c, name, 0, y + 13, 36, '#FFFFFF', { fam: BOLD() });
  });
  c.restore();
  c.fillStyle = '#1C1A21'; rr(c, -262, 120, 524, 78, [0, 0, 40, 40]); c.fill();
  title(c, 'Effects', 0, 170, 36, HEX.signal);
  if (t >= T.c3b! + 0.3) {
    flex(c, -382, 382, STRIP_Y, 70);
    const fx = chosenFx(t, T);
    leds(c, Array.from({ length: 12 }, (_, j): Led => { const [col, on] = fx(j, 12); return { x: stripAt(j).x, y: STRIP_Y, s: 50, c: col, on }; }), { spread: 2.2, gain: 0.95 });
  }
  illustration(c);
}

/** the match cut: the ten pixels leave their card and land on the strip under the app */
export function flyLeds(c: C, t: number, T: Times) {
  const u = eio((t - (T.c3b! - 0.05)) / 0.35);
  const target = fire(t);
  flex(c, lerp(-372, -382, u), lerp(372, 382, u), STRIP_Y, 70 * u);
  leds(c, Array.from({ length: 10 }, (_, i): Led => {
    // the bottom row runs right to left on the card: it keeps that order on the way down, so no two pixels cross
    const j = i < 5 ? i + 1 : 15 - i;
    const a = pixelAt(i), b = stripAt(j), from = ownColour(i, t, T), [to] = target(j, 12);
    const col: RGB = [lerp(from[0], to[0], u), lerp(from[1], to[1], u), lerp(from[2], to[2], u)];
    const arc = -60 * Math.sin(Math.PI * u) * (i < 5 ? 1 : -1);
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) + arc, s: lerp(92, 50, u), c: col, on: 1 };
  }), { spread: lerp(1.4, 2.2, u), gain: 0.9 });
}

// ------------------------------------------------------------------------------------------------ 8 the catch
export function catchWhite(c: C, t: number, T: Times) {
  const sweep = lerp(-420, 420, ease.outCubic(clamp((t - T.full!) / 0.2)));
  for (let r = 0; r < 3; r++) {
    const dim = rainbow(t * 0.6 + r * 0.4);
    const up = K.to(t, T.volt! + r * 0.12, T.volt! + r * 0.12 + 0.2); // the rows power up one by one on "5-volt"
    strip(c, 0, -8 + r * 76, 17, 44, 34, (i, n) => {
      if (t >= T.full! && (i - (n - 1) / 2) * 44 < sweep) return [WHITE, 1];
      const [col, on] = dim(i, n);
      return [col, on * lerp(0.3, 0.85, up)];
    }, { gain: 0.6, spread: 2 });
  }
  stampAt(c, t, T.catch!, 'THE CATCH', 0, -188, { size: 92 });
  K.popAt(c, t, T.volt!, 0, 252, () => title(c, t >= T.full! ? '5 V strip · all white' : '5 V strip', 0, 0, 52, HEX.bone));
  illustration(c);
}

export function milliamps(c: C, t: number, T: Times) {
  const s = 222 * (1 + 0.12 * eio((t - T.c4b!) / (T.c4c! - T.c4b!))), y = -128;
  // current flows into the package
  c.save(); c.strokeStyle = 'rgba(255,196,72,0.75)'; c.lineWidth = 10; c.setLineDash([20, 18]); c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.lineDashOffset = -t * 90;
    for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(side * 392, y + i * s * 0.27); c.lineTo(side * (s / 2 + 24), y + i * s * 0.27); c.stroke(); }
  }
  c.restore();
  giantLed(c, 0, y, s);
  title(c, '≈ 55 mA', 0, 104, 150, HEX.bone);
  title(c, 'per LED at full white', 0, 162, 46, HEX.signal);
  title(c, 'on a typical 5 V strip', 0, 212, 40, HEX.bone, { fam: BOLD() });
  K.popAt(c, t, T.per!, -40, 264, () => K.pill(c, '× 300 LEDs', 0, 0, { size: 42, fill: HEX.signal, col: INK }));
  illustration(c);
}

/** one 5050 package up close, its red, green and blue chips all on: full white */
function giantLed(c: C, x: number, y: number, s: number) {
  glow(c, x, y, s * 1.2, [255, 240, 220], 0.6);
  c.fillStyle = '#C9973F';
  for (const side of [-1, 1]) for (let i = -1; i <= 1; i++) c.fillRect(x + side * (s / 2 + 2) - 14, y + i * s * 0.27 - 13, 28, 26);
  c.fillStyle = '#E9E4EE'; rr(c, x - s / 2, y - s / 2, s, s, s * 0.14); c.fill();
  c.strokeStyle = '#B9B0C6'; c.lineWidth = 6; c.stroke();
  const g = c.createRadialGradient(x, y, 10, x, y, s * 0.4);
  g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.7, '#FFF4DE'); g.addColorStop(1, '#E8D9C0');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, s * 0.4, 0, TAU); c.fill();
  c.strokeStyle = '#A99E8C'; c.lineWidth = 5; c.stroke();
  const chips: [number, number, RGB][] = [[-0.15, -0.09, [255, 40, 40]], [0.15, -0.09, [40, 230, 80]], [0, 0.15, [40, 110, 255]]];
  for (const [dx, dy, col] of chips) {
    c.fillStyle = css(col); rr(c, x + dx * s - s * 0.085, y + dy * s - s * 0.085, s * 0.17, s * 0.17, 6); c.fill();
    glow(c, x + dx * s, y + dy * s, s * 0.22, col, 0.7);
  }
}

export function supply(c: C, t: number, T: Times) {
  title(c, '300 LEDs on 5 V, all white', 0, -232, 58, HEX.bone, { maxW: 740 });
  title(c, '≈ 16.5 A', 0, -40, 168, HEX.signal);
  c.save(); c.translate(0, 116);
  c.strokeStyle = '#3A3148'; c.lineWidth = 30; c.lineCap = 'butt';
  c.beginPath(); c.arc(0, 0, 100, Math.PI, TAU); c.stroke();
  c.strokeStyle = '#FF4655'; c.beginPath(); c.arc(0, 0, 100, Math.PI + Math.PI * 0.66, TAU); c.stroke();
  const a = Math.PI + Math.PI * 0.82 * ease.outBack(clamp((t - T.c4c! - 0.1) / 0.7), 1.2) + (t > T.c4c! + 0.8 ? 0.04 * Math.sin(t * 23) : 0);
  c.strokeStyle = HEX.bone; c.lineWidth = 11; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 94, Math.sin(a) * 94); c.stroke();
  c.fillStyle = HEX.bone; c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.fill();
  c.restore();
  title(c, '0', -158, 128, 36, HEX.ash, { fam: MONO() });
  title(c, '20 A', 166, 128, 36, HEX.ash, { fam: MONO() });
  K.popAt(c, t, T.size!, 0, 196, () => scaled(c, 0, 0, pulse(t, T.supply!, 0.09), () => K.pill(c, 'size your power supply', 0, 0, { size: 42, fill: HEX.signal, col: INK })));
  illustration(c);
}

// ------------------------------------------------------------------------------------------------ 9 settings
function toggle(c: C, x: number, y: number, k: number) {
  c.fillStyle = k > 0.5 ? '#4FD6C4' : '#55505E'; rr(c, x - 50, y - 27, 100, 54, 27); c.fill();
  c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(x - 23 + 46 * ease.inOutQuad(clamp(k)), y, 21, 0, TAU); c.fill();
}

export function settings(c: C, t: number, T: Times) {
  title(c, 'Time & Macros', -350, -262, 48, HEX.bone, { align: 'left' });
  const rows = [-228, -142, -56, 30, 116];
  const labels = ['Get time from NTP server', 'Analog Clock overlay', 'Countdown Mode', 'Countdown Goal', 'Countdown-Over Preset'];
  // toggles on the first words, the goal as it is said, the preset just before the next card
  const t1 = T.set!, t2 = T.countdown! - 0.04, t3 = T.countdown! + 0.24, t4 = T.goal!, t5 = T.and1! + 0.05;
  const goal = '1 Jan 2027, 00:00';
  [t1, t2, t3, t4, t5].forEach((ts, i) => {
    // a row stays dim until its setting is made, then lights up with a small pulse
    const y = rows[i]!;
    c.save();
    c.globalAlpha *= 0.55 + 0.45 * K.to(t, ts - 0.08, ts + 0.06);
    c.translate(0, y + 40);
    const p = pulse(t, ts, 0.035, 0.3);
    c.scale(p, p);
    c.translate(0, -(y + 40));
    c.fillStyle = '#2C2933'; rr(c, -378, y + 2, 756, 76, 38); c.fill();
    title(c, labels[i]!, -350, y + 53, 36, HEX.bone, { align: 'left', fam: BOLD() });
    if (i < 3) toggle(c, 302, y + 40, K.to(t, ts, ts + 0.18));
    else if (i === 3) {
      c.fillStyle = '#15131A'; rr(c, -12, y + 9, 380, 62, 18); c.fill();
      const n = Math.floor(goal.length * clamp((t - ts) / 0.3) + 1e-6);
      title(c, goal.slice(0, n), 0, y + 53, 34, HEX.signal, { align: 'left', fam: MONO() });
    } else {
      c.fillStyle = '#15131A'; rr(c, 84, y + 9, 284, 62, 18); c.fill();
      K.popAt(c, t, ts, 226, y + 40, () => K.pill(c, '5: Fireworks', 0, 0, { size: 34, fill: HEX.signal, col: INK }));
    }
    c.restore();
  });
  title(c, 'needs internet time and your time zone', -364, 252, 40, HEX.signal, { align: 'left', fam: BOLD(), maxW: 736 });
  const stops: [number, number, number][] = [[t1, 318, rows[0]! + 54], [t2, 318, rows[1]! + 54], [t3, 318, rows[2]! + 54], [t4, 180, rows[3]! + 54], [t5, 226, rows[4]! + 42]];
  let px = 180, py = 300, press = 0, prev = T.c5! + 0.1;
  for (const [ts, x, y] of stops) {
    const u = ease.inOutCubic(clamp((t - prev) / Math.max(0.12, ts - prev - 0.02)));
    px = lerp(px, x, u); py = lerp(py, y, u);
    if (t > ts - 0.04 && t < ts + 0.14) press = 1 - Math.abs(t - ts - 0.05) / 0.09;
    prev = ts + 0.08;
    if (t < ts + 0.08) break;
  }
  if (t > T.c5! + 0.1) pointer(c, px, py, 1.3, '#FFFFFF', '#111111', clamp(press));
  illustration(c);
}

// ------------------------------------------------------------------------------------------------ 10 zero
export function zero(c: C, t: number, T: Times) {
  const tf = snap(t), z = T.zero!;
  const secs = tf < z - 0.3 ? 2 : tf < z - 1e-6 ? 1 : 0;
  const after = t >= z;
  const frac = clamp(0.7 + (0.3 * (tf - T.c5b!)) / Math.max(0.2, z - T.c5b!));
  const dim = !after && t > z - 0.12 ? 0.4 : 1;
  const fill = filling(frac, WARM, rainbow(t * 0.5)), fw = fireworks(t - z + 0.2, 31, 0.22), rb = rainbow(t * 2);
  const tick = after ? t - z : secs === 1 ? tf - (z - 0.3) : tf - T.c5b!;
  windowScene(c, t, {
    fx: after ? (i, n) => { const a = fw(i, n); if (a[1] > 0.35) return a; return [rb(i, n)[0], 0.7]; }
      : (i, n) => { const [col, on] = fill(i, n); return [col, on * dim]; },
    digits: `00:0${secs}`,
    col: after ? (x, y) => hsv(x * 16 + y * 12 - (t - z) * 240) : () => AMBER,
    kick: 1 + 0.07 * Math.exp(-Math.max(0, tick) * 12),
    sky: after
      ? () => {
        K.burst(c, t, z, -220, -60, css(AMBER), 34, 41, 1.1);
        K.burst(c, t, z + 0.2, 210, -10, css(TEAL), 34, 43, 1.1);
        K.burst(c, t, z + 0.45, 0, 130, css([255, 90, 200]), 34, 47, 1.2);
        K.burst(c, t, z + 0.8, -200, 80, css([120, 200, 255]), 30, 53, 1.0);
      }
      : undefined,
  });
  K.popAt(c, t, z, 0, -259, () => {
    c.fillStyle = HEX.signal; rr(c, -372, -41, 744, 82, 22); c.fill();
    title(c, 'HAPPY NEW YEAR', 0, 22, 62, INK);
  });
  K.popAt(c, t, z + 0.3, 0, 190, () => K.pill(c, 'your countdown preset: Fireworks', 0, 0, { size: 32, fill: INK, line: HEX.signal, col: HEX.signal }));
  illustration(c, CLOCK_TAG);
}

// ------------------------------------------------------------------------------------------------ 11 the question
export function question(c: C, t: number, T: Times) {
  matrix(c, '?', 0, -150, 44, (x, y) => hsv(y * 34 + x * 12 - t * 130, 0.85));
  // bottom right, above the subscribe card that lands on the lower rim
  title(c, 'ILLUSTRATION', 370, 150, 28, rgba('ash', 0.95), { align: 'right', sp: 2, fam: BOLD() });
  ([['fireworks', -244, HEX.signal], ['rainbow', 25, HEX.acid], ['meteor', 269, '#78B0FF']] as const).forEach(([s, x, col], i) =>
    K.popAt(c, t, T.yours! + i * 0.14, x, 60, () => K.pill(c, s, 0, 0, { size: 40, fill: INK, line: col })));
}
