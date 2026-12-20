// beat_cultures.ts: "The sky isn't only Greek, either. Stellarium offers constellations from forty-plus cultures. Here's Orion, drawn six ways. The newest release adds a Potawatomi sky."
//   A  Orion as the default Modern culture draws it, over the real sky (figure and star names: the project's own data)
//   B  the project's skycultures/ folder scrolling past, and "40+" (the website's own wording)
//   C  the same stars of Orion in six figures, each from its own culture's index.json (Modern, Hawaiian Starlines, Chinese, Egyptian, Maori, Tongan)
//   D  the newest culture (26.3): the Potawatomi Fisher (Wthik) over the Big Dipper, from skycultures/potawatomi/index.json (stick figure only, no artwork)
import { eqVec, bvRgb, skyFrame, D2R, type SkyState, type V3 } from '@ep/sky';
import type { LineBatch } from '@engine/lines';
import { subscribe } from '@kit/_subscribe';
import { ASH, BONE, GOLD, SERIF, SERIFI, MONOB, MONOM, clamp, ease, lerp, TAU, rgb, font, tagText, glint, lin, measure, sine } from '@ep/zlook';
import { SITES, lookAt, northUp, gnomonic, type Plate } from '@ep/plate';
import { catalogState } from '@ep/beat_catalog';

type C = CanvasRenderingContext2D;
const SITE = SITES.lapalma!;
const ORION: [number, number] = [82.9, 5.6]; // the middle of the Modern Orion figure (club to foot)
// the directory names of the project's skycultures/ folder (GitHub contents API, 64 entries)
const DIRS = ['anutan', 'arabic_al-sufi', 'arabic_arabian_peninsula', 'arabic_indigenous', 'armintxe', 'aztec', 'babylonian_mulapin', 'babylonian_seleucid', 'balinese', 'belarusian', 'boorong', 'chinese', 'chinese_chenzhuo', 'chinese_manchu', 'chinese_song_dynasty', 'chinese_xianglin', 'chinese_yuan_dynasty', 'egyptian', 'egyptian_dendera', 'greek_almagest', 'greek_dante', 'greek_farnese', 'greek_leidenAratea', 'hawaiian_starlines', 'indian', 'indian_nakshatras', 'inuit', 'japanese', 'kamilaroi', 'khoi-san', 'korean', 'lokono', 'macedonian', 'maori', 'maya', 'modern', 'modern_chinese', 'modern_hlad', 'modern_iau', 'modern_journey_to_the_west', 'modern_rey', 'modern_st', 'modern_sternenkarten', 'mongolian', 'navajo', 'norse', 'norse_edda', 'northern_andes', 'potawatomi', 'romanian', 'ruanui_sky_tahiti_and_society_islands', 'russian_siberian', 'sami', 'samoan', 'sardinian', 'seri', 'tibetan', 'tikuna', 'tongan', 'tukano', 'tupi', 'vanuatu_netwar', 'xhosa', 'zulu'];
const MAIN = [27989, 25336, 26727, 26311, 25930, 27366, 24436]; // Betelgeuse, Bellatrix, Alnitak, Alnilam, Mintaka, Saiph, Rigel
/** own label directions (unit x, y; side: -1 text to the left, 1 to the right): the belt's two close stars (Alnitak down-left, Alnilam straight down) and Saiph (up-left, away from the caption) */
const BELT_LABEL: Record<number, [number, number, number]> = { 26727: [-0.82, 0.57, -1], 26311: [0.28, 0.96, 1], 27366: [-0.93, -0.37, -1] };

