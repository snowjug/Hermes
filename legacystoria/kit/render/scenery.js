// Backgrounds, props and symbols. Original drawings; India's flag is 3:2, saffron-white-green with a navy 24-spoke Ashoka Chakra.
'use strict';

const C_SAFFRON = '#ff9933', C_GREEN = '#138808', C_NAVY = '#0b1f7a';

function sky(c, stops, h = H) { c.fillStyle = lingrad(c, 0, 0, 0, h, stops); c.fillRect(-200, -200, W + 400, H + 400); }

function glow(c, x, y, r, color, a = 1) {
  c.fillStyle = radgrad(c, x, y, 0, r, [[0, hexA(color, a)], [0.45, hexA(color, a * 0.35)], [1, hexA(color, 0)]]);
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function stars(c, t, seed = 3, n = 160, yMax = 900) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = r() * yMax, s = r() * 2.2 + 0.6, ph = r() * TAU;
    c.fillStyle = `rgba(255,255,255,${0.35 + 0.45 * Math.abs(Math.sin(ph + t * (0.6 + r())))})`;
    circle(c, x, y, s); c.fill();
  }
}

/** Jagged ridge as a point list, seeded. */
function ridge(seed, x0, x1, baseY, height, detail = 6) {
  const r = rng(seed);
  let pts = [[x0, baseY - height * (0.25 + r() * 0.3)]];
  const peaks = 4;
  for (let i = 1; i <= peaks * 2; i++) {
    const x = x0 + ((x1 - x0) * i) / (peaks * 2);
    pts.push([x + (r() - 0.5) * 60, baseY - height * (i % 2 ? 0.7 + r() * 0.3 : 0.22 + r() * 0.3)]);
  }
  for (let k = 0; k < detail; k++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const d = Math.abs(bx - ax);
      if (d > 14) next.push([(ax + bx) / 2, (ay + by) / 2 + (r() - 0.5) * d * 0.28]);
      next.push(pts[i]);
    }
    pts = next;
  }
  return pts;
}

/** A filled mountain layer; `snow` paints caps that follow the ridge down from the high points. */
function mountains(c, { seed, baseY, height, color, shadow, snow, x0 = -80, x1 = W + 80, bottom = H + 100 }) {
  const pts = ridge(seed, x0, x1, baseY, height);
  const body = () => { c.beginPath(); c.moveTo(x0, bottom); pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(x1, bottom); c.closePath(); };
  body(); c.fillStyle = color; c.fill();
  if (shadow) { // slopes facing away from the light, fading out downwards so they leave no flat edge
    c.save(); body(); c.clip();
    const clear = shadow.replace(/[\d.]+\)$/, '0)');
    for (let i = 1; i < pts.length - 1; i++) {
      if (pts[i][1] < pts[i - 1][1] && pts[i][1] < pts[i + 1][1] && pts[i][1] < baseY - height * 0.45) {
        const [px, py] = pts[i];
        c.fillStyle = lingrad(c, 0, py, 0, baseY + 40, [[0, shadow], [0.6, shadow], [1, clear]]);
        poly(c, [[px, py], [px + height * 0.55, baseY + 40], [px + height * 0.08, baseY + 40], [px + 8, py + height * 0.35]]); c.fill();
      }
    }
    c.restore();
  }
  if (snow) {
    c.save(); body(); c.clip();
    const r = rng(seed + 99);
    const line = baseY - height * 0.56;
    c.fillStyle = snow;
    c.beginPath(); c.moveTo(x0, -100);
    c.lineTo(x1, -100); c.lineTo(x1, line);
    for (let x = x1; x >= x0; x -= 34) c.lineTo(x, line + (r() - 0.3) * height * 0.2);
    c.closePath(); c.fill();
    c.restore();
  }
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = 'rgba(20,14,28,0.35)'; c.lineWidth = 3; c.stroke();
  return pts;
}

function cloud(c, x, y, s, color = 'rgba(255,255,255,0.85)') {
  xform(c, { x, y, s }, () => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(-60, 0, 40, Math.PI * 0.5, Math.PI * 1.5);
    c.arc(-20, -28, 50, Math.PI, Math.PI * 1.9);
    c.arc(45, -18, 42, Math.PI * 1.35, Math.PI * 0.1);
    c.arc(80, 12, 28, Math.PI * 1.5, Math.PI * 0.5);
    c.closePath(); c.fill();
  });
}

