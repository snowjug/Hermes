// Stand-in for dd_ui.ts (the dd-ui-kit builder's faithful HUD / Chrome / Excalidraw / logo): same job, simpler drawing. The plate talks to
// this module only through the small API below, so switching to dd_ui is a matter of re-pointing the import in scenes/main.ts.
//   pill(c, cx, top, s, o)   the DeskDive HUD pill: states running / confirm / paused / stopped (UI_REFERENCE.md)
//   screen(c, x, y, w, o)    the README demo's screen: OS bar, Chrome, Excalidraw "Release plan" Build -> Test -> Ship, the pill, the cursor
//   logo(c, cx, cy, h, o)    the orange-red folded paper plane + wordmark
import { F, font, measure } from '@engine/type';
import { clamp, ease, lerp, noise1, TAU } from '@engine/util';
import { rr } from '@kit/_ui';

export const BRAND = '#D94E28', BRAND_HI = '#F0643A', CREAM = '#F4F1E9', PAPER = '#FBF8F2', DARK = '#131417';
const UI = F.archivo(100, 500), UIB = F.archivo(100, 700), UIX = F.archivo(100, 900);
export type PillState = 'running' | 'confirm' | 'paused' | 'stopped';

export interface PillOpts {
  state?: PillState;
  /** text typed into the input field (running / paused) */
  typed?: string;
  caret?: boolean;
  /** seconds shown in "Auto-cancels in Ns" (confirm) */
  countdown?: number;
  /** which button is lit / pressed */
  hot?: 'confirm' | 'cancel' | 'stop' | 'resume' | null;
  press?: number;
  a?: number;
  /** voice meter bars instead of the input text (0..1 level) */
  voice?: number;
  /** the width the pill had in state `confirm` is wider: this returns the geometry for callers that point at buttons */
}
export interface PillGeom { x: number; y: number; w: number; h: number; confirm?: [number, number, number, number]; cancel?: [number, number, number, number]; stop?: [number, number, number, number]; resume?: [number, number, number, number] }

