// The Rattle Short, look "the receipt of one call" (theme `thermal`): constants, fonts, small helpers shared by the rcp_* modules.
// Everything here is a pure function of its arguments (no state between frames).
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU, noise1, noise2, fbm2, keys, frameIdx, mulberry32, springStep, pulse, smoothstep, type Key } from '@engine/util';
import { rr, rgb, mix, lin, pr, ob, punch, win, lab, txt } from '@kit/_ui';

export { F, font, measure, clamp, ease, hash, lerp, TAU, noise1, noise2, fbm2, keys, frameIdx, mulberry32, springStep, pulse, smoothstep, rr, rgb, mix, lin, pr, ob, punch, win, lab, txt };
export type { Key };

// ---- the palette (theme thermal, palette.ts) and the colours of the print
export const INK = '#121314', INK2 = '#1C1E20', GRAPH = '#5A5D60', ASH = '#A3A5A2', BONE = '#F2EFE7';
export const RED = '#E5392B', EMBER = '#FF8A5B', BLOOD = '#A8261C', GREEN = '#1F8A6B';
export const PRINT = '#15161A';           // thermal black: never pure black
export const PRINT_LT = '#5C5E62';        // the grey of a line that has not developed yet
export const GREEN_LT = '#43C79D', RED_LT = '#FF6B5B';

// ---- type
export const MONO = F.mono(500), MONOM = F.mono(600), MONOB = F.mono(700), MONOL = F.mono(400);
export const HEAVY = F.archivo(112, 900);           // stamps, captions
export const HEAVYN = F.archivo(75, 900);           // narrow heavy: the big digit
export const BIGN = F.archivo(62, 900);

// ---- the paper (px; one px = one unit of the world, the paper's own plane is z = 0)
export const PAPER_W = 800;                         // the receipt is 800 px wide: the code lines of the README fit at 24 px
export const PAPER_CX = 482 - 540;                  // world x of the paper's centre (screen x 482: YouTube covers the right 14 %)
export const SLOT_Y = 1040;                         // screen y of the printer's slot at the base pose
export const WIN_H = 1280;                          // the part of the paper (px above the slot) the canvas holds
export const SCX = 482;                             // the content's centre on screen

export const NOW = (hex: string, a: number) => rgb(hex, a);

/** 0..1 progress of t through [a, b] with an easing */
export const prog = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
/** a bump that rises over `fi` from a and falls over `fo` ending at b */
export const bump = (t: number, a: number, b: number, fi = 0.12, fo = 0.2) => clamp((t - a) / fi) * clamp((b - t) / fo);
/** exponential decay after t0 (1 at t0) */
export const decay = (t: number, t0: number, hl = 0.1) => (t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl));
/** a damped cosine kick: 1 at t0, rings out */
export const ring = (t: number, t0: number, hl = 0.1, f = 22) => (t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl) * Math.cos((t - t0) * f));

/** straight quotes for mono text (the lyrics carry typographic ones) */
export const plain = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');