function deodar(c, x, y, s, color = '#1f4a36') {
  xform(c, { x, y, s }, () => {
    c.fillStyle = '#4a3222'; c.fillRect(-9, -30, 18, 40);
    for (let i = 0; i < 5; i++) {
      const w = 92 - i * 14, yy = -30 - i * 48;
      c.beginPath(); c.moveTo(-w, yy); c.quadraticCurveTo(-w * 0.4, yy - 20, 0, yy - 96); c.quadraticCurveTo(w * 0.4, yy - 20, w, yy);
      c.quadraticCurveTo(w * 0.5, yy - 10, w * 0.28, yy - 2); c.quadraticCurveTo(0, yy - 14, -w * 0.28, yy - 2); c.quadraticCurveTo(-w * 0.5, yy - 10, -w, yy); c.closePath();
      c.fillStyle = shade(color, i * 0.035); c.fill();
    }
  });
}

function windowPane(c, x, y, w, h, lit) {
  rrect(c, x, y, w, h, 6); paint(c, lit ? '#ffd77a' : '#27384f', INK, 6);
  c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.moveTo(x, y + h / 2); c.lineTo(x + w, y + h / 2); paint(c, null, INK, 4);
}

/** A hill house of Himachal: stone plinth, timber walls, slate roof. */
function hillHouse(c, x, y, s) {
  xform(c, { x, y, s }, () => {
    rrect(c, -300, -90, 600, 90, 6); paint(c, '#8d8578', INK, 6);
    const r = rng(8);
    for (let i = 0; i < 26; i++) { ellipse(c, -280 + r() * 560, -75 + r() * 60, 22 + r() * 20, 12 + r() * 8); paint(c, shade('#8d8578', (r() - 0.5) * 0.3), 'rgba(40,30,20,0.6)', 3); }
    rrect(c, -270, -330, 540, 244, 4); paint(c, '#e9d2ab', INK, 6);
    for (const bx of [-270, -100, 100, 254]) { c.fillStyle = '#8a5a33'; c.fillRect(bx, -330, 16, 244); }
    c.fillStyle = '#8a5a33'; c.fillRect(-270, -220, 540, 14);
    windowPane(c, -224, -310, 86, 76, true); windowPane(c, 140, -310, 86, 76, true);
    windowPane(c, -224, -194, 86, 80, false); windowPane(c, 140, -194, 86, 80, false);
    rrect(c, -52, -200, 104, 114, 10); paint(c, '#7a4a28', INK, 6); circle(c, 30, -142, 7); paint(c, '#e8b84e', INK, 3);
    c.beginPath(); c.moveTo(-340, -318); c.lineTo(-150, -470); c.lineTo(150, -470); c.lineTo(340, -318); c.closePath(); paint(c, '#55606b', INK, 7);
    c.save(); c.clip();
    for (let row = 0; row < 6; row++) {
      for (let i = -12; i < 13; i++) {
        const xx = i * 56 + (row % 2) * 28, yy = -466 + row * 26;
        rrect(c, xx, yy, 52, 30, 8); paint(c, shade('#55606b', ((i * 7 + row * 3) % 5) * 0.04 - 0.08), 'rgba(20,20,30,0.55)', 2.5);
      }
    }
    c.restore();
    rrect(c, 170, -500, 46, 90, 4); paint(c, '#6d5a4a', INK, 5);
  });
}

function schoolBuilding(c, x, y, s) {
  xform(c, { x, y, s }, () => {
    rrect(c, -430, -300, 860, 300, 4); paint(c, '#f0ddb8', INK, 6);
    c.beginPath(); c.moveTo(-460, -296); c.lineTo(-420, -370); c.lineTo(420, -370); c.lineTo(460, -296); c.closePath(); paint(c, '#a84a36', INK, 7);
    for (let i = -2; i <= 2; i++) if (i) windowPane(c, i * 165 - 48, -250, 96, 100, false);
    rrect(c, -60, -200, 120, 200, 40); paint(c, '#6a4a35', INK, 6);
    for (const bx of [-400, -240, -80, 80, 240, 400]) { rrect(c, bx - 11, -130, 22, 130, 3); paint(c, '#d9c097', INK, 4); }
    c.fillStyle = '#d9c097'; c.fillRect(-430, -140, 860, 18);
  });
}

