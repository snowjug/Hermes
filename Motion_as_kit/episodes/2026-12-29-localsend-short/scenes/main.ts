// LocalSend Short, "airmail" (kinetic style, KINETIC.md): cream writing paper, one postcard per spoken beat, pushed off by the
// next. An email to yourself slams over an iPhone and a PC and is crossed out; the photo folds into a paper plane and flies
// across; Nut (the hex-nut helper) is the courier; the post counter carries the name from frame 0. Frame 0 and the last frame
// are the same picture, so it loops. Recreated screens carry an ILLUSTRATION tag.
import type { Frame, PostOverrides } from '@engine/scene';
import { W, H } from '@engine/gl';
import { rgba } from '@engine/palette';
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU } from '@engine/util';
import type { Line } from '@engine/lyrics';
import { Stage } from '@kit/_stage';
import { subscribe } from '@kit/_subscribe';
import * as K from '@kit/_kinetic';
import { appWindow, desktop, downloads, laptop, linuxBox, lsLogo, phone, pointer, progressPage, requestPage, rr, scales, sendTab, softShadow, TEAL, text, thumb, tick } from './devices';
import { between, dart, flying, photoCanvas, upright, type Pose } from './plane';

type C = CanvasRenderingContext2D;
const HEAVY = F.archivo(100, 900), BOLD = F.archivo(100, 700), MID = F.archivo(100, 500), COND = F.archivo(87.5, 900), MONO = F.mono(600), SCRIPT = F.serif(600, true);
const CX = 500, CY = 876, CW = 880, CH = 720, FL = 1396;
const AIR = '#CDD9F3'; // a card darker than the paper, so its push counts as a new picture
const RED = '#D7263D', BLUE = '#1F5AA6', CREAM = '#FCF8EE', INK = '#14213D', PAPER = '#F4ECDC';
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const STARS = '106k+', AS_OF = 'as of 29 Dec 2026'; // api.github.com/repos/localsend/localsend: 106,949 stars
// the first card: the phone (left), the PC (right) and the flight between them, card-local px
const PX = -236, PY = 80, PH = 484, LX = 162, LY = 92, LW = 456, SHEET = 146;
// caption phrases, words per phrase for each script line, broken at natural pauses
const GROUPS = [[4, 2, 3, 3, 2], [3, 3, 2, 2, 3], [2, 2, 3], [4, 2], [2, 3, 2, 4], [2, 2, 3, 3, 2, 3], [2, 4, 4], [2, 3, 1, 3]];
const inOutSine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);
const halfFrame = (t: number) => (Math.floor(t * 30) + 0.5) / 30;
/** a decaying shake of `amp` px starting at t0 */
const jolt = (t: number, t0: number, amp: number) => (t <= t0 ? 0 : amp * Math.exp(-(t - t0) * 12) * Math.sin((t - t0) * 60));

interface CardOpts { over?: () => void; dx?: number; still?: boolean; age?: number; vout?: boolean; under?: boolean }

export default class LocalSendShort extends Stage {
  private T: Record<string, number> = {};
  private caps: K.Phrase[] = [];
  private dur = 30;
  private photo!: HTMLCanvasElement;
  private paper!: HTMLCanvasElement;
  private stampPaper!: HTMLCanvasElement;

  build() {
    const L = this.ctx.lyrics.lines;
    const at = (line: number, word: string) => {
      const w = L[line]!.words.find((x) => key(x.w) === key(word));
      if (!w) throw new Error(`no word '${word}' in line ${line}`);
      return w.start;
    };
    this.dur = this.ctx.audio.duration;
    // a push takes K.PUSH; it starts in the pause before its beat, on a half frame, inside one whole second (few 16-sample parts)
    const inOnePart = (c: number) => halfFrame(c % 1 > 0.62 ? Math.floor(c) + 0.6 : c);
    const cut = (i: number) => inOnePart(L[i]!.start - 0.14);
    Object.assign(this.T, {
      // L0 "Stop emailing yourself photos. Your iPhone can send them straight to a Windows PC."
      emailing: at(0, 'emailing'), photos: at(0, 'photos'), fold: at(0, 'Your'), land: at(0, 'Windows'),
      // L1 the how-to
      c1: halfFrame(L[1]!.start - 0.5), pick: at(1, 'Pick'), pphoto: at(1, 'photo'), tap: at(1, 'tap'), c1b: halfFrame(at(1, 'hit') - 0.52), accept: at(1, 'Accept'), its: at(1, "it's"), dl: at(1, 'Downloads'),
      // L2 no cable, no cloud, no account
      c2: cut(2), cable: at(2, 'cable'), cloud: at(2, 'cloud'), account: at(2, 'account') - 0.1, c3: halfFrame(at(2, 'account') + 0.97),
      // L3 the other devices
      android: at(3, 'Android'), macs: at(3, 'Macs'), linux: at(3, 'Linux'),
      // L4 the name, then the proof
      c4: cut(4), ls: at(4, 'LocalSend'), freeApp: at(4, 'a'), c4b: halfFrame(at(4, 'open') + 0.5), over: at(4, 'over'), stars: at(4, 'stars'),
      // L5 the trick
      c5: cut(5), trick: at(5, 'trick'), find: at(5, 'find'), devices: at(5, 'devices'), each: at(5, 'each'), c5b: halfFrame(at(5, 'so') - 0.14), files: at(5, 'files'), never: at(5, 'never'),
      // L6 the catch, L7 the question that runs back into L0
      c6: cut(6), catch: at(6, 'catch'), both: at(6, 'both'), same: at(6, 'same'), c7: halfFrame(at(7, 'What') - 0.12), email: at(7, 'email'), yourself: at(7, 'yourself'), // L7 starts late: its card waits for it
      loop: inOnePart(this.dur - 0.62), // the push and its settle finish before the last frame
    });
    let n = 0;
    const grouped: Line[] = L.flatMap((l, i) => {
      if (GROUPS[i]!.reduce((a, b) => a + b, 0) !== l.words.length) throw new Error(`caption groups of line ${i} do not add up`);
      let k = 0;
      return GROUPS[i]!.map((g) => { const words = l.words.slice(k, (k += g)); return { i: n++, text: words.map((w) => w.w).join(' '), start: words[0]!.start, end: words[words.length - 1]!.end, words }; });
    });
    this.caps = K.phrases(grouped, ['emailing', 'iPhone', 'Windows', 'tap', 'Accept', 'Downloads', 'cable', 'cloud', 'account', 'Android', 'Linux', 'LocalSend', 'free', 'stars', 'find', 'never', 'catch', 'same', 'email', 'Now'], this.dur, { size: 68, maxW: 830, maxWords: 10 });
    this.caps[this.caps.length - 1]!.end = this.dur - 0.1; // gone before the loop: frame 0 has no caption
    this.photo = photoCanvas();
    this.paper = this.makePaper();
    this.stampPaper = this.makeStamp();
  }

  // ------------------------------------------------------------------------------------------ backdrop: paper, postmark, stripes
  private makePaper() {
    const cv = document.createElement('canvas'); cv.width = W + 96; cv.height = H;
    const c = cv.getContext('2d', { willReadFrequently: true })!;
    c.fillStyle = PAPER; c.fillRect(0, 0, W + 96, H);
    c.translate(48, 0);
    const l = c.createRadialGradient(120, 320, 80, 120, 320, 1800); // the light comes from the top left
    l.addColorStop(0, 'rgba(255,250,236,0.55)'); l.addColorStop(0.45, 'rgba(255,250,236,0)'); l.addColorStop(1, 'rgba(70,45,20,0.16)');
    c.fillStyle = l; c.fillRect(-48, 0, W + 96, H);
    c.fillStyle = 'rgba(31,90,166,0.10)';
    for (let y = 150; y < H - 60; y += 58) c.fillRect(-48, y, W + 96, 2);
    c.fillStyle = 'rgba(215,38,61,0.18)'; c.fillRect(34, 0, 3, H);
    for (let i = 0; i < 9600; i++) {
      c.fillStyle = hash(i, 3, 7) < 0.5 ? 'rgba(120,96,60,0.10)' : 'rgba(255,255,255,0.45)';
      c.fillRect(hash(i, 1, 2) * (W + 96) - 48, hash(i, 2, 3) * H, 1.6 + 2.2 * hash(i, 4, 5), 1.4);
    }
    c.save(); c.translate(826, 214); c.rotate(-0.16); c.strokeStyle = 'rgba(20,33,61,0.42)'; c.lineWidth = 3.5;
    c.beginPath(); c.arc(0, 0, 74, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, 58, 0, TAU); c.stroke();
    c.font = font(MONO, 17); c.fillStyle = 'rgba(20,33,61,0.6)'; c.textAlign = 'center';
    c.fillText('VIA YOUR', 0, -12); c.fillText('WI-FI', 0, 12); c.fillText('· LAN ·', 0, 36);
    c.restore();
    c.strokeStyle = 'rgba(20,33,61,0.35)'; c.lineWidth = 3;
    for (let k = 0; k < 4; k++) { c.beginPath(); for (let x = 560; x <= 744; x += 8) c.lineTo(x, 190 + k * 17 + 6 * Math.sin(x / 17)); c.stroke(); }
    c.font = font(SCRIPT, 66); c.fillStyle = BLUE; c.textAlign = 'left'; c.fillText('par avion', 118, 232);
    c.strokeStyle = BLUE; c.lineWidth = 3; c.beginPath(); c.moveTo(122, 252); c.lineTo(380, 252); c.stroke();
    return cv;
  }

