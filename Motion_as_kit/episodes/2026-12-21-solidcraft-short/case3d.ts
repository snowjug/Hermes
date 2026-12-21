// The Pi 4 case of the project's own demo (docs/screenshots/demo.mp4, UI v0.22.1) as a flat-shaded, hard-edged part drawn with Canvas2D: one fixed orthographic camera per scene, faces painted
// far to near in an order that is correct for a shell whose openings are all in the two walls that face the camera (the demo's own layout: 3 side ports, one end opening for USB and Ethernet).
// Every number is rebuilt each frame from the CaseState, so the height parameter (24 -> 32 mm) really moves the walls and the features follow. Pure functions of their arguments (no state between frames).
// All sizes in mm (z up, the part sits on z = 0): outer 95 x 66, wall 2, floor 2, vertical corners r 4, four standoffs (OD 6, M2.5 hole) on the Pi's 58 x 49 pattern, three side ports, one end opening,
// five vent slots in the floor (the demo's own count), "Pi 4" engraved next to them. The channel's own construction from the dimensions of the demo (FACTS F9/F9b): not output of the app.
import { INK, TEAL, TEAL_L, TEAL_D, TEAL_DD, clamp, ease, lerp, TAU, font, HEAVY, type Ctx } from '@ep/look';

export type V3 = [number, number, number];
export type P2 = [number, number];

export const C = { L: 95, W: 66, R: 4, T: 2, TF: 2, HS: 5, SR: 3, SH: 1.25, H0: 24, H1: 32 };
export const STANDOFFS: P2[] = [[-39, -24.5], [19, -24.5], [-39, 24.5], [19, 24.5]];
/** three small rectangular openings in the long wall (y = -33), x centre, width, z0..z1 */
export const PORTS = [{ x: -31.8, w: 10.8, z0: 7.5, z1: 12 }, { x: -16.7, w: 10.8, z0: 7.5, z1: 12 }, { x: -3.2, w: 10.8, z0: 7.5, z1: 12 }];
/** the one large opening in the short wall (x = 47.5) for USB and Ethernet */
export const END = { y0: -24, y1: 24, z0: 4.5, z1: 16.5 };
/** five parallel slots through the floor */
export const VENTS = [-12, -6, 0, 6, 12].map((y) => ({ y, x0: -28, x1: 8, w: 3 }));
export const TEXT = { s: 'Pi 4', x: 19, y: -3.5, size: 9.5 };

export interface CaseState {
  /** the wall height in mm (the user parameter `height`) */
  H: number;
  /** 0..1: the profile is extruded (the solid is H * ext tall) */
  ext: number;
  /** 0..1: the vertical edges are rounded (r = 4 * rnd) */
  rnd: number;
  /** 0..1: the shell opens the top (the cavity widens and deepens) */
  shell: number;
  stand: number[];
  ports: number[];
  endOpen: number;
  vents: number[];
  text: number;
  /** the sketch of the outline on the ground: 0..1 drawn, and the filled profile */
  sketch: number;
  profile: number;
  /** highlight pulses 0..1: edges (the fillet), stand, ports, end, vents, text, wall, all */
  hl: { edges?: number; stand?: number; ports?: number; end?: number; vents?: number; text?: number; wall?: number; all?: number };
  /** 0..1 how much of the hard offset shadow is shown */
  shadow: number;
  /** 0..1 the position of the glint band that crosses the part when something lands (-1: none) */
  sweep: number;
}

export function newState(): CaseState {
  return { H: C.H0, ext: 1, rnd: 1, shell: 1, stand: [1, 1, 1, 1], ports: [1, 1, 1], endOpen: 1, vents: [1, 1, 1, 1, 1], text: 1, sketch: 1, profile: 0, hl: {}, shadow: 1, sweep: -1 };
}

export interface Cam { yaw: number; pitch: number; s: number; cx: number; cy: number }
export interface Pj { cam: Cam; right: V3; up: V3; d: V3; P: (x: number, y: number, z: number) => P2; depth: (x: number, y: number, z: number) => number }
export function makeProj(cam: Cam): Pj {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const right: V3 = [cy, sy, 0], up: V3 = [-sy * sp, cy * sp, cp], d: V3 = [cp * sy, -cp * cy, sp];
  return {
    cam, right, up, d,
    P: (x, y, z) => [cam.cx + cam.s * (x * right[0] + y * right[1]), cam.cy - cam.s * (x * up[0] + y * up[1] + z * up[2])],
    depth: (x, y, z) => x * d[0] + y * d[1] + z * d[2],
  };
}

