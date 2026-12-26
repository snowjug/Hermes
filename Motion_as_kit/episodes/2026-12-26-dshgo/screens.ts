// The screens of the DSH Go video: the computer's terminal, the phone app views (recreated from the README screenshots and the
// user guide, tagged ILLUSTRATION by the plate) and the big approval card. Plain Canvas2D, pure functions of their state.
import { font, measure, F } from '@engine/type';
import { clamp, ease, lerp, TAU } from '@engine/util';
import { HEX } from '@engine/palette';

type C = CanvasRenderingContext2D;
export const SANS = F.archivo(100, 500);
export const MED = F.archivo(100, 700);
export const BOLD = F.archivo(100, 800);
export const WIDE = F.archivo(112, 800);
export const HEAVY = F.archivo(112, 900);
export const COND = F.archivo(75, 800);
export const MONO = F.mono(500);
export const MONOB = F.mono(700);

export const APP = {
  bg: '#1B1E29', bg2: '#20232F', card: '#282C3A', line: '#383D4F', text: '#E8EAF2', dim: '#9BA1B5',
  blue: '#9DB4F5', blueDeep: '#35508F', green: '#86CF9B', red: '#F08A7B', amber: '#F2B54B',
};

export const AGENTS: { id: string; name: string; sub: string; col: string; mark: string }[] = [
  { id: 'dsh', name: 'DSH', sub: 'Built into DSH Go', col: '#4D6BFE', mark: 'D' },
  { id: 'claude', name: 'Claude Code', sub: 'Anthropic coding agent', col: '#D9775A', mark: 'C' },
  { id: 'codex', name: 'Codex', sub: 'OpenAI coding agent', col: '#7C6CF2', mark: 'Cx' },
  { id: 'agy', name: 'Antigravity', sub: 'Google coding agent', col: '#2F9E8F', mark: 'A' },
  { id: 'gemini', name: 'Gemini CLI', sub: 'Google', col: '#5B86D6', mark: 'G' },
  { id: 'opencode', name: 'OpenCode', sub: 'Open-source agent', col: '#77808F', mark: 'O' },
  { id: 'qwen', name: 'Qwen Code', sub: 'Qwen', col: '#8A63D2', mark: 'Q' },
  { id: 'goose', name: 'Goose', sub: 'Open-source agent', col: '#A8876A', mark: 'Go' },
  { id: 'pi', name: 'Pi', sub: 'Open-source agent', col: '#3F4454', mark: 'π' },
];

export function rr(c: C, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); }
export function box(c: C, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string, lw = 2) {
  rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill();
  if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
}
export function text(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  if (sp) c.letterSpacing = `${sp}px`;
  c.fillText(s, align === 'center' && sp ? x + sp / 2 : x, y);
  if (sp) c.letterSpacing = '0px';
  c.textAlign = 'left';
}
export function fit(s: string, fam: string, size: number, max: number) {
  const w = measure(s, fam, size);
  return w > max ? size * (max / w) : size;
}
/** An agent's letter badge (never a brand logo). */
export function badge(c: C, x: number, y: number, r: number, id: string, a = 1) {
  const g = AGENTS.find((q) => q.id === id) ?? AGENTS[0]!;
  c.save(); c.globalAlpha *= a;
  box(c, x - r, y - r, 2 * r, 2 * r, r * 0.55, g.col);
  text(c, g.mark, x, y + r * 0.34, g.mark.length > 1 ? r * 0.86 : r * 1.08, BOLD, '#FFFFFF', 'center');
  c.restore();
}

