// Story people: an Indian storybook look (long kohl-lined eyes, hooked noses, jewels) on simple jointed bodies.
// folk(c, spec, pose, x, y, s): (x, y) is the ground between the feet; an adult is about 660 units tall at s = 1.
'use strict';

const FOLK = { hipY: -262, waistY: -296, shY: -434, shX: 72, headY: -548, rx: 80, ry: 96, upper: 102, fore: 94, thigh: 134, shin: 128, hand: 21 };
const GOLD = '#f2bd3d';

// ------------------------------------------------------------ face
/** A long almond eye with a kohl tail; side -1 is the eye on the viewer's left (outer corner left). */
function almondEye(c, x, y, w, h, side, open, look, iris = '#2a1408', white = '#fffaf2') {
  const inX = x - side * w, outX = x + side * w * 1.18;
  if (open < 0.22) {
    c.beginPath(); c.moveTo(inX, y + 2); c.quadraticCurveTo(x, y + h * 0.9, outX, y - 3); paint(c, null, INK2, 6.5);
    return;
  }
  const lidY = y - h * 1.5 * open;
  const path = () => {
    c.beginPath(); c.moveTo(inX, y + 3);
    c.quadraticCurveTo(x - side * w * 0.1, lidY, outX, y - 5);
    c.quadraticCurveTo(x + side * w * 0.15, y + h * 1.1 * open, inX, y + 3);
    c.closePath();
  };
  path(); c.fillStyle = white; c.fill();
  c.save(); path(); c.clip();
  circle(c, x + look[0] * w * 0.32, y - 1 + look[1] * h * 0.4, h * 0.92); c.fillStyle = iris; c.fill();
  circle(c, x + look[0] * w * 0.32 + 3.5, y - 4 + look[1] * h * 0.4, h * 0.28); c.fillStyle = '#ffffff'; c.fill();
  c.restore();
  path(); paint(c, null, INK2, 3.5);
  c.beginPath(); c.moveTo(inX, y + 3); c.quadraticCurveTo(x - side * w * 0.1, lidY, outX, y - 5); c.lineTo(outX + side * 10, y - 9); paint(c, null, INK2, 7.5);
}

const BROWS = { neutral: [0, -9, 0], happy: [-3, -14, -2], angry: [13, -1, -10], sad: [-13, -6, 6], raised: [-12, -20, -9] };

function folkFace(c, spec, hx, hy, rx, ry, f) {
  const turn = (f.turn || 0) * 18;
  const look = f.look || [0, 0];
  const ey = hy - ry * 0.02;
  const open = f.eyes === 'closed' ? 0 : (f.blink ?? 1) * (f.eyes === 'wide' ? 1.3 : f.eyes === 'narrow' ? 0.62 : 1);
  for (const side of [-1, 1]) {
    const x = hx + side * rx * 0.42 + turn;
    if (f.eyes === 'happy') { c.beginPath(); c.moveTo(x - rx * 0.21, ey + 5); c.quadraticCurveTo(x, ey - ry * 0.15, x + rx * 0.21, ey + 5); paint(c, null, INK2, 7); }
    else almondEye(c, x, ey, rx * 0.22, ry * 0.1, side, open, look);
    const by = ey - ry * 0.25, [inner, mid, outer] = BROWS[f.brows || 'neutral'];
    c.beginPath(); c.moveTo(x - side * rx * 0.25, by + inner); c.quadraticCurveTo(x, by + mid, x + side * rx * 0.3, by + outer + 5);
    paint(c, null, spec.brow || spec.hair || INK2, f.brows === 'angry' ? 11 : 8);
  }
  c.beginPath(); c.moveTo(hx + turn + 2, ey + ry * 0.03);
  c.quadraticCurveTo(hx + turn + rx * 0.17, ey + ry * 0.37, hx + turn - rx * 0.05, ey + ry * 0.4);
  paint(c, null, shade(spec.skin, -0.4), 5);
  for (const side of [-1, 1]) { ellipse(c, hx + side * rx * 0.57 + turn, hy + ry * 0.36, rx * 0.15, ry * 0.085); c.fillStyle = hexA('#d9534a', spec.female ? 0.3 : 0.16); c.fill(); }
  const mx = hx + turn, my = hy + ry * 0.6, mw = rx * 0.27, lip = spec.female ? '#b8323a' : '#7a2e22';
  const m = f.mouth || 'smile';
  if (m === 'talk') {
    const o = clamp(f.talk ?? 0.5);
    ellipse(c, mx, my + 3, mw * 0.7, 5 + 17 * o); paint(c, '#4a120d', INK2, 4.5);
    if (o > 0.4) { c.save(); ellipse(c, mx, my + 3, mw * 0.7, 5 + 17 * o); c.clip(); c.fillStyle = '#fff'; c.fillRect(mx - mw, my - 20, mw * 2, 15); c.restore(); }
  } else if (m === 'grin') {
    c.beginPath(); c.moveTo(mx - mw * 1.2, my - 8); c.quadraticCurveTo(mx, my, mx + mw * 1.2, my - 8); c.quadraticCurveTo(mx, my + 40, mx - mw * 1.2, my - 8); c.closePath();
    paint(c, '#4a120d', INK2, 5);
    c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(mx - mw * 1.3, my - 14, mw * 2.6, 17); c.restore();
  } else if (m === 'o') {
    ellipse(c, mx, my + 4, mw * 0.42, 17); paint(c, '#4a120d', INK2, 4.5);
  } else if (m === 'sad') {
    c.beginPath(); c.moveTo(mx - mw, my + 10); c.quadraticCurveTo(mx, my - 10, mx + mw, my + 10); paint(c, null, lip, 7);
  } else if (m === 'angry') {
    c.beginPath(); c.moveTo(mx - mw * 1.1, my + 14); c.quadraticCurveTo(mx, my - 16, mx + mw * 1.1, my + 14); c.quadraticCurveTo(mx, my + 2, mx - mw * 1.1, my + 14); paint(c, '#4a120d', INK2, 5);
  } else if (m === 'flat') {
    c.beginPath(); c.moveTo(mx - mw * 0.7, my + 2); c.lineTo(mx + mw * 0.7, my + 2); paint(c, null, lip, 7);
  } else {
    c.beginPath(); c.moveTo(mx - mw, my - 4); c.quadraticCurveTo(mx, my + 16, mx + mw, my - 4); paint(c, null, lip, 7);
  }
  if (spec.mustache) {
    for (const side of [-1, 1]) {
      c.beginPath(); c.moveTo(mx, my - 24);
      c.quadraticCurveTo(mx + side * rx * 0.28, my - 34, mx + side * rx * 0.5, my - 14);
      c.quadraticCurveTo(mx + side * rx * 0.6, my - 6, mx + side * rx * 0.55, my - 26);
      c.quadraticCurveTo(mx + side * rx * 0.5, my + 2, mx + side * rx * 0.3, my - 8);
      c.quadraticCurveTo(mx + side * rx * 0.16, my - 12, mx, my - 12);
      paint(c, spec.mustache, INK2, 3);
    }
  }
  if (spec.tilak) {
    for (const dx of [-7, 7]) { c.beginPath(); c.moveTo(hx + turn + dx, hy - ry * 0.56); c.lineTo(hx + turn + dx * 0.4, hy - ry * 0.3); paint(c, null, spec.tilak, 6); }
  }
  if (spec.bindi) { circle(c, hx + turn, hy - ry * 0.33, 8); c.fillStyle = spec.bindi; c.fill(); }
}