// ------------------------------------------------------------------ shading: five posterised steps from the dark teal to the light one, a key light from the upper left
const LDIR: V3 = (() => { const v: V3 = [-0.62, -0.42, 0.66]; const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; })();
const hexRGB = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const A_DK = hexRGB(TEAL_DD), A_MD = hexRGB(TEAL_D), A_TL = hexRGB(TEAL), A_LT = hexRGB(TEAL_L);
function ramp(t: number): string {
  const u = clamp(t) * 3, k = Math.min(2, Math.floor(u)), f = u - k;
  const a = [A_DK, A_MD, A_TL][k]!, b = [A_MD, A_TL, A_LT][k]!;
  return `rgb(${Math.round(lerp(a[0], b[0], f))},${Math.round(lerp(a[1], b[1], f))},${Math.round(lerp(a[2], b[2], f))})`;
}
/** the flat colour of a face with this outward normal; `occ` darkens the inside of the shell */
export function shade(nx: number, ny: number, nz: number, occ = 1): string {
  const dt = nx * LDIR[0] + ny * LDIR[1] + nz * LDIR[2];
  const t = clamp(0.5 + 0.5 * dt);
  const q = Math.round(t * 7) / 7;
  const col = ramp(q);
  if (occ >= 0.999) return col;
  const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(col)!;
  return `rgb(${Math.round(+m[1]! * occ)},${Math.round(+m[2]! * occ)},${Math.round(+m[3]! * occ)})`;
}

