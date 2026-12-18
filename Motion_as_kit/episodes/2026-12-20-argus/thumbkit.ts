// Thumbnail pieces shared by the two concepts (see scenes/thumb.ts and scenes/thumb2.ts). Drawn in the 2D layer over a dimmed wall of monitors.
import { F, font, measure } from '@engine/type';
import { logo, stepChart, series, U } from '@ep/argusui';
import { BONE, CYAN, REC, OSD, DISPM, DISPW, MONOB, MONOX, TAU, rr, lab, rgb, hash, FIVE } from '@ep/look';

type C = CanvasRenderingContext2D;

/** big heavy text with a dark outline and a coloured glow */
export function slam(c: C, s: string, x: number, y: number, size: number, o: { fam?: string; col?: string; glow?: string; align?: CanvasTextAlign; sp?: number; out?: number } = {}) {
  const fam = o.fam ?? DISPM;
  c.save(); c.font = font(fam, size); c.letterSpacing = `${o.sp ?? 2}px`; c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
  c.lineWidth = size * (o.out ?? 0.12); c.strokeStyle = 'rgba(2,4,7,0.96)'; c.strokeText(s, x, y);
  c.shadowColor = o.glow ?? CYAN; c.shadowBlur = size * 0.22; c.fillStyle = o.col ?? BONE; c.fillText(s, x, y);
  c.restore();
}

/** the Argus wordmark: the dot-matrix logo and the name */
export function wordmark(c: C, x: number, y: number, size: number) {
  logo(c, x, y - size * 0.82, size * 0.92, 1, 0.5);
  slam(c, 'ARGUS', x + size * 1.08, y, size, { fam: DISPW, sp: 4, out: 0.1 });
}

export function freeChip(c: C, cx: number, cy: number, size = 74) {
  c.save(); c.font = font(MONOB, size); c.letterSpacing = '5px';
  const w = c.measureText('FREE').width + size * 1.1, h = size * 1.5;
  c.fillStyle = OSD; rr(c, cx - w / 2, cy - h / 2, w, h, h / 2); c.fill();
  c.fillStyle = '#0A0D10'; c.textAlign = 'center'; c.fillText('FREE', cx + 3, cy + size * 0.34);
  c.restore();
}

/** a big eye whose iris is a polar CPU chart with one red spike (concept B) */
export function chartEye(c: C, cx: number, cy: number, rw: number, o: { spike?: number; look?: [number, number] } = {}) {
  const rh = rw * 0.5, [lx, ly] = o.look ?? [0, 0];
  c.save(); c.translate(cx, cy);
  c.beginPath(); c.moveTo(-rw, 0); c.quadraticCurveTo(0, -rh * 1.9, rw, 0); c.quadraticCurveTo(0, rh * 1.9, -rw, 0); c.closePath();
  c.fillStyle = '#05080C'; c.fill();
  c.save(); c.clip();
  const ir = rh * 1.02, ix = lx * rw * 0.12, iy = ly * rh * 0.12;
  const g = c.createRadialGradient(ix, iy, ir * 0.25, ix, iy, ir); g.addColorStop(0, '#0B1B26'); g.addColorStop(0.55, '#0F3A4C'); g.addColorStop(1, CYAN);
  c.fillStyle = g; c.beginPath(); c.arc(ix, iy, ir, 0, TAU); c.fill();
  // the polar chart: a ring of spokes whose length follows a CPU trace; one spoke is the freeze (72 thick spokes: 120 hairlines turn into a sunburst at feed sizes)
  const spokes = 72, spike = o.spike ?? 0.25;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU - Math.PI / 2, base = 0.52 + 0.1 * hash(i, 3) + 0.05 * Math.sin(i * 0.8);
    const hot = Math.abs(i / spokes - spike) < 0.004;
    const rr1 = ir * (hot ? 1.62 : base + 0.12 * hash(i, 9)), r0 = ir * 0.4;
    c.strokeStyle = hot ? REC : 'rgba(190,245,255,0.88)'; c.lineWidth = hot ? 26 : 9; c.lineCap = 'round';
    if (hot) { c.shadowColor = REC; c.shadowBlur = 36; }
    c.beginPath(); c.moveTo(ix + Math.cos(a) * r0, iy + Math.sin(a) * r0); c.lineTo(ix + Math.cos(a) * rr1, iy + Math.sin(a) * rr1); c.stroke(); c.shadowBlur = 0;
    // the freeze is marked with a ring at the end of its spoke
    if (hot) { c.lineWidth = 14; c.shadowColor = REC; c.shadowBlur = 28; c.beginPath(); c.arc(ix + Math.cos(a) * rr1, iy + Math.sin(a) * rr1, ir * 0.15, 0, TAU); c.stroke(); c.shadowBlur = 0; }
  }
  c.fillStyle = '#000'; c.beginPath(); c.arc(ix, iy, ir * 0.36, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(ix - ir * 0.14, iy - ir * 0.16, ir * 0.07, 0, TAU); c.fill();
  c.restore();
  c.strokeStyle = BONE; c.lineWidth = rw * 0.026; c.lineJoin = 'round'; c.shadowColor = CYAN; c.shadowBlur = 40;
  c.beginPath(); c.moveTo(-rw, 0); c.quadraticCurveTo(0, -rh * 1.9, rw, 0); c.quadraticCurveTo(0, rh * 1.9, -rw, 0); c.closePath(); c.stroke();
  c.restore();
}