function headPath(c, hx, hy, rx, ry) {
  c.beginPath();
  c.moveTo(hx - rx, hy - ry * 0.15);
  c.bezierCurveTo(hx - rx, hy - ry * 1.2, hx + rx, hy - ry * 1.2, hx + rx, hy - ry * 0.15);
  c.bezierCurveTo(hx + rx * 0.99, hy + ry * 0.46, hx + rx * 0.46, hy + ry * 0.93, hx, hy + ry);
  c.bezierCurveTo(hx - rx * 0.46, hy + ry * 0.93, hx - rx * 0.99, hy + ry * 0.46, hx - rx, hy - ry * 0.15);
  c.closePath();
}

// ------------------------------------------------------------ hair and headgear
function hairBehind(c, spec, hx, hy, rx, ry) {
  if (spec.wear === 'veil') { // a dupatta falling from the head past the shoulders
    blob(c, [[hx, hy - ry * 1.25], [hx + rx * 1.3, hy - ry * 0.55], [hx + rx * 1.35, hy + ry * 0.6], [hx + rx * 2.0, hy + ry * 2.55], [hx + rx * 0.8, hy + ry * 2.25],
      [hx - rx * 0.8, hy + ry * 2.25], [hx - rx * 2.0, hy + ry * 2.55], [hx - rx * 1.35, hy + ry * 0.6], [hx - rx * 1.3, hy - ry * 0.55]]);
    ink(c, spec.cloth);
    c.beginPath(); c.moveTo(hx + rx * 1.18, hy - ry * 0.2); c.quadraticCurveTo(hx + rx * 1.35, hy + ry * 1.2, hx + rx * 1.7, hy + ry * 2.3); paint(c, null, GOLD, 8);
    c.beginPath(); c.moveTo(hx - rx * 1.18, hy - ry * 0.2); c.quadraticCurveTo(hx - rx * 1.35, hy + ry * 1.2, hx - rx * 1.7, hy + ry * 2.3); paint(c, null, GOLD, 8);
  }
  if (spec.wear === 'bun' || spec.wear === 'braid' || spec.wear === 'veil') {
    blob(c, [[hx, hy - ry * 1.14], [hx + rx * 1.12, hy - ry * 0.4], [hx + rx * 1.14, hy + ry * 0.5], [hx + rx * 0.6, hy + ry * 0.8],
      [hx - rx * 0.6, hy + ry * 0.8], [hx - rx * 1.14, hy + ry * 0.5], [hx - rx * 1.12, hy - ry * 0.4]]);
    ink(c, spec.hair, 6);
  }
  if (spec.wear === 'bun') {
    circle(c, hx + rx * 0.9, hy - ry * 0.56, rx * 0.46); ink(c, spec.hair, 6);
    for (let i = 0; i < 9; i++) { const a = -2.2 + i * 0.45; circle(c, hx + rx * 0.9 + Math.cos(a) * rx * 0.5, hy - ry * 0.56 + Math.sin(a) * rx * 0.5, 9); ink(c, '#fffdf4', 3); }
  }
  if (spec.wear === 'sage') {
    blob(c, [[hx, hy - ry * 1.05], [hx + rx * 1.15, hy - ry * 0.3], [hx + rx * 1.3, hy + ry * 0.9], [hx + rx * 0.7, hy + ry * 1.1],
      [hx - rx * 0.7, hy + ry * 1.1], [hx - rx * 1.3, hy + ry * 0.9], [hx - rx * 1.15, hy - ry * 0.3]]);
    ink(c, spec.hair, 6);
  }
  if (spec.wear === 'turban' || spec.wear === 'crown' || spec.wear === 'hair' || spec.wear === 'pagri') {
    blob(c, [[hx, hy - ry * 1.02], [hx + rx * 1.06, hy - ry * 0.3], [hx + rx * 1.02, hy + ry * 0.36], [hx + rx * 0.6, hy + ry * 0.45],
      [hx - rx * 0.6, hy + ry * 0.45], [hx - rx * 1.02, hy + ry * 0.36], [hx - rx * 1.06, hy - ry * 0.3]]);
    ink(c, spec.hair, 5);
  }
}

