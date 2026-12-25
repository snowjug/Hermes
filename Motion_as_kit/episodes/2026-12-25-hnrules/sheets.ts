// Canvas textures of the desk sheets (recreated, illustrative: invented story titles and user names, no HN or YC logo).
// Every sheet has a print layer (what a visitor sees) and an ink layer (the list's rules, shown under the UV torch).
import { clamp, ease, hash, lerp } from '@engine/util';
import { F, font, measure } from '@engine/type';

export type C = CanvasRenderingContext2D;
export type A = Record<string, number>;

export const B8 = F.archivo(100, 900), B7 = F.archivo(100, 700), B5 = F.archivo(100, 500), B3 = F.archivo(100, 300);
export const NAR = F.archivo(75, 700), IT = F.archivoItalic(100, 800), MONO = F.mono(500), MONOB = F.mono(700);
export const PAPER = '#F3EFE2', INK = '#1C1B22', GREY = '#7C7983', FAINT = '#C9C5BA', ORANGE = '#FF6600';
export const UVV = '#B18CFF', GLOW = '#8DFFB5', PINK = '#FF7AC0', AMBER = '#FFC24A';
export const XRED = '#CC1010', RG = '#005A00', RR = '#BE2828';

export function txt(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, align: CanvasTextAlign = 'left', sp = 0) {
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic'; c.letterSpacing = `${sp}px`;
  c.fillText(s, x, y); c.letterSpacing = '0px'; c.textAlign = 'left';
}
export function box(c: C, x: number, y: number, w: number, h: number, r: number, fill?: string, line?: string, lw = 3) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(); }
}
const tri = (c: C, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.7); c.lineTo(x - r, y + r * 0.7); c.closePath(); c.fill(); };

/** A glowing label in invisible ink: a dark tag with neon lettering, so it reads on any paper under the torch. */
export function ink(c: C, s: string, x: number, y: number, size: number, col: string, k = 1, align: 'left' | 'center' | 'right' = 'left') {
  if (k <= 0) return;
  c.save();
  const w = measure(s, IT, size) + size * 0.9, h = size * 1.5;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  c.globalAlpha = clamp(k);
  c.translate(x0 + w / 2, y - size * 0.35); c.scale(0.86 + 0.14 * ease.outBack(clamp(k)), 0.86 + 0.14 * ease.outBack(clamp(k))); c.translate(-(x0 + w / 2), -(y - size * 0.35));
  c.shadowColor = col; c.shadowBlur = size * 0.55;
  box(c, x0, y - size * 1.05, w, h, size * 0.3, 'rgba(19,10,40,0.94)', col, Math.max(3, size * 0.07));
  c.shadowBlur = size * 0.3;
  txt(c, s, x0 + size * 0.45, y, size, IT, col);
  c.restore();
}
/** A hand-drawn-like arrow in invisible ink. */
export function inkArrow(c: C, x0: number, y0: number, x1: number, y1: number, col: string, k = 1, lw = 7) {
  if (k <= 0) return;
  const u = ease.outCubic(clamp(k));
  const x = lerp(x0, x1, u), y = lerp(y0, y1, u);
  const mx = (x0 + x1) / 2 + (y1 - y0) * 0.18, my = (y0 + y1) / 2 - (x1 - x0) * 0.18;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.shadowColor = col; c.shadowBlur = 18;
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(lerp(x0, mx, u), lerp(y0, my, u), x, y); c.stroke();
  const a = Math.atan2(y - my, x - mx);
  c.beginPath(); c.moveTo(x - 26 * Math.cos(a - 0.45), y - 26 * Math.sin(a - 0.45)); c.lineTo(x, y); c.lineTo(x - 26 * Math.cos(a + 0.45), y - 26 * Math.sin(a + 0.45)); c.stroke();
  c.restore();
}

/** Paper background with fibres, drawn once per sheet. */
export function paper(w: number, h: number, seed: number, tone = PAPER) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  g.fillStyle = tone; g.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 900; i++) {
    g.fillStyle = hash(i, seed, 1) > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(90,70,40,0.07)';
    g.fillRect(hash(i, seed, 2) * w, hash(i, seed, 3) * h, 2 + 5 * hash(i, seed, 4), 1.5);
  }
  const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(70,50,20,0.14)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  return cv;
}

