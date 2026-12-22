// The 2D rooms of the gallery: the name wall, the README's brief, the four helps (the project says), the GitHub page
// (recreated) and the catch. Each draws a full frame; main.ts composites them with ink floods and slides.
import { font, measure } from '@engine/type';
import { clamp, ease, hash, lerp, noise1, TAU } from '@engine/util';
import { shadow, ring, paperCanvas } from '@ep/draw';
import { splashCanvas, type Splash } from '@ep/ink';
import type { Times } from '@ep/tl';
import {
  canvas, ctx2, wallCanvas, poolCanvas, str, fit,
  BONE, CREAM, TXT, BRASS, BRASSD, GRAPH, CORAL, ASH, HEAD, COND, BODY, MONO, MONOB, SERIF, SERIFI, RED, LAGOON, type C,
} from '@ep/look';

export const CX = 482;
const pr = (t: number, a: number, b: number, f: (x: number) => number = ease.outCubic) => f(clamp((t - a) / (b - a)));
const ob = (x: number) => (x <= 0 ? 0 : ease.outBack(Math.min(1, x)));
const sine = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x); // half the peak speed of inOutCubic: fast moves blur cleanly

export interface Art { rooms: Record<string, HTMLCanvasElement>; pools: Record<string, HTMLCanvasElement>; lagoon: HTMLCanvasElement; thumb: HTMLCanvasElement; paper: HTMLCanvasElement }

export function makeArt(splash: Splash): Art {
  const tint = (col: string) => {
    const cv = poolCanvas(512), c = ctx2(cv);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, 512, 512);
    return cv;
  };
  const pools = { warm: tint('#FFCE96'), lagoon: tint('#38D9B8'), coral: tint('#FF6A50'), brass: tint('#F0C86A') };
  // every room's wall with its lamp already on it (one drawImage per frame instead of two full-screen blends)
  const wall = wallCanvas(1180, 2020, 9);
  const lamp = (pool: HTMLCanvasElement, px: number, py: number, a: number) => {
    const cv = canvas(1180, 2020), c = cv.getContext('2d', { alpha: false })!;
    c.drawImage(wall, 0, 0);
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = a;
    c.drawImage(pool, px - 590, py - 770, 1280, 1640);
    return cv;
  };
  return {
    rooms: {
      name: lamp(pools.lagoon, 482, 520, 0.34), brief: lamp(pools.brass, 482, 620, 0.32), studies: lamp(pools.brass, 482, 700, 0.3),
      proof: lamp(pools.warm, 482, 600, 0.32), catch: lamp(pools.coral, 482, 560, 0.42),
    },
    pools,
    lagoon: splashCanvas(splash, 'lagoon', 900),
    thumb: splashCanvas(splash, 'cobalt', 300),
    paper: paperCanvas(780, 840, CREAM),
  };
}

/** the gallery wall behind a 2D room (lamp included); `dy` shifts it a little (parallax) */
function room(c: C, art: Art, name: string, dy = 0) {
  c.drawImage(art.rooms[name]!, -50, clamp(-50 + dy * 0.4, -100, 0));
}

export function tagPill(c: C, s: string, x: number, y: number) {
  const size = 34, w = measure(s, MONOB, size, 1) + 34;
  c.save();
  c.fillStyle = 'rgba(12,8,18,0.82)'; c.beginPath(); c.roundRect(x, y - 27, w, 52, 9); c.fill();
  c.strokeStyle = 'rgba(232,193,90,0.55)'; c.lineWidth = 2; c.stroke();
  str(c, s, x + 17, y + 11, size, MONOB, BONE, { sp: 1 });
  c.restore();
}

/** the small tool badge above the captions */
export function badge(c: C, y: number, a = 1) {
  if (a <= 0) return;
  c.save(); c.globalAlpha *= a;
  const s = 'CINETIC · MIT · 9.1K\u2009★ · 22 DEC', size = 36;
  const w = measure(s, MONOB, size) + 56;
  c.fillStyle = 'rgba(14,9,20,0.88)'; c.beginPath(); c.roundRect(CX - w / 2, y - 34, w, 66, 33); c.fill();
  c.strokeStyle = BRASS; c.lineWidth = 3; c.stroke();
  str(c, s, CX, y + 12, size, MONOB, BONE, { align: 'center' });
  c.restore();
}

function pill(c: C, s: string, x: number, y: number, size: number, fill: string, col: string, k = 1, fam = HEAD, rot = 0) {
  if (k <= 0) return 0;
  const w = measure(s, fam, size, size * 0.02) + size * 0.9, h = size * 1.42;
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(k, k);
  c.fillStyle = fill; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.fill();
  c.font = font(fam, size); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, size * 0.05);
  c.restore();
  return w;
}