// ------------------------------------------------------------------ geometry
const NARC = 6;
function outline(hx: number, hy: number, r: number): P2[] {
  const pts: P2[] = [];
  const cs: [number, number, number][] = [[hx - r, -hy + r, -Math.PI / 2], [hx - r, hy - r, 0], [-hx + r, hy - r, Math.PI / 2], [-hx + r, -hy + r, Math.PI]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= NARC; i++) { const a = a0 + (i / NARC) * (Math.PI / 2); pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}
/** which straight side an edge of the outline is (the edge from the last point of a corner to the first of the next) */
function sideOf(e: number): '+x' | '+y' | '-x' | '-y' | null {
  const per = NARC + 1;
  if ((e + 1) % per !== 0) return null;
  return (['+x', '+y', '-x', '-y'] as const)[((e + 1) / per - 1) % 4]!;
}

function hull(pts: P2[]): P2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: P2[] = [], up: P2[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]!; while (up.length >= 2 && cross(up[up.length - 2]!, up[up.length - 1]!, q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}

export interface CasePal {
  /** the bold outline colour */
  line: string;
  /** the hard offset shadow (a spot colour block, shifted down and right) */
  spot: string;
  /** offset of the spot shadow in px */
  sx: number; sy: number;
  /** colour of the hot highlights */
  hot: string;
  /** colour of the sketch lines and dimension lines */
  sk: string;
  /** the panel background (for knock-outs) */
  bg: string;
}

const path3 = (c: Ctx, pts: P2[]) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
function fillStroke(c: Ctx, pts: P2[], fill: string, line: string | null, lw: number) {
  path3(c, pts);
  c.fillStyle = fill; c.fill();
  c.strokeStyle = line ?? fill; c.lineWidth = line ? lw : 1.3; c.stroke();
}

/** the shadow, the part and its highlights; returns the projector so callers can anchor tags and dimensions to 3D points */
export function drawCase(c: Ctx, cam: Cam, st: CaseState, pal: CasePal): Pj {
  const pj = makeProj(cam);
  const { P, d } = pj;
  const dh: P2 = [d[0], d[1]];
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  const Hn = Math.max(0.001, st.H * st.ext);
  const r = C.R * st.rnd;
  const hx = C.L / 2, hy = C.W / 2;
  const out = outline(hx, hy, r);
  const lw = Math.max(3, cam.s * 0.72);                  // the bold outline: ~4 px at 5.5 px per mm

  // ---- the sketch on the ground and the filled profile (before the solid exists)
  if (st.sketch > 0) drawSketch(c, pj, st, pal, lw);

  if (st.ext > 0.002) {
    // ---- the soft contact shadow: three stacked dark fills under the part (its footprint grown by 10 / 22 / 38 px, alpha 0.16 / 0.10 / 0.05), a little to the lower right; the hard offset shadow comes on top of them
    if (st.shadow > 0) {
      const [br, bgc, bb] = hexRGB(pal.bg), k = st.shadow * ((br * 0.3 + bgc * 0.59 + bb * 0.11) / 255 > 0.5 ? 0.75 : 1);
      const foot = out.map((q) => P(q[0], q[1], 0));
      c.save(); c.lineJoin = 'round';
      c.translate(pal.sx * 0.3 * st.shadow, pal.sy * 0.3 * st.shadow);
      for (const [grow, al] of [[38, 0.05], [22, 0.1], [10, 0.16]] as [number, number][]) {
        c.fillStyle = `rgba(0,0,0,${al * k})`; c.strokeStyle = c.fillStyle; c.lineWidth = grow * 2;
        path3(c, foot); c.fill(); c.stroke();
      }
      c.restore();
    }
    // ---- the hard offset shadow: the silhouette of the solid (hull of its bottom and top outline), shifted
    if (st.shadow > 0) {
      const pts: P2[] = [];
      for (const q of out) { pts.push(P(q[0], q[1], 0)); pts.push(P(q[0], q[1], Hn)); }
      const hl = hull(pts);
      c.save();
      c.translate(pal.sx * st.shadow, pal.sy * st.shadow);
      path3(c, hl); c.fillStyle = pal.spot; c.fill(); c.strokeStyle = pal.spot; c.lineWidth = lw; c.stroke();
      c.restore();
    }

    const hasShell = st.shell > 0.001;
    const sh = ease.inOutCubic(clamp(st.shell));
    const dIn = lerp(hy - 3, C.T, sh);                         // the inset of the cavity: starts as a slit in the middle and grows to the wall thickness
    const zf = lerp(Hn, Math.min(C.TF, Hn * 0.5), sh);          // the cavity floor sinks from the top to the floor thickness
    const rin = Math.max(0, r - dIn);
    const inn = outline(hx - dIn, hy - dIn, rin);

    // ---- inside of the shell: the far walls (their inner faces), the floor with the vents and the engraved name, the standoffs
    if (hasShell) {
      for (let e = 0; e < inn.length; e++) {
        const a = inn[e]!, b = inn[(e + 1) % inn.length]!;
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
        if (len < 1e-5) continue;
        const nx = -dy / len, ny = dx / len;                   // inward normal (the outline runs CCW, so the outward normal is (dy, -dx))
        if (nx * dh[0] + ny * dh[1] <= 1e-4) continue;
        const pts: P2[] = [P(a[0], a[1], zf), P(b[0], b[1], zf), P(b[0], b[1], Hn), P(a[0], a[1], Hn)];
        fillStroke(c, pts, shade(nx, ny, 0, 0.9), null, 1);
        aoWall(c, pts, 0.3, 0.55 * sh);                          // the foot of a far wall is in its own shade
      }
      // the floor
      const floorPts = inn.map((q) => P(q[0], q[1], zf));
      fillStroke(c, floorPts, shade(0, 0, 1, 0.92), null, 1);
      // ambient occlusion: three soft bands darken the floor where it meets the walls (clipped to the floor, so nothing bleeds over the walls)
      if (sh > 0.5) {
        c.save(); path3(c, floorPts); c.clip();
        c.strokeStyle = '#000'; c.lineJoin = 'round';
        for (const [mm, al] of [[7, 0.07], [4.4, 0.08], [2.2, 0.1]] as [number, number][]) { c.globalAlpha = al * clamp((sh - 0.5) / 0.4); c.lineWidth = mm * cam.s; path3(c, floorPts); c.stroke(); }
        c.restore();
      }
      // the engraved name: the text's own plane is the floor, drawn through the affine map of the floor plane
      if (st.text > 0.001 && sh > 0.98) drawText(c, pj, zf, st, pal);
      // the vent slots: through-holes, dark
      for (let i = 0; i < VENTS.length; i++) {
        const v = VENTS[i]!, p = ease.outCubic(clamp(st.vents[i] ?? 0));
        if (p < 0.01 || sh < 0.98) continue;
        const xm = (v.x0 + v.x1) / 2, hl2 = ((v.x1 - v.x0) / 2) * p, w2 = v.w / 2;
        const q: P2[] = [P(xm - hl2, v.y - w2, zf), P(xm + hl2, v.y - w2, zf), P(xm + hl2, v.y + w2, zf), P(xm - hl2, v.y + w2, zf)];
        path3(c, q); c.fillStyle = '#052b2e'; c.fill();
        // the cut edge of the far side (the 2 mm of floor thickness catches the light)
        c.beginPath(); c.moveTo(q[2]![0], q[2]![1]); c.lineTo(q[3]![0], q[3]![1]); c.strokeStyle = pal.line; c.lineWidth = lw * 0.55; c.stroke();
        c.beginPath(); c.moveTo(q[0]![0], q[0]![1]); c.lineTo(q[1]![0], q[1]![1]); c.strokeStyle = TEAL_L; c.lineWidth = lw * 0.45; c.stroke();
        const hh = st.hl.vents ?? 0;
        if (hh > 0.01) { path3(c, q.map((p2) => [p2[0], p2[1]] as P2)); c.strokeStyle = pal.hot; c.globalAlpha = hh; c.lineWidth = lw * 1.2; c.stroke(); c.globalAlpha = 1; }
      }
      // the standoffs, far to near
      if (sh > 0.98) {
        const order = STANDOFFS.map((s, i) => ({ s, i, z: pj.depth(s[0], s[1], 0) })).sort((a, b) => a.z - b.z);
        for (const { s, i } of order) {
          const p = st.stand[i] ?? 0;
          if (p < 0.01) continue;
          // the contact shade at the foot of the post
          const aoR = C.SR + 1.9;
          path3(c, Array.from({ length: 22 }, (_, k) => P(s[0] + aoR * Math.cos((k / 22) * TAU), s[1] + aoR * Math.sin((k / 22) * TAU), zf)));
          c.globalAlpha = 0.22 * clamp(p * 2); c.fillStyle = '#000'; c.fill(); c.globalAlpha = 1;
          drawStandoff(c, pj, s[0], s[1], zf, C.HS * ease.outBack(clamp(p), 2.2), pal, lw, st.hl.stand ?? 0);
        }
      }
    }

    // ---- the outside of the near walls: the faces that look at the camera, with the port openings and the end opening cut through them
    for (let e = 0; e < out.length; e++) {
      const a = out[e]!, b = out[(e + 1) % out.length]!;
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      const nx = dy / len, ny = -dx / len;
      if (nx * dh[0] + ny * dh[1] <= 1e-4) continue;
      const side = sideOf(e);
      const quad: P2[] = [P(a[0], a[1], 0), P(b[0], b[1], 0), P(b[0], b[1], Hn), P(a[0], a[1], Hn)];
      const col = shade(nx, ny, 0);
      path3(c, quad);
      let holes: P2[][] = [];
      if (side === '-y' && sh > 0.98) holes = PORTS.map((o, i) => holeRect(pj, 'y', -hy, o.x - (o.w / 2) * ease.outCubic(clamp(st.ports[i] ?? 0)), o.x + (o.w / 2) * ease.outCubic(clamp(st.ports[i] ?? 0)), (o.z0 + o.z1) / 2 - ((o.z1 - o.z0) / 2) * ease.outCubic(clamp(st.ports[i] ?? 0)), (o.z0 + o.z1) / 2 + ((o.z1 - o.z0) / 2) * ease.outCubic(clamp(st.ports[i] ?? 0)), (st.ports[i] ?? 0) > 0.01 && Hn > o.z1)).filter((h) => h.length);
      if (side === '+x' && sh > 0.98 && st.endOpen > 0.01 && Hn > END.z1) {
        const p = ease.outCubic(clamp(st.endOpen)), yc = (END.y0 + END.y1) / 2, zc = (END.z0 + END.z1) / 2;
        holes = [holeRect(pj, 'x', hx, yc - ((END.y1 - END.y0) / 2) * p, yc + ((END.y1 - END.y0) / 2) * p, zc - ((END.z1 - END.z0) / 2) * p, zc + ((END.z1 - END.z0) / 2) * p, true)];
      }
      c.beginPath();
      quad.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
      for (const h of holes) { h.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); }
      c.fillStyle = col; c.fill('evenodd');
      c.fillStyle = aoGrad(c, quad, 0.22, 0.45); c.fill('evenodd');      // the foot of the wall is darker (the ground occludes it); the holes stay cut out
      c.strokeStyle = col; c.lineWidth = 1.3; c.stroke();
      // the jambs of the openings (the 2 mm of wall thickness seen through the hole)
      if (side === '-y' && sh > 0.98) PORTS.forEach((o, i) => drawJambs(c, pj, 'y', -hy, o.x - (o.w / 2) * ease.outCubic(clamp(st.ports[i] ?? 0)), o.x + (o.w / 2) * ease.outCubic(clamp(st.ports[i] ?? 0)), (o.z0 + o.z1) / 2 - ((o.z1 - o.z0) / 2) * ease.outCubic(clamp(st.ports[i] ?? 0)), (o.z0 + o.z1) / 2 + ((o.z1 - o.z0) / 2) * ease.outCubic(clamp(st.ports[i] ?? 0)), (st.ports[i] ?? 0) > 0.01 && Hn > o.z1, pal, lw, st.hl.ports ?? 0));
      if (side === '+x' && sh > 0.98 && st.endOpen > 0.01 && Hn > END.z1) {
        const p = ease.outCubic(clamp(st.endOpen)), yc = (END.y0 + END.y1) / 2, zc = (END.z0 + END.z1) / 2;
        drawJambs(c, pj, 'x', hx, yc - ((END.y1 - END.y0) / 2) * p, yc + ((END.y1 - END.y0) / 2) * p, zc - ((END.z1 - END.z0) / 2) * p, zc + ((END.z1 - END.z0) / 2) * p, true, pal, lw, st.hl.end ?? 0);
      }
    }

    // ---- the top: a full lid while the solid is not shelled, the rim of the walls after
    {
      const top = out.map((q) => P(q[0], q[1], Hn));
      c.beginPath();
      top.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
      if (hasShell) { const ti = inn.map((q) => P(q[0], q[1], Hn)); ti.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); }
      c.fillStyle = shade(0, 0, 1); c.fill('evenodd');
      c.strokeStyle = shade(0, 0, 1); c.lineWidth = 1.3; c.stroke();
    }

    // ---- the bold outlines: the silhouette of the solid, the top rim, the bottom edge of the near walls, the vertical edges
    c.strokeStyle = pal.line; c.lineWidth = lw;
    const topPts = out.map((q) => P(q[0], q[1], Hn));
    path3(c, topPts); c.stroke();
    if (hasShell) { path3(c, inn.map((q) => P(q[0], q[1], Hn))); c.lineWidth = lw * 0.8; c.stroke(); c.lineWidth = lw; }
    // the bottom edge of the faces that look at the camera
    c.beginPath();
    let pen = false;
    for (let e = 0; e < out.length; e++) {
      const a = out[e]!, b = out[(e + 1) % out.length]!;
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      const vis = (dy / len) * dh[0] + (-dx / len) * dh[1] > 1e-4;
      if (!vis) { pen = false; continue; }
      const pa = P(a[0], a[1], 0), pb = P(b[0], b[1], 0);
      if (!pen) { c.moveTo(pa[0], pa[1]); pen = true; }
      c.lineTo(pb[0], pb[1]);
    }
    c.stroke();
    // the silhouette sides: the vertical edges at the left-most and the right-most corner of the part
    const sil: [P2, P2][] = [];
    for (let e = 0; e < out.length; e++) {
      const a = out[e]!, b = out[(e + 1) % out.length]!;
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      const f1 = (dy / len) * dh[0] + (-dx / len) * dh[1] > 1e-4;
      const pe = out[(e + out.length - 1) % out.length]!;
      const dx0 = a[0] - pe[0], dy0 = a[1] - pe[1], l0 = Math.hypot(dx0, dy0);
      const f0 = l0 < 1e-5 ? f1 : (dy0 / l0) * dh[0] + (-dx0 / l0) * dh[1] > 1e-4;
      if (f1 !== f0) sil.push([P(a[0], a[1], 0), P(a[0], a[1], Hn)]);
    }
    for (const [p0, p1] of sil) { c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); }
    // the rim light: a 2 px light line along the top-left silhouette edges of the rim, just outside the bold outline (the key light comes from the upper left)
    {
      c.save(); c.strokeStyle = TEAL_L; c.globalAlpha = 0.55; c.lineWidth = 2; c.lineCap = 'round';
      for (let e = 0; e < out.length; e++) {
        const a = out[e]!, b = out[(e + 1) % out.length]!;
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
        if (len < 1e-5) continue;
        const nx = dy / len, ny = -dx / len;                                           // the outward normal in the plane of the rim ...
        const sx = nx * pj.right[0] + ny * pj.right[1], sy = -(nx * pj.up[0] + ny * pj.up[1]), m = Math.hypot(sx, sy) || 1;   // ... on the screen (y runs down)
        if ((-sx - sy) / (m * Math.SQRT2) < 0.45) continue;                            // only the edges that look up and to the left
        const ox = (sx / m) * 3.4, oy = (sy / m) * 3.4, pa = P(a[0], a[1], Hn), pb = P(b[0], b[1], Hn);       // just outside the bold outline (4 px wide): inside it the light rim has no contrast on the light top face
        c.beginPath(); c.moveTo(pa[0] + ox, pa[1] + oy); c.lineTo(pb[0] + ox, pb[1] + oy); c.stroke();
      }
      c.restore();
    }
    // the hot vertical edges (the fillet step) and the rim highlight
    const he = st.hl.edges ?? 0;
    if (he > 0.01) {
      c.save(); c.strokeStyle = pal.hot; c.lineWidth = lw * 1.5; c.globalAlpha = clamp(he);
      for (const [x, y] of [[hx, -hy], [-hx, -hy], [hx, hy]] as P2[]) { const a = P(x, y, 0), b = P(x, y, Hn); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      c.restore();
    }
    const hw = (st.hl.wall ?? 0) + (st.hl.all ?? 0);
    if (hw > 0.01) { c.save(); c.strokeStyle = pal.hot; c.lineWidth = lw * 1.5; c.globalAlpha = clamp(hw); path3(c, topPts); c.stroke(); c.restore(); }
    // a light line along the rim's outer front edge
    c.save(); c.strokeStyle = TEAL_L; c.globalAlpha = 0.9; c.lineWidth = Math.max(1.5, lw * 0.32);
    c.beginPath(); let pen2 = false;
    for (let e = 0; e < out.length; e++) {
      const a = out[e]!, b = out[(e + 1) % out.length]!;
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      const vis = (dy / len) * dh[0] + (-dx / len) * dh[1] > 1e-4;
      if (!vis) { pen2 = false; continue; }
      const pa = P(a[0], a[1], Hn), pb = P(b[0], b[1], Hn);
      if (!pen2) { c.moveTo(pa[0], pa[1] + lw * 0.9); pen2 = true; }
      c.lineTo(pb[0], pb[1] + lw * 0.9);
    }
    c.stroke(); c.restore();
    // the glint: a hard-edged specular band that crosses the part when something lands
    if (st.sweep >= 0 && st.sweep <= 1) {
      const sp: P2[] = [];
      for (const q of out) { sp.push(P(q[0], q[1], 0)); sp.push(P(q[0], q[1], Hn)); }
      glint(c, hull(sp), st.sweep);
    }
  }
  c.restore();
  return pj;
}