/** the HUD pill; (cx, top) is the top centre, s the scale (1 = the 1280 px screen's pill: about 430 px wide) */
export function pill(c: CanvasRenderingContext2D, cx: number, top: number, s: number, o: PillOpts = {}): PillGeom {
  const st = o.state ?? 'running', a = o.a ?? 1;
  const W = st === 'confirm' ? 520 : st === 'stopped' ? 118 : 440, H = st === 'confirm' ? 62 : 46;
  const x0 = cx - (W * s) / 2;
  const g: PillGeom = { x: x0, y: top, w: W * s, h: H * s };
  c.save(); c.globalAlpha *= a; c.translate(x0, top); c.scale(s, s);
  c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 22; c.shadowOffsetY = 8;
  c.fillStyle = DARK; rr(c, 0, 0, W, H, H / 2); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.strokeStyle = 'rgba(255,255,255,0.10)'; c.lineWidth = 1.5; rr(c, 0.75, 0.75, W - 1.5, H - 1.5, H / 2); c.stroke();
  const dot = (col: string) => { c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 10; c.beginPath(); c.arc(24, H / 2, 6.5, 0, TAU); c.fill(); c.shadowBlur = 0; };
  const txtL = (s2: string, x: number, y: number, size: number, fam: string, col: string) => { c.font = font(fam, size); c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(s2, x, y); };
  const btn = (label: string, x: number, w: number, bg: string, fg: string, key: string, h = 30): [number, number, number, number] => {
    const lit = o.hot === key, pr2 = lit ? (o.press ?? 0) : 0, y = (H - h) / 2;
    c.save(); c.translate(x + w / 2, y + h / 2); c.scale(1 - 0.06 * pr2, 1 - 0.06 * pr2); c.translate(-w / 2, -h / 2);
    c.fillStyle = bg; rr(c, 0, 0, w, h, h / 2.4); c.fill();
    if (lit) { c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2; rr(c, -2, -2, w + 4, h + 4, h / 2.4 + 2); c.stroke(); }
    c.font = font(UIB, 14); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(label, w / 2, h / 2 + 5); c.restore();
    return [x0 + x * s, top + y * s, w * s, h * s];
  };
  if (st === 'stopped') {
    c.fillStyle = '#8A8D93'; c.beginPath(); c.arc(26, H / 2, 6, 0, TAU); c.fill();
    txtL('Stopped', 42, H / 2 + 5, 15, UI, '#D8DADD');
  } else if (st === 'confirm') {
    dot('#F2A33A');
    txtL('Confirm action?', 42, 26, 15, UIB, '#FFFFFF');
    txtL(`Auto-cancels in ${Math.max(0, Math.ceil(o.countdown ?? 9))}s`, 42 + 124, 26, 13, UI, '#F08A4B');
    txtL('Delete all drawings on this canvas', 42, 47, 13, UI, '#A0A4AB');
    g.confirm = btn('Confirm', 296, 76, '#FFFFFF', '#15161A', 'confirm');
    g.cancel = btn('Cancel', 380, 66, '#2B2D33', '#E4E6E9', 'cancel');
    g.stop = btn('Stop', 454, 54, '#E04A2A', '#FFFFFF', 'stop');
  } else {
    dot(st === 'paused' ? '#F2A33A' : '#2EC36B');
    const lbl = st === 'paused' ? 'Paused — you have control' : 'Running';
    txtL(lbl, 42, H / 2 + 5, 15, UIB, '#F2F3F5');
    const ix = st === 'paused' ? 232 : 116, iw = st === 'paused' ? 112 : 212;
    c.fillStyle = '#23252A'; rr(c, ix, 8, iw, H - 16, (H - 16) / 2); c.fill();
    if (o.voice !== undefined) {
      for (let i = 0; i < 14; i++) {
        const h2 = 4 + 18 * o.voice * Math.abs(noise1(i * 1.7 + o.voice * 9, 5));
        c.fillStyle = '#2EC36B'; rr(c, ix + 16 + i * 13, H / 2 - h2 / 2, 6, h2, 3); c.fill();
      }
    } else if (o.typed) {
      c.save(); c.beginPath(); c.rect(ix + 10, 8, iw - 20, H - 16); c.clip();
      c.font = font(UI, 14); const tw = measure(o.typed, UI, 14), off = Math.min(0, iw - 28 - tw);
      c.fillStyle = '#EDEEF0'; c.textAlign = 'left'; c.fillText(o.typed, ix + 14 + off, H / 2 + 5);
      if (o.caret) { c.fillStyle = '#EDEEF0'; c.fillRect(ix + 16 + off + tw, H / 2 - 9, 2, 18); }
      c.restore();
    } else txtL(st === 'paused' ? '…' : 'Ask DeskDive to do something…', ix + 14, H / 2 + 5, 13, UI, '#7A7F87');
    if (st === 'paused') { g.resume = btn('Resume', 352, 68, BRAND, '#FFFFFF', 'resume'); g.stop = btn('Stop', 428, 54, '#E04A2A', '#FFFFFF', 'stop'); }
    else g.stop = btn('Stop', 344, 60, '#E04A2A', '#FFFFFF', 'stop');
  }
  c.restore();
  return g;
}

/** a hand-drawn rounded box, outline drawn up to `p` (0..1) of its perimeter, wobbling a little (seeded) */
export function sketchBox(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number, p = 1, col = '#1E1E1E', lw = 2.4) {
  if (p <= 0) return;
  const pts: [number, number][] = [];
  const per = 2 * (w + h), n = Math.max(24, Math.round(per / 9)), r = 14;
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * per;
    let px: number, py: number;
    if (d < w) { px = x + d; py = y; } else if (d < w + h) { px = x + w; py = y + (d - w); } else if (d < 2 * w + h) { px = x + w - (d - w - h); py = y + h; } else { px = x; py = y + h - (d - 2 * w - h); }
    pts.push([px + 1.6 * noise1(i * 0.9 + seed, seed), py + 1.6 * noise1(i * 0.9 + seed + 50, seed + 1)]);
  }
  void r;
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); const m = Math.max(1, Math.floor(n * clamp(p)));
  for (let i = 0; i <= m; i++) { const [px, py] = pts[i]!; if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); }
  c.stroke(); c.restore();
}

