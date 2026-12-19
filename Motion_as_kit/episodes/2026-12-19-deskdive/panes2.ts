// Panes that show the demo's screen, built on dd_ui's faithful parts through ddscreen.ts (the other panes are in panes.ts).
import { F, font } from '@engine/type';
import { noise1 } from '@engine/util';
import { pointer, cross, punch } from '@kit/_ui';
import {
  glass, panel, chip, srcLines,
  ASH, BONE, SIG, EMBER, AMBER, MONO, MONOM, MONOB, DISPW,
  clamp, ease, lerp, TAU, pr, ob, rr, lab, txt, rgb, mix,
} from '@ep/sonar';
import * as D from '@ep/ddui';
import * as S from '@ep/ddscreen';
import { tabular, ring, type Host } from '@ep/panes';

type C = CanvasRenderingContext2D;
const SRC_HOOK = "ILLUSTRATION · RECREATED FROM THE README DEMO (GITHUB.COM/LYMVISTA/DESKDIVE) · THE DRAWING IS OURS";
const KEEP = '#E04A2A';
const lerp2 = (a: [number, number], b: [number, number], k: number): [number, number] => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
/** a path through [p, x, y] waypoints (p = progress 0..1), eased between them: the agent's cursor in U */
function trail(p: number, pts: [number, number, number][]): [number, number] {
  if (p <= pts[0]![0]) return [pts[0]![1], pts[0]![2]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!;
    if (p <= b[0]) return lerp2([a[1], a[2]], [b[1], b[2]], ease.inOutCubic(clamp((p - a[0]) / Math.max(1e-6, b[0] - a[0]))));
  }
  const l = pts[pts.length - 1]!; return [l[1], l[2]];
}
/** the cursor's waypoints while the diagram is drawn on (p = how much of it exists) */
function drawTrail() {
  const L = S.layout().lay, b = L.boxes, [bx, by] = S.center(b.build), [tx, ty] = S.center(b.test), [sx, sy] = S.center(b.ship);
  const h0 = L.at(298, 106), h1 = L.at(452, 108);
  return [
    [0, S.PILL_X, 56], [0.03, h0.x, h0.y], [0.19, h1.x, h1.y], [0.3, b.build.x + 4, b.build.y - 6],
    [0.45, b.build.x + b.build.w, b.build.y + b.build.h], [0.57, bx + b.build.w / 2 + 18, by], [0.6, b.test.x + 4, b.test.y - 6],
    [0.7, b.test.x + b.test.w, b.test.y + b.test.h], [0.82, tx + b.test.w / 2 + 18, ty], [0.85, b.ship.x + 4, b.ship.y - 6],
    [0.93, b.ship.x + b.ship.w, b.ship.y + b.ship.h], [1, sx + 20, sy + 24],
  ] as [number, number, number][];
}

