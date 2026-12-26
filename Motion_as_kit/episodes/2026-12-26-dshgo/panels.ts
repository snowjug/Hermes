// 2D layer of the DSH Go video: headlines, the approval card, name plates, labels, the proof card, the catch slips and the
// hive overlay. Pure functions of time; the word times come in as anchors.
import { measure } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';
import { HEX } from '@engine/palette';
import * as S from '@ep/screens';
import { APP, BOLD, HEAVY, MED, MONOB, SANS, WIDE, text, box, rr, fit, badge, chip } from '@ep/screens';
import { CELLS, CLUSTERS, HIVE_WORKING } from '@ep/world';

type C = CanvasRenderingContext2D;
export type Anchors = Record<string, number>;
const BONE = HEX.bone, BRASS = HEX.signal, RED = HEX.ember, GREEN = HEX.acid;

const pop = (t: number, at: number, d = 0.32) => (t < at ? 0 : ease.outBack(clamp((t - at) / d)));
const fade = (t: number, a: number, b: number, fi = 0.16, fo = 0.16) => clamp((t - a) / fi) * clamp((b - t) / fo);

/** "ILLUSTRATION" tag for recreated screens. */
export function illu(c: C, x: number, y: number, a = 1, note = 'ILLUSTRATION') {
  if (a <= 0) return;
  c.save(); c.globalAlpha *= a;
  const w = measure(note, BOLD, 26, 3) + 34;
  box(c, x - w / 2, y - 22, w, 44, 10, 'rgba(20,13,8,0.82)', 'rgba(181,159,134,0.7)', 2);
  text(c, note, x, y + 9, 26, BOLD, '#D9C5A8', 'center', 3);
  c.restore();
}

function shadowText(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'center', sp = 0) {
  c.save(); c.shadowColor = 'rgba(0,0,0,0.65)'; c.shadowBlur = 24; c.shadowOffsetY = 6;
  text(c, s, x, y, size, fam, col, align, sp);
  c.restore();
}

/** Hook: the typed headline over the computer (frame 0 already shows whole words). */
export function hook(c: C, t: number, A: Anchors) {
  const out = clamp((t - A.l1! + 0.25) / 0.2);
  if (out >= 1) return;
  c.save(); c.globalAlpha = 1 - out;
  const words = ['YOUR', 'AGENT', 'IS', 'WAITING.'];
  const size = 100;
  const widths = words.map((w) => measure(w, HEAVY, size, 2));
  const gap = 30;
  let x = 960 - (widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1)) / 2;
  // the payoff word punches on frame 0 and again as the voice says it (growing right, never into "IS")
  const punch = (at: number, amp: number) => (t >= at ? amp * (1 - ease.outCubic(clamp((t - at) / 0.3))) : 0);
  words.forEach((w, i) => {
    c.save(); c.translate(x, 182);
    if (i === 3) { const s = 1 + punch(0, 0.12) + punch(A.waiting!, 0.1); c.scale(s, s); }
    shadowText(c, w, widths[i]! / 2, 0, size, HEAVY, i === 3 ? RED : BONE, 'center', 2);
    c.restore();
    x += widths[i]! + gap;
  });
  c.restore();
}

/** Line 2: "you're nowhere near your desk". */
export function away(c: C, t: number, A: Anchors, deskXY: [number, number], phoneXY: [number, number]) {
  const a = fade(t, A.l1! + 0.05, A.dsh! - 0.15);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const k = ease.inOutCubic(clamp((t - A.l1! - 0.1) / 1.0));
  const x0 = deskXY[0], x1 = phoneXY[0], y = 930 - 40;
  c.strokeStyle = BRASS; c.lineWidth = 6; c.setLineDash([18, 16]); c.lineDashOffset = -t * 60;
  c.beginPath(); c.moveTo(x0, y); c.lineTo(lerp(x0, x1, k), y); c.stroke(); c.setLineDash([]);
  for (const [x, s2] of [[x0, 'your desk'], [x1, 'you']] as const) {
    c.fillStyle = BRASS; c.beginPath(); c.arc(x, y, 14, 0, TAU); c.fill();
    if (x === x0 || k > 0.96) chip(c, x, y - 70, s2, { size: 36, line: BRASS });
  }
  const s2 = pop(t, A.nowhere!, 0.3);
  if (s2 > 0) {
    c.save(); c.translate(960, 190); c.scale(0.7 + 0.3 * s2, 0.7 + 0.3 * s2); c.globalAlpha *= clamp(s2 * 2);
    shadowText(c, "YOU'RE NOT THERE", 0, 0, 104, HEAVY, BONE, 'center', 2);
    c.restore();
  }
  c.restore();
}