interface Ks { t0: number; tGreek: number; tOffers: number; tForty: number; tHeres: number; tNew: number; tPot: number; tEnd: number }
function ks(P: Plate): Ks {
  // the Potawatomi sky arrives with the spoken "26.3" (the chip says NEW IN 26.3)
  return { t0: P.L[6]!, tGreek: P.s('greek'), tOffers: P.s('offers'), tForty: P.s('forty'), tHeres: P.s('heres'), tNew: P.s('v263', -0.12), tPot: P.s('potawatomi'), tEnd: P.L[7]! };
}
type Fig = Plate['data']['meta']['orion_cultures'][number];
const figs = (P: Plate): Fig[] => P.data.meta.orion_cultures;
const vec = (P: Plate, h: number): V3 | null => { const d = P.data, i = d.idx.get(h); return i === undefined ? null : [d.xyz[i * 3]!, d.xyz[i * 3 + 1]!, d.xyz[i * 3 + 2]!]; };

let FISH: V3 | null = null;
/** the middle of the Fisher's stars */
function fishCentre(P: Plate): V3 {
  if (FISH) return FISH;
  let sx = 0, sy = 0, sz = 0;
  for (const ln of P.data.meta.potawatomi_fisher.lines) for (const h of ln) { const v = vec(P, h); if (v) { sx += v[0]; sy += v[1]; sz += v[2]; } }
  const m = Math.hypot(sx, sy, sz);
  FISH = [sx / m, sy / m, sz / m];
  return FISH;
}

export function culturesState(P: Plate, t: number): SkyState {
  const k = ks(P);
  const pot = t >= k.tNew;
  const st = pot ? P.base(SITE, 2026, 12, 21, 4.6) : P.base(SITE, 2026, 12, 20, 22.5);
  st.time = t; st.sunAlt = -30; st.groundAmt = 0;
  if (pot) {
    st.mwGain = 3.2; st.starGain = 1.1;
    lookAt(st, fishCentre(P));
    northUp(st, fishCentre(P));
    st.fpx = lerp(1250, 1330, clamp((t - k.tNew) / 3.4));
    st.cen = [170, 10];
    return st;
  }
  st.mwGain = 2.8; st.starGain = 1.2; st.limMag = 7.6;
  const o = eqVec(...ORION);
  lookAt(st, o);
  northUp(st, o);
  st.fpx = lerp(1230, 1330, ease.outCubic(clamp((t - k.t0) / 6)));
  // behind the six panels the sky dims
  const g = clamp((t - (k.tHeres - 0.2)) / 0.4);
  st.starGain *= 1 - 0.75 * g; st.mwGain *= 1 - 0.85 * g;
  // the match-cut from the catalogue: its last frame (a 6200 px deep field on Orion's belt) zooms out and turns into this sky
  const w = 1 - ease.inOutCubic(clamp((t - k.t0) / 1.25));
  if (w > 0.001) {
    const cat = catalogState(P, k.t0), vc = eqVec(84.0, -1.2);
    const vb: V3 = [lerp(o[0], vc[0], w), lerp(o[1], vc[1], w), lerp(o[2], vc[2], w)];
    const m = Math.hypot(vb[0], vb[1], vb[2]); vb[0] /= m; vb[1] /= m; vb[2] /= m;
    lookAt(st, vb);
    // how far celestial north leans on the screen (degrees) for a given roll
    const lean = (s: SkyState, roll: number, v: V3) => {
      const fr = skyFrame({ ...s, roll }), ra = Math.atan2(v[1], v[0]), de = Math.asin(v[2]), e = 0.4 * D2R;
      const n: V3 = [Math.cos(de + e) * Math.cos(ra), Math.cos(de + e) * Math.sin(ra), Math.sin(de + e)];
      const p = fr.proj(v), q = fr.proj(n);
      return p && q ? Math.atan2(q.x - p.x, p.y - q.y) / D2R : 0;
    };
    const l0 = lean(st, 0, vb), slope = lean(st, 1, vb) - l0;
    st.roll = (lean(cat, 0, vc) * w - l0) / (Math.abs(slope) > 0.5 ? slope : 1);
    st.fpx = Math.exp(lerp(Math.log(st.fpx), Math.log(cat.fpx), w));
    st.limMag = lerp(7.6, cat.limMag ?? 18, w); st.deep = (cat.deep ?? 0) * w;
    st.starGain = lerp(st.starGain, cat.starGain, w); st.mwGain = lerp(st.mwGain, cat.mwGain, w);
  }
  return st;
}

