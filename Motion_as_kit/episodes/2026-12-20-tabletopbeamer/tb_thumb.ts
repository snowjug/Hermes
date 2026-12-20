// TableTop Beamer thumbnails: poses for the two still plates (scenes/thumb.ts, scenes/thumb2.ts), the grade, and the headline overlays.
import type { PostOverrides } from '@engine/scene';
import { measure } from '@engine/type';
import { mulberry32 } from '@engine/util';
import { lightText, chip, BONE, EMBER, MINT, ASH, DISPW, MONOB, lab, rgb } from '@ep/tb_ui';

type V3 = [number, number, number];
export interface Pose { p: V3; l: V3; f: number }

/** A: low and close, the burning room on the right third, dark air above it for the headline */
export const POSE_A: Pose = { p: [-3, 7.5, 5], l: [-0.7, 0.5, -8.8], f: 42 };
/** B: the mat from the front and above, the far edge in the dark so the headline sits on black */
export const POSE_B: Pose = { p: [-4, 16, 24], l: [0, 0, 0], f: 44 };

export function thumbPost(): PostOverrides {
  return { bloom: 0.9, bloomThreshold: 0.8, bloomKnee: 0.6, bloomRadius: 0.85, halation: 0.35, vignette: 0.4, grain: 0.03, ca: 0.6, exposure: 1.06, zoom: 1, fade: 0 };
}

type C = CanvasRenderingContext2D;

/** a dark fade from the left edge (the headline's backing) */
function scrim(c: C, x1: number, y0: number, y1: number, a: number) {
  const g = c.createLinearGradient(0, 0, x1, 0); g.addColorStop(0, `rgba(3,4,7,${a})`); g.addColorStop(1, 'rgba(3,4,7,0)');
  c.fillStyle = g; c.fillRect(0, y0, x1, y1 - y0);
}

/** the wordmark, stacked at the bottom left: TABLETOP in bone, BEAMER in ember, and a FREE pill beside it */
function brand(c: C, x: number, y: number) {
  lightText(c, 'TABLETOP', x, y, 112, DISPW, { sp: -1, glow: 18 });
  lightText(c, 'BEAMER', x, y + 112, 112, DISPW, { sp: -1, col: EMBER, halo: 'rgba(255,107,31,0.9)', glow: 18 });
  chip(c, 'FREE', x + measure('BEAMER', DISPW, 112, -1) + 190, y + 70, { size: 60, line: EMBER, col: '#1a0f04', fill: EMBER });
}

/** the tell: the projector's own beam falls from the top right corner onto the fire (a soft cone of warm light with a few dust specks) */
function beamCone(c: C) {
  c.save(); c.globalCompositeOperation = 'lighter';
  c.filter = 'blur(7px)';
  const g = c.createLinearGradient(1900, -20, 1400, 700);
  g.addColorStop(0, 'rgba(255,238,200,0.36)'); g.addColorStop(0.5, 'rgba(255,226,172,0.22)'); g.addColorStop(1, 'rgba(255,214,150,0.09)');
  c.fillStyle = g; c.beginPath(); c.moveTo(1900, -20); c.lineTo(1085, 640); c.lineTo(1800, 640); c.closePath(); c.fill();
  const g2 = c.createLinearGradient(1900, -20, 1500, 640);
  g2.addColorStop(0, 'rgba(255,244,214,0.28)'); g2.addColorStop(1, 'rgba(255,230,180,0)');
  c.fillStyle = g2; c.beginPath(); c.moveTo(1900, -20); c.lineTo(1330, 560); c.lineTo(1760, 560); c.closePath(); c.fill();
  c.filter = 'none';
  const rnd = mulberry32(7);
  for (let i = 0; i < 28; i++) {
    const u = 0.12 + 0.86 * rnd(), v = rnd(), y = -20 + 660 * u, xl = 1900 - 815 * u, xr = 1900 - 100 * u, x = xl + (xr - xl) * v;
    c.fillStyle = `rgba(255,240,210,${(0.35 + 0.4 * rnd()).toFixed(2)})`; c.beginPath(); c.arc(x, y, 1.6 + 2.2 * rnd(), 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

export function thumbA(c: C) {
  c.save();
  scrim(c, 1450, 0, 1080, 0.55);
  beamCone(c);
  lightText(c, 'THIS FIRE', 76, 262, 208, DISPW, { sp: -3, glow: 30 });
  lightText(c, "ISN'T REAL", 76, 478, 208, DISPW, { sp: -3, col: EMBER, halo: 'rgba(255,107,31,0.95)', glow: 36 });
  brand(c, 80, 836);
  c.restore();
}

export function thumbB(c: C) {
  c.save();
  scrim(c, 1500, 0, 1080, 0.6);
  const size = Math.min(232, (1920 - 76 - 140) / (measure('FOG OF WAR', DISPW, 100, -3) / 100));
  lightText(c, 'FOG OF WAR', 76, 262, size, DISPW, { sp: -3, glow: 34, halo: 'rgba(139,92,255,0.95)' });
  lab(c, 'ON A REAL TABLE', 84, 262 + size * 0.36, 46, MONOB, EMBER, { sp: 6 });
  brand(c, 80, 880);
  c.restore();
}