  /** Airmail stripes filling the rectangle (red, paper, blue, paper). */
  private stripes(c: C, x: number, y: number, w: number, h: number) {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.fillStyle = CREAM; c.fillRect(x, y, w, h);
    for (let u = x - h - 96; u < x + w + h; u += 96) {
      c.fillStyle = RED; c.beginPath(); c.moveTo(u, y + h); c.lineTo(u + h, y); c.lineTo(u + h + 30, y); c.lineTo(u + 30, y + h); c.closePath(); c.fill();
      c.fillStyle = BLUE; c.beginPath(); c.moveTo(u + 48, y + h); c.lineTo(u + 48 + h, y); c.lineTo(u + 78 + h, y); c.lineTo(u + 78, y + h); c.closePath(); c.fill();
    }
    c.restore();
  }

  private backdrop(c: C, t: number) {
    const T = this.T;
    let off = 0; // the paper drifts against each push
    for (const k of [T.c1, T.c1b, T.c3, T.c4, T.c4b, T.c5, T.c6, T.c7, T.loop]) { const u = (t - k!) / K.PUSH; if (u > 0 && u < 1) off = 40 * Math.sin(Math.PI * u); }
    const [wx, wy] = this.sway(t);
    c.drawImage(this.paper, -48 + off + 0.3 * wx, 0.3 * wy, W + 96, H);
    const d = t - T.emailing!; // "stop": the page flushes red as the draft is crossed out
    if (d > 0 && d < 0.55) { c.fillStyle = `rgba(215,38,61,${0.24 * (d < 0.08 ? d / 0.08 : 1 - clamp((d - 0.2) / 0.35))})`; c.fillRect(0, 0, W, H); }
    const a = clamp((t - T.fold!) / 0.28), b = clamp((t - T.c1!) / 0.28); // the flight: a sunset glow, opening from the phone
    const la = clamp((t - T.land!) / 0.4), arrived = Math.sin(Math.PI * la); // arrived: the glow turns mint for a breath
    if (a > 0 && b < 1) {
      c.save(); c.beginPath(); c.arc(CX + PX, CY + PY, ease.inOutCubic(a) * 1900, 0, TAU); c.clip();
      c.fillStyle = `rgba(255,150,60,${0.28 * (1 - b)})`; c.fillRect(0, 0, W, H); c.restore();
    }
    if (arrived > 0.01) { // the PC breathes mint as the photo lands
      const g = c.createRadialGradient(CX + LX, CY + LY, 80, CX + LX, CY + LY, 700);
      g.addColorStop(0, `rgba(60,210,170,${0.45 * arrived})`); g.addColorStop(1, 'rgba(60,210,170,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    this.stripes(c, 0, 0, W, 26);
    this.stripes(c, 0, H - 26, W, 26);
  }

  // ------------------------------------------------------------------------------------------ postcards
  private push(t: number, a: number, b: number) { return 1 + 0.05 * clamp((t - a) / Math.max(1, b - a)); }
  private float(t: number, a: number) { return 4 * Math.sin(Math.max(0, t - a) * 2.1); }
  /** A slow camera sway, a whole number of turns ending on the last frame (= frame 0); each layer takes its own share. */
  private sway(t: number): [number, number] { const u = (TAU * t) / (this.dur - 1 / 30); return [22 * Math.sin(3 * u), 14 * Math.sin(4 * u)]; }

  /** A postcard at the origin: a shadow that tightens as it lands, the airmail border, the content, a key light, a band of light. */
  private postcard(c: C, fill: string, draw: () => void, age: number) {
    const lift = 22 * (1 - ease.outCubic(clamp(age / 0.6)));
    softShadow(c, -CW / 2, -CH / 2, CW, CH, 26, 22, 0.34, 24 + lift);
    c.save(); rr(c, -CW / 2, -CH / 2, CW, CH, 26); c.clip();
    this.stripes(c, -CW / 2, -CH / 2, CW, CH);
    c.fillStyle = fill; rr(c, -CW / 2 + 18, -CH / 2 + 18, CW - 36, CH - 36, 14); c.fill();
    c.save(); rr(c, -CW / 2 + 18, -CH / 2 + 18, CW - 36, CH - 36, 14); c.clip();
    const k = c.createRadialGradient(-CW / 2 + 140, -CH / 2 + 60, 40, -CW / 2 + 140, -CH / 2 + 60, 980); // key light on the card stock
    k.addColorStop(0, 'rgba(255,252,240,0.55)'); k.addColorStop(0.45, 'rgba(255,252,240,0)'); k.addColorStop(1, 'rgba(45,28,12,0.13)');
    c.fillStyle = k; c.fillRect(-CW / 2, -CH / 2, CW, CH);
    draw();
    const e = c.createLinearGradient(-CW / 2, -CH / 2, CW / 2, CH / 2); // and a light falloff over everything on it
    e.addColorStop(0.55, 'rgba(45,28,12,0)'); e.addColorStop(1, 'rgba(45,28,12,0.10)');
    c.fillStyle = e; c.fillRect(-CW / 2, -CH / 2, CW, CH);
    const u = (age - 0.25) / 0.6;
    if (u > 0 && u < 1) {
      const x = lerp(-CW / 2 - 240, CW / 2 + 240, u), g = c.createLinearGradient(x - 180, -120, x + 180, 120);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.30)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(-CW / 2, -CH / 2, CW, CH);
    }
    c.restore();
    c.restore();
  }

  /** A soft drop shadow under a box on a card. */
  private shadow(c: C, x: number, y: number, w: number, h: number, r: number) {
    softShadow(c, x, y, w, h, r, 10, 0.28, 10);
  }

  /** Pushed in and out, slowly pushed into, swaying while it holds; `over` draws on top of the card's edge, a layer nearer. */
  private card(c: C, t: number, tIn: number, tOut: number, fill: string, draw: () => void, o: CardOpts = {}) {
    const m = K.pushed(t, tIn, tOut, 1100);
    if (!m) return;
    const s = o.still ? 1 : this.push(t, Math.max(0, tIn), Math.min(tOut, this.dur));
    let dx = m.x, dy = m.y, k = 1, rot = m.rot;
    if (o.vout || o.under) { // a stack of postcards: the top one drops away, the next is already underneath
      const a = tIn <= 0 ? 1 : ease.inOutCubic(clamp((t - tIn) / K.PUSH)), b = ease.inOutCubic(clamp((t - tOut) / K.PUSH));
      const settle = tIn <= 0 ? 0 : -22 * Math.sin(Math.PI * clamp((t - tIn - K.PUSH) / 0.2)), g = ease.inQuad(clamp((t - tOut) / K.PUSH));
      dx = o.under ? -b * 1100 : (1 - a) * 1100 + settle - b * 1100; // an under card leaves with the next push
      if (o.under) { k = lerp(0.92, 1, ease.outBack(clamp((t - tIn) / K.PUSH), 1.6)); rot = 0; }
      if (o.vout) { dx = o.under ? 0 : (1 - a) * 1100 + settle; dy = g * 1450; rot += 0.09 * g; } // gravity
    }
    const [wx, wy] = this.sway(t);
    c.save();
    c.translate(CX + dx + (o.dx ?? 0) + wx, CY + dy + (o.still ? 0 : this.float(t, tIn <= 0 ? 0 : tIn + K.PUSH)) + wy);
    c.rotate(rot); c.scale(k * s, k * s);
    this.postcard(c, fill, draw, o.age ?? (tIn > 0 ? t - tIn : 9));
    if (o.over) { c.save(); c.translate(0.8 * wx, 0.8 * wy); o.over(); c.restore(); }
    c.restore();
  }

  /** The result card grows out of the photo tile in Downloads (a match cut instead of a push). */
  private zoomCard(c: C, t: number) {
    const T = this.T, u = ease.outBack(clamp((t - T.c2!) / K.PUSH), 1.2), k = lerp(0.36, 1, u), s = this.push(t, T.c2! - K.PUSH, T.c3!);
    const [wx, wy] = this.sway(t);
    c.save(); c.translate(CX + lerp(75, 0, u) + wx, CY + lerp(-100, 0, u) + this.float(t, T.c2!) + wy); c.scale(k * s, k * s);
    this.postcard(c, '#FFF4D6', () => this.result(c, t), 9);
    c.translate(0.8 * wx, 0.8 * wy); this.resultStamps(c, t);
    c.restore();
  }

  private tag(c: C, x = 376, y = 328, col = 'rgba(20,33,61,0.62)') { text(c, 'ILLUSTRATION', x, y, 26, col, { fam: MONO, align: 'right' }); }

  // ------------------------------------------------------------------------------------------ counter, steps, captions
  private counter(c: C) {
    const x = 56, y = FL, w = 888, h = 118;
    softShadow(c, x, y, w, h, 26, 16, 0.3, 14);
    c.fillStyle = INK; rr(c, x, y, w, h, 26); c.fill();
    this.stripes(c, x + 30, y - 4, w - 60, 9);
    const ix = x + 66, iy = y + h / 2 + 3;
    c.fillStyle = '#FFFFFF'; rr(c, ix - 38, iy - 38, 76, 76, 18); c.fill();
    lsLogo(c, ix, iy, 29);
    text(c, 'LocalSend', x + 126, iy + 16, 48, PAPER, { fam: HEAVY });
    c.save(); c.translate(x + w - 320, iy - 1); K.pill(c, 'free', 0, 0, { size: 32, fill: RED, col: '#FFFFFF' }); c.restore();
    c.save(); c.translate(x + w - 140, iy - 1); K.pill(c, 'Apache-2.0', 0, 0, { size: 28, fill: '#0F5F63', col: '#FFFFFF' }); c.restore();
  }

  /** The three steps, greyed from the start of the how-to so the viewer sees what is coming; each lights on its word. */
  private tracker(c: C, t: number) {
    const T = this.T;
    const a = clamp((t - T.c1! - 0.2) / 0.2) * (1 - clamp((t - T.c2!) / 0.15));
    if (a <= 0) return;
    const steps: [string, string, number][] = [['1', 'Pick', T.pick!], ['2', 'Tap', T.tap!], ['3', 'Accept', T.accept!]];
    const widths = steps.map(([, s]) => measure(s, HEAVY, 36) + 100);
    let x = 482 - (widths.reduce((p, q) => p + q, 0) + 32) / 2;
    c.save(); c.globalAlpha = a;
    steps.forEach(([num, label, at], i) => {
      const w = widths[i]!, on = t >= at, pop = on ? 1 + 0.14 * Math.exp(-(t - at) * 12) : 1;
      c.save(); c.translate(x + w / 2, 444); c.scale(pop, pop);
      c.fillStyle = on ? INK : '#FFFFFF'; rr(c, -w / 2, -31, w, 62, 31); c.fill();
      c.strokeStyle = on ? INK : 'rgba(20,33,61,0.3)'; c.lineWidth = 3; c.stroke();
      c.fillStyle = on ? RED : '#C9CED8'; c.beginPath(); c.arc(-w / 2 + 33, 0, 22, 0, TAU); c.fill();
      text(c, num, -w / 2 + 33, 10, 28, '#FFFFFF', { fam: HEAVY, align: 'center' });
      text(c, label, -w / 2 + 66, 13, 36, on ? '#FFFFFF' : 'rgba(20,33,61,0.55)', { fam: HEAVY });
      c.restore();
      x += w + 16;
    });
    c.restore();
  }

  private captions(c: C, t: number) {
    const tq = Math.round(t * 30) / 30; // pick words on the frame: a switch inside the shutter printed both
    const p = this.caps.find((q) => tq >= q.start - 0.05 && tq < q.end);
    if (!p) return;
    const cx = 482, y = 382, size = p.size;
    c.save(); c.font = font(HEAVY, size); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    p.words.forEach((w, i) => {
      const t0 = w.start - 0.05;
      const next = p.words[i + 1]?.start ?? p.end + 1;
      const current = tq < next - 0.05;
      const x = cx + p.xs[i]!, ww = p.ws[i]!;
      if (tq < t0) { c.fillStyle = 'rgba(20,33,61,0.15)'; c.fillText(w.w, x, y); return; } // the phrase holds its place; nothing slides
      const u = clamp((t - t0) / 0.1), punch = 1 + 0.13 * (1 - ease.outCubic(u)), rise = 14 * (1 - ease.outCubic(u));
      c.save();
      c.translate(x + ww / 2, y - size * 0.32 + rise); c.scale(punch, punch); c.translate(-(x + ww / 2), -(y - size * 0.32));
      c.globalAlpha = clamp(u * 1.6);
      c.fillStyle = current ? INK : '#4B5678';
      if (i === p.key) {
        const m = ease.outCubic(clamp((t - t0 - 0.02) / 0.16)), pad = size * 0.2;
        c.fillStyle = INK; c.fillText(w.w, x, y);
        rr(c, x - pad, y - size * 0.88, (ww + 2 * pad) * m, size * 1.16, 14); c.fillStyle = RED; c.fill(); c.clip();
        c.fillStyle = '#FFFFFF';
      }
      c.fillText(w.w, x, y);
      c.restore();
    });
    c.restore();
  }

  // ------------------------------------------------------------------------------------------ card 0: not email, this
  private opening(c: C, t: number) {
    const T = this.T;
    text(c, 'iPHONE → PC', 0, -232, 112, INK, { fam: COND, align: 'center' }); // the claim, on frame 0
    const fold = T.fold!, land = T.land!, fly0 = fold + 0.45, fly1 = land - 0.42;
    const p0: [number, number] = [PX, PY], p1: [number, number] = [-40, -300], p2: [number, number] = [LX, LY - 8];
    const bz = (k: number): [number, number] => { const m = 1 - k; return [m * m * p0[0] + 2 * m * k * p1[0] + k * k * p2[0], m * m * p0[1] + 2 * m * k * p1[1] + k * k * p2[1]]; };
    const route = (k: number, col: string, lw: number) => { c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.setLineDash([14, 14]); c.beginPath(); for (let i = 0; i <= 30; i++) { const [x, y] = bz((i / 30) * k); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); c.restore(); };
    route(1, rgba('acid', t < fold ? 0.7 : 0.28), t < fold ? 8 : 5); // on the cover it says "from here to there"
    phone(c, PX, PY, PH, (sw, sh) => {
      c.fillStyle = '#10131A'; c.fillRect(0, 0, sw, sh);
      if (t < fold) thumb(c, this.photo, sw / 2 - SHEET * 0.75, sh / 2 - SHEET, SHEET * 1.5, SHEET * 2, 2);
      else {
        c.setLineDash([12, 10]); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3; rr(c, sw / 2 - SHEET * 0.75, sh / 2 - SHEET, SHEET * 1.5, SHEET * 2, 8); c.stroke(); c.setLineDash([]);
        if (t > land) { text(c, 'Sent', sw / 2 - 24, sh / 2 + 12, 40, '#7CE0A3', { fam: HEAVY, align: 'center' }); tick(c, sw / 2 + 64, sh / 2 - 2, 16, '#7CE0A3', 8); }
        else { // the progress shows on the phone it leaves (read on whole frames, or two numbers print at once)
          const sent = Math.floor(clamp((Math.round(t * 30) / 30 - fold) / (land - fold)) * 100);
          text(c, `${Math.min(99, sent)}%`, sw / 2, sh - 46, 46, '#FFFFFF', { fam: HEAVY, align: 'center' }); // under the slot, clear of the plane
          text(c, 'sending', sw / 2, sh - 16, 26, '#7CE0A3', { fam: HEAVY, align: 'center' });
        }
      }
    });
    laptop(c, LX, LY, LW, (sw, sh) => {
      desktop(c, sw, sh);
      appWindow(c, sw * 0.17, sh * 0.08, sw * 0.66, sh * 0.78, 'Downloads', (w, h) => {
        if (t >= land) {
          c.save(); c.translate(w / 2, h / 2); const k = 1 + 0.22 * ease.outBack(clamp((t - land - 0.1) / 0.3), 2); c.scale(k, k);
          thumb(c, this.photo, -45, -60, 90, 120, 7);
          c.restore();
          c.fillStyle = TEAL; c.beginPath(); c.arc(w / 2 + 72, h / 2 - 44, 22, 0, TAU); c.fill();
          tick(c, w / 2 + 72, h / 2 - 44, 11, '#FFFFFF', 6);
        } else {
          c.strokeStyle = 'rgba(20,33,61,0.25)'; c.setLineDash([10, 8]); c.lineWidth = 3; rr(c, w / 2 - 45, h / 2 - 60, 90, 120, 7); c.stroke(); c.setLineDash([]);
        }
      });
      if (t >= land + 0.15) { // it opens: the arrived photo fills the screen, dog and all
        const u = ease.outCubic(clamp((t - land - 0.15) / 0.25));
        thumb(c, this.photo, lerp(sw / 2 - 55, 0, u), lerp(sh * 0.47 - 54, 0, u), lerp(110, sw, u), lerp(146, sh, u), lerp(8, 0, u), 1, lerp(0.5, 0.7, u));
        c.fillStyle = TEAL; c.beginPath(); c.arc(sw - 34, 34, 22, 0, TAU); c.fill();
        tick(c, sw - 34, 34, 11, '#FFFFFF', 6);
      }
    });
    text(c, 'Windows PC', LX, 290, 40, INK, { fam: HEAVY, align: 'center' });
    const trail = inOutSine(clamp((t - fly0) / (fly1 - fly0)));
    if (trail > 0 && t < land + 0.2) route(trail, rgba('acid', 1 - clamp((t - land) / 0.2)), 7);
    if (t >= fold && t < land) {
      const fk = t < fly1 ? clamp((t - fold) / 0.45) : 1 - clamp((t - fly1) / 0.42);
      let pose: Pose;
      if (t < fly0) {
        const k = inOutSine(clamp((t - fold) / (fly0 - fold)));
        pose = between(upright(PX, PY, SHEET), flying(PX + 36, PY - 70, 96, 1.0, 0.3), k);
      } else if (t < fly1) {
        const k = inOutSine(clamp((t - fly0) / (fly1 - fly0)));
        const [x, y] = bz(k), [x2, y2] = bz(Math.min(1, k + 0.02));
        const off = 1 - clamp((t - fly0) / 0.25);
        pose = flying(x + 36 * off, y - 70 * off, lerp(96, 80, k) + 66 * Math.sin(Math.PI * k), lerp(Math.atan2(-(y2 - y), x2 - x), 1.0, off), 0.3 + 0.1 * Math.sin(t * 7));
      } else {
        const k = inOutSine(clamp((t - fly1) / (land - fly1)));
        const [x, y] = bz(1), [xb, yb] = bz(0.98);
        pose = between(flying(x, y, 80, Math.atan2(-(y - yb), x - xb), 0.2), upright(LX, LY - 14, 74), k);
      }
      dart(c, this.photo, pose, fk, 0.2 * clamp(fk * 2));
    }
    K.burst(c, t, land, LX, LY - 14, TEAL, 24, 7, 0.8);
    K.popAt(c, t, land, 40, -96, () => {
      const w = K.pill(c, 'received       ', 0, 0, { size: 34, fill: TEAL, col: '#FFFFFF' });
      tick(c, w / 2 - 36, 0, 13, '#FFFFFF', 7);
    });
    this.draft(c, t);
    this.tag(c);
  }

  private noEmail(c: C) { K.stamp(c, 10, 0, 'NO EMAIL', 250, -170, { col: RED, size: 50, rot: 0.12, fill: CREAM }); }

  /** The email to yourself: slams over the devices, is crossed out, falls away; its two photos drop into the phone. */
  private draft(c: C, t: number) {
    const T = this.T;
    if (t < 0.08) return;
    const fall = ease.inCubic(clamp((t - T.photos!) / 0.4));
    if (fall < 1) {
      const enter = ease.outBack(clamp((t - 0.08) / 0.24), 1.1);
      c.save(); // solid from the first frame: a fading card read as a ghost
      c.translate(jolt(t, T.emailing!, 18), (1 - enter) * -640 + 900 * fall);
      c.rotate(0.28 * fall);
      softShadow(c, -390, -182, 780, 512, 24, 18, 0.34, 14);
      c.fillStyle = '#DDE5F4'; rr(c, -390, -182, 780, 512, 24); c.fill();
      c.fillStyle = '#2F5FB8'; rr(c, -390, -182, 780, 76, [24, 24, 0, 0]); c.fill();
      text(c, 'New message', -354, -130, 38, '#FFFFFF', { fam: HEAVY });
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 5; c.beginPath(); c.moveTo(330, -156); c.lineTo(358, -128); c.moveTo(358, -156); c.lineTo(330, -128); c.stroke();
      text(c, 'To:', -354, -46, 40, '#56627E', { fam: MID });
      text(c, 'me', -276, -46, 46, INK, { fam: HEAVY });
      c.fillStyle = 'rgba(20,33,61,0.16)'; c.fillRect(-390, -22, 780, 3);
      text(c, 'Subject:', -354, 32, 40, '#56627E', { fam: MID });
      text(c, 'photos', -178, 32, 42, INK, { fam: BOLD });
      c.fillStyle = 'rgba(20,33,61,0.16)'; c.fillRect(-390, 52, 780, 3);
      if (t < T.photos!) { thumb(c, this.photo, -350, 70, 210, 240, 12); thumb(c, this.photo, -120, 70, 210, 240, 12); }
      const off = clamp((t - T.emailing!) / 0.2);
      c.fillStyle = off > 0.5 ? '#AEB6C6' : '#2F5FB8'; rr(c, 196, 210, 160, 70, 35); c.fill();
      text(c, 'Send', 276, 257, 36, '#FFFFFF', { fam: HEAVY, align: 'center' });
      const x = ease.outCubic(clamp((t - T.emailing!) / 0.16));
      if (x > 0) {
        c.strokeStyle = RED; c.lineWidth = 36; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-210, -80); c.lineTo(-210 + 380 * x, -80 + 340 * x); c.stroke();
        c.beginPath(); c.moveTo(170, -80); c.lineTo(170 - 380 * x, -80 + 340 * x); c.stroke();
      }
      c.restore();
    }
    const u = ease.inOutCubic(clamp((t - T.photos!) / 0.36));
    if (t >= T.photos! && u < 1) {
      [-245, -15].forEach((x0, i) => {
        const w = lerp(210, SHEET * 1.5, u), h = lerp(240, SHEET * 2, u);
        const x = lerp(x0, PX, u), y = lerp(190, PY, u) - (i ? 50 : 100) * Math.sin(Math.PI * u);
        thumb(c, this.photo, x - w / 2, y - h / 2, w, h, lerp(12, 2, u));
      });
    }
  }