// ------------------------------------------------------------------ 0  the hook: the demo draws by itself, then a 17 MB file card
export function paneHook(P: Host, c: C, t: number) {
  glass(c, { src: SRC_HOOK, late: true });
  const e = ease.inOutCubic(pr(t, P.s('free', -0.45), P.s('free', 0.2), ease.linear));
  const sw = lerp(1400, 1010, e), sx = lerp(260, 100, e), sy = lerp(70, 215, e), k = sw / S.SW;
  const d0 = -0.45, d1 = 4.5, p = clamp((t - d0) / (d1 - d0)), wp = drawTrail();
  const cur = trail(p, wp);
  const press = [0.45, 0.7, 0.93].some((q) => p > q && p < q + 0.035) ? 1 : 0;
  const ph = S.screen(c, sx, sy, sw, {
    t, draw: p, cursor: cur, cursorScale: 2.4, press,
    pill: { state: 'running', s: 1.25 },
    rings: p > 0.96 ? [[S.boxes().ship, pr(t, d1 - 0.15, d1 + 0.1, ease.linear), clamp((t - d1 - 0.1) / 0.6)]] : [],
  });
  void ph;
  // a short fading trail behind the agent's cursor: it is the subject of the hook
  c.save(); c.lineCap = 'round';
  for (let j = 1; j <= 10; j++) {
    const a = trail(clamp((t - (j - 1) * 0.04 - d0) / (d1 - d0)), wp), b = trail(clamp((t - j * 0.04 - d0) / (d1 - d0)), wp);
    c.strokeStyle = rgb(SIG, 0.65 * (1 - j / 11)); c.lineWidth = 10 * (1 - j / 12);
    c.beginPath(); c.moveTo(sx + a[0] * k, sy + a[1] * k); c.lineTo(sx + b[0] * k, sy + b[1] * k); c.stroke();
  }
  c.restore();
  srcLines(c, SRC_HOOK, true);
  for (const q of [0.45, 0.7, 0.93]) { const [bx, by] = trail(q, wp); ring(c, t, d0 + (d1 - d0) * q, sx + bx * k, sy + by * k, 120); }
  // the file card
  const a0 = P.s('app', -0.25), kk = ob(pr(t, a0, a0 + 0.5, ease.linear));
  const away = 1 - 0.72 * pr(t, P.s('ai', -0.25), P.s('ai', 0.15), ease.inOutCubic);
  if (kk <= 0) return;
  const x = 1150 + (1 - kk) * 190, y = 232, w = 670, h = 580;
  c.save(); c.globalAlpha *= clamp(kk * 1.6) * away;
  panel(c, x, y, w, h, { glow: rgb(SIG, 0.5), line: rgb(SIG, 0.9), r: 22, fill: 'rgba(4,18,26,0.94)' });
  c.fillStyle = rgb(SIG, 0.9); c.beginPath(); c.moveTo(x + 36, y + 34); c.lineTo(x + 58, y + 34); c.lineTo(x + 70, y + 46); c.lineTo(x + 70, y + 76); c.lineTo(x + 36, y + 76); c.closePath(); c.fill();
  c.fillStyle = 'rgba(4,18,26,0.94)'; c.beginPath(); c.moveTo(x + 58, y + 34); c.lineTo(x + 58, y + 46); c.lineTo(x + 70, y + 46); c.closePath(); c.fill();
  lab(c, 'deskdive', x + 90, y + 64, 32, MONOB, BONE, { sp: 1 });
  lab(c, 'v0.3.0', x + w - 34, y + 64, 24, MONO, rgb(ASH, 1), { align: 'right', sp: 2 });
  c.strokeStyle = rgb(ASH, 0.35); c.lineWidth = 2; c.beginPath(); c.moveTo(x + 30, y + 100); c.lineTo(x + w - 30, y + 100); c.stroke();
  // the number rolls up and lands with a punch on "17"
  const t17 = P.s('n17'), n = Math.round(17 * ease.outCubic(pr(t, t17 - 0.55, t17 + 0.25, ease.linear)));
  const pu = punch(t, t17 + 0.22, 0.16, 0.1);
  c.save(); c.translate(x + 44, y + 320); c.scale(pu, pu);
  c.shadowColor = SIG; c.shadowBlur = 46 * (pu - 0.85);
  const ghost = t < t17 - 0.55;
  const wd = tabular(c, ghost ? '17' : String(n).padStart(2, '0'), 0, 0, 226, DISPW, ghost ? rgb(BONE, 0.1) : n >= 17 ? BONE : rgb(BONE, 0.7));
  c.font = font(DISPW, 84); c.fillStyle = ghost ? rgb(SIG, 0.1) : SIG; c.textAlign = 'left'; c.fillText('MB', wd + 12, 0);
  c.restore();
  const chipK = (t0: number) => ob(pr(t, t0, t0 + 0.35, ease.linear));
  const kf = chipK(P.s('free', -0.05)), ko = chipK(P.s('free', 0.5));
  chip(c, 'FREE', x + 120, y + 408, { size: 30, line: rgb(SIG, 0.9), col: SIG, fill: 'rgba(3,9,15,0.7)', a: clamp(kf), s: 0.85 + 0.15 * clamp(kf) });
  chip(c, 'OPEN SOURCE', x + 376, y + 408, { size: 30, line: rgb(EMBER, 0.9), col: EMBER, fill: 'rgba(3,9,15,0.7)', a: clamp(ko), s: 0.85 + 0.15 * clamp(ko) });
  const kn = pr(t, t17 + 0.4, t17 + 0.9);
  c.globalAlpha *= kn;
  ['V0.3.0 LINUX x86_64 RELEASE BINARY', '17,913,624 BYTES = 17.1 MiB (README)', 'NO ELECTRON · NO CHROMIUM'].forEach((s, i) => lab(c, s, x + 34, y + 474 + i * 36, 24, MONO, rgb(i === 2 ? EMBER : BONE, 0.9), { sp: 1.4 }));
  c.restore();
}