/** a gradient along a wall quad [foot a, foot b, top b, top a]: `a0` black at the foot, gone at `reach` of the wall's height (the verticals of the part are vertical on screen) */
function aoGrad(c: Ctx, q: P2[], a0: number, reach: number): CanvasGradient {
  const yb = (q[0]![1] + q[1]![1]) / 2, yt = (q[2]![1] + q[3]![1]) / 2;
  const g = c.createLinearGradient(0, yb, 0, Math.abs(yb - yt) < 1 ? yb - 1 : yt);
  g.addColorStop(0, `rgba(0,0,0,${a0})`); g.addColorStop(Math.min(0.99, Math.max(0.02, reach)), 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  return g;
}
function aoWall(c: Ctx, q: P2[], a0: number, reach: number) { path3(c, q); c.fillStyle = aoGrad(c, q, a0, reach); c.fill(); }

/** the glint band: a wide and a thin slanted stripe of white that travel left to right across the silhouette `pts` as k goes 0..1 */
function glint(c: Ctx, pts: P2[], k: number) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const slant = 0.5, hh = (y1 - y0) / 2 + 14, ym = (y0 + y1) / 2, span = x1 - x0 + 2 * hh * slant + 160;
  const px = x0 - hh * slant - 80 + span * k;
  c.save(); path3(c, pts); c.clip(); c.fillStyle = '#FFFFFF';
  const band = (off: number, w: number, al: number) => {
    const xa = px + off;
    c.globalAlpha = al; c.beginPath();
    c.moveTo(xa - w / 2 + hh * slant, ym - hh); c.lineTo(xa + w / 2 + hh * slant, ym - hh); c.lineTo(xa + w / 2 - hh * slant, ym + hh); c.lineTo(xa - w / 2 - hh * slant, ym + hh);
    c.closePath(); c.fill();
  };
  band(0, 46, 0.2); band(-50, 12, 0.28);
  c.restore();
}

