// The build panels (steps 01..08), the timeline, the Parameters dialog, the rebuild, the two catch plates and the question of the SolidCraft Short.
import { FW, PANEL_H, INK, BONE, YEL, RED, GRAPH, ASH, TEAL, HEAVY, HEAVYN, MONOB, MONOM, MONO, font, clamp, ease, lerp, prog, bump, decay, snap30, type Ctx, type Scheme } from '@ep/look';
import { drawCase, dimLine, ghostRim, C, STANDOFFS, type CaseState, type Pj } from '@ep/case3d';
import { drawGrid, typedLine, drawStencilNum, fitW, plate, hazard, marker, strikeTimes, ink, capH, lay, rrPath } from '@ep/art';
import { type Env, CAMS, assemble, buildState, camAt, camHold, lerpCam, palFor, label, ratchet, stampBox, sweepAt, tileGlyph, pulseAt, sm, drawGround } from '@ep/s_common';
import { STEPS, TILES, ASK_ROWS } from '@ep/tl';
import { pointer } from '@kit/_ui';

const DEG = Math.PI / 180;
const numCol = (S: Scheme) => (S.dark ? YEL : INK);
function wrap(s: string, maxCh: number): string[] {
  const words = s.split(' '), out: string[] = [];
  let cur = '';
  for (const w of words) { if (cur && (cur + ' ' + w).length > maxCh) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
  if (cur) out.push(cur);
  return out;
}
/** a small dimension tag: a plate with the value, anchored at a screen point */
function dimTag(c: Ctx, text: string, cx: number, cy: number, S: Scheme, a = 1, size = 34) {
  c.save(); c.globalAlpha *= a;
  const sw = c.measureText(text).width; void sw;
  c.font = font(MONOB, size);
  const w = c.measureText(text).width + size * 0.9, h = size * 1.55;
  plate(c, cx - w / 2, cy - h / 2, w, h, { fill: S.dark ? YEL : INK, line: INK, lw: 4, spot: S.dark ? INK : YEL, sx: 6, sy: 7 });
  c.fillStyle = S.dark ? INK : YEL; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.letterSpacing = '1px';
  c.fillText(text, cx, cy + size * 0.35);
  c.restore();
}

// ------------------------------------------------------------------ the timeline strip (nine tiles)
const TILE = 86, GAP = 8, TX0 = 52;
function drawTiles(c: Ctx, y: number, S: Scheme, o: { land?: (k: number) => number; lit?: (k: number) => number; flash?: (k: number) => number }) {
  for (let k = 0; k < TILES.length; k++) {
    const p = o.land ? o.land(k) : 1;
    if (p <= 0) continue;
    const lit = o.lit ? o.lit(k) : 0, fl = o.flash ? o.flash(k) : 0;
    const x = TX0 + k * (TILE + GAP), dy = -(1 - ease.outBack(clamp(p), 1.5)) * 190, a = clamp(p * 5);
    const lifted = lit > 0.5 ? -6 * (0.4 + fl) : 0;
    c.save(); c.globalAlpha *= a;
    const fill = lit > 0.5 ? (S.dark ? YEL : INK) : BONE, glyph = lit > 0.5 ? (S.dark ? INK : YEL) : INK;
    plate(c, x, y + dy + lifted, TILE, TILE, { fill, line: INK, lw: 5, spot: S.dark ? (lit > 0.5 ? BONE : YEL) : INK, sx: lit > 0.5 ? 5 : 9, sy: lit > 0.5 ? 6 : 10 });
    tileGlyph(c, TILES[k]!, x + TILE / 2, y + TILE / 2 + dy + lifted, 29, glyph, fill);
    if (fl > 0.02) { c.strokeStyle = S.dark ? BONE : RED; c.globalAlpha = fl * a; c.lineWidth = 8; c.strokeRect(x - 7, y + dy + lifted - 7, TILE + 14, TILE + 14); }
    c.restore();
  }
}

// ------------------------------------------------------------------ B4: the build, panels 01..08
export function drawBuild(c: Ctx, e: Env) {
  const { tm, S, ref } = e, T = tm.T, t = snap30(e.t), te = e.t;
  const ci = ref.cam ?? 0;
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  // the ports panel also carries 07 and 08: the camera tilts down onto the floor at the vents, then punches in on the engraved name (no cut: moves).
  // The camera runs on the un-snapped time (the engine averages its sub-frames: real motion blur on the tilt and the zoom); the part and the text stay on the frame grid
  const tk = ci === 4 ? ease.inOutCubic(prog(te, T.tilt0!, T.tilt1!, ease.linear)) : 0;
  const fk = ci === 4 ? ease.inOutCubic(prog(te, T.text0! - 0.12, T.text0! + 0.25, ease.linear)) : 0;
  let cam = tk > 0 ? lerpCam(camAt(4, t, 0.5), camAt(5, t, 0.5), tk) : camAt(ci, t, 0.5);
  if (fk > 0) cam = lerpCam(camAt(5, t, 0.5), CAMS[9]!, fk);
  // 04 holds longest: the part turns 8 degrees while it waits for the next cut
  if (ci === 2) cam = { ...cam, yaw: cam.yaw + 8 * DEG * prog(t, T.shell1!, tm.cuts.find((x) => x.id === 'stand')!.tb, ease.linear) };
  // the ground turns 35 % less than the part (the yaw of the preset is its reference)
  const base = fk > 0 ? lerp(CAMS[5]!.yaw, CAMS[9]!.yaw, fk) : tk > 0 ? lerp(CAMS[4]!.yaw, CAMS[5]!.yaw, tk) : CAMS[ci]!.yaw;
  drawGround(c, cam, S, t, tm.E, base);
  const st = buildState(tm, t);
  st.sweep = Math.max(-1, ...tm.steps.map((s) => sweepAt(t, s.t0 + 0.04, 0.34)));     // a glint crosses the part as every step lands
  const pj: Pj = drawCase(c, cam, st, palFor(S));
  // the step numeral and its label (two words at most: a step is on screen for 0.4-1.8 s)
  const si = tm.steps.findIndex((s) => t >= s.t0 && t < s.t1);
  const step = si >= 0 ? tm.steps[si]! : null;
  if (step) {
    const sl = 1 + 0.45 * Math.pow(Math.max(0, 1 - (t - step.t0) / 0.07), 2);
    const a = clamp((t - step.t0) / 0.03);
    const txt = `0${step.n}`;
    drawStencilNum(c, txt, 52 + 9, 488 + 10, 372, S.gridMaj, { a: a * 0.9, s: sl });
    drawStencilNum(c, txt, 52, 488, 372, numCol(S), { a, s: sl });
    const meta = STEPS[step.n - 1]!;
    label(c, wrap(meta.label, 15), 458, 250, 52, S, { fill: S.dark ? BONE : INK, col: S.dark ? INK : BONE, spot: S.dark ? YEL : YEL, a: clamp((t - step.t0 - 0.03) / 0.06) });
  } else if (t < tm.steps[0]!.t0) {
    // the empty design: nothing yet
    const a = clamp((t - (T.pen0! - 0.14)) / 0.05);
    ink(c, 'NEW DESIGN', 56, 300, 78, HEAVY, S.ink, { a });
    ink(c, '0 FEATURES', 56, 372, 40, MONOB, S.soft, { a, track: 3 });
    if (Math.floor(t * 3.4) % 2 === 0) { c.fillStyle = S.acc; c.fillRect(60 + lay('NEW DESIGN', HEAVY, 78).width + 8, 250, 26, 64); }
  }
  // dimension lines and tags of the step
  const lw = Math.max(3, cam.s * 0.62), dcol = S.dark ? YEL : INK;
  if (t >= T.dim0! && t < T.extrude0! + 0.05) {
    const p = prog(t, T.dim0!, T.dim0! + 0.18, ease.outCubic);
    const m1 = dimLine(c, pj, [-C.L / 2, -C.W / 2, 0], [C.L / 2, -C.W / 2, 0], [0, -12, 0], dcol, lw, p);
    const m2 = dimLine(c, pj, [C.L / 2, -C.W / 2, 0], [C.L / 2, C.W / 2, 0], [12, 0, 0], dcol, lw, p);
    if (p > 0.7) { dimTag(c, '95 MM', m1[0], m1[1] + 36, S, 1); dimTag(c, '66 MM', m2[0] + 54, m2[1] + 10, S, 1); }
  }
  if (ci === 1 && t >= T.extrude1! - 0.05 && t < tm.steps[3]!.t0 + 0.2) {
    const p = prog(t, T.extrude1! - 0.05, T.extrude1! + 0.15, ease.outCubic);
    const m = dimLine(c, pj, [C.L / 2, -C.W / 2, 0], [C.L / 2, -C.W / 2, C.H0 * st.ext], [14, 0, 0], dcol, lw, p);
    if (p > 0.7) dimTag(c, '24 MM', m[0] + 62, m[1], S, 1);
  }
  if (ci === 2 && t >= T.shell1! - 0.3 && t < tm.steps[4]!.t0 + 0.2) {
    const p = prog(t, T.shell1! - 0.3, T.shell1! - 0.1, ease.outCubic);
    const q = pj.P(C.L / 2 - 1, 0, C.H0);
    c.save(); c.globalAlpha = p; c.strokeStyle = dcol; c.lineWidth = lw; c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] + 64, q[1] - 52); c.stroke(); c.restore();
    dimTag(c, 'WALL 2 MM', q[0] + 170, q[1] - 62, S, p);
  }
  if (ci === 3 && t >= T.stand0! + 0.32 && t < tm.steps[5]!.t0 + 0.1) {
    const p = prog(t, T.stand0! + 0.32, T.stand0! + 0.52, ease.outCubic);
    const zt = C.TF + C.HS;
    const q = [STANDOFFS[0]!, STANDOFFS[1]!, STANDOFFS[3]!, STANDOFFS[2]!].map(([x, y]) => pj.P(x, y, zt));
    c.save(); c.globalAlpha = p; c.strokeStyle = dcol; c.lineWidth = lw * 0.8; c.setLineDash([16, 12]);
    c.beginPath(); q.forEach((pt, i) => (i ? c.lineTo(pt[0], pt[1]) : c.moveTo(pt[0], pt[1]))); c.closePath(); c.stroke(); c.restore();
    dimTag(c, '58 \u00D7 49 MM', (q[0]![0] + q[3]![0]) / 2 - 20, (q[0]![1] + q[1]![1]) / 2 + 74, S, p);
  }
}

