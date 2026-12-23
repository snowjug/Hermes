// Jointed cartoon puppets: big round heads, expressive faces, two-bone IK for arms and legs.
// character(ctx, spec, pose, x, y, s): (x, y) is the ground point between the feet; an adult is ~590 units tall at s=1.
'use strict';

const INK = '#2a1a12';
const BODY = {
  adult: { headY: -452, rx: 108, ry: 114, neckY: -346, shY: -316, shX: 78, hipY: -178, hipX: 36, upper: 92, fore: 86, thigh: 86, shin: 84, armW: 40, legW: 52, handR: 24, topW: 176, botW: 132 },
  child: { headY: -366, rx: 106, ry: 110, neckY: -262, shY: -236, shX: 60, hipY: -128, hipX: 28, upper: 66, fore: 62, thigh: 62, shin: 60, armW: 33, legW: 42, handR: 20, topW: 136, botW: 108 },
};

function ik(sx, sy, tx, ty, a, b, bend) {
  let dx = tx - sx, dy = ty - sy;
  let d = Math.hypot(dx, dy) || 1e-3;
  const dmax = a + b - 0.5, dmin = Math.abs(a - b) + 0.5;
  if (d > dmax) { tx = sx + (dx / d) * dmax; ty = sy + (dy / d) * dmax; d = dmax; }
  if (d < dmin) { tx = sx + (dx / d) * dmin; ty = sy + (dy / d) * dmin; d = dmin; }
  const base = Math.atan2(ty - sy, tx - sx);
  const al = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const ex = sx + a * Math.cos(base + bend * al), ey = sy + a * Math.sin(base + bend * al);
  return [[sx, sy], [ex, ey], [tx, ty]];
}

function hand(c, x, y, r, skin, angle, kind = 'relaxed') {
  c.save();
  c.translate(x, y);
  c.rotate(angle - Math.PI / 2);
  if (kind === 'flat') { // open palm, fingers together and long (the salute shows the palm)
    rrect(c, -r * 0.55, -r * 0.3, r * 1.1, r * 3.2, r * 0.55);
    paint(c, skin, INK, 5);
    c.beginPath();
    for (const dx of [-0.18, 0.2]) { c.moveTo(r * dx, r * 1.75); c.lineTo(r * dx, r * 2.75); }
    paint(c, null, shade(skin, -0.3), 2.5);
    capsule(c, [[-r * 0.45, r * 0.5], [-r * 0.85, r * 1.35]], r * 0.45, skin, INK, 4);
  } else if (kind === 'thumb') {
    rrect(c, -r * 0.9, -r * 0.6, r * 1.8, r * 1.65, r * 0.7); paint(c, skin, INK, 5);
    capsule(c, [[r * 0.45, -r * 0.3], [r * 1.05, -r * 1.15]], r * 0.55, skin, INK, 4);
  } else if (kind === 'fist') {
    rrect(c, -r, -r * 0.8, r * 2, r * 1.8, r * 0.8); paint(c, skin, INK, 5);
    c.beginPath(); c.moveTo(-r * 0.55, r * 0.35); c.lineTo(r * 0.55, r * 0.35); paint(c, null, shade(skin, -0.35), 3.5);
  } else {
    ellipse(c, 0, r * 0.25, r * 0.92, r * 1.05); paint(c, skin, INK, 5);
    c.beginPath(); c.arc(r * 0.45, -r * 0.05, r * 0.45, -0.5, 1.6); paint(c, null, shade(skin, -0.3), 3.5);
  }
  c.restore();
}

/** A shoe under the ankle at (x, y), toe pointing to `dir`; its sole sits low enough to cover the round end of the leg. */
function shoe(c, x, y, w, color, dir = 1) {
  c.beginPath();
  c.moveTo(x - w * 0.55 * dir, y + 28);
  c.quadraticCurveTo(x - w * 0.62 * dir, y - 12, x - w * 0.1 * dir, y - 12);
  c.quadraticCurveTo(x + w * 0.75 * dir, y - 8, x + w * 0.74 * dir, y + 28);
  c.closePath();
  paint(c, color, INK, 5);
}

/** Outlined limb: a skin or cloth capsule; `split` colours the lower segment differently (short sleeves, shorts). */
function limb(c, pts, w, upper, lower) {
  capsule(c, pts, w, upper, INK, 5);
  if (lower && lower !== upper) {
    const [, e, h] = pts;
    capsule(c, [e, h], w - 6, lower, INK, 3);
    c.lineCap = 'butt';
    c.strokeStyle = shade(upper, -0.3);
    c.lineWidth = w;
    const dx = h[0] - e[0], dy = h[1] - e[1], l = Math.hypot(dx, dy) || 1;
    poly(c, [[e[0] - (dx / l) * 6, e[1] - (dy / l) * 6], [e[0] + (dx / l) * 6, e[1] + (dy / l) * 6]], false);
    c.stroke();
    c.lineCap = 'round';
  }
}

// ------------------------------------------------------------ torso and clothes
function torsoPath(c, B, o) {
  const top = B.shY - 20, bot = B.hipY + (o === 'kurta' ? 70 : 8);
  const tw = B.topW / 2, bw = B.botW / 2 + (o === 'kurta' ? 10 : 0);
  c.beginPath();
  c.moveTo(-bw, bot);
  c.lineTo(-tw, B.shY + 24);
  c.quadraticCurveTo(-tw, top, -tw + 44, top);
  c.lineTo(tw - 44, top);
  c.quadraticCurveTo(tw, top, tw, B.shY + 24);
  c.lineTo(bw, bot);
  c.quadraticCurveTo(0, bot + 12, -bw, bot);
  c.closePath();
}