// ------------------------------------------------------------ front page
export interface Story { t: string; pts: number; com: number; by: string; age: string; dom: string }
export const STORIES: Story[] = [
  { t: 'Show HN: A database in a single file', pts: 312, com: 148, by: 'new_here_42', age: '3 hours', dom: 'example.org' },
  { t: 'A short history of the floppy disk', pts: 87, com: 41, by: 'mlind', age: '5 hours', dom: 'example.net' },
  { t: 'Why our build got 10x slower', pts: 412, com: 506, by: 'tern_ops', age: '10 hours', dom: 'example.com' },
  { t: 'Ask HN: What did you learn this year?', pts: 256, com: 140, by: 'paperclip7', age: '6 hours', dom: '' },
  { t: 'Renaming 10,000 files safely', pts: 64, com: 22, by: 'okapi_k7', age: '4 hours', dom: 'example.org' },
  { t: 'Reading a 1994 modem manual', pts: 133, com: 57, by: 'rvdm_k7', age: '8 hours', dom: 'example.net' },
  { t: 'Show HN: My weekend ray tracer', pts: 41, com: 9, by: 'lumen_k', age: '1 hour', dom: 'example.com' },
];
export const POOL_STORY: Story = { t: 'Notes on a very small compiler', pts: 12, com: 1, by: 'halfbyte_k7', age: 'just now', dom: 'example.org' };
export const FP = { w: 2560, h: 1580, top: 214, row: 190 };

const unfiltered = (t: number, a: A) => ease.inOutQuad(clamp((t - a.sw3! + 0.3) / 0.35));

/** the row slot of every story at time t (fractions while moving); -1 = hidden */
export function frontSlots(t: number, a: A): number[] {
  const slot = [0, 1, 2, 3, 4, 5, 6];
  const move = (i: number, to: number, at: number, d = 0.7) => { const k = ease.inOutQuad(clamp((t - at) / d)); slot[i] = lerp(slot[i]!, to, k); };
  if (t < a.back3!) {
    // the popular story sinks, the others close the gap
    move(2, 6, a.sinks! - 0.05, 0.7);
    for (const i of [3, 4, 5, 6]) move(i, i - 1, a.sinks! - 0.05, 0.7);
  }
  if (t >= a.sw2! - 0.3 && t < a.back3!) {
    // over 100 points: the small ones leave first, then the rest move up; the filter is off again on /pool
    const order = [0, 3, 5, 2];
    const k = ease.inOutQuad(clamp((t - a.disappear! - 0.1) / 0.55)) * (1 - unfiltered(t, a));
    order.forEach((i, n) => { slot[i] = lerp(slot[i]!, n, k); });
  }
  if (t >= a.second! - 0.25 && t < a.back3!) {
    // the second-chance story takes rank 5: everything from there moves down one, the last row leaves the page
    const p = ease.inOutQuad(clamp((t - a.second! + 0.25) / 0.4));
    slot.forEach((s, i) => { if (s >= 3.5) slot[i] = s + p; });
  }
  if (t >= a.flameAt!) {
    // flame war: the story with more comments than points is pushed down
    const k = ease.inOutQuad(clamp((t - a.flame! - 0.15) / 0.9));
    slot[2] = lerp(2, 5, k);
    for (const i of [3, 4, 5]) slot[i] = lerp(i, i - 1, k);
  }
  return slot;
}

export interface FrontState { xmas: number; greenBy: number; blackBar: number; poolIn: number; heat: number; ranksFrom: number }