// ------------------------------------------------------------------ a figure over the real sky (LineBatch, additive)
function figureLines(P: Plate, X: LineBatch, lines: number[][], u: number, col: string, a: number, w: number) {
  const [r, g, b] = lin(col, 1.7);
  let total = 0; for (const ln of lines) total += ln.length - 1;
  let done = 0;
  for (const ln of lines) {
    for (let i = 1; i < ln.length; i++) {
      done++;
      const seg = clamp(u * total - (done - 1));
      if (seg <= 0) continue;
      const v0 = vec(P, ln[i - 1]!), v1 = vec(P, ln[i]!);
      if (!v0 || !v1) continue;
      const p0 = P.fr.proj(v0), p1 = P.fr.proj(v1);
      if (!p0 || !p1) continue;
      X.seg(p0.x, p0.y, 0, lerp(p0.x, p1.x, seg), lerp(p0.y, p1.y, seg), 0, w, r, g, b, 0.9 * a);
    }
  }
}
export function linesCultures(P: Plate, X: LineBatch, t: number) {
  const k = ks(P);
  if (t < k.tHeres - 0.2) {
    const o = 1 - clamp((t - (k.tForty + 0.1)) / 0.5);
    if (o > 0) figureLines(P, X, figs(P)[0]!.lines, ease.outCubic(clamp((t - (k.t0 + 0.5)) / 1.5)), GOLD, o, 3.4);
  } else if (t >= k.tNew) {
    figureLines(P, X, P.data.meta.potawatomi_fisher.lines, ease.inOutCubic(clamp((t - (k.tNew + 0.4)) / 1.7)), GOLD, clamp((t - k.tNew) / 0.3), 3.6);
  }
}

