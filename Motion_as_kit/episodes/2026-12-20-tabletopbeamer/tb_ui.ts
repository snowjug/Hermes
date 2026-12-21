// TableTop Beamer video: the 2D overlay toolkit (screen space). Callouts with leader lines to 3D anchors, chips, the title lockup, the DLP micro-mirror chip,
// detection boxes, the stat bar, and recreations of the dashboard / phone / terminal (every recreated UI is the channel's own ILLUSTRATION, never the project's footage).
import { F, font, measure } from '@engine/type';
import { clamp, ease, lerp, hash, TAU } from '@engine/util';
import { rr, lab, txt, rgb } from '@kit/_ui';

type C = CanvasRenderingContext2D;
export const BONE = '#F4EFE4', SIG = '#FF6B1F', EMBER = '#FFC768', MINT = '#34E7A9', ASH = '#97A1B3', INK = '#06070B', INK2 = '#0F131B', GRAPH = '#3C4452', BLOOD = '#A5280F';
export const DISP = F.archivo(100, 800), DISPW = F.archivo(125, 900), DISPN = F.archivo(75, 700), DISPM = F.archivo(100, 500), MONO = F.mono(500), MONOB = F.mono(600), MONOX = F.mono(700);
export const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const pr = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / (b - a)));
/** a pop-in: outBack over d s, 0 before t0. `ov` = the overshoot (a hero pop is slower and bigger, a minor chip quick and small), `s0` = the start value (0.6 = no zero-size first frame) */
export const pop = (t: number, t0: number, d = 0.35, ov = 1.9, s0 = 0) => (t < t0 ? 0 : s0 + (1 - s0) * ease.outBack(clamp((t - t0) / d), ov));
/** a 0..1 window that rises over fi from a and falls over fo ending at b */
export const win = (t: number, a: number, b: number, fi = 0.2, fo = 0.25) => clamp((t - a) / fi) * clamp((b - t) / fo);

/** a rounded translucent plate with a hairline border */
export function plate(c: C, x: number, y: number, w: number, h: number, o: { r?: number; fill?: string; line?: string; lw?: number; a?: number } = {}) {
  c.save(); c.globalAlpha *= o.a ?? 1;
  rr(c, x, y, w, h, o.r ?? 10); c.fillStyle = o.fill ?? 'rgba(8,10,15,0.74)'; c.fill();
  if (o.line) { c.strokeStyle = o.line; c.lineWidth = o.lw ?? 1.6; c.stroke(); }
  c.restore();
}

/** a pill chip centred at (cx, cy); returns its width */
export function chip(c: C, s: string, cx: number, cy: number, o: { size?: number; col?: string; fill?: string; line?: string; a?: number; k?: number; fam?: string; sp?: number } = {}) {
  const size = o.size ?? 24, fam = o.fam ?? MONOB, sp = o.sp ?? size * 0.1, k = o.k ?? 1, tw = measure(s, fam, size, sp), w = tw + size * 1.5, h = size * 1.85;
  c.save(); c.translate(cx, cy); c.scale(k, k); c.globalAlpha *= o.a ?? 1;
  rr(c, -w / 2, -h / 2, w, h, h / 2); c.fillStyle = o.fill ?? 'rgba(8,10,15,0.8)'; c.fill();
  if (o.line) { c.strokeStyle = o.line; c.lineWidth = 2; c.stroke(); }
  lab(c, s, 0, size * 0.34, size, fam, o.col ?? BONE, { align: 'center', sp });
  c.restore();
  return w * k;
}

/**
 * A callout: a ring on the anchor (ax, ay), a leader line to a plate at (bx, by) (left-top), a title and an optional second line.
 * k = 0..1 reveal (the line draws, the plate fades in).
 */
