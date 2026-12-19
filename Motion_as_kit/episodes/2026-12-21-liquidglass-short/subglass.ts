// The channel's subscribe graphic (kit: app/src/scenes/_subscribe.ts) in this piece's material: same layout, motion and click timing, but the card body is a glass
// capsule (the page bends behind it) and the avatar, the name, the button, the bell and the cursor are drawn above it. Screen space.
import { F, font, measure } from '@engine/type';
import { clamp, ease, lerp, springStep, TAU } from '@engine/util';
import { avatar } from '@kit/_subscribe';
import type { GlassShape } from '@ep/glassfx';
import { L, bump, sstep } from '@ep/ui';

const NAME = F.archivo(100, 800), SMALL = F.archivo(100, 500), BTN = F.archivo(100, 800), RED = '#FF0033';
const CW = 860, CH = 172;

export interface SubO { x: number; y: number; s: number }

/** where the card is at time t: its centre y, its alpha */
function geom(t: number, t0: number, t1: number, o: SubO) {
  const tt = t - t0, rise = springStep(tt, 3.4, 0.55), out = ease.inCubic(clamp((t - t1) / 0.35));
  return { tt, y: o.y + (1 - rise) * 120 * o.s + out * 160 * o.s, a: clamp(tt / 0.15) * (1 - out), out };
}

/** the glass body */
export function subShape(t: number, t0: number, t1: number, o: SubO): GlassShape | null {
  if (t < t0 || t > t1 + 0.4) return null;
  const g = geom(t, t0, t1, o);
  if (g.a <= 0.01) return null;
  // the sheen: one light crosses the capsule in the hold after the bell has rung (1.75-2.5 s into the card), the one event of that stretch
  const sh = bump(g.tt, 1.75, 2.0, 2.5), gx = o.x + (sstep(g.tt, 1.75, 2.5) - 0.5) * CW * 0.9 * o.s;
  return {
    x: o.x, y: g.y, w: CW * o.s, h: CH * o.s, bezel: 34 * o.s, thick: 52 * o.s, ior: 1.46, disp: 0.04, mag: 1.0, frost: 1.1, tint: L('#0A0828'), tintA: 0.55, spec: 0.9, fres: 0.4, mirror: 0.45,
    glow: [0.85, 1, 1], glowA: 0.38 * sh, glowX: gx, glowY: g.y, glowR: 200 * o.s,
    shadow: 0.45, shadowBlur: 46, shadowDy: 22, shadowCol: [0.0, 0.0, 0.06], alpha: g.a,
  };
}

function bell(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, filled: boolean, col: string, rot: number) {
  ctx.save(); ctx.translate(x, y - r * 0.9); ctx.rotate(rot); ctx.translate(0, r * 0.9);
  ctx.beginPath();
  ctx.moveTo(-r * 0.75, r * 0.45);
  ctx.quadraticCurveTo(-r * 0.62, r * 0.25, -r * 0.62, -r * 0.05);
  ctx.quadraticCurveTo(-r * 0.62, -r * 0.72, 0, -r * 0.78);
  ctx.quadraticCurveTo(r * 0.62, -r * 0.72, r * 0.62, -r * 0.05);
  ctx.quadraticCurveTo(r * 0.62, r * 0.25, r * 0.75, r * 0.45);
  ctx.closePath();
  ctx.lineWidth = r * 0.16; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineJoin = 'round';
  if (filled) ctx.fill(); else ctx.stroke();
  ctx.beginPath(); ctx.arc(0, r * 0.62, r * 0.17, 0, TAU); ctx.fill();
  ctx.restore();
}

function cursor(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, press: number) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * (1 - 0.12 * press), s * (1 - 0.12 * press));
  ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#111111'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 52); ctx.lineTo(13, 40); ctx.lineTo(23, 61); ctx.lineTo(32, 57); ctx.lineTo(22, 36); ctx.lineTo(40, 36); ctx.closePath();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.stroke();
  ctx.restore();
}

