// sky.ts: the real-sky engine of the Stellarium video (theme `zenith`). Everything is a pure function of the SkyState.
//   data     ESA Hipparcos (118,218 stars, V <= 12.4) loaded from work/sky/ (tools/make_sky_data.py builds it), a Milky Way texture made at load
//   math     Julian day, sidereal time, precession (IAU 1976), low-precision Sun / Moon / planets, the observer's East-North-Up frame
//   camera   one projection family for every shot: r = f * tan(s*theta) / s  (s = 1 rectilinear, 0.5 stereographic, s -> 0 equidistant fisheye = a dome master)
//   render   background pass (atmosphere, twilight, Milky Way) -> stars (point sprites) -> ground pass (three ridges), all in the same projection
// The JS projection (SkyFrame.proj) is the same formula as the shaders, so lines, labels and HUD marks land exactly on the stars.
import * as THREE from 'three';
import { FSPass, W, H, rtScale } from '@engine/gl';

export const D2R = Math.PI / 180, R2D = 180 / Math.PI, TAU = Math.PI * 2;
export type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const vdot = dot, vcross = cross, vnorm = norm;
export const eqVec = (raDeg: number, decDeg: number): V3 => [Math.cos(decDeg * D2R) * Math.cos(raDeg * D2R), Math.cos(decDeg * D2R) * Math.sin(raDeg * D2R), Math.sin(decDeg * D2R)];

// ------------------------------------------------------------------ time and the solar system (low precision, plenty for a picture)
export function julianDay(y: number, mo: number, d: number, h = 0, mi = 0, s = 0) {
  let Y = y, M = mo;
  if (M <= 2) { Y -= 1; M += 12; }
  const A = Math.floor(Y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + d + B - 1524.5 + (h + mi / 60 + s / 3600) / 24;
}
/** Calendar date (UTC) of a Julian day: [y, m, d, h, mi, s]. */
export function calendar(jd: number): [number, number, number, number, number, number] {
  const Z = Math.floor(jd + 0.5), F = jd + 0.5 - Z;
  let A = Z;
  if (Z >= 2299161) { const a = Math.floor((Z - 1867216.25) / 36524.25); A = Z + 1 + a - Math.floor(a / 4); }
  const B = A + 1524, C = Math.floor((B - 122.1) / 365.25), D = Math.floor(365.25 * C), E = Math.floor((B - D) / 30.6001);
  const day = B - D - Math.floor(30.6001 * E) + F;
  const mo = E < 14 ? E - 1 : E - 13, y = mo > 2 ? C - 4716 : C - 4715;
  const dd = Math.floor(day), hf = (day - dd) * 24, hh = Math.floor(hf), mf = (hf - hh) * 60, mm = Math.floor(mf), ss = Math.floor((mf - mm) * 60);
  return [y, mo, dd, hh, mm, ss];
}
export const gmstDeg = (jd: number) => {
  const T = (jd - 2451545.0) / 36525;
  return (((280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T - (T * T * T) / 38710000) % 360) + 360) % 360;
};
/** Precession matrix J2000 -> mean equinox of date (IAU 1976), rows; T in Julian centuries. v_date = P * v_2000 */
export function precessionMatrix(jd: number): number[][] {
  const T = (jd - 2451545.0) / 36525, AS = D2R / 3600;
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) * AS;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) * AS;
  const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) * AS;
  const f = (v: V3): V3 => {
    const ra = Math.atan2(v[1], v[0]), de = Math.asin(v[2]);
    const A = Math.cos(de) * Math.sin(ra + zeta);
    const B = Math.cos(th) * Math.cos(de) * Math.cos(ra + zeta) - Math.sin(th) * Math.sin(de);
    const C = Math.sin(th) * Math.cos(de) * Math.cos(ra + zeta) + Math.cos(th) * Math.sin(de);
    const al = Math.atan2(A, B) + z, dl = Math.asin(C);
    return [Math.cos(dl) * Math.cos(al), Math.cos(dl) * Math.sin(al), Math.sin(dl)];
  };
  const cx = f([1, 0, 0]), cy = f([0, 1, 0]), cz = f([0, 0, 1]);
  return [[cx[0], cy[0], cz[0]], [cx[1], cy[1], cz[1]], [cx[2], cy[2], cz[2]]];
}
const mulMV = (m: number[][], v: V3): V3 => [m[0]![0]! * v[0] + m[0]![1]! * v[1] + m[0]![2]! * v[2], m[1]![0]! * v[0] + m[1]![1]! * v[1] + m[1]![2]! * v[2], m[2]![0]! * v[0] + m[2]![1]! * v[1] + m[2]![2]! * v[2]];
const mulMTV = (m: number[][], v: V3): V3 => [m[0]![0]! * v[0] + m[1]![0]! * v[1] + m[2]![0]! * v[2], m[0]![1]! * v[0] + m[1]![1]! * v[1] + m[2]![1]! * v[2], m[0]![2]! * v[0] + m[1]![2]! * v[1] + m[2]![2]! * v[2]];