export function callout(c: C, ax: number, ay: number, bx0: number, by0: number, title: string, o: { sub?: string; k?: number; col?: string; w?: number; size?: number; ring?: number; t?: number; align?: 'left' | 'right' } = {}) {
  const k = o.k ?? 1; if (k <= 0.001) return;
  if (ax < -80 || ax > 2000 || ay < -80 || ay > 1160) return; // the thing it points at is out of frame
  const col = o.col ?? MINT, size = o.size ?? 34, sub = o.sub, ss = Math.max(28, size * 0.82), tw = Math.max(measure(title, MONOB, size, size * 0.08), sub ? measure(sub, MONO, ss, 0.6) : 0);
  const w = o.w ?? tw + 64, h = sub ? size * 2.5 : size * 1.8, t = o.t ?? 0;
  // the plate stays inside the frame (56 px margins) and above the caption band
  const bx = clamp(bx0, 56, 1920 - w - 56), by = clamp(by0, 56, 1080 - h - 130);
  c.save();
  const a0 = c.globalAlpha; // the caller's group alpha: a callout inside a fading group fades with it
  const lk = pr(k, 0, 0.6, ease.outCubic), pk = pr(k, 0.35, 1, ease.outCubic);
  // the ring
  const R = (o.ring ?? 16) * (1 + 0.12 * Math.sin(t * 5.0)), rk = Math.max(0, ease.outBack(clamp(k * 1.6), 1.7));
  c.strokeStyle = col; c.lineWidth = 2.6; c.globalAlpha = a0 * clamp(k * 3);
  c.beginPath(); c.arc(ax, ay, R * rk, 0, TAU); c.stroke();
  c.fillStyle = col; c.beginPath(); c.arc(ax, ay, 4.2, 0, TAU); c.fill();
  // the leader: anchor -> elbow -> plate
  const ex = bx + (o.align === 'right' ? w : 0), ey = by + h / 2;
  const mx = lerp(ax, ex, 0.5);
  c.globalAlpha = a0 * lk; c.strokeStyle = col; c.lineWidth = 2.2; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(ax, ay); c.lineTo(mx, ay); c.lineTo(ex, ey);
  // draw only the first lk of the polyline
  c.setLineDash([2000]); c.lineDashOffset = 2000 * (1 - lk); c.stroke(); c.setLineDash([]);
  // the plate
  c.globalAlpha = a0 * pk;
  const py = by + (1 - pk) * 10;
  plate(c, bx, py, w, h, { fill: 'rgba(7,9,14,0.84)', line: rgb(col, 0.9), lw: 2 });
  c.fillStyle = col; c.fillRect(bx, py + 8, 5, h - 16);
  lab(c, title, bx + 22, py + (sub ? size * 1.1 : size * 1.22), size, MONOB, BONE, { sp: size * 0.08 });
  if (sub) lab(c, sub, bx + 22, py + size * 2.0, ss, MONO, rgb(ASH, 0.95), { sp: 0.6 });
  c.restore();
}

/** a bare ring on (ax, ay) with a leader that grows from (bx, by); k = 0..1 reveal */
export function leader(c: C, bx: number, by: number, ax: number, ay: number, k: number, o: { col?: string; ring?: number; t?: number } = {}) {
  if (k <= 0.001) return;
  const col = o.col ?? MINT, R = (o.ring ?? 22) * (1 + 0.1 * Math.sin((o.t ?? 0) * 5.0)), rk = Math.max(0, ease.outBack(clamp((k - 0.25) * 2), 1.7)), lk = pr(k, 0, 0.7, ease.outCubic);
  const d = Math.hypot(ax - bx, ay - by) || 1, ex = ax - (ax - bx) / d * R, ey = ay - (ay - by) / d * R;
  c.save(); c.strokeStyle = col; c.lineWidth = 2.4; c.lineCap = 'round'; c.globalAlpha *= clamp(k * 3);
  c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + (ex - bx) * lk, by + (ey - by) * lk); c.stroke();
  c.beginPath(); c.arc(ax, ay, R * rk, 0, TAU); c.stroke();
  c.fillStyle = col; c.beginPath(); c.arc(ax, ay, 4, 0, TAU); c.fill();
  c.restore();
}

/** a detection box (mint corner ticks) with a small label tab above it */
export function bbox(c: C, x: number, y: number, w: number, h: number, label: string, k: number, o: { col?: string; size?: number } = {}) {
  if (k <= 0.001) return;
  const col = o.col ?? MINT, size = o.size ?? 17, g = ease.outCubic(clamp(k));
  const s = 1 + (1 - g) * 0.25, cx = x + w / 2, cy = y + h / 2, W = w * s, H = h * s, L = Math.min(W, H) * 0.28;
  c.save(); c.globalAlpha *= clamp(k * 3); c.translate(cx, cy);
  c.strokeStyle = rgb(col, 0.28); c.lineWidth = 1.6; c.strokeRect(-W / 2, -H / 2, W, H);
  c.strokeStyle = col; c.lineWidth = 3.4; c.lineCap = 'square';
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
    c.beginPath(); c.moveTo(sx * W / 2, sy * (H / 2 - L)); c.lineTo(sx * W / 2, sy * H / 2); c.lineTo(sx * (W / 2 - L), sy * H / 2); c.stroke();
  }
  if (label) {
    const tw = measure(label, MONOB, size, size * 0.1) + 16;
    c.fillStyle = col; c.fillRect(-W / 2, -H / 2 - size - 10, tw, size + 8);
    lab(c, label, -W / 2 + 8, -H / 2 - 9, size, MONOB, INK, { sp: size * 0.1 });
  }
  c.restore();
}

