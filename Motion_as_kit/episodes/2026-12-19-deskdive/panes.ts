// The panes of the DeskDive video (see main.ts for the camera and the overlays). Each function paints ONE glass pane in its own 1920 x 1080
// canvas at song time t; the plate caches the painted texture per frame, so everything here is a pure function of t.
// Skeleton rule: a pane arrives with its furniture already drawn (the dive starts one beat before the line); only the information lands on the words.
import { font, measure } from '@engine/type';
import { noise1 } from '@engine/util';
import { pointer, roll, cross, punch } from '@kit/_ui';
import {
  glass, panel, chip,
  INK, GRAPH, ASH, BONE, SIG, EMBER, AMBER, MONO, MONOM, MONOB, MONOX, DISP, DISPW,
  clamp, ease, lerp, TAU, pr, ob, rr, lab, txt, rgb, mix,
} from '@ep/sonar';
import * as UI from '@ep/ddfb';
import { logo as ddLogo } from '@ep/ddscreen';

type C = CanvasRenderingContext2D;
/** what the panes need from the plate */
export interface Host { s(k: string, d?: number): number; e(k: string, d?: number): number; L: number[]; bp: number }

/** pane y positions (world units): the hook pane, then the layers, then the long drop to the model, small print and try-it */
export const PANE_Y = [12, 0, -12, -24, -36, -48, -128, -140, -152];

const KEEP = '#E04A2A';
/** a number drawn in fixed-width cells so it does not jitter while it counts */
export function tabular(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: 'left' | 'center' | 'right' = 'left') {
  c.font = font(fam, size); c.textBaseline = 'alphabetic'; c.fillStyle = col; c.textAlign = 'left';
  const cw = measure('0', fam, size), cell = (ch: string) => (/[0-9]/.test(ch) ? cw : ch === ',' || ch === '.' ? cw * 0.42 : measure(ch, fam, size));
  const total = [...s].reduce((a, ch) => a + cell(ch), 0);
  let px = align === 'left' ? x : align === 'center' ? x - total / 2 : x - total;
  for (const ch of s) { const w = cell(ch); c.fillText(ch, px + (/[0-9]/.test(ch) ? (w - measure(ch, fam, size)) / 2 : 0), y); px += w; }
  return total;
}
/** an expanding sonar ring from (x, y) that starts at t0 */
export function ring(c: C, t: number, t0: number, x: number, y: number, r1 = 130, col = SIG, lw = 5, dur = 0.8) {
  const k = (t - t0) / dur;
  if (k < 0 || k > 1) return;
  c.save(); c.strokeStyle = rgb(col, 0.85 * (1 - k)); c.lineWidth = lw * (1 - 0.6 * k);
  c.beginPath(); c.arc(x, y, 14 + r1 * ease.outCubic(k), 0, TAU); c.stroke(); c.restore();
}
const perim = (i: number, p: number): [number, number] => {
  const [bx, by, bw, bh] = UI.BOXES[i]!, per = 2 * (bw + bh), d = clamp(p) * per;
  if (d < bw) return [bx + d, by];
  if (d < bw + bh) return [bx + bw, by + (d - bw)];
  if (d < 2 * bw + bh) return [bx + bw - (d - bw - bh), by + bh];
  return [bx, by + bh - (d - 2 * bw - bh)];
};
/** the agent's cursor while it draws the three boxes of the release plan, in the screen's 1280 x 720 space: [x, y, pressed] */
export function demoCursor(t: number, d0: number, d1: number): [number, number, number] {
  const seg = (d1 - d0) / 3, draw = seg * 0.8;
  let from: [number, number] = [800, 150];
  for (let i = 0; i < 3; i++) {
    const t0 = d0 + seg * i, t1 = t0 + draw, tr0 = t0 - seg * 0.3, st = perim(i, 0), en = perim(i, 1);
    if (t < tr0) return [from[0], from[1], 0];
    if (t < t0) { const k = ease.inOutCubic((t - tr0) / (t0 - tr0)); return [lerp(from[0], st[0], k), lerp(from[1], st[1], k), 0]; }
    if (t < t1) { const q = perim(i, (t - t0) / draw); return [q[0], q[1], 0]; }
    from = en;
    if (t < t0 + seg) return [en[0], en[1], t < t1 + 0.14 ? 1 : 0];
  }
  return [from[0], from[1], 0];
}
const lerp2 = (a: [number, number], b: [number, number], k: number): [number, number] => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

