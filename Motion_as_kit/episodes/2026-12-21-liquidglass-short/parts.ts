// The glass components of the Short, recreated from what the Liquid Glass UI docs describe (ILLUSTRATION). Each part returns the glass shapes
// (screen px, through the camera), what belongs UNDER the glass (the backdrop the glass bends: labels, page art) and what goes OVER it (crisp text, icons).
import type { GlassShape } from '@ep/glassfx';
import { clamp, ease, keys, type C, type Key, L, UI, UIM, UIB, UIX, MONO, MONOB, sstep, spring, pulse, bump, mixN, io, rr, typeIn, arrowIcon, chevron, checkIcon, spinner, TAU, hash } from '@ep/ui';
import { font, measure } from '@engine/type';

// ------------------------------------------------------------------------------------------------ camera
/** the camera looks at world point (x, y) which sits on screen point (FX, FY); z = zoom */
export interface Cam { x: number; y: number; z: number }
export const FX = 482, FY = 800;
export const sx = (cam: Cam, x: number) => (x - cam.x) * cam.z + FX;
export const sy = (cam: Cam, y: number) => (y - cam.y) * cam.z + FY;
export const camT = (c: C, cam: Cam) => c.setTransform(cam.z, 0, 0, cam.z, FX - cam.x * cam.z, FY - cam.y * cam.z);
/** a world-space glass shape to screen space */
export function toScreen(s: GlassShape, cam: Cam): GlassShape {
  const z = cam.z, o: GlassShape = { ...s, x: sx(cam, s.x), y: sy(cam, s.y), w: s.w * z, h: s.h * z };
  if (s.r !== undefined) o.r = s.r * z;
  if (s.bezel !== undefined) o.bezel = s.bezel * z;
  if (s.thick !== undefined) o.thick = s.thick * z;
  if (s.shadowBlur !== undefined) o.shadowBlur = s.shadowBlur * z;
  if (s.shadowDx !== undefined) o.shadowDx = s.shadowDx * z;
  if (s.shadowDy !== undefined) o.shadowDy = s.shadowDy * z; else if (s.shadow) o.shadowDy = 22 * z;
  if (s.glowX !== undefined) o.glowX = sx(cam, s.glowX);
  if (s.glowY !== undefined) o.glowY = sy(cam, s.glowY);
  if (s.glowR !== undefined) o.glowR = s.glowR * z;
  if (s.drop) o.drop = { ...s.drop, x: sx(cam, s.drop.x), y: sy(cam, s.drop.y), w: s.drop.w * z, h: s.drop.h * z, k: s.drop.k * z, r: s.drop.r !== undefined ? s.drop.r * z : undefined };
  return o;
}

export const BLUE = '#0A6CFF', CYAN = '#27E3FF', WHITE = '#FFFFFF', INKB = '#0E0F24';

// ------------------------------------------------------------------------------------------------ GlassActionButton (MERGE)
export interface Cyc {
  /** the pointer reaches the body (hover) */ hover?: number;
  /** pointer down */ press?: number;
  /** the droplet starts to flow in / is merged */ m0?: number; m1?: number;
  /** "Deploying" + spinner, "Deployed" + check */ pend?: number; succ?: number;
  /** "Start over": the droplet splits off again (start, end); omitted = stays merged; auto = by itself (resetAfter), not by the link */ reset?: number; resetEnd?: number; auto?: boolean;
}
export interface ActionState { m: number; hov: number; pre: number; swell: number; glow: number; label: string; labelAge: number; prevLabel: string; icon: 'arrow' | 'spin' | 'check'; iconAge: number }