// ------------------------------------------------------------------ 1  your desktop: the request goes into the pill, the model decides, the cursor clicks
/** cover the pill's input with our own text: a voice meter or the typed request */
function inputText(c: C, ph: D.PillHit, o: { voice?: number; typed?: string; caret?: boolean; t: number }) {
  const r = ph.rects.input;
  if (!r) return;
  c.save(); c.fillStyle = D.FIELD; rr(c, r.x, r.y, r.w, r.h, r.h * 0.3); c.fill();
  c.beginPath(); c.rect(r.x + 4, r.y, r.w - 8, r.h); c.clip();
  if (o.voice !== undefined) {
    const n = 15, bw = r.h * 0.22, gap = (r.w - 2 * r.h * 0.5 - n * bw) / (n - 1);
    for (let i = 0; i < n; i++) {
      const hgt = r.h * (0.18 + 0.62 * o.voice * Math.abs(noise1(i * 1.9 + o.t * 6.5, 5)));
      c.fillStyle = D.GREEN; rr(c, r.x + r.h * 0.5 + i * (bw + gap), r.y + r.h / 2 - hgt / 2, bw, hgt, bw / 2); c.fill();
    }
  } else if (o.typed !== undefined) {
    const fs = r.h * 0.5; c.font = font(F.archivo(100, 500), fs);
    const tw = c.measureText(o.typed).width, off = Math.min(0, r.w - r.h * 0.9 - tw);
    c.fillStyle = '#ECEAE6'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(o.typed, r.x + r.h * 0.45 + off, r.y + r.h * 0.68);
    if (o.caret) { c.fillStyle = '#ECEAE6'; c.fillRect(r.x + r.h * 0.5 + off + tw + 2, r.y + r.h * 0.2, Math.max(1.5, r.h * 0.06), r.h * 0.6); }
  }
  c.restore();
}