function hairline(c, spec, hx, hy, rx, ry, part = true) {
  c.beginPath();
  c.moveTo(hx - rx * 1.02, hy - ry * 0.05);
  c.bezierCurveTo(hx - rx * 1.06, hy - ry * 1.2, hx + rx * 1.06, hy - ry * 1.2, hx + rx * 1.02, hy - ry * 0.05);
  if (part) {
    c.quadraticCurveTo(hx + rx * 0.8, hy - ry * 0.55, hx + 4, hy - ry * 0.66);
    c.lineTo(hx, hy - ry * 0.78); c.lineTo(hx - 4, hy - ry * 0.66);
    c.quadraticCurveTo(hx - rx * 0.8, hy - ry * 0.55, hx - rx * 1.02, hy - ry * 0.05);
  } else {
    c.quadraticCurveTo(hx + rx * 0.82, hy - ry * 0.62, hx + rx * 0.3, hy - ry * 0.7);
    c.quadraticCurveTo(hx - rx * 0.2, hy - ry * 0.55, hx - rx * 0.6, hy - ry * 0.62);
    c.quadraticCurveTo(hx - rx * 0.86, hy - ry * 0.52, hx - rx * 1.02, hy - ry * 0.05);
  }
  c.closePath();
  paint(c, spec.hair, INK2, 5);
}

