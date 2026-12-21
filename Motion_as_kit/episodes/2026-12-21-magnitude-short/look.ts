// The Magnitude Short, look "broadsheet" (theme `broadsheet`): a bold newspaper EXTRA. Constants, fonts and small helpers shared by the plate modules.
// Everything here is a pure function of its arguments (no state between frames). Fonts only from app/public/fonts: Archivo (heavy), Cormorant, Plex Mono.
import { F, font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, TAU, noise1, noise2, fbm2, keys, mulberry32, springStep, pulse, smoothstep, type Key } from '@engine/util';
import { rr, rgb, mix, pr, ob, punch, win } from '@kit/_ui';

export { F, font, measure, clamp, ease, hash, lerp, TAU, noise1, noise2, fbm2, keys, mulberry32, springStep, pulse, smoothstep, rr, rgb, mix, pr, ob, punch, win };
export type { Key };

// ---- the palette of theme broadsheet (palette.ts) plus the blue of a ballpoint for the grid
export const INK = '#141311', INK2 = '#1F1D1A', GRAPH = '#4A463F', ASH = '#8C8578', CREAM = '#F3ECDC', RED = '#E1352B', BLOOD = '#A8231B', ORANGE = '#FF8A1F', YEL = '#FFE14A';
export const CREAM2 = '#E4DBC4', CREAM3 = '#D3C8AC';    // paper in shade (folds, shadows on paper)
export const BLUE = '#2B4C9E', BLUE_LT = '#6F88C4';
export const NEWSPAPER = 'THE DAILY TOKEN';

// ---- type
export const HEAD = F.archivo(62, 900);                  // headlines: narrow and black, the tabloid face
export const HEAD2 = F.archivo(75, 900);
export const WIDE = F.archivo(125, 900);                 // the wide black face for stamps and hero numbers
export const MID = F.archivo(100, 800);
export const SERIF = F.serif(600);                       // masthead and decks
export const SERIFI = F.serif(600, true);
export const MONO = F.mono(500), MONOM = F.mono(600), MONOB = F.mono(700);

// ---- the frame (px). Everything important sits inside x 52..912, y 130..1480 (YouTube covers the right 14 % and the bottom 22 %)
export const FW = 1080, FH = 1920;
export const SCX = 482;                                  // the content's centre
export const PX0 = 52, PX1 = 900;                        // the content box of a page (the brief: important things inside x 40..900)
export const PANEL_H = 1190;                             // the top panel (pages) ends here; the caption slab starts
export const CAP_Y = 1456;                               // the captions' baseline
export const CAP_SIZE = 108, CAP_MAXW = 835;

/** the frame-grid time: every sub-frame of an output frame shows the same state (counters and typed letters never ghost) */
export const snap30 = (t: number) => Math.round(t * 30) / 30;
/** the 0..1 progress of t through [a, b] with an easing */
export const prog = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / Math.max(1e-6, b - a)));
/** a bump that rises over `fi` from a and falls over `fo` ending at b */
export const bump = (t: number, a: number, b: number, fi = 0.12, fo = 0.2) => clamp((t - a) / fi) * clamp((b - t) / fo);
/** exponential decay after t0 (1 at t0) */
export const decay = (t: number, t0: number, hl = 0.1) => (t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl));
/** a damped cosine kick: 1 at t0, rings out */
export const ringK = (t: number, t0: number, hl = 0.1, f = 22) => (t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl) * Math.cos((t - t0) * f));
export const plain = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');

export type Ctx = CanvasRenderingContext2D;

/** the two inks of a page: `light` = black ink on cream paper, `dark` = cream ink on black paper */
export interface Scheme { paper: string; ink: string; soft: string; rule: string; dark: boolean }
export const LIGHT: Scheme = { paper: CREAM, ink: INK, soft: GRAPH, rule: INK, dark: false };
export const DARK: Scheme = { paper: INK, ink: CREAM, soft: ASH, rule: CREAM, dark: true };