// ------------------------------------------------------------------ the name wall
export function drawName(c: C, art: Art, T: Times['T'], t: number, lift = 0) {
  const u = t - T.flood1;
  room(c, art, 'name', -u * 14);
  c.save(); c.translate(0, -lift); // only what hangs on the wall moves, never the wall itself
  // lagoon ink on the wall behind the name
  const k = pr(t, T.flood1 + 0.15, T.name + 0.35, ease.outCubic);
  const lw = 790 * (0.82 + 0.18 * k), lh = (art.lagoon.height / art.lagoon.width) * lw;
  // the splash keeps breathing and turning while the name stands on it
  c.save(); c.globalAlpha = 0.92; c.translate(CX, 560 + 6 * Math.sin(t * 1.7)); c.rotate(0.06 * u - 0.12);
  const br = 1 + 0.035 * Math.sin(u * 3.4);
  c.scale(br, br); c.drawImage(art.lagoon, -lw / 2, -lh / 2, lw, lh); c.restore();
  // a soft shade between the ink and the name, so no droplet reads as part of a letter
  const halo = c.createRadialGradient(CX, 0, 40, CX, 0, 470);
  halo.addColorStop(0, 'rgba(12,8,18,0.6)'); halo.addColorStop(0.62, 'rgba(12,8,18,0.38)'); halo.addColorStop(1, 'rgba(12,8,18,0)');
  c.save(); c.globalAlpha = pr(t, T.name - 0.25, T.name); c.translate(0, 556); c.scale(1, 0.36); c.fillStyle = halo; c.fillRect(CX - 470, -470, 940, 940); c.restore();
  str(c, 'NOW SHOWING', CX, 244, 44, SERIFI, BRASS, { align: 'center', sp: 10, a: pr(t, T.flood1 + 0.25, T.flood1 + 0.55) * (1 - pr(t, T.agentCard, T.agentCard + 0.15)) });
  // CINETIC, letter by letter
  const size = fit('CINETIC', HEAD, 200, 796);
  const chars = [...'CINETIC'];
  c.font = font(HEAD, size);
  const ws = chars.map((ch) => c.measureText(ch).width);
  let x = CX - ws.reduce((a, b) => a + b, 0) / 2;
  chars.forEach((ch, i) => {
    const uu = clamp((t - (T.flood1 + 0.15 + i * 0.035)) / 0.2);
    if (uu > 0) {
      const back = ease.outBack(uu);
      c.save(); c.globalAlpha = clamp(uu * 2);
      c.font = font(HEAD, size);
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillText(ch, x + 6, 612 - (1 - back) * 110 + 9);
      c.fillStyle = BONE; c.fillText(ch, x, 612 - (1 - back) * 110);
      c.restore();
    }
    x += ws[i]!;
  });
  pill(c, 'v3', 838, 440, 52, CORAL, '#FFFFFF', ob(pr(t, T.name + 0.28, T.name + 0.55, ease.linear)), HEAD, -0.1);
  // a free motion design skill
  const f = ob(pr(t, T.free - 0.05, T.free + 0.25, ease.linear));
  pill(c, 'FREE', CX, 728, 78, BRASS, TXT, f);
  const m = pr(t, T.motion - 0.06, T.motion + 0.32);
  if (m > 0) {
    c.save(); c.globalAlpha = m;
    str(c, 'MOTION DESIGN SKILL', CX, 860 + (1 - m) * 40, fit('MOTION DESIGN SKILL', COND, 100, 800), COND, BONE, { align: 'center' });
    str(c, 'for coding agents', CX, 930 + (1 - m) * 60, 62, SERIFI, '#9FF0DD', { align: 'center' });
    c.restore();
  }
  c.restore();
}