function statusBar(c: C, W: number, time = '20:16') {
  text(c, time, 40, 54, 26, MED, APP.text);
  for (let i = 0; i < 4; i++) { c.fillStyle = APP.text; c.fillRect(W - 150 + i * 11, 54 - 8 - i * 5, 7, 8 + i * 5); }
  box(c, W - 88, 34, 44, 22, 6, 'transparent', APP.text, 2.5); c.fillStyle = APP.text; c.fillRect(W - 84, 38, 30, 14); c.fillRect(W - 43, 40, 4, 10);
}
function header(c: C, W: number, title: string, sub: string, subCol = APP.green) {
  box(c, 28, 84, 66, 66, 33, APP.card, APP.line);
  c.strokeStyle = APP.text; c.lineWidth = 3.5;
  for (const dy of [-10, 0, 10]) { c.beginPath(); c.moveTo(46, 117 + dy); c.lineTo(76, 117 + dy); c.stroke(); }
  box(c, 110, 84, W - 140, 66, 33, APP.card, APP.line);
  const sz = fit(title, BOLD, 27, W - 190);
  text(c, title, 134, 113, sz, BOLD, APP.text);
  c.fillStyle = subCol; c.beginPath(); c.arc(140, 133, 6, 0, TAU); c.fill();
  text(c, sub, 154, 140, 20, SANS, APP.dim);
}
function composer(c: C, W: number, H: number, hint: string, stop = false) {
  box(c, 24, H - 118, W - 48, 80, 40, APP.card, APP.line);
  c.strokeStyle = APP.text; c.lineWidth = 4;
  c.beginPath(); c.moveTo(50, H - 78); c.lineTo(78, H - 78); c.moveTo(64, H - 92); c.lineTo(64, H - 64); c.stroke();
  text(c, hint, 100, H - 70, 25, SANS, APP.dim);
  c.fillStyle = APP.blue; c.beginPath(); c.arc(W - 68, H - 78, 28, 0, TAU); c.fill();
  c.fillStyle = APP.bg;
  if (stop) c.fillRect(W - 79, H - 89, 22, 22);
  else { c.beginPath(); c.moveTo(W - 68, H - 94); c.lineTo(W - 56, H - 80); c.lineTo(W - 80, H - 80); c.fill(); c.fillRect(W - 72, H - 82, 8, 20); }
}
function base(c: C, W: number, H: number) {
  c.clearRect(0, 0, W, H);
  c.save(); rr(c, 0, 0, W, H, 62); c.clip();
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#222739'); g.addColorStop(1, '#171A24');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.restore();
}

export interface TermState {
  /** 0..1 typing of the command the agent wants to run */
  typed: number;
  /** show the permission question */
  ask: number;
  /** seconds on the waiting clock (null = not waiting) */
  wait: number | null;
  /** 0..1 output after an approval */
  run: number;
  /** 0..1 after a decline */
  declined: number;
  blink: boolean;
}
const CMD1 = 'python3 tooling/release_assets.py';
const CMD2 = '--verify dist/v2.1.0';

