// The marquee stage of the WLED Short: the KINETIC layout (@kit/_kinetic: one card per beat, Nut on the workbench) with a
// theatre-marquee skin, the bench kept above y 1480, screen-space fireworks and the card helpers. Pure functions of time.
import { W, H } from '@engine/gl';
import { HEX, rgba } from '@engine/palette';
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import * as K from '@kit/_kinetic';
import { css, glow, WHITE, type RGB } from './leds';

type C = CanvasRenderingContext2D;

export const ST = {
  CX: 500,
  CY: 830,
  CW: 856,
  CH: 720,
  FLOOR: 1372,
};

export const HEAVY = () => F.archivo(100, 900);
export const BOLD = () => F.archivo(100, 700);
export const MONO = () => F.mono(600);

const BULB: RGB = [255, 196, 72];

/** points every ~`gap` px along a rounded rectangle centred at the origin, clockwise from the top left */
export function around(w: number, h: number, r: number, gap: number): [number, number][] {
  const sx = w - 2 * r, sy = h - 2 * r, q = (Math.PI / 2) * r, len = 2 * sx + 2 * sy + 4 * q;
  const n = Math.round(len / gap);
  const out: [number, number][] = [];
  const segs: [number, (u: number) => [number, number]][] = [
    [sx, (u) => [-w / 2 + r + u, -h / 2]],
    [q, (u) => [w / 2 - r + r * Math.sin(u / r), -h / 2 + r - r * Math.cos(u / r)]],
    [sy, (u) => [w / 2, -h / 2 + r + u]],
    [q, (u) => [w / 2 - r + r * Math.cos(u / r), h / 2 - r + r * Math.sin(u / r)]],
    [sx, (u) => [w / 2 - r - u, h / 2]],
    [q, (u) => [-w / 2 + r - r * Math.sin(u / r), h / 2 - r + r * Math.cos(u / r)]],
    [sy, (u) => [-w / 2, h / 2 - r - u]],
    [q, (u) => [-w / 2 + r - r * Math.cos(u / r), -h / 2 + r - r * Math.sin(u / r)]],
  ];
  for (let i = 0; i < n; i++) {
    let s = (i / n) * len;
    for (const [l, p] of segs) { if (s <= l) { out.push(p(s)); break; } s -= l; }
  }
  return out;
}
const RING = around(ST.CW - 36, ST.CH - 36, 30, 56);

/** a marquee sign: shadow, face, rim and a ring of bulbs that chase slowly (`f` cycles a second, smooth, never blinking); `lit`
 * dims the bulbs (the first and last half second, so frame 0 reads as the card) */
export function sign(c: C, t: number, f: number, fill: string, line: string, lit = 1) {
  const w = ST.CW, h = ST.CH;
  c.fillStyle = 'rgba(0,0,0,0.22)';
  c.beginPath(); c.roundRect(-w / 2 - 10, -h / 2 + 22, w + 20, h + 12, 56); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.2)';
  c.beginPath(); c.roundRect(-w / 2 - 4, -h / 2 + 12, w + 8, h + 6, 50); c.fill();
  c.fillStyle = fill;
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 46); c.fill();
  c.strokeStyle = line; c.lineWidth = 4;
  c.beginPath(); c.roundRect(-w / 2 + 34, -h / 2 + 34, w - 68, h - 68, 22); c.stroke();
  const lum = RING.map((_, i) => 0.5 + 0.5 * Math.sin(TAU * (i / 6 - f * t)));
  c.fillStyle = '#3A2410';
  c.beginPath(); for (const [x, y] of RING) { c.moveTo(x + 9.5, y); c.arc(x, y, 9.5, 0, TAU); } c.fill();
  c.save(); c.globalAlpha *= lit;
  RING.forEach(([x, y], i) => {
    const l = lum[i]!;
    c.fillStyle = css([150 + 105 * l, 108 + 130 * l, 40 + 140 * l]);
    c.beginPath(); c.arc(x, y, 6.5, 0, TAU); c.fill();
    glow(c, x, y, 24, BULB, 0.2 + 0.5 * l);
  });
  c.restore();
}

let soft: HTMLCanvasElement | null = null;
function bokeh() {
  if (!soft) {
    soft = document.createElement('canvas');
    soft.width = soft.height = 128;
    const x = soft.getContext('2d', { willReadFrequently: true })!;
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,205,110,0.95)'); g.addColorStop(0.55, 'rgba(255,190,90,0.75)'); g.addColorStop(0.72, 'rgba(255,170,70,0.2)'); g.addColorStop(1, 'rgba(255,170,70,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  }
  return soft;
}

