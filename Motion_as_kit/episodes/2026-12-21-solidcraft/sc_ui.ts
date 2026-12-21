// SolidCraft video: the 2D overlay toolkit (screen space, 1920x1080). Label-tape captions (a label printer's black tape with raised white letters), the timeline strip with its nine step
// glyphs, the Parameters card, the repo proof card, dimension lines, the catch tags. Every recreated UI is the channel's own ILLUSTRATION, never the project's footage.
import { F, measure } from '@engine/type';
import { HEX } from '@engine/palette';
import { clamp, ease, lerp, TAU } from '@engine/util';
import { rr, lab, rgb } from '@kit/_ui';
import { drawCaps, makeChunks, type CapChunk } from '@kit/_caps';

type C = CanvasRenderingContext2D;
export const INK = HEX.ink, INK2 = HEX.ink2, GRAPH = HEX.graphite, ASH = HEX.ash, BONE = HEX.bone, TEAL = HEX.signal, AQUA = HEX.ember, DEEP = HEX.blood, HOT = HEX.acid;
export const DISP = F.archivo(100, 800), DISPW = F.archivo(125, 900), DISPN = F.archivo(75, 700), DISPM = F.archivo(100, 500), MONO = F.mono(500), MONOB = F.mono(600), MONOX = F.mono(700);
export const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const pr = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
export const pop = (t: number, t0: number, d = 0.35, ov = 1.9, s0 = 0) => (t < t0 ? 0 : s0 + (1 - s0) * ease.outBack(clamp((t - t0) / d), ov));
export const win = (t: number, a: number, b: number, fi = 0.2, fo = 0.25) => clamp((t - a) / fi) * clamp((b - t) / fo);

// ------------------------------------------------------------------ the tag that says what the picture is
export const ILL_TEXT = "ILLUSTRATION . RECREATED FROM THE PROJECT'S DEMO";
export function illustrationTag(c: C, a = 1, text = ILL_TEXT, x = 56, y = 58, right = false) {
  if (a <= 0.01) return;
  c.save(); c.globalAlpha *= a;
  const size = 26, sp = 1.5, w = measure(text, MONOB, size, sp) + 40;
  if (right) x -= w;
  rr(c, x, y - 28, w, 48, 8); c.fillStyle = 'rgba(6,7,9,0.78)'; c.fill(); c.lineWidth = 1.8; c.strokeStyle = rgb(HOT, 0.9); c.stroke();
  lab(c, text, x + 20, y + 7, size, MONOB, rgb(HOT, 0.97), { sp });
  c.restore();
}
/** embossed tape text printed in left to right behind a mask (k 0..1): the same reveal for every tape label */
export function tapeText(c: C, s: string, x: number, y: number, size: number, k: number, o: { sp?: number; align?: CanvasTextAlign; col?: string; fam?: string } = {}) {
  if (k <= 0.01) return;
  const sp = o.sp ?? 3, fam = o.fam ?? DISPW, w = measure(s, fam, size, sp), x0 = o.align === 'center' ? x - w / 2 : x, kk = sm(0, 1, k);
  c.save(); c.beginPath(); c.rect(x0 - 10, y - size * 1.1, (w + 20) * kk, size * 1.5); c.clip();
  embossed(c, s, x, y + (1 - kk) * size * 0.1, size, fam, o.col ?? BONE, { sp, align: o.align });
  c.restore();
}

