// The cuts between panels: a colour flood (the new panel grows from a point inside a thick rim), a plate that drops from above and slams onto the old one, a hazard-stripe wipe, venetian slats.
// A cut changes at least a quarter of the picture within 0.3 s (the pace rule); pure functions of time.
import { FW, PANEL_H, INK, BONE, YEL, clamp, ease, lerp, type Ctx } from '@ep/look';
import { hazard } from '@ep/art';
import type { Cut } from '@ep/tl';

const RIM: Record<string, string> = { ink: INK, yellow: YEL, bone: BONE };

function reach(x: number, y: number) { return Math.max(Math.hypot(x, y), Math.hypot(FW - x, y), Math.hypot(x, PANEL_H - y), Math.hypot(FW - x, PANEL_H - y)); }

/** the new panel B grows inside a circle that starts at (cut.x, cut.y); a thick rim of colour runs along its edge */
function flood(c: Ctx, cut: Cut, u: number, A: HTMLCanvasElement, B: HTMLCanvasElement) {
  c.drawImage(A, 0, 0);
  const k = ease.inOutCubic(u), R = reach(cut.x, cut.y) * 1.04, r = k * R + 2;
  c.save();
  c.beginPath(); c.arc(cut.x, cut.y, r, 0, Math.PI * 2); c.clip();
  c.drawImage(B, 0, 0);
  c.restore();
  const col = RIM[cut.rim ?? 'yellow']!, w = 70 * (1 - 0.75 * u);
  c.save(); c.beginPath(); c.arc(cut.x, cut.y, r + w / 2, 0, Math.PI * 2); c.lineWidth = w; c.strokeStyle = col; c.globalAlpha = Math.min(1, 1.4 * (1 - u * u)); c.stroke();
  c.beginPath(); c.arc(cut.x, cut.y, r, 0, Math.PI * 2); c.lineWidth = 5; c.strokeStyle = INK; c.globalAlpha = 0.9 * (1 - u); c.stroke(); c.restore();
}

/** the new panel B drops in from above, lands with a small bounce on the old one A, which is pushed down a little and darkened */
function press(c: Ctx, _cut: Cut, u: number, A: HTMLCanvasElement, B: HTMLCanvasElement) {
  const fall = ease.inQuad(clamp(u / 0.6));                           // contact at 60 % of the cut (sfx_cues.py: tb + 0.6 td), then a visible settle over the last 0.4 td (0.13 s at td 0.32): 34 px, decay 3.2, 7 rad: it overshoots by ~8 px
  const after = Math.max(0, (u - 0.6) / 0.4);
  const bounce = after > 0 ? 34 * Math.exp(-after * 3.2) * Math.cos(after * 7) * -1 : 0;
  const y = -PANEL_H * (1 - fall) + bounce;
  c.save(); c.translate(0, 18 * ease.outCubic(fall)); c.drawImage(A, 0, 0); c.restore();
  c.fillStyle = `rgba(0,0,0,${0.5 * fall})`; c.fillRect(0, 0, FW, PANEL_H);
  // the hard shadow of the dropping plate on the old panel
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, Math.max(0, y + PANEL_H), FW, 26);
  c.save(); c.beginPath(); c.rect(0, 0, FW, PANEL_H); c.clip(); c.drawImage(B, 0, y); c.restore();
  c.fillStyle = INK; c.fillRect(0, y + PANEL_H - 5, FW, 5);
}

/** a diagonal band of hazard stripes sweeps across; the new panel is revealed behind it */
function stripe(c: Ctx, _cut: Cut, u: number, A: HTMLCanvasElement, B: HTMLCanvasElement) {
  const BW = 400, slant = 360, e = ease.inOutQuad(u);              // inOutQuad on 0.34 s: the band moves 40-50 px between two sub-frames (inOutCubic on 0.26 s smeared the 44 px stripes to a mid-tone)
  const xs = lerp(-BW - slant, FW + 40, e);                        // the left edge of the band at the top
  c.drawImage(A, 0, 0);
  c.save();
  c.beginPath(); c.moveTo(-10, 0); c.lineTo(xs + BW, 0); c.lineTo(xs + BW - slant, PANEL_H); c.lineTo(-10, PANEL_H); c.closePath(); c.clip();
  c.drawImage(B, 0, 0);
  c.restore();
  c.save();
  c.beginPath(); c.moveTo(xs, 0); c.lineTo(xs + BW, 0); c.lineTo(xs + BW - slant, PANEL_H); c.lineTo(xs - slant, PANEL_H); c.closePath(); c.clip();
  hazard(c, xs - slant - 20, 0, BW + slant + 40, PANEL_H, 44, YEL, INK, u * 120);
  c.restore();
  c.save(); c.strokeStyle = INK; c.lineWidth = 8;
  c.beginPath(); c.moveTo(xs + BW, 0); c.lineTo(xs + BW - slant, PANEL_H); c.moveTo(xs, 0); c.lineTo(xs - slant, PANEL_H); c.stroke(); c.restore();
}

/** six horizontal slats: the new panel opens in each of them from its top edge, one after the other */
function slats(c: Ctx, _cut: Cut, u: number, A: HTMLCanvasElement, B: HTMLCanvasElement) {
  const N = 6, h = PANEL_H / N;
  c.drawImage(A, 0, 0);
  for (let i = 0; i < N; i++) {
    const q = ease.outCubic(clamp((u - i * 0.075) / 0.55));
    if (q <= 0) continue;
    c.save(); c.beginPath(); c.rect(0, i * h, FW, h * q + 0.5); c.clip(); c.drawImage(B, 0, 0); c.restore();
    c.fillStyle = INK; c.fillRect(0, i * h + h * q - 4, FW, q < 1 ? 8 : 0);
  }
}

/** draw the cut at progress u (0..1) from the two panel layers */
export function composite(c: Ctx, cut: Cut, u: number, A: HTMLCanvasElement, B: HTMLCanvasElement) {
  c.save();
  c.beginPath(); c.rect(0, 0, FW, PANEL_H); c.clip();
  if (cut.kind === 'press') press(c, cut, u, A, B);
  else if (cut.kind === 'stripe') stripe(c, cut, u, A, B);
  else if (cut.kind === 'slats') slats(c, cut, u, A, B);
  else flood(c, cut, u, A, B);
  c.restore();
}