/** An academy building in the colonial style (our own design): arches, columns and a clock tower. */
function academy(c, x, y, s) {
  xform(c, { x, y, s }, () => {
    rrect(c, -470, -260, 940, 260, 4); paint(c, '#f3ede0', INK, 6);
    rrect(c, -500, -282, 1000, 30, 4); paint(c, '#d8cbb0', INK, 5);
    for (let i = -5; i <= 5; i++) {
      if (Math.abs(i) < 2) continue;
      c.beginPath(); c.moveTo(i * 82 - 28, 0); c.lineTo(i * 82 - 28, -150); c.arc(i * 82, -150, 28, Math.PI, 0); c.lineTo(i * 82 + 28, 0); paint(c, '#7b6a58', INK, 5);
    }
    rrect(c, -125, -380, 250, 380, 6); paint(c, '#f7f2e7', INK, 6);
    poly(c, [[-145, -376], [0, -450], [145, -376]]); paint(c, '#b5533c', INK, 6);
    rrect(c, -58, -560, 116, 120, 6); paint(c, '#f7f2e7', INK, 6);
    poly(c, [[-72, -558], [0, -636], [72, -558]]); paint(c, '#b5533c', INK, 6);
    circle(c, 0, -500, 40); paint(c, '#fffdf2', INK, 6);
    c.beginPath(); c.moveTo(0, -500); c.lineTo(0, -528); c.moveTo(0, -500); c.lineTo(20, -490); paint(c, null, INK, 5);
    for (const cx of [-96, -48, 48, 96]) { rrect(c, cx - 11, -320, 22, 320, 8); paint(c, '#e7dcc6', INK, 4); }
    c.beginPath(); c.moveTo(-34, 0); c.lineTo(-34, -130); c.arc(0, -130, 34, Math.PI, 0); c.lineTo(34, 0); paint(c, '#5c4535', INK, 5);
  });
}

function ship(c, x, y, s, t = 0) {
  xform(c, { x, y: y + Math.sin(t * 1.4) * 6, s }, () => {
    c.beginPath(); c.moveTo(-320, -70); c.lineTo(330, -70); c.lineTo(280, 50); c.quadraticCurveTo(0, 70, -270, 50); c.closePath(); paint(c, '#1f3b66', INK, 7);
    c.fillStyle = '#c23b31'; c.fillRect(-285, 24, 575, 18);
    for (let i = 0; i < 9; i++) { circle(c, -230 + i * 56, -22, 11); paint(c, '#ffe7a3', INK, 4); }
    rrect(c, -190, -150, 300, 82, 8); paint(c, '#f2f2ee', INK, 6);
    for (let i = 0; i < 7; i++) windowPane(c, -170 + i * 40, -134, 26, 30, false);
    rrect(c, -110, -210, 170, 62, 8); paint(c, '#f2f2ee', INK, 6);
    rrect(c, 40, -262, 64, 80, 6); paint(c, '#e2872f', INK, 6); c.fillStyle = INK; c.fillRect(40, -262, 64, 16);
    for (let i = 0; i < 4; i++) { const k = (t * 0.5 + i * 0.25) % 1; circle(c, 76 + k * 150, -290 - k * 90, 18 + k * 34); paint(c, `rgba(235,235,240,${0.55 * (1 - k)})`, null); }
  });
}

function waves(c, y, t, color, amp = 12, len = 190, phase = 0) {
  c.beginPath(); c.moveTo(-50, H + 50);
  for (let x = -50; x <= W + 50; x += 16) c.lineTo(x, y + Math.sin((x / len) * TAU + t * 2 + phase) * amp);
  c.lineTo(W + 50, H + 50); c.closePath(); c.fillStyle = color; c.fill();
}

// ------------------------------------------------------------ the national flag
function chakra(c, x, y, r, color = C_NAVY) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = color; c.fillStyle = color;
  c.lineWidth = r * 0.085; circle(c, 0, 0, r * 0.955); c.stroke();
  for (let i = 0; i < 24; i++) {
    c.save(); c.rotate((i * TAU) / 24);
    c.beginPath(); c.moveTo(r * 0.16, 0); c.lineTo(r * 0.45, -r * 0.052); c.lineTo(r * 0.92, -r * 0.008); c.lineTo(r * 0.92, r * 0.008); c.lineTo(r * 0.45, r * 0.052); c.closePath(); c.fill();
    c.rotate(TAU / 48); circle(c, r * 0.87, 0, r * 0.045); c.fill();
    c.restore();
  }
  circle(c, 0, 0, r * 0.2); c.fill();
  c.restore();
}

let flagCache = null;
function flagImage() {
  if (!flagCache) {
    flagCache = new OffscreenCanvas(900, 600);
    const g = flagCache.getContext('2d');
    g.fillStyle = C_SAFFRON; g.fillRect(0, 0, 900, 200);
    g.fillStyle = '#ffffff'; g.fillRect(0, 200, 900, 200);
    g.fillStyle = C_GREEN; g.fillRect(0, 400, 900, 200);
    chakra(g, 450, 300, 92);
  }
  return flagCache;
}