export function drawFront(c: C, bg: HTMLCanvasElement, t: number, a: A, st: FrontState) {
  c.drawImage(bg, 0, 0);
  // top bar (Christmas: dark red), text only
  const bar = st.xmas > 0 ? mixHex(ORANGE, XRED, st.xmas) : ORANGE;
  box(c, 60, 56, FP.w - 120, 140, 10, bar);
  if (st.blackBar > 0) { c.fillStyle = '#0b0b0b'; c.fillRect(60, 56, (FP.w - 120) * ease.outCubic(st.blackBar), 34); }
  txt(c, 'Hacker News', 110, 150, 80, B8, '#14100c');
  txt(c, 'new | past | comments | ask | show | jobs | submit', 790, 146, 46, B5, '#2a1708');
  txt(c, 'login', FP.w - 120, 146, 46, B5, '#2a1708', 'right');
  const slot = frontSlots(t, a);
  const gone = t >= a.disappear! - 0.4 && t < a.back3!;
  // the story that moves is drawn last, on its own card, so it never collides with the rows it passes
  const sinking = t >= a.sinks! - 0.1 && t < a.sinks! + 0.9;
  const order = [0, 1, 3, 4, 5, 6, 2];
  order.forEach((i) => {
    const s = STORIES[i]!;
    let alpha = 1, dx = 0;
    if (gone && [1, 4, 6].includes(i)) {
      // the small stories come back once the others have made room
      const k = ease.inQuad(clamp((t - a.disappear! + 0.4 - [1, 4, 6].indexOf(i) * 0.08) / 0.34)) * (1 - ease.outCubic(clamp((t - a.sw3! + 0.06) / 0.28)));
      alpha = 1 - k; dx = -260 * k;
    }
    alpha *= 1 - clamp(slot[i]! - 6);
    if (alpha <= 0) return;
    const y = FP.top + slot[i]! * FP.row;
    c.save(); c.globalAlpha = alpha; c.translate(dx, 0);
    if (i === 2 && sinking) {
      c.save(); c.shadowColor = 'rgba(40,0,0,0.35)'; c.shadowBlur = 36; c.shadowOffsetY = 16;
      box(c, 80, y - 8, FP.w - 160, FP.row - 14, 16, '#FBE3DE'); c.restore();
    }
    if (i === 2 && st.heat > 0) box(c, 80, y - 10, FP.w - 160, FP.row - 16, 16, `rgba(229,72,77,${0.22 * st.heat})`);
    const rank = Math.round(slot[i]!) + 1;
    const rankOn = st.xmas > 0.5 && st.ranksFrom > 0;
    const rankCol = rankOn ? (rank % 2 === 1 ? RR : RG) : GREY;
    txt(c, `${rank}.`, 190, y + 80, rankOn ? 66 : 58, rankOn ? B8 : B5, rankCol, 'right');
    tri(c, 232, y + 58, 17, '#9a9aa0');
    txt(c, s.t, 280, y + 80, 74, B5, INK);
    if (s.dom) txt(c, `(${s.dom})`, 280 + measure(s.t, B5, 74) + 24, y + 78, 40, B3, GREY);
    const meta = `${s.pts} points by `;
    txt(c, meta, 282, y + 146, 46, B3, GREY);
    let x = 282 + measure(meta, B3, 46);
    // the top story's author is a new account: green for every visitor, before and after
    if (i === 0 && st.greenBy > 0) box(c, x - 8, y + 106, measure(s.by, B3, 46) + 16, 52, 8, `rgba(60,150,60,${0.22 * st.greenBy})`);
    txt(c, s.by, x, y + 146, 46, B3, i === 0 ? '#3C963C' : GREY);
    x += measure(s.by, B3, 46);
    const tail = `  ${s.age} ago  |  ${s.com} comments`;
    txt(c, tail, x, y + 146, 46, i === 2 && st.heat > 0.5 ? B7 : B3, i === 2 && st.heat > 0.5 ? '#C2262C' : GREY);
    c.restore();
  });
  // the second-chance story drops into the lower half
  if (st.poolIn > 0) {
    const k = ease.outCubic(st.poolIn);
    const y = FP.top + 4 * FP.row - 70 * (1 - k);
    c.save(); c.globalAlpha = Math.min(1, st.poolIn * 2.5);
    c.save(); c.shadowColor = 'rgba(40,20,0,0.35)'; c.shadowBlur = 40; c.shadowOffsetY = 18;
    box(c, 80, y - 6, FP.w - 160, FP.row - 14, 16, '#FFF6D8'); c.restore();
    txt(c, '5.', 190, y + 80, 58, B5, GREY, 'right'); tri(c, 232, y + 58, 17, '#9a9aa0');
    txt(c, POOL_STORY.t, 280, y + 80, 74, B5, INK);
    txt(c, `${POOL_STORY.pts} points by ${POOL_STORY.by} ${POOL_STORY.age}`, 282, y + 146, 46, B3, GREY);
    c.restore();
  }
}

