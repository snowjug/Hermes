// Betaal, the rakshasa, the parrot (the running gag) and the bone lion of the next tale. Original designs.
'use strict';

const BETAAL = { skin: '#cbc2ea', shade: '#a797d0', hair: '#e9e7f5', tint: '#8fe3d4', eye: '#7dffc9' };

/** Betaal's smoke-locks streaming up and back from the head. */
function betaalHair(c, R, t, wild = 1) {
  const locks = [[-2.75, 1.45], [-2.35, 1.7], [-1.95, 1.6], [-1.55, 1.85], [-1.15, 1.6], [-0.75, 1.75], [-0.4, 1.45], [-3.05, 1.2], [-0.1, 1.2]];
  locks.forEach(([a, len], i) => {
    const sway = noise(t * 1.3 + i * 7, 3) * 0.28 * wild;
    const b = [Math.cos(a + sway) * R * len, Math.sin(a + sway) * R * len - R * 0.1];
    const q = [Math.cos(a - 0.35) * R * len * 0.7, Math.sin(a - 0.35) * R * len * 0.7];
    taper(c, [Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7], q, b, R * 0.42, R * 0.04, i % 3 === 1 ? BETAAL.tint : BETAAL.hair, 6);
  });
}

/**
 * Betaal's head at (x, y), radius R. o = { open: 0..1 eyelids, mouth: 0..1 (talking), mood: 'grin'|'talk'|'menace'|'laugh',
 * look: [dx, dy], glow: eye glow strength, wild: hair motion }
 */