export function paneDesktop(P: Host, c: C, t: number) {
  glass(c, { src: ["ILLUSTRATION · RECREATED FROM THE PROJECT'S README DEMO (CHROME + EXCALIDRAW)", 'THE REQUEST TEXT IS OURS'] });
  const sw = 1040, sy = 200, k = sw / S.SW;
  const z0 = P.s('voice', -0.3), z1 = P.s('click', 0.95);
  const zk = ease.inOutCubic(clamp((t - z0) / 0.55)) * (1 - ease.inOutCubic(clamp((t - z1) / 0.6)));
  const sx = (1920 - sw) / 2 - 150 * zk;
  const tSel = P.s('click', 0.0), tGo = P.s('decides', -0.1);
  const ship = S.boxes().ship, shipC = S.center(ship);
  const cur = lerp2([ship.x + ship.w + 60, ship.y + ship.h + 70], [shipC[0] + 8, shipC[1] + 10], ease.inOutCubic(clamp((t - tGo) / (tSel - tGo - 0.02))));
  S.screen(c, sx, sy, sw, {
    t: 99, draw: 1, pill: null, dim: 0.5 * zk, select: t > tSel ? 'ship' : null,
    cursor: cur, cursorScale: 1.7, press: t > tSel && t < tSel + 0.16 ? 1 : 0,
    rings: [[ship, pr(t, tSel - 0.35, tSel - 0.05, ease.linear) * (t > tSel + 0.5 ? 0 : 1), clamp((t - tSel) / 0.6)]],
  });
  ring(c, t, tSel, sx + shipC[0] * k, sy + shipC[1] * k, 150);
  // the pill grows into a callout while the request is made
  const ps = k * (1 + 1.0 * zk), cxp = sx + S.PILL_X * k, top = sy + S.PILL_Y * k + 60 * zk;
  const tText = P.s('text'), tVoice = P.s('voice');
  const typed = 'click the Ship box', nT = clamp((t - (tText + 0.02)) / 0.8);
  const speaking = t > tVoice - 0.2 && t < tText - 0.02;
  const ph = D.drawPill(c, cxp, top, { t, state: speaking || t >= tText ? 'running' : 'ready', s: ps, a: pr(t, 0, 0.3, ease.linear) });
  inputText(c, ph, {
    t, voice: speaking ? 0.55 + 0.45 * Math.abs(noise1(t * 7, 3)) : undefined,
    typed: t >= tText ? typed.slice(0, Math.ceil(typed.length * nT)) : undefined, caret: t >= tText && Math.floor(t * 3) % 2 === 0,
  });
  // the model plugs in at the right of the pill
  const m0 = P.s('model', -0.2), mk = ob(pr(t, m0, m0 + 0.5, ease.linear)), px = ph.x + ph.w + 30, py = ph.cy;
  if (zk > 0.3) {
    c.save(); c.globalAlpha *= clamp(zk * 1.2);
    c.setLineDash([10, 9]); c.strokeStyle = rgb(SIG, 0.6); c.lineWidth = 3; rr(c, px + 70, py - 36, 250, 72, 36); c.stroke(); c.setLineDash([]);
    c.restore();
  }
  if (mk > 0) {
    // once the chip has popped the plug stays alive: the chip bobs, pulses run along the wire, the reply is three dots
    const live = clamp((t - (m0 + 0.55)) / 0.3), bob = 5 * Math.sin((t - m0) * TAU * 1.6) * live;
    const cxm = px + 70 + 125 + (1 - mk) * 160;
    c.save(); c.globalAlpha *= clamp(mk * 1.4);
    c.strokeStyle = rgb(SIG, 0.9); c.lineWidth = 4; c.shadowColor = SIG; c.shadowBlur = 14; c.beginPath(); c.moveTo(px, py); c.lineTo(px + 70, py); c.stroke(); c.shadowBlur = 0;
    chip(c, 'ANY MODEL', cxm, py + bob, { size: 30, line: rgb(SIG, 0.95), col: BONE, fill: 'rgba(3,9,15,0.85)', s: 0.9 + 0.1 * clamp(mk) });
    if (live > 0) {
      for (let j = 0; j < 2; j++) {
        const ph = ((t - m0) / 0.45 + j * 0.5) % 1;
        c.strokeStyle = rgb(SIG, 1.0 * (1 - ph) * live); c.lineWidth = 4; c.beginPath(); c.arc(px + 70 * ph, py, 8 + 24 * ph, 0, TAU); c.stroke();
      }
    }
    c.restore();
    const kp = (t - (tGo + 0.1)) / 0.6;
    for (let j = 0; j < 3; j++) {
      const kj = kp - j * 0.2;
      if (kj > 0 && kj < 1) { c.fillStyle = SIG; c.shadowColor = SIG; c.shadowBlur = 20; c.beginPath(); c.arc(lerp(px + 70, px, kj), py, 9 - 2 * j, 0, TAU); c.fill(); c.shadowBlur = 0; }
    }
    // the label sits on a plate like the chip's: its left half is over the cream screen
    c.save(); c.globalAlpha *= clamp(mk); c.fillStyle = 'rgba(3,9,15,0.85)'; rr(c, px + 70 + 125 - 182, py + 70 - 27, 364, 38, 10); c.fill(); c.restore();
    lab(c, 'THE MODEL YOU PLUG IN', px + 70 + 125, py + 70, 24, MONOM, rgb(BONE, 0.88 * clamp(mk)), { align: 'center', sp: 1.6 });
  }
}

