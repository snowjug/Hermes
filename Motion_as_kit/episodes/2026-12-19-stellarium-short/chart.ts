// The star wheel's printed faces, drawn once on canvases: the paper chart (Hipparcos stars, stick figures, the precession circle with its thousand-year ticks) and the brass
// year ring (engraved ticks and numerals). Both textures are square: the disc / ring is inscribed, 1 world unit = N/2 px.
import { F, font, measure } from '@engine/type';
import { HEX } from '@engine/palette';
import { mulberry32, TAU } from '@engine/util';
import { CHART_R, DEG, PERIOD, UNIT, polePos, projectRaDec, eclipticPole } from '@ep/model';

export interface Chart {
  stars: [number, number, number][];
  hip: number[];
  named: Record<string, { name: string; ra: number; dec: number; v: number }>;
  figures: Record<string, number[][]>;
}

export const INK = HEX.ink, NAVY = HEX.ink2, GRAPH = HEX.graphite, ASH = HEX.ash, BONE = HEX.bone, VERM = HEX.signal, BRASS = HEX.ember, VERD = HEX.acid, WINE = HEX.blood;
const SERIF = F.serif(600), SERIF_I = F.serif(400, true), MONO = F.mono(400), MONO_M = F.mono(500);

const cv = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };

/** paper grain: mottling, fibres, a few foxing specks, the edge darkening */
function paper(c: CanvasRenderingContext2D, N: number) {
  const h = N / 2, rnd = mulberry32(7);
  c.fillStyle = BONE; c.fillRect(0, 0, N, N);
  // large soft mottling
  for (let i = 0; i < 70; i++) {
    const x = rnd() * N, y = rnd() * N, r = N * (0.05 + 0.16 * rnd());
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() < 0.5;
    g.addColorStop(0, dark ? 'rgba(150,120,70,0.055)' : 'rgba(255,250,235,0.07)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // fibres
  c.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * N, y = rnd() * N, a = rnd() * TAU, l = 14 + rnd() * 60;
    c.strokeStyle = rnd() < 0.5 ? 'rgba(120,95,55,0.05)' : 'rgba(255,255,248,0.09)';
    c.lineWidth = 1 + rnd() * 1.6;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  // grain
  const id = c.getImageData(0, 0, N, N);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = ((Math.imul(i + 12345, 2654435761) >>> 24) / 255 - 0.5) * 9;
    d[i]! += n; d[i + 1]! += n; d[i + 2]! += n * 0.9;
  }
  c.putImageData(id, 0, 0);
  // foxing
  for (let i = 0; i < 90; i++) {
    const a = rnd() * TAU, r = (0.25 + 0.72 * Math.sqrt(rnd())) * h, x = h + Math.cos(a) * r, y = h + Math.sin(a) * r, s = 2 + rnd() * 9;
    const g = c.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, 'rgba(150,100,50,0.16)'); g.addColorStop(1, 'rgba(150,100,50,0)');
    c.fillStyle = g; c.fillRect(x - s, y - s, 2 * s, 2 * s);
  }
  // aged edge
  const eg = c.createRadialGradient(h, h, h * 0.62, h, h, h);
  eg.addColorStop(0, 'rgba(120,85,40,0)'); eg.addColorStop(0.85, 'rgba(120,85,40,0.10)'); eg.addColorStop(1, 'rgba(90,60,25,0.32)');
  c.fillStyle = eg; c.fillRect(0, 0, N, N);
}