// ------------------------------------------------------------------ 0  the hook: the demo draws by itself, then a 17 MB file card
export function paneHook(P: Host, c: C, t: number) {
  glass(c, { src: "ILLUSTRATION · RECREATED FROM THE PROJECT'S README DEMO (GITHUB.COM/LYMVISTA/DESKDIVE)" });
  // the screen starts big and centred, then slides left and shrinks to make room for the file card
  const e = ease.inOutCubic(pr(t, P.s('free', -0.45), P.s('free', 0.2), ease.linear));
  const sw = lerp(1380, 1040, e), sx = lerp(270, 112, e), sy = lerp(138, 232, e), k = sw / 1280, d0 = 0.45, d1 = 4.5;
  const [cx, cy, pr0] = demoCursor(t, d0, d1);
  UI.screen(c, sx, sy, sw, { t, draw: [d0, d1], cursor: [cx, cy], press: pr0, pill: { state: 'running' }, pillScale: 1.3, cursorScale: 1.7 });
  const seg = (d1 - d0) / 3;
  for (let i = 0; i < 3; i++) { const [bx, by] = perim(i, 0); ring(c, t, d0 + seg * i + seg * 0.8 + 0.02, sx + bx * k, sy + by * k, 120); }
  // the file card
  const a0 = P.s('app', -0.25), kk = ob(pr(t, a0, a0 + 0.5, ease.linear));
  const away = 1 - 0.72 * pr(t, P.s('so', -0.05), P.s('so', 0.35), ease.inOutCubic);
  if (kk <= 0) return;
  const x = 1192 + (1 - kk) * 190, y = 232, w = 620, h = 580;
  c.save(); c.globalAlpha *= clamp(kk * 1.6) * away;
  panel(c, x, y, w, h, { glow: rgb(SIG, 0.5), line: rgb(SIG, 0.9), r: 22, fill: 'rgba(4,18,26,0.94)' });
  // a file glyph, the name, the version
  c.fillStyle = rgb(SIG, 0.9); c.beginPath(); c.moveTo(x + 36, y + 34); c.lineTo(x + 58, y + 34); c.lineTo(x + 70, y + 46); c.lineTo(x + 70, y + 76); c.lineTo(x + 36, y + 76); c.closePath(); c.fill();
  c.fillStyle = 'rgba(4,18,26,0.92)'; c.beginPath(); c.moveTo(x + 58, y + 34); c.lineTo(x + 58, y + 46); c.lineTo(x + 70, y + 46); c.closePath(); c.fill();
  lab(c, 'deskdive', x + 90, y + 64, 32, MONOB, BONE, { sp: 1 });
  lab(c, 'v0.3.0', x + w - 34, y + 64, 24, MONO, rgb(ASH, 1), { align: 'right', sp: 2 });
  c.strokeStyle = rgb(ASH, 0.35); c.lineWidth = 2; c.beginPath(); c.moveTo(x + 30, y + 100); c.lineTo(x + w - 30, y + 100); c.stroke();
  // the number rolls up and lands with a punch on "17"
  const t17 = P.s('n17'), n = Math.round(17 * ease.outCubic(pr(t, t17 - 0.55, t17 + 0.25, ease.linear)));
  const pu = punch(t, t17 + 0.22, 0.16, 0.1);
  c.save(); c.translate(x + 44, y + 320); c.scale(pu, pu);
  c.shadowColor = SIG; c.shadowBlur = 46 * (pu - 0.85);
  const wd = tabular(c, String(n).padStart(2, '0'), 0, 0, 262, DISPW, n >= 17 ? BONE : rgb(BONE, 0.7));
  c.font = font(DISPW, 96); c.fillStyle = SIG; c.textAlign = 'left'; c.fillText('MB', wd + 14, 0);
  c.restore();
  // chips and the footnote
  const chipK = (t0: number) => ob(pr(t, t0, t0 + 0.35, ease.linear));
  const kf = chipK(P.s('free', -0.05)), ko = chipK(P.s('free', 0.5));
  chip(c, 'FREE', x + 120, y + 408, { size: 30, line: rgb(SIG, 0.9), col: SIG, fill: 'rgba(3,9,15,0.7)', a: clamp(kf), s: 0.85 + 0.15 * clamp(kf) });
  chip(c, 'OPEN SOURCE', x + 376, y + 408, { size: 30, line: rgb(EMBER, 0.9), col: EMBER, fill: 'rgba(3,9,15,0.7)', a: clamp(ko), s: 0.85 + 0.15 * clamp(ko) });
  const kn = pr(t, t17 + 0.4, t17 + 0.9);
  c.globalAlpha *= kn;
  ['LINUX x86_64 RELEASE BINARY', '17,913,624 BYTES (README)', 'NO ELECTRON · NO CHROMIUM'].forEach((s, i) => lab(c, s, x + 34, y + 474 + i * 36, 24, MONO, rgb(i === 2 ? EMBER : BONE, 0.9), { sp: 1.4 }));
  c.restore();
}

// ------------------------------------------------------------------ 1  your desktop: the request goes into the pill, the model decides, the cursor clicks
export function paneDesktop(P: Host, c: C, t: number) {
  glass(c, { src: ["ILLUSTRATION · RECREATED FROM THE PROJECT'S README DEMO (CHROME + EXCALIDRAW)", 'THE REQUEST TEXT IS OURS'] });
  const sx = 390, sy = 238, sw = 1140, k = sw / 1280;
  const z0 = P.s('voice', -0.3), z1 = P.s('click', 0.95);
  const zk = ease.inOutCubic(clamp((t - z0) / 0.55)) * (1 - ease.inOutCubic(clamp((t - z1) / 0.6)));
  const tSel = P.s('click', 0.0);
  const cur = ((): [number, number] => {
    const a: [number, number] = [1000, 560], b: [number, number] = [884, 446];
    const kk = ease.inOutCubic(clamp((t - P.s('decides', -0.1)) / (tSel - P.s('decides', -0.1) - 0.02)));
    return lerp2(a, b, kk);
  })();
  UI.screen(c, sx, sy, sw, { t: 99, pill: null, dim: 0.5 * zk, cursor: [cur[0], cur[1]], press: t > tSel && t < tSel + 0.16 ? 1 : 0, select: clamp((t - tSel) / 0.15) });
  ring(c, t, tSel, sx + 884 * k, sy + 446 * k, 150);
  // the pill grows into a callout while the request is made
  const ps = k * (1 + 1.0 * zk), cxp = sx + 640 * k, top = sy + 38 * k + 70 * zk;
  const tText = P.s('text'), tVoice = P.s('voice');
  const typed = 'click the Ship box', nT = clamp((t - (tText + 0.02)) / 0.8);
  const speaking = t > tVoice - 0.2 && t < tText - 0.02;
  const g = UI.pill(c, cxp, top, ps, {
    state: 'running', voice: speaking ? 0.55 + 0.45 * Math.abs(noise1(t * 7, 3)) : undefined,
    typed: t >= tText ? typed.slice(0, Math.ceil(typed.length * nT)) : undefined, caret: t >= tText && Math.floor(t * 3) % 2 === 0,
  });
  // the model plugs in at the right of the pill
  const m0 = P.s('model', -0.2), mk = ob(pr(t, m0, m0 + 0.5, ease.linear)), px = g.x + g.w + 34, py = g.y + g.h / 2;
  if (zk > 0.3) {
    c.save(); c.globalAlpha *= clamp(zk * 1.2);
    c.setLineDash([10, 9]); c.strokeStyle = rgb(SIG, 0.6); c.lineWidth = 3; rr(c, px + 70, py - 36, 250, 72, 36); c.stroke(); c.setLineDash([]);
    c.restore();
  }
  if (mk > 0) {
    const cxm = px + 70 + 125 + (1 - mk) * 160;
    c.save(); c.globalAlpha *= clamp(mk * 1.4);
    c.strokeStyle = rgb(SIG, 0.9); c.lineWidth = 4; c.shadowColor = SIG; c.shadowBlur = 14; c.beginPath(); c.moveTo(px, py); c.lineTo(px + 70, py); c.stroke(); c.shadowBlur = 0;
    chip(c, 'ANY MODEL', cxm, py, { size: 30, line: rgb(SIG, 0.95), col: BONE, fill: 'rgba(3,9,15,0.85)', s: 0.9 + 0.1 * clamp(mk) });
    c.restore();
    const kp = pr(t, P.s('decides', -0.05), P.s('decides', 0.6), ease.linear);
    if (kp > 0 && kp < 1) { const bx = lerp(px + 70, px, kp); c.fillStyle = SIG; c.shadowColor = SIG; c.shadowBlur = 20; c.beginPath(); c.arc(bx - 70 * 0 + 0, py, 9, 0, TAU); c.fill(); c.shadowBlur = 0; }
    lab(c, 'THE MODEL YOU PLUG IN', px + 70 + 125, py + 70, 24, MONOM, rgb(BONE, 0.88 * clamp(mk)), { align: 'center', sp: 1.6 });
  }
}