// ------------------------------------------------------------------ B5: the timeline: every step lands on a tile
export function drawTimeline(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  const cam = camAt(8, t, 0.4);
  drawGround(c, cam, S, t, tm.E, CAMS[8]!.yaw, { a: 0.9 });
  const st = assemble(1, C.H0);
  drawCase(c, cam, st, palFor(S));
  ink(c, 'TIMELINE', 52 + 8, 330 + 9, 138, HEAVY, S.gridMaj);
  ink(c, 'TIMELINE', 52, 330, 138, HEAVY, S.ink);
  ink(c, 'EVERY FEATURE IS A STEP', 56, 400, 34, MONOB, S.soft, { track: 3, a: clamp((t - tm.tiles[0]!) / 0.1) });
  drawTiles(c, 470, S, { land: (k) => clamp((t - tm.tiles[k]!) / 0.2) });
  // the parameter waits: a pill under the strip, wired to the tile that uses it
  if (t >= T.pill!) {
    const p = ease.outBack(prog(t, T.pill!, T.pill! + 0.26, ease.linear), 1.2);
    const px = 52 - (1 - p) * 560, py = 640;
    c.save();
    c.strokeStyle = YEL; c.lineWidth = 7; c.globalAlpha = clamp(p);
    c.beginPath(); c.moveTo(TX0 + (TILE + GAP) + TILE / 2, py); c.lineTo(TX0 + (TILE + GAP) + TILE / 2, 470 + TILE + 16); c.stroke();
    c.fillStyle = YEL; c.beginPath(); c.arc(TX0 + (TILE + GAP) + TILE / 2, 470 + TILE + 14, 11, 0, Math.PI * 2); c.fill();
    c.restore();
    c.save(); c.translate(px - 52, 0);
    label(c, ['height = 24 mm'], 52, py, 48, S, { fill: YEL, col: INK, fam: MONOB, spot: BONE, sp: 0 });
    c.restore();
  }
}