function arcText(c: CanvasRenderingContext2D, s: string, cx: number, cy: number, r: number, ang: number, size: number, fam: string, col: string, track: number, inward: boolean) {
  // s centred on the chart angle `ang` (radians, counter-clockwise from +x; canvas y is flipped); inward = the glyph tops point at the centre (reads left to right for a viewer on the outside)
  c.font = font(fam, size); c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const chars = Array.from(s), ws = chars.map((ch) => c.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
  let acc = -total / 2;
  chars.forEach((ch, i) => {
    const mid = acc + ws[i]! / 2; acc += ws[i]! + track;
    const a = ang + (inward ? 1 : -1) * (mid / r);
    c.save(); c.translate(cx + r * Math.cos(a), cy - r * Math.sin(a)); c.rotate(inward ? -a - Math.PI / 2 : -a + Math.PI / 2); c.fillText(ch, 0, 0); c.restore();
  });
}

export function drawChart(chart: Chart, N: number): HTMLCanvasElement {
  const canvas = cv(N), c = canvas.getContext('2d')!;
  const h = N / 2, S = h;   // px per world unit
  const P = (x: number, y: number): [number, number] => [h + x * S, h - y * S];
  paper(c, N);
  const px = (z: number) => z * (N / 4096);   // drawing sizes are authored for 4096
  c.save(); c.beginPath(); c.arc(h, h, S * 0.9995, 0, TAU); c.clip();

  // rim, margin rules, hour ticks and numbers
  const ring = (rho: number, col: string, lw: number, a = 1) => { c.strokeStyle = col; c.globalAlpha = a; c.lineWidth = px(lw); c.beginPath(); c.arc(h, h, rho * S, 0, TAU); c.stroke(); c.globalAlpha = 1; };
  ring(CHART_R, NAVY, 5.5); ring(CHART_R + 0.012, NAVY, 1.8); ring(CHART_R + 0.092, NAVY, 2.4); ring(CHART_R + 0.098, NAVY, 1.2, 0.8);
  for (let k = 0; k < 288; k++) {   // one tick per 5 minutes of right ascension
    const a = (k / 288) * TAU, major = k % 12 === 0, mid = k % 4 === 0;
    const r0 = CHART_R + 0.012, r1 = r0 + (major ? 0.05 : mid ? 0.03 : 0.018);
    c.strokeStyle = NAVY; c.lineWidth = px(major ? 4 : 2); c.globalAlpha = major ? 1 : 0.8;
    c.beginPath(); c.moveTo(h + Math.sin(a) * r0 * S, h - Math.cos(a) * r0 * S); c.lineTo(h + Math.sin(a) * r1 * S, h - Math.cos(a) * r1 * S); c.stroke();
  }
  c.globalAlpha = 1;
  for (let k = 0; k < 24; k++) {   // RA hour k: 18h at the top, growing clockwise
    const a = ((k - 18) / 24) * TAU + TAU, xr = Math.sin(a), yr = Math.cos(a);
    const rr = CHART_R + 0.067, lower = yr < -0.02;
    c.save(); c.translate(h + xr * rr * S, h - yr * rr * S); c.rotate(Math.atan2(xr, yr) + (lower ? Math.PI : 0));
    c.font = font(SERIF, px(58)); c.fillStyle = NAVY; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(`${k}h`, 0, 0); c.restore();
  }

  // declination circles and hour lines
  for (const dec of [80, 70, 60, 50, 40]) {
    const rho = ((90 - dec) / 55) * CHART_R;
    ring(rho, VERD, dec % 30 === 0 ? 2.6 : 1.9, dec === 60 ? 0.7 : 0.5);
    c.font = font(SERIF_I, px(46)); c.fillStyle = NAVY; c.globalAlpha = 0.8; c.textAlign = 'center'; c.textBaseline = 'middle';
    const da = (200 / 180) * Math.PI, lx = h + Math.sin(da) * rho * S, ly = h - Math.cos(da) * rho * S;
    c.save(); c.translate(lx, ly); c.rotate(da - Math.PI); c.fillText(`${dec}°`, 0, 0); c.restore(); c.globalAlpha = 1;
  }
  for (let k = 0; k < 24; k++) {
    const a = ((k - 18) / 24) * TAU + TAU, r0 = ((90 - 80) / 55) * CHART_R * 0.55, r1 = CHART_R;
    c.strokeStyle = VERD; c.globalAlpha = k % 6 === 0 ? 0.65 : k % 3 === 0 ? 0.42 : 0.26; c.lineWidth = px(k % 6 === 0 ? 2.8 : 1.6);
    c.beginPath(); c.moveTo(h + Math.sin(a) * r0 * S, h - Math.cos(a) * r0 * S); c.lineTo(h + Math.sin(a) * r1 * S, h - Math.cos(a) * r1 * S); c.stroke();
  }
  c.globalAlpha = 1;

  // the precession circle: a dashed guide in vermilion with a tick every 1,000 years and a number every 5,000 (years after the chart's epoch)
  {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 720; i++) pts.push(polePos((i / 720) * PERIOD));
    c.save(); c.strokeStyle = VERM; c.globalAlpha = 0.5; c.lineWidth = px(4.2); c.setLineDash([px(26), px(20)]); c.lineCap = 'butt';
    c.beginPath(); pts.forEach(([x, y], i) => { const [qx, qy] = P(x, y); i ? c.lineTo(qx, qy) : c.moveTo(qx, qy); }); c.stroke(); c.restore();
    const [ex, ey] = eclipticPole();
    for (let k = 0; k <= 25; k++) {
      const t = k * 1000, [x, y] = polePos(t), [x2, y2] = polePos(t + 6);
      let tx = x2 - x, ty = y2 - y; const tl = Math.hypot(tx, ty); tx /= tl; ty /= tl;   // tangent; the normal points away from the circle's centre
      let nx = -ty, ny = tx; if ((x - ex) * nx + (y - ey) * ny < 0) { nx = -nx; ny = -ny; }
      const big = k % 5 === 0, L = big ? 0.034 : 0.019;
      const [qx, qy] = P(x, y);
      c.strokeStyle = VERM; c.globalAlpha = 0.9; c.lineWidth = px(big ? 4.5 : 3);
      c.beginPath(); c.moveTo(qx - nx * L * S * 0.55, qy + ny * L * S * 0.55); c.lineTo(qx + nx * L * S, qy - ny * L * S); c.stroke();
      if (big) {
        const [lx, ly] = P(x + nx * 0.075, y + ny * 0.075);
        c.font = font(SERIF, px(60)); c.fillStyle = VERM; c.textAlign = 'center'; c.textBaseline = 'middle'; c.globalAlpha = 0.95;
        c.fillText(k === 0 ? '0' : `${k}k`, lx, ly);
      }
    }
    c.globalAlpha = 1;
  }

  // stick figures
  c.lineCap = 'round'; c.lineJoin = 'round';
  const at = new Map<number, [number, number]>();
  chart.hip.forEach((hp, i) => { const s = chart.stars[i]!; at.set(hp, projectRaDec(s[0], s[1])); });
  c.strokeStyle = NAVY; c.globalAlpha = 0.92; c.lineWidth = px(6.6);
  const centroid: Record<string, [number, number]> = {};
  for (const [name, lines] of Object.entries(chart.figures)) {
    let sx = 0, sy = 0, n = 0;
    for (const ln of lines) {
      c.beginPath();
      ln.forEach((hp, i) => { const p = at.get(hp)!; const [qx, qy] = P(p[0], p[1]); i ? c.lineTo(qx, qy) : c.moveTo(qx, qy); sx += p[0]; sy += p[1]; n++; });
      c.stroke();
    }
    centroid[name] = [sx / n, sy / n];
  }
  c.globalAlpha = 1;

  // stars: faint first (Polaris is drawn last, as a star of its own)
  const order = chart.stars.map((s, i) => i).sort((a, b) => chart.stars[b]![2] - chart.stars[a]![2]);
  for (const i of order) {
    if (chart.hip[i] === 11767) continue;
    const [ra, dec, v] = chart.stars[i]!;
    const [x, y] = projectRaDec(ra, dec);
    if (Math.hypot(x, y) > CHART_R + 0.004) continue;
    const [qx, qy] = P(x, y), r = px(2.3 + Math.max(0, 6.4 - v) * 1.95);
    c.fillStyle = INK; c.globalAlpha = v > 5 ? 0.82 : 0.95;
    c.beginPath(); c.arc(qx, qy, r, 0, TAU); c.fill(); c.globalAlpha = 1;
    if (v < 3.3) { c.strokeStyle = INK; c.lineWidth = px(2.1); c.beginPath(); c.arc(qx, qy, r + px(7 + (3.3 - v) * 2), 0, TAU); c.stroke(); }
    if (v < 1.8) {
      const L = r * 3.6; c.lineWidth = px(2.2);
      c.beginPath(); c.moveTo(qx - L, qy); c.lineTo(qx + L, qy); c.moveTo(qx, qy - L); c.lineTo(qx, qy + L); c.stroke();
    }
  }
  // Polaris, the hero star: an eight-pointed navy star in a fine brass ring, its name engraved in italic beside it (what the pole leaves behind)
  {
    const n = chart.named['11767']!, [x, y] = projectRaDec(n.ra, n.dec), [qx, qy] = P(x, y);
    c.save(); c.translate(qx, qy);
    c.fillStyle = INK; c.globalAlpha = 1; c.beginPath();
    for (let j = 0; j < 16; j++) {
      const a = (j * Math.PI) / 8 - Math.PI / 2, rr = j % 2 ? px(8) : j % 4 === 0 ? px(50) : px(32);
      j ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath(); c.fill();
    c.fillStyle = BONE; c.beginPath(); c.arc(0, 0, px(4.5), 0, TAU); c.fill();
    c.strokeStyle = BRASS; c.lineWidth = px(3.6); c.beginPath(); c.arc(0, 0, px(60), 0, TAU); c.stroke();
    c.strokeStyle = INK; c.globalAlpha = 0.5; c.lineWidth = px(1.2); c.beginPath(); c.arc(0, 0, px(66), 0, TAU); c.stroke(); c.globalAlpha = 1;
    c.font = font(SERIF_I, px(80)); c.fillStyle = NAVY; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('Polaris', px(212), px(30));
    c.restore();
  }
  // names of the figures, set where the figure sits (italic caps)
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = NAVY; c.globalAlpha = 0.85;
  for (const [name, p] of Object.entries(centroid)) {
    let [x, y] = p;
    const off: Record<string, [number, number]> = { 'Ursa Minor': [0.02, -0.075], Draco: [-0.05, 0.1], Cepheus: [0.1, 0.0], Cygnus: [0.12, -0.06], Lyra: [0.0, 0.06], Cassiopeia: [0.1, -0.05], 'Ursa Major': [0.0, 0.14] };
    const o = off[name] ?? [0, 0]; x += o[0]; y += o[1];
    const [qx, qy] = P(x, y);
    c.font = font(SERIF_I, px(64)); c.fillText(name, qx, qy);
  }
  c.globalAlpha = 1;

  // the title on the near margin and a tiny cross at the J2000 pole
  arcText(c, 'NORTH POLAR STAR CHART · EPOCH 2000 · SIMPLIFIED MODEL', h, h, (CHART_R + 0.0465) * S, -Math.PI / 2, px(44), SERIF, NAVY, px(7), true);
  c.restore();
  const [cx0, cy0] = P(0, 0);
  c.strokeStyle = NAVY; c.lineWidth = px(2.4); c.globalAlpha = 0.9;
  c.beginPath(); c.moveTo(cx0 - px(44), cy0); c.lineTo(cx0 - px(14), cy0); c.moveTo(cx0 + px(14), cy0); c.lineTo(cx0 + px(44), cy0); c.moveTo(cx0, cy0 - px(44)); c.lineTo(cx0, cy0 - px(14)); c.moveTo(cx0, cy0 + px(14)); c.lineTo(cx0, cy0 + px(44)); c.stroke();
  c.globalAlpha = 1;
  void DEG; void UNIT; void measure; void MONO; void MONO_M; void ASH; void GRAPH; void WINE; void BRASS;
  return canvas;
}

/** the year ring: a brass annulus (inner r 1.06, outer r 1.22 world units) engraved with ticks every 250 years and the thousands 0..25 (counter-clockwise from the index at the front) */
export const RING_IN = 1.06, RING_OUT = 1.22;
export function drawRing(N: number): { map: HTMLCanvasElement; bump: HTMLCanvasElement; rough: HTMLCanvasElement } {
  const map = cv(N), bump = cv(N), rough = cv(N);
  const c = map.getContext('2d')!, b = bump.getContext('2d')!, r = rough.getContext('2d')!;
  const h = N / 2, S = h / RING_OUT;   // px per world unit
  const rnd = mulberry32(11);
  // brass: a slightly warm base with concentric brushing
  c.fillStyle = '#B98F40'; c.fillRect(0, 0, N, N);
  b.fillStyle = '#808080'; b.fillRect(0, 0, N, N);
  r.fillStyle = '#5a5a5a'; r.fillRect(0, 0, N, N);
  for (let i = 0; i < 2600; i++) {
    const rho = RING_IN + (RING_OUT - RING_IN) * rnd(), a0 = rnd() * TAU, da = 0.1 + rnd() * 0.9;
    const v = rnd();
    c.strokeStyle = v < 0.5 ? `rgba(255,226,160,${0.04 + 0.05 * rnd()})` : `rgba(70,40,5,${0.03 + 0.05 * rnd()})`;
    c.lineWidth = 0.8 + rnd() * 1.4;
    c.beginPath(); c.arc(h, h, rho * S, a0, a0 + da); c.stroke();
  }
  const engrave = (fn: (c2: CanvasRenderingContext2D, ink: string) => void) => {
    fn(c, 'rgba(38,22,4,0.92)');     // engraved colour
    fn(b, 'rgba(0,0,0,0.9)');        // low in the bump map
    fn(r, 'rgba(255,255,255,0.7)');  // rougher
  };
  // the two tracks and the divisions
  engrave((g, ink) => {
    g.strokeStyle = ink; g.lineCap = 'butt';
    for (const [rho, lw] of [[RING_OUT - 0.012, 3], [RING_OUT - 0.04, 2], [RING_IN + 0.012, 3.4], [RING_IN + 0.052, 2]] as [number, number][]) { g.lineWidth = lw * (N / 2048); g.beginPath(); g.arc(h, h, rho * S, 0, TAU); g.stroke(); }
    const per = PERIOD / 360;   // years per degree
    void per;
    for (let k = 0; k < 104; k++) {   // every 250 years = 3.49 degrees; the index mark (year 0) at the front (-90 degrees), numbers counter-clockwise
      if (k % 4 === 0) continue;      // the thousands carry their numerals: a tick through a numeral strikes it out, so the numeral is the mark
      const a = -Math.PI / 2 + (k * 250) / PERIOD * TAU, major = k % 2 === 0;   // the long ticks are the 500s
      const r0 = RING_OUT - 0.04, r1 = r0 - (major ? 0.062 : 0.032);
      g.lineWidth = (major ? 4.2 : 2.4) * (N / 2048);
      g.beginPath(); g.moveTo(h + Math.cos(a) * r0 * S, h - Math.sin(a) * r0 * S); g.lineTo(h + Math.cos(a) * r1 * S, h - Math.sin(a) * r1 * S); g.stroke();
    }
    for (let k = 0; k <= 25; k++) {
      const a = -Math.PI / 2 + (k * 1000) / PERIOD * TAU, rr = RING_IN + 0.088;
      g.save(); g.translate(h + Math.cos(a) * rr * S, h - Math.sin(a) * rr * S); g.rotate(-a - Math.PI / 2);
      g.font = font(SERIF, 58 * (N / 2048)); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(k), 0, 0); g.restore();
    }
  });
  return { map, bump, rough };
}