// ------------------------------------------------------------------ 2  capture: the screen is grabbed (the HUD is not in the picture); 5.74 ms against one 60 Hz frame
export function paneCapture(P: Host, c: C, t: number) {
  glass(c, { src: ["PROJECT'S OWN BENCHMARK · LIVE 1080p CAPTURE (MIT-SHM) · MEDIAN OF 20 RUNS · p95 8.71 ms", 'i9-14900KF + RTX 4090 · THE 60 Hz COMPARISON IS OUR ARITHMETIC: 1000 / 60 = 16.7 ms'] });
  const sx = 118, sy = 262, sw = 800, k = sw / 1280, sh = 720 * k;
  UI.screen(c, sx, sy, sw, { t: 99, pill: null });
  const g = UI.pill(c, sx + 640 * k, sy + 38 * k, k, { state: 'running' });
  // the HUD is left out of its own captures: a dashed ghost where it was
  c.save(); c.fillStyle = 'rgba(4,16,24,0.9)'; rr(c, g.x - 4, g.y - 4, g.w + 8, g.h + 8, g.h / 2 + 4); c.fill();
  c.setLineDash([8, 7]); c.strokeStyle = rgb(ASH, 0.8); c.lineWidth = 2.5; rr(c, g.x, g.y, g.w, g.h, g.h / 2); c.stroke(); c.setLineDash([]);
  lab(c, 'HUD', g.x + g.w / 2, g.y + g.h / 2 + 8, 24, MONOB, rgb(ASH, 1), { align: 'center', sp: 4 });
  c.restore();
  lab(c, 'THE HUD IS LEFT OUT OF ITS OWN CAPTURES (README)', sx, sy + sh + 52, 24, MONOM, rgb(EMBER, 0.9), { sp: 1.6 });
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
  const w = tabular(c, v.toFixed(2), 0, 0, 236, DISPW, t >= tTakes - 0.05 ? BONE : rgb(BONE, 0.38));
  c.shadowBlur = 0; c.font = font(DISPW, 84); c.fillStyle = SIG; c.fillText('ms', w + 18, 0);
  c.restore();
  lab(c, 'TO CAPTURE A 1080p FRAME · MEDIAN', x0 + 4, 598, 28, MONOB, rgb(BONE, 0.9), { sp: 3 });
  // against one frame of a 60 Hz screen
  const bx = x0 + 4, by = 700, bw = 780, ka = pr(t, P.s('under', -0.1), P.s('under', 0.4), ease.linear);
  c.fillStyle = rgb(GRAPH, 0.9); rr(c, bx, by, bw, 34, 17); c.fill();
  c.strokeStyle = rgb(ASH, 0.8); c.lineWidth = 2; rr(c, bx, by, bw, 34, 17); c.stroke();
  const fill = bw * (5.74 / 16.67) * ease.outCubic(clamp((t - P.s('under', 0.0)) / 0.9));
  if (fill > 0) { c.fillStyle = SIG; c.shadowColor = SIG; c.shadowBlur = 18; rr(c, bx, by, Math.max(34, fill), 34, 17); c.fill(); c.shadowBlur = 0; }
  c.save(); c.globalAlpha *= clamp(ka + 0.35);
  lab(c, 'ONE 60 Hz FRAME = 16.7 ms', bx + bw, by - 16, 24, MONOM, rgb(BONE, 0.95), { align: 'right', sp: 1.6 });
  c.restore();
  const kt = pr(t, tMs + 0.1, tMs + 0.5, ease.linear);
  lab(c, '5.74 ms = 34 % OF ONE FRAME', bx, by + 70, 26, MONOB, rgb(SIG, kt), { sp: 1.6 });
}

