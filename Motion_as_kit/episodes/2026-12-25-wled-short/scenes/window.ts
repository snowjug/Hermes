// The hero of the hook and the payoff: a window on a winter night with an LED strip run round its frame (card space). The
// strip lights the frame, the wall and the glass; the big clock in the window is our graphic (WLED only drives the strip).
import { TAU } from '@engine/util';
import { glow, leds, matrix, type Fx, type RGB } from './leds';

type C = CanvasRenderingContext2D;

const X0 = -372, X1 = 372, Y0 = -196, Y1 = 268, RIM = 40;

/** 64 LED positions clockwise from the top left, along the middle of the frame */
const PTS: [number, number][] = (() => {
  const w = X1 - X0 - RIM, h = Y1 - Y0 - RIM, per = 2 * (w + h), x0 = X0 + RIM / 2, y0 = Y0 + RIM / 2;
  return Array.from({ length: 64 }, (_, i): [number, number] => {
    let s = (i / 64) * per;
    if (s < w) return [x0 + s, y0];
    if ((s -= w) < h) return [x0 + w, y0 + s];
    if ((s -= h) < w) return [x0 + w - s, y0 + h];
    return [x0, y0 + h - (s - w)];
  });
})();

// rooftops along the bottom of the glass: x, width, height, pitched roof
const ROOFS: [number, number, number, boolean][] = [[-332, 84, 40, true], [-248, 70, 66, false], [-178, 96, 34, true], [-82, 60, 52, false], [-22, 100, 30, true], [78, 66, 60, false], [144, 90, 38, true], [234, 98, 52, false]];

function night(c: C, t: number) {
  const gx = X0 + RIM, gy = Y0 + RIM, gw = X1 - X0 - 2 * RIM, gh = Y1 - Y0 - 2 * RIM, floor = gy + gh;
  const g = c.createLinearGradient(0, gy, 0, floor);
  g.addColorStop(0, '#0B0F2E'); g.addColorStop(1, '#2A1A4C');
  c.fillStyle = g; c.fillRect(gx, gy, gw, gh);
  for (let i = 0; i < 26; i++) {
    const x = gx + 20 + ((i * 251) % (gw - 40)), y = gy + 14 + ((i * 97) % 190);
    c.fillStyle = `rgba(255,246,224,${0.4 + 0.3 * Math.sin(t * 1.7 + i * 2.1)})`;
    c.fillRect(x, y, 4, 4);
  }
  c.fillStyle = '#F6E6B4'; c.beginPath(); c.arc(262, -110, 26, 0, TAU); c.fill();
  c.fillStyle = '#10153A'; c.beginPath(); c.arc(274, -118, 24, 0, TAU); c.fill();
  for (const [x, w, h, peak] of ROOFS) {
    c.fillStyle = '#0C0719';
    c.fillRect(x, floor - h, w, h);
    if (peak) { c.beginPath(); c.moveTo(x - 4, floor - h); c.lineTo(x + w / 2, floor - h - 26); c.lineTo(x + w + 4, floor - h); c.fill(); }
    c.strokeStyle = 'rgba(214,226,255,0.55)'; c.lineWidth = 4;
    c.beginPath();
    if (peak) { c.moveTo(x - 2, floor - h); c.lineTo(x + w / 2, floor - h - 26); c.lineTo(x + w + 2, floor - h); }
    else { c.moveTo(x, floor - h); c.lineTo(x + w, floor - h); }
    c.stroke();
    c.fillStyle = '#FFC86A';
    c.fillRect(x + 16, floor - h + 12, 12, 14);
    if (w > 80) c.fillRect(x + w - 30, floor - h + 12, 12, 14);
  }
}

export interface WindowOpts {
  fx: Fx;
  digits: string;
  col: (x: number, y: number) => RGB;
  kick?: number;
  /** drawn on the night sky, behind the clock */
  sky?: () => void;
}

export function windowScene(c: C, t: number, o: WindowOpts) {
  const lit = PTS.map(([x, y], i) => { const [col, on] = o.fx(i, PTS.length); return { x, y, s: 22, c: col, on }; });
  // the strip lights the wall around the window
  for (let i = 0; i < lit.length; i += 3) glow(c, lit[i]!.x, lit[i]!.y, 100, lit[i]!.c, 0.22 * lit[i]!.on);
  c.fillStyle = '#35264A'; c.beginPath(); c.roundRect(X0, Y0, X1 - X0, Y1 - Y0, 22); c.fill();
  c.strokeStyle = '#5E4879'; c.lineWidth = 4; c.stroke();
  c.save();
  c.beginPath(); c.roundRect(X0 + RIM, Y0 + RIM, X1 - X0 - 2 * RIM, Y1 - Y0 - 2 * RIM, 8); c.clip();
  night(c, t);
  o.sky?.();
  // and its light falls into the glass
  for (let i = 1; i < lit.length; i += 4) glow(c, lit[i]!.x, lit[i]!.y, 130, lit[i]!.c, 0.26 * lit[i]!.on);
  c.translate(0, 20); c.scale(o.kick ?? 1, o.kick ?? 1);
  matrix(c, o.digits, 0, 0, 25, o.col, () => 1, 0.04);
  c.restore();
  c.fillStyle = '#2A1D3F'; c.beginPath(); c.roundRect(X0 - 14, Y1 - 4, X1 - X0 + 28, 16, 6); c.fill();
  leds(c, lit, { spread: 2.2, gain: 0.95 });
}