function camo(c, seed, w, h, x0, y0, colors) {
  const r = rng(seed);
  for (let i = 0; i < 46; i++) {
    c.fillStyle = colors[i % colors.length];
    const x = x0 + r() * w, y = y0 + r() * h;
    ellipse(c, x, y, 12 + r() * 22, 7 + r() * 12, r() * TAU);
    c.fill();
  }
}

function star5(c, x, y, r, fill = '#f4c542') {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    c[i ? 'lineTo' : 'moveTo'](x + rr * Math.cos(a), y + rr * Math.sin(a));
  }
  c.closePath();
  paint(c, fill, '#7a5a10', 2);
}

function torso(c, B, o) {
  const top = B.shY - 20, bot = B.hipY + 8, tw = B.topW / 2, bw = B.botW / 2;
  const col = o.color;
  torsoPath(c, B, o.type);
  paint(c, col, null);
  c.save();
  torsoPath(c, B, o.type);
  c.clip();
  if (o.type === 'combat') camo(c, o.seed || 5, B.topW + 40, bot - top + 40, -tw - 20, top - 20, ['#4d5a2f', '#7b7348', '#3b4226', '#8c835a']);
  c.fillStyle = 'rgba(0,0,0,0.13)';
  c.beginPath(); c.moveTo(tw * 0.25, top - 10); c.quadraticCurveTo(tw * 0.55, (top + bot) / 2, tw * 0.2, bot + 20); c.lineTo(tw + 30, bot + 20); c.lineTo(tw + 30, top - 10); c.fill();
  c.restore();
  torsoPath(c, B, o.type);
  paint(c, null, INK, 6);

  const dark = shade(col, -0.35);
  const belt = (bc, buckle = '#d9b44a') => {
    rrect(c, -bw - 3, B.hipY - 16, 2 * bw + 6, 26, 6); paint(c, bc, INK, 5);
    rrect(c, -16, B.hipY - 19, 32, 32, 5); paint(c, buckle, INK, 4);
  };
  const collar = (cc) => {
    poly(c, [[-42, top + 2], [-6, top + 34], [-30, top + 44], [-56, top + 8]]); paint(c, cc, INK, 4);
    poly(c, [[42, top + 2], [6, top + 34], [30, top + 44], [56, top + 8]]); paint(c, cc, INK, 4);
  };
  if (o.type === 'school') {
    collar('#ffffff');
    poly(c, [[-12, top + 30], [12, top + 30], [18, top + 110], [0, top + 132], [-18, top + 110]]); paint(c, o.tie || '#8d1b23', INK, 4);
    belt('#2b2b35', '#c9ccd3');
  } else if (o.type === 'khaki' || o.type === 'army' || o.type === 'combat') {
    c.beginPath(); c.moveTo(0, top + 30); c.lineTo(0, bot); paint(c, null, dark, 3.5);
    collar(o.type === 'combat' ? shade(col, -0.12) : col);
    for (const sx of [-1, 1]) { // pockets and shoulder straps
      rrect(c, sx * 24 - (sx < 0 ? 46 : 0), top + 52, 46, 40, 6); paint(c, null, dark, 3.5);
      c.beginPath(); c.moveTo(sx * 22 - (sx < 0 ? 0 : 0), top + 64); c.lineTo(sx * 72, top + 64); paint(c, null, dark, 3);
      poly(c, [[sx * 42, top + 1], [sx * (tw - 6), top + 14], [sx * (tw - 10), top + 32], [sx * 40, top + 19]]); paint(c, shade(col, -0.1), INK, 3.5);
      for (let i = 0; i < (o.stars || 0); i++) star5(c, sx * (52 + i * 17), top + 12 + i * 3.4, 8);
    }
    for (let i = 0; i < 3; i++) { circle(c, 0, top + 52 + i * 34, 4.5); paint(c, o.type === 'combat' ? '#2f3320' : '#caa24a', INK, 2); }
    if (o.type === 'combat') {
      for (const sx of [-1, 1]) { capsule(c, [[sx * 56, top + 8], [sx * 40, bot - 10]], 14, '#54492c', INK, 3); }
      for (const px of [-56, -12, 30]) { rrect(c, px, B.hipY - 52, 34, 42, 8); paint(c, '#6b5f3a', INK, 4); }
      belt('#54492c', '#6b5f3a');
    } else belt(o.belt || '#5a3a1e');
  } else if (o.type === 'shirt' || o.type === 'kurta') {
    collar(shade(col, 0.15));
    c.beginPath(); c.moveTo(0, top + 30); c.lineTo(0, B.hipY + (o.type === 'kurta' ? 20 : 0)); paint(c, null, dark, 3.5);
    for (let i = 0; i < 4; i++) { circle(c, 7, top + 46 + i * 28, 3.5); paint(c, dark, null); }
    if (o.type === 'shirt') belt('#3a2a1c');
  } else if (o.type === 'sweater') {
    poly(c, [[-34, top], [0, top + 52], [34, top]], false); paint(c, o.shirt || '#f2efe8', INK, 5);
    poly(c, [[-30, top], [0, top + 40], [30, top]]); paint(c, o.shirt || '#f2efe8', null);
    c.beginPath(); c.moveTo(-44, top); c.lineTo(0, top + 62); c.lineTo(44, top); paint(c, null, dark, 9);
    rrect(c, -bw - 2, B.hipY - 14, 2 * bw + 4, 22, 8); paint(c, shade(col, -0.18), INK, 4);
    if (o.stripe) { c.fillStyle = o.stripe; c.fillRect(-tw + 10, top + 78, 2 * tw - 20, 14); }
  }
}