/** ink on the front page: [x, y, size, colour, text, when (beat key)] */
export function frontInk(c: C, t: number, a: A, st: FrontState) {
  c.clearRect(0, 0, FP.w, FP.h);
  const k = (at: number, d = 0.35) => clamp((t - at) / d);
  // the reveal set (beat 3, and again in the before/after at the end): each rule sits beside the story it is about,
  // wherever that story is (the popular one has sunk to the bottom by beat 3)
  if ((t >= a.now! - 0.25 && t < a.sw2! - 0.3) || t >= a.outroAt! - 0.75) {
    const slot = frontSlots(t, a);
    const fy = FP.top + slot[2]! * FP.row;
    ink(c, 'rule of thumb: flame-war', 1560, fy + 160, 62, PINK, 1);
    inkArrow(c, 1545, fy + 135, 1400, fy + 125, PINK, 1);
    ink(c, 'flag: 31 karma', 2000, FP.top + slot[0]! * FP.row + 95, 62, GLOW, 1);
    ink(c, 'green = new account', 1450, FP.top + slot[0]! * FP.row + 185, 54, GLOW, 1);
    ink(c, '/over?points=100', 1850, FP.top + 4 * FP.row + 100, 62, UVV, 1);
    ink(c, '/pool: second chance', 1820, FP.top + slot[6]! * FP.row + 110, 62, AMBER, 1); // beside the 41-point story
    ink(c, 'no link? ranked lower', 1580, FP.top + slot[3]! * FP.row + 110, 60, UVV, 1);
    ink(c, 'top bar colour: 251 karma', 1630, 160, 48, AMBER, 1);
  }
  // beat 6: the filter
  if (t >= a.sw2! - 0.3 && t < a.sw3! - 0.3) {
    ink(c, 'news.ycombinator.com/over?points=100', 720, 164, 70, GLOW, k(a.sw2! + 0.55));
    ink(c, 'only 100+ points stay', 1780, FP.top + 0 * FP.row + 150, 68, UVV, k(a.small!));
  }
  // beat 7: the second chance
  if (t >= a.sw3! - 0.3 && t < a.trick! - 0.2) {
    ink(c, 'moderators reset its time', 1300, FP.top + 4 * FP.row + 166, 56, AMBER, k(a.second!)); // on the pool story's own row
  }
  // beat 11: flame war
  if (t >= a.flameAt! && t < a.newAt! - 0.3) {
    const y = FP.top + frontSlots(t, a)[2]! * FP.row;
    ink(c, '506 comments > 412 points', 1420, y + 125, 70, PINK, k(a.comments! - 0.1));
    ink(c, 'flame-war detector', 1800, y + 25, 66, PINK, k(a.flame!));
  }
  // beat 12: green names, black bar
  if (t >= a.newAt! - 0.3 && t < a.xmasAt! - 0.2) {
    ink(c, 'new account', 1470, FP.top + 0 * FP.row + 170, 58, GLOW, k(a.green!));
    // the thin black bar, black under the torch too
    if (st.blackBar > 0) { c.fillStyle = '#000000'; c.fillRect(60, 56, (FP.w - 120) * ease.outCubic(st.blackBar), 34); }
    ink(c, 'black bar: in memoriam', 1640, 160, 52, UVV, k(a.black! + 0.35));
  }
}