/** The name, as the capsule flies: DSH Go and the project's tagline, above the tube. */
export function nameCard(c: C, t: number, A: Anchors) {
  // in on "Run it through", gone before the camera swings the phone across it
  const a = fade(t, A.dsh! - 0.05, A.phone! - 0.1, 0.12, 0.2);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const k = pop(t, A.dsh! - 0.05, 0.42);
  c.translate(960, 196 + (1 - k) * -60);
  shadowText(c, 'DSH Go', 0, 0, 160, HEAVY, BONE, 'center', 1);
  const u = ease.outCubic(clamp((t - A.dsh! - 0.15) / 0.4));
  c.fillStyle = RED; c.fillRect(-260 * u, 28, 520 * u, 9);
  shadowText(c, 'your AI agents, in your pocket', 0, 92, 42, MED, '#EAD9BC', 'center');
  c.restore();
}

/** The approval card, big: rows light as they are named, then the taps and stamps. */
export function card(c: C, t: number, A: Anchors) {
  const a0 = A.l3! - 0.1, a1 = A.tap2! + 0.06;
  const second = t >= a1;
  const a = second ? fade(t, a1, A.l5! - 0.05, 0.1, 0.12) : fade(t, a0, A.carries! + 0.15, 0.14, 0.1);
  if (a <= 0) return;
  const k = second ? pop(t, a1, 0.3) : pop(t, a0, 0.45);
  const hl = (at: number, to: number) => (t >= at - 0.06 && t < to ? clamp((t - at + 0.06) / 0.1) : t >= to ? clamp(1 - (t - to) / 0.15) : 0);
  const st: S.CardState = {
    command: second ? 0 : hl(A.cmd!, A.why! - 0.06),
    reason: second ? 0 : hl(A.why!, A.tap1! - 0.1),
  };
  if (!second && t >= A.allow! - 0.06) { st.press = 'allow'; st.k = clamp((t - A.allow! + 0.06) / 0.5); }
  if (second && t >= A.decline! - 0.06) { st.press = 'decline'; st.k = clamp((t - A.decline! + 0.06) / 0.5); }
  c.save();
  c.globalAlpha = a;
  const held = t - (second ? a1 : a0);
  c.translate(1346, 486 + (1 - k) * 80 + Math.sin(held * 1.4) * 4);
  const grow = 1.04 * (0.92 + 0.08 * k) * (1 + 0.04 * clamp(held / 3));
  c.scale(grow, grow);
  c.translate(-S.CARD_W / 2, -S.CARD_H / 2);
  c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 50; c.shadowOffsetY = 24;
  rr(c, 0, 0, S.CARD_W, S.CARD_H, 34); c.fillStyle = '#262B3A'; c.fill();
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  S.approvalCard(c, st);
  c.restore();
  // the session it belongs to
  c.save(); c.globalAlpha = a;
  chip(c, 1346, 158, 'Claude Code, running in DSH Go', { size: 32, line: BRASS });
  c.restore();
  // finger taps
  const sx = (x: number) => 1346 + 1.04 * (x - S.CARD_W / 2), sy = (y: number) => 486 + 1.04 * (y - S.CARD_H / 2);
  const tap = (at: number, x: number, y: number) => {
    const u = (t - at) / 0.45;
    if (u < -0.6 || u > 1) return;
    const ap = clamp((u + 0.6) / 0.6);
    c.save(); c.globalAlpha = a * clamp(ap * 2) * clamp((1 - u) * 3);
    const fy = y + (1 - ease.outCubic(ap)) * 110 + 26;
    c.fillStyle = 'rgba(255,236,214,0.9)'; c.beginPath(); c.arc(x, fy, 30, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(20,13,8,0.6)'; c.lineWidth = 4; c.stroke();
    if (u > 0 && u < 0.7) { c.strokeStyle = '#FFFFFF'; c.globalAlpha = a * (1 - u / 0.7); c.lineWidth = 7; c.beginPath(); c.arc(x, y, 36 + 90 * u, 0, TAU); c.stroke(); }
    c.restore();
  };
  if (!second) tap(A.allow! - 0.02, sx(760), sy(426));
  else tap(A.decline! - 0.02, sx(160), sy(426));
  // the verdict lands under the card, clear of the buttons and the reason, and leaves with it
  c.save(); c.globalAlpha = a;
  if (!second) S.stamp(c, 1346, 862, 'ALLOWED ONCE', GREEN, t - A.once!, -0.08, 72);
  else S.stamp(c, 1346, 862, 'DECLINED', RED, t - A.doesnt! + 0.05, 0.07, 80);
  c.restore();
  illu(c, 1720, 80, a);
}

/** After "carries on": the label over the terminal. */
export function resumed(c: C, t: number, A: Anchors) {
  const a = fade(t, A.carries! + 0.2, A.tap2! + 0.02, 0.1, 0.06);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const k = pop(t, A.carries! + 0.2, 0.25);
  c.translate(960, 150); c.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
  shadowText(c, 'IT CARRIES ON', 0, 0, 96, HEAVY, GREEN, 'center', 2);
  c.restore();
  illu(c, 1780, 110, a);
}

/** Line 6: what it is, then the agents as brass name plates. */
export function roster(c: C, t: number, A: Anchors) {
  const a = fade(t, A.l5! - 0.05, A.l6! - 0.05, 0.14, 0.18);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const out1 = clamp((t - A.began! + 0.25) / 0.2);
  if (out1 < 1) {
    c.save(); c.globalAlpha *= 1 - out1;
    // the headline waits for the camera to clear the phone's clock
    const k = pop(t, A.l5! + 0.3, 0.35);
    c.save(); c.globalAlpha *= clamp((t - A.l5! - 0.3) / 0.12);
    shadowText(c, 'DSH Go', 610, 300 + (1 - k) * 40, 170, HEAVY, BONE);
    c.restore();
    const tags: [string, number, string][] = [['FREE', A.free!, GREEN], ['OPEN SOURCE', A.open!, BRASS], ['COMMUNITY APP', A.community!, BONE]];
    tags.forEach(([s2, at, col], i) => {
      const p = pop(t, at - 0.05, 0.3);
      if (p > 0) chip(c, 610, 430 + i * 112, s2, { size: 54, scale: p, line: col, col, fill: 'rgba(20,13,8,0.9)' });
    });
    c.restore();
  }
  const plate = (label: string, id: string, at: number, row: number) => {
    const p = pop(t, at - 0.08, 0.34);
    if (p <= 0) return;
    const y = 190 + row * 132;
    c.save(); c.translate(600 + (1 - p) * -150, y); c.globalAlpha *= clamp(p * 2.5);
    c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 22; c.shadowOffsetY = 8;
    const g = c.createLinearGradient(0, -52, 0, 52); g.addColorStop(0, '#E8B766'); g.addColorStop(0.5, '#C68E45'); g.addColorStop(1, '#9E6E33');
    box(c, -360, -52, 720, 104, 20, '#000000'); c.fillStyle = g; rr(c, -360, -52, 720, 104, 20); c.fill();
    c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.lineWidth = 3; c.strokeStyle = '#6E4A20'; rr(c, -348, -40, 696, 80, 12); c.stroke();
    for (const sx of [-326, 326]) { c.fillStyle = '#6E4A20'; c.beginPath(); c.arc(sx, 0, 9, 0, TAU); c.fill(); }
    badge(c, -260, 0, 32, id);
    text(c, label, -205, 18, fit(label, WIDE, 50, 500), WIDE, '#22140A');
    c.restore();
  };
  plate('DeepSeek Harness', 'dsh', A.harness!, 0);
  plate('Claude Code', 'claude', A.claude!, 1);
  plate('Codex', 'codex', A.codex!, 2);
  plate('+ Gemini CLI, OpenCode…', 'gemini', A.more!, 3);
  const p = pop(t, A.one! - 0.05, 0.3);
  if (p > 0) chip(c, 600, 760, 'all from one chat screen', { size: 46, scale: p, line: BRASS });
  c.restore();
}

/** Line 7: the engine runs on the phone. */
export function onPhone(c: C, t: number, A: Anchors) {
  const a = fade(t, A.l6! - 0.05, A.l7! - 0.1, 0.14, 0.1);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const k = pop(t, A.l6! + 0.2, 0.32);
  if (k > 0) { c.save(); c.translate(430, 420); c.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k); shadowText(c, 'RUNS ON', 0, 0, 104, HEAVY, BONE); shadowText(c, 'THE PHONE', 0, 110, 104, HEAVY, GREEN); c.restore(); }
  chip(c, 430, 640, 'models come from your provider', { size: 36, a: clamp((t - A.l6! - 0.4) / 0.2), line: BRASS });
  illu(c, 1760, 110, 1);
  c.restore();
}

