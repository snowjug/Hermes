// Shared pieces of the plates: the environment of a panel, the camera presets of the part, the build state of the part as a function of time, label plates, stamps and the feature tiles.
import { clamp, ease, lerp, font, measure, INK, BONE, YEL, RED, TEAL, GRAPH, ASH, HEAVY, HEAVYN, MONOB, MONOM, MONO, type Ctx, type Scheme } from '@ep/look';
import { C, newState, type Cam, type CasePal, type CaseState } from '@ep/case3d';
import { capH, lay, plate, slam, rrPath, ink, drawGrid } from '@ep/art';
import type { SceneRef, Times } from '@ep/tl';

export interface Env { tm: Times; t: number; S: Scheme; ref: SceneRef }

// ------------------------------------------------------------------ cameras: one iso view per build panel (yaw / pitch in degrees); the part is centred on (cx, cy)
const D = Math.PI / 180;
export const CAMS: Cam[] = [
  { yaw: 40 * D, pitch: 36 * D, s: 6.2, cx: 470, cy: 870 },    // 0 the sketch on the grid
  { yaw: 40 * D, pitch: 36 * D, s: 5.6, cx: 470, cy: 905 },    // 1 extrude and round
  { yaw: 36 * D, pitch: 46 * D, s: 5.8, cx: 478, cy: 852 },    // 2 shell it open
  { yaw: 24 * D, pitch: 72 * D, s: 5.6, cx: 482, cy: 850 },    // 3 standoffs: a view down into the shell (the near wall hides the front standoffs at lower pitch)
  { yaw: 44 * D, pitch: 30 * D, s: 5.8, cx: 470, cy: 868 },    // 4 the ports and the end opening
  { yaw: 30 * D, pitch: 66 * D, s: 5.4, cx: 482, cy: 842 },    // 5 vents and the name: the floor
  { yaw: 40 * D, pitch: 36 * D, s: 5.4, cx: 482, cy: 770 },    // 6 the rebuild (room under the part for the tile strip)
  { yaw: 40 * D, pitch: 36 * D, s: 5.5, cx: 482, cy: 922 },    // 7 the hook and the end (the loop)
  { yaw: 40 * D, pitch: 36 * D, s: 4.2, cx: 482, cy: 960 },    // 8 the timeline panel
  { yaw: 16 * D, pitch: 68 * D, s: 12.5, cx: 208, cy: 708 },   // 9 the focus on the engraved name (a macro of the floor: "Pi 4" lands at about x 540, y 790)
];
/** the panel's camera with a slow drift (yaw sways a few degrees; the order of the faces never changes inside +-12 degrees) */
export function camAt(i: number, t: number, drift = 0): Cam {
  const b = CAMS[i]!;
  return { ...b, yaw: b.yaw + drift * Math.sin(t * 0.9) * D * 3.5 };
}
/** the slow orbit of the part on a hold: a yaw offset that is 0 at t = 0 and at t = E (four periods), so the end of the loop is the start of the loop */
export const orbit = (t: number, E: number, deg = 6) => deg * D * Math.sin((2 * Math.PI * 4 * t) / E);
export function camHold(i: number, t: number, E: number, deg = 6): Cam {
  const b = CAMS[i]!;
  return { ...b, yaw: b.yaw + orbit(t, E, deg) };
}
/** the glint of a part: 0..1 across `dur` seconds from t0, -1 outside */
export const sweepAt = (t: number, t0: number, dur = 0.4) => (t >= t0 && t <= t0 + dur ? (t - t0) / dur : -1);
/** the beat-locked ratchet of the hazard bands: one stripe width (`sw` px) per beat at 98 bpm, eased out, so that every hold has a pulse (the phase argument of hazard()) */
export const ratchet = (t: number, sw: number, P = 0.61224) => { const b = (t - 0.2) / P, f = Math.floor(b); return sw * (f + ease.outCubic(b - f)); };
export function lerpCam(a: Cam, b: Cam, k: number): Cam {
  return { yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k), s: lerp(a.s, b.s, k), cx: lerp(a.cx, b.cx, k), cy: lerp(a.cy, b.cy, k) };
}
export function palFor(S: Scheme): CasePal {
  const light = !S.dark;
  return { line: INK, spot: S.spot, sx: 17, sy: 20, hot: S.id === 'yellow' || S.id === 'bone' ? RED : YEL, sk: S.id === 'ink' ? YEL : S.id === 'steel' ? YEL : INK, bg: S.bg };
  void light;
}