function headgear(c, spec, hx, hy, rx, ry, t = 0) {
  const w = spec.wear;
  if (w === 'bun' || w === 'veil' || w === 'braid' || w === 'bare') {
    hairline(c, spec, hx, hy, rx, ry, true);
    if (spec.female) { // maang tikka on the parting
      c.beginPath(); c.moveTo(hx, hy - ry * 1.02); c.lineTo(hx, hy - ry * 0.62); paint(c, null, GOLD, 5);
      circle(c, hx, hy - ry * 0.56, 11); ink(c, GOLD, 3); circle(c, hx, hy - ry * 0.56, 4.5); c.fillStyle = '#c8283a'; c.fill();
    }
    if (w === 'veil') { // the dupatta's edge over the head
      c.beginPath(); c.moveTo(hx - rx * 1.22, hy + ry * 0.05);
      c.bezierCurveTo(hx - rx * 1.25, hy - ry * 1.5, hx + rx * 1.25, hy - ry * 1.5, hx + rx * 1.22, hy + ry * 0.05);
      c.bezierCurveTo(hx + rx * 0.9, hy - ry * 0.9, hx - rx * 0.9, hy - ry * 0.9, hx - rx * 1.22, hy + ry * 0.05);
      c.closePath(); ink(c, spec.cloth, 6);
      c.beginPath(); c.moveTo(hx - rx * 1.1, hy - ry * 0.12); c.bezierCurveTo(hx - rx * 0.82, hy - ry * 0.96, hx + rx * 0.82, hy - ry * 0.96, hx + rx * 1.1, hy - ry * 0.12); paint(c, null, GOLD, 7);
    }
  } else if (w === 'hair' || w === 'sage') {
    hairline(c, spec, hx, hy, rx, ry, w === 'sage');
  } else if (w === 'shikha') { // a shaved head with a top knot
    taper(c, [hx + rx * 0.05, hy - ry * 0.9], [hx + rx * 0.3, hy - ry * 1.45], [hx + rx * 0.75, hy - ry * 1.18], 34, 8, spec.hair, 5);
    ellipse(c, hx, hy - ry * 0.95, rx * 0.22, ry * 0.14); ink(c, spec.hair, 5);
    c.beginPath(); c.arc(hx, hy - ry * 0.45, rx * 0.78, Math.PI * 1.15, Math.PI * 1.85); paint(c, null, shade(spec.skin, -0.22), 4);
  } else if (w === 'pagri') { // the Mughal court's low wrapped turban, with a tail and a jewelled sarpech
    const cloth = spec.cloth;
    taper(c, [hx + rx * 0.98, hy - ry * 0.8], [hx + rx * 1.5, hy - ry * 0.4], [hx + rx * 1.2, hy + ry * 0.3], 30, 14, shade(cloth, -0.12), 5);
    blob(c, [[hx - rx * 1.14, hy - ry * 0.46], [hx - rx * 1.14, hy - ry * 0.98], [hx - rx * 0.62, hy - ry * 1.3], [hx, hy - ry * 1.38], [hx + rx * 0.62, hy - ry * 1.3],
      [hx + rx * 1.14, hy - ry * 0.98], [hx + rx * 1.14, hy - ry * 0.46], [hx + rx * 0.5, hy - ry * 0.62], [hx, hy - ry * 0.66], [hx - rx * 0.5, hy - ry * 0.62]]);
    ink(c, cloth, 6.5);
    for (const [y0, y1, q] of [[-0.66, -1.02, -1.02], [-0.86, -1.18, -1.3], [-1.08, -0.82, -1.34]]) {
      c.beginPath(); c.moveTo(hx - rx * 1.06, hy + ry * y0); c.quadraticCurveTo(hx, hy + ry * q, hx + rx * 1.06, hy + ry * y1); paint(c, null, shade(cloth, -0.22), 5);
    }
    c.beginPath(); c.moveTo(hx - rx * 1.1, hy - ry * 0.52); c.quadraticCurveTo(hx, hy - ry * 0.76, hx + rx * 1.1, hy - ry * 0.52); paint(c, null, spec.band || GOLD, 11);
    if (spec.kalgi) { const sway = Math.sin(t * 2) * 5; taper(c, [hx + 6, hy - ry * 1.02], [hx - 6, hy - ry * 1.6], [hx + 36 + sway, hy - ry * 1.95], 16, 3, '#fffdf2', 4); }
    ellipse(c, hx, hy - ry * 0.88, 17, 22); ink(c, GOLD, 4); ellipse(c, hx, hy - ry * 0.88, 9, 13); c.fillStyle = spec.jewel || '#1fa06a'; c.fill();
    circle(c, hx, hy - ry * 0.6, 7); ink(c, '#fff6e0', 3);
  } else if (w === 'turban' || w === 'crown') {
    const cloth = spec.cloth;
    if (w === 'turban') {
      blob(c, [[hx - rx * 1.14, hy - ry * 0.42], [hx - rx * 1.16, hy - ry * 0.95], [hx - rx * 0.55, hy - ry * 1.42], [hx + rx * 0.2, hy - ry * 1.55],
        [hx + rx * 0.95, hy - ry * 1.2], [hx + rx * 1.18, hy - ry * 0.55], [hx + rx * 0.6, hy - ry * 0.62], [hx, hy - ry * 0.68], [hx - rx * 0.6, hy - ry * 0.6]]);
      ink(c, cloth, 6.5);
      for (const [a, q, b] of [[[-1.1, -0.62], [-0.2, -1.3], [0.9, -1.2]], [[-1.05, -0.9], [-0.1, -1.55], [0.7, -1.38]], [[-0.3, -0.68], [0.4, -1.05], [1.12, -0.8]]]) {
        c.beginPath(); c.moveTo(hx + a[0] * rx, hy + a[1] * ry); c.quadraticCurveTo(hx + q[0] * rx, hy + q[1] * ry, hx + b[0] * rx, hy + b[1] * ry);
        paint(c, null, shade(cloth, -0.28), 6);
      }
    } else { // a mukut: three golden peaks
      poly(c, [[hx - rx * 0.98, hy - ry * 0.55], [hx - rx * 1.05, hy - ry * 1.15], [hx - rx * 0.55, hy - ry * 0.95], [hx - rx * 0.35, hy - ry * 1.55],
        [hx, hy - ry * 1.15], [hx + rx * 0.35, hy - ry * 1.55], [hx + rx * 0.55, hy - ry * 0.95], [hx + rx * 1.05, hy - ry * 1.15], [hx + rx * 0.98, hy - ry * 0.55]]);
      ink(c, GOLD, 6);
      for (const [dx, col] of [[-0.35, '#c8283a'], [0.35, '#1f8a5a']]) { circle(c, hx + dx * rx, hy - ry * 1.55, 11); ink(c, col, 3); }
    }
    c.beginPath(); c.moveTo(hx - rx * 1.05, hy - ry * 0.55); c.quadraticCurveTo(hx, hy - ry * 0.8, hx + rx * 1.08, hy - ry * 0.55);
    c.lineTo(hx + rx * 1.06, hy - ry * 0.4); c.quadraticCurveTo(hx, hy - ry * 0.66, hx - rx * 1.03, hy - ry * 0.4); c.closePath();
    ink(c, GOLD, 5);
    for (let i = -3; i <= 3; i++) { circle(c, hx + i * rx * 0.27, hy - ry * 0.645 + Math.abs(i) * ry * 0.022, 5); c.fillStyle = i % 2 ? '#c8283a' : '#fff6da'; c.fill(); }
    if (spec.feather) { // a peacock feather behind the jewel
      const sway = Math.sin(t * 2.2) * 6;
      taper(c, [hx + 4, hy - ry * 0.75], [hx + 30, hy - ry * 1.6], [hx + 52 + sway, hy - ry * 2.0], 8, 22, '#1c7a5c', 4);
      ellipse(c, hx + 52 + sway, hy - ry * 2.0, 22, 30, 0.45); ink(c, '#1f9a6e', 4);
      ellipse(c, hx + 54 + sway, hy - ry * 2.02, 12, 17, 0.45); c.fillStyle = '#2a52c9'; c.fill();
      circle(c, hx + 55 + sway, hy - ry * 2.02, 6); c.fillStyle = '#10163a'; c.fill();
    }
    ellipse(c, hx, hy - ry * 0.74, 15, 20); ink(c, spec.jewel || '#d0263a', 4);
    circle(c, hx - 4, hy - ry * 0.78, 4); c.fillStyle = '#ffd9df'; c.fill();
  }
}