/** the house: plum dark, a spotlight tinted by the current card, out-of-focus bulbs, spot beams, the stage floor and a bulb arch */
export function house(c: C, t: number, dur: number, accent: RGB, chase: number, lit = 1) {
  c.fillStyle = HEX.ink; c.fillRect(0, 0, W, H);
  const g = c.createRadialGradient(ST.CX, ST.CY, 100, ST.CX, ST.CY, 1100);
  g.addColorStop(0, css(accent, 0.3)); g.addColorStop(0.5, css(accent, 0.1)); g.addColorStop(1, css(accent, 0));
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // far bulbs, drifting on loop-safe circles
  const b = bokeh(), k = (TAU * t) / dur;
  for (let i = 0; i < 26; i++) {
    const r = 10 + 30 * hash(i, 3), m = 1 + (i % 3);
    const x = hash(i, 1) * W + 30 * Math.sin(k * m + i), y = 80 + hash(i, 2) * 1240 + 22 * Math.cos(k * m * 2 + i * 2.3);
    c.globalAlpha = 0.05 + 0.1 * hash(i, 4) + 0.03 * Math.sin(k * (3 + (i % 4)) + i);
    c.drawImage(b, x - r, y - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
  // two slow theatre spotlights from the top corners, three nested cones each so the edges stay soft
  for (const side of [-1, 1]) {
    const ox = ST.CX + side * 640, sweep = 0.11 * Math.sin(k * 2 + side);
    const a = Math.PI / 2 + side * 0.48 + sweep;
    const beam = c.createLinearGradient(ox, -40, ox + Math.cos(a) * 1500, -40 + Math.sin(a) * 1500);
    beam.addColorStop(0, 'rgba(255,220,160,0.045)'); beam.addColorStop(0.7, 'rgba(255,220,160,0.016)'); beam.addColorStop(1, 'rgba(255,220,160,0)');
    c.fillStyle = beam;
    for (const spread of [0.15, 0.105, 0.065]) {
      c.beginPath();
      c.moveTo(ox - 24, -40); c.lineTo(ox + 24, -40);
      c.lineTo(ox + Math.cos(a - spread) * 1600, -40 + Math.sin(a - spread) * 1600);
      c.lineTo(ox + Math.cos(a + spread) * 1600, -40 + Math.sin(a + spread) * 1600);
      c.closePath(); c.fill();
    }
  }
  // floor, lit by whatever is on the card
  const f = c.createLinearGradient(0, ST.FLOOR, 0, H);
  f.addColorStop(0, '#2C1739'); f.addColorStop(1, '#0F0815');
  c.fillStyle = f; c.fillRect(0, ST.FLOOR + 6, W, H - ST.FLOOR - 6);
  c.save(); c.translate(ST.CX, ST.FLOOR + 10); c.scale(1, 0.22);
  glow(c, 0, 0, 700, accent, 0.75);
  c.restore();
  c.globalAlpha = lit; // the marquee bulbs (floor and arch)
  for (let i = 0; i < 12; i++) {
    const x = 40 + i * 91, l = 0.5 + 0.5 * Math.sin(TAU * (i / 4 - chase * t));
    c.fillStyle = css([200 + 55 * l, 150 + 80 * l, 60 + 90 * l]);
    c.beginPath(); c.arc(x, 1540, 9, 0, TAU); c.fill();
    glow(c, x, 1540, 46, BULB, 0.3 + 0.4 * l);
  }
  // the arch above the captions
  for (let i = 0; i <= 20; i++) {
    const u = i / 20, x = ST.CX - 408 + 816 * u, y = 280 - 450 * u * (1 - u), l = 0.5 + 0.5 * Math.sin(TAU * (i / 5 - chase * t));
    c.fillStyle = css([180 + 75 * l, 130 + 105 * l, 50 + 120 * l]);
    c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill();
    glow(c, x, y, 30, BULB, 0.2 + 0.45 * l);
  }
  c.globalAlpha = 1;
  title(c, "NEW YEAR'S EVE", ST.CX, 250, 36, rgba('ash', 0.9), { sp: 5 });
}

/** near, out-of-focus bulbs that swing past while cards swap (u 0..1): a second, faster depth layer */
export function nearBulbs(c: C, u: number, seed: number) {
  const b = bokeh(), k = ease.inOutQuad(clamp(u));
  [[330, 130, 0], [1060, 100, 260], [1600, 170, -200]].forEach(([y, r, off], i) => {
    const x = 1400 + off! - 1900 * k + 60 * hash(seed, i);
    c.globalAlpha = 0.16 * Math.sin(Math.PI * clamp(u));
    c.drawImage(b, x - r!, y! - r!, r! * 2, r! * 2);
  });
  c.globalAlpha = 1;
}

/** a little strip-of-lights mark for the bench tile */
function mark(c: C, x: number, y: number) {
  c.save(); c.translate(x, y);
  c.fillStyle = HEX.ink; c.beginPath(); c.roundRect(-27, -13, 54, 26, 8); c.fill();
  ([[255, 80, 90], [255, 201, 60], [79, 214, 196]] as RGB[]).forEach((col, i) => {
    c.fillStyle = css(col); c.beginPath(); c.arc(-15 + i * 15, 0, 6, 0, TAU); c.fill();
    glow(c, -15 + i * 15, 0, 14, col, 0.8);
  });
  c.restore();
}

/** the workbench: types a teaser, then the name when the voice says it, plus the licence; during `next` the licence gives way to
 * a teaser for what comes; from `reset` it cross-fades back to frame 0 (the loop) */
export function bench(c: C, t: number, o: { teaser: string; name: string; licence: string; reveal: number; reset: number; next?: { text: string; from: number; to: number } }) {
  const x = 100, y = ST.FLOOR, w = 800, h = 104;
  c.save();
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(x, y + 12, w, h, 30); c.fill();
  c.fillStyle = '#2A1636'; c.beginPath(); c.roundRect(x, y, w, h, 30); c.fill();
  c.strokeStyle = HEX.graphite; c.lineWidth = 3; c.stroke();
  c.fillStyle = rgba('signal', 0.6); c.fillRect(x + 40, y, w - 80, 4);
  const u = clamp((t - o.reset) / 0.2);
  const content = (at: number, a: number) => {
    if (a <= 0) return;
    c.save(); c.globalAlpha *= a;
    const named = at >= o.reveal;
    const ix = x + 62, iy = y + h / 2 + 2;
    c.fillStyle = named ? HEX.signal : HEX.graphite;
    c.beginPath(); c.roundRect(ix - 34, iy - 34, 68, 68, 16); c.fill();
    if (named) mark(c, ix, iy);
    else K.label(c, '?', ix, iy + 15, 44, { fam: HEAVY(), col: HEX.bone });
    const full = named ? o.name : o.teaser, t0 = named ? o.reveal : -1;
    const n = Math.min(full.length, Math.floor(clamp((at - t0) / (named ? 0.3 : 0.5)) * full.length + 1e-6));
    const shown = full.slice(0, n);
    K.label(c, shown, x + 118, iy + 14, 40, { fam: HEAVY(), align: 'left', col: named ? HEX.bone : HEX.ash });
    if (n < full.length || Math.floor(at * 2.2) % 2 === 0) {
      c.fillStyle = HEX.signal; c.fillRect(x + 124 + measure(shown, HEAVY(), 40), iy - 24, 5, 46);
    }
    if (named) {
      // the licence dips out before the teaser comes in (and back the same way), so the two never overlap
      const n = o.next, ramp = (t0: number) => clamp((at - t0) / 0.12);
      const tease = n ? ramp(n.from + 0.12) * (1 - ramp(n.to - 0.26)) : 0;
      const lic = n ? Math.max(1 - ramp(n.from), ramp(n.to - 0.12)) : 1;
      if (lic > 0) {
        c.save(); c.globalAlpha *= lic;
        K.popAt(c, at, o.reveal + 0.25, x + w - 130, iy - 2, () => K.pill(c, o.licence, 0, 0, { size: 30, fill: rgba('acid', 0.16), col: HEX.acid, line: HEX.acid }));
        c.restore();
      }
      if (n && tease > 0) {
        c.save(); c.globalAlpha *= tease;
        K.popAt(c, at, n.from + 0.12, x + w - 262, iy - 2, () => K.pill(c, n.text, 0, 0, { size: 34, fill: rgba('signal', 0.16), col: HEX.signal, line: HEX.signal }));
        c.restore();
      }
    }
    c.restore();
  };
  // the name dips out before the teaser comes back, so two texts never overlap
  content(Math.min(t, o.reset), 1 - clamp(2 * u));
  if (u > 0.5) content(0, 2 * u - 1);
  c.restore();
}

/** one line of text, optionally squeezed to maxW */
export function title(c: C, s: string, x: number, y: number, size: number, col: string, o: { align?: CanvasTextAlign; sp?: number; fam?: string; maxW?: number } = {}) {
  c.save();
  const fam = o.fam ?? HEAVY(), w = o.maxW ? measure(s, fam, size, o.sp ?? 0) : 0;
  c.font = font(fam, o.maxW && w > o.maxW ? (size * o.maxW) / w : size); c.textAlign = o.align ?? 'center'; c.textBaseline = 'alphabetic';
  c.letterSpacing = `${o.sp ?? 0}px`;
  c.fillStyle = col; c.fillText(s, x, y);
  c.letterSpacing = '0px';
  c.restore();
}

/** the ILLUSTRATION tag, always bottom right with room to the rim */
export function illustration(c: C, s = 'ILLUSTRATION') {
  title(c, s, 370, 302, 28, rgba('ash', 0.95), { align: 'right', sp: s.length > 12 ? 1 : 2, fam: BOLD() });
}

/** a rubber stamp that lands from 1.18x in 0.12 s (the kit's starts at 2.1x and was clipped by the card) */
export function stampAt(c: C, t: number, t0: number, s: string, x: number, y: number, o: { col?: string; size?: number; rot?: number } = {}) {
  if (t < t0) return;
  const u = clamp((t - t0) / 0.12), k = lerp(1.18, 1, ease.inQuad(u));
  const size = o.size ?? 92, col = o.col ?? HEX.signal, w = measure(s, HEAVY(), size) + size * 0.9, h = size * 1.45;
  c.save(); c.translate(x, y); c.rotate(o.rot ?? -0.06); c.scale(k, k); c.globalAlpha *= clamp((t - t0) / 0.04);
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 14); c.fillStyle = HEX.ink; c.fill(); c.strokeStyle = col; c.lineWidth = 8; c.stroke();
  title(c, s, 0, size * 0.36, size, col);
  c.restore();
}

// screen-space fireworks of the payoff: [x, y, delay, colour], all clear of the HAPPY NEW YEAR band (y 530..612)
const SHOW: [number, number, number, RGB][] = [
  [150, 780, 0, [255, 201, 60]],
  [890, 720, 0.25, [79, 214, 196]],
  [520, 1090, 0.5, [255, 80, 180]],
  [120, 1060, 0.8, [120, 190, 255]],
  [890, 980, 1.1, [255, 130, 60]],
];
/** glowing particle fireworks over the whole frame, `age0` seconds after the first one */
export function skyFireworks(c: C, age0: number, fade = 1) {
  SHOW.forEach(([x, y, d, col], b) => {
    const age = age0 - d;
    if (age <= 0 || age >= 1.2) return;
    const k = ease.outCubic(clamp(age / 0.9)), kp = ease.outCubic(clamp((age - 0.05) / 0.9)), a = Math.pow(1 - age / 1.2, 1.5) * fade;
    glow(c, x, y, 170, col, 0.8 * fade * Math.max(0, 1 - age / 0.2));
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    c.strokeStyle = css(col, 0.55 * a); c.lineWidth = 8;
    c.beginPath();
    const P: [number, number][] = [];
    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * TAU + 0.35 * hash(b, i, 1), R = 520 * (0.45 + 0.55 * hash(b, i, 2));
      const px = x + Math.cos(ang) * R * k, py = y + Math.sin(ang) * R * k + 220 * age * age;
      c.moveTo(x + Math.cos(ang) * R * kp, y + Math.sin(ang) * R * kp + 220 * Math.max(0, age - 0.05) ** 2);
      c.lineTo(px, py);
      P.push([px, py]);
    }
    c.stroke();
    c.restore();
    P.forEach(([px, py], i) => {
      glow(c, px, py, 18 + 22 * a, col, a);
      if (i % 3 === 0) { c.fillStyle = css(WHITE, a); c.beginPath(); c.arc(px, py, 2 + 2.5 * a, 0, TAU); c.fill(); }
    });
  });
}

export const eio = (u: number) => ease.inOutQuad(clamp(u));