function betaalHead(c, x, y, R, t, o = {}) {
  const open = o.open ?? 1, look = o.look || [0, 0], mood = o.mood || 'grin';
  c.save(); c.translate(x, y); c.rotate((o.tilt || 0) + noise(t * 0.8, 9) * 0.04);
  logFace(c, 0, 0, R, R * 1.08);
  betaalHair(c, R, t, o.wild ?? 1);
  for (const side of [-1, 1]) { // long pointed ears with gold hoops
    blob(c, [[side * R * 0.82, -R * 0.14], [side * R * 1.5, -R * 0.52], [side * R * 1.2, R * 0.06], [side * R * 0.9, R * 0.3]], 0.6);
    ink(c, BETAAL.skin, 6.5);
    c.beginPath(); c.moveTo(side * R * 0.98, -R * 0.08); c.quadraticCurveTo(side * R * 1.2, -R * 0.26, side * R * 1.33, -R * 0.38); paint(c, null, BETAAL.shade, 5);
    c.beginPath(); c.arc(side * R * 1.02, R * 0.3, R * 0.13, 0, TAU); paint(c, null, INK2, 10); paint(c, null, GOLD, 6);
  }
  const face = () => blob(c, [[-R * 0.95, -R * 0.28], [-R * 0.7, -R * 0.86], [0, -R * 1.06], [R * 0.7, -R * 0.86], [R * 0.95, -R * 0.28],
    [R * 0.78, R * 0.4], [R * 0.38, R * 0.88], [0, R * 1.08], [-R * 0.38, R * 0.88], [-R * 0.78, R * 0.4]], 0.9);
  face(); c.fillStyle = BETAAL.skin; c.fill();
  c.save(); face(); c.clip();
  ellipse(c, R * 0.55, R * 0.2, R * 0.62, R * 1.05, 0.2); c.fillStyle = hexA('#5b4b95', 0.18); c.fill();
  c.restore();
  face(); paint(c, null, INK2, 8);
  // a crescent mark on the brow
  c.beginPath(); c.arc(0, -R * 0.66, R * 0.13, Math.PI * 0.15, Math.PI * 0.85); paint(c, null, '#e2582f', R * 0.055);
  circle(c, 0, -R * 0.66, R * 0.035); c.fillStyle = '#e2582f'; c.fill();
  // eyes: glowing, slit pupils
  for (const side of [-1, 1]) {
    const ex = side * R * 0.4, ey = -R * 0.14;
    if (open > 0.22) glow(c, ex, ey, R * 0.5, '#7dffc9', 0.35 * (o.glow ?? 1) * open);
    almondEye(c, ex, ey, R * 0.27, R * 0.13, side, open, [0, 0], '#29d49a', BETAAL.eye);
    if (open > 0.22) {
      ellipse(c, ex + look[0] * R * 0.08, ey - 1 + look[1] * R * 0.05, R * 0.035, R * 0.12 * open); c.fillStyle = '#0c1a14'; c.fill();
      circle(c, ex + look[0] * R * 0.08 + R * 0.06, ey - R * 0.05, R * 0.028); c.fillStyle = '#ffffff'; c.fill();
    }
    const by = -R * 0.38, m = mood === 'menace' ? 1 : mood === 'laugh' ? -0.6 : 0;
    taper(c, [side * R * 0.12, by + m * R * 0.12], [side * R * 0.42, by - R * 0.22 + m * R * 0.05], [side * R * 0.74, by - R * 0.04 - m * R * 0.14], R * 0.11, R * 0.02, INK2);
  }
  // nose
  c.beginPath(); c.moveTo(R * 0.02, -R * 0.08); c.quadraticCurveTo(R * 0.2, R * 0.3, -R * 0.06, R * 0.34); c.quadraticCurveTo(-R * 0.12, R * 0.34, -R * 0.13, R * 0.27); paint(c, null, '#6d5c9d', R * 0.045);
  // mouth: a wide mischievous grin with two small fangs
  const talk = o.mouth ?? 0, my = R * 0.57;
  const gape = mood === 'laugh' ? 0.85 + 0.15 * Math.sin(t * 16) : mood === 'menace' ? 0.55 + talk * 0.4 : talk;
  c.beginPath();
  c.moveTo(-R * 0.45, my - R * 0.08);
  c.quadraticCurveTo(0, my + (mood === 'menace' ? -R * 0.04 : R * 0.04), R * 0.45, my - R * 0.08);
  c.quadraticCurveTo(R * 0.22, my + R * (0.13 + 0.34 * gape), 0, my + R * (0.15 + 0.36 * gape));
  c.quadraticCurveTo(-R * 0.22, my + R * (0.13 + 0.34 * gape), -R * 0.45, my - R * 0.08);
  c.closePath();
  paint(c, '#3a1238', INK2, 6);
  c.save(); c.clip(); ellipse(c, 0, my + R * (0.2 + 0.34 * gape), R * 0.2, R * 0.1); c.fillStyle = '#c9546f'; c.fill(); c.restore();
  for (const side of [-1, 1]) { poly(c, [[side * R * 0.3, my - R * 0.055], [side * R * 0.16, my - R * 0.035], [side * R * 0.215, my + R * 0.12]]); c.fillStyle = '#fffaf0'; c.fill(); c.strokeStyle = INK2; c.lineWidth = 4; c.stroke(); }
  c.restore();
}

/** A smoky spirit tail from (x, y) trailing down and curling. */
function smokeTail(c, x, y, len, w, t, seed = 5, color = 'rgba(203,194,234,0.75)') {
  for (let k = 0; k < 3; k++) {
    const sway = noise(t * 1.1 + k * 9, seed) * len * 0.3;
    taper(c, [x + (k - 1) * w * 0.25, y], [x + sway - len * 0.18 * (k - 1), y + len * 0.55], [x + sway * 1.6 + (k - 1) * len * 0.22, y + len * (1 - k * 0.12)], w * (1 - k * 0.2), 2, color);
  }
}