/** Line 8: phone control, with the sensitive steps blocked. */
export function control(c: C, t: number, A: Anchors) {
  const a = fade(t, A.l7! - 0.02, A.l8! - 0.02, 0.12, 0.12);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const k = pop(t, A.control!, 0.32);
  if (k > 0 && t < A.passwords! - 0.1) {
    c.save(); c.translate(1300, 400); c.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
    shadowText(c, 'PHONE CONTROL', 0, 0, 92, HEAVY, BONE);
    shadowText(c, 'optional: you switch it on', 0, 82, 40, MED, '#EAD9BC');
    c.restore();
  }
  const p = pop(t, A.passwords! - 0.08, 0.32);
  if (p > 0) {
    c.save(); c.translate(1300, 380);
    const s = (0.75 + 0.25 * p) * (1 + 0.04 * clamp((t - A.blocked!) / Math.max(0.1, A.l8! - A.blocked!)));
    c.scale(s, s);
    shadowText(c, 'PASSWORDS', 0, 0, 112, HEAVY, BONE);
    shadowText(c, '& PAYMENTS', 0, 118, 112, HEAVY, BONE);
    const q = pop(t, A.blocked! - 0.08, 0.3);
    if (q > 0) chip(c, 0, 230, 'BLOCKED BY DEFAULT', { size: 56, scale: q, line: RED, col: '#FFD9CC', fill: 'rgba(60,20,12,0.94)' });
    c.restore();
  }
  illu(c, 1760, 110, 1);
  c.restore();
}