  // ------------------------------------------------------------------------------------------ cards 1 and 2: pick, tap, accept
  private sendCard(c: C, t: number) {
    const T = this.T, z = 1 + 0.34 * ease.inOutCubic(clamp((t - T.tap! + 0.15) / 0.3)); // lean in as the PC is tapped
    c.save(); c.translate(0, -300); c.scale(z, z); c.translate(0, 300);
    phone(c, 0, -6, 636, (sw, sh) => sendTab(c, sw, sh, this.photo, clamp((t - T.pphoto!) / 0.25), clamp((t - T.tap!) / 0.55), clamp((t - T.pick! + 0.05) / 0.3), t > T.tap! + 0.3));
    c.restore();
    this.tag(c, 406);
  }

  private pcCard(c: C, t: number) {
    const T = this.T, LW2 = 752, LY2 = -70;
    const press = clamp(1 - Math.abs(t - T.accept! - 0.38) / 0.08);
    const done = T.dl! - 0.15, full = T.its!;
    const z = 1.3 - 0.3 * ease.inOutCubic(clamp((t - T.dl! + 0.15) / 0.3)); // close on the question, out for the folder
    c.save(); c.translate(-6, -87); c.scale(z, z); c.translate(6, 87);
    laptop(c, -6, LY2, LW2, (sw, sh) => {
      desktop(c, sw, sh);
      if (t < done) {
        appWindow(c, sw / 2 - 265, 14, 530, sh - 62, 'LocalSend', (w, h) => {
          if (t < T.accept! + 0.44) requestPage(c, w, h, press);
          else progressPage(c, w, h, this.photo, clamp((t - T.accept! - 0.44) / Math.max(0.2, full - T.accept! - 0.44)));
        });
        const g = ease.inOutCubic(clamp((t - T.accept! - 0.12) / 0.24));
        const ring = clamp((t - T.accept! - 0.18) / 0.3);
        if (ring > 0 && ring < 1) { c.strokeStyle = rgba('acid', 1 - ring); c.lineWidth = 6; c.beginPath(); c.arc(sw / 2 + 120, sh - 102, 34 + 50 * ring, 0, TAU); c.stroke(); }
        pointer(c, lerp(sw * 0.86, sw / 2 + 118, g), lerp(sh * 0.9, sh - 96, g), 1, press);
      } else {
        const p = 0.9 + 0.1 * ease.outBack(clamp((t - done) / 0.18));
        c.save(); c.translate(sw / 2, sh / 2); c.scale(p, p); c.translate(-sw / 2, -sh / 2);
        appWindow(c, sw / 2 - 265, 14, 530, sh - 62, 'Downloads', (w, h) => downloads(c, w, h, this.photo, clamp((t - done) / 0.3)));
        c.restore();
      }
    });
    c.restore();
    K.popAt(c, t, T.dl!, 0, 262, () => { this.shadow(c, -210, -46, 420, 92, 46); c.fillStyle = TEAL; rr(c, -210, -46, 420, 92, 46); c.fill(); text(c, 'In Downloads', -30, 15, 42, '#FFFFFF', { fam: HEAVY, align: 'center' }); tick(c, 166, 0, 18, '#FFFFFF', 8); });
    this.tag(c);
  }

