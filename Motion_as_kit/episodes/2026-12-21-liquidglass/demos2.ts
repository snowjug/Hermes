// demos2.ts: TRAVEL (GlassTabs), DRAG (GlassSlideToConfirm) and HOLD (GlassCard), recreated from the Liquid Glass UI docs.
import { font, measure } from '@engine/type';
import { keys } from '@engine/util';
import { pointer } from '@kit/_ui';
import { spring, sstep, mixN, type GlassShape } from './glass';
import { type Backdrop, type Demo } from './demo';
import { INK, INK2, BONE, PINK, GOLD, TEAL, VIOLET, BLUE, BLOOD, SANS, SANSM, DISPN, blobs, grid, L, typeIn, arrowIcon, checkIcon, spinner } from './demos';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeIO = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeO = (x: number) => 1 - Math.pow(1 - x, 3);

/** a rounded rect path */
function rrp(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }

// ------------------------------------------------------------------ TRAVEL: the selection is a lens that slides across and bends the labels
const TAB_OPTS = [{ l: 'Day', n: '8.4', cap: 'day' }, { l: 'Week', n: '52.1', cap: 'week' }, { l: 'Month', n: '214', cap: 'month' }, { l: 'Year', n: '2,480', cap: 'year' }];
export interface TabsTimes { click: number; depart: number; arrive: number }
export class TabsDemo implements Demo {
  cx: number; cy: number; seg: number; h: number; T: TabsTimes;
  from = 1; to = 3;
  constructor(o: { cx?: number; cy?: number; seg?: number; h?: number; T?: Partial<TabsTimes> } = {}) {
    this.cx = o.cx ?? 960; this.cy = o.cy ?? 760; this.seg = o.seg ?? 215; this.h = o.h ?? 112;
    this.T = { click: 2.05, depart: 2.2, arrive: 3.95, ...o.T };
  }
  backdrop(t: number): Backdrop { return { base: INK, base2: INK2, blobs: blobs(t, 0.75), vignette: 0.5 }; }
  trackW() { return this.seg * TAB_OPTS.length + 16; }
  optX(i: number) { return this.cx - this.trackW() / 2 + 8 + this.seg * (i + 0.5); }
  /** 0..1 travel progress */
  k(t: number) { return easeIO(clamp01((t - this.T.depart) / (this.T.arrive - this.T.depart))); }
  lensX(t: number) { return mixN(this.optX(this.from), this.optX(this.to), this.k(t)); }
  paintUnder(c: CanvasRenderingContext2D, t: number) {
    const T = this.T, h = this.h, tw = this.trackW();
    // the number above rolls to its new value while the lens travels
    const kk = this.k(t), roll = easeIO(clamp01((t - T.depart - 0.15) / 1.5));
    const A = TAB_OPTS[this.from]!, B = TAB_OPTS[this.to]!;
    this.rollNumber(c, A.n, B.n, roll, this.cx - 60, 400);
    c.font = font(SANSM, 34); c.textAlign = 'center'; c.fillStyle = 'rgba(251,244,230,0.7)';
    c.fillText(`Distance this ${roll < 0.5 ? A.cap : B.cap}`, this.cx, 492);
    // the track
    c.fillStyle = 'rgba(251,244,230,0.13)'; rrp(c, this.cx - tw / 2, this.cy - h / 2 - 8, tw, h + 16, (h + 16) / 2); c.fill();
    c.strokeStyle = 'rgba(251,244,230,0.18)'; c.lineWidth = 2; c.stroke();
    // the resting white pill under the selected option (before the lens leaves, and after it arrives)
    const pillA = (1 - sstep(T.depart - 0.05, T.depart + 0.12, t)) * 1 + sstep(T.arrive - 0.02, T.arrive + 0.25, t);
    const pillX = t < (T.depart + T.arrive) / 2 ? this.optX(this.from) : this.optX(this.to);
    if (pillA > 0.01) {
      c.save(); c.globalAlpha = clamp01(pillA); c.fillStyle = '#FFFFFF'; c.shadowColor = 'rgba(15,10,24,0.35)'; c.shadowBlur = 24; c.shadowOffsetY = 8;
      rrp(c, pillX - this.seg / 2 + 2, this.cy - h / 2, this.seg - 4, h, h / 2); c.fill(); c.restore();
    }
    // the labels (under the glass: the lens bends them)
    c.font = font(SANS, 46); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    TAB_OPTS.forEach((o, i) => {
      const sel = (i === this.from && t < T.arrive - 0.25) || (i === this.to && t >= T.arrive - 0.25);
      const onPill = (sel && pillA > 0.5);
      c.fillStyle = onPill ? '#1B1328' : sel ? BONE : 'rgba(251,244,230,0.92)';
      c.shadowColor = 'rgba(15,10,24,0.55)'; c.shadowBlur = onPill ? 0 : 8;
      c.fillText(o.l, this.optX(i), this.cy + 16);
    });
    c.shadowBlur = 0;
    void kk;
  }
  /** the figure rolls like a drum: the old digits leave upward and the new ones come up from below, blurred while they move. Right-aligned to the unit. */
  rollNumber(c: CanvasRenderingContext2D, a: string, b: string, k: number, cx: number, y: number) {
    const size = 210, fam = DISPN;
    c.save(); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const adv = (ch: string) => (ch === ',' || ch === '.' ? measure(ch, fam, size) : measure('0', fam, size));
    const n = Math.max(a.length, b.length);
    const A = a.padStart(n, ' '), B = b.padStart(n, ' ');
    const unitX = cx + 190, right = unitX - 26;
    let tw = 0;
    for (let i = 0; i < n; i++) tw += Math.max(A[i] === ' ' ? 0 : adv(A[i]!), B[i] === ' ' ? 0 : adv(B[i]!));
    // the drum has a window as wide as the figure and its unit: the old digits leave through its top edge and the new ones rise out of its bottom edge, never across the label under it
    c.beginPath(); c.rect(right - tw - 40, y - 190, tw + 40 + 26 + 150, 240); c.clip();
    let px = right;
    for (let j = 0; j < n; j++) {
      const i = n - 1 - j;
      const ca = A[i]!, cb = B[i]!;
      const w = Math.max(ca === ' ' ? 0 : adv(ca), cb === ' ' ? 0 : adv(cb));
      px -= w;
      const e = easeIO(clamp01(k * 1.45 - j * 0.09));
      const blur = ca === cb ? 0 : (1 - Math.abs(2 * e - 1)) * 16;
      const draw = (ch: string, dy: number, al: number) => {
        if (ch === ' ' || al <= 0.01) return;
        c.save(); c.globalAlpha = al; c.fillStyle = BONE; c.font = font(fam, size);
        if (blur > 1) c.filter = `blur(${blur * 0.5}px)`;
        c.fillText(ch, px + (w - adv(ch)) / 2, y + dy); c.restore();
      };
      if (ca === cb) draw(cb, 0, 1);
      else { draw(ca, -e * size * 0.62, 1 - e); draw(cb, (1 - e) * size * 0.62, e); }
    }
    c.font = font(SANS, 70); c.fillStyle = 'rgba(251,244,230,0.6)';
    c.fillText('km', unitX, y);
    c.restore();
  }
  shapes(t: number): GlassShape[] {
    const T = this.T, h = this.h;
    const out = sstep(T.depart - 0.08, T.depart + 0.1, t) * (1 - sstep(T.arrive - 0.02, T.arrive + 0.22, t));
    if (out <= 0.001) return [];
    const kk = this.k(t), speed = Math.abs(this.k(t + 0.03) - this.k(t - 0.03)) / 0.06;
    const stretch = 1 + 0.16 * Math.min(1, speed * 0.9);
    const grow = 1 + 0.12 * spring(t, T.depart, 3, 0.55) * (1 - sstep(T.arrive - 0.3, T.arrive, t));
    return [{
      x: this.lensX(t), y: this.cy, w: (this.seg + 22) * stretch * grow, h: (h + 12) * grow,
      bezel: h * 0.36, thick: h * 0.7, mag: 1.2, disp: 0.11, veil: 0.05 + 0.5 * sstep(T.arrive - 0.35, T.arrive, t), tint: [1, 1, 1], tintA: 0,
      spec: 1.1, fres: 0.15, mirror: 0.45, shadow: 0.45, alpha: out,
    }];
    void kk;
  }
  paintOver(c: CanvasRenderingContext2D, t: number) {
    const T = this.T;
    const px = keys(t, [[0, this.cx + 900], [1.4, this.optX(3) + 40], [T.click - 0.2, this.optX(3) + 30], [T.click + 1.0, this.optX(3) + 260]]);
    const py = keys(t, [[0, this.cy + 520], [1.4, this.cy + 40], [T.click - 0.2, this.cy + 34], [T.click + 1.0, this.cy + 260]]);
    const down = sstep(T.click - 0.06, T.click, t) * (1 - sstep(T.click + 0.1, T.click + 0.22, t));
    pointer(c, px, py, 1.5, '#FFFFFF', '#0F0A18', down);
  }
}