function saree(c, B, o) {
  const top = B.shY - 18, tw = B.topW / 2 - 10;
  c.beginPath(); // long pleated skirt down to the ankles
  c.moveTo(-B.botW / 2 + 4, B.hipY - 12);
  c.quadraticCurveTo(-B.botW / 2 - 44, -90, -B.botW / 2 - 30, -8);
  c.lineTo(B.botW / 2 + 30, -8);
  c.quadraticCurveTo(B.botW / 2 + 44, -90, B.botW / 2 - 4, B.hipY - 12);
  c.closePath();
  paint(c, o.color, INK, 6);
  for (const px of [-20, 0, 20]) { c.beginPath(); c.moveTo(px * 0.5, B.hipY); c.lineTo(px * 1.6, -14); paint(c, null, shade(o.color, -0.3), 3.5); }
  c.beginPath(); c.moveTo(-B.botW / 2 - 30, -22); c.lineTo(B.botW / 2 + 30, -22); paint(c, null, o.border || '#f2b632', 12);
  c.beginPath(); // blouse
  c.moveTo(-B.botW / 2 + 6, B.hipY); c.lineTo(-tw, B.shY + 22); c.quadraticCurveTo(-tw, top, -tw + 40, top);
  c.lineTo(tw - 40, top); c.quadraticCurveTo(tw, top, tw, B.shY + 22); c.lineTo(B.botW / 2 - 6, B.hipY); c.closePath();
  paint(c, o.blouse || shade(o.color, -0.25), INK, 6);
  poly(c, [[-tw + 6, B.shY + 2], [-tw + 54, top + 4], [B.botW / 2 + 4, B.hipY + 6], [-4, B.hipY + 12]]); // pallu
  paint(c, shade(o.color, 0.08), INK, 5);
  c.beginPath(); c.moveTo(-tw + 50, top + 8); c.lineTo(B.botW / 2 - 4, B.hipY + 4); paint(c, null, o.border || '#f2b632', 9);
}

// ------------------------------------------------------------ head, face, hair, hats
function hairBack(c, hx, hy, rx, ry, h) {
  if (h.style === 'bun') {
    circle(c, hx + rx * 0.05, hy - ry * 1.02, rx * 0.42); paint(c, h.color, INK, 5);
    ellipse(c, hx, hy + ry * 0.02, rx * 1.09, ry * 1.08); paint(c, h.color, INK, 5);
  } else if (h.style === 'long') {
    rrect(c, hx - rx * 1.12, hy - ry * 0.8, rx * 2.24, ry * 1.95, rx * 0.7); paint(c, h.color, INK, 5);
  }
}

function hairFront(c, hx, hy, rx, ry, h) {
  const col = h.color, top = hy - ry;
  c.beginPath();
  if (h.style === 'short' || h.style === 'crew' || h.style === 'side') {
    const lift = h.style === 'crew' ? 0.03 : h.style === 'side' ? 0.16 : 0.1;
    c.moveTo(hx - rx * 1.01, hy - ry * 0.02);
    c.bezierCurveTo(hx - rx * 1.14, hy - ry * 0.75, hx - rx * 0.66, top - ry * lift, hx, top - ry * lift);
    c.bezierCurveTo(hx + rx * 0.7, top - ry * lift, hx + rx * 1.14, hy - ry * 0.75, hx + rx * 1.01, hy - ry * 0.02);
    c.lineTo(hx + rx * 0.86, hy - ry * 0.34);
    if (h.style === 'side') {
      c.bezierCurveTo(hx + rx * 0.7, hy - ry * 0.7, hx + rx * 0.1, hy - ry * 0.42, hx - rx * 0.34, hy - ry * 0.74);
      c.bezierCurveTo(hx - rx * 0.5, hy - ry * 0.5, hx - rx * 0.8, hy - ry * 0.5, hx - rx * 0.86, hy - ry * 0.3);
    } else {
      c.bezierCurveTo(hx + rx * 0.66, hy - ry * 0.74, hx + rx * 0.2, hy - ry * 0.6, hx, hy - ry * 0.66);
      c.bezierCurveTo(hx - rx * 0.3, hy - ry * 0.72, hx - rx * 0.72, hy - ry * 0.66, hx - rx * 0.86, hy - ry * 0.34);
    }
    c.closePath();
    paint(c, col, INK, 5);
    if (h.style === 'side') { c.beginPath(); c.moveTo(hx - rx * 0.34, hy - ry * 0.74); c.quadraticCurveTo(hx - rx * 0.3, hy - ry * 0.95, hx - rx * 0.1, top - ry * 0.08); paint(c, null, shade(col, 0.25), 4); }
  } else if (h.style === 'mop') {
    c.moveTo(hx - rx * 1.06, hy + ry * 0.04);
    c.bezierCurveTo(hx - rx * 1.25, hy - ry * 0.9, hx - rx * 0.5, top - ry * 0.3, hx + rx * 0.1, top - ry * 0.12);
    c.bezierCurveTo(hx + rx * 0.9, top - ry * 0.08, hx + rx * 1.2, hy - ry * 0.55, hx + rx * 1.05, hy + ry * 0.02);
    c.quadraticCurveTo(hx + rx * 0.9, hy - ry * 0.4, hx + rx * 0.62, hy - ry * 0.45);
    c.quadraticCurveTo(hx + rx * 0.45, hy - ry * 0.3, hx + rx * 0.2, hy - ry * 0.55);
    c.quadraticCurveTo(hx - rx * 0.05, hy - ry * 0.32, hx - rx * 0.32, hy - ry * 0.52);
    c.quadraticCurveTo(hx - rx * 0.6, hy - ry * 0.34, hx - rx * 0.86, hy - ry * 0.4);
    c.closePath();
    paint(c, col, INK, 5);
  } else if (h.style === 'bun' || h.style === 'long') {
    c.moveTo(hx - rx * 1.03, hy + ry * 0.25);
    c.bezierCurveTo(hx - rx * 1.2, hy - ry * 0.7, hx - rx * 0.6, top - ry * 0.06, hx, top - ry * 0.02);
    c.bezierCurveTo(hx + rx * 0.6, top - ry * 0.06, hx + rx * 1.2, hy - ry * 0.7, hx + rx * 1.03, hy + ry * 0.25);
    c.bezierCurveTo(hx + rx * 0.82, hy - ry * 0.3, hx + rx * 0.45, hy - ry * 0.68, hx + rx * 0.02, hy - ry * 0.7);
    c.bezierCurveTo(hx - rx * 0.45, hy - ry * 0.68, hx - rx * 0.82, hy - ry * 0.3, hx - rx * 1.03, hy + ry * 0.25);
    c.closePath();
    paint(c, col, INK, 5);
    if (h.sindoor) { c.beginPath(); c.moveTo(hx, hy - ry * 0.7); c.lineTo(hx, hy - ry * 0.96); paint(c, null, '#c6262e', 7); }
  } else if (h.style === 'receding') {
    for (const sx of [-1, 1]) {
      c.beginPath();
      c.moveTo(hx + sx * rx * 1.02, hy + ry * 0.05);
      c.bezierCurveTo(hx + sx * rx * 1.15, hy - ry * 0.7, hx + sx * rx * 0.7, top - ry * 0.02, hx + sx * rx * 0.34, top + ry * 0.02);
      c.quadraticCurveTo(hx + sx * rx * 0.78, hy - ry * 0.6, hx + sx * rx * 0.82, hy - ry * 0.18);
      c.closePath();
      paint(c, col, INK, 5);
    }
    for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(hx + i * 18, top + 3); c.quadraticCurveTo(hx + i * 30 + 8, top - 18, hx + i * 36 + 22, top + 2); paint(c, null, col, 7); }
  }
}