// ------------------------------------------------------------------ light and depth of the ground
/** the key light of the part: a soft teal pool on the ground under and behind it (dark grounds only: the yellow and bone panels keep their poster colours) */
export function keyPool(c: Ctx, cx: number, cy: number, r = 540, a = 0.13) {
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, `rgba(76,207,209,${a})`); g.addColorStop(0.35, `rgba(76,207,209,${a * 0.62})`); g.addColorStop(0.7, `rgba(76,207,209,${a * 0.2})`); g.addColorStop(1, 'rgba(76,207,209,0)');
  c.save(); c.fillStyle = g; c.fillRect(cx - r, cy - r, 2 * r, 2 * r); c.restore();
}
/** the ground of a panel with the part on it: a faint grid at 3x pitch that drifts behind (about 8 px/s at its fastest, periodic: it is back where it started at t = E, so the loop closes), the iso grid, which turns 35 % less than
 *  the part does (`base` is the preset's yaw: a little parallax, about 12 px over a 6 degree sway), and on the dark grounds the key light pool */
export const PARALLAX = 0.35;
export function drawGround(c: Ctx, cam: Cam, S: Scheme, t: number, E: number, base: number, o: { a?: number; pool?: boolean } = {}) {
  const a = o.a ?? 1;
  const gcam: Cam = { ...cam, yaw: cam.yaw - PARALLAX * (cam.yaw - base) };
  const w = (2 * Math.PI * 4) / E, A = 8 / w;
  drawGrid(c, { ...gcam, cx: cam.cx + A * Math.sin(w * t), cy: cam.cy + 0.4 * A * Math.sin(w * t + 1) }, S, a * (S.dark ? 0.6 : 0.4), { step: 30, half: 150, minor: true });
  drawGrid(c, gcam, S, a);
  if (S.dark && o.pool !== false) keyPool(c, cam.cx, cam.cy - 50);
}

// ------------------------------------------------------------------ the state of the part: the speed run of the build, the hook's fast assembly and the rewind
const sm = (t: number, a: number, b: number, fn: (x: number) => number = ease.outCubic) => fn(clamp((t - a) / Math.max(1e-6, b - a)));
const pulseAt = (t: number, t0: number, hl = 0.16) => (t < t0 ? 0 : Math.pow(0.5, (t - t0) / hl));

/** the part at assembly progress k (0 = nothing on the grid, 1 = finished at 24 mm): the same order as the build, compressed; also the rewind runs it backwards */
export function assemble(k: number, H = C.H0): CaseState {
  const st = newState();
  st.H = H;
  st.sketch = 1; st.profile = 0;
  st.ext = sm(k, 0.0, 0.26, ease.outBack);
  st.rnd = k > 0.05 ? 1 : 0;
  st.shell = sm(k, 0.24, 0.5, ease.linear);
  st.stand = [0, 1, 2, 3].map((i) => sm(k, 0.46 + i * 0.045, 0.62 + i * 0.045, ease.outCubic));
  st.ports = [0, 1, 2].map((i) => sm(k, 0.6 + i * 0.05, 0.74 + i * 0.05, ease.outCubic));
  st.endOpen = sm(k, 0.72, 0.84, ease.outCubic);
  st.vents = [0, 1, 2, 3, 4].map((i) => sm(k, 0.78 + i * 0.025, 0.9 + i * 0.025, ease.outCubic));
  st.text = sm(k, 0.88, 1.0, ease.linear);
  if (k <= 0.001) { st.ext = 0; st.sketch = 0; }
  return st;
}