// ------------------------------------------------------------------ 3  brain: any model plugs in; coding agents attach over MCP
function plug(c: C, s: string, size: number, cx: number, y: number, pinX: number, pinY: number, k: number, col: string, wire: string, w: number, t = 0, seed = 0) {
  const left = pinX < cx, edge = left ? cx + w / 2 : cx - w / 2, kc = clamp(k);
  c.save();
  // the empty slot is always there (marching dashes); the chip flies into it
  c.setLineDash([9, 8]); c.lineDashOffset = -t * 16; c.strokeStyle = rgb(wire, 0.28); c.lineWidth = 2.5; rr(c, cx - w / 2, y - size, w, size * 2, size); c.stroke(); c.setLineDash([]); c.lineDashOffset = 0;
  if (k > 0) {
    c.globalAlpha *= clamp(kc * 1.6);
    const off = (left ? -70 : 70) * (1 - ease.outCubic(kc));
    chip(c, s, cx + off, y, { size, line: rgb(col, 0.9), col: BONE, fill: 'rgba(3,9,15,0.88)' });
    c.strokeStyle = rgb(wire, 0.9); c.lineWidth = 3.5; c.shadowColor = wire; c.shadowBlur = 12;
    c.beginPath(); c.moveTo(edge + off, y); c.lineTo(lerp(edge + off, pinX, kc), lerp(y, pinY, kc)); c.stroke();
    if (k >= 1) {
      // a signal runs along the live wire
      for (let j = 0; j < 2; j++) {
        const u = (t * 0.62 + seed * 0.29 + j * 0.5) % 1;
        c.save(); c.globalAlpha *= Math.sin(u * Math.PI); c.fillStyle = BONE; c.shadowColor = wire; c.shadowBlur = 18;
        c.beginPath(); c.arc(lerp(edge, pinX, u), lerp(y, pinY, u), 6.5, 0, TAU); c.fill(); c.restore();
      }
    }
  }
  c.restore();
}
export function paneBrain(P: Host, c: C, t: number) {
  glass(c, { src: ['ILLUSTRATION · SOCKET DIAGRAM IS OURS · THE MODELS AND AGENTS ARE THE ONES NAMED IN THE README', '"BRING ANY MODEL" IS THE README\'S WORDING · MCP = STDIO SERVER `deskdive mcp`'] });
  const cx = 960, cy = 640, pw = 500, ph = 340;
  panel(c, cx - pw / 2, cy - ph / 2, pw, ph, { glow: rgb(SIG, 0.5), line: rgb(SIG, 0.95), r: 20 });
  ddLogo(c, cx, cy - 36, 68, { ink: BONE });
  lab(c, 'THE BRAIN: YOU CHOOSE', cx, cy + 76, 26, MONOM, rgb(ASH, 1), { align: 'center', sp: 3 });
  const pins = [-100, -34, 34, 100].map((d) => cy + d);
  for (let i = 0; i < 4; i++) { c.fillStyle = rgb(SIG, 0.85); c.fillRect(cx - pw / 2 - 12, pins[i]! - 10, 14, 20); c.fillRect(cx + pw / 2 - 2, pins[i]! - 10, 14, 20); }
  const models: [string, number, number, number, number][] = [['DEEPSEEK', P.s('deepseek', -0.05), 270, 480, 32], ['OLLAMA', P.s('ollama', -0.05), 270, 480, 32], ['ANY OPENAI-COMPATIBLE API', P.s('openaicompatible', -0.2), 520, 360, 25]];
  models.forEach(([s, t0, w, mx, size], i) => plug(c, s, size, mx, cy - 110 + i * 110, cx - pw / 2 - 12, pins[i]!, pr(t, t0, t0 + 0.5, ease.linear), EMBER, SIG, w, t, i));
  const agents: [string, number][] = [['CLAUDE CODE', P.s('claude', -0.05)], ['CODEX', P.s('codex', -0.05)], ['CURSOR', P.s('cursor', -0.05)]];
  agents.forEach(([s, t0], i) => plug(c, s, 32, 1560, cy - 110 + i * 110, cx + pw / 2 + 12, pins[i]!, pr(t, t0, t0 + 0.5, ease.linear), SIG, EMBER, 340, t, i + 3));
  const mk = pr(t, P.s('mcp', -0.05), P.s('mcp', 0.4), ease.linear);
  if (mk > 0) lab(c, 'deskdive mcp  ·  stdio', 1560, cy + 190, 28, MONOB, rgb(EMBER, mk), { align: 'center', sp: 2 });
  // "so they can click too": a pointer arrives on each agent chip
  agents.forEach(([, ], i) => {
    const tc = P.s('they', 0.0) + i * 0.24, kk = pr(t, tc - 0.3, tc, ease.inOutCubic);
    if (t < tc - 0.3) return;
    const x = lerp(1840, 1700, kk), y = lerp(cy + 320, cy - 110 + i * 110 + 18, kk);
    pointer(c, x, y, 0.9, '#FFFFFF', '#06202B', t > tc && t < tc + 0.14 ? 1 : 0);
    ring(c, t, tc, 1700, cy - 110 + i * 110 + 18, 70, SIG, 4, 0.55);
  });
}

