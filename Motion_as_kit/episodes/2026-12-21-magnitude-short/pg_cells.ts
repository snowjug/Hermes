// The intuition animation: a crossword-style grid of 384 cells (24 x 16, an ILLUSTRATION of a model split into experts). For each spoken beat about 5 % of the cells (19 = the project's "~5 %")
// light up in highlighter yellow, a different set each time; then the same cells move into three rows, CARD (12 GB), RAM (32 GB) and SSD: the sleeping cells sit in RAM / SSD, the lit ones are
// fetched up to the card row just in time (arrows). One page, three inks: light (about 5 %), dark (it wakes up), light again (the tiers).
import { INK, INK2, CREAM, CREAM2, GRAPH, ASH, RED, ORANGE, YEL, BLUE, BLUE_LT, HEAD, WIDE, MONOM, MONOB, PX0, PX1, PANEL_H, FW, clamp, ease, lerp, hash, ob, prog, snap30, rr, type Ctx } from '@ep/look';
import { ink, typedLine, strikeTimes, capH, fitW, hrule, chip, canvas, ctx2, rrPath } from '@ep/art';
import { CELLS, TIERS } from '@ep/tl';
import { paper, folio, tagLine, type Env } from '@ep/pg_common';

const NC = CELLS.cols, NR = CELLS.rows, N = NC * NR, CS = (PX1 - PX0) / NC;
const GY0 = 372;
const gridPos = (i: number): [number, number] => [PX0 + ((i % NC) + 0.5) * CS, GY0 + (Math.floor(i / NC) + 0.5) * CS];
const N_CARD = 29, N_RAM = 96;       // resident cells on the card, cells in RAM (the SSD holds the rest); the card row keeps 19 slots free for the fetched cells
const N_SSD = N - N_CARD - N_RAM;    // 259: the cells whose home is the SSD band (ten full rows of 24 and one of 19)
// the SSD band starts higher than before (700, was 740) and is sized from the cell count, so that every cell sits inside its plate (the plate ends at y ~ 1097, clear of the tag line at 1160)
const BAND = { card: { y0: 252, rows: TIERS.card }, ram: { y0: 466, rows: TIERS.ram }, ssd: { y0: 700, rows: Math.max(TIERS.ssd, Math.ceil(N_SSD / NC)) } };

interface Tier { tier: Uint8Array; slot: Int16Array; ram: number[]; ssd: number[] }
let TR: Tier | null = null;
function tiers(): Tier {
  if (TR) return TR;
  const order = [...Array(N).keys()].sort((a, b) => hash(a, 5, 41) - hash(b, 5, 41));
  const tier = new Uint8Array(N), slot = new Int16Array(N), cnt = [0, 0, 0], ram: number[] = [], ssd: number[] = [];
  order.forEach((i, r) => { const k = r < N_CARD ? 0 : r < N_CARD + N_RAM ? 1 : 2; tier[i] = k; slot[i] = cnt[k]!++; if (k === 1) ram.push(i); if (k === 2) ssd.push(i); });
  TR = { tier, slot, ram, ssd };
  return TR;
}
const bandPos = (tier: number, slot: number): [number, number] => {
  const b = tier === 0 ? BAND.card : tier === 1 ? BAND.ram : BAND.ssd;
  return [PX0 + ((slot % NC) + 0.5) * CS, b.y0 + (Math.floor(slot / NC) + 0.5) * CS];
};
/** the 19 cells fetched for the k-th fetch: 7 from RAM, 12 from the SSD, never a cell of an earlier fetch */
const FETCH: number[][] = [];
function fetchSet(k: number): number[] {
  if (FETCH[k]) return FETCH[k]!;
  const T = tiers(), used = new Set(FETCH.flat());
  const pick = (list: number[], n: number, s: number) => list.filter((i) => !used.has(i)).sort((a, b) => hash(a, k, s) - hash(b, k, s)).slice(0, n);
  const r = pick(T.ram, 7, 3), s = pick(T.ssd, CELLS.lit - 7, 4);
  return (FETCH[k] = [...r, ...s]);
}

let GLOW: HTMLCanvasElement | null = null;
const glow = () => {
  if (GLOW) return GLOW;
  GLOW = canvas(128, 128);
  const c = ctx2(GLOW), g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,225,74,0.85)'); g.addColorStop(0.35, 'rgba(255,200,40,0.35)'); g.addColorStop(1, 'rgba(255,200,40,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return GLOW;
};