/** The flag flying from its hoist edge at (x, y) (top-left), width w, height 2w/3. */
function flag(c, x, y, w, t, { amp = 0.045, pole = true, poleH = 0, speed = 3.2 } = {}) {
  const h = (w * 2) / 3, img = flagImage(), n = Math.max(90, Math.ceil(w / 3));
  if (pole) {
    capsule(c, [[x - 8, y - 14], [x - 8, y + Math.max(h, poleH)]], 12, '#c9ced6', INK, 3);
    circle(c, x - 8, y - 22, 13); paint(c, '#d9b44a', INK, 3);
  }
  const sw = 900 / n, dw = w / n;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const ph = u * 7 - t * speed;
    const dy = Math.sin(ph) * amp * w * u;
    const sh = Math.cos(ph) * u;
    c.drawImage(img, i * sw, 0, sw + 0.6, 600, x + i * dw, y + dy, dw + 0.8, h);
    c.fillStyle = sh > 0 ? `rgba(0,0,0,${0.22 * sh})` : `rgba(255,255,255,${-0.16 * sh})`;
    c.fillRect(x + i * dw, y + dy, dw + 0.8, h);
  }
}

// ------------------------------------------------------------ medals, icons, props
/** Param Vir Chakra: plain purple ribbon, bronze disc with four vajras (a stylised drawing). */
function pvcMedal(c, x, y, s, t = 0) {
  xform(c, { x, y, s }, () => {
    c.beginPath(); c.moveTo(-95, -330); c.lineTo(95, -330); c.lineTo(70, -110); c.lineTo(0, -80); c.lineTo(-70, -110); c.closePath(); paint(c, '#6b2a86', INK, 8);
    c.fillStyle = 'rgba(255,255,255,0.14)'; c.beginPath(); c.moveTo(-60, -326); c.lineTo(-18, -326); c.lineTo(-30, -96); c.lineTo(-58, -108); c.fill();
    rrect(c, -106, -352, 212, 30, 8); paint(c, '#9a6a2e', INK, 6);
    capsule(c, [[0, -96], [0, -66]], 16, '#a97434', INK, 4);
    circle(c, 0, 62, 138); paint(c, radgrad(c, -40, 20, 10, 180, [[0, '#e7b46a'], [0.55, '#a8702e'], [1, '#6b4218']]), INK, 9);
    circle(c, 0, 62, 116); paint(c, null, 'rgba(70,40,10,0.75)', 6);
    for (let k = 0; k < 4; k++) {
      xform(c, { x: 0, y: 62, r: (k * Math.PI) / 2 }, () => {
        c.strokeStyle = '#4e2f10'; c.fillStyle = '#f0c983'; c.lineWidth = 5;
        capsule(c, [[0, -54], [0, -98]], 9, '#f0c983', '#4e2f10', 3);
        for (const d of [-1, 1]) {
          c.beginPath(); c.moveTo(0, -96); c.quadraticCurveTo(d * 24, -96, d * 12, -116); paint(c, null, '#4e2f10', 8);
          c.beginPath(); c.moveTo(0, -56); c.quadraticCurveTo(d * 22, -56, d * 10, -40); paint(c, null, '#4e2f10', 7);
        }
        circle(c, 0, -76, 9); paint(c, '#f0c983', '#4e2f10', 3);
      });
    }
    circle(c, 0, 62, 34); paint(c, '#c98f45', '#4e2f10', 5);
    star5(c, 0, 62, 24, '#f7dfae');
    const gx = -110 + ((t * 170) % 320);
    c.save(); circle(c, 0, 62, 138); c.clip();
    c.fillStyle = 'rgba(255,255,255,0.28)'; poly(c, [[gx, -90], [gx + 30, -90], [gx - 60, 220], [gx - 90, 220]]); c.fill();
    c.restore();
  });
}