function hat(c, hx, hy, rx, ry, t) {
  if (!t) return;
  const top = hy - ry;
  if (t.type === 'beret') { // Indian Army style: badge over the wearer's left eye, crown pulled down to the right
    c.save();
    c.translate(hx, 0); c.scale(-1, 1);
    c.beginPath();
    c.moveTo(-rx * 1.02, hy - ry * 0.5);
    c.bezierCurveTo(-rx * 1.2, top - ry * 0.3, rx * 0.2, top - ry * 0.38, rx * 0.9, top - ry * 0.06);
    c.bezierCurveTo(rx * 1.45, top + ry * 0.2, rx * 1.3, hy - ry * 0.34, rx * 0.98, hy - ry * 0.46);
    c.quadraticCurveTo(0, hy - ry * 0.66, -rx * 1.02, hy - ry * 0.5);
    c.closePath();
    paint(c, t.color, INK, 5);
    c.beginPath(); c.moveTo(-rx * 1.0, hy - ry * 0.52); c.quadraticCurveTo(0, hy - ry * 0.68, rx * 0.98, hy - ry * 0.47); paint(c, null, '#14140f', 10);
    const bx = -rx * 0.34, by = hy - ry * 0.82;
    if (t.hackle) { // the NCC's red feather plume above the badge
      for (const [dx, dy, a] of [[-18, -40, -0.45], [0, -48, 0], [17, -40, 0.45]]) { ellipse(c, bx + dx * 0.8, by + dy, 11, 26, a); paint(c, t.hackle, INK, 3); }
    }
    circle(c, bx, by, rx * 0.13); paint(c, '#d9b44a', INK, 3);
    star5(c, bx, by, rx * 0.09, '#fff2c0');
    c.restore();
  } else if (t.type === 'helmet') {
    c.beginPath();
    c.moveTo(hx - rx * 1.16, hy - ry * 0.3);
    c.bezierCurveTo(hx - rx * 1.2, top - ry * 0.42, hx + rx * 1.2, top - ry * 0.42, hx + rx * 1.16, hy - ry * 0.3);
    c.quadraticCurveTo(hx, hy - ry * 0.56, hx - rx * 1.16, hy - ry * 0.3);
    c.closePath();
    paint(c, t.color, INK, 6);
    c.save(); c.clip(); camo(c, 11, rx * 2.4, ry, hx - rx * 1.2, top - ry * 0.4, ['#4d5a2f', '#7b7348', '#3b4226']); c.restore();
    c.beginPath(); c.moveTo(hx - rx * 1.16, hy - ry * 0.3); c.quadraticCurveTo(hx, hy - ry * 0.56, hx + rx * 1.16, hy - ry * 0.3); paint(c, null, INK, 6);
    for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(hx + sx * rx * 0.98, hy - ry * 0.34); c.quadraticCurveTo(hx + sx * rx * 0.85, hy + ry * 0.55, hx + sx * rx * 0.3, hy + ry * 0.94); paint(c, null, '#4a3b22', 7); }
  } else if (t.type === 'brodie') { // the old steel helmet with its wide brim
    c.beginPath();
    c.moveTo(hx - rx * 0.98, hy - ry * 0.46);
    c.bezierCurveTo(hx - rx * 0.96, top - ry * 0.34, hx + rx * 0.96, top - ry * 0.34, hx + rx * 0.98, hy - ry * 0.46);
    c.closePath();
    paint(c, t.color, INK, 6);
    ellipse(c, hx, hy - ry * 0.45, rx * 1.36, ry * 0.13); paint(c, shade(t.color, -0.14), INK, 5);
    c.beginPath(); c.moveTo(hx - rx * 0.5, top - ry * 0.02); c.quadraticCurveTo(hx - rx * 0.1, top - ry * 0.14, hx + rx * 0.3, top - ry * 0.06); paint(c, null, shade(t.color, 0.3), 6);
    for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(hx + sx * rx * 0.96, hy - ry * 0.36); c.quadraticCurveTo(hx + sx * rx * 0.86, hy + ry * 0.5, hx + sx * rx * 0.3, hy + ry * 0.92); paint(c, null, '#4a3b22', 6); }
  } else if (t.type === 'turban') {
    const shell = () => {
      c.beginPath();
      c.moveTo(hx - rx * 1.06, hy - ry * 0.3);
      c.bezierCurveTo(hx - rx * 1.2, top - ry * 0.5, hx + rx * 1.2, top - ry * 0.5, hx + rx * 1.06, hy - ry * 0.3);
      c.quadraticCurveTo(hx + rx * 0.4, hy - ry * 0.6, hx, hy - ry * 0.66);
      c.quadraticCurveTo(hx - rx * 0.4, hy - ry * 0.6, hx - rx * 1.06, hy - ry * 0.3);
      c.closePath();
    };
    shell(); paint(c, t.color, INK, 6);
    for (const [dx, k] of [[-0.9, 0.55], [-0.55, 0.8], [0.55, 0.8], [0.9, 0.55]]) {
      c.beginPath(); c.moveTo(hx + rx * dx, hy - ry * 0.42); c.quadraticCurveTo(hx + rx * dx * 0.5, top - ry * 0.3 * k, hx, hy - ry * 0.66); paint(c, null, shade(t.color, -0.25), 4);
    }
    if (t.badge !== false) { circle(c, hx, hy - ry * 0.94, rx * 0.12); paint(c, '#d9b44a', INK, 3); }
  } else if (t.type === 'peaked') { // police or officer's cap with a shining peak
    c.beginPath();
    c.moveTo(hx - rx * 0.96, hy - ry * 0.52);
    c.bezierCurveTo(hx - rx * 1.3, top - ry * 0.28, hx + rx * 1.3, top - ry * 0.28, hx + rx * 0.96, hy - ry * 0.52);
    c.closePath(); paint(c, t.color, INK, 5);
    rrect(c, hx - rx * 0.96, hy - ry * 0.64, rx * 1.92, ry * 0.18, 8); paint(c, t.band ?? '#1f1f22', INK, 4);
    c.beginPath(); c.moveTo(hx - rx * 0.82, hy - ry * 0.46); c.quadraticCurveTo(hx, hy - ry * 0.3, hx + rx * 0.82, hy - ry * 0.46); c.quadraticCurveTo(hx, hy - ry * 0.56, hx - rx * 0.82, hy - ry * 0.46); paint(c, '#111114', INK, 4);
    circle(c, hx, top - ry * 0.02, rx * 0.12); paint(c, '#d9b44a', INK, 3);
  } else if (t.type === 'beanie') {
    c.beginPath();
    c.moveTo(hx - rx * 1.06, hy - ry * 0.36);
    c.bezierCurveTo(hx - rx * 1.1, top - ry * 0.4, hx + rx * 1.1, top - ry * 0.4, hx + rx * 1.06, hy - ry * 0.36);
    c.closePath();
    paint(c, t.color, INK, 5);
    rrect(c, hx - rx * 1.09, hy - ry * 0.55, rx * 2.18, ry * 0.24, 12); paint(c, shade(t.color, -0.18), INK, 5);
  }
}