// ------------------------------------------------------------------ 4  gate: the pill freezes on "Confirm action?" until a human presses Confirm
export function paneGate(P: Host, c: C, t: number) {
  glass(c, { src: ["RECREATED FROM THE PROJECT'S README DEMO · THE PILL'S WORDS ARE THE REAL ONES", 'THE PROJECT SAYS: MCP CALLS AND SYNTHETIC INPUTS CANNOT BYPASS THE GATE'] });
  const sx = 380, sy = 236, sw = 1160, k = sw / 1280;
  const tFreeze = P.s('destructive', 0.0), tPress = P.s('skip', 0.12), frozen = t >= tFreeze && t < tPress;
  const menuK = pr(t, P.s('clickg', -0.1), P.s('clickg', 0.35), ease.linear) * (t < tPress + 0.1 ? 1 : 1 - pr(t, tPress + 0.1, tPress + 0.4, ease.linear));
  // the agent's cursor goes for "Reset the canvas" in the menu and stops there
  const target: [number, number] = [262, 448], from: [number, number] = [700, 320];
  const cur = lerp2(from, target, ease.inOutCubic(clamp((t - P.s('flags', -0.2)) / (tFreeze - P.s('flags', -0.2)))));
  UI.screen(c, sx, sy, sw, { t: 99, pill: null, dim: 0.72, menu: menuK, cursor: [cur[0], cur[1]] });
  if (frozen || (t > tFreeze - 0.2 && t < tPress + 0.4)) {
    // the freeze: a ring on the stopped cursor, "FROZEN"
    const fx = sx + cur[0] * k, fy = sy + cur[1] * k, fk = clamp((t - tFreeze) / 0.2) * (1 - clamp((t - tPress) / 0.3));
    c.save(); c.strokeStyle = rgb(AMBER, 0.9 * fk); c.lineWidth = 4; c.setLineDash([10, 8]); c.lineDashOffset = -t * 40; c.beginPath(); c.arc(fx + 6, fy + 10, 44, 0, TAU); c.stroke(); c.setLineDash([]);
    lab(c, 'FROZEN', fx + 62, fy + 4, 24, MONOB, rgb(AMBER, fk), { sp: 4 });
    c.restore();
  }
  // the pill, at 2.1 x, in its real states
  const ps = 2.05, cxp = 960, top = 450, cd = 9 - Math.floor(Math.max(0, t - P.s('freezes', 0.0)));
  const hot = t > P.s('skip', -0.55) && t < tPress + 0.5 ? 'confirm' : null, press = t > tPress && t < tPress + 0.16 ? 1 : 0;
  const state = t >= tFreeze && t < tPress + 0.15 ? 'confirm' : 'running';
  const pk = state === 'confirm' ? punch(t, tFreeze, 0.07, 0.1) : 1;
  c.save(); c.translate(cxp, top + 62); c.scale(pk, pk); c.translate(-cxp, -(top + 62));
  const g = UI.pill(c, cxp, top, ps, { state, countdown: cd, hot, press });
  c.restore();
  // the model and an MCP client try to press Confirm: blocked
  const tries: [string, number, number][] = [['MODEL', P.s('model4', 0.0), -1], ['MCP', P.s('mcp4', 0.0), 1]];
  const cb = g.confirm ?? [cxp + 100, top + 30, 150, 60], bx = cb[0] + cb[2] / 2, by = cb[1] + cb[3] / 2;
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
    pointer(c, px, py, 1.25, '#FFFFFF', '#06202B', press);
    lab(c, 'YOU', px + 62, py + 98, 28, MONOB, SIG, { sp: 5 });
    c.restore();
    ring(c, t, tPress + 0.02, bx, by, 120, SIG, 6, 0.7);
  }
}

// ------------------------------------------------------------------ 5  hands: clicks in 10-15 ms; Escape twice stops it
export function paneHands(P: Host, c: C, t: number) {
  glass(c, { src: ["PROJECT'S OWN NUMBERS · MEASURED IN ITS LIVE CHROME + EXCALIDRAW DEMO (1440×900, 30 fps)", "THE SCREEN AND THE KEYCAPS ARE RECREATED · THE ESC KEYS ARE ILLUSTRATION"] });
  const sx = 112, sy = 262, sw = 900, k = sw / 1280;
  const tStop = P.s('stops', 0.0), stopped = t >= tStop;
  const c1 = P.s('clicks', 0.2), step = 0.3;
  // three quick clicks: Build, Test, Ship
  const pts: [number, number][] = [[415, 442], [645, 442], [875, 442]];
  let cur: [number, number] = [1000, 560], prs = 0;
  const kk = (i: number) => c1 + i * step;
  if (t < kk(0) - 0.4) cur = [1000, 560];
  else {
    let prev: [number, number] = [1000, 560];
    cur = pts[2]!;
    for (let i = 0; i < 3; i++) {
      const ta = kk(i) - 0.28, tb = kk(i);
      if (t < tb) { cur = lerp2(prev, pts[i]!, ease.inOutCubic(clamp((t - ta) / (tb - ta)))); break; }
      prev = pts[i]!; if (t < tb + 0.12) prs = 1;
    }
    if (stopped) cur = lerp2(pts[2]!, [900, 520], 0.2 * clamp((tStop - kk(2)) / 1.0));
  }
  UI.screen(c, sx, sy, sw, { t: 99, pill: stopped ? { state: 'stopped' } : { state: 'running' }, pillScale: 1.45, cursorScale: 1.6, cursor: [cur[0], cur[1]], press: prs, select: !stopped && t > kk(2) ? clamp((t - kk(2)) / 0.15) : 0 });
  pts.forEach((p, i) => ring(c, t, kk(i), sx + p[0] * k, sy + p[1] * k, 90, i === 2 ? KEEP : SIG, 5, 0.6));
  // the numbers
  const x0 = 1030;
  const nk = ob(pr(t, P.s('ten', -0.25), P.s('ten', 0.3), ease.linear));
  c.save(); c.globalAlpha *= clamp(nk); c.translate(x0, 460); c.scale(0.92 + 0.08 * clamp(nk), 0.92 + 0.08 * clamp(nk));
  c.shadowColor = SIG; c.shadowBlur = 30;
  const w = (() => { c.font = font(DISPW, 176); c.fillStyle = BONE; c.textAlign = 'left'; c.fillText('10–15', 0, 0); return measure('10–15', DISPW, 176); })();
  c.shadowBlur = 0; c.font = font(DISPW, 64); c.fillStyle = SIG; c.fillText('ms', w + 14, 0);
  c.restore();
  lab(c, "CLICKS LAND · THE PROJECT'S FIGURE", x0 + 4, 516, 26, MONOB, rgb(BONE, 0.9), { sp: 2.5 });
  // Escape, Escape, stop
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
  lab(c, 'ESCAPE TWICE  →  THE PILL SAYS STOPPED', x0, 744, 24, MONOM, rgb(BONE, 0.85 * ak), { sp: 2 });
}