// ------------------------------------------------------------ gallantry medals (stylised; no State Emblem drawn)
const RIBBONS = { // stripes as [colour, share], viewer's left to right
  PVC: [['#6b2a86', 1]],
  MVC: [['#f4f1ea', 1], ['#ff9a1f', 1]],
  VrC: [['#1f4fbf', 1], ['#ff9a1f', 1]],
  AC: [['#1c7a3a', 3], ['#ff9a1f', 1], ['#1c7a3a', 3]],
  KC: [['#1c7a3a', 2], ['#ff9a1f', 1], ['#1c7a3a', 2], ['#ff9a1f', 1], ['#1c7a3a', 2]],
  SC: [['#1c7a3a', 2], ['#ff9a1f', 1], ['#1c7a3a', 1], ['#ff9a1f', 1], ['#1c7a3a', 1], ['#ff9a1f', 1], ['#1c7a3a', 2]],
};
/** A medal hanging from its ribbon; (x, y) is the top of the ribbon bar plus 350 units (as pvcMedal). */
function medal(c, x, y, s, kind = 'PVC', t = 0) {
  if (kind === 'PVC') { pvcMedal(c, x, y, s, t); return; }
  const gold = kind === 'AC', silver = kind === 'MVC' || kind === 'VrC' || kind === 'KC';
  const metal = gold ? ['#ffe9a3', '#d9a83a', '#8a6314'] : silver ? ['#f7f8fb', '#b9c0cb', '#6d7480'] : ['#e7b46a', '#a8702e', '#6b4218'];
  xform(c, { x, y, s }, () => {
    const ribbon = () => { c.beginPath(); c.moveTo(-95, -330); c.lineTo(95, -330); c.lineTo(70, -110); c.lineTo(0, -80); c.lineTo(-70, -110); c.closePath(); };
    c.save(); ribbon(); c.clip();
    const total = RIBBONS[kind].reduce((a, [, n]) => a + n, 0);
    let at = -95;
    for (const [col, n] of RIBBONS[kind]) { const w = (190 * n) / total; c.fillStyle = col; c.fillRect(at, -332, w + 0.5, 260); at += w; }
    c.fillStyle = 'rgba(255,255,255,0.14)'; poly(c, [[-60, -326], [-18, -326], [-30, -96], [-58, -108]]); c.fill();
    c.restore();
    ribbon(); paint(c, null, INK, 8);
    rrect(c, -106, -352, 212, 30, 8); paint(c, gold ? '#9a6a2e' : '#8d939d', INK, 6);
    capsule(c, [[0, -96], [0, -66]], 16, metal[1], INK, 4);
    circle(c, 0, 62, 138); paint(c, radgrad(c, -40, 20, 10, 180, [[0, metal[0]], [0.55, metal[1]], [1, metal[2]]]), INK, 9);
    circle(c, 0, 62, 116); paint(c, null, 'rgba(40,40,50,0.45)', 6);
    if (kind === 'MVC' || kind === 'VrC') {
      star5(c, 0, 62, 112, radgrad(c, -20, 40, 4, 120, [[0, '#ffffff'], [1, metal[1]]]));
      circle(c, 0, 62, 40); paint(c, radgrad(c, -10, 52, 2, 46, [[0, '#fff1c2'], [1, '#d4a13c']]), '#6d5418', 5);
      circle(c, 0, 62, 22); paint(c, null, '#8a6a20', 4);
    } else {
      chakra(c, 0, 62, 76, gold ? '#6a4a0c' : '#3d4350');
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; circle(c, Math.cos(a) * 100, 62 + Math.sin(a) * 100, 8); paint(c, metal[0], metal[2], 3); }
    }
    const gx = -110 + ((t * 170) % 320);
    c.save(); circle(c, 0, 62, 138); c.clip();
    c.fillStyle = 'rgba(255,255,255,0.26)'; poly(c, [[gx, -90], [gx + 30, -90], [gx - 60, 220], [gx - 90, 220]]); c.fill();
    c.restore();
  });
}

// ------------------------------------------------------------ props (all original drawings)
/** An old long bolt-action rifle, butt at (x, y), pointing at angle `ang`. */
function rifle(c, x, y, ang, s = 1) {
  xform(c, { x, y, r: ang, s }, () => {
    c.beginPath(); c.moveTo(-6, -16); c.lineTo(52, -10); c.lineTo(62, 2); c.lineTo(-6, 20); c.closePath(); paint(c, '#7a4a22', INK, 5);
    capsule(c, [[50, -4], [190, -6]], 16, '#8a5528', INK, 4);
    capsule(c, [[180, -8], [262, -8]], 8, '#3b3f45', INK, 3);
    capsule(c, [[86, 2], [92, 18]], 6, '#3b3f45', INK, 3);
    rrect(c, 96, -20, 26, 9, 4); paint(c, '#3b3f45', INK, 3);
  });
}
/** A medium machine gun on its tripod; `fire` > 0 draws a muzzle flash (stylised). */
function mmg(c, x, y, s = 1, { fire = 0, flip = false } = {}) {
  xform(c, { x, y, sx: flip ? -s : s, sy: s }, () => {
    for (const [dx, dy] of [[-58, 62], [46, 62], [-8, 70]]) capsule(c, [[0, 0], [dx, dy]], 13, '#4a4d3a', INK, 4);
    rrect(c, -74, -30, 130, 42, 9); paint(c, '#43474f', INK, 6);
    capsule(c, [[56, -14], [150, -16]], 20, '#5a5f69', INK, 5);
    for (let i = 0; i < 4; i++) { c.fillStyle = INK; c.fillRect(70 + i * 18, -24, 4, 17); }
    rrect(c, -104, -24, 34, 16, 6); paint(c, '#7a5a30', INK, 4);
    rrect(c, -36, 8, 46, 30, 6); paint(c, '#5b6038', INK, 4);
    if (fire > 0) {
      glow(c, 170, -16, 80 * fire, '#ffd27a', 0.95);
      c.fillStyle = '#fff4c2';
      for (let i = 0; i < 5; i++) { const a = -0.55 + i * 0.27; poly(c, [[156, -18], [156 + Math.cos(a) * 70 * fire, -16 + Math.sin(a) * 70 * fire], [158, -12]]); c.fill(); }
    }
  });
}
function grenade(c, x, y, s = 1, rot = 0) {
  xform(c, { x, y, s, r: rot }, () => {
    ellipse(c, 0, 0, 22, 28); paint(c, '#4f5b2e', INK, 5);
    for (const dy of [-10, 6]) { c.beginPath(); c.moveTo(-20, dy); c.lineTo(20, dy); paint(c, null, 'rgba(0,0,0,0.35)', 4); }
    rrect(c, -9, -38, 18, 12, 4); paint(c, '#8d939d', INK, 4);
    c.beginPath(); c.arc(12, -34, 9, -1.6, 1.6); paint(c, null, '#8d939d', 4);
  });
}
function boulder(c, x, y, s = 1, seed = 1, { snow = true } = {}) {
  const r = rng(seed);
  const pts = [[-130, 0]];
  for (let i = 0; i <= 6; i++) pts.push([-120 + i * 40 + (r() - 0.5) * 20, -60 - Math.sin((i / 6) * Math.PI) * 60 - r() * 26]);
  pts.push([135, 0]);
  xform(c, { x, y, s }, () => {
    poly(c, pts); paint(c, lingrad(c, 0, -140, 0, 0, [[0, '#8b879a'], [1, '#4c4a59']]), INK, 6);
    if (snow) { c.save(); poly(c, pts); c.clip(); c.fillStyle = 'rgba(238,244,255,0.9)'; c.fillRect(-140, -180, 280, 66); c.restore(); }
    c.beginPath(); c.moveTo(-40, -70); c.lineTo(-10, -40); c.lineTo(-22, -10); paint(c, null, 'rgba(20,16,30,0.45)', 4);
  });
}
function bush(c, x, y, s = 1, seed = 3) {
  const r = rng(seed);
  xform(c, { x, y, s }, () => {
    for (let i = 0; i < 9; i++) { ellipse(c, -80 + r() * 160, -20 - r() * 50, 34 + r() * 24, 22 + r() * 18); paint(c, shade('#3f5a37', (r() - 0.5) * 0.4), INK, 3.5); }
  });
}