// ------------------------------------------------------------------ label tape
/** a strip of black label tape centred at (cx, cy), diagonal-cut ends, a faint top sheen and ridges */
export function tape(c: C, cx: number, cy: number, w: number, h: number, o: { rot?: number; a?: number; col?: string; k?: number } = {}) {
  c.save(); c.translate(cx, cy); if (o.rot) c.rotate(o.rot); c.globalAlpha *= o.a ?? 1;
  const k = o.k ?? 1, hw = (w / 2) * k, hh = h / 2, cut = Math.min(14, h * 0.2);
  c.beginPath(); c.moveTo(-hw + cut, -hh); c.lineTo(hw, -hh); c.lineTo(hw - cut, hh); c.lineTo(-hw, hh); c.closePath();
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.save(); c.translate(0, 5); c.fill(); c.restore();
  c.fillStyle = o.col ?? '#0B0C0F'; c.fill();
  c.save(); c.clip();
  const g = c.createLinearGradient(0, -hh, 0, hh); g.addColorStop(0, 'rgba(255,255,255,0.13)'); g.addColorStop(0.22, 'rgba(255,255,255,0.03)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(-hw, -hh, 2 * hw, h);
  c.strokeStyle = 'rgba(255,255,255,0.045)'; c.lineWidth = 1;
  for (let y = -hh + 7; y < hh; y += 7) { c.beginPath(); c.moveTo(-hw, y); c.lineTo(hw, y); c.stroke(); }
  c.restore();
  c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,0.1)'; c.beginPath(); c.moveTo(-hw + cut, -hh + 0.75); c.lineTo(hw, -hh + 0.75); c.stroke();
  c.restore();
}
/** embossed text: the raised white letters of a label printer (a dark offset below, a light edge above) */
export function embossed(c: C, s: string, x: number, y: number, size: number, fam: string, col: string, o: { sp?: number; align?: CanvasTextAlign; a?: number } = {}) {
  const sp = o.sp ?? size * 0.06, al = o.align ?? 'left';
  c.save(); c.globalAlpha *= o.a ?? 1;
  lab(c, s, x + 1.6, y + 2.2, size, fam, 'rgba(0,0,0,0.85)', { sp, align: al });
  lab(c, s, x - 0.6, y - 0.8, size, fam, 'rgba(255,255,255,0.28)', { sp, align: al });
  lab(c, s, x, y, size, fam, col, { sp, align: al });
  c.restore();
}
/** words per caption chunk for each script line (= script.json lines[].plan, which also cuts the SRT): chunks end on phrase edges, not at a word count */
const CAP_PLAN: number[][] = [[3, 3, 3, 3, 3], [4, 1, 2, 2, 4], [3, 3, 4, 2, 3], [4, 3, 2, 3, 2, 3, 3], [3, 4, 3, 2, 2, 3], [3, 3, 3, 2, 3], [2, 2, 3, 1], [2, 3, 3, 2, 3], [4, 2, 3, 3, 3, 3], [2, 3, 3, 3, 2], [2, 4, 2, 2], [3, 4, 4, 2, 4], [3, 2, 3], [3, 3, 3, 2, 2, 3, 2, 2]];
/** the caption chunks of the video (two to four words, tape-printed); a chunk that was cut short by the next one is kept a little longer (one frame less of empty slot between two plates, and no overlap of their letters) */
export function makeTapeChunks(lines: Parameters<typeof makeChunks>[0], end: number): CapChunk[] {
  const ch = makeChunks(lines, end, { fam: DISPW, size: 54, maxW: 1500, maxWords: 4, tracking: 1.5, upper: true, gap: 26, plan: CAP_PLAN });
  ch.forEach((c, i) => { const n = ch[i + 1]; if (n && Math.abs(c.end - (n.start - 0.07)) < 1e-6) c.end = n.start - 0.035; });
  return ch;
}
/** draw the active caption chunk on a strip of tape; the tape prints in from its left end (anchored) and the letters appear as its edge passes, the word being said is lit */
export function drawTapeCaps(c: C, chunks: CapChunk[], t: number, cx = 960, y = 968) {
  let edge = { x0: 0, x1: 1e5 };
  drawCaps(c, chunks, t, {
    cx, y, rise: 12,
    before: (ctx, box, ch) => {
      const k = ease.outCubic(clamp((t - ch.start + 0.06) / 0.2)), left = box.x - 35, w = box.w + 70, kk = 0.15 + 0.85 * k;
      tape(ctx, left + (w * kk) / 2, box.y - box.size * 0.36, w * kk, box.size * 1.5, { a: box.a * 0.94 });
      edge = { x0: left, x1: left + w * kk };
    },
    word: (ctx, d) => {
      const col = d.state === 'on' ? AQUA : d.state === 'past' ? BONE : rgb(ASH, 0.6);
      ctx.save(); ctx.globalAlpha *= d.a;
      ctx.beginPath(); ctx.rect(edge.x0, -200, edge.x1 - edge.x0, 4000); ctx.clip();
      embossed(ctx, d.s, d.x, d.y, d.size, DISPW, col, { sp: 1.5 });
      if (d.state === 'on') { ctx.fillStyle = rgb(TEAL, 0.95); ctx.fillRect(d.x, d.y + d.size * 0.14, d.w * clamp(d.k * 1.4), 4); }
      ctx.restore();
    },
  });
}

