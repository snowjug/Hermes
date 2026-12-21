// The SolidCraft Short, look "stencil" (theme `stencil`): industrial work-order graphics. Constants, fonts and small helpers shared by the plate modules.
// Everything here is a pure function of its arguments (no state between frames). Fonts only from app/public/fonts: Archivo (heavy, narrow), Plex Mono.
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU, noise1, noise2, mulberry32, springStep, pulse, smoothstep, keys, type Key } from '@engine/util';
import { rr, rgb, mix, pr, ob, punch, win } from '@kit/_ui';

export { F, font, measure, clamp, ease, hash, lerp, TAU, noise1, noise2, mulberry32, springStep, pulse, smoothstep, keys, rr, rgb, mix, pr, ob, punch, win };
export type { Key };
export type Ctx = CanvasRenderingContext2D;

// ---- the palette of theme `stencil` (palette.ts) plus the tones of the PETG-teal part
export const INK = '#0E0E0C', INK2 = '#1A1A17', GRAPH = '#44443F', ASH = '#9B9A92', BONE = '#F4F1E6', YEL = '#FFD21F', EMBER = '#FFE98A', RED = '#E5322D', TEAL = '#19B3B8';
export const YEL_D = '#E0B300', YEL_DD = '#B58E00';   // hazard yellow in shade (grid lines, the dark stripe of a plate)
export const BONE_D = '#D9D4C2', BONE_DD = '#BDB7A2';
export const TEAL_L = '#6FE3E6', TEAL_D = '#0F7C82', TEAL_DD = '#0A5559';

// ---- type
export const HEAVY = F.archivo(75, 900);               // the stencil face: headlines, labels, captions
export const HEAVYN = F.archivo(62, 900);              // narrowest heavy: step numerals, counters
export const HEAVYW = F.archivo(100, 900);             // wider heavy: plates
export const MONO = F.mono(500), MONOM = F.mono(600), MONOB = F.mono(700);

// ---- the frame (px). Everything important sits inside x 40..900, y 120..1480 (YouTube covers the right 14 % and the bottom 22 %)
export const FW = 1080, FH = 1920;
export const SCX = 482;                                // the content's centre
export const PX0 = 52, PX1 = 900;                      // the content box of a panel
export const PANEL_H = 1160;                           // the top panel ends here (its last 34 px are the hazard-stripe divider); the caption slab starts
export const STRIPE_H = 34;
export const CAP_Y = 1418;                             // the captions' baseline (the pills end at y 1441: clear of the conservative bottom zone of the Shorts UI, y >= 1440)
export const CAP_SIZE = 104, CAP_MAXW = 835;
export const TAG_Y = 128;                              // the ILLUSTRATION strip (y 128..172)

/** the frame-grid time: every sub-frame of an output frame shows the same state (counters and typed letters never ghost) */
export const snap30 = (t: number) => Math.round(t * 30) / 30;
/** a bump that rises over `fi` from a and falls over `fo` ending at b */
export const bump = (t: number, a: number, b: number, fi = 0.12, fo = 0.2) => clamp((t - a) / fi) * clamp((b - t) / fo);
/** the 0..1 progress of t through [a, b] with an easing */
export const prog = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / Math.max(1e-6, b - a)));
/** exponential decay after t0 (1 at t0) */
export const decay = (t: number, t0: number, hl = 0.1) => (t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl));
/** a damped cosine kick: 1 at t0, rings out */
export const ringK = (t: number, t0: number, hl = 0.1, f = 22) => (t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl) * Math.cos((t - t0) * f));
export const plain = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');

/** a panel colour scheme: the background, the grid, the type colour, the accent and the spot colour of the offset shadow */
export interface Scheme { id: 'ink' | 'yellow' | 'bone' | 'steel'; bg: string; grid: string; gridMaj: string; ink: string; soft: string; acc: string; spot: string; dark: boolean }
export const SCHEMES: Record<Scheme['id'], Scheme> = {
  ink: { id: 'ink', bg: INK, grid: '#262622', gridMaj: '#3B3B35', ink: BONE, soft: ASH, acc: YEL, spot: YEL, dark: true },
  yellow: { id: 'yellow', bg: YEL, grid: YEL_D, gridMaj: YEL_DD, ink: INK, soft: GRAPH, acc: INK, spot: INK, dark: false },
  bone: { id: 'bone', bg: BONE, grid: BONE_D, gridMaj: BONE_DD, ink: INK, soft: GRAPH, acc: RED, spot: INK, dark: false },
  steel: { id: 'steel', bg: '#333D49', grid: '#424E5C', gridMaj: '#5A6B7E', ink: BONE, soft: '#B4C0CF', acc: YEL, spot: INK, dark: true },   // a cool slate, luma 59 (ink 14, yellow 203, bone 241): the old olive grey turned the teal part to mud
};