// ------------------------------------------------------------------ DRAG: slide to confirm (the glass thumb); letting go early springs back
export interface SlideTimes { grab: number; end: number; sent: number; reset: number; grab2: number; release2: number }
export class SlideDemo implements Demo {
  cx: number; cy: number; w: number; h: number; T: SlideTimes;
  constructor(o: { cx?: number; cy?: number; w?: number; h?: number; T?: Partial<SlideTimes> } = {}) {
    this.cx = o.cx ?? 960; this.cy = o.cy ?? 540; this.w = o.w ?? 880; this.h = o.h ?? 156;
    this.T = { grab: 0.5, end: 1.7, sent: 2.2, reset: 3.2, grab2: 3.6, release2: 4.2, ...o.T };
  }
  backdrop(t: number): Backdrop { return { base: INK, base2: INK2, blobs: blobs(t, 0.8), vignette: 0.5 }; }
  get x0() { return this.cx - this.w / 2; }
  /** thumb centre x (0..1 along the track) */
  prog(t: number) {
    const T = this.T;
    if (t < T.grab) return 0;
    if (t < T.end) return easeIO(clamp01((t - T.grab) / (T.end - T.grab)));
    if (t < T.reset) return 1;
    if (t < T.reset + 0.45) return 1 - easeIO((t - T.reset) / 0.45);
    if (t < T.grab2) return 0;
    if (t < T.release2) return 0.58 * easeIO(clamp01((t - T.grab2) / (T.release2 - T.grab2)));
    return 0.58 * (1 - spring(t, T.release2, 2.6, 0.5));
  }
  held(t: number) { const T = this.T; return (t >= T.grab && t < T.end + 0.05) || (t >= T.grab2 && t < T.release2); }
  thumbX(t: number) { const r = this.h / 2 - 3; return this.x0 + r + 3 + (this.w - 2 * r - 6) * this.prog(t); }
  paintUnder(c: CanvasRenderingContext2D, t: number) {
    const T = this.T, h = this.h, w = this.w, x0 = this.x0, y0 = this.cy - h / 2;
    // the track
    c.fillStyle = 'rgba(251,244,230,0.14)'; rrp(c, x0, y0, w, h, h / 2); c.fill();
    c.strokeStyle = 'rgba(251,244,230,0.2)'; c.lineWidth = 2; c.stroke();
    // the fill trails the thumb, joined to it by a bridge that thins
    const tx = this.thumbX(t), fillA = 1 - sstep(T.sent, T.sent + 0.001, t) * 0 ;
    const lag = 0.06;
    const fx = this.thumbX(t - lag);
    c.save(); rrp(c, x0, y0, w, h, h / 2); c.clip();
    const sent = t >= T.sent && t < T.reset;
    const g = c.createLinearGradient(x0, 0, tx + h / 2, 0); g.addColorStop(0, '#2F7CF6'); g.addColorStop(1, '#4FB0FF');
    c.fillStyle = g; c.globalAlpha = fillA;
    rrp(c, x0, y0 + 3, Math.max(h * 0.9, fx - x0 + h / 2 - 6), h - 6, (h - 6) / 2); c.fill();
    c.restore();
    // the label: dim, a band of light crosses it; changes to Sending / Sent
    const lx = x0 + h + 24;
    c.font = font(SANS, 52); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    let label = 'Slide to send $240', col = 'rgba(251,244,230,0.55)';
    if (t >= T.end + 0.25 && t < T.sent) { label = 'Sending'; col = '#FFFFFF'; }
    else if (t >= T.sent && t < T.reset) { label = 'Sent'; col = '#FFFFFF'; }
    if (label === 'Slide to send $240') {
      const lw = measure(label, SANS, 52), sh = ((t * 0.6) % 1.6) - 0.3;
      c.fillStyle = col; c.fillText(label, lx, this.cy + 18);
      c.save(); c.beginPath(); c.rect(lx, y0, lw, h); c.clip();
      const bx = lx + lw * sh, gg = c.createLinearGradient(bx - 90, 0, bx + 90, 0);
      gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(0.5, 'rgba(255,255,255,0.9)'); gg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gg; c.globalCompositeOperation = 'source-atop'; c.fillText(label, lx, this.cy + 18); c.restore();
    } else if (label === 'Sending') typeIn(c, label, x0 + 90, this.cy + 18, 52, SANS, '#FFFFFF', t - T.end - 0.25, 0.03);
    else typeIn(c, label, x0 + 90, this.cy + 18, 52, SANS, '#FFFFFF', t - T.sent + 0.14, 0.04);
  }
  shapes(t: number): GlassShape[] {
    const T = this.T, h = this.h;
    const held = this.held(t);
    const hk = held ? 1 : 0;
    const sm = (a: number, b: number, tt: number) => sstep(a, b, tt);
    const grabK = Math.max(sm(T.grab, T.grab + 0.18, t) * (1 - sm(T.end + 0.02, T.end + 0.2, t)), sm(T.grab2, T.grab2 + 0.18, t) * (1 - sm(T.release2, T.release2 + 0.2, t)));
    const clear = grabK;
    const sentK = sm(T.sent - 0.1, T.sent + 0.1, t) * (1 - sm(T.reset, T.reset + 0.1, t));
    const d = (h - 8) * (1 + 0.06 * grabK + 0.08 * spring(t, T.sent, 3, 0.5) * sentK);
    const speed = Math.abs(this.prog(t + 0.03) - this.prog(t - 0.03)) / 0.06;
    return [{
      x: this.thumbX(t), y: this.cy, w: d * (1 + 0.1 * Math.min(1, speed * 0.7)), h: d,
      bezel: d * 0.34, thick: d * 0.78, mag: mixN(1.0, 1.1, clear), disp: 0.11, frost: (1 - clear) * 0.6 * (1 - sentK), veil: (1 - clear) * 0.8 * (1 - sentK) + 0.55 * sentK,
      tint: [0.2, 0.5, 1.0], tintA: 0.9 * sentK, spec: 1.1, fres: 0.2, mirror: 0.75, shadow: 0.42, glow: 0.0,
    }];
    void hk;
  }
  paintOver(c: CanvasRenderingContext2D, t: number) {
    const T = this.T, h = this.h, tx = this.thumbX(t);
    const sentK = sstep(T.sent - 0.1, T.sent + 0.1, t) * (1 - sstep(T.reset, T.reset + 0.1, t));
    const pend = t >= T.end + 0.05 && t < T.sent;
    // the chevron / spinner / check on the thumb
    c.save();
    if (pend) spinner(c, tx, this.cy, 17, '#1B1328', t, 4);
    else if (sentK > 0.5) checkIcon(c, tx, this.cy, 20, '#FFFFFF', (t - T.sent) / 0.3, 7);
    else {
      c.strokeStyle = '#1B1328'; c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(tx - 9, this.cy - 20); c.lineTo(tx + 11, this.cy); c.lineTo(tx - 9, this.cy + 20); c.stroke();
    }
    c.restore();
    // the pointer holds the thumb
    const held = (t >= T.grab - 0.3 && t < T.end + 0.4) || (t >= T.grab2 - 0.3 && t < T.release2 + 0.5);
    const pxA = t < T.grab - 0.3 ? keys(t, [[0, this.cx + 800], [T.grab - 0.3, this.x0 + h / 2 + 18]]) : this.thumbX(t) + 22;
    const pyA = t < T.grab - 0.3 ? keys(t, [[0, this.cy + 500], [T.grab - 0.3, this.cy + 30]]) : this.cy + 30;
    let px = pxA, py = pyA;
    if (t >= T.end + 0.4 && t < T.grab2 - 0.3) { px = keys(t, [[T.end + 0.4, this.thumbX(T.end) + 22], [T.grab2 - 0.3, this.x0 + h / 2 + 18]]); py = this.cy + 30 + 120 * Math.sin(sstep(T.end + 0.4, T.end + 1.0, t) * Math.PI) * (1 - sstep(T.reset, T.grab2 - 0.3, t)); }
    if (t >= T.release2 + 0.5) { px = keys(t, [[T.release2 + 0.5, this.thumbX(T.release2) + 22], [T.release2 + 1.6, this.cx + 700]]); py = keys(t, [[T.release2 + 0.5, this.cy + 30], [T.release2 + 1.6, this.cy + 400]]); }
    const a = (t < T.end + 0.4 || (t >= T.grab2 - 0.3)) ? 1 : 1;
    c.save(); c.globalAlpha = a; pointer(c, px, py, 1.5, '#FFFFFF', '#0F0A18', held ? 1 : 0); c.restore();
  }
}