// ------------------------------------------------------------------ chips, plates, leaders
export function plate(c: C, x: number, y: number, w: number, h: number, o: { r?: number; fill?: string; line?: string; lw?: number; a?: number } = {}) {
  c.save(); c.globalAlpha *= o.a ?? 1;
  rr(c, x, y, w, h, o.r ?? 10); c.fillStyle = o.fill ?? 'rgba(10,12,16,0.78)'; c.fill();
  if (o.line) { c.strokeStyle = o.line; c.lineWidth = o.lw ?? 1.6; c.stroke(); }
  c.restore();
}
/** a pill chip centred at (cx, cy); returns its width */
export function chip(c: C, s: string, cx: number, cy: number, o: { size?: number; col?: string; fill?: string; line?: string; a?: number; k?: number; fam?: string; sp?: number } = {}) {
  const size = o.size ?? 26, fam = o.fam ?? MONOB, sp = o.sp ?? size * 0.1, k = o.k ?? 1, tw = measure(s, fam, size, sp), w = tw + size * 1.6, h = size * 1.9;
  c.save(); c.translate(cx, cy); c.scale(k, k); c.globalAlpha *= o.a ?? 1;
  rr(c, -w / 2, -h / 2, w, h, h / 2); c.fillStyle = o.fill ?? 'rgba(10,12,16,0.82)'; c.fill();
  if (o.line) { c.strokeStyle = o.line; c.lineWidth = 2; c.stroke(); }
  lab(c, s, 0, size * 0.34, size, fam, o.col ?? BONE, { align: 'center', sp });
  c.restore();
  return w * k;
}
/** a row of pill chips centred on (cx, cy) with an even gap, laid out from the full chip widths; each chip pops with its own k */
export function chipRow(c: C, items: { s: string; k: number }[], cx: number, cy: number, o: { size?: number; gap?: number; fill?: string; line?: string; col?: string } = {}) {
  const size = o.size ?? 26, gap = o.gap ?? 14, sp = size * 0.1;
  const ws = items.map((it) => measure(it.s, MONOB, size, sp) + size * 1.6);
  let x = cx - (ws.reduce((a, b) => a + b, 0) + gap * (items.length - 1)) / 2;
  items.forEach((it, i) => { if (it.k > 0.01) chip(c, it.s, x + ws[i]! / 2, cy, { size, k: it.k, fill: o.fill, line: o.line, col: o.col }); x += ws[i]! + gap; });
}

/** a dimension line between two screen points with end ticks and a value box in the middle; k = 0..1 draws it */
export function dimLine(c: C, a: [number, number], b: [number, number], label: string, o: { k?: number; col?: string; size?: number; off?: [number, number]; a?: number } = {}) {
  const k = o.k ?? 1; if (k <= 0.01) return;
  const col = o.col ?? HOT, size = o.size ?? 30;
  c.save(); c.globalAlpha *= o.a ?? 1;
  const bx = lerp(a[0], b[0], k), by = lerp(a[1], b[1], k);
  c.strokeStyle = col; c.lineWidth = 2.6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(bx, by); c.stroke();
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(ang), ny = Math.cos(ang);
  for (const [px, py, vis] of [[a[0], a[1], 1], [bx, by, k]] as [number, number, number][]) {
    if (vis < 0.5) continue;
    c.beginPath(); c.moveTo(px - nx * 12, py - ny * 12); c.lineTo(px + nx * 12, py + ny * 12); c.stroke();
  }
  if (k > 0.55 && label) {
    const mx = (a[0] + bx) / 2 + (o.off?.[0] ?? 0), my = (a[1] + by) / 2 + (o.off?.[1] ?? 0), tw = measure(label, MONOX, size, 1.5) + 28;
    c.globalAlpha *= clamp((k - 0.55) * 4);
    rr(c, mx - tw / 2, my - size * 0.95, tw, size * 1.9, 8); c.fillStyle = 'rgba(8,9,12,0.9)'; c.fill(); c.lineWidth = 2; c.strokeStyle = col; c.stroke();
    lab(c, label, mx, my + size * 0.34, size, MONOX, col, { align: 'center', sp: 1.5 });
  }
  c.restore();
}