function face(c, hx, hy, rx, ry, spec, f) {
  const turn = (f.turn || 0) * rx * 0.16;
  const ex = rx * 0.37, eyeY = hy + ry * 0.04;
  const cheek = hexA('#e2574c', 0.22);
  for (const sx of [-1, 1]) { ellipse(c, hx + sx * rx * 0.6 + turn, hy + ry * 0.34, rx * 0.17, ry * 0.1); paint(c, cheek, null); }
  // beard / stubble sits under the mouth
  if (spec.beard === 'full') { // a full beard, longer than the chin
    c.beginPath();
    c.moveTo(hx - rx * 0.99, hy + ry * 0.08);
    c.quadraticCurveTo(hx - rx * 0.64, hy + ry * 0.4, hx - rx * 0.32 + turn, hy + ry * 0.38);
    c.quadraticCurveTo(hx + turn, hy + ry * 0.3, hx + rx * 0.32 + turn, hy + ry * 0.38);
    c.quadraticCurveTo(hx + rx * 0.64, hy + ry * 0.4, hx + rx * 0.99, hy + ry * 0.08);
    c.bezierCurveTo(hx + rx * 0.92, hy + ry * 1.12, hx + rx * 0.34, hy + ry * 1.38, hx, hy + ry * 1.38);
    c.bezierCurveTo(hx - rx * 0.34, hy + ry * 1.38, hx - rx * 0.92, hy + ry * 1.12, hx - rx * 0.99, hy + ry * 0.08);
    c.closePath();
    paint(c, spec.beardColor || '#1f140d', INK, 4.5);
  } else if (spec.beard) {
    c.save();
    ellipse(c, hx, hy, rx, ry); c.clip();
    c.beginPath();
    c.moveTo(hx - rx * 1.05, hy + ry * 0.12);
    c.quadraticCurveTo(hx - rx * 0.62, hy + ry * 0.36, hx - rx * 0.34 + turn, hy + ry * 0.36);
    c.quadraticCurveTo(hx + turn, hy + ry * 0.28, hx + rx * 0.34 + turn, hy + ry * 0.36);
    c.quadraticCurveTo(hx + rx * 0.62, hy + ry * 0.36, hx + rx * 1.05, hy + ry * 0.12);
    c.lineTo(hx + rx * 1.1, hy + ry * 1.2); c.lineTo(hx - rx * 1.1, hy + ry * 1.2); c.closePath();
    paint(c, hexA(spec.beard === 'short' ? '#1f140d' : '#3a2718', spec.beard === 'short' ? 0.78 : 0.28), null);
    c.restore();
  }
  const look = f.look || [0, 0];
  const blink = f.blink ?? 1;
  for (const sx of [-1, 1]) {
    const x = hx + sx * ex + turn;
    if (f.eyes === 'happy') {
      c.beginPath(); c.arc(x, eyeY + ry * 0.07, rx * 0.17, Math.PI * 1.12, Math.PI * 1.88); paint(c, null, INK, 9);
    } else if (f.eyes === 'closed' || blink < 0.2) {
      c.beginPath(); c.arc(x, eyeY - ry * 0.08, rx * 0.17, Math.PI * 0.18, Math.PI * 0.82); paint(c, null, INK, 8);
    } else {
      const wide = f.eyes === 'wide' ? 1.14 : 1;
      ellipse(c, x, eyeY, rx * 0.165 * wide, ry * 0.19 * wide * blink); paint(c, '#fffdf8', INK, 4.5);
      c.save(); ellipse(c, x, eyeY, rx * 0.165 * wide, ry * 0.19 * wide * blink); c.clip();
      circle(c, x + look[0] * 10, eyeY + 3 + look[1] * 10, rx * 0.1); paint(c, '#2b1709', null);
      circle(c, x + look[0] * 10 + 4, eyeY - 2 + look[1] * 10, rx * 0.032); paint(c, '#ffffff', null);
      if (f.eyes === 'determined' || f.eyes === 'soft') {
        const drop = f.eyes === 'determined' ? 0.5 : 0.35;
        c.beginPath(); c.moveTo(x - 30, eyeY - ry * 0.22); c.lineTo(x + 30, eyeY - ry * 0.22);
        c.lineTo(x + 30, eyeY - ry * 0.22 + ry * 0.19 * (drop + (f.eyes === 'determined' ? -sx * 0.22 : 0)));
        c.lineTo(x - 30, eyeY - ry * 0.22 + ry * 0.19 * (drop + (f.eyes === 'determined' ? sx * 0.22 : 0)));
        c.closePath(); paint(c, spec.skin, INK, 4);
      }
      c.restore();
    }
    // brows: inner end is toward the nose (-sx)
    const by = hy - ry * 0.24 + (f.browY || 0);
    const kinds = { neutral: [0, 0], happy: [-4, -4], determined: [10, -8], worried: [-9, 5], raised: [-10, -10] };
    const [inner, outer] = kinds[f.brows || 'neutral'];
    c.beginPath();
    c.moveTo(x - sx * rx * 0.17, by + inner);
    c.quadraticCurveTo(x, by - 9 + (inner + outer) / 2, x + sx * rx * 0.2, by + outer + 2);
    paint(c, null, spec.browColor || spec.hair.color, 10);
  }
  c.beginPath(); c.moveTo(hx + turn - 2, hy + ry * 0.16); c.quadraticCurveTo(hx + turn + rx * 0.12, hy + ry * 0.29, hx + turn - rx * 0.02, hy + ry * 0.31);
  paint(c, null, shade(spec.skin, -0.32), 5);
  const mx = hx + turn, my = hy + ry * 0.52, mw = rx * 0.3;
  const m = f.mouth || 'smile';
  if (m === 'smile') {
    c.beginPath(); c.moveTo(mx - mw, my - 6); c.quadraticCurveTo(mx, my + 18, mx + mw, my - 6); paint(c, null, INK, 7);
  } else if (m === 'grin') {
    c.beginPath(); c.moveTo(mx - mw * 1.15, my - 10); c.quadraticCurveTo(mx, my - 4, mx + mw * 1.15, my - 10); c.quadraticCurveTo(mx + mw * 0.7, my + 34, mx, my + 34); c.quadraticCurveTo(mx - mw * 0.7, my + 34, mx - mw * 1.15, my - 10); c.closePath();
    paint(c, '#5d1712', INK, 5);
    c.save(); c.clip(); rrect(c, mx - mw * 1.2, my - 16, mw * 2.4, 17, 4); paint(c, '#ffffff', null); ellipse(c, mx, my + 32, mw * 0.6, 12); paint(c, '#d8635a', null); c.restore();
  } else if (m === 'talk') {
    const o = clamp(f.talk ?? 0.6);
    ellipse(c, mx, my + 4, mw * (0.62 + 0.1 * o), 6 + 18 * o); paint(c, '#5d1712', INK, 5);
    if (o > 0.35) { c.save(); ellipse(c, mx, my + 4, mw * (0.62 + 0.1 * o), 6 + 18 * o); c.clip(); rrect(c, mx - mw, my - 20, mw * 2, 17, 3); paint(c, '#fff', null); c.restore(); }
  } else if (m === 'o') {
    ellipse(c, mx, my + 4, mw * 0.36, 16); paint(c, '#5d1712', INK, 5);
  } else if (m === 'sad') {
    c.beginPath(); c.moveTo(mx - mw * 0.85, my + 10); c.quadraticCurveTo(mx, my - 8, mx + mw * 0.85, my + 10); paint(c, null, INK, 7);
  } else if (m === 'firm') {
    c.beginPath(); c.moveTo(mx - mw * 0.85, my + 2); c.quadraticCurveTo(mx, my - 3, mx + mw * 0.85, my + 2); paint(c, null, INK, 7);
  } else {
    c.beginPath(); c.moveTo(mx - mw * 0.55, my); c.lineTo(mx + mw * 0.55, my); paint(c, null, INK, 7);
  }
  if (spec.mustache) {
    c.beginPath();
    c.moveTo(mx, my - 26);
    c.quadraticCurveTo(mx + rx * 0.24, my - 30, mx + rx * 0.42, my - 6);
    c.quadraticCurveTo(mx + rx * 0.18, my - 12, mx, my - 12);
    c.quadraticCurveTo(mx - rx * 0.18, my - 12, mx - rx * 0.42, my - 6);
    c.quadraticCurveTo(mx - rx * 0.24, my - 30, mx, my - 26);
    paint(c, spec.mustache, INK, 3);
  }
  if (spec.glasses) {
    for (const sx of [-1, 1]) { circle(c, hx + sx * ex + turn, eyeY, rx * 0.25); paint(c, 'rgba(210,235,255,0.14)', '#3a3f4a', 6); }
    c.beginPath(); c.moveTo(hx - ex * 0.34 + turn, eyeY - 4); c.quadraticCurveTo(hx + turn, eyeY - 14, hx + ex * 0.34 + turn, eyeY - 4); paint(c, null, '#3a3f4a', 6);
  }
  if (spec.bindi) { circle(c, hx + turn, hy - ry * 0.22, 8); paint(c, '#c6262e', null); }
}