// ------------------------------------------------------------------ HOLD: frosted glass cards over rows of pills sliding behind
export class CardDemo implements Demo {
  cy = 540;
  /** the cards drift sideways between drift0 and drift1 (demo seconds) so the rims bend the pills as they pass */
  constructor(public drift0 = 1.2, public drift1 = 3.8) {}
  backdrop(t: number): Backdrop { return { base: INK, base2: INK2, blobs: blobs(t, 0.6), vignette: 0.5 }; }
  rows = [{ y: 420, speed: 90, shift: 0 }, { y: 660, speed: -110, shift: 3 }];
  static COLS = [PINK, GOLD, TEAL, VIOLET, BLUE, BLOOD];
  paintUnder(c: CanvasRenderingContext2D, t: number) {
    const pw = 270, ph = 120, gap = 34, cycle = (pw + gap) * CardDemo.COLS.length;
    for (const r of this.rows) {
      const off = ((t * r.speed) % cycle + cycle) % cycle;
      for (let i = -2; i < 14; i++) {
        const x = -cycle + i * (pw + gap) + off;
        const col = CardDemo.COLS[(((i + r.shift) % 6) + 6) % 6]!;
        c.fillStyle = col; rrp(c, x, r.y - ph / 2, pw, ph, ph / 2); c.fill();
      }
    }
    // fade the rows out at both sides
    const g = c.createLinearGradient(0, 0, 1920, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.1, 'rgba(0,0,0,0)'); g.addColorStop(0.9, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.fillRect(0, 0, 1920, 1080); c.restore();
  }
  cards(t: number) {
    const drift = easeIO(clamp01((t - this.drift0) / (this.drift1 - this.drift0)));
    return [
      { x: mixN(700, 760, drift), y: this.cy, w: 440, h: 440 },
      { x: mixN(1280, 1230, drift), y: this.cy, w: 620, h: 440 },
    ];
  }
  shapes(t: number): GlassShape[] {
    const a = easeO(clamp01(t / 0.5));
    return this.cards(t).map((c) => ({
      x: c.x, y: c.y + (1 - a) * 40, w: c.w, h: c.h, r: 56, bezel: 40, thick: 72, mag: 1.0, disp: 0.06, frost: 0.85, veil: 0.2, tint: [1, 1, 1] as [number, number, number], tintA: 0.0,
      spec: 1.0, fres: 0.12, mirror: 0.5, shadow: 0.4, shadowY: 26, shadowBlur: 60, alpha: a,
    }));
  }
  paintOver(c: CanvasRenderingContext2D, t: number) {
    const [A, B] = this.cards(t);
    const a = easeO(clamp01(t / 0.5));
    c.save(); c.globalAlpha = a; c.textBaseline = 'alphabetic'; c.fillStyle = '#1B1328';
    const ax = A!.x - A!.w / 2 + 38, ay = A!.y - A!.h / 2 + 38 + (1 - a) * 40;
    c.font = font(SANS, 34); c.fillText('Istanbul', ax, ay + 34); arrowIcon(c, ax + 190, ay + 23, 12, '#1B1328', 4);
    c.font = font(F_LIGHT, 130); c.fillText('16°', ax - 4, ay + 160);
    c.font = font(SANS, 34); c.fillText('Cloudy', ax, A!.y + A!.h / 2 - 90 + (1 - a) * 40);
    c.font = font(SANSM, 30); c.fillStyle = 'rgba(27,19,40,0.82)'; c.fillText('H:19°  L:15°', ax, A!.y + A!.h / 2 - 44 + (1 - a) * 40);
    c.fillStyle = '#1B1328';
    const bx = B!.x - B!.w / 2 + 44, by = B!.y - B!.h / 2 + 44 + (1 - a) * 40;
    c.font = font(SANS, 36); c.fillText('Friday', bx, by + 36);
    c.font = font(DISPN, 84); c.textAlign = 'right'; c.fillText('18', B!.x + B!.w / 2 - 44, by + 70); c.textAlign = 'left';
    const rows = [['Design review', '10:00 · Studio', BLUE], ['Team standup', '14:30 · Room 4', '#FF6B3D']] as const;
    rows.forEach(([ti, no, col], i) => {
      const y = by + 138 + i * 112;
      c.fillStyle = col; rrp(c, bx, y - 6, 10, 84, 5); c.fill();
      c.fillStyle = '#1B1328'; c.font = font(SANS, 38); c.fillText(ti, bx + 34, y + 30);
      c.fillStyle = 'rgba(27,19,40,0.82)'; c.font = font(SANSM, 30); c.fillText(no, bx + 34, y + 72);
    });
    c.restore();
  }
}
const F_LIGHT = SANSM;
void INK; void BONE; void L; void GOLD; void TEAL; void VIOLET;