/** the install command: a wet lagoon panel floods up and carries the README's one-line install */
export function drawInstall(c: C, art: Art, T: Times['T'], t: number) {
  const k = pr(t, T.agentCard + 0.12, T.agentCard + 0.62, ease.outQuad); // after the wall has started to lift
  if (k <= 0) return;
  const top = lerp(1940, 872, k);
  c.save();
  c.beginPath(); c.moveTo(-20, 1960);
  c.lineTo(-20, top + 30);
  for (let x = -20; x <= 1100; x += 24) c.lineTo(x, top + 22 * noise1(x * 0.02 + 3, 5) + 9 * noise1(x * 0.11, 7));
  c.lineTo(1100, 1960); c.closePath();
  const grad = c.createLinearGradient(0, top, 0, 1920);
  grad.addColorStop(0, '#0A6E5D'); grad.addColorStop(0.35, '#064A40'); grad.addColorStop(1, '#03221D');
  c.fillStyle = grad; c.fill();
  c.clip();
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.14; c.drawImage(art.pools.lagoon!, CX - 560, top - 300, 1120, 900);
  c.restore();
  // the panel floods up from below; the card rises the last bit into place (it never sweeps across the captions)
  const y = 934 + 60 * (1 - k);
  shadow(c, 74, y, 816, 300, 0.45 * clamp(k * 1.5));
  c.save();
  c.globalAlpha *= clamp(k * 1.5);
  c.fillStyle = '#120D1A'; c.beginPath(); c.roundRect(74, y, 816, 300, 22); c.fill();
  c.strokeStyle = BRASS; c.lineWidth = 3; c.stroke();
  str(c, 'ADD IT TO YOUR AGENT', 114, y + 64, 42, HEAD, BRASS, { sp: 2 });
  const l1 = '$ npx skills add Leonxlnx/cinetic \\', l2 = '      --skill cinetic-studio';
  const total = l1.length + l2.length;
  const n = Math.floor(total * pr(t, T.cmd, T.cmd + 0.45, ease.linear));
  c.font = font(MONOB, 36); c.textBaseline = 'alphabetic';
  c.fillStyle = BONE; c.fillText(l1.slice(0, n), 114, y + 144);
  c.fillStyle = '#9FF0DD'; c.fillText(l2.slice(0, Math.max(0, n - l1.length)), 114, y + 202);
  if (n < total) { const s = n <= l1.length ? l1.slice(0, n) : l2.slice(0, n - l1.length); c.fillStyle = BRASS; c.fillRect(114 + c.measureText(s).width + 4, (n <= l1.length ? y + 112 : y + 170), 18, 40); }
  str(c, 'from the README', 114, y + 266, 40, BODY, ASH);
  c.restore();
}

// ------------------------------------------------------------------ the brief
export function drawBrief(c: C, art: Art, T: Times['T'], t: number) {
  const u = t - T.slide1;
  room(c, art, 'brief', -u * 10);
  // the card drops on from the cut, is pushed gently in, and steps back when the studies take over
  const s = (1 + 0.028 * clamp(u / 1.6)) * (1 - 0.08 * pr(t, T.slide2, T.slide2 + 0.2, ease.inQuad));
  const drop = -220 * (1 - ob(clamp((u + 0.05) / 0.4)));
  const show = clamp((u + 0.06) / 0.08);
  c.save(); c.globalAlpha *= show; c.translate(CX, 740 + drop); c.rotate(-0.028 + 0.01 * ob(clamp(u / 0.5))); c.scale(s, s); c.translate(-CX, -740);
  shadow(c, 92, 250, 780, 960, 0.55, 46, 34);
  c.drawImage(art.paper, 92, 250, 780, 960);
  // the pin
  const g = c.createRadialGradient(CX - 6, 292, 2, CX, 298, 24);
  g.addColorStop(0, '#FFF2C0'); g.addColorStop(1, '#7E5C1E');
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(CX + 8, 308, 22, 0, TAU); c.fill();
  c.fillStyle = g; c.beginPath(); c.arc(CX, 298, 22, 0, TAU); c.fill();
  str(c, 'THE BRIEF', CX, 396, 66, HEAD, TXT, { align: 'center', sp: 6 });
  str(c, 'an example from the README', CX, 452, 40, SERIFI, GRAPH, { align: 'center' });
  c.fillStyle = 'rgba(74,63,87,0.3)'; c.fillRect(150, 486, 664, 3);
  // one sentence of the README's brief, large, wiped in line by line so it reads before the card leaves
  const lines = ['Use $cinetic-studio', 'to make a 20-second', 'feature film for', 'our translator.'];
  const ys = [612, 730, 848, 966], size = 86, mono = '$cinetic-studio';
  lines.forEach((s2, i) => {
    const k = pr(t, T.slide1 + 0.08 + i * 0.05, T.slide1 + 0.26 + i * 0.05, ease.outCubic);
    if (k <= 0) return;
    const parts: [string, string, number, string][] = i === 0
      ? [['Use ', SERIF, size, TXT], [mono, MONOB, size * 0.74, RED]]
      : [[s2, SERIF, size, TXT]];
    const ws = parts.map(([str2, fam, px]) => { c.font = font(fam, px); return c.measureText(str2).width; });
    const full = ws.reduce((a, b) => a + b, 0);
    let x = CX - full / 2;
    c.save(); c.beginPath(); c.rect(x - 6, ys[i]! - size, (full + 12) * k, size * 1.4); c.clip();
    parts.forEach(([str2, fam, px, col], j) => { c.font = font(fam, px); c.fillStyle = col; c.fillText(str2, x, ys[i]!); x += ws[j]!; });
    c.restore();
  });
  c.restore();
  str(c, 'the README, "Try a brief"', CX, 1262, 40, BODY, ASH, { align: 'center', a: show });
}

// ------------------------------------------------------------------ the four helps
const SW = 780, SH = 440, GAP = 640;
const NAMES = ['SCRIPT', 'ANIMATION', 'MUSIC', 'EXPORT CHECK'];