// ------------------------------------------------------------------ the six panels: gnomonic charts about Orion, north up, east left
const RA0 = 83.8 * D2R, DE0 = -1.0 * D2R;
const PW = 580, PH = 300;
const gnom = (v: V3): [number, number] => gnomonic(v, RA0, DE0);
interface Pt { gx: number; gy: number; mag: number; col: string }
interface Win { cx: number; cy: number; hw: number; hh: number; lim: number; stars: Pt[]; at: Map<number, [number, number]> }
const WINS: (Win | undefined)[] = [];
/** the window of panel i: it fits the whole figure, and never gets smaller than Orion's seven bright stars need */
function winOf(P: Plate, i: number): Win {
  const cached = WINS[i];
  if (cached) return cached;
  const f = figs(P)[i]!, d = P.data;
  const at = new Map<number, [number, number]>();
  for (const ln of f.lines) for (const h of ln) { const v = vec(P, h); if (v) at.set(h, gnom(v)); }
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (const [gx, gy] of at.values()) { x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); y0 = Math.min(y0, gy); y1 = Math.max(y1, gy); }
  const hh = Math.max(((y1 - y0) / 2) * 1.22, ((x1 - x0) / 2) * 1.22 * PH / PW, 13.5 * D2R), hw = hh * PW / PH;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const lim = hh > 28 * D2R ? 6.2 : hh > 18 * D2R ? 6.8 : 7.4;
  const stars: Pt[] = [];
  for (let s = 0; s < d.n; s++) {
    if (d.mag[s]! > lim) break;
    const [gx, gy] = gnom([d.xyz[s * 3]!, d.xyz[s * 3 + 1]!, d.xyz[s * 3 + 2]!]);
    if (Math.abs(gx - cx) > hw || Math.abs(gy - cy) > hh) continue;
    const col = bvRgb(d.bv[s]!);
    const q = (v: number) => Math.round(255 * Math.pow(Math.min(1, v / 1.25), 1 / 2.2));
    stars.push({ gx, gy, mag: d.mag[s]!, col: `rgb(${q(col[0])},${q(col[1])},${q(col[2])})` });
  }
  const w: Win = { cx, cy, hw, hh, lim, stars, at };
  WINS[i] = w;
  return w;
}
function panel(P: Plate, c: C, i: number, x: number, y: number, u: number, lu: number, ga = 1, hl = 0) {
  const f = figs(P)[i]!, W = winOf(P, i);
  const sc = (PW / 2) / W.hw, cx = x + PW / 2, cy = y + PH / 2;
  const sx = (gx: number) => cx + (gx - W.cx) * sc, sy = (gy: number) => cy - (gy - W.cy) * sc;
  const pop = 0.94 + 0.06 * ease.outBack(clamp(u));
  c.save(); c.globalAlpha = clamp(u * 1.4) * ga;
  c.translate(cx, cy); c.scale(pop, pop); c.translate(-cx, -cy);
  c.fillStyle = 'rgba(4,8,24,0.94)'; c.beginPath(); c.roundRect(x, y, PW, PH, 12); c.fill();
  c.save(); c.beginPath(); c.roundRect(x, y, PW, PH, 12); c.clip();
  const kz = clamp(13.5 / (W.hh / D2R), 0.6, 1);
  for (const p of W.stars) {
    const r = clamp(0.5 + 0.56 * (W.lim - p.mag), 0.55, 3.5) * kz;
    c.fillStyle = p.col; c.globalAlpha = clamp(u * 1.4) * ga * clamp(0.4 + 0.16 * (W.lim - p.mag), 0.4, 1);
    if (r < 1.1) c.fillRect(sx(p.gx) - r, sy(p.gy) - r, r * 2, r * 2);
    else { c.beginPath(); c.arc(sx(p.gx), sy(p.gy), r, 0, TAU); c.fill(); }
  }
  c.globalAlpha = clamp(u * 1.4) * ga;
  c.strokeStyle = GOLD; c.lineWidth = 3 + 1.6 * hl; c.lineCap = 'round'; c.lineJoin = 'round'; c.shadowColor = rgb(GOLD, 0.7 + 0.3 * hl); c.shadowBlur = 9 + 14 * hl;
  let total = 0; for (const ln of f.lines) total += ln.length - 1;
  let done = 0;
  for (const ln of f.lines) {
    for (let j = 1; j < ln.length; j++) {
      done++;
      const seg = clamp(lu * total - (done - 1));
      if (seg <= 0) continue;
      const a = W.at.get(ln[j - 1]!), b = W.at.get(ln[j]!);
      if (!a || !b) continue;
      c.beginPath(); c.moveTo(sx(a[0]), sy(a[1])); c.lineTo(lerp(sx(a[0]), sx(b[0]), seg), lerp(sy(a[1]), sy(b[1]), seg)); c.stroke();
    }
  }
  c.shadowBlur = 0; c.lineWidth = 2; c.strokeStyle = rgb(GOLD, 0.95);
  const ring = W.hh > 13.6 * D2R ? 6.5 * kz + 1.5 : 4.2;
  for (const [gx, gy] of W.at.values()) { c.beginPath(); c.arc(sx(gx), sy(gy), ring, 0, TAU); c.stroke(); }
  c.restore();
  c.strokeStyle = rgb(ASH, 0.55); c.lineWidth = 1.6; c.beginPath(); c.roundRect(x, y, PW, PH, 12); c.stroke();
  c.fillStyle = hl > 0.05 ? '#FFE3A8' : GOLD; c.font = font(MONOB, 24); c.letterSpacing = '4px'; c.fillText(f.culture.toUpperCase(), x + 4, y + PH + 38);
  c.letterSpacing = '0px'; c.font = font(SERIFI, 38); c.fillStyle = BONE; c.shadowColor = rgb(GOLD, 0.5 * hl); c.shadowBlur = 18 * hl; c.fillText(f.english, x + 4, y + PH + 82); c.shadowBlur = 0;
  c.restore();
}

