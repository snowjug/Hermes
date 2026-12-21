// Shared parts of the pages: the environment a page is drawn in, the colour schemes, the folio line, the tag strip (ILLUSTRATION / DATA tags) and the impact shake.
import { INK, CREAM, GRAPH, ASH, RED, ORANGE, YEL, MONOM, MONOB, PX0, PX1, PANEL_H, FW, SCX, clamp, decay, hash, noise1, type Ctx, type Scheme, LIGHT, DARK } from '@ep/look';
import { ink, hrule, capH, paperTex, halftoneTile } from '@ep/art';
import type { Times, SceneRef } from '@ep/tl';

export interface Env { tm: Times; t: number; S: Scheme; ref: SceneRef; /** the instant the cut that brought this page in began (-1e9: it was there from the start) */ tIn: number }

export const RED_S: Scheme = { paper: RED, ink: CREAM, soft: '#F6C9C2', rule: CREAM, dark: true };
export const ORANGE_S: Scheme = { paper: ORANGE, ink: INK, soft: '#5A2E08', rule: INK, dark: false };
export function schemeOf(id: string): Scheme { return id === 'dark' ? DARK : id === 'red' ? RED_S : id === 'orange' ? ORANGE_S : LIGHT; }

/** the page's paper, slightly over-drawn so a shake never shows an edge */
export function paper(c: Ctx, S: Scheme, seed = 1, h = PANEL_H, crease = false) {
  c.drawImage(paperTex(FW, PANEL_H, S.paper, seed, S.dark), -12, -12, FW + 24, h + 24);
  // halftone dots darken the corners like a printed page (baked once per ink)
  const ht = halftoneTile(`vig|${S.dark ? 'd' : 'l'}`, FW, PANEL_H, 15, (x, y) => {
    const dx = (x - FW / 2) / (FW * 0.62), dy = (y - PANEL_H * 0.5) / (PANEL_H * 0.62), d = Math.hypot(dx, dy);
    return clamp((d - 0.7) * 1.9, 0, 1);
  }, S.dark ? CREAM : INK, 0.5);
  c.save(); c.globalAlpha = S.dark ? 0.13 : 0.11; c.drawImage(ht, -12, -12, FW + 24, h + 24); c.restore();
  if (crease) {
    // the fold of a newspaper: a soft shade either side of x = 540 and a pale hairline on it
    const g = c.createLinearGradient(512, 0, 568, 0);
    g.addColorStop(0, 'rgba(40,28,10,0)'); g.addColorStop(0.5, S.dark ? 'rgba(255,248,230,0.06)' : 'rgba(40,28,10,0.075)'); g.addColorStop(1, 'rgba(40,28,10,0)');
    c.fillStyle = g; c.fillRect(512, 0, 56, h);
    c.fillStyle = S.dark ? 'rgba(255,248,230,0.10)' : 'rgba(255,252,240,0.5)'; c.fillRect(539.5, 0, 1.2, h);
  }
}

/** the shake of the whole page after the impacts at `hits` (decaying noise, px) */
export function shake(t: number, hits: number[], amp = 9): [number, number] {
  let sx = 0, sy = 0;
  for (const h of hits) {
    const d = t - h;
    if (d < 0 || d > 0.5) continue;
    const a = amp * decay(t, h, 0.07);
    sx += a * noise1(t * 62, h * 7 + 1); sy += a * noise1(t * 57, h * 5 + 2);
  }
  return [sx, sy];
}

/** the folio line at the top of a page: a left and a right label in mono caps and a hairline under them; `part` draws only the hairline or only the labels (a page that stamps over the line draws the labels last) */
export function folio(c: Ctx, S: Scheme, left: string, right: string, y = 150, part: 'all' | 'line' | 'text' = 'all') {
  if (part !== 'line') {
    ink(c, left, PX0, y, 28, MONOM, S.ink, { track: 1.2, a: 0.9 });
    ink(c, right, PX1, y, 28, MONOM, S.soft, { track: 1.2, align: 'right', a: 0.95 });
  }
  if (part !== 'text') hrule(c, PX0, PX1, y + 16, 2, S.rule);
}

/** a tag at the bottom of a page: a small red square, then the label (>= 28 px, 90 % opacity), e.g. "ILLUSTRATION: OUR GRID" or "DATA: GitHub, 21 Dec 2026" */
export function tagLine(c: Ctx, S: Scheme, s: string, y: number, x = PX0, col?: string) {
  c.save();
  c.fillStyle = RED; c.fillRect(x, y - 20, 16, 16);
  ink(c, s, x + 28, y - 3, 28, MONOB, col ?? S.ink, { track: 0.8, a: 0.92 });
  c.restore();
}

/** a halftone shade along the lower edge and the corners of a page (pre-baked dots), for the printed look */
export { capH, hash, clamp, YEL, GRAPH, ASH };