/** Betaal floating: head, a small ragged body with thin long-fingered arms and a tail of smoke. (x, y) the head, s scale. */
function betaalBody(c, x, y, s, t, o = {}) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const bob = Math.sin(t * 2.4) * 8;
  c.translate(0, bob);
  smokeTail(c, 0, 250, 250, 130, t);
  blob(c, [[-70, 90], [70, 90], [96, 180], [84, 262], [40, 240], [10, 280], [-24, 244], [-60, 276], [-92, 230], [-92, 170]], 0.5);
  ink(c, '#e3ddef', 7);
  for (const dx of [-30, 22]) { c.beginPath(); c.moveTo(dx, 120); c.quadraticCurveTo(dx + 16, 190, dx - 6, 236); paint(c, null, '#b7aecd', 6); }
  const arms = o.arms || [[[-120, 170], [-150, 240]], [[120, 170], [150, 236]]];
  arms.forEach(([el, ha], i) => {
    const sx = i ? 1 : -1;
    tube(c, [[sx * 66, 120], el, ha], 24, BETAAL.skin, 6);
    for (const a of [-0.5, 0, 0.5]) { const ang = Math.atan2(ha[1] - el[1], ha[0] - el[0]) + a; taper(c, ha, [ha[0] + Math.cos(ang) * 24, ha[1] + Math.sin(ang) * 24], [ha[0] + Math.cos(ang + a * 0.6) * 46, ha[1] + Math.sin(ang + a * 0.6) * 46], 13, 3, BETAAL.skin, 4); }
  });
  betaalHead(c, 0, 0, 118, t, o);
  c.restore();
}

// ------------------------------------------------------------ the rakshasa
/** Dhumrashikha, the smoke-crested rakshasa. (x, y) the ground between his feet, ~900 tall at s=1.
 *  o = { roar: 0..1, gone: 0..1 (dissolving into smoke), raise: arms up 0..1 } */
