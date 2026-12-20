// beat_sights.ts: "It simulates shooting stars, comet tails, and eclipses, too."   (the site's own feature list; drawn here as illustrations)
//   a: meteors over a night patch   b: a comet with its two tails   c: a total eclipse (corona, the diamond ring)
import { eqVec, type SkyState } from '@ep/sky';
import type { LineBatch } from '@engine/lines';
import { ASH, BONE, GOLD, ICE, EMBER, SERIFI, MONOB, clamp, ease, lerp, TAU, rgb, font, tagText, glint, glow, softGlow, lin, sine } from '@ep/zlook';
import { SITES, hash, lookAt, type Plate } from '@ep/plate';
import { dipperState } from '@ep/beat_dipper';

type C = CanvasRenderingContext2D;
const SITE = SITES.lapalma!;

interface W { shoot: number; stars: number; comet: number; tails: number; eclipses: number; too: number }
function w(P: Plate): W { return { shoot: P.s('shooting'), stars: P.s('starsS'), comet: P.s('comet'), tails: P.s('tails'), eclipses: P.s('eclipses'), too: P.s('too') }; }
/** which of the three scenes: 0 meteors, 1 comet, 2 eclipse */
export function sightIndex(P: Plate, t: number) { const k = w(P); return t < k.comet - 0.08 ? 0 : t < k.eclipses - 0.1 ? 1 : 2; }
/** the eclipse's Moon opens like an iris onto the next beat's sky: it starts here and is wide open at the cut */
export function irisT0(P: Plate) { return P.L[5]! - 0.4; }

export function sightsState(P: Plate, t: number): SkyState {
  // the cut from the Dipper is a continuation: the same sky and the same camera, which then pulls back and pans to this beat's own view
  const dip = dipperState(P, P.L[4]!).st;
  const st = P.base(SITE, 2026, 12, 21, 4.6);
  st.time = t; st.sunAlt = -30; st.groundAmt = 0; st.mwGain = 3.4; st.starGain = 1.15;
  st.years = dip.years;
  const idx = sightIndex(P, t);
  const own = { ...st };
  lookAt(own, eqVec(idx === 0 ? 120 : 40, idx === 0 ? 38 : 26));
  const kk = ease.inOutCubic(clamp((t - P.L[4]!) / 0.9));
  st.yaw = dip.yaw + ((((own.yaw - dip.yaw) % 360) + 540) % 360 - 180) * kk;
  st.pitch = lerp(dip.pitch, own.pitch, kk);
  st.fpx = Math.exp(lerp(Math.log(dip.fpx), Math.log(760 + 20 * (t - P.L[4]!)), kk));
  st.pitch = Math.min(st.pitch, 74);
  return st;
}

// ------------------------------------------------------------------ meteors (additive lines)
export interface Meteor { t0: number; x0: number; y0: number; x1: number; y1: number; trail?: number; w?: number; dur?: number }
/** where a meteor's head is at time t, how far it has gone (0..1) and its flare (a bolide flash mid-flight) */
export function meteorHead(m: Meteor, t: number) {
  const dur = m.dur ?? 0.5, u = (t - m.t0) / dur, head = ease.outQuad(clamp(u));
  const flare = Math.exp(-Math.pow((u - 0.5) / 0.16, 2)) * (u > 0 && u < 1.1 ? 1 : 0);
  return { u, x: lerp(m.x0, m.x1, head), y: lerp(m.y0, m.y1, head), head, flare };
}
/** a meteor: a bright head, a tapered trail, and a train that stays and fades for about a second after the head is gone */
export function linesMeteor(X: LineBatch, t: number, m: Meteor) {
  const { u, x: hx, y: hy, head } = meteorHead(m, t);
  if (u < 0 || u > 3.4) return;
  const dx = m.x1 - m.x0, dy = m.y1 - m.y0, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, w = m.w ?? 5;
  const trailF = Math.min(1, (m.trail ?? 640) / len);
  const s1 = u <= 1 ? head : 1;                                                    // the visible span along the path: [s0, s1]
  const s0at1 = Math.max(0, 1 - trailF);
  const s0 = u <= 1 ? Math.max(0, head - trailF * clamp(u * 2.4)) : lerp(s0at1, 1, clamp((u - 1) / 2.0));
  const fade = u <= 1 ? 1 : Math.pow(1 - clamp((u - 1) / 2.4), 1.6);
  if (s1 - s0 < 0.002 || fade <= 0) return;
  const N = 28, [r, g, b] = lin('#CFE4FF', 2.4);
  for (let i = 0; i < N; i++) {
    const a0 = i / N, a1 = (i + 1) / N;                                            // 0 at the head end
    const f0 = s1 - (s1 - s0) * a0, f1 = s1 - (s1 - s0) * a1;
    X.seg(m.x0 + dx * f0, m.y0 + dy * f0, 0, m.x0 + dx * f1, m.y0 + dy * f1, 0, w * (1 - a0) + 0.8, r, g, b, (1 - a0) * (1 - a0) * 0.95 * fade);
  }
  if (u <= 1.1) { const [wr, wg, wb] = lin('#FFFFFF', 4); X.seg(hx, hy, 0, hx - ux * 18, hy - uy * 18, 0, w + 1.5, wr, wg, wb, 1 - clamp((u - 0.9) / 0.3)); }
}
const METEORS = (P: Plate): Meteor[] => {
  const k = w(P), t0 = P.L[4]! + 0.08;
  return [
    { t0, x0: 1560, y0: 120, x1: 640, y1: 560, trail: 820, w: 5.5, dur: 0.6 },
    { t0: Math.max(k.shoot - 0.08, t0 + 0.5), x0: 1780, y0: 300, x1: 1100, y1: 640, trail: 520, w: 4.6, dur: 0.46 },
    { t0: k.shoot + 0.5, x0: 980, y0: 210, x1: 300, y1: 470, trail: 620, w: 4.8, dur: 0.5 },
    { t0: k.shoot + 0.95, x0: 1400, y0: 130, x1: 760, y1: 430, trail: 700, w: 5, dur: 0.52 },
  ];
};
export function linesSights(P: Plate, X: LineBatch, t: number) {
  if (sightIndex(P, t) !== 0) return;
  for (const m of METEORS(P)) linesMeteor(X, t, m);
}