  // ------------------------------------------------------------------------------------------ card 3: it is there, with no ...
  private result(c: C, t: number) {
    this.shadow(c, -180, -268, 360, 536, 18);
    c.fillStyle = '#FFFFFF'; rr(c, -180, -268, 360, 536, 18); c.fill();
    lsLogo(c, -146, -236, 14);
    text(c, 'IMG_2412.HEIC', -118, -227, 26, INK, { fam: BOLD });
    thumb(c, this.photo, -150, -204, 300, 400, 10, 1 + 0.14 * clamp((t - this.T.c2!) / 3.2)); // a slow push into the photo
    text(c, 'in Downloads', -26, 244, 36, TEAL, { fam: HEAVY, align: 'center' });
    tick(c, 132, 232, 15, TEAL, 8);
    this.tag(c);
  }

  private resultStamps(c: C, t: number) {
    const T = this.T;
    K.stamp(c, t, T.cable!, 'NO CABLE', -244, -150, { col: RED, size: 46, rot: -0.14, fill: CREAM });
    K.stamp(c, t, T.cloud!, 'NO CLOUD', 244, -10, { col: BLUE, size: 46, rot: 0.12, fill: CREAM });
    K.stamp(c, t, T.account!, 'NO ACCOUNT', 180, 148, { col: RED, size: 46, rot: -0.06, fill: CREAM });
    K.burst(c, t, T.account! + 0.14, 320, 148, RED, 18, 3, 0.6);
  }