const obliquity = (jd: number) => (23.439291 - 0.0130042 * ((jd - 2451545.0) / 36525)) * D2R;
const eclToEq = (lam: number, beta: number, eps: number): V3 => {
  const x = Math.cos(beta) * Math.cos(lam), y = Math.cos(beta) * Math.sin(lam), z = Math.sin(beta);
  return [x, y * Math.cos(eps) - z * Math.sin(eps), y * Math.sin(eps) + z * Math.cos(eps)];
};
/** Sun, equatorial unit vector of date. */
export function sunVec(jd: number): V3 {
  const n = jd - 2451545.0;
  const L = (280.460 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * D2R;
  const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R;
  return eclToEq(lam, 0, obliquity(jd));
}
/** Moon (Meeus ch. 47, main terms: about 0.3 degrees), equatorial unit vector of date. */
export function moonVec(jd: number): V3 {
  const T = (jd - 2451545.0) / 36525;
  const r = (x: number) => (((x % 360) + 360) % 360) * D2R;
  const Lp = r(218.3164477 + 481267.88123421 * T), D = r(297.8501921 + 445267.1114034 * T), M = r(357.5291092 + 35999.0502909 * T);
  const Mp = r(134.9633964 + 477198.8675055 * T), F = r(93.2720950 + 483202.0175233 * T);
  const lam = Lp + D2R * (6.288774 * Math.sin(Mp) + 1.274027 * Math.sin(2 * D - Mp) + 0.658314 * Math.sin(2 * D) + 0.213618 * Math.sin(2 * Mp) - 0.185116 * Math.sin(M) - 0.114332 * Math.sin(2 * F)
    + 0.058793 * Math.sin(2 * D - 2 * Mp) + 0.057066 * Math.sin(2 * D - M - Mp) + 0.053322 * Math.sin(2 * D + Mp) + 0.045758 * Math.sin(2 * D - M) - 0.040923 * Math.sin(M - Mp)
    - 0.034720 * Math.sin(D) - 0.030383 * Math.sin(M + Mp));
  const beta = D2R * (5.128122 * Math.sin(F) + 0.280602 * Math.sin(Mp + F) + 0.277693 * Math.sin(Mp - F) + 0.173238 * Math.sin(2 * D - F) + 0.055413 * Math.sin(2 * D - Mp + F)
    + 0.046272 * Math.sin(2 * D - Mp - F) + 0.032573 * Math.sin(2 * D + F));
  return eclToEq(lam, beta, obliquity(jd));
}
/** Moon phase angle: 0 = new, 0.5 = full (elongation / 360). */
export function moonPhase(jd: number) {
  const s = sunVec(jd), m = moonVec(jd);
  const ls = Math.atan2(s[1], s[0]), lm = Math.atan2(m[1], m[0]);
  return ((((lm - ls) / TAU) % 1) + 1) % 1;
}
// JPL "Keplerian elements for approximate positions of the major planets" (1800-2050): a, e, I, L, long.peri, long.node and their rates per century
const PL: Record<string, number[]> = {
  Mercury: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  Venus: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255, 0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
  Earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
  Mars: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  Jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  Saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
};
function helio(name: string, T: number): V3 {
  const p = PL[name]!;
  const a = p[0]! + p[6]! * T, e = p[1]! + p[7]! * T, I = (p[2]! + p[8]! * T) * D2R, L = p[3]! + p[9]! * T, w = p[4]! + p[10]! * T, Om = (p[5]! + p[11]! * T) * D2R;
  const wp = (w * D2R) - Om;
  let M = ((((L - w) % 360) + 360) % 360) * D2R;
  if (M > Math.PI) M -= TAU;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(wp), sw = Math.sin(wp), cO = Math.cos(Om), sO = Math.sin(Om), cI = Math.cos(I), sI = Math.sin(I);
  return [(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp, (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp, (sw * sI) * xp + (cw * sI) * yp];
}
/** Planet, geocentric equatorial unit vector of date, and its distance (AU). */
export function planetVec(name: 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn', jd: number): { v: V3; dist: number; helioDist: number } {
  const T = (jd - 2451545.0) / 36525;
  const p = helio(name, T), e = helio('Earth', T);
  const g: V3 = [p[0] - e[0], p[1] - e[1], p[2] - e[2]];
  const dist = Math.hypot(g[0], g[1], g[2]);
  const eps = obliquity(jd);
  const eq: V3 = [g[0], g[1] * Math.cos(eps) - g[2] * Math.sin(eps), g[1] * Math.sin(eps) + g[2] * Math.cos(eps)];
  return { v: norm(eq), dist, helioDist: Math.hypot(p[0], p[1], p[2]) };
}

// ------------------------------------------------------------------ observer, camera, projection
export interface SkyState {
  jd: number; lat: number; lon: number;
  /** view direction (degrees): yaw from North toward East, pitch up from the horizon, roll */
  yaw: number; pitch: number; roll: number;
  /** focal length in logical px at the centre of the picture */
  fpx: number;
  /** projection family: 1 rectilinear, 0.5 stereographic, 0 equidistant fisheye */
  s: number;
  /** centre of the projection, px from the frame centre (x right, y up) */
  cen: [number, number];
  /** radius of the dome disc in px (0 = none): outside it is black */
  maskR: number;
  mwGain: number; starGain: number; groundAmt: number;
  /** extra light on the horizon (a distant town): colour amount */
  glow: number;
  /** the limiting magnitude of the sky is taken from the Sun's altitude unless this is set */
  limMag?: number;
  /** pretend the Sun is at this altitude (degrees): keeps a time-lapse of the stars in the dark */
  sunAlt?: number;
  /** seconds, for the twinkle */
  time: number;
  /** years from now: every star moved by its proper motion (linear), for the time-travel shots */
  years?: number;
  /** 0..1: the synthetic deep field (fainter than the catalogue) for zoomed shots */
  deep?: number;
  /** star precession: a rotation about the pole (degrees) used by the long-time shots */
  forceDay?: number;
}
export const defaultState = (): SkyState => ({ jd: julianDay(2026, 12, 19, 18, 0), lat: 20, lon: 78, yaw: 180, pitch: 40, roll: 0, fpx: 800, s: 1, cen: [0, 0], maskR: 0, mwGain: 1, starGain: 1, groundAmt: 1, glow: 0, time: 0 });

export interface SkyFrame {
  st: SkyState;
  /** ENU axes expressed in J2000 equatorial coordinates (precession folded in): e = (v.E2, v.N2, v.U2) */
  E2: V3; N2: V3; U2: V3;
  /** the same axes in the equatorial frame of date (for the Sun, Moon and planets) */
  E: V3; N: V3; U: V3;
  R: V3; Uc: V3; F: V3;
  sunEnu: V3; sunAlt: number;
  limMag: number;
  /** vector (J2000 eq) -> ENU */
  enu(v: V3): V3;
  /** vector of date -> ENU */
  enuDate(v: V3): V3;
  /** ENU direction -> screen px (x right, y down, in the logical frame) or null when it cannot be drawn; th = angle from the view axis */
  projEnu(e: V3): { x: number; y: number; th: number } | null;
  /** J2000 vector -> screen */
  proj(v: V3): { x: number; y: number; th: number; alt: number } | null;
  /** screen px -> ENU direction (inverse of projEnu) */
  unproj(x: number, y: number): V3 | null;
}
export function skyFrame(st: SkyState): SkyFrame {
  const P = precessionMatrix(st.jd);
  const th = (gmstDeg(st.jd) + st.lon) * D2R, ph = st.lat * D2R;
  const E: V3 = [-Math.sin(th), Math.cos(th), 0];
  const N: V3 = [-Math.sin(ph) * Math.cos(th), -Math.sin(ph) * Math.sin(th), Math.cos(ph)];
  const U: V3 = [Math.cos(ph) * Math.cos(th), Math.cos(ph) * Math.sin(th), Math.sin(ph)];
  const E2 = mulMTV(P, E), N2 = mulMTV(P, N), U2 = mulMTV(P, U);
  const yaw = st.yaw * D2R, pit = st.pitch * D2R;
  const F: V3 = [Math.sin(yaw) * Math.cos(pit), Math.cos(yaw) * Math.cos(pit), Math.sin(pit)];
  let R: V3 = [Math.cos(yaw), -Math.sin(yaw), 0];
  let Uc = cross(R, F);
  const ro = st.roll * D2R;
  if (ro) { const R2: V3 = [R[0] * Math.cos(ro) + Uc[0] * Math.sin(ro), R[1] * Math.cos(ro) + Uc[1] * Math.sin(ro), R[2] * Math.cos(ro) + Uc[2] * Math.sin(ro)]; Uc = [-R[0] * Math.sin(ro) + Uc[0] * Math.cos(ro), -R[1] * Math.sin(ro) + Uc[1] * Math.cos(ro), -R[2] * Math.sin(ro) + Uc[2] * Math.cos(ro)]; R = R2; }
  const sunD = sunVec(st.jd);
  const sunEnu: V3 = [dot(sunD, E), dot(sunD, N), dot(sunD, U)];
  const sunAlt = st.sunAlt ?? Math.asin(sunEnu[2]) * R2D;
  const limMag = st.limMag ?? limitingMag(sunAlt);
  const enu = (v: V3): V3 => [dot(v, E2), dot(v, N2), dot(v, U2)];
  const enuDate = (v: V3): V3 => [dot(v, E), dot(v, N), dot(v, U)];
  const s = st.s, f = st.fpx;
  const projEnu = (e: V3) => {
    const cz = dot(e, F);
    const c0 = dot(e, R), c1 = dot(e, Uc);
    const t = Math.acos(Math.max(-1, Math.min(1, cz)));
    if (s > 1e-3 && s * t > Math.PI / 2 - 0.015) return null;
    const rr = s < 1e-3 ? f * t : (f * Math.tan(s * t)) / s;
    const dl = Math.hypot(c0, c1);
    const dx = dl > 1e-9 ? c0 / dl : 0, dy = dl > 1e-9 ? c1 / dl : 0;
    return { x: W / 2 + st.cen[0] + dx * rr, y: H / 2 - st.cen[1] - dy * rr, th: t };
  };
  const unproj = (x: number, y: number): V3 | null => {
    const px = x - W / 2 - st.cen[0], py = -(y - H / 2 - st.cen[1]);
    const rho = Math.hypot(px, py);
    const t = s < 1e-3 ? rho / f : Math.atan((s * rho) / f) / s;
    const dx = rho > 1e-9 ? px / rho : 0, dy = rho > 1e-9 ? py / rho : 0;
    const sn = Math.sin(t), cs = Math.cos(t);
    return [dx * sn * R[0] + dy * sn * Uc[0] + cs * F[0], dx * sn * R[1] + dy * sn * Uc[1] + cs * F[1], dx * sn * R[2] + dy * sn * Uc[2] + cs * F[2]];
  };
  return { st, E2, N2, U2, E, N, U, R, Uc, F, sunEnu, sunAlt, limMag, enu, enuDate, projEnu, proj: (v) => { const e = enu(v); const p = projEnu(e); return p ? { ...p, alt: Math.asin(e[2]) * R2D } : null; }, unproj };
}
/** limiting magnitude of the naked-eye sky by the Sun's altitude (degrees) */
export function limitingMag(sunAlt: number) {
  const pts: [number, number][] = [[6, -4.5], [0, -2.0], [-4, 0.0], [-8, 2.2], [-12, 4.3], [-16, 6.0], [-20, 7.2]];
  if (sunAlt >= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) if (sunAlt >= pts[i]![0]) { const a = pts[i - 1]!, b = pts[i]!; return a[1] + (b[1] - a[1]) * ((sunAlt - a[0]) / (b[0] - a[0])); }
  return 7.4;
}
/** slerp a great-circle arc between two unit vectors into n+1 points */
export function arc(a: V3, b: V3, n: number): V3[] {
  const d = Math.max(-1, Math.min(1, dot(a, b))), om = Math.acos(d), so = Math.sin(om);
  const out: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (so < 1e-6) out.push(a);
    else { const k1 = Math.sin((1 - t) * om) / so, k2 = Math.sin(t * om) / so; out.push([a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2]); }
  }
  return out;
}

// ------------------------------------------------------------------ data
export interface SkyData {
  n: number;
  /** J2000 unit vectors */
  xyz: Float32Array;
  mag: Float32Array; bv: Float32Array;
  /** proper motion mas/yr: RA (x cos dec), Dec */
  pm: Float32Array;
  hip: Int32Array;
  idx: Map<number, number>;
  mw: Float32Array;
  meta: {
    names: Record<string, string>; western: Record<string, number[][]>;
    orion_cultures: { culture: string; english: string; native: string | null; pron: string | null; licence: string; lines: number[][] }[];
    potawatomi_fisher: { culture: string; english: string; native: string | null; pron: string | null; licence: string; lines: number[][] };
  };
}
const URLS = import.meta.glob('./work/sky/*', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const url = (n: string) => { const u = URLS[`./work/sky/${n}`]; if (!u) throw new Error(`sky data missing: work/sky/${n} (run tools/make_sky_data.py)`); return u; };
let DATA: Promise<SkyData> | null = null;
export function loadSky(): Promise<SkyData> {
  if (!DATA) DATA = (async () => {
    const get = async (n: string) => (await fetch(url(n))).arrayBuffer();
    const [a, pm, hip, mw, meta] = await Promise.all([get('stars.f32'), get('stars.pm'), get('stars.hip'), get('mw.f32'), fetch('data/skydata.json').then((r) => r.json())]);
    const f = new Float32Array(a), n = f.length / 5;
    const xyz = new Float32Array(n * 3), mag = new Float32Array(n), bv = new Float32Array(n);
    for (let i = 0; i < n; i++) { xyz[i * 3] = f[i * 5]!; xyz[i * 3 + 1] = f[i * 5 + 1]!; xyz[i * 3 + 2] = f[i * 5 + 2]!; mag[i] = f[i * 5 + 3]!; bv[i] = f[i * 5 + 4]!; }
    const h = new Int32Array(hip), idx = new Map<number, number>();
    for (let i = 0; i < n; i++) idx.set(h[i]!, i);
    return { n, xyz, mag, bv, pm: new Float32Array(pm), hip: h, idx, mw: new Float32Array(mw), meta };
  })();
  return DATA;
}
/** unit vector (J2000) of a Hipparcos star */
export function starVec(d: SkyData, hip: number): V3 {
  const i = d.idx.get(hip);
  if (i === undefined) throw new Error(`HIP ${hip} not in the catalogue`);
  return [d.xyz[i * 3]!, d.xyz[i * 3 + 1]!, d.xyz[i * 3 + 2]!];
}
export const starMag = (d: SkyData, hip: number) => d.mag[d.idx.get(hip)!]!;
/** the star moved by its proper motion over `years` (linear: the usual way of drawing how a constellation changes) */
export function starAt(d: SkyData, hip: number, years: number): V3 {
  const i = d.idx.get(hip)!;
  const v = starVec(d, hip);
  const ra = Math.atan2(v[1], v[0]), de = Math.asin(v[2]);
  const dra = (d.pm[i * 2]! / Math.cos(de)) * years / 3.6e6 * D2R, dde = d.pm[i * 2 + 1]! * years / 3.6e6 * D2R;
  return eqVec((ra + dra) * R2D, (de + dde) * R2D);
}

/** B-V colour index -> linear RGB (blackbody, a little desaturated) */
export function bvRgb(bv: number): V3 {
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)), t = T / 100;
  let r: number, g: number, b: number;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; } else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); }
  if (t >= 66) b = 255; else if (t <= 19) b = 0; else b = 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number) => Math.pow(Math.max(0, Math.min(255, v)) / 255, 2.2);
  const rgb: V3 = [c(r), c(g), c(b)], L = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return [rgb[0] / L * 0.62 + 0.38, rgb[1] / L * 0.62 + 0.38, rgb[2] / L * 0.62 + 0.38].map((x) => Math.min(x, 2.6)) as V3;
}