function rakshasa(c, x, y, s, t, o = {}) {
  const gone = o.gone || 0, roar = o.roar || 0, up = o.raise ?? 0.6;
  c.save(); c.translate(x, y); c.scale(s, s);
  c.globalAlpha = 1 - clamp(gone * 1.25);
  const skin = '#6e2c52', dark = '#4c1c39';
  for (const sx of [-1, 1]) { // legs
    tube(c, [[sx * 90, -300], [sx * 125, -170], [sx * 115, -20]], 92, skin, 8);
    ellipse(c, sx * 130, -10, 84, 30); ink(c, dark, 7);
  }
  blob(c, [[-200, -640], [-90, -700], [90, -700], [200, -640], [160, -430], [130, -300], [-130, -300], [-160, -430]], 0.8); ink(c, skin, 9);
  ellipse(c, 0, -560, 110, 74); c.fillStyle = hexA('#d98a9c', 0.22); c.fill();
  blob(c, [[-140, -330], [140, -330], [175, -190], [90, -210], [45, -150], [0, -220], [-45, -150], [-90, -210], [-175, -190]], 0.4); ink(c, '#2a1a2f', 8);
  rrect(c, -142, -345, 284, 44, 16); ink(c, GOLD, 6);
  circle(c, 0, -323, 24); ink(c, '#c8283a', 5);
  for (let i = -3; i <= 3; i++) { circle(c, i * 40, -648 + Math.abs(i) * 8, 13); ink(c, '#efe3c2', 4); }
  for (const sx of [-1, 1]) { // arms, raised in fury
    const el = [sx * 300, lerp(-470, -650, up)], ha = [sx * lerp(300, 260, up), lerp(-330, -880, up)];
    tube(c, [[sx * 175, -630], el, ha], 84, skin, 9);
    circle(c, el[0], el[1], 30); c.fillStyle = skin; c.fill();
    rrect(c, el[0] - 48, el[1] - 16, 96, 32, 10); ink(c, GOLD, 5);
    circle(c, ha[0], ha[1], 56); ink(c, skin, 8);
    for (const a of [-0.55, -0.18, 0.18, 0.55]) { const ang = -Math.PI / 2 + a; taper(c, [ha[0] + Math.cos(ang) * 30, ha[1] + Math.sin(ang) * 30], [ha[0] + Math.cos(ang) * 70, ha[1] + Math.sin(ang) * 70], [ha[0] + Math.cos(ang + a * 0.5) * 98, ha[1] + Math.sin(ang + a * 0.5) * 98], 30, 4, '#efe3c2', 4); }
  }
  // head
  c.save(); c.translate(0, -790 - roar * 14); c.rotate(Math.sin(t * 22) * 0.015 * roar);
  for (let i = 0; i < 10; i++) { // the smoke crest that gives him his name
    const u = ((t * 0.55 + i / 10) % 1), px = Math.sin(i * 2.4 + t * 1.7) * 60 * u, py = -130 - u * 260;
    circle(c, px, py, 34 + u * 60); c.fillStyle = `rgba(150,128,176,${0.75 * (1 - u)})`; c.fill();
  }
  for (const sx of [-1, 1]) { taper(c, [sx * 90, -110], [sx * 215, -150], [sx * 190, -290], 70, 8, '#e8d9b0', 7); }
  blob(c, [[-170, -60], [-120, -150], [0, -175], [120, -150], [170, -60], [150, 70], [80, 140], [0, 158], [-80, 140], [-150, 70]], 0.9); ink(c, skin, 9);
  for (let i = -6; i <= 6; i++) taper(c, [i * 24, -140 + Math.abs(i) * 6], [i * 30, -196 + Math.abs(i) * 7], [i * 34 + 8, -176 + Math.abs(i) * 8], 34, 3, '#1c0d18');
  for (const side of [-1, 1]) {
    glow(c, side * 66, -38, 80, '#ffb02e', 0.55);
    almondEye(c, side * 66, -38, 44, 22, side, 1, [-side * 0.25, 0.2], '#3a0d00', '#ffd35a');
    taper(c, [side * 18, -62], [side * 62, -112], [side * 132, -96], 34, 8, '#1c0d18');
  }
  ellipse(c, 0, 14, 42, 34); ink(c, dark, 6);
  for (const sx of [-1, 1]) { circle(c, sx * 18, 26, 9); c.fillStyle = '#1c0d18'; c.fill(); }
  const gape = 26 + roar * 54;
  c.beginPath(); c.moveTo(-104, 60); c.quadraticCurveTo(0, 40, 104, 60); c.quadraticCurveTo(60, 70 + gape, 0, 72 + gape); c.quadraticCurveTo(-60, 70 + gape, -104, 60); c.closePath(); paint(c, '#22040c', INK2, 7);
  for (const sx of [-1, 1]) { taper(c, [sx * 70, 62], [sx * 96, 34], [sx * 84, 4], 30, 4, '#fff6e0', 5); poly(c, [[sx * 46, 56], [sx * 20, 53], [sx * 32, 84]]); paint(c, '#fff6e0', INK2, 4); }
  for (const sx of [-1, 1]) { c.beginPath(); c.arc(sx * 178, 20, 26, 0, TAU); paint(c, null, INK2, 14); paint(c, null, GOLD, 9); }
  c.restore();
  c.restore();
  if (gone > 0) { // he turns to smoke
    const r = rng(311);
    for (let i = 0; i < 90; i++) {
      const px = x + (r() - 0.5) * 520 * s + (r() - 0.5) * 300 * s * gone, py = y - r() * 950 * s - gone * (150 + r() * 260);
      const a = Math.sin(Math.PI * clamp(gone * (0.9 + r() * 0.3))) * 0.6;
      circle(c, px, py, (24 + r() * 70) * s * (0.6 + gone)); c.fillStyle = `rgba(160,136,190,${a})`; c.fill();
    }
  }
}