function station(c: C, art: Art, i: number, t: number, t0: number, lit: number) {
  shadow(c, -SW / 2, -SH / 2, SW, SH, 0.5, 40, 26);
  c.fillStyle = CREAM; c.beginPath(); c.roundRect(-SW / 2, -SH / 2, SW, SH, 16); c.fill();
  c.strokeStyle = BRASSD; c.lineWidth = 12; c.beginPath(); c.roundRect(-SW / 2 + 6, -SH / 2 + 6, SW - 12, SH - 12, 12); c.stroke();
  c.strokeStyle = BRASS; c.lineWidth = 3; c.beginPath(); c.roundRect(-SW / 2 + 17, -SH / 2 + 17, SW - 34, SH - 34, 8); c.stroke();
  c.fillStyle = TXT; c.beginPath(); c.arc(-SW / 2 + 74, -SH / 2 + 78, 38, 0, TAU); c.fill();
  str(c, `${i + 1}`, -SW / 2 + 74, -SH / 2 + 95, 48, HEAD, BRASS, { align: 'center' });
  str(c, NAMES[i]!, -SW / 2 + 134, -SH / 2 + 102, 68, HEAD, TXT);
  const u = Math.max(0, t - t0);
  const x0 = -SW / 2 + 46, y0 = -SH / 2 + 150, w = SW - 92, h = SH - 190;
  c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
  if (i === 0) {
    // a timed script: three lines, each typed
    for (let j = 0; j < 3; j++) {
      const y = y0 + 34 + j * 76, k = clamp((u - j * 0.14) / 0.3);
      str(c, ['0:00', '0:04', '0:09'][j]!, x0 + 6, y + 14, 40, MONOB, '#7A5B14');
      const full = [520, 440, 470][j]!;
      c.fillStyle = j === 0 ? TXT : '#8A7F9B'; c.beginPath(); c.roundRect(x0 + 140, y - 16, full * k, 30, 15); c.fill();
      if (k > 0 && k < 1) { c.fillStyle = RED; c.fillRect(x0 + 146 + full * k, y - 24, 10, 46); }
    }
  } else if (i === 1) {
    // a word that jumps along its path, with onion skins
    const bx = x0 + 60, by = y0 + h - 26, span = w - 220;
    c.strokeStyle = 'rgba(74,63,87,0.55)'; c.lineWidth = 4; c.setLineDash([10, 12]);
    c.beginPath();
    for (let q = 0; q <= 40; q++) { const a = q / 40, x = bx + a * span, y = by - Math.sin(a * Math.PI) * 150; if (q) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke(); c.setLineDash([]);
    const p = (u * 0.9) % 1.15;
    for (let g = 3; g >= 0; g--) {
      const a = clamp(ease.inOutQuad(clamp(p - g * 0.07)));
      const x = bx + a * span, y = by - Math.sin(a * Math.PI) * 150;
      c.save(); c.globalAlpha *= g === 0 ? 1 : 0.2 - g * 0.04; c.translate(x + 60, y - 4);
      const sq = a > 0.97 ? 1.2 : 1; c.scale(sq, 1 / sq);
      str(c, 'jump', 0, 10, 62, HEAD, g === 0 ? '#1546D8' : TXT, { align: 'center' });
      c.restore();
    }
    c.fillStyle = TXT; c.fillRect(x0 + 10, by + 14, w - 20, 5);
  } else if (i === 2) {
    // music: a waveform, the beats and the cuts that land on them
    const n = 56, bw = w / n, mid = y0 + h * 0.55;
    const head = clamp(u / 1.0);
    for (let j = 0; j < n; j++) {
      const beat = j % 8 === 0 ? 1 : 0.55, amp = (0.25 + 0.75 * Math.abs(noise1(j * 0.71, 4))) * beat;
      c.fillStyle = j / n < head ? LAGOON : 'rgba(74,63,87,0.45)';
      c.fillRect(x0 + j * bw + 2, mid - amp * h * 0.42, bw - 4, amp * h * 0.84);
    }
    for (let j = 0; j < 4; j++) {
      const x = x0 + (j * 14 + 8) * bw, k = ob(clamp((u - 0.1 - j * 0.14) / 0.22));
      if (k <= 0) continue;
      c.strokeStyle = CORAL; c.lineWidth = 7; c.beginPath(); c.moveTo(x, y0 + 6); c.lineTo(x, y0 + 6 + (h - 12) * k); c.stroke();
      c.fillStyle = CORAL; c.beginPath(); c.moveTo(x - 16, y0); c.lineTo(x + 16, y0); c.lineTo(x, y0 + 26); c.closePath(); c.fill();
    }
  } else {
    // export check: a frame of the film and the default format, ticked
    const fw = 250, fh = 150;
    c.fillStyle = TXT; c.fillRect(x0 + 6, y0 + 30, fw + 24, fh + 40);
    c.fillStyle = CREAM; c.fillRect(x0 + 18, y0 + 48, fw, fh);
    for (let q = 0; q < 7; q++) { c.fillStyle = CREAM; c.fillRect(x0 + 16 + q * 38, y0 + 36, 18, 8); c.fillRect(x0 + 16 + q * 38, y0 + 208, 18, 8); }
    c.save(); c.beginPath(); c.rect(x0 + 18, y0 + 48, fw, fh); c.clip();
    c.drawImage(art.thumb, x0 + 18, y0 + 48 + fh / 2 - art.thumb.height * (fw / 300) / 2, fw, art.thumb.height * (fw / 300));
    str(c, 'jump', x0 + 18 + fw / 2, y0 + 48 + fh / 2 + 18, 52, HEAD, '#FFFFFF', { align: 'center' });
    c.restore();
    const rows = ['1920 × 1080', '60 fps', 'audio + colour'];
    rows.forEach((r, j) => {
      const k = ob(clamp((u - 0.12 - j * 0.16) / 0.22));
      if (k <= 0) return;
      const y = y0 + 62 + j * 80, x = x0 + 300;
      c.save(); c.translate(x + 24, y - 14); c.scale(k, k);
      c.fillStyle = '#1E8E5A'; c.beginPath(); c.arc(0, 0, 28, 0, TAU); c.fill();
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(-12, 1); c.lineTo(-3, 10); c.lineTo(14, -9); c.stroke();
      c.restore();
      str(c, r, x + 66, y, 46, BODY, TXT);
    });
  }
  c.restore();
  if (lit < 1) { c.fillStyle = `rgba(18,12,26,${0.56 * (1 - lit)})`; c.beginPath(); c.roundRect(-SW / 2, -SH / 2, SW, SH, 16); c.fill(); }
}

export function drawStudies(c: C, art: Art, T: Times['T'], t: number) {
  // the four studies hang as a 2 x 2 wall, then fall into a chain the camera travels down, one station per word
  // (moves of 0.5 s, sine-eased: slow enough to blur cleanly at a few sub-frames)
  const q = pr(t, T.st1, T.st1 + 0.5, sine);
  const step = (t0: number) => pr(t, t0, t0 + 0.5, sine);
  const camY = GAP * (step(T.st2) + step(T.st3) + step(T.st4));
  room(c, art, 'studies', -camY * 0.08);
  const starts = [T.st1 + 0.05, T.st2 + 0.05, T.st3 + 0.05, T.st4 + 0.05];
  const active = t < T.st1 ? -1 : t < T.st2 + 0.21 ? 0 : t < T.st3 + 0.21 ? 1 : t < T.st4 + 0.21 ? 2 : 3;
  const at = [0, 1, 2, 3].map((s) => {
    const gx = CX + (s % 2 ? 214 : -214), gy = 690 + Math.floor(s / 2) * 280;
    return { x: lerp(gx, CX, q), y: lerp(gy, 760 + s * GAP - camY, q), k: lerp(0.52, 1, q) };
  });
  c.save();
  c.beginPath(); c.rect(0, 0, 1080, 1200); c.clip();
  // the brass chain between the stations (once they fall into it), with a drop of ink travelling down it
  c.strokeStyle = BRASSD; c.lineWidth = 10; c.globalAlpha = q; c.beginPath();
  at.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.stroke(); c.globalAlpha = 1;
  const dk = active <= 0 ? pr(t, T.project, T.st1 + 0.2, ease.inOutQuad) : pr(t, starts[active]! - 0.06, starts[active]! + 0.28, ease.inOutQuad);
  const from = active <= 0 ? { x: at[0]!.x, y: at[0]!.y - 320 * at[0]!.k } : at[active - 1]!, to = active <= 0 ? at[0]! : at[active]!;
  const dx = lerp(from.x, to.x, dk), dy = lerp(from.y, to.y, dk);
  // back to front: the first study stays on top while the chain forms
  for (let s = 3; s >= 0; s--) {
    const enter = ob(pr(t, T.slide2 - 0.14 + s * 0.08, T.slide2 + 0.26 + s * 0.08, ease.linear));
    if (enter <= 0) continue;
    const p = at[s]!;
    c.save(); c.translate(p.x, p.y); c.scale(enter * p.k, enter * p.k);
    const lit = active < 0 ? 0.86 : s === active ? 1 : s < active ? 0.55 : 0.25;
    station(c, art, s, t, active < 0 ? T.slide2 + 0.3 + s * 0.2 : s <= active ? starts[s]! : 1e9, lit);
    c.restore();
  }
  if (t >= T.st1 - 0.05) {
    c.fillStyle = '#1D6BFF'; c.beginPath(); c.arc(dx, dy - 220 * to.k, 26 * (0.6 + 0.4 * q), 0, TAU); c.fill();
    c.fillStyle = 'rgba(160,220,255,0.85)'; c.beginPath(); c.arc(dx - 8, dy - 220 * to.k - 9, 7, 0, TAU); c.fill();
  }
  c.restore();
  const fade = c.createLinearGradient(0, 1110, 0, 1200);
  fade.addColorStop(0, 'rgba(24,17,31,0)'); fade.addColorStop(1, 'rgba(24,17,31,0.96)');
  c.fillStyle = fade; c.fillRect(0, 1110, 1080, 90);
  // the header: attribution inside the same element as the claim; opaque so the stations pass under it
  const g = c.createLinearGradient(0, 0, 0, 500);
  g.addColorStop(0, 'rgba(20,14,28,1)'); g.addColorStop(0.93, 'rgba(20,14,28,1)'); g.addColorStop(1, 'rgba(20,14,28,0)');
  c.fillStyle = g; c.fillRect(0, 0, 1080, 500);
  const hk = ob(pr(t, T.project - 0.28, T.project + 0.02, ease.linear));
  pill(c, 'THE PROJECT SAYS', CX, 250, 50, BRASS, TXT, hk);
  str(c, 'it helps with', CX, 352, 76, SERIFI, BONE, { align: 'center', a: clamp(hk) });
}

// ------------------------------------------------------------------ the proof: the GitHub page, redrawn
function scales(c: C, x: number, y: number, col: string) {
  c.save(); c.strokeStyle = col; c.lineWidth = 6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y - 30); c.lineTo(x, y + 28); c.moveTo(x - 22, y + 28); c.lineTo(x + 22, y + 28); c.moveTo(x - 34, y - 20); c.lineTo(x + 34, y - 20); c.stroke();
  for (const dx of [-34, 34]) { c.beginPath(); c.moveTo(x + dx - 16, y + 6); c.lineTo(x + dx, y - 20); c.lineTo(x + dx + 16, y + 6); c.stroke(); c.beginPath(); c.arc(x + dx, y + 6, 16, 0, Math.PI); c.stroke(); }
  c.restore();
}