// ------------------------------------------------------------------ B6a: the Parameters dialog, recreated: USER PARAMETERS 4
const CARD = '#FBFAF5';
export function drawDialog(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  c.strokeStyle = S.grid; c.lineWidth = 2;
  for (let y = 190; y < PANEL_H - 40; y += 56) { c.beginPath(); c.moveTo(0, y); c.lineTo(FW, y); c.stroke(); }
  const X = 58, Y = 214, W = 836, H = 770;
  plate(c, X, Y, W, H, { fill: CARD, line: INK, lw: 6, spot: INK, sx: 14, sy: 16 });
  c.fillStyle = INK; c.fillRect(X, Y, W, 84);
  ink(c, 'f(x)', X + 28, Y + 56, 40, MONOB, YEL);
  ink(c, 'Parameters', X + 130, Y + 58, 44, HEAVY, BONE);
  c.strokeStyle = BONE; c.lineWidth = 6; c.beginPath(); c.moveTo(X + W - 62, Y + 30); c.lineTo(X + W - 36, Y + 56); c.moveTo(X + W - 36, Y + 30); c.lineTo(X + W - 62, Y + 56); c.stroke();
  ink(c, 'Edit expressions and units.', X + 30, Y + 138, 30, MONO, GRAPH);
  ink(c, 'USER PARAMETERS', X + 30, Y + 196, 30, MONOB, INK, { track: 2 });
  c.fillStyle = INK; c.fillRect(X + 30 + 336, Y + 168, 42, 40); ink(c, '4', X + 30 + 336 + 14, Y + 199, 30, MONOB, YEL);
  ink(c, 'NAME', X + 34, Y + 258, 28, MONOB, GRAPH, { track: 2 }); ink(c, 'UNIT', X + 222, Y + 258, 28, MONOB, GRAPH, { track: 2 }); ink(c, 'EXPRESSION', X + 346, Y + 258, 28, MONOB, GRAPH, { track: 2 }); ink(c, 'VALUE', X + 604, Y + 258, 28, MONOB, GRAPH, { track: 2 });
  const rows: [string, string, string][] = [['board_w', '85 mm', '85.0000 mm'], ['board_d', '56 mm', '56.0000 mm'], ['wall', '2 mm', '2.0000 mm'], ['height', '24 mm', '24.0000 mm']];
  const picked = t >= T.dlRow!, typing = t >= T.dlType0!, done = t >= T.dlOk!;
  rows.forEach(([n, x, v], i) => {
    const y = Y + 278 + i * 92;
    const isH = i === 3;
    if (isH && picked) {
      const pp = ease.outCubic(prog(t, T.dlRow!, T.dlRow! + 0.12, ease.linear));
      c.fillStyle = t >= T.dlOk! && t < T.dlOk! + 0.07 ? BONE : YEL; c.fillRect(X + 14, y + 4, (W - 28) * pp, 80);        // a 2-frame bone flash of the row when OK is clicked
      const ping = prog(t, T.dlRow!, T.dlRow! + 0.28, ease.linear);                                                     // a ring around the row when it is picked
      if (ping > 0 && ping < 1) { const g = 4 + 12 * ease.outCubic(ping); c.save(); c.globalAlpha = 1 - ping; c.strokeStyle = INK; c.lineWidth = 6; c.strokeRect(X + 14 - g, y + 4 - g, W - 28 + 2 * g, 80 + 2 * g); c.restore(); }
    }
    c.fillStyle = 'rgba(14,14,12,0.18)'; c.fillRect(X + 14, y + 86, W - 28, 3);
    ink(c, n, X + 34, y + 58, 34, MONOB, INK);
    // the unit field (the demo's dialog has Name / Unit / Expression / Value) and the expression field
    c.fillStyle = BONE; c.fillRect(X + 208, y + 12, 112, 64); c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(X + 208, y + 12, 112, 64);
    ink(c, 'mm', X + 220, y + 58, 36, MONOB, INK);
    c.beginPath(); c.moveTo(X + 282, y + 38); c.lineTo(X + 292, y + 50); c.lineTo(X + 302, y + 38); c.stroke();
    c.fillStyle = BONE; c.fillRect(X + 332, y + 12, 244, 64); c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(X + 332, y + 12, 244, 64);
    if (isH) {
      const shown = typing ? '32 mm'.slice(0, Math.ceil(5 * clamp((t - T.dlType0!) / (T.dlType1! - T.dlType0!)) - 1e-6)) : '24 mm';
      if (picked && !typing) {
        c.fillStyle = INK; c.fillRect(X + 346, y + 22, 126, 44); ink(c, '24 mm', X + 350, y + 58, 38, MONOB, BONE);
        if (Math.floor(t * 3.6) % 2 === 0) { c.fillStyle = INK; c.fillRect(X + 480, y + 22, 5, 44); }                      // the caret of the selected field blinks while the number waits
      } else ink(c, shown, X + 350, y + 58, 38, MONOB, INK);
      if (typing && !done && Math.floor(t * 4) % 2 === 0) { c.fillStyle = INK; c.fillRect(X + 350 + lay(shown, MONOB, 38).width + 3, y + 24, 5, 42); }
    } else ink(c, x, X + 350, y + 58, 38, MONOB, INK);
    const val = isH && done ? '32.0000 mm' : v;
    const pop = isH && done ? 1 + 0.16 * decay(t, T.dlOk!, 0.09) : 1;                                                    // the red 32.0000 pops about its centre (it stays inside the dialog)
    c.save(); c.translate(X + 604 + 102, y + 58); c.scale(pop, pop); ink(c, val, -102, 0, 34, MONOB, isH && done ? RED : GRAPH); c.restore();
  });
  // the buttons: Cancel and OK (pressed at dlOk)
  const by = Y + H - 104, press = t > T.dlOk! - 0.05 && t < T.dlOk! + 0.14 ? 1 - Math.abs(t - T.dlOk! - 0.045) / 0.095 : 0;
  c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(X + 442, by, 170, 72); ink(c, 'Cancel', X + 477, by + 48, 34, MONOB, INK);
  const okS = 1 - 0.07 * clamp(press);
  c.save(); c.translate(X + 734, by + 36); c.scale(okS, okS); c.translate(-(X + 734), -(by + 36));
  plate(c, X + 654, by, 160, 72, { fill: YEL, line: INK, lw: 5, spot: INK, sx: 6 * (1 - press), sy: 7 * (1 - press) });
  ink(c, 'OK', X + 734, by + 49, 38, HEAVY, INK, { align: 'center' });
  c.restore();
  // the mouse: in from the right edge along an arc to the height field (it overshoots a little and settles), clicks it, rests (a small drift), then goes to OK
  const pA: [number, number] = [FW - 40, 640], pB: [number, number] = [X + 536, Y + 278 + 3 * 92 + 38], pC: [number, number] = [X + 734, by + 46];
  const k1 = prog(t, T.dlSettle!, T.dlRow! + 0.05, ease.linear), k2 = ease.inOutCubic(prog(t, T.dlType1! + 0.02, T.dlOk! - 0.06, ease.linear));
  const e1 = ease.outBack(k1, 1.1);
  let px = lerp(pA[0], pB[0], e1), py = lerp(pA[1], pB[1], e1) - 46 * Math.sin(Math.PI * k1);
  if (t > T.dlRow! + 0.12 && t <= T.dlType1! + 0.02) { px += 5 * Math.sin(t * 6); py += 3 * Math.cos(t * 5); }
  if (t > T.dlType1!) { px = lerp(pB[0], pC[0], k2); py = lerp(pB[1], pC[1], k2) - 22 * Math.sin(Math.PI * k2); }
  const pressRow = t >= T.dlRow! && t < T.dlRow! + 0.12 ? 1 : 0;
  // a ripple under the pointer at both clicks
  const ripple = (cx: number, cy: number, t0: number) => { const u = prog(t, t0, t0 + 0.3, ease.linear); if (u > 0 && u < 1) { c.save(); c.globalAlpha = 0.9 * (1 - u); c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.arc(cx, cy, 8 + 30 * ease.outCubic(u), 0, Math.PI * 2); c.stroke(); c.restore(); } };
  ripple(pB[0], pB[1], T.dlRow!); ripple(pC[0], pC[1], T.dlOk!);
  pointer(c, px, py, 1.15, BONE, INK, clamp(Math.max(press, pressRow)));
}