// ------------------------------------------------------------------ the 2D layer
function partA(P: Plate, c: C, t: number, k: Ks) {
  const a = clamp((t - k.t0) / 0.4) * (1 - clamp((t - (k.tForty + 0.1)) / 0.4));
  if (a < 0.01) return;
  const d = P.data;
  const pts = MAIN.map((h) => { const v = vec(P, h); return v ? P.fr.proj(v) : null; });
  let mx = 0, my = 0, n = 0;
  for (const p of pts) if (p) { mx += p.x; my += p.y; n++; }
  mx /= n || 1; my /= n || 1;
  c.save();
  MAIN.forEach((h, j) => {
    const p = pts[j];
    if (!p) return;
    const u = ease.outCubic(clamp((t - (k.t0 + 0.75 + j * 0.14)) / 0.35));
    if (u <= 0) return;
    const dx = p.x - mx, dy = p.y - my, m = Math.hypot(dx, dy) || 1;
    c.strokeStyle = rgb(GOLD, 0.9 * u * a); c.lineWidth = 2;
    c.beginPath(); c.arc(p.x, p.y, 10 + (1 - u) * 14, 0, TAU); c.stroke();
    // the labels stand radially out from the middle of the figure; the belt's two close stars get their own sides so that their names do not overlap
    const own = BELT_LABEL[h];
    const ux = own ? own[0] : dx / m, uy = own ? own[1] : dy / m, side = own ? own[2] : dx;
    const lx = p.x + ux * 38, ly = p.y + uy * 38;
    c.strokeStyle = rgb(ASH, 0.8 * u * a); c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(p.x + ux * 14, p.y + uy * 14); c.lineTo(lx, ly); c.stroke();
    tagText(c, (d.meta.names[String(h)] ?? '').toUpperCase(), lx + (side >= 0 ? 8 : -8), ly + 8, { size: 22, col: BONE, a: 0.95 * u * a, align: side >= 0 ? 'left' : 'right', sp: 3 });
  });
  c.restore();
  c.save();
  const u = ease.outCubic(clamp((t - (k.t0 + 0.2)) / 0.5)) * (1 - clamp((t - (k.tOffers - 0.35)) / 0.45));
  c.translate(0, (1 - clamp(u * 2)) * 14); c.globalAlpha = a * u;
  tagText(c, 'THE DEFAULT SKY CULTURE: MODERN', 96, 560, { size: 22, col: ASH });
  c.font = font(SERIFI, 76); c.fillStyle = BONE; c.fillText('Orion', 96, 640);
  tagText(c, '\u201C\u2026FIGURES MOSTLY FROM ANCIENT GREEK MYTHOLOGY\u201D', 98, 690, { size: 22, col: GOLD, sp: 1.2 });
  tagText(c, 'USER GUIDE \u00A719.2.2  \u00B7  FIGURE: PROJECT DATA', 98, 728, { size: 22, col: ASH, a: 0.95, sp: 1.2 });
  c.restore();
}
function partB(c: C, t: number, k: Ks) {
  const a = clamp((t - k.tOffers + 0.1) / 0.4) * (1 - clamp((t - (k.tHeres - 0.3)) / 0.35));
  if (a < 0.01) return;
  const x = 1400, yc = 470, rowH = 50;
  // the folder list rushes past and slows to a stop on one name, 0.4 s before it fades
  const top = 33 * ease.outCubic(clamp((t - k.tOffers) / 2.6));
  c.save(); c.globalAlpha = a;
  c.beginPath(); c.rect(x - 40, 200, 560, 540); c.clip();
  for (let i = -6; i <= 6; i++) {
    const idx = Math.floor(top) + i, f = top - Math.floor(top);
    const name = DIRS[((idx % DIRS.length) + DIRS.length) % DIRS.length]!;
    const y = yc + (i - f) * rowH, cen = Math.max(0, 1 - Math.abs(i - f) * 0.7);
    const size = Math.min(22 + 6 * cen, 470 / (name.length * 0.6));
    c.font = font(MONOM, size);
    c.fillStyle = cen > 0.7 ? GOLD : BONE; c.globalAlpha = a * (0.18 + 0.82 * Math.pow(cen, 1.5));
    c.fillText(name, x, y + 9);
  }
  c.restore();
  c.save(); c.globalAlpha = a;
  c.strokeStyle = rgb(GOLD, 0.85); c.lineWidth = 2.4; c.beginPath(); c.moveTo(x - 24, yc - 30); c.lineTo(x - 24, yc + 30); c.stroke();
  tagText(c, 'THE PROJECT\u2019S skycultures/ FOLDER', x - 24, 190, { size: 22, col: ASH, sp: 1.2 });
  tagText(c, '64 FOLDERS \u00B7 SOME ARE VARIANTS', x - 24, 776, { size: 22, col: ASH, a: 0.95, sp: 1.2 });
  tagText(c, 'OF ONE CULTURE', x - 24, 808, { size: 22, col: ASH, a: 0.95, sp: 1.2 });
  c.restore();
  const big = ease.outBack(clamp((t - k.tForty) / 0.35));
  if (big > 0.01) {
    c.save(); c.globalAlpha = clamp(big * 1.5) * a; c.translate(0, (1 - clamp(big)) * 24);
    c.font = font(SERIF, 200); c.fillStyle = BONE; c.shadowColor = rgb(GOLD, 0.6); c.shadowBlur = 36; c.fillText('40+', 96, 790);
    c.shadowBlur = 0; c.font = font(MONOB, 26); c.letterSpacing = '6px'; c.fillStyle = GOLD; c.fillText('SKY CULTURES', 100, 838);
    c.letterSpacing = '0px'; c.restore();
    tagText(c, 'THE WEBSITE: \u201CCONSTELLATIONS FOR 40+ DIFFERENT CULTURES\u201D', 100, 884, { size: 22, col: ASH, a: 0.95 * a * clamp(big), sp: 1.2 });
    glint(c, 468, 700, 70, GOLD, 0.9 * a);
  }
}
function partC(P: Plate, c: C, t: number, k: Ks) {
  // after the cut to the Potawatomi sky the grid lingers as a fading ghost
  const gh = clamp((t - (k.tNew - 0.06)) / 0.30);
  const a = clamp((t - (k.tHeres - 0.1)) / 0.2) * (1 - gh);
  if (a < 0.01) return;
  const gx = 26, x0 = (1920 - (3 * PW + 2 * gx)) / 2, ys = [88, 494];
  c.save(); c.globalAlpha = a;
  const gs = (1 + 0.03 * sine((t - k.tHeres) / (k.tNew - k.tHeres))) * (1 - 0.05 * ease.inOutCubic(gh));
  c.translate(960, 540); c.scale(gs, gs); c.translate(-960, -540);
  const bg = c.createRadialGradient(960, 470, 80, 960, 470, 1250);
  bg.addColorStop(0, 'rgba(11,20,48,1)'); bg.addColorStop(1, 'rgba(2,4,12,1)');
  c.fillStyle = bg; c.fillRect(-100, -100, 2120, 1280);
  for (let i = 0; i < 6; i++) {
    const ti = k.tHeres + i * 0.14;
    const u = clamp((t - ti) / 0.28), lu = ease.outCubic(clamp((t - ti - 0.1) / 0.45));
    if (u <= 0) continue;
    const hl = clamp(1 - Math.abs(t - (k.tHeres + 1.1 + i * 0.22)) / 0.35);   // one panel at a time lights up (the grid is the longest still-ish hold of the piece)
    panel(P, c, i, x0 + (i % 3) * (PW + gx), ys[Math.floor(i / 3)]!, u, lu, a, hl);
  }
  // the credit for the six figures (the full credits are in the description)
  tagText(c, 'FIGURES: STELLARIUM\u2019S SKY-CULTURE FILES  \u00B7  CC BY-SA 4.0 (EGYPTIAN: GPL-2.0)  \u00B7  CREDITS IN THE DESCRIPTION', x0, 62, { size: 22, col: ASH, a: 0.95 * clamp((t - k.tHeres - 0.3) / 0.4), sp: 1 });
  c.restore();
}
function partD(P: Plate, c: C, t: number, k: Ks) {
  const a = clamp((t - k.tNew) / 0.25);
  if (a < 0.01) return;
  const fish = P.data.meta.potawatomi_fisher;
  c.save(); c.globalAlpha = a;
  // the figure's stars get rings as the lines reach them
  const seen = new Set<number>();
  let j = 0;
  const u0 = ease.inOutCubic(clamp((t - (k.tNew + 0.4)) / 1.7));
  for (const ln of fish.lines) for (const h of ln) {
    if (seen.has(h)) continue;
    seen.add(h);
    const v = vec(P, h), p = v ? P.fr.proj(v) : null;
    j++;
    if (!p) continue;
    const u = ease.outCubic(clamp((u0 * 14 - j * 0.9) / 1.6));
    if (u <= 0) continue;
    c.strokeStyle = rgb(GOLD, 0.9 * u); c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 9 + (1 - u) * 12, 0, TAU); c.stroke();
  }
  const r = ease.outBack(clamp((t - (k.tNew + 0.30)) / 0.4));
  c.save(); c.translate(96, 150); c.scale(0.9 + 0.1 * r, 0.9 + 0.1 * r); c.globalAlpha = a * clamp(r * 1.5);
  c.fillStyle = GOLD; c.beginPath(); c.roundRect(0, 0, 440, 46, 23); c.fill();
  c.fillStyle = '#02040C'; c.font = font(MONOB, 22); c.letterSpacing = '4px'; c.fillText('NEW IN 26.3 \u00B7 SEP 2026', 28, 31); c.letterSpacing = '0px';
  c.restore();
  const w = ease.outCubic(clamp((t - (k.tPot - 0.05)) / 0.45));
  if (w > 0) {
    c.save(); c.globalAlpha = a * w; c.translate(0, (1 - w) * 22);
    c.font = font(SERIFI, 96); c.fillStyle = BONE; c.shadowColor = rgb(GOLD, 0.45); c.shadowBlur = 26; c.fillText('Potawatomi', 96, 290);
    c.shadowBlur = 0;
    c.restore();
    const l = ease.outCubic(clamp((t - (k.tPot + 0.55)) / 0.5));
    if (l > 0) {
      c.save(); c.globalAlpha = a * l;
      tagText(c, `THE ${fish.english.toUpperCase()}  \u00B7  ${(fish.native ?? '').toUpperCase()}  \u00B7  OVER URSA MAJOR`, 100, 338, { size: 22, col: GOLD, sp: 3 });
      tagText(c, 'FIGURE: THE PROJECT\u2019S OWN FILE', 100, 380, { size: 22, col: ASH, a: 0.95, sp: 1.2 });
      tagText(c, 'MADE BY THE POTAWATOMI STAR KNOWLEDGE PROJECT,', 100, 424, { size: 22, col: BONE, a: 0.95, sp: 1.2 });
      tagText(c, 'WHOSE TEAM ARE CITIZENS OF THE POKAGON BAND', 100, 456, { size: 22, col: BONE, a: 0.95, sp: 1.2 });
      tagText(c, 'OF POTAWATOMI  \u00B7  CC BY-SA 4.0', 100, 488, { size: 22, col: BONE, a: 0.95, sp: 1.2 });
      c.restore();
    }
    glint(c, 96 + measure('Potawatomi', SERIFI, 96) + 20, 232, 64, GOLD, 0.9 * a * w * (1 - clamp((t - k.tPot - 0.9) / 0.6)));
  }
  c.restore();
}
export function drawCultures(P: Plate, c: C, t: number) {
  const k = ks(P);
  if (t >= k.tNew) {
    if (t < k.tNew + 0.5) partC(P, c, t, k);
    partD(P, c, t, k);
    // the small mid-video subscribe reminder, in the quiet corner (about 58 % of the runtime)
    subscribe(c, t, k.tNew + 0.5, k.tNew + 3.1, { x: 1500, y: 840, s: 0.62, dark: true });
    return;
  }
  partA(P, c, t, k);
  partB(c, t, k);
  partC(P, c, t, k);
}
