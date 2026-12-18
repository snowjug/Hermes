// GlassTabs (TRAVEL) and GlassSlideToConfirm (DRAG), recreated from the docs' descriptions (ILLUSTRATION).
import type { GlassShape } from '@ep/glassfx';
import { clamp, ease, lerp, type C, UI, UIM, UIB, UIX, MONO, sstep, spring, bump, pulse, io, rr, typeIn, chevron, checkIcon, spinner, TAU, mixN, rgba, L } from '@ep/ui';
import { font, measure } from '@engine/type';

// ------------------------------------------------------------------------------------------------ tabs
export interface Mv { t0: number; t1: number; from: number; to: number }
export const TAB_OPTS = [{ l: 'Day', n: '8.4', cap: 'day' }, { l: 'Week', n: '52.1', cap: 'week' }, { l: 'Month', n: '214', cap: 'month' }, { l: 'Year', n: '2,480', cap: 'year' }];
const INKD = '#0E0F24';

export class Tabs {
  readonly cx = 482; readonly cy = 880; readonly w = 800; readonly h = 128;
  readonly x0 = 82; readonly seg = 200;
  constructor(public moves: Mv[], public start = 1) {}
  xOf(i: number) { return this.x0 + this.seg * (i + 0.5); }
  /** the selection's x at time t */
  x(t: number) {
    let x = this.xOf(this.start);
    for (const m of this.moves) {
      if (t >= m.t1) x = this.xOf(m.to);
      else if (t >= m.t0) { const u = (t - m.t0) / (m.t1 - m.t0); x = lerp(this.xOf(m.from), this.xOf(m.to), ease.inOutCubic(u)); break; }
      else break;
    }
    return x;
  }
  /** 0 flat pill .. 1 clear travelling lens */
  lens(t: number) {
    let a = 0;
    for (const m of this.moves) a = Math.max(a, sstep(t, m.t0 - 0.05, m.t0 + 0.12) * (1 - sstep(t, m.t1 - 0.02, m.t1 + 0.3)));
    return a;
  }
  /** the option the selection belongs to (the last move that has started... arrived) */
  sel(t: number) {
    let s = this.start;
    for (const m of this.moves) if (t >= m.t0 + (m.t1 - m.t0) * 0.55) s = m.to;
    return s;
  }
  vel(t: number) { return (this.x(t + 0.012) - this.x(t - 0.012)) / 0.024; }
  shapes(t: number, oy = 0): GlassShape[] {
    const lens = this.lens(t), x = this.x(t), v = this.vel(t);
    const stretch = clamp(Math.abs(v) * 0.045, 0, 70);
    const w = 190 + 44 * lens + stretch, h = 108 + 24 * lens - stretch * 0.12;
    const flat = 1 - lens;
    return [{
      x, y: this.cy + oy, w, h,
      bezel: mixN(20, 0.36 * h, lens), thick: mixN(26, 0.86 * h, lens), ior: 1.52, disp: mixN(0.02, 0.075, lens), mag: mixN(1, 1.3, lens),
      tint: [1, 1, 1], tintA: 0.94 * flat, spec: mixN(0.55, 1.25, lens), fres: mixN(0.1, 0.5, lens), mirror: mixN(0.2, 0.95, lens), gloss: 1,
      shadow: mixN(0.22, 0.34, lens), shadowBlur: 40, shadowDy: mixN(14, 24, lens),
    }];
  }
  /** the track and the four labels: UNDER the glass (the lens bends them); the label the flat pill covers is hidden */
  under(c: C, t: number, oy = 0, a = 1) {
    const x = this.x(t), lens = this.lens(t);
    c.save(); c.globalAlpha *= a;
    c.fillStyle = 'rgba(255,255,255,0.11)'; rr(c, this.x0, this.cy + oy - this.h / 2, this.w, this.h, this.h / 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 2; rr(c, this.x0 + 1, this.cy + oy - this.h / 2 + 1, this.w - 2, this.h - 2, this.h / 2); c.stroke();
    c.font = font(UI, 46); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    TAB_OPTS.forEach((o, i) => {
      const covered = (1 - lens) * Math.exp(-Math.pow((x - this.xOf(i)) / 70, 2));
      c.fillStyle = `rgba(255,255,255,${0.88 * (1 - covered)})`;
      c.fillText(o.l, this.xOf(i), this.cy + oy + 16);
    });
    c.restore();
  }
  /** the dark label on the flat pill (crisp, above the glass) */
  over(c: C, t: number, oy = 0, a = 1) {
    const lens = this.lens(t), x = this.x(t);
    const k = (1 - sstep(lens, 0.1, 0.55)) * a;
    if (k <= 0.01) return;
    const i = Math.round((x - this.x0) / this.seg - 0.5);
    c.save(); c.globalAlpha *= k; c.font = font(UIB, 46); c.textAlign = 'center'; c.fillStyle = INKD;
    const o = TAB_OPTS[Math.max(0, Math.min(3, i))]!;
    c.fillText(o.l, x, this.cy + oy + 16);
    c.restore();
  }
  /** the figure above the tabs (a drum that rolls): value of the selected option and its caption */
  figure(c: C, t: number, oy = 0, a = 1) {
    // each move starts a roll when the lens has covered half the way: the old figure rolls up out of a window, the new one rolls in from below (a drum)
    const cx = this.cx, base = 640 + oy, win = 250;
    let prev = this.start, cur = this.start, tr = -9;
    for (const m of this.moves) { const tt = m.t0 + (m.t1 - m.t0) * 0.5; if (t >= tt) { prev = cur; cur = m.to; tr = tt; } }
    const u = clamp((t - tr) / 0.6), e = ease.inOutCubic(u);
    const drawNum = (s: string, dy: number, al: number, blur: number) => {
      if (al <= 0.01) return;
      c.save(); c.font = font(UIX, 236); c.textAlign = 'left'; c.fillStyle = '#FFFFFF';
      const wn = measure(s, UIX, 236), wk = measure('km', UIB, 80);
      const x0 = cx - (wn + 18 + wk) / 2;
      for (const g of blur > 0.05 ? [-1, 0, 1] : [0]) {
        c.globalAlpha = al * a * (g === 0 ? 1 : 0.28);
        c.fillText(s, x0, base + dy + g * blur * 16);
      }
      c.globalAlpha = al * a; c.font = font(UIB, 80); c.fillStyle = 'rgba(255,255,255,0.72)';
      c.fillText('km', x0 + wn + 18, base + dy);
      c.restore();
    };
    const blur = u < 1 ? Math.sin(Math.PI * u) : 0, dirn = cur > prev ? 1 : -1;
    c.save(); c.beginPath(); c.rect(0, base - 215, 1080, 215 + 34); c.clip();
    if (u >= 1 || tr < -8) drawNum(TAB_OPTS[cur]!.n, 0, 1, 0);
    else {
      drawNum(TAB_OPTS[prev]!.n, -win * e * dirn, 1 - sstep(e, 0.0, 0.65), blur);
      drawNum(TAB_OPTS[cur]!.n, win * (1 - e) * dirn, sstep(e, 0.3, 0.9), blur);
    }
    c.restore();
    c.save(); c.globalAlpha *= a;
    c.font = font(UIM, 46); c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,0.8)';
    c.fillText(`Distance this ${TAB_OPTS[u > 0.5 ? cur : prev]!.cap}`, cx, 726 + oy);
    c.restore();
  }
}

