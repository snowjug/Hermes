// The 2D layer of the Short: the paper backdrop that each remote press repaints (a colour wave from the IR lens), the headline,
// the badge and ILLUSTRATION tag, the drawer the old screen is switched off into, the ad leaping out, the chip match cut.
import { measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import { B5, B7, B9, BANNER_H, C, CH, CREAM, HEAD, INK, ORANGE, AD, drawBanner, drawStock, helpBand, rr, txt, SW, SH } from './screens';
import { CARDY } from './stage3d';
import { splitAt, type PanelKind, type TL } from './tl';

export const BG: Record<PanelKind, string> = {
  stock: CREAM, help: '#1f1f25', switch: '#ebe6db', shelf: '#c6d2e3', picks: '#111728', proof: '#f1ece2', menu: '#2b2b34', back: CREAM, catch: '#ff6a3d', ask: CREAM,
};
const dark = (k: PanelKind) => k === 'help' || k === 'picks' || k === 'menu';
/** the stock home throws a warm sponsored glare onto the wall */
const glare = (k: PanelKind) => k === 'stock' || k === 'back' || k === 'ask';

// ------------------------------------------------------------------ backdrop
let fibres: HTMLCanvasElement | null = null;
function paper() {
  if (fibres) return fibres;
  fibres = document.createElement('canvas'); fibres.width = 540; fibres.height = 960;
  const c = fibres.getContext('2d', { willReadFrequently: true })!;
  for (let i = 0; i < 5200; i++) {
    const x = hash(i, 1) * 540, y = hash(i, 2) * 960, a = hash(i, 3) * TAU, l = 1.5 + 7 * hash(i, 4) ** 2;
    c.strokeStyle = hash(i, 5) > 0.5 ? 'rgba(90,70,40,0.10)' : 'rgba(255,255,255,0.22)';
    c.lineWidth = 0.6;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  return fibres;
}
/** how strongly the sponsored light washes the dark walls: it floods in as Google's "sponsored content" is read, and the ghost
 *  Sponsored row brings it back at the picks until it is crossed out */
function sponsored(k: PanelKind, t: number, tl: TL) {
  if (k === 'help') return ease.outCubic(clamp((t - tl.hl0) / 0.24));
  if (k === 'picks') return ease.outCubic(clamp((t - tl.ghost) / 0.22)) * (1 - ease.outCubic(clamp((t - tl.cross - 0.16) / 0.26)));
  return 0;
}
/** one backdrop state in logical 1080x1920 */
function wall(c: C, k: PanelKind, t: number, tl: TL) {
  const D = tl.D;
  c.fillStyle = BG[k]; c.fillRect(0, 0, 1080, 1920);
  const d = dark(k);
  const g = c.createRadialGradient(180, 120, 60, 180, 120, 1300);
  g.addColorStop(0, d ? 'rgba(160,170,220,0.12)' : 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 1080, 1920);
  const sp = sponsored(k, t, tl);
  if (sp > 0) {
    const r = c.createRadialGradient(470, 690, 100, 470, 690, 1350);
    // on a dark wall the amber is a rim of light around the screen, not a wash that turns the navy brown
    const stops: [number, number, number, number][] = d
      ? [[0, 170, 40, 0], [0.28, 170, 40, 0.62], [0.55, 140, 40, 0.2], [1, 100, 30, 0]]
      : [[0, 170, 40, 0.7], [0.45, 140, 40, 0.5], [1, 100, 30, 0.34]];
    for (const [at, g, b, a] of stops) r.addColorStop(at, `rgba(255,${g},${b},${a * sp})`);
    c.fillStyle = r; c.fillRect(0, 0, 1080, 1920);
  }
  if (glare(k)) {
    const f = 1 + 0.12 * Math.sin((t / D) * TAU * 23) + 0.06 * Math.sin((t / D) * TAU * 57);
    const r = c.createRadialGradient(470, 690, 120, 470, 690, 900);
    r.addColorStop(0, `rgba(255,150,40,${0.34 * f})`); r.addColorStop(0.5, `rgba(255,190,70,${0.16 * f})`); r.addColorStop(1, 'rgba(255,190,70,0)');
    c.fillStyle = r; c.fillRect(0, 0, 1080, 1920);
  }
  if (k === 'shelf') {
    const r = c.createRadialGradient(470, 640, 80, 470, 640, 820);
    r.addColorStop(0, 'rgba(255,255,255,0.7)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = r; c.fillRect(0, 0, 1080, 1920);
    // focus pull: the room dims around the screen as the camera pushes into the shelf
    const dim = ease.outCubic(clamp((t - tl.push - 0.1) / 0.24));
    if (dim > 0) {
      const v = c.createRadialGradient(470, 690, 420, 470, 690, 1150);
      v.addColorStop(0, 'rgba(40,62,104,0)'); v.addColorStop(0.35, `rgba(40,62,104,${0.3 * dim})`); v.addColorStop(1, `rgba(30,46,82,${0.46 * dim})`);
      c.fillStyle = v; c.fillRect(0, 0, 1080, 1920);
    }
  }
  if (!d && k !== 'catch') c.drawImage(paper(), 0, 0, 1080, 1920);
  // the table the remote rests on: a soft darkening towards the bottom
  const fl = c.createLinearGradient(0, 1150, 0, 1920);
  fl.addColorStop(0, 'rgba(0,0,0,0)'); fl.addColorStop(1, d ? 'rgba(0,0,0,0.4)' : 'rgba(80,50,20,0.16)');
  c.fillStyle = fl; c.fillRect(0, 1150, 1080, 770);
}
export const WIPE_S = 0.34;
/** when the backdrop starts changing for panel i: just after its press, or with the slide */
export const wipeAt = (tl: TL, i: number) => (tl.panels[i]!.press === null ? tl.panels[i]!.swap : tl.panels[i]!.press! + 0.01);
const WIPE_F = 90;
const wipeR = (x: number) => (1350 + WIPE_F) * (0.5 - 0.5 * Math.cos(Math.PI * x));
function wipeState(t: number, tl: TL): [number, number] {
  let i = 0;
  for (let k = 1; k < tl.panels.length; k++) if (t >= wipeAt(tl, k)) i = k;
  return [i, i ? clamp((t - wipeAt(tl, i)) / WIPE_S) : 1];
}
/** which backdrop is behind the headline (the wave reaches it about 0.18 s after it leaves the lens) */
function wallNear(t: number, tl: TL): PanelKind {
  let i = 0;
  for (let k = 1; k < tl.panels.length; k++) if (t >= wipeAt(tl, k) + (tl.panels[k]!.press === null ? 0 : 0.18)) i = k;
  return tl.panels[i]!.kind;
}
const smooth = (u: number) => { const k = clamp(u); return k * k * (3 - 2 * k); };
/** the BEFORE | AFTER divider's screen x for the split fraction f (it runs off the frame at both ends) */
function splitX(f: number) {
  const x = 42 + SW * f;
  return x + (1090 - x) * smooth((f - 0.86) / 0.14) - (x + 10) * smooth((0.14 - f) / 0.14);
}
/** the backdrop at time t: each press sends the next colour out from the IR lens; the new screen arrives with a split wall,
 *  BEFORE in its sponsored glare left of the divider, AFTER in cool glass light. `c` draws in 1080x1920. */
export function backdrop(c: C, scratch: C, t: number, tl: TL, ir: [number, number]) {
  const P = tl.panels;
  const [i, x] = wipeState(t, tl);
  if (P[i]!.kind === 'shelf') {
    wall(c, 'shelf', t, tl);
    const f = splitAt(tl.split, t);
    if (f > 0) {
      const X = splitX(f);
      c.save(); c.beginPath(); c.rect(0, 0, X, 1920); c.clip(); wall(c, 'stock', t, tl); c.restore();
      c.fillStyle = 'rgba(243,239,230,0.95)'; c.fillRect(X - 4, 0, 8, 1920);
    }
    return;
  }
  if (x >= 1) { wall(c, P[i]!.kind, t, tl); return; }
  wall(c, P[i - 1]!.kind, t, tl);
  const R = 1350, f = WIPE_F, r = wipeR(x);
  // the new wall, masked by a soft-edged circle
  scratch.setTransform(1, 0, 0, 1, 0, 0);
  scratch.globalCompositeOperation = 'source-over';
  scratch.clearRect(0, 0, 540, 960);
  scratch.setTransform(0.5, 0, 0, 0.5, 0, 0);
  wall(scratch, P[i]!.kind, t, tl);
  scratch.globalCompositeOperation = 'destination-in';
  const m = scratch.createRadialGradient(ir[0], ir[1], Math.max(0, r - f), ir[0], ir[1], r + 1);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  scratch.fillStyle = m; scratch.fillRect(0, 0, 1080, 1920);
  scratch.globalCompositeOperation = 'source-over';
  c.drawImage(scratch.canvas, 0, 0, 1080, 1920);
  // the wave front: a bright orange rim with a warm halo ahead of it
  c.save();
  c.globalAlpha = 0.35 * (1 - x); c.strokeStyle = ORANGE; c.lineWidth = 90;
  c.beginPath(); c.arc(ir[0], ir[1], Math.max(1, r + 30), 0, TAU); c.stroke();
  c.globalAlpha = 0.95 * (1 - x * x); c.lineWidth = 18;
  c.beginPath(); c.arc(ir[0], ir[1], Math.max(1, r - f / 2), 0, TAU); c.stroke();
  c.restore();
}

// ------------------------------------------------------------------ headline
/** a line of the headline: words, and the key word that sits on an orange band */
interface HLine { words: string[]; hi?: string }
/** one headline, shown from `at` until the next; the headline runs on its own schedule, not the panel flips. `clear`: the
 *  previous one must be gone by then (before a smash cut that covers it) */
interface Head { id: 'hook' | 'help' | 'switch' | 'free' | 'banners' | 'picks' | 'proof' | 'menu' | 'catch' | 'ask'; at: number; clear?: number; lines: HLine[] }
const AD_ON: HLine = { words: ['AN', 'AD', 'ON'], hi: 'AD' };
/** the second line of the hook question, ghosted until it is typed (and again at the very end, so the loop matches) */
const HOOK2 = ['YOUR', 'GOOGLE', 'TV?'];
const GHOST = 0.8;
const lineW = (words: string[], size: number) => words.reduce((a, w) => a + measure(w, HEAD, size), 0) + size * 0.2 * (words.length - 1);

function heads(tl: TL): Head[] {
  // after a press the next headline waits until the colour wave has passed the top of the frame
  const after = (k: PanelKind) => wipeAt(tl, tl.panels.findIndex((p) => p.kind === k)) + 0.18;
  return [
    { id: 'hook', at: -1, lines: [AD_ON, { words: HOOK2 }] },
    { id: 'help', at: after('help'), lines: [{ words: ['GOOGLE’S', 'OWN'] }, { words: ['HELP', 'PAGE'] }] },
    { id: 'switch', at: after('switch'), lines: [{ words: ['SWITCH', 'IT', 'OFF.'], hi: 'OFF.' }] },
    { id: 'free', at: tl.slide, lines: [{ words: ['FREE', 'MY', 'TV'], hi: 'FREE' }] },
    { id: 'banners', at: tl.banners, lines: [{ words: ['NO', 'BANNERS.'], hi: 'NO' }] },
    { id: 'picks', at: after('picks'), lines: [{ words: ['PICKS', 'FROM'] }, { words: ['YOUR', 'APPS'], hi: 'YOUR' }] },
    { id: 'proof', at: after('proof'), lines: [{ words: ['FREE', 'AND'], hi: 'FREE' }, { words: ['OPEN', 'SOURCE'] }] },
    { id: 'menu', at: after('menu'), lines: [{ words: ['UNDO', 'WITH'] }, { words: ['ONE', 'BUTTON'], hi: 'ONE' }] },
    { id: 'catch', at: after('catch'), clear: tl.panels.find((p) => p.kind === 'catch')!.swap, lines: [{ words: ['THE', 'CATCH'] }] },
    { id: 'ask', at: after('ask'), lines: [AD_ON, { words: HOOK2 }] },
  ];
}

/** one word; `band` 0..1 = how far the orange band has swiped under it (the word turns dark where the band has reached) */
function hword(c: C, w: string, x: number, y: number, size: number, ink: string, band: number, pop = 1) {
  const w0 = measure(w, HEAD, size);
  c.save();
  if (pop !== 1) { const mx = x + w0 / 2, my = y - size * 0.36; c.translate(mx, my); c.scale(pop, pop); c.translate(-mx, -my); }
  if (band < 1) txt(c, w, x, y, size, HEAD, ink);
  if (band > 0) {
    const bx = x - 10, by = y - size * 0.77, bw = (w0 + 20) * ease.outCubic(band), bh = size * 0.89;
    c.fillStyle = ORANGE; c.fillRect(bx, by, bw, bh);
    c.beginPath(); c.rect(bx, by, bw, bh); c.clip();
    txt(c, w, x, y, size, HEAD, INK);
  }
  c.restore();
}
/** a word just typed or said: a quick pop */
const popIn = (age: number) => (age < 0 ? 1 : 1 + 0.16 * Math.pow(0.5, age / 0.05));

export function headline(c: C, t: number, tl: TL) {
  const H = heads(tl);
  let i = 0;
  for (let k = 1; k < H.length; k++) if (t >= H[k]!.at) i = k;
  const h = H[i]!, next = H[i + 1];
  const one = h.lines.length === 1;
  const base = one ? 150 : 112;
  // the biggest size at which every line fits the safe width (the hook question keeps one size at both ends of the loop)
  const size = Math.min(base, (base * 810) / Math.max(...h.lines.map((l) => lineW(l.words, base))));
  const space = size * 0.2;
  const ink = dark(wallNear(t, tl)) ? CREAM : INK;
  const out = next ? clamp((t - ((next.clear ?? next.at) - 0.1)) / 0.1) : 0;
  c.save();
  c.globalAlpha = 1 - out;
  c.translate(0, -16 * ease.inQuad(out));
  if (h.id === 'free') {
    // the product's name lands with the new screen and punches as it is said
    const s = 1 + (t >= tl.free ? 0.09 * Math.pow(0.5, (t - tl.free) / 0.08) : 0);
    c.translate(470, 320); c.scale(s, s); c.translate(-470, -320);
  }
  let n = 0;
  h.lines.forEach((l, li) => {
    const y = one ? 370 : li === 0 ? 296 : 398;
    let x = 470 - lineW(l.words, size) / 2;
    let typedEnd = -1;
    l.words.forEach((w, wi) => {
      const w0 = measure(w, HEAD, size);
      // per word: rise out of a line-box mask with a little overshoot, then the band swipes under the key word
      const age = h.id === 'hook' ? 9 : t - h.at - n++ * 0.06;
      const rise = 70 * (1 - ease.outBack(clamp(age / 0.28), 1.7));
      const band = l.hi === w ? (h.id === 'hook' ? 1 : clamp((age - 0.22) / 0.18)) : 0;
      let alpha = age > 0 ? 1 : 0, pop = 1;
      if (li === 1 && h.id === 'hook') {
        const at = [tl.typeYour, tl.typeGoogle, tl.typeTv][wi]!;
        alpha = t >= at ? 1 : GHOST; pop = popIn(t - at);
        if (t >= at) typedEnd = x + w0 + 14;
      }
      // at the end "YOURS?" replaces the question, then leaves so the ghost of frame 0 can return
      if (li === 1 && h.id === 'ask') alpha *= t < tl.yours ? GHOST : GHOST * clamp((t - tl.erase - 0.1) / 0.14);
      if (alpha > 0) {
        c.save();
        if (h.id !== 'hook') { c.beginPath(); c.rect(x - 30, y - size * 0.84, w0 + 60, size); c.clip(); }
        c.globalAlpha *= alpha;
        hword(c, w, x, y + rise, size, ink, band, pop);
        c.restore();
      }
      x += w0 + space;
    });
    // the typing caret, only while the question is being typed
    if (li === 1 && h.id === 'hook' && typedEnd > 0 && t < tl.typeTv + 0.5) { c.fillStyle = ORANGE; c.fillRect(typedEnd, y - size * 0.72, 12, size * 0.82); }
  });
  if (h.id === 'ask' && t >= tl.yours) {
    const e = clamp((t - tl.erase) / 0.1);
    if (e < 1) {
      const w = 'YOURS?';
      c.save(); c.globalAlpha *= 1 - e;
      hword(c, w, 470 - measure(w, HEAD, size) / 2, 398 + 34 * ease.inQuad(e), size, ink, 0, popIn(t - tl.yours));
      c.restore();
    }
  }
  c.restore();
}

// ------------------------------------------------------------------ badge and tag
export function badge(c: C) {
  const label = 'Free My TV';
  const w = measure(label, B9, 38) + 104;
  c.save();
  c.fillStyle = 'rgba(20,20,22,0.94)'; rr(c, 44, 128, w, 64, 32); c.fill();
  c.strokeStyle = 'rgba(243,239,230,0.35)'; c.lineWidth = 2; rr(c, 44, 128, w, 64, 32); c.stroke();
  c.fillStyle = ORANGE; rr(c, 56, 138, 44, 44, 13); c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = 5; c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath(); c.moveTo(66, 160); c.lineTo(78, 149); c.lineTo(90, 160); c.moveTo(70, 158); c.lineTo(70, 172); c.lineTo(86, 172); c.lineTo(86, 158); c.stroke();
  txt(c, label, 112, 173, 38, B9, CREAM);
  c.restore();
}
/** the same solid top row as the badge, so a passing colour wave never splits it into two inks */
export function illustration(c: C) {
  const s = 'ILLUSTRATION';
  c.save();
  const w = measure(s, B7, 28, 3) + 40;
  c.fillStyle = 'rgba(20,20,22,0.8)'; rr(c, 896 - w, 136, w, 48, 12); c.fill();
  txt(c, s, 896 - w + 20, 170, 28, B7, CREAM, 'left', 3);
  c.restore();
}

// ------------------------------------------------------------------ remote effects
/** a touch ripple around a pressed button */
export function ripple(c: C, age: number, x: number, y: number, r: number) {
  if (age < 0 || age > 0.4) return;
  const k = age / 0.4;
  c.save(); c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; c.lineWidth = 10 * (1 - k) + 2;
  c.beginPath(); c.arc(x, y, r + 70 * ease.outCubic(k), 0, TAU); c.stroke(); c.restore();
}

// ------------------------------------------------------------------ the match cut and the star burst
/** a copy of the banner's Sponsored chip flies out of the TV into Google's words, where it lands as the highlight */
export function chipFlight(c: C, t: number, tl: TL) {
  const land = tl.panels[1]!.swap + 0.25;
  if (t < tl.chip || t >= land) return;
  const k = ease.inOutCubic(clamp((t - tl.chip) / (land - tl.chip)));
  const lift = Math.sin(Math.PI * k);
  // from the chip on the flat screen (origin 42, 449) to the highlight on the card (origin 40, 446)
  const b = helpBand();
  const x = lerp(88, 40 + b.x, k), y = lerp(523, CARDY - CH / 2 + b.y, k) - 60 * lift;
  const w = lerp(262, b.w, k), h = lerp(62, b.h, k);
  c.save();
  c.translate(x + w / 2, y + h / 2); c.rotate(-0.08 * lift);
  c.shadowColor = 'rgba(0,0,0,0.4)'; c.shadowBlur = 26 * lift; c.shadowOffsetY = 16 * lift;
  c.fillStyle = AD; rr(c, -w / 2, -h / 2, w, h, lerp(14, 1, k)); c.fill(); c.shadowColor = 'transparent';
  txt(c, k < 0.5 ? 'Sponsored' : 'sponsored', 0, lerp(14, 34, k), lerp(44, 116, k), B9, '#1b1606', 'center');
  c.restore();
}
/** gold shards off both sides of the star count as it is stamped (kept clear of the card's text lines) */
export function burst(c: C, age: number, x: number, y: number) {
  if (age < 0 || age > 0.55) return;
  const k = age / 0.55, d = ease.outCubic(k);
  c.save(); c.globalAlpha = 1 - k * k;
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? Math.PI : 0, a = side + ((i >> 1) - 3) * 0.13 + 0.05 * (hash(i, 9) - 0.5);
    c.save();
    c.translate(x + Math.cos(a) * (385 + 120 * d), y + Math.sin(a) * (200 + 140 * d));
    c.rotate(a);
    c.fillStyle = i % 3 ? '#ffc533' : ORANGE;
    c.fillRect(-18, -5, 36 * (1 - 0.6 * k), 10);
    c.restore();
  }
  c.restore();
}

// ------------------------------------------------------------------ the drawer (switched off, not uninstalled)
/** The console with its drawer: `up` 0..1 it rises in, `open` 0..1, `card` the old screen on its way in (0..1), `stamp` 0..1. */
export function drawer(c: C, t: number, up: number, open: number, card: number, stamp: number) {
  if (up <= 0) return;
  const oy = (1 - ease.outCubic(up)) * 420;
  c.save(); c.translate(0, oy);
  c.globalAlpha = clamp(up * 2);
  // the console body and the dark inside of the drawer
  c.save(); c.shadowColor = 'rgba(40,20,0,0.35)'; c.shadowBlur = 36; c.shadowOffsetY = 18;
  const body = c.createLinearGradient(0, 960, 0, 1180);
  body.addColorStop(0, '#4a4a55'); body.addColorStop(1, '#2c2c34');
  c.fillStyle = body; rr(c, 58, 962, 824, 210, 30); c.fill(); c.restore();
  // its top, seen slightly from above, with a lit back edge
  const top = c.createLinearGradient(0, 944, 0, 968);
  top.addColorStop(0, '#7b7b89'); top.addColorStop(1, '#5c5c69');
  c.fillStyle = top; c.beginPath(); c.moveTo(92, 946); c.lineTo(848, 946); c.lineTo(878, 970); c.lineTo(62, 970); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(92, 946, 756, 3);
  const cavity = c.createLinearGradient(0, 978, 0, 1156);
  cavity.addColorStop(0, '#050506'); cavity.addColorStop(0.5, '#141418'); cavity.addColorStop(1, '#1f1f26');
  c.fillStyle = cavity; rr(c, 84, 978, 772, 178, 18); c.fill();
  // the drawer box coming out: two side walls and its floor, narrowing toward the back
  if (open > 0.01) {
    const fy = 966 + 150 * open + 12;
    c.fillStyle = '#202027'; c.beginPath(); c.moveTo(130, 986); c.lineTo(810, 986); c.lineTo(850, fy); c.lineTo(90, fy); c.closePath(); c.fill();
    c.fillStyle = '#4b4b56';
    for (const [bx, fx] of [[130, 90], [810, 850]] as const) { c.beginPath(); c.moveTo(bx, 986); c.lineTo(fx, fy); c.lineTo(fx + (fx < 470 ? 18 : -18), fy); c.lineTo(bx + (bx < 470 ? 12 : -12), 992); c.closePath(); c.fill(); }
  }
  c.restore();
  // the old stock screen falls out of the TV into the drawer
  if (card > 0 && card < 1.0001) {
    const k = ease.inOutCubic(clamp(card));
    const sc = lerp(1, 0.34, k);
    const cx = 470, cy = lerp(690, 1066, k) - Math.sin(Math.PI * k) * 46;
    c.save();
    if (k > 0.6) { c.beginPath(); c.rect(0, 0, 1080, 1150 + oy); c.clip(); }
    c.translate(cx, cy + oy * k); c.rotate(-0.07 * Math.sin(Math.PI * k)); c.scale(sc, sc); c.translate(-SW / 2, -SH / 2);
    c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 30; c.shadowOffsetY = 16;
    c.fillStyle = '#000'; rr(c, 0, 0, SW, SH, 18); c.fill(); c.shadowColor = 'transparent';
    c.save(); rr(c, 0, 0, SW, SH, 18); c.clip();
    drawStock(c, t, { dim: 0.55 * clamp(card * 3) });
    c.restore(); c.restore();
  }
  // the drawer front, sliding
  c.save(); c.translate(0, oy + 150 * open);
  c.globalAlpha = clamp(up * 2);
  c.save(); c.shadowColor = 'rgba(0,0,0,0.4)'; c.shadowBlur = 24; c.shadowOffsetY = 12;
  const fr = c.createLinearGradient(0, 966, 0, 1150);
  fr.addColorStop(0, '#5a5a66'); fr.addColorStop(1, '#383841');
  c.fillStyle = fr; rr(c, 76, 966, 788, 186, 22); c.fill(); c.restore();
  // the front panel's right edge, turned away from the light
  c.fillStyle = '#26262d'; c.beginPath(); c.moveTo(864, 980); c.lineTo(880, 968); c.lineTo(880, 1136); c.lineTo(864, 1142); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.22)'; rr(c, 96, 970, 748, 4, 2); c.fill();
  c.fillStyle = '#c9c5bd'; rr(c, 390, 984, 160, 14, 7); c.fill();
  const s = clamp(stamp);
  if (s > 0) {
    const sc = 1.25 - 0.25 * ease.outBack(s);
    c.save(); c.translate(470, 1080); c.scale(sc, sc); c.globalAlpha *= clamp(s * 3);
    txt(c, 'SWITCHED OFF', 0, -2, 60, B9, ORANGE, 'center', 2);
    txt(c, 'not uninstalled', 0, 52, 40, B7, CREAM, 'center', 1);
    c.restore();
  } else {
    txt(c, 'the stock home screen', 470, 1088, 38, B5, 'rgba(243,239,230,0.75)', 'center');
  }
  c.restore();
}

// ------------------------------------------------------------------ the ad leaping out of the screen
let shadowSprite: HTMLCanvasElement | null = null;
function softShadow() {
  if (shadowSprite) return shadowSprite;
  shadowSprite = document.createElement('canvas'); shadowSprite.width = 250; shadowSprite.height = 110;
  const c = shadowSprite.getContext('2d', { willReadFrequently: true })!;
  c.filter = 'blur(12px)'; c.fillStyle = 'rgba(0,0,0,0.75)'; c.beginPath(); c.roundRect(34, 30, 182, 50, 8); c.fill();
  return shadowSprite;
}
/** `k` 0..1 = how far the banner has come out of the TV screen (origin of the screen at 42, 449): it lifts off toward the
 *  viewer with a paper-sticker edge and a shadow on the screen behind it. It hovers on whole cycles of the loop, so the
 *  last frame matches frame 0; `punch` adds a beat of extra size. */
export function popAd(c: C, t: number, D: number, k: number, punch = 0) {
  if (k <= 0) return;
  // it narrows only as it lifts, so it lands exactly on the screen's slot and stays inside the safe width once out
  const hover = Math.sin((t / D) * TAU * 14), wobble = Math.sin((t / D) * TAU * 40);
  const bw = lerp(812, 770, clamp(k)), bh = (BANNER_H * bw) / 812, sc = 1 + 0.1 * k + punch + 0.012 * k * hover;
  const cx = 470, cy = 449 + 56 + bh / 2 - 34 * k + 7 * k * hover;
  c.save();
  c.globalAlpha = clamp(k * 2);
  c.drawImage(softShadow(), cx - (bw * sc) / 2 - 110 * sc, cy - (bh * sc) / 2 - 70 + 56 * k, bw * sc + 220 * sc, bh * sc + 200);
  c.restore();
  c.save(); c.translate(cx, cy); c.rotate(-0.04 * k + 0.008 * k * wobble); c.scale(sc, sc);
  c.fillStyle = CREAM; rr(c, -bw / 2 - 9 * k, -bh / 2 - 9 * k, bw + 18 * k, bh + 18 * k, 28); c.fill();
  drawBanner(c, -bw / 2, -bh / 2, bw, bh, t);
  c.restore();
}

/** the product's own switch on the TV screen: Free My TV > Home Screen, the choice moving to Free My TV */
export function toggle(c: C, k: number, appear: number) {
  if (appear <= 0) return;
  const s = 0.9 + 0.1 * ease.outBack(clamp(appear));
  c.save(); c.translate(SW / 2, SH / 2); c.scale(s, s); c.globalAlpha = clamp(appear * 2);
  c.fillStyle = 'rgba(20,24,36,0.97)'; rr(c, -350, -150, 700, 300, 40); c.fill();
  txt(c, 'Free My TV  ›  Home Screen', -310, -92, 34, B7, '#9fb0c8');
  const e = ease.inOutQuad(clamp(k));
  for (const y of [-66, 40]) { c.fillStyle = 'rgba(255,255,255,0.08)'; rr(c, -320, y, 640, 92, 26); c.fill(); }
  c.fillStyle = '#eef3fa'; rr(c, -320, lerp(40, -66, e), 640, 92, 26); c.fill();
  [['Free My TV', -66], ['Original', 40]].forEach(([label, y], i) => {
    const on = i === 0 ? e : 1 - e, ty = y as number;
    txt(c, label as string, -288, ty + 62, 48, B9, on > 0.5 ? '#10131b' : '#eef3fa');
    c.strokeStyle = on > 0.5 ? '#2f8cff' : '#59607a'; c.lineWidth = 6; c.beginPath(); c.arc(266, ty + 46, 22, 0, TAU); c.stroke();
    if (on > 0.5) { c.fillStyle = '#2f8cff'; c.beginPath(); c.arc(266, ty + 46, 12, 0, TAU); c.fill(); }
  });
  c.restore();
}

/** the BEFORE | AFTER divider on the TV screen at fraction `f` (BEFORE keeps the left part), with a tag for each side */
export function divider(c: C, f: number) {
  const tag = (label: string, x: number, bg: string, fg: string, a: number) => {
    if (a <= 0) return;
    const w = measure(label, B9, 40, 2) + 44;
    c.save(); c.globalAlpha = a; c.fillStyle = bg; rr(c, x < SW / 2 ? x : x - w, 10, w, 64, 32); c.fill();
    txt(c, label, x < SW / 2 ? x + 22 : x - w + 22, 56, 40, B9, fg, 'left', 2);
    c.restore();
  };
  tag('BEFORE', 14, 'rgba(20,20,22,0.92)', CREAM, clamp((f - 0.2) / 0.2));
  tag('AFTER', SW - 14, ORANGE, INK, clamp((0.8 - f) / 0.2));
  if (f <= 0.002 || f >= 0.998) return;
  const x = SW * f, y = SH / 2;
  c.save();
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x - 9, 0, 18, SH);
  c.fillStyle = '#ffffff'; c.fillRect(x - 4, 0, 8, SH);
  c.beginPath(); c.arc(x, y, 30, 0, TAU); c.fill();
  c.fillStyle = INK;
  for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * 20, y); c.lineTo(x + d * 7, y - 11); c.lineTo(x + d * 7, y + 11); c.closePath(); c.fill(); }
  c.restore();
}

/** the small chip on the stock screen once Original is back */
export function originalChip(c: C, k: number) {
  if (k <= 0) return;
  const s = 'Original';
  const w = measure(s, B9, 52) + 124;
  const e = ease.outBack(clamp(k));
  // over the sunset art, clear of the banner's chip and buttons
  c.save(); c.translate(SW - 196, 128); c.scale(e, e); c.globalAlpha = clamp(k * 2.5);
  c.fillStyle = 'rgba(20,20,22,0.94)'; rr(c, -w / 2, -48, w, 96, 48); c.fill();
  c.strokeStyle = ORANGE; c.lineWidth = 4; rr(c, -w / 2, -48, w, 96, 48); c.stroke();
  c.fillStyle = ORANGE; c.beginPath(); c.arc(-w / 2 + 50, 0, 17, 0, TAU); c.fill();
  txt(c, s, -w / 2 + 84, 18, 52, B9, CREAM);
  c.restore();
}
