// The proof panel (the project's GitHub page recreated from shapes and text only) and the work-order ticket of the SolidCraft Short.
import { FW, PANEL_H, INK, BONE, YEL, RED, GRAPH, ASH, HEAVY, HEAVYN, MONOB, MONOM, MONO, font, clamp, ease, prog, decay, snap30, hash, type Ctx } from '@ep/look';
import { plate, hazard, marker, ringPts, ink, typedLine, strikeTimes, lay, capH, drawStencilNum } from '@ep/art';
import { drawCase, C, type Cam } from '@ep/case3d';
import { type Env, assemble, palFor, ratchet, stampBox, label, sweepAt } from '@ep/s_common';
import { pointer } from '@kit/_ui';

const CARD = '#FBFAF5', GH_GREEN = '#67AC09', GH_GREY = '#555555';

/** a five-point star centred at (x, y) */
function star(c: Ctx, x: number, y: number, r: number, col: string) {
  c.save(); c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  c.closePath(); c.fill(); c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 5; c.stroke(); c.restore();
}

/** B2b: the project's GitHub page as its README shows it (21 Dec 2026): the name, the tagline ("and the web." highlighted as the voice says "runs in your browser"), the licence badge */
export function drawGithub(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  // faint ruled lines of the page behind the card
  c.strokeStyle = S.grid; c.lineWidth = 2;
  for (let y = 200; y < PANEL_H - 40; y += 56) { c.beginPath(); c.moveTo(0, y); c.lineTo(FW, y); c.stroke(); }
  const X = 52, Y = 214, W = 848, H = 800;
  plate(c, X, Y, W, H, { fill: CARD, line: INK, lw: 6, spot: INK, sx: 14, sy: 16 });
  // the repository header, typed: a book glyph, owner / name
  c.fillStyle = INK; c.fillRect(X + 34, Y + 48, 50, 56);
  c.fillStyle = CARD; c.fillRect(X + 45, Y + 59, 28, 7); c.fillRect(X + 45, Y + 75, 28, 7);
  const repo = 'tangency-labs / solidcraft';
  typedLine(c, repo, X + 106, Y + 98, 44, MONOB, INK, strikeTimes(repo, T.ghType0!, T.ghType0! + 0.5), t, { caret: INK, caretUntil: T.ghType0! + 0.9 });
  c.fillStyle = INK; c.fillRect(X + 34, Y + 134, W - 68, 5);
  // the tagline of the README (exact)
  const a1 = prog(t, T.ghType0! + 0.35, T.ghType0! + 0.55, ease.linear);
  ink(c, 'Open-source parametric 3D CAD for', X + 36, Y + 212, 37, MONO, GRAPH, { a: a1 });
  // the highlighter sweeps "and the web." (a hazard-yellow bar behind the words, left to right) while the voice says "runs in your browser"
  const tx = X + 36, ty = Y + 262, wPre = lay('Windows, macOS, Linux ', MONO, 37).width, wWeb = lay('and the web.', MONO, 37).width;
  const hp = ease.inOutQuad(prog(t, T.webHl0!, T.webHl1!, ease.linear));
  if (hp > 0) {
    const hx = tx + wPre - 12, hw = (wWeb + 24) * hp, hy = ty - 32, hh = 44;
    c.fillStyle = YEL; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + hw, hy - 2); c.lineTo(hx + hw + 5, hy + hh); c.lineTo(hx - 4, hy + hh + 2); c.closePath(); c.fill();
  }
  ink(c, 'Windows, macOS, Linux and the web.', tx, ty, 37, MONO, GRAPH, { a: a1 });
  // a click opens the highlight (a ripple on the words) and the pointer drags along the leading edge of the bar, as if the words were selected; it leaves after the sweep
  {
    const cx0 = tx + wPre + 8, cy0 = ty - 10, lead = tx + wPre - 12 + (wWeb + 24) * hp;
    const ru = prog(t, T.webHl0!, T.webHl0! + 0.25, ease.linear);
    if (ru > 0 && ru < 1) { c.save(); c.globalAlpha = 0.9 * (1 - ru); c.strokeStyle = RED; c.lineWidth = 5; c.beginPath(); c.arc(cx0, cy0, 6 + 30 * ease.outCubic(ru), 0, Math.PI * 2); c.stroke(); c.restore(); }
    const pin = prog(t, T.webHl0! - 0.12, T.webHl0!, ease.outCubic), pout = 1 - prog(t, T.webHl1! + 0.2, T.webHl1! + 0.4, ease.linear);
    if (pin > 0 && pout > 0) {
      c.save(); c.globalAlpha = pin * pout;
      pointer(c, (hp > 0 ? lead : cx0) + (1 - pin) * 46, cy0 + 8 + (1 - pin) * 34, 0.8, INK, BONE, ru > 0 && ru < 0.5 ? 1 : 0);
      c.restore();
    }
  }
  // the licence badge of the README: grey "licence", green "MIT OR Apache-2.0". It slams in on "open" (from 1.12x, an outBack settle in 0.22 s) and a glint crosses it on "browser,"
  const by = Y + 350, bh = 124, lw1 = 232, lw2 = 534, bx = X + 34, bw = lw1 + lw2;
  const bk = prog(t, T.badge0!, T.badge0! + 0.22, ease.linear);
  if (bk > 0) {
    const sc = 1.12 - 0.12 * ease.outBack(bk, 1.5);
    c.save(); c.globalAlpha = clamp(bk * 7); c.translate(bx + bw / 2, by + bh / 2); c.scale(sc, sc); c.translate(-(bx + bw / 2), -(by + bh / 2));
    c.fillStyle = GH_GREY; c.fillRect(bx, by, lw1, bh); c.fillStyle = GH_GREEN; c.fillRect(bx + lw1, by, lw2, bh);
    c.strokeStyle = INK; c.lineWidth = 6; c.strokeRect(bx, by, bw, bh);
    c.font = font(MONOB, 47); c.textBaseline = 'alphabetic'; c.fillStyle = '#FFFFFF'; c.textAlign = 'left';
    c.fillText('licence', X + 52, by + 80); c.fillText('MIT OR Apache-2.0', bx + lw1 + 20, by + 80);
    c.restore();
  }
  const gk = prog(t, T.glint0!, T.glint0! + 0.42, ease.linear);
  if (gk > 0 && gk < 1) {
    c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip();
    const gx = bx - 60 + (bw + 120) * ease.inOutQuad(gk);
    c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.42;
    c.beginPath(); c.moveTo(gx, by); c.lineTo(gx + 35, by); c.lineTo(gx - 1, by + bh); c.lineTo(gx - 36, by + bh); c.closePath(); c.fill();
    c.restore();
  }
  // the two licence files in the repository root
  const a2 = prog(t, T.ghType0! + 0.6, T.ghType0! + 0.85, ease.linear);
  c.save(); c.globalAlpha = a2;
  ['LICENSE-MIT', 'LICENSE-APACHE'].forEach((s, i) => {
    const fx = X + 36 + i * 344, fy = Y + 560;
    c.fillStyle = BONE; c.fillRect(fx, fy, 322, 72); c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(fx, fy, 322, 72);
    c.fillStyle = INK; c.fillRect(fx + 16, fy + 16, 26, 40);
    ink(c, s, fx + 58, fy + 47, 28, MONOB, INK);
  });
  c.restore();
  ink(c, 'NOT AFFILIATED WITH THE PROJECT', X + 36, Y + H - 40, 34, MONOB, GRAPH, { track: 1 });
}