/** the content of the card (the kit's graphic without its body): avatar, name, handle, the SUBSCRIBE button (click at t0 + 0.9), the bell (click at t0 + 1.45), the cursor */
export function subDraw(ctx: CanvasRenderingContext2D, t: number, t0: number, t1: number, o: SubO) {
  if (t < t0 || t > t1 + 0.4) return;
  const g = geom(t, t0, t1, o), tt = g.tt, a = g.a, s = o.s;
  if (a <= 0.01) return;
  const W = CW, H = CH;
  ctx.save();
  ctx.setTransform(s, 0, 0, s, o.x, g.y);
  ctx.globalAlpha = a;
  avatar(ctx, -W / 2 + 92, 0, 60);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF'; ctx.font = font(NAME, 44); ctx.fillText('Tool Man', -W / 2 + 176, -6);
  ctx.fillStyle = '#C4C4D4'; ctx.font = font(SMALL, 26); ctx.fillText('@tooladay', -W / 2 + 178, 36);
  // the button
  const click1 = 0.9, click2 = 1.45;
  const done = tt >= click1;
  const press1 = tt > click1 - 0.06 && tt < click1 + 0.12 ? 1 - Math.abs(tt - click1 - 0.03) / 0.09 : 0;
  const label = done ? 'SUBSCRIBED' : 'SUBSCRIBE';
  ctx.font = font(BTN, 30);
  const bw = Math.max(measure('SUBSCRIBED', BTN, 30), measure('SUBSCRIBE', BTN, 30)) + 64 + (done ? 34 : 0);
  const bx = W / 2 - 150 - bw, by = -34, bh = 68;
  ctx.save(); ctx.translate(bx + bw / 2, 0); ctx.scale(1 - 0.06 * clamp(press1), 1 - 0.06 * clamp(press1)); ctx.translate(-(bx + bw / 2), 0);
  ctx.fillStyle = done ? 'rgba(255,255,255,0.22)' : RED;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh / 2); ctx.fill();
  if (done) { ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(bx + 1, by + 1, bw - 2, bh - 2, bh / 2); ctx.stroke(); }
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center'; ctx.fillText(label, bx + bw / 2 + (done ? 14 : 0), 11);
  if (done) {
    ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 5; ctx.lineCap = 'round';
    const cx = bx + 34;
    ctx.beginPath(); ctx.moveTo(cx - 9, 0); ctx.lineTo(cx - 2, 8); ctx.lineTo(cx + 11, -9); ctx.stroke();
  }
  ctx.restore();
  // the click ripple
  if (tt > click1 && tt < click1 + 0.5) {
    const k = (tt - click1) / 0.5;
    ctx.strokeStyle = `rgba(255,0,51,${0.6 * (1 - k)})`; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(bx - 18 * k, by - 18 * k, bw + 36 * k, bh + 36 * k, (bh + 36 * k) / 2); ctx.stroke();
  }
  // the bell
  const bellX = W / 2 - 80, ring = tt > click2 ? Math.sin((tt - click2) * 34) * 0.4 * Math.exp(-(tt - click2) * 3.2) : 0;
  bell(ctx, bellX, 2, 30, tt > click2, '#FFFFFF', ring);
  if (tt > click2 && tt < click2 + 0.7) {
    const k = (tt - click2) / 0.7;
    ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const a0 of [-0.6, Math.PI - 0.6]) { ctx.beginPath(); ctx.arc(bellX, -2, 40 + 10 * k, a0, a0 + 1.2); ctx.stroke(); }
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * TAU + 0.3, d = 30 + 70 * ease.outCubic(k);
      ctx.fillStyle = i % 3 ? RED : '#FFB23A'; ctx.globalAlpha = a * (1 - k);
      ctx.beginPath(); ctx.arc(bellX + Math.cos(ang) * d, -2 + Math.sin(ang) * d, 5 * (1 - k) + 2, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = a;
  }
  // the cursor: in from the bottom right, to the button, to the bell, away
  const p0: [number, number] = [W / 2 + 140, H / 2 + 160], p1: [number, number] = [bx + bw * 0.6, 8], p2: [number, number] = [bellX + 4, 10];
  let cx = p0[0], cy = p0[1];
  if (tt >= 0.35 && tt < 1.2) { const k = ease.inOutCubic(clamp((tt - 0.35) / 0.5)); cx = lerp(p0[0], p1[0], k); cy = lerp(p0[1], p1[1], k); }
  else if (tt >= 1.2) { const k = ease.inOutCubic(clamp((tt - 1.15) / 0.28)); cx = lerp(p1[0], p2[0], k); cy = lerp(p1[1], p2[1], k); }
  const press2 = tt > click2 - 0.06 && tt < click2 + 0.12 ? 1 - Math.abs(tt - click2 - 0.03) / 0.09 : 0;
  const leave = clamp((tt - 2.1) / 0.4);
  if (tt > 0.3) { ctx.globalAlpha = a * clamp((tt - 0.3) / 0.1) * (1 - leave); cursor(ctx, cx + leave * 160, cy + leave * 120, 1.05, clamp(Math.max(press1, press2))); }
  ctx.restore();
  ctx.globalAlpha = 1;
}
