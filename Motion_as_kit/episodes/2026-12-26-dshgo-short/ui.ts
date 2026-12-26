// The Short's screens, sized for a phone viewer: the computer's terminal, the phone's lock screen and the big approval card
// (recreated from the app's README screenshots and user guide; the plate tags them ILLUSTRATION). Pure functions of their state.
import { measure } from '@engine/type';
import { clamp, ease, TAU } from '@engine/util';
import { HEX } from '@engine/palette';
import { APP, BOLD, HEAVY, MED, MONO, MONOB, SANS, box, fit, rr, stamp, text } from './screens';
import { F } from '@engine/type';

type C = CanvasRenderingContext2D;

export const TERM_W = 900, TERM_H = 680;
export interface TermS {
  view: 'ask' | 'done' | 'next';
  /** result lines of the approved run shown so far (0..3) */
  run: number;
  /** 0..1: the question of the next request */
  ask: number;
  blink: boolean;
  /** the question has been lifted out into the capsule */
  lifted: boolean;
}

export function termScreen(c: C, s: TermS) {
  const W = TERM_W, H = TERM_H;
  c.fillStyle = '#0A1719'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#12292C'; c.fillRect(0, 0, W, 74);
  for (let i = 0; i < 3; i++) { c.fillStyle = ['#E8705A', '#F2B64C', '#7FCB8C'][i]!; c.beginPath(); c.arc(40 + i * 34, 37, 11, 0, TAU); c.fill(); }
  // DSH Go relays approvals for the sessions it runs (FACTS D26); Claude Code is one of them (D6)
  text(c, 'Claude Code · DSH Go session · ~/release', 146, 48, 30, MONO, '#8FB3AC');
  const L = (str: string, y: number, col: string, size = 34, fam = MONO) => text(c, str, 48, y, size, fam, col);
  L('> ship the 2.1.0 release', 138, '#F7F0E1', 36, MONOB);
  L('● Read CHANGELOG.md', 192, '#8FB3AC', 32);
  L('● Run flutter test  ✓ passed', 244, '#8FB3AC', 32);
  const next = s.view === 'next';
  L('● Needs permission to run:', 316, HEX.signal, 38, MONOB);
  box(c, 36, 342, W - 72, 128, 16, '#102326', '#2E5A5D', 3);
  if (next) {
    L('git push origin v2.1.0', 420, '#F7F0E1', 40);
  } else {
    L('python3 tooling/release_assets.py', 392, '#F7F0E1', 36);
    L('--verify dist/v2.1.0', 446, '#F7F0E1', 36);
  }
  if (s.view === 'done') {
    const lines: [string, number, number, string][] = [['✓ Allowed once', 538, 44, MONOB], ['✓ assets verified', 598, 38, MONO], ['✓ release tagged', 652, 38, MONO]];
    lines.forEach(([str, y, size, fam], i) => { if (s.run > i) L(str, y, HEX.acid, size, fam); });
    return;
  }
  const a = next ? clamp(s.ask) : 1;
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const q = 'Allow this command? (y/n)';
  if (s.lifted) { c.globalAlpha *= 0.25; }
  L(q, 562, '#FFFFFF', 46, MONOB);
  if (s.blink && !s.lifted) { c.fillStyle = HEX.signal; c.fillRect(48 + measure(q + ' ', MONOB, 46), 524, 24, 48); }
  c.globalAlpha = a;
  L('waiting for your answer', 630, '#8FB3AC', 32);
  c.restore();
}

export const PHONE_W = 600, PHONE_H = 1290;
export interface PhoneS {
  view: 'lock' | 'notif' | 'card' | 'done';
  /** 0..1: the notification dropping in */
  notif: number;
  /** the stamp on the mini card: age in seconds (negative = none) */
  stamp: number;
}