// ------------------------------------------------------------------ B6b: the rebuild: the ripple runs along the timeline, the part rises to 32 mm and every feature follows
export function drawRebuild(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t), te = e.t;
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  // the part turns slowly while it rises (-4 -> +5 degrees; on the un-snapped time, so the engine blurs it): the face order is valid inside +-12 degrees of the preset
  const b6 = CAMS[6]!;
  const cam = { ...b6, yaw: b6.yaw + (-4 + 9 * prog(te, T.rb0! - 0.3, T.rebuiltStamp! + 0.9, ease.linear)) * DEG };
  drawGround(c, cam, S, t, tm.E, b6.yaw);
  const rise = prog(t, T.rb0!, T.rbDone!, ease.inOutCubic);
  const st = assemble(1, lerp(C.H0, C.H1, rise));
  const rp = tm.ripple;
  const hl = (k: number) => pulseAt(t, rp[k]!, 0.2) * (t >= rp[k]! ? 1 : 0);
  st.hl = { wall: Math.max(hl(1), hl(3)), edges: hl(2), stand: Math.max(hl(4), hl(5)), ports: hl(6), end: hl(6), vents: hl(7), text: hl(8) };
  st.sweep = Math.max(sweepAt(t, T.rb0!, 0.55), sweepAt(t, T.rebuiltStamp!, 0.4));
  const pj = drawCase(c, cam, st, palFor(S));
  // before and after: the dashed rim is where the part used to end (24 mm), the dimension grows with the walls and says what one number added
  const dcol = S.dark ? YEL : INK, lw = Math.max(3, cam.s * 0.62);
  if (rise > 0.01) ghostRim(c, pj, C.H0, dcol, lw * 0.85, clamp(rise * 6));
  if (rise > 0.4) {
    dimLine(c, pj, [C.L / 2, -C.W / 2, C.H0], [C.L / 2, -C.W / 2, C.H0 + (C.H1 - C.H0) * rise], [16, 0, 0], dcol, lw, 1);
    if (rise > 0.92) { const m = pj.P(C.L / 2 + 16, -C.W / 2, (C.H0 + C.H1) / 2); dimTag(c, '+8 MM', m[0] - 92, m[1] + 24, S, 1); }
  }
  // the counter and its parameter
  const n = Math.round(lerp(24, 32, rise));
  const pun = 1 + 0.2 * decay(t, T.rbDone!, 0.1);
  ink(c, 'HEIGHT', 52, 238, 38, MONOB, S.soft, { track: 3 });
  const num = String(n), sz = 220, wnum = lay(num, HEAVYN, sz).width;
  drawStencilNum(c, num, 52 + 8, 440 + 8, sz, S.gridMaj, {});
  drawStencilNum(c, num, 52, 440, sz, numColRb(S), { s: pun });
  ink(c, 'MM', 52 + wnum + 20, 440, 62, HEAVY, S.ink, { track: 2 });
  // the strip: right under the part, the cause of everything that moves above it
  const lit = (k: number) => (t >= rp[k]! ? 1 : 0), fl = (k: number) => (t >= rp[k]! ? pulseAt(t, rp[k]!, 0.14) : 0);
  drawTiles(c, 990, S, { lit, flash: fl });
  stampBox(c, 'REBUILT', 646, 290, 106, RED, t, T.rebuiltStamp!, { rot: -0.08, fill: BONE, spot: INK });
}
const numColRb = (S: Scheme) => (S.dark ? YEL : INK);