/** Line 9: SSH or scan a code. */
export function connect(c: C, t: number, A: Anchors, phoneXY: [number, number], pcXY: [number, number]) {
  const a = fade(t, A.l8! + 0.15, A.l9! - 0.02, 0.2, 0.14);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  // the two ends are named first, then step aside for the pairing details
  const named = clamp((A.pair! - 0.1 - t) / 0.2);
  const p = pop(t, A.computer!, 0.3);
  if (p > 0 && named > 0) chip(c, pcXY[0], 150, 'your computer', { size: 44, scale: p, line: BRASS, a: named });
  if (named > 0) chip(c, phoneXY[0], 150, 'your phone', { size: 44, line: BRASS, a: named });
  const s2 = pop(t, A.ssh! - 0.05, 0.3);
  if (s2 > 0) chip(c, 960, 205, 'SSH', { size: 64, scale: s2, line: GREEN, col: GREEN, fam: HEAVY });
  const lan = pop(t, A.pair! - 0.05, 0.3);
  if (lan > 0) chip(c, 960, 880, 'same Wi-Fi: scan to pair, elsewhere: DSH Remote or a relay', { size: 34, scale: lan, line: BRASS });
  const sc = clamp((t - A.scanning!) / 0.9);
  if (sc > 0 && sc < 1) {
    const x = pcXY[0], y = pcXY[1];
    c.strokeStyle = GREEN; c.lineWidth = 5;
    const h = 170, yy = y - h + 2 * h * Math.abs(((sc * 2) % 2) - 1);
    c.beginPath(); c.moveTo(x - h, yy); c.lineTo(x + h, yy); c.stroke();
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      c.beginPath(); c.moveTo(x + dx * (h + 18), y + dy * (h - 40)); c.lineTo(x + dx * (h + 18), y + dy * (h + 18)); c.lineTo(x + dx * (h - 40), y + dy * (h + 18)); c.stroke();
    }
  }
  const done = pop(t, A.scanning!, 0.3);
  if (done > 0) chip(c, 960, 760, 'end-to-end encrypted', { size: 46, scale: done, line: GREEN, col: '#E8FFE0' });
  illu(c, 1780, 70, 1);
  c.restore();
}

