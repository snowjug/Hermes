// demos3.ts: PRESS (GlassButton): a clear glass button over a fine grid and stripes; it swells under the pointer, squashes when pressed and is pulled a little
// way when dragged, bending the lines behind it. Recreated from the docs' button demo ("Play" over a grid).
import { font } from '@engine/type';
import { keys } from '@engine/util';
import { pointer } from '@kit/_ui';
import { spring, sstep, mixN, type GlassShape } from './glass';
import { type Backdrop, type Demo } from './demo';
import { INK, INK2, BONE, GOLD, SANS, blobs, grid } from './demos';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export interface PressTimes { hover: number; press: number; release: number }
export class PressDemo implements Demo {
  cx = 960; cy = 520; w = 560; h = 250; T: PressTimes;
  constructor(T: Partial<PressTimes> = {}) { this.T = { hover: 0.7, press: 1.7, release: 3.6, ...T }; }
  backdrop(t: number): Backdrop { return { base: INK, base2: INK2, blobs: blobs(t, 0.62), vignette: 0.5 }; }
  paintUnder(c: CanvasRenderingContext2D, t: number) {
    // a fine grid centred on the glass, and thin vertical stripes that run off the frame and fade toward the sides: the rim bends both
    grid(c, 960, 520, 48, 780, 420, 0.34);
    c.save();
    for (let x = -40; x < 2000; x += 40) { c.fillStyle = `rgba(251,244,230,${0.17 * Math.exp(-(((x + 7 - 960) / 760) ** 2))})`; c.fillRect(x, -40, 14, 1160); }
    c.restore();
    void t;
  }
  /** pointer position: it arrives, drags the button right on "bends the page", sweeps it back left across the stripes, and lets go */
  ptr(t: number): [number, number] {
    const T = this.T, cx = this.cx, cy = this.cy;
    const tl = Math.max(T.press + 0.95, T.release - 0.12);
    const x = keys(t, [[0, cx + 760], [T.hover, cx + 70], [T.press + 0.2, cx + 70], [T.press + 0.75, cx + 330], [tl, cx - 260], [T.release, cx - 260], [T.release + 1.1, cx + 700]]);
    const y = keys(t, [[0, cy + 560], [T.hover, cy + 40], [T.press + 0.2, cy + 40], [T.press + 0.75, cy + 30], [tl, cy + 70], [T.release, cy + 70], [T.release + 1.1, cy + 420]]);
    // while it hovers the pointer idles a little (a hand never holds still)
    const idle = sstep(T.hover + 0.4, T.hover + 0.9, t) * (1 - sstep(T.press - 0.1, T.press + 0.2, t));
    return [x + 6 * Math.sin(t * 2.3) * idle, y + 4 * Math.cos(t * 1.9) * idle];
  }
  down(t: number) { const T = this.T; return sstep(T.press - 0.06, T.press, t) * (1 - sstep(T.release, T.release + 0.12, t)); }
  /** the button follows the held pointer a little way, then springs home */
  pos(t: number): [number, number] {
    const T = this.T, [px, py] = this.ptr(t);
    const held = this.down(t);
    const pull = 0.45;
    const home = spring(t, T.release, 2.4, 0.42);          // 0 -> 1 after the release
    const fx = this.cx + pull * (px - this.cx) * held, fy = this.cy + pull * (py - this.cy) * held;
    // after the release it overshoots back to the centre
    if (t >= T.release) {
      const [rx, ry] = this.ptr(T.release);
      const sx = this.cx + pull * (rx - this.cx), sy = this.cy + pull * (ry - this.cy);
      return [mixN(sx, this.cx, home), mixN(sy, this.cy, home)];
    }
    return [fx, fy];
  }
  shapes(t: number): GlassShape[] {
    const T = this.T;
    const hov = spring(t, T.hover, 3.0, 0.5), down = this.down(t);
    const bump = spring(t, T.release, 3.2, 0.36);
    const sc = 1 + 0.08 * hov - 0.075 * down + 0.04 * bump * (t >= T.release ? 1 : 0) + 0.012 * Math.sin(t * 3.1) * hov * (1 - down);
    const [x, y] = this.pos(t);
    return [{
      x, y, w: this.w * sc * (1 + 0.04 * down), h: this.h * sc * (1 - 0.05 * down),
      bezel: this.h * 0.46, thick: this.h * (0.75 + 0.3 * hov), mag: 1.12 + 0.28 * hov, disp: 0.1, spec: 1.1, fres: 0.2, mirror: 0.5, shadow: 0.36, glow: 0.18 * down, glowCol: [1, 0.85, 0.95],
    }];
  }
  paintOver(c: CanvasRenderingContext2D, t: number) {
    const T = this.T;
    const hov = spring(t, T.hover, 3.0, 0.5), down = this.down(t);
    const bump = spring(t, T.release, 3.2, 0.36);
    const sc = 1 + 0.08 * hov - 0.075 * down + 0.04 * bump * (t >= T.release ? 1 : 0) + 0.012 * Math.sin(t * 3.1) * hov * (1 - down);
    const [x, y] = this.pos(t);
    c.save(); c.translate(x, y); c.scale(sc, sc);
    c.shadowColor = 'rgba(15,10,24,0.55)'; c.shadowBlur = 14;
    c.fillStyle = BONE; c.font = font(SANS, 88); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillText('Play', 37, 30);
    c.strokeStyle = BONE; c.lineWidth = 8; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-165, -29); c.lineTo(-165, 29); c.lineTo(-120, 0); c.closePath(); c.stroke();
    c.restore();
    const [px, py] = this.ptr(t);
    pointer(c, px, py, 1.6, '#FFFFFF', '#0F0A18', down);
    void GOLD; void clamp01;
  }
}