/** the part during the build panels (01..08): every feature is a function of the instants in the timeline */
export function buildState(tm: Times, t: number): CaseState {
  const T = tm.T, st = newState();
  st.H = C.H0;
  st.sketch = sm(t, T.pen0!, T.pen1!, ease.inOutQuad);
  st.profile = sm(t, T.pen1!, T.pen1! + 0.18, ease.linear) * (1 - sm(t, T.extrude0!, T.extrude0! + 0.12, ease.linear));
  st.ext = sm(t, T.extrude0!, T.extrude1!, (x) => ease.outBack(x, 1.4));
  st.rnd = sm(t, T.round0!, T.round1!, ease.outCubic);
  st.shell = sm(t, T.shell0!, T.shell1!, ease.linear);
  st.stand = [0, 1, 2, 3].map((i) => sm(t, T.stand0! + i * 0.09, T.stand0! + i * 0.09 + 0.22, ease.linear));
  st.ports = [0, 1, 2].map((i) => sm(t, T.ports0! + i * 0.1, T.ports0! + i * 0.1 + 0.22, ease.linear));
  st.endOpen = sm(t, T.end0!, T.end0! + 0.28, ease.linear);
  st.vents = [0, 1, 2, 3, 4].map((i) => sm(t, T.vents0! + i * 0.06, T.vents0! + i * 0.06 + 0.22, ease.linear));
  st.text = sm(t, T.text0!, T.text1!, ease.linear);
  st.hl = {
    edges: t > T.edges0! ? clamp((t - T.edges0!) / 0.06) * (1 - sm(t, T.round0! + 0.18, T.round1! + 0.05, ease.linear)) : 0,
    stand: Math.max(0, ...[0, 1, 2, 3].map((i) => pulseAt(t, T.stand0! + i * 0.09 + 0.2, 0.15))),
    ports: Math.max(0, ...[0, 1, 2].map((i) => pulseAt(t, T.ports0! + i * 0.1 + 0.2, 0.15)), pulseAt(t, T.end0! + 0.26, 0.15)),
    vents: Math.max(0, ...[0, 1, 2, 3, 4].map((i) => pulseAt(t, T.vents0! + i * 0.06 + 0.2, 0.15))),
    text: t >= T.text1! ? 0.55 + 0.45 * pulseAt(t, T.text1!, 0.18) : 0,                    // the name stays lit until the cut: it is the pay-off of the speed run
    wall: Math.max(pulseAt(t, T.extrude1!, 0.16), pulseAt(t, T.shell1!, 0.16)),
  };
  return st;
}

// ------------------------------------------------------------------ flat helpers
/** a stencil label plate: caps on a plate with a hard offset shadow; (x, y) is the top-left; returns the size */
export function label(c: Ctx, lines: string[], x: number, y: number, size: number, S: Scheme, o: { a?: number; fill?: string; col?: string; fam?: string; sp?: number; padX?: number; padY?: number; spot?: string | null; rot?: number; line?: string | null } = {}) {
  const fam = o.fam ?? HEAVY, sp = o.sp ?? size * 0.02, padX = o.padX ?? size * 0.42, padY = o.padY ?? size * 0.3, lh = size * 1.08;
  c.save(); c.font = font(fam, size); c.letterSpacing = `${sp}px`;
  const w = Math.max(...lines.map((s) => c.measureText(s).width)) + padX * 2, h = lines.length * lh + padY * 2 - (lh - capH(fam, size)) * 0.2;
  c.restore();
  c.save();
  if (o.a !== undefined) c.globalAlpha *= o.a;
  plate(c, x, y, w, h, { fill: o.fill ?? BONE, line: o.line === undefined ? INK : o.line, lw: 4, spot: o.spot === undefined ? INK : o.spot, sx: size * 0.16, sy: size * 0.18, rot: o.rot });
  c.font = font(fam, size); c.letterSpacing = `${sp}px`; c.fillStyle = o.col ?? INK; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  if (o.rot) { c.translate(x + w / 2, y + h / 2); c.rotate(o.rot); c.translate(-(x + w / 2), -(y + h / 2)); }
  lines.forEach((s, i) => c.fillText(s, x + padX, y + padY + capH(fam, size) + i * lh));
  c.restore();
  void S;
  return { w, h };
}

/** a rubber-stamp box: bordered caps, rotated, slamming in (scale from 2.2 to 1); returns whether it has landed */
export function stampBox(c: Ctx, text: string, cx: number, cy: number, size: number, col: string, t: number, t0: number, o: { rot?: number; fill?: string | null; a?: number; fam?: string; spot?: string | null; lw?: number; from?: number } = {}) {
  const sl = slam(t, t0, o.from ?? 2.0, 0.09);
  if (!sl.on) return false;
  const fam = o.fam ?? HEAVY, ch = capH(fam, size);
  const w = measure(text, fam, size, size * 0.03) + size * 0.7, h = ch + size * 0.62;
  c.save();
  c.globalAlpha *= (o.a ?? 1) * clamp(sl.age / 0.04);
  c.translate(cx, cy); c.rotate(o.rot ?? -0.08); c.scale(sl.s, sl.s);
  if (o.spot !== null) { c.fillStyle = o.spot ?? INK; c.fillRect(-w / 2 + size * 0.1, -h / 2 + size * 0.11, w, h); }
  if (o.fill) { c.fillStyle = o.fill; c.fillRect(-w / 2, -h / 2, w, h); }
  c.strokeStyle = col; c.lineWidth = o.lw ?? Math.max(5, size * 0.09); c.strokeRect(-w / 2, -h / 2, w, h);
  c.fillStyle = col; c.font = font(fam, size); c.letterSpacing = `${size * 0.03}px`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillText(text, 0, ch / 2);
  c.restore();
  return sl.age > 0.1;
}