/** The agent's terminal on the computer (a generic agent CLI; the header names the session's agent, FACTS D6/D26). */
export function terminal(c: C, W: number, H: number, s: TermState) {
  c.fillStyle = '#100C09'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#1D1612'; c.fillRect(0, 0, W, 64);
  for (let i = 0; i < 3; i++) { c.fillStyle = ['#E0604F', '#E7A94F', '#7FBF6A'][i]!; c.beginPath(); c.arc(34 + i * 30, 32, 9, 0, TAU); c.fill(); }
  text(c, 'Claude Code · DSH Go session · ~/release', 130, 42, 26, MONO, '#A8937E');
  const L = (s2: string, y: number, col: string, fam = MONO, size = 34) => text(c, s2, 44, y, size, fam, col);
  L('> ship the 2.1.0 release', 128, '#F3E9D8', MONOB);
  L('● Read  CHANGELOG.md', 190, '#B8A58E');
  L('● Run   flutter test   ✓ tests passed', 246, '#B8A58E');
  L('● Needs permission to run:', 316, HEX.signal, MONOB);
  const n = Math.round((CMD1.length + CMD2.length) * clamp(s.typed));
  box(c, 36, 344, W - 72, 126, 14, '#1B130D', '#4B3421', 3);
  text(c, CMD1.slice(0, n), 70, 396, 34, MONO, '#F6EAD6');
  text(c, CMD2.slice(0, Math.max(0, n - CMD1.length)), 70, 444, 34, MONO, '#F6EAD6');
  if (s.run > 0) {
    const out = ['✓ Allowed once', '✓ assets verified', '✓ release tagged'];
    out.forEach((o, i) => { if (s.run > i * 0.3) L(o, 536 + i * 56, HEX.acid, i === 0 ? MONOB : MONO); });
  } else if (s.declined > 0) {
    L('✗ Declined: that command did not run', 536, HEX.ember, MONOB);
    if (s.declined > 0.4) L('> the agent is told you said no', 592, '#B8A58E');
  } else if (s.ask > 0) {
    const a = clamp(s.ask * 3);
    c.save(); c.globalAlpha = a;
    L('Allow this command?  (y/n)', 540, '#F3E9D8', MONOB, 38);
    if (s.blink) { c.fillStyle = HEX.signal; c.fillRect(44 + measure('Allow this command?  (y/n) ', MONOB, 38), 508, 20, 40); }
    c.restore();
  }
  if (s.wait !== null) {
    const m = Math.floor(s.wait / 60), sec = Math.floor(s.wait % 60);
    box(c, W - 404, 7, 380, 50, 25, '#43190F', HEX.ember, 3);
    text(c, `waiting  ${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`, W - 214, 43, 32, MONOB, '#FFD9CC', 'center');
  }
}

export interface CardState {
  /** highlight of the command well and of the reason line, 0..1 each */
  command: number; reason: number;
  /** which button is being pressed, and how far (0..1) */
  press?: 'allow' | 'decline';
  k?: number;
  /** pending pulse of the header */
  pulse?: number;
}
export const CARD_W = 920, CARD_H = 548;

/** The chat approval card as the app draws it (approval_card.dart: title, description, command, reason, Decline | Allow once,
 *  "Allow all in this chat" for an external agent). Top-left at (0,0). */
export function approvalCard(c: C, s: CardState) {
  const W = CARD_W, H = CARD_H;
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2D3244'); g.addColorStop(1, '#232733');
  rr(c, 0, 0, W, H, 34); c.fillStyle = g; c.fill(); c.lineWidth = 3; c.strokeStyle = '#8A7440'; c.stroke();
  box(c, 36, 34, 58, 58, 16, '#4A3C1E');
  text(c, '!', 65, 78, 42, HEAVY, APP.amber, 'center');
  text(c, 'Allow this command?', 116, 78, 44, BOLD, APP.text);
  if (s.pulse) { c.save(); c.globalAlpha = 0.6 * s.pulse; rr(c, 0, 0, W, H, 34); c.lineWidth = 6 + 8 * s.pulse; c.strokeStyle = APP.amber; c.stroke(); c.restore(); }
  text(c, 'Run release gate command', 40, 146, 34, SANS, APP.dim);
  if (s.command > 0) { c.save(); c.globalAlpha = s.command; box(c, 26, 162, W - 52, 140, 22, '#3A4260', APP.blue, 4); c.restore(); }
  box(c, 40, 176, W - 80, 112, 16, '#171A24', '#3A3F52', 2);
  text(c, '$', 66, 224, 34, MONO, APP.dim);
  text(c, 'python3 tooling/release_assets.py', 102, 224, 34, MONO, APP.text);
  text(c, '  --verify dist/v2.1.0', 102, 270, 34, MONO, APP.text);
  if (s.reason > 0) { c.save(); c.globalAlpha = s.reason; box(c, 26, 306, W - 52, 58, 16, '#3A4260', APP.blue, 3); c.restore(); }
  text(c, 'Check the release files before publishing', 42, 346, 30, SANS, s.reason > 0.5 ? APP.text : '#7E859B');
  const press = (which: 'allow' | 'decline') => (s.press === which ? clamp(s.k ?? 0) : 0);
  const btn = (label: string, x: number, w: number, fill: string, col: string, p: number, line?: string) => {
    const sq = p > 0 && p < 0.35 ? 1 - 0.07 * Math.sin((p / 0.35) * Math.PI) : 1;
    c.save(); c.translate(x + w / 2, 426); c.scale(sq, sq); c.translate(-(x + w / 2), -426);
    box(c, x, 384, w, 84, 42, fill, line, 3);
    text(c, label, x + w / 2, 439, 36, BOLD, col, 'center');
    if (p > 0 && p < 1) { c.strokeStyle = col; c.globalAlpha = 1 - p; c.lineWidth = 6; rr(c, x - 24 * p, 384 - 24 * p, w + 48 * p, 84 + 48 * p, 42 + 24 * p); c.stroke(); }
    c.restore();
  };
  btn('Decline', 40, 410, press('decline') > 0.15 ? '#5A2E2A' : '#2D3140', APP.text, press('decline'), '#596079');
  btn('Allow once', 470, 410, press('allow') > 0.15 ? '#C9D6FF' : APP.blue, '#111A33', press('allow'));
  text(c, 'Allow all in this chat', W / 2, 514, 28, MED, APP.amber, 'center');
}