// ------------------------------------------------------------------ 2  capture: the screen is grabbed (the HUD is not in the picture); 5.74 ms against one 60 Hz frame
export function paneCapture(P: Host, c: C, t: number) {
  glass(c, { src: ["ILLUSTRATION · RECREATED SCREEN · NUMBER = PROJECT'S OWN BENCHMARK, LIVE 1080p, n = 20, p95 8.71 ms", 'MIT-SHM · TOP-END PC (i9-14900KF + RTX 4090) · 60 Hz COMPARISON = OUR ARITHMETIC: 1000 / 60 = 16.7 ms'] });
  const sw = 820, sx = 112, sy = 296, k = sw / S.SW, sh = S.SH * k;
  S.screen(c, sx, sy, sw, { t: 99, draw: 1, pill: null });
  // the HUD is left out of its own captures: a dashed ghost where it was
  const pb = D.pillRects('running', S.PILL_X, S.PILL_Y, 1).box, gx = sx + pb.x * k, gy = sy + pb.y * k, gw = pb.w * k, gh = pb.h * k;
  c.save(); c.fillStyle = 'rgba(231,226,214,0.96)'; rr(c, gx - 4, gy - 4, gw + 8, gh + 8, gh / 2 + 4); c.fill();
  c.setLineDash([8, 7]); c.strokeStyle = rgb('#16323C', 0.85); c.lineWidth = 2.5; rr(c, gx, gy, gw, gh, gh * 0.4); c.stroke(); c.setLineDash([]);
  lab(c, 'HUD', gx + gw / 2, gy + gh / 2 + 8, 24, MONOB, rgb('#16323C', 1), { align: 'center', sp: 4 });
  c.restore();
  lab(c, 'THE HUD IS LEFT OUT OF ITS OWN CAPTURES (README)', sx, sy + sh + 34, 24, MONOM, rgb(EMBER, 0.9), { sp: 1.6 });
  // viewfinder brackets and the scan
  const t0 = P.s('capture', 0.15);
  const arr = ob(pr(t, t0 - 0.25, t0 + 0.2, ease.linear));
  c.save(); c.strokeStyle = SIG; c.lineWidth = 5; c.shadowColor = SIG; c.shadowBlur = 22; c.globalAlpha *= clamp(arr);
  const bk = 38, o = 16 * (1 - clamp(arr));
  for (const [x, y, ax, ay] of [[sx - 14 - o, sy - 14 - o, 1, 1], [sx + sw + 14 + o, sy - 14 - o, -1, 1], [sx - 14 - o, sy + sh + 14 + o, 1, -1], [sx + sw + 14 + o, sy + sh + 14 + o, -1, -1]] as const) {
    c.beginPath(); c.moveTo(x + ax * bk, y); c.lineTo(x, y); c.lineTo(x, y + ay * bk); c.stroke();
  }
  const cyc = ((t - t0) % 1.15 + 1.15) % 1.15, scan = t >= t0 && t < P.s('milliseconds', 1.2) ? clamp(cyc / 0.4) : 0;
  if (scan > 0 && scan < 1) { c.fillStyle = rgb(SIG, 0.95); c.fillRect(sx, sy + sh * scan - 2, sw, 4); c.fillStyle = rgb(SIG, 0.14); c.fillRect(sx, sy, sw, sh * scan); }
  c.restore();
  // the number
  const x0 = 1000, tTakes = P.s('takes'), tMs = P.s('milliseconds');
  const v = 5.74 * ease.outCubic(clamp((t - tTakes) / (tMs - tTakes + 0.05)));
  const pu = t > tMs + 0.05 ? punch(t, tMs + 0.05, 0.08, 0.12) : 1, pu2 = punch(t, P.s('remember'), 0.1, 0.14) * punch(t, P.s('number'), 0.1, 0.14);
  c.save(); c.translate(x0, 540); c.scale(pu * pu2, pu * pu2);
  c.shadowColor = SIG; c.shadowBlur = 34 * (t >= tTakes ? 1 : 0.2);
  const w = tabular(c, t < tTakes - 0.05 ? '-.--' : v.toFixed(2), 0, 0, 208, DISPW, t >= tTakes - 0.05 ? BONE : rgb(BONE, 0.38));
  c.shadowBlur = 0; c.font = font(DISPW, 76); c.fillStyle = SIG; c.fillText('ms', w + 16, 0);
  c.restore();
  lab(c, 'TO CAPTURE A 1080p FRAME · MEDIAN', x0 + 4, 598, 28, MONOB, rgb(BONE, 0.9), { sp: 3 });
  const bx = x0 + 4, by = 700, bw = 780, ka = pr(t, P.s('under', -0.1), P.s('under', 0.4), ease.linear);
  c.fillStyle = rgb('#17414F', 0.9); rr(c, bx, by, bw, 34, 17); c.fill();
  c.strokeStyle = rgb(ASH, 0.8); c.lineWidth = 2; rr(c, bx, by, bw, 34, 17); c.stroke();
  const fill = bw * (5.74 / 16.67) * ease.outCubic(clamp((t - P.s('under', 0.0)) / 0.9));
  if (fill > 0) { c.fillStyle = SIG; c.shadowColor = SIG; c.shadowBlur = 18; rr(c, bx, by, Math.max(34, fill), 34, 17); c.fill(); c.shadowBlur = 0; }
  c.save(); c.globalAlpha *= 1;
  lab(c, 'ONE 60 Hz FRAME = 16.7 ms', bx + bw, by - 16, 24, MONOM, rgb(BONE, 0.95), { align: 'right', sp: 1.6 });
  c.restore();
  const kt = pr(t, tMs + 0.1, tMs + 0.5, ease.linear);
  lab(c, '5.74 ms = 34 % OF ONE FRAME', bx, by + 70, 26, MONOB, rgb(SIG, kt), { sp: 1.6 });
}

