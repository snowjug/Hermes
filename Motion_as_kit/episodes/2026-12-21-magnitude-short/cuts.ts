// The cuts between pages: an ink blot / colour flood (the new page is revealed through an organic mask whose rim is a band of ink or colour), a tear-off (the old page is ripped in two along a jagged
// line and the halves fly away over the new page, each with its own shadow), a push (the old page leaves to the left, the new one comes in from the right). Pure functions of time.
import { INK, CREAM, RED, ORANGE, YEL, FW, PANEL_H, clamp, ease, lerp, noise1, hash, TAU, type Ctx } from '@ep/look';
import { tearLine, polyPath, shadow, type Pt } from '@ep/art';
import type { Cut } from '@ep/tl';

const RIM: Record<string, string> = { ink: INK, yellow: YEL, orange: ORANGE, red: RED };

function reach(x: number, y: number) { return Math.max(Math.hypot(x, y), Math.hypot(FW - x, y), Math.hypot(x, PANEL_H - y), Math.hypot(FW - x, PANEL_H - y)); }

/** an ink blot growing from (cut.x, cut.y): the new page B shows inside, a rim of ink / colour runs along the edge */
function blot(c: Ctx, cut: Cut, u: number, A: HTMLCanvasElement, B: HTMLCanvasElement) {
  c.drawImage(A, 0, 0);
  const k = ease.inOutCubic(u), R = reach(cut.x, cut.y) * 1.14, r = k * R + 2;
  const n = 84, pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, w = 1 + 0.075 * noise1(Math.cos(a) * 2.2 + Math.sin(a) * 1.6 + cut.seed * 1.7, cut.seed) + 0.035 * Math.sin(a * 7 + cut.seed) + 0.02 * Math.sin(a * 13 + 2);
    pts.push([cut.x + Math.cos(a) * r * w, cut.y + Math.sin(a) * r * w]);
  }
  c.save();
  polyPath(c, pts); c.clip();
  c.drawImage(B, 0, 0);
  c.restore();
  const rimW = (cut.kind === 'flood' ? 78 : 30) * (1 - 0.65 * u), col = RIM[cut.rim ?? 'ink']!;
  c.save();
  polyPath(c, pts);
  c.lineJoin = 'round'; c.lineWidth = rimW; c.strokeStyle = col; c.globalAlpha = Math.min(1, 1.3 * (1 - u * u));
  c.stroke();
  c.lineWidth = rimW * 0.35; c.strokeStyle = 'rgba(243,236,220,0.55)'; c.globalAlpha *= 0.7; c.stroke();
  c.restore();
  // drops flung off the rim
  c.save(); c.fillStyle = col;
  for (let i = 0; i < 14; i++) {
    const a = hash(i, cut.seed, 1) * TAU, d = r * (1.04 + 0.16 * hash(i, cut.seed, 2) * k), s = (1 - u) * (3 + 8 * hash(i, cut.seed, 3));
    c.globalAlpha = 0.9 * (1 - u); c.beginPath(); c.arc(cut.x + Math.cos(a) * d, cut.y + Math.sin(a) * d, s, 0, TAU); c.fill();
  }
  c.restore();
}

/** the old page A is ripped along a jagged line; the halves fly off over the new page B */
function tear(c: Ctx, cut: Cut, u: number, A: HTMLCanvasElement, B: HTMLCanvasElement) {
  c.drawImage(B, 0, 0);
  const e = ease.inQuad(u);
  const y0 = 300 + hash(1, cut.seed) * 110, y1 = 600 + hash(2, cut.seed) * 160;
  const line = tearLine(-50, y0, FW + 50, y1, cut.seed, 16, 26);
  const top: Pt[] = [[-50, -60], [FW + 50, -60], ...[...line].reverse()];
  const bot: Pt[] = [...line, [FW + 50, PANEL_H + 60], [-50, PANEL_H + 60]];
  const piece = (pts: Pt[], dx: number, dy: number, rot: number, px: number, py: number) => {
    c.save();
    c.translate(px + dx, py + dy); c.rotate(rot); c.translate(-px, -py);
    shadow(c, (cc) => polyPath(cc, pts), 16 * (0.4 + e), 28 * (0.4 + e), 20, 0.5, 5);
    c.save(); polyPath(c, pts); c.clip(); c.drawImage(A, 0, 0); c.restore();
    // the torn edge: paper fibres, a pale ragged rim
    c.save(); c.strokeStyle = 'rgba(250,244,228,0.95)'; c.lineWidth = 6; c.lineJoin = 'round'; c.beginPath();
    line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
    c.strokeStyle = 'rgba(70,50,20,0.35)'; c.lineWidth = 1.6; c.stroke();
    c.restore();
    c.restore();
  };
  const sgn = hash(3, cut.seed) > 0.5 ? 1 : -1;
  piece(bot, sgn * e * FW * 0.5, e * PANEL_H * 1.0, sgn * e * 0.55, FW / 2, PANEL_H);
  piece(top, -sgn * e * FW * 0.55, -e * PANEL_H * 1.05, -sgn * e * 0.5, FW / 2, 0);
}

/** the pages are pushed to the left: A leaves, B arrives from the right, a shadow runs along the seam */
function slide(c: Ctx, cut: Cut, u: number, A: HTMLCanvasElement, B: HTMLCanvasElement) {
  const e = ease.inOutCubic(u), ax = -e * FW * 1.04, bx = (1 - e) * FW * 1.0;
  c.save(); c.translate(ax, 0); c.rotate(-e * 0.025); c.drawImage(A, 0, 0); c.restore();
  const g = c.createLinearGradient(bx - 90, 0, bx, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
  c.fillStyle = g; c.fillRect(bx - 90, 0, 90, PANEL_H);
  c.save(); c.translate(bx, (1 - e) * 26); c.rotate((1 - e) * 0.03);
  c.drawImage(B, 0, 0);
  c.restore();
}

/** draw the cut at progress u (0..1) from the two page layers */
export function composite(c: Ctx, cut: Cut, u: number, A: HTMLCanvasElement, B: HTMLCanvasElement) {
  c.save();
  c.beginPath(); c.rect(0, 0, FW, PANEL_H); c.clip();
  if (cut.kind === 'tear') tear(c, cut, u, A, B);
  else if (cut.kind === 'slide') slide(c, cut, u, A, B);
  else blot(c, cut, u, A, B);
  c.restore();
}

export { CREAM, lerp, clamp };