export interface ScreenOpts {
  /** demo time in seconds: how much of the drawing exists */
  t: number;
  /** the three boxes appear one after the other between these demo times */
  draw?: [number, number];
  pill?: PillOpts | null;
  /** dim everything but the pill (the gate) 0..1 */
  dim?: number;
  /** Excalidraw's main menu opened (0..1) with "Reset the canvas" lit */
  menu?: number;
  /** selection frame around the Ship box (0..1) */
  select?: number;
  /** cursor in screen-virtual coordinates (1280 x 720) */
  cursor?: [number, number] | null;
  press?: number;
  a?: number;
  /** HUD pill scale (1 = as in the demo) and cursor scale: the real ones are tiny at video size */
  pillScale?: number;
  cursorScale?: number;
}
export const BOXES: [number, number, number, number, string][] = [[330, 372, 170, 140, 'Build'], [560, 372, 170, 140, 'Test'], [790, 372, 170, 140, 'Ship']];

/** the README demo's screen at (x, y), width w (16:9): OS bar, Chrome window with Excalidraw "Release plan", the HUD pill, a cursor */
export function screen(c: CanvasRenderingContext2D, x: number, y: number, w: number, o: ScreenOpts): void {
  const k = w / 1280;
  c.save(); c.translate(x, y); c.scale(k, k); c.globalAlpha *= o.a ?? 1;
  c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 50; c.shadowOffsetY = 18;
  c.fillStyle = '#E8E4D8'; rr(c, 0, 0, 1280, 720, 14); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.save(); rr(c, 0, 0, 1280, 720, 14); c.clip();
  // OS bar
  c.fillStyle = '#0E0E10'; c.fillRect(0, 0, 1280, 30);
  c.font = font(UIB, 14); c.fillStyle = '#FFFFFF'; c.textAlign = 'left'; c.fillText('DeskDive', 18, 20);
  c.font = font(UI, 14); c.fillStyle = '#C9CBCF'; c.fillText('·   Google Chrome', 92, 20);
  c.textAlign = 'right'; c.fillText('Tue 08:41', 1262, 20); c.textAlign = 'left';
  // Chrome window
  const cx0 = 110, cy0 = 96, cw = 1060, ch = 600;
  c.fillStyle = '#202124'; rr(c, cx0, cy0, cw, ch, [12, 12, 0, 0]); c.fill();
  c.fillStyle = '#35363A'; rr(c, cx0 + 14, cy0 + 8, 210, 34, [9, 9, 0, 0]); c.fill();
  c.font = font(UI, 14); c.fillStyle = '#E8EAED'; c.fillText('Excalidraw Whiteboard', cx0 + 50, cy0 + 30);
  c.fillStyle = '#6C74E8'; rr(c, cx0 + 26, cy0 + 17, 16, 16, 4); c.fill();
  c.fillStyle = '#2B2C30'; c.fillRect(cx0, cy0 + 44, cw, 40);
  c.fillStyle = '#3B3C41'; rr(c, cx0 + 70, cy0 + 50, 400, 28, 14); c.fill();
  c.font = font(UI, 14); c.fillStyle = '#E8EAED'; c.fillText('excalidraw.com', cx0 + 96, cy0 + 70);
  // the page
  const px0 = cx0, py0 = cy0 + 84, pw = cw, ph = ch - 84;
  c.fillStyle = PAPER; c.fillRect(px0, py0, pw, ph);
  c.fillStyle = '#FFFFFF'; c.shadowColor = 'rgba(0,0,0,0.18)'; c.shadowBlur = 10; rr(c, px0 + pw / 2 - 250, py0 + 14, 500, 40, 10); c.fill(); c.shadowBlur = 0;
  c.fillStyle = '#6C74E8'; for (let i = 0; i < 9; i++) { c.globalAlpha *= i === 2 ? 1 : 0.35; c.fillRect(px0 + pw / 2 - 220 + i * 50, py0 + 28, 22, 12); c.globalAlpha /= i === 2 ? 1 : 0.35; }
  c.font = font(F.archivoItalic(100, 400), 26); c.fillStyle = '#1E1E1E'; c.textAlign = 'center'; c.fillText('Release plan', px0 + pw / 2, py0 + 112); c.textAlign = 'left';
  c.strokeStyle = '#E3623A'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(px0 + pw / 2 - 66, py0 + 124); c.quadraticCurveTo(px0 + pw / 2, py0 + 130, px0 + pw / 2 + 66, py0 + 123); c.stroke();
  const [d0, d1] = o.draw ?? [0, 0];
  BOXES.forEach(([bx, by, bw, bh, name], i) => {
    const t0 = d0 + ((d1 - d0) * i) / 3, p = d1 > d0 ? clamp((o.t - t0) / ((d1 - d0) / 3)) : 1;
    const ship = i === 2;
    const X = bx, Y = by;
    if (p <= 0) return;
    if (ship) { c.fillStyle = `rgba(252,226,214,${clamp(p * 1.4)})`; rr(c, X, Y, bw, bh, 16); c.fill(); }
    sketchBox(c, X, Y, bw, bh, 10 + i * 7, p, ship ? '#C9522C' : '#1E1E1E');
    if (p > 0.85) {
      c.font = font(F.archivoItalic(100, 400), 20); c.fillStyle = '#1E1E1E'; c.textAlign = 'center'; c.fillText(name, X + bw / 2, Y + bh - 26); c.textAlign = 'left';
      c.strokeStyle = ship ? '#C9522C' : '#1E1E1E'; c.lineWidth = 2.6; c.lineCap = 'round';
      c.beginPath();
      if (i === 0) { c.moveTo(X + bw / 2 - 12, Y + 36); c.lineTo(X + bw / 2 - 24, Y + 50); c.lineTo(X + bw / 2 - 12, Y + 64); c.moveTo(X + bw / 2 + 12, Y + 36); c.lineTo(X + bw / 2 + 24, Y + 50); c.lineTo(X + bw / 2 + 12, Y + 64); }
      else if (i === 1) { c.arc(X + bw / 2, Y + 52, 20, 0, TAU); c.moveTo(X + bw / 2 - 9, Y + 52); c.lineTo(X + bw / 2 - 2, Y + 60); c.lineTo(X + bw / 2 + 10, Y + 44); }
      else { c.moveTo(X + bw / 2 - 20, Y + 56); c.lineTo(X + bw / 2 + 22, Y + 36); c.lineTo(X + bw / 2 + 6, Y + 70); c.lineTo(X + bw / 2 + 2, Y + 56); c.closePath(); }
      c.stroke();
    }
    if (i < 2 && p > 0.95) {
      const ax = X + bw + 8, ay = Y + bh / 2;
      c.strokeStyle = '#1E1E1E'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + 44, ay + 1); c.moveTo(ax + 34, ay - 9); c.lineTo(ax + 46, ay + 1); c.lineTo(ax + 34, ay + 11); c.stroke();
    }
  });
  if ((o.select ?? 0) > 0) {
    const [bx, by, bw, bh] = BOXES[2]!, sel = clamp(o.select ?? 0);
    c.save(); c.globalAlpha *= sel; c.strokeStyle = '#6C74E8'; c.lineWidth = 2; c.strokeRect(bx - 10, by - 10, bw + 20, bh + 20);
    c.fillStyle = '#FFFFFF';
    for (const [hx, hy] of [[bx - 10, by - 10], [bx + bw + 10, by - 10], [bx - 10, by + bh + 10], [bx + bw + 10, by + bh + 10], [bx + bw / 2, by - 10], [bx + bw / 2, by + bh + 10]] as const) { c.fillRect(hx - 5, hy - 5, 10, 10); c.strokeRect(hx - 5, hy - 5, 10, 10); }
    c.restore();
  }
  if ((o.menu ?? 0) > 0) {
    const m = o.menu ?? 0, mx = px0 + 18, my = py0 + 18;
    c.save(); c.globalAlpha *= clamp(m * 1.5); c.translate(0, (1 - clamp(m)) * -8);
    c.fillStyle = '#FFFFFF'; c.shadowColor = 'rgba(0,0,0,0.28)'; c.shadowBlur = 16; c.shadowOffsetY = 6; rr(c, mx, my, 230, 214, 10); c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0;
    ['Open', 'Save to…', 'Export image…', 'Find on canvas', 'Help', 'Reset the canvas', 'Preferences'].forEach((s2, i) => {
      const yy = my + 12 + i * 28;
      if (i === 5) { c.fillStyle = '#E0E2FF'; rr(c, mx + 6, yy - 4, 218, 28, 6); c.fill(); }
      c.font = font(UI, 14); c.fillStyle = i === 5 ? '#2A2B7A' : '#2B2B2B'; c.textAlign = 'left'; c.fillText(s2, mx + 16, yy + 15);
    });
    c.restore();
  }
  if ((o.dim ?? 0) > 0) { c.fillStyle = `rgba(8,10,12,${0.62 * (o.dim ?? 0)})`; c.fillRect(0, 30, 1280, 690); }
  c.restore();
  if (o.pill !== null) pill(c, 640, 38, o.pillScale ?? 1, o.pill ?? { state: 'running' });
  if (o.cursor) {
    const [cx, cy] = o.cursor, s = (o.cursorScale ?? 1) * (1 - 0.1 * (o.press ?? 0));
    c.save(); c.translate(cx, cy); c.scale(s, s);
    c.fillStyle = '#FFFFFF'; c.strokeStyle = '#111111'; c.lineWidth = 2.2; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 30); c.lineTo(8, 23); c.lineTo(14, 36); c.lineTo(20, 33); c.lineTo(13, 21); c.lineTo(23, 21); c.closePath();
    c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = 8; c.shadowOffsetY = 3; c.fill(); c.shadowBlur = 0; c.shadowOffsetY = 0; c.stroke(); c.restore();
  }
  c.restore();
}