export class ActionBtn {
  readonly s = 3.2;
  readonly h = 48 * 3.2;
  readonly bodyW0 = 200 * 3.2;
  readonly full = 252 * 3.2;
  readonly left = 79;
  readonly cy = 800;
  readonly loop: number;
  mk: Key[] = [];
  constructor(public cyc: Cyc[], loop: number) {
    this.loop = loop;
    const k: Key[] = [[0, 0]];
    for (const c of cyc) {
      if (c.m0 !== undefined) k.push([c.m0, 0], [c.m1!, 1, io]);
      if (c.reset !== undefined) k.push([c.reset, 1], [c.resetEnd!, 0, io]);
    }
    this.mk = k;
  }
  /** the state at time t */
  st(t: number): ActionState {
    const cyc = this.cyc;
    const m = keys(t, this.mk);
    let hov = 0, pre = 0, swell = 1, glow = 0;
    // hover: from the pointer arriving until it leaves (the next reset click moves it away); the droplet floats further apart
    cyc.forEach((c) => {
      if (c.press === undefined) return;
      const end = c.reset !== undefined ? c.reset - 0.3 : c.succ! + 1.5;
      hov = Math.max(hov, spring(t, c.hover!, 3.2, 0.6) * (1 - sstep(t, end, end + 0.35)));
      const slow = (c.m1! - c.m0!) / 0.55;
      pre = Math.max(pre, bump(t, c.press - 0.1, c.press + 0.04 * slow, c.m0! + 0.1 * slow));
      swell += 0.07 * spring(t, c.succ! - 0.04, 3.6, 0.38) * sstep(t, c.succ! - 0.1, c.succ!) * (1 - sstep(t, c.succ! + 1.4, c.succ! + 2.2));
      glow = Math.max(glow, 0.7 * bump(t, c.press, c.press + 0.3, c.m1! + 0.5), 0.6 * pulse(t, c.succ!, 0.2) * (t >= c.succ! ? 1 : 0));
    });
    swell += 0.025 * hov - 0.035 * pre;
    // label and icon: the last event at or before t
    const lab: [number, string][] = [[-9, 'Deploy to production']], ico: [number, 'arrow' | 'spin' | 'check'][] = [[-9, 'arrow']];
    for (const c of cyc) {
      if (c.pend !== undefined) { lab.push([c.pend, 'Deploying'], [c.succ!, 'Deployed']); ico.push([c.pend, 'spin'], [c.succ!, 'check']); }
      if (c.reset !== undefined) { lab.push([c.reset + 0.1, 'Deploy to production']); ico.push([c.reset + 0.25, 'arrow']); }
    }
    let li = lab[0]!, ii = ico[0]!, prev = lab[0]!;
    for (const e of lab) if (e[0] <= t) { prev = li; li = e; }
    for (const e of ico) if (e[0] <= t) ii = e;
    return { m, hov, pre, swell, glow, label: li[1], labelAge: t - li[0], prevLabel: prev[1], icon: ii[1], iconAge: t - ii[0] };
  }
  geom(t: number) {
    const a = this.st(t), s = this.s, h = this.h, d = h;
    // idle bobbing: whole numbers of cycles per loop, so the last frame equals the first
    const ph = TAU * t / this.loop;
    const bob = (1 - a.m) * (1.4 * s * Math.sin(ph * 7 + 0.6));
    const gap = 8 * s * 0.2 + 5.5 * s * a.hov * (1 - a.m) + 3.5 * s * a.pre + 0.35 * s * Math.sin(ph * 9) * (1 - a.m);
    const bodyW = mixN(this.bodyW0, this.full, a.m);
    const dropX = mixN(this.left + this.bodyW0 + gap + d / 2, this.left + this.full - d / 2, a.m);
    return { a, h, d, gap, bodyW, dropX, dropY: this.cy + bob, bx: this.left + bodyW / 2, full: this.full, s };
  }
  /** the glints: one crosses the pill as the clip opens (the first second has to move; frame 0 has none, so the loop closes), a slower and fainter one crosses the second macro while it waits for "Deployed" and lands on it; k = the light's strength */
  glint(t: number) {
    const k1 = 0.55 * bump(t, 0.05, 0.3, 0.8), x1 = this.left + this.full * (0.04 + 0.96 * sstep(t, 0.05, 0.8));
    const c = this.cyc[1], s0 = c?.m1 !== undefined ? c.m1 + 0.04 : 0, s1 = c?.succ ?? 0;
    const k2 = s1 > s0 ? 0.4 * bump(t, s0, (s0 + s1) / 2, s1 + 0.04) : 0;
    return k2 > k1 ? { k: k2, x: this.left + this.full * (0.42 + 0.58 * sstep(t, s0, s1)) } : { k: k1, x: x1 };
  }
  /** world-space glass (y offset oy = the beat's world offset) */
  shapes(t: number, oy = 0): GlassShape[] {
    const g = this.geom(t), a = g.a, s = this.s;
    const sw = a.swell, cy = this.cy + oy, gl = this.glint(t), useGl = gl.k > a.glow;
    const common: Partial<GlassShape> = {
      bezel: g.h * 0.34, thick: g.h * 0.62, mag: 1.0 + 0.04 * a.hov + 0.03 * a.glow, disp: 0.07, tint: L(BLUE), tintA: 0.6, spec: 1.1, fres: 0.5, mirror: 0.55, shadow: 0.55, shadowBlur: 50, shadowDy: 28, shadowCol: [0.0, 0.05, 0.38],
      glow: useGl ? [0.85, 1, 1] : L(CYAN), glowA: Math.max(a.glow, gl.k), glowR: useGl ? 190 : this.full * 0.5,
    };
    if (a.m >= 0.999) {
      const w = this.full * sw, h = g.h * sw, x = this.left + this.full / 2;
      return [{ ...common, x, y: cy, w, h, glowX: useGl ? gl.x : x, glowY: cy } as GlassShape];
    }
    const k = s * (7 * (1 - a.m) + 14 * Math.sin(Math.PI * a.m) + 3 * a.pre * (1 - a.m));
    const bw = g.bodyW * sw, bh = g.h * sw;
    return [{ ...common, x: this.left + g.bodyW / 2, y: cy, w: bw, h: bh, glowX: useGl ? gl.x : this.left + g.bodyW / 2, glowY: cy,
      drop: { x: g.dropX, y: g.dropY + oy, w: g.d * sw, h: g.d * sw, k } } as GlassShape];
  }
  /** the crisp label and icon, world space; `lab` scales the label only (it fades while the macro is so close that the label would be a cropped fragment at the frame's edge) */
  over(c: C, t: number, oy = 0, lab = 1) {
    const g = this.geom(t), a = g.a, s = this.s, cy = this.cy + oy, sw = a.swell;
    const fs = 14.5 * s;
    c.save();
    const cx = this.left + this.full * 0.5;
    c.translate(cx, cy); c.scale(sw, sw); c.translate(-cx, -cy);
    c.shadowColor = 'rgba(4,12,90,0.85)'; c.shadowBlur = 16 + 6 * clamp(a.glow / 0.7); c.shadowOffsetY = 3;
    const lx = this.left + 24 * s, ga = c.globalAlpha;
    c.globalAlpha = ga * lab;
    if (a.glow > 0.02) {   // the press glow is bright: a soft dark plate under the label (only its blurred shadow is drawn, the shape itself sits far off the canvas)
      const tw = measure(a.label, UIB, fs), z = c.getTransform().a, far = 6000;
      c.save();
      c.shadowColor = `rgba(4,12,90,${(0.55 * clamp(a.glow / 0.7)).toFixed(3)})`; c.shadowBlur = 34; c.shadowOffsetX = far; c.shadowOffsetY = 0;
      c.fillStyle = '#000'; rr(c, lx - 20 * s - far / z, cy - fs * 0.85, tw + 40 * s, fs * 1.7, fs * 0.85); c.fill();
      c.restore();
    }
    typeIn(c, a.label, lx, cy + fs * 0.34, fs, UIB, '#FFFFFF', a.labelAge > 5 ? 9 : a.labelAge, 0.014, 'left', 0.12);
    // the label that has just been replaced fades out while the new one types in (no empty pill)
    if (a.labelAge >= 0 && a.labelAge < 0.14 && a.prevLabel !== a.label) {
      c.save(); c.globalAlpha *= 1 - sstep(a.labelAge, 0, 0.14);
      typeIn(c, a.prevLabel, lx, cy + fs * 0.34, fs, UIB, '#FFFFFF', 9, 0.014, 'left', 0.12);
      c.restore();
    }
    c.globalAlpha = ga;
    const ix = a.m >= 0.999 ? this.left + this.full - g.d / 2 : g.dropX, iy = a.m >= 0.999 ? cy : g.dropY + oy;
    if (a.icon === 'arrow') arrowIcon(c, ix, iy, 9 * s, '#FFFFFF', 2.1 * s);
    else if (a.icon === 'spin') spinner(c, ix, iy, 9 * s, '#FFFFFF', t, 2.1 * s);
    else checkIcon(c, ix, iy, 9 * s, '#FFFFFF', a.iconAge / 0.35, 2.4 * s);
    c.restore();
  }
  /** "Start over", the docs demo's reset link, under the button (page layer) */
  link(c: C, t: number, oy = 0, alpha = 1) {
    const x = 482, y = this.cy + oy + 175;
    c.save(); c.globalAlpha *= alpha;
    // press feedback when the pointer clicks it
    let press = 0;
    for (const cy of this.cyc) if (cy.reset !== undefined && !cy.auto) press = Math.max(press, bump(t, cy.reset - 0.06, cy.reset, cy.reset + 0.25));
    c.fillStyle = `rgba(255,255,255,${0.78 + 0.22 * press})`;
    c.font = font(UIM, 44); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.shadowColor = 'rgba(4,2,40,0.55)'; c.shadowBlur = 12; c.shadowOffsetY = 2;
    const w = measure('Start over', UIM, 44), ix = x - w / 2 - 6, r = 17;
    c.fillText('Start over', x - w / 2 + 34, y + 15);
    c.strokeStyle = c.fillStyle as string; c.lineWidth = 4.5; c.lineCap = 'round';
    c.beginPath(); c.arc(ix, y, r, 0.5 * Math.PI, 2.05 * Math.PI, false); c.stroke();
    c.beginPath(); c.moveTo(ix + r, y - 2); c.lineTo(ix + r, y - r); c.moveTo(ix + r, y - 2); c.lineTo(ix + 2, y - 2); c.stroke();
    c.restore();
  }
}