export function drawProof(c: C, art: Art, T: Times['T'], t: number) {
  const u = t - T.flood2;
  room(c, art, 'proof', -u * 8);
  // the page turns round like a museum sign: on "stars" its back shows the count, big (a linear turn: the cosine eases it)
  const flip = pr(t, T.stars - 0.2, T.stars + 0.2, ease.linear);
  c.save();
  c.translate(CX, 0); c.scale(Math.max(0.004, Math.abs(Math.cos(Math.PI * flip))), 1); c.translate(-CX, 0);
  if (flip < 0.5) repoPage(c, T, t); else starPlaque(c, T, t);
  c.restore();
  str(c, 'Not affiliated with GitHub or Cinetic', CX, 1262, 40, BODY, ASH, { align: 'center', a: pr(t, T.flood2 + 0.3, T.flood2 + 0.6) });
}

function repoPage(c: C, T: Times['T'], t: number) {
  const u = t - T.flood2;
  const push = pr(t, T.pushStar, T.pushStar + 0.38, ease.inOutCubic);
  c.save();
  const s = lerp(1, 1.058, push) + 0.01 * clamp(u / 3);
  c.translate(CX, 930); c.scale(s, s); c.translate(-CX, -930);
  const x = 72, y = 250, w = 820, h = 930;
  shadow(c, x, y, w, h, 0.55, 46, 34);
  c.fillStyle = '#FFFFFF'; c.beginPath(); c.roundRect(x, y, w, h, 24); c.fill();
  // header
  c.strokeStyle = '#59636E'; c.lineWidth = 4; c.beginPath(); c.roundRect(x + 44, y + 52, 40, 50, 6); c.stroke(); c.beginPath(); c.moveTo(x + 56, y + 52); c.lineTo(x + 56, y + 102); c.stroke();
  c.font = font(BODY, 50); c.fillStyle = '#0969DA';
  c.fillText('Leonxlnx', x + 104, y + 96);
  const w1 = c.measureText('Leonxlnx').width;
  c.fillStyle = '#59636E'; c.fillText(' / ', x + 104 + w1, y + 96);
  const w2 = c.measureText(' / ').width;
  c.font = font(HEAD, 50); c.fillStyle = '#0969DA'; c.fillText('cinetic', x + 104 + w1 + w2, y + 96);
  str(c, 'Cinematic launch films and motion', x + 46, y + 184, 40, BODY, '#1F2328');
  str(c, 'design from code, directed by your', x + 46, y + 234, 40, BODY, '#1F2328');
  str(c, 'coding agent.', x + 46, y + 284, 40, BODY, '#1F2328');
  // buttons
  const bx = x + 46, by = y + 330;
  c.fillStyle = '#F6F8FA'; c.beginPath(); c.roundRect(bx, by, 376, 100, 16); c.fill(); c.strokeStyle = '#D1D9E0'; c.lineWidth = 3; c.stroke();
  c.fillStyle = '#E3A008'; star5(c, bx + 52, by + 50, 27);
  str(c, 'Star', bx + 96, by + 67, 48, BODY, '#25292E');
  c.fillStyle = '#E8EBEF'; c.beginPath(); c.roundRect(bx + 218, by + 18, 138, 64, 32); c.fill();
  str(c, '9.1k', bx + 287, by + 65, 46, HEAD, '#1F2328', { align: 'center' });
  c.fillStyle = '#F6F8FA'; c.beginPath(); c.roundRect(bx + 400, by, 180, 100, 16); c.fill(); c.stroke();
  str(c, 'Fork', bx + 490, by + 67, 48, BODY, '#25292E', { align: 'center' });
  c.fillStyle = '#D1D9E0'; c.fillRect(x + 40, y + 468, w - 80, 3);
  scales(c, x + 92, y + 552, '#1F2328');
  str(c, 'MIT License', x + 172, y + 572, 60, BODY, '#1F2328');
  str(c, 'free to use and change', x + 172, y + 646, 40, BODY, '#59636E');
  c.fillStyle = '#D1D9E0'; c.fillRect(x + 40, y + 678, w - 80, 3);
  // the count snaps to the frame: sub-frames must not blend different digits
  const n = Math.round((7000 + 2100 * pr(Math.round(t * 30) / 30, T.count0, T.count1, ease.outCubic)) / 10) * 10;
  c.save(); c.globalAlpha = pr(t, T.count0 - 0.05, T.count0 + 0.2, ease.linear);
  str(c, `${n.toLocaleString('en-US')}+`, x + w / 2, y + 824, 164, HEAD, '#1F2328', { align: 'center' });
  str(c, 'GITHUB STARS · 22 DEC 2026', x + w / 2, y + 888, 38, MONOB, '#59636E', { align: 'center' });
  c.restore();
  ring(c, x + 282, y + 552, 264, 54, pr(t, T.ringMit, T.ringMit + 0.35), CORAL, 10, 5);
  ring(c, bx + 188, by + 50, 200, 72, pr(t, T.ringStar, T.ringStar + 0.35), CORAL, 10, 9);
  c.restore();
}