// ------------------------------------------------------------------ 4  gate: the pill freezes on "Confirm action?" until a human presses Confirm
export function paneGate(P: Host, c: C, t: number) {
  glass(c, { src: ["RECREATED FROM THE README DEMO · PILL WORDS ARE REAL · CONFIRM PRESS, MODEL / MCP CHIPS = ILLUSTRATION", 'THE PROJECT SAYS MCP CALLS AND SYNTHETIC INPUTS CANNOT BYPASS THE GATE'] });
  const sw = 900, sx = (1920 - sw) / 2 + 20, sy = 292, k = sw / S.SW;
  const tFreeze = P.s('destructive', 0.0), tPress = P.s('skip', 0.12), frozen = t >= tFreeze && t < tPress;
  const menuK = pr(t, P.s('clickg', -0.1), P.s('clickg', 0.35), ease.linear) * (t < tPress + 0.1 ? 1 : 1 - pr(t, tPress + 0.1, tPress + 0.4, ease.linear));
  // the agent's cursor goes for "Reset the canvas" in the menu and stops there
  const reset = S.layout().lay.rows.reset, target: [number, number] = [reset.x + reset.w * 0.5, reset.y + reset.h * 0.5], from: [number, number] = [S.SW * 0.6, 150];
  const cur = lerp2(from, target, ease.inOutCubic(clamp((t - P.s('flags', -0.2)) / (tFreeze - P.s('flags', -0.2)))));
  S.screen(c, sx, sy, sw, { t, draw: 1, pill: null, dim: 0.74, menu: menuK, menuHover: menuK > 0.5 ? 'reset' : null, cursor: cur, cursorScale: 1.7 });
  if (t > tFreeze - 0.2 && t < tPress + 0.4) {
    const fx = sx + cur[0] * k, fy = sy + cur[1] * k, fk = clamp((t - tFreeze) / 0.2) * (1 - clamp((t - tPress) / 0.3));
    c.save(); c.strokeStyle = rgb(AMBER, 0.9 * fk); c.lineWidth = 4; c.setLineDash([10, 8]); c.lineDashOffset = -t * 40; c.beginPath(); c.arc(fx + 8, fy + 12, 46, 0, TAU); c.stroke(); c.setLineDash([]);
    lab(c, 'FROZEN', fx + 64, fy + 6, 24, MONOB, rgb(AMBER, fk), { sp: 4 });
    c.restore();
  }
  // the pill at 2.4 x, in its real states with the real clock
  const ps = 2.4, cxp = 960, top = 440;
  const hot = t > tPress - 0.55 && t < tPress + 0.5 ? 'confirm' as const : null, pressed = t > tPress && t < tPress + 0.16 ? 'confirm' as const : null;
  const pk = frozen ? punch(t, tFreeze, 0.06, 0.1) : 1;
  c.save(); c.translate(cxp, top + 50); c.scale(pk, pk); c.translate(-cxp, -(top + 50));
  const g = D.drawPill(c, cxp, top, { t, keys: [{ t: 0, state: 'running' }, { t: tFreeze, state: 'confirm' }, { t: tPress + 0.06, state: 'running' }], s: ps, countdown: 9, hover: hot, hoverT: tPress - 0.55, press: pressed, pressT: tPress });
  c.restore();
  // the pill's own clock, big: the numeral punches on every second (the stopwatch ticks of the cue sheet) and a line burns down under the pill
  if (frozen) {
    const el = t - tFreeze, n = Math.max(1, Math.ceil(9 - el)), pkk = Math.pow(0.5, (el % 1) / 0.1);
    const pb = D.pillRects('confirm', cxp, top, ps).box, bl = pb.w * clamp(1 - el / 9);
    c.save();
    c.fillStyle = rgb(AMBER, 0.08 * pkk); c.fillRect(0, 0, 1920, 1080);
    c.fillStyle = rgb(AMBER, 0.25); rr(c, pb.x, pb.y + pb.h + 28, pb.w, 8, 4); c.fill();
    c.fillStyle = AMBER; c.shadowColor = AMBER; c.shadowBlur = 16; rr(c, pb.x, pb.y + pb.h + 28, Math.max(8, bl), 8, 4); c.fill(); c.shadowBlur = 0;
    c.translate(290, 560); c.scale(1 + 0.3 * pkk, 1 + 0.3 * pkk);
    c.shadowColor = AMBER; c.shadowBlur = 20 + 40 * pkk; c.font = font(DISPW, 190); c.fillStyle = AMBER; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillText(String(n), 0, 70);
    c.restore();
    lab(c, "THE HUD'S OWN CLOCK", 290, 700, 26, MONOB, rgb(BONE, 0.92), { align: 'center', sp: 3 });
  }
  // the model and an MCP client try to press Confirm: blocked
  const cb = g.rects.confirm ?? { x: cxp + 100, y: top + 30, w: 150, h: 60 }, bx = cb.x + cb.w / 2, by = cb.y + cb.h / 2;
  const tries: [string, number, number][] = [['MODEL', P.s('model4', 0.0), -1], ['MCP', P.s('mcp4', 0.0), 1]];
  tries.forEach(([s, t0, side]) => {
    const a = (t - (t0 - 0.2)) / 1.25;
    if (a < 0 || a > 1.3) return;
    const kx = a < 0.4 ? ease.inOutCubic(a / 0.4) : 1 - 0.6 * ease.outCubic(clamp((a - 0.4) / 0.45));
    const x = lerp(bx + side * 560, bx + side * 20, kx), y = lerp(by + 230, by + 96, kx);
    c.save(); c.globalAlpha *= clamp(1.3 - Math.max(0, a - 0.9) * 3);
    chip(c, s, x, y, { size: 28, line: rgb('#FF6B5A', 0.95), col: '#FF9A8C', fill: 'rgba(3,9,15,0.9)' });
    if (a > 0.38) { cross(c, bx + side * 20, by + 40, 22, '#FF6B5A', 7); ring(c, t, t0 + 0.2, bx, by, 90, '#FF6B5A', 4, 0.45); }
    c.restore();
  });
  // the human presses it
  const ky = pr(t, tPress - 0.75, tPress - 0.05, ease.inOutCubic);
  if (t > tPress - 0.85 && t < tPress + 0.9) {
    const px = lerp(bx + 420, bx + 18, ky), py = lerp(by + 330, by + 22, ky);
    c.save(); c.globalAlpha *= clamp(1.5 - Math.max(0, t - tPress - 0.4) * 3);
    pointer(c, px, py, 1.25, '#FFFFFF', '#06202B', pressed ? 1 : 0);
    lab(c, 'YOU', px + 62, py + 98, 28, MONOB, SIG, { sp: 5 });
    c.restore();
    ring(c, t, tPress + 0.02, bx, by, 120, SIG, 6, 0.7);
  }
}