/** Line 10: steer or queue. */
export function steer(c: C, t: number, A: Anchors) {
  const a = fade(t, A.l9! - 0.02, A.l10! - 0.1, 0.12, 0.12);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const asked = fade(t, A.l9! + 0.4, A.steer! - 0.1, 0.12, 0.12);
  if (asked > 0) { c.save(); c.globalAlpha *= asked; shadowText(c, 'CHANGED YOUR MIND?', 560, 190, 72, HEAVY, BONE); c.restore(); }
  const big = (s2: string, sub: string, at: number, y: number, col: string) => {
    const p = pop(t, at - 0.08, 0.3);
    if (p <= 0) return;
    c.save(); c.translate(560, y); c.scale(0.7 + 0.3 * p, 0.7 + 0.3 * p);
    shadowText(c, s2, 0, 0, 128, HEAVY, col);
    shadowText(c, sub, 0, 66, 40, MED, '#EAD9BC');
    c.restore();
  };
  big('STEER', 'it reads your note at the next step', A.steer!, 320, BRASS);
  big('QUEUE', 'or it waits for the next turn', A.queue!, 620, BONE);
  illu(c, 1780, 110, 1);
  c.restore();
}

/** Hive overlay: badges on the tiles, cluster names, the one queue. `project` maps world to screen. */
export function hive(c: C, t: number, A: Anchors, project: (x: number, y: number, z: number) => [number, number], unit: number, inAt: number[]) {
  const a = fade(t, A.l10! - 0.04, A.l12! - 0.05, 0.1, 0.15);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  CELLS.forEach((cell, i) => {
    const k = clamp((t - inAt[cell.cluster]! - 0.05 * (i % 6) - 0.25) / 0.25);
    if (k <= 0) return;
    const [x, y] = project(cell.x, cell.y, 0.32 + 0.05 * Math.sin(t * 1.3 + i));
    badge(c, x, y, unit * 0.34 * ease.outBack(k), cell.id);
    if (HIVE_WORKING.has(i) && t > A.ask! - 0.4) {
      c.strokeStyle = APP.amber; c.lineWidth = 5; c.beginPath(); c.arc(x, y, unit * 0.5, t * 4 + i, t * 4 + i + 1.8); c.stroke();
    }
  });
  CLUSTERS.forEach((cl, j) => {
    const k = pop(t, inAt[j]! + 0.35, 0.3);
    if (k <= 0) return;
    const [x, y] = project(cl.x + cl.label[0], cl.y + cl.label[1], 0.3);
    chip(c, x, y, cl.name, { size: 34, scale: k, line: BRASS, a: clamp(k * 1.6 - 0.6) });
  });
  const ask = fade(t, A.l10! - 0.02, A.hive! - 0.12, 0.12, 0.12);
  if (ask > 0) {
    const k = pop(t, A.l10!, 0.3);
    c.save(); c.translate(960, 230); c.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k); c.globalAlpha *= ask;
    shadowText(c, 'MORE THAN ONE MACHINE?', 0, 0, 92, HEAVY, BONE, 'center', 1);
    c.restore();
  }
  const title = pop(t, A.hive! - 0.05, 0.3);
  if (title > 0 && t < A.l11! + 0.05) {
    c.save(); c.translate(960, 120); c.scale(0.8 + 0.2 * title, 0.8 + 0.2 * title); c.globalAlpha *= clamp(title * 2) * clamp((A.l11! + 0.05 - t) / 0.2);
    shadowText(c, 'AGENT HIVE', 0, 0, 84, HEAVY, BONE, 'center', 3);
    c.restore();
  }
  const q = fade(t, A.l11! + 0.05, A.waiting11! - 0.1);
  if (q > 0) {
    const k = pop(t, A.l11! + 0.05, 0.3);
    c.save(); c.globalAlpha *= q;
    chip(c, 960, 100, 'agents can ask each other questions', { size: 44, scale: k, line: BRASS });
    c.restore();
  }
  const qa = A.waiting11! - 0.2;
  const s2 = pop(t, qa, 0.4);
  if (s2 > 0) {
    c.save(); c.translate(1630 + (1 - s2) * 180, 650); c.globalAlpha *= clamp(s2 * 2);
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
    box(c, -260, -230, 520, 460, 34, '#262B3A'); c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.lineWidth = 2.5; c.strokeStyle = APP.blue; rr(c, -260, -230, 520, 460, 34); c.stroke();
    text(c, 'Waiting for you', -224, -166, 42, BOLD, APP.text);
    const items: [string, string, string][] = [['claude', 'Claude Code', 'run a command'], ['codex', 'Codex', 'edit a file'], ['dsh', 'DSH', 'run the tests']];
    items.forEach(([id, name, what], i) => {
      const p = pop(t, qa + 0.25 + i * 0.22, 0.3);
      if (p <= 0) return;
      const y = -108 + i * 112;
      c.save(); c.translate((1 - p) * 200, 0); c.globalAlpha *= clamp(p * 2);
      box(c, -234, y, 468, 96, 22, '#1F2330');
      badge(c, -184, y + 48, 27, id);
      text(c, name, -140, y + 42, 29, BOLD, APP.text);
      text(c, what, -140, y + 76, 23, SANS, APP.dim);
      chip(c, 112, y + 48, 'Deny', { size: 22, fill: '#2D3140', col: APP.text });
      chip(c, 188, y + 48, 'Allow', { size: 22, fill: APP.blue, col: '#111A33' });
      c.restore();
    });
    c.restore();
    const big = pop(t, A.waiting11! - 0.05, 0.3);
    if (big > 0) chip(c, 960, 100, 'one queue for waiting commands', { size: 46, scale: big, line: GREEN, col: '#E8FFE0' });
  }
  illu(c, 1780, 110, 1);
  c.restore();
}