// ------------------------------------------------------------ body
function handShape(c, x, y, ang, skin, kind = 'open') {
  const r = FOLK.hand;
  c.save(); c.translate(x, y); c.rotate(ang - Math.PI / 2);
  if (kind === 'point') { tube(c, [[0, r * 0.4], [0, r * 2.3]], 12, skin, 5); }
  if (kind === 'palm') { blob(c, [[-r, 0], [0, -r * 0.5], [r, 0], [r * 0.9, r * 1.6], [0, r * 2.1], [-r * 0.9, r * 1.6]]); ink(c, skin, 6); }
  else { ellipse(c, 0, r * 0.45, r * 0.9, r * 1.05); ink(c, skin, 6); }
  if (kind !== 'fist') taper(c, [r * 0.55, r * 0.1], [r * 1.25, r * 0.3], [r * 1.05, r * 1.15], 14, 9, skin, 4);
  else { c.beginPath(); c.moveTo(-r * 0.6, r * 0.75); c.lineTo(r * 0.6, r * 0.75); paint(c, null, shade(skin, -0.35), 4); }
  c.restore();
}

function jutti(c, x, y, color, dir) {
  c.beginPath();
  c.moveTo(x - 24 * dir, y - 16);
  c.quadraticCurveTo(x + 8 * dir, y - 22, x + 30 * dir, y - 8);
  c.quadraticCurveTo(x + 52 * dir, y - 6, x + 54 * dir, y - 26);
  c.quadraticCurveTo(x + 58 * dir, y + 6, x + 24 * dir, y + 8);
  c.lineTo(x - 22 * dir, y + 8);
  c.quadraticCurveTo(x - 32 * dir, y - 4, x - 24 * dir, y - 16);
  c.closePath();
  ink(c, color, 5);
}

function legs(c, spec, pose) {
  const walk = pose.walk;
  const feet = pose.feet || (walk != null
    ? [[-34 + 44 * Math.sin(walk), -14 - Math.max(0, Math.cos(walk)) * 30], [34 - 44 * Math.sin(walk), -14 - Math.max(0, -Math.cos(walk)) * 30]]
    : [[-36, -14], [36, -14]]);
  if (spec.outfit !== 'ghagra') {
    for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1;
      const pts = ik(sx * 34, FOLK.hipY, feet[i][0], feet[i][1], FOLK.thigh, FOLK.shin, sx * -0.3);
      tube(c, pts, 40, spec.lower, 6);
      if (spec.outfit !== 'dhoti') for (const u of [0.62, 0.74, 0.86]) { // churidar folds at the ankle
        const [, k, a] = pts, px = lerp(k[0], a[0], u), py = lerp(k[1], a[1], u);
        c.beginPath(); c.moveTo(px - 16, py - 4); c.lineTo(px + 16, py + 4); paint(c, null, shade(spec.lower, -0.28), 4);
      }
    }
  }
  const dir = pose.dir ?? 0;
  for (let i = 0; i < 2; i++) jutti(c, feet[i][0], feet[i][1], spec.shoes || '#7a3b1f', dir || (i ? 1 : -1));
}