// ------------------------------------------------------------------ 5  hands: clicks in 10-15 ms; Escape twice stops it
export function paneHands(P: Host, c: C, t: number) {
  glass(c, { late: true });
  // the provenance lines and the keys' caption go as the camera leaves (the dive's stopwatch and the subscribe card take the lower right)
  const go = 1 - pr(t, P.L[6]! - 0.2, P.L[6]! + 0.1, ease.linear);
  c.save(); c.globalAlpha *= go;
  srcLines(c, ["10–15 ms = README LEAD CLAIM · 10.74 ms = HUD STOP ACK (LIVE CHROME + EXCALIDRAW, 1440×900, 30 fps)", 'THE SCREEN AND THE KEYCAPS ARE RECREATED · THE ESC KEYS ARE ILLUSTRATION']);
  c.restore();
  const sw = 860, sx = 108, sy = 296, k = sw / S.SW;
  const tStop = P.s('stops', 0.0), stopped = t >= tStop;
  const c1 = P.s('clicks', 0.2), c2 = P.s('ms5', -0.2), step = 0.3, NCL = 12;
  const B = S.boxes(), pts = [S.center(B.build), S.center(B.test), S.center(B.ship)] as [number, number][];
  const start: [number, number] = [S.SW * 0.88, S.SH * 0.78];
  let cur: [number, number] = start, prs = 0, last = -1;
  // three fast clicks, then the agent keeps hopping Build > Test > Ship until Escape stops it
  const kk = (i: number) => (i < 3 ? c1 + i * step : c2 + (i - 3) * step);
  const tc = Math.min(t, tStop);
  if (tc >= kk(0) - 0.4) {
    let prev = start;
    cur = pts[2]!;
    for (let i = 0; i < NCL; i++) {
      const ta = kk(i) - 0.26, tb = kk(i);
      if (tc < tb) { cur = lerp2(prev, pts[i % 3]!, ease.inOutCubic(clamp((tc - ta) / (tb - ta)))); break; }
      prev = pts[i % 3]!; cur = prev; last = i; if (t < tb + 0.12) prs = 1;
    }
    if (stopped) cur = lerp2(pts[last % 3]!, [S.SW * 0.8, S.SH * 0.7], 0.25 * clamp((tStop - kk(last)) / 1.0));
  }
  const names = ['build', 'test', 'ship'] as const, nx = last + 1;
  S.screen(c, sx, sy, sw, {
    t, draw: 1, select: !stopped && last >= 0 ? names[last % 3]! : null,
    pill: { keys: [{ t: 0, state: 'running' }, { t: tStop, state: 'stopped' }], s: 1.45 }, cursor: cur, cursorScale: 1.7, press: prs,
    rings: !stopped && t > kk(0) - 0.4 && nx < NCL ? [[B[names[nx % 3]!], pr(t, kk(nx) - 0.4, kk(nx) - 0.1, ease.linear), 0]] : [],
  });
  for (let i = 0; i < NCL; i++) { const p = pts[i % 3]!; ring(c, t, kk(i), sx + p[0] * k, sy + p[1] * k, 90, i % 3 === 2 ? KEEP : SIG, 5, 0.6); }
  // the numbers
  const x0 = 1030;
  const nk = ob(pr(t, P.s('ten', -0.25), P.s('ten', 0.3), ease.linear)), ga = 0.1 + 0.9 * clamp(nk);
  c.save(); c.globalAlpha *= ga; c.translate(x0, 460); c.scale(0.92 + 0.08 * clamp(nk), 0.92 + 0.08 * clamp(nk));
  c.shadowColor = SIG; c.shadowBlur = 30;
  c.font = font(DISPW, 176); c.fillStyle = BONE; c.textAlign = 'left'; c.fillText('10–15', 0, 0);
  const w = c.measureText('10–15').width;
  c.shadowBlur = 0; c.font = font(DISPW, 64); c.fillStyle = SIG; c.fillText('ms', w + 14, 0);
  c.restore();
  lab(c, "CLICKS LAND · THE PROJECT'S FIGURE", x0 + 4, 516, 26, MONOB, rgb(BONE, 0.9 * clamp(nk)), { sp: 2.5 });
  const te = P.s('escape', -0.05);
  const key = (i: number) => {
    const t0 = P.s('escape', 0.0) + i * 0.43, press = t > t0 && t < t0 + 0.16 ? 1 : 0, kp = ob(pr(t, te - 0.4, te - 0.05, ease.linear));
    c.save(); c.globalAlpha *= clamp(kp); c.translate(x0 + 78 + i * 168, 650 + 8 * press);
    c.fillStyle = press ? mix('#143645', SIG, 0.55) : '#143645'; c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 14; c.shadowOffsetY = 8;
    rr(c, -70, -44, 140, 88, 16); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.strokeStyle = rgb(ASH, 0.9); c.lineWidth = 3; rr(c, -70, -44, 140, 88, 16); c.stroke();
    txt(c, 'Esc', 0, 14, 40, MONOB, BONE, 'center'); c.restore();
  };
  key(0); key(1);
  const ta = P.s('eleven', -0.35), ak = ob(pr(t, ta, ta + 0.3, ease.linear));
  if (ak > 0) {
    c.save(); c.translate(x0 + 570, 646); c.globalAlpha *= clamp(ak); c.scale(0.8 + 0.2 * clamp(ak), 0.8 + 0.2 * clamp(ak));
    c.strokeStyle = KEEP; c.fillStyle = 'rgba(3,9,15,0.9)'; c.lineWidth = 6; c.shadowColor = KEEP; c.shadowBlur = 24;
    rr(c, -220, -62, 440, 124, 16); c.fill(); c.stroke(); c.shadowBlur = 0;
    lab(c, 'STOP ACK', -200, -14, 28, MONOB, KEEP, { sp: 5 });
    tabular(c, '10.74', -200, 46, 64, DISPW, BONE); lab(c, 'ms', 60, 46, 34, MONOB, SIG, { sp: 2 });
    c.restore();
  }
  lab(c, 'ESCAPE TWICE  →  THE PILL SAYS STOPPED', x0, 744, 24, MONOM, rgb(BONE, 0.85 * ak * go), { sp: 2 });
}
