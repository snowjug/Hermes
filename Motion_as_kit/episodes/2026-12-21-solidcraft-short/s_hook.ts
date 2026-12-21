// The hook panel and the name plate of the SolidCraft Short.
import { FW, PANEL_H, INK, BONE, YEL, RED, HEAVY, HEAVYN, MONOB, MONOM, TEAL, clamp, ease, lerp, font, prog, bump, decay, snap30, type Ctx } from '@ep/look';
import { drawCase, C, type Cam } from '@ep/case3d';
import { typedLine, drawStencilNum, fitW, plate, hazard, marker, strikePts, ink, capH, lay, canvas, ctx2 } from '@ep/art';
import { type Env, CAMS, assemble, camHold, palFor, label, stampBox, sweepAt, drawGround } from '@ep/s_common';
import { HEAD_ROWS } from '@ep/tl';

const tsh = (id: string) => (id === 'ink' ? YEL : id === 'yellow' ? BONE : id === 'bone' ? YEL : INK);
const DEG = Math.PI / 180;

/** B1: typed headline, the part assembles on the grid, the counter rolls 24 -> 32 mm while the walls rise, it lands on "rebuilds" (the flood to yellow), REDRAW IT ALL is struck, NOT NEEDED */
export function drawHook(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T;
  const t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  const cam = camHold(7, t, tm.E);
  drawGround(c, cam, S, t, tm.E, CAMS[7]!.yaw);
  // ---- the part: in the loop pre-roll (t < 0) a slab grows out of the empty grid (scale 0 -> 1 about its centre) and frame 0 continues it; then it assembles (0.92 s) and rises with the counter
  const kf = prog(t, T.caseFwd0!, T.caseIn1!, ease.linear);
  const gr = t < 0 ? prog(t, T.caseVis0!, 0, ease.outCubic) : 1;
  const k = t < 0 ? gr * prog(0, T.caseFwd0!, T.caseIn1!, ease.linear) : kf;
  const rise = prog(t, T.cntRoll0!, T.land!, ease.inQuad);                 // an accelerando into the drop: the walls and the number arrive together on the impact
  const st = assemble(k, lerp(24, 32, rise));
  st.hl = { wall: 0.9 * bump(t, T.cntRoll0!, T.land! + 0.05, 0.12, 0.2) };
  st.sweep = Math.max(sweepAt(t, T.caseIn1!, 0.45), sweepAt(t, T.land!, 0.5));                // a glint when the part is finished and when the number lands
  st.shadow = ease.outCubic(prog(t, T.caseVis0!, T.caseVis0! + 0.3, ease.linear));
  c.save();
  if (gr < 1) { const g2 = Math.max(gr, 0.001); c.translate(cam.cx, cam.cy); c.scale(g2, g2); c.translate(-cam.cx, -cam.cy); }
  if (gr > 0.002) drawCase(c, cam, st, palFor(S));
  c.restore();
  // ---- the headline: typed from frame 0
  const size = Math.min(fitW(HEAD_ROWS[1]!, HEAVY, 828, 134), fitW(HEAD_ROWS[0]!, HEAVY, 828, 134));
  const col2 = S.dark ? YEL : INK;
  typedLine(c, HEAD_ROWS[0]!, 52, 292, size, HEAVY, S.ink, tm.head[0]!, t, { spot: tsh(S.id), track: 0, caret: t < T.row1! - 0.02 ? (S.dark ? YEL : INK) : null, caretSteady: true });
  typedLine(c, HEAD_ROWS[1]!, 52, 414, size, HEAVY, col2, tm.head[1]!, t, { spot: tsh(S.id), caret: t >= T.row1! - 0.02 ? (S.dark ? YEL : INK) : null, caretUntil: T.row1e! + 0.5 });
  // ---- the counter: 24 -> 32 mm. It pops in 0.22 s before the loop point (the pre-roll, t < 0) and is at rest on frame 0, so the wrap hands over without a jump
  if (t >= T.cnt0!) {
    const n = Math.round(lerp(24, 32, ease.inQuad(prog(t, T.cntRoll0!, T.land!, ease.linear))));
    const pun = 1 + 0.2 * decay(t, T.cnt0!, 0.05) + 0.22 * decay(t, T.land!, 0.1);
    ink(c, 'HEIGHT', 52, 470, 34, MONOB, S.soft, { track: 3 });
    const num = String(n), sz = 240, wnum = lay(num, HEAVYN, sz).width;
    drawStencilNum(c, num, 52 + 8, 674, sz, S.gridMaj, { s: 1 });                          // the offset shadow
    drawStencilNum(c, num, 52, 668, sz, S.dark ? YEL : INK, { s: pun, align: 'left' });
    ink(c, 'MM', 52 + wnum + 18, 548, 66, HEAVY, S.ink, { track: 2 });
  }
  // ---- REDRAW IT ALL: the tag slides in, is struck, NOT NEEDED slams
  if (t >= T.tag0!) {
    const sl = 1 - ease.outBack(prog(t, T.tag0!, T.tag0! + 0.28, ease.linear), 1.3);
    c.save(); c.translate(sl * 520, 0);
    const lb = label(c, ['REDRAW IT ALL'], 496, 506, 44, S, { fill: BONE });
    const p = prog(t, T.strike0!, T.strike1!, ease.linear);
    if (p > 0) marker(c, strikePts(482, 506 + lb.h * 0.5, 496 + lb.w + 14, 506 + lb.h * 0.5 + 2, 2, 5), p, RED, 13, { core: 'rgba(255,255,255,0.3)' });
    c.restore();
  }
  stampBox(c, 'NOT NEEDED', 650, 640, 72, RED, t, T.notNeeded!, { rot: -0.09, fill: BONE, spot: INK });
}