/** Line 13: the proof card (stars and licence, dated). */
export function proof(c: C, t: number, A: Anchors) {
  const a = fade(t, A.l12! - 0.05, A.l13! - 0.04, 0.14, 0.14);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const k = pop(t, A.l12!, 0.4);
  c.translate(960, 470 + (1 - k) * 80);
  // a slow push-in so the card is never a flat still
  const near = 1 + 0.05 * clamp((t - A.l12!) / Math.max(0.1, A.l13! - A.l12!));
  c.scale(near, near);
  c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 50; c.shadowOffsetY = 26;
  box(c, -640, -330, 1280, 640, 34, '#FBF6EC');
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  text(c, 'github.com/ccch1mneyyy/dsh-Go', -580, -250, 40, MONOB, '#3B2A1C');
  text(c, 'DSH Go: your AI agents, in your pocket', -580, -180, 40, MED, '#5A4634');
  text(c, 'community client · unofficial', -580, -124, 34, SANS, '#7A6450');
  const star = (x: number, y: number, r: number, col: string) => {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(an) * rad, y + Math.sin(an) * rad); }
    c.closePath(); c.fill();
  };
  const f = Math.round(t * 30) / 30;
  const count = lerp(0, 78.1, ease.outCubic(clamp((f - A.l12!) / (A.n75! + 0.55 - A.l12!))));
  star(-520, 30, 62, '#E0A030');
  text(c, `${count.toFixed(1)}k`, -430, 76, 140, HEAVY, '#1F140B');
  text(c, 'stars on GitHub', -430, 130, 36, MED, '#5A4634');
  const ring = (x: number, y: number, rx: number, ry: number, at: number) => {
    const u = ease.inOutCubic(clamp((t - at) / 0.35));
    if (u <= 0) return;
    c.strokeStyle = RED; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.ellipse(x, y, rx, ry, -0.04, -Math.PI / 2, -Math.PI / 2 + TAU * u * 1.04); c.stroke();
  };
  ring(-262, 52, 306, 124, A.stars!);
  text(c, 'LICENCE', 90, -26, 34, BOLD, '#7A6450', 'left', 4);
  text(c, 'AGPL-3.0', 90, 82, 86, HEAVY, '#1F140B');
  ring(316, 52, 268, 66, A.agpl!);
  text(c, 'as of 26 December 2026', -580, 262, 32, SANS, '#7A6450');
  text(c, '3.3k forks', 460, 262, 32, MED, '#5A4634', 'right');
  c.restore();
}