/** a cursor path through waypoints [t, x, y]: smooth in between, (x, y) in the screen's virtual coordinates */
export function path(t: number, pts: [number, number, number][]): [number, number] {
  if (t <= pts[0]![0]) return [pts[0]![1], pts[0]![2]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!;
    if (t <= b[0]) { const k = ease.inOutCubic(clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0]))); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; }
  }
  const l = pts[pts.length - 1]!; return [l[1], l[2]];
}

/** the DeskDive logo: a folded paper plane and the wordmark; (cx, cy) the centre of the lockup, h the plane height */
export function logo(c: CanvasRenderingContext2D, cx: number, cy: number, h: number, o: { a?: number; word?: boolean; col?: string } = {}): number {
  const k = h / 100, wordW = o.word === false ? 0 : measure('DeskDive', UIX, 118 * k);
  const total = 118 * k + (o.word === false ? 0 : 26 * k + wordW), x0 = cx - total / 2;
  c.save(); c.globalAlpha *= o.a ?? 1; c.translate(x0, cy - h / 2); c.scale(k, k);
  c.fillStyle = BRAND; c.beginPath(); c.moveTo(118, 6); c.lineTo(0, 48); c.lineTo(34, 62); c.closePath(); c.fill();
  c.fillStyle = '#A93A18'; c.beginPath(); c.moveTo(34, 62); c.lineTo(118, 6); c.lineTo(62, 100); c.lineTo(50, 70); c.closePath(); c.fill();
  c.fillStyle = BRAND_HI; c.beginPath(); c.moveTo(34, 62); c.lineTo(50, 70); c.lineTo(46, 90); c.closePath(); c.fill();
  c.restore();
  if (o.word !== false) {
    c.save(); c.globalAlpha *= o.a ?? 1; c.font = font(UIX, 118 * k); c.fillStyle = o.col ?? '#FFFFFF'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillText('DeskDive', x0 + (118 + 26) * k, cy + 38 * k); c.restore();
  }
  return total;
}