export function drawCells(c: Ctx, e: Env) {
  const { tm, t, S } = e, T = tm.T;
  const tiersCut = tm.cuts.find((x) => x.id === 'tiers')!;
  const mode = !S.dark && t >= tiersCut.tb ? 'tiers' : 'grid';
  paper(c, S, S.dark ? 3 : 7);
  const TR = tiers();
  // ---- which cells are lit now (grid mode): the set of the last token that has started
  let a = -1;
  for (let k = 0; k < 6; k++) if (t >= tm.setT[k]!) a = k;
  const litAge = (k: number) => t - tm.setT[k]!;
  const lit = new Map<number, number>();            // cell -> 0..1 brightness
  const pop = new Map<number, number>();            // cell -> scale
  if (mode === 'grid' || t < T.split1) {
    for (let k = Math.max(0, a - 1); k <= a; k++) {
      const age = litAge(k), nextT = tm.setT[k + 1] ?? 1e9;
      const on = clamp(age / 0.04) * (k === a ? 1 : 1 - clamp((t - nextT) / 0.12));
      if (on <= 0) continue;
      for (const i of tm.sets[k]!) {
        lit.set(i, Math.max(lit.get(i) ?? 0, on));
        pop.set(i, Math.max(pop.get(i) ?? 1, age < 0.2 ? 1 + 0.42 * Math.exp(-age * 14) * Math.cos(age * 22 - 0.3) : 1));
      }
    }
  }
  // ---- positions
  const splitU = (i: number) => ease.inOutCubic(clamp((t - T.split0 - hash(i, 9) * 0.32) / 0.55));
  const home = (i: number): [number, number] => {
    const g = gridPos(i), b = bandPos(TR.tier[i]!, TR.slot[i]!), u = mode === 'tiers' ? splitU(i) : 0;
    return [lerp(g[0], b[0], u), lerp(g[1], b[1], u) - Math.sin(u * Math.PI) * (hash(i, 4) - 0.35) * 70];
  };
  const fetchT = [T.fetch0, T.fetch1, T.fetch2];
  // ---- the header (grid mode) or the row labels (tiers mode); the three row chips are drawn after the cells, so that a cell in flight never covers their text
  let rowChips: (() => void) | null = null;
  if (mode === 'grid') {
    folio(c, S, 'ILLUSTRATION: OUR GRID', '384 CELLS');
    const h1 = 'ABOUT 5 %', s1 = fitW(h1, HEAD, 520, 118);
    typedLine(c, h1, PX0, 258, s1, HEAD, S.ink, strikeTimes(h1, tm.setT[0]! - 0.05, tm.setT[1]! + 0.3), t, { seed: 21, colorOf: (k) => (k >= 6 ? ORANGE : S.ink) });
    const h2 = 'AWAKE PER TOKEN', s2 = fitW(h2, HEAD, 540, 78);
    typedLine(c, h2, PX0, 326, s2, HEAD, S.ink, strikeTimes(h2, tm.setT[3]! - 0.03, tm.setT[5]! + 0.1), t, { seed: 23 });
    // the token counter (right of the headline): TOKEN 03 and the lit count
    const tok = Math.max(0, a + 1), ta = clamp((t - tm.setT[0]!) / 0.1);
    ink(c, `TOKEN ${String(tok).padStart(2, '0')}`, PX1, 258, 62, HEAD, S.dark ? YEL : RED, { align: 'right', track: 1, a: ta });
    ink(c, `${lit.size ? CELLS.lit : 0} OF ${N} AWAKE`, PX1, 308, 32, MONOB, S.soft, { align: 'right', track: 0.8, a: ta });
    const pa = clamp((t - tm.setT[0]!) / 0.2);
    ink(c, 'THE PROJECT SAYS:', PX0, 1004, 34, MONOB, S.ink, { track: 0.4, a: pa });
    ink(c, 'ABOUT 5 % ACTIVATE PER TOKEN', PX0, 1046, 34, MONOB, S.ink, { track: 0.4, a: pa });
    tagLine(c, S, 'ILLUSTRATION: OUR GRID, NOT THE PROJECT\'S UI', 1160);
  } else {
    folio(c, S, 'ILLUSTRATION: OUR TIERS', 'CARD · RAM · SSD');
    const lab = (s: string, y: number, t0: number, col: string, w: number) => {
      const k = prog(t, t0, t0 + 0.2, ob);
      if (k <= 0) return;
      chip(c, s, PX0 + (w / 2) * k, y, 38, HEAD, { fg: col === INK ? CREAM : INK, bg: col, rot: -0.008, sc: k, track: 1.5, padX: 20 });
    };
    rowChips = () => { lab('CARD · 12 GB', 212, Math.min(T.cardTag, tiersCut.tb + 0.1), INK, 270); lab('RAM · 32 GB', 428, T.ramTag, YEL, 262); lab('SSD', BAND.ssd.y0 - 40, T.ssdTag, ORANGE, 120); };
    tagLine(c, S, 'ILLUSTRATION, NOT TO SCALE: OUR TIERS', 1160);
    // the band plates (their dashed outlines are there from the cut's first frame: the page is never near-blank)
    const plate = (y0: number, rows: number, col: string, k: number) => {
      const a2 = prog(t, T.split0 + k * 0.1, T.split0 + 0.5 + k * 0.1), a0 = prog(t, tiersCut.tb, tiersCut.tb + 0.25);
      c.save(); c.globalAlpha = a0 * 0.35; c.setLineDash([9, 7]); c.strokeStyle = INK; c.lineWidth = 2.5; rr(c, PX0 - 8, y0 - 8, PX1 - PX0 + 16, rows * CS + 16, 12); c.stroke(); c.restore();
      c.save(); c.globalAlpha = a2; c.fillStyle = col; rr(c, PX0 - 8, y0 - 8, PX1 - PX0 + 16, rows * CS + 16, 12); c.fill(); c.restore();
    };
    plate(BAND.card.y0, BAND.card.rows, 'rgba(20,19,17,0.12)', 0); plate(BAND.ram.y0, BAND.ram.rows, 'rgba(255,225,74,0.32)', 1); plate(BAND.ssd.y0, BAND.ssd.rows, 'rgba(255,138,31,0.20)', 2);
    // the 19 free slots of the card row: dashed outlines until a fetched cell lands
    const dash = prog(t, T.split1, T.split1 + 0.25);
    if (dash > 0) {
      c.save(); c.globalAlpha = dash * 0.85; c.setLineDash([6, 5]); c.strokeStyle = INK; c.lineWidth = 2.2;
      for (let s = N_CARD; s < NC * TIERS.card; s++) { const [x, y] = bandPos(0, s); c.strokeRect(x - CS / 2 + 3, y - CS / 2 + 3, CS - 6, CS - 6); }
      c.restore();
    }
  }
  // ---- the cells
  const gap = mode === 'tiers' ? lerp(2, 5, clamp((t - T.split0) / 0.5)) : 2;
  const size = CS - gap;
  const night = S.dark;
  const cellFill = night ? '#2A2621' : '#EBE3CD', cellLine = night ? '#7A7467' : 'rgba(43,76,158,0.85)';
  const fl: { i: number; k: number; x: number; y: number; hx: number; hy: number; u: number; lit: number }[] = [];
  for (let i = 0; i < N; i++) {
    let [x, y] = home(i), lt = lit.get(i) ?? 0, u = 0, k = -1, hx = x, hy = y;
    if (mode === 'tiers') {
      for (let q = 0; q < 3; q++) {
        const set = fetchSet(q), j = set.indexOf(i);
        if (j < 0 || t < fetchT[q]!) continue;
        const t1 = fetchT[q]! + 0.1, t2 = t1 + 0.42, back = q < 2 ? fetchT[q + 1]! : 1e9;
        const d = bandPos(0, N_CARD + j);
        hx = x; hy = y; k = q;
        if (t < t2) { u = ease.inOutCubic(clamp((t - t1) / 0.42)); x = lerp(hx, d[0], u); y = lerp(hy, d[1], u) - Math.sin(u * Math.PI) * 90; lt = 1; }
        else if (t < back) { x = d[0]; y = d[1]; u = 1; lt = 0.85 + 0.15 * Math.sin((t - t2) * 9); }
        else { const r = ease.inOutCubic(clamp((t - back) / 0.34)); x = lerp(d[0], hx, r); y = lerp(d[1], hy, r); u = 1 - r; lt = 1 - r; if (r >= 1) k = -1; }
      }
    }
    if (k >= 0) fl.push({ i, k, x, y, hx, hy, u, lit: lt }); else cellDraw(c, x, y, size, lt, pop.get(i) ?? 1, night, cellFill, cellLine);
  }
  // the fetched cells and their arrows on top: a thin pale arrow for every 2nd cell that fades as the cell lands, an outline by where the cell comes from (RAM yellow, SSD orange)
  for (const f of fl) {
    if (f.u > 0 && f.u < 1 && fetchSet(f.k).indexOf(f.i) % 2 === 0) {
      c.save(); c.strokeStyle = RED; c.lineWidth = 2; c.globalAlpha = 0.38 * (1 - f.u);
      c.beginPath(); c.moveTo(f.hx, f.hy); c.quadraticCurveTo((f.hx + f.x) / 2 + 20, Math.min(f.hy, f.y) - 50, f.x, f.y); c.stroke();
      c.restore();
    }
    const fs = size * (1 + 0.25 * Math.sin(clamp(f.u) * Math.PI));
    cellDraw(c, f.x, f.y, size, f.lit, 1 + 0.25 * Math.sin(clamp(f.u) * Math.PI), night, cellFill, cellLine);
    if (f.u > 0 && f.u < 1) { c.save(); c.lineWidth = 3.5; c.strokeStyle = TR.tier[f.i] === 2 ? ORANGE : YEL; rrPath(c, f.x - fs / 2 - 3, f.y - fs / 2 - 3, fs + 6, fs + 6, 7); c.stroke(); c.restore(); }
  }
  rowChips?.();
  if (mode === 'tiers') {
    const live = [T.fetch0, T.fetch1, T.fetch2].some((q) => t >= q && t < q + 0.9);
    const ka = prog(t, T.fetch0 - 0.05, T.fetch0 + 0.2, ob);
    // the chip is drawn last, with a 6 px ink shadow under it
    if (ka > 0) {
      chip(c, 'FETCHED JUST IN TIME', 520 + 3, 372 + 6, 32, HEAD, { fg: 'rgba(20,19,17,0.5)', bg: 'rgba(20,19,17,0.5)', rot: -0.012, sc: ka, track: 1.2, padX: 20, a: 0.6 });
      chip(c, 'FETCHED JUST IN TIME', 520, 372, 32, HEAD, { fg: CREAM, bg: RED, rot: -0.012, sc: ka, track: 1.2, padX: 20, a: live ? 1 : 0.92 });
    }
  }
}