/** A rubber stamp that slams on at age 0. */
export function stamp(c: C, x: number, y: number, label: string, col: string, age: number, rot = -0.12, size = 96) {
  if (age < 0) return;
  const k = clamp(age / 0.16);
  const s = 1 + 1.1 * (1 - ease.outCubic(k)) + (age > 0.16 ? 0.06 * Math.exp(-(age - 0.16) * 14) * Math.sin((age - 0.16) * 40) : 0);
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.globalAlpha *= clamp(age / 0.05);
  const w = measure(label, HEAVY, size, size * 0.08) + size * 0.9, h = size * 1.55;
  c.lineWidth = size * 0.1; c.strokeStyle = col; rr(c, -w / 2, -h / 2, w, h, size * 0.22); c.stroke();
  c.lineWidth = size * 0.035; rr(c, -w / 2 + size * 0.14, -h / 2 + size * 0.14, w - size * 0.28, h - size * 0.28, size * 0.14); c.stroke();
  c.globalAlpha *= 0.14; c.fillStyle = col; rr(c, -w / 2, -h / 2, w, h, size * 0.22); c.fill(); c.globalAlpha /= 0.14;
  text(c, label, 0, size * 0.36, size, HEAVY, col, 'center', size * 0.08);
  c.restore();
}

export type PhoneView = 'idle' | 'card' | 'agents' | 'engine' | 'control' | 'hosts' | 'queue' | 'home';
export interface PhoneState {
  card?: CardState;
  /** generic 0..n counters for the view */
  k?: number;
  /** phone control: the switch (0..1) and how many finished steps are listed (0..2) */
  on?: number;
  acts?: number;
  /** tap position for phone control (screen px) */
  tap?: [number, number, number];
  stamp?: { label: string; col: string; age: number };
}

/** The task and the agent's steps so far, above the approval card. */
function chatRows(c: C) {
  box(c, 140, 200, 430, 118, 30, '#2A3044');
  text(c, 'Ship the 2.1.0 release', 170, 248, 27, SANS, APP.text);
  text(c, 'once the tests pass.', 170, 286, 27, SANS, APP.text);
  [['Read', 'CHANGELOG.md'], ['Run', 'flutter test'], ['Wait', 'for your permission']].forEach(([a, b], i) => {
    box(c, 30, 360 + i * 66, 44, 44, 12, i === 2 ? '#4A3A1E' : APP.card);
    text(c, a!, 92, 390 + i * 66, 26, MED, APP.text); text(c, b!, 190, 390 + i * 66, 24, MONO, i === 2 ? APP.amber : APP.dim);
  });
}