function lionIcon(c, x, y, s) {
  xform(c, { x, y, s }, () => {
    c.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * TAU, rr = i % 2 ? 62 : 80;
      c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath(); paint(c, '#c8741e', INK, 5);
    for (const sx of [-1, 1]) { circle(c, sx * 34, -38, 17); paint(c, '#f2b44a', INK, 5); }
    ellipse(c, 0, 4, 46, 50); paint(c, '#f4bd55', INK, 5);
    for (const sx of [-1, 1]) {
      c.beginPath(); c.moveTo(sx * 30, -18); c.lineTo(sx * 8, -10); paint(c, null, INK, 6);
      circle(c, sx * 17, -3, 5.5); paint(c, INK, null);
      ellipse(c, sx * 12, 27, 15, 11); paint(c, '#fbe3b0', INK, 3);
    }
    poly(c, [[-12, 10], [12, 10], [0, 22]]); paint(c, '#7a2e16', INK, 3);
    c.beginPath(); c.moveTo(0, 22); c.lineTo(0, 30); paint(c, null, INK, 3);
  });
}

function radioSet(c, x, y, s) {
  xform(c, { x, y, s }, () => {
    capsule(c, [[12, -40], [16, -110]], 7, '#23251d', INK, 3);
    rrect(c, -26, -46, 52, 96, 10); paint(c, '#3f4a2e', INK, 6);
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-14, -28 + i * 10); c.lineTo(14, -28 + i * 10); paint(c, null, '#151a0f', 4); }
    circle(c, 0, 26, 9); paint(c, '#d5483a', INK, 3);
  });
}

function sangar(c, x, y, s, seed = 4, { defender = true } = {}) {
  xform(c, { x, y, s }, () => {
    const r = rng(seed);
    if (defender) { // a helmet and rifle behind the wall: a position, not a person we name or caricature
      ellipse(c, -8, -92, 30, 22); paint(c, '#1d2118', '#07080c', 4);
      rrect(c, -34, -84, 52, 40, 14); paint(c, '#15170f', '#07080c', 4);
      capsule(c, [[2, -70], [96, -92]], 9, '#0c0d10', '#000', 2);
    }
    for (let row = 0; row < 3; row++) {
      const n = 6 - (row === 2 ? 2 : 0);
      for (let i = 0; i < n; i++) {
        const w = 50;
        if (row === 2 && i === 2) continue; // firing slit
        rrect(c, (i - n / 2) * w + (row % 2) * 12 + r() * 4, -row * 30 - 26, w - 4 + r() * 6, 30, 10);
        paint(c, shade('#7d7a86', (r() - 0.5) * 0.35), '#17151c', 4);
      }
    }
  });
}

