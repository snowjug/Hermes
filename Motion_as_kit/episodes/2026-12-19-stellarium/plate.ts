// plate.ts: what the beat modules share with the plate (types and small helpers; no state).
import { skyFrame, type SkyData, type SkyFrame, type SkyRenderer, type SkyState, type V3, R2D, D2R } from '@ep/sky';
import type { LineBatch } from '@engine/lines';

export interface Site { name: string; lat: number; lon: number; utc: number; seed: number }
export const SITES: Record<string, Site> = {
  atacama: { name: 'ATACAMA DESERT, CHILE', lat: -24.627, lon: -70.404, utc: -4, seed: 3 },
  maunakea: { name: 'MAUNA KEA, HAWAII', lat: 19.82, lon: -155.47, utc: -10, seed: 9 },
  lapalma: { name: 'LA PALMA, CANARY ISLANDS', lat: 28.76, lon: -17.89, utc: 0, seed: 21 },
};
export const fmtLat = (v: number) => `${Math.abs(v).toFixed(1)}\u00B0${v >= 0 ? 'N' : 'S'}`;
export const fmtLon = (v: number) => `${Math.abs(v).toFixed(1)}\u00B0${v >= 0 ? 'E' : 'W'}`;
export const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const pad2 = (n: number) => String(n).padStart(2, '0');
export const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** 1234567 -> "1,234,567" with a real minus sign */
export const fmtInt = (n: number) => { const r = Math.round(n); return (r < 0 ? '\u2212' : '') + Math.abs(r).toLocaleString('en-US'); };

/** point the camera at a J2000 direction */
export function lookAt(st: SkyState, v: V3) {
  const fr = skyFrame({ ...st });
  const e = fr.enu(v);
  st.yaw = ((Math.atan2(e[0], e[1]) * R2D) + 360) % 360;
  st.pitch = Math.asin(e[2]) * R2D;
}

/** roll the view so that celestial north points up at the centre of the picture (the way a star chart is drawn) */
export function northUp(st: SkyState, v: V3) {
  const ra = Math.atan2(v[1], v[0]), de = Math.asin(v[2]), eps = 0.4 * D2R;
  const n: V3 = [Math.cos(de + eps) * Math.cos(ra), Math.cos(de + eps) * Math.sin(ra), Math.sin(de + eps)];
  const lean = (roll: number) => {
    const fr = skyFrame({ ...st, roll });
    const p = fr.proj(v), q = fr.proj(n);
    return p && q ? Math.atan2(q.x - p.x, p.y - q.y) : 0;
  };
  const a = lean(0) * R2D;
  st.roll = Math.abs(lean(a)) < Math.abs(lean(-a)) ? a : -a;
}

/** gnomonic (tangent-plane) projection about (ra0, de0), all in radians: north up, east to the left; behind the tangent point it divides by a value near zero, so keep windows small */
export function gnomonic(v: V3, ra0: number, de0: number): [number, number] {
  const ra = Math.atan2(v[1], v[0]), de = Math.asin(v[2]), da = ra - ra0;
  const D = Math.sin(de0) * Math.sin(de) + Math.cos(de0) * Math.cos(de) * Math.cos(da);
  return [-(Math.cos(de) * Math.sin(da)) / D, (Math.cos(de0) * Math.sin(de) - Math.sin(de0) * Math.cos(de) * Math.cos(da)) / D];
}

/** what a beat may use from the plate */
export interface Plate {
  data: SkyData;
  sky: SkyRenderer;
  fr: SkyFrame;
  L: number[];
  Le: number[];
  s(k: string, d?: number): number;
  e(k: string, d?: number): number;
  base(site: Site, y: number, m: number, d: number, hLocal: number): SkyState;
  ctx: { end: number; renderer: import('three').WebGLRenderer; lyrics: { lines: { start: number; end: number; words: { w: string; start: number; end: number }[] }[] } };
  fx: LineBatch;
}