/** projector-light type: bone fill, a soft halo, optional per-letter reveal and (sw 0..1, after the reveal) a light sweep along the letters. Returns the width. */
export function lightText(c: C, s: string, x: number, y: number, size: number, fam: string, o: { col?: string; halo?: string; a?: number; sp?: number; k?: number; align?: CanvasTextAlign; glow?: number; sw?: number } = {}) {
  const sp = o.sp ?? 0, w = measure(s, fam, size, sp), k = o.k ?? 1;
  const x0 = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
  c.save(); c.globalAlpha *= o.a ?? 1; c.font = font(fam, size); c.letterSpacing = `${sp}px`; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  let cx = x0;
  const n = s.length, D = n > 1 ? 0.4 : 1, S = n > 1 ? (1 - D) / (n - 1) : 0; // each letter animates for D of the reveal, staggered by S
  for (let i = 0; i < n; i++) {
    const ch = s[i]!, cw = measure(ch, fam, size, sp), kk = k >= 1 ? 1 : clamp((k - S * i) / D, 0, 1);
    if (kk > 0) {
      const e = ease.outCubic(kk), ob = ease.outBack(kk, 1.6);
      c.save(); c.globalAlpha *= clamp(e * 1.6); c.translate(cx + cw / 2, y); c.scale(1, 0.55 + 0.45 * ob); c.translate(-cw / 2, (1 - ob) * size * 0.3);
      c.shadowColor = o.halo ?? 'rgba(255,200,120,0.85)'; c.shadowBlur = (o.glow ?? 26) * e; c.fillStyle = o.col ?? BONE; c.fillText(ch, 0, 0);
      c.shadowBlur = 0; c.fillText(ch, 0, 0); c.restore();
    }
    if (o.sw !== undefined && o.sw > 0 && o.sw < 1 && k >= 1) {   // the sweep: a band of white light runs along the finished word, each letter flares as it passes
      const bw = Math.exp(-Math.pow((cx + cw / 2 - (x0 + (-0.25 + 1.5 * o.sw) * w)) / (w * 0.17), 2));
      if (bw > 0.03) { c.save(); c.globalAlpha *= bw; c.fillStyle = '#FFFFFF'; c.shadowColor = o.halo ?? 'rgba(255,200,120,0.95)'; c.shadowBlur = 46; c.fillText(ch, cx, y); c.fillText(ch, cx, y); c.restore(); }
    }
    cx += cw;
  }
  c.letterSpacing = '0px'; c.restore();
  return w;
}

/** a DLP micro-mirror array: `pat(col,row)` says whether a mirror is lit (tilted toward the lens); `ph` 0..1 animates the tilt; `tt` shimmers */
export function dlpChip(c: C, x: number, y: number, w: number, h: number, cols: number, rows: number, pat: (cx: number, cy: number) => number, ph: number, tt: number) {
  const cw = w / cols, ch = h / rows;
  c.save(); rr(c, x - 22, y - 22, w + 44, h + 44, 18); c.fillStyle = '#0d1016'; c.fill(); c.strokeStyle = '#2b323f'; c.lineWidth = 3; c.stroke();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = '#05070a'; c.fillRect(x, y, w, h);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const px = x + i * cw, py = y + j * ch;
    // the wave: mirrors flip toward their target as the front (ph) passes
    const front = (i / cols + j / rows * 0.6) / 1.6, flip = clamp((ph - front) * 6);
    const lit = pat(i / cols, j / rows) > 0.5 ? 1 : 0, tilt = lerp(0.5, lit, flip);
    const sh = (hash(i, j, 3) - 0.5) * 0.06;
    const a = 0.10 + 0.9 * tilt + sh;
    const g = c.createLinearGradient(px, py, px + cw, py + ch);
    if (tilt > 0.5) { g.addColorStop(0, `rgba(255,248,230,${clamp(a)})`); g.addColorStop(1, `rgba(255,214,150,${clamp(a * 0.85)})`); }
    else { g.addColorStop(0, `rgba(36,44,60,${clamp(0.9 - tilt * 0.4)})`); g.addColorStop(1, 'rgba(8,10,14,0.95)'); }
    c.fillStyle = g;
    const pad = cw * 0.11; c.fillRect(px + pad, py + pad, cw - pad * 2, ch - pad * 2);
    if (tilt > 0.5 && Math.sin(tt * 3 + i * 0.7 + j) > 0.93) { c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(px + cw * 0.3, py + ch * 0.3, cw * 0.2, ch * 0.2); }
  }
  c.restore();
}