/** The phone control switch and its setup, as the app shows it (docs screenshot f-phone). */
function controlScreen(c: C, W: number, H: number, s: PhoneState) {
  const on = clamp(s.on ?? 0), acts = s.acts ?? 0;
  c.fillStyle = APP.card; c.beginPath(); c.arc(62, 128, 32, 0, TAU); c.fill();
  text(c, '←', 62, 141, 36, MED, APP.text, 'center');
  text(c, 'Phone control', 40, 222, 50, BOLD, APP.text);
  text(c, 'Reads the screen and taps for you. Stop anytime.', 40, 262, 23, SANS, APP.dim);
  box(c, 22, 292, W - 44, 112, 34, APP.card, on > 0.5 ? APP.blue : APP.line, 2.5);
  box(c, 56, 320, 38, 58, 9, '#3C5796'); c.strokeStyle = APP.blue; c.lineWidth = 4; c.beginPath(); c.arc(75, 349, 10, 0, TAU); c.stroke();
  text(c, 'Phone control', 116, 342, 32, BOLD, APP.text);
  text(c, on > 0.5 ? 'Ready to control your phone' : 'Off', 116, 378, 23, SANS, APP.dim);
  box(c, 466, 324, 90, 50, 25, on > 0.5 ? '#9DB4F5' : '#3A3F52');
  c.fillStyle = on > 0.5 ? '#F4F7FF' : '#9AA1B5'; c.beginPath(); c.arc(491 + 40 * on, 349, 20, 0, TAU); c.fill();
  text(c, 'Setup', 40, 452, 26, BOLD, APP.dim);
  box(c, 22, 470, W - 44, 190, 34, APP.card);
  [['Accessibility service', 'Ready to read the screen and tap', 'On'], ['Notifications', 'Used for approvals and stopping', 'Allowed']].forEach(([a, b, v], i) => {
    const y = 488 + i * 88;
    c.fillStyle = on > 0.5 ? '#5F8F6E' : '#4A5064'; c.beginPath(); c.arc(66, y + 34, 18, 0, TAU); c.fill();
    text(c, '✓', 66, y + 43, 24, BOLD, '#10160F', 'center');
    text(c, a!, 104, y + 30, 28, MED, APP.text); text(c, b!, 104, y + 62, 20, SANS, APP.dim);
    text(c, v!, W - 50, y + 44, 23, BOLD, APP.green, 'right');
  });
  text(c, 'Recent actions', 40, 712, 26, BOLD, APP.dim);
  if (acts > 0) box(c, 22, 732, W - 44, 30 + Math.min(2, Math.ceil(acts)) * 100, 34, APP.card);
  [['Set an alarm for 7:30', 'Clock · Open app · 20:40'], ['New event "Dentist, Fri…', 'Calendar · Tap · 20:41']].forEach(([a, b], i) => {
    const p = clamp(acts - i);
    if (p <= 0) return;
    const y = 748 + i * 100 + (1 - ease.outCubic(p)) * 24;
    c.save(); c.globalAlpha *= p;
    text(c, '✓', 62, y + 50, 34, BOLD, APP.green, 'center');
    text(c, a!, 100, y + 36, 27, MED, APP.text); text(c, b!, 100, y + 68, 21, SANS, APP.dim);
    text(c, 'Executed', W - 46, y + 52, 20, MED, APP.green, 'right');
    c.restore();
  });
  const sheet = clamp(s.k ?? 0);
  if (sheet > 0) {
    c.save(); c.translate(0, (1 - ease.outCubic(sheet)) * 640);
    box(c, 0, 690, W, H - 660, 44, '#232735', APP.line);
    box(c, W / 2 - 40, 710, 80, 8, 4, APP.line);
    text(c, 'Confirmation', 40, 782, 36, BOLD, APP.text);
    box(c, 22, 808, W - 44, 236, 32, APP.card);
    [['Always ask', 'Asks before a new app or sending'], ['This task', 'Asks once per task'], ['Always skip', 'Acts without asking']].forEach(([a, b], i) => {
      const y = 826 + i * 72;
      text(c, a!, 56, y + 30, 27, MED, APP.text); text(c, b!, 56, y + 58, 19, SANS, APP.dim);
      if (i === 0) text(c, '✓', W - 60, y + 42, 32, BOLD, APP.blue, 'center');
    });
    box(c, 22, 1066, W - 44, 130, 26, '#4A3A1E', APP.amber, 3);
    ['Passwords, verification codes,', 'payments and system settings', 'are up to you'].forEach((l, i) => text(c, l, 46, 1102 + i * 36, 27, BOLD, '#FFE9C2'));
    c.restore();
  }
}