/** Rock face with cracks for the night climb. */
function cliff(c, pts, fill, seed = 2) {
  poly(c, pts); paint(c, fill, '#0d0b14', 6);
  c.save(); poly(c, pts); c.clip();
  const r = rng(seed);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  for (let i = 0; i < 90; i++) {
    const x = lerp(x0, x1, r()), y = lerp(y0, y1, r()), l = 30 + r() * 90;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + l * 0.35, y + l * 0.4); c.lineTo(x + l * 0.3, y + l * 0.95);
    paint(c, null, r() > 0.5 ? 'rgba(0,0,0,0.35)' : 'rgba(190,200,255,0.10)', 3 + r() * 5);
  }
  c.restore();
}

// ------------------------------------------------------------ silhouettes
const layer = {};
function offscreen(key, w, h) {
  if (!layer[key] || layer[key].width !== w || layer[key].height !== h) layer[key] = new OffscreenCanvas(w, h);
  const g = layer[key].getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
  return [layer[key], g];
}
/** Draw something as a dark silhouette with a coloured rim light. */
function silhouette(c, drawFn, { color = '#0a0814', rim = '#ffc861', rimW = 9, w = W, h = H } = {}) {
  const [cv, g] = offscreen('sil', w, h);
  drawFn(g);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, h);
  const [rv, r] = offscreen('rim', w, h);
  drawFn(r);
  r.setTransform(1, 0, 0, 1, 0, 0); r.globalCompositeOperation = 'source-in'; r.fillStyle = rim; r.fillRect(0, 0, w, h);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [-0.7, -0.7], [0.7, -0.7]]) c.drawImage(rv, dx * rimW, dy * rimW);
  c.drawImage(cv, 0, 0);
}

/** A soldier in beret and uniform with life-like proportions (feet at (x, y), height h), saluting or at attention. */
function soldierShape(c, x, y, h, { salute = true, color = '#000' } = {}) {
  xform(c, { x, y, s: h / 1000 }, () => {
    c.fillStyle = color;
    c.strokeStyle = color;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const limbLine = (pts, w) => { c.lineWidth = w; poly(c, pts, false); c.stroke(); };
    ellipse(c, 0, -884, 54, 66); c.fill();
    for (const sx of [-1, 1]) { ellipse(c, sx * 55, -878, 10, 17); c.fill(); }
    c.save(); c.scale(-1, 1); // beret pulled to the wearer's right, badge over the left eye
    c.beginPath(); c.moveTo(-62, -910); c.bezierCurveTo(-72, -972, 20, -990, 62, -962); c.bezierCurveTo(104, -940, 94, -906, 62, -904); c.quadraticCurveTo(0, -922, -62, -910); c.fill();
    circle(c, -26, -948, 11); c.fill();
    c.restore();
    c.fillRect(-27, -838, 54, 52);
    c.beginPath();
    c.moveTo(-28, -808); c.quadraticCurveTo(-118, -792, -146, -752); c.lineTo(-108, -668); c.lineTo(-84, -540);
    c.lineTo(-100, -462); c.lineTo(0, -440); c.lineTo(100, -462); c.lineTo(84, -540); c.lineTo(108, -668);
    c.lineTo(146, -752); c.quadraticCurveTo(118, -792, 28, -808); c.closePath(); c.fill();
    for (const sx of [-1, 1]) {
      poly(c, [[sx * 101, -468], [sx * 92, -250], [sx * 74, -34], [sx * 26, -34], [sx * 22, -250], [sx * 1, -446]]); c.fill();
      poly(c, [[sx * 80, -52], [sx * 96, -10], [sx * 100, 0], [sx * 20, 0], [sx * 22, -50]]); c.fill();
    }
    limbLine([[126, -744], [152, -600], [146, -456]], 54);
    ellipse(c, 147, -428, 24, 34); c.fill();
    if (salute) {
      limbLine([[-122, -748], [-246, -712]], 62);
      limbLine([[-246, -712], [-92, -890]], 46);
      limbLine([[-96, -894], [-52, -918]], 24);
    } else {
      limbLine([[-126, -744], [-152, -600], [-146, -456]], 54);
      ellipse(c, -147, -428, 24, 34); c.fill();
    }
  });
}