// ------------------------------------------------------------------ 6  the model: to scale, the model's wait dwarfs the local numbers
export function paneModel(P: Host, c: C, t: number) {
  glass(c, { src: ["PROJECT'S OWN NUMBERS · FIRST THREE: i9-14900KF + RTX 4090 · LAST: deepseek-chat API TEST", 'DEEPSEEK: MEDIAN OF 5 · TO SCALE · STOP ACK = HUD STOP · CONTROL STEP = ISOLATED LOOP, XVFB 1280×720'], hot: 1 });
  const tArr = P.s('seconds', 0.0), tRep = tArr + 0.4, bx = 330, bw = 1380;
  const rows: [string, number, string, string][] = [
    ['CAPTURE', 5.74, '5.74 ms', SIG], ['STOP ACK', 10.74, '10.74 ms', SIG], ['CONTROL STEP', 49.32, '49.32 ms', SIG],
  ];
  // the chart is built after the stopwatch has stamped its 1,358.83 ms (the overlay fades out over 0.45-0.8 s after the arrival)
  const kc = pr(t, tArr + 0.3, tArr + 0.6, ease.linear);
  c.strokeStyle = rgb(ASH, 0.45 * kc); c.lineWidth = 2; c.beginPath(); c.moveTo(bx - 3, 310); c.lineTo(bx - 3, 530); c.stroke();
  lab(c, 'DRAWN TO SCALE · 1 px = 1 ms', bx, 290, 26, MONOM, rgb(BONE, 0.9 * kc), { sp: 3 });
  rows.forEach(([name, v, label, col], i) => {
    const y = 348 + i * 76, a = pr(t, tArr + 0.3 + i * 0.12, tArr + 0.7 + i * 0.12, ease.linear);
    c.save(); c.globalAlpha *= a;
    lab(c, name, bx + 12, y - 12, 28, MONOB, rgb(BONE, 0.95), { sp: 3 });
    c.fillStyle = 'rgba(23,65,79,0.45)'; c.fillRect(bx, y, bw, 26);
    const w = Math.max(4, bw * (v / 1358.83) * ease.outCubic(a));
    c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 16; c.fillRect(bx, y, w, 26); c.shadowBlur = 0;
    lab(c, label, bx + w + 20, y + 26, 30, MONOX, col, { sp: 1 });
    c.restore();
  });
  // the model's bar, replayed in real time: 1.36 s
  const y3 = 606, real = clamp((t - tRep) / 1.359), ms = 1358.83 * real, a3 = pr(t, tArr + 0.3, tArr + 0.6, ease.linear);
  c.save(); c.globalAlpha *= a3;
  lab(c, 'DEEPSEEK: TIME TO FIRST TOKEN', bx + 12, y3 - 16, 28, MONOB, AMBER, { sp: 3 });
  c.fillStyle = 'rgba(23,65,79,0.45)'; c.fillRect(bx, y3, bw, 64);
  const w3 = Math.max(4, bw * (ms / 1358.83));
  const br = 1 + 0.03 * Math.sin(t * 5) * (real >= 1 ? 1 : 0);
  c.fillStyle = AMBER; c.shadowColor = AMBER; c.shadowBlur = 26 * br; c.fillRect(bx, y3, w3, 64); c.shadowBlur = 0;
  c.restore();
  if (t >= tRep) {
    c.save(); c.globalAlpha *= pr(t, tArr + 0.55, tArr + 0.85, ease.linear);
    tabular(c, (real >= 1 ? 1358.83 : ms).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','), bx + bw - 340, y3 - 22, 66, DISPW, AMBER, 'left'); lab(c, 'ms', bx + bw - 6, y3 - 22, 34, MONOB, AMBER, { align: 'right', sp: 2 });
    c.restore();
    if (real < 1) lab(c, 'REAL TIME', bx + 12, y3 + 98, 26, MONOB, rgb(BONE, 0.95), { sp: 4 });
    const kx = pr(t, tRep + 1.359, tRep + 1.659, ease.linear);
    if (kx > 0) lab(c, 'ABOUT 237x THE CAPTURE TIME · OUR ARITHMETIC: 1,358.83 / 5.74', bx + 12, y3 + 98, 28, MONOB, rgb(AMBER, kx), { sp: 2 });
  }
  // multi-step tasks pause between turns
  const tm = P.s('multistep', -0.1), ky = pr(t, tm, tm + 0.5, ease.linear);
  if (ky > 0) {
    const y4 = 778;
    c.save(); c.globalAlpha *= ky;
    lab(c, "ILLUSTRATION · A MULTI-STEP TASK PAUSES BETWEEN MODEL TURNS (THE PROJECT'S NOTES)", bx, y4 - 34, 24, MONOM, rgb(BONE, 0.92), { sp: 1.4 });
    for (let i = 0; i < 3; i++) {
      const xx = bx + i * 440, on = pr(t, tm + 0.3 + i * 0.35, tm + 0.7 + i * 0.35, ease.linear);
      c.fillStyle = rgb(AMBER, 0.9 * on); rr(c, xx, y4, 300 * on, 40, 8); c.fill();
      if (i < 2) {
        const tp = P.s('pause', 0.0) + i * 0.38, pk = pr(t, tp, tp + 0.25, ease.linear);
        c.fillStyle = rgb(ASH, 0.9 * pk); for (let j = 0; j < 4; j++) c.fillRect(xx + 330 + j * 24, y4 + 12, 12, 16);
        lab(c, 'PAUSE', xx + 330, y4 + 70, 24, MONOB, rgb(AMBER, pk), { sp: 3 });
      }
    }
    c.restore();
  }
}