// ------------------------------------------------------------------ B7: the catch, in the project's own words
export function drawCatch1(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  const X = 52, Y = 230, W = 848, H = 700;
  plate(c, X, Y, W, H, { fill: YEL, line: INK, lw: 6, spot: BONE, sx: 14, sy: 16 });
  hazard(c, X + 3, Y + H - 62, W - 6, 59, 34, YEL, INK, ratchet(t, 34, tm.P));
  hazard(c, X + 3, Y + 3, W - 6, 36, 34, YEL, INK, -ratchet(t, 34, tm.P));
  // the warning triangle
  c.save(); c.translate(X + W - 130, Y + 176); c.lineJoin = 'round'; c.fillStyle = INK; c.beginPath(); c.moveTo(0, -78); c.lineTo(84, 66); c.lineTo(-84, 66); c.closePath(); c.fill();
  c.fillStyle = YEL; c.beginPath(); c.moveTo(0, -48); c.lineTo(54, 48); c.lineTo(-54, 48); c.closePath(); c.fill();
  c.fillStyle = INK; c.fillRect(-7, -16, 14, 38); c.fillRect(-7, 30, 14, 14); c.restore();
  const sl = stampBox(c, 'THE CATCH', X + 270, Y + 112, 70, YEL, t, T.catchStamp!, { rot: -0.04, fill: INK, spot: null, lw: 4 });
  void sl;
  const a = clamp((t - T.docs!) / 0.1);
  ink(c, 'THE DOCS SAY:', X + 38, Y + 290, 40, MONOB, INK, { a, track: 2 });
  const l1 = 'SOLIDCRAFT', l2 = 'IS EARLY.';
  const size = Math.min(fitW(l1, HEAVY, 760, 190), 190);
  typedLine(c, l1, X + 38, Y + 440, size, HEAVY, INK, strikeTimes(l1, T.early0!, T.early0! + 0.15), t, { spot: null });
  typedLine(c, l2, X + 38, Y + 440 + size * 0.95, size, HEAVY, INK, strikeTimes(l2, T.early0! + 0.14, T.early1!), t, { spot: null });
}
export function drawCatch2(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  const X = 52, Y = 230, W = 848, H = 720;
  // the plate pulses (1.025x) on "rely" and on "them." and its bottom stripe ratchets twice per beat: the 14 words are typed by 27.9 s and the plate holds until 28.8 s
  const pz = 1 + 0.025 * (decay(t, T.rely!, 0.1) + decay(t, T.them!, 0.1));
  c.save(); c.translate(X + W / 2, Y + H / 2); c.scale(pz, pz); c.translate(-(X + W / 2), -(Y + H / 2));
  plate(c, X, Y, W, H, { fill: RED, line: INK, lw: 6, spot: INK, sx: 14, sy: 16 });
  hazard(c, X + 3, Y + H - 46, W - 6, 43, 30, RED, INK, ratchet(t, 30, tm.P / 2));
  const a = clamp((t - T.dis!) / 0.1);
  ink(c, 'ITS DISCLAIMER:', X + 38, Y + 90, 38, MONOB, BONE, { a, track: 2 });
  const rows1 = ['RESULTS ... CAN', 'BE WRONG.'], rows2 = ['A QUALIFIED PERSON', 'MUST CHECK THEM.'];
  const s1 = Math.min(104, fitW(rows1[0]!, HEAVY, 768)), s2 = Math.min(84, fitW(rows2[0]!, HEAVY, 768));
  rows1.forEach((r, i) => typedLine(c, r, X + 38, Y + 232 + i * (s1 + 10), s1, HEAVY, BONE, strikeTimes(r, T.wrong0! + i * 0.16, T.wrong1! - (1 - i) * 0.16), t, { spot: null }));
  rows2.forEach((r, i) => typedLine(c, r, X + 38, Y + 232 + 2 * (s1 + 10) + 70 + i * (s2 + 12), s2, HEAVY, INK, strikeTimes(r, T.qual0! + i * 0.28, T.qual0! + i * 0.28 + 0.27), t, { spot: null }));
  c.restore();
}

