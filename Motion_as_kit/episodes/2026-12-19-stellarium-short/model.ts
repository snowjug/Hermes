// The Short's simplified precession model and the polar chart's projection. Pure maths, shared by the plate (wheel.ts, scenes/main.ts) and mirrored by tools/pole_model.py.
// ILLUSTRATION: a rigid circle of 23.4393 degrees around the ecliptic pole (J2000 RA 18h, Dec +66.56) with a 25,772-year period; it is not Stellarium's IAU2006 precession.
// Checked against the Hipparcos positions: 46.96 degrees from Polaris at +14,000 years; Polaris closest (0.46 degrees) in 2100.
export const DEG = Math.PI / 180;
export const EPS = 23.4393 * DEG;
export const PERIOD = 25772;
/** the chart's rim is 55 degrees from the pole (Dec +35); world units: the rim has radius CHART_R */
export const RIM_DEG = 55;
export const CHART_R = 0.9;
export const UNIT = CHART_R / RIM_DEG;   // world units per degree on the chart
export type V3 = [number, number, number];

const AX: V3 = [0, -Math.sin(EPS), Math.cos(EPS)];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** unit vector of the pole of date, t years after the chart epoch (J2000 equatorial frame): the J2000 pole rotated about the ecliptic pole by -2 pi t / 25772 */
export function pole(t: number): V3 {
  const th = (-2 * Math.PI * t) / PERIOD, c = Math.cos(th), s = Math.sin(th);
  const v: V3 = [0, 0, 1];
  const k = cross(AX, v), d = dot(AX, v) * (1 - c);
  return [v[0] * c + k[0] * s + AX[0] * d, v[1] * c + k[1] * s + AX[1] * d, v[2] * c + k[2] * s + AX[2] * d];
}
export const radec = (raDeg: number, decDeg: number): V3 => {
  const ra = raDeg * DEG, de = decDeg * DEG;
  return [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)];
};
/** angular separation in degrees */
export const sep = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) / DEG;

/**
 * Azimuthal equidistant projection about the J2000 north pole: the chart plane (x right, y up, world units) with RA 18h straight up and RA growing clockwise
 * (the sky as seen from the inside of the celestial sphere, looking up). The rim (Dec +35) is at radius CHART_R.
 */
export function project(v: V3): [number, number] {
  const dec = Math.asin(Math.max(-1, Math.min(1, v[2]))), ra = Math.atan2(v[1], v[0]);
  const r = ((Math.PI / 2 - dec) / DEG) * UNIT, th = ra - 1.5 * Math.PI;
  return [r * Math.sin(th), r * Math.cos(th)];
}
export const projectRaDec = (raDeg: number, decDeg: number) => project(radec(raDeg, decDeg));
/** the chart position of the pole of date */
export const polePos = (t: number) => project(pole(t));
/** the ecliptic pole (the centre of the precession circle) on the chart */
export const eclipticPole = (): [number, number] => project(AX);

/** years from the chart epoch to the pole's closest pass of a star (searched over one cycle from t0) */
export function closestPass(star: V3, t0 = 0, t1 = PERIOD, step = 10) {
  let best = 1e9, bt = t0;
  for (let t = t0; t <= t1; t += step) { const d = sep(pole(t), star); if (d < best) { best = d; bt = t; } }
  return { t: bt, deg: best };
}