// ------------------------------------------------------------------------------------------------ slide to confirm
export interface Slide1 {
  /** pointer grabs the thumb / starts dragging / drag ends / releases */
  grab: number; d0: number; d1: number; rel: number;
  /** drag to this fraction of the track (1 = the end: confirm) */
  to: number;
  /** success: "Sending" starts / "Sent" starts; reset: the thumb goes home */
  send?: number; sent?: number; reset?: number;
}
export class Slide {
  readonly y = 880; readonly h = 150; readonly x0 = 82; readonly x1 = 882; readonly d = 138;
  readonly xmin = 82 + 8 + 69; readonly xmax = 882 - 8 - 69;
  constructor(public at: Slide1[]) {}
  private pos(t: number) {
    // returns the thumb x and the grab amount
    let x = this.xmin, grab = 0;
    for (const a of this.at) {
      const tx = this.xmin + (this.xmax - this.xmin) * a.to;
      if (t < a.grab) break;
      grab = Math.max(grab, sstep(t, a.grab, a.grab + 0.14) * (1 - sstep(t, a.rel, a.rel + 0.2)));
      if (t < a.d0) { x = this.xmin; continue; }
      if (t < a.d1) { x = lerp(this.xmin, tx, ease.inOutCubic((t - a.d0) / (a.d1 - a.d0))); continue; }
      if (a.to >= 0.9) {
        // confirmed: stays at the end until the reset, then glides home
        if (a.reset === undefined || t < a.reset) { x = tx; continue; }
        const u = (t - a.reset) / 0.5;
        x = u >= 1 ? this.xmin : lerp(tx, this.xmin, ease.inOutCubic(u));
      } else {
        // let go early: it springs back with a little rebound
        const u = Math.max(0, t - a.rel);
        const dsp = (tx - this.xmin) * Math.exp(-7.2 * u) * Math.cos(TAU * 1.5 * u + 0.0);
        x = this.xmin + Math.max(0, dsp);
        if (t < a.rel) x = tx;
      }
    }
    return { x, grab };
  }
  x(t: number) { return this.pos(t).x; }
  grab(t: number) { return this.pos(t).grab; }
  /** label state: 'idle' | 'sending' | 'sent' with the time since it began */
  state(t: number) {
    let st: 'idle' | 'sending' | 'sent' = 'idle', since = 9;
    for (const a of this.at) {
      if (a.send !== undefined && t >= a.send) { st = 'sending'; since = t - a.send; }
      if (a.sent !== undefined && t >= a.sent) { st = 'sent'; since = t - a.sent; }
      if (a.reset !== undefined && t >= a.reset + 0.1) { st = 'idle'; since = 9; }
    }
    return { st, since };
  }
  progress(t: number) { return clamp((this.x(t) - this.xmin) / (this.xmax - this.xmin)); }
  shapes(t: number, oy = 0): GlassShape[] {
    const { x, grab } = this.pos(t);
    const dd = this.d * (1 + 0.13 * grab);
    return [{
      x, y: this.y + oy, w: dd, h: dd, bezel: dd * 0.42, thick: dd * 0.78, ior: 1.5, disp: 0.09, mag: 1.06 + 0.1 * grab,
      tint: [1, 1, 1], tintA: 0.1 * (1 - grab), spec: 1.3, fres: 0.55, mirror: 1.0, gloss: 1,
      shadow: 0.36, shadowBlur: 42, shadowDy: 24,
    }];
  }
  /** track, fill, label (UNDER the glass: the bead bends the label) */
  under(c: C, t: number, oy = 0, a = 1) {
    const { x } = this.pos(t), prog = this.progress(t), s = this.state(t);
    c.save(); c.globalAlpha *= a;
    const y = this.y + oy;
    c.fillStyle = 'rgba(255,255,255,0.10)'; rr(c, this.x0, y - this.h / 2, this.x1 - this.x0, this.h, this.h / 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.26)'; c.lineWidth = 2; rr(c, this.x0 + 1, y - this.h / 2 + 1, this.x1 - this.x0 - 2, this.h - 2, this.h / 2); c.stroke();
    // the fill the thumb pulls behind it
    const fw = x + this.d / 2 - this.x0 + 4;
    if (fw > 20) { const g = c.createLinearGradient(this.x0, 0, this.x0 + fw, 0); g.addColorStop(0, 'rgba(39,227,255,0.10)'); g.addColorStop(1, 'rgba(39,227,255,0.42)'); c.fillStyle = g; rr(c, this.x0 + 4, y - this.h / 2 + 4, fw, this.h - 8, (this.h - 8) / 2); c.fill(); }
    // the label (a band of light crosses it)
    c.font = font(UIM, 48); c.textBaseline = 'alphabetic'; c.textAlign = 'center';
    const lx = 548;
    if (s.st === 'idle') {
      const lab = 'Slide to send $240', wl = measure(lab, UIM, 48);
      c.fillStyle = 'rgba(255,255,255,0.62)'; c.fillText(lab, lx, y + 17);
      const sh = ((t * 0.9) % 1.6) / 1.6 * (wl + 260) - 130;     // the shimmer: one pass per 1.8 s
      c.save(); c.beginPath(); c.rect(lx - wl / 2, y - 40, wl, 80); c.clip();
      const g2 = c.createLinearGradient(lx - wl / 2 + sh - 90, 0, lx - wl / 2 + sh + 90, 0);
      g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g2; c.fillText(lab, lx, y + 17); c.restore();
    } else if (s.st === 'sending') {
      c.fillStyle = 'rgba(255,255,255,0.92)'; typeIn(c, 'Sending', 482, y + 17, 48, UIB, 'rgba(255,255,255,0.95)', s.since, 0.03, 'center');
      spinner(c, 672, y + 1, 18, '#FFFFFF', t, 4);
    } else {
      typeIn(c, 'Sent', 470, y + 17, 48, UIB, 'rgba(255,255,255,0.97)', s.since, 0.04, 'center');
      checkIcon(c, 570, y + 2, 17, '#FFFFFF', s.since / 0.3, 5.5);
    }
    c.restore();
  }
  /** the chevron on the bead (crisp) */
  over(c: C, t: number, oy = 0, a = 1) {
    const { x, grab } = this.pos(t), s = this.state(t);
    c.save(); c.globalAlpha *= a;
    chevron(c, x, this.y + oy, 17 * (1 + 0.13 * grab), '#0E0F24', 6);
    c.restore();
  }
}
