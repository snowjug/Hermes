// demos4.ts: three small (960 x 540) recreations for the wall of cards: RISE (GlassDialog), ARRIVE (GlassToaster) and SPIN (GlassDateReel), written from the README's
// one-line descriptions: a pane of frosted glass rises over a page that dims and waits; a toast comes up out of the page, which leans in towards it; date wheels turn like a drum.
import { font } from '@engine/type';
import { spring, sstep, mixN, type GlassShape } from './glass';
import { type Backdrop, type Demo } from './demo';
import { INK, INK2, BONE, PINK, GOLD, TEAL, VIOLET, BLOOD, SANS, SANSM, DISPN } from './demos';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeIO = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
function rrp(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }

export function miniBlobs(t: number): Backdrop['blobs'] {
  return [
    { x: 730 + 40 * Math.sin(t * 0.31), y: 150 + 30 * Math.cos(t * 0.27), r: 300, col: PINK, k: 0.55 },
    { x: 190 + 40 * Math.cos(t * 0.23), y: 420 + 25 * Math.sin(t * 0.35), r: 280, col: GOLD, k: 0.42 },
    { x: 500 + 60 * Math.sin(t * 0.19 + 1), y: 520, r: 250, col: TEAL, k: 0.38 },
    { x: 280, y: 90, r: 220, col: VIOLET, k: 0.32 },
    { x: 880, y: 460, r: 200, col: BLOOD, k: 0.3 },
  ];
}