function head(c, spec, hx, hy, rx, ry, f, hatSpec) {
  logFace(c, hx, hy, rx, ry);
  hairBack(c, hx, hy, rx, ry, spec.hair);
  for (const sx of [-1, 1]) {
    ellipse(c, hx + sx * rx * 0.99, hy + ry * 0.1, rx * 0.17, ry * 0.2); paint(c, spec.skin, INK, 5);
    ellipse(c, hx + sx * rx * 1.02, hy + ry * 0.11, rx * 0.07, ry * 0.1); paint(c, shade(spec.skin, -0.18), null);
    if (spec.earrings) { circle(c, hx + sx * rx * 1.03, hy + ry * 0.33, 9); paint(c, '#f2c14e', INK, 3); }
  }
  const facePath = () => {
    c.beginPath();
    c.moveTo(hx - rx, hy - ry * 0.12);
    c.bezierCurveTo(hx - rx, hy - ry * 1.16, hx + rx, hy - ry * 1.16, hx + rx, hy - ry * 0.12);
    c.bezierCurveTo(hx + rx * 1.02, hy + ry * 0.62, hx + rx * 0.6, hy + ry, hx, hy + ry);
    c.bezierCurveTo(hx - rx * 0.6, hy + ry, hx - rx * 1.02, hy + ry * 0.62, hx - rx, hy - ry * 0.12);
    c.closePath();
  };
  facePath();
  paint(c, spec.skin, null);
  c.save(); facePath(); c.clip();
  c.fillStyle = hexA('#5a2a10', 0.12);
  c.beginPath(); c.moveTo(hx + rx * 0.45, hy - ry); c.bezierCurveTo(hx + rx * 1.0, hy - ry * 0.2, hx + rx * 0.8, hy + ry * 0.7, hx + rx * 0.05, hy + ry * 1.05); c.lineTo(hx + rx * 1.3, hy + ry * 1.1); c.lineTo(hx + rx * 1.3, hy - ry); c.fill();
  c.restore();
  facePath();
  paint(c, null, INK, 6);
  face(c, hx, hy, rx, ry, spec, f);
  hairFront(c, hx, hy, rx, ry, spec.hair);
  hat(c, hx, hy, rx, ry, hatSpec);
}