/** a segmented bar of n ticks: the first `ok` are mint, the rest dark red; k reveals them from the left */
export function tickBar(c: C, x: number, y: number, w: number, h: number, n: number, ok: number, k: number) {
  const tw = w / n, shown = n * clamp(k), a0 = c.globalAlpha; // the caller's group alpha is kept (and restored) so a fading card fades whole
  c.fillStyle = 'rgba(244,239,228,0.13)'; for (let i = 0; i < n; i++) c.fillRect(x + i * tw, y, Math.max(1, tw - 1.2), h); // the whole recording, faint
  for (let i = 0; i < n; i++) {
    if (i > shown) break;
    const good = i < ok;
    c.fillStyle = good ? MINT : '#C0392B'; c.globalAlpha = a0 * (good ? 0.9 : 0.95);
    c.fillRect(x + i * tw, y, Math.max(1, tw - 1.2), h);
  }
  c.globalAlpha = a0;
}

/** the recreated dashboard (phone portrait or monitor landscape): dark cards, mint accents; `tap` = which effect button is pressed (0..n) with press 0..1 */
export function dashboard(c: C, w: number, h: number, t: number, o: { tap?: number; press?: number; room?: string; portrait?: boolean } = {}) {
  c.save();
  c.fillStyle = '#0b0e14'; c.fillRect(0, 0, w, h);
  const P = o.portrait ?? w < h, u = P ? w / 400 : w / 900;
  c.scale(u, u); const W = w / u, H = h / u;
  // header
  c.fillStyle = MINT; rr(c, 22, 20, 30, 30, 8); c.fill(); lab(c, 'T', 37, 43, 22, DISP, INK, { align: 'center', sp: 0 });
  lab(c, 'TableTop Beamer', 64, 34, 18, DISP, BONE, { sp: 0.2 }); lab(c, 'Board A', 64, 52, 13, MONO, ASH, { sp: 0.3 });
  // tabs
  const ty = 74; plate(c, 20, ty, W - 40, 34, { r: 10, fill: '#12161f' });
  plate(c, 24, ty + 4, (W - 48) / 2, 26, { r: 8, fill: '#1b2230' }); lab(c, 'Dashboard', 24 + (W - 48) / 4, ty + 22, 14, MONOB, BONE, { align: 'center', sp: 0.4 }); lab(c, 'Settings', 24 + (W - 48) * 0.75, ty + 22, 14, MONO, ASH, { align: 'center', sp: 0.4 });
  // top action
  const ay = 124; plate(c, 20, ay, W - 40, 92, { r: 12, fill: '#0f131b', line: 'rgba(52,231,169,0.45)', lw: 1.5 });
  lab(c, 'Tap Action', 34, ay + 24, 15, DISP, BONE, { sp: 0.2 }); lab(c, 'Tap a room: toggle its effect', 34, ay + 42, 11, MONO, ASH, { sp: 0.3 });
  const modes = ['Toggle', 'Clear', 'Select'], mw = (W - 68) / 3;
  modes.forEach((m, i) => { plate(c, 30 + i * (mw + 4), ay + 52, mw, 28, { r: 8, fill: i === 0 ? 'rgba(52,231,169,0.22)' : '#161b26', line: i === 0 ? MINT : undefined, lw: 1.4 }); lab(c, m, 30 + i * (mw + 4) + mw / 2, ay + 71, 12, MONOB, i === 0 ? MINT : ASH, { align: 'center', sp: 0.3 }); });
  // effect buttons
  const names = ['Fire', 'Snow', 'Heat', 'Alarm', 'Scan', 'Color'], cols = P ? 3 : 6, bw = (W - 40 - (cols - 1) * 6) / cols, by = ay + 108;
  names.forEach((n, i) => {
    const r = Math.floor(i / cols), cI = i % cols, bx = 20 + cI * (bw + 6), yy = by + r * 62, sel = o.tap === i;
    const pk = sel ? (o.press ?? 0) : 0;
    plate(c, bx, yy + pk * 2, bw, 54, { r: 12, fill: sel ? 'rgba(52,231,169,0.20)' : '#121722', line: sel ? MINT : 'rgba(150,160,180,0.2)', lw: sel ? 2 : 1.2 });
    // a tiny icon
    c.save(); c.translate(bx + bw / 2, yy + 20); c.strokeStyle = sel ? MINT : ASH; c.fillStyle = c.strokeStyle; c.lineWidth = 2; c.lineCap = 'round';
    if (i === 0) { c.beginPath(); c.moveTo(0, 10); c.bezierCurveTo(-9, 8, -8, -2, -2, -6); c.bezierCurveTo(-1, -1, 2, 0, 3, -3); c.bezierCurveTo(8, 2, 9, 9, 0, 10); c.fill(); }
    if (i === 1) { for (let k = 0; k < 3; k++) { c.save(); c.rotate((k * Math.PI) / 3); c.beginPath(); c.moveTo(-9, 0); c.lineTo(9, 0); c.stroke(); c.restore(); } }
    if (i === 2) { c.beginPath(); c.moveTo(-8, 8); c.quadraticCurveTo(-4, 2, -8, -4); c.moveTo(0, 8); c.quadraticCurveTo(4, 2, 0, -4); c.moveTo(8, 8); c.quadraticCurveTo(12, 2, 8, -4); c.stroke(); }
    if (i === 3) { c.beginPath(); c.moveTo(0, -9); c.lineTo(9, 8); c.lineTo(-9, 8); c.closePath(); c.stroke(); c.fillRect(-1.5, -3, 3, 7); }
    if (i === 4) { c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(0, 0); c.lineTo(8, -4); c.stroke(); }
    if (i === 5) { c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill(); }
    c.restore();
    lab(c, n, bx + bw / 2, yy + 46, 11, MONOB, sel ? MINT : ASH, { align: 'center', sp: 0.3 });
  });
  // room animation
  const ry = by + (P ? 2 : 1) * 62 + 6;
  if (ry + 110 < H) {
    plate(c, 20, ry, W - 40, 100, { r: 12, fill: '#0f131b', line: 'rgba(150,160,180,0.2)', lw: 1.2 });
    lab(c, 'Room animation', 34, ry + 24, 15, DISP, BONE, { sp: 0.2 });
    lab(c, `Target  ${o.room ?? 'room 006'}`, 34, ry + 46, 12, MONO, ASH, { sp: 0.3 });
    plate(c, 30, ry + 56, W - 60, 32, { r: 10, fill: MINT }); lab(c, 'Start room animation', W / 2, ry + 77, 14, DISP, INK, { align: 'center', sp: 0.3 });
  }
  void t; c.restore();
}