  private shake(t: number) {
    const T = this.T;
    return jolt(t, T.cable! + 0.14, 9) + jolt(t, T.cloud! + 0.14, -9) + jolt(t, T.account! + 0.14, 11);
  }

  // ------------------------------------------------------------------------------------------ card 4: the other devices
  private node(c: C, t: number, t0: number, x: number, y: number, label: string, ly: number, draw: () => void, hot = 0) {
    K.popAt(c, t, t0, x, y, () => {
      const s = 1 + 0.14 * hot; c.scale(s, s);
      if (hot > 0) { c.fillStyle = `rgba(0,128,128,${0.2 * hot})`; c.beginPath(); c.arc(0, 0, 136, 0, TAU); c.fill(); }
      draw();
      text(c, label, 0, ly, 40, INK, { fam: HEAVY, align: 'center' });
    });
  }

  private hopPlane(c: C, t: number, t0: number, a: [number, number], b: [number, number], m: [number, number]) {
    const u = clamp((t - t0) / 0.34);
    if (u <= 0 || u >= 1) return;
    const k = inOutSine(u);
    const bz = (q: number): [number, number] => { const n = 1 - q; return [n * n * a[0] + 2 * n * q * m[0] + q * q * b[0], n * n * a[1] + 2 * n * q * m[1] + q * q * b[1]]; };
    c.save(); c.strokeStyle = rgba('acid', 0.85); c.lineWidth = 6; c.setLineDash([12, 12]);
    c.beginPath(); for (let i = 0; i <= 24; i++) { const [x, y] = bz((i / 24) * k); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); c.restore();
    const [x, y] = bz(k), [x2, y2] = bz(Math.min(1, k + 0.02)), [x1, y1] = bz(Math.max(0, k - 0.02));
    dart(c, this.photo, flying(x, y, 70 + 60 * Math.sin(Math.PI * k), Math.atan2(-(y2 - y1), x2 - x1), 0.2), 1, 0.2);
  }

  /** The photo fills a screen where the plane lands (the dog stays in view on wide screens). */
  private fill(c: C, t: number, at: number, w: number, h: number) {
    const k = ease.outBack(clamp((t - at) / 0.22), 1.4);
    if (k <= 0) return;
    c.save(); c.translate(w / 2, h / 2); c.scale(k, k); thumb(c, this.photo, -w / 2, -h / 2, w, h, 0, 1, w > h ? 0.72 : 0.5); c.restore();
  }