// ------------------------------------------------------------ the parrot (our running gag)
/** A green parrot perched at (x, y). o = { flip, shock: 0..1, facepalm: 0..1, bob } */
function parrot(c, x, y, s, t, o = {}) {
  c.save(); c.translate(x, y); c.scale(s * (o.flip ? -1 : 1), s);
  const shock = o.shock || 0, hop = Math.abs(Math.sin(t * 9)) * 26 * shock;
  c.translate(0, -hop);
  taper(c, [-20, -12], [-70, 30], [-128, 84], 40, 6, '#238a3c', 6);
  taper(c, [-16, -4], [-52, 44], [-90, 108], 24, 4, '#e8492c', 5);
  blob(c, [[-42, -30], [-18, -92], [34, -102], [52, -50], [34, -2], [-10, 6]], 0.9); ink(c, '#3fae4b', 6);
  blob(c, [[4, -40], [30, -34], [26, -4], [6, 0]], 1); c.fillStyle = '#8fd86a'; c.fill();
  // head
  c.save(); c.translate(16, -112); c.rotate(shock * -0.25 + Math.sin(t * 2.1) * 0.06);
  circle(c, 0, 0, 36); ink(c, '#46bd52', 6);
  c.beginPath(); c.moveTo(24, -12); c.bezierCurveTo(66, -18, 70, 14, 46, 30); c.bezierCurveTo(46, 14, 38, 8, 22, 12); c.closePath(); ink(c, '#e8492c', 5);
  c.beginPath(); c.arc(0, 8, 32, 0.45, Math.PI * 0.9); paint(c, null, '#2a1a22', 7);
  circle(c, 8, -8, 10 + shock * 5); ink(c, '#fff', 4); circle(c, 10, -8, 5); c.fillStyle = INK2; c.fill();
  c.restore();
  const wing = o.facepalm || 0; // the wing over its eyes: "not again"
  c.save(); c.translate(-12, -62); c.rotate(-wing * 1.9);
  blob(c, [[0, -14], [30, -6], [42, 30], [8, 74], [-22, 42], [-18, 2]], 0.8); ink(c, '#2f9a41', 6);
  c.restore();
  tube(c, [[-8, 2], [-8, 16]], 9, '#e9a23b', 4); tube(c, [[14, 2], [14, 16]], 9, '#e9a23b', 4);
  if (shock > 0.4) { c.save(); c.scale(o.flip ? -1 : 1, 1); c.font = FONT.title(70); c.textAlign = 'center'; c.lineWidth = 9; c.strokeStyle = INK2; const qx = o.flip ? -34 : 34; c.strokeText('?!', qx, -176); c.fillStyle = '#ffe27a'; c.fillText('?!', qx, -176); c.restore(); }
  c.restore();
}