function statusBar(c: C) {
  text(c, '20:16', 40, 56, 28, MED, APP.text);
  for (let i = 0; i < 4; i++) { c.fillStyle = APP.text; c.fillRect(PHONE_W - 150 + i * 11, 56 - 8 - i * 5, 7, 8 + i * 5); }
  box(c, PHONE_W - 88, 36, 44, 22, 6, 'rgba(0,0,0,0)', APP.text, 2.5); c.fillStyle = APP.text; c.fillRect(PHONE_W - 84, 40, 30, 14);
}

export function phoneScreen(c: C, s: PhoneS) {
  const W = PHONE_W, H = PHONE_H;
  c.clearRect(0, 0, W, H);
  c.save(); rr(c, 0, 0, W, H, 62); c.clip();
  const g = c.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, '#1D3B45'); g.addColorStop(0.55, '#192436'); g.addColorStop(1, '#131722');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  statusBar(c);
  if (s.view === 'lock' || s.view === 'notif') {
    text(c, '20:16', W / 2, 340, 170, F.archivo(100, 300), '#F4F1EA', 'center');
    text(c, 'Sat 26 Dec', W / 2, 410, 40, MED, 'rgba(244,241,234,0.75)', 'center');
    const k = s.view === 'notif' ? clamp(s.notif) : 0;
    if (k > 0) {
      const y = 490 - (1 - ease.outBack(k)) * 120;
      c.save(); c.globalAlpha = clamp(k * 3);
      box(c, 20, y, W - 40, 276, 44, '#2C3146', '#8EA6F0', 4);
      box(c, 46, y + 28, 68, 68, 18, '#4D6BFE');
      text(c, 'DSH', 80, y + 72, 26, HEAVY, '#FFFFFF', 'center');
      text(c, 'DSH Go  ·  now', 134, y + 76, 38, BOLD, '#C3C8DA');
      text(c, 'A step needs', 44, y + 170, 56, BOLD, '#FFFFFF');
      text(c, 'your approval', 44, y + 236, 56, BOLD, '#FFFFFF');
      c.restore();
    }
    box(c, W / 2 - 110, H - 40, 220, 10, 5, 'rgba(255,255,255,0.7)');
  } else if (s.view === 'card') {
    text(c, 'ship the 2.1.0 release', 40, 150, 34, BOLD, APP.text);
    text(c, 'My PC  ·  waiting for you', 40, 196, 26, SANS, '#F2B54B');
    c.save(); c.translate(26, 300); c.scale(548 / CARD_W, 548 / CARD_W); approvalCard(c, { command: 0, reason: 0, press: s.stamp >= 0 ? 1 : 0, decline: 0 }); c.restore();
    if (s.stamp >= 0) stamp(c, W / 2, 610, 'ALLOWED', HEX.acid, s.stamp, -0.12, 78);
  } else {
    text(c, 'ship the 2.1.0 release', 40, 150, 34, BOLD, APP.text);
    text(c, 'My PC  ·  working', 40, 196, 26, SANS, APP.green);
    box(c, 30, 300, W - 60, 130, 34, '#2A3044');
    text(c, '✓ Allowed once', 70, 380, 40, BOLD, APP.green);
    ['Run flutter test', 'Run release_assets.py', 'Read CHANGELOG.md'].forEach((l, i) => text(c, l, 56, 510 + i * 70, 28, MONO, APP.dim));
  }
  c.restore();
}

export const CARD_W = 820, CARD_H = 704;
export interface CardS {
  /** 0..1 spotlight on the command box / the reason line */
  command: number; reason: number;
  /** 0..1 press of Allow once (0.5 = squished) */
  press: number;
  /** 0..1 highlight of Decline */
  decline: number;
  /** opacity of the "Allow all in this chat" line (hidden once an answer is stamped) */
  all?: number;
}
/** button centres (card coords), for the touch indicator and the tap zoom */
export const ALLOW_X = 599, DECLINE_X = 221, BUTTON_Y = 575;

/**
 * The chat approval card as the app draws it (approval_card.dart: title, description, command, reason, Decline | Allow once,
 * "Allow all in this chat" for an external agent), laid out tall for a phone viewer. Top-left at (0, 0).
 */