/**
 * pose = { hands: [[x, y], [x, y]] (relative to each shoulder), elbows: [bend, bend], handKinds: [..], feet: [[x, y], [x, y]],
 *          knees: [bend, bend], lean, bob, headTilt, headDX, headDY, face: {...}, front: [bool, bool] (arm over the head layer),
 *          hold: (ctx, handPos) => void, holdHand: 0|1, shadow: bool }
 */
function character(c, spec, pose, x, y, s = 1) {
  const B = BODY[spec.kind || 'adult'];
  const p = pose || {};
  c.save();
  c.translate(x, y);
  c.scale(s * (p.flip ? -1 : 1), s);
  if (p.shadow !== false) { ellipse(c, 0, 4, B.topW * 0.72, 22); paint(c, 'rgba(0,0,0,0.28)', null); }
  const o = spec.outfit;
  const skin = spec.skin;
  const feet = p.feet || [[-B.hipX - 6, -14], [B.hipX + 6, -14]];
  const knees = p.knees || [-1, 1]; // bend 0 keeps a straight leg
  const bob = p.bob || 0;
  const pants = o.pants || shade(o.color, -0.2);
  if (o.type !== 'saree') {
    for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1;
      const pts = ik(sx * B.hipX, B.hipY + bob * 0.3, feet[i][0], feet[i][1], B.thigh, B.shin, knees[i] * (p.kneeBend ?? 0.35));
      if (o.shorts) {
        limb(c, pts, B.legW * 0.78, skin, skin);
        capsule(c, [pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2 + 8]], B.legW, pants, INK, 4);
        capsule(c, [[(pts[1][0] + pts[2][0] * 2) / 3, (pts[1][1] + pts[2][1] * 2) / 3], pts[2]], B.legW * 0.78, o.socks || '#f4f4f4', INK, 3);
      } else {
        limb(c, pts, B.legW, pants);
      }
      shoe(c, feet[i][0], feet[i][1], B.legW * 1.15, o.shoes || '#2b2016', sx);
    }
  }
  c.save();
  c.translate(0, B.hipY);
  c.rotate(p.lean || 0);
  c.translate(0, -B.hipY + bob);
  const arms = [0, 1].map((i) => {
    const sx = i ? 1 : -1;
    const shx = sx * B.shX, shy = B.shY + 6;
    const fixed = p.arms?.[i]; // an explicit elbow and hand, for poses a two-bone solve cannot make (a salute)
    if (fixed) return [[shx, shy], [shx + fixed.elbow[0], shy + fixed.elbow[1]], [shx + fixed.hand[0], shy + fixed.hand[1]]];
    const t = (p.hands && p.hands[i]) || [sx * 30, (B.upper + B.fore) * 0.96];
    const bend = p.elbows ? p.elbows[i] : -sx * 0.6;
    return ik(shx, shy, shx + t[0], shy + t[1], B.upper, B.fore, bend);
  });
  const drawArm = (i) => {
    const pts = arms[i];
    const sleeve = o.type === 'saree' ? o.blouse || shade(o.color, -0.25) : o.color;
    const lower = o.sleeves === 'short' || o.type === 'saree' ? skin : null;
    limb(c, pts, B.armW, sleeve, lower);
    const [ax, ay] = pts[1], [hx, hy] = pts[2];
    const ang = Math.atan2(hy - ay, hx - ax);
    const kind = (p.handKinds && p.handKinds[i]) || 'relaxed';
    const hr = B.handR;
    hand(c, hx + Math.cos(ang) * hr * 0.6, hy + Math.sin(ang) * hr * 0.6, hr, skin, p.handAngles?.[i] ?? ang, kind);
    if (p.hold && (p.holdHand ?? 1) === i) p.hold(c, [hx + Math.cos(ang) * hr * 0.9, hy + Math.sin(ang) * hr * 0.9], ang);
  };
  const front = p.front || [false, false];
  if (p.back) for (let i = 0; i < 2; i++) if (p.back[i]) drawArm(i);
  if (o.type === 'saree') saree(c, B, o);
  // neck
  rrect(c, -24, B.neckY - 14, 48, B.shY - B.neckY + 10, 16); paint(c, shade(skin, -0.12), INK, 5);
  if (o.type !== 'saree') torso(c, B, o);
  for (let i = 0; i < 2; i++) if (!front[i] && !(p.back && p.back[i])) drawArm(i);
  c.save();
  const hx = p.headDX || 0, hy = B.headY + (p.headDY || 0);
  c.translate(hx, hy + B.ry * 0.9);
  c.rotate(p.headTilt || 0);
  c.translate(-hx, -(hy + B.ry * 0.9));
  head(c, spec, hx, hy, B.rx, B.ry, p.face || {}, spec.hat);
  c.restore();
  for (let i = 0; i < 2; i++) if (front[i]) drawArm(i);
  c.restore();
  c.restore();
}

