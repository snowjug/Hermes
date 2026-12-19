// GlassTabs (TRAVEL) and GlassSlideToConfirm (DRAG), recreated from the docs' descriptions (ILLUSTRATION).
import type { GlassShape } from '@ep/glassfx';
import { clamp, ease, lerp, type C, UI, UIM, UIB, UIX, MONO, sstep, spring, bump, pulse, io, rr, typeIn, chevron, checkIcon, spinner, TAU, mixN, rgba, L } from '@ep/ui';
import { font, measure } from '@engine/type';

// ------------------------------------------------------------------------------------------------ tabs
export interface Mv { t0: number; t1: number; from: number; to: number }
export const TAB_OPTS = [{ l: 'Day', n: '8.4', cap: 'day' }, { l: 'Week', n: '52.1', cap: 'week' }, { l: 'Month', n: '214', cap: 'month' }, { l: 'Year', n: '2,480', cap: 'year' }];
const INKD = '#0E0F24';

export class Tabs {
  readonly cx = 482; readonly cy = 880; readonly w = 680; readonly h = 128;
  readonly x0 = 142; readonly seg = 170;
  /** the time the selection leaves for the next beat (whip 3): the label it covered shows again from then on */
  release = 9999;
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
  /** 0 flat pill .. 1 clear travelling lens; it stays clear through chained moves and relaxes only when no other move starts within 0.9 s of its end */
  lens(t: number) {
    let a = 0;
    const mv = this.moves;
    mv.forEach((m, i) => {
      let end = m.t1;
      for (let j = i + 1; j < mv.length && mv[j]!.t0 - end < 0.9; j++) end = mv[j]!.t1;
      a = Math.max(a, sstep(t, m.t0 - 0.05, m.t0 + 0.12) * (1 - sstep(t, end - 0.02, end + 0.3)));
    });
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
    const w = 160 + 160 * lens + stretch, h = 108 + 40 * lens - stretch * 0.12;
    const flat = 1 - lens;
    return [{
      x, y: this.cy + oy, w, h,
      bezel: mixN(20, 0.36 * h, lens), thick: mixN(26, 0.86 * h, lens), ior: 1.52, disp: mixN(0.02, 0.075, lens), mag: mixN(1, 1.45, lens),
      tint: [1, 1, 1], tintA: 0.94 * flat, spec: mixN(0.55, 1.25, lens), fres: mixN(0.1, 0.5, lens), mirror: mixN(0.2, 0.6, lens), gloss: 1,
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
      const covered = (1 - lens) * (1 - sstep(t, this.release - 0.05, this.release + 0.2)) * Math.exp(-Math.pow((x - this.xOf(i)) / 62, 2));
      c.fillStyle = `rgba(255,255,255,${0.96 * (1 - covered)})`;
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
  /** the figure above the tabs: a drum the lens turns. p is the (fractional) option under the selection, the figures sit `win` px apart and roll up as it moves on */
  figure(c: C, t: number, oy = 0, a = 1) {
    const cx = this.cx, base = 640 + oy, win = 225;
    const p = (this.x(t) - this.xOf(0)) / this.seg, v = clamp(Math.abs(this.vel(t)) / this.seg * 0.45);
    const drawNum = (s: string, dy: number, al: number) => {
      if (al <= 0.01) return;
      c.save(); c.font = font(UIX, 190); c.textAlign = 'left'; c.fillStyle = '#FFFFFF';
      const wn = measure(s, UIX, 190), wk = measure('km', UIB, 66);
      const x0 = cx - (wn + 18 + wk) / 2;
      for (const g of v > 0.05 ? [-1, 0, 1] : [0]) {
        c.globalAlpha = al * a * (g === 0 ? 1 : 0.28);
        c.fillText(s, x0, base + dy + g * v * 18);
      }
      c.globalAlpha = al * a; c.font = font(UIB, 66); c.fillStyle = 'rgba(255,255,255,0.72)';
      c.fillText('km', x0 + wn + 18, base + dy);
      c.restore();
    };
    c.save(); c.beginPath(); c.rect(0, base - 190, 1080, 190 + 34); c.clip();
    TAB_OPTS.forEach((o, k) => {
      const d = k - p;
      if (Math.abs(d) < 1) drawNum(o.n, d * win, 1 - sstep(Math.abs(d), 0.35, 0.95));
    });
    c.restore();
    c.save(); c.font = font(UIM, 46); c.textAlign = 'center'; c.fillStyle = '#FFFFFF';
    TAB_OPTS.forEach((o, k) => {
      const al = sstep(1 - Math.abs(k - p), 0.45, 1.0);
      if (al <= 0.01) return;
      c.globalAlpha = al * a * 0.8;
      c.fillText(`Distance this ${o.cap}`, cx, 726 + oy);
    });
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
  readonly y = 880; readonly h = 160; readonly x0 = 142; readonly x1 = 822; readonly d = 160;
  readonly xmin = 142 + 8 + 80; readonly xmax = 822 - 8 - 80;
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
        const u = (t - a.reset) / 0.36;
        x = u >= 1 ? this.xmin : lerp(tx, this.xmin, ease.inOutQuad(u));   // quad: the fastest object of the piece (peak 3x its mean speed with the cubic) is 1.5x
      } else {
        // let go early: it springs back, bounces off the end of the track twice and settles
        const u = Math.max(0, t - a.rel);
        const dsp = (tx - this.xmin) * Math.exp(-4.5 * u) * Math.cos(TAU * 1.4 * u);
        x = this.xmin + Math.abs(dsp);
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
  /** the last of send / sent at or before t, ignoring the reset (the label that is still on screen while the idle label fades back in) */
  private lastLab(t: number) {
    let st: 'idle' | 'sending' | 'sent' = 'idle', since = 9;
    for (const a of this.at) {
      if (a.send !== undefined && t >= a.send) { st = 'sending'; since = t - a.send; }
      if (a.sent !== undefined && t >= a.sent) { st = 'sent'; since = t - a.sent; }
    }
    return { st, since };
  }
  /** 1 while the idle label ("Slide to send") is up, 0 while "Sending"/"Sent" is: it goes out in 0.07 s when it starts, and comes back only after "Sent" has gone (see lastAlpha) */
  idleAlpha(t: number) {
    let k = 1;
    for (const a of this.at) {
      const t0 = a.send ?? a.sent;
      if (t0 === undefined || t < t0) continue;
      k = clamp(1 - sstep(t, t0, t0 + 0.07) + (a.reset !== undefined ? sstep(t, a.reset + 0.14, a.reset + 0.28) : 0));
    }
    return k;
  }
  /** the alpha of the "Sending"/"Sent" label: it comes in 0.05 s after the idle label has started to go and is gone before the idle label returns (the two never share a frame) */
  private lastAlpha(t: number) {
    let k = 0;
    for (const a of this.at) {
      const t0 = a.send ?? a.sent;
      if (t0 === undefined || t < t0) continue;
      k = sstep(t, t0 + 0.05, t0 + 0.12) * (a.reset !== undefined ? 1 - sstep(t, a.reset + 0.04, a.reset + 0.12) : 1);
    }
    return k;
  }
  progress(t: number) { return clamp((this.x(t) - this.xmin) / (this.xmax - this.xmin)); }
  /** how hard the bead presses the end of the track while it bounces back (0..1): it flattens a little on every contact */
  squash(t: number) {
    let q = 0;
    for (const a of this.at) {
      if (a.to >= 0.9 || t < a.rel) continue;
      for (let k = 0; k < 3; k++) { const uk = a.rel + (0.5 + k) / 2.8; q = Math.max(q, Math.exp(-4.5 * (uk - a.rel)) * 2.2 * pulse(t, uk - 0.015, 0.05)); }
    }
    return Math.min(1, q);
  }
  /** the glow ring when a drag reaches the end (a confirm) */
  burst(t: number) {
    let q = 0;
    for (const a of this.at) if (a.to >= 0.9) q = Math.max(q, pulse(t, a.d1, 0.22));
    return q;
  }
  shapes(t: number, oy = 0): GlassShape[] {
    const { x, grab } = this.pos(t), q = this.squash(t), bu = this.burst(t);
    const dd = this.d * (1 + 0.13 * grab);
    return [{
      x: x - 0.07 * dd * q, y: this.y + oy, w: dd * (1 - 0.14 * q), h: dd * (1 + 0.07 * q), bezel: dd * 0.42, thick: dd * 0.78, ior: 1.5, disp: 0.09, mag: 1.06 + 0.1 * grab,
      tint: [1, 1, 1], tintA: 0.1 * (1 - grab), spec: 1.3, fres: 0.55, mirror: 1.0, gloss: 1,
      glow: [0.2, 0.9, 1], glowA: 0.6 * bu, glowX: x, glowY: this.y + oy, glowR: 190,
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
    const lx = 548, ia = this.idleAlpha(t), lb = this.lastLab(t), la = this.lastAlpha(t);
    if (ia > 0.01) {                                              // the idle label: it fades out when "Sent" starts and back in after the reset (no hard cuts)
      c.save(); c.globalAlpha *= ia;
      const lab = 'Slide to send $240', wl = measure(lab, UIM, 48);
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillText(lab, lx, y + 17);
      const sh = ((t * 0.9) % 1.6) / 1.6 * (wl + 260) - 130;     // the shimmer: one pass per 1.8 s
      c.save(); c.beginPath(); c.rect(lx - wl / 2, y - 40, wl, 80); c.clip();
      const g2 = c.createLinearGradient(lx - wl / 2 + sh - 90, 0, lx - wl / 2 + sh + 90, 0);
      g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g2; c.fillText(lab, lx, y + 17); c.restore();
      c.restore();
    }
    if (la > 0.01 && lb.st !== 'idle') {
      c.save(); c.globalAlpha *= la;
      if (lb.st === 'sending') {
        c.fillStyle = 'rgba(255,255,255,0.92)'; typeIn(c, 'Sending', 482, y + 17, 48, UIB, 'rgba(255,255,255,0.95)', lb.since, 0.03, 'center');
        spinner(c, 672, y + 1, 18, '#FFFFFF', t, 4);
      } else {
        typeIn(c, 'Sent', 470, y + 17, 48, UIB, 'rgba(255,255,255,0.97)', lb.since, 0.04, 'center');
        checkIcon(c, 570, y + 2, 17, '#FFFFFF', lb.since / 0.3, 5.5);
      }
      c.restore();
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