function torso(c, spec) {
  const { shY, shX, waistY } = FOLK;
  const main = spec.main, trim = spec.trim || GOLD;
  const upper = () => {
    c.beginPath();
    c.moveTo(-shX - 16, shY + 18);
    c.quadraticCurveTo(-shX - 8, shY - 16, -30, shY - 20);
    c.lineTo(30, shY - 20);
    c.quadraticCurveTo(shX + 8, shY - 16, shX + 16, shY + 18);
    c.lineTo(56, waistY + 4);
  };
  if (spec.outfit === 'ghagra') {
    upper(); c.lineTo(-56, waistY + 4); c.closePath(); ink(c, spec.skin);
    c.beginPath(); c.moveTo(-shX - 16, shY + 18); c.quadraticCurveTo(-shX - 8, shY - 16, -30, shY - 20); c.lineTo(30, shY - 20);
    c.quadraticCurveTo(shX + 8, shY - 16, shX + 16, shY + 18); c.lineTo(62, shY + 78); c.quadraticCurveTo(0, shY + 92, -62, shY + 78); c.closePath();
    ink(c, main);
    c.beginPath(); c.moveTo(-62, shY + 66); c.quadraticCurveTo(0, shY + 80, 62, shY + 66); paint(c, null, trim, 9);
    // the ghagra: a wide flared skirt with a mirror-work hem
    c.beginPath(); c.moveTo(-56, waistY); c.lineTo(56, waistY);
    c.quadraticCurveTo(100, -150, 158, -24);
    for (let i = 0; i < 8; i++) c.quadraticCurveTo(158 - i * 39.5 - 20, -2, 158 - (i + 1) * 39.5, -22);
    c.quadraticCurveTo(-100, -150, -56, waistY); c.closePath();
    ink(c, spec.lower);
    for (const dx of [-72, -26, 26, 72]) { c.beginPath(); c.moveTo(dx * 0.35, waistY + 16); c.quadraticCurveTo(dx * 0.8, -160, dx * 1.5, -52); paint(c, null, shade(spec.lower, -0.25), 5); }
    c.beginPath(); c.moveTo(-148, -56); c.quadraticCurveTo(0, -30, 148, -56); paint(c, null, trim, 16);
    for (let i = -6; i <= 6; i++) { circle(c, i * 22, -44 - Math.pow(i / 6.4, 2) * 12, 6); c.fillStyle = i % 2 ? '#fff' : '#c8283a'; c.fill(); }
    rrect(c, -60, waistY - 8, 120, 20, 8); ink(c, trim, 4);
    return;
  }
  if (spec.outfit === 'sadhu') {
    upper(); c.lineTo(-56, waistY + 4); c.closePath(); ink(c, spec.skin);
    c.beginPath(); c.moveTo(-shX - 14, shY + 14); c.quadraticCurveTo(-shX - 6, shY - 14, -40, shY - 18); c.lineTo(70, waistY - 6); c.lineTo(74, -160);
    c.quadraticCurveTo(0, -140, -76, -160); c.lineTo(-60, waistY); c.closePath(); ink(c, main);
    for (let i = 0; i <= 14; i++) { const a = Math.PI * (0.12 + (i / 14) * 0.76); circle(c, Math.cos(a) * 46, shY - 14 + Math.sin(a) * 70, 8); ink(c, '#7a3a1c', 3); }
    return;
  }
  if (spec.outfit === 'dhoti') {
    upper(); c.lineTo(-56, waistY + 4); c.closePath(); ink(c, spec.bare ? spec.skin : main);
    if (spec.bare) { c.beginPath(); c.moveTo(-shX - 6, shY + 4); c.quadraticCurveTo(-10, shY + 70, 40, waistY - 10); c.lineTo(62, waistY - 20); c.quadraticCurveTo(12, shY + 50, -shX + 20, shY - 14); c.closePath(); ink(c, main, 5); }
    blob(c, [[-58, waistY - 4], [58, waistY - 4], [82, -150], [66, -58], [26, -74], [0, -130], [-26, -74], [-66, -58], [-82, -150]], 0.6);
    ink(c, spec.lower);
    for (const dx of [-14, 0, 14]) { c.beginPath(); c.moveTo(dx * 0.4, waistY + 6); c.quadraticCurveTo(dx * 1.6, -190, dx * 1.2, -124); paint(c, null, shade(spec.lower, -0.22), 5); }
    c.beginPath(); c.moveTo(-66, -60); c.quadraticCurveTo(-40, -80, -12, -96); paint(c, null, trim, 8);
    c.beginPath(); c.moveTo(66, -60); c.quadraticCurveTo(40, -80, 12, -96); paint(c, null, trim, 8);
    rrect(c, -62, waistY - 14, 124, 28, 10); ink(c, spec.sash || trim, 5);
    return;
  }
  // angarkha: a long crossed tunic with a sash
  const hem = spec.hem ?? -168;
  upper();
  c.quadraticCurveTo(78, hem - 80, 98, hem);
  c.quadraticCurveTo(0, hem + 22, -98, hem);
  c.quadraticCurveTo(-78, hem - 80, -56, waistY + 4);
  c.closePath();
  ink(c, main);
  c.beginPath(); c.moveTo(34, shY - 19); c.quadraticCurveTo(-4, shY + 56, -46, waistY - 6); paint(c, null, trim, 10);
  c.beginPath(); c.moveTo(-30, shY - 19); c.quadraticCurveTo(-12, shY + 10, 6, shY + 26); paint(c, null, trim, 8);
  c.beginPath(); c.moveTo(-94, hem - 12); c.quadraticCurveTo(0, hem + 10, 94, hem - 12); paint(c, null, trim, 12);
  for (let i = 0; i < 3; i++) { circle(c, -30 + i * 9, waistY - 30 + i * -22, 6); c.fillStyle = trim; c.fill(); }
  rrect(c, -62, waistY - 16, 124, 32, 12); ink(c, spec.sash, 6);
  taper(c, [-30, waistY + 10], [-52, -240], [-44, -186], 30, 36, spec.sash, 5);
  taper(c, [-10, waistY + 12], [-18, -250], [-6, -204], 24, 30, spec.sash, 5);
  if (spec.necklace !== false) {
    c.beginPath(); c.moveTo(-36, shY - 16); c.quadraticCurveTo(0, shY + 44, 36, shY - 16); paint(c, null, GOLD, 8);
    circle(c, 0, shY + 18, 12); ink(c, spec.jewel || '#c8283a', 3.5);
  }
}

function arm(c, spec, pose, i) {
  const sx = i ? 1 : -1;
  const shx = sx * FOLK.shX, shy = FOLK.shY + 8;
  const hand = pose.hands?.[i] || [sx * 34, 178];
  const bend = pose.elbows?.[i] ?? sx * -0.55;
  const pts = ik(shx, shy, shx + hand[0], shy + hand[1], FOLK.upper, FOLK.fore, bend);
  const [, el, wr] = pts;
  const bare = spec.outfit === 'sadhu' || spec.bare;
  const sleeve = bare ? spec.skin : spec.main;
  const short = spec.outfit === 'ghagra';
  tube(c, [pts[0], el], 36, sleeve, 6);
  tube(c, [el, wr], 30, short || bare ? spec.skin : sleeve, 6);
  circle(c, el[0], el[1], 13); c.fillStyle = short ? spec.skin : sleeve; c.fill(); // hide the joint's ink
  const u = (k) => [lerp(el[0], wr[0], k), lerp(el[1], wr[1], k)];
  const ang = Math.atan2(wr[1] - el[1], wr[0] - el[0]);
  const band = (p, col, wd = 10, half = 18) => {
    const dx = Math.cos(ang + Math.PI / 2) * half, dy = Math.sin(ang + Math.PI / 2) * half;
    c.beginPath(); c.moveTo(p[0] - dx, p[1] - dy); c.lineTo(p[0] + dx, p[1] + dy); paint(c, null, INK2, wd + 6); paint(c, null, col, wd);
  };
  if (spec.female) { band(u(0.82), '#c8283a', 7, 17); band(u(0.9), GOLD, 7, 17); }
  else if (!bare) band(u(0.86), spec.trim || GOLD, 10, 19);
  if (spec.armlet) { const p = [lerp(shx, el[0], 0.62), lerp(shy, el[1], 0.62)]; const a2 = Math.atan2(el[1] - shy, el[0] - shx); const dx = Math.cos(a2 + Math.PI / 2) * 20, dy = Math.sin(a2 + Math.PI / 2) * 20; c.beginPath(); c.moveTo(p[0] - dx, p[1] - dy); c.lineTo(p[0] + dx, p[1] + dy); paint(c, null, INK2, 16); paint(c, null, GOLD, 10); }
  const hx = wr[0] + Math.cos(ang) * 8, hy = wr[1] + Math.sin(ang) * 8;
  const at = [wr[0] + Math.cos(ang) * 30, wr[1] + Math.sin(ang) * 30];
  if (pose.hold && (pose.holdHand ?? 1) === i && pose.holdBehind) pose.hold(c, at, ang);
  handShape(c, hx, hy, pose.handAng?.[i] ?? ang, spec.skin, pose.handKind?.[i] || 'open');
  if (pose.hold && (pose.holdHand ?? 1) === i && !pose.holdBehind) pose.hold(c, at, ang);
}