// ------------------------------------------------------------------ the Milky Way texture (made once; galactic l, b)
function h3(x: number, y: number, z: number) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const fade = (t: number) => t * t * (3 - 2 * t);
function vn3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = fade(x - xi), fy = fade(y - yi), fz = fade(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), fx), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), fx), fy), l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), fx), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), fx), fy), fz);
}
function fbm3(x: number, y: number, z: number, o: number) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * vn3(x * f + i * 7.3, y * f - i * 3.1, z * f + i * 1.7); n += a; f *= 2.03; a *= 0.5; } return s / n; }
export function buildMilkyWay(d: SkyData): THREE.DataTexture {
  const NU = 2048, NV = 1024, SU = 256, SV = 128;
  const data = new Uint16Array(NU * NV * 4);
  const dens = (l: number, b: number) => { // bilinear read of the catalogue density, l 0..360, b -90..90
    const u = (l / 360) * SU - 0.5, v = ((b + 90) / 180) * SV - 0.5, u0 = Math.floor(u), v0 = Math.max(0, Math.min(SV - 2, Math.floor(v))), fu = u - u0, fv = Math.max(0, Math.min(1, v - v0));
    const g = (uu: number, vv: number) => d.mw[vv * SU + (((uu % SU) + SU) % SU)]!;
    return (g(u0, v0) * (1 - fu) + g(u0 + 1, v0) * fu) * (1 - fv) + (g(u0, v0 + 1) * (1 - fu) + g(u0 + 1, v0 + 1) * fu) * fv;
  };
  for (let j = 0; j < NV; j++) {
    const b = ((j + 0.5) / NV) * 180 - 90, cb = Math.cos(b * D2R), sb = Math.sin(b * D2R);
    for (let i = 0; i < NU; i++) {
      const l = ((i + 0.5) / NU) * 360, lw = l > 180 ? l - 360 : l;
      const dx = cb * Math.cos(l * D2R), dy = cb * Math.sin(l * D2R), dz = sb;
      const band = Math.exp(-(b * b) / (2 * 7.5 * 7.5));
      const bulge = Math.exp(-((lw / 36) ** 2 + (b / 11) ** 2));
      const arms = 0.82 + 0.35 * Math.cos((lw + 30) * D2R * 1.6);
      const n1 = fbm3(dx * 5, dy * 5, dz * 5, 5), n2 = fbm3(dx * 9 + 5, dy * 9, dz * 26, 3), n3 = fbm3(dx * 38, dy * 38, dz * 38, 3);
      let I = 0.20 * dens(l, b) + 0.36 * band * arms * (0.5 + 1.3 * (n1 - 0.5)) + 0.66 * bulge * (0.65 + 0.9 * (n1 - 0.4));
      const lane = Math.min(1, Math.max(0, (n2 - 0.46) / 0.15)) * Math.exp(-(b * b) / (2 * 5.0 * 5.0)) * (0.55 + 0.45 * Math.exp(-((lw / 70) ** 2)));
      I *= 1 - 0.93 * lane;
      I *= 0.70 + 0.60 * (n3 - 0.2);
      I = Math.max(0, I);
      const warm = Math.min(1, bulge * 1.3 + 0.12 * band);
      const r = I * (0.66 + 0.34 * warm), g = I * (0.78 + 0.08 * warm), bl = I * (1.0 - 0.28 * warm);
      const k = (j * NU + i) * 4;
      data[k] = THREE.DataUtils.toHalfFloat(r); data[k + 1] = THREE.DataUtils.toHalfFloat(g); data[k + 2] = THREE.DataUtils.toHalfFloat(bl); data[k + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const tex = new THREE.DataTexture(data, NU, NV, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
/** ridge heights (as sin of altitude) around the horizon: r far, g middle, b near; azimuth 0..2pi wraps */
export function buildRidges(seed = 3): THREE.DataTexture {
  const N = 1024;
  const data = new Uint16Array(N * 4);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, cx = Math.cos(a), cy = Math.sin(a);
    const far = 0.012 + 0.030 * fbm3(cx * 1.7 + seed, cy * 1.7, 0.3, 4) + 0.012 * Math.max(0, fbm3(cx * 6, cy * 6, 1.1 + seed, 3) - 0.45);
    const mid = 0.006 + 0.036 * fbm3(cx * 2.4, cy * 2.4 + seed, 7.7, 4) + 0.008 * fbm3(cx * 11, cy * 11, 4.4, 3);
    const near = -0.004 + 0.030 * fbm3(cx * 3.1 + 2.0, cy * 3.1, seed + 5.5, 4) + 0.020 * Math.max(0, fbm3(cx * 22, cy * 22, 9.9, 3) - 0.5);
    data[i * 4] = THREE.DataUtils.toHalfFloat(far); data[i * 4 + 1] = THREE.DataUtils.toHalfFloat(mid); data[i * 4 + 2] = THREE.DataUtils.toHalfFloat(near); data[i * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const tex = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------ shaders
const SKY_COMMON = /* glsl */ `
uniform vec2 uRes; uniform vec2 uCen; uniform float uFpx; uniform float uS; uniform float uMaskR;
uniform vec3 uR; uniform vec3 uUc; uniform vec3 uF;
uniform vec3 uE2; uniform vec3 uN2; uniform vec3 uU2;
uniform vec3 uSun; uniform float uSunAlt; uniform float uGlow; uniform float uTime;
vec3 rayDir(vec2 p, out float th) {
  float rho = length(p);
  th = uS < 0.001 ? rho / uFpx : atan(uS * rho / uFpx) / uS;
  vec2 d = rho > 1e-5 ? p / rho : vec2(0.0);
  return d.x * sin(th) * uR + d.y * sin(th) * uUc + cos(th) * uF;
}
// the clear sky: twilight by the Sun's altitude, the Sun's glow, a faint airglow and an optional town glow on the horizon
vec3 skyColour(vec3 e) {
  float h = clamp(e.z, 0.0, 1.0);
  float cosS = clamp(dot(e, uSun), -1.0, 1.0);
  float sd = degrees(acos(cosS));
  float tw = smoothstep(-19.0, -3.0, uSunAlt);
  // palettes by the Sun's altitude: night (-19), deep twilight (-8), sunset (0), golden hour (+6), day (+25)
  float a = uSunAlt;
  float w1 = smoothstep(-19.0, -8.0, a), w2 = smoothstep(-8.0, 0.0, a), w3 = smoothstep(0.0, 6.0, a), w4 = smoothstep(6.0, 25.0, a);
  vec3 zen = mix(mix(mix(mix(vec3(0.00045, 0.0016, 0.0085), vec3(0.0035, 0.0095, 0.038), w1), vec3(0.016, 0.036, 0.120), w2), vec3(0.034, 0.085, 0.270), w3), vec3(0.060, 0.175, 0.470), w4);
  vec3 hor = mix(mix(mix(mix(vec3(0.0026, 0.0095, 0.029), vec3(0.030, 0.040, 0.095), w1), vec3(0.17, 0.12, 0.17), w2), vec3(0.26, 0.24, 0.32), w3), vec3(0.30, 0.44, 0.70), w4);
  float k = pow(1.0 - h, 2.6);
  vec3 col = mix(zen, hor, k);
  // the glow around the Sun: wide and orange near the horizon, a tight warm glare and the disc
  float low = smoothstep(16.0, -1.0, uSunAlt) * smoothstep(-19.0, -4.0, uSunAlt);
  float wide = exp(-sd / 38.0) * (0.35 + 0.65 * exp(-h * 3.2));
  vec3 dusk = mix(vec3(1.0, 0.26, 0.07), vec3(1.0, 0.52, 0.20), smoothstep(-8.0, 4.0, uSunAlt));
  col += dusk * wide * low * 0.60 * (1.0 + 2.4 * exp(-sd / 10.0));
  col += vec3(0.55, 0.20, 0.45) * exp(-sd / 60.0) * low * 0.08 * (1.0 - h);                 // the pink belt opposite to the glow
  col += vec3(1.0, 0.62, 0.28) * exp(-sd / 2.6) * smoothstep(-3.0, 6.0, uSunAlt) * 0.35;   // the Sun's own glare, warm
  col += vec3(1.0, 0.80, 0.46) * smoothstep(0.55, 0.22, sd) * smoothstep(-3.0, 1.0, uSunAlt) * 8.0; // the disc
  // airglow and a town on the horizon
  col += vec3(0.004, 0.007, 0.006) * (1.0 - tw) * pow(1.0 - h, 3.0);
  float az = atan(e.x, e.y);
  col += vec3(0.95, 0.52, 0.22) * uGlow * 0.020 * pow(1.0 - h, 5.0) * (0.55 + 0.45 * cos(az - 2.6));
  return col;
}`;

const BG_FRAG = /* glsl */ `
${SKY_COMMON}
uniform sampler2D uMW; uniform mat3 uGal; uniform float uMWGain; uniform float uDeep; uniform float uDeepN;
void main() {
  vec2 p = (vUv - 0.5) * uRes - uCen;
  float th; vec3 e = rayDir(p, th);
  if (uMaskR > 0.0 && length(p) > uMaskR) { fragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 col = skyColour(e);
  vec3 v = e.x * uE2 + e.y * uN2 + e.z * uU2;
  vec3 g = uGal * v;
  float l = atan(g.y, g.x), b = asin(clamp(g.z, -1.0, 1.0));
  vec3 mw = texture(uMW, vec2(l / TAU, b / PI + 0.5)).rgb;
  float night = 1.0 - smoothstep(-20.0, -8.0, uSunAlt);
  float ext = smoothstep(-0.03, 0.30, e.z);
  col += mw * uMWGain * night * (0.15 + 0.85 * ext);
  // a deep field for the zoomed shots (the catalogue ends at magnitude 12): faint stars on a hash grid, one per cell at most
  if (uDeep > 0.001) {
    vec3 q = v * uDeepN;
    vec3 cell = floor(q);
    vec3 h = hash33(cell + 3.0);
    float on = step(1.0 - 0.30, hash13(cell + 17.0));
    vec3 sp = normalize((cell + 0.5 + (h - 0.5) * 0.45) / uDeepN);
    float dpx = length(v - sp) * uFpx;
    float r = hash13(cell + 5.0);
    float k = r * r * r;
    float sig = 0.62 + 0.55 * k;
    float inten = mix(0.035, 0.55, k) * on;
    vec3 tint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.82, 0.62), hash13(cell + 9.0));
    col += tint * inten * exp(-(dpx * dpx) / (2.0 * sig * sig)) * uDeep * night;
  }
  fragColor = vec4(col, 1.0);
}`;

const GROUND_FRAG = /* glsl */ `
${SKY_COMMON}
uniform sampler2D uRidge; uniform float uGround;
void main() {
  vec2 p = (vUv - 0.5) * uRes - uCen;
  float th; vec3 e = rayDir(p, th);
  if (uMaskR > 0.0 && length(p) > uMaskR) discard;
  float z = e.z;
  if (z > 0.16 || uGround < 0.001) discard;
  float az = atan(e.x, e.y);
  vec3 rh = texture(uRidge, vec2(az / TAU + 0.5, 0.5)).rgb;
  float aa = max(fwidth(z) * 1.1, 0.0007);
  float far = 1.0 - smoothstep(rh.r - aa, rh.r + aa, z);
  float mid = 1.0 - smoothstep(rh.g - aa, rh.g + aa, z);
  float nea = 1.0 - smoothstep(rh.b - aa, rh.b + aa, z);
  vec3 hz = skyColour(normalize(vec3(e.x, e.y, 0.01)));
  float rimF = exp(-max(z - rh.r, 0.0) / 0.006), rimM = exp(-max(z - rh.g, 0.0) / 0.005);
  vec3 cF = hz * 0.55 + vec3(0.0016, 0.0026, 0.0055) + hz * 0.5 * rimF;
  vec3 cM = hz * 0.20 + vec3(0.0009, 0.0014, 0.0032) + hz * 0.25 * rimM;
  vec3 cN = hz * 0.05 + vec3(0.0003, 0.0004, 0.0009);
  vec4 o = vec4(0.0);
  o = vec4(mix(o.rgb, cF, far), max(o.a, far));
  o = vec4(mix(o.rgb, cM, mid), max(o.a, mid));
  o = vec4(mix(o.rgb, cN, nea), max(o.a, nea));
  // below the lowest ridge everything is ground: the same dark as the near ridge
  o.a = max(o.a, step(z, -0.0005));
  o.rgb = mix(o.rgb, cN, step(z, -0.0005));
  fragColor = vec4(o.rgb * o.a * uGround, o.a * uGround);
}`;

const STAR_VERT = /* glsl */ `
precision highp float;
in vec3 position; in float aMag; in vec3 aCol; in float aId; in float aSp; in vec2 aPm;
uniform vec3 uE2; uniform vec3 uN2; uniform vec3 uU2; uniform vec3 uR; uniform vec3 uUc; uniform vec3 uF;
uniform float uFpx; uniform float uS; uniform vec2 uRes; uniform vec2 uCen; uniform float uMaskR; uniform float uPx;
uniform float uLim; uniform float uGain; uniform float uTime; uniform float uSizeK; uniform float uMinMag; uniform float uSpike; uniform float uYears;
out vec3 vCol; out float vI; out float vSz; out float vS; out float vSp;
void kill() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vI = 0.0; vCol = vec3(0.0); vSz = 1.0; vS = 1.0; vSp = 0.0; }
void main() {
  vec3 pos = position;
  if (abs(uYears) > 0.5) {
    vec3 ex = normalize(cross(vec3(0.0, 0.0, 1.0), pos) + vec3(1e-9, 0.0, 0.0));
    vec3 ey = cross(pos, ex);
    vec2 mv = aPm * uYears;
    float ml = length(mv);
    mv *= min(1.0, 0.5 / max(ml, 1e-6));            // the fastest nearby stars are held at 0.5 rad: a straight line is not their real path
    pos = normalize(pos + ex * mv.x + ey * mv.y);
  }
  vec3 e = vec3(dot(pos, uE2), dot(pos, uN2), dot(pos, uU2));
  vec3 c = vec3(dot(e, uR), dot(e, uUc), dot(e, uF));
  float th = acos(clamp(c.z, -1.0, 1.0));
  float lim = uS < 0.001 ? 3.2 : 1.5707963 / uS - 0.015;
  float vis = 1.0 - smoothstep(uLim - 1.6, uLim + 0.4, aMag);
  float ext = smoothstep(-0.02, 0.2, e.z);
  if (th > lim || vis <= 0.001 || aMag < uMinMag || (uMaskR > 0.0 && e.z < 0.0)) { kill(); return; }
  float rr = uS < 0.001 ? uFpx * th : uFpx * tan(uS * th) / uS;
  vec2 d = c.xy; float dl = length(d); d = dl > 1e-7 ? d / dl : vec2(0.0);
  vec2 p = d * rr + uCen;
  if (uMaskR > 0.0 && length(p - uCen) > uMaskR) { kill(); return; }
  gl_Position = vec4(p / (0.5 * uRes), 0.0, 1.0);
  float fl = pow(10.0, -0.4 * (aMag - 2.0));
  float inten = pow(fl, 0.5) * 2.0;
  float tw = 1.0 + 0.10 * sin(uTime * (2.0 + 5.0 * (1.0 - clamp(e.z, 0.0, 1.0))) + aId * 6.2831) * (1.0 - smoothstep(1.5, 4.5, aMag) * 0.5);
  float size = (1.25 + 1.60 * pow(fl, 0.30)) * uSizeK;
  vI = inten * vis * ext * uGain * tw;
  vCol = aCol; vSz = size; vSp = aSp * uSpike;
  float S = max(max(4.0, size * 3.2), vSp * 96.0);
  vS = S;
  gl_PointSize = S * uPx;
}`;
const STAR_FRAG = /* glsl */ `
precision highp float;
in vec3 vCol; in float vI; in float vSz; in float vS; in float vSp;
out vec4 fragColor;
void main() {
  vec2 pp = (gl_PointCoord * 2.0 - 1.0) * (vS * 0.5);            // px from the star's centre
  float r = length(pp);
  float sig = vSz * 0.42;
  float core = exp(-(r * r) / (2.0 * sig * sig));
  float hl = vSz * 2.6;
  float edge = vSp > 0.01 ? exp(-(vS * 0.5) / hl) : 0.0;             // the glint stars' sprites are big: the halo goes to zero at the sprite's edge so no disc shows
  float halo = max(exp(-r / hl) - edge, 0.0) / (1.0 - edge) * 0.10;
  float a = core + halo;
  if (vSp > 0.01) {                                                  // four-point glint on the brightest stars
    float L = vS * 0.5;
    float h = exp(-abs(pp.y) * 1.1) * exp(-abs(pp.x) / (L * 0.34)) * smoothstep(L, L * 0.55, abs(pp.x));
    float v = exp(-abs(pp.x) * 1.1) * exp(-abs(pp.y) / (L * 0.34)) * smoothstep(L, L * 0.55, abs(pp.y));
    a += vSp * 0.9 * (h + v);
  }
  a *= smoothstep(vS * 0.5, vS * 0.42, r);
  fragColor = vec4(vCol * vI * a, 1.0);
}`;

// ------------------------------------------------------------------ the renderer
export class SkyRenderer {
  bg: FSPass; ground: FSPass;
  stars: THREE.Points; starMat: THREE.RawShaderMaterial;
  private starScene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  mwTex: THREE.DataTexture; ridgeTex: THREE.DataTexture;
  gal = new THREE.Matrix3().set(-0.0548755604, -0.8734370902, -0.4838350155, 0.4941094279, -0.4448296300, 0.7469822445, -0.8676661490, -0.1980763734, 0.4559837762);

  constructor(public data: SkyData, seed = 3) {
    this.mwTex = buildMilkyWay(data);
    this.ridgeTex = buildRidges(seed);
    const common = () => ({
      uRes: { value: new THREE.Vector2(W, H) }, uCen: { value: new THREE.Vector2() }, uFpx: { value: 800 }, uS: { value: 1 }, uMaskR: { value: 0 },
      uR: { value: new THREE.Vector3() }, uUc: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() },
      uE2: { value: new THREE.Vector3() }, uN2: { value: new THREE.Vector3() }, uU2: { value: new THREE.Vector3() },
      uSun: { value: new THREE.Vector3() }, uSunAlt: { value: -30 }, uGlow: { value: 0 }, uTime: { value: 0 },
    });
    this.bg = new FSPass(BG_FRAG, { ...common(), uMW: { value: this.mwTex }, uGal: { value: this.gal }, uMWGain: { value: 0.05 }, uDeep: { value: 0 }, uDeepN: { value: 100 } });
    this.ground = new FSPass(GROUND_FRAG, { ...common(), uRidge: { value: this.ridgeTex }, uGround: { value: 1 } }, { blending: THREE.NormalBlending, transparent: true });
    const m = this.ground.mat;
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;

    const n = data.n, col = new Float32Array(n * 3), id = new Float32Array(n), sp = new Float32Array(n), pmr = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const c = bvRgb(data.bv[i]!); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; id[i] = (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296;
      sp[i] = Math.max(0, Math.min(1, (2.1 - data.mag[i]!) / 2.7));
      pmr[i * 2] = data.pm[i * 2]! * D2R / 3.6e6; pmr[i * 2 + 1] = data.pm[i * 2 + 1]! * D2R / 3.6e6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data.xyz, 3));
    g.setAttribute('aMag', new THREE.BufferAttribute(data.mag, 1));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aId', new THREE.BufferAttribute(id, 1));
    g.setAttribute('aSp', new THREE.BufferAttribute(sp, 1));
    g.setAttribute('aPm', new THREE.BufferAttribute(pmr, 2));
    this.starMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
      uniforms: { ...common(), uPx: { value: 1 }, uLim: { value: 7 }, uGain: { value: 1 }, uSizeK: { value: 1 }, uMinMag: { value: -9 }, uSpike: { value: 1 }, uYears: { value: 0 } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.stars = new THREE.Points(g, this.starMat);
    this.stars.frustumCulled = false;
    this.starScene.add(this.stars);
  }

  private apply(u: Record<string, THREE.IUniform>, fr: SkyFrame) {
    const st = fr.st, v = (k: string, a: V3) => (u[k]!.value as THREE.Vector3).set(a[0], a[1], a[2]);
    (u.uCen!.value as THREE.Vector2).set(st.cen[0], st.cen[1]);
    u.uFpx!.value = st.fpx; u.uS!.value = st.s; u.uMaskR!.value = st.maskR; u.uTime!.value = st.time; u.uSunAlt!.value = fr.sunAlt; u.uGlow!.value = st.glow;
    v('uR', fr.R); v('uUc', fr.Uc); v('uF', fr.F); v('uE2', fr.E2); v('uN2', fr.N2); v('uU2', fr.U2); v('uSun', fr.sunEnu);
  }
  /** the ground alone, over what is in `out` (for a sky that was drawn and smeared without it) */
  renderGround(renderer: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget, fr: SkyFrame) {
    if (fr.st.groundAmt <= 0.001) return;
    this.apply(this.ground.u, fr);
    this.ground.u.uGround!.value = fr.st.groundAmt;
    this.ground.render(renderer, out, false);
  }
  /** background, stars and ground into `out` (the background pass replaces what is there, unless `additive`: then the sky is added, for a viewport next to others) */
  render(renderer: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget, fr: SkyFrame, o: { stars?: boolean; ground?: boolean; minMag?: number; sizeK?: number; spike?: number; additive?: boolean } = {}) {
    const st = fr.st;
    this.apply(this.bg.u, fr);
    this.bg.u.uMWGain!.value = 0.05 * st.mwGain;
    this.bg.u.uDeep!.value = st.deep ?? 0;
    this.bg.u.uDeepN!.value = Math.max(40, st.fpx / 14);
    const bm = this.bg.mat;
    if (o.additive) { bm.blending = THREE.CustomBlending; bm.blendEquation = THREE.AddEquation; bm.blendSrc = THREE.OneFactor; bm.blendDst = THREE.OneFactor; bm.blendSrcAlpha = THREE.ZeroFactor; bm.blendDstAlpha = THREE.OneFactor; }
    else bm.blending = THREE.NoBlending;
    this.bg.render(renderer, out, false);
    if (o.stars !== false) {
      this.apply(this.starMat.uniforms, fr);
      this.starMat.uniforms.uPx!.value = rtScale(out);
      this.starMat.uniforms.uLim!.value = fr.limMag;
      this.starMat.uniforms.uGain!.value = st.starGain;
      this.starMat.uniforms.uSizeK!.value = o.sizeK ?? 1;
      this.starMat.uniforms.uMinMag!.value = o.minMag ?? -9;
      this.starMat.uniforms.uSpike!.value = o.spike ?? 1;
      this.starMat.uniforms.uYears!.value = st.years ?? 0;
      renderer.setRenderTarget(out);
      renderer.render(this.starScene, this.cam);
    }
    if (o.ground !== false && st.groundAmt > 0.001) {
      this.apply(this.ground.u, fr);
      this.ground.u.uGround!.value = st.groundAmt;
      this.ground.render(renderer, out, false);
    }
  }
}