function mixHex(x: string, y: string, k: number) {
  const p = parseInt(x.slice(1), 16), q = parseInt(y.slice(1), 16);
  const ch = (s: number) => Math.round(lerp((p >> s) & 255, (q >> s) & 255, clamp(k)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

// ------------------------------------------------------------ the comment slip of beat 1
export const SL = { w: 1800, h: 620 };
export function drawSlip(c: C, bg: HTMLCanvasElement, t: number, a: A) {
  c.drawImage(bg, 0, 0);
  const g = clamp((t - 0.25) / 0.6); // grey by 0.85 s: the hook is on screen before the voice says it
  const col = g > 0 ? mixHex(INK, '#BDB9B2', ease.inOutQuad(g)) : INK;
  const meta = g > 0 ? mixHex(GREY, '#CBC7C0', g) : GREY;
  tri(c, 76, 112, 22, '#9a9aa0');
  txt(c, 'tern_ops  2 hours ago  [-]', 130, 128, 52, B5, meta);
  txt(c, "I'm not sure that's right. The numbers in", 130, 260, 84, B5, col);
  txt(c, 'the post do not add up for a cold cache.', 130, 370, 84, B5, col);
  txt(c, 'reply', 132, 470, 48, B5, meta);
}
export function slipInk(c: C, t: number, a: A) {
  c.clearRect(0, 0, SL.w, SL.h);
  if (t >= a.lightsOff!) ink(c, 'grey = downvoted (score below 1)', 900, 545, 84, PINK, 1, 'center');
}

// ------------------------------------------------------------ the thread (switch one: latest)
export const TH = { w: 2200, h: 1560 };
export interface Com { u: string; min: number; text: string; green?: boolean; faded?: boolean }
// listed in ranked order (the downvoted one low); newest first moves only the newest up past the others
export const COMS: Com[] = [
  { u: 'okapi_k7', min: 60, text: 'Update: it is fixed in the next release.' },
  { u: 'quiet_fox7', min: 240, text: 'Great write-up. The cache key was the bug.' },
  { u: 'rvdm_k7', min: 300, text: 'We hit the same thing with two linkers.' },
  { u: 'mlind', min: 420, text: 'Not convinced this is the root cause.', faded: true },
  { u: 'new_here_42', min: 12, text: 'Did you try a clean build first?', green: true },
];
const ageOf = (m: number) => (m < 60 ? `${m} minutes ago` : m < 120 ? '1 hour ago' : `${Math.round(m / 60)} hours ago`);

export function drawThread(c: C, bg: HTMLCanvasElement, t: number, a: A) {
  c.drawImage(bg, 0, 0);
  // the address bar
  box(c, 70, 56, TH.w - 140, 150, 75, '#FFFFFF', '#B9B4A8', 4);
  const before = 'news.ycombinator.com/', q = '?id=\u2026';
  const sw = clamp((t - a.latest! + 0.05) / 0.3);
  const hl = clamp((t - a.change! + 0.1) / 0.2);
  txt(c, before, 140, 154, 66, MONO, '#55525C');
  let x = 140 + measure(before, MONO, 66);
  const wi = measure('item', MONO, 66), wl = measure('latest', MONOB, 66);
  const ww = lerp(wi, wl, ease.inOutQuad(sw));
  if (hl > 0) box(c, x - 8, 84, ww + 16, 94, 14, sw > 0.5 ? 'rgba(141,255,181,0.55)' : 'rgba(255,194,74,0.55)');
  c.save(); c.beginPath(); c.rect(x - 2, 80, ww + 4, 100); c.clip();
  txt(c, 'item', x, 154 - 90 * ease.inOutQuad(sw), 66, MONO, INK);
  txt(c, 'latest', x, 244 - 90 * ease.inOutQuad(sw), 66, MONOB, '#0A6B36');
  c.restore();
  x += ww;
  txt(c, q, x, 154, 66, MONO, '#55525C');
  // /latest is a flat list: the story header goes and every comment says which story it is on
  if (sw < 1) {
    c.save(); c.globalAlpha = 1 - sw;
    txt(c, 'Why our build got 10x slower', 90, 300, 74, B7, INK);
    txt(c, '412 points by tern_ops 10 hours ago  |  506 comments', 92, 368, 42, B3, GREY);
    c.restore();
  }
  // comments: ranked order, then newest first
  const byAge = [...COMS.keys()].sort((i, j) => COMS[i]!.min - COMS[j]!.min);
  const k = ease.inOutQuad(clamp((t - a.newest! + 0.15) / 0.8));
  // comments that move up pass OVER the ones moving down
  const order = [...COMS.keys()].sort((i, j) => (i - byAge.indexOf(i)) - (j - byAge.indexOf(j)));
  order.forEach((i) => {
    const cm = COMS[i]!;
    const s0 = i, s1 = byAge.indexOf(i);
    const s = lerp(s0, s1, k);
    const y = 420 + s * 190;
    const up = s1 < s0;
    const off = Math.sin(Math.PI * k) * (up ? -110 : 110) * Math.min(1, Math.abs(s1 - s0));
    c.save(); c.translate(off, 0);
    if (!up) c.globalAlpha = 1 - 0.6 * Math.sin(Math.PI * k);
    if (up && k > 0 && k < 1) { c.shadowColor = 'rgba(30,10,60,0.35)'; c.shadowBlur = 30 * Math.sin(Math.PI * k); c.shadowOffsetY = 12; }
    box(c, 70, y, TH.w - 140, 172, 18, k > 0 && s1 === 0 && k >= 0.98 ? '#FFF6D8' : '#FBF8F0', '#E0DBCD', 3);
    c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetY = 0;
    tri(c, 130, y + 56, 18, '#9a9aa0');
    const g = cm.green ? '#3C963C' : GREY;
    txt(c, cm.u, 180, y + 64, 46, cm.green ? B7 : B5, g);
    const age = `  ${ageOf(cm.min)}  [-]`, ax = 180 + measure(cm.u, cm.green ? B7 : B5, 46);
    txt(c, age, ax, y + 64, 46, B3, GREY);
    if (sw > 0) {
      c.save(); c.globalAlpha *= sw;
      txt(c, '  | on: Why our build got 10x slower', ax + measure(age, B3, 46), y + 64, 38, B3, GREY);
      c.restore();
    }
    txt(c, cm.text, 180, y + 136, 58, B5, cm.faded ? '#BDB9B2' : INK);
    c.restore();
  });
}
export function threadInk(c: C, t: number, a: A) {
  c.clearRect(0, 0, TH.w, TH.h);
  const k = (at: number) => clamp((t - at) / 0.3);
  ink(c, 'newest first', 1560, 500, 84, GLOW, k(a.newest! + 0.45));
  inkArrow(c, 1640, 590, 1650, 900, GLOW, k(a.newest! + 0.55), 10);
  ink(c, 'swap item for latest', 1220, 300, 62, UVV, k(a.latest! - 0.25));
}

// ------------------------------------------------------------ the list itself
export const RC = { w: 1600, h: 1040 };
export function drawRepo(c: C, bg: HTMLCanvasElement, t: number, a: A) {
  c.drawImage(bg, 0, 0);
  const k = (at: number) => ease.outBack(clamp((t - at) / 0.35));
  // a book glyph (not the GitHub logo)
  box(c, 92, 100, 92, 112, 10, undefined, '#57546A', 9);
  c.beginPath(); c.moveTo(112, 100); c.lineTo(112, 212); c.strokeStyle = '#57546A'; c.lineWidth = 7; c.stroke();
  txt(c, 'minimaxir /', 222, 178, 62, B3, '#57546A');
  txt(c, 'hacker-news-undocumented', 92, 320, 96, B8, '#1B1340');
  txt(c, 'A List of Hacker News\u2019s Undocumented', 94, 424, 58, B5, INK);
  txt(c, 'Features and Behaviors', 94, 500, 58, B5, INK);
  const pill = (s: string, x: number, y: number, fill: string, col: string, at: number) => {
    const u = k(at); if (u <= 0) return 0;
    const w = measure(s, B7, 52) + 64;
    c.save(); c.translate(x + w / 2, y); c.scale(u, u); c.translate(-(x + w / 2), -y);
    box(c, x, y - 52, w, 98, 49, fill);
    txt(c, s, x + 32, y + 16, 52, B7, col);
    c.restore();
    return w;
  };
  pill('MIT licence', 92, 640, '#2F2356', '#FFFFFF', a.mit!);
  pill('by Max Woolf', 520, 640, '#E8E2F8', '#2F2356', a.woolf!);
  // stars and the Hacker News line land as "4,000" is said
  const u = k(a.four! - 0.1);
  if (u > 0) {
    c.save(); c.translate(360, 790); c.scale(u, u); c.translate(-360, -790);
    star(c, 130, 788, 46, '#E8A200');
    // the figure lands as it is said: never an in-between count (RUNBOOK P7)
    txt(c, '4,173', 200, 826, 108, B8, INK);
    txt(c, 'stars, 25 Dec 2026', 204 + measure('4,173', B8, 108) + 24, 820, 52, B5, GREY);
    c.restore();
  }
  const v = k(a.four! - 0.1);
  if (v > 0.01) txt(c, 'on Hacker News again: 603 points, 23 Dec', 94, 940, 52, B7, '#8A4B00');
}
export function repoInk(c: C, t: number, a: A) {
  c.clearRect(0, 0, RC.w, RC.h);
  ink(c, 'free list', 1180, 180, 74, GLOW, clamp((t - a.free!) / 0.3));
}
export function star(c: C, x: number, y: number, r: number, col: string) {
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.44 : r; c.lineTo(x + Math.cos(an) * rad, y + Math.sin(an) * rad); }
  c.closePath(); c.fill();
}

// ------------------------------------------------------------ second-chance pool tray (switch three)
export const PL = { w: 1100, h: 1300 };
export function drawPool(c: C, bg: HTMLCanvasElement, t: number, a: A) {
  c.drawImage(bg, 0, 0);
  txt(c, '/pool', 80, 190, 150, MONOB, '#8A4B00');
  txt(c, 'second-chance pool', 84, 290, 66, B7, INK);
  const names = ['A typeface made of bridges', 'Notes on a very small compiler', 'The map that lied', 'How I tune a piano'];
  const out = ease.inOutQuad(clamp((t - a.second! + 0.55) / 0.5));
  names.forEach((n, i) => {
    const y = 380 + i * 210;
    const gone = i === 1 ? out : 0;
    if (i === 1 && gone >= 1) { box(c, 80, y, PL.w - 160, 170, 18, undefined, '#C9C5BA', 5); return; }
    c.save(); c.translate(-520 * gone, -40 * gone); c.globalAlpha = 1 - gone * 0.9;
    box(c, 80, y, PL.w - 160, 170, 18, i === 1 ? '#FFF6D8' : '#FBF8F0', '#D8D2C2', 4);
    // once "/pool" is said, each card lights in turn
    const g = Math.sin(Math.PI * clamp((t - a.pool! - 0.26 - 0.25 * i) / 0.45));
    if (g > 0.01) { c.save(); c.globalAlpha *= g; c.shadowColor = AMBER; c.shadowBlur = 40; box(c, 80, y, PL.w - 160, 170, 18, undefined, AMBER, 12); c.restore(); }
    txt(c, n, 120, y + 80, 52, B5, INK);
    txt(c, `${9 + i * 3} points, ${i + 2} days ago`, 120, y + 140, 40, B3, GREY);
    c.restore();
  });
}
export function poolInk(c: C, t: number, a: A) {
  c.clearRect(0, 0, PL.w, PL.h);
  ink(c, 'overlooked stories', 380, 1250, 62, AMBER, clamp((t - a.overlooked!) / 0.3));
}

// ------------------------------------------------------------ karma meter
export const KC = { w: 1800, h: 1200 };
export function drawKarma(c: C, bg: HTMLCanvasElement, t: number, a: A) {
  c.drawImage(bg, 0, 0);
  txt(c, 'KARMA', 90, 170, 130, B8, '#1B1340');
  // the bar: 0..600, filled to 31 then to 501 as they are said
  const k1 = ease.outCubic(clamp((t - a.k31! - 0.15) / 0.55)), k2 = ease.inOutQuad(clamp((t - a.k501! + 0.2) / 0.65));
  const val = k2 > 0 ? lerp(31, 501, k2) : lerp(1, 31, k1);
  const x0 = 100, x1 = 1700, y = 520;
  const X = (v: number) => x0 + (x1 - x0) * clamp(v / 600);
  box(c, x0, y, x1 - x0, 90, 45, '#E3DDCB');
  const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, '#5B3FD9'); g.addColorStop(1, '#FF6600');
  c.save(); c.beginPath(); c.roundRect(x0, y, x1 - x0, 90, 45); c.clip(); c.fillStyle = g; c.fillRect(x0, y, X(val) - x0, 90); c.restore();
  // the figure above the fill shows only at the list's thresholds (the start, 31 and 501), never in between
  if ([1, 31, 501].some((v) => Math.abs(val - v) < 0.5)) txt(c, String(Math.round(val)), X(val), y - 44, 96, B8, '#1B1340', 'center');
  const mark = (v: number, label: string, on: number, up: boolean) => {
    const x = X(v), yy = up ? y - 190 : y + 210;
    c.strokeStyle = on > 0 ? '#1B1340' : '#BDB6A6'; c.lineWidth = 6; c.beginPath(); c.moveTo(x, up ? y - 4 : y + 94); c.lineTo(x, up ? yy + 30 : yy - 70); c.stroke();
    const u = 0.9 + 0.1 * ease.outBack(clamp(on));
    c.save(); c.translate(x, yy); c.scale(u, u); c.translate(-x, -yy);
    const s = `${v}: ${label}`;
    const w = measure(s, B7, 74) + 70;
    const bx = Math.min(x1 - w + 40, Math.max(x0 - 40, x - w / 2));
    box(c, bx, yy - 74, w, 112, 56, on > 0 ? '#2F2356' : '#EDE8DA', on > 0 ? '#8DFFB5' : '#C9C5BA', on > 0 ? 7 : 4);
    txt(c, s, bx + 35, yy + 8, 74, B7, on > 0 ? '#FFFFFF' : GREY);
    c.restore();
  };
  mark(31, 'flag a story', clamp((t - a.flag!) / 0.25), false);
  mark(251, 'top bar colour', 0, true);
  mark(501, 'downvote a comment', clamp((t - a.downvote!) / 0.25), false);
  txt(c, 'numbers from the list', 90, 1100, 56, B5, GREY);
}
export function karmaInk(c: C, t: number, a: A) {
  c.clearRect(0, 0, KC.w, KC.h);
  underline(c, 90, 205, 440, clamp((t - a.karma! + 0.05) / 0.3), UVV);
  ink(c, 'under 31: no flag button', 880, 170, 70, PINK, clamp((t - a.flag! - 0.25) / 0.3));
}
/** a glowing hand-drawn underline that wipes in */
export function underline(c: C, x: number, y: number, w: number, k: number, col: string) {
  if (k <= 0) return;
  c.save(); c.strokeStyle = col; c.lineWidth = 22; c.lineCap = 'round'; c.shadowColor = col; c.shadowBlur = 30;
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w * 0.5 * k, y + 14, x + w * ease.outCubic(k), y - 4); c.stroke();
  c.restore();
}