/** a dashed rim at height z along the faces that look at the camera: where the part used to end (the "before" of a rebuild) */
export function ghostRim(c: Ctx, pj: Pj, z: number, col: string, lw: number, al = 1) {
  const { P, d } = pj, dh: P2 = [d[0], d[1]], out = outline(C.L / 2, C.W / 2, C.R);
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.globalAlpha = al; c.setLineDash([lw * 3.4, lw * 2.4]); c.lineCap = 'butt'; c.lineJoin = 'round';
  c.beginPath(); let pen = false;
  for (let e = 0; e < out.length; e++) {
    const a = out[e]!, b = out[(e + 1) % out.length]!;
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-5) continue;
    if (!((dy / len) * dh[0] + (-dx / len) * dh[1] > 1e-4)) { pen = false; continue; }
    const pa = P(a[0], a[1], z), pb = P(b[0], b[1], z);
    if (!pen) { c.moveTo(pa[0], pa[1]); pen = true; }
    c.lineTo(pb[0], pb[1]);
  }
  c.stroke(); c.restore();
}

/** a rectangle of a hole in a wall plane: plane 'y' (the wall at y = v, rectangle spanning x a..b) or 'x' (wall at x = v, spanning y a..b), z c0..c1 */
function holeRect(pj: Pj, plane: 'x' | 'y', v: number, a: number, b: number, c0: number, c1: number, on: boolean): P2[] {
  if (!on || b - a < 0.05 || c1 - c0 < 0.05) return [];
  const P = pj.P;
  return plane === 'y' ? [P(a, v, c0), P(b, v, c0), P(b, v, c1), P(a, v, c1)] : [P(v, a, c0), P(v, b, c0), P(v, b, c1), P(v, a, c1)];
}
/** the thickness of the wall seen through a hole: the bottom face and the side face that looks at the camera, plus the bold outline of the hole */
function drawJambs(c: Ctx, pj: Pj, plane: 'x' | 'y', v: number, a: number, b: number, c0: number, c1: number, on: boolean, pal: CasePal, lw: number, hot: number) {
  if (!on || b - a < 0.05 || c1 - c0 < 0.05) return;
  const P = pj.P, T = C.T;
  if (plane === 'y') {
    const vi = v + T;                                                      // the inner plane of the -y wall
    fillStroke(c, [P(a, v, c0), P(b, v, c0), P(b, vi, c0), P(a, vi, c0)], shade(0, 0, 1, 0.8), null, 1);   // the bottom face
    fillStroke(c, [P(a, v, c0), P(a, v, c1), P(a, vi, c1), P(a, vi, c0)], shade(1, 0, 0, 0.9), null, 1);     // the left side face (it looks at +x)
    c.beginPath(); [P(a, v, c0), P(b, v, c0), P(b, v, c1), P(a, v, c1)].forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
  } else {
    const vi = v - T;                                                      // the inner plane of the +x wall
    fillStroke(c, [P(v, a, c0), P(v, b, c0), P(vi, b, c0), P(vi, a, c0)], shade(0, 0, 1, 0.8), null, 1);
    fillStroke(c, [P(v, b, c0), P(v, b, c1), P(vi, b, c1), P(vi, b, c0)], shade(0, -1, 0, 0.9), null, 1);   // the side face at y = b (it looks at -y)
    c.beginPath(); [P(v, a, c0), P(v, b, c0), P(v, b, c1), P(v, a, c1)].forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
  }
  c.strokeStyle = pal.line; c.lineWidth = lw * 0.9; c.stroke();
  if (hot > 0.01) { c.save(); c.strokeStyle = pal.hot; c.lineWidth = lw * 1.5; c.globalAlpha = clamp(hot); c.stroke(); c.restore(); }
}