/** the persistent tag of the Short: ILLUSTRATION + what is recreated (>= 28 px, full opacity) */
export function illusTag(c: Ctx, right: string) {
  const x = 52, y = 128, h = 46, fs = 28;
  c.save(); c.font = font(MONOB, fs); c.letterSpacing = '0px';
  const w1 = c.measureText('ILLUSTRATION').width + 26, w2 = c.measureText(right).width + 26;
  c.restore();
  plate(c, x, y, w1 + w2, h, { fill: BONE, line: INK, lw: 4, spot: INK, sx: 6, sy: 7 });
  c.fillStyle = INK; c.fillRect(x, y, w1, h);
  c.strokeStyle = INK; c.lineWidth = 4; c.strokeRect(x, y, w1 + w2, h);
  c.font = font(MONOB, fs); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.fillStyle = YEL; c.fillText('ILLUSTRATION', x + 13, y + 32);
  c.fillStyle = INK; c.font = font(MONOM, fs); c.fillText(right, x + w1 + 13, y + 32);
}

// ------------------------------------------------------------------ the feature tiles of the timeline (glyphs drawn in code; cx, cy = centre, u = half size)
export function tileGlyph(c: Ctx, kind: string, cx: number, cy: number, u: number, col: string, bg: string) {
  c.save(); c.translate(cx, cy); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = u * 0.11; c.lineJoin = 'round'; c.lineCap = 'round';
  const k = u / 30;
  switch (kind) {
    case 'sketch':
      c.strokeRect(-20 * k, -13 * k, 40 * k, 26 * k);
      c.beginPath(); c.moveTo(-20 * k, 21 * k); c.lineTo(20 * k, 21 * k); c.moveTo(-20 * k, 17 * k); c.lineTo(-20 * k, 25 * k); c.moveTo(20 * k, 17 * k); c.lineTo(20 * k, 25 * k); c.stroke();
      break;
    case 'extrude':
      c.beginPath(); c.moveTo(-17 * k, 2 * k); c.lineTo(0, 11 * k); c.lineTo(17 * k, 2 * k); c.lineTo(17 * k, 15 * k); c.lineTo(0, 24 * k); c.lineTo(-17 * k, 15 * k); c.closePath(); c.stroke();
      c.beginPath(); c.moveTo(0, -24 * k); c.lineTo(0, 4 * k); c.moveTo(-9 * k, -15 * k); c.lineTo(0, -24 * k); c.lineTo(9 * k, -15 * k); c.stroke();
      break;
    case 'fillet':
      c.beginPath(); c.moveTo(-20 * k, 20 * k); c.lineTo(-20 * k, -20 * k); c.lineTo(2 * k, -20 * k); c.arc(2 * k, -2 * k, 18 * k, -Math.PI / 2, 0); c.lineTo(20 * k, 20 * k); c.closePath(); c.stroke();
      break;
    case 'shell':
      c.strokeRect(-21 * k, -21 * k, 42 * k, 42 * k);
      c.strokeRect(-11 * k, -11 * k, 22 * k, 22 * k);
      break;
    case 'standoff':
      c.beginPath(); c.ellipse(0, -11 * k, 13 * k, 6 * k, 0, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(-13 * k, -11 * k); c.lineTo(-13 * k, 13 * k); c.ellipse(0, 13 * k, 13 * k, 6 * k, 0, Math.PI, 0, true); c.lineTo(13 * k, -11 * k); c.stroke();
      c.beginPath(); c.arc(0, -11 * k, 3.4 * k, 0, Math.PI * 2); c.fill();
      break;
    case 'pattern':
      for (const [x, y] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) { c.beginPath(); c.arc(x * k, y * k, 6.5 * k, 0, Math.PI * 2); c.fill(); }
      break;
    case 'ports':
      c.strokeRect(-22 * k, -12 * k, 44 * k, 24 * k);
      for (const x of [-11, 0, 11]) c.fillRect((x - 4) * k, -3 * k, 8 * k, 7 * k);
      break;
    case 'vents':
      for (const y of [-16, -8, 0, 8, 16]) { c.beginPath(); c.roundRect(-20 * k, (y - 2.2) * k, 40 * k, 4.4 * k, 2.2 * k); c.fill(); }
      break;
    case 'text':
      c.font = font(HEAVY, 46 * k); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('Pi', 0, 16 * k);
      break;
  }
  void bg;
  c.restore();
}

export { sm, pulseAt, ink, lay, rrPath, lerp, GRAPH, ASH, TEAL, MONO, HEAVYN };