/** a CRT monitor panel with the thirty-day chart and the red spike (concept A) */
export function spikeMonitor(c: C, x: number, y: number, w: number, h: number) {
  c.save(); c.translate(x, y);
  c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = 50; c.fillStyle = '#0A0F14'; rr(c, -26, -26, w + 52, h + 52, 30); c.fill(); c.shadowBlur = 0;
  c.strokeStyle = 'rgba(160,190,210,0.3)'; c.lineWidth = 4; rr(c, -26, -26, w + 52, h + 52, 30); c.stroke();
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0C1B26'); g.addColorStop(1, '#060E15'); c.fillStyle = g; rr(c, 0, 0, w, h, 12); c.fill();
  c.save(); rr(c, 0, 0, w, h, 12); c.clip();
  const v = series(19, [{ at: 18, h: 0.3, w: 1 }, { at: 41, h: 0.42, w: 1.1 }, { at: 63, h: 0.26, w: 1 }, { at: 86, h: 0.34, w: 1 }, { at: 109, h: 0.3, w: 1 }, { at: 132, h: 0.2, w: 1 }, { at: 111, h: 0.9, w: 1.3 }], 0.1);
  c.strokeStyle = 'rgba(120,160,185,0.16)'; c.lineWidth = 2; for (let k = 1; k < 5; k++) { c.beginPath(); c.moveTo(0, (k / 5) * h); c.lineTo(w, (k / 5) * h); c.stroke(); }
  stepChart(c, v, 30, 40, w - 60, h - 70, { lw: 7, fill: 0.24, col: CYAN });
  // the freeze itself in red: the same trace clipped to a band around the tall spike
  c.save(); c.beginPath(); c.rect(30 + (111 / 150) * (w - 60) - 26, 0, 78, h); c.clip();
  stepChart(c, v, 30, 40, w - 60, h - 70, { lw: 9, fill: 0.0, col: REC });
  c.restore();
  c.restore();
  // the ring on the spike
  const sx = 30 + ((111 + 0.5) / 150) * (w - 60), sy = 40 + (h - 70) * (1 - 0.97);
  c.strokeStyle = REC; c.lineWidth = 12; c.shadowColor = REC; c.shadowBlur = 40; c.beginPath(); c.arc(sx, sy + 40, 64, 0, TAU); c.stroke(); c.shadowBlur = 0;
  lab(c, '30 DAYS AGO', 30, h + 4 - 14, 22, MONOB, rgb('#8E9BA6', 1), { sp: 4 });
  lab(c, 'NOW', w - 30, h + 4 - 14, 22, MONOB, rgb('#EEF2F5', 1), { align: 'right', sp: 4 });
  c.restore();
  void U; void F; void measure; void MONOX; void FIVE;
}