// ------------------------------------------------------------------ the comet and the eclipse (2D)
function comet(c: C, t: number, P: Plate) {
  const k = w(P);
  const u = clamp((t - (k.comet - 0.12)) / 1.2);
  const x = lerp(1560, 1020, ease.inOutQuad(u)), y = lerp(680, 430, ease.inOutQuad(u));
  const ang = -0.8; // the tails point away from the Sun (up and to the right, clear of the chips)
  c.save(); c.globalCompositeOperation = 'lighter';
  // the ion tail: straight, blue, thin streaks
  for (let i = 0; i < 9; i++) {
    const a = ang + (hash(i * 4.1) - 0.5) * 0.07, L = 640 + 220 * hash(i * 2.2);
    const g = c.createLinearGradient(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L);
    g.addColorStop(0, rgb('#8FC6FF', 0.55)); g.addColorStop(0.5, rgb('#5E8CFF', 0.18)); g.addColorStop(1, rgb('#5E8CFF', 0));
    c.strokeStyle = g; c.lineWidth = 2.4 - i * 0.14; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
  }
  // the dust tail: curved, broad, warm
  for (let i = 0; i < 26; i++) {
    const s = (i / 25 - 0.5), a0 = ang + 0.38 + s * 0.30, L = 520 + 40 * Math.sin(i * 1.7);
    c.beginPath(); c.moveTo(x, y);
    const cx1 = x + Math.cos(a0 - 0.18) * L * 0.55, cy1 = y + Math.sin(a0 - 0.18) * L * 0.55, ex = x + Math.cos(a0 + 0.28) * L, ey = y + Math.sin(a0 + 0.28) * L;
    c.quadraticCurveTo(cx1, cy1, ex, ey);
    const g = c.createLinearGradient(x, y, ex, ey);
    g.addColorStop(0, rgb('#FFE6B0', 0.20)); g.addColorStop(0.55, rgb('#FFD59A', 0.07)); g.addColorStop(1, rgb('#FFD59A', 0));
    c.strokeStyle = g; c.lineWidth = 15; c.lineCap = 'round'; c.stroke();
  }
  c.restore();
  softGlow(c, x, y, 300, '#9CC8FF', 0.26); softGlow(c, x, y, 140, '#BFE8FF', 0.55); softGlow(c, x, y, 56, '#FFFFFF', 0.9);
  glint(c, x, y, 70, BONE, 0.7);
}
function eclipse(c: C, t: number, P: Plate) {
  const k = w(P);
  const t0 = k.eclipses - 0.16, tTot = k.eclipses + 0.58, tRing = k.too + 0.02;
  const cx = 960, cy = 480, R = 118;
  // the sky: deep violet-blue with a darker core
  const g = c.createRadialGradient(cx, cy, R, cx, cy, 900);
  const tot = clamp((t - (tTot - 0.25)) / 0.3);
  g.addColorStop(0, rgb('#1B1F4A', 0.9)); g.addColorStop(0.5, rgb('#0B0F2A', 0.96)); g.addColorStop(1, rgb('#02040C', 1));
  c.fillStyle = g; c.fillRect(0, 0, 1920, 1080);
  const m = 1 - ease.inOutCubic(clamp((t - t0) / (tTot - t0)));
  const mx = cx + m * 300, my = cy - m * 70;
  c.save();
  // the Sun's disc (bright), only before totality
  if (tot < 1) { glow(c, cx, cy, R * 3.2, '#FFD9A0', 0.5 * (1 - tot)); c.fillStyle = '#FFF2D8'; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fill(); }
  c.restore();
  // the corona: a radial glow and streamers (visible in totality)
  if (tot > 0) {
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = tot;
    glow(c, cx, cy, R * 4.4, '#9CB8FF', 0.55); glow(c, cx, cy, R * 2.4, '#FFFFFF', 0.85);
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU + (hash(i * 3.3) - 0.5) * 0.12;
      const len = R * (1.7 + 2.4 * Math.pow(hash(i * 1.9 + 4), 1.6)) * (0.9 + 0.1 * Math.sin(t * 0.6 + i));
      const wd = 0.065 + 0.07 * hash(i * 7.7);
      const gg = c.createRadialGradient(cx, cy, R, cx, cy, len);
      gg.addColorStop(0, rgb('#FFFFFF', 0.7)); gg.addColorStop(0.35, rgb('#DDE8FF', 0.28)); gg.addColorStop(1, rgb('#9CB8FF', 0));
      c.fillStyle = gg; c.beginPath(); c.moveTo(cx + Math.cos(a - wd) * R, cy + Math.sin(a - wd) * R); c.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len); c.lineTo(cx + Math.cos(a + wd) * R, cy + Math.sin(a + wd) * R); c.closePath(); c.fill();
    }
    // prominences at the limb
    for (const [a, s] of [[-0.6, 1.0], [2.2, 0.7], [3.9, 0.9]] as const) { glow(c, cx + Math.cos(a) * R * 1.02, cy + Math.sin(a) * R * 1.02, 36 * s, '#FF5C7A', 0.8); }
    c.restore();
  }
  // the Moon: black, a hair larger than the Sun
  c.fillStyle = '#010206'; c.beginPath(); c.arc(tot > 0 ? cx : mx, tot > 0 ? cy : my, R * 1.03, 0, TAU); c.fill();
  // the diamond ring as the Moon moves on
  if (t > tRing - 0.1) {
    const u = clamp((t - (tRing - 0.1)) / 0.3), f = Math.sin(u * Math.PI);
    c.save(); c.globalCompositeOperation = 'lighter';
    const rx = cx + R * 0.74, ry = cy - R * 0.74;
    glow(c, rx, ry, 230 * f, '#FFFFFF', 0.95 * f); glint(c, rx, ry, 260 * f, '#FFFFFF', f);
    c.strokeStyle = rgb('#FFFFFF', 0.55 * f); c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, R * 1.03, -1.2, -0.2); c.stroke();
    c.restore();
  }
  // the match-cut: the Moon's disc turns into a window onto the next beat's sky (the sky pass already shows it) and the window opens to the whole frame at the cut
  const ti = irisT0(P);
  if (t > ti) {
    const u = clamp((t - ti) / (P.L[5]! - ti)), r = lerp(R * 1.03, 1250, ease.inCubic(u));
    const hole = c.createRadialGradient(cx, cy, Math.max(0, r - 30), cx, cy, r + 2);
    hole.addColorStop(0, 'rgba(0,0,0,1)'); hole.addColorStop(1, 'rgba(0,0,0,0)');
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = hole; c.beginPath(); c.arc(cx, cy, r + 2, 0, TAU); c.fill(); c.restore();
  }
}
export function drawSights(P: Plate, c: C, t: number) {
  const k = w(P), idx = sightIndex(P, t);
  if (idx === 0) for (const m of METEORS(P)) { const h = meteorHead(m, t); if (h.flare > 0.02) { softGlow(c, h.x, h.y, 170 * h.flare + 24, '#DDEBFF', 0.6 * h.flare); glint(c, h.x, h.y, 120 * h.flare, '#FFFFFF', 0.9 * h.flare); } }
  if (idx === 1) comet(c, t, P);
  if (idx === 2) eclipse(c, t, P);
  // the chips: one per word
  const chips: [string, number, number][] = [['SHOOTING STARS', k.shoot - 0.12, k.comet - 0.1], ['COMET TAILS', k.comet - 0.1, k.eclipses - 0.12], ['ECLIPSES', k.eclipses - 0.12, 1e9]];
  for (const [s, a0, a1] of chips) {
    const u = ease.outBack(clamp((t - a0) / 0.3)), o = 1 - clamp((t - a1 + 0.05) / 0.12);
    if (u <= 0.02 || o <= 0) continue;
    c.save(); c.globalAlpha = clamp(u * 1.5) * o;
    c.font = font(MONOB, 26); c.letterSpacing = '5px';
    const wd = c.measureText(s).width + 52;
    c.translate(120 + wd / 2, 156); c.scale(0.9 + 0.1 * u, 0.9 + 0.1 * u); c.translate(-(120 + wd / 2), -156);
    c.fillStyle = rgb(GOLD, 0.13); c.strokeStyle = GOLD; c.lineWidth = 2;
    c.beginPath(); c.roundRect(120, 128, wd, 56, 28); c.fill(); c.stroke();
    c.fillStyle = GOLD; c.fillText(s, 146, 164);
    c.letterSpacing = '0px'; c.restore();
  }
  tagText(c, 'THE PROJECT\u2019S OWN FEATURE LIST  \u00B7  ILLUSTRATIONS', 120, 100, { size: 22, col: ASH, a: clamp((t - P.L[4]!) / 0.4) });
  void ICE; void EMBER; void SERIFI; void sine;
}