/** The phone app, 600 x 1290 canvas. */
export function phone(c: C, view: PhoneView, s: PhoneState = {}) {
  const W = 600, H = 1290;
  base(c, W, H);
  c.save(); rr(c, 0, 0, W, H, 62); c.clip();
  statusBar(c, W);
  if (view === 'idle') {
    header(c, W, 'ship the 2.1.0 release', 'My PC · waiting for you', APP.amber);
    chatRows(c);
    composer(c, W, H, 'Message Claude Code…', true);
  } else if (view === 'card') {
    header(c, W, 'ship the 2.1.0 release', 'My PC · waiting for you', APP.amber);
    chatRows(c);
    const declined = clamp(s.k ?? 0);
    if (declined > 0) {
      c.save(); c.globalAlpha *= declined;
      box(c, 24, 586, W - 48, 76, 20, '#3A1D18', HEX.ember, 3);
      text(c, '✗ Declined: that command did not run', W / 2, 634, 27, BOLD, '#FFC9B8', 'center');
      c.restore();
    }
    c.save(); c.translate(24, 720); c.scale(552 / CARD_W, 552 / CARD_W); approvalCard(c, s.card ?? { command: 0, reason: 0 }); c.restore();
    if (s.stamp) stamp(c, 300, 560, s.stamp.label, s.stamp.col, s.stamp.age, -0.1, 62);
    composer(c, W, H, 'Message Claude Code…');
  } else if (view === 'agents') {
    text(c, 'Agents', 40, 170, 56, BOLD, APP.text);
    text(c, 'This phone · 7 ready', 40, 214, 26, SANS, APP.dim);
    const list = ['dsh', 'claude', 'codex', 'agy', 'gemini', 'opencode', 'pi'];
    const shown = s.k ?? list.length;
    box(c, 22, 250, W - 44, 30 + list.length * 112, 34, APP.card);
    list.forEach((id, i) => {
      const a = clamp(shown - i);
      if (a <= 0) return;
      const y = 265 + i * 112 + (1 - ease.outCubic(a)) * 30;
      c.save(); c.globalAlpha *= a;
      badge(c, 84, y + 52, 32, id);
      const g = AGENTS.find((q) => q.id === id)!;
      text(c, g.name, 136, y + 46, 32, MED, APP.text);
      text(c, g.sub, 136, y + 80, 22, SANS, APP.dim);
      c.fillStyle = APP.green; c.beginPath(); c.arc(W - 140, y + 54, 7, 0, TAU); c.fill();
      text(c, 'Chat', W - 120, y + 63, 24, BOLD, APP.blue);
      c.restore();
    });
  } else if (view === 'engine') {
    text(c, 'Local engine', 40, 170, 52, BOLD, APP.text);
    box(c, 22, 220, W - 44, 170, 34, APP.card);
    c.fillStyle = APP.green; c.beginPath(); c.arc(68, 278, 12, 0, TAU); c.fill();
    text(c, 'Running', 96, 290, 36, BOLD, APP.green);
    text(c, 'DeepSeek Harness on this phone', 46, 350, 27, SANS, APP.text);
    const t2 = s.k ?? 0;
    for (const [cx, cy, r, dir] of [[220, 640, 130, 1], [405, 760, 86, -1.5], [250, 870, 66, 2]] as const) {
      c.save(); c.translate(cx, cy); c.rotate(dir * t2 * 1.2);
      c.fillStyle = APP.blueDeep; c.beginPath();
      const teeth = Math.round(r / 9);
      for (let i = 0; i < teeth * 2; i++) { const a = (i / (teeth * 2)) * TAU, rad = i % 2 ? r : r * 0.82; c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); c.lineTo(Math.cos(a + 0.6 / teeth) * rad, Math.sin(a + 0.6 / teeth) * rad); }
      c.closePath(); c.fill();
      c.fillStyle = '#171A24'; c.beginPath(); c.arc(0, 0, r * 0.36, 0, TAU); c.fill();
      c.restore();
    }
    badge(c, 220, 640, 42, 'dsh');
    box(c, 40, 1010, W - 80, 150, 24, '#141720', APP.line);
    const logs = ['$ dsh web', 'engine ready', 'workspace /root/workspace'];
    logs.forEach((l, i) => text(c, l, 62, 1052 + i * 42, 24, MONO, i === 0 ? APP.text : APP.dim));
  } else if (view === 'control') {
    controlScreen(c, W, H, s);
    if (s.tap) { const [tx, ty, k] = s.tap; c.strokeStyle = '#FFFFFF'; c.globalAlpha = clamp(1 - k); c.lineWidth = 6; c.beginPath(); c.arc(tx, ty, 20 + 60 * k, 0, TAU); c.stroke(); c.globalAlpha = 0.9 * clamp(1 - k * 0.6); c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.arc(tx, ty, 24, 0, TAU); c.fill(); c.globalAlpha = 1; }
  } else if (view === 'hosts') {
    header(c, W, 'Fix the double login', 'My PC', APP.green);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, 160, W, H);
    box(c, 0, 560, W, H - 540, 48, '#232735', APP.line);
    box(c, W / 2 - 40, 582, 80, 8, 4, APP.line);
    text(c, 'Switch host', 40, 660, 40, BOLD, APP.text);
    const rows: [string, string, string][] = [['This phone', 'DSH on this phone', 'Running'], ['My PC', 'SSH · me@192.168.1.20', 'Connected'], ['Studio Mac', 'Remote · macOS', 'Online']];
    const sel = Math.round(s.k ?? 1);
    box(c, 22, 690, W - 44, 400, 36, APP.card);
    rows.forEach(([a, b, d], i) => {
      const y = 712 + i * 124;
      if (i === sel) box(c, 34, y, W - 68, 112, 26, '#343A52', APP.blue, 2.5);
      box(c, 56, y + 30, i === 0 ? 34 : 52, i === 0 ? 56 : 44, 8, 'transparent', APP.text, 3);
      text(c, a, 134, y + 52, 32, BOLD, APP.text); text(c, b, 134, y + 88, 22, SANS, APP.dim);
      c.fillStyle = APP.green; c.beginPath(); c.arc(W - 196, y + 56, 7, 0, TAU); c.fill();
      text(c, d, W - 180, y + 65, 24, MED, APP.text);
    });
  } else if (view === 'queue') {
    header(c, W, 'Oct spending', 'Generating', '#7C84A8');
    box(c, 150, 210, 420, 150, 30, '#2A3044');
    ["Turn this month's spending", 'into a table and a chart.'].forEach((l, i) => text(c, l, 182, 262 + i * 40, 27, SANS, APP.text));
    [['Thinking', 'The statement is a CSV…'], ['Read', 'statement-oct.csv'], ['Run', 'python3 make_sheet.py'], ['Run', 'python3 make_chart.py']].forEach(([a, b], i) => {
      box(c, 30, 410 + i * 64, 42, 42, 12, APP.card); text(c, a!, 90, 440 + i * 64, 25, MED, APP.text); text(c, b!, 230, 440 + i * 64, 22, MONO, APP.dim);
    });
    const q = clamp(s.k ?? 0);
    if (q > 0) {
      c.save(); c.globalAlpha *= clamp(q * 3); c.translate((1 - ease.outBack(q)) * 160, 0);
      box(c, 160, 700, 410, 120, 30, '#2A3044');
      text(c, 'Also, how much more', 192, 750, 27, SANS, APP.text); text(c, 'than September?', 192, 790, 27, SANS, APP.text);
      text(c, 'Queued · Next turn', 40, 870, 23, MED, APP.dim);
      text(c, 'Send now', 290, 870, 23, BOLD, APP.blue); text(c, 'Steer instead', 408, 870, 23, BOLD, APP.blue);
      c.restore();
    }
    box(c, 28, H - 210, W - 56, 72, 36, APP.card, APP.line);
    text(c, 'Run', 58, H - 164, 26, BOLD, APP.text); text(c, 'python3 make_chart.py', 122, H - 164, 23, MONO, APP.dim);
    composer(c, W, H, 'Generating · Type to steer', true);
  } else {
    text(c, '20:16', W / 2, 330, 150, F.archivo(100, 300), APP.text, 'center');
    text(c, 'Sat 26 Dec', W / 2, 390, 34, MED, APP.dim, 'center');
    // the notification drops in when k runs 0..1 (already there when k is not given)
    const arrived = clamp(s.k ?? 1);
    if (arrived > 0) {
      c.save(); c.globalAlpha *= clamp(arrived * 3); c.translate(0, (1 - ease.outBack(arrived)) * -90);
      box(c, 34, 520, W - 68, 150, 36, '#2D3244', APP.blue, 2.5);
      box(c, 70, 562, 62, 62, 18, '#4D6BFE');
      text(c, 'DSH', 101, 601, 23, BOLD, '#FFFFFF', 'center');
      text(c, 'DSH Go', 156, 578, 26, BOLD, APP.dim);
      text(c, 'A step needs your approval', 156, 626, 30, BOLD, APP.text);
      c.restore();
    }
  }
  c.restore();
}