// ------------------------------------------------------------ the clocks
export const CC = { w: 1800, h: 1200 };
export function drawClocks(c: C, bg: HTMLCanvasElement, t: number, a: A) {
  c.drawImage(bg, 0, 0);
  txt(c, 'CLOCKS', 90, 170, 130, B8, '#1B1340');
  const dial = (cx: number, label: string, sub: string, hours: number, at: number) => {
    const cy = 620, R = 300;
    const k = ease.inOutQuad(clamp((t - at + 0.25) / 1.0));
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
    // the open window, then it locks
    const span = (hours / 12) * Math.PI * 2;
    c.fillStyle = 'rgba(91,63,217,0.22)'; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R - 8, -Math.PI / 2, -Math.PI / 2 + span * k); c.closePath(); c.fill();
    c.strokeStyle = '#2F2356'; c.lineWidth = 16; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < 12; i++) {
      const an = (i / 12) * Math.PI * 2 - Math.PI / 2;
      c.lineWidth = i % 3 === 0 ? 12 : 6; c.beginPath(); c.moveTo(cx + Math.cos(an) * (R - 50), cy + Math.sin(an) * (R - 50)); c.lineTo(cx + Math.cos(an) * (R - 20), cy + Math.sin(an) * (R - 20)); c.stroke();
    }
    const an = -Math.PI / 2 + span * k;
    c.strokeStyle = '#FF6600'; c.lineWidth = 18; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(an) * (R - 70), cy + Math.sin(an) * (R - 70)); c.stroke(); c.lineCap = 'butt';
    c.fillStyle = '#2F2356'; c.beginPath(); c.arc(cx, cy, 24, 0, Math.PI * 2); c.fill();
    txt(c, label, cx, 1010, 104, B8, INK, 'center');
    txt(c, sub, cx, 1096, 62, B5, GREY, 'center');
    const l = clamp((t - at - 0.85) / 0.25);
    if (l > 0) padlock(c, cx + 215, cy - 215, 120 * (0.8 + 0.2 * ease.outBack(l)), '#C2262C');
  };
  dial(480, '2 hours', 'to edit your post', 2, a.hours2!);
  dial(1320, '1 hour', 'to take back a vote', 1, a.hour1!);
}
export function clocksInk(c: C, t: number, a: A) {
  c.clearRect(0, 0, CC.w, CC.h);
  underline(c, 90, 205, 520, clamp((t - a.clocks! + 0.05) / 0.3), AMBER);
  ink(c, 'then it locks', 1100, 190, 78, PINK, clamp((t - a.hour1! - 0.85) / 0.3));
}
function padlock(c: C, x: number, y: number, w: number, col: string) {
  c.save(); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = w * 0.13;
  c.beginPath(); c.roundRect(x - w / 2, y - w * 0.1, w, w * 0.78, w * 0.12); c.fill();
  c.beginPath(); c.arc(x, y - w * 0.1, w * 0.3, Math.PI, 0); c.stroke();
  c.fillStyle = '#FFF'; c.beginPath(); c.arc(x, y + w * 0.26, w * 0.08, 0, Math.PI * 2); c.fill();
  c.restore();
}