/**
 * pose = { hands: [[x,y],[x,y]] from each shoulder, elbows: [bend,bend], handKind: ['open'|'fist'|'point'|'palm'],
 *          walk: phase, feet, lean, bob, tilt, headDX, flip, behind: [bool,bool] (arm behind the body), hold(c, at, ang),
 *          holdHand, face: {eyes, mouth, talk, brows, look, blink, turn}, shadow: false, legs: false }
 */
function folk(c, spec, pose, x, y, s = 1) {
  const p = pose || {};
  c.save();
  c.translate(x, y);
  c.scale(s * (p.flip ? -1 : 1), s);
  if (p.shadow !== false) { ellipse(c, 0, 6, spec.outfit === 'ghagra' ? 170 : 110, 24); c.fillStyle = 'rgba(30,10,5,0.28)'; c.fill(); }
  const bob = p.bob || 0;
  const hx = p.headDX || 0, hy = FOLK.headY + bob;
  const headSize = () => { // spec.headScale: a bigger head on the same body (children)
    if (!spec.headScale) return;
    c.translate(hx, FOLK.shY); c.scale(spec.headScale, spec.headScale); c.translate(-hx, -FOLK.shY);
  };
  c.save(); c.translate(0, bob); headSize();
  c.translate(hx, FOLK.headY + FOLK.ry * 0.95); c.rotate(p.tilt || 0); c.translate(-hx, -(FOLK.headY + FOLK.ry * 0.95)); // tilts with the head
  hairBehind(c, spec, hx, FOLK.headY, FOLK.rx, FOLK.ry); c.restore();
  if (p.legs !== false) legs(c, spec, p);
  c.save();
  c.translate(0, FOLK.hipY); c.rotate(p.lean || 0); c.translate(0, -FOLK.hipY + bob);
  for (let i = 0; i < 2; i++) if (p.behind?.[i]) arm(c, spec, p, i);
  torso(c, spec);
  if (spec.outfit === 'ghagra' && spec.sash) { // the dupatta across the body
    taper(c, [-FOLK.shX - 8, FOLK.shY + 10], [0, -330], [70, -262], 50, 40, spec.sash, 6);
    taper(c, [-FOLK.shX - 12, FOLK.shY + 4], [-120, -340], [-108 - Math.sin((p.t || 0) * 2) * 8, -190], 40, 56, spec.sash, 6);
  }
  c.restore();
  // neck and head
  c.save();
  headSize();
  c.translate(hx, hy + FOLK.ry * 0.95); c.rotate(p.tilt || 0); c.translate(-hx, -(hy + FOLK.ry * 0.95));
  tube(c, [[hx, hy + FOLK.ry * 0.7], [0, FOLK.shY - 10 + bob]], 40, shade(spec.skin, -0.08), 5);
  if (spec.necklace !== false && spec.outfit !== 'sadhu') { c.beginPath(); c.moveTo(-24, FOLK.shY - 22 + bob); c.quadraticCurveTo(0, FOLK.shY - 6 + bob, 24, FOLK.shY - 22 + bob); paint(c, null, GOLD, 7); }
  for (const side of [-1, 1]) {
    ellipse(c, hx + side * FOLK.rx * 0.99, hy + FOLK.ry * 0.08, 14, 20); ink(c, spec.skin, 5);
    if (spec.female) { circle(c, hx + side * FOLK.rx * 1.04, hy + FOLK.ry * 0.32, 8); ink(c, GOLD, 3); c.beginPath(); c.moveTo(hx + side * FOLK.rx * 1.04 - 14, hy + FOLK.ry * 0.5); c.quadraticCurveTo(hx + side * FOLK.rx * 1.04, hy + FOLK.ry * 0.28, hx + side * FOLK.rx * 1.04 + 14, hy + FOLK.ry * 0.5); c.closePath(); ink(c, GOLD, 3); }
    else if (spec.kundal !== false) { c.beginPath(); c.arc(hx + side * FOLK.rx * 1.02, hy + FOLK.ry * 0.32, 11, 0, TAU); paint(c, null, INK2, 9); paint(c, null, GOLD, 5); }
  }
  headPath(c, hx, hy, FOLK.rx, FOLK.ry); c.fillStyle = spec.skin; c.fill();
  c.save(); headPath(c, hx, hy, FOLK.rx, FOLK.ry); c.clip();
  c.fillStyle = hexA('#5a2008', 0.1); c.beginPath(); c.moveTo(hx + FOLK.rx * 0.5, hy - FOLK.ry); c.bezierCurveTo(hx + FOLK.rx * 1.05, hy - 20, hx + FOLK.rx * 0.8, hy + FOLK.ry * 0.7, hx, hy + FOLK.ry * 1.1); c.lineTo(hx + FOLK.rx * 1.4, hy + FOLK.ry * 1.1); c.lineTo(hx + FOLK.rx * 1.4, hy - FOLK.ry); c.fill();
  c.restore();
  headPath(c, hx, hy, FOLK.rx, FOLK.ry); paint(c, null, INK2, 7);
  if (spec.beard) {
    const long = spec.beard === 'long' ? 1.6 : 1.12;
    c.beginPath(); c.moveTo(hx - FOLK.rx * 0.98, hy + FOLK.ry * 0.1);
    c.quadraticCurveTo(hx - FOLK.rx * 0.45, hy + FOLK.ry * 0.5, hx, hy + FOLK.ry * 0.44);
    c.quadraticCurveTo(hx + FOLK.rx * 0.45, hy + FOLK.ry * 0.5, hx + FOLK.rx * 0.98, hy + FOLK.ry * 0.1);
    c.bezierCurveTo(hx + FOLK.rx * 0.95, hy + FOLK.ry * 0.95, hx + FOLK.rx * 0.3, hy + FOLK.ry * long, hx, hy + FOLK.ry * long * 1.02);
    c.bezierCurveTo(hx - FOLK.rx * 0.3, hy + FOLK.ry * long, hx - FOLK.rx * 0.95, hy + FOLK.ry * 0.95, hx - FOLK.rx * 0.98, hy + FOLK.ry * 0.1);
    c.closePath(); ink(c, spec.beardColor || spec.hair, 5.5);
  }
  logFace(c, hx, hy, FOLK.rx, FOLK.ry);
  folkFace(c, spec, hx, hy, FOLK.rx, FOLK.ry, p.face || {});
  headgear(c, spec, hx, hy, FOLK.rx, FOLK.ry, p.t || 0);
  c.restore();
  c.save();
  c.translate(0, FOLK.hipY); c.rotate(p.lean || 0); c.translate(0, -FOLK.hipY + bob);
  for (let i = 0; i < 2; i++) if (!p.behind?.[i]) arm(c, spec, p, i);
  c.restore();
  c.restore();
}