/** Lines 14-15: the honest catch, as slips stamped onto the table. */
export function catchPanel(c: C, t: number, A: Anchors) {
  const a = fade(t, A.l13! - 0.04, A.l15! - 0.04, 0.1, 0.14);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const slip = (at: number, x: number, y: number, rot: number, head: string, sub: string) => {
    const p = clamp((t - at + 0.1) / 0.3);
    if (p <= 0) return;
    const e = ease.outBack(p);
    S.slip(c, x, y - (1 - e) * 140, 720, 190, rot * e, () => {
      text(c, head, 0, -6, fit(head, HEAVY, 62, 660), HEAVY, '#2A1A0E', 'center');
      text(c, sub, 0, 56, fit(sub, MED, 34, 660), MED, '#6A503A', 'center');
    }, clamp(p * 3));
  };
  const page2 = clamp((t - A.iphone! + 0.3) / 0.25);
  if (page2 < 1) {
    c.save(); c.globalAlpha *= 1 - page2; c.translate(-page2 * 90, 0);
    slip(A.unofficial!, 580, 470, -0.03, 'UNOFFICIAL', 'a community app, not a DeepSeek product');
    slip(A.bring!, 1360, 560, 0.028, 'YOUR OWN KEY', 'API key or subscription: the provider bills you');
    c.restore();
  }
  if (page2 > 0) {
    slip(A.iphone!, 520, 400, -0.025, 'iPHONE: SIGN IT', 'the iOS build is unsigned');
    slip(A.iphone! + 1.0, 1400, 430, 0.02, 'KEEP IT RUNNING', 'alerts need the app running and connected');
    slip(A.ds14!, 520, 660, 0.018, 'DEVELOPER PREVIEW', 'DeepSeek Harness, not security audited');
    slip(A.so14!, 1400, 690, -0.012, 'READ, THEN TAP', 'read every command before you tap Allow');
  }
  const st = t - A.catch!;
  if (st >= 0 && t < A.unofficial! - 0.15) {
    S.stamp(c, 960, 400, 'THE CATCH', RED, st, -0.07, 150);
  } else if (st >= 0) {
    S.stamp(c, 960, 150, 'THE CATCH', RED, 1, -0.04, 64);
  }
  c.restore();
}

/** Line 16: the payoff line. */
export function outro(c: C, t: number, A: Anchors, end: number) {
  const a = fade(t, A.l15! - 0.02, end + 1, 0.14, 0.1);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const k = pop(t, A.agents!, 0.4);
  if (k > 0) {
    c.save(); c.translate(540, 330); c.scale(0.75 + 0.25 * k, 0.75 + 0.25 * k);
    shadowText(c, 'YOUR AGENTS,', 0, 0, 88, HEAVY, BONE);
    const p = pop(t, A.pocket! - 0.15, 0.3);
    if (p > 0) shadowText(c, 'IN YOUR POCKET.', 0, 108, 88, HEAVY, BRASS);
    c.restore();
    chip(c, 540, 560, 'DSH Go · free and open source', { size: 40, a: clamp((t - A.pocket!) / 0.3), line: BRASS });
  }
  c.restore();
}
