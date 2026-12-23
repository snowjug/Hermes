// Core math, drawing and text helpers of the series renderer. Canvas is 1080x1920; everything is a pure function of time.
'use strict';
const W = 1080, H = 1920;
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
/** Map v from [a, b] to [0, 1] (clamped). */
const prog = (v, a, b) => clamp((v - a) / (b - a || 1e-9));
const smooth = (t) => t * t * (3 - 2 * t);
// The series' style (owner, addendum 4): Batra's energy, only a little softer: quick springs with a small overshoot.
const E = {
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => 1 + 2.3 * Math.pow(t - 1, 3) + 1.3 * Math.pow(t - 1, 2),
  quint: (t) => 1 - Math.pow(1 - t, 5),
};
/** Appear scale: 0 before t0, then springs from 0.6 to 1 with a small overshoot (use fadeOf(k) as the alpha). */
const pop = (t, t0, d = 0.35) => (t < t0 ? 0 : 0.6 + 0.4 * E.back(prog(t, t0, t0 + d)));
const fadeOf = (k) => clamp((k - 0.6) / 0.3);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
/** Smooth 1D value noise in [-1, 1]. */
function noise(x, seed = 1) {
  const i = Math.floor(x), f = x - i;
  const h = (n) => { const r = rng((n * 2654435761 + seed * 97) >>> 0); r(); return r() * 2 - 1; };
  return lerp(h(i), h(i + 1), smooth(f));
}

function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); }
function ellipse(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); }
function rrect(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function poly(c, pts, close = true) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
}
/** Fill then outline the current path. */
function paint(c, fill, stroke, lw = 5) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}
/** A thick polyline with an outline: limbs, ropes, poles. */
function capsule(c, pts, width, fill, outline = '#2b1a12', ow = 5) {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (outline) { c.strokeStyle = outline; c.lineWidth = width + ow * 2; poly(c, pts, false); c.stroke(); }
  c.strokeStyle = fill;
  c.lineWidth = width;
  poly(c, pts, false);
  c.stroke();
}
function lingrad(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([p, col]) => g.addColorStop(p, col));
  return g;
}
function radgrad(c, x, y, r0, r1, stops) {
  const g = c.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach(([p, col]) => g.addColorStop(p, col));
  return g;
}
/** Run fn inside a translate / rotate / scale (all optional). */
function xform(c, { x = 0, y = 0, s = 1, sx, sy, r = 0, a }, fn) {
  c.save();
  c.translate(x, y);
  if (r) c.rotate(r);
  c.scale(sx ?? s, sy ?? s);
  if (a !== undefined) c.globalAlpha *= a;
  fn(c);
  c.restore();
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function shade(hex, k) { // k < 0 darker, k > 0 lighter
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

// ---------------------------------------------------------------- text
const FONT = {
  title: (s) => `700 ${s}px Teko, NotoDeva, sans-serif`,
  cap: (s) => `800 ${s}px Mukta, NotoDeva, sans-serif`,
  body: (s, w = 700) => `${w} ${s}px Mukta, NotoDeva, sans-serif`,
  round: (s, w = 800) => `${w} ${s}px Baloo2, NotoDeva, sans-serif`,
};
/** Text with a dark outline and a soft drop shadow. Big text outside captions and stamps is logged for build.py's check. */
const TEXT_LOG = { on: false, quiet: false, seen: [] };
/** Faces (and cards that must stay readable) on the canvas, in px: player.js places captions clear of them and
 *  build.py checks it. Draw code for a new character or animal calls logFace(c, x, y, rx, ry) around its face. */
const FACE_LOG = { on: false, boxes: [] };
function logFace(c, x, y, rx, ry) {
  if (!FACE_LOG.on || c.globalAlpha < 0.35) return;
  const m = c.getTransform();
  const pts = [[x - rx, y - ry], [x + rx, y - ry], [x - rx, y + ry], [x + rx, y + ry]]
    .map(([px, py]) => [m.a * px + m.c * py + m.e, m.b * px + m.d * py + m.f]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  FACE_LOG.boxes.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
}
function otext(c, str, x, y, { font, fill = '#fff', stroke = '#140c06', sw = 12, align = 'center', base = 'alphabetic', shadow = 0.45 } = {}) {
  if (TEXT_LOG.on && !TEXT_LOG.quiet) {
    const px = parseFloat(/([\d.]+)px/.exec(font)?.[1] || 0) * Math.hypot(c.getTransform().a, c.getTransform().b);
    if (px > 100) TEXT_LOG.seen.push({ px: Math.round(px), text: String(str) });
  }
  c.save();
  c.font = font;
  c.textAlign = align;
  c.textBaseline = base;
  c.lineJoin = 'round';
  c.miterLimit = 2;
  if (shadow) {
    c.fillStyle = `rgba(0,0,0,${shadow})`;
    c.strokeStyle = `rgba(0,0,0,${shadow})`;
    c.lineWidth = sw;
    if (sw) c.strokeText(str, x, y + Math.max(6, sw * 0.6));
    c.fillText(str, x, y + Math.max(6, sw * 0.6));
  }
  if (sw) { c.strokeStyle = stroke; c.lineWidth = sw; c.strokeText(str, x, y); }
  c.fillStyle = fill;
  c.fillText(str, x, y);
  c.restore();
}
function textWidth(c, str, font) { c.save(); c.font = font; const w = c.measureText(str).width; c.restore(); return w; }