/** a terminal card (mono, typed text) */
export function terminal(c: C, x: number, y: number, w: number, h: number, lines: { s: string; t0: number; dur?: number; col?: string }[], t: number, o: { a?: number; title?: string } = {}) {
  c.save(); c.globalAlpha *= o.a ?? 1;
  plate(c, x, y, w, h, { r: 14, fill: 'rgba(6,8,12,0.92)', line: 'rgba(52,231,169,0.5)', lw: 2 });
  c.fillStyle = 'rgba(52,231,169,0.12)'; rr(c, x, y, w, 44, [14, 14, 0, 0]); c.fill();
  for (let i = 0; i < 3; i++) { c.fillStyle = ['#ff5f57', '#febc2e', '#28c840'][i]!; c.beginPath(); c.arc(x + 24 + i * 22, y + 20, 6.5, 0, TAU); c.fill(); }
  lab(c, o.title ?? 'terminal', x + w / 2, y + 28, 22, MONO, rgb(ASH, 0.9), { align: 'center', sp: 1 });
  lines.forEach((L, i) => {
    const n = Math.min(L.s.length, Math.max(0, Math.ceil(L.s.length * clamp((t - L.t0) / (L.dur ?? 0.5)) - 1e-6)));
    if (t < L.t0) return;
    const yy = y + 96 + i * 58;
    c.font = font(MONOB, 34); c.fillStyle = L.col ?? BONE; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillText(L.s.slice(0, n), x + 26, yy);
    if (n < L.s.length || (Math.floor(t * 3) % 2 === 0 && i === lines.length - 1)) { c.fillStyle = MINT; c.fillRect(x + 26 + measure(L.s.slice(0, n), MONOB, 34) + 4, yy - 28, 17, 34); }
  });
  c.restore();
}

/** the corner tag that is on screen the whole video */
export function illustrationTag(c: C, a = 0.85) {
  c.save(); c.globalAlpha = a;
  const w = measure("ILLUSTRATION . NOT THE PROJECT'S FOOTAGE", MONO, 26, 1.0);
  rr(c, 1880 - w - 24, 22, w + 48, 48, 24); c.fillStyle = 'rgba(6,7,11,0.66)'; c.fill();
  lab(c, "ILLUSTRATION . NOT THE PROJECT'S FOOTAGE", 1880, 56, 26, MONO, rgb(ASH, 0.97), { align: 'right', sp: 1.0 });
  c.restore();
}

export { rr, lab, txt, rgb, measure, font, lerp, clamp, ease, hash, TAU };