function cellDraw(c: Ctx, x: number, y: number, size: number, lit: number, pop: number, night: boolean, fill: string, line: string) {
  const s = size * pop, r = Math.min(5, s * 0.16);
  if (lit > 0.01) {
    if (night || pop > 1.05) { c.save(); c.globalAlpha = lit * (night ? 0.9 : 0.55); c.drawImage(glow(), x - s * 1.5, y - s * 1.5, s * 3, s * 3); c.restore(); }
    c.fillStyle = YEL; c.globalAlpha = 1; rrPath(c, x - s / 2, y - s / 2, s, s, r); c.fill();
    c.globalAlpha = lit; c.lineWidth = 3; c.strokeStyle = night ? ORANGE : INK; rrPath(c, x - s / 2 + 1, y - s / 2 + 1, s - 2, s - 2, r); c.stroke();
    c.globalAlpha = 1;
    c.fillStyle = night ? INK : INK; c.beginPath(); c.arc(x, y, Math.max(2, s * 0.13), 0, Math.PI * 2); c.fill();
  } else {
    c.fillStyle = fill; rrPath(c, x - s / 2, y - s / 2, s, s, r); c.fill();
    c.lineWidth = 1.8; c.strokeStyle = line; rrPath(c, x - s / 2 + 0.9, y - s / 2 + 0.9, s - 1.8, s - 1.8, r); c.stroke();
    c.fillStyle = night ? '#4A463F' : GRAPH; c.globalAlpha = 0.45; c.beginPath(); c.arc(x, y, Math.max(1.4, s * 0.06), 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
  }
}

export { INK2, CREAM, ASH, BLUE, WIDE, MONOM, FW, PANEL_H, snap30, capH, hrule };
