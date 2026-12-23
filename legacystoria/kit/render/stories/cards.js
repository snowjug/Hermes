// Riddle cards (jharokha arches in indigo and gold), their icons and the countdown. Original design.
'use strict';

function archPath(c, w, h) {
  c.beginPath();
  c.moveTo(-w / 2, h / 2);
  c.lineTo(-w / 2, -h / 2 + w * 0.42);
  c.quadraticCurveTo(-w / 2, -h / 2 + w * 0.1, -w * 0.2, -h / 2 + w * 0.08);
  c.quadraticCurveTo(-w * 0.06, -h / 2 + w * 0.02, 0, -h / 2 - w * 0.1);
  c.quadraticCurveTo(w * 0.06, -h / 2 + w * 0.02, w * 0.2, -h / 2 + w * 0.08);
  c.quadraticCurveTo(w / 2, -h / 2 + w * 0.1, w / 2, -h / 2 + w * 0.42);
  c.lineTo(w / 2, h / 2);
  c.closePath();
}

/** One card at (x, y) centre. o = { flip: 0..1 (0 "?" side, 1 face side), icon(c), label, glow 0..1, dim 0..1, k: appear } */
function riddleCard(c, x, y, w, h, o = {}) {
  const k = o.k ?? 1;
  if (k <= 0) return;
  const flip = o.flip ?? 0, face = flip >= 0.5, sx = Math.max(0.02, Math.abs(1 - 2 * flip));
  c.save(); c.translate(x, y + (1 - E.out(k)) * 140);
  c.globalAlpha *= clamp(k * 2);
  logFace(c, 0, 0, w / 2 + 13, h / 2 + 13);
  const g = o.glow || 0;
  if (g > 0) { glow(c, 0, 0, w * 1.25, '#ffd45a', 0.85 * g); c.scale(1 + 0.1 * g, 1 + 0.1 * g); }
  c.scale(sx, 1);
  archPath(c, w + 26, h + 26); ink(c, g > 0.5 ? '#ffd45a' : GOLD, 7);
  archPath(c, w, h);
  ink(c, face ? '#f6ead0' : '#1f2466', 6);
  if (face) {
    c.save(); c.translate(0, -26); o.icon?.(c); c.restore();
    c.fillStyle = INK2; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = FONT.cap(52);
    c.fillText(o.label || '', 0, h / 2 - 58);
  } else {
    archPath(c, w - 34, h - 34); paint(c, null, 'rgba(242,189,61,0.75)', 4);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; circle(c, Math.cos(a) * 74, Math.sin(a) * 74, 6); c.fillStyle = 'rgba(242,189,61,0.8)'; c.fill(); }
    c.fillStyle = '#ffe39a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = FONT.title(170);
    c.fillText('?', 0, 8);
  }
  if ((o.dim || 0) > 0) { archPath(c, w + 26, h + 26); c.fillStyle = `rgba(12,8,30,${0.62 * o.dim})`; c.fill(); }
  c.restore();
}

// ------------------------------------------------------------ icons
function iconVeer(c) { // bow drawn with an arrow
  c.save(); c.rotate(-0.55);
  c.beginPath(); c.arc(-26, 0, 108, -1.25, 1.25); paint(c, null, INK2, 24); paint(c, null, '#b5652a', 14);
  const tipA = [-26 + Math.cos(-1.25) * 108, Math.sin(-1.25) * 108], tipB = [-26 + Math.cos(1.25) * 108, Math.sin(1.25) * 108];
  c.beginPath(); c.moveTo(...tipA); c.lineTo(-58, 0); c.lineTo(...tipB); paint(c, null, '#4a3a2a', 5);
  tube(c, [[-58, 0], [104, 0]], 9, '#e0b060', 4);
  poly(c, [[98, -18], [134, 0], [98, 18]]); ink(c, '#aab2c0', 4);
  for (const dy of [-1, 1]) { poly(c, [[-62, 0], [-84, dy * 24], [-40, 0]]); ink(c, '#c8283a', 3.5); }
  c.restore();
}
function iconGyani(c) { // an open palm-leaf manuscript under a third eye
  for (let i = 0; i < 3; i++) { rrect(c, -104, 34 + i * 24, 208, 22, 7); ink(c, i % 2 ? '#e8c98a' : '#f3dca8', 4); }
  circle(c, -60, 70, 6); circle(c, 60, 70, 6); c.fillStyle = INK2; c.fill();
  c.beginPath(); c.moveTo(-84, -36); c.quadraticCurveTo(0, -118, 84, -36); c.quadraticCurveTo(0, 30, -84, -36); c.closePath(); ink(c, '#fffaf0', 7);
  circle(c, 0, -38, 30); ink(c, '#2a52c9', 5); circle(c, 0, -38, 12); c.fillStyle = INK2; c.fill(); circle(c, 8, -46, 6); c.fillStyle = '#fff'; c.fill();
  for (const a of [-2.3, -1.57, -0.84]) { tube(c, [[Math.cos(a) * 92, -40 + Math.sin(a) * 80], [Math.cos(a) * 124, -40 + Math.sin(a) * 112]], 9, GOLD, 4); }
}
function iconJadugar(c) { // the flying chariot in small
  c.save(); c.scale(0.34, 0.34); c.translate(0, 40);
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) taper(c, [side * 230, -30], [side * (320 + i * 30), -130 + i * 30], [side * (390 + i * 16), -170 + i * 60], 40, 4, '#ffd86b', 8);
  for (const px of [-150, 150]) tube(c, [[px, -40], [px, -250]], 22, '#c9902e', 10);
  blob(c, [[-220, -240], [-110, -340], [0, -420], [110, -340], [220, -240], [0, -262]], 0.6); ink(c, '#c23a3f', 16);
  blob(c, [[-260, -60], [0, -10], [260, -60], [240, 40], [150, 100], [-150, 100], [-240, 40]], 0.55); ink(c, '#e0a233', 18);
  wheel(c, -130, 130, 70, 0.3); wheel(c, 130, 130, 70, 0.3);
  c.restore();
  for (const [x, y, r] of [[-86, -96, 18], [92, -70, 14], [70, 96, 16]]) sparkle(c, x, y, r, '#c9902e');
}

const ICONS = { veer: iconVeer, gyani: iconGyani, jadugar: iconJadugar };

/** A countdown medallion: a ring burning down with the number n inside; u 0..1 how far this number has run. */
function countdown(c, x, y, n, u) {
  c.save(); c.translate(x, y);
  const s = 1 + 0.25 * (1 - E.out(clamp(u * 3)));
  c.scale(s, s);
  logFace(c, 0, 0, 92, 92);
  circle(c, 0, 0, 92); ink(c, '#151a4a', 8);
  c.beginPath(); c.arc(0, 0, 74, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - clamp(u))); paint(c, null, '#ffc53a', 14);
  c.fillStyle = '#fff4cf'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = FONT.title(98);
  c.fillText(String(n), 0, 8);
  c.restore();
}