/** Alive while standing: breathing bob and blinks, `seed` keeps figures out of step. */
function alive(t, seed = 0) {
  const ph = (t + seed * 0.83) % 3.2;
  return { bob: Math.sin(t * 2.3 + seed * 1.9) * 4, blink: ph < 0.13 ? Math.abs(ph - 0.065) / 0.065 : 1 };
}

// ------------------------------------------------------------ the people of the tales (override any field)
const People = (() => {
  const make = (base) => (o = {}) => ({ ...base, ...o });
  return {
    vikram: make({ skin: '#c68a5e', hair: '#1b100b', outfit: 'angarkha', main: '#8e1f2f', trim: GOLD, lower: '#efe3c6', sash: '#e88a1a',
      wear: 'turban', cloth: '#e7a52a', feather: true, mustache: '#1b100b', shoes: '#6b2b14', armlet: true, tilak: '#b8221e' }),
    bride: make({ skin: '#dca077', hair: '#1f120c', female: true, outfit: 'ghagra', main: '#b3243b', lower: '#d8364a', sash: '#f4a62a', wear: 'veil',
      cloth: '#e9592b', bindi: '#b3122a' }),
    mother: make({ skin: '#cf9268', hair: '#2a1a12', female: true, outfit: 'ghagra', main: '#1f6e6a', lower: '#2b8a7e', sash: '#e3b34a', wear: 'bun', bindi: '#b3122a' }),
    father: make({ skin: '#c48a5f', hair: '#8d877d', brow: '#6d665e', outfit: 'angarkha', main: '#f1e6cf', trim: '#b3452c', lower: '#e8dcc0', sash: '#b3452c',
      wear: 'turban', cloth: '#b3452c', mustache: '#b9b3a8', tilak: '#e0902a', necklace: false }),
    brother: make({ skin: '#d59a6e', hair: '#1f120c', outfit: 'angarkha', main: '#3f6d9e', lower: '#efe3c6', sash: '#d9a02c', wear: 'hair' }),
    gyani: make({ skin: '#dca77d', hair: '#20130c', outfit: 'dhoti', bare: true, main: '#fff3d8', lower: '#f7ecd2', trim: '#e08a1e', sash: '#e08a1e',
      wear: 'shikha', tilak: '#e0401e', kundal: false }),
    jadugar: make({ skin: '#b97a52', hair: '#140c08', outfit: 'angarkha', main: '#5a2b86', trim: '#f2bd3d', lower: '#2d2352', sash: '#23b5a3',
      wear: 'turban', cloth: '#1b9c8f', jewel: '#7de9ff', beard: 'short', beardColor: '#1b0f0a', mustache: '#1b0f0a', armlet: true }),
    veer: make({ skin: '#b57448', hair: '#120a07', outfit: 'angarkha', main: '#1f7a3f', trim: '#f2bd3d', lower: '#e9dcb9', sash: '#c8283a',
      wear: 'turban', cloth: '#c8283a', mustache: '#140c08', armlet: true }),
    villager: make({ skin: '#c08459', hair: '#1f130d', outfit: 'dhoti', main: '#d98b4a', lower: '#efe2c4', wear: 'turban', cloth: '#e2c25a', mustache: '#1f130d' }),
  };
})();