/** A pill with a soft drop shadow, used for labels on the 3D scene. */
export function chip(c: C, x: number, y: number, s: string, o: { size?: number; fill?: string; col?: string; line?: string; a?: number; scale?: number; fam?: string; sp?: number } = {}) {
  const size = o.size ?? 30, fam = o.fam ?? BOLD, sp = o.sp ?? 0;
  const w = measure(s, fam, size, sp) + size * 1.3, h = size * 1.85;
  c.save(); c.translate(x, y); if (o.scale !== undefined) c.scale(o.scale, o.scale); c.globalAlpha *= o.a ?? 1;
  c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 18; c.shadowOffsetY = 6;
  box(c, -w / 2, -h / 2, w, h, h / 2, o.fill ?? 'rgba(24,17,11,0.92)');
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  if (o.line) { c.lineWidth = 2.5; c.strokeStyle = o.line; rr(c, -w / 2, -h / 2, w, h, h / 2); c.stroke(); }
  text(c, s, 0, size * 0.35, size, fam, o.col ?? '#F5ECDC', 'center', sp);
  c.restore();
  return w;
}

/** A paper slip (the capsule's message) with torn edge and a ribbon tab; centred at (x, y). */
export function slip(c: C, x: number, y: number, w: number, h: number, rot: number, draw: () => void, a = 1) {
  c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha *= a;
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 30; c.shadowOffsetY = 14;
  c.beginPath(); c.moveTo(-w / 2, -h / 2);
  c.lineTo(w / 2, -h / 2); c.lineTo(w / 2, h / 2 - 10);
  for (let px = w / 2; px >= -w / 2; px -= 22) c.lineTo(px, h / 2 - ((Math.round((px + w) / 22) % 2) ? 0 : 12));
  c.closePath(); c.fillStyle = '#F4E8CF'; c.fill();
  c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.fillStyle = HEX.ember; c.fillRect(-w / 2, -h / 2, w, 14);
  c.translate(0, 0);
  draw();
  c.restore();
}

export const lerp2 = (a: [number, number], b: [number, number], k: number): [number, number] => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