/** B2c: the stars: a star and the count rolling up to 22.4K (22,403 on GitHub, 21 Dec 2026, 09:03 UTC), ringed */
export function drawStars(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  c.strokeStyle = S.grid; c.lineWidth = 2;
  for (let x = 0; x < FW; x += 60) { c.beginPath(); c.moveTo(x, 190); c.lineTo(x, PANEL_H - 40); c.stroke(); }
  const rs = ease.outCubic(prog(t, T.starRoll0!, T.starRoll1!, ease.linear));
  const pun = 1 + 0.12 * decay(t, T.starRoll1!, 0.09);
  const pop = ease.outBack(prog(t, T.starsSettle! - 0.1, T.starsSettle! + 0.2, ease.linear), 1.6);
  // the product on the proof stretch: the case builds, small, in the lower right, as the count rolls up (a glint when it is done)
  const camS: Cam = { yaw: (40 * Math.PI) / 180, pitch: (36 * Math.PI) / 180, s: 2.9, cx: 728, cy: 880 };
  const stc = assemble(rs, C.H0);
  stc.shadow = ease.outCubic(clamp(rs * 5));
  stc.sweep = sweepAt(t, T.starRoll1! - 0.05, 0.45);
  drawCase(c, camS, stc, { ...palFor(S), sx: 9, sy: 11 });
  // the star, big, with a hard shadow
  c.save(); c.translate(168, 560); c.scale(pop, pop);
  c.fillStyle = INK; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? 46 : 108; c.lineTo(Math.cos(a) * rad + 12, Math.sin(a) * rad + 14); }
  c.closePath(); c.fill();
  star(c, 0, 0, 108, BONE);
  c.restore();
  // the count (fitted between the star and x 840, so that its 1.12 punch and the ring stay inside the safe edge x 900)
  const num = `${(22.4 * rs).toFixed(1)}K`;
  const x0 = 304, wFull = lay('22.4K', HEAVYN, 100).width / 100, sz = Math.min(300, (840 - x0) / wFull), base = 560 + capH(HEAVYN, sz) / 2;
  c.save(); c.translate(x0, base); c.scale(pun, pun); c.translate(-x0, -base);
  drawStencilNum(c, num, x0 + 9, base + 9, sz, S.gridMaj, {});
  drawStencilNum(c, num, x0, base, sz, INK, {});
  c.restore();
  const a = prog(t, T.starsSettle! + 0.05, T.starsSettle! + 0.25, ease.linear);
  ink(c, 'STARS ON GITHUB', 56, 840, 60, HEAVY, INK, { a });
  ink(c, 'AS OF 21 DEC 2026', 56, 916, 42, MONOB, GRAPH, { a: prog(t, T.starsDate!, T.starsDate! + 0.2, ease.linear), track: 3 });
  marker(c, ringPts(570, 562, 296, 140, 7, -2.6), prog(t, T.starRing0!, T.starRing1!, ease.inOutQuad), RED, 14);
}