// ------------------------------------------------------------ the catch: an unofficial list next to the official pages
export const OF = { w: 2000, h: 1100 };
export function drawOfficial(c: C, bg: HTMLCanvasElement, t: number, a: A) {
  c.drawImage(bg, 0, 0);
  // left: the list
  box(c, 90, 110, 900, 880, 30, '#FBF8F0', '#C9C2AE', 5);
  txt(c, 'the list', 150, 240, 96, B8, '#1B1340');
  txt(c, 'by Max Woolf, on GitHub', 154, 320, 50, B5, GREY);
  for (let i = 0; i < 6; i++) box(c, 150, 390 + i * 74, 700 - (i % 3) * 110, 28, 14, '#DCD6C6');
  txt(c, 'no affiliation with HN or YC', 154, 900, 50, B7, '#8A4B00');
  // right: the official pages
  const book = (x: number, title: string, at: number) => {
    const g = clamp((t - at) / 0.3);
    c.save();
    if (g > 0) { c.shadowColor = 'rgba(255,102,0,0.85)'; c.shadowBlur = 50 * g; }
    box(c, x, 220, 400, 660, 24, g > 0 ? '#FF7A22' : '#E9B48B');
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(x + 30, 220, 12, 660);
    const long = title.length > 4;
    txt(c, title, x + (long ? 212 : 222), 520, long ? 58 : 110, B8, '#24120A', 'center');
    txt(c, 'official', x + 222, 640, 58, B5, '#3A1D0C', 'center');
  };
  book(1070, 'Guidelines', a.guidelines!);
  book(1520, 'FAQ', a.faq!);
}
export function officialInk(c: C, t: number, a: A) {
  c.clearRect(0, 0, OF.w, OF.h);
  const k = clamp((t - a.unofficial!) / 0.25);
  if (k > 0) {
    c.save(); c.translate(540, 650); c.rotate(-0.14); c.scale(1.5 - 0.5 * ease.outCubic(k), 1.5 - 0.5 * ease.outCubic(k)); c.globalAlpha = k;
    c.shadowColor = PINK; c.shadowBlur = 30;
    box(c, -420, -100, 840, 200, 22, 'rgba(40,6,30,0.92)', PINK, 12);
    txt(c, 'UNOFFICIAL', 0, 36, 96, B8, PINK, 'center', 6);
    c.restore();
  }
  ink(c, 'rules can change', 540, 440, 72, UVV, clamp((t - a.change2!) / 0.3), 'center');
}