// ------------------------------------------------------------------ B8: the question, then the rewind (the part un-builds into the grid of frame 0)
export function drawCta(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  const cam = camHold(7, t, tm.E);
  drawGround(c, cam, S, t, tm.E, CAMS[7]!.yaw);
  // the rewind runs the build backwards (the height comes back to 24 first) into the empty grid; from E - 0.30 main.ts shows the pre-roll of the hook, so the loop is a seam
  const rw = t < T.rew0! ? 0 : prog(t, T.rew0!, T.rew1!, ease.inOutQuad);
  const st = assemble(1 - rw, lerp(C.H1, C.H0, prog(t, T.rew0!, T.rew0! + 0.4, ease.inOutQuad)));
  st.hl = {};
  st.sweep = Math.max(sweepAt(t, tm.cuts.find((x) => x.id === 'cta')!.tb + 0.26, 0.5), sweepAt(t, T.seriesB!, 0.5));      // a glint when the part arrives and another on EVERY DAY (30.81)
  // the answer drop (29.588): the part jumps and the question jumps with it
  const hit = t >= T.ctaHit! ? decay(t, T.ctaHit!, 0.09) : 0;
  // the last slab shrinks to nothing over 32.20-32.367 (inQuad), so that the part does not vanish in one frame at the loop seam; the pre-roll of the hook grows it again
  const sc = 1 - ease.inQuad(prog(t, T.shrink0!, T.rew1!, ease.linear));
  c.save();
  if (hit > 0.01) { c.translate(482, 830); c.scale(1 + 0.06 * hit, 1 + 0.06 * hit); c.translate(-482, -830); }
  if (sc < 1) { const s2 = Math.max(sc, 0.001); c.translate(cam.cx, cam.cy); c.scale(s2, s2); c.translate(-cam.cx, -cam.cy); }
  if (sc > 0.002) drawCase(c, cam, st, palFor(S));
  c.restore();
  const size = Math.min(fitW(ASK_ROWS[0]!, HEAVY, 828, 110), fitW(ASK_ROWS[1]!, HEAVY, 828, 110));
  const until = (row: number) => tm.askGone[row]!;
  [0, 1].forEach((r) => {
    const times = tm.ask[r]!;
    const gone = until(r), text = ASK_ROWS[r]!;
    // an erased letter simply stops being drawn from its `gone` instant (the last letter first)
    const live = times.map((tt, i) => (t >= gone[i]! ? 1e9 : tt));
    typedLine(c, text, 52, 306 + r * 128 - 9 * hit, size, HEAVY, r ? (S.dark ? YEL : INK) : S.ink, live, t, { spot: YEL === S.acc ? '#3B3B35' : null });
  });
  void capH; void rrPath; void TEAL; void MONOM; void sm; void BONE; void HEAVYN; void PANEL_H; void marker;
}
export type { CaseState };