/** B3: the work-order ticket: what the project's own demo builds */
export function drawTicket(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  c.strokeStyle = S.grid; c.lineWidth = 2;
  for (let x = 0; x < FW; x += 60) { c.beginPath(); c.moveTo(x, 190); c.lineTo(x, PANEL_H - 40); c.stroke(); }
  const X = 52, Y = 232, W = 848, H = 700, rot = -0.018;
  c.save(); c.translate(X + W / 2, Y + H / 2); c.rotate(rot); c.translate(-(X + W / 2), -(Y + H / 2));
  plate(c, X, Y, W, H, { fill: BONE, line: INK, lw: 6, spot: INK, sx: 14, sy: 16 });
  hazard(c, X + 3, Y + 3, W - 6, 84, 36, YEL, INK, ratchet(t, 36, tm.P));
  label(c, ['WORK ORDER'], X + 30, Y + 18, 44, S, { fill: BONE });
  const t0 = T.tkSettle!;
  const rows = ['RASPBERRY', 'PI 4 CASE'];
  rows.forEach((r, i) => typedLine(c, r, X + 34, Y + 250 + i * 140, Math.min(150, 790 / (lay(r, HEAVY, 100).width / 100)), HEAVY, INK, strikeTimes(r, t0 + 0.02 + i * 0.18, t0 + 0.2 + i * 0.18), t, {}));
  const spec = 'PETG  \u00B7  95 \u00D7 66 \u00D7 24 MM';
  typedLine(c, spec, X + 36, Y + 470, 42, MONOB, GRAPH, strikeTimes(spec, t0 + 0.3, t0 + 0.62), t, {});
  c.fillStyle = INK; c.fillRect(X + 36, Y + 500, W - 72, 5);
  ink(c, 'SOURCE', X + 36, Y + 556, 30, MONOB, GRAPH, { track: 3 });
  stampBox(c, "THE PROJECT'S OWN DEMO", X + W / 2 - 4, Y + 610, 48, RED, t, T.tkStamp!, { rot: -0.05, fill: BONE, spot: INK });
  c.restore();
  void GRAPH; void HEAVYN; void MONOM; void capH; void hash; void drawStencilNum; void clamp; void PANEL_H; void FW;
}