/** Generic shapes of possible future heroes (feet at (x, y), height h); nobody in particular. */
function scholarShape(c, x, y, h, color = '#000') {
  xform(c, { x, y, s: h / 1000 }, () => {
    c.fillStyle = color; c.strokeStyle = color; c.lineCap = 'round'; c.lineJoin = 'round';
    ellipse(c, 0, -874, 58, 68); c.fill();
    c.beginPath(); c.moveTo(-70, -892); c.quadraticCurveTo(-90, -998, 10, -976); c.quadraticCurveTo(96, -990, 70, -884); c.fill();
    c.fillRect(-28, -826, 56, 50);
    c.beginPath(); c.moveTo(-30, -802); c.quadraticCurveTo(-150, -780, -150, -700); c.lineTo(-128, -340); c.lineTo(128, -340); c.lineTo(150, -700); c.quadraticCurveTo(150, -780, 30, -802); c.fill();
    for (const sx of [-1, 1]) { c.fillRect(sx < 0 ? -84 : 30, -350, 54, 340); ellipse(c, sx * 62, -8, 46, 18); c.fill(); c.lineWidth = 50; poly(c, [[sx * 136, -720], [sx * 168, -560], [sx * 128, -430]], false); c.stroke(); }
    c.fillRect(-150, -540, 60, 110);
  });
}
function womanShape(c, x, y, h, color = '#000') {
  xform(c, { x, y, s: h / 1000 }, () => {
    c.fillStyle = color; c.strokeStyle = color; c.lineCap = 'round'; c.lineJoin = 'round';
    ellipse(c, 0, -872, 56, 66); c.fill();
    circle(c, 46, -910, 42); c.fill();
    c.fillRect(-20, -826, 40, 50);
    c.beginPath(); c.moveTo(-24, -800); c.quadraticCurveTo(-118, -780, -118, -708); c.lineTo(-72, -540); c.quadraticCurveTo(-150, -300, -150, 0); c.lineTo(150, 0); c.quadraticCurveTo(150, -300, 72, -540); c.lineTo(118, -708); c.quadraticCurveTo(118, -780, 24, -800); c.fill();
    c.lineWidth = 40; poly(c, [[-104, -720], [-140, -590], [-96, -500]], false); c.stroke(); poly(c, [[104, -720], [146, -580], [150, -450]], false); c.stroke();
  });
}

function signBoard(c, x, y, s, title, sub) {
  xform(c, { x, y, s }, () => {
    logFace(c, 0, -50, 230, 90); // a board people read: captions stay off it
    for (const px of [-150, 150]) capsule(c, [[px, 0], [px, 140]], 18, '#7a5a38', INK, 4);
    rrect(c, -230, -140, 460, 180, 14); paint(c, '#f2c230', INK, 8);
    rrect(c, -214, -124, 428, 148, 8); paint(c, null, INK, 4);
    otext(c, title, 0, sub ? -22 : 6, { font: FONT.title(96), fill: '#111', sw: 0, shadow: 0 });
    if (sub) otext(c, sub, 0, 16, { font: FONT.body(34), fill: '#111', sw: 0, shadow: 0 });
  });
}

function rays(c, x, y, t, color = '#ffd36b', n = 18, len = 1500, alpha = 0.16) {
  c.save(); c.translate(x, y); c.rotate(t * 0.12);
  for (let i = 0; i < n; i++) {
    c.rotate(TAU / n);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(len, -len * 0.055); c.lineTo(len, len * 0.055); c.closePath();
    c.fillStyle = hexA(color, alpha); c.fill();
  }
  c.restore();
}

// ------------------------------------------------------------ weather and particles
function snowfall(c, t, seed = 7, n = 220, wind = 40, speed = 90, size = 4) {
  const r = rng(seed);
  c.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < n; i++) {
    const s = 0.4 + r() * 0.9;
    const x = (r() * (W + 200) + t * wind * s + Math.sin(t * 1.3 + i) * 14) % (W + 200) - 100;
    const y = (r() * H + t * speed * s) % H;
    circle(c, x, y, size * s); c.fill();
  }
}

function petals(c, t, seed = 5, n = 60, colors = ['#ff9a1f', '#ffc22e', '#f26f21']) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const s = 0.6 + r() * 0.8;
    const x = (r() * (W + 200) + Math.sin(t * (0.6 + r()) + i) * 60) % (W + 200) - 100;
    const y = (r() * (H + 300) + t * (110 + r() * 90)) % (H + 300) - 150;
    ellipse(c, x, y, 13 * s, 8 * s, t * (1 + r() * 2) + i);
    c.fillStyle = colors[i % colors.length]; c.fill();
  }
}

function motes(c, t, seed = 12, n = 70, color = '#ffe6a8') {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = (r() * W + Math.sin(t * 0.7 + i) * 30) % W;
    const y = (r() * H - t * (20 + r() * 30) + H * 3) % H;
    c.fillStyle = hexA(color, 0.25 + 0.3 * Math.abs(Math.sin(t * 1.5 + i)));
    circle(c, x, y, 2 + r() * 3); c.fill();
  }
}

function vignette(c, a = 0.5) {
  c.fillStyle = radgrad(c, W / 2, H * 0.48, H * 0.3, H * 0.74, [[0, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${a})`]]);
  c.fillRect(0, 0, W, H);
}