// ------------------------------------------------------------------ 7  what leaves your PC
export function panePrivacy(P: Host, c: C, t: number) {
  glass(c, { src: ['ILLUSTRATION · README: LOCAL OLLAMA + LOCAL WHISPER SEND ZERO FRAMES OR AUDIO OFF-DEVICE', 'CLOUD MODELS GET SCREENSHOTS + TEXT PER TURN · GEMINI LIVE STREAMS MIC + SCREENSHOTS'] });
  // the machine
  const mx = 130, my = 296, mw = 700, mh = 430;
  c.save(); c.setLineDash([20, 12]); c.lineDashOffset = -t * 18; c.strokeStyle = SIG; c.lineWidth = 5; c.shadowColor = SIG; c.shadowBlur = 24; rr(c, mx, my, mw, mh, 46); c.stroke(); c.setLineDash([]); c.shadowBlur = 0;
  lab(c, 'YOUR MACHINE', mx + 40, my + 56, 26, MONOB, rgb(SIG, 1), { sp: 5 });
  const ka = (t0: number) => clamp(ob(pr(t, t0, t0 + 0.4, ease.linear)));
  const tl = P.s('local7', -0.1);
  [['YOUR SCREEN', 0], ['OLLAMA', 1], ['WHISPER', 2]].forEach(([s, i]) => chip(c, s as string, mx + mw / 2, my + 140 + (i as number) * 92, { size: 32, line: rgb(EMBER, 0.85), col: BONE, fill: 'rgba(3,9,15,0.85)', a: Math.max(0.4, ka(tl + (i as number) * 0.28)) }));
  const kn = ob(pr(t, P.s('nothing', -0.05), P.s('nothing', 0.4), ease.linear));
  if (kn > 0) {
    c.save(); c.translate(mx + mw / 2, my + mh - 34); c.scale(0.85 + 0.15 * clamp(kn), 0.85 + 0.15 * clamp(kn)); c.globalAlpha *= clamp(kn);
    c.shadowColor = SIG; c.shadowBlur = 26; txt(c, 'NOTHING LEAVES', 0, 0, 52, DISPW, SIG, 'center'); c.restore();
  }
  // packets run at the wall and bounce back: nothing gets through
  const tk = P.s('nothing', -0.05);
  if (t > tk) {
    for (let j = 0; j < 3; j++) {
      const ph = ((t - tk) * 0.55 + j / 3) % 1, e = ease.inOutCubic(ph < 0.5 ? ph / 0.5 : 1 - (ph - 0.5) / 0.5), y = my + 140 + j * 92;
      c.save(); c.globalAlpha *= clamp((t - tk) / 0.3); c.fillStyle = BONE; c.shadowColor = SIG; c.shadowBlur = 20;
      c.beginPath(); c.arc(lerp(mx + mw / 2 + 175, mx + mw - 22, e), y, 7.5, 0, TAU); c.fill(); c.restore();
      const n = Math.floor((t - tk) * 0.55 + j / 3 - 0.5);
      if (n >= 0) ring(c, t, tk + (n + 0.5 - j / 3) / 0.55, mx + mw, y, 46, SIG, 3.5, 0.4);
    }
  }
  c.restore();
  // the cloud
  const kx = 1130, ky = 296, kw = 660, kh = 280, tcl = P.s('cloud', -0.15), kc = ob(pr(t, tcl, tcl + 0.45, ease.linear));
  c.save(); c.globalAlpha *= 0.4 + 0.6 * clamp(kc);
  panel(c, kx, ky, kw, kh, { line: rgb(AMBER, 0.95), glow: rgb(AMBER, 0.28), r: 24 });
  lab(c, 'CLOUD MODEL', kx + kw / 2, ky + 90, 40, MONOB, BONE, { align: 'center', sp: 6 });
  lab(c, 'SCREENSHOTS + TEXT, EACH TURN', kx + kw / 2, ky + 144, 24, MONOM, rgb(AMBER, 1), { align: 'center', sp: 3 });
  c.restore();
  const tb = P.s('bill', -0.1), kb = ob(pr(t, tb, tb + 0.4, ease.linear));
  if (kb > 0) chip(c, 'BILLED PER USE', kx + kw / 2, ky + 212, { size: 28, line: rgb(AMBER, 0.95), col: AMBER, fill: 'rgba(3,9,15,0.85)', a: clamp(kb), s: 0.9 + 0.1 * clamp(kb) });
  // screenshots flowing out
  const ts = P.s('screenshots7', 0.0), fl = pr(t, ts, ts + 2.4, ease.linear);
  for (let i = 0; i < 4; i++) {
    const ph = ((fl * 2.2 + i / 4) % 1), x = lerp(mx + mw + 20, kx - 20, ph);
    const on = t > ts ? Math.sin(ph * Math.PI) * clamp(fl * 5) : 0;
    c.save(); c.globalAlpha *= on; c.strokeStyle = AMBER; c.lineWidth = 3.5; rr(c, x - 38, 380 - 24, 76, 48, 7); c.stroke(); c.fillStyle = rgb(AMBER, 0.2); c.fill(); c.restore();
  }
  c.strokeStyle = rgb(AMBER, 0.3); c.lineWidth = 2; c.setLineDash([6, 10]); c.beginPath(); c.moveTo(mx + mw + 10, 380); c.lineTo(kx - 10, 380); c.stroke(); c.setLineDash([]);
  // Gemini Live: the microphone streams continuously
  const tg = P.s('gemini', -0.1), kg = pr(t, tg, tg + 0.5, ease.linear);
  if (kg > 0) {
    c.save(); c.globalAlpha *= kg;
    const gy = 676;
    lab(c, 'GEMINI LIVE: MIC + SCREENSHOTS, CONTINUOUSLY', kx, gy - 62, 24, MONOB, AMBER, { sp: 2 });
    c.strokeStyle = EMBER; c.lineWidth = 5; rr(c, kx + 16, gy - 28, 30, 54, 15); c.stroke(); c.beginPath(); c.arc(kx + 31, gy + 4, 30, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke(); c.beginPath(); c.moveTo(kx + 31, gy + 34); c.lineTo(kx + 31, gy + 48); c.stroke();
    for (let i = 0; i < 28; i++) {
      const x = kx + 90 + i * 20, hgt = 10 + 44 * Math.abs(noise1(i * 0.8 - t * 6, 11)) * (0.4 + 0.6 * Math.sin(Math.min(1, (i + 1) / 6) * 1.5));
      c.fillStyle = rgb(i % 4 === 0 ? AMBER : EMBER, 0.55 + 0.4 * (i / 28)); rr(c, x, gy + 4 - hgt / 2, 9, hgt, 4); c.fill();
    }
    c.restore();
  }
}

// ------------------------------------------------------------------ 8  try it: install, doctor, bench
export function paneTry(P: Host, c: C, t: number) {
  glass(c, { src: ["ILLUSTRATION · COMMANDS FROM THE README (ITS --json FLAG LEFT OUT)", 'THE PROJECT SAYS THEY NEED NO ACCOUNTS OR KEYS · READ THE INSTALL SCRIPT BEFORE YOU RUN IT'] });
  const x = 170, y = 286, w = 1580, h = 470;
  panel(c, x, y, w, h, { line: rgb(SIG, 0.85), r: 18 });
  c.fillStyle = 'rgba(20,54,69,0.95)'; c.beginPath(); c.roundRect(x, y, w, 60, [18, 18, 0, 0]); c.fill();
  [BONE, ASH, GRAPH].forEach((col, i) => { c.fillStyle = col; c.globalAlpha *= 0.75; c.beginPath(); c.arc(x + 34 + i * 30, y + 30, 8, 0, TAU); c.fill(); c.globalAlpha /= 0.75; });
  txt(c, 'terminal', x + w / 2, y + 38, 24, MONO, rgb(ASH, 1), 'center');
  const rows: [string, number, number, string][] = [
    ['$ curl -fsSL …/lymvista/DeskDive/main/scripts/install.sh | sh', P.s('install', -0.15), P.e('command', -0.05), BONE],
    ['$ deskdive doctor', P.s('dd1', -0.05), P.e('doctor', -0.02), EMBER],
    ['$ deskdive bench --output runs/local', P.s('dd2', -0.05), P.e('bench', 0.0), EMBER],
  ];
  rows.forEach(([s, t0, t1, col], i) => {
    const yy = y + 170 + i * 120;
    if (t < t0) { if (i === 0 || t > rows[i - 1]![2]) { if (Math.floor(t * 2.6) % 2 === 0) { c.fillStyle = SIG; c.fillRect(x + 50 + measure('$ ', MONOM, 40) + 2, yy - 33, 22, 40); } } if (i === 0) txt(c, '$', x + 50, yy, 40, MONOM, rgb(BONE, 0.85)); return; }
    const n = Math.min(s.length, Math.ceil(s.length * clamp((t - t0) / Math.max(0.2, t1 - t0))));
    txt(c, s.slice(0, n), x + 50, yy, 40, MONOM, col);
    if (n < s.length || Math.floor(t * 2.6) % 2 === 0) { c.fillStyle = SIG; c.fillRect(x + 50 + measure(s.slice(0, n), MONOM, 40) + 4, yy - 33, 22, 40); }
  });
  const k1 = ob(pr(t, P.s('doctor', 0.3), P.s('doctor', 0.75), ease.linear));
  const k2 = ob(pr(t, P.s('bench', 0.2), P.s('bench', 0.65), ease.linear));
  if (k1 > 0) chip(c, 'doctor: NO API KEY NEEDED', x + w - 297, y + 170 + 120 - 12, { size: 28, line: rgb(SIG, 0.9), col: SIG, fill: 'rgba(3,9,15,0.85)', a: clamp(k1), s: 0.9 + 0.1 * clamp(k1) });
  if (k2 > 0) chip(c, 'bench: TIME YOUR OWN CAPTURE', x + w - 327, y + 170 + 240 - 12, { size: 28, line: rgb(SIG, 0.9), col: SIG, fill: 'rgba(3,9,15,0.85)', a: clamp(k2), s: 0.9 + 0.1 * clamp(k2) });
  // before you install: the two platform caveats (not voiced), held for the whole pane
  const kc = ob(pr(t, P.s('install', -0.25), P.s('install', 0.2), ease.linear));
  if (kc > 0) {
    chip(c, 'WINDOWS BUILD: NOT SIGNED YET', 958, 205, { size: 26, line: rgb(AMBER, 0.9), col: AMBER, fill: 'rgba(3,9,15,0.85)', a: clamp(kc), s: 0.9 + 0.1 * clamp(kc) });
    chip(c, 'LINUX: MOSTLY TESTED ON X11', 1534, 205, { size: 26, line: rgb(AMBER, 0.9), col: AMBER, fill: 'rgba(3,9,15,0.85)', a: clamp(kc), s: 0.9 + 0.1 * clamp(kc) });
  }
  lab(c, 'TO MAKE IT ACT YOU NEED A MODEL: A CLOUD KEY, OR LOCAL OLLAMA', 960, 806, 28, MONOM, rgb(BONE, 0.9 * pr(t, P.e('bench', 0.15), P.e('bench', 0.75), ease.linear)), { align: 'center', sp: 2 });
}
void INK; void DISP; void lerp;