function drawStandoff(c: Ctx, pj: Pj, x: number, y: number, z0: number, h: number, pal: CasePal, lw: number, hot: number) {
  const { P, d } = pj, n = 20, z1 = z0 + h, r = C.SR;
  const ring = (z: number, rr: number): P2[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return P(x + rr * Math.cos(a), y + rr * Math.sin(a), z); });
  // the side: the facets that look at the camera
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, am = (a0 + a1) / 2;
    const nx = Math.cos(am), ny = Math.sin(am);
    if (nx * d[0] + ny * d[1] <= 1e-4) continue;
    fillStroke(c, [P(x + r * Math.cos(a0), y + r * Math.sin(a0), z0), P(x + r * Math.cos(a1), y + r * Math.sin(a1), z0), P(x + r * Math.cos(a1), y + r * Math.sin(a1), z1), P(x + r * Math.cos(a0), y + r * Math.sin(a0), z1)], shade(nx, ny, 0, 0.95), null, 1);
  }
  // the top ring with the M2.5 hole
  const top = ring(z1, r), hole = ring(z1, C.SH);
  c.beginPath(); top.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
  hole.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
  c.fillStyle = shade(0, 0, 1); c.fill('evenodd');
  c.strokeStyle = pal.line; c.lineWidth = lw * 0.8;
  c.beginPath(); top.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.stroke();
  c.beginPath(); hole.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fillStyle = '#052b2e'; c.fill(); c.lineWidth = lw * 0.55; c.stroke();
  // the base line of the front half
  c.beginPath(); let pen = false;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, nx = Math.cos(a), ny = Math.sin(a);
    if (nx * d[0] + ny * d[1] <= 0) { pen = false; continue; }
    const p = P(x + r * nx, y + r * ny, z0);
    if (!pen) { c.moveTo(p[0], p[1]); pen = true; } else c.lineTo(p[0], p[1]);
  }
  c.lineWidth = lw * 0.7; c.stroke();
  if (hot > 0.01) {
    c.save(); c.strokeStyle = pal.hot; c.lineWidth = lw * 1.4; c.globalAlpha = clamp(hot);
    c.beginPath(); top.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.stroke(); c.restore();
  }
}