// ------------------------------------------------------------ the next tale: bones that become a lion
/** A lion drawn as bone (k < 1: bones flying together) turning into a dark shape with glowing eyes (live 0..1). */
function boneLion(c, x, y, s, t, k = 1, live = 0) {
  c.save(); c.translate(x, y); c.scale(s, s);
  if (live > 0) {
    c.save(); c.globalAlpha = live;
    blob(c, [[-330, -200], [-260, -300], [-60, -300], [60, -330], [110, -440], [250, -470], [340, -380], [350, -270], [300, -220], [230, -190], [200, -40],
      [150, 0], [120, -40], [110, -150], [-120, -150], [-150, -40], [-190, 0], [-230, -20], [-220, -140], [-300, -150]], 0.7);
    ink(c, '#150a22', 8);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; taper(c, [200 + Math.cos(a) * 70, -380 + Math.sin(a) * 70], [200 + Math.cos(a) * 130, -380 + Math.sin(a) * 120], [200 + Math.cos(a + 0.3) * 150, -380 + Math.sin(a + 0.3) * 140], 56, 4, '#2a1233', 6); }
    circle(c, 205, -378, 88); ink(c, '#1d0c2a', 7);
    taper(c, [-310, -200], [-440, -230], [-410, -360], 26, 14, '#150a22', 6); circle(c, -408, -372, 30); ink(c, '#2a1233', 6);
    for (const dx of [182, 250]) { glow(c, dx, -392, 60, '#ffc22e', 0.9); ellipse(c, dx, -392, 17, 8, dx > 200 ? -0.2 : 0.2); c.fillStyle = '#ffd95a'; c.fill(); }
    c.restore();
  }
  // the teaser's tale: it all starts from one bone, and the rest of the skeleton grows out of it
  const seed = [0, -230];
  const grow = (i) => E.out(clamp(k * 1.7 - 0.45 - rng(900 + i)() * 0.3));
  const bone = (a, b, w, i) => {
    const g = grow(i);
    if (g <= 0.02) return;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    c.save(); c.translate(lerp(seed[0], mx, g), lerp(seed[1], my, g)); c.rotate((rng(700 + i)() - 0.5) * 3 * (1 - g)); c.scale(0.4 + 0.6 * g, 0.4 + 0.6 * g); c.translate(-mx, -my);
    tube(c, [a, b], w, '#efe6cc', 6);
    for (const p of [a, b]) { circle(c, p[0], p[1], w * 0.72); ink(c, '#efe6cc', 5); }
    c.restore();
  };
  c.save(); c.globalAlpha = 1 - live * 0.85;
  const spine = [[-290, -230], [-220, -252], [-150, -262], [-80, -264], [-10, -262], [60, -272], [120, -310]];
  spine.slice(1).forEach((p, i) => bone(spine[i], p, 22, i));
  for (let i = 0; i < 5; i++) bone([-150 + i * 46, -258], [-170 + i * 46, -156], 14, 20 + i);
  bone([120, -310], [190, -370], 26, 30);
  bone([-260, -230], [-240, -120], 24, 40); bone([-240, -120], [-216, -10], 20, 41); bone([-200, -228], [-160, -120], 22, 42); bone([-160, -120], [-164, -12], 18, 43);
  bone([80, -262], [110, -140], 24, 44); bone([110, -140], [124, -10], 20, 45); bone([130, -268], [176, -150], 22, 46); bone([176, -150], [182, -14], 18, 47);
  bone([-290, -232], [-380, -230], 14, 50); bone([-380, -230], [-410, -330], 12, 51);
  const head = grow(60);
  if (head > 0.02) {
    c.save(); c.translate(lerp(seed[0] - 254, 0, head), lerp(seed[1] + 390, 0, head));
    blob(c, [[170, -440], [250, -468], [318, -420], [338, -360], [300, -334], [296, -300], [236, -306], [196, -330], [170, -380]], 0.8); ink(c, '#efe6cc', 7);
    circle(c, 238, -398, 20); c.fillStyle = '#2b1a2a'; c.fill();
    for (let i = 0; i < 4; i++) { poly(c, [[262 + i * 18, -320], [270 + i * 18, -296], [278 + i * 18, -320]]); paint(c, '#efe6cc', INK2, 4); }
    c.restore();
  }
  c.restore();
  const single = 1 - clamp((k - 0.35) / 0.3); // the one bone, glowing, before anything grows from it
  if (single > 0) {
    c.save(); c.globalAlpha = single;
    glow(c, seed[0], seed[1], 320, '#ffe9a8', 0.8 + 0.2 * Math.sin(t * 7));
    c.translate(seed[0], seed[1]); c.rotate(-0.35 + Math.sin(t * 2) * 0.05);
    tube(c, [[-120, 0], [120, 0]], 44, '#efe6cc', 7);
    for (const [dx, dy] of [[-140, -26], [-140, 26], [140, -26], [140, 26]]) { circle(c, dx, dy, 36); ink(c, '#efe6cc', 6); }
    tube(c, [[-132, 0], [132, 0]], 36, '#efe6cc', 0);
    c.restore();
  }
  c.restore();
}