/** a layer for the ghosted turntable of the name plate (the case drawn on its own canvas, then composited at low alpha: its faces must not show through each other) */
let GHOST: { cv: HTMLCanvasElement; cx: Ctx } | null = null;
function ghostLayer() {
  if (!GHOST) { const cv = canvas(FW, PANEL_H); GHOST = { cv, cx: ctx2(cv) }; }
  return GHOST;
}

/** B2a: the name plate. It has been dropped by the cut; the words SOLID / CRAFT in stencil caps (SOLID is punched on the contact, CRAFT 0.18 s later), a ghost of the part turning behind them, the project's own tagline under them */
export function drawName(c: Ctx, e: Env) {
  const { tm, S } = e, T = tm.T, t = snap30(e.t);
  c.fillStyle = S.bg; c.fillRect(0, 0, FW, PANEL_H);
  // the part turns behind the wordmark: a turntable at 30 deg/s, 16 % alpha (the product is on screen from the first frame of the proof run)
  {
    const gl = ghostLayer();
    gl.cx.clearRect(0, 0, FW, PANEL_H);
    const gcam: Cam = { yaw: (20 + 30 * (t - 3.9)) * DEG, pitch: 36 * DEG, s: 6, cx: 476, cy: 700 };
    const gst = assemble(1, C.H0);
    gst.shadow = 0;
    drawCase(gl.cx, gcam, gst, palFor(S));
    c.save(); c.globalAlpha = 0.16; c.drawImage(gl.cv, 0, 0); c.restore();
  }
  // corner brackets and a hazard band: the plate of a machine
  hazard(c, 52, 214, 848, 40, 28, YEL, INK, t * 40);
  c.strokeStyle = BONE; c.lineWidth = 6;
  for (const [x, y, dx, dy] of [[52, 290, 1, 1], [900, 290, -1, 1], [52, 1010, 1, -1], [900, 1010, -1, -1]] as [number, number, number, number][]) {
    c.beginPath(); c.moveTo(x, y + dy * 70); c.lineTo(x, y); c.lineTo(x + dx * 70, y); c.stroke();
  }
  const size = Math.min(fitW('SOLID', HEAVY, 800, 300), fitW('CRAFT', HEAVY, 800, 300)), ch = capH(HEAVY, size);
  const word = (txt: string, y: number, t0: number, col: string) => {
    const pun = 1 + 0.07 * decay(t, t0, 0.09), cy = y - ch / 2;
    c.save(); c.translate(476, cy); c.scale(pun, pun); c.translate(-476, -cy);
    ink(c, txt, 76 + 12, y + 13, size, HEAVY, '#3B3B35');
    ink(c, txt, 76, y, size, HEAVY, col);
    c.restore();
  };
  word('SOLID', 470, T.nameStamp!, BONE);
  word('CRAFT', 700, T.nameCraft!, YEL);
  const a = prog(t, T.nameStamp! + 0.04, T.nameStamp! + 0.2, ease.linear);
  const l1 = 'OPEN-SOURCE', l2 = 'PARAMETRIC 3D CAD';                       // the README's own tagline, word for word (F1): "Open-source parametric 3D CAD for Windows, macOS, Linux and the web."
  const times1 = l1.split('').map((_, i) => T.nameStamp! + 0.05 + i * 0.012), times2 = l2.split('').map((_, i) => T.nameStamp! + 0.13 + i * 0.012);
  if (a > 0) {
    typedLine(c, l1, 76, 800, 54, HEAVY, BONE, times1, t, {});
    typedLine(c, l2, 76, 870, 54, HEAVY, BONE, times2, t, {});
  }
  void INK; void RED; void HEAVYN; void MONOB; void MONOM; void TEAL; void clamp; void font; void plate; void PANEL_H; void capH;
}