/** the engraved "Pi 4": drawn in the floor's own plane through its affine map, revealed from the left */
function drawText(c: Ctx, pj: Pj, zf: number, st: CaseState, pal: CasePal) {
  const { cam, right, up } = pj, s = cam.s;
  const o = pj.P(0, 0, zf);
  c.save();
  // x mm -> screen: (s * right.x, -s * up.x); y mm -> (s * right.y, -s * up.y); text's y runs down, the floor's y runs up: flip
  c.transform(s * right[0], -s * up[0], s * right[1], -s * up[1], o[0], o[1]);
  c.scale(1, -1);
  const k = clamp(st.text);
  c.beginPath(); c.rect(TEXT.x - 1, -TEXT.y - TEXT.size * 1.2, (TEXT.size * 2.1 + 2) * k, TEXT.size * 1.6); c.clip();
  c.font = font(HEAVY, TEXT.size); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.fillStyle = TEAL_L; c.globalAlpha = 0.85; c.fillText(TEXT.s, TEXT.x + 0.35, -TEXT.y);
  c.globalAlpha = 1; c.fillStyle = TEAL_DD; c.fillText(TEXT.s, TEXT.x, -TEXT.y);
  const hh = st.hl.text ?? 0;
  if (hh > 0.01) { c.globalAlpha = clamp(hh); c.fillStyle = pal.hot; c.fillText(TEXT.s, TEXT.x, -TEXT.y); }
  c.restore();
}