/** the back of the sign: the star count, with a burst of little stars */
function starPlaque(c: C, T: Times['T'], t: number) {
  const x = 72, y = 250, w = 820, h = 930, u = t - T.stars;
  shadow(c, x, y, w, h, 0.55, 46, 34);
  c.fillStyle = '#140E1E'; c.beginPath(); c.roundRect(x, y, w, h, 24); c.fill();
  c.strokeStyle = BRASSD; c.lineWidth = 14; c.beginPath(); c.roundRect(x + 10, y + 10, w - 20, h - 20, 18); c.stroke();
  c.strokeStyle = BRASS; c.lineWidth = 3; c.beginPath(); c.roundRect(x + 28, y + 28, w - 56, h - 56, 12); c.stroke();
  const pop = ob(clamp((u - 0.04) / 0.36));
  c.fillStyle = BRASS; star5(c, CX, y + 250, 150 * pop);
  for (let i = 0; i < 16; i++) {
    // the burst stays in the upper half so no little star crosses the digits
    const a = Math.PI + 0.02 + (i / 15) * (Math.PI - 0.04), d = 190 + 130 * ease.outCubic(clamp((u - 0.05) / 0.6)) + 30 * hash(i, 3);
    const k = clamp((u - 0.05) / 0.12) * (1 - 0.45 * clamp((u - 0.5) / 0.6));
    if (k <= 0) continue;
    c.save(); c.globalAlpha *= k; c.fillStyle = i % 3 ? BRASS : '#FFF1C2';
    star5(c, CX + Math.cos(a) * d * 1.25, y + 250 + Math.sin(a) * d * 0.72, 10 + 12 * hash(i, 4));
    c.restore();
  }
  str(c, '9,100+', CX, y + 590, fit('9,100+', HEAD, 232, 700), HEAD, BONE, { align: 'center' });
  str(c, 'GITHUB STARS', CX, y + 690, 76, COND, BRASS, { align: 'center', sp: 4 });
  str(c, 'as of 22 Dec 2026', CX, y + 756, 44, BODY, ASH, { align: 'center' });
  pill(c, 'MIT LICENSE', CX, y + 850, 52, BRASS, TXT, ob(clamp((u - 0.12) / 0.3)));
}