/** A swaddled baby, used in a parent's arms. (x, y) is its middle. */
function baby(c, x, y, s, cloth, t = 0, seed = 0) {
  xform(c, { x, y, s }, () => {
    c.beginPath(); c.moveTo(-70, -10); c.quadraticCurveTo(-80, 80, 0, 100); c.quadraticCurveTo(80, 80, 70, -10); c.quadraticCurveTo(0, 20, -70, -10); c.closePath();
    paint(c, cloth, INK, 6);
    c.beginPath(); c.moveTo(-60, 5); c.quadraticCurveTo(0, 55, 56, 30); paint(c, null, shade(cloth, -0.25), 5);
    circle(c, 0, -34, 52); paint(c, '#d99f77', INK, 6);
    c.beginPath(); c.moveTo(-6, -86); c.quadraticCurveTo(10, -104, 20, -86); paint(c, null, '#3a2416', 8);
    const asleep = Math.sin(t * 1.3 + seed) > -0.6;
    for (const sx of [-1, 1]) {
      if (asleep) { c.beginPath(); c.arc(sx * 18, -44, 10, 0.2, Math.PI - 0.2); paint(c, null, INK, 5); }
      else { circle(c, sx * 18, -38, 7); paint(c, INK, null); }
      circle(c, sx * 30, -20, 9); paint(c, hexA('#e2574c', 0.3), null);
    }
    c.beginPath(); c.arc(0, -18, 8, 0.1, Math.PI - 0.1); paint(c, null, INK, 4);
    c.beginPath(); c.moveTo(-58, -40); c.quadraticCurveTo(0, -112, 58, -40); paint(c, null, cloth, 22);
    c.beginPath(); c.moveTo(-58, -40); c.quadraticCurveTo(0, -112, 58, -40); paint(c, null, INK, 3);
  });
}

/** Idle life: breathing bob and blinking. */
function idle(t, seed = 0) {
  const bob = Math.sin(t * 2.2 + seed * 1.7) * 3;
  const ph = (t + seed * 0.77) % 3.1;
  const blink = ph < 0.12 ? Math.abs(ph - 0.06) / 0.06 : 1;
  return { bob, blink };
}