export function approvalCard(c: C, s: CardS) {
  const W = CARD_W, H = CARD_H;
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#30364A'); g.addColorStop(1, '#222634');
  rr(c, 0, 0, W, H, 42); c.fillStyle = g; c.fill(); c.lineWidth = 3.5; c.strokeStyle = '#8A7440'; c.stroke();
  box(c, 36, 38, 74, 74, 20, '#4A3C1E');
  text(c, '!', 73, 94, 52, HEAVY, APP.amber, 'center');
  text(c, 'Allow this command?', 132, 96, 55, BOLD, '#FFFFFF');
  text(c, 'Run release gate command', 40, 180, 42, SANS, APP.dim);

  // the command box
  const cm = clamp(s.command), rs = clamp(s.reason);
  const grow = (k: number, y: number) => { const s2 = 1 + 0.025 * Math.sin(Math.PI * clamp(k * 1.15)); c.translate(W / 2, y); c.scale(s2, s2); c.translate(-W / 2, -y); };
  c.save(); grow(cm, 318);
  box(c, 36, 214, W - 72, 206, 20, '#171A24', '#3A3F52', 2);
  if (cm > 0) { c.save(); c.globalAlpha *= cm; box(c, 36, 214, W - 72, 206, 20, HEX.bone, '#C2412A', 4); c.restore(); }
  const on = cm > 0.45, ink = on ? '#0C2327' : '#E8EAF2';
  text(c, '$', 66, 279, 44, MONO, on ? '#C2412A' : APP.dim);
  text(c, 'python3 tooling/', 119, 279, 44, MONO, ink);
  text(c, 'release_assets.py', 119, 337, 44, MONO, ink);
  text(c, '--verify dist/v2.1.0', 119, 395, 44, MONO, ink);
  c.restore();
  // the reason, small, under it
  c.save(); grow(rs, 466);
  if (rs > 0) { c.save(); c.globalAlpha *= rs; box(c, 24, 436, W - 48, 62, 16, HEX.bone, '#C2412A', 4); c.restore(); }
  const why = 'Check the release files before publishing';
  text(c, why, 40, 478, fit(why, SANS, 36, W - 82), SANS, rs > 0.45 ? '#0C2327' : '#A7AEC4');
  c.restore();

  const by = 522, bh = 106, bw = 362;
  const d = clamp(s.decline);
  box(c, 36, by, bw, bh, 53, d > 0.05 ? '#55312F' : '#2E3347', d > 0.05 ? HEX.ember : '#636B8C', 3 + 4 * d);
  text(c, 'Decline', 36 + bw / 2, by + 69, 46, BOLD, '#FFFFFF', 'center');
  // Allow once, squished while pressed
  const p = clamp(s.press), ax = W - 36 - bw;
  const sq = 1 - 0.07 * Math.sin(Math.PI * clamp(p * 1.2));
  c.save(); c.translate(ax + bw / 2, by + bh / 2); c.scale(sq, sq); c.translate(-(ax + bw / 2), -(by + bh / 2));
  box(c, ax, by, bw, bh, 53, p > 0.15 ? '#D3DEFF' : APP.blue);
  text(c, 'Allow once', ax + bw / 2, by + 69, 46, BOLD, '#0E1530', 'center');
  c.restore();
  c.save(); c.globalAlpha *= s.all ?? 1;
  text(c, 'Allow all in this chat', W / 2, 674, 34, MED, APP.amber, 'center');
  c.restore();
}

/** The same card squeezed into a paper slip for the capsule: a title and a green or coral band. */
export function miniSlip(c: C, x: number, y: number, label: string, col: string, w: number, rot: number, a = 1) {
  c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha *= a;
  c.fillStyle = 'rgba(0,0,0,0.35)'; rr(c, -w / 2 + 4, -36 + 8, w, 72, 12); c.fill();
  box(c, -w / 2, -36, w, 72, 12, '#F6EDD7');
  c.fillStyle = col; c.fillRect(-w / 2, -36, 16, 72);
  text(c, label, 10, 13, 36, BOLD, '#0C2327', 'center');
  c.restore();
}