// ------------------------------------------------------------------ the nine step glyphs and the timeline strip
export interface Step { id: string; label: string; glyph: (c: C, x: number, y: number, s: number, col: string) => void }
const gSketch = (c: C, x: number, y: number, s: number, col: string) => {
  c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2.4 * s; c.setLineDash([5 * s, 4 * s]);
  c.strokeRect(x - 15 * s, y - 10 * s, 30 * s, 20 * s); c.setLineDash([]);
  for (const [dx, dy] of [[-15, -10], [15, -10], [15, 10], [-15, 10]]) { c.beginPath(); c.arc(x + dx * s, y + dy * s, 2.8 * s, 0, TAU); c.fill(); }
  c.restore();
};
const isoBox = (c: C, x: number, y: number, s: number, col: string, fillTop = false) => {
  c.save(); c.strokeStyle = col; c.lineWidth = 2.4 * s; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x, y - 14 * s); c.lineTo(x + 16 * s, y - 6 * s); c.lineTo(x + 16 * s, y + 10 * s); c.lineTo(x, y + 18 * s); c.lineTo(x - 16 * s, y + 10 * s); c.lineTo(x - 16 * s, y - 6 * s); c.closePath(); c.stroke();
  c.beginPath(); c.moveTo(x - 16 * s, y - 6 * s); c.lineTo(x, y + 2 * s); c.lineTo(x + 16 * s, y - 6 * s); c.moveTo(x, y + 2 * s); c.lineTo(x, y + 18 * s); c.stroke();
  if (fillTop) { c.fillStyle = col; c.globalAlpha *= 0.25; c.beginPath(); c.moveTo(x, y - 14 * s); c.lineTo(x + 16 * s, y - 6 * s); c.lineTo(x, y + 2 * s); c.lineTo(x - 16 * s, y - 6 * s); c.closePath(); c.fill(); }
  c.restore();
};
const gExtrude = (c: C, x: number, y: number, s: number, col: string) => isoBox(c, x, y, s, col, true);
const gFillet = (c: C, x: number, y: number, s: number, col: string) => {
  c.save(); c.strokeStyle = col; c.lineWidth = 2.6 * s; c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - 15 * s, y + 13 * s); c.lineTo(x - 15 * s, y - 13 * s); c.lineTo(x + 2 * s, y - 13 * s); c.arcTo(x + 15 * s, y - 13 * s, x + 15 * s, y, 13 * s); c.lineTo(x + 15 * s, y + 13 * s); c.closePath(); c.stroke();
  c.restore();
};
const gShell = (c: C, x: number, y: number, s: number, col: string) => {
  c.save(); c.strokeStyle = col; c.lineWidth = 2.4 * s; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - 16 * s, y - 6 * s); c.lineTo(x - 16 * s, y + 10 * s); c.lineTo(x, y + 18 * s); c.lineTo(x + 16 * s, y + 10 * s); c.lineTo(x + 16 * s, y - 6 * s); c.stroke();
  c.beginPath(); c.moveTo(x - 16 * s, y - 6 * s); c.lineTo(x, y - 14 * s); c.lineTo(x + 16 * s, y - 6 * s); c.lineTo(x, y + 2 * s); c.closePath(); c.stroke();
  c.beginPath(); c.moveTo(x - 9 * s, y - 5 * s); c.lineTo(x, y - 1 * s); c.lineTo(x + 9 * s, y - 5 * s); c.stroke();
  c.restore();
};
const gStandoff = (c: C, x: number, y: number, s: number, col: string) => {
  c.save(); c.strokeStyle = col; c.lineWidth = 2.4 * s;
  c.beginPath(); c.ellipse(x, y - 9 * s, 9 * s, 4.5 * s, 0, 0, TAU); c.stroke();
  c.beginPath(); c.ellipse(x, y - 9 * s, 3.6 * s, 1.8 * s, 0, 0, TAU); c.stroke();
  c.beginPath(); c.moveTo(x - 9 * s, y - 9 * s); c.lineTo(x - 9 * s, y + 9 * s); c.moveTo(x + 9 * s, y - 9 * s); c.lineTo(x + 9 * s, y + 9 * s); c.stroke();
  c.beginPath(); c.ellipse(x, y + 9 * s, 9 * s, 4.5 * s, 0, 0, Math.PI); c.stroke();
  c.restore();
};
const gPattern = (c: C, x: number, y: number, s: number, col: string) => {
  c.save(); c.fillStyle = col;
  for (const dx of [-9, 9]) for (const dy of [-9, 9]) { c.beginPath(); c.arc(x + dx * s, y + dy * s, 5.2 * s, 0, TAU); c.fill(); }
  c.restore();
};
const gPorts = (c: C, x: number, y: number, s: number, col: string) => {
  c.save(); c.strokeStyle = col; c.lineWidth = 2.4 * s; c.strokeRect(x - 16 * s, y - 11 * s, 32 * s, 22 * s);
  for (const dx of [-9, 0, 9]) c.strokeRect(x + (dx - 3.4) * s, y - 2.6 * s, 6.8 * s, 5.4 * s);
  c.restore();
};
const gVents = (c: C, x: number, y: number, s: number, col: string) => {
  c.save(); c.strokeStyle = col; c.lineWidth = 3.4 * s; c.lineCap = 'round';
  for (const dy of [-11, -4, 3, 10]) { c.beginPath(); c.moveTo(x - 12 * s, y + dy * s); c.lineTo(x + 12 * s, y + dy * s); c.stroke(); }
  c.restore();
};
const gText = (c: C, x: number, y: number, s: number, col: string) => {
  c.save(); c.fillStyle = col; c.font = `900 ${30 * s}px "${DISPW}"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Pi', x, y + 1 * s); c.restore();
};
export const STEPS: Step[] = [
  { id: 'sketch', label: 'SKETCH', glyph: gSketch }, { id: 'extrude', label: 'EXTRUDE', glyph: gExtrude }, { id: 'fillet', label: 'FILLET', glyph: gFillet },
  { id: 'shell', label: 'SHELL', glyph: gShell }, { id: 'standoff', label: 'STANDOFF', glyph: gStandoff }, { id: 'pattern', label: 'PATTERN', glyph: gPattern },
  { id: 'ports', label: 'PORTS', glyph: gPorts }, { id: 'vents', label: 'VENTS', glyph: gVents }, { id: 'text', label: 'TEXT', glyph: gText },
];

/**
 * The feature timeline: tiles in a row centred on cx, cy. `shown(i)` = 0..1 pop of tile i, `lit(i)` = 0..1 highlight (a replay ripples through it), `cur` = the index of the playhead (or -1).
 * `size` = tile edge in px; labels under the tiles when `labels`.
 */
export function timelineStrip(c: C, cx: number, cy: number, o: { size?: number; shown: (i: number) => number; lit: (i: number) => number; cur?: number; curA?: number; labels?: boolean; a?: number; t?: number; fail?: boolean }) {
  const sz = o.size ?? 64, gap = sz * 0.34, n = STEPS.length, tot = n * sz + (n - 1) * gap, x0 = cx - tot / 2;
  c.save(); c.globalAlpha *= o.a ?? 1;
  // the rail behind the tiles
  c.strokeStyle = rgb(GRAPH, 0.9); c.lineWidth = 3; c.beginPath(); c.moveTo(x0 + sz / 2, cy); c.lineTo(x0 + tot - sz / 2, cy); c.stroke();
  for (let i = 0; i < n; i++) {
    const sh = o.shown(i); if (sh <= 0.01) continue;
    const L = o.lit(i), x = x0 + i * (sz + gap) + sz / 2, k = ease.outBack(clamp(sh), 1.7);
    c.save(); c.translate(x, cy); c.scale(k, k);
    // glow of a lit tile
    if (L > 0.02) { c.save(); c.globalAlpha *= L * 0.55; const g = c.createRadialGradient(0, 0, sz * 0.2, 0, 0, sz * 0.95); g.addColorStop(0, rgb(AQUA, 0.9)); g.addColorStop(1, rgb(TEAL, 0)); c.fillStyle = g; c.beginPath(); c.arc(0, 0, sz * 0.95, 0, TAU); c.fill(); c.restore(); }
    rr(c, -sz / 2, -sz / 2, sz, sz, sz * 0.18);
    c.fillStyle = L > 0.02 ? `rgba(${Math.round(lerp(21, 14, L))},${Math.round(lerp(24, 70, L))},${Math.round(lerp(28, 76, L))},0.95)` : 'rgba(18,20,25,0.92)'; c.fill();
    c.lineWidth = 2.4; c.strokeStyle = L > 0.02 ? rgb(AQUA, 0.35 + 0.65 * L) : rgb(GRAPH, 0.95); c.stroke();
    STEPS[i]!.glyph(c, 0, 0, sz / 64 * 1.0, L > 0.02 ? rgb(lerp(0, 1, L) > 0.5 ? BONE : AQUA, 1) : rgb(ASH, 0.9));
    c.restore();
    if (o.labels && i === (o.cur ?? -1)) lab(c, STEPS[i]!.label, x, cy + sz / 2 + 32, 22, MONOB, rgb(AQUA, 0.5 + 0.5 * clamp(sh)), { align: 'center', sp: 1.4 });
  }
  if ((o.cur ?? -1) >= 0) { // the playhead
    const px = x0 + (o.cur!) * (sz + gap) + sz / 2;
    c.fillStyle = rgb(HOT, 0.95 * (o.curA ?? 1)); c.beginPath(); c.moveTo(px - 9, cy - sz / 2 - 18); c.lineTo(px + 9, cy - sz / 2 - 18); c.lineTo(px, cy - sz / 2 - 5); c.closePath(); c.fill();
  }
  c.restore();
}

// ------------------------------------------------------------------ the Parameters card (the app's dialog, recreated)
const UI_BG = '#1B1F27', UI_ROW = '#232832', UI_LINE = '#323946', UI_TXT = '#D9DEE8', UI_DIM = '#8B94A5', UI_BLUE = '#4B86FF';
/** `val` is the height value shown (24..32), `edit` 0..1 = the field is being typed into (a caret), `wall` the wall value */
export function paramsCard(c: C, x: number, y: number, o: { k?: number; val?: number; edit?: number; wall?: number; wedit?: number; fl?: number[]; t?: number; a?: number }) {
  const k = o.k ?? 1; if (k <= 0.01) return;
  const W = 560, H = 356, S = 1.25, s = (0.82 + 0.18 * ease.outBack(clamp(k), 1.5)) * S;   // drawn at 700 x 445 px: the promise of the video must be readable on a phone
  c.save(); c.globalAlpha *= (o.a ?? 1) * clamp(k * 2.2); c.translate(x + (W * S) / 2, y + (H * S) / 2); c.scale(s, s); c.translate(-W / 2, -H / 2);
  c.save(); c.globalAlpha *= 0.55; rr(c, 6, 14, W, H, 14); c.fillStyle = '#000'; c.fill(); c.restore();
  rr(c, 0, 0, W, H, 14); c.fillStyle = UI_BG; c.fill(); c.lineWidth = 1.6; c.strokeStyle = UI_LINE; c.stroke();
  // header
  c.fillStyle = UI_TXT; c.font = `600 25px "${DISPM}"`; c.textBaseline = 'alphabetic'; c.fillText('Parameters', 62, 52);
  c.strokeStyle = UI_BLUE; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(28, 62); c.bezierCurveTo(30, 32, 40, 40, 42, 30); c.stroke();
  lab(c, 'USER PARAMETERS', 28, 112, 15, MONOB, UI_DIM, { sp: 1.4 }); chipSmall(c, 214, 96, '4');
  lab(c, 'NAME', 70, 156, 14, MONOB, UI_DIM, { sp: 1.2 }); lab(c, 'UNIT', 250, 156, 14, MONOB, UI_DIM, { sp: 1.2 }); lab(c, 'EXPRESSION', 360, 156, 14, MONOB, UI_DIM, { sp: 1.2 });
  const rows: { n: string; v: string; ed: number }[] = [
    { n: 'board_w', v: '85 mm', ed: 0 }, { n: 'board_d', v: '56 mm', ed: 0 },
    { n: 'wall', v: `${fmt(o.wall ?? 2)} mm`, ed: o.wedit ?? 0 }, { n: 'height', v: `${fmt(o.val ?? 24)} mm`, ed: o.edit ?? 0 },
  ];
  rows.forEach((r, i) => {
    const ry = 172 + i * 44, RH = 40, mid = ry + RH / 2;                                      // four rows that fit the card (they used to hang 34 units out of its bottom edge)
    c.save();
    if (r.ed > 0.01) { const ps = 1 + 0.06 * ease.outBack(clamp(r.ed), 2.2); c.translate(W / 2, mid); c.scale(ps, ps); c.translate(-W / 2, -mid); }   // the edited row pops
    rr(c, 20, ry, W - 40, RH, 8); c.fillStyle = r.ed > 0.01 ? '#22305A' : UI_ROW; c.fill();
    const fv = o.fl?.[i] ?? 0;
    if (fv > 0.01) { rr(c, 20, ry, W - 40, RH, 8); c.fillStyle = `rgba(127,168,255,${0.38 * fv})`; c.fill(); c.lineWidth = 2.5; c.strokeStyle = `rgba(127,168,255,${fv})`; c.stroke(); }
    if (r.ed > 0.01) { c.lineWidth = 3; c.strokeStyle = '#7FA8FF'; c.stroke(); }
    c.fillStyle = UI_DIM; c.font = `700 15px "${MONOB}"`; c.fillText('\u2606', 32, ry + 26);
    c.fillStyle = UI_TXT; c.font = `500 22px "${MONOB}"`; c.fillText(r.n, 70, ry + 28);
    c.fillStyle = UI_DIM; c.font = `500 19px "${MONO}"`; c.fillText('mm', 250, ry + 27);
    rr(c, 350, ry + 5, 170, 30, 6); c.fillStyle = '#12151B'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = r.ed > 0.01 ? '#7FA8FF' : UI_LINE; c.stroke();
    c.fillStyle = r.ed > 0.01 ? '#FFFFFF' : UI_TXT; c.font = `600 21px "${MONOB}"`; c.fillText(r.v, 364, ry + 27);
    if (r.ed > 0.01 && Math.floor((o.t ?? 0) * 2.6) % 2 === 0) { c.fillStyle = '#FFFFFF'; c.fillRect(364 + measure(r.v, MONOB, 21, 0) + 3, ry + 9, 2.5, 22); }
    c.restore();
  });
  c.restore();
}
const fmt = (v: number) => (Math.abs(v - Math.round(v)) < 0.005 ? String(Math.round(v)) : v.toFixed(1));
function chipSmall(c: C, x: number, y: number, s: string) { rr(c, x, y, 26, 22, 11); c.fillStyle = '#2B3140'; c.fill(); lab(c, s, x + 13, y + 16, 13, MONOB, UI_DIM, { align: 'center', sp: 0 }); }

// ------------------------------------------------------------------ the repo proof card (text and shapes only: no logo)
export function repoCard(c: C, x: number, y: number, o: { k?: number; stars?: number; live?: number; ring?: number; oct?: number; a?: number; t?: number }) {
  const k = o.k ?? 1; if (k <= 0.01) return;
  const W = 880, H = 470, s = 0.85 + 0.15 * ease.outBack(clamp(k), 1.5), tt = o.t ?? 0;
  const dx = 5 * Math.sin(tt * 1.3), dy = 4 * Math.sin(tt * 1.1 + 1);   // a slow drift: the card is never frozen
  c.save(); c.globalAlpha *= (o.a ?? 1) * clamp(k * 2.4); c.translate(x + W / 2 + dx, y + H / 2 + dy); c.scale(s, s); c.translate(-W / 2, -H / 2);
  c.save(); c.globalAlpha *= 0.55; rr(c, 6, 16, W, H, 16); c.fillStyle = '#000'; c.fill(); c.restore();
  rr(c, 0, 0, W, H, 16); c.fillStyle = '#0F1218'; c.fill(); c.lineWidth = 1.8; c.strokeStyle = '#2B3340'; c.stroke();
  // repo line
  c.fillStyle = '#8B94A5'; c.font = `500 28px "${MONO}"`; c.fillText('tangency-labs /', 36, 66);
  c.fillStyle = '#E8ECF3'; c.font = `700 28px "${MONOB}"`; c.fillText('solidcraft', 36 + measure('tangency-labs / ', MONO, 28, 0), 66);
  lab(c, 'PUBLIC', W - 36, 62, 20, MONOB, '#8B94A5', { align: 'right', sp: 1.4 });
  // tagline: the README's own words
  c.fillStyle = '#C5CCD8'; c.font = `500 24px "${DISPM}"`; c.fillText('Open-source parametric 3D CAD for Windows,', 36, 122); c.fillText('macOS, Linux and the web.', 36, 154);
  c.strokeStyle = '#242B36'; c.lineWidth = 2; c.beginPath(); c.moveTo(36, 184); c.lineTo(W - 36, 184); c.stroke();
  // CREATED: the repo is from October; the date lights up on the word
  const oc = clamp(o.oct ?? 0), op = 1 + 0.07 * Math.sin(Math.PI * clamp(oc * 1.3)) * (oc < 1 ? 1 : 0);
  lab(c, 'CREATED', 36, 246, 22, MONOB, '#8B94A5', { sp: 2.4 });
  c.save(); c.translate(196, 246); c.scale(op, op);
  c.font = `800 54px "${DISPW}"`; c.fillStyle = oc > 0.05 ? '#FFFFFF' : '#C5CCD8'; if (oc > 0.05) GLOWC(c, rgb(HOT, 0.85), 18 * oc);
  c.fillText('7 OCT 2026', 0, 0); GLOWC(c, 'transparent', 0);
  const dw = measure('7 OCT 2026', DISPW, 54, 0);
  c.fillStyle = HOT; c.fillRect(0, 12, dw * ease.outCubic(oc), 6);
  c.restore();
  c.strokeStyle = '#242B36'; c.lineWidth = 2; c.beginPath(); c.moveTo(36, 282); c.lineTo(W - 36, 282); c.stroke();
  // the stars row: an em dash and a grey star until 'over', then the count rolls up to the word '22,000'; the licence beside it
  const lv = clamp(o.live ?? 1), fy = 404;
  {
    const pk = ease.outBack(lv, 1.6);
    c.save(); c.translate(W / 2, fy - 30); c.scale(1 + 0.03 * Math.sin(Math.PI * clamp(lv * 1.2)) * (lv < 1 ? 1 : 0) * pk, 1); c.translate(-W / 2, -(fy - 30));
    c.save(); c.translate(36, fy); star(c, 26, -34, 25, lv > 0.01 ? '#F0B93A' : '#4B5465'); c.restore();
    const st = Math.round(o.stars ?? 22403);
    c.fillStyle = lv > 0.01 ? '#F7F9FC' : '#5A6475'; c.font = `800 84px "${DISPW}"`; const sTxt = lv > 0.01 ? st.toLocaleString('en-US') : '\u2014'; c.fillText(sTxt, 100, fy);
    lab(c, 'STARS AS OF 21 DEC 2026', 100, fy + 42, 22, MONOB, '#9AA3B3', { sp: 1.2 });
    // licence
    const lx = 504, ly = fy - 84, lw = 340, lh = 124;
    rr(c, lx, ly, lw, lh, 14); c.fillStyle = '#16301F'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#3FB06A'; c.stroke();
    lab(c, 'LICENSE', lx + 26, ly + 38, 20, MONOB, '#7DD3A0', { sp: 1.6 });
    c.fillStyle = '#E8F6EE'; c.font = `800 25px "${DISPW}"`; c.fillText('MIT OR Apache-2.0', lx + 26, ly + 92);
    // ring marker around the stars + licence (a red marker drawn on)
    const rk = clamp(o.ring ?? 0);
    if (rk > 0.01) {
      c.save(); c.strokeStyle = HOT; c.lineWidth = 6; c.lineCap = 'round'; c.setLineDash([1400]); c.lineDashOffset = 1400 * (1 - rk);
      c.beginPath(); c.ellipse(lx + lw / 2, ly + lh / 2, lw / 2 + 22, lh / 2 + 16, -0.03, -1.9, -1.9 + Math.PI * 2.12); c.stroke();
      c.beginPath(); c.ellipse(262, fy - 40, 222, 68, 0.03, -1.9, -1.9 + Math.PI * 2.12); c.stroke();
      c.restore();
    }
    c.restore();
  }
  c.fillStyle = '#DEA584'; c.beginPath(); c.arc(750, 246 - 16, 9, 0, TAU); c.fill();
  lab(c, 'RUST', 770, 246 - 8, 22, MONOB, '#A9B3C3', { sp: 1.4 });
  c.restore();
}
const GLOWC = (c: C, col: string, blur: number) => { c.shadowColor = col; c.shadowBlur = blur; };
function star(c: C, x: number, y: number, r: number, col: string) {
  c.save(); c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  c.closePath(); c.fill(); c.restore();
}

// ------------------------------------------------------------------ the catch: label-tape tags stuck on the part, each with its source
/** the orange warning bar at the left end of a label-tape tag: diagonal black stripes that scroll with `off` px (the plate is centred on 0,0) */
export function hazardBar(c: C, w: number, h: number, off: number, col: string = HOT) {
  c.save(); c.beginPath(); c.rect(-w / 2 + 6, -h / 2 + 8, 22, h - 16); c.clip();
  c.fillStyle = col; c.fillRect(-w / 2, -h / 2, 40, h);
  c.fillStyle = '#0B0C0F'; for (let i = -6; i < 8; i++) { const yy = -h / 2 + 8 + i * 26 + off; c.beginPath(); c.moveTo(-w / 2 + 6, yy); c.lineTo(-w / 2 + 28, yy - 22); c.lineTo(-w / 2 + 28, yy - 8); c.lineTo(-w / 2 + 6, yy + 14); c.closePath(); c.fill(); }
  c.restore();
}
/** the width of a catch tag (the measured text plus the hazard bar and the margins): main.ts left-anchors the stack with it */
export function catchTagW(title: string, source: string) { return Math.max(measure(title, DISPW, 40, 1.6), measure(source, MONOB, 26, 1.2)) + 110; }
/** `hit` 0..1 = the stamp's impact flash (a white-hot wash over the tape that dies in 0.2 s) */
export function catchTag(c: C, x: number, y: number, title: string, source: string, o: { k?: number; rot?: number; w?: number; col?: string; a?: number; t?: number; ph?: number; hit?: number }) {
  const k = o.k ?? 1; if (k <= 0.01) return;
  const size = 40, w = o.w ?? catchTagW(title, source), h = 126, e = ease.outBack(clamp(k), 1.6);
  const tt = o.t ?? 0, ph = o.ph ?? 0, wob = 0.012 * Math.sin(2.1 * tt + ph);   // alive: a wobble you can see on a phone, scrolling hazard stripes and a sheen that sweeps the tape
  c.save(); c.globalAlpha *= (o.a ?? 1) * clamp(k * 3); c.translate(x, y); c.rotate((o.rot ?? 0) + wob); c.scale(0.85 + 0.15 * e, 0.85 + 0.15 * e);
  tape(c, 0, 0, w, h, { col: '#0B0C0F', k: 0.4 + 0.6 * clamp(k * 1.3) });
  // a warning bar down the left end (the stripes scroll)
  hazardBar(c, w, h, (tt * 60) % 26, o.col ?? HOT);
  embossed(c, title, -w / 2 + 56, -2, size, DISPW, BONE, { sp: 1.6 });
  lab(c, source, -w / 2 + 56, 40, 26, MONOB, rgb(o.col ?? HOT, 0.95), { sp: 1.2 });
  const sp = (((tt + ph * 0.4) % 2.4) / 2.4) / 0.5;   // the sheen runs for the first half of every 2.4 s
  if (sp > 0 && sp < 1 && k > 0.9) {
    c.save(); c.beginPath(); c.rect(-w / 2 + 40, -h / 2, w - 40, h); c.clip();
    const sx = lerp(-w / 2 - 100, w / 2 + 100, sp), g = c.createLinearGradient(sx - 100, 0, sx + 100, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(sx - 100, -h / 2, 200, h); c.restore();
  }
  const hit = o.hit ?? 0;
  if (hit > 0.01) {
    const cut = Math.min(14, h * 0.2);
    c.save(); c.beginPath(); c.moveTo(-w / 2 + cut, -h / 2); c.lineTo(w / 2, -h / 2); c.lineTo(w / 2 - cut, h / 2); c.lineTo(-w / 2, h / 2); c.closePath();
    c.fillStyle = `rgba(255,236,214,${0.26 * hit})`; c.fill(); c.lineWidth = 3; c.strokeStyle = `rgba(255,150,70,${0.95 * hit})`; c.stroke(); c.restore();
  }
  c.restore();
}