/** the outline of the part on the ground, drawn progressively as a pen would, then the filled profile */
function drawSketch(c: Ctx, pj: Pj, st: CaseState, pal: CasePal, lw: number) {
  const { P } = pj, hx = C.L / 2, hy = C.W / 2;
  const corners: P2[] = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy], [-hx, -hy]];
  const per = 2 * (C.L + C.W), tot = clamp(st.sketch) * per;
  c.save();
  if (st.profile > 0.001) {
    const q = corners.slice(0, 4).map(([x, y]) => P(x, y, 0));
    path3(c, q); c.globalAlpha = 0.5 * clamp(st.profile); c.fillStyle = TEAL; c.fill(); c.globalAlpha = 1;
  }
  c.strokeStyle = pal.sk; c.lineWidth = lw * (st.ext < 0.01 ? 1.6 : 0.9); c.setLineDash([]);
  c.beginPath();
  let acc = 0; let last: P2 = P(corners[0]![0], corners[0]![1], 0); c.moveTo(last[0], last[1]);
  for (let i = 0; i < 4; i++) {
    const a = corners[i]!, b = corners[i + 1]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const f = clamp((tot - acc) / L);
    if (f <= 0) break;
    const px = lerp(a[0], b[0], f), py = lerp(a[1], b[1], f);
    last = P(px, py, 0); c.lineTo(last[0], last[1]); acc += L;
  }
  c.stroke();
  // the pen: a small cross at the head of the line while it is still drawing
  if (st.sketch < 0.999 && st.sketch > 0.001) {
    c.strokeStyle = pal.hot; c.lineWidth = lw * 0.7; const r = 13;
    c.beginPath(); c.moveTo(last[0] - r, last[1]); c.lineTo(last[0] + r, last[1]); c.moveTo(last[0], last[1] - r); c.lineTo(last[0], last[1] + r); c.stroke();
  }
  c.restore();
}

/** a dimension line between two 3D points offset by `off`, with extension lines and arrows; returns the screen centre of the line (for its tag) */
export function dimLine(c: Ctx, pj: Pj, a: V3, b: V3, off: V3, col: string, lw: number, p = 1): P2 {
  const P = pj.P;
  const a2: V3 = [a[0] + off[0], a[1] + off[1], a[2] + off[2]], b2: V3 = [b[0] + off[0], b[1] + off[1], b[2] + off[2]];
  const sa = P(a[0], a[1], a[2]), sb = P(b[0], b[1], b[2]), ta = P(a2[0], a2[1], a2[2]), tb = P(b2[0], b2[1], b2[2]);
  const mid: P2 = [lerp(ta[0], tb[0], 0.5), lerp(ta[1], tb[1], 0.5)];
  const e = clamp(p);
  c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'butt';
  // extension lines (a gap from the part, a little past the dimension line)
  const ext = (s0: P2, t0: P2) => { const dx = t0[0] - s0[0], dy = t0[1] - s0[1], l = Math.hypot(dx, dy) || 1; c.beginPath(); c.moveTo(s0[0] + (dx / l) * 8, s0[1] + (dy / l) * 8); c.lineTo(s0[0] + dx * e + (dx / l) * 10 * e, s0[1] + dy * e + (dy / l) * 10 * e); c.stroke(); };
  ext(sa, ta); ext(sb, tb);
  // the dimension line grows from its middle
  const m0: P2 = mid, ua: P2 = [lerp(m0[0], ta[0], e), lerp(m0[1], ta[1], e)], ub: P2 = [lerp(m0[0], tb[0], e), lerp(m0[1], tb[1], e)];
  c.beginPath(); c.moveTo(ua[0], ua[1]); c.lineTo(ub[0], ub[1]); c.stroke();
  // arrow heads
  const arrow = (tip: P2, from: P2) => {
    const dx = from[0] - tip[0], dy = from[1] - tip[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, s = 17;
    c.beginPath(); c.moveTo(tip[0], tip[1]); c.lineTo(tip[0] + ux * s - uy * s * 0.36, tip[1] + uy * s + ux * s * 0.36); c.lineTo(tip[0] + ux * s + uy * s * 0.36, tip[1] + uy * s - ux * s * 0.36); c.closePath(); c.fill();
  };
  if (e > 0.5) { arrow(ua, ub); arrow(ub, ua); }
  c.restore();
  return mid;
}