/** a faux page: a header, a row of tiles, a few text lines (what the glass sits over) */
function page(c: CanvasRenderingContext2D, lean = 0) {
  c.save();
  if (lean) { c.translate(480, 400); c.scale(1 + lean, 1 + lean); c.translate(-480, -400); }
  c.fillStyle = 'rgba(251,244,230,0.16)'; rrp(c, 40, 34, 880, 54, 27); c.fill();
  c.fillStyle = 'rgba(251,244,230,0.6)'; c.fillRect(66, 56, 120, 10);
  const cols = [PINK, TEAL, GOLD];
  for (let i = 0; i < 3; i++) {
    const x = 40 + i * 300;
    c.fillStyle = 'rgba(251,244,230,0.12)'; rrp(c, x, 118, 280, 170, 26); c.fill();
    c.fillStyle = cols[i]!; rrp(c, x + 20, 138, 84, 84, 20); c.fill();
    c.fillStyle = 'rgba(251,244,230,0.7)'; c.fillRect(x + 20, 244, 200, 10); c.fillStyle = 'rgba(251,244,230,0.35)'; c.fillRect(x + 20, 266, 140, 8);
  }
  for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(251,244,230,${0.4 - i * 0.07})`; c.fillRect(40, 330 + i * 40, 520 - i * 70, 9); }
  c.restore();
}

// ------------------------------------------------------------------ RISE: a pane of frosted glass rises over a page that dims and waits
export class RiseDemo implements Demo {
  backdrop(t: number): Backdrop { return { base: INK, base2: INK2, blobs: miniBlobs(t), vignette: 0.45 }; }
  paintUnder(c: CanvasRenderingContext2D, t: number) {
    page(c);
    c.fillStyle = `rgba(8,4,16,${0.58 * sstep(0.05, 0.5, t)})`; c.fillRect(0, 0, 960, 540);
  }
  geom(t: number) {
    const sp = spring(t, 0.12, 2.3, 0.5);
    return { x: 480, y: 270 + (1 - sp) * 330, w: 470 * (1 + 0.03 * (sp - 1)), h: 280 * (1 + 0.03 * (sp - 1)) };
  }
  shapes(t: number): GlassShape[] {
    const g = this.geom(t);
    return [{ ...g, r: 40, bezel: 30, thick: 52, frost: 0.9, veil: 0.24, mag: 1.0, disp: 0.05, spec: 1.0, fres: 0.14, mirror: 0.5, shadow: 0.5, shadowY: 28, shadowBlur: 70, alpha: clamp01(t / 0.12) }];
  }
  paintOver(c: CanvasRenderingContext2D, t: number) {
    const g = this.geom(t), a = clamp01((t - 0.2) / 0.3);
    c.save(); c.globalAlpha = a; c.textBaseline = 'alphabetic';
    const x0 = g.x - g.w / 2 + 40, y0 = g.y - g.h / 2 + 40;
    c.fillStyle = '#1B1328'; c.font = font(SANS, 38); c.fillText('Dialog', x0, y0 + 36);
    c.fillStyle = 'rgba(27,19,40,0.55)'; c.font = font(SANSM, 22); c.fillText('The page waits behind the glass.', x0, y0 + 76);
    c.fillStyle = 'rgba(27,19,40,0.2)'; rrp(c, x0, y0 + 150, 150, 52, 26); c.fill();
    c.fillStyle = '#1B1328'; c.font = font(SANS, 22); c.textAlign = 'center'; c.fillText('Cancel', x0 + 75, y0 + 184);
    c.fillStyle = '#1B1328'; rrp(c, x0 + 170, y0 + 150, 170, 52, 26); c.fill();
    c.fillStyle = BONE; c.fillText('Continue', x0 + 255, y0 + 184);
    c.restore();
  }
}

// ------------------------------------------------------------------ ARRIVE: the page leans in towards the place where a toast is about to stand, which comes up out of it
export class ToastDemo implements Demo {
  backdrop(t: number): Backdrop { return { base: INK, base2: INK2, blobs: miniBlobs(t + 3), vignette: 0.45 }; }
  paintUnder(c: CanvasRenderingContext2D, t: number) {
    const lean = 0.02 * Math.sin(Math.PI * clamp01(t / 1.1));
    page(c, lean);
    // a ripple runs out as the page lets go
    const k = (t - 0.55) / 0.9;
    if (k > 0 && k < 1) { c.strokeStyle = `rgba(251,244,230,${0.5 * (1 - k)})`; c.lineWidth = 4 * (1 - k) + 1; c.beginPath(); c.ellipse(480, 452, 90 + 420 * k, 24 + 100 * k, 0, 0, Math.PI * 2); c.stroke(); }
  }
  geom(t: number, i: number) {
    const sp = spring(t, 0.45 + i * 0.5, 2.6, 0.55);
    const y = 452 + (1 - sp) * 120 - i * 22, s = 1 - i * 0.06;
    return { x: 480, y, w: 440 * s, h: 90 * s };
  }
  shapes(t: number): GlassShape[] {
    const out: GlassShape[] = [];
    for (let i = 1; i >= 0; i--) {
      if (t < 0.4 + i * 0.5) continue;
      const g = this.geom(t, i);
      out.push({ ...g, r: g.h / 2, bezel: 26, thick: 44, frost: 0.9, veil: 0.2, disp: 0.05, spec: 1.0, fres: 0.14, mirror: 0.5, shadow: 0.45, shadowY: 20, shadowBlur: 50, alpha: clamp01((t - 0.4 - i * 0.5) / 0.15) * (1 - i * 0.25) });
    }
    return out;
  }
  paintOver(c: CanvasRenderingContext2D, t: number) {
    const g = this.geom(t, 0);
    if (t < 0.45) return;
    c.save(); c.globalAlpha = clamp01((t - 0.5) / 0.25);
    c.fillStyle = '#1B1328'; c.font = font(SANS, 30); c.textBaseline = 'alphabetic'; c.fillText('Changes saved', g.x - g.w / 2 + 92, g.y + 10);
    c.fillStyle = TEAL; c.beginPath(); c.arc(g.x - g.w / 2 + 52, g.y, 20, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#1B1328'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(g.x - g.w / 2 + 42, g.y + 1); c.lineTo(g.x - g.w / 2 + 50, g.y + 9); c.lineTo(g.x - g.w / 2 + 63, g.y - 8); c.stroke();
    c.restore();
  }
}

// ------------------------------------------------------------------ SPIN: wheels that turn like a drum, a lens over the chosen row
const MONTHS = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
export class ReelDemo implements Demo {
  backdrop(t: number): Backdrop { return { base: INK, base2: INK2, blobs: miniBlobs(t + 6), vignette: 0.45 }; }
  wheel(c: CanvasRenderingContext2D, cx: number, items: string[], pos: number, size: number) {
    const R = 150, cy = 270;
    for (let i = 0; i < items.length; i++) {
      const d = i - pos;
      if (Math.abs(d) > 3.2) continue;
      const a = d * 0.52, sc = Math.cos(a), al = Math.max(0, sc) ** 1.6;
      if (sc <= 0.05) continue;
      c.save(); c.translate(cx, cy + Math.sin(a) * R); c.scale(1, sc); c.globalAlpha = al;
      c.font = font(DISPN, size); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = BONE;
      c.fillText(items[i]!, 0, 0); c.restore();
    }
  }
  /** wheel position (index units): it glides on and lands */
  pos(t: number, from: number, to: number, t0: number, dur: number) {
    const u = clamp01((t - t0) / dur);
    return to - (to - from) * Math.pow(1 - u, 3);
  }
  paintUnder(c: CanvasRenderingContext2D, t: number) {
    const days = Array.from({ length: 31 }, (_, i) => String(i + 1));
    const years = ['2023', '2024', '2025', '2026', '2027', '2028'];
    this.wheel(c, 250, MONTHS, this.pos(t, 0, 4, 0.1, 1.5), 64);
    this.wheel(c, 480, days, this.pos(t, 2, 17, 0.2, 1.7), 64);
    this.wheel(c, 720, years, this.pos(t, 0, 3, 0.3, 1.9), 64);
    // a soft fade at the top and bottom of the drum
    const g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, 'rgba(15,10,24,0.85)'); g.addColorStop(0.28, 'rgba(15,10,24,0)'); g.addColorStop(0.72, 'rgba(15,10,24,0)'); g.addColorStop(1, 'rgba(15,10,24,0.85)');
    c.fillStyle = g; c.fillRect(0, 0, 960, 540);
  }
  shapes(t: number): GlassShape[] {
    return [{ x: 480, y: 270, w: 760, h: 110, r: 55, bezel: 34, thick: 60, mag: 1.14, disp: 0.08, veil: 0.04, spec: 1.1, fres: 0.18, mirror: 0.5, shadow: 0.4, alpha: clamp01(t / 0.2) }];
  }
}

void mixN; void easeIO;