  private devices(c: C, t: number) {
    const T = this.T;
    text(c, 'WORKS ACROSS', 0, -268, 60, INK, { fam: COND, align: 'center' });
    const PC: [number, number] = [0, 6], AND: [number, number] = [-272, -130], MAC: [number, number] = [268, -138], LIN: [number, number] = [268, 150], IOS: [number, number] = [-272, 168];
    const android = Math.max(T.android!, T.c3! + 0.05);
    // one plane hops iPhone -> Android -> Mac -> Linux, landing just after each word; each screen fills as it lands
    const goA = android, goM = Math.max(T.macs! - 0.2, goA + 0.34), goL = Math.max(T.linux! - 0.2, goM + 0.34);
    const landA = goA + 0.34, landM = goM + 0.34, landL = goL + 0.34;
    const hot = (t0: number) => clamp((t - t0) / 0.1) * (1 - clamp((t - t0 - 0.3) / 0.2));
    const h = [hot(landA), hot(landM), hot(landL)];
    const link = (a: [number, number], b: [number, number], t0: number) => { if (t < t0) return; c.strokeStyle = 'rgba(20,33,61,0.22)'; c.lineWidth = 6; c.setLineDash([4, 14]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.setLineDash([]); };
    link(IOS, PC, T.c3!); link(AND, PC, goA); link(PC, MAC, goM); link(MAC, LIN, goL);
    this.node(c, t, T.c3! - 1, PC[0], PC[1], 'Windows', 146, () => laptop(c, 0, 0, 260, (w, hh) => { desktop(c, w, hh); thumb(c, this.photo, w * 0.38, hh * 0.2, w * 0.24, hh * 0.56, 6); }));
    this.node(c, t, T.c3! - 1, IOS[0], IOS[1], 'iPhone', 140, () => phone(c, 0, -4, 200, (w, hh) => thumb(c, this.photo, 0, 0, w, hh, 0)));
    this.node(c, t, goA, AND[0], AND[1], 'Android', 150, () => phone(c, 0, -4, 220, (w, hh) => { const g = c.createLinearGradient(0, 0, w, hh); g.addColorStop(0, '#1F4D45'); g.addColorStop(1, '#63B28F'); c.fillStyle = g; c.fillRect(0, 0, w, hh); this.fill(c, t, landA, w, hh); }, { notch: 'dot', body: '#24403B' }), h[0]!);
    this.node(c, t, goM, MAC[0], MAC[1], 'Mac', 130, () => laptop(c, 0, 0, 250, (w, hh) => { const g = c.createLinearGradient(0, 0, w, hh); g.addColorStop(0, '#F5B971'); g.addColorStop(1, '#7A5BA8'); c.fillStyle = g; c.fillRect(0, 0, w, hh); this.fill(c, t, landM, w, hh); }, { body: '#8E95A3' }), h[1]!);
    this.node(c, t, goL, LIN[0], LIN[1], 'Linux', 126, () => { linuxBox(c, 0, -14, 220); c.save(); c.translate(-101, -77.6); c.beginPath(); c.rect(0, 0, 202, 118.4); c.clip(); this.fill(c, t, landL, 202, 118.4); c.restore(); }, h[2]!);
    this.hopPlane(c, t, goA, IOS, AND, [-70, 25]);
    this.hopPlane(c, t, goM, AND, MAC, [0, -70]);
    this.hopPlane(c, t, goL, MAC, LIN, [420, 6]);
    for (const [at, p] of [[landA, AND], [landM, MAC], [landL, LIN]] as const) K.burst(c, t, at, p[0], p[1], TEAL, 14, 3, 0.36);
    this.tag(c);
  }

  // ------------------------------------------------------------------------------------------ card 5: the name, then the proof
  private nameCard(c: C, t: number) {
    const T = this.T;
    K.burst(c, t, T.ls!, 0, -150, TEAL, 30, 11, 1.1);
    K.popAt(c, t, T.c4! + 0.1, 0, -164, () => { this.shadow(c, -116, -116, 232, 232, 58); c.fillStyle = '#FFFFFF'; rr(c, -116, -116, 232, 232, 58); c.fill(); lsLogo(c, 0, 0, 86, TEAL, 0.7 * (t - T.c4!)); }, 0.34);
    const word = 'LocalSend', size = 132;
    let x = -measure(word, HEAVY, size) / 2; // the name drops in letter by letter
    for (let i = 0; i < word.length; i++) {
      const u = clamp((t - T.c4! - 0.22 - 0.03 * i) / 0.26);
      if (u > 0) text(c, word[i]!, x, 100 - 80 * (1 - ease.outBack(u, 1.6)), size, INK, { fam: HEAVY, a: u * 3 });
      x += measure(word.slice(0, i + 1), HEAVY, size) - measure(word.slice(0, i), HEAVY, size);
    }
    const f = clamp((t - T.ls!) / 1.15); // a plane crosses under the name as it is said
    if (f > 0 && f < 1) { const k = inOutSine(f); dart(c, this.photo, flying(lerp(-540, 540, k), 246 - 46 * Math.sin(Math.PI * k), 110, 0.3 - 0.6 * k, 0.2), 1, 0.16); }
  }

  private freeStamp(c: C, t: number) { K.stamp(c, t, this.T.freeApp!, 'FREE ON iPHONE + PC', 0, 236, { col: RED, size: 50, rot: -0.05, fill: CREAM }); }

  /** A hand-drawn loop round a wide line: a rounded ring that draws itself on. */
  private loopRing(c: C, x: number, y: number, w: number, h: number, k: number) {
    if (k <= 0) return;
    const r = h / 2, len = 2 * (w - h) + TAU * r;
    c.save(); c.strokeStyle = RED; c.lineWidth = 9; c.lineCap = 'round';
    c.setLineDash([len * 1.04 * ease.inOutCubic(clamp(k)), len * 2]);
    rr(c, x, y, w, h, r); c.stroke(); c.restore();
  }

  private ring(c: C, x: number, y: number, rx: number, ry: number, k: number, col = RED) {
    if (k <= 0) return;
    c.save(); c.strokeStyle = col; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.ellipse(x, y, rx, ry, -0.04, -2.4, -2.4 + ease.inOutCubic(clamp(k)) * (TAU + 0.22)); c.stroke(); c.restore();
  }

  private repo(c: C, t: number) {
    const T = this.T;
    c.save(); c.translate(20, 0); // clear of the striped edge, so the rings stay whole
    this.shadow(c, -398, -318, 756, 78, 39);
    c.fillStyle = INK; rr(c, -398, -318, 756, 78, 39); c.fill();
    text(c, 'github.com/localsend/localsend', -366, -268, 32, '#C9D2EA', { fam: MONO });
    text(c, 'localsend / localsend', -390, -162, 60, INK, { fam: HEAVY });
    this.shadow(c, -390, -122, 520, 100, 22);
    c.fillStyle = '#FFFFFF'; rr(c, -390, -122, 520, 100, 22); c.fill();
    scales(c, -344, -72, 26, INK);
    text(c, 'Apache-2.0 license', -292, -57, 38, INK, { fam: HEAVY });
    this.ring(c, -136, -72, 270, 64, (t - T.c4b! - 0.3) / 0.34);
    // the stars: the plane delivers them as a postage stamp (a dated figure arrives whole, never a rolling count)
    const land = T.over! + 0.18, f = clamp((t - land + 0.36) / 0.36);
    if (f > 0 && f < 1) {
      const k = ease.inQuad(f), x = lerp(-720, -20, k), y = lerp(-60, 160, k) - 110 * Math.sin(Math.PI * k);
      dart(c, this.photo, flying(x, y, 170 * (1 - 0.5 * clamp((f - 0.8) / 0.2)), -0.25, 0.2), 1, 0.24);
    }
    if (t >= land) {
      const s = 1 + 0.3 * (1 - ease.outBack(clamp((t - land) / 0.2), 1.6)), beat = 1 + 0.07 * Math.sin(Math.PI * clamp((t - T.stars!) / 0.36));
      c.save(); c.translate(-10, 161 + jolt(t, land, 10)); c.scale(s, s); c.rotate(-0.012);
      softShadow(c, -380, -142, 760, 284, 12, 16, 0.34, 14);
      c.drawImage(this.stampPaper, -380, -142);
      c.translate(10, -161);
      this.star(c, -290, 128, 56, '#E3A93B');
      c.save(); c.translate(-218, 184); c.scale(beat, beat); text(c, STARS, 0, 0, 142, INK, { fam: HEAVY }); c.restore();
      text(c, 'GitHub stars', -290, 264, 40, INK, { fam: HEAVY });
      text(c, AS_OF, -12, 264, 28, '#4B5678', { fam: MID });
      this.loopRing(c, -366, 62, 640, 144, (t - land - 0.4) / 0.35);
      c.restore();
    }
    K.burst(c, t, T.stars!, -290, 128, '#E3A93B', 18, 5, 0.42); // round the star, clear of the digits
    c.restore();
    this.tag(c);
  }

  /** A blank postage stamp, its perforations punched out (painted once). */
  private makeStamp() {
    const w = 760, h = 284, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true })!;
    c.fillStyle = '#FFFDF6'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i <= 20; i++) for (const y of [0, h]) { c.beginPath(); c.arc((i * w) / 20, y, 11, 0, TAU); c.fill(); }
    for (let i = 0; i <= 8; i++) for (const x of [0, w]) { c.beginPath(); c.arc(x, (i * h) / 8, 11, 0, TAU); c.fill(); }
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = 'rgba(215,38,61,0.7)'; c.lineWidth = 4; c.strokeRect(22, 22, w - 44, h - 44);
    return cv;
  }

  private star(c: C, x: number, y: number, r: number, col: string) {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
    c.closePath(); c.fill();
  }

  // ------------------------------------------------------------------------------------------ card 6: how it finds them
  private circle(c: C, t: number, dark: boolean) {
    const R = 262, cy = 52, col = dark ? '#7CE0A3' : TEAL;
    c.fillStyle = dark ? 'rgba(124,224,163,0.12)' : 'rgba(0,128,128,0.08)'; c.beginPath(); c.arc(-20, cy, R, 0, TAU); c.fill();
    c.strokeStyle = col; c.lineWidth = 6; c.setLineDash([18, 16]); c.lineDashOffset = -t * 30;
    c.beginPath(); c.arc(-20, cy, R, 0, TAU); c.stroke(); c.setLineDash([]);
    this.shadow(c, -130, cy - R - 28, 220, 56, 28);
    c.fillStyle = TEAL; rr(c, -130, cy - R - 28, 220, 56, 28); c.fill(); // same chip in both, so the iris passes it unseen
    text(c, 'your Wi-Fi', -20, cy - R + 12, 34, '#FFFFFF', { fam: HEAVY, align: 'center' });
    const x = -20, y = -100; // the router
    c.fillStyle = INK; rr(c, x - 70, y - 4, 140, 52, 14); c.fill();
    c.strokeStyle = INK; c.lineWidth = 8; c.lineCap = 'round';
    for (const d of [-46, 46]) { c.beginPath(); c.moveTo(x + d, y - 4); c.lineTo(x + d * 1.35, y - 58); c.stroke(); }
    c.fillStyle = '#7CE0A3'; for (const d of [-36, -12, 12]) { c.beginPath(); c.arc(x + d, y + 22, 6, 0, TAU); c.fill(); }
  }

  private pair(c: C, p: number) {
    phone(c, -176, 88, 206 * p, (w, h) => thumb(c, this.photo, 0, 0, w, h, 0));
    laptop(c, 138, 100, 214 * p, (w, h) => desktop(c, w, h));
  }

  private trick(c: C, t: number) {
    const T = this.T;
    this.circle(c, t, false);
    for (const [sx, sy, t0] of [[-176, 88, T.find!], [138, 100, T.each!]] as const) { // hello, hello
      for (let i = 0; i < 2; i++) {
        const u = (t - t0 - i * 0.18) / 0.7;
        if (u <= 0 || u >= 1) continue;
        c.strokeStyle = rgba('acid', 0.9 * (1 - u)); c.lineWidth = 8; c.beginPath(); c.arc(sx, sy, 24 + 150 * ease.outCubic(u), 0, TAU); c.stroke();
      }
    }
    this.pair(c, 1 + 0.08 * Math.sin(Math.PI * clamp((t - T.devices!) / 0.4)));
    const k = ease.outCubic(clamp((t - T.each! - 0.2) / 0.3)); // the link they now have
    if (k > 0) {
      c.strokeStyle = TEAL; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(-118, 92); c.lineTo(lerp(-118, 22, k), 92); c.stroke();
      if (k >= 1) { c.fillStyle = TEAL; c.beginPath(); c.arc(-48, 92, 24, 0, TAU); c.fill(); tick(c, -48, 92, 12, '#FFFFFF', 6); }
    }
    K.popAt(c, t, T.find! + 0.05, -186, 238, () => K.pill(c, 'Cute Potato', 0, 0, { size: 38, fill: INK, col: '#FFFFFF' }));
    K.popAt(c, t, T.find! + 0.15, 140, 238, () => K.pill(c, 'Nice Orange', 0, 0, { size: 38, fill: INK, col: '#FFFFFF' }));
    this.tag(c);
  }

  private trickStamp(c: C, t: number) {
    const T = this.T, r = 1000 * ease.inOutCubic(clamp((t - T.c5b!) / K.PUSH));
    if (r >= 1000) return;
    c.save();
    if (r > 0) { c.beginPath(); c.rect(-CW, -CH, 2 * CW, 2 * CH); c.arc(-20, -80, r, 0, TAU); c.clip('evenodd'); } // the iris wipes it
    K.stamp(c, t, T.trick!, 'THE TRICK', -250, -286, { col: BLUE, size: 44, rot: -0.07, fill: CREAM });
    c.restore();
  }

  /** Lights out from the router: the same network, now showing that the file stays inside it. */
  private stays(c: C, t: number) {
    const T = this.T;
    const r = 1000 * ease.inOutCubic(clamp((t - T.c5b!) / K.PUSH));
    if (r <= 0) return;
    c.save(); c.beginPath(); c.arc(-20, -80, r, 0, TAU); c.clip();
    c.fillStyle = '#0F3D47'; c.fillRect(-CW / 2, -CH / 2, CW, CH);
    this.circle(c, t, true);
    this.pair(c, 1);
    const a: [number, number] = [-176, 60], m: [number, number] = [-20, -96], b: [number, number] = [138, 74];
    const along = (q: number): [number, number] => (q < 0.5 ? [lerp(a[0], m[0], q * 2), lerp(a[1], m[1], q * 2)] : [lerp(m[0], b[0], q * 2 - 1), lerp(m[1], b[1], q * 2 - 1)]);
    const u = inOutSine(clamp((t - T.files! + 0.25) / 0.8));
    if (u > 0) {
      c.strokeStyle = '#7CE0A3'; c.lineWidth = 8; c.setLineDash([14, 12]); c.beginPath(); c.moveTo(a[0], a[1]);
      const [mx, my] = along(Math.min(0.5, u)); c.lineTo(mx, my); if (u > 0.5) { const [qx, qy] = along(u); c.lineTo(qx, qy); } c.stroke(); c.setLineDash([]);
      if (u < 1) { const [x, y] = along(u), [x2, y2] = along(Math.min(1, u + 0.04)), [x1, y1] = along(Math.max(0, u - 0.04)); dart(c, this.photo, flying(x, y, 64, Math.atan2(-(y2 - y1), x2 - x1), 0.2), 1, 0.2); }
      else {
        const t1 = T.files! + 0.55;
        K.popAt(c, t, t1, b[0], b[1], () => { thumb(c, this.photo, -30, -40, 60, 80, 6); c.fillStyle = TEAL; c.beginPath(); c.arc(34, -38, 18, 0, TAU); c.fill(); tick(c, 34, -38, 9, '#FFFFFF', 5); });
        const rp = clamp((t - t1) / 0.4); if (rp > 0 && rp < 1) { c.strokeStyle = `rgba(124,224,163,${1 - rp})`; c.lineWidth = 6; c.beginPath(); c.arc(b[0], b[1], 40 + 90 * rp, 0, TAU); c.stroke(); }
      }
    }
    K.popAt(c, t, T.c5b! + 0.15, 306, -216, () => {
      c.fillStyle = '#9AA4C0'; c.beginPath(); c.arc(-34, 8, 30, 0, TAU); c.arc(2, -10, 40, 0, TAU); c.arc(38, 8, 28, 0, TAU); c.fill(); c.fillRect(-34, 8, 72, 30);
      text(c, 'internet', 0, 78, 34, '#FFFFFF', { fam: HEAVY, align: 'center' });
    });
    const x = ease.outCubic(clamp((t - T.never!) / 0.22));
    if (x > 0) { c.strokeStyle = RED; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(262, -262); c.lineTo(262 + 88 * x, -262 + 88 * x); c.moveTo(350, -262); c.lineTo(350 - 88 * x, -262 + 88 * x); c.stroke(); }
    K.popAt(c, t, T.c5b! + 0.2, -292, -262, () => {
      c.fillStyle = '#FFFFFF'; rr(c, -100, -40, 212, 80, 40); c.fill();
      c.strokeStyle = TEAL; c.lineWidth = 6; c.beginPath(); c.arc(-64, -6, 12, Math.PI, 0); c.stroke(); c.fillStyle = TEAL; rr(c, -82, -6, 36, 28, 6); c.fill();
      text(c, 'HTTPS', 28, 13, 36, INK, { fam: HEAVY, align: 'center' });
    });
    K.popAt(c, t, T.files! - 0.2, -20, 268, () => K.pill(c, 'stays on your network', 0, 0, { size: 44, fill: '#FFFFFF', col: INK }));
    this.tag(c, 376, 328, 'rgba(255,255,255,0.75)');
    c.restore();
  }

  // ------------------------------------------------------------------------------------------ card 7: the catch
  private catchCard(c: C, t: number) {
    const T = this.T;
    c.fillStyle = 'rgba(0,128,128,0.09)'; c.beginPath(); c.arc(-134, 40, 226, 0, TAU); c.fill();
    c.strokeStyle = TEAL; c.lineWidth = 6; c.setLineDash([18, 16]); c.lineDashOffset = -t * 30; c.beginPath(); c.arc(-134, 40, 226, 0, TAU); c.stroke(); c.setLineDash([]);
    this.shadow(c, -256, -214, 244, 56, 28);
    c.fillStyle = TEAL; rr(c, -256, -214, 244, 56, 28); c.fill(); text(c, 'same Wi-Fi', -134, -174, 36, '#FFFFFF', { fam: HEAVY, align: 'center' });
    const p = 1 + 0.09 * Math.sin(Math.PI * clamp((t - T.both!) / 0.4));
    const k = ease.outCubic(clamp((t - T.both! - 0.15) / 0.25));
    if (k > 0) { c.strokeStyle = TEAL; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(-206, 68); c.lineTo(lerp(-206, -150, k), 68); c.stroke(); }
    phone(c, -262, 40, 236 * p, (w, h) => thumb(c, this.photo, 0, 0, w, h, 0));
    laptop(c, -44, 70, 222 * p, (w, h) => desktop(c, w, h));
    // outside the circle, on mobile data: the plane bounces off and falls out of the card
    const u = clamp((t - T.same! + 0.35) / 0.4), back = clamp((t - T.same! - 0.05) / 0.45);
    if (u > 0) {
      const x = lerp(228, 150, ease.inQuad(u)) + 90 * ease.outCubic(back), y = -30 + 420 * ease.inQuad(back);
      c.save(); c.globalAlpha = 1 - clamp((y - 150) / 90); // gone before it reaches the labels below
      dart(c, this.photo, flying(x, y, 56, Math.PI - 0.1 - back * 2.2, 0.2), 1, 0.16);
      c.restore();
    }
    phone(c, 272, -36, 204, (w, h) => { c.fillStyle = '#E9ECF2'; c.fillRect(0, 0, w, h); text(c, '5G', w / 2, h / 2 + 12, 34, '#4B5678', { fam: HEAVY, align: 'center' }); }, { notch: 'dot' });
    text(c, 'mobile data', 272, -168, 40, INK, { fam: HEAVY, align: 'center' });
    const hit = ease.outCubic(clamp((t - T.same! - 0.05) / 0.2));
    if (hit > 0) { c.strokeStyle = RED; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(86, -62); c.lineTo(86 + 64 * hit, -62 + 64 * hit); c.moveTo(150, -62); c.lineTo(150 - 64 * hit, -62 + 64 * hit); c.stroke(); }
    K.popAt(c, t, T.catch! + 0.15, -84, 306, () => text(c, 'some guest Wi-Fi blocks it', 0, 0, 40, INK, { fam: BOLD, align: 'center' }), 0.3);
    this.tag(c);
  }

  private catchStamp(c: C, t: number) { K.stamp(c, t, this.T.catch!, 'THE CATCH', -214, -282, { col: RED, size: 56, rot: -0.05, fill: CREAM }); }

  // ------------------------------------------------------------------------------------------ card 8: the question
  private question(c: C, t: number) {
    const T = this.T;
    this.shadow(c, -392, -320, 784, 300, 22);
    c.fillStyle = '#FFFFFF'; rr(c, -392, -320, 784, 300, 22); c.fill();
    text(c, 'Inbox', -360, -270, 36, INK, { fam: HEAVY });
    this.tag(c);
    c.fillStyle = 'rgba(20,33,61,0.12)'; c.fillRect(-392, -246, 784, 3);
    [['photo.jpg', RED], ['ticket.pdf', BLUE], ['video.mp4', TEAL]].forEach(([name, col], i) => {
      const y = -206 + i * 70;
      c.fillStyle = i === 0 ? '#EEF3FB' : '#FFFFFF'; c.fillRect(-386, y - 34, 772, 66);
      c.fillStyle = col!; c.beginPath(); c.arc(-348, y, 20, 0, TAU); c.fill(); text(c, 'me', -348, y + 7, 20, '#FFFFFF', { fam: BOLD, align: 'center' });
      text(c, 'me → me', -310, y + 11, 30, INK, { fam: BOLD });
      text(c, name!, -130, y + 11, 30, '#4B5678', { fam: MID });
      if (i === 0) thumb(c, this.photo, 300, y - 30, 46, 60, 6);
    });
    text(c, 'WHAT ELSE DO YOU', 0, 72, 74, INK, { fam: COND, align: 'center' });
    K.popAt(c, t, T.email! - 0.05, 0, 154, () => text(c, 'EMAIL YOURSELF?', 0, 0, 74, RED, { fam: COND, align: 'center' }), 0.3);
  }

  // ------------------------------------------------------------------------------------------ Nut, the courier
  private actor(t: number): K.NutPose {
    const T = this.T;
    const hops: [number, number, number, number, number][] = [
      [T.c1! + 0.02, T.c1! + 0.36, 150, 846, 50],
      [T.c2! + 0.02, T.c2! + 0.36, 846, 120, 50],
      [T.cable! - 0.02, T.cable! + 0.2, 120, 268, 60],
      [T.cloud! - 0.02, T.cloud! + 0.2, 268, 732, 60],
      [T.account! - 0.2, T.account! + 0.02, 732, 492, 60], // lands as NO ACCOUNT slams, not across it
      [T.c3! + 0.04, T.c3! + 0.36, 492, 470, 30],
      [T.c4! + 0.04, T.c4! + 0.4, 470, 150, 50],
      [T.c4b! + 0.04, T.c4b! + 0.4, 150, 846, 50],
      [T.c5! + 0.04, T.c5! + 0.42, 846, 120, 50],
      [T.c6! + 0.04, T.c6! + 0.4, 120, 150, 20], // then he stays left: the subscribe cursor comes from the right
    ];
    const beat = () => K.bounce(t - 0.12 - (t >= T.loop! ? this.dur : 0), 140);
    let p: Partial<K.NutPose> = { x: 150, y: FL, ...beat() }, landed = 0;
    for (const [t0, t1, a, b, h] of hops) {
      if (t < Math.max(t0 - 0.1, landed)) break; // the next hop waits for the landing, or Nut jumps inside one shutter
      p = K.hop(t, t0, t1, [a, FL], [b, FL], h);
      if (t > t1 + 0.22) p = { x: b, y: FL, ...beat() };
      landed = t1;
    }
    const s = Math.round(t * 30) / 30; // arms and faces switch on whole frames, never half-way through one
    let armL = -0.6, armR = -0.6, mood: K.Mood = 'idle', look: [number, number] = [0.6, -0.6];
    const slam = (w: number) => (s > w - 0.05 && s < w + 0.25 ? 1 : 0);
    if (s < T.c1!) {
      const fly0 = T.fold! + 0.45;
      armR = 0.2; look = [0.7, -0.9];
      if (s >= T.emailing! && s < fly0 - 0.15) { armL = armR = -1.0; mood = 'serious'; }
      else if (s >= fly0 - 0.15) {
        armR = s < fly0 + 0.1 ? lerp(-0.9, 1.45, clamp((s - fly0 + 0.15) / 0.25)) : s < T.land! ? 1.2 : 0.7;
        const k = clamp((s - fly0) / 1.2); look = [lerp(0.2, 1, k), lerp(-1, -0.4, k)];
        mood = s > T.land! ? 'happy' : 'wow';
      }
    } else if (s < T.c1b!) { armL = s > T.tap! ? 0.9 : 0.3; look = [-1, -0.7]; mood = s > T.tap! ? 'happy' : 'idle'; }
    else if (s < T.c2!) { armL = s > T.accept! + 0.24 && s < T.accept! + 0.55 ? 1.3 : 0.2; look = [-1, -0.9]; mood = s > T.dl! ? 'happy' : 'idle'; if (s > T.dl!) armR = 1.2; }
    else if (s < T.c3!) {
      const hit = slam(T.cable!) || slam(T.cloud!) || slam(T.account!);
      armL = armR = hit ? -1.1 : 0.4; look = [0, -1]; mood = s > T.account! + 0.3 ? 'happy' : 'serious';
      if (hit) p = { ...p, sy: (p.sy ?? 1) * 0.92, sx: 1.06 };
    } else if (s < T.c4!) { armL = s > T.android! && s < T.macs! ? 1.0 : 0.1; armR = s > T.macs! ? 1.0 : 0.1; look = s > T.linux! ? [1, -0.3] : s > T.macs! ? [0.9, -1] : [-0.9, -1]; mood = 'happy'; }
    else if (s < T.c4b!) { armL = armR = s > T.ls! ? 1.2 + 0.1 * Math.sin(t * 16) : 0.3; look = [0.9, -0.9]; mood = s > T.ls! ? 'happy' : 'idle'; }
    else if (s < T.c5!) { armL = 1.05; look = [-0.9, -0.9]; mood = s > T.stars! ? 'wow' : 'happy'; }
    else if (s < T.c6!) { armR = s > T.find! ? 0.9 : -0.3; look = [0.9, -0.9]; mood = s > T.never! ? 'happy' : s > T.find! ? 'wow' : 'idle'; }
    else if (s < T.c7!) { armL = armR = -0.9; look = [0.9, -0.9]; mood = 'serious'; }
    else if (s < T.loop!) { armR = 1.45; armL = -0.3; look = [0.8, -0.9]; mood = s > T.yourself! ? 'happy' : 'idle'; }
    else { const k = clamp((t - T.loop!) / 0.34); armR = lerp(1.45, 0.2, k); look = [0.7, -0.9]; }
    return { ...(p as K.NutPose), x: (p.x ?? 150) + 0.5 * this.sway(t)[0], armL, armR, mood, look, s: 0.86 };
  }

  // ------------------------------------------------------------------------------------------ frame
  override draw(c: C, f: Frame) {
    const t = f.t, T = this.T;
    this.backdrop(c, t);
    this.card(c, t, 0, T.c1!, CREAM, () => this.opening(c, t), { over: () => this.noEmail(c) });
    this.card(c, t, T.c1!, T.c1b!, '#DFF0EE', () => this.sendCard(c, t));
    if (t < T.c2! + K.PUSH) this.card(c, t, T.c1b!, T.c2! + 5, CREAM, () => this.pcCard(c, t), { age: 9 }); // no light sweep over the prompt
    if (t >= T.c2! && t < T.c2! + K.PUSH) this.zoomCard(c, t);
    else if (t >= T.c2! + K.PUSH) this.card(c, t, T.c2! - K.PUSH, T.c3!, '#FFF4D6', () => this.result(c, t), { over: () => this.resultStamps(c, t), dx: this.shake(t), age: 9 });
    this.card(c, t, T.c3!, T.c4!, AIR, () => this.devices(c, t));
    this.card(c, t, T.c4!, T.c4b!, '#DFF0EE', () => this.nameCard(c, t), { over: () => this.freeStamp(c, t) });
    this.card(c, t, T.c4b!, T.c5!, AIR, () => this.repo(c, t));
    // bottom of the stack first: the question under the catch, the catch under the trick
    this.card(c, t, T.c7!, T.loop!, AIR, () => this.question(c, t), { under: true });
    this.card(c, t, T.c6!, T.c7!, '#FFE3C7', () => this.catchCard(c, t), { over: () => this.catchStamp(c, t), under: true, vout: true });
    this.card(c, t, T.c5!, T.c6!, CREAM, () => { this.trick(c, t); this.stays(c, t); }, { over: () => this.trickStamp(c, t), vout: true });
    if (t >= T.loop!) this.card(c, t, T.loop!, 1e9, CREAM, () => this.opening(c, 0), { over: () => this.noEmail(c), still: true, age: 9 });
    this.handoff(c, t);
    this.tracker(c, t);
    this.counter(c);
    K.nut(c, t, this.actor(t));
    this.flyby(c, t);
    this.captions(c, t);
    const [wx, wy] = this.sway(t); // the end card rides with the postcard under it
    subscribe(c, t, T.c7! + 0.2, T.loop! - 0.36, { x: CX + wx, y: 1116 + wy, s: 0.74, dark: false }); // gone before the loop push
  }

  /** The how-to: the picked photo folds and flies from the phone to the PC's prompt. */
  private handoff(c: C, t: number) {
    const T = this.T, k = (t - T.tap! - 0.3) / 0.75;
    if (k <= 0 || k >= 1) return;
    // from the Files thumbnail (scaled with its card's push) to the prompt's phone icon, both swaying
    const [wx, wy] = this.sway(t), ps = this.push(t, T.c1!, T.c1b!);
    const a: [number, number] = [CX - 111 * ps + wx, CY - 98 * ps + wy], b: [number, number] = [494 + wx, 661 + wy], mx = (a[0] + b[0]) / 2, my = 459;
    const u = inOutSine(k), m = 1 - u;
    const x = m * m * a[0] + 2 * m * u * mx + u * u * b[0], y = m * m * a[1] + 2 * m * u * my + u * u * b[1];
    const dir = Math.atan2(-(2 * m * (my - a[1]) + 2 * u * (b[1] - my)), 2 * m * (mx - a[0]) + 2 * u * (b[0] - mx));
    const s = lerp(46, 70, clamp(k / 0.3)) * (1 - clamp((k - 0.89) / 0.11)), fold = clamp(k / 0.25);
    dart(c, this.photo, between(upright(x, y, s), flying(x, y, s, dir, 0.2), fold), fold, 0.2);
  }

  /** A big paper plane crosses in front of three swaps: depth, and the photo as the hero. */
  private flyby(c: C, t: number) {
    for (const cut of [this.T.c1!, this.T.c5!]) {
      const k = (t - cut + 0.05) / 0.5;
      if (k > 0 && k < 1) dart(c, this.photo, flying(lerp(1420, -340, inOutSine(k)), 900 - 120 * Math.sin(Math.PI * k), 230, Math.PI - 0.12, 0.2), 1, 0.22);
    }
  }

  override post(_f: Frame): PostOverrides { return { bloom: 0, halation: 0, ca: 0, grain: 0.028, vignette: 0.16 }; }
}