function star5(c: C, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  c.closePath(); c.fill();
}

// ------------------------------------------------------------------ the catch
export function drawCatch(c: C, art: Art, T: Times['T'], t: number) {
  const u = t - T.flood3;
  room(c, art, 'catch', -u * 8);
  const slide = pr(t, T.slide3, T.slide3 + 0.3, ease.inOutQuad);
  if (slide < 0.5) {
    c.save(); c.translate(0, -slide * 260); c.globalAlpha *= 1 - slide * 2;
    const hit = t < T.stamp ? 0 : 1;
    const s = hit ? 1 + 0.5 * Math.max(0, 1 - (t - T.stamp) / 0.16) ** 2 : 1;
    if (hit) {
      c.save(); c.translate(CX, 356); c.rotate(-0.035); c.scale(s, s);
      c.globalAlpha *= clamp((t - T.stamp) / 0.06);
      shadow(c, -390, -112, 780, 224, 0.5);
      c.fillStyle = '#E8412F'; c.beginPath(); c.roundRect(-390, -112, 780, 224, 20); c.fill();
      c.strokeStyle = BONE; c.lineWidth = 6; c.beginPath(); c.roundRect(-372, -94, 744, 188, 12); c.stroke();
      str(c, 'THE CATCH', 0, 52, fit('THE CATCH', COND, 170, 690), COND, '#FFFFFF', { align: 'center' });
      c.restore();
    }
    const k = ob(pr(t, T.stamp + 0.22, T.stamp + 0.55, ease.linear));
    if (k > 0) {
      c.save(); c.translate(CX, 610); c.scale(k, k);
      shadow(c, -400, -84, 800, 168, 0.45);
      c.fillStyle = CREAM; c.beginPath(); c.roundRect(-400, -84, 800, 168, 14); c.fill();
      str(c, 'A SKILL, NOT AN APP', 0, 26, fit('A SKILL, NOT AN APP', COND, 84, 720), COND, TXT, { align: 'center' });
      c.restore();
    }
    const q = pr(t, T.you - 0.1, T.you + 0.3);
    if (q > 0) {
      const y = 760 + (1 - q) * 80;
      c.save(); c.globalAlpha *= q;
      shadow(c, 82, y, 800, 420, 0.5);
      c.fillStyle = '#120D1A'; c.beginPath(); c.roundRect(82, y, 800, 420, 22); c.fill();
      c.strokeStyle = BRASS; c.lineWidth = 3; c.stroke();
      [CORAL, BRASS, '#2FD3B3'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(124 + i * 36, y + 42, 11, 0, TAU); c.fill(); });
      str(c, 'your coding agent', 476, y + 54, 36, MONO, ASH, { align: 'center' });
      str(c, '> _', 130, y + 176, 86, MONOB, '#2FD3B3');
      if (Math.floor(t * 3) % 2 === 0) { c.fillStyle = '#2FD3B3'; c.fillRect(292, y + 112, 30, 72); }
      str(c, 'YOU BRING IT', CX, y + 292, 98, HEAD, BONE, { align: 'center' });
      str(c, 'the skill does not include one', CX, y + 364, 44, BODY, ASH, { align: 'center' });
      c.restore();
    }
    c.restore();
  }
  if (slide > 0.45) {
    c.save(); c.translate(0, (1 - slide) * 260); c.globalAlpha *= clamp((slide - 0.45) / 0.4);
    str(c, 'THE LOCAL TOOLS NEED', CX, 300, fit('THE LOCAL TOOLS NEED', COND, 96, 800), COND, BONE, { align: 'center' });
    const tile = (y: number, t0: number, said: number, big: string, small: string, col: string, ink: string) => {
      const k = ob(pr(t, t0, t0 + 0.3, ease.linear));
      if (k <= 0) return;
      // each tile rises in just ahead of its word (never an empty box) and gives a small kick as it is spoken
      const hit = t >= said ? Math.exp(-(t - said) / 0.18) : 0;
      c.save(); c.globalAlpha *= clamp((t - t0) / 0.1); c.translate(CX, y + 150 + 140 * (1 - k)); c.scale(1 + 0.05 * hit, 1 + 0.05 * hit);
      shadow(c, -390, -150, 780, 300, 0.5);
      c.fillStyle = col; c.beginPath(); c.roundRect(-390, -150, 780, 300, 24); c.fill();
      str(c, big, 0, 36, fit(big, HEAD, 150, 690), HEAD, ink, { align: 'center' });
      str(c, small, 0, 108, 46, BODY, ink, { align: 'center' });
      c.restore();
    };
    tile(360, T.python - 0.25, T.python, 'PYTHON', 'version 3.10 or newer', CREAM, TXT);
    tile(700, T.ffmpeg - 0.12, T.ffmpeg, 'FFMPEG', 'with libx264 and ffprobe', BRASS, TXT);
    const f = pr(t, T.ffmpeg + 0.2, T.ffmpeg + 0.5);
    str(c, 'README, "Rendering locally"', CX, 1086, 40, BODY, ASH, { align: 'center', a: f });
    c.restore();
  }
}
